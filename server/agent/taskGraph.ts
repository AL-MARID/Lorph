import { randomUUID } from 'node:crypto';
import { agentStore } from './agentStore';
import type { AgentSubtaskItem, AgentTaskItem, AgentTaskStatus } from '../../src/types';

export interface PlanTaskInput {
  id?: string;
  title: string;
  description?: string;
  status?: AgentTaskStatus;
  priority?: 'high' | 'medium' | 'low';
  dependencies?: string[];
  tools?: string[];
  technologies?: string[];
  deliverables?: string[];
  verification?: string;
  revisionNote?: string;
  subtasks?: Array<{
    id?: string;
    title: string;
    description?: string;
    status?: AgentTaskStatus;
    priority?: 'high' | 'medium' | 'low';
    tools?: string[];
  }>;
}

export class TaskGraph {
  private tasks: AgentTaskItem[] = [];
  private planVersion = 1;

  constructor(private readonly runId: string, initialTasks?: AgentTaskItem[], initialVersion = 1) {
    if (initialTasks && initialTasks.length > 0) {
      this.tasks = initialTasks;
    }
    this.planVersion = initialVersion;
  }

  public getPlanVersion(): number {
    return this.planVersion;
  }

  public getTasks(): AgentTaskItem[] {
    return this.tasks.map((t) => ({
      ...t,
      dependencies: [...t.dependencies],
      tools: [...t.tools],
      subtasks: t.subtasks.map((s) => ({ ...s, tools: s.tools ? [...s.tools] : [] })),
    }));
  }

  /**
   * Updates or revises the task plan. Completed main tasks are preserved unless explicitly updated by matching ID,
   * and plan revisions cleanly increment planVersion.
   */
  public applyPlanUpdate(inputTasks: PlanTaskInput[], reviseReason?: string): {
    planVersion: number;
    tasks: AgentTaskItem[];
  } {
    const existingById = new Map<string, AgentTaskItem>();
    for (const t of this.tasks) existingById.set(t.id, t);

    const hasExisting = this.tasks.length > 0;
    if (hasExisting && reviseReason) {
      this.planVersion += 1;
    } else if (!hasExisting) {
      this.planVersion = 1;
    } else {
      this.planVersion += 1;
    }

    const now = Date.now();
    const scopeTaskId = (rawId: string) =>
      rawId.startsWith(`${this.runId}:`) ? rawId : `${this.runId}:${rawId}`;

    const preservedCompleted = this.tasks.filter(
      (old) => old.status === 'completed' && !inputTasks.some((n) => n.id && scopeTaskId(n.id) === old.id)
    );

    const seenIds = new Set<string>();
    const nextTasks: AgentTaskItem[] = [];
    let order = 0;

    for (const oldDone of preservedCompleted) {
      if (seenIds.has(oldDone.id)) continue;
      seenIds.add(oldDone.id);
      nextTasks.push({
        ...oldDone,
        sortOrder: order++,
      });
    }

    for (const raw of inputTasks) {
      const baseId = (raw.id && raw.id.trim()) || `task_${randomUUID().slice(0, 8)}`;
      const id = scopeTaskId(baseId);
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      const prev = existingById.get(id) || existingById.get(baseId);
      let subOrder = 0;
      const seenSubIds = new Set<string>();
      const subtasks: AgentSubtaskItem[] = [];
      for (const s of raw.subtasks || []) {
        const subRawId = (s.id && s.id.trim()) || `sub_${++subOrder}`;
        const subId = subRawId.startsWith(`${id}:`) ? subRawId : `${id}:${subRawId}`;
        if (seenSubIds.has(subId)) continue;
        seenSubIds.add(subId);
        subtasks.push({
          id: subId,
          parentTaskId: id,
          title: String(s.title || '').trim() || 'Subtask',
          description: String(s.description || '').trim(),
          status: s.status || 'pending',
          priority: s.priority || 'medium',
          tools: Array.isArray(s.tools) ? s.tools : [],
          sortOrder: subOrder++,
        });
      }

      const baseDesc = String(raw.description ?? prev?.description ?? '').trim();
      const metaLines: string[] = [];
      if (Array.isArray(raw.technologies) && raw.technologies.length > 0 && !baseDesc.includes('[TECH]:')) {
        metaLines.push(`[TECH]: ${raw.technologies.map((s) => String(s).trim()).filter(Boolean).join(', ')}`);
      }
      if (Array.isArray(raw.deliverables) && raw.deliverables.length > 0 && !baseDesc.includes('[FILES]:')) {
        metaLines.push(`[FILES]: ${raw.deliverables.map((s) => String(s).trim()).filter(Boolean).join(', ')}`);
      }
      if (raw.verification && String(raw.verification).trim() && !baseDesc.includes('[VERIFY]:')) {
        metaLines.push(`[VERIFY]: ${String(raw.verification).trim()}`);
      }
      const combinedDesc = metaLines.length > 0 ? [baseDesc, metaLines.join('\n')].filter(Boolean).join('\n\n') : baseDesc;

      nextTasks.push({
        id,
        runId: this.runId,
        planVersion: this.planVersion,
        title: String(raw.title || prev?.title || 'Task').trim(),
        description: combinedDesc,
        status: raw.status || prev?.status || 'pending',
        priority: raw.priority || prev?.priority || 'medium',
        level: 0,
        dependencies: Array.isArray(raw.dependencies)
          ? raw.dependencies.map((d) => scopeTaskId(String(d)))
          : prev?.dependencies || [],
        tools: Array.isArray(raw.tools) ? raw.tools : prev?.tools || [],
        subtasks,
        revisionNote: raw.revisionNote || reviseReason,
        sortOrder: order++,
        updatedAt: now,
      });
    }

    this.tasks = nextTasks;
    agentStore.saveTasks(this.runId, this.tasks);
    agentStore.updateRun(this.runId, { planVersion: this.planVersion });
    return { planVersion: this.planVersion, tasks: this.getTasks() };
  }

