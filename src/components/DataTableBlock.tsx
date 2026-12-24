import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Table, Copy, Check, Download, ChevronDown, FileSpreadsheet, FileText, FileCode, Maximize2, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

interface DataTableBlockProps {
  children: React.ReactNode;
}

function extractReactText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractReactText).join(' ');
  if (React.isValidElement(node) && (node.props as any)?.children !== undefined) {
    return extractReactText((node.props as any).children);
  }
  return '';
}

function detectRtlText(node: React.ReactNode): boolean {
  const text = extractReactText(node);
  const arabicMatches = text.match(/[\u0600-\u06FF]/g);
  const latinMatches = text.match(/[A-Za-z]/g);
  const arCount = arabicMatches ? arabicMatches.length : 0;
  const laCount = latinMatches ? latinMatches.length : 0;
  return arCount > 0 && arCount >= laCount * 0.25;
}

export const DataTableBlock: React.FC<DataTableBlockProps> = ({ children }) => {
  const { dir, t } = useLanguage();
  const isTableRtl = useMemo(() => detectRtlText(children), [children]);
  const [isCopied, setIsCopied] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [exportSuccess, setExportSuccess] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const modalContainerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const modalMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuRef.current && !menuRef.current.contains(target) && (!modalMenuRef.current || !modalMenuRef.current.contains(target))) {
        setIsExportOpen(false);
      }
    };
    if (isExportOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isExportOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen]);

  const extractTableData = (): string[][] => {
    const activeContainer = isFullscreen ? modalContainerRef.current : containerRef.current;
    if (!activeContainer) return [];
    const table = activeContainer.querySelector('table');
    if (!table) return [];

    const rows: string[][] = [];
    const trElements = table.querySelectorAll('tr');
    trElements.forEach(tr => {
      const row: string[] = [];
      const cells = tr.querySelectorAll('th, td');
      cells.forEach(cell => {
        row.push((cell.textContent || '').trim());
      });
      if (row.length > 0) {
        rows.push(row);
      }
    });
    return rows;
  };

  const handleCopy = () => {
    const rows = extractTableData();
    if (rows.length === 0) return;

    // Convert to Markdown format
    const header = rows[0];
    const dataRows = rows.slice(1);
    const mdLines = [
      `| ${header.join(' | ')} |`,
      `| ${header.map(() => '---').join(' | ')} |`,
      ...dataRows.map(r => `| ${r.join(' | ')} |`)
    ];

    navigator.clipboard.writeText(mdLines.join('\n'));
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const triggerDownload = (content: string, filename: string, mimeType: string) => {
    // Prepend UTF-8 BOM (\uFEFF) for text/spreadsheet exports to guarantee pristine Arabic character rendering
    const shouldPrependBom = !filename.endsWith('.xlsx');
    const payload = shouldPrependBom ? '\uFEFF' + content : content;
    const blob = new Blob([payload], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setIsExportOpen(false);
    setExportSuccess(true);
    setTimeout(() => setExportSuccess(false), 2000);
  };

  const exportAsCsv = () => {
    const rows = extractTableData();
    if (rows.length === 0) return;
    const csvContent = rows.map(row => 
      row.map(val => `"${val.replace(/"/g, '""')}"`).join(',')
    ).join('\n');
    triggerDownload(csvContent, 'data-table.csv', 'text/csv;charset=utf-8;');
  };

  const exportAsTsv = () => {
    const rows = extractTableData();
    if (rows.length === 0) return;
    const tsvContent = rows.map(row => 
      row.map(val => val.replace(/\t/g, ' ')).join('\t')
    ).join('\n');
    triggerDownload(tsvContent, 'data-table.tsv', 'text/tab-separated-values;charset=utf-8;');
  };

  const exportAsMarkdown = () => {
    const rows = extractTableData();
    if (rows.length === 0) return;
    const header = rows[0];
    const dataRows = rows.slice(1);
    const mdLines = [
      `| ${header.join(' | ')} |`,
      `| ${header.map(() => '---').join(' | ')} |`,
      ...dataRows.map(r => `| ${r.join(' | ')} |`)
    ];
    triggerDownload(mdLines.join('\n'), 'data-table.md', 'text/markdown;charset=utf-8;');
  };

  const exportAsExcel = () => {
    const rows = extractTableData();
    if (rows.length === 0) return;

    // Standard SpreadsheetML XML compatible with all Excel versions
    const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="Sheet1">
  <Table>
   ${rows.map(r => `<Row>${r.map(c => `<Cell><Data ss:Type="String">${c.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</Data></Cell>`).join('')}</Row>`).join('\n   ')}
  </Table>
 </Worksheet>
</Workbook>`;
    triggerDownload(xml, 'data-table.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  };

  const actionButtonClass =
    'h-7 inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1 text-xs font-medium bg-white/5 hover:bg-white/10 active:bg-white/20 active:text-white active:border-white/25 active:scale-95 border border-transparent hover:border-[#262626] rounded-lg text-[#a3a3a3] hover:text-[#fafafa] transition-all duration-150 touch-manipulation select-none cursor-pointer shrink-0';

  const renderExportMenu = (ref: React.RefObject<HTMLDivElement | null>) => (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setIsExportOpen(!isExportOpen)}
        className={actionButtonClass}
        title={t.dataTable.exportTooltip}
      >
        {exportSuccess ? (
          <Check size={13} className="text-[#34d399] shrink-0" />
        ) : (
          <Download size={13} className="shrink-0" />
        )}
        <span>{t.common.export}</span>
        <ChevronDown size={12} className={`transition-transform duration-200 ${isExportOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Format Selection Dropdown */}
      {isExportOpen && (
        <div className="absolute end-0 top-full mt-1.5 w-44 bg-[#111111] border border-[#262626] rounded-xl shadow-2xl p-1 z-50 animate-fade-in flex flex-col gap-0.5">
          <button
            type="button"
            onClick={exportAsCsv}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-[#fafafa] hover:bg-white/5 active:bg-white/15 active:text-white active:scale-[0.98] rounded-lg text-start transition-all duration-150 touch-manipulation select-none cursor-pointer"
          >
            <FileText size={14} className="text-[#60a5fa] shrink-0" />
            <span>CSV (.csv)</span>
          </button>
          <button
            type="button"
            onClick={exportAsExcel}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-[#fafafa] hover:bg-white/5 active:bg-white/15 active:text-white active:scale-[0.98] rounded-lg text-start transition-all duration-150 touch-manipulation select-none cursor-pointer"
          >
            <FileSpreadsheet size={14} className="text-[#34d399] shrink-0" />
            <span>Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={exportAsMarkdown}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-[#fafafa] hover:bg-white/5 active:bg-white/15 active:text-white active:scale-[0.98] rounded-lg text-start transition-all duration-150 touch-manipulation select-none cursor-pointer"
          >
            <FileCode size={14} className="text-[#c084fc] shrink-0" />
            <span>Markdown (.md)</span>
          </button>
          <button
            type="button"
            onClick={exportAsTsv}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-[#fafafa] hover:bg-white/5 active:bg-white/15 active:text-white active:scale-[0.98] rounded-lg text-start transition-all duration-150 touch-manipulation select-none cursor-pointer"
          >
            <FileText size={14} className="text-[#fbbf24] shrink-0" />
            <span>TSV (.tsv)</span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      <div ref={containerRef} className="my-6 w-full max-w-full min-w-0 not-prose rounded-2xl border border-[#262626] bg-[#0a0a0a]/60 overflow-hidden shadow-lg">
        {/* Table Action Bar */}
        <div dir={dir} className="flex items-center justify-between gap-2 flex-wrap px-3 sm:px-4 py-2 sm:py-2.5 bg-[#262626]/40 border-b border-[#262626] text-xs text-[#a3a3a3]">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <Table size={14} className="text-[#a3a3a3] shrink-0" />
            <span className="text-xs font-medium text-[#a3a3a3] tracking-tight truncate">{t.dataTable.title}</span>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 relative shrink-0">
            {/* Copy Button */}
            <button
              type="button"
              onClick={handleCopy}
              className={actionButtonClass}
              title={t.dataTable.copyTooltip}
            >
              {isCopied ? (
                <>
                  <Check size={13} className="text-[#34d399] shrink-0" />
                  <span>{t.common.copied}</span>
                </>
              ) : (
                <>
                  <Copy size={13} className="shrink-0" />
                  <span>{t.common.copy}</span>
                </>
              )}
            </button>

            {/* Export Dropdown */}
            {renderExportMenu(menuRef)}

            {/* Fullscreen Expand Button */}
            <button
              type="button"
              onClick={() => setIsFullscreen(true)}
              className="h-7 w-7 inline-flex items-center justify-center text-xs bg-white/5 hover:bg-white/10 active:bg-white/20 active:text-white active:border-white/25 active:scale-95 border border-transparent hover:border-[#262626] rounded-lg text-[#a3a3a3] hover:text-[#fafafa] transition-all duration-150 touch-manipulation select-none cursor-pointer"
              title={t.dataTable.fullscreenTooltip}
            >
              <Maximize2 size={13} className="shrink-0" />
            </button>
          </div>
        </div>

        {/* Table Content — flush edge-to-edge inside rounded card; horizontal scroll only with explicit vertical wheel pass-through */}
        <div
          onWheel={(e) => {
            const absY = Math.abs(e.deltaY);
            const absX = Math.abs(e.deltaX);
            if (!e.shiftKey && absY > absX && absY > 0) {
              const target = e.currentTarget;
              let parent = target.parentElement;
              while (parent) {
                const style = window.getComputedStyle(parent);
                const overflowY = style.overflowY;
                if ((overflowY === 'auto' || overflowY === 'scroll') && parent.scrollHeight > parent.clientHeight + 1) {
                  parent.scrollTop += e.deltaY;
                  e.preventDefault();
                  return;
                }
                parent = parent.parentElement;
              }
            }
          }}
          className="w-full max-w-full overflow-x-auto overflow-y-clip overscroll-y-auto custom-scrollbar-x"
        >
          <table dir={isTableRtl ? 'rtl' : 'ltr'} className={`lorph-data-table-inline w-max min-w-full text-sm border-collapse ${isTableRtl ? 'text-right' : 'text-left'}`}>
            {children}
          </table>
        </div>
      </div>

      {/* Fullscreen Table Modal Mounted via Portal */}
      {isFullscreen && typeof document !== 'undefined' && createPortal(
        <div dir={dir} className="fixed inset-0 z-[200] bg-[#060607] flex flex-col p-4 md:p-6 overflow-hidden animate-fade-in select-text">
          {/* Fullscreen Header */}
          <div className="flex items-center justify-between pb-3.5 border-b border-[#262626] mb-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <Table size={15} className="text-[#a3a3a3] shrink-0" />
              <span className="text-sm font-medium text-[#fafafa] tracking-tight">{t.dataTable.title}</span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopy}
                className={actionButtonClass}
                title={t.dataTable.copyTooltip}
              >
                {isCopied ? (
                  <>
                    <Check size={13} className="text-[#34d399] shrink-0" />
                    <span>{t.common.copied}</span>
                  </>
                ) : (
                  <>
                    <Copy size={13} className="shrink-0" />
                    <span>{t.common.copy}</span>
                  </>
                )}
              </button>

              {renderExportMenu(modalMenuRef)}

              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                className="h-7 w-7 inline-flex items-center justify-center text-xs bg-white/5 hover:bg-white/10 active:bg-white/20 active:text-white active:border-white/25 active:scale-95 border border-transparent hover:border-[#262626] rounded-lg text-[#a3a3a3] hover:text-[#fafafa] transition-all duration-150 touch-manipulation select-none cursor-pointer ms-0.5"
                title={t.dataTable.closeFullscreenTooltip}
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {/* Fullscreen Content Area */}
          <div ref={modalContainerRef} className="flex-1 overflow-auto custom-scrollbar rounded-2xl bg-[#0a0a0a]/60 border border-[#262626]">
            <table dir={isTableRtl ? 'rtl' : 'ltr'} className={`lorph-data-table-fullscreen w-max min-w-full text-sm border-collapse ${isTableRtl ? 'text-right' : 'text-left'}`}>
              {children}
            </table>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};
