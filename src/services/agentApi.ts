import type {
  AgentApprovalMode,
  AgentApprovalRememberScope,
  AgentRunSnapshot,
  ComponentCatalogItem,
  ExecutionEnvironmentStatus,
  FsEntryItem,
  FsListResult,
  FsReadResult,
  LiveWorkspaceBrowserState,
  LiveWorkspaceGraphState,
  LiveWorkspaceSitemapState,
  McpServerItem,
  SkillInspectionReport,
  SkillMetadataItem,
  ToolRegistryHealthReport,
  WorkspaceDiffEntry,
  WorkspaceInfo,
  WorkspaceSettings,
} from '../types';
import { lorphFetch as fetch } from './authClient';

export interface AgentStreamEvent {
  type:
    | 'snapshot'
    | 'run_status'
    | 'tasks_updated'
    | 'text_delta'
    | 'reasoning_delta'
    | 'thinking_delta'
    | 'progress_ledger'
    | 'tool_started'
    | 'tool_finished'
    | 'approval_required'
    | 'approval_resolved'
    | 'terminal_started'
    | 'terminal_chunk'
    | 'terminal_finished'
    | 'diff_updated'
    | 'live_workspace'
    | 'activity_event'
    | 'error'
    | 'done';
  [key: string]: any;
}

async function readJsonResponse<T>(res: Response, fallbackError: string): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as any)?.error || (data as any)?.message || fallbackError);
  }
  return data as T;
}

export async function getExecutionStatus(): Promise<ExecutionEnvironmentStatus> {
  const res = await fetch('/api/execution/status');
  return readJsonResponse<ExecutionEnvironmentStatus>(res, 'Failed to load execution capabilities');
}

// =========================================================================
// OS FILESYSTEM EXPLORER APIs (INDEPENDENT OF WORKSPACE LOCK)
// =========================================================================

export async function getFsRoots(): Promise<Array<{ label: string; path: string }>> {
  const res = await fetch('/api/fs/roots');
  const data = await readJsonResponse<{ roots: Array<{ label: string; path: string }> }>(
    res,
    'Failed to load filesystem roots'
  );
  return data.roots || [];
}

export async function listFsDirectory(params?: {
  path?: string;
  hidden?: boolean;
  q?: string;
  cursor?: number;
  limit?: number;
  signal?: AbortSignal;
}): Promise<FsListResult> {
  const qs = new URLSearchParams();
  if (params?.path) qs.set('path', params.path);
  if (params?.hidden) qs.set('hidden', '1');
  if (params?.q) qs.set('q', params.q);
  if (typeof params?.cursor === 'number') qs.set('cursor', String(params.cursor));
  if (typeof params?.limit === 'number') qs.set('limit', String(params.limit));
  const res = await fetch(`/api/fs/list?${qs.toString()}`, { signal: params?.signal });
  return readJsonResponse<FsListResult>(res, 'Failed to list directory');
}

export async function searchFsEntries(params: {
  root?: string;
  q: string;
  hidden?: boolean;
  limit?: number;
  signal?: AbortSignal;
}): Promise<{ root: string; query: string; entries: FsEntryItem[] }> {
  const qs = new URLSearchParams();
  if (params.root) qs.set('root', params.root);
  qs.set('q', params.q);
  if (params.hidden) qs.set('hidden', '1');
  if (typeof params.limit === 'number') qs.set('limit', String(params.limit));
  const res = await fetch(`/api/fs/search?${qs.toString()}`, { signal: params.signal });
  return readJsonResponse(res, 'Failed to search filesystem');
}

export async function readFsFile(params: {
  path: string;
  startLine?: number;
  endLine?: number;
  maxLines?: number;
  viewer?: boolean;
  signal?: AbortSignal;
}): Promise<FsReadResult> {
  const qs = new URLSearchParams();
  qs.set('path', params.path);
  if (typeof params.startLine === 'number') qs.set('startLine', String(params.startLine));
  if (typeof params.endLine === 'number') qs.set('endLine', String(params.endLine));
  if (typeof params.maxLines === 'number') qs.set('maxLines', String(params.maxLines));
  if (params.viewer) qs.set('viewer', '1');
  const res = await fetch(`/api/fs/read?${qs.toString()}`, { signal: params.signal });
  return readJsonResponse<FsReadResult>(res, 'Failed to read file');
}