  public getCurrentActiveTaskId(): string | undefined {
    const inProg = this.tasks.find((t) => t.status === 'in-progress');
    if (inProg) return inProg.id;
    const pending = this.tasks.find((t) => t.status === 'pending');
    return pending?.id;
  }

  /**
   * Advances matching open tasks based on genuine successful tool evidence so UI never stays stuck at 0/N.
   * Only returns true (and persists) when a task status actually changed.
   */
  public recordToolEvidenceProgress(toolName: string, detailText = ''): boolean {
    if (this.tasks.length === 0) return false;
    const now = Date.now();
    const lowTool = (toolName || '').toLowerCase();
    const lowDetail = (detailText || '').toLowerCase();
    let changed = false;

    const matchesKeywords = (task: AgentTaskItem, keywords: string[]) => {
      const hay = `${task.title} ${task.description} ${(task.tools || []).join(' ')}`.toLowerCase();
      return keywords.some((kw) => hay.includes(kw));
    };

    const markFirstMatching = (keywords: string[], nextStatus: AgentTaskStatus) => {
      const target = this.tasks.find(
        (t) => (t.status === 'pending' || t.status === 'in-progress') && matchesKeywords(t, keywords)
      );
      if (!target || target.status === nextStatus) return;
      target.status = nextStatus;
      target.updatedAt = now;
      changed = true;
    };

    if (lowTool === 'load_skill' || lowTool === 'ui_ux_pro_max_search' || lowTool === 'awesome_design_md_fetch') {
      markFirstMatching(
        ['تخطيط', 'تصميم', 'رموز', 'مهار', 'design', 'plan', 'token', 'palette', 'skill', 'brand'],
        'completed'
      );
    } else if (lowTool === 'fs_mkdir' || (lowTool === 'exec_command' && /npm\s+(init|install)/i.test(lowDetail))) {
      markFirstMatching(
        ['إعداد', 'تهيئة', 'مشروع', 'مجلد', 'setup', 'init', 'scaffold', 'install', 'vite'],
        'completed'
      );
    } else if (
      lowTool === 'playwright_browser' ||
      (lowTool === 'exec_command' && /\b(build|test|tsc|lint|check)\b/i.test(lowDetail))
    ) {
      markFirstMatching(
        ['تحقق', 'اختبار', 'بناء', 'جودة', 'متصفح', 'verify', 'test', 'build', 'playwright', 'qa'],
        'completed'
      );
    } else if (lowTool === 'fs_write_file' || lowTool === 'workspace_write_file' || lowTool === 'workspace_edit_file') {
      const open = this.tasks.find((t) => t.status === 'in-progress' || t.status === 'pending');
      if (open && open.status === 'pending') {
        open.status = 'in-progress';
        open.updatedAt = now;
        changed = true;
      }
    }

    if (changed) {
      agentStore.saveTasks(this.runId, this.tasks);
    }
    return changed;
  }

  public finalizeOpenTasks(finalStatus: 'completed' | 'failed' | 'cancelled' | 'need-help'): AgentTaskItem[] {
    const now = Date.now();
    if (finalStatus === 'failed') {
      // Only mark the active (in-progress) task or the FIRST remaining pending task as failed;
      // leave genuinely unstarted later tasks as pending instead of falsely painting all tasks red.
      let markedFailure = false;
      const hasInProgress = this.tasks.some((t) => t.status === 'in-progress');
      this.tasks = this.tasks.map((t) => {
        if (t.status === 'completed') return t;
        const shouldFail =
          !markedFailure &&
          (hasInProgress ? t.status === 'in-progress' : t.status === 'pending');
        if (shouldFail) {
          markedFailure = true;
          return {
            ...t,
            status: 'failed',
            updatedAt: now,
            subtasks: t.subtasks.map((s) =>
              s.status === 'completed'
                ? s
                : s.status === 'in-progress'
                ? { ...s, status: 'failed' }
                : s
            ),
          };
        }
        return t;
      });
      agentStore.saveTasks(this.runId, this.tasks);
      return this.getTasks();
    }

    this.tasks = this.tasks.map((t) => ({
      ...t,
      status:
        t.status === 'completed'
          ? 'completed'
          : t.status === 'in-progress' || t.status === 'pending'
          ? finalStatus
          : t.status,
      updatedAt: now,
      subtasks: t.subtasks.map((s) => ({
        ...s,
        status:
          s.status === 'completed'
            ? 'completed'
            : s.status === 'in-progress' || s.status === 'pending'
            ? finalStatus
            : s.status,
      })),
    }));
    agentStore.saveTasks(this.runId, this.tasks);
    return this.getTasks();
  }
}
