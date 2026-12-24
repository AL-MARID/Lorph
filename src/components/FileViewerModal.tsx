import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  ArrowLeft,
  ArrowRight,
  FileCode2,
  Copy,
  Check,
  Loader2,
  AlertTriangle,
  Search,
  ChevronUp,
  ChevronDown,
  WrapText,
  CornerDownLeft,
  FileWarning,
} from 'lucide-react';
import type { FsReadResult } from '../types';
import { readFsFile } from '../services/agentApi';
import { useLanguage } from '../i18n/LanguageContext';

interface FileViewerModalProps {
  isOpen: boolean;
  filePath: string | null;
  initialLine?: number;
  onBack?: () => void;
  onClose: () => void;
}

const CHUNK_LINES = 450;
const MAX_WINDOW_LINES = 900;

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const CODE_KEYWORDS = new Set([
  'import', 'export', 'from', 'default', 'const', 'let', 'var', 'function', 'async', 'await',
  'return', 'if', 'else', 'for', 'while', 'switch', 'case', 'break', 'continue', 'try',
  'catch', 'finally', 'throw', 'new', 'class', 'extends', 'implements', 'interface', 'type',
  'enum', 'public', 'private', 'protected', 'readonly', 'true', 'false', 'null', 'undefined',
  'def', 'elif', 'pass', 'with', 'as', 'in', 'not', 'and', 'or', 'None', 'True', 'False',
  'fn', 'pub', 'struct', 'impl', 'use', 'mod', 'mut', 'match', 'package', 'func', 'defer',
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'UPDATE', 'DELETE', 'CREATE', 'TABLE',
]);

function renderHighlightedLine(text: string, query: string): React.ReactNode {
  if (!text) return ' ';
  const q = query.trim();

  // If user is searching inside file, highlight all query hits clearly
  if (q.length > 0) {
    const lowerText = text.toLowerCase();
    const lowerQ = q.toLowerCase();
    const parts: React.ReactNode[] = [];
    let cursor = 0;
    let idx = lowerText.indexOf(lowerQ, cursor);
    let key = 0;
    while (idx !== -1) {
      if (idx > cursor) {
        parts.push(<span key={`t-${key++}`}>{text.slice(cursor, idx)}</span>);
      }
      parts.push(
        <mark
          key={`m-${key++}`}
          className="bg-amber-400/30 text-amber-100 rounded-xs px-0.5"
        >
          {text.slice(idx, idx + q.length)}
        </mark>
      );
      cursor = idx + q.length;
      idx = lowerText.indexOf(lowerQ, cursor);
    }
    if (cursor < text.length) {
      parts.push(<span key={`t-${key++}`}>{text.slice(cursor)}</span>);
    }
    return parts.length > 0 ? parts : text;
  }

  // Lightweight syntax tinting (safe on arbitrarily long lines)
  if (text.length > 1200) return text;
  const trimmed = text.trimStart();
  if (trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
    return <span className="text-zinc-500">{text}</span>;
  }

  const tokenRe = /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  const nodes: React.ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > last) {
      nodes.push(<span key={`p-${key++}`}>{text.slice(last, match.index)}</span>);
    }
    const tok = match[0];
    if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith('`')) {
      nodes.push(<span key={`s-${key++}`} className="text-emerald-300/90">{tok}</span>);
    } else if (/^\d/.test(tok)) {
      nodes.push(<span key={`n-${key++}`} className="text-amber-300/90">{tok}</span>);
    } else if (CODE_KEYWORDS.has(tok)) {
      nodes.push(<span key={`k-${key++}`} className="text-sky-300">{tok}</span>);
    } else {
      nodes.push(<span key={`w-${key++}`}>{tok}</span>);
    }
    last = match.index + tok.length;
  }
  if (last < text.length) {
    nodes.push(<span key={`e-${key++}`}>{text.slice(last)}</span>);
  }
  return nodes.length > 0 ? nodes : text;
}

