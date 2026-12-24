import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import { runAdditiveMigrations } from './dbMigrations';

export interface StoredChatSession {
  id: string;
  title: string;
  messages: any[];
  model?: string;
  hasDeepResearch?: boolean;
  interactionMode?: 'chat' | 'deep-research' | 'agent';
  isSaved?: boolean;
  isTitleLocked?: boolean;
  createdAt: number;
  updatedAt: number;
}

export type MemoryFactType =
  | 'stated_fact'
  | 'explicit_preference'
  | 'explicit_decision'
  | 'confirmed_pattern'
  | 'language_habit';

export interface StructuredMemoryFact {
  id: string;
  sectionKey: string;
  sectionAr: string;
  sectionEn: string;
  category: string;
  factType: MemoryFactType;
  factAr: string;
  factEn: string;
  evidence?: string;
  sourceSessionId?: string;
  sourceSessionIds?: string[];
  sourceTurnRefs?: string[];
  createdAt?: number;
  updatedAt: number;
}

export interface StoredUserMemory {
  version: number;
  updatedAt: number;
  lastUpdatedByModel: string;
  totalSessionsAnalyzed: number;
  totalTurnsAnalyzed: number;
  profileAr: string;
  profileEn: string;
  compactContext: string;
  insightsCount: number;
  analyzedSessionIds: string[];
  structuredFacts?: StructuredMemoryFact[];
  memoryEpoch?: number;
}

export type MemoryLastStatus =
  | 'idle'
  | 'queued'
  | 'updating'
  | 'waiting_capacity'
  | 'retry_scheduled'
  | 'ok'
  | 'skipped'
  | 'error'
  | 'paused';

export interface StoredMemorySettings {
  memoryEnabled: boolean;
  allowCrossProviderFallback: boolean;
  useDedicatedMemoryModel: boolean;
  dedicatedMemoryModel: string;
  memoryEpoch: number;
  clearWatermarkAt: number;
  lastStatus: MemoryLastStatus;
  lastError: string;
  lastAttemptAt: number;
  lastSuccessAt: number;
  nextRetryAt: number;
  waitingReason: string;
  errorClass: string;
  updatedAt: number;
}

export type MemoryJobStatusType =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'skipped'
  | 'failed'
  | 'cancelled';

export interface MemoryJobRecord {
  id: string;
  sessionId: string;
  sessionTitle: string;
  turnKey: string;
  userMessages: string[];
  turnHashes: string[];
  turnCount: number;
  assistantMessage: string;
  mode: 'chat' | 'deep-research' | 'agent';
  model: string;
  endpoint: string;
  epoch: number;
  status: MemoryJobStatusType;
  attempts: number;
  capacityAttempts: number;
  maxAttempts: number;
  nextRetryAt: number;
  lastError: string;
  createdAt: number;
  updatedAt: number;
}

export interface SessionMemoryCursor {
  lastAnalyzedCount: number;
  lastAnalyzedTurnKey: string;
  analyzedTurnHashes: string[];
  lastSessionUpdatedAt: number;
  epoch: number;
}

export interface MemoryJobSummary {
  activeCount: number;
  pendingCount: number;
  failedCount: number;
  completedCount: number;
  lastStatus: MemoryLastStatus;
  lastError: string;
  lastAttemptAt: number;
  lastSuccessAt: number;
  nextRetryAt: number;
  waitingReason: string;
  errorClass: string;
}

export interface StoredCustomModelRecord {
  id: string;
  modelId?: string;
  displayName?: string;
  name: string;
  description?: string;
  isEnabled?: boolean;
  isDefault?: boolean;
  source?: 'manual' | 'discovered';
  discoveryStatus?: 'available' | 'missing_from_discovery';
  contextWindow?: number;
  maxOutputTokens?: number;
  inputCapabilities?: string[];
  outputCapabilities?: string[];
  capabilities?: {
    streaming?: boolean;
    tools?: boolean;
    vision?: boolean;
    reasoning?: boolean;
    jsonMode?: boolean;
  };
  metadata?: Record<string, string | number | boolean>;
}

export interface StoredCustomProviderRecord {
  id: string;
  name: string;
  description?: string;
  baseUrl: string;
  format: 'openai' | 'anthropic' | 'ollama';
  requiresKey: boolean;
  authMethod?: 'bearer' | 'x-api-key' | 'custom_header' | 'none';
  authHeaderName?: string;
  customHeaders?: Record<string, string>;
  timeoutMs?: number;
  docsUrl?: string;
  signupUrl?: string;
  endpoints?: {
    modelsPath?: string;
    chatPath?: string;
    responsesPath?: string;
    messagesPath?: string;
  };
  supportsDiscovery?: boolean;
  defaultModelId?: string;
  isEnabled: boolean;
  models: StoredCustomModelRecord[];
  createdAt: number;
  updatedAt: number;
}

export class LorphStorageDatabase {
  private db: DatabaseSync;
  public readonly dbPath: string;
  private closed = false;

