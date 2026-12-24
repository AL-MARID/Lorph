import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { Check, Copy, Download, FileText, WrapText } from 'lucide-react';
import { DataTableBlock } from './DataTableBlock';
import { HeroVideoDialog } from './HeroVideoDialog';
import { MermaidBlock, isLikelyMermaidCode } from './MermaidBlock';
import { useLanguage } from '../i18n/LanguageContext';

interface MarkdownRendererProps {
  content: string;
  isStreaming?: boolean;
  compact?: boolean;
  enableAutoRtl?: boolean;
  plainLinks?: boolean;
}

function extractPlainText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractPlainText).join('');
  if (React.isValidElement(node) && (node.props as any)?.children !== undefined) {
    return extractPlainText((node.props as any).children);
  }
  return '';
}

function getTextDir(children: React.ReactNode): 'rtl' | 'ltr' | 'auto' {
  const raw = extractPlainText(children).replace(/https?:\/\/\S+/g, '').trim();
  if (!raw) return 'auto';
  const firstStrong = raw.match(/[\u0600-\u06FFA-Za-z]/);
  const arCount = (raw.match(/[\u0600-\u06FF]/g) || []).length;
  const laCount = (raw.match(/[A-Za-z]/g) || []).length;
  if (firstStrong && /[\u0600-\u06FF]/.test(firstStrong[0]) && arCount >= 1) {
    return 'rtl';
  }
  if (arCount > 0 && arCount >= laCount * 0.45) {
    return 'rtl';
  }
  if (laCount > 0) return 'ltr';
  return 'auto';
}

function renderTextWithBreaks(nodes: React.ReactNode): React.ReactNode {
  return React.Children.map(nodes, (child, cIdx) => {
    if (typeof child === 'string') {
      if (!/<br\s*\/?>/i.test(child)) return child;
      const parts = child.split(/<br\s*\/?>/gi);
      return parts.map((part, pIdx) => (
        <React.Fragment key={`br-${cIdx}-${pIdx}`}>
          {part}
          {pIdx < parts.length - 1 && <br />}
        </React.Fragment>
      ));
    }
    if (React.isValidElement(child) && (child.props as any)?.children !== undefined) {
      return React.cloneElement(child as React.ReactElement<any>, {
        children: renderTextWithBreaks((child.props as any).children)
      });
    }
    return child;
  });
}

interface DocumentCitationCardProps {
  url: string;
  title: string;
}