export async function searchProjectContent(params: {
  root?: string;
  q: string;
  subPath?: string;
  regex?: boolean;
  limit?: number;
  signal?: AbortSignal;
}): Promise<{
  rootPath: string;
  query: string;
  engine: 'rg' | 'node';
  truncated: boolean;
  matches: Array<{ path: string; line: number; column?: number; preview: string }>;
}> {
  const qs = new URLSearchParams();
  if (params.root) qs.set('root', params.root);
  qs.set('q', params.q);
  if (params.subPath) qs.set('subPath', params.subPath);
  if (params.regex) qs.set('regex', '1');
  if (typeof params.limit === 'number') qs.set('limit', String(params.limit));
  const res = await fetch(`/api/fs/content-search?${qs.toString()}`, { signal: params.signal });
  return readJsonResponse(res, 'Failed to search project content');
}

export async function mkdirFsPath(dirPath: string): Promise<{ path: string; created: boolean }> {
  const res = await fetch('/api/fs/mkdir', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: dirPath }),
  });
  return readJsonResponse(res, 'Failed to create directory');
}

// =========================================================================
// WORKSPACE MANAGEMENT & MULTI-SELECT CONTEXT
// =========================================================================

export async function listWorkspaces(): Promise<WorkspaceInfo[]> {
  const res = await fetch('/api/workspaces');
  const data = await readJsonResponse<{ workspaces: WorkspaceInfo[] }>(res, 'Failed to list workspaces');
  return data.workspaces || [];
}

export async function registerWorkspace(payload: {
  rootPath: string;
  name?: string;
  entryType?: 'directory' | 'file';
  readOnly?: boolean;
  activate?: boolean;
  selectedForTask?: boolean;
}): Promise<{ workspace: WorkspaceInfo; workspaces: WorkspaceInfo[] }> {
  const res = await fetch('/api/workspaces', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return readJsonResponse(res, 'Failed to register workspace');
}

export async function setWorkspaceSelection(
  selectedIds: string[],
  primaryWorkspaceId?: string
): Promise<{ workspaces: WorkspaceInfo[] }> {
  const res = await fetch('/api/workspaces/selection', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ selectedIds, primaryWorkspaceId }),
  });
  return readJsonResponse(res, 'Failed to update workspace selection');
}

export async function updateWorkspace(
  id: string,
  patch: {
    name?: string;
    readOnly?: boolean;
    isActive?: boolean;
    selectedForTask?: boolean;
    settings?: WorkspaceSettings;
  }
): Promise<{ workspace: WorkspaceInfo; workspaces: WorkspaceInfo[] }> {
  const res = await fetch(`/api/workspaces/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return readJsonResponse(res, 'Failed to update workspace');
}

export async function deleteWorkspace(id: string): Promise<{ deleted: boolean; workspaces: WorkspaceInfo[] }> {
  const res = await fetch(`/api/workspaces/${encodeURIComponent(id)}`, { method: 'DELETE' });
  return readJsonResponse(res, 'Failed to delete workspace');
}

export async function listWorkspaceFiles(
  workspaceId: string,
  query = '',
  subPath = '.',
  options?: { hidden?: boolean; signal?: AbortSignal }
): Promise<Array<{ path: string; type: 'file' | 'dir'; size: number }>> {
  const qs = new URLSearchParams();
  if (query) qs.set('q', query);
  if (subPath && subPath !== '.') qs.set('path', subPath);
  if (options?.hidden !== undefined) qs.set('hidden', options.hidden ? '1' : '0');
  const res = await fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/files?${qs.toString()}`, {
    signal: options?.signal,
  });
  const data = await readJsonResponse<{ files: Array<{ path: string; type: 'file' | 'dir'; size: number }> }>(
    res,
    'Failed to list workspace files'
  );
  return data.files || [];
}