  constructor(customDbPath?: string) {
    const resolvedPath =
      customDbPath ||
      (process.env.LORPH_DB_PATH && process.env.LORPH_DB_PATH.trim()) ||
      path.join(process.cwd(), 'data', 'lorph.db');

    if (resolvedPath !== ':memory:') {
      const dir = path.dirname(resolvedPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
    this.dbPath = resolvedPath;
    this.db = new DatabaseSync(resolvedPath);
    this.initSchema();
  }

  private ensureColumn(table: string, column: string, definition: string) {
    const cols = this.db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    const exists = cols.some((c) => c.name === column);
    if (!exists) {
      this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  }

  private initSchema() {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA busy_timeout = 5000;

      CREATE TABLE IF NOT EXISTS chat_sessions (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        messages_json TEXT NOT NULL,
        model TEXT DEFAULT '',
        has_deep_research INTEGER NOT NULL DEFAULT 0,
        is_saved INTEGER NOT NULL DEFAULT 0,
        is_title_locked INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_chat_sessions_order
        ON chat_sessions (is_saved DESC, updated_at DESC);

      CREATE TABLE IF NOT EXISTS user_memory (
        id TEXT PRIMARY KEY,
        version INTEGER NOT NULL DEFAULT 0,
        profile_ar TEXT NOT NULL DEFAULT '',
        profile_en TEXT NOT NULL DEFAULT '',
        compact_context TEXT NOT NULL DEFAULT '',
        insights_count INTEGER NOT NULL DEFAULT 0,
        total_sessions_analyzed INTEGER NOT NULL DEFAULT 0,
        total_turns_analyzed INTEGER NOT NULL DEFAULT 0,
        last_updated_by_model TEXT NOT NULL DEFAULT '',
        analyzed_session_ids_json TEXT NOT NULL DEFAULT '[]',
        structured_facts_json TEXT NOT NULL DEFAULT '[]',
        memory_epoch INTEGER NOT NULL DEFAULT 1,
        updated_at INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS memory_settings (
        id TEXT PRIMARY KEY,
        memory_enabled INTEGER NOT NULL DEFAULT 1,
        allow_cross_provider_fallback INTEGER NOT NULL DEFAULT 0,
        memory_epoch INTEGER NOT NULL DEFAULT 1,
        last_status TEXT NOT NULL DEFAULT 'idle',
        last_error TEXT NOT NULL DEFAULT '',
        last_attempt_at INTEGER NOT NULL DEFAULT 0,
        last_success_at INTEGER NOT NULL DEFAULT 0,
        next_retry_at INTEGER NOT NULL DEFAULT 0,
        waiting_reason TEXT NOT NULL DEFAULT '',
        error_class TEXT NOT NULL DEFAULT '',
        updated_at INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS session_memory_cursors (
        session_id TEXT PRIMARY KEY,
        last_analyzed_count INTEGER NOT NULL DEFAULT 0,
        last_analyzed_turn_key TEXT NOT NULL DEFAULT '',
        epoch INTEGER NOT NULL DEFAULT 1,
        updated_at INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS memory_jobs (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        session_title TEXT NOT NULL DEFAULT '',
        turn_key TEXT NOT NULL,
        user_messages_json TEXT NOT NULL DEFAULT '[]',
        assistant_message TEXT NOT NULL DEFAULT '',
        mode TEXT NOT NULL DEFAULT 'chat',
        model TEXT NOT NULL,
        endpoint TEXT NOT NULL DEFAULT '',
        epoch INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'pending',
        attempts INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL DEFAULT 3,
        next_retry_at INTEGER NOT NULL DEFAULT 0,
        last_error TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_memory_jobs_turn_epoch
        ON memory_jobs (turn_key, epoch);

      CREATE INDEX IF NOT EXISTS idx_memory_jobs_status_retry
        ON memory_jobs (status, next_retry_at, created_at);

      CREATE TABLE IF NOT EXISTS custom_providers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        base_url TEXT NOT NULL,
        format TEXT NOT NULL DEFAULT 'openai',
        requires_key INTEGER NOT NULL DEFAULT 0,
        is_enabled INTEGER NOT NULL DEFAULT 1,
        models_json TEXT NOT NULL DEFAULT '[]',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS app_endpoints (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `);

    // Safe additive column upgrades for pre-existing lorph.db files
    this.ensureColumn('user_memory', 'structured_facts_json', `TEXT NOT NULL DEFAULT '[]'`);
    this.ensureColumn('user_memory', 'memory_epoch', `INTEGER NOT NULL DEFAULT 1`);
    this.ensureColumn('memory_settings', 'next_retry_at', `INTEGER NOT NULL DEFAULT 0`);
    this.ensureColumn('memory_settings', 'waiting_reason', `TEXT NOT NULL DEFAULT ''`);
    this.ensureColumn('memory_settings', 'error_class', `TEXT NOT NULL DEFAULT ''`);
    this.ensureColumn('memory_settings', 'use_dedicated_memory_model', `INTEGER NOT NULL DEFAULT 0`);
    this.ensureColumn('memory_settings', 'dedicated_memory_model', `TEXT NOT NULL DEFAULT ''`);
    this.ensureColumn('memory_settings', 'clear_watermark_at', `INTEGER NOT NULL DEFAULT 0`);
    this.ensureColumn('session_memory_cursors', 'analyzed_turn_hashes_json', `TEXT NOT NULL DEFAULT '[]'`);
    this.ensureColumn('session_memory_cursors', 'last_session_updated_at', `INTEGER NOT NULL DEFAULT 0`);
    this.ensureColumn('memory_jobs', 'turn_hashes_json', `TEXT NOT NULL DEFAULT '[]'`);
    this.ensureColumn('memory_jobs', 'turn_count', `INTEGER NOT NULL DEFAULT 0`);
    this.ensureColumn('memory_jobs', 'capacity_attempts', `INTEGER NOT NULL DEFAULT 0`);
    this.ensureColumn('custom_providers', 'description', `TEXT NOT NULL DEFAULT ''`);
    this.ensureColumn('custom_providers', 'auth_method', `TEXT NOT NULL DEFAULT 'bearer'`);
    this.ensureColumn('custom_providers', 'auth_header_name', `TEXT NOT NULL DEFAULT ''`);
    this.ensureColumn('custom_providers', 'custom_headers_json', `TEXT NOT NULL DEFAULT '{}'`);
    this.ensureColumn('custom_providers', 'timeout_ms', `INTEGER`);
    this.ensureColumn('custom_providers', 'docs_url', `TEXT NOT NULL DEFAULT ''`);
    this.ensureColumn('custom_providers', 'signup_url', `TEXT NOT NULL DEFAULT ''`);
    this.ensureColumn('custom_providers', 'endpoints_json', `TEXT NOT NULL DEFAULT '{}'`);
    this.ensureColumn('custom_providers', 'supports_discovery', `INTEGER NOT NULL DEFAULT 1`);
    this.ensureColumn('custom_providers', 'default_model_id', `TEXT NOT NULL DEFAULT ''`);
    this.ensureColumn('chat_sessions', 'interaction_mode', `TEXT NOT NULL DEFAULT ''`);

    const existingMem = this.db.prepare(`SELECT id FROM user_memory WHERE id = 'default'`).get();
    if (!existingMem) {
      this.db
        .prepare(
          `INSERT INTO user_memory (
            id, version, profile_ar, profile_en, compact_context,
            insights_count, total_sessions_analyzed, total_turns_analyzed,
            last_updated_by_model, analyzed_session_ids_json,
            structured_facts_json, memory_epoch, updated_at
          ) VALUES ('default', 0, '', '', '', 0, 0, 0, '', '[]', '[]', 1, 0)`
        )
        .run();
    }

    const existingSettings = this.db
      .prepare(`SELECT id FROM memory_settings WHERE id = 'default'`)
      .get();
    if (!existingSettings) {
      this.db
        .prepare(
          `INSERT INTO memory_settings (
            id, memory_enabled, allow_cross_provider_fallback, memory_epoch,
            last_status, last_error, last_attempt_at, last_success_at, updated_at
          ) VALUES ('default', 1, 0, 1, 'idle', '', 0, 0, 0)`
        )
        .run();
    }

    runAdditiveMigrations(this.db, this.dbPath);
  }

  public getDatabase(): DatabaseSync {
    return this.db;
  }

  public isOpen(): boolean {
    return !this.closed;
  }

  public close(): void {
    this.closed = true;
    try {
      this.db.close();
    } catch {}
  }

  private mapSessionRow(row: any): StoredChatSession {
    let messages: any[] = [];
    try {
      const parsed = JSON.parse(row.messages_json || '[]');
      if (Array.isArray(parsed)) messages = parsed;
    } catch {
      messages = [];
    }
    const rawMode = String(row.interaction_mode || '').trim();
    const interactionMode =
      rawMode === 'chat' || rawMode === 'deep-research' || rawMode === 'agent'
        ? rawMode
        : undefined;
    return {
      id: String(row.id),
      title: typeof row.title === 'string' ? row.title : '',
      messages,
      model: row.model ? String(row.model) : undefined,
      hasDeepResearch: Boolean(row.has_deep_research),
      ...(interactionMode ? { interactionMode } : {}),
      isSaved: Boolean(row.is_saved),
      isTitleLocked: Boolean(row.is_title_locked),
      createdAt: Number(row.created_at) || Date.now(),
      updatedAt: Number(row.updated_at) || Date.now(),
    };
  }

  public listSessions(): StoredChatSession[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM chat_sessions ORDER BY is_saved DESC, updated_at DESC LIMIT 200`
      )
      .all();
    return rows.map((r: any) => this.mapSessionRow(r));
  }

  public listAllSessionsForMemory(): StoredChatSession[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM chat_sessions ORDER BY created_at ASC, updated_at ASC`
      )
      .all();
    return rows.map((r: any) => this.mapSessionRow(r));
  }

  public getSession(id: string): StoredChatSession | null {
    const row = this.db.prepare(`SELECT * FROM chat_sessions WHERE id = ?`).get(id);
    if (!row) return null;
    return this.mapSessionRow(row);
  }

  public upsertSession(session: StoredChatSession): StoredChatSession {
    const now = Date.now();
    const existing = this.getSession(session.id);
    const createdAt = session.createdAt || existing?.createdAt || now;
    const updatedAt = Math.max(session.updatedAt || now, now);
    const isSaved =
      typeof session.isSaved === 'boolean' ? session.isSaved : Boolean(existing?.isSaved);
    const isTitleLocked =
      typeof session.isTitleLocked === 'boolean'
        ? session.isTitleLocked
        : Boolean(existing?.isTitleLocked);

    const rawIncomingTitle =
      typeof session.title === 'string' ? session.title.trim() : undefined;
    const finalTitle =
      existing?.isTitleLocked && !session.isTitleLocked && existing.title
        ? existing.title
        : (rawIncomingTitle !== undefined
            ? rawIncomingTitle
            : existing?.title ?? ''
          ).slice(0, 120);

    const hasDeepResearch = Boolean(
      session.hasDeepResearch ||
        (Array.isArray(session.messages) &&
          session.messages.some(
            (m: any) =>
              (Array.isArray(m?.researchSteps) && m.researchSteps.length > 0) ||
              (Array.isArray(m?.searchResults) && m.searchResults.length > 0)
          ))
    );

    const incomingMessages = Array.isArray(session.messages)
      ? session.messages.map((m: any) => ({
          ...m,
          isSearching: false,
          isThinking: false,
        }))
      : [];

    const sanitizedMessages =
      incomingMessages.length === 0 && existing && existing.messages.length > 0
        ? existing.messages
        : incomingMessages;

    const incomingMode =
      session.interactionMode === 'chat' ||
      session.interactionMode === 'deep-research' ||
      session.interactionMode === 'agent'
        ? session.interactionMode
        : existing?.interactionMode;

    this.db
      .prepare(
        `INSERT INTO chat_sessions (
          id, title, messages_json, model, has_deep_research, interaction_mode,
          is_saved, is_title_locked, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          messages_json = CASE
            WHEN excluded.messages_json = '[]' AND chat_sessions.messages_json != '[]' THEN chat_sessions.messages_json
            ELSE excluded.messages_json
          END,
          model = excluded.model,
          has_deep_research = CASE
            WHEN excluded.has_deep_research = 1 THEN 1
            ELSE chat_sessions.has_deep_research
          END,
          interaction_mode = CASE WHEN excluded.interaction_mode != '' THEN excluded.interaction_mode ELSE chat_sessions.interaction_mode END,
          is_saved = excluded.is_saved,
          is_title_locked = excluded.is_title_locked,
          updated_at = excluded.updated_at`
      )
      .run(
        session.id,
        finalTitle,
        JSON.stringify(sanitizedMessages),
        session.model || existing?.model || '',
        hasDeepResearch ? 1 : 0,
        incomingMode || '',
        isSaved ? 1 : 0,
        isTitleLocked ? 1 : 0,
        createdAt,
        updatedAt
      );

    return {
      id: session.id,
      title: finalTitle,
      messages: sanitizedMessages,
      model: session.model || existing?.model || undefined,
      hasDeepResearch: hasDeepResearch || Boolean(existing?.hasDeepResearch),
      ...(incomingMode ? { interactionMode: incomingMode } : {}),
      isSaved,
      isTitleLocked,
      createdAt,
      updatedAt,
    };
  }

  public renameSession(
    id: string,
    title: string,
    lockTitle = true
  ): StoredChatSession | null {
    const clean = title.replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!clean) return this.getSession(id);
    const existing = this.getSession(id);
    if (!existing) return null;
    if (!lockTitle && existing.isTitleLocked) {
      return existing;
    }
    const now = Date.now();
    this.db
      .prepare(
        `UPDATE chat_sessions SET title = ?, is_title_locked = ?, updated_at = ? WHERE id = ?`
      )
      .run(clean, lockTitle ? 1 : existing.isTitleLocked ? 1 : 0, now, id);
    return this.getSession(id);
  }

  public toggleSaveSession(id: string, isSaved: boolean): StoredChatSession | null {
    const existing = this.getSession(id);
    if (!existing) return null;
    this.db
      .prepare(`UPDATE chat_sessions SET is_saved = ? WHERE id = ?`)
      .run(isSaved ? 1 : 0, id);
    return this.getSession(id);
  }

  public updateSessionMode(
    id: string,
    mode: 'chat' | 'deep-research' | 'agent'
  ): StoredChatSession | null {
    const existing = this.getSession(id);
    if (!existing) return null;
    this.db
      .prepare(`UPDATE chat_sessions SET interaction_mode = ? WHERE id = ?`)
      .run(mode, id);
    return this.getSession(id);
  }

  public updateSessionModel(
    id: string,
    model: string
  ): StoredChatSession | null {
    const existing = this.getSession(id);
    if (!existing) return null;
    this.db
      .prepare(`UPDATE chat_sessions SET model = ? WHERE id = ?`)
      .run(String(model || '').trim(), id);
    return this.getSession(id);
  }

  public deleteSession(id: string): boolean {
    const res = this.db.prepare(`DELETE FROM chat_sessions WHERE id = ?`).run(id);
    return Number(res.changes) > 0;
  }

  public getRecentSessionTitles(
    limit = 15
  ): Array<{ id: string; title: string; updatedAt: number }> {
    const rows = this.db
      .prepare(
        `SELECT id, title, updated_at FROM chat_sessions ORDER BY updated_at DESC LIMIT ?`
      )
      .all(limit);
    return rows.map((r: any) => ({
      id: String(r.id),
      title: String(r.title || ''),
      updatedAt: Number(r.updated_at) || 0,
    }));
  }

  public getMemorySettings(): StoredMemorySettings {
    const row: any = this.db
      .prepare(`SELECT * FROM memory_settings WHERE id = 'default'`)
      .get();
    if (!row) {
      return {
        memoryEnabled: true,
        allowCrossProviderFallback: false,
        useDedicatedMemoryModel: false,
        dedicatedMemoryModel: '',
        memoryEpoch: 1,
        clearWatermarkAt: 0,
        lastStatus: 'idle',
        lastError: '',
        lastAttemptAt: 0,
        lastSuccessAt: 0,
        nextRetryAt: 0,
        waitingReason: '',
        errorClass: '',
        updatedAt: 0,
      };
    }
    return {
      memoryEnabled: Boolean(row.memory_enabled),
      allowCrossProviderFallback: Boolean(row.allow_cross_provider_fallback),
      useDedicatedMemoryModel: Boolean(row.use_dedicated_memory_model),
      dedicatedMemoryModel: String(row.dedicated_memory_model || ''),
      memoryEpoch: Number(row.memory_epoch) || 1,
      clearWatermarkAt: Number(row.clear_watermark_at) || 0,
      lastStatus: (row.last_status || 'idle') as MemoryLastStatus,
      lastError: String(row.last_error || ''),
      lastAttemptAt: Number(row.last_attempt_at) || 0,
      lastSuccessAt: Number(row.last_success_at) || 0,
      nextRetryAt: Number(row.next_retry_at) || 0,
      waitingReason: String(row.waiting_reason || ''),
      errorClass: String(row.error_class || ''),
      updatedAt: Number(row.updated_at) || 0,
    };
  }

  public updateMemorySettings(
    patch: Partial<{
      memoryEnabled: boolean;
      allowCrossProviderFallback: boolean;
      useDedicatedMemoryModel: boolean;
      dedicatedMemoryModel: string;
      clearWatermarkAt: number;
      lastStatus: MemoryLastStatus;
      lastError: string;
      lastAttemptAt: number;
      lastSuccessAt: number;
      nextRetryAt: number;
      waitingReason: string;
      errorClass: string;
    }>
  ): StoredMemorySettings {
    const now = Date.now();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const current = this.getMemorySettings();
      let nextEpoch = current.memoryEpoch;
      let nextStatus = patch.lastStatus ?? current.lastStatus;
      let nextError = patch.lastError !== undefined ? patch.lastError : current.lastError;
      let nextRetryAt = patch.nextRetryAt !== undefined ? patch.nextRetryAt : current.nextRetryAt;
      let nextWaitingReason = patch.waitingReason !== undefined ? patch.waitingReason : current.waitingReason;
      let nextErrorClass = patch.errorClass !== undefined ? patch.errorClass : current.errorClass;
      let nextClearWatermarkAt =
        typeof patch.clearWatermarkAt === 'number'
          ? Math.max(0, Number(patch.clearWatermarkAt) || 0)
          : current.clearWatermarkAt;

      // Pausing invalidates all pending/in-flight jobs and increments epoch so in-flight workers cannot commit
      if (patch.memoryEnabled === false && current.memoryEnabled) {
        nextEpoch = current.memoryEpoch + 1;
        nextStatus = 'paused';
        nextError = '';
        nextRetryAt = 0;
        nextWaitingReason = '';
        nextErrorClass = '';
        this.db
          .prepare(
            `UPDATE memory_jobs SET status = 'cancelled', updated_at = ?
             WHERE status IN ('pending', 'processing', 'failed')`
          )
          .run(now);
        this.db
          .prepare(`UPDATE user_memory SET memory_epoch = ? WHERE id = 'default'`)
          .run(nextEpoch);
      } else if (patch.memoryEnabled === true && !current.memoryEnabled) {
        // Resuming starts fresh from current epoch; does NOT retroactively process paused turns
        nextEpoch = current.memoryEpoch + 1;
        nextStatus = 'idle';
        nextError = '';
        nextRetryAt = 0;
        nextWaitingReason = '';
        nextErrorClass = '';
        this.db
          .prepare(`UPDATE user_memory SET memory_epoch = ? WHERE id = 'default'`)
          .run(nextEpoch);
      }

      const nextEnabled =
        typeof patch.memoryEnabled === 'boolean'
          ? patch.memoryEnabled
          : current.memoryEnabled;
      const nextFallback =
        typeof patch.allowCrossProviderFallback === 'boolean'
          ? patch.allowCrossProviderFallback
          : current.allowCrossProviderFallback;
      const nextUseDedicated =
        typeof patch.useDedicatedMemoryModel === 'boolean'
          ? patch.useDedicatedMemoryModel
          : current.useDedicatedMemoryModel;
      const nextDedicatedModel =
        typeof patch.dedicatedMemoryModel === 'string'
          ? patch.dedicatedMemoryModel.trim()
          : current.dedicatedMemoryModel;
      const nextAttemptAt = patch.lastAttemptAt ?? current.lastAttemptAt;
      const nextSuccessAt = patch.lastSuccessAt ?? current.lastSuccessAt;

      this.db
        .prepare(
          `UPDATE memory_settings SET
            memory_enabled = ?,
            allow_cross_provider_fallback = ?,
            use_dedicated_memory_model = ?,
            dedicated_memory_model = ?,
            memory_epoch = ?,
            clear_watermark_at = ?,
            last_status = ?,
            last_error = ?,
            last_attempt_at = ?,
            last_success_at = ?,
            next_retry_at = ?,
            waiting_reason = ?,
            error_class = ?,
            updated_at = ?
          WHERE id = 'default'`
        )
        .run(
          nextEnabled ? 1 : 0,
          nextFallback ? 1 : 0,
          nextUseDedicated ? 1 : 0,
          String(nextDedicatedModel || '').slice(0, 180),
          nextEpoch,
          nextClearWatermarkAt,
          nextStatus,
          String(nextError || '').slice(0, 500),
          nextAttemptAt,
          nextSuccessAt,
          Number(nextRetryAt) || 0,
          String(nextWaitingReason || '').slice(0, 240),
          String(nextErrorClass || '').slice(0, 80),
          now
        );

      this.db.exec('COMMIT');
      return this.getMemorySettings();
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {}
      throw err;
    }
  }

  private hydrateStructuredFact(raw: any): StructuredMemoryFact | null {
    if (!raw || typeof raw !== 'object') return null;
    const factAr = String(raw.factAr || '').trim();
    const factEn = String(raw.factEn || '').trim();
    if (!factAr && !factEn) return null;

    const rawSectionKey = String(raw.sectionKey || raw.category || 'general')
      .toLowerCase()
      .trim()
      .replace(/[^\p{L}\p{N}_-]+/gu, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'general';

    const fallbackHeadingEn = rawSectionKey
      .split(/[_-]+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ') || 'General Profile';

    const LEGACY_SECTION_AR_MAP: Record<string, string> = {
      language: 'اللغة والتواصل',
      technology_and_ai: 'التقنية والأدوات',
      people_and_biography: 'مواضيع البحث والشخصيات',
      history: 'المواضيع التاريخية',
      general: 'ملف عام',
    };

    const sectionEn = String(raw.sectionEn || '').trim() || fallbackHeadingEn;
    const sectionAr =
      String(raw.sectionAr || '').trim() ||
      LEGACY_SECTION_AR_MAP[rawSectionKey] ||
      sectionEn;

    const validTypes = new Set<MemoryFactType>([
      'stated_fact',
      'explicit_preference',
      'explicit_decision',
      'confirmed_pattern',
      'language_habit',
    ]);
    const factType: MemoryFactType = validTypes.has(raw.factType)
      ? raw.factType
      : rawSectionKey === 'language'
      ? 'language_habit'
      : 'stated_fact';

    const sourceSessionIds: string[] = Array.isArray(raw.sourceSessionIds)
      ? Array.from(new Set<string>(raw.sourceSessionIds.map((x: any) => String(x || '').trim()).filter(Boolean)))
      : raw.sourceSessionId
      ? [String(raw.sourceSessionId).trim()]
      : [];
    const sourceTurnRefs: string[] = Array.isArray(raw.sourceTurnRefs)
      ? Array.from(new Set<string>(raw.sourceTurnRefs.map((x: any) => String(x || '').trim()).filter(Boolean)))
      : [];

    const now = Date.now();
    return {
      id: String(raw.id || '').trim() || `fact_${now}`,
      sectionKey: rawSectionKey,
      sectionAr,
      sectionEn,
      category: rawSectionKey,
      factType,
      factAr: factAr || factEn,
      factEn: factEn || factAr,
      evidence: raw.evidence ? String(raw.evidence).trim().slice(0, 260) : undefined,
      sourceSessionId: raw.sourceSessionId ? String(raw.sourceSessionId).trim() : sourceSessionIds[0],
      sourceSessionIds,
      sourceTurnRefs,
      createdAt: Number(raw.createdAt) || Number(raw.updatedAt) || now,
      updatedAt: Number(raw.updatedAt) || now,
    };
  }

  public getUserMemory(): StoredUserMemory {
    const row: any = this.db
      .prepare(`SELECT * FROM user_memory WHERE id = 'default'`)
      .get();
    const settings = this.getMemorySettings();
    if (!row) {
      return {
        version: 0,
        updatedAt: 0,
        lastUpdatedByModel: '',
        totalSessionsAnalyzed: 0,
        totalTurnsAnalyzed: 0,
        profileAr: '',
        profileEn: '',
        compactContext: '',
        insightsCount: 0,
        analyzedSessionIds: [],
        structuredFacts: [],
        memoryEpoch: settings.memoryEpoch,
      };
    }

    let analyzedSessionIds: string[] = [];
    try {
      const parsed = JSON.parse(row.analyzed_session_ids_json || '[]');
      if (Array.isArray(parsed)) analyzedSessionIds = Array.from(new Set(parsed.map(String).filter(Boolean)));
    } catch {
      analyzedSessionIds = [];
    }

    let structuredFacts: StructuredMemoryFact[] = [];
    try {
      const parsed = JSON.parse(row.structured_facts_json || '[]');
      if (Array.isArray(parsed)) {
        structuredFacts = parsed
          .map((item) => this.hydrateStructuredFact(item))
          .filter((f): f is StructuredMemoryFact => Boolean(f));
      }
    } catch {
      structuredFacts = [];
    }

    return {
      version: Number(row.version) || 0,
      updatedAt: Number(row.updated_at) || 0,
      lastUpdatedByModel: String(row.last_updated_by_model || ''),
      totalSessionsAnalyzed: Number(row.total_sessions_analyzed) || 0,
      totalTurnsAnalyzed: Number(row.total_turns_analyzed) || 0,
      profileAr: String(row.profile_ar || ''),
      profileEn: String(row.profile_en || ''),
      compactContext: String(row.compact_context || ''),
      insightsCount:
        structuredFacts.length > 0 ? structuredFacts.length : Number(row.insights_count) || 0,
      analyzedSessionIds,
      structuredFacts,
      memoryEpoch: Number(row.memory_epoch) || settings.memoryEpoch || 1,
    };
  }

  public saveUserMemory(
    memory: StoredUserMemory,
    options?: { expectedEpoch?: number; requireEnabled?: boolean }
  ): { saved: boolean; memory: StoredUserMemory; reason?: string } {
    return this.saveMemoryAndAdvanceCursors(memory, [], options);
  }

  public saveMemoryAndAdvanceCursors(
    memory: StoredUserMemory,
    cursorUpdates: Array<{
      sessionId: string;
      lastAnalyzedCount: number;
      lastAnalyzedTurnKey: string;
      turnHashes: string[];
      lastSessionUpdatedAt: number;
    }>,
    options?: { expectedEpoch?: number; requireEnabled?: boolean }
  ): { saved: boolean; memory: StoredUserMemory; reason?: string } {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const settings = this.getMemorySettings();
      if (options?.requireEnabled && !settings.memoryEnabled) {
        this.db.exec('COMMIT');
        return { saved: false, memory: this.getUserMemory(), reason: 'memory_paused' };
      }
      if (
        typeof options?.expectedEpoch === 'number' &&
        settings.memoryEpoch !== options.expectedEpoch
      ) {
        this.db.exec('COMMIT');
        return { saved: false, memory: this.getUserMemory(), reason: 'stale_epoch' };
      }

      const uniqueSessions = Array.from(
        new Set([...(memory.analyzedSessionIds || []), ...cursorUpdates.map((u) => u.sessionId)].filter(Boolean))
      );
      const structuredFacts = Array.isArray(memory.structuredFacts)
        ? memory.structuredFacts
            .map((f) => this.hydrateStructuredFact(f))
            .filter((f): f is StructuredMemoryFact => Boolean(f))
            .slice(-250)
        : [];
      const exactInsightsCount =
        structuredFacts.length > 0 ? structuredFacts.length : Number(memory.insightsCount) || 0;
      const updated: StoredUserMemory = {
        ...memory,
        analyzedSessionIds: uniqueSessions,
        structuredFacts,
        insightsCount: exactInsightsCount,
        totalSessionsAnalyzed: uniqueSessions.length,
        updatedAt: memory.updatedAt || Date.now(),
        memoryEpoch: settings.memoryEpoch,
      };

      this.db
        .prepare(
          `UPDATE user_memory SET
            version = ?,
            profile_ar = ?,
            profile_en = ?,
            compact_context = ?,
            insights_count = ?,
            total_sessions_analyzed = ?,
            total_turns_analyzed = ?,
            last_updated_by_model = ?,
            analyzed_session_ids_json = ?,
            structured_facts_json = ?,
            memory_epoch = ?,
            updated_at = ?
          WHERE id = 'default'`
        )
        .run(
          updated.version,
          updated.profileAr,
          updated.profileEn,
          updated.compactContext,
          updated.insightsCount,
          updated.totalSessionsAnalyzed,
          updated.totalTurnsAnalyzed,
          updated.lastUpdatedByModel,
          JSON.stringify(updated.analyzedSessionIds),
          JSON.stringify(updated.structuredFacts || []),
          settings.memoryEpoch,
          updated.updatedAt
        );

      for (const cu of cursorUpdates) {
        this.upsertSessionCursorUnchecked(
          cu.sessionId,
          cu.lastAnalyzedCount,
          cu.lastAnalyzedTurnKey,
          settings.memoryEpoch,
          cu.turnHashes,
          cu.lastSessionUpdatedAt
        );
      }

      this.db.exec('COMMIT');
      return { saved: true, memory: updated };
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {}
      throw err;
    }
  }

  public markSessionTurnsAnalyzedNoChange(
    cursorUpdates: Array<{
      sessionId: string;
      lastAnalyzedCount: number;
      lastAnalyzedTurnKey: string;
      turnHashes: string[];
      lastSessionUpdatedAt: number;
    }>,
    expectedEpoch: number
  ): { committed: boolean; reason?: string } {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const settings = this.getMemorySettings();
      if (!settings.memoryEnabled) {
        this.db.exec('COMMIT');
        return { committed: false, reason: 'memory_paused' };
      }
      if (settings.memoryEpoch !== expectedEpoch) {
        this.db.exec('COMMIT');
        return { committed: false, reason: 'stale_epoch' };
      }

      for (const cu of cursorUpdates) {
        this.upsertSessionCursorUnchecked(
          cu.sessionId,
          cu.lastAnalyzedCount,
          cu.lastAnalyzedTurnKey,
          settings.memoryEpoch,
          cu.turnHashes,
          cu.lastSessionUpdatedAt
        );
      }

      const mem = this.getUserMemory();
      const mergedSessions = Array.from(
        new Set([...(mem.analyzedSessionIds || []), ...cursorUpdates.map((u) => u.sessionId)].filter(Boolean))
      );
      if (mergedSessions.length !== mem.analyzedSessionIds.length || mem.totalSessionsAnalyzed !== mergedSessions.length) {
        this.db
          .prepare(
            `UPDATE user_memory SET analyzed_session_ids_json = ?, total_sessions_analyzed = ? WHERE id = 'default'`
          )
          .run(JSON.stringify(mergedSessions), mergedSessions.length);
      }

      this.db.exec('COMMIT');
      return { committed: true };
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {}
      throw err;
    }
  }

  public clearUserMemory(): {
    memory: StoredUserMemory;
    settings: StoredMemorySettings;
  } {
    const now = Date.now();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const currentSettings = this.getMemorySettings();
      const nextEpoch = currentSettings.memoryEpoch + 1;

      this.db
        .prepare(
          `UPDATE user_memory SET
            version = 0,
            profile_ar = '',
            profile_en = '',
            compact_context = '',
            insights_count = 0,
            total_sessions_analyzed = 0,
            total_turns_analyzed = 0,
            last_updated_by_model = '',
            analyzed_session_ids_json = '[]',
            structured_facts_json = '[]',
            memory_epoch = ?,
            updated_at = ?
          WHERE id = 'default'`
        )
        .run(nextEpoch, now);

      this.db.prepare(`DELETE FROM session_memory_cursors`).run();

      this.db
        .prepare(
          `UPDATE memory_jobs SET status = 'cancelled', last_error = 'Cleared by user', updated_at = ?
           WHERE status IN ('pending', 'processing', 'failed')`
        )
        .run(now);

      this.db
        .prepare(
          `UPDATE memory_settings SET
            memory_epoch = ?,
            clear_watermark_at = ?,
            last_status = ?,
            last_error = '',
            next_retry_at = 0,
            waiting_reason = '',
            error_class = '',
            updated_at = ?
          WHERE id = 'default'`
        )
        .run(nextEpoch, now, currentSettings.memoryEnabled ? 'idle' : 'paused', now);

      this.db.exec('COMMIT');
      return {
        memory: this.getUserMemory(),
        settings: this.getMemorySettings(),
      };
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {}
      throw err;
    }
  }

  public getSessionCursor(sessionId: string): SessionMemoryCursor | null {
    const row: any = this.db
      .prepare(`SELECT * FROM session_memory_cursors WHERE session_id = ?`)
      .get(sessionId);
    if (!row) return null;
    let analyzedTurnHashes: string[] = [];
    try {
      const parsed = JSON.parse(row.analyzed_turn_hashes_json || '[]');
      if (Array.isArray(parsed)) analyzedTurnHashes = parsed.map(String).filter(Boolean);
    } catch {
      analyzedTurnHashes = [];
    }
    return {
      lastAnalyzedCount: Number(row.last_analyzed_count) || 0,
      lastAnalyzedTurnKey: String(row.last_analyzed_turn_key || ''),
      analyzedTurnHashes,
      lastSessionUpdatedAt: Number(row.last_session_updated_at) || 0,
      epoch: Number(row.epoch) || 1,
    };
  }

  private upsertSessionCursorUnchecked(
    sessionId: string,
    lastAnalyzedCount: number,
    lastAnalyzedTurnKey: string,
    epoch: number,
    newTurnHashes: string[] = [],
    lastSessionUpdatedAt = 0
  ): void {
    const now = Date.now();
    const existing = this.getSessionCursor(sessionId);
    const prevHashes = existing && existing.epoch === epoch ? existing.analyzedTurnHashes : [];
    const mergedHashes = Array.from(new Set([...prevHashes, ...newTurnHashes.filter(Boolean)]));
    const prevCount = existing && existing.epoch === epoch ? existing.lastAnalyzedCount : 0;
    const prevSessionUpdatedAt = existing && existing.epoch === epoch ? existing.lastSessionUpdatedAt : 0;

    this.db
      .prepare(
        `INSERT INTO session_memory_cursors (
          session_id, last_analyzed_count, last_analyzed_turn_key,
          analyzed_turn_hashes_json, last_session_updated_at, epoch, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(session_id) DO UPDATE SET
          last_analyzed_count = excluded.last_analyzed_count,
          last_analyzed_turn_key = excluded.last_analyzed_turn_key,
          analyzed_turn_hashes_json = excluded.analyzed_turn_hashes_json,
          last_session_updated_at = excluded.last_session_updated_at,
          epoch = excluded.epoch,
          updated_at = excluded.updated_at`
      )
      .run(
        sessionId,
        Math.max(prevCount, lastAnalyzedCount),
        lastAnalyzedTurnKey,
        JSON.stringify(mergedHashes),
        Math.max(prevSessionUpdatedAt, lastSessionUpdatedAt),
        epoch,
        now
      );
  }

  public updateSessionCursor(
    sessionId: string,
    lastAnalyzedCount: number,
    lastAnalyzedTurnKey: string,
    epoch: number,
    newTurnHashes: string[] = [],
    lastSessionUpdatedAt = 0
  ): void {
    this.upsertSessionCursorUnchecked(
      sessionId,
      lastAnalyzedCount,
      lastAnalyzedTurnKey,
      epoch,
      newTurnHashes,
      lastSessionUpdatedAt
    );
  }

  private mapJobRow(row: any): MemoryJobRecord {
    let userMessages: string[] = [];
    try {
      const parsed = JSON.parse(row.user_messages_json || '[]');
      if (Array.isArray(parsed)) userMessages = parsed.map(String);
    } catch {
      userMessages = [];
    }
    let turnHashes: string[] = [];
    try {
      const parsed = JSON.parse(row.turn_hashes_json || '[]');
      if (Array.isArray(parsed)) turnHashes = parsed.map(String).filter(Boolean);
    } catch {
      turnHashes = [];
    }
    return {
      id: String(row.id),
      sessionId: String(row.session_id),
      sessionTitle: String(row.session_title || ''),
      turnKey: String(row.turn_key),
      userMessages,
      turnHashes,
      turnCount: Number(row.turn_count) || userMessages.length,
      assistantMessage: String(row.assistant_message || ''),
      mode: row.mode === 'deep-research' ? 'deep-research' : row.mode === 'agent' ? 'agent' : 'chat',
      model: String(row.model || ''),
      endpoint: String(row.endpoint || ''),
      epoch: Number(row.epoch) || 1,
      status: (row.status || 'pending') as MemoryJobStatusType,
      attempts: Number(row.attempts) || 0,
      capacityAttempts: Number(row.capacity_attempts) || 0,
      maxAttempts: Number(row.max_attempts) || 3,
      nextRetryAt: Number(row.next_retry_at) || 0,
      lastError: String(row.last_error || ''),
      createdAt: Number(row.created_at) || 0,
      updatedAt: Number(row.updated_at) || 0,
    };
  }

  public enqueueMemoryJob(params: {
    id: string;
    sessionId: string;
    sessionTitle?: string;
    turnKey: string;
    userMessages: string[];
    turnHashes?: string[];
    turnCount?: number;
    assistantMessage?: string;
    mode: 'chat' | 'deep-research' | 'agent';
    model: string;
    endpoint?: string;
    maxAttempts?: number;
    initialDelayMs?: number;
  }): { enqueued: boolean; deduplicated: boolean; paused: boolean; job?: MemoryJobRecord } {
    const now = Date.now();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const settings = this.getMemorySettings();
      if (!settings.memoryEnabled) {
        this.db.exec('COMMIT');
        return { enqueued: false, deduplicated: false, paused: true };
      }

      const firstRunAt = now + Math.max(0, Number(params.initialDelayMs) || 0);
      const turnHashesJson = JSON.stringify(params.turnHashes || []);
      const turnCount = Number(params.turnCount) || params.userMessages.length;

      const existing: any = this.db
        .prepare(`SELECT * FROM memory_jobs WHERE turn_key = ? AND epoch = ?`)
        .get(params.turnKey, settings.memoryEpoch);

      const memRow: any = this.db
        .prepare(`SELECT version FROM user_memory WHERE id = 'default'`)
        .get();
      const currentMemVersion = Number(memRow?.version) || 0;

      if (existing) {
        // Re-enqueue previously failed, cancelled, or empty-baseline skipped jobs so retries/Sync NEVER permanently stick!
        if (
          existing.status === 'failed' ||
          existing.status === 'cancelled' ||
          (existing.status === 'skipped' &&
            (currentMemVersion === 0 || params.turnKey.includes(':dom:')))
        ) {
          this.db
            .prepare(
              `UPDATE memory_jobs SET
                session_title = ?,
                user_messages_json = ?,
                turn_hashes_json = ?,
                turn_count = ?,
                assistant_message = ?,
                mode = ?,
                model = ?,
                endpoint = ?,
                status = 'pending',
                attempts = 0,
                capacity_attempts = 0,
                max_attempts = ?,
                next_retry_at = ?,
                last_error = '',
                updated_at = ?
              WHERE id = ?`
            )
            .run(
              params.sessionTitle || existing.session_title || '',
              JSON.stringify(params.userMessages),
              turnHashesJson,
              turnCount,
              params.assistantMessage || '',
              params.mode,
              params.model,
              params.endpoint || '',
              params.maxAttempts ?? 3,
              firstRunAt,
              now,
              existing.id
            );
          const refreshed = this.db
            .prepare(`SELECT * FROM memory_jobs WHERE id = ?`)
            .get(existing.id);
          this.db.exec('COMMIT');
          return {
            enqueued: true,
            deduplicated: false,
            paused: false,
            job: this.mapJobRow(refreshed),
          };
        }

        this.db.exec('COMMIT');
        return {
          enqueued: false,
          deduplicated: true,
          paused: false,
          job: this.mapJobRow(existing),
        };
      }

      this.db
        .prepare(
          `INSERT INTO memory_jobs (
            id, session_id, session_title, turn_key, user_messages_json,
            turn_hashes_json, turn_count,
            assistant_message, mode, model, endpoint, epoch,
            status, attempts, capacity_attempts, max_attempts, next_retry_at, last_error,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, 0, ?, ?, '', ?, ?)`
        )
        .run(
          params.id,
          params.sessionId,
          params.sessionTitle || '',
          params.turnKey,
          JSON.stringify(params.userMessages),
          turnHashesJson,
          turnCount,
          params.assistantMessage || '',
          params.mode,
          params.model,
          params.endpoint || '',
          settings.memoryEpoch,
          params.maxAttempts ?? 3,
          firstRunAt,
          now,
          now
        );

      const inserted = this.db
        .prepare(`SELECT * FROM memory_jobs WHERE id = ?`)
        .get(params.id);
      this.db.exec('COMMIT');
      return {
        enqueued: true,
        deduplicated: false,
        paused: false,
        job: this.mapJobRow(inserted),
      };
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {}
      throw err;
    }
  }

  public recoverInterruptedJobsOnStartup(): number {
    const now = Date.now();
    const settings = this.getMemorySettings();
    if (!settings.memoryEnabled) {
      const res = this.db
        .prepare(
          `UPDATE memory_jobs SET status = 'cancelled', updated_at = ?
           WHERE status IN ('pending', 'processing')`
        )
        .run(now);
      return Number(res.changes) || 0;
    }

    // Cancel any leftover jobs from older epochs and requeue interrupted current-epoch jobs
    this.db
      .prepare(
        `UPDATE memory_jobs SET status = 'cancelled', updated_at = ?
         WHERE status IN ('pending', 'processing') AND epoch != ?`
      )
      .run(now, settings.memoryEpoch);

    const res = this.db
      .prepare(
        `UPDATE memory_jobs SET status = 'pending', next_retry_at = ?, updated_at = ?
         WHERE status = 'processing' AND epoch = ?`
      )
      .run(now, now, settings.memoryEpoch);
    return Number(res.changes) || 0;
  }

  public claimNextRunnableMemoryJob(now = Date.now()): MemoryJobRecord | null {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const settings = this.getMemorySettings();
      if (!settings.memoryEnabled) {
        this.db.exec('COMMIT');
        return null;
      }

      // Cancel stale jobs from older epochs first
      this.db
        .prepare(
          `UPDATE memory_jobs SET status = 'cancelled', updated_at = ?
           WHERE status IN ('pending', 'processing') AND epoch != ?`
        )
        .run(now, settings.memoryEpoch);

      const row: any = this.db
        .prepare(
          `SELECT * FROM memory_jobs
           WHERE status = 'pending' AND epoch = ? AND next_retry_at <= ?
           ORDER BY created_at ASC
           LIMIT 1`
        )
        .get(settings.memoryEpoch, now);

      if (!row) {
        this.db.exec('COMMIT');
        return null;
      }

      this.db
        .prepare(
          `UPDATE memory_jobs SET status = 'processing', attempts = attempts + 1, updated_at = ?
           WHERE id = ?`
        )
        .run(now, row.id);

      const claimed = this.db.prepare(`SELECT * FROM memory_jobs WHERE id = ?`).get(row.id);
      this.db.exec('COMMIT');
      return this.mapJobRow(claimed);
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {}
      throw err;
    }
  }

  public markMemoryJobCompleted(jobId: string, status: 'completed' | 'skipped'): void {
    const now = Date.now();
    this.db
      .prepare(
        `UPDATE memory_jobs SET status = ?, last_error = '', updated_at = ? WHERE id = ?`
      )
      .run(status, now, jobId);
  }

  public markMemoryJobCancelled(jobId: string, reason = ''): void {
    const now = Date.now();
    this.db
      .prepare(
        `UPDATE memory_jobs SET status = 'cancelled', last_error = ?, updated_at = ? WHERE id = ?`
      )
      .run(reason.slice(0, 400), now, jobId);
  }

  public markMemoryJobRetryOrFailed(
    jobId: string,
    errorMsg: string,
    retryDelayMs: number | null,
    countAgainstMaxAttempts = true
  ): { willRetry: boolean; attempts: number; nextRetryAt: number } {
    const now = Date.now();
    const row: any = this.db.prepare(`SELECT * FROM memory_jobs WHERE id = ?`).get(jobId);
    if (!row) return { willRetry: false, attempts: 0, nextRetryAt: 0 };

    const rawAttempts = Number(row.attempts) || 1;
    const prevCapAttempts = Number(row.capacity_attempts) || 0;
    const nextCapAttempts = countAgainstMaxAttempts ? prevCapAttempts : prevCapAttempts + 1;
    const effectiveAttempts = countAgainstMaxAttempts ? rawAttempts : Math.max(0, rawAttempts - 1);
    const maxAttempts = Number(row.max_attempts) || 3;
    const maxCapacityAttempts = 6;
    const canRetry =
      retryDelayMs !== null &&
      (countAgainstMaxAttempts
        ? rawAttempts < maxAttempts
        : nextCapAttempts <= maxCapacityAttempts);

    if (canRetry) {
      const nextRetryAt = now + Math.max(0, retryDelayMs);
      this.db
        .prepare(
          `UPDATE memory_jobs SET status = 'pending', attempts = ?, capacity_attempts = ?, next_retry_at = ?, last_error = ?, updated_at = ? WHERE id = ?`
        )
        .run(effectiveAttempts, nextCapAttempts, nextRetryAt, errorMsg.slice(0, 500), now, jobId);
      return { willRetry: true, attempts: effectiveAttempts, nextRetryAt };
    }

    this.db
      .prepare(
        `UPDATE memory_jobs SET status = 'failed', capacity_attempts = ?, last_error = ?, updated_at = ? WHERE id = ?`
      )
      .run(nextCapAttempts, errorMsg.slice(0, 500), now, jobId);
    return { willRetry: false, attempts: rawAttempts, nextRetryAt: 0 };
  }

  public getNextRetryWaitMs(now = Date.now()): number | null {
    const settings = this.getMemorySettings();
    if (!settings.memoryEnabled) return null;
    const row: any = this.db
      .prepare(
        `SELECT MIN(next_retry_at) AS min_retry FROM memory_jobs WHERE status = 'pending' AND epoch = ?`
      )
      .get(settings.memoryEpoch);
    if (!row || row.min_retry === null || row.min_retry === undefined) return null;
    return Math.max(10, Number(row.min_retry) - now);
  }

  public getMemoryJob(jobId: string): MemoryJobRecord | null {
    const row = this.db.prepare(`SELECT * FROM memory_jobs WHERE id = ?`).get(jobId);
    return row ? this.mapJobRow(row) : null;
  }

  public getMemoryJobSummary(): MemoryJobSummary {
    const settings = this.getMemorySettings();
    const counts: any = this.db
      .prepare(
        `SELECT
          SUM(CASE WHEN status = 'processing' AND epoch = ? THEN 1 ELSE 0 END) AS active_count,
          SUM(CASE WHEN status = 'pending' AND epoch = ? THEN 1 ELSE 0 END) AS pending_count,
          SUM(CASE WHEN status = 'failed' AND epoch = ? THEN 1 ELSE 0 END) AS failed_count,
          SUM(CASE WHEN status = 'completed' AND epoch = ? THEN 1 ELSE 0 END) AS completed_count
         FROM memory_jobs`
      )
      .get(
        settings.memoryEpoch,
        settings.memoryEpoch,
        settings.memoryEpoch,
        settings.memoryEpoch
      );

    return {
      activeCount: Number(counts?.active_count) || 0,
      pendingCount: Number(counts?.pending_count) || 0,
      failedCount: Number(counts?.failed_count) || 0,
      completedCount: Number(counts?.completed_count) || 0,
      lastStatus: settings.lastStatus,
      lastError: settings.lastError,
      lastAttemptAt: settings.lastAttemptAt,
      lastSuccessAt: settings.lastSuccessAt,
      nextRetryAt: settings.nextRetryAt,
      waitingReason: settings.waitingReason,
      errorClass: settings.errorClass,
    };
  }

  public listCustomProviders(): StoredCustomProviderRecord[] {
    const rows = this.db
      .prepare(`SELECT * FROM custom_providers ORDER BY created_at DESC`)
      .all() as any[];
    return rows.map((row) => {
      let models: StoredCustomModelRecord[] = [];
      try {
        const parsed = JSON.parse(row.models_json || '[]');
        if (Array.isArray(parsed)) models = parsed;
      } catch {
        models = [];
      }
      let customHeaders: Record<string, string> | undefined;
      try {
        const parsedHeaders = JSON.parse(row.custom_headers_json || '{}');
        if (parsedHeaders && typeof parsedHeaders === 'object' && !Array.isArray(parsedHeaders)) {
          if (Object.keys(parsedHeaders).length > 0) customHeaders = parsedHeaders;
        }
      } catch {}
      let endpoints: StoredCustomProviderRecord['endpoints'] | undefined;
      try {
        const parsedEp = JSON.parse(row.endpoints_json || '{}');
        if (parsedEp && typeof parsedEp === 'object' && !Array.isArray(parsedEp)) {
          if (Object.keys(parsedEp).length > 0) endpoints = parsedEp;
        }
      } catch {}
      const fmt = row.format === 'anthropic' || row.format === 'ollama' ? row.format : 'openai';
      const rawAuth = String(row.auth_method || '').trim();
      const authMethod: StoredCustomProviderRecord['authMethod'] =
        rawAuth === 'x-api-key' || rawAuth === 'custom_header' || rawAuth === 'none' || rawAuth === 'bearer'
          ? rawAuth
          : row.requires_key
          ? fmt === 'anthropic'
            ? 'x-api-key'
            : 'bearer'
          : 'none';
      return {
        id: String(row.id),
        name: String(row.name || ''),
        ...(row.description ? { description: String(row.description) } : {}),
        baseUrl: String(row.base_url || ''),
        format: fmt,
        requiresKey: Boolean(row.requires_key),
        authMethod,
        ...(row.auth_header_name ? { authHeaderName: String(row.auth_header_name) } : {}),
        ...(customHeaders ? { customHeaders } : {}),
        ...(typeof row.timeout_ms === 'number' && row.timeout_ms > 0 ? { timeoutMs: row.timeout_ms } : {}),
        ...(row.docs_url ? { docsUrl: String(row.docs_url) } : {}),
        ...(row.signup_url ? { signupUrl: String(row.signup_url) } : {}),
        ...(endpoints ? { endpoints } : {}),
        supportsDiscovery: row.supports_discovery === undefined ? true : Boolean(row.supports_discovery),
        ...(row.default_model_id ? { defaultModelId: String(row.default_model_id) } : {}),
        isEnabled: Boolean(row.is_enabled),
        models,
        createdAt: Number(row.created_at) || Date.now(),
        updatedAt: Number(row.updated_at) || Date.now(),
      };
    });
  }

  public upsertCustomProvider(record: StoredCustomProviderRecord): StoredCustomProviderRecord {
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO custom_providers (
          id, name, description, base_url, format, requires_key,
          auth_method, auth_header_name, custom_headers_json, timeout_ms,
          docs_url, signup_url, endpoints_json, supports_discovery, default_model_id,
          is_enabled, models_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          description = excluded.description,
          base_url = excluded.base_url,
          format = excluded.format,
          requires_key = excluded.requires_key,
          auth_method = excluded.auth_method,
          auth_header_name = excluded.auth_header_name,
          custom_headers_json = excluded.custom_headers_json,
          timeout_ms = excluded.timeout_ms,
          docs_url = excluded.docs_url,
          signup_url = excluded.signup_url,
          endpoints_json = excluded.endpoints_json,
          supports_discovery = excluded.supports_discovery,
          default_model_id = excluded.default_model_id,
          is_enabled = excluded.is_enabled,
          models_json = excluded.models_json,
          updated_at = excluded.updated_at`
      )
      .run(
        record.id,
        record.name,
        record.description || '',
        record.baseUrl,
        record.format,
        record.requiresKey ? 1 : 0,
        record.authMethod || (record.requiresKey ? (record.format === 'anthropic' ? 'x-api-key' : 'bearer') : 'none'),
        record.authHeaderName || '',
        JSON.stringify(record.customHeaders || {}),
        typeof record.timeoutMs === 'number' && record.timeoutMs > 0 ? Math.round(record.timeoutMs) : null,
        record.docsUrl || '',
        record.signupUrl || '',
        JSON.stringify(record.endpoints || {}),
        record.supportsDiscovery === false ? 0 : 1,
        record.defaultModelId || '',
        record.isEnabled ? 1 : 0,
        JSON.stringify(record.models || []),
        record.createdAt || now,
        now
      );
    return { ...record, updatedAt: now };
  }

  public deleteCustomProvider(id: string): boolean {
    const res = this.db.prepare(`DELETE FROM custom_providers WHERE id = ?`).run(id);
    return Number(res.changes) > 0;
  }

  public getAppEndpoint(key: string): string | null {
    const row: any = this.db
      .prepare(`SELECT value FROM app_endpoints WHERE key = ?`)
      .get(key);
    return row && typeof row.value === 'string' ? row.value : null;
  }

  public setAppEndpoint(key: string, value: string): void {
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO app_endpoints (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .run(key, value, now);
  }

  public ensureLocalOwnerUser(): { id: string; username: string; role: 'owner' } {
    const now = Date.now();
    const existing: any = this.db.prepare(`SELECT id, username, role FROM users WHERE id = 'local_owner'`).get();
    if (existing) {
      return {
        id: String(existing.id),
        username: String(existing.username),
        role: 'owner',
      };
    }
    this.db
      .prepare(
        `INSERT INTO users (id, username, role, created_at, updated_at)
         VALUES ('local_owner', 'local_owner', 'owner', ?, ?)`
      )
      .run(now, now);
    return { id: 'local_owner', username: 'local_owner', role: 'owner' };
  }

  public createAuthSession(params: {
    id: string;
    userId: string;
    tokenHash: string;
    csrfToken: string;
    originHint?: string;
    expiresAt: number;
  }): void {
    const now = Date.now();
    this.db
      .prepare(`DELETE FROM auth_sessions WHERE expires_at <= ? OR revoked_at IS NOT NULL`)
      .run(now);
    this.db
      .prepare(
        `INSERT INTO auth_sessions (
          id, user_id, token_hash, csrf_token, origin_hint, expires_at, revoked_at, created_at, last_seen_at
        ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)`
      )
      .run(
        params.id,
        params.userId,
        params.tokenHash,
        params.csrfToken,
        params.originHint || '',
        params.expiresAt,
        now,
        now
      );
  }

  public getAuthSessionByTokenHash(tokenHash: string): {
    id: string;
    userId: string;
    username: string;
    csrfToken: string;
    expiresAt: number;
    revokedAt: number | null;
  } | null {
    const row: any = this.db
      .prepare(
        `SELECT s.id, s.user_id, s.csrf_token, s.expires_at, s.revoked_at, u.username
         FROM auth_sessions s
         LEFT JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`
      )
      .get(tokenHash);
    if (!row) return null;
    this.db.prepare(`UPDATE auth_sessions SET last_seen_at = ? WHERE id = ?`).run(Date.now(), row.id);
    return {
      id: String(row.id),
      userId: String(row.user_id),
      username: String(row.username || 'local_owner'),
      csrfToken: String(row.csrf_token),
      expiresAt: Number(row.expires_at) || 0,
      revokedAt: row.revoked_at ? Number(row.revoked_at) : null,
    };
  }

  public revokeAuthSession(sessionId: string): boolean {
    const res = this.db
      .prepare(`UPDATE auth_sessions SET revoked_at = ? WHERE id = ?`)
      .run(Date.now(), sessionId);
    return Number(res.changes) > 0;
  }

  public upsertEncryptedSecret(secretKey: string, encryptedBlob: string, keyMode: string): void {
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO secret_vault (secret_key, encrypted_blob, key_mode, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(secret_key) DO UPDATE SET
           encrypted_blob = excluded.encrypted_blob,
           key_mode = excluded.key_mode,
           updated_at = excluded.updated_at`
      )
      .run(secretKey, encryptedBlob, keyMode, now);
  }

  public getEncryptedSecret(secretKey: string): { encryptedBlob: string; keyMode: string; updatedAt: number } | null {
    const row: any = this.db
      .prepare(`SELECT encrypted_blob, key_mode, updated_at FROM secret_vault WHERE secret_key = ?`)
      .get(secretKey);
    if (!row) return null;
    return {
      encryptedBlob: String(row.encrypted_blob),
      keyMode: String(row.key_mode || 'ephemeral'),
      updatedAt: Number(row.updated_at) || 0,
    };
  }

  public deleteEncryptedSecret(secretKey: string): boolean {
    const res = this.db.prepare(`DELETE FROM secret_vault WHERE secret_key = ?`).run(secretKey);
    return Number(res.changes) > 0;
  }
}

export const storageDb = new LorphStorageDatabase();

