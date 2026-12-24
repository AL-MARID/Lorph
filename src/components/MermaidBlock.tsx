import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  Eye,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  X
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { localizeDiagramType } from '../i18n/translations';

interface MermaidBlockProps {
  code: string;
  isStreaming?: boolean;
}

const MERMAID_KEYWORDS_RE =
  /^\s*(?:%%[^\n]*\n\s*)*(?:graph\s+(?:TB|TD|BT|RL|LR)\b|flowchart(?:-v2)?\s+(?:TB|TD|BT|RL|LR)\b|sequenceDiagram\b|classDiagram(?:-v2)?\b|stateDiagram(?:-v2)?\b|erDiagram\b|gantt\b|pie\b|journey\b|gitGraph\b|mindmap\b|timeline\b|quadrantChart\b|requirementDiagram\b|C4Context\b|C4Container\b|C4Component\b|C4Dynamic\b|C4Deployment\b|sankey-beta\b|xychart-beta\b|block-beta\b|packet-beta\b|kanban\b|architecture-beta\b|radar-beta\b|treemap-beta\b|zenuml\b)/i;

export function isLikelyMermaidCode(raw: string): boolean {
  if (!raw || raw.trim().length < 6) return false;
  return MERMAID_KEYWORDS_RE.test(raw.trim());
}

function detectDiagramLabel(raw: string): string {
  const cleaned = raw
    .replace(/^\s*(?:%%[^\n]*\n)+/g, '')
    .replace(/^\s*---[\s\S]*?---\s*/m, '')
    .trim();
  const firstToken = (cleaned.match(/^([A-Za-z0-9_-]+)/)?.[1] || '').toLowerCase();

  if (firstToken === 'flowchart' || firstToken === 'flowchart-v2' || firstToken === 'graph') return 'Flowchart';
  if (firstToken === 'sequencediagram') return 'Sequence';
  if (firstToken === 'classdiagram' || firstToken === 'classdiagram-v2') return 'Class';
  if (firstToken === 'statediagram' || firstToken === 'statediagram-v2') return 'State';
  if (firstToken === 'erdiagram') return 'ER Diagram';
  if (firstToken === 'gantt') return 'Gantt';
  if (firstToken === 'pie') return 'Pie Chart';
  if (firstToken === 'journey') return 'User Journey';
  if (firstToken === 'gitgraph') return 'Git Graph';
  if (firstToken === 'mindmap') return 'Mindmap';
  if (firstToken === 'timeline') return 'Timeline';
  if (firstToken === 'quadrantchart') return 'Quadrant';
  if (firstToken === 'requirementdiagram') return 'Requirement';
  if (firstToken.startsWith('c4')) return 'C4 Architecture';
  if (firstToken.startsWith('sankey')) return 'Sankey';
  if (firstToken.startsWith('xychart')) return 'XY Chart';
  if (firstToken.startsWith('block')) return 'Block';
  if (firstToken.startsWith('packet')) return 'Packet';
  if (firstToken === 'kanban') return 'Kanban';
  if (firstToken.startsWith('architecture')) return 'Architecture';
  if (firstToken.startsWith('radar')) return 'Radar';
  if (firstToken.startsWith('treemap')) return 'Treemap';
  if (firstToken === 'zenuml') return 'ZenUML';
  return 'Diagram';
}

function normalizeBaseMermaid(raw: string): string {
  return (raw || '')
    .replace(/^\uFEFF/, '')
    .replace(/[\u200B-\u200D\u2060]/g, '')
    .replace(/^```(?:mermaid|mmd)?\s*\n?/i, '')
    .replace(/\n?```\s*$/i, '')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\r\n/g, '\n')
    .trim();
}