export const FileViewerModal: React.FC<FileViewerModalProps> = ({
  isOpen,
  filePath,
  initialLine,
  onBack,
  onClose,
}) => {
  const { t, dir, isRtl } = useLanguage();
  const [meta, setMeta] = useState<FsReadResult | null>(null);
  const [windowLines, setWindowLines] = useState<Array<{ lineNumber: number; text: string }>>([]);
  const [hasMoreAfter, setHasMoreAfter] = useState(false);
  const [nextStartLine, setNextStartLine] = useState<number | null>(null);
  const [activeLine, setActiveLine] = useState<number | undefined>(initialLine);
  const [loading, setLoading] = useState(false);
  const [loadingChunk, setLoadingChunk] = useState<'prev' | 'next' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const [wrapLines, setWrapLines] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeHitCursor, setActiveHitCursor] = useState(0);
  const [jumpInput, setJumpInput] = useState('');

  const lineRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const abortRef = useRef<AbortController | null>(null);

  const normalizeLoadedLines = (res: FsReadResult): Array<{ lineNumber: number; text: string }> => {
    if (Array.isArray(res.lines) && res.lines.length > 0) {
      return res.lines;
    }
    if (!res.content) return [];
    const split = res.content.split('\n');
    return split.map((text, idx) => ({
      lineNumber: res.startLine + idx,
      text,
    }));
  };

  const loadWindow = useCallback(
    async (targetPath: string, startLine: number, highlightLine?: number) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await readFsFile({
          path: targetPath,
          startLine: Math.max(1, startLine),
          maxLines: CHUNK_LINES,
          viewer: true,
          signal: ctrl.signal,
        });
        if (ctrl.signal.aborted) return;
        setMeta(res);
        setWindowLines(normalizeLoadedLines(res));
        setHasMoreAfter(Boolean(res.hasMore ?? res.truncated));
        setNextStartLine(res.nextStartLine ?? (res.hasMore || res.truncated ? res.endLine + 1 : null));
        if (highlightLine) setActiveLine(highlightLine);
      } catch (err: any) {
        if (err?.name !== 'AbortError' && !ctrl.signal.aborted) {
          setErrorMsg(err?.message || 'Failed to read file');
        }
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    },
    []
  );

  const loadAdjacentChunk = useCallback(
    async (direction: 'prev' | 'next') => {
      if (!filePath || loadingChunk) return;
      const firstLine = windowLines[0]?.lineNumber ?? meta?.startLine ?? 1;
      if (direction === 'prev' && firstLine <= 1) return;
      if (direction === 'next' && !nextStartLine) return;

      setLoadingChunk(direction);
      setErrorMsg('');
      try {
        if (direction === 'prev') {
          const reqStart = Math.max(1, firstLine - CHUNK_LINES);
          const reqEnd = firstLine - 1;
          const res = await readFsFile({
            path: filePath,
            startLine: reqStart,
            endLine: reqEnd,
            maxLines: CHUNK_LINES,
            viewer: true,
          });
          const incoming = normalizeLoadedLines(res);
          setMeta((prev) => (prev ? { ...prev, startLine: res.startLine } : res));
          setWindowLines((prev) => {
            const combined = [...incoming, ...prev];
            if (combined.length > MAX_WINDOW_LINES) {
              setHasMoreAfter(true);
              const trimmed = combined.slice(0, MAX_WINDOW_LINES);
              setNextStartLine(trimmed[trimmed.length - 1].lineNumber + 1);
              return trimmed;
            }
            return combined;
          });
        } else if (nextStartLine) {
          const res = await readFsFile({
            path: filePath,
            startLine: nextStartLine,
            maxLines: CHUNK_LINES,
            viewer: true,
          });
          const incoming = normalizeLoadedLines(res);
          setMeta((prev) =>
            prev
              ? {
                  ...prev,
                  endLine: res.endLine,
                  totalLines: res.totalLines,
                  truncated: res.truncated,
                  hasMore: res.hasMore,
                }
              : res
          );
          setHasMoreAfter(Boolean(res.hasMore ?? res.truncated));
          setNextStartLine(res.nextStartLine ?? (res.hasMore || res.truncated ? res.endLine + 1 : null));
          setWindowLines((prev) => {
            const combined = [...prev, ...incoming];
            if (combined.length > MAX_WINDOW_LINES) {
              return combined.slice(combined.length - MAX_WINDOW_LINES);
            }
            return combined;
          });
        }
      } catch (err: any) {
        setErrorMsg(err?.message || 'Failed to read chunk');
      } finally {
        setLoadingChunk(null);
      }
    },
    [filePath, loadingChunk, meta?.startLine, nextStartLine, windowLines]
  );

  useEffect(() => {
    if (!isOpen || !filePath) {
      abortRef.current?.abort();
      setMeta(null);
      setWindowLines([]);
      setErrorMsg('');
      setSearchQuery('');
      setJumpInput('');
      return;
    }
    const startAt = initialLine && initialLine > 150 ? Math.max(1, initialLine - 120) : 1;
    setActiveLine(initialLine);
    void loadWindow(filePath, startAt, initialLine);
    return () => {
      abortRef.current?.abort();
    };
  }, [isOpen, filePath, initialLine, loadWindow]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (onBack) onBack();
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onBack, onClose]);

  useEffect(() => {
    if (!activeLine || windowLines.length === 0) return;
    const el = lineRefs.current.get(activeLine);
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [activeLine, windowLines]);

  const searchHits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const hits: number[] = [];
    for (const row of windowLines) {
      if (row.text.toLowerCase().includes(q)) {
        hits.push(row.lineNumber);
      }
    }
    return hits;
  }, [searchQuery, windowLines]);

  useEffect(() => {
    setActiveHitCursor(0);
    if (searchHits.length > 0) {
      setActiveLine(searchHits[0]);
    }
  }, [searchHits]);

  if (!isOpen || !filePath) return null;

  const firstLoadedLine = windowLines[0]?.lineNumber ?? meta?.startLine ?? 1;
  const lastLoadedLine = windowLines[windowLines.length - 1]?.lineNumber ?? meta?.endLine ?? 0;

  const handleCopy = async () => {
    if (windowLines.length === 0) return;
    try {
      await navigator.clipboard.writeText(windowLines.map((l) => l.text).join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(jumpInput.trim(), 10);
    if (!Number.isFinite(parsed) || parsed < 1) return;
    const target = meta?.totalLines ? Math.min(parsed, meta.totalLines) : parsed;
    if (target >= firstLoadedLine && target <= lastLoadedLine) {
      setActiveLine(target);
      const el = lineRefs.current.get(target);
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    } else if (filePath) {
      void loadWindow(filePath, Math.max(1, target - 120), target);
    }
  };

  const stepSearchHit = (delta: 1 | -1) => {
    if (searchHits.length === 0) return;
    const nextIdx = (activeHitCursor + delta + searchHits.length) % searchHits.length;
    setActiveHitCursor(nextIdx);
    setActiveLine(searchHits[nextIdx]);
  };

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-[115] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      onClick={onBack || onClose}
    >
      <div
        className="w-full max-w-5xl h-[88vh] bg-[#121212] border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: Contextual Back vs Clean Close */}
        <div className="px-4 sm:px-5 py-3 border-b border-border flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {onBack && (
              <>
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-white/5 hover:bg-white/15 text-xs font-semibold text-foreground transition-colors cursor-pointer shrink-0"
                >
                  {isRtl ? <ArrowRight size={14} /> : <ArrowLeft size={14} />}
                  <span>{t.agent.fileViewerBackBtn}</span>
                </button>
                <div className="h-5 w-px bg-border shrink-0" aria-hidden="true" />
              </>
            )}

            <FileCode2 size={16} className="text-sky-400 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-foreground">{t.agent.fileViewerTitle}</span>
                {meta && !meta.isBinary && (
                  <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
                    · {t.agent.fileViewerLines(firstLoadedLine, lastLoadedLine, meta.totalLines)}
                  </span>
                )}
                {meta && (
                  <span className="text-[11px] font-mono tabular-nums text-muted-foreground hidden sm:inline">
                    · {formatBytes(meta.totalBytes ?? meta.sizeBytes)}
                  </span>
                )}
              </div>
              <div dir="ltr" className="text-[11px] font-mono text-muted-foreground truncate mt-0.5">
                {filePath}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {windowLines.length > 0 && !meta?.isBinary && (
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border hover:bg-white/10 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                <span className="hidden sm:inline">{copied ? t.common.copied : t.common.copy}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors cursor-pointer"
              aria-label={t.common.close}
              title={t.common.close}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Viewer Search & Navigation Bar */}
        {!meta?.isBinary && (
          <div className="px-4 sm:px-5 py-2 border-b border-border/70 bg-background/40 flex items-center justify-between gap-2 flex-wrap shrink-0">
            <div className="flex items-center gap-1.5 flex-1 min-w-[180px] max-w-md">
              <div className="relative flex-1">
                <Search
                  size={12}
                  className="absolute start-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                />
                <input
                  type="text"
                  dir="auto"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      stepSearchHit(e.shiftKey ? -1 : 1);
                    }
                  }}
                  placeholder={t.agent.fileViewerSearchPlaceholder}
                  className="w-full bg-background/80 border border-border rounded-lg ps-7 pe-2.5 py-1 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring"
                />
              </div>
              {searchQuery.trim() && (
                <div className="flex items-center gap-1 text-[11px] font-mono tabular-nums text-muted-foreground shrink-0">
                  <span>
                    {searchHits.length > 0
                      ? `${activeHitCursor + 1}/${searchHits.length}`
                      : t.agent.fileViewerNoMatches}
                  </span>
                  <button
                    type="button"
                    disabled={searchHits.length === 0}
                    onClick={() => stepSearchHit(-1)}
                    className="p-1 rounded border border-border hover:bg-white/10 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronUp size={12} />
                  </button>
                  <button
                    type="button"
                    disabled={searchHits.length === 0}
                    onClick={() => stepSearchHit(1)}
                    className="p-1 rounded border border-border hover:bg-white/10 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronDown size={12} />
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <form onSubmit={handleJumpSubmit} className="flex items-center gap-1">
                <input
                  type="number"
                  min={1}
                  dir="ltr"
                  value={jumpInput}
                  onChange={(e) => setJumpInput(e.target.value)}
                  placeholder={t.agent.fileViewerJumpLinePlaceholder}
                  className="w-20 bg-background/80 border border-border rounded-lg px-2 py-1 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring"
                />
                <button
                  type="submit"
                  disabled={!jumpInput.trim()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-border hover:bg-white/10 text-[11px] text-foreground disabled:opacity-40 cursor-pointer"
                >
                  <CornerDownLeft size={11} />
                  <span>{t.agent.fileViewerJumpBtn}</span>
                </button>
              </form>

              <button
                type="button"
                onClick={() => setWrapLines((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] cursor-pointer ${
                  wrapLines
                    ? 'border-white/30 bg-white/10 text-foreground'
                    : 'border-border text-muted-foreground hover:text-foreground hover:bg-white/5'
                }`}
              >
                <WrapText size={12} />
                <span className="hidden sm:inline">{t.agent.fileViewerWrapLines}</span>
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-auto bg-[#0b0b0b] custom-scrollbar">
          {loading ? (
            <div className="py-20 flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 size={15} className="animate-spin" />
              <span>{t.common.loading}</span>
            </div>
          ) : errorMsg ? (
            <div className="m-4 px-4 py-3 rounded-xl border border-rose-500/35 bg-rose-500/10 text-xs text-rose-300 flex items-center gap-2">
              <AlertTriangle size={14} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          ) : meta?.isBinary ? (
            <div className="py-20 px-6 flex flex-col items-center justify-center gap-2.5 text-center">
              <FileWarning size={28} className="text-amber-400/80" />
              <p className="text-sm text-foreground">{t.agent.fileViewerBinaryNotice}</p>
              <span dir="ltr" className="text-xs font-mono text-muted-foreground">
                {filePath} · {formatBytes(meta.totalBytes ?? meta.sizeBytes)}
              </span>
            </div>
          ) : meta ? (
            <div
              dir="ltr"
              className={`py-2 font-mono text-xs leading-5 ${
                wrapLines ? 'w-full min-w-0' : 'min-w-full w-fit'
              }`}
            >
              {firstLoadedLine > 1 && (
                <div className="py-2.5 px-4 flex justify-center">
                  <button
                    type="button"
                    disabled={loadingChunk === 'prev'}
                    onClick={() => void loadAdjacentChunk('prev')}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg border border-border hover:bg-white/10 text-xs text-foreground cursor-pointer disabled:opacity-50"
                  >
                    {loadingChunk === 'prev' && <Loader2 size={12} className="animate-spin" />}
                    <span>{t.agent.fileViewerLoadPrev}</span>
                  </button>
                </div>
              )}

              {windowLines.map((row) => {
                const isTarget = activeLine === row.lineNumber;
                return (
                  <div
                    key={row.lineNumber}
                    ref={(el) => {
                      if (el) lineRefs.current.set(row.lineNumber, el);
                      else lineRefs.current.delete(row.lineNumber);
                    }}
                    className={`flex px-3 sm:px-4 ${
                      isTarget
                        ? 'bg-sky-500/15 border-s-2 border-sky-400 text-white'
                        : 'hover:bg-white/[0.03] text-foreground/90'
                    }`}
                  >
                    <span className="w-14 shrink-0 select-none text-end pe-3 text-[11px] tabular-nums text-muted-foreground/55">
                      {row.lineNumber}
                    </span>
                    <span
                      className={
                        wrapLines
                          ? 'whitespace-pre-wrap [overflow-wrap:anywhere] break-words flex-1 min-w-0'
                          : 'whitespace-pre flex-1'
                      }
                    >
                      {renderHighlightedLine(row.text, searchQuery)}
                    </span>
                  </div>
                );
              })}

              {(hasMoreAfter || nextStartLine) && (
                <div className="py-4 px-4 flex justify-center">
                  <button
                    type="button"
                    disabled={loadingChunk === 'next'}
                    onClick={() => void loadAdjacentChunk('next')}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg border border-border hover:bg-white/10 text-xs text-foreground cursor-pointer disabled:opacity-50"
                  >
                    {loadingChunk === 'next' && <Loader2 size={12} className="animate-spin" />}
                    <span>{t.agent.fileViewerLoadMore}</span>
                  </button>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
