import React, { useState, useMemo, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  SquarePen,
  Search,
  X,
  Bookmark,
  Pencil,
  Trash2,
  Check,
  Brain,
  ChevronRight,
  ChevronLeft,
  Telescope,
  MessageSquare,
  Loader2,
} from 'lucide-react';
import { ChatSession, MemoryLastStatus, UserMemoryProfile } from '../types';
import { useLanguage } from '../i18n/LanguageContext';
import { getSmartInputDir, Translations } from '../i18n/translations';

interface ChatSidebarProps {
  isOpen: boolean;
  onCloseMobile: () => void;
  sessions: ChatSession[];
  activeSessionId: string | null;
  onNewChat: () => void;
  onSelectSession: (sessionId: string, searchHighlight?: string) => void;
  onRenameSession: (sessionId: string, newTitle: string) => void;
  onToggleSaveSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
  memory: UserMemoryProfile;
  isMemoryUpdating: boolean;
  memoryEnabled?: boolean;
  memoryLastStatus?: MemoryLastStatus;
  onOpenMemory: () => void;
  sessionHasAgentRuns?: (sessionId: string) => boolean;
}

interface SessionGroup {
  key: string;
  label: string;
  items: ChatSession[];
}

function groupSessionsByDate(sessions: ChatSession[], t: Translations): SessionGroup[] {
  const saved: ChatSession[] = [];
  const today: ChatSession[] = [];
  const yesterday: ChatSession[] = [];
  const lastWeek: ChatSession[] = [];
  const earlier: ChatSession[] = [];

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const startOfLastWeek = startOfToday - 7 * 24 * 60 * 60 * 1000;

  for (const s of sessions) {
    if (s.isSaved) {
      saved.push(s);
      continue;
    }
    const ts = s.updatedAt || s.createdAt || 0;
    if (ts >= startOfToday) today.push(s);
    else if (ts >= startOfYesterday) yesterday.push(s);
    else if (ts >= startOfLastWeek) lastWeek.push(s);
    else earlier.push(s);
  }

  const groups: SessionGroup[] = [];
  if (saved.length > 0) groups.push({ key: 'saved', label: t.sidebar.groupSaved, items: saved });
  if (today.length > 0) groups.push({ key: 'today', label: t.sidebar.groupToday, items: today });
  if (yesterday.length > 0) groups.push({ key: 'yesterday', label: t.sidebar.groupYesterday, items: yesterday });
  if (lastWeek.length > 0) groups.push({ key: 'lastWeek', label: t.sidebar.groupLastWeek, items: lastWeek });
  if (earlier.length > 0) groups.push({ key: 'earlier', label: t.sidebar.groupEarlier, items: earlier });
  return groups;
}

