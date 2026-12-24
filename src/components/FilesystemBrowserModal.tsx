import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Folder,
  FolderPlus,
  FileCode2,
  Eye,
  EyeOff,
  Search,
  ChevronRight,
  ChevronLeft,
  ArrowLeft,
  ArrowRight,
  CornerLeftUp,
  Lock,
  Check,
  Loader2,
  AlertTriangle,
  Plus,
} from 'lucide-react';
import type { FsEntryItem, FsListResult } from '../types';
import {
  getFsRoots,
  listFsDirectory,
  mkdirFsPath,
  searchFsEntries,
} from '../services/agentApi';
import { useLanguage } from '../i18n/LanguageContext';

interface FilesystemBrowserModalProps {
  isOpen: boolean;
  onClose: () => void;
  suspendEscape?: boolean;
  initialPath?: string;
  onSelectFolder: (folderPath: string) => void | Promise<unknown>;
  onSelectFile?: (filePath: string) => void | Promise<unknown>;
  onPreviewFile?: (filePath: string) => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const FilesystemBrowserModal: React.FC<FilesystemBrowserModalProps> = ({
  isOpen,
  onClose,
  suspendEscape = false,
  initialPath,
  onSelectFolder,
  onSelectFile,
  onPreviewFile,
}) => {
  const { t, dir, isRtl } = useLanguage();
  const [roots, setRoots] = useState<Array<{ label: string; path: string }>>([]);
  const [currentPath, setCurrentPath] = useState<string>(initialPath || '');
  const [pathInput, setPathInput] = useState<string>(initialPath || '');
  const [parentPath, setParentPath] = useState<string | null>(null);
  const [navHistory, setNavHistory] = useState<string[]>([]);
  const [entries, setEntries] = useState<FsEntryItem[]>([]);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [includeHidden, setIncludeHidden] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [permissionError, setPermissionError] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [showNewFolder, setShowNewFolder] = useState<boolean>(false);
  const [newFolderName, setNewFolderName] = useState<string>('');
  const [creatingFolder, setCreatingFolder] = useState<boolean>(false);
  const [selectingPath, setSelectingPath] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 170);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Load OS quick roots once when opened; clear session nav history when closed
  useEffect(() => {
    if (!isOpen) {
      setNavHistory([]);
      return;
    }
    let cancelled = false;
    void getFsRoots()
      .then((list) => {
        if (!cancelled) setRoots(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const loadDirectory = useCallback(
    async (targetPath?: string, cursor = 0, append = false) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setErrorMsg('');
        setPermissionError('');
      }

      try {
        if (!append && debouncedQuery.length >= 2 && (targetPath || currentPath)) {
          const root = targetPath || currentPath;
          const searchRes = await searchFsEntries({
            root,
            q: debouncedQuery,
            hidden: includeHidden,
            limit: 120,
            signal: ctrl.signal,
          });
          if (ctrl.signal.aborted) return;
          setCurrentPath(searchRes.root);
          setPathInput(searchRes.root);
          setEntries(searchRes.entries || []);
          setNextCursor(null);
          setTotalCount((searchRes.entries || []).length);
        } else {
          const res: FsListResult = await listFsDirectory({
            path: targetPath || undefined,
            hidden: includeHidden,
            q: debouncedQuery || undefined,
            cursor,
            limit: 100,
            signal: ctrl.signal,
          });
          if (ctrl.signal.aborted) return;
          setCurrentPath(res.currentPath);
          setPathInput(res.currentPath);
          setParentPath(res.parentPath);
          setEntries((prev) => (append ? [...prev, ...(res.entries || [])] : res.entries || []));
          setNextCursor(res.nextCursor);
          setTotalCount(res.totalCount);
          setPermissionError(res.permissionError || '');
        }
      } catch (err: any) {
        if (err?.name === 'AbortError' || ctrl.signal.aborted) return;
        setErrorMsg(err?.message || 'Failed to read filesystem');
      } finally {
        if (!ctrl.signal.aborted) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [includeHidden, debouncedQuery, currentPath]
  );

  // Initial & reactive directory load when opened or hidden/search toggles change
  useEffect(() => {
    if (!isOpen) return;
    void loadDirectory(currentPath || initialPath || undefined, 0, false);
    return () => {
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, includeHidden, debouncedQuery]);

  // Esc key closes modal unless suspended by child viewer
  useEffect(() => {
    if (!isOpen || suspendEscape) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, suspendEscape, onClose]);

  const breadcrumbs = useMemo(() => {
    if (!currentPath) return [];
    const normalized = currentPath.replace(/\/+$/, '') || '/';
    if (normalized === '/') return [{ label: '/', path: '/' }];
    const parts = normalized.split('/').filter(Boolean);
    const items: Array<{ label: string; path: string }> = [{ label: '/', path: '/' }];
    let acc = '';
    for (const part of parts) {
      acc += `/${part}`;
      items.push({ label: part, path: acc });
    }
    return items;
  }, [currentPath]);

  if (!isOpen) return null;

  const navigateTo = (target: string, recordHistory = true) => {
    if (recordHistory && currentPath && currentPath !== target) {
      setNavHistory((prev) => (prev[prev.length - 1] === currentPath ? prev : [...prev.slice(-24), currentPath]));
    }
    setSearchQuery('');
    setDebouncedQuery('');
    void loadDirectory(target, 0, false);
  };

  const canGoBack = navHistory.length > 0 || Boolean(parentPath);

  const handleBack = () => {
    if (navHistory.length > 0) {
      const prevPath = navHistory[navHistory.length - 1];
      setNavHistory((prev) => prev.slice(0, -1));
      navigateTo(prevPath, false);
      return;
    }
    if (parentPath) {
      navigateTo(parentPath, false);
    }
  };

  const handleGoPath = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pathInput.trim()) return;
    navigateTo(pathInput.trim(), true);
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = newFolderName.trim();
    if (!raw || !currentPath) return;
    setCreatingFolder(true);
    setErrorMsg('');
    try {
      const target = raw.startsWith('/')
        ? raw
        : `${currentPath.replace(/\/+$/, '')}/${raw}`;
      await mkdirFsPath(target);
      setNewFolderName('');
      setShowNewFolder(false);
      await loadDirectory(currentPath, 0, false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to create folder');
    } finally {
      setCreatingFolder(false);
    }
  };

  const handlePickFolder = async (folderPath: string) => {
    setSelectingPath(folderPath);
    try {
      await onSelectFolder(folderPath);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to select folder');
    } finally {
      setSelectingPath(null);
    }
  };

  const handlePickFile = async (filePath: string) => {
    if (!onSelectFile) return;
    setSelectingPath(filePath);
    try {
      await onSelectFile(filePath);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to select file');
    } finally {
      setSelectingPath(null);
    }
  };

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl h-[86vh] bg-[#121212] border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header: Contextual Back Navigation vs Subtle Close */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-border flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {canGoBack && (
              <>
                <button
                  type="button"
                  onClick={handleBack}
                  title={t.agent.fsBackBtn}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-white/5 hover:bg-white/15 text-xs font-semibold text-foreground transition-colors cursor-pointer shrink-0"
                >
                  {isRtl ? <ArrowRight size={14} /> : <ArrowLeft size={14} />}
                  <span>{t.agent.fsBackBtn}</span>
                </button>
                <div className="h-5 w-px bg-border shrink-0" aria-hidden="true" />
              </>
            )}

            <Folder size={17} className="text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-semibold text-foreground truncate">
                {t.agent.fsBrowserTitle}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIncludeHidden((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                includeHidden
                  ? 'border-white/30 bg-white/10 text-foreground'
                  : 'border-border text-muted-foreground hover:text-foreground hover:bg-white/5'
              }`}
            >
              {includeHidden ? <Eye size={13} /> : <EyeOff size={13} />}
              <span className="hidden sm:inline">{t.agent.fsShowHidden}</span>
            </button>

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

        {/* Quick Roots + Editable Path + Filter */}
        <div className="px-4 sm:px-5 py-3 border-b border-border/80 space-y-2.5 bg-background/40 shrink-0">
          {roots.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap text-xs">
              <span className="text-[11px] text-muted-foreground shrink-0 me-1">
                {t.agent.fsRootsTitle}:
              </span>
              {roots.map((r) => (
                <button
                  key={r.path}
                  type="button"
                  onClick={() => navigateTo(r.path)}
                  className={`px-2 py-0.5 rounded-md border text-[11px] font-mono transition-colors cursor-pointer ${
                    currentPath === r.path
                      ? 'border-white/30 bg-white/10 text-foreground'
                      : 'border-border/80 text-muted-foreground hover:text-foreground hover:bg-white/5'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          )}

          {/* Path Bar */}
          <form onSubmit={handleGoPath} className="flex items-center gap-2">
            {parentPath && (
              <button
                type="button"
                onClick={() => navigateTo(parentPath)}
                title={t.agent.fsUpBtn}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-border hover:bg-white/10 text-xs text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
              >
                <CornerLeftUp size={13} />
                <span className="hidden sm:inline text-[11px]">{t.agent.fsUpBtn}</span>
              </button>
            )}
            <input
              type="text"
              dir="ltr"
              value={pathInput}
              onChange={(e) => setPathInput(e.target.value)}
              placeholder={t.agent.fsPathPlaceholder}
              className="flex-1 min-w-0 bg-background/80 border border-border rounded-lg px-3 py-1.5 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg border border-border hover:bg-white/10 text-xs font-medium text-foreground cursor-pointer shrink-0"
            >
              {isRtl ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
            </button>
            <button
              type="button"
              onClick={() => setShowNewFolder((prev) => !prev)}
              title={t.agent.fsCreateFolderBtn}
              className="p-1.5 rounded-lg border border-border hover:bg-white/10 text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
            >
              <FolderPlus size={14} />
            </button>
          </form>

          {/* Breadcrumbs + Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div dir="ltr" className="flex items-center gap-0.5 overflow-x-auto text-[11px] font-mono text-muted-foreground py-0.5">
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={crumb.path}>
                  {idx > 0 && crumb.path !== '/' && <span className="text-muted-foreground/40">/</span>}
                  <button
                    type="button"
                    onClick={() => navigateTo(crumb.path)}
                    className={`px-1 py-0.5 rounded hover:bg-white/10 hover:text-foreground transition-colors cursor-pointer shrink-0 ${
                      idx === breadcrumbs.length - 1 ? 'text-foreground font-semibold' : ''
                    }`}
                  >
                    {crumb.label}
                  </button>
                </React.Fragment>
              ))}
            </div>

            <div className="relative w-full sm:w-64 shrink-0">
              <Search
                size={13}
                className="absolute start-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
              />
              <input
                type="text"
                dir="ltr"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter / search..."
                className="w-full bg-background/80 border border-border rounded-lg ps-8 pe-3 py-1 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring"
              />
            </div>
          </div>

          {/* Inline Create Folder */}
          {showNewFolder && (
            <form onSubmit={handleCreateFolder} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                dir="ltr"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder={t.agent.fsNewFolderPlaceholder}
                className="flex-1 bg-background/80 border border-border rounded-lg px-3 py-1.5 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none"
              />
              <button
                type="submit"
                disabled={creatingFolder || !newFolderName.trim()}
                className="px-3 py-1.5 rounded-lg bg-white text-black hover:bg-white/90 text-xs font-semibold disabled:opacity-40 cursor-pointer shrink-0"
              >
                {creatingFolder ? <Loader2 size={12} className="animate-spin" /> : t.agent.fsCreateFolderBtn}
              </button>
            </form>
          )}
        </div>

        {/* Directory Listing Body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-border/50">
          {permissionError && (
            <div className="m-3 px-3.5 py-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs text-amber-300 flex items-center gap-2">
              <Lock size={14} className="shrink-0" />
              <span>
                {t.agent.fsPermissionDenied}: {permissionError}
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="m-3 px-3.5 py-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300 flex items-center gap-2">
              <AlertTriangle size={14} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {loading ? (
            <div className="py-16 flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 size={15} className="animate-spin" />
              <span>{t.common.loading}</span>
            </div>
          ) : entries.length === 0 ? (
            <div className="py-16 text-center text-xs text-muted-foreground">
              {t.agent.fsEmptyDir}
            </div>
          ) : (
            entries.map((entry) => {
              const isDir = entry.type === 'dir' || entry.targetType === 'dir';
              return (
                <div
                  key={entry.path}
                  className="px-4 sm:px-5 py-2 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (isDir) {
                        navigateTo(entry.path);
                      } else if (onPreviewFile) {
                        onPreviewFile(entry.path);
                      } else if (onSelectFile) {
                        void handlePickFile(entry.path);
                      }
                    }}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-start cursor-pointer group"
                  >
                    {isDir ? (
                      <Folder size={15} className="text-sky-400 shrink-0" />
                    ) : (
                      <FileCode2 size={15} className="text-muted-foreground shrink-0" />
                    )}
                    <span dir="ltr" className="text-xs font-mono text-foreground group-hover:text-white truncate">
                      {entry.relPath || entry.name}
                    </span>
                    {entry.restricted && (
                      <span
                        title={entry.restrictionReason || t.agent.fsPermissionDenied}
                        className="inline-flex items-center gap-1 text-[11px] text-amber-400 shrink-0"
                      >
                        <Lock size={11} />
                      </span>
                    )}
                  </button>

                  <div className="flex items-center gap-2.5 shrink-0">
                    {!isDir && (
                      <span className="text-[11px] font-mono tabular-nums text-muted-foreground hidden sm:inline">
                        {entry.extension ? `${entry.extension} · ` : ''}
                        {formatBytes(entry.sizeBytes)}
                      </span>
                    )}

                    {isDir ? (
                      <button
                        type="button"
                        disabled={selectingPath === entry.path}
                        onClick={() => void handlePickFolder(entry.path)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border hover:bg-white/10 text-[11px] font-medium text-foreground cursor-pointer"
                      >
                        <Plus size={11} />
                        <span>{t.common.add}</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        {onPreviewFile && (
                          <button
                            type="button"
                            onClick={() => onPreviewFile(entry.path)}
                            className="px-2 py-1 rounded-md border border-border hover:bg-white/10 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            {t.agent.fsOpenFile}
                          </button>
                        )}
                        {onSelectFile && (
                          <button
                            type="button"
                            disabled={selectingPath === entry.path}
                            onClick={() => void handlePickFile(entry.path)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border hover:bg-white/10 text-[11px] font-medium text-foreground cursor-pointer"
                          >
                            <Plus size={11} />
                            <span>{t.common.add}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {nextCursor !== null && !loading && (
            <div className="p-3 flex justify-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadDirectory(currentPath, nextCursor, true)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg border border-border hover:bg-white/10 text-xs text-foreground cursor-pointer disabled:opacity-50"
              >
                {loadingMore && <Loader2 size={12} className="animate-spin" />}
                <span>{t.agent.fsLoadMore}</span>
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-border flex items-center justify-between gap-3 flex-wrap shrink-0 bg-background/40">
          <div className="text-[11px] font-mono tabular-nums text-muted-foreground truncate max-w-full sm:max-w-[55%]">
            {currentPath}
            {totalCount > 0 ? ` · ${totalCount}` : ''}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-border hover:bg-white/10 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
            >
              {t.common.cancel}
            </button>
            {currentPath && (
              <button
                type="button"
                disabled={Boolean(selectingPath)}
                onClick={() => void handlePickFolder(currentPath)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white text-black hover:bg-white/90 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Check size={13} />
                <span>{t.agent.fsSelectFolder}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