export async function getWorkspaceDiff(
  workspaceId: string,
  runId?: string
): Promise<{ diffs?: WorkspaceDiffEntry[]; gitStatus?: any; gitDiff?: string }> {
  const qs = runId ? `?runId=${encodeURIComponent(runId)}` : '';
  const res = await fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/diff${qs}`);
  return readJsonResponse(res, 'Failed to fetch workspace diff');
}

export async function getAgentToolsHealth(model?: string): Promise<ToolRegistryHealthReport> {
  const qs = model ? `?model=${encodeURIComponent(model)}` : '';
  const res = await fetch(`/api/agent/tools/health${qs}`);
  return readJsonResponse<ToolRegistryHealthReport>(res, 'Failed to probe tool health');
}

export async function verifyAgentToolCalling(payload: {
  model: string;
  endpoint?: string;
  apiKey?: string;
  force?: boolean;
}): Promise<{
  ok: boolean;
  verified?: boolean;
  supported: boolean;
  mode?: 'native' | 'engine_prompt_tools';
  latencyMs: number;
  toolCallObserved?: boolean;
  toolName?: string;
  reason: string;
  error?: string;
  cached?: boolean;
  rateLimited?: boolean;
  retryAfterSec?: number;
  detail?: {
    capability?: string;
    reason?: string;
  };
}> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (payload.apiKey && payload.apiKey.trim()) {
    headers['Authorization'] = `Bearer ${payload.apiKey.trim()}`;
  }
  const { apiKey: _ignore, ...body } = payload;
  const res = await fetch('/api/agent/verify-tools', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  return readJsonResponse(res, 'Failed to verify tool calling');
}

// =========================================================================
// AGENT RUNS
// =========================================================================

export async function startAgentRun(payload: {
  sessionId: string;
  goal: string;
  model: string;
  workspaceId?: string;
  selectedWorkspaceIds?: string[];
  approvalMode?: AgentApprovalMode;
  browserAutonomousMode?: boolean;
  maxSteps?: number;
  endpoint?: string;
  apiKey?: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<AgentRunSnapshot> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (payload.apiKey && payload.apiKey.trim()) {
    headers['Authorization'] = `Bearer ${payload.apiKey.trim()}`;
  }
  const { apiKey: _ignore, ...body } = payload;
  const res = await fetch('/api/agent/runs', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const data = await readJsonResponse<{ run: AgentRunSnapshot }>(res, 'Failed to start agent run');
  return data.run;
}

export async function listAgentRuns(sessionId?: string): Promise<AgentRunSnapshot[]> {
  const qs = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : '';
  const res = await fetch(`/api/agent/runs${qs}`);
  const data = await readJsonResponse<{ runs: AgentRunSnapshot[] }>(res, 'Failed to list agent runs');
  return data.runs || [];
}

export async function getAgentRun(runId: string): Promise<AgentRunSnapshot> {
  const res = await fetch(`/api/agent/runs/${encodeURIComponent(runId)}`);
  const data = await readJsonResponse<{ run: AgentRunSnapshot }>(res, 'Failed to load agent run');
  return data.run;
}

export async function approveAgentAction(
  runId: string,
  payload: {
    approvalId: string;
    decision: 'approved' | 'denied';
    expectedHash?: string;
    note?: string;
    rememberScope?: AgentApprovalRememberScope;
  }
): Promise<{ ok: boolean; code?: string; error?: string }> {
  const res = await fetch(`/api/agent/runs/${encodeURIComponent(runId)}/approve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return readJsonResponse(res, 'Failed to submit approval decision');
}

export async function pauseAgentRun(runId: string): Promise<void> {
  const res = await fetch(`/api/agent/runs/${encodeURIComponent(runId)}/pause`, { method: 'POST' });
  await readJsonResponse(res, 'Failed to pause run');
}

export async function resumeAgentRun(
  runId: string,
  opts?: { endpoint?: string; apiKey?: string }
): Promise<void> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts?.apiKey && opts.apiKey.trim()) {
    headers['Authorization'] = `Bearer ${opts.apiKey.trim()}`;
  }
  const res = await fetch(`/api/agent/runs/${encodeURIComponent(runId)}/resume`, {
    method: 'POST',
    headers,
    body: JSON.stringify(opts?.endpoint ? { endpoint: opts.endpoint } : {}),
  });
  await readJsonResponse(res, 'Failed to resume run');
}

export async function cancelAgentRun(runId: string): Promise<void> {
  const res = await fetch(`/api/agent/runs/${encodeURIComponent(runId)}/cancel`, { method: 'POST' });
  await readJsonResponse(res, 'Failed to cancel run');
}

export async function rollbackAgentRun(runId: string): Promise<{ ok: boolean; restored: string[]; errors: string[] }> {
  const res = await fetch(`/api/agent/runs/${encodeURIComponent(runId)}/rollback`, { method: 'POST' });
  return readJsonResponse(res, 'Failed to rollback run changes');
}

