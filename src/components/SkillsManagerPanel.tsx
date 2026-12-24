import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Trash2,
  Download,
  Check,
  Loader2,
  AlertTriangle,
  ExternalLink,
  Cpu,
} from 'lucide-react';
import type {
  ComponentCatalogItem,
  SkillInspectionReport,
  SkillMetadataItem,
  WorkspaceInfo,
} from '../types';
import {
  discoverSkills,
  getComponentCatalog,
  inspectSkillSource,
  installSkill,
  toggleSkill,
  uninstallSkill,
  updateSkill,
  validateSkill,
} from '../services/agentApi';
import { useLanguage } from '../i18n/LanguageContext';

interface SkillsManagerPanelProps {
  skills: SkillMetadataItem[];
  workspaces: WorkspaceInfo[];
  activeWorkspace: WorkspaceInfo | null;
  onSkillsUpdated: (nextSkills?: SkillMetadataItem[]) => void;
}

export const SkillsManagerPanel: React.FC<SkillsManagerPanelProps> = ({
  skills,
  activeWorkspace,
  onSkillsUpdated,
}) => {
  const { t, dir } = useLanguage();
  const [rescanning, setRescanning] = useState(false);
  const [showInstallForm, setShowInstallForm] = useState(false);

  // Install flow state
  const [sourceType, setSourceType] = useState<'auto' | 'local' | 'archive' | 'git' | 'url'>('auto');
  const [sourceInput, setSourceInput] = useState('');
  const [inspecting, setInspecting] = useState(false);
  const [report, setReport] = useState<SkillInspectionReport | null>(null);
  const [installScope, setInstallScope] = useState<'user' | 'workspace'>('user');
  const [installAllowScripts, setInstallAllowScripts] = useState(false);
  const [installing, setInstalling] = useState(false);

  // Per-skill actions state
  const [busySkillId, setBusySkillId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [validationMap, setValidationMap] = useState<
    Record<string, { ok: boolean; errors: string[] }>
  >({});
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // LORPH Component Integration Matrix state
  const [catalog, setCatalog] = useState<ComponentCatalogItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);

  const loadCatalog = async () => {
    setCatalogLoading(true);
    try {
      const res = await getComponentCatalog();
      setCatalog(res.components || []);
    } catch {
      // Keep previous state on transient network failure
    } finally {
      setCatalogLoading(false);
    }
  };

  useEffect(() => {
    void loadCatalog();
  }, []);

  const writableActiveWorkspace =
    activeWorkspace && !activeWorkspace.readOnly && activeWorkspace.entryType !== 'file'
      ? activeWorkspace
      : null;

  const handleRescan = async () => {
    setRescanning(true);
    setFeedback(null);
    try {
      const next = await discoverSkills();
      onSkillsUpdated(next);
    } catch (err: any) {
      setFeedback({ ok: false, msg: err?.message || 'Failed to discover skills' });
    } finally {
      setRescanning(false);
    }
  };

  const handleInspect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceInput.trim()) return;
    setInspecting(true);
    setFeedback(null);
    setReport(null);
    setInstallAllowScripts(false);
    try {
      const inspected = await inspectSkillSource({
        source: sourceInput.trim(),
        sourceType: sourceType === 'auto' ? undefined : sourceType,
      });
      setReport(inspected);
    } catch (err: any) {
      setFeedback({ ok: false, msg: err?.message || 'Failed to inspect skill source' });
    } finally {
      setInspecting(false);
    }
  };

  const handleApproveInstall = async () => {
    if (!report || !report.valid) return;
    setInstalling(true);
    setFeedback(null);
    try {
      const scope =
        installScope === 'workspace' && writableActiveWorkspace ? 'workspace' : 'user';
      const res = await installSkill({
        stagingToken: report.stagingToken,
        scope,
        targetWorkspaceId: scope === 'workspace' ? writableActiveWorkspace?.id : undefined,
        allowScripts: report.hasScripts ? installAllowScripts : false,
      });
      onSkillsUpdated(res.skills);
      setReport(null);
      setSourceInput('');
      setShowInstallForm(false);
      setFeedback({ ok: true, msg: `${res.skill.name}` });
    } catch (err: any) {
      setFeedback({ ok: false, msg: err?.message || 'Failed to install skill' });
    } finally {
      setInstalling(false);
    }
  };

  const handleToggle = async (
    skill: SkillMetadataItem,
    patch: { isEnabled?: boolean; allowScripts?: boolean }
  ) => {
    setBusySkillId(skill.id);
    setFeedback(null);
    try {
      const res = await toggleSkill(skill.id, patch);
      onSkillsUpdated(res.skills);
    } catch (err: any) {
      setFeedback({ ok: false, msg: err?.message || 'Failed to update skill' });
    } finally {
      setBusySkillId(null);
    }
  };

  const handleValidate = async (skill: SkillMetadataItem) => {
    setBusySkillId(skill.id);
    setFeedback(null);
    try {
      const res = await validateSkill(skill.id);
      setValidationMap((prev) => ({
        ...prev,
        [skill.id]: { ok: res.ok, errors: res.errors || [] },
      }));
      const fresh = await discoverSkills().catch(() => undefined);
      if (fresh) onSkillsUpdated(fresh);
    } catch (err: any) {
      setValidationMap((prev) => ({
        ...prev,
        [skill.id]: { ok: false, errors: [err?.message || 'Validation failed'] },
      }));
    } finally {
      setBusySkillId(null);
    }
  };

  const handleUpdate = async (skill: SkillMetadataItem) => {
    setBusySkillId(skill.id);
    setFeedback(null);
    try {
      const res = await updateSkill(skill.id);
      onSkillsUpdated(res.skills);
      setFeedback({ ok: true, msg: `${res.skill.name}` });
    } catch (err: any) {
      setFeedback({ ok: false, msg: err?.message || 'Failed to update skill' });
    } finally {
      setBusySkillId(null);
    }
  };

  const handleUninstall = async (skill: SkillMetadataItem) => {
    setBusySkillId(skill.id);
    setFeedback(null);
    try {
      const res = await uninstallSkill(skill.id);
      onSkillsUpdated(res.skills);
      setConfirmDeleteId(null);
    } catch (err: any) {
      setFeedback({ ok: false, msg: err?.message || 'Failed to uninstall skill' });
    } finally {
      setBusySkillId(null);
    }
  };

  return (
    <div dir={dir} className="space-y-4">
      {/* Header Row */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h4 className="text-sm font-semibold text-foreground">{t.agent.skillsHeading}</h4>
          <p className="text-xs text-muted-foreground mt-0.5">{t.agent.skillsSubtitle}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setShowInstallForm((prev) => !prev);
              setReport(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-black hover:bg-white/90 text-xs font-semibold cursor-pointer"
          >
            <Plus size={13} />
            <span>{t.agent.skillsInstallBtn}</span>
          </button>

          <button
            type="button"
            disabled={rescanning}
            onClick={() => void handleRescan()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border hover:bg-white/10 text-xs font-medium text-foreground cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={12} className={rescanning ? 'animate-spin' : ''} />
            <span>{t.agent.skillsRediscoverBtn}</span>
          </button>
        </div>
      </div>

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

      {/* Install & Pre-Inspect Drawer */}
      {showInstallForm && (
        <div className="p-4 rounded-xl border border-border bg-white/[0.02] space-y-3">
          <form onSubmit={handleInspect} className="space-y-2.5">
            <label className="block text-xs font-medium text-foreground">
              {t.agent.skillsSourceLabel}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as any)}
                className="sm:w-44 bg-background border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground focus:outline-none"
              >
                <option value="auto">{t.agent.skillsSourceAuto}</option>
                <option value="local">{t.agent.skillsSourceLocal}</option>
                <option value="archive">{t.agent.skillsSourceArchive}</option>
                <option value="git">{t.agent.skillsSourceGit}</option>
                <option value="url">{t.agent.skillsSourceUrl}</option>
              </select>
              <input
                type="text"
                dir="ltr"
                value={sourceInput}
                onChange={(e) => setSourceInput(e.target.value)}
                placeholder="/path/to/skill or https://.../SKILL.md"
                className="flex-1 bg-background/70 border border-border rounded-lg px-3 py-1.5 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none"
              />
              <button
                type="submit"
                disabled={inspecting || !sourceInput.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-border hover:bg-white/10 text-xs font-medium text-foreground disabled:opacity-40 cursor-pointer shrink-0"
              >
                {inspecting ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                <span>{t.agent.skillsInspectBtn}</span>
              </button>
            </div>
          </form>

          {/* Security Inspection Report Card */}
          {report && (
            <div className="pt-3 border-t border-border/80 space-y-3">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span dir="ltr" className="text-xs font-mono font-semibold text-foreground">
                      {report.name}
                    </span>
                    {report.version && (
                      <span className="text-[11px] font-mono text-muted-foreground">
                        v{report.version}
                      </span>
                    )}
                    <span className="text-[11px] font-mono text-muted-foreground">
                      · {report.sourceType}
                    </span>
                    {report.valid ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                        <ShieldCheck size={12} />
                        <span>{t.agent.skillsValidationPassed}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-rose-400">
                        <XCircle size={12} />
                        <span>{t.agent.skillsValidationFailed}</span>
                      </span>
                    )}
                  </div>
                  <p dir="auto" className="text-xs text-muted-foreground">
                    {report.description}
                  </p>
                </div>
              </div>

              {report.errors.length > 0 && (
                <div className="px-3 py-2 rounded-lg border border-rose-500/35 bg-rose-500/10 text-xs text-rose-300 space-y-1">
                  {report.errors.map((err, i) => (
                    <div key={i}>{err}</div>
                  ))}
                </div>
              )}

              {/* Files & Scripts & Risk Findings */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                <div className="p-2.5 rounded-lg border border-border/70 bg-background/50 space-y-1">
                  <div className="font-medium text-foreground">
                    Files ({report.files.length}) · Scripts ({report.scripts.length})
                  </div>
                  <div dir="ltr" className="font-mono text-muted-foreground max-h-24 overflow-y-auto space-y-0.5">
                    {report.files.slice(0, 15).map((f) => (
                      <div key={f} className="truncate">
                        {f}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-2.5 rounded-lg border border-border/70 bg-background/50 space-y-1">
                  <div className="font-medium text-foreground flex items-center gap-1.5">
                    <ShieldAlert size={12} className="text-amber-400" />
                    <span>{t.agent.skillsRiskFindings}</span>
                  </div>
                  {report.riskFindings.length === 0 ? (
                    <div className="text-emerald-400">{t.agent.skillsNoScripts}</div>
                  ) : (
                    <div className="space-y-1 max-h-24 overflow-y-auto">
                      {report.riskFindings.map((rf, i) => (
                        <div
                          key={i}
                          className={`flex items-start gap-1.5 ${
                            rf.severity === 'high'
                              ? 'text-rose-400'
                              : rf.severity === 'medium'
                              ? 'text-amber-300'
                              : 'text-muted-foreground'
                          }`}
                        >
                          <AlertTriangle size={11} className="shrink-0 mt-0.5" />
                          <span dir="ltr" className="font-mono">
                            [{rf.severity}] {rf.file}: {rf.detail}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {report.instructionsPreview && (
                <pre
                  dir="auto"
                  className="text-[11px] font-mono text-muted-foreground bg-background/60 border border-border/70 rounded-lg p-2.5 max-h-28 overflow-auto whitespace-pre-wrap"
                >
                  {report.instructionsPreview}
                </pre>
              )}

              {/* Scope + Scripts Opt-In + Approve Install */}
              <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
                <div className="flex items-center gap-3 flex-wrap text-xs">
                  <select
                    value={installScope}
                    onChange={(e) => setInstallScope(e.target.value as 'user' | 'workspace')}
                    className="bg-background border border-border rounded-lg px-2.5 py-1 text-xs text-foreground focus:outline-none"
                  >
                    <option value="user">{t.agent.skillsScopeUser}</option>
                    {writableActiveWorkspace && (
                      <option value="workspace">
                        {t.agent.skillsScopeWorkspace} ({writableActiveWorkspace.name})
                      </option>
                    )}
                  </select>

                  {report.hasScripts && (
                    <label className="inline-flex items-center gap-1.5 text-amber-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={installAllowScripts}
                        onChange={(e) => setInstallAllowScripts(e.target.checked)}
                        className="rounded border-border"
                      />
                      <span>{t.agent.skillAllowScripts}</span>
                    </label>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!report.valid || installing}
                  onClick={() => void handleApproveInstall()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white text-black hover:bg-white/90 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  {installing ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                  <span>{t.agent.skillsApproveInstallBtn}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Skills List */}
      {skills.length === 0 ? (
        <p className="text-xs text-muted-foreground py-6 text-center border border-border/60 rounded-xl">
          {t.agent.skillsNoFound}
        </p>
      ) : (
        <div className="space-y-2">
          {skills.map((skill) => {
            const valState = validationMap[skill.id];
            const isBusy = busySkillId === skill.id;

            return (
              <div
                key={skill.id}
                className="p-3.5 rounded-xl border border-border bg-white/[0.015] space-y-2"
              >
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Sparkles size={13} className="text-muted-foreground shrink-0" />
                      <span dir="ltr" className="text-xs font-semibold font-mono text-foreground">
                        /{skill.name}
                      </span>
                      {skill.version && (
                        <span className="text-[11px] font-mono text-muted-foreground">
                          v{skill.version}
                        </span>
                      )}
                      <span className="text-[11px] text-muted-foreground">· {skill.scope}</span>
                      {skill.sourceType && (
                        <span className="text-[11px] font-mono text-muted-foreground">
                          · {skill.sourceType}
                        </span>
                      )}
                      {skill.hasScripts && (
                        <span className="text-[11px] text-amber-400">· {t.agent.skillHasScripts}</span>
                      )}
                    </div>

                    <p dir="auto" className="text-xs text-muted-foreground leading-relaxed">
                      {skill.description}
                    </p>

                    <div dir="ltr" className="text-[11px] font-mono text-muted-foreground/75 truncate">
                      {skill.sourcePath}
                    </div>
                  </div>

                  {/* Skill Controls */}
                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleValidate(skill)}
                      className="px-2 py-1 rounded-md border border-border hover:bg-white/10 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {t.agent.skillsValidateBtn}
                    </button>

                    {skill.installSource && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleUpdate(skill)}
                        className="px-2 py-1 rounded-md border border-border hover:bg-white/10 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        {t.agent.skillsUpdateBtn}
                      </button>
                    )}

                    {confirmDeleteId === skill.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleUninstall(skill)}
                          className="px-2 py-1 rounded-md bg-rose-500 text-white text-[11px] font-medium cursor-pointer"
                        >
                          {t.common.delete}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded-md border border-border text-[11px] text-muted-foreground cursor-pointer"
                        >
                          {t.common.cancel}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(skill.id)}
                        title={t.agent.skillsUninstallBtn}
                        className="p-1.5 rounded-md border border-border hover:bg-rose-500/10 text-rose-400 cursor-pointer"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}

                    <label className="inline-flex items-center gap-1.5 text-xs text-foreground cursor-pointer ps-1">
                      <input
                        type="checkbox"
                        disabled={isBusy}
                        checked={skill.isEnabled}
                        onChange={(e) => void handleToggle(skill, { isEnabled: e.target.checked })}
                        className="rounded border-border"
                      />
                      <span>
                        {skill.isEnabled
                          ? t.agent.activeWorkspaceBadge
                          : t.settingsModal.disabledBadge}
                      </span>
                    </label>
                  </div>
                </div>

                {skill.hasScripts && (
                  <div className="pt-1 flex items-center gap-3 flex-wrap">
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={isBusy}
                        checked={skill.allowScripts}
                        onChange={(e) => void handleToggle(skill, { allowScripts: e.target.checked })}
                        className="rounded border-border"
                      />
                      <span>{t.agent.skillAllowScripts}</span>
                    </label>
                  </div>
                )}

                {valState && (
                  <div
                    className={`text-[11px] px-2.5 py-1.5 rounded-lg border ${
                      valState.ok
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                    }`}
                  >
                    {valState.ok
                      ? t.agent.skillsValidationPassed
                      : `${t.agent.skillsValidationFailed}: ${valState.errors.join('; ')}`}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* LORPH Component & Skill Integration Matrix */}
      <div className="pt-4 border-t border-border/80 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Cpu size={14} className="text-sky-400 shrink-0" />
            <h4 className="text-sm font-semibold text-foreground">{t.agent.componentMatrixTitle}</h4>
          </div>
          <button
            type="button"
            disabled={catalogLoading}
            onClick={() => void loadCatalog()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border hover:bg-white/10 text-xs text-muted-foreground hover:text-foreground cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={11} className={catalogLoading ? 'animate-spin' : ''} />
            <span>{t.common.refresh}</span>
          </button>
        </div>

        {catalogLoading && catalog.length === 0 ? (
          <div className="py-4 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 size={13} className="animate-spin" />
            <span>{t.common.loading}</span>
          </div>
        ) : (
          <div className="space-y-2">
            {catalog.map((item) => {
              const badgeClass =
                item.status === 'PASS'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : item.status === 'BLOCKED'
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                  : item.status === 'FAIL'
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                  : 'border-border bg-white/[0.04] text-muted-foreground';

              return (
                <div
                  key={item.id}
                  className="p-3 rounded-xl border border-border/80 bg-white/[0.015] space-y-1.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      <span className="font-semibold text-foreground">{item.name}</span>
                      <span className="text-[11px] font-mono text-sky-300">{item.componentType}</span>
                      <span dir="ltr" className="text-[11px] font-mono text-muted-foreground">
                        {item.versionOrSha.slice(0, 12)}
                      </span>
                      <span className="text-[11px] font-mono text-muted-foreground">· {item.license}</span>
                    </div>

                    <span
                      dir="ltr"
                      className={`text-[10px] font-mono px-2 py-0.5 rounded border shrink-0 ${badgeClass}`}
                    >
                      {item.status}
                    </span>
                  </div>

                  <div className="text-[11px] text-muted-foreground space-y-0.5">
                    <div>
                      <span className="text-foreground/80 font-medium">LORPH:</span>{' '}
                      <span dir="ltr" className="font-mono">{item.lorphIntegration.join(', ')}</span>
                    </div>
                    <div>
                      <span className="text-foreground/80 font-medium">Runtime:</span>{' '}
                      <span>{item.runtimeMode}</span> ·{' '}
                      <span dir="ltr" className="font-mono">{item.unpackedSizeOrRepoSize}</span> ·{' '}
                      <span>{item.runtimeDependencies}</span>
                    </div>
                    <div>
                      <span className="text-foreground/80 font-medium">I/O:</span> {item.inputsOutputs}
                    </div>
                    {item.statusNote && (
                      <div className="text-[11px] text-foreground/75">{item.statusNote}</div>
                    )}
                    {item.repoUrl !== 'internal' && (
                      <div>
                        <a
                          href={item.repoUrl}
                          target="_blank"
                          rel="noreferrer"
                          dir="ltr"
                          className="inline-flex items-center gap-1 font-mono text-sky-400 hover:underline"
                        >
                          <span>{item.repoUrl}</span>
                          <ExternalLink size={10} />
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