const DocumentCitationCard: React.FC<DocumentCitationCardProps> = ({ url, title }) => {
  const { t } = useLanguage();
  const [downloaded, setDownloaded] = useState(false);

  // Extract clean file type
  const lowerUrl = url.toLowerCase();
  let ext = 'DOC';
  let badgeColor = 'text-purple-400 bg-purple-500/10 border-purple-500/25';
  let typeLabel = t.markdown.document;

  if (lowerUrl.includes('.pdf') || title.toLowerCase().includes('pdf')) {
    ext = 'PDF';
    badgeColor = 'text-rose-400 bg-rose-500/10 border-rose-500/25';
    typeLabel = t.markdown.pdfDocument;
  } else if (lowerUrl.includes('.docx') || lowerUrl.includes('.doc') || title.toLowerCase().includes('word')) {
    ext = 'DOCX';
    badgeColor = 'text-blue-400 bg-blue-500/10 border-blue-500/25';
    typeLabel = t.markdown.wordDocument;
  } else if (lowerUrl.includes('.xlsx') || lowerUrl.includes('.xls') || lowerUrl.includes('.csv')) {
    ext = 'SHEET';
    badgeColor = 'text-emerald-400 bg-emerald-500/10 border-emerald-500/25';
    typeLabel = t.markdown.spreadsheetData;
  } else if (lowerUrl.includes('.pptx') || lowerUrl.includes('.ppt')) {
    ext = 'SLIDES';
    badgeColor = 'text-amber-400 bg-amber-500/10 border-amber-500/25';
    typeLabel = t.markdown.presentation;
  } else if (lowerUrl.includes('arxiv') || lowerUrl.includes('doi.org')) {
    ext = 'PAPER';
    badgeColor = 'text-rose-400 bg-rose-500/10 border-rose-500/25';
    typeLabel = t.markdown.researchPaper;
  }

  let domain = '';
  try {
    domain = new URL(url).hostname.replace(/^www\./, '');
  } catch (e) {
    domain = 'archive';
  }

  // Clean title (remove leading decorative prefix or "Document:")
  const cleanTitle = title
    .replace(/^📄\s*/, '')
    .replace(/^(Document|Paper|File):\s*/i, '')
    .trim() || t.markdown.fromDomain(typeLabel, domain);

  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      const urlFileName = url.split('/').pop()?.split('?')[0] || `${cleanTitle.replace(/[^\w\s-]/g, '').trim()}.${ext.toLowerCase()}`;
      const proxyDownloadUrl = `/api/download-proxy?url=${encodeURIComponent(url)}&filename=${encodeURIComponent(urlFileName)}`;
      
      const iframe = document.createElement('iframe');
      iframe.style.display = 'none';
      iframe.src = proxyDownloadUrl;
      document.body.appendChild(iframe);
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 15000);

      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 2500);
    } catch (err) {
      window.open(url, '_blank');
    }
  };

  return (
    <div className="w-full max-w-xl my-3 p-3 rounded-2xl border border-white/10 hover:border-white/20 bg-transparent transition-all flex items-center justify-between gap-3 group/doc not-prose">
      <a 
        href={url} 
        target="_blank" 
        rel="noopener noreferrer" 
        className="flex items-center gap-3 min-w-0 flex-1 no-underline cursor-pointer"
        title={url}
      >
        <div className={`w-11 h-11 rounded-xl flex flex-col items-center justify-center shrink-0 border ${badgeColor} transition-transform group-hover/doc:scale-105`}>
          <FileText className="w-4 h-4 mb-0.5" />
          <span className="text-[9px] font-bold font-mono uppercase tracking-wider">{ext}</span>
        </div>
        <div className="min-w-0 flex-1 text-start">
          <div dir="auto" className="text-sm font-semibold text-foreground group-hover/doc:text-blue-400 transition-colors truncate">
            {cleanTitle}
          </div>
          <div className="text-[11px] text-muted-foreground flex items-center gap-2 mt-0.5 truncate">
            <span dir="ltr" className="font-medium text-foreground/70 truncate [unicode-bidi:isolate]">{domain}</span>
            <span className="shrink-0">·</span>
            <span className="shrink-0">{typeLabel}</span>
          </div>
        </div>
      </a>

      <button
        type="button"
        onClick={handleDownload}
        title={downloaded ? t.markdown.downloaded : t.markdown.downloadType(typeLabel)}
        className="w-9 h-9 rounded-xl flex items-center justify-center transition-all shrink-0 cursor-pointer border border-white/10 hover:border-white/20 bg-transparent text-muted-foreground hover:text-foreground active:scale-95"
      >
        {downloaded ? (
          <Check size={16} className="text-emerald-400" />
        ) : (
          <Download size={16} className="transition-transform group-hover/doc:translate-y-0.5" />
        )}
      </button>
    </div>
  );
};

