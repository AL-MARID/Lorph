import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export const TARGET_SCHEMA_VERSION = 9;

function ensureColumn(db: DatabaseSync, table: string, column: string, definitionSql: string): void {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name?: string }>;
  if (!rows.some((r) => r.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definitionSql}`);
  }
}

export function backupDatabaseBeforeMigration(dbPath: string, currentVersion: number): string | null {
  if (!dbPath || dbPath === ':memory:' || currentVersion >= TARGET_SCHEMA_VERSION) {
    return null;
  }
  try {
    if (!fs.existsSync(dbPath)) return null;
    const stat = fs.statSync(dbPath);
    if (stat.size <= 4096) return null;
    const backupPath = `${dbPath}.bak-v${currentVersion}-${Date.now()}`;
    fs.copyFileSync(dbPath, backupPath);
    return backupPath;
  } catch {
    return null;
  }
}

export function runAdditiveMigrations(db: DatabaseSync, dbPath: string): {
  previousVersion: number;
  currentVersion: number;
  backupPath: string | null;
} {
  const verRow = db.prepare(`PRAGMA user_version`).get() as { user_version?: number } | undefined;
  const previousVersion = Number(verRow?.user_version) || 0;

  if (previousVersion >= TARGET_SCHEMA_VERSION) {
    return { previousVersion, currentVersion: previousVersion, backupPath: null };
  }

  const backupPath = backupDatabaseBeforeMigration(dbPath, previousVersion);

  db.exec('BEGIN IMMEDIATE');
  try {
    if (previousVersion < 1) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          username TEXT NOT NULL UNIQUE,
          role TEXT NOT NULL DEFAULT 'owner',
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS auth_sessions (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          token_hash TEXT NOT NULL UNIQUE,
          csrf_token TEXT NOT NULL,
          origin_hint TEXT NOT NULL DEFAULT '',
          expires_at INTEGER NOT NULL,
          revoked_at INTEGER,
          created_at INTEGER NOT NULL,
          last_seen_at INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_auth_sessions_token
          ON auth_sessions (token_hash, expires_at);

        CREATE TABLE IF NOT EXISTS secret_vault (
          secret_key TEXT PRIMARY KEY,
          encrypted_blob TEXT NOT NULL,
          key_mode TEXT NOT NULL DEFAULT 'ephemeral',
          updated_at INTEGER NOT NULL
        );
      `);
    }

    if (previousVersion < 2) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS workspaces (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          root_path TEXT NOT NULL UNIQUE,
          is_active INTEGER NOT NULL DEFAULT 0,
          read_only INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_workspaces_active
          ON workspaces (is_active DESC, updated_at DESC);
      `);
    }

    if (previousVersion < 3) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS agent_runs (
          id TEXT PRIMARY KEY,
          session_id TEXT NOT NULL,
          workspace_id TEXT,
          workspace_root TEXT NOT NULL DEFAULT '',
          model TEXT NOT NULL,
          approval_mode TEXT NOT NULL DEFAULT 'strict',
          goal TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'planning',
          plan_version INTEGER NOT NULL DEFAULT 1,
          step_count INTEGER NOT NULL DEFAULT 0,
          max_steps INTEGER NOT NULL DEFAULT 25,
          summary TEXT NOT NULL DEFAULT '',
          error_message TEXT NOT NULL DEFAULT '',
          execution_available INTEGER NOT NULL DEFAULT 0,
          execution_reason TEXT NOT NULL DEFAULT '',
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL,
          completed_at INTEGER
        );

        CREATE INDEX IF NOT EXISTS idx_agent_runs_session
          ON agent_runs (session_id, updated_at DESC);

        CREATE INDEX IF NOT EXISTS idx_agent_runs_status
          ON agent_runs (status, updated_at DESC);

        CREATE TABLE IF NOT EXISTS agent_tasks (
          id TEXT PRIMARY KEY,
          run_id TEXT NOT NULL,
          plan_version INTEGER NOT NULL DEFAULT 1,
          parent_task_id TEXT,
          sort_order INTEGER NOT NULL DEFAULT 0,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'pending',
          priority TEXT NOT NULL DEFAULT 'medium',
          level INTEGER NOT NULL DEFAULT 0,
          dependencies_json TEXT NOT NULL DEFAULT '[]',
          tools_json TEXT NOT NULL DEFAULT '[]',
          revision_note TEXT NOT NULL DEFAULT '',
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_agent_tasks_run
          ON agent_tasks (run_id, sort_order ASC);

        CREATE TABLE IF NOT EXISTS agent_steps (
          id TEXT PRIMARY KEY,
          run_id TEXT NOT NULL,
          task_id TEXT,
          step_index INTEGER NOT NULL,
          turn_index INTEGER NOT NULL DEFAULT 0,
          kind TEXT NOT NULL,
          tool_name TEXT,
          args_json TEXT,
          result_json TEXT,
          status TEXT NOT NULL,
          duration_ms INTEGER NOT NULL DEFAULT 0,
          error_message TEXT NOT NULL DEFAULT '',
          created_at INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_agent_steps_run
          ON agent_steps (run_id, step_index ASC);

        CREATE TABLE IF NOT EXISTS tool_approvals (
          id TEXT PRIMARY KEY,
          run_id TEXT NOT NULL,
          task_id TEXT,
          tool_name TEXT NOT NULL,
          risk_tier TEXT NOT NULL,
          args_summary TEXT NOT NULL DEFAULT '',
          target_paths_json TEXT NOT NULL DEFAULT '[]',
          diff_preview TEXT NOT NULL DEFAULT '',
          request_hash TEXT NOT NULL,
          decision TEXT NOT NULL DEFAULT 'pending',
          decision_note TEXT NOT NULL DEFAULT '',
          expires_at INTEGER NOT NULL,
          created_at INTEGER NOT NULL,
          decided_at INTEGER
        );

        CREATE INDEX IF NOT EXISTS idx_tool_approvals_run
          ON tool_approvals (run_id, decision, created_at DESC);
      `);
    }

    if (previousVersion < 4) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS mcp_servers (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          transport TEXT NOT NULL,
          command TEXT NOT NULL DEFAULT '',
          args_json TEXT NOT NULL DEFAULT '[]',
          env_keys_json TEXT NOT NULL DEFAULT '[]',
          url TEXT NOT NULL DEFAULT '',
          headers_json TEXT NOT NULL DEFAULT '{}',
          permission_tier TEXT NOT NULL DEFAULT 'read_only',
          is_enabled INTEGER NOT NULL DEFAULT 1,
          last_status TEXT NOT NULL DEFAULT 'disconnected',
          last_error TEXT NOT NULL DEFAULT '',
          tools_json TEXT NOT NULL DEFAULT '[]',
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS skill_configs (
          skill_id TEXT PRIMARY KEY,
          source_path TEXT NOT NULL,
          scope TEXT NOT NULL DEFAULT 'user',
          is_enabled INTEGER NOT NULL DEFAULT 1,
          allow_scripts INTEGER NOT NULL DEFAULT 0,
          updated_at INTEGER NOT NULL
        );
      `);
    }

    if (previousVersion < 5) {
      ensureColumn(db, 'workspaces', 'entry_type', `TEXT NOT NULL DEFAULT 'directory'`);
      ensureColumn(db, 'workspaces', 'selected_for_task', `INTEGER NOT NULL DEFAULT 0`);
      ensureColumn(db, 'workspaces', 'settings_json', `TEXT NOT NULL DEFAULT '{}'`);

      ensureColumn(db, 'agent_runs', 'selected_workspace_ids_json', `TEXT NOT NULL DEFAULT '[]'`);
      ensureColumn(db, 'agent_runs', 'last_event_seq', `INTEGER NOT NULL DEFAULT 0`);

      ensureColumn(db, 'skill_configs', 'install_source', `TEXT NOT NULL DEFAULT ''`);
      ensureColumn(db, 'skill_configs', 'source_type', `TEXT NOT NULL DEFAULT 'workspace'`);
      ensureColumn(db, 'skill_configs', 'version', `TEXT NOT NULL DEFAULT ''`);
      ensureColumn(db, 'skill_configs', 'integrity_sha256', `TEXT NOT NULL DEFAULT ''`);
      ensureColumn(db, 'skill_configs', 'permissions_json', `TEXT NOT NULL DEFAULT '[]'`);
      ensureColumn(db, 'skill_configs', 'verified', `INTEGER NOT NULL DEFAULT 1`);
      ensureColumn(db, 'skill_configs', 'installed_at', `INTEGER NOT NULL DEFAULT 0`);

      db.exec(`
        CREATE TABLE IF NOT EXISTS agent_activity_events (
          id TEXT PRIMARY KEY,
          run_id TEXT NOT NULL,
          task_id TEXT,
          seq INTEGER NOT NULL,
          type TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_agent_activity_events_run
          ON agent_activity_events (run_id, seq ASC);

        CREATE TABLE IF NOT EXISTS agent_run_terminals (
          id TEXT PRIMARY KEY,
          run_id TEXT NOT NULL,
          command TEXT NOT NULL,
          cwd TEXT NOT NULL DEFAULT '',
          exit_code INTEGER,
          duration_ms INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'running',
          stdout TEXT NOT NULL DEFAULT '',
          stderr TEXT NOT NULL DEFAULT '',
          truncated INTEGER NOT NULL DEFAULT 0,
          artifact_path TEXT NOT NULL DEFAULT '',
          elevated INTEGER NOT NULL DEFAULT 0,
          updated_at INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_agent_run_terminals_run
          ON agent_run_terminals (run_id, updated_at ASC);

        CREATE TABLE IF NOT EXISTS agent_run_diffs (
          id TEXT PRIMARY KEY,
          run_id TEXT NOT NULL,
          path TEXT NOT NULL,
          action TEXT NOT NULL,
          diff_text TEXT NOT NULL,
          additions INTEGER NOT NULL DEFAULT 0,
          deletions INTEGER NOT NULL DEFAULT 0,
          snapshot_id TEXT NOT NULL DEFAULT '',
          updated_at INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_agent_run_diffs_run
          ON agent_run_diffs (run_id, updated_at ASC);

        CREATE TABLE IF NOT EXISTS tool_execution_ledger (
          id TEXT PRIMARY KEY,
          run_id TEXT NOT NULL,
          idempotency_key TEXT NOT NULL,
          tool_name TEXT NOT NULL,
          args_hash TEXT NOT NULL,
          status TEXT NOT NULL,
          result_json TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          UNIQUE(run_id, idempotency_key)
        );
      `);
    }

    if (previousVersion < 6) {
      ensureColumn(db, 'agent_runs', 'checkpoint_json', `TEXT NOT NULL DEFAULT '{}'`);
      ensureColumn(db, 'agent_runs', 'tool_call_budget_note', `TEXT NOT NULL DEFAULT ''`);
    }

    if (previousVersion < 7) {
      ensureColumn(db, 'agent_runs', 'related_questions_json', `TEXT NOT NULL DEFAULT '[]'`);
    }

    if (previousVersion < 8) {
      ensureColumn(db, 'agent_runs', 'progress_ledger_json', `TEXT NOT NULL DEFAULT '[]'`);
    }

    if (previousVersion < 9) {
      ensureColumn(db, 'agent_runs', 'live_workspace_json', `TEXT NOT NULL DEFAULT '{}'`);
    }

    db.exec(`PRAGMA user_version = ${TARGET_SCHEMA_VERSION}`);
    db.exec('COMMIT');
    return { previousVersion, currentVersion: TARGET_SCHEMA_VERSION, backupPath };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {}
    throw err;
  }
}
