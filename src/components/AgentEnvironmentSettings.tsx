import React, { useEffect, useState } from 'react';
import {
  FolderGit2,
  FolderOpen,
  FileCode2,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Plug,
  ShieldCheck,
  AlertTriangle,
  Power,
} from 'lucide-react';
import type {
  ExecutionEnvironmentStatus,
  McpServerItem,
  SkillMetadataItem,
  WorkspaceInfo,
} from '../types';
import {
  addMcpServer,
  connectMcpServer,
  deleteMcpServer,
  deleteWorkspace,
  disconnectMcpServer,
  getExecutionStatus,
  listMcpServers,
  listSkills,
  listWorkspaces,
  reconnectAllMcpServers,
  reconnectMcpServer,
  registerWorkspace,
  updateWorkspace,
} from '../services/agentApi';
import { SkillsManagerPanel } from './SkillsManagerPanel';
import { useLanguage } from '../i18n/LanguageContext';

interface AgentEnvironmentSettingsProps {
  section: 'workspaces' | 'mcp' | 'skills';
  onChanged?: () => void;
  onOpenFsBrowser?: () => void;
}

export const AgentEnvironmentSettings: React.FC<AgentEnvironmentSettingsProps> = ({
  section,
  onChanged,
  onOpenFsBrowser,
}) => {
  const { t } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Workspaces state
  const [workspaces, setWorkspaces] = useState<WorkspaceInfo[]>([]);
  const [execStatus, setExecStatus] = useState<ExecutionEnvironmentStatus | null>(null);
  const [wsPath, setWsPath] = useState('');
  const [wsName, setWsName] = useState('');
  const [wsReadOnly, setWsReadOnly] = useState(false);

  // MCP state
  const [mcpServers, setMcpServers] = useState<McpServerItem[]>([]);
  const [mcpName, setMcpName] = useState('');
  const [mcpTransport, setMcpTransport] = useState<'stdio' | 'http'>('stdio');
  const [mcpCommand, setMcpCommand] = useState('');
  const [mcpArgs, setMcpArgs] = useState('');
  const [mcpEnvKeys, setMcpEnvKeys] = useState('');
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpTier, setMcpTier] = useState<'read_only' | 'workspace_write' | 'elevated'>('read_only');
  const [busyMcpId, setBusyMcpId] = useState<string | null>(null);
  const [reconnectingAll, setReconnectingAll] = useState(false);

  // Skills state
  const [skills, setSkills] = useState<SkillMetadataItem[]>([]);

  const loadSectionData = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      if (section === 'workspaces') {
        const [ws, ex] = await Promise.all([listWorkspaces(), getExecutionStatus()]);
        setWorkspaces(ws);
        setExecStatus(ex);
      } else if (section === 'mcp') {
        setMcpServers(await listMcpServers());
      } else {
        const [sk, ws] = await Promise.all([listSkills(), listWorkspaces()]);
        setSkills(sk);
        setWorkspaces(ws);
      }
    } catch (e: any) {
      setFeedback({ ok: false, msg: e?.message || 'Failed to load data' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSectionData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section]);

  const handleAddWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsPath.trim()) return;
    setFeedback(null);
    try {
      const res = await registerWorkspace({
        rootPath: wsPath.trim(),
        name: wsName.trim() || undefined,
        readOnly: wsReadOnly,
        activate: true,
        selectedForTask: true,
      });
      setWorkspaces(res.workspaces);
      setWsPath('');
      setWsName('');
      setWsReadOnly(false);
      setFeedback({ ok: true, msg: res.workspace.name });
      onChanged?.();
    } catch (err: any) {
      setFeedback({ ok: false, msg: err?.message || 'Failed to add workspace' });
    }
  };

  const handleAddMcp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mcpName.trim()) return;
    setFeedback(null);
    try {
      const res = await addMcpServer({
        name: mcpName.trim(),
        transport: mcpTransport,
        ...(mcpTransport === 'stdio'
          ? {
              command: mcpCommand.trim(),
              args: mcpArgs.trim() ? mcpArgs.trim().split(/\s+/) : [],
              envKeys: mcpEnvKeys
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
            }
          : { url: mcpUrl.trim() }),
        permissionTier: mcpTier,
      });
      setMcpServers(res.servers);
      setMcpName('');
      setMcpCommand('');
      setMcpArgs('');
      setMcpEnvKeys('');
      setMcpUrl('');
      onChanged?.();
    } catch (err: any) {
      setFeedback({ ok: false, msg: err?.message || 'Failed to add MCP server' });
    }
  };

  const handleReconnectAllMcp = async () => {
    setReconnectingAll(true);
    setFeedback(null);
    try {
      const res = await reconnectAllMcpServers();
      setMcpServers(res.servers);
      onChanged?.();
    } catch (err: any) {
      setFeedback({ ok: false, msg: err?.message || 'Failed to reconnect MCP servers' });
    } finally {
      setReconnectingAll(false);
    }
  };

  const activeWs = workspaces.find((w) => w.isActive) || null;

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2 ${
            feedback.ok
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
          }`}
        >
          {feedback.ok ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
          <span>{feedback.msg}</span>
        </div>
      )}

      {section === 'workspaces' && (
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h4 className="text-sm font-semibold text-foreground">{t.agent.workspacesHeading}</h4>
              <p className="text-xs text-muted-foreground mt-0.5">{t.agent.workspacesSubtitle}</p>
            </div>
            {onOpenFsBrowser && (
              <button
                type="button"
                onClick={onOpenFsBrowser}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border hover:bg-white/10 text-xs font-medium text-foreground cursor-pointer"
              >
                <FolderOpen size={13} />
                <span>{t.agent.browseLinuxFsBtn}</span>
              </button>
            )}
          </div>

          {execStatus && (
            <div className="p-3 rounded-xl border border-border bg-white/[0.015] flex items-start gap-2.5 text-xs">
              {execStatus.executionAvailable && execStatus.sandboxMode === 'bwrap' ? (
                <ShieldCheck size={15} className="text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle size={15} className="text-amber-400 shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5 min-w-0">
                <div className="font-medium text-foreground">
                  {execStatus.executionAvailable
                    ? execStatus.sandboxMode === 'bwrap'
                      ? t.agent.sandboxReady
                      : execStatus.sandboxMode === 'isolated_worker'
                      ? t.agent.sandboxIsolatedWorkerFull
                      : t.agent.sandboxSupervisedFull
                    : t.agent.sandboxDisabled}
                  {execStatus.bwrapVersion && (
                    <span className="ms-2 font-mono text-[11px] text-muted-foreground">
                      ({execStatus.bwrapVersion})
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  {t.agent.localizeExecutionReason(execStatus.reason)}
                </p>
              </div>
            </div>
          )}

          <form
            onSubmit={handleAddWorkspace}
            className="p-3.5 rounded-xl border border-border bg-white/[0.015] space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                dir="ltr"
                value={wsPath}
                onChange={(e) => setWsPath(e.target.value)}
                placeholder={t.agent.workspacePathPlaceholder}
                className="bg-transparent border border-border rounded-lg px-3 py-1.5 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none"
              />
              <input
                type="text"
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                placeholder={t.agent.workspaceNamePlaceholder}
                className="bg-transparent border border-border rounded-lg px-3 py-1.5 text-xs text-foreground placeholder-muted-foreground focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={wsReadOnly}
                  onChange={(e) => setWsReadOnly(e.target.checked)}
                  className="rounded border-border"
                />
                <span>{t.agent.readOnlyLabel}</span>
              </label>
              <button
                type="submit"
                disabled={!wsPath.trim()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-black hover:bg-white/90 text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                <Plus size={13} />
                <span>{t.agent.addWorkspaceBtn}</span>
              </button>
            </div>
          </form>

          {loading ? (
            <p className="text-xs text-muted-foreground py-4 text-center">{t.common.loading}</p>
          ) : workspaces.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center border border-border/60 rounded-xl">
              {t.agent.noWorkspaces}
            </p>
          ) : (
            <div className="space-y-2">
              {workspaces.map((ws) => (
                <div
                  key={ws.id}
                  className="p-3 rounded-xl border border-border bg-white/[0.015] flex items-center justify-between gap-3 flex-wrap"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <input
                        type="checkbox"
                        checked={Boolean(ws.selectedForTask)}
                        title={t.agent.workspaceTaskCheckboxHint}
                        onChange={async (e) => {
                          const res = await updateWorkspace(ws.id, {
                            selectedForTask: e.target.checked,
                          });
                          setWorkspaces(res.workspaces);
                          onChanged?.();
                        }}
                        className="rounded border-border cursor-pointer"
                      />
                      {ws.entryType === 'file' ? (
                        <FileCode2 size={14} className="text-sky-400 shrink-0" />
                      ) : (
                        <FolderGit2 size={14} className="text-muted-foreground shrink-0" />
                      )}
                      <span className="text-xs font-semibold text-foreground truncate">{ws.name}</span>
                      <span className="text-[11px] font-mono text-muted-foreground">
                        · {ws.entryType === 'file' ? t.agent.fileWorkspaceTag : t.agent.folderWorkspaceTag}
                      </span>
                      {ws.isActive && (
                        <span className="text-[11px] font-medium text-emerald-400">
                          · {t.agent.primaryWorkspaceTag}
                        </span>
                      )}
                      {ws.readOnly && (
                        <span className="text-[11px] text-amber-400">· {t.agent.readOnlyLabel}</span>
                      )}
                    </div>
                    <div dir="ltr" className="text-[11px] font-mono text-muted-foreground truncate ps-6">
                      {ws.rootPath}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!ws.isActive && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await updateWorkspace(ws.id, {
                            isActive: true,
                            selectedForTask: true,
                          });
                          setWorkspaces(res.workspaces);
                          onChanged?.();
                        }}
                        className="px-2.5 py-1 rounded-lg border border-border hover:bg-white/10 text-xs text-foreground cursor-pointer"
                      >
                        {t.agent.activateWorkspace}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await updateWorkspace(ws.id, { readOnly: !ws.readOnly });
                        setWorkspaces(res.workspaces);
                        onChanged?.();
                      }}
                      className="px-2.5 py-1 rounded-lg border border-border hover:bg-white/10 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {t.agent.readOnlyLabel}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await deleteWorkspace(ws.id);
                        setWorkspaces(res.workspaces);
                        onChanged?.();
                      }}
                      className="p-1.5 rounded-lg border border-border hover:bg-rose-500/10 text-rose-400 cursor-pointer"
                      title={t.common.delete}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {section === 'mcp' && (
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h4 className="text-sm font-semibold text-foreground">{t.agent.mcpHeading}</h4>
              <p className="text-xs text-muted-foreground mt-0.5">{t.agent.mcpSubtitle}</p>
            </div>
            {mcpServers.length > 0 && (
              <button
                type="button"
                disabled={reconnectingAll}
                onClick={() => void handleReconnectAllMcp()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border hover:bg-white/10 text-xs font-medium text-foreground cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={12} className={reconnectingAll ? 'animate-spin' : ''} />
                <span>{t.agent.mcpReconnectAllBtn}</span>
              </button>
            )}
          </div>

          <form
            onSubmit={handleAddMcp}
            className="p-3.5 rounded-xl border border-border bg-white/[0.015] space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={mcpName}
                onChange={(e) => setMcpName(e.target.value)}
                placeholder={t.agent.mcpNamePlaceholder}
                className="bg-transparent border border-border rounded-lg px-3 py-1.5 text-xs text-foreground placeholder-muted-foreground focus:outline-none"
              />
              <select
                value={mcpTransport}
                onChange={(e) => setMcpTransport(e.target.value as 'stdio' | 'http')}
                className="bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-foreground focus:outline-none"
              >
                <option value="stdio">stdio (local binary)</option>
                <option value="http">HTTP / SSE</option>
              </select>
              <select
                value={mcpTier}
                onChange={(e) => setMcpTier(e.target.value as any)}
                className="bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-foreground focus:outline-none"
              >
                <option value="read_only">read_only</option>
                <option value="workspace_write">workspace_write</option>
                <option value="elevated">elevated</option>
              </select>
            </div>

            {mcpTransport === 'stdio' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={mcpCommand}
                  onChange={(e) => setMcpCommand(e.target.value)}
                  placeholder={t.agent.mcpCommandPlaceholder}
                  className="bg-transparent border border-border rounded-lg px-3 py-1.5 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={mcpArgs}
                  onChange={(e) => setMcpArgs(e.target.value)}
                  placeholder={t.agent.mcpArgsPlaceholder}
                  className="bg-transparent border border-border rounded-lg px-3 py-1.5 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={mcpEnvKeys}
                  onChange={(e) => setMcpEnvKeys(e.target.value)}
                  placeholder={t.agent.mcpEnvKeysPlaceholder}
                  className="bg-transparent border border-border rounded-lg px-3 py-1.5 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none"
                />
              </div>
            ) : (
              <input
                type="url"
                dir="ltr"
                value={mcpUrl}
                onChange={(e) => setMcpUrl(e.target.value)}
                placeholder={t.agent.mcpUrlPlaceholder}
                className="w-full bg-transparent border border-border rounded-lg px-3 py-1.5 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none"
              />
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={
                  !mcpName.trim() || (mcpTransport === 'stdio' ? !mcpCommand.trim() : !mcpUrl.trim())
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-black hover:bg-white/90 text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                <Plus size={13} />
                <span>{t.common.add}</span>
              </button>
            </div>
          </form>

          {loading ? (
            <p className="text-xs text-muted-foreground py-4 text-center">{t.common.loading}</p>
          ) : mcpServers.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center border border-border/60 rounded-xl">
              {t.agent.mcpNoServers}
            </p>
          ) : (
            <div className="space-y-2">
              {mcpServers.map((srv) => (
                <div
                  key={srv.id}
                  className="p-3 rounded-xl border border-border bg-white/[0.015] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 min-w-0">
                      <Plug size={13} className="text-muted-foreground shrink-0" />
                      <span className="text-xs font-semibold text-foreground">{srv.name}</span>
                      <span className="text-[11px] font-mono text-muted-foreground">
                        · {srv.transport} · {srv.permissionTier}
                      </span>
                      <span
                        className={`text-[11px] font-medium ${
                          srv.lastStatus === 'connected'
                            ? 'text-emerald-400'
                            : srv.lastStatus === 'error'
                            ? 'text-rose-400'
                            : 'text-muted-foreground'
                        }`}
                      >
                        · {srv.lastStatus}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busyMcpId === srv.id}
                        onClick={async () => {
                          setBusyMcpId(srv.id);
                          setFeedback(null);
                          try {
                            const res = await reconnectMcpServer(srv.id);
                            setMcpServers(res.servers);
                            onChanged?.();
                          } catch (e: any) {
                            setFeedback({ ok: false, msg: e?.message || 'Reconnect failed' });
                            setMcpServers(await listMcpServers());
                          } finally {
                            setBusyMcpId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border hover:bg-white/10 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <RefreshCw size={11} className={busyMcpId === srv.id ? 'animate-spin' : ''} />
                        <span>{t.agent.mcpReconnectBtn}</span>
                      </button>

                      {srv.lastStatus === 'connected' ? (
                        <button
                          type="button"
                          disabled={busyMcpId === srv.id}
                          onClick={async () => {
                            setBusyMcpId(srv.id);
                            try {
                              const res = await disconnectMcpServer(srv.id);
                              setMcpServers(res.servers);
                              onChanged?.();
                            } finally {
                              setBusyMcpId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border hover:bg-white/10 text-xs text-foreground cursor-pointer"
                        >
                          <Power size={11} />
                          <span>{t.agent.mcpDisconnectBtn}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyMcpId === srv.id}
                          onClick={async () => {
                            setBusyMcpId(srv.id);
                            setFeedback(null);
                            try {
                              const res = await connectMcpServer(srv.id);
                              setMcpServers(res.servers);
                              onChanged?.();
                            } catch (e: any) {
                              setFeedback({ ok: false, msg: e?.message || 'Connection failed' });
                              setMcpServers(await listMcpServers());
                            } finally {
                              setBusyMcpId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border hover:bg-white/10 text-xs text-foreground cursor-pointer"
                        >
                          {busyMcpId === srv.id ? (
                            <RefreshCw size={11} className="animate-spin" />
                          ) : (
                            <Power size={11} />
                          )}
                          <span>{t.agent.mcpConnectBtn}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={async () => {
                          const res = await deleteMcpServer(srv.id);
                          setMcpServers(res.servers);
                          onChanged?.();
                        }}
                        className="p-1.5 rounded-lg border border-border hover:bg-rose-500/10 text-rose-400 cursor-pointer"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>

                  <div dir="ltr" className="text-[11px] font-mono text-muted-foreground truncate">
                    {srv.transport === 'stdio'
                      ? `${srv.command || ''} ${(srv.args || []).join(' ')}`
                      : srv.url || ''}
                  </div>

                  {srv.lastError && <p className="text-[11px] text-rose-400">{srv.lastError}</p>}

                  {srv.tools && srv.tools.length > 0 && (
                    <div className="text-[11px] font-mono text-muted-foreground">
                      Tools ({srv.tools.length}):{' '}
                      {srv.tools.map((tool) => tool.namespacedName).join(' · ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {section === 'skills' && (
        <SkillsManagerPanel
          skills={skills}
          workspaces={workspaces}
          activeWorkspace={activeWs}
          onSkillsUpdated={(nextSkills) => {
            if (nextSkills) {
              setSkills(nextSkills);
            } else {
              void loadSectionData();
            }
            onChanged?.();
          }}
        />
      )}
    </div>
  );
};