export const ChatSidebar: React.FC<ChatSidebarProps> = ({
  isOpen,
  onCloseMobile,
  sessions,
  activeSessionId,
  onNewChat,
  onSelectSession,
  onRenameSession,
  onToggleSaveSession,
  onDeleteSession,
  memory,
  isMemoryUpdating,
  memoryEnabled = true,
  memoryLastStatus = 'idle',
  onOpenMemory,
  sessionHasAgentRuns,
}) => {
  const { dir, isRtl, t } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingId && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [editingId]);

  // Clear pending delete confirmation when sidebar closes
  useEffect(() => {
    if (!isOpen) {
      setConfirmDeleteId(null);
      setEditingId(null);
    }
  }, [isOpen]);

  const filteredSessions = useMemo(() => {
    const normalizeForSearch = (str: string): string =>
      (str || '')
        .toLowerCase()
        .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
        .replace(/[أإآ]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ة/g, 'ه');

    const q = normalizeForSearch(searchQuery.trim());
    if (!q) return sessions;

    const cleanMessageForSearch = (raw: string): string =>
      normalizeForSearch(
        (raw || '')
          .replace(/^CRITICAL:[^\n]*\n+/i, '')
          .replace(/---RELATED_QUESTIONS---[\s\S]*$/i, '')
          .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/gi, '$1')
          .replace(/https?:\/\/\S+/gi, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      );

    return sessions.filter((s) => {
      const titleNorm = normalizeForSearch(s.title || '');
      if (titleNorm.includes(q)) {
        return true;
      }
      return (s.messages || []).some((m) => {
        const cleaned = cleanMessageForSearch(m.content || '');
        return Boolean(cleaned) && cleaned.includes(q);
      });
    });
  }, [sessions, searchQuery]);

  const groups = useMemo(() => groupSessionsByDate(filteredSessions, t), [filteredSessions, t]);

  const startRenaming = (e: React.MouseEvent, session: ChatSession) => {
    e.stopPropagation();
    setConfirmDeleteId(null);
    setEditingId(session.id);
    setEditValue(session.title || '');
  };

  const commitRename = (sessionId: string) => {
    const trimmed = editValue.trim();
    if (trimmed) {
      onRenameSession(sessionId, trimmed);
    }
    setEditingId(null);
    setEditValue('');
  };

  const cancelRename = () => {
    setEditingId(null);
    setEditValue('');
  };

  const renderSidebarBody = (isMobileDrawer: boolean) => (
    <div className="w-full max-w-[280px] min-w-0 overflow-hidden h-full flex flex-col bg-card/95 text-foreground select-none">
      {/* Top Bar: New Chat + Mobile Close */}
      <div className="px-3.5 pt-3.5 pb-2.5 flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            if (isMobileDrawer) onCloseMobile();
          }}
          className="flex-1 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-transparent border border-border hover:border-white/25 hover:bg-white/[0.04] active:scale-[0.99] text-xs font-medium text-foreground transition-all duration-150 cursor-pointer"
        >
          <span className="truncate">{t.sidebar.newChat}</span>
          <SquarePen size={14} className="text-muted-foreground shrink-0" />
        </button>

        {isMobileDrawer && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="w-9 h-9 rounded-xl bg-transparent border border-border hover:border-white/25 hover:bg-white/[0.05] text-muted-foreground hover:text-foreground flex items-center justify-center transition-all active:scale-95 cursor-pointer shrink-0"
            aria-label={t.sidebar.closeSidebar}
          >
            <X size={16} />
          </button>
        )}
      </div>

      {/* Compact Search Filter */}
      <div className="px-3.5 pb-2.5 shrink-0">
        <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-transparent border border-border focus-within:border-white/25 transition-colors">
          <Search size={13} className="text-muted-foreground shrink-0" />
          <input
            type="text"
            dir={getSmartInputDir(searchQuery, dir)}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.sidebar.searchPlaceholder}
            className="w-full bg-transparent text-xs text-foreground text-start placeholder:text-start placeholder:text-muted-foreground focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-muted-foreground hover:text-foreground active:text-white active:bg-white/15 active:scale-95 rounded-md p-0.5 transition-all duration-150 touch-manipulation cursor-pointer"
              aria-label={t.sidebar.clearSearch}
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Chat History Sessions */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-2.5 pb-3">
        {groups.length === 0 ? (
          <div className="px-3 py-10 text-center flex flex-col items-center gap-2">
            <MessageSquare size={18} className="text-muted-foreground/50" />
            <p className="text-xs text-muted-foreground">
              {searchQuery ? t.sidebar.noMatchingChats : t.sidebar.noSavedChats}
            </p>
            {!searchQuery && (
              <p className="text-[11px] text-muted-foreground/70 leading-relaxed max-w-[205px]">
                {t.sidebar.emptyStateHint}
              </p>
            )}
          </div>
        ) : (
          groups.map((group) => (
            <div key={group.key} className="mb-3 last:mb-1">
              <div className="px-2.5 pt-2 pb-1 text-[11px] font-medium text-muted-foreground/75 text-start">
                {group.label}
              </div>
              <div className="flex flex-col gap-0.5">
                {group.items.map((session) => {
                  const isActive = session.id === activeSessionId;
                  const isEditing = editingId === session.id;
                  const isConfirmingDelete = confirmDeleteId === session.id;

                  return (
                    <div
                      key={session.id}
                      onClick={() => {
                        if (isEditing || isConfirmingDelete) return;
                        onSelectSession(session.id, searchQuery.trim() || undefined);
                        if (isMobileDrawer) onCloseMobile();
                      }}
                      className={`group relative flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs transition-all duration-150 cursor-pointer border min-w-0 overflow-hidden ${
                        isActive
                          ? 'bg-white/[0.07] border-white/15 text-foreground'
                          : 'bg-transparent border-transparent text-muted-foreground hover:bg-white/[0.035] hover:text-foreground'
                      }`}
                    >
                      {isEditing ? (
                        <div
                          className="flex items-center gap-1 w-full"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            ref={renameInputRef}
                            type="text"
                            value={editValue}
                            dir={getSmartInputDir(editValue, dir)}
                            onChange={(e) => setEditValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename(session.id);
                              if (e.key === 'Escape') cancelRename();
                            }}
                            className="flex-1 min-w-0 bg-background/80 border border-white/25 rounded-lg px-2 py-1 text-xs text-foreground focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => commitRename(session.id)}
                            className="p-1 rounded-lg hover:bg-white/10 text-emerald-400 cursor-pointer shrink-0"
                            title={t.sidebar.saveTitle}
                          >
                            <Check size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={cancelRename}
                            className="p-1 rounded-lg hover:bg-white/10 text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
                            title={t.common.cancel}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ) : isConfirmingDelete ? (
                        <div
                          className="flex items-center justify-between gap-2 w-full"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="text-[11px] text-rose-400 font-medium truncate">
                            {t.sidebar.deleteConfirm}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteSession(session.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2 py-0.5 rounded-lg bg-rose-500/20 border border-rose-500/35 text-[11px] text-rose-300 hover:bg-rose-500/30 active:bg-rose-500/40 active:scale-95 transition-all duration-150 touch-manipulation cursor-pointer"
                            >
                              {t.common.delete}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="p-1 rounded-lg hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 text-muted-foreground hover:text-foreground transition-all duration-150 touch-manipulation cursor-pointer"
                              aria-label={t.sidebar.cancelDelete}
                            >
                              <X size={12} />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {session.hasDeepResearch && (
                            <Telescope
                              size={12}
                              className="text-muted-foreground/75 shrink-0"
                            />
                          )}

                          <div
                            dir={dir}
                            className="flex-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap leading-snug text-start"
                            title={session.title || t.sidebar.newChat}
                          >
                            {session.isGeneratingTitle ? (
                              session.title ? (
                                <bdi dir="auto" className="text-foreground">
                                  {session.title}
                                  <span className="inline-block w-[1.5px] h-3 bg-foreground/70 align-middle mx-0.5 animate-pulse" />
                                </bdi>
                              ) : (
                                <span className="animate-shining-wave text-[11px] font-medium">
                                  {t.sidebar.analyzingIntent}
                                </span>
                              )
                            ) : (
                              <bdi dir="auto">{session.title || t.sidebar.newChat}</bdi>
                            )}
                          </div>

                          {/* Compact Row Controls: Save / Rename / Delete */}
                          <div
                            className={`flex items-center gap-0.5 shrink-0 transition-opacity duration-150 ${
                              isActive || session.isSaved
                                ? 'opacity-100'
                                : 'opacity-80 md:opacity-0 md:group-hover:opacity-100'
                            }`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => onToggleSaveSession(session.id)}
                              className={`p-1 rounded-lg transition-all duration-150 active:bg-white/20 active:text-white active:scale-95 touch-manipulation cursor-pointer ${
                                session.isSaved
                                  ? 'text-foreground hover:bg-white/10'
                                  : 'text-muted-foreground hover:text-foreground hover:bg-white/10'
                              }`}
                              title={session.isSaved ? t.sidebar.unsaveSession : t.sidebar.saveSession}
                            >
                              <Bookmark
                                size={12}
                                className={session.isSaved ? 'fill-current' : ''}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => startRenaming(e, session)}
                              className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors cursor-pointer"
                              title={t.sidebar.renameChat}
                            >
                              <Pencil size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setConfirmDeleteId(session.id);
                              }}
                              className="p-1 rounded-lg text-muted-foreground hover:text-rose-400 hover:bg-rose-500/10 active:bg-rose-500/20 active:text-rose-300 active:scale-95 transition-all duration-150 touch-manipulation cursor-pointer"
                              title={t.sidebar.deleteChat}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Bottom Pinned Section — 100% Transparent Memory Card with Chevron */}
      <div className="p-3 border-t border-border shrink-0">
        <button
          type="button"
          onClick={() => {
            if (isMobileDrawer) onCloseMobile();
            onOpenMemory();
          }}
          className="w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-transparent border border-border hover:border-white/25 hover:bg-white/[0.03] active:scale-[0.99] transition-all duration-200 cursor-pointer group text-start"
          title={t.sidebar.memoryTooltip}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-lg bg-transparent border border-border group-hover:border-white/20 flex items-center justify-center text-muted-foreground group-hover:text-foreground transition-colors shrink-0">
              {isMemoryUpdating ? (
                <Loader2 size={14} className="animate-spin text-foreground" />
              ) : (
                <Brain size={14} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-foreground truncate">{t.sidebar.memoryTitle}</div>
              <div
                className={`text-[11px] truncate ${
                  !memoryEnabled
                    ? 'text-amber-400/90'
                    : memoryLastStatus === 'error'
                    ? 'text-rose-400/90'
                    : memoryLastStatus === 'waiting_capacity' || memoryLastStatus === 'retry_scheduled'
                    ? 'text-amber-300/90'
                    : 'text-muted-foreground'
                }`}
              >
                {!memoryEnabled
                  ? t.sidebar.memoryPausedSubtitle
                  : memoryLastStatus === 'waiting_capacity'
                  ? t.sidebar.memoryWaitingCapacity
                  : memoryLastStatus === 'retry_scheduled'
                  ? t.sidebar.memoryRetryScheduled
                  : isMemoryUpdating || memoryLastStatus === 'updating'
                  ? t.sidebar.memoryUpdating
                  : memoryLastStatus === 'queued'
                  ? t.sidebar.memoryQueued
                  : memoryLastStatus === 'error'
                  ? t.sidebar.memoryErrorSubtitle
                  : t.sidebar.memoryEmptySubtitle}
              </div>
            </div>
          </div>
          {isRtl ? (
            <ChevronLeft
              size={15}
              className="text-muted-foreground group-hover:text-foreground group-hover:-translate-x-0.5 transition-all shrink-0"
            />
          ) : (
            <ChevronRight
              size={15}
              className="text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all shrink-0"
            />
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop & Tablet (>= 768px): Smooth layout-shifting push sidebar */}
      <aside
        aria-label={t.sidebar.ariaLabel}
        className={`hidden md:flex shrink-0 h-full overflow-hidden transition-[width,opacity,border-color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isOpen
            ? 'w-[280px] opacity-100 border-e border-border'
            : 'w-0 opacity-0 border-e-0 pointer-events-none'
        }`}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile (< 768px): Elevated Frosted Overlay Drawer above all elements */}
      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              key="mobile-sidebar-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              onClick={onCloseMobile}
              className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-md md:hidden"
            />
            <motion.aside
              key={`mobile-sidebar-drawer-${isRtl ? 'rtl' : 'ltr'}`}
              initial={{ x: isRtl ? '100%' : '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: isRtl ? '100%' : '-100%' }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              aria-label={t.sidebar.ariaLabel}
              className="fixed inset-y-0 start-0 z-[80] w-[280px] max-w-[84vw] h-full border-e border-border bg-card/95 backdrop-blur-2xl shadow-2xl md:hidden overflow-hidden"
            >
              {renderSidebarBody(true)}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
};
