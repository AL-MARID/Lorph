import React, { useState } from 'react';
import { motion, AnimatePresence, LayoutGroup, useReducedMotion } from 'framer-motion';
import {
  CheckCircle2,
  Circle,
  CircleAlert,
  CircleDotDashed,
  CircleX,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';
import type { AgentTaskItem, AgentTaskStatus } from '../types';
import { useLanguage } from '../i18n/LanguageContext';

interface AgentTaskTreeProps {
  tasks: AgentTaskItem[];
  planVersion?: number;
  stepCount?: number;
  maxSteps?: number;
  className?: string;
}

export const AgentTaskTree: React.FC<AgentTaskTreeProps> = ({
  tasks,
  planVersion = 1,
  stepCount,
  maxSteps,
  className = '',
}) => {
  const { t, isRtl } = useLanguage();
  const shouldReduceMotion = useReducedMotion();
  const [expandedTasks, setExpandedTasks] = useState<string[]>([]);
  const [expandedSubtasks, setExpandedSubtasks] = useState<Record<string, boolean>>({});

  if (!tasks || tasks.length === 0) return null;

  const toggleTaskExpansion = (taskId: string) => {
    setExpandedTasks((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]
    );
  };

  const toggleSubtaskExpansion = (taskId: string, subtaskId: string) => {
    const key = `${taskId}:${subtaskId}`;
    setExpandedSubtasks((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const focusDependencyTask = (depIdOrRaw: string) => {
    const match = tasks.find(
      (task) => task.id === depIdOrRaw || task.id.endsWith(`:${depIdOrRaw}`)
    );
    if (!match) return;
    setExpandedTasks((prev) => (prev.includes(match.id) ? prev : [...prev, match.id]));
  };

  const renderStatusIcon = (status: AgentTaskStatus, size = 16) => {
    switch (status) {
      case 'completed':
        return <CheckCircle2 size={size} className="text-emerald-400 shrink-0" />;
      case 'in-progress':
        return <CircleDotDashed size={size} className="text-sky-400 shrink-0 animate-spin" style={{ animationDuration: '5s' }} />;
      case 'need-help':
        return <CircleAlert size={size} className="text-amber-400 shrink-0" />;
      case 'failed':
      case 'cancelled':
        return <CircleX size={size} className="text-rose-400 shrink-0" />;
      default:
        return <Circle size={size} className="text-muted-foreground shrink-0" />;
    }
  };

  const getStatusLabel = (status: AgentTaskStatus): string => {
    switch (status) {
      case 'completed':
        return t.agent.taskCompleted;
      case 'in-progress':
        return t.agent.taskInProgress;
      case 'need-help':
        return t.agent.taskNeedHelp;
      case 'failed':
        return t.agent.taskFailed;
      case 'cancelled':
        return t.agent.taskCancelled;
      default:
        return t.agent.taskPending;
    }
  };

  const getStatusTextClass = (status: AgentTaskStatus): string => {
    switch (status) {
      case 'completed':
        return 'text-emerald-400';
      case 'in-progress':
        return 'text-sky-400';
      case 'need-help':
        return 'text-amber-400';
      case 'failed':
      case 'cancelled':
        return 'text-rose-400';
      default:
        return 'text-muted-foreground';
    }
  };

  const getPriorityLabel = (priority: 'high' | 'medium' | 'low'): string => {
    if (priority === 'high') return t.agent.priorityHigh;
    if (priority === 'low') return t.agent.priorityLow;
    return t.agent.priorityMedium;
  };

  const completedCount = tasks.filter((item) => item.status === 'completed').length;

  return (
    <div className={`border border-border/80 rounded-xl bg-transparent overflow-hidden ${className}`}>
      {/* Header Metadata Row (Clean typographic separators, zero static pills) */}
      <div className="px-4 py-2.5 border-b border-border/70 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-foreground">{t.agent.taskPlanTitle}</span>
          <span className="text-muted-foreground/50 text-xs" aria-hidden="true">·</span>
          <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
            {completedCount}/{tasks.length}
          </span>
          {planVersion > 1 && (
            <>
              <span className="text-muted-foreground/50 text-xs" aria-hidden="true">·</span>
              <span className="text-[11px] font-mono tabular-nums text-amber-400">
                {t.agent.planRevision(planVersion)}
              </span>
            </>
          )}
        </div>

        {typeof stepCount === 'number' && typeof maxSteps === 'number' && (
          <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
            {t.agent.stepProgress(stepCount, maxSteps)}
          </span>
        )}
      </div>

      {/* Hierarchical Task Rows */}
      <LayoutGroup>
        <ul className="divide-y divide-border/50">
          {tasks.map((task, idx) => {
            const isExpanded =
              expandedTasks.includes(task.id) ||
              (task.status === 'in-progress' && !expandedTasks.includes(`__collapsed__${task.id}`));
            const isDone = task.status === 'completed';
            const isActive = task.status === 'in-progress';
            const showExplicitStatus =
              task.status === 'need-help' || task.status === 'failed' || task.status === 'cancelled';

            return (
              <motion.li
                key={task.id}
                layout={!shouldReduceMotion}
                initial={shouldReduceMotion ? false : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: Math.min(idx * 0.03, 0.15) }}
                className="px-4 py-2.5"
              >
                <div className="flex items-start gap-2.5">
                  <button
                    type="button"
                    onClick={() => toggleTaskExpansion(task.id)}
                    aria-expanded={isExpanded}
                    className="mt-0.5 flex items-center gap-1.5 text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
                  >
                    {renderStatusIcon(task.status, 15)}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleTaskExpansion(task.id)}
                        dir="auto"
                        className={`text-xs sm:text-[13px] text-start transition-colors cursor-pointer min-w-0 flex-1 ${
                          isDone
                            ? 'font-normal text-muted-foreground line-through'
                            : isActive
                            ? 'font-semibold text-foreground'
                            : 'font-medium text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {task.title}
                      </button>

                      <div className="flex items-center gap-2 text-[11px] shrink-0">
                        {showExplicitStatus && (
                          <span className={`font-medium ${getStatusTextClass(task.status)}`}>
                            {getStatusLabel(task.status)}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleTaskExpansion(task.id)}
                          className="p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                          aria-label={isExpanded ? t.common.close : task.title}
                        >
                          {isExpanded ? (
                            <ChevronDown size={13} />
                          ) : isRtl ? (
                            <ChevronLeft size={13} />
                          ) : (
                            <ChevronRight size={13} />
                          )}
                        </button>
                      </div>
                    </div>

                    {task.revisionNote && (
                      <p dir="auto" className="text-[11px] text-amber-300/90 mt-1 text-start">
                        {task.revisionNote}
                      </p>
                    )}

                    <AnimatePresence initial={false}>
                      {isExpanded && (() => {
                        const rawDesc = String(task.description || '');
                        const techMatch = rawDesc.match(/^\[TECH\]:\s*(.+)$/m);
                        const filesMatch = rawDesc.match(/^\[FILES\]:\s*(.+)$/m);
                        const verifyMatch = rawDesc.match(/^\[VERIFY\]:\s*(.+)$/m);
                        const cleanDesc = rawDesc
                          .replace(/^\[(?:TECH|FILES|VERIFY)\]:\s*.+$/gm, '')
                          .trim();
                        return (
                        <motion.div
                          initial={shouldReduceMotion ? false : { opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={shouldReduceMotion ? undefined : { opacity: 0, height: 0 }}
                          transition={{ duration: 0.18 }}
                          className="overflow-hidden"
                        >
                          <div className="mt-2 rounded-lg border border-border/50 bg-white/[0.02] px-3 py-2 space-y-1.5 text-[11px]">
                            {cleanDesc && (
                              <p dir="auto" className="text-xs text-foreground/85 leading-relaxed text-start">
                                {cleanDesc}
                              </p>
                            )}

                            <div className="flex items-center gap-3 flex-wrap text-muted-foreground">
                              <span>
                                {getStatusLabel(task.status)} · {getPriorityLabel(task.priority)}
                              </span>
                              {task.tools?.length > 0 && (
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span>{t.agent.toolsLabel}</span>
                                  <span dir="ltr" className="font-mono text-foreground/85">
                                    {task.tools.join(' · ')}
                                  </span>
                                </div>
                              )}
                            </div>

                            {techMatch && (
                              <div className="flex items-start gap-1.5 flex-wrap text-muted-foreground">
                                <span className="text-foreground/70 shrink-0">
                                  {isRtl ? 'التقنيات:' : 'Stack:'}
                                </span>
                                <span dir="ltr" className="font-mono text-sky-300/90">
                                  {techMatch[1].trim()}
                                </span>
                              </div>
                            )}

                            {filesMatch && (
                              <div className="flex items-start gap-1.5 flex-wrap text-muted-foreground">
                                <span className="text-foreground/70 shrink-0">
                                  {isRtl ? 'الملفات المستهدفة:' : 'Deliverables:'}
                                </span>
                                <span dir="ltr" className="font-mono text-foreground/85 break-all">
                                  {filesMatch[1].trim()}
                                </span>
                              </div>
                            )}

                            {verifyMatch && (
                              <div className="flex items-start gap-1.5 flex-wrap text-muted-foreground">
                                <span className="text-foreground/70 shrink-0">
                                  {isRtl ? 'التحقق:' : 'Verify:'}
                                </span>
                                <span dir="ltr" className="font-mono text-emerald-300/90 break-all">
                                  {verifyMatch[1].trim()}
                                </span>
                              </div>
                            )}

                            {task.dependencies?.length > 0 && (
                              <div className="flex items-center gap-1.5 flex-wrap text-muted-foreground">
                                <span>{t.agent.dependenciesLabel}</span>
                                {task.dependencies.map((dep, dIdx) => (
                                  <button
                                    key={`${task.id}-dep-${dep}-${dIdx}`}
                                    type="button"
                                    onClick={() => focusDependencyTask(dep)}
                                    dir="ltr"
                                    className="font-mono text-foreground/85 hover:underline underline-offset-2 cursor-pointer"
                                  >
                                    {dep.includes(':') ? dep.split(':').pop() : dep}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Nested Subtasks */}
                          {task.subtasks && task.subtasks.length > 0 && (
                            <ul className="mt-2.5 ps-4 border-s border-border/80 space-y-1.5">
                              {task.subtasks.map((sub) => {
                                const subKey = `${task.id}:${sub.id}`;
                                const subExpanded = Boolean(expandedSubtasks[subKey]);
                                const subDone = sub.status === 'completed';
                                const subExplicitStatus =
                                  sub.status === 'need-help' ||
                                  sub.status === 'failed' ||
                                  sub.status === 'cancelled';

                                return (
                                  <li key={sub.id} className="py-1">
                                    <div className="flex items-start justify-between gap-2">
                                      <button
                                        type="button"
                                        onClick={() => toggleSubtaskExpansion(task.id, sub.id)}
                                        className="flex items-start gap-2 text-start min-w-0 flex-1 cursor-pointer group"
                                      >
                                        <span className="mt-0.5">{renderStatusIcon(sub.status, 14)}</span>
                                        <span
                                          dir="auto"
                                          className={`text-xs leading-snug ${
                                            subDone
                                              ? 'text-muted-foreground line-through'
                                              : 'text-foreground/90 group-hover:text-white'
                                          }`}
                                        >
                                          {sub.title}
                                        </span>
                                      </button>
                                      {subExplicitStatus && (
                                        <span className={`text-[10px] font-medium shrink-0 ${getStatusTextClass(sub.status)}`}>
                                          {getStatusLabel(sub.status)}
                                        </span>
                                      )}
                                    </div>

                                    {subExpanded && (
                                      <div className="mt-1 ps-5 space-y-1 text-[11px] text-muted-foreground">
                                        {sub.description && (
                                          <p dir="auto" className="leading-relaxed text-start">
                                            {sub.description}
                                          </p>
                                        )}
                                        {sub.tools && sub.tools.length > 0 && (
                                          <div dir="ltr" className="font-mono text-foreground/75">
                                            {sub.tools.join(' · ')}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </motion.div>
                        );
                      })()}
                    </AnimatePresence>
                  </div>
                </div>
              </motion.li>
            );
          })}
        </ul>
      </LayoutGroup>
    </div>
  );
};