const REMARK_PLUGINS = [remarkGfm];

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  isStreaming = false,
  compact = false,
  enableAutoRtl = true,
  plainLinks = false,
}) => {
  const { t } = useLanguage();
  const renderedVideos = new Set<string>();
  const resolveDir = (children: React.ReactNode): 'rtl' | 'ltr' | 'auto' | undefined =>
    enableAutoRtl ? getTextDir(children) : undefined;
  // Strip explicit related questions sections, partial streaming marker prefixes, and question tags; NEVER strip C++ operators (e.g. std::cout <<)
  const cleanContent = React.useMemo(() => {
    return (content || '')
      .replace(/\n\s*(?:---|===)?\s*(?:RELATED_QUESTIONS|FOLLOW_UP_QUESTIONS)[\s\S]*$/i, '')
      .replace(/\n\s*(?:-{2,3}|={2,3})\s*(?:R(?:E(?:L(?:A(?:T(?:E(?:D(?:_(?:Q(?:U(?:E(?:S(?:T(?:I(?:O(?:N(?:S)?)?)?)?)?)?)?)?)?)?)?)?)?)?)?)?|F(?:O(?:L(?:L(?:O(?:W(?:_[\w]*)?)?)?)?)?)?)\s*$/i, '')
      .replace(/<<[^\n<>]{3,180}>>/g, '')
      .replace(/\n\s*<<[^\n<>]{0,180}$/, '')
      .trim();
  }, [content]);

  return (
    <div
      className={`${
        compact
          ? 'prose prose-sm prose-p:my-1.5 prose-headings:my-2 prose-ul:my-1.5 prose-ol:my-1.5 prose-li:my-0.5 text-xs sm:text-[13px] text-muted-foreground/90'
          : 'prose prose-p:leading-relaxed text-foreground'
      } dark:prose-invert prose-pre:p-0 min-w-0 w-full max-w-none break-words ${enableAutoRtl ? 'lorph-prose' : ''}`}
    >
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        components={{
          p({ node, children, ...props }: any) {
            const astChildren = Array.isArray(node?.children) ? node.children : [];
            const hasMediaOrDocLink = astChildren.some((c: any) => {
              if (c?.type === 'element' && c?.tagName === 'img') return true;
              if (c?.type === 'element' && c?.tagName === 'a' && typeof c?.properties?.href === 'string') {
                const h = c.properties.href.toLowerCase();
                return (
                  h.includes('youtube.com/watch') ||
                  h.includes('youtu.be/') ||
                  h.includes('youtube.com/embed/') ||
                  /\.(pdf|docx|xlsx|pptx|csv)($|\?)/i.test(h) ||
                  h.includes('arxiv.org/pdf/')
                );
              }
              return false;
            });
            if (hasMediaOrDocLink && !plainLinks) {
              return <div className="my-2 w-full" {...props}>{renderTextWithBreaks(children)}</div>;
            }
            const dir = resolveDir(children);
            return (
              <p dir={dir} className={dir === 'rtl' ? 'text-right' : dir === 'ltr' ? 'text-left' : undefined} {...props}>
                {renderTextWithBreaks(children)}
              </p>
            );
          },
          h1({ children, ...props }: any) {
            const dir = resolveDir(children);
            return (
              <h1 dir={dir} className={dir === 'rtl' ? 'text-right' : dir === 'ltr' ? 'text-left' : undefined} {...props}>
                {children}
              </h1>
            );
          },
          h2({ children, ...props }: any) {
            const dir = resolveDir(children);
            return (
              <h2 dir={dir} className={dir === 'rtl' ? 'text-right' : dir === 'ltr' ? 'text-left' : undefined} {...props}>
                {children}
              </h2>
            );
          },
          h3({ children, ...props }: any) {
            const dir = resolveDir(children);
            return (
              <h3 dir={dir} className={dir === 'rtl' ? 'text-right' : dir === 'ltr' ? 'text-left' : undefined} {...props}>
                {children}
              </h3>
            );
          },
          h4({ children, ...props }: any) {
            const dir = resolveDir(children);
            return (
              <h4 dir={dir} className={dir === 'rtl' ? 'text-right' : dir === 'ltr' ? 'text-left' : undefined} {...props}>
                {children}
              </h4>
            );
          },
          ul({ children, ...props }: any) {
            const dir = resolveDir(children);
            return (
              <ul dir={dir} className={`list-disc space-y-1.5 ${dir === 'rtl' ? 'text-right' : dir === 'ltr' ? 'text-left' : ''}`} {...props}>
                {children}
              </ul>
            );
          },
          ol({ children, ...props }: any) {
            const dir = resolveDir(children);
            return (
              <ol dir={dir} className={`list-decimal space-y-1.5 ${dir === 'rtl' ? 'text-right' : dir === 'ltr' ? 'text-left' : ''}`} {...props}>
                {children}
              </ol>
            );
          },
          li({ node, children, ...props }: any) {
            const astStr = JSON.stringify(node?.children || []);
            const containsMediaOrDoc =
              /\.(pdf|docx|xlsx|pptx|csv)/i.test(astStr) ||
              /youtube\.com|youtu\.be|arxiv\.org\/pdf|"tagName":"img"/i.test(astStr);
            const dir = resolveDir(children);
            return (
              <li
                dir={dir}
                className={`${containsMediaOrDoc ? 'list-none px-0 ' : ''}${dir === 'rtl' ? 'text-right' : dir === 'ltr' ? 'text-left' : ''}`.trim() || undefined}
                {...props}
              >
                {renderTextWithBreaks(children)}
              </li>
            );
          },
          blockquote({ children, ...props }: any) {
            const dir = resolveDir(children);
            return (
              <blockquote
                dir={dir}
                className={
                  dir === 'rtl'
                    ? 'border-r-2 border-l-0 border-white/20 pr-4 pl-0 text-right not-italic'
                    : 'border-l-2 border-white/20 pl-4 text-left not-italic'
                }
                {...props}
              >
                {children}
              </blockquote>
            );
          },
          a({ node, href, children, ...props }: any) {
            if (!href) return <a {...props}>{children}</a>;
            if (plainLinks) {
              return (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  dir="auto"
                  className="text-foreground/75 underline decoration-white/25 hover:text-foreground break-all [unicode-bidi:isolate]"
                  {...props}
                >
                  {children}
                </a>
              );
            }
            
            // Check if it's a YouTube video link
            const isYouTube = href.includes('youtube.com/watch') || href.includes('youtu.be/') || href.includes('youtube.com/embed/');
            if (isYouTube) {
              let videoId = '';
              try {
                const url = new URL(href);
                if (href.includes('youtu.be/')) {
                  videoId = url.pathname.slice(1).split(/[?#]/)[0];
                } else if (href.includes('youtube.com/embed/')) {
                  videoId = url.pathname.replace('/embed/', '').split(/[?#]/)[0];
                } else {
                  videoId = url.searchParams.get('v') || '';
                }
              } catch (e) {}

              if (videoId) {
                if (renderedVideos.has(videoId)) {
                  // Suppress duplicate video player if the same video was already featured in this report
                  return null;
                }
                renderedVideos.add(videoId);
                const thumbUrl = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
                const extractedTitle = extractPlainText(children)
                  .replace(/^(Watch Video|Video):\s*/i, '')
                  .trim();
                const linkTitle = extractedTitle || t.markdown.watchOnYoutube;
                return (
                  <HeroVideoDialog 
                    videoSrc={`https://www.youtube.com/watch?v=${videoId}`}
                    thumbnailSrc={thumbUrl}
                    thumbnailAlt={linkTitle}
                  />
                );
              }
            }

            // Retain and sanitize Chrome scroll-to-text fragments (#:~:text=) so they work 100% reliably
            let cleanHref = href;
            if (cleanHref.includes('#:~:text=')) {
              try {
                const [base, fragment] = cleanHref.split('#:~:text=');
                if (fragment) {
                  const decoded = decodeURIComponent(fragment)
                    .replace(/(?:%5B|\[)\s*\d+\s*(?:%5D|\])/gi, ' ')
                    .replace(/\[\s*\d+\s*\]/g, ' ')
                    .replace(/[\(\)\[\]\{\}\<\>.,;:"'#?!\-_+=/\\]/g, ' ')
                    .replace(/\s+/g, ' ')
                    .trim();
                  const cleanWords = decoded
                    .split(/\s+/)
                    .filter(w => /^[a-zA-Z\u0600-\u06FF]+$/.test(w))
                    .slice(0, 5);

                  if (cleanWords.length >= 2) {
                    cleanHref = `${base}#:~:text=${encodeURIComponent(cleanWords.join(' '))}`;
                  } else if (cleanWords.length === 1) {
                    cleanHref = `${base}#:~:text=${encodeURIComponent(cleanWords[0])}`;
                  } else {
                    cleanHref = base;
                  }
                }
              } catch (e) {}
            }

            const childrenText = React.Children.toArray(children).join('').trim();
            
            // Check if it's a real direct document file (NOT an HTML article or landing page)
            const isFile = /\.(pdf|docx|xlsx|pptx|csv)($|\?)/i.test(cleanHref) || 
                           cleanHref.includes('arxiv.org/pdf/');

            if (isFile) {
              return (
                <DocumentCitationCard 
                  url={cleanHref} 
                  title={childrenText || t.markdown.document} 
                />
              );
            }

            // Check if it's a citation badge
            const hasTextFragment = cleanHref.includes('#:~:text=');
            const isCitation = hasTextFragment || 
                               /^\[?\d+\]?$/.test(childrenText) || 
                               childrenText.length < 85;
            
            if (isCitation) {
              let domain = '';
              try {
                domain = new URL(cleanHref).hostname.replace(/^www\./, '');
              } catch (e) {}

              const cleanBadgeLabel = (rawLabel: string): string => {
                let label = (rawLabel || '').trim();
                label = label
                  .replace(/#?:~:text=[^\s)\]]+/gi, '')
                  .replace(/\.\.\.~:text=.*$/i, '')
                  .replace(/^(Watch Video|Document|Paper|File):\s*/i, '')
                  .replace(/[\[\]]/g, ' ')
                  .replace(/\s+/g, ' ')
                  .trim();
                if (/^https?:\/\//i.test(label) || /^[a-z0-9.-]+\.[a-z]{2,}\//i.test(label) || !label || /^[:.~#?/\s-]+$/.test(label)) {
                  try {
                    const u = new URL(cleanHref);
                    const segs = u.pathname.split('/').filter(Boolean);
                    if (/github\.com$/i.test(u.hostname) && segs.length >= 2) {
                      return `${segs[0]}/${segs[1]}`;
                    }
                    const lastSeg = decodeURIComponent(segs.pop() || '')
                      .replace(/[-_]+/g, ' ')
                      .replace(/\.(html?|php|aspx?|md)$/i, '')
                      .trim();
                    if (lastSeg.length >= 4 && lastSeg.length <= 42 && !/^\d+$/.test(lastSeg)) {
                      return `${domain || u.hostname.replace(/^www\./, '')} · ${lastSeg}`;
                    }
                  } catch {}
                  return domain || t.common.source;
                }
                if (/%[0-9A-F]{2}/i.test(label)) {
                  try { label = decodeURIComponent(label); } catch {}
                }
                return label || domain || t.common.source;
              };

              const badgeLabel = cleanBadgeLabel(childrenText);
              const badgeDir = /[\u0600-\u06FF\u0590-\u05FF]/.test(badgeLabel) ? 'auto' : 'ltr';

              // Fragment citations (#:~:text=): crisp blue outer border only, normal text & transparent background, no #text badge
              if (hasTextFragment) {
                return (
                  <a 
                    href={cleanHref} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 mx-1 my-0.5 bg-transparent hover:bg-white/5 border border-blue-500/60 hover:border-blue-400 active:border-blue-300 rounded-lg text-xs font-medium text-foreground transition-colors no-underline align-middle group cursor-pointer shadow-xs"
                    title={cleanHref}
                    {...props}
                  >
                    {domain && (
                      <img 
                        src={`https://www.google.com/s2/favicons?domain=${domain}&sz=16`} 
                        alt="" 
                        className="w-3.5 h-3.5 rounded-xs opacity-85 group-hover:opacity-100 transition-opacity shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <span dir={badgeDir} className="truncate max-w-[220px] [unicode-bidi:isolate]">{badgeLabel}</span>
                  </a>
                );
              }

              return (
                <a 
                  href={cleanHref} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 mx-1 my-0.5 bg-transparent hover:bg-white/10 border border-border/80 hover:border-border active:border-white/40 active:bg-white/10 rounded-lg text-xs font-medium text-foreground transition-colors no-underline align-middle group cursor-pointer shadow-xs"
                  title={cleanHref}
                  {...props}
                >
                  {domain && (
                    <img 
                      src={`https://www.google.com/s2/favicons?domain=${domain}&sz=16`} 
                      alt="" 
                      className="w-3.5 h-3.5 rounded-xs opacity-80 group-hover:opacity-100 transition-opacity shrink-0"
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <span dir={badgeDir} className="truncate max-w-[220px] [unicode-bidi:isolate]">{badgeLabel}</span>
                </a>
              );
            }

            const isUrlLikeText = /^https?:\/\//i.test(childrenText) || /^[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(childrenText);
            return (
              <a
                href={cleanHref}
                target="_blank"
                rel="noopener noreferrer"
                dir={isUrlLikeText ? 'ltr' : 'auto'}
                className="text-primary hover:underline [unicode-bidi:isolate]"
                {...props}
              >
                {children}
              </a>
            );
          },
          table({ children }: any) {
            return <DataTableBlock>{children}</DataTableBlock>;
          },
          thead({ children, ...props }: any) {
            return <thead className="bg-[#262626]/50 text-[#a3a3a3] text-xs uppercase" {...props}>{children}</thead>;
          },
          tbody({ children, ...props }: any) {
            return <tbody className="bg-transparent divide-y divide-[#262626]" {...props}>{children}</tbody>;
          },
          tr({ children, ...props }: any) {
            return <tr className="hover:bg-[#262626]/30 transition-colors" {...props}>{children}</tr>;
          },
          th({ children, ...props }: any) {
            const dir = getTextDir(children);
            return (
              <th dir={dir} className="px-3 sm:px-4 py-2.5 sm:py-3 font-medium border border-[#262626] bg-transparent text-xs text-start whitespace-nowrap min-w-[110px] sm:min-w-[140px]" {...props}>
                {renderTextWithBreaks(children)}
              </th>
            );
          },
          td({ children, ...props }: any) {
            const dir = getTextDir(children);
            return (
              <td dir={dir} className="px-3 sm:px-4 py-2.5 sm:py-3 border border-[#262626] bg-transparent text-[#fafafa] text-xs sm:text-sm align-top leading-relaxed text-start min-w-[145px] sm:min-w-[175px] max-w-[260px] sm:max-w-[380px] break-words" {...props}>
                {renderTextWithBreaks(children)}
              </td>
            );
          },
          hr({ node, ...props }: any) {
            return <hr className="my-6 border-t border-border/30" {...props} />;
          },
          img({ node, src, alt, ...props }: any) {
            if (!src) return null;
            return (
              <figure className="my-5 not-prose rounded-2xl overflow-hidden border border-border bg-card/60 shadow-md">
                <img 
                  src={src} 
                  alt={alt || ''} 
                  className="w-full max-h-[460px] object-cover transition-transform hover:scale-[1.01] duration-200" 
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  onError={(e) => {
                    (e.currentTarget.parentElement as HTMLElement)?.classList.add('hidden');
                  }}
                  {...props} 
                />
                {alt && (
                  <figcaption dir="auto" className="px-4 py-2.5 text-xs text-muted-foreground border-t border-border/40 bg-card/90 leading-relaxed text-start">
                    <span className="font-medium break-words">{alt}</span>
                  </figcaption>
                )}
              </figure>
            );
          },
          pre({ children, ...props }: any) {
            return <div dir="ltr" className="not-prose min-w-0 max-w-full" {...props}>{children}</div>;
          },
          code({ node, inline, className, children, ...props }: any) {
            const match = /language-([\w+-]+)/.exec(className || '');
            const lang = (match?.[1] || '').toLowerCase();
            const codeString = String(children).replace(/\n$/, '');
            const isBlock = !inline && (Boolean(match) || codeString.includes('\n'));

            if (isBlock && (lang === 'mermaid' || lang === 'mmd' || (!match && isLikelyMermaidCode(codeString)))) {
              return (
                <MermaidBlock code={codeString} isStreaming={isStreaming} />
              );
            }

            if (!inline && match) {
              return (
                <CodeBlock language={match[1]} value={codeString} isStreaming={isStreaming} />
              );
            }
            if (isBlock) {
              return <CodeBlock language={lang || 'text'} value={codeString} isStreaming={isStreaming} />;
            }
            return (
              <code dir="ltr" className={`${className || ''} bg-muted text-foreground px-1.5 py-0.5 rounded text-sm break-words`} {...props}>
                {children}
              </code>
            );
          }
        }}
      >
        {cleanContent}
      </ReactMarkdown>
    </div>
  );
};

const getLanguageExtension = (lang: string): string => {
  const l = (lang || '').toLowerCase().trim();
  const map: Record<string, string> = {
    python: 'py',
    py: 'py',
    javascript: 'js',
    js: 'js',
    typescript: 'ts',
    ts: 'ts',
    tsx: 'tsx',
    jsx: 'jsx',
    cpp: 'cpp',
    'c++': 'cpp',
    c: 'c',
    csharp: 'cs',
    'c#': 'cs',
    java: 'java',
    html: 'html',
    css: 'css',
    json: 'json',
    sql: 'sql',
    rust: 'rs',
    go: 'go',
    php: 'php',
    ruby: 'rb',
    swift: 'swift',
    kotlin: 'kt',
    sh: 'sh',
    bash: 'sh',
    shell: 'sh',
    markdown: 'md',
    md: 'md',
    yaml: 'yaml',
    yml: 'yaml'
  };
  return map[l] || 'txt';
};

const CodeBlock = ({ language, value, isStreaming = false }: { language: string; value: string; isStreaming?: boolean }) => {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [wrapLines, setWrapLines] = useState(true);
  const skipPrismDuringStream = isStreaming && value.length > 500;

  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const ext = getLanguageExtension(language);
    const blob = new Blob([value], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `code.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2000);
  };

  return (
    <div dir="ltr" className="my-5 rounded-2xl overflow-hidden border border-border/80 bg-[#0d0d0d] shadow-xl min-w-0 max-w-full">
      <div className="flex items-center justify-between px-4 py-2.5 bg-[#141414] border-b border-border/70">
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono font-bold text-muted-foreground tracking-wider">&lt;/&gt;</span>
          <span className="text-xs font-mono font-semibold text-foreground/90 uppercase">{language}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWrapLines((prev) => !prev)}
            className={`p-1.5 rounded-lg transition-all duration-150 cursor-pointer ${
              wrapLines
                ? 'bg-white/10 text-foreground'
                : 'text-muted-foreground hover:text-foreground hover:bg-white/10'
            }`}
            title={t.agent.fileViewerWrapLines}
          >
            <WrapText size={14} />
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-white/10 active:bg-white/15 active:text-white active:scale-95 rounded-lg transition-all duration-150 cursor-pointer"
            title={t.markdown.copyCode}
          >
            {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-white/10 active:bg-white/15 active:text-white active:scale-95 rounded-lg transition-all duration-150 cursor-pointer"
            title={t.markdown.downloadAsExt(getLanguageExtension(language))}
          >
            {downloaded ? <Check size={14} className="text-emerald-400" /> : <Download size={14} />}
          </button>
        </div>
      </div>
      {skipPrismDuringStream ? (
        <pre
          className="m-0 p-5 bg-transparent text-sm font-mono text-zinc-200 leading-relaxed"
          style={{
            whiteSpace: wrapLines ? 'pre-wrap' : 'pre',
            overflowX: wrapLines ? 'hidden' : 'auto',
            overflowWrap: wrapLines ? 'anywhere' : 'normal',
            wordBreak: wrapLines ? 'break-word' : 'normal',
          }}
        >
          <code>{value}</code>
        </pre>
      ) : (
      <SyntaxHighlighter
        language={language}
        style={oneDark}
        customStyle={{
          margin: 0,
          padding: '1.25rem',
          background: 'transparent',
          fontSize: '0.875rem',
          whiteSpace: wrapLines ? 'pre-wrap' : 'pre',
          overflowX: wrapLines ? 'hidden' : 'auto',
          overflowWrap: wrapLines ? 'anywhere' : 'normal',
          wordBreak: wrapLines ? 'break-word' : 'normal',
        }}
        codeTagProps={{
          style: {
            whiteSpace: wrapLines ? 'pre-wrap' : 'pre',
            overflowWrap: wrapLines ? 'anywhere' : 'normal',
            wordBreak: wrapLines ? 'break-word' : 'normal',
            display: 'block',
            width: '100%',
          },
        }}
        wrapLines={wrapLines}
        wrapLongLines={wrapLines}
        lineProps={
          wrapLines
            ? {
                style: {
                  whiteSpace: 'pre-wrap',
                  overflowWrap: wrapLines ? 'anywhere' : 'normal',
                  wordBreak: wrapLines ? 'break-word' : 'normal',
                },
              }
            : undefined
        }
      >
        {value}
      </SyntaxHighlighter>
      )}
    </div>
  );
};