function autoRepairMermaid(raw: string): string {
  const base = normalizeBaseMermaid(raw);
  const firstLine = base.split('\n')[0] || '';
  const isFlow = /^\s*(?:graph|flowchart)/i.test(firstLine);

  const repairedLines = base.split('\n').map((line, idx) => {
    if (idx === 0) return line.trim();
    if (/^\s*%%/.test(line)) return line;

    let fixed = line;
    if (isFlow) {
      // Safely quote unquoted rectangular node labels containing punctuation, parentheses, colons, or non-ASCII chars
      fixed = fixed.replace(
        /(\b[A-Za-z0-9_]+)\[([^\]"\n]+)\]/g,
        (match, id, inner) => {
          const trimmed = inner.trim();
          if (
            trimmed.startsWith('"') ||
            trimmed.startsWith('[') ||
            trimmed.startsWith('(') ||
            trimmed.startsWith('/') ||
            trimmed.startsWith('\\')
          ) {
            return match;
          }
          if (/[():;,#&<>\/\\'"،؟\u0600-\u06FF]/.test(trimmed)) {
            const safeInner = trimmed.replace(/"/g, "'");
            return `${id}["${safeInner}"]`;
          }
          return match;
        }
      );

      // Quote unquoted curly decision labels containing special chars
      fixed = fixed.replace(
        /(\b[A-Za-z0-9_]+)\{([^\}"\n]+)\}/g,
        (match, id, inner) => {
          const trimmed = inner.trim();
          if (trimmed.startsWith('"') || trimmed.startsWith('{')) return match;
          if (/[():;,#&<>\/\\'"،؟\u0600-\u06FF]/.test(trimmed)) {
            const safeInner = trimmed.replace(/"/g, "'");
            return `${id}{"${safeInner}"}`;
          }
          return match;
        }
      );

      // Quote unquoted rounded node labels A(label) containing special chars or Arabic
      fixed = fixed.replace(
        /(\b[A-Za-z0-9_]+)\(([^()"\n]+)\)/g,
        (match, id, inner) => {
          const trimmed = inner.trim();
          if (trimmed.startsWith('"') || trimmed.startsWith('(') || trimmed.startsWith('[')) return match;
          if (/[():;,#&<>\/\\'"،؟\u0600-\u06FF]/.test(trimmed)) {
            const safeInner = trimmed.replace(/"/g, "'");
            return `${id}("${safeInner}")`;
          }
          return match;
        }
      );

      // Quote unquoted stadium node labels A([label])
      fixed = fixed.replace(
        /(\b[A-Za-z0-9_]+)\(\[([^\]"\n]+)\]\)/g,
        (match, id, inner) => {
          const trimmed = inner.trim();
          if (trimmed.startsWith('"')) return match;
          if (/[():;,#&<>\/\\'"،؟\u0600-\u06FF]/.test(trimmed)) {
            const safeInner = trimmed.replace(/"/g, "'");
            return `${id}(["${safeInner}"])`;
          }
          return match;
        }
      );

      // Fix stray spaces inside arrow labels: -->| label | -> -->|"label"|
      fixed = fixed.replace(/-->\s*\|\s*([^|\n]+?)\s*\|/g, (_, lbl) => `-->|"${lbl.replace(/"/g, "'")}"|`);
    }
    return fixed;
  });

  return repairedLines.join('\n').trim();
}

let mermaidPromise: Promise<any> | null = null;
let mermaidInitialized = false;

async function getMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import('mermaid').then((mod) => mod.default || mod);
  }
  const m = await mermaidPromise;
  if (!mermaidInitialized) {
    m.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      suppressErrorRendering: true,
      theme: 'base',
      darkMode: true,
      fontFamily: "'IBM Plex Sans Arabic', 'Inter', ui-sans-serif, system-ui, -apple-system, sans-serif",
      flowchart: {
        useMaxWidth: true,
        htmlLabels: true,
        curve: 'basis',
        padding: 16,
        nodeSpacing: 46,
        rankSpacing: 52
      },
      sequence: {
        useMaxWidth: true,
        mirrorActors: false,
        actorMargin: 48,
        messageMargin: 36,
        boxMargin: 12,
        noteMargin: 12,
        showSequenceNumbers: false
      },
      gantt: {
        useMaxWidth: true,
        barHeight: 22,
        barGap: 6,
        topPadding: 42,
        fontSize: 12
      },
      journey: { useMaxWidth: true },
      timeline: { useMaxWidth: true },
      mindmap: { useMaxWidth: true },
      er: { useMaxWidth: true },
      class: { useMaxWidth: true },
      state: { useMaxWidth: true },
      themeVariables: {
        darkMode: true,
        background: 'transparent',
        mainBkg: 'rgba(24, 24, 27, 0.45)',
        primaryColor: 'rgba(24, 24, 27, 0.52)',
        primaryBorderColor: '#52525b',
        primaryTextColor: '#f4f4f5',
        secondaryColor: 'rgba(24, 24, 27, 0.36)',
        secondaryBorderColor: '#3f3f46',
        secondaryTextColor: '#e4e4e7',
        tertiaryColor: 'rgba(255, 255, 255, 0.03)',
        tertiaryBorderColor: '#3f3f46',
        tertiaryTextColor: '#e4e4e7',
        lineColor: '#71717a',
        textColor: '#f4f4f5',
        edgeLabelBackground: 'rgba(10, 10, 12, 0.72)',
        clusterBkg: 'rgba(255, 255, 255, 0.025)',
        clusterBorder: 'rgba(255, 255, 255, 0.14)',
        titleColor: '#f4f4f5',
        nodeBorder: '#52525b',
        defaultLinkColor: '#71717a',
        // Sequence diagram transparent glass palette
        actorBkg: 'rgba(24, 24, 27, 0.52)',
        actorBorder: '#52525b',
        actorTextColor: '#f4f4f5',
        actorLineColor: 'rgba(161, 161, 170, 0.42)',
        signalColor: '#a1a1aa',
        signalTextColor: '#e4e4e7',
        labelBoxBkgColor: 'rgba(24, 24, 27, 0.55)',
        labelBoxBorderColor: '#52525b',
        labelTextColor: '#f4f4f5',
        loopTextColor: '#d4d4d8',
        noteBkgColor: 'rgba(24, 24, 27, 0.44)',
        noteBorderColor: '#52525b',
        noteTextColor: '#e4e4e7',
        activationBkgColor: 'rgba(63, 63, 70, 0.48)',
        activationBorderColor: '#71717a',
        sequenceNumberColor: '#ffffff',
        // Charts / Mindmap / Timeline / Pie refined architectural accents
        pie1: '#3b82f6',
        pie2: '#6366f1',
        pie3: '#10b981',
        pie4: '#f59e0b',
        pie5: '#8b5cf6',
        pie6: '#06b6d4',
        pie7: '#ec4899',
        pie8: '#71717a',
        pieTitleTextColor: '#f4f4f5',
        pieSectionTextColor: '#f4f4f5',
        pieLegendTextColor: '#d4d4d8',
        pieStrokeColor: 'rgba(255, 255, 255, 0.12)',
        pieOuterStrokeColor: 'rgba(255, 255, 255, 0.16)',
        cScale0: 'rgba(39, 39, 46, 0.58)',
        cScale1: 'rgba(39, 39, 46, 0.46)',
        cScale2: 'rgba(30, 41, 59, 0.52)',
        cScale3: 'rgba(29, 43, 42, 0.52)',
        cScale4: 'rgba(41, 34, 53, 0.52)',
        cScale5: 'rgba(45, 36, 28, 0.52)',
        cScale6: 'rgba(31, 41, 55, 0.52)',
        cScale7: 'rgba(39, 39, 42, 0.52)',
        cScaleLabel0: '#f4f4f5',
        cScaleLabel1: '#f4f4f5',
        cScaleLabel2: '#e4e4e7',
        cScaleLabel3: '#e4e4e7',
        cScaleLabel4: '#e4e4e7',
        cScaleLabel5: '#e4e4e7',
        cScaleLabel6: '#e4e4e7',
        cScaleLabel7: '#e4e4e7',
        sectionBkgColor: 'rgba(255, 255, 255, 0.025)',
        altSectionBkgColor: 'rgba(255, 255, 255, 0.01)',
        gridColor: 'rgba(255, 255, 255, 0.09)',
        todayLineColor: '#3b82f6',
        taskBkgColor: 'rgba(39, 39, 42, 0.65)',
        taskBorderColor: '#71717a',
        taskTextColor: '#f4f4f5',
        taskTextOutsideColor: '#e4e4e7',
        activeTaskBkgColor: 'rgba(29, 78, 216, 0.72)',
        activeTaskBorderColor: '#3b82f6',
        doneTaskBkgColor: 'rgba(24, 24, 27, 0.55)',
        doneTaskBorderColor: '#52525b',
        critBkgColor: 'rgba(127, 29, 29, 0.72)',
        critBorderColor: '#ef4444',
        git0: '#3b82f6',
        git1: '#10b981',
        git2: '#8b5cf6',
        git3: '#f59e0b',
        git4: '#06b6d4',
        git5: '#ec4899',
        git6: '#71717a',
        git7: '#6366f1',
        gitBranchLabel0: '#f4f4f5',
        gitBranchLabel1: '#f4f4f5',
        gitBranchLabel2: '#f4f4f5',
        gitBranchLabel3: '#f4f4f5',
        commitLabelColor: '#e4e4e7',
        commitLabelBackground: 'rgba(24, 24, 27, 0.65)',
        xyChart: {
          backgroundColor: 'transparent',
          titleColor: '#f4f4f5',
          xAxisTitleColor: '#a1a1aa',
          yAxisTitleColor: '#a1a1aa',
          xAxisLabelColor: '#a1a1aa',
          yAxisLabelColor: '#a1a1aa',
          xAxisTickColor: '#52525b',
          yAxisTickColor: '#52525b',
          xAxisLineColor: '#52525b',
          yAxisLineColor: '#52525b',
          plotColorPalette: '#3b82f6,#10b981,#f59e0b,#8b5cf6,#06b6d4'
        }
      },
      themeCSS: `
        svg {
          background: transparent !important;
        }
        .node rect, .node circle, .node ellipse, .node polygon, .node path {
          stroke-width: 1.25px;
        }
        .node rect {
          rx: 8px;
          ry: 8px;
        }
        .cluster rect {
          rx: 12px;
          ry: 12px;
          stroke-width: 1px;
        }
        .edgePath .path {
          stroke-width: 1.35px;
        }
        .edgeLabel rect {
          rx: 4px;
          ry: 4px;
          opacity: 0.85;
        }
        .sequenceNumber {
          fill: #ffffff !important;
          font-weight: 600;
        }
        text.sequenceNumber + circle, circle.actor-man {
          stroke: #3b82f6;
        }
        g.messageLine0, g.messageLine1 {
          stroke: #a1a1aa;
        }
      `
    });
    mermaidInitialized = true;
  }
  return m;
}

function cleanupStrayMermaidErrorNodes(renderId: string) {
  if (typeof document === 'undefined') return;
  const stray = document.getElementById(renderId);
  if (stray && stray.parentElement === document.body) {
    stray.remove();
  }
  const strayD = document.getElementById(`d${renderId}`);
  if (strayD && strayD.parentElement === document.body) {
    strayD.remove();
  }
}

const DiagramNetworkIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="2.2" />
    <circle cx="12" cy="4.2" r="1.6" />
    <circle cx="19" cy="8.2" r="1.6" />
    <circle cx="19" cy="15.8" r="1.6" />
    <circle cx="12" cy="19.8" r="1.6" />
    <circle cx="5" cy="15.8" r="1.6" />
    <circle cx="5" cy="8.2" r="1.6" />
    <line x1="12" y1="9.8" x2="12" y2="5.8" />
    <line x1="13.9" y1="10.9" x2="17.6" y2="9" />
    <line x1="13.9" y1="13.1" x2="17.6" y2="15" />
    <line x1="12" y1="14.2" x2="12" y2="18.2" />
    <line x1="10.1" y1="13.1" x2="6.4" y2="15" />
    <line x1="10.1" y1="10.9" x2="6.4" y2="9" />
  </svg>
);

export const MermaidBlock: React.FC<MermaidBlockProps> = ({ code, isStreaming = false }) => {
  const { lang, dir, t } = useLanguage();
  const reactId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const renderCounterRef = useRef(0);

  const normalizedCode = useMemo(() => normalizeBaseMermaid(code), [code]);
  const diagramTypeLabel = useMemo(() => detectDiagramLabel(normalizedCode), [normalizedCode]);
  const localizedTypeLabel = useMemo(() => localizeDiagramType(diagramTypeLabel, lang), [diagramTypeLabel, lang]);

  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [renderError, setRenderError] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState<boolean>(true);
  const [showCode, setShowCode] = useState<boolean>(false);
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState<boolean>(false);
  const [downloadedFmt, setDownloadedFmt] = useState<string | null>(null);
  const [inlineZoom, setInlineZoom] = useState<number>(1);

  // Fullscreen interactive modal state
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [modalZoom, setModalZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStateRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0
  });
  const downloadMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!downloadMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(e.target as Node)) {
        setDownloadMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [downloadMenuOpen]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  useEffect(() => {
    if (!normalizedCode) {
      setIsRendering(false);
      return;
    }

    let cancelled = false;
    const debounceMs = isStreaming ? 320 : 60;

    const timer = setTimeout(async () => {
      if (cancelled) return;
      if (!svgMarkup) setIsRendering(true);

      const attemptRender = async (source: string): Promise<string> => {
        const mermaid = await getMermaid();
        const uniqueId = `lorph_mmd_${reactId}_${++renderCounterRef.current}`;
        try {
          const result = await mermaid.render(uniqueId, source);
          cleanupStrayMermaidErrorNodes(uniqueId);
          return result?.svg || '';
        } catch (err) {
          cleanupStrayMermaidErrorNodes(uniqueId);
          throw err;
        }
      };

      try {
        let renderedSvg = '';
        try {
          renderedSvg = await attemptRender(normalizedCode);
        } catch (firstErr) {
          const repaired = autoRepairMermaid(normalizedCode);
          if (repaired && repaired !== normalizedCode) {
            renderedSvg = await attemptRender(repaired);
          } else {
            throw firstErr;
          }
        }

        if (!cancelled && renderedSvg) {
          // Ensure clean responsive sizing while preserving aspect ratio
          const cleanSvg = renderedSvg.replace(/style="([^"]*)"/i, (m, styleContent) => {
            const sanitized = styleContent.replace(/background-color\s*:[^;]+;?/gi, '');
            return `style="${sanitized}"`;
          });
          setSvgMarkup(cleanSvg);
          setRenderError(null);
          setIsRendering(false);
        }
      } catch (err: any) {
        if (cancelled) return;
        if (isStreaming) {
          // During live streaming, stay calm and avoid flashing syntax errors on incomplete diagrams
          setRenderError(null);
        } else {
          setRenderError(err?.message || 'Unable to parse diagram syntax.');
          setIsRendering(false);
        }
      }
    }, debounceMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [normalizedCode, isStreaming, reactId]);

  const handleCopy = () => {
    navigator.clipboard.writeText(normalizedCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadSvg = () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lorph-diagram-${diagramTypeLabel.toLowerCase().replace(/\s+/g, '-')}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setDownloadMenuOpen(false);
    setDownloadedFmt('svg');
    setTimeout(() => setDownloadedFmt(null), 1800);
  };

  const handleDownloadPng = async () => {
    if (!svgMarkup) return;
    setDownloadMenuOpen(false);
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
      const svgEl = doc.querySelector('svg');
      if (!svgEl) return;

      let width = 1200;
      let height = 720;
      const viewBox = svgEl.getAttribute('viewBox');
      if (viewBox) {
        const parts = viewBox.split(/[\s,]+/).map(Number);
        if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
          width = Math.ceil(parts[2]);
          height = Math.ceil(parts[3]);
        }
      } else {
        const attrW = parseFloat(svgEl.getAttribute('width') || '');
        const attrH = parseFloat(svgEl.getAttribute('height') || '');
        if (!Number.isNaN(attrW) && attrW > 0) width = Math.ceil(attrW);
        if (!Number.isNaN(attrH) && attrH > 0) height = Math.ceil(attrH);
      }

      svgEl.setAttribute('width', String(width));
      svgEl.setAttribute('height', String(height));
      if (!svgEl.getAttribute('xmlns')) {
        svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      }

      const serialized = new XMLSerializer().serializeToString(svgEl);
      const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`;

      await new Promise<void>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const pad = 40;
          const scale = 2;
          const canvas = document.createElement('canvas');
          canvas.width = (width + pad * 2) * scale;
          canvas.height = (height + pad * 2) * scale;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas unavailable'));
            return;
          }
          ctx.scale(scale, scale);
          ctx.fillStyle = '#0d0d0e';
          ctx.fillRect(0, 0, width + pad * 2, height + pad * 2);
          ctx.drawImage(img, pad, pad, width, height);

          canvas.toBlob((blob) => {
            if (!blob) {
              reject(new Error('PNG export failed'));
              return;
            }
            const dlUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = dlUrl;
            a.download = `lorph-diagram-${diagramTypeLabel.toLowerCase().replace(/\s+/g, '-')}.png`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(dlUrl);
            setDownloadedFmt('png');
            setTimeout(() => setDownloadedFmt(null), 1800);
            resolve();
          }, 'image/png');
        };
        img.onerror = () => reject(new Error('SVG rasterization failed'));
        img.src = dataUrl;
      });
    } catch {
      handleDownloadSvg();
    }
  };

  const openFullscreen = () => {
    setModalZoom(1);
    setPan({ x: 0, y: 0 });
    setIsFullscreen(true);
  };

  const handleModalWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    setModalZoom((z) => Math.min(4, Math.max(0.25, Number((z + delta).toFixed(2)))));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragStateRef.current.active) return;
    setPan({
      x: dragStateRef.current.origX + (e.clientX - dragStateRef.current.startX),
      y: dragStateRef.current.origY + (e.clientY - dragStateRef.current.startY)
    });
  };

  const handlePointerUp = () => {
    dragStateRef.current.active = false;
  };

  return (
    <>
      <div
        dir={dir}
        className="my-5 rounded-2xl overflow-hidden border border-[#262626] bg-[#0a0a0a]/60 shadow-lg not-prose"
      >
        {/* Minimalist Dark Glass Header Bar */}
        <div className="flex items-center justify-between gap-2 px-3.5 sm:px-4 py-2.5 bg-[#262626]/40 backdrop-blur-sm border-b border-[#262626]">
          <div className="flex items-center gap-2 min-w-0">
            <DiagramNetworkIcon className="w-[18px] h-[18px] text-[#a3a3a3] shrink-0" />
            <span className="text-[13px] sm:text-sm font-medium text-[#fafafa] tracking-tight truncate">
              {t.mermaid.diagram}
            </span>
            {diagramTypeLabel !== 'Diagram' && (
              <span className="hidden xs:inline text-xs text-[#a3a3a3] font-normal truncate">
                · {localizedTypeLabel}
              </span>
            )}
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowCode((v) => !v);
                if (isCollapsed) setIsCollapsed(false);
              }}
              className={`p-1.5 rounded-lg transition-all duration-150 active:bg-white/20 active:text-white active:scale-95 touch-manipulation select-none cursor-pointer ${
                showCode
                  ? 'bg-white/10 text-[#fafafa]'
                  : 'text-[#a3a3a3] hover:text-[#fafafa] hover:bg-white/10'
              }`}
              title={showCode ? t.mermaid.showPreview : t.mermaid.viewSource}
              aria-label={showCode ? t.mermaid.showPreview : t.mermaid.viewSource}
            >
              {showCode ? <Eye size={15} /> : <Code2 size={15} />}
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="p-1.5 rounded-lg text-[#a3a3a3] hover:text-[#fafafa] hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 transition-all duration-150 touch-manipulation select-none cursor-pointer"
              title={t.mermaid.copySource}
              aria-label={t.mermaid.copySource}
            >
              {copied ? <Check size={15} className="text-[#34d399]" /> : <Copy size={15} />}
            </button>

            {svgMarkup && (
              <div className="relative" ref={downloadMenuRef}>
                <button
                  type="button"
                  onClick={() => setDownloadMenuOpen((v) => !v)}
                  className="p-1.5 rounded-lg text-[#a3a3a3] hover:text-[#fafafa] hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 transition-all duration-150 touch-manipulation select-none cursor-pointer"
                  title={t.mermaid.downloadDiagram}
                  aria-label={t.mermaid.downloadDiagram}
                >
                  {downloadedFmt ? (
                    <Check size={15} className="text-[#34d399]" />
                  ) : (
                    <Download size={15} />
                  )}
                </button>
                {downloadMenuOpen && (
                  <div className="absolute end-0 top-full mt-1.5 w-44 rounded-xl border border-[#262626] bg-[#111111] shadow-2xl p-1 z-30 animate-fade-in flex flex-col gap-0.5">
                    <button
                      type="button"
                      onClick={handleDownloadSvg}
                      className="w-full text-start px-2.5 py-1.5 text-xs text-[#fafafa] hover:bg-white/5 active:bg-white/15 active:text-white active:scale-[0.98] rounded-lg transition-all duration-150 touch-manipulation cursor-pointer"
                    >
                      {t.mermaid.downloadSvg}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadPng}
                      className="w-full text-start px-2.5 py-1.5 text-xs text-[#fafafa] hover:bg-white/5 active:bg-white/15 active:text-white active:scale-[0.98] rounded-lg transition-all duration-150 touch-manipulation cursor-pointer"
                    >
                      {t.mermaid.downloadPng}
                    </button>
                  </div>
                )}
              </div>
            )}

            {svgMarkup && (
              <button
                type="button"
                onClick={openFullscreen}
                className="p-1.5 rounded-lg text-[#a3a3a3] hover:text-[#fafafa] hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 transition-all duration-150 touch-manipulation select-none cursor-pointer"
                title={t.mermaid.expandFullscreen}
                aria-label={t.mermaid.expandFullscreen}
              >
                <Maximize2 size={15} />
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsCollapsed((v) => !v)}
              className="p-1.5 rounded-lg text-[#a3a3a3] hover:text-[#fafafa] hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 transition-all duration-150 touch-manipulation select-none cursor-pointer"
              title={isCollapsed ? t.mermaid.expandDiagram : t.mermaid.collapseDiagram}
              aria-label={isCollapsed ? t.mermaid.expandDiagram : t.mermaid.collapseDiagram}
            >
              {isCollapsed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
            </button>
          </div>
        </div>

        {/* Transparent Body (Kept strictly LTR for SVG graph & code integrity) */}
        {!isCollapsed && (
          <div className="relative bg-transparent">
            {showCode || renderError ? (
              <div>
                {renderError && !showCode && (
                  <div dir={dir} className="px-4 py-2 text-xs text-zinc-400 bg-white/[0.02] border-b border-white/[0.06] flex items-center justify-between gap-2">
                    <span>{t.mermaid.fallbackBanner}</span>
                  </div>
                )}
                <div dir="ltr">
                  <SyntaxHighlighter
                    language="mermaid"
                    style={oneDark}
                    customStyle={{
                      margin: 0,
                      padding: '1rem 1.25rem',
                      background: 'transparent',
                      fontSize: '0.825rem',
                      lineHeight: 1.6
                    }}
                    wrapLongLines
                  >
                    {normalizedCode}
                  </SyntaxHighlighter>
                </div>
              </div>
            ) : svgMarkup ? (
              <div dir="ltr" className="relative group/diagram">
                <div className="overflow-x-auto overflow-y-hidden overscroll-y-auto custom-scrollbar-x p-4 sm:p-6">
                  <div
                    className="flex items-center justify-center min-h-[160px] transition-transform duration-150 ease-out origin-top [&_svg]:max-w-full [&_svg]:h-auto [&_svg]:select-none"
                    style={{
                      transform: inlineZoom === 1 ? undefined : `scale(${inlineZoom})`,
                      transformOrigin: 'top center'
                    }}
                    dangerouslySetInnerHTML={{ __html: svgMarkup }}
                  />
                </div>

                {/* Subtle transparent floating zoom bar */}
                <div className="absolute bottom-2.5 right-2.5 flex items-center gap-0.5 rounded-lg border border-[#262626] bg-black/60 backdrop-blur-md px-1 py-0.5 opacity-85 sm:opacity-0 sm:group-hover/diagram:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
                  <button
                    type="button"
                    onClick={() => setInlineZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                    className="p-1 text-[#a3a3a3] hover:text-[#fafafa] hover:bg-white/10 active:bg-white/20 active:text-white active:scale-90 rounded transition-all duration-150 touch-manipulation select-none cursor-pointer"
                    title={t.mermaid.zoomOut}
                    aria-label={t.mermaid.zoomOut}
                  >
                    <Minus size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setInlineZoom(1)}
                    className="px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-[#a3a3a3] hover:text-[#fafafa] hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 rounded transition-all duration-150 touch-manipulation select-none cursor-pointer"
                    title={t.mermaid.resetZoom}
                  >
                    {Math.round(inlineZoom * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() => setInlineZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
                    className="p-1 text-[#a3a3a3] hover:text-[#fafafa] hover:bg-white/10 active:bg-white/20 active:text-white active:scale-90 rounded transition-all duration-150 touch-manipulation select-none cursor-pointer"
                    title={t.mermaid.zoomIn}
                    aria-label={t.mermaid.zoomIn}
                  >
                    <Plus size={12} />
                  </button>
                </div>
              </div>
            ) : (
              <div dir={dir} className="px-5 py-10 flex flex-col items-center justify-center gap-2.5 text-zinc-500 min-h-[160px]">
                <div className="w-6 h-6 rounded-full border border-zinc-700 border-t-zinc-300 animate-spin" />
                <span className="text-xs tracking-wide">
                  {isRendering ? t.mermaid.rendering(localizedTypeLabel) : t.mermaid.preparing}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Fullscreen Interactive Lightbox */}
      {isFullscreen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir={dir}
            className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-xl flex flex-col animate-fade-in"
            role="dialog"
            aria-modal="true"
            aria-label={`${t.mermaid.diagram} · ${localizedTypeLabel}`}
          >
            {/* Lightbox Header */}
            <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-[#111111]/85 backdrop-blur-md border-b border-[#262626] shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <DiagramNetworkIcon className="w-4 h-4 text-[#a3a3a3] shrink-0" />
                <span className="text-sm font-medium text-[#fafafa] truncate">{t.mermaid.diagram}</span>
                {diagramTypeLabel !== 'Diagram' && (
                  <span className="text-xs text-[#a3a3a3] truncate">· {localizedTypeLabel}</span>
                )}
              </div>

              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                <div dir="ltr" className="flex items-center gap-0.5 rounded-lg border border-[#262626] bg-white/[0.04] px-1 py-0.5 me-1">
                  <button
                    type="button"
                    onClick={() => setModalZoom((z) => Math.max(0.25, Number((z - 0.2).toFixed(2))))}
                    className="p-1.5 text-[#a3a3a3] hover:text-[#fafafa] hover:bg-white/10 active:bg-white/20 active:text-white active:scale-90 rounded transition-all duration-150 touch-manipulation select-none cursor-pointer"
                    title={t.mermaid.zoomOut}
                    aria-label={t.mermaid.zoomOut}
                  >
                    <Minus size={14} />
                  </button>
                  <span className="px-1.5 text-xs font-mono tabular-nums text-[#fafafa] min-w-[46px] text-center">
                    {Math.round(modalZoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setModalZoom((z) => Math.min(4, Number((z + 0.2).toFixed(2))))}
                    className="p-1.5 text-[#a3a3a3] hover:text-[#fafafa] hover:bg-white/10 active:bg-white/20 active:text-white active:scale-90 rounded transition-all duration-150 touch-manipulation select-none cursor-pointer"
                    title={t.mermaid.zoomIn}
                    aria-label={t.mermaid.zoomIn}
                  >
                    <Plus size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setModalZoom(1);
                      setPan({ x: 0, y: 0 });
                    }}
                    className="p-1.5 text-[#a3a3a3] hover:text-[#fafafa] hover:bg-white/10 active:bg-white/20 active:text-white active:scale-90 rounded transition-all duration-150 touch-manipulation select-none cursor-pointer"
                    title={t.mermaid.resetView}
                    aria-label={t.mermaid.resetView}
                  >
                    <RotateCcw size={13} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleCopy}
                  className="p-2 rounded-lg text-[#a3a3a3] hover:text-[#fafafa] hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 transition-all duration-150 touch-manipulation select-none cursor-pointer"
                  title={t.mermaid.copySource}
                >
                  {copied ? <Check size={15} className="text-[#34d399]" /> : <Copy size={15} />}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSvg}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#a3a3a3] hover:text-[#fafafa] bg-white/5 hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 border border-transparent hover:border-[#262626] transition-all duration-150 touch-manipulation select-none cursor-pointer"
                >
                  SVG
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#a3a3a3] hover:text-[#fafafa] bg-white/5 hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 border border-transparent hover:border-[#262626] transition-all duration-150 touch-manipulation select-none cursor-pointer"
                >
                  PNG
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullscreen(false)}
                  className="p-2 rounded-lg text-[#a3a3a3] hover:text-[#fafafa] hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 transition-all duration-150 touch-manipulation select-none cursor-pointer ms-1"
                  title={t.mermaid.closeFullscreen}
                  aria-label={t.mermaid.closeFullscreen}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Interactive Pan/Zoom Stage (Kept LTR for clean diagram coordinates) */}
            <div
              dir="ltr"
              className="flex-1 overflow-hidden flex items-center justify-center cursor-grab active:cursor-grabbing select-none p-6"
              onWheel={handleModalWheel}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            >
              <div
                className="transition-transform duration-75 ease-out [&_svg]:max-w-[90vw] [&_svg]:max-h-[82vh] [&_svg]:h-auto"
                style={{
                  transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${modalZoom})`
                }}
                dangerouslySetInnerHTML={{ __html: svgMarkup }}
              />
            </div>

            <div className="px-4 py-2 text-center text-[11px] text-zinc-500 border-t border-white/[0.08] bg-white/[0.02] shrink-0">
              {t.mermaid.lightboxHint}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