export async function subscribeAgentRunStream(
  runId: string,
  onEvent: (event: AgentStreamEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  const res = await fetch(`/api/agent/runs/${encodeURIComponent(runId)}/stream`, {
    method: 'GET',
    signal,
  });
  if (!res.ok || !res.body) {
    throw new Error(`Agent stream failed (${res.status})`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    if (signal?.aborted) {
      await reader.cancel().catch(() => {});
      return;
    }
    const { value, done } = await reader.read();
    if (value) {
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const parsed = JSON.parse(line) as AgentStreamEvent;
          onEvent(parsed);
        } catch {}
      }
    }
    if (done) break;
  }
  if (buffer.trim()) {
    try {
      const parsed = JSON.parse(buffer) as AgentStreamEvent;
      onEvent(parsed);
    } catch {}
  }
}

// =========================================================================
// SKILLS LIFECYCLE MANAGER APIs
// =========================================================================

export async function listSkills(): Promise<SkillMetadataItem[]> {
  const res = await fetch('/api/skills');
  const data = await readJsonResponse<{ skills: SkillMetadataItem[] }>(res, 'Failed to load skills');
  return data.skills || [];
}

export async function discoverSkills(): Promise<SkillMetadataItem[]> {
  const res = await fetch('/api/skills/discover', { method: 'POST' });
  const data = await readJsonResponse<{ skills: SkillMetadataItem[] }>(res, 'Failed to discover skills');
  return data.skills || [];
}

