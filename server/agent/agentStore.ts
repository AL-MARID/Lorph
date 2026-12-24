import { createHash, randomUUID } from 'node:crypto';
import { storageDb } from '../storageDb';
import type {
  AgentActivityEvent,
  AgentApprovalMode,
  AgentApprovalRequest,
  AgentRunSnapshot,
  AgentRunStatus,
  AgentTaskItem,
  AgentTaskStatus,
  AgentTerminalLog,
  LiveWorkspaceState,
  ProgressLedgerEntry,
  ToolRiskTier,
  WorkspaceDiffEntry,
} from '../../src/types';

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class AgentStore {
  private runtimeAssistantOutputs = new Map<string, string>();
  private runtimeReasoning = new Map<string, string>();
  private runtimeTerminals = new Map<string, AgentTerminalLog[]>();
  private runtimeDiffs = new Map<string, WorkspaceDiffEntry[]>();
  private runtimeProgressLedgers = new Map<string, ProgressLedgerEntry[]>();
  private runtimeLiveWorkspaces = new Map<string, LiveWorkspaceState>();
  private runSeqCounters = new Map<string, number>();

  public appendReasoning(runId: string, delta: string): string {
    const prev = this.getReasoning(runId);
    const next = (prev + delta).slice(-32000);
    this.runtimeReasoning.set(runId, next);
    return next;
  }

  public getReasoning(runId: string): string {
    if (this.runtimeReasoning.has(runId)) {
      return this.runtimeReasoning.get(runId) || '';
    }
    try {
      const db = storageDb.getDatabase();
      const row = db
        .prepare(`SELECT checkpoint_json FROM agent_runs WHERE id = ?`)
        .get(runId) as { checkpoint_json?: string } | undefined;
      const parsed = safeJsonParse<Record<string, any>>(row?.checkpoint_json, {});
      if (typeof parsed?.reasoningText === 'string' && parsed.reasoningText) {
        this.runtimeReasoning.set(runId, parsed.reasoningText);
        return parsed.reasoningText;
      }
    } catch {}
    return '';
  }

  public flushReasoning(runId: string): void {
    const reasoningText = this.runtimeReasoning.get(runId);
    if (!reasoningText) return;
    try {
      const db = storageDb.getDatabase();
      const row = db
        .prepare(`SELECT checkpoint_json FROM agent_runs WHERE id = ?`)
        .get(runId) as { checkpoint_json?: string } | undefined;
      const existing = safeJsonParse<Record<string, any>>(row?.checkpoint_json, {});
      const merged = { ...existing, reasoningText: reasoningText.slice(-32000) };
      db.prepare(`UPDATE agent_runs SET checkpoint_json = ?, updated_at = ? WHERE id = ?`).run(
        JSON.stringify(merged),
        Date.now(),
        runId
      );
    } catch {}
  }

  public appendAssistantOutput(runId: string, chunk: string): void {
    const prev = this.runtimeAssistantOutputs.get(runId) || '';
    const next = prev + chunk;
    this.runtimeAssistantOutputs.set(runId, next);
  }

  public setAssistantOutput(runId: string, text: string): void {
    this.runtimeAssistantOutputs.set(runId, text);
  }

  public getAssistantOutput(runId: string): string {
    if (this.runtimeAssistantOutputs.has(runId)) {
      return this.runtimeAssistantOutputs.get(runId) || '';
    }
    try {
      const db = storageDb.getDatabase();
      const row = db.prepare(`SELECT summary FROM agent_runs WHERE id = ?`).get(runId) as any;
      return row?.summary ? String(row.summary) : '';
    } catch {
      return '';
    }
  }

  public appendProgressLedgerEntry(runId: string, entry: ProgressLedgerEntry): ProgressLedgerEntry[] {
    const existing = this.getProgressLedger(runId);
    const idx = existing.findIndex((item) => item.id === entry.id);
    const next = [...existing];
    if (idx >= 0) {
      next[idx] = { ...next[idx], ...entry };
    } else {
      next.push(entry);
    }
    const capped = next.slice(-150);
    this.runtimeProgressLedgers.set(runId, capped);
    try {
      const db = storageDb.getDatabase();
      db.prepare(`UPDATE agent_runs SET progress_ledger_json = ?, updated_at = ? WHERE id = ?`).run(
        JSON.stringify(capped),
        Date.now(),
        runId
      );
    } catch {}
    return capped;
  }

  public getProgressLedger(runId: string): ProgressLedgerEntry[] {
    if (this.runtimeProgressLedgers.has(runId)) {
      return [...(this.runtimeProgressLedgers.get(runId) || [])];
    }
    try {
      const db = storageDb.getDatabase();
      const row = db
        .prepare(`SELECT progress_ledger_json FROM agent_runs WHERE id = ?`)
        .get(runId) as { progress_ledger_json?: string } | undefined;
      const parsed = safeJsonParse<ProgressLedgerEntry[]>(row?.progress_ledger_json, []);
      if (Array.isArray(parsed)) {
        this.runtimeProgressLedgers.set(runId, parsed);
        return [...parsed];
      }
    } catch {}
    return [];
  }

  public setLiveWorkspace(runId: string, patch: Partial<LiveWorkspaceState>): LiveWorkspaceState {
    const existing = this.getLiveWorkspace(runId);
    const merged: LiveWorkspaceState = {
      runId,
      activeTab: patch.activeTab ?? existing?.activeTab ?? 'browser',
      activity: patch.activity ?? existing?.activity ?? '',
      browser: patch.browser ? { ...(existing?.browser || {}), ...patch.browser } : existing?.browser,
      three: patch.three ? { ...(existing?.three || {}), ...patch.three } : existing?.three,
      graph: patch.graph ? { ...(existing?.graph || {}), ...patch.graph } : existing?.graph,
      sitemap: patch.sitemap ? { ...(existing?.sitemap || {}), ...patch.sitemap } : existing?.sitemap,
      updatedAt: Date.now(),
    };
    this.runtimeLiveWorkspaces.set(runId, merged);
    try {
      const db = storageDb.getDatabase();
      const serializable: LiveWorkspaceState = {
        ...merged,
        ...(merged.browser
          ? {
              browser: {
                ...merged.browser,
                lastScreenshotBase64: merged.browser.lastScreenshotBase64
                  ? merged.browser.lastScreenshotBase64.slice(0, 128_000)
                  : undefined,
                lastSnapshotText: merged.browser.lastSnapshotText
                  ? merged.browser.lastSnapshotText.slice(0, 16_000)
                  : undefined,
              },
            }
          : {}),
      };
      db.prepare(`UPDATE agent_runs SET live_workspace_json = ?, updated_at = ? WHERE id = ?`).run(
        JSON.stringify(serializable),
        Date.now(),
        runId
      );
    } catch {}
    return merged;
  }

  public getLiveWorkspace(runId: string): LiveWorkspaceState | null {
    if (this.runtimeLiveWorkspaces.has(runId)) {
      return this.runtimeLiveWorkspaces.get(runId) || null;
    }
    try {
      const db = storageDb.getDatabase();
      const row = db
        .prepare(`SELECT live_workspace_json FROM agent_runs WHERE id = ?`)
        .get(runId) as { live_workspace_json?: string } | undefined;
      const parsed = safeJsonParse<Partial<LiveWorkspaceState>>(row?.live_workspace_json, {});
      if (parsed && typeof parsed.activeTab === 'string') {
        const state: LiveWorkspaceState = {
          runId,
          activeTab: parsed.activeTab as LiveWorkspaceState['activeTab'],
          activity: String(parsed.activity || ''),
          ...(parsed.browser ? { browser: parsed.browser } : {}),
          ...(parsed.three ? { three: parsed.three } : {}),
          ...(parsed.graph ? { graph: parsed.graph } : {}),
          ...(parsed.sitemap ? { sitemap: parsed.sitemap } : {}),
          updatedAt: Number(parsed.updatedAt) || Date.now(),
        };
        this.runtimeLiveWorkspaces.set(runId, state);
        return state;
      }
    } catch {}
    return null;
  }

  public upsertTerminalLog(runId: string, log: AgentTerminalLog): void {
    const arr = this.runtimeTerminals.get(runId) || [];
    const idx = arr.findIndex((t) => t.id === log.id);
    if (idx >= 0) arr[idx] = log;
    else arr.push(log);
    this.runtimeTerminals.set(runId, arr);

    try {
      const db = storageDb.getDatabase();
      db.prepare(
        `INSERT INTO agent_run_terminals (
          id, run_id, command, cwd, exit_code, duration_ms, status, stdout, stderr, truncated, artifact_path, elevated, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          exit_code = excluded.exit_code,
          duration_ms = excluded.duration_ms,
          status = excluded.status,
          stdout = excluded.stdout,
          stderr = excluded.stderr,
          truncated = excluded.truncated,
          artifact_path = excluded.artifact_path,
          elevated = excluded.elevated,
          updated_at = excluded.updated_at`
      ).run(
        log.id,
        runId,
        log.command,
        log.cwd || '',
        log.exitCode,
        log.durationMs || 0,
        log.status,
        (log.stdout || '').slice(0, 64 * 1024),
        (log.stderr || '').slice(0, 64 * 1024),
        log.truncated ? 1 : 0,
        log.artifactPath || '',
        log.elevated ? 1 : 0,
        Date.now()
      );
    } catch {}
  }

  public getTerminalLogs(runId: string): AgentTerminalLog[] {
    if (this.runtimeTerminals.has(runId)) {
      return [...(this.runtimeTerminals.get(runId) || [])];
    }
    try {
      const db = storageDb.getDatabase();
      const rows = db
        .prepare(`SELECT * FROM agent_run_terminals WHERE run_id = ? ORDER BY updated_at ASC`)
        .all(runId) as any[];
      const mapped: AgentTerminalLog[] = rows.map((r) => ({
        id: String(r.id),
        command: String(r.command),
        cwd: String(r.cwd || ''),
        exitCode: r.exit_code !== null && r.exit_code !== undefined ? Number(r.exit_code) : null,
        durationMs: Number(r.duration_ms) || 0,
        status: (r.status as AgentTerminalLog['status']) || 'completed',
        stdout: String(r.stdout || ''),
        stderr: String(r.stderr || ''),
        truncated: Boolean(r.truncated),
        ...(r.artifact_path ? { artifactPath: String(r.artifact_path) } : {}),
        ...(r.elevated ? { elevated: true } : {}),
      }));
      this.runtimeTerminals.set(runId, mapped);
      return mapped;
    } catch {
      return [];
    }
  }

  public setRunDiffs(runId: string, diffs: WorkspaceDiffEntry[]): void {
    this.runtimeDiffs.set(runId, diffs);
    try {
      const db = storageDb.getDatabase();
      const now = Date.now();
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare(`DELETE FROM agent_run_diffs WHERE run_id = ?`).run(runId);
        const stmt = db.prepare(
          `INSERT INTO agent_run_diffs (id, run_id, path, action, diff_text, additions, deletions, snapshot_id, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const d of diffs) {
          stmt.run(
            `diff_${randomUUID().slice(0, 10)}`,
            runId,
            d.path,
            d.action,
            String(d.diff || '').slice(0, 128 * 1024),
            d.additions || 0,
            d.deletions || 0,
            d.snapshotId || '',
            d.timestamp || now
          );
        }
        db.exec('COMMIT');
      } catch (e) {
        try {
          db.exec('ROLLBACK');
        } catch {}
        throw e;
      }
    } catch {}
  }

  public getRunDiffsFromStore(runId: string): WorkspaceDiffEntry[] {
    if (this.runtimeDiffs.has(runId)) {
      return [...(this.runtimeDiffs.get(runId) || [])];
    }
    try {
      const db = storageDb.getDatabase();
      const rows = db
        .prepare(`SELECT * FROM agent_run_diffs WHERE run_id = ? ORDER BY updated_at ASC`)
        .all(runId) as any[];
      const mapped: WorkspaceDiffEntry[] = rows.map((r) => ({
        path: String(r.path),
        action: (r.action as WorkspaceDiffEntry['action']) || 'modified',
        diff: String(r.diff_text || ''),
        additions: Number(r.additions) || 0,
        deletions: Number(r.deletions) || 0,
        ...(r.snapshot_id ? { snapshotId: String(r.snapshot_id) } : {}),
        timestamp: Number(r.updated_at) || Date.now(),
      }));
      this.runtimeDiffs.set(runId, mapped);
      return mapped;
    } catch {
      return [];
    }
  }

  public appendActivityEvent(
    runId: string,
    partial: Omit<AgentActivityEvent, 'id' | 'runId' | 'seq' | 'timestamp'> & { id?: string; timestamp?: number }
  ): AgentActivityEvent {
    const db = storageDb.getDatabase();
    let nextSeq = (this.runSeqCounters.get(runId) || 0) + 1;
    if (!this.runSeqCounters.has(runId)) {
      const row = db
        .prepare(`SELECT COALESCE(MAX(seq), 0) AS maxSeq FROM agent_activity_events WHERE run_id = ?`)
        .get(runId) as { maxSeq?: number } | undefined;
      nextSeq = (Number(row?.maxSeq) || 0) + 1;
    }
    this.runSeqCounters.set(runId, nextSeq);

    const event: AgentActivityEvent = {
      ...(partial as any),
      id: partial.id || `act_${runId.slice(-6)}_${nextSeq}`,
      runId,
      seq: nextSeq,
      timestamp: partial.timestamp || Date.now(),
    };

    try {
      db.prepare(
        `INSERT INTO agent_activity_events (id, run_id, task_id, seq, type, payload_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        event.id,
        runId,
        event.taskId || null,
        event.seq,
        event.type,
        JSON.stringify(event),
        event.timestamp
      );
      db.prepare(`UPDATE agent_runs SET last_event_seq = ? WHERE id = ?`).run(nextSeq, runId);
    } catch {}
    return event;
  }

  public getActivityEvents(runId: string): AgentActivityEvent[] {
    try {
      const db = storageDb.getDatabase();
      const rows = db
        .prepare(`SELECT payload_json FROM agent_activity_events WHERE run_id = ? ORDER BY seq ASC`)
        .all(runId) as Array<{ payload_json: string }>;
      return rows
        .map((r) => safeJsonParse<AgentActivityEvent | null>(r.payload_json, null))
        .filter((e): e is AgentActivityEvent => Boolean(e));
    } catch {
      return [];
    }
  }

  public getToolLedgerEntry(
    runId: string,
    idempotencyKey: string
  ): { status: string; ok: boolean; content: string; metadata?: Record<string, any> } | null {
    try {
      const db = storageDb.getDatabase();
      const row = db
        .prepare(`SELECT status, result_json FROM tool_execution_ledger WHERE run_id = ? AND idempotency_key = ?`)
        .get(runId, idempotencyKey) as { status?: string; result_json?: string } | undefined;
      if (!row || !row.result_json) return null;
      const parsed = safeJsonParse<{ ok: boolean; content: string; metadata?: Record<string, any> } | null>(
        row.result_json,
        null
      );
      if (!parsed) return null;
      return { status: String(row.status || 'ok'), ...parsed };
    } catch {
      return null;
    }
  }

  public recordToolLedgerEntry(input: {
    runId: string;
    idempotencyKey: string;
    toolName: string;
    args: Record<string, any>;
    ok: boolean;
    content: string;
    metadata?: Record<string, any>;
  }): void {
    try {
      const db = storageDb.getDatabase();
      const argsHash = createHash('sha256').update(JSON.stringify(input.args || {})).digest('hex');
      db.prepare(
        `INSERT OR IGNORE INTO tool_execution_ledger (
          id, run_id, idempotency_key, tool_name, args_hash, status, result_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        `ledg_${randomUUID().slice(0, 12)}`,
        input.runId,
        input.idempotencyKey,
        input.toolName,
        argsHash,
        input.ok ? 'ok' : 'error',
        JSON.stringify({ ok: input.ok, content: input.content.slice(0, 24000), metadata: input.metadata }),
        Date.now()
      );
    } catch {}
  }

  public createRun(input: {
    id?: string;
    sessionId: string;
    workspaceId?: string;
    workspaceRoot: string;
    selectedWorkspaceIds?: string[];
    model: string;
    approvalMode: AgentApprovalMode;
    goal: string;
    maxSteps: number;
    executionAvailable: boolean;
    executionReason: string;
  }): AgentRunSnapshot {
    const db = storageDb.getDatabase();
    const id = input.id || `run_${randomUUID().slice(0, 12)}`;
    const now = Date.now();
    const selectedIds = Array.isArray(input.selectedWorkspaceIds)
      ? input.selectedWorkspaceIds
      : input.workspaceId
      ? [input.workspaceId]
      : [];

    db.prepare(
      `INSERT INTO agent_runs (
        id, session_id, workspace_id, workspace_root, selected_workspace_ids_json, model, approval_mode,
        goal, status, plan_version, step_count, max_steps, summary, error_message,
        execution_available, execution_reason, created_at, updated_at, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'planning', 1, 0, ?, '', '', ?, ?, ?, ?, NULL)`
    ).run(
      id,
      input.sessionId,
      input.workspaceId || null,
      input.workspaceRoot,
      JSON.stringify(selectedIds),
      input.model,
      input.approvalMode,
      input.goal,
      input.maxSteps,
      input.executionAvailable ? 1 : 0,
      input.executionReason,
      now,
      now
    );
    return this.getRunSnapshot(id)!;
  }

  public updateRun(
    runId: string,
    patch: {
      workspaceId?: string;
      status?: AgentRunStatus;
      planVersion?: number;
      stepCount?: number;
      maxSteps?: number;
      summary?: string;
      errorMessage?: string;
      executionAvailable?: boolean;
      executionReason?: string;
      checkpoint?: import('../../src/types').AgentCheckpointSnapshot | null;
      relatedQuestions?: string[];
      progressLedger?: ProgressLedgerEntry[];
      completedAt?: number | null;
    }
  ): void {
    const db = storageDb.getDatabase();
    const existing = db.prepare(`SELECT * FROM agent_runs WHERE id = ?`).get(runId) as any;
    if (!existing) return;
    const now = Date.now();
    const nextSummary =
      patch.summary !== undefined
        ? patch.summary
        : this.runtimeAssistantOutputs.get(runId) ?? existing.summary;
    const existingCheckpointObj = safeJsonParse<Record<string, any>>(existing.checkpoint_json, {});
    const persistedReasoning = this.runtimeReasoning.get(runId) ?? (typeof existingCheckpointObj?.reasoningText === 'string' ? existingCheckpointObj.reasoningText : undefined);
    const nextCheckpointJson =
      patch.checkpoint !== undefined
        ? JSON.stringify({
            ...(patch.checkpoint || {}),
            ...(persistedReasoning ? { reasoningText: persistedReasoning.slice(-32000) } : {}),
          })
        : persistedReasoning
        ? JSON.stringify({ ...existingCheckpointObj, reasoningText: persistedReasoning.slice(-32000) })
        : existing.checkpoint_json ?? '{}';
    const nextRelatedQuestionsJson =
      patch.relatedQuestions !== undefined
        ? JSON.stringify(patch.relatedQuestions || [])
        : existing.related_questions_json ?? '[]';
    const nextProgressLedgerJson =
      patch.progressLedger !== undefined
        ? JSON.stringify(patch.progressLedger.slice(-150))
        : this.runtimeProgressLedgers.has(runId)
        ? JSON.stringify((this.runtimeProgressLedgers.get(runId) || []).slice(-150))
        : existing.progress_ledger_json ?? '[]';
    if (patch.progressLedger !== undefined) {
      this.runtimeProgressLedgers.set(runId, patch.progressLedger.slice(-150));
    }
    db.prepare(
      `UPDATE agent_runs SET
        workspace_id = ?,
        status = ?,
        plan_version = ?,
        step_count = ?,
        max_steps = ?,
        summary = ?,
        error_message = ?,
        execution_available = ?,
        execution_reason = ?,
        checkpoint_json = ?,
        related_questions_json = ?,
        progress_ledger_json = ?,
        updated_at = ?,
        completed_at = ?
       WHERE id = ?`
    ).run(
      patch.workspaceId !== undefined ? patch.workspaceId : existing.workspace_id,
      patch.status ?? existing.status,
      patch.planVersion ?? existing.plan_version,
      patch.stepCount ?? existing.step_count,
      patch.maxSteps ?? existing.max_steps,
      nextSummary,
      patch.errorMessage ?? existing.error_message,
      patch.executionAvailable !== undefined ? (patch.executionAvailable ? 1 : 0) : existing.execution_available,
      patch.executionReason ?? existing.execution_reason,
      nextCheckpointJson,
      nextRelatedQuestionsJson,
      nextProgressLedgerJson,
      now,
      patch.completedAt !== undefined ? patch.completedAt : existing.completed_at,
      runId
    );
  }

  public saveTasks(runId: string, tasks: AgentTaskItem[]): void {
    const db = storageDb.getDatabase();
    const now = Date.now();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(`DELETE FROM agent_tasks WHERE run_id = ?`).run(runId);
      const stmt = db.prepare(
        `INSERT INTO agent_tasks (
          id, run_id, plan_version, parent_task_id, sort_order, title, description,
          status, priority, level, dependencies_json, tools_json, revision_note,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const task of tasks) {
        stmt.run(
          task.id,
          runId,
          task.planVersion,
          null,
          task.sortOrder,
          task.title,
          task.description,
          task.status,
          task.priority,
          task.level,
          JSON.stringify(task.dependencies || []),
          JSON.stringify(task.tools || []),
          task.revisionNote || '',
          now,
          now
        );
        for (const sub of task.subtasks || []) {
          stmt.run(
            sub.id,
            runId,
            task.planVersion,
            task.id,
            sub.sortOrder,
            sub.title,
            sub.description,
            sub.status,
            sub.priority,
            task.level + 1,
            '[]',
            JSON.stringify(sub.tools || []),
            '',
            now,
            now
          );
        }
      }
      db.exec('COMMIT');
    } catch (e) {
      try {
        db.exec('ROLLBACK');
      } catch {}
      throw e;
    }
  }

  public getTasks(runId: string): AgentTaskItem[] {
    const db = storageDb.getDatabase();
    const rows = db
      .prepare(`SELECT * FROM agent_tasks WHERE run_id = ? ORDER BY sort_order ASC, created_at ASC`)
      .all(runId) as any[];
    const topTasks = new Map<string, AgentTaskItem>();
    const subtasksByParent = new Map<string, AgentTaskItem['subtasks']>();

    for (const r of rows) {
      if (r.parent_task_id) {
        const list = subtasksByParent.get(String(r.parent_task_id)) || [];
        list.push({
          id: String(r.id),
          parentTaskId: String(r.parent_task_id),
          title: String(r.title),
          description: String(r.description || ''),
          status: (r.status as AgentTaskStatus) || 'pending',
          priority: (r.priority as 'high' | 'medium' | 'low') || 'medium',
          tools: safeJsonParse<string[]>(r.tools_json, []),
          sortOrder: Number(r.sort_order) || 0,
        });
        subtasksByParent.set(String(r.parent_task_id), list);
      } else {
        topTasks.set(String(r.id), {
          id: String(r.id),
          runId,
          planVersion: Number(r.plan_version) || 1,
          title: String(r.title),
          description: String(r.description || ''),
          status: (r.status as AgentTaskStatus) || 'pending',
          priority: (r.priority as 'high' | 'medium' | 'low') || 'medium',
          level: Number(r.level) || 0,
          dependencies: safeJsonParse<string[]>(r.dependencies_json, []),
          tools: safeJsonParse<string[]>(r.tools_json, []),
          subtasks: [],
          revisionNote: r.revision_note ? String(r.revision_note) : undefined,
          sortOrder: Number(r.sort_order) || 0,
          updatedAt: Number(r.updated_at) || Date.now(),
        });
      }
    }

    const ordered = Array.from(topTasks.values()).sort((a, b) => a.sortOrder - b.sortOrder);
    for (const t of ordered) {
      t.subtasks = (subtasksByParent.get(t.id) || []).sort((a, b) => a.sortOrder - b.sortOrder);
    }
    return ordered;
  }

  public recordStep(input: {
    id?: string;
    runId: string;
    taskId?: string;
    stepIndex: number;
    turnIndex: number;
    kind: string;
    toolName?: string;
    argsJson?: string;
    resultJson?: string;
    status: string;
    durationMs?: number;
    errorMessage?: string;
  }): string {
    const db = storageDb.getDatabase();
    const id = input.id || `step_${randomUUID().slice(0, 12)}`;
    db.prepare(
      `INSERT INTO agent_steps (
        id, run_id, task_id, step_index, turn_index, kind, tool_name,
        args_json, result_json, status, duration_ms, error_message, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      input.runId,
      input.taskId || null,
      input.stepIndex,
      input.turnIndex,
      input.kind,
      input.toolName || null,
      input.argsJson || null,
      input.resultJson || null,
      input.status,
      input.durationMs || 0,
      input.errorMessage || '',
      Date.now()
    );
    return id;
  }

  public createApproval(input: {
    id?: string;
    runId: string;
    taskId?: string;
    toolName: string;
    riskTier: ToolRiskTier;
    argsSummary: string;
    targetPaths: string[];
    diffPreview?: string;
    requestHash: string;
    expiresAt: number;
  }): AgentApprovalRequest {
    const db = storageDb.getDatabase();
    const id = input.id || `appr_${randomUUID().slice(0, 12)}`;
    const now = Date.now();
    db.prepare(
      `INSERT INTO tool_approvals (
        id, run_id, task_id, tool_name, risk_tier, args_summary,
        target_paths_json, diff_preview, request_hash, decision,
        decision_note, expires_at, created_at, decided_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', ?, ?, NULL)`
    ).run(
      id,
      input.runId,
      input.taskId || null,
      input.toolName,
      input.riskTier,
      input.argsSummary,
      JSON.stringify(input.targetPaths || []),
      input.diffPreview || '',
      input.requestHash,
      input.expiresAt,
      now
    );
    return this.getApproval(id)!;
  }

  public getApproval(approvalId: string): AgentApprovalRequest | null {
    const db = storageDb.getDatabase();
    const row = db.prepare(`SELECT * FROM tool_approvals WHERE id = ?`).get(approvalId) as any;
    if (!row) return null;
    return {
      id: String(row.id),
      runId: String(row.run_id),
      ...(row.task_id ? { taskId: String(row.task_id) } : {}),
      toolName: String(row.tool_name),
      riskTier: row.risk_tier as ToolRiskTier,
      argsSummary: String(row.args_summary || ''),
      targetPaths: safeJsonParse<string[]>(row.target_paths_json, []),
      ...(row.diff_preview ? { diffPreview: String(row.diff_preview) } : {}),
      requestHash: String(row.request_hash),
      decision: row.decision as AgentApprovalRequest['decision'],
      expiresAt: Number(row.expires_at),
      createdAt: Number(row.created_at),
    };
  }

  public getPendingApprovalForRun(runId: string): AgentApprovalRequest | null {
    const db = storageDb.getDatabase();
    const row = db
      .prepare(
        `SELECT * FROM tool_approvals WHERE run_id = ? AND decision = 'pending' ORDER BY created_at DESC LIMIT 1`
      )
      .get(runId) as any;
    if (!row) return null;
    return this.getApproval(String(row.id));
  }

  public decideApproval(
    approvalId: string,
    decision: 'approved' | 'denied' | 'expired',
    note = ''
  ): AgentApprovalRequest | null {
    const db = storageDb.getDatabase();
    db.prepare(
      `UPDATE tool_approvals SET decision = ?, decision_note = ?, decided_at = ? WHERE id = ?`
    ).run(decision, note, Date.now(), approvalId);
    return this.getApproval(approvalId);
  }

  public getRunSnapshot(runId: string): AgentRunSnapshot | null {
    const db = storageDb.getDatabase();
    const row = db.prepare(`SELECT * FROM agent_runs WHERE id = ?`).get(runId) as any;
    if (!row) return null;
    const tasks = this.getTasks(runId);
    const pendingApproval = this.getPendingApprovalForRun(runId);
    const terminals = this.getTerminalLogs(runId);
    const diffs = this.getRunDiffsFromStore(runId);
    const activityEvents = this.getActivityEvents(runId);
    const progressLedger = this.getProgressLedger(runId);
    const liveWorkspace = this.getLiveWorkspace(runId);
    const output = this.runtimeAssistantOutputs.get(runId) || String(row.summary || '');
    const selectedWorkspaceIds = safeJsonParse<string[]>(row.selected_workspace_ids_json, []);
    const relatedQuestions = safeJsonParse<string[]>(row.related_questions_json, []);
    const rawCheckpoint = safeJsonParse<Record<string, any>>(row.checkpoint_json, {});
    const checkpoint =
      rawCheckpoint && typeof rawCheckpoint.stepIndex === 'number'
        ? (rawCheckpoint as import('../../src/types').AgentCheckpointSnapshot)
        : null;

    const reasoningText = this.getReasoning(runId);

    return {
      id: String(row.id),
      sessionId: String(row.session_id),
      ...(row.workspaceId || row.workspace_id ? { workspaceId: String(row.workspace_id) } : {}),
      workspaceRoot: String(row.workspace_root || ''),
      ...(selectedWorkspaceIds.length > 0 ? { selectedWorkspaceIds } : {}),
      model: String(row.model),
      approvalMode: (row.approval_mode as AgentApprovalMode) || 'strict',
      browserAutonomousMode: Boolean(rawCheckpoint?.browserAutonomousMode),
      goal: String(row.goal),
      status: row.status as AgentRunStatus,
      planVersion: Number(row.plan_version) || 1,
      stepCount: Number(row.step_count) || 0,
      maxSteps: Number(row.max_steps) || 25,
      summary: String(row.summary || ''),
      ...(row.error_message ? { errorMessage: String(row.error_message) } : {}),
      executionAvailable: Boolean(row.execution_available),
      ...(row.execution_reason ? { executionReason: String(row.execution_reason) } : {}),
      ...(checkpoint ? { checkpoint } : {}),
      tasks,
      pendingApproval,
      terminals,
      diffs,
      activityEvents,
      ...(progressLedger.length > 0 ? { progressLedger } : {}),
      ...(liveWorkspace ? { liveWorkspace } : {}),
      assistantOutput: output,
      ...(reasoningText ? { reasoningText } : {}),
      ...(relatedQuestions.length > 0 ? { relatedQuestions } : {}),
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at),
      completedAt: row.completed_at !== null && row.completed_at !== undefined ? Number(row.completed_at) : null,
    };
  }

  public saveCheckpoint(runId: string, checkpoint: import('../../src/types').AgentCheckpointSnapshot): void {
    try {
      this.updateRun(runId, { checkpoint });
    } catch {}
  }

  public listRuns(sessionId?: string, limit = 30): AgentRunSnapshot[] {
    const db = storageDb.getDatabase();
    const rows = sessionId
      ? (db
          .prepare(`SELECT id FROM agent_runs WHERE session_id = ? ORDER BY updated_at DESC LIMIT ?`)
          .all(sessionId, limit) as any[])
      : (db
          .prepare(`SELECT id FROM agent_runs ORDER BY updated_at DESC LIMIT ?`)
          .all(limit) as any[]);
    return rows
      .map((r) => this.getRunSnapshot(String(r.id)))
      .filter((s): s is AgentRunSnapshot => Boolean(s));
  }

  public recoverInterruptedAgentRunsOnStartup(): number {
    const db = storageDb.getDatabase();
    const now = Date.now();
    const activeStates = `('planning', 'running', 'waiting_model', 'waiting_tool', 'awaiting_approval', 'recovering')`;
    const stale = db
      .prepare(`SELECT id FROM agent_runs WHERE status IN ${activeStates}`)
      .all() as any[];
    if (stale.length === 0) return 0;

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `UPDATE agent_runs SET
          status = 'paused_interrupted',
          error_message = CASE WHEN error_message = '' THEN 'Interrupted by server restart; safe checkpoint preserved.' ELSE error_message END,
          updated_at = ?
         WHERE status IN ${activeStates}`
      ).run(now);
      db.prepare(
        `UPDATE tool_approvals SET decision = 'expired', decision_note = 'Server restarted', decided_at = ?
         WHERE decision = 'pending'`
      ).run(now);
      db.prepare(
        `UPDATE agent_tasks SET status = 'need-help', updated_at = ? WHERE status = 'in-progress'`
      ).run(now);
      db.exec('COMMIT');
    } catch (e) {
      try {
        db.exec('ROLLBACK');
      } catch {}
      throw e;
    }
    return stale.length;
  }
}

export const agentStore = new AgentStore();
