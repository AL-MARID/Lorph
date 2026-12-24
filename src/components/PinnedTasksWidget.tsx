import React, { useState } from 'react';
import {
  ListTodo,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Circle,
  Loader2,
  CircleAlert,
  CircleX,
} from 'lucide-react';
import type { AgentRunStatus, AgentTaskItem, AgentTaskStatus } from '../types';
import { useLanguage } from '../i18n/LanguageContext';

interface PinnedTasksWidgetProps {
  tasks: AgentTaskItem[];
  runStatus?: AgentRunStatus;
}

export const PinnedTasksWidget: React.FC<PinnedTasksWidgetProps> = ({ tasks }) => {
  const { t, dir } = useLanguage();
  const [isExpanded, setIsExpanded] = useState(false);

  if (!tasks || tasks.length === 0) return null;

  const completedCount = tasks.filter((item) => item.status === 'completed').length;
  const activeTask =
    tasks.find((item) => item.status === 'in-progress') ||
    tasks.find((item) => item.status === 'pending');

  const renderIcon = (status: AgentTaskStatus) => {
    switch (status) {
      case 'completed':
        return <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />;
      case 'in-progress':
        return <Loader2 size={13} className="text-sky-400 shrink-0 animate-spin" />;
      case 'need-help':
        return <CircleAlert size={13} className="text-amber-400 shrink-0" />;
      case 'failed':
      case 'cancelled':
        return <CircleX size={13} className="text-rose-400 shrink-0" />;
      default:
        return <Circle size={13} className="text-muted-foreground shrink-0" />;
    }
  };

  return (
    <div
      dir={dir}
      className="mx-3.5 sm:mx-6 mb-1 border border-border rounded-xl bg-transparent backdrop-blur-md overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        className="w-full px-3 sm:px-4 py-1.5 flex items-center justify-between gap-2 hover:bg-white/[0.03] transition-colors cursor-pointer text-start"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <ListTodo size={13} className="text-muted-foreground shrink-0" />
          <span className="text-xs font-medium text-foreground shrink-0">
            {t.agent.pinnedTasksTitle}
          </span>
          {activeTask && (
            <>
              <span className="text-muted-foreground/40 text-xs" aria-hidden="true">
                ·
              </span>
              <span dir="auto" className="text-[11px] text-muted-foreground truncate">
                {activeTask.title}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
            {t.agent.pinnedTasksProgress(completedCount, tasks.length)}
          </span>
          {isExpanded ? (
            <ChevronDown size={13} className="text-muted-foreground" />
          ) : (
            <ChevronUp size={13} className="text-muted-foreground" />
          )}
        </div>
      </button>

      {isExpanded && (
        <div className="border-t border-border/70 px-3 sm:px-4 py-2 max-h-48 overflow-y-auto custom-scrollbar space-y-1.5">
          {tasks.map((task) => (
            <div key={task.id} className="space-y-1">
              <div className="flex items-center gap-2 text-xs">
                {renderIcon(task.status)}
                <span
                  dir="auto"
                  className={`flex-1 truncate ${
                    task.status === 'completed'
                      ? 'text-muted-foreground line-through'
                      : 'text-foreground'
                  }`}
                >
                  {task.title}
                </span>
              </div>
              {task.subtasks && task.subtasks.length > 0 && (
                <div className="ps-5 space-y-1">
                  {task.subtasks.map((sub) => (
                    <div key={sub.id} className="flex items-center gap-2 text-[11px] text-muted-foreground">
                      {renderIcon(sub.status)}
                      <span
                        dir="auto"
                        className={`truncate ${
                          sub.status === 'completed' ? 'line-through opacity-75' : ''
                        }`}
                      >
                        {sub.title}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