export async function inspectSkillSource(payload: {
  source: string;
  sourceType?: 'local' | 'archive' | 'git' | 'url';
}): Promise<SkillInspectionReport> {
  const res = await fetch('/api/skills/inspect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await readJsonResponse<{ report: SkillInspectionReport }>(res, 'Failed to inspect skill source');
  return data.report;
}

export async function installSkill(payload: {
  stagingToken: string;
  scope?: 'user' | 'workspace';
  targetWorkspaceId?: string;
  allowScripts?: boolean;
}): Promise<{ skill: SkillMetadataItem; skills: SkillMetadataItem[] }> {
  const res = await fetch('/api/skills/install', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return readJsonResponse(res, 'Failed to install skill');
}

export async function toggleSkill(
  skillId: string,
  patch: { isEnabled?: boolean; allowScripts?: boolean }
): Promise<{ skill: SkillMetadataItem; skills: SkillMetadataItem[] }> {
  const res = await fetch(`/api/skills/${encodeURIComponent(skillId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return readJsonResponse(res, 'Failed to update skill');
}

export async function updateSkill(
  skillId: string
): Promise<{ skill: SkillMetadataItem; skills: SkillMetadataItem[] }> {
  const res = await fetch(`/api/skills/${encodeURIComponent(skillId)}/update`, {
    method: 'POST',
  });
  return readJsonResponse(res, 'Failed to update skill from source');
}

export async function validateSkill(
  skillId: string
): Promise<{ ok: boolean; errors: string[]; skill?: SkillMetadataItem }> {
  const res = await fetch(`/api/skills/${encodeURIComponent(skillId)}/validate`, {
    method: 'POST',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && typeof data.ok !== 'boolean') {
    throw new Error(data?.error || 'Failed to validate skill');
  }
  return data;
}

export async function uninstallSkill(
  skillId: string
): Promise<{ ok: boolean; removedPath?: string; skills: SkillMetadataItem[] }> {
  const res = await fetch(`/api/skills/${encodeURIComponent(skillId)}`, {
    method: 'DELETE',
  });
  return readJsonResponse(res, 'Failed to uninstall skill');
}

// =========================================================================
// MCP SERVERS APIs
// =========================================================================

export async function listMcpServers(): Promise<McpServerItem[]> {
  const res = await fetch('/api/mcp/servers');
  const data = await readJsonResponse<{ servers: McpServerItem[] }>(res, 'Failed to load MCP servers');
  return data.servers || [];
}

export async function addMcpServer(payload: {
  name: string;
  transport: 'stdio' | 'http';
  command?: string;
  args?: string[];
  envKeys?: string[];
  url?: string;
  headers?: Record<string, string>;
  permissionTier?: 'read_only' | 'workspace_write' | 'elevated';
}): Promise<{ server: McpServerItem; servers: McpServerItem[] }> {
  const res = await fetch('/api/mcp/servers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return readJsonResponse(res, 'Failed to add MCP server');
}

export async function connectMcpServer(id: string): Promise<{ server: McpServerItem; servers: McpServerItem[] }> {
  const res = await fetch(`/api/mcp/servers/${encodeURIComponent(id)}/connect`, { method: 'POST' });
  return readJsonResponse(res, 'Failed to connect MCP server');
}

export async function reconnectMcpServer(id: string): Promise<{ server: McpServerItem; servers: McpServerItem[] }> {
  const res = await fetch(`/api/mcp/servers/${encodeURIComponent(id)}/reconnect`, { method: 'POST' });
  return readJsonResponse(res, 'Failed to reconnect MCP server');
}

export async function reconnectAllMcpServers(): Promise<{
  results: Array<{ id: string; ok: boolean; error?: string }>;
  servers: McpServerItem[];
}> {
  const res = await fetch('/api/mcp/reconnect-all', { method: 'POST' });
  return readJsonResponse(res, 'Failed to reconnect MCP servers');
}

export async function disconnectMcpServer(id: string): Promise<{ disconnected: boolean; servers: McpServerItem[] }> {
  const res = await fetch(`/api/mcp/servers/${encodeURIComponent(id)}/disconnect`, { method: 'POST' });
  return readJsonResponse(res, 'Failed to disconnect MCP server');
}

export async function deleteMcpServer(id: string): Promise<{ deleted: boolean; servers: McpServerItem[] }> {
  const res = await fetch(`/api/mcp/servers/${encodeURIComponent(id)}`, { method: 'DELETE' });
  return readJsonResponse(res, 'Failed to delete MCP server');
}

export async function takeoverBrowserRun(
  runId: string
): Promise<{ ok: boolean; browser?: LiveWorkspaceBrowserState | null }> {
  const res = await fetch(`/api/agent/runs/${encodeURIComponent(runId)}/takeover`, { method: 'POST' });
  return readJsonResponse(res, 'Failed to take browser control');
}

export async function returnControlBrowserRun(
  runId: string,
  payload?: { endpoint?: string; apiKey?: string }
): Promise<{ ok: boolean; browser?: LiveWorkspaceBrowserState | null; resumed?: boolean }> {
  const res = await fetch(`/api/agent/runs/${encodeURIComponent(runId)}/return-control`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(payload?.apiKey ? { Authorization: `Bearer ${payload.apiKey}` } : {}),
    },
    body: JSON.stringify({ ...(payload?.endpoint ? { endpoint: payload.endpoint } : {}) }),
  });
  return readJsonResponse(res, 'Failed to return control to agent');
}

export async function setBrowserAutonomousMode(
  runId: string,
  enabled: boolean
): Promise<{ ok: boolean; enabled?: boolean; browser?: LiveWorkspaceBrowserState | null }> {
  const res = await fetch(`/api/agent/runs/${encodeURIComponent(runId)}/browser-autonomous`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  });
  return readJsonResponse(res, 'Failed to update browser autonomous mode');
}

export async function sendBrowserAction(
  runId: string,
  payload: {
    action: 'go_back' | 'go_forward' | 'reload' | 'tab_list' | 'tab_new' | 'tab_select' | 'tab_close' | 'screenshot' | 'goto';
    url?: string;
    tabIndex?: number;
  }
): Promise<{ ok: boolean; content?: string; browser?: LiveWorkspaceBrowserState | null }> {
  const res = await fetch(`/api/agent/runs/${encodeURIComponent(runId)}/browser-action`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return readJsonResponse(res, 'Failed to run browser action');
}

export async function getComponentCatalog(): Promise<{ components: ComponentCatalogItem[] }> {
  const res = await fetch('/api/agent/components/catalog');
  return readJsonResponse(res, 'Failed to load component catalog');
}

export async function getSitemapFlow(
  rootPath?: string,
  force = false
): Promise<{ sitemap: LiveWorkspaceSitemapState }> {
  const qs = new URLSearchParams();
  if (rootPath) qs.set('rootPath', rootPath);
  if (force) qs.set('force', 'true');
  const res = await fetch(`/api/sitemap-flow?${qs.toString()}`);
  return readJsonResponse(res, 'Failed to scan sitemap and user flow');
}

export async function getCodeGraph(
  rootPath?: string,
  focusTarget?: string
): Promise<{ graph: LiveWorkspaceGraphState }> {
  const qs = new URLSearchParams();
  if (rootPath) qs.set('rootPath', rootPath);
  if (focusTarget) qs.set('focusTarget', focusTarget);
  const res = await fetch(`/api/code-graph?${qs.toString()}`);
  return readJsonResponse(res, 'Failed to analyze code graph');
}
