import React, { useState, useEffect } from 'react';
import {
  X, RefreshCw, Key, Search,
  BarChart3, Activity, Terminal, ArrowUpRight, ArrowUpLeft,
  Layers, Eye, EyeOff, Play, Plus, Trash2, DownloadCloud, CheckCircle2,
  AlertCircle, XCircle
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  formatModelsCount,
  formatCallsCount,
  localizeProviderTier,
  localizeProviderStatus,
  localizeCallStatus,
  getSmartInputDir,
} from '../i18n/translations';
import { lorphFetch as fetch } from '../services/authClient';

export interface ProviderItem {
  id: string;
  name: string;
  tierLabel?: string;
  category: 'keyless' | 'key_optional' | 'key_required';
  signupUrl: string;
  keyHint?: string;
  baseUrl: string;
  format: 'openai' | 'ollama' | 'gemini';
  keyEnvVar: string;
  key: string;
  isEnabled: boolean;
  status: 'healthy' | 'degraded' | 'fail' | 'not_configured';
  latencyMs: number;
  lastChecked?: string;
  lastError?: string | null;
  modelsSyncedAt?: string;
  modelHealth?: Record<string, { ok: boolean; latencyMs: number; error?: string; preview?: string }>;
  models: Array<{
    id: string;
    name: string;
    providerName?: string;
    description?: string;
    isKeyless?: boolean;
    isCustom?: boolean;
  }>;
}

interface ProviderTestFeedback {
  status: string;
  latencyMs: number;
  note: string;
  modelTested?: string;
  responsePreview?: string;
  errorDetail?: string;
  testedModels?: number;
  healthyModels?: number;
  modelHealth?: Record<string, { ok: boolean; latencyMs: number; error?: string; preview?: string }>;
}

interface ProviderHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectModel?: (modelId: string) => void;
  onProvidersUpdated?: () => void;
  initialProviderIdToEdit?: string | null;
  onClearInitialProviderToEdit?: () => void;
}

export const ProviderHubModal: React.FC<ProviderHubModalProps> = ({
  isOpen,
  onClose,
  onSelectModel,
  onProvidersUpdated,
  initialProviderIdToEdit,
  onClearInitialProviderToEdit
}) => {
  const { lang, dir, isRtl, t } = useLanguage();
  const [activeTab, setActiveTab] = useState<'providers' | 'analytics' | 'logs' | 'system'>('providers');
  const [providers, setProviders] = useState<ProviderItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isBenchmarking, setIsBenchmarking] = useState(false);
  const [testingProviderId, setTestingProviderId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, ProviderTestFeedback>>({});
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const [analytics, setAnalytics] = useState<any>(null);
  const [filterCategory, setFilterCategory] = useState<'all' | 'keyless' | 'key_required' | 'healthy'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Configure Provider (Key + Live Models + Custom Models) Modal state
  const [selectedProviderForEdit, setSelectedProviderForEdit] = useState<ProviderItem | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [isSavingKey, setIsSavingKey] = useState(false);
  const [keySaveMessage, setKeySaveMessage] = useState<string | null>(null);
  const [showKeyText, setShowKeyText] = useState(false);

  // Per-provider custom model + live fetch state
  const [customModelInput, setCustomModelInput] = useState('');
  const [isAddingModel, setIsAddingModel] = useState(false);
  const [isSyncingModels, setIsSyncingModels] = useState(false);
  const [modelSyncStatus, setModelSyncStatus] = useState<string | null>(null);

  // Call Detail modal state
  const [selectedCallDetail, setSelectedCallDetail] = useState<any | null>(null);

  const fetchProviders = async (): Promise<ProviderItem[]> => {
    try {
      setIsLoading(true);
      const res = await fetch('/api/llm/providers');
      if (res.ok) {
        const data = await res.json();
        const list: ProviderItem[] = data.providers || [];
        setProviders(list);
        if (selectedProviderForEdit) {
          const refreshed = list.find(p => p.id === selectedProviderForEdit.id);
          if (refreshed) setSelectedProviderForEdit(refreshed);
        }
        return list;
      }
    } catch (e) {
      console.error('Failed to load providers:', e);
    } finally {
      setIsLoading(false);
    }
    return [];
  };

  const fetchAnalytics = async () => {
    try {
      const res = await fetch('/api/llm/analytics');
      if (res.ok) {
        const data = await res.json();
        setAnalytics(data);
      }
    } catch (e) {
      console.error('Failed to load analytics:', e);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchProviders().then((list) => {
        if (initialProviderIdToEdit) {
          const found = list.find(p => p.id === initialProviderIdToEdit);
          if (found) {
            setActiveTab('providers');
            setSelectedProviderForEdit(found);
            setKeyInput('');
            setKeySaveMessage(null);
            setModelSyncStatus(null);
          }
          onClearInitialProviderToEdit?.();
        }
      });
      fetchAnalytics();
    } else {
      setSelectedProviderForEdit(null);
      setSelectedCallDetail(null);
    }
  }, [isOpen, initialProviderIdToEdit]);

  const handleRunBenchmark = async () => {
    try {
      setIsBenchmarking(true);
      const res = await fetch('/api/llm/benchmark', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.results)) {
          const mapped: Record<string, ProviderTestFeedback> = {};
          for (const r of data.results) {
            mapped[r.id] = r;
          }
          setTestResults(prev => ({ ...prev, ...mapped }));
        }
        await fetchProviders();
        await fetchAnalytics();
        onProvidersUpdated?.();
      }
    } catch (e) {
      console.error('Benchmark failed:', e);
    } finally {
      setIsBenchmarking(false);
    }
  };

  const handleTestSingleProvider = async (providerId: string) => {
    try {
      setTestingProviderId(providerId);
      const res = await fetch(`/api/llm/benchmark/${encodeURIComponent(providerId)}`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        if (data.result) {
          setTestResults(prev => ({ ...prev, [providerId]: data.result }));
        }
        await fetchProviders();
        await fetchAnalytics();
        onProvidersUpdated?.();
      }
    } catch (e) {
      console.error('Single provider benchmark failed:', e);
    } finally {
      setTestingProviderId(null);
    }
  };

  const handleToggleProvider = async (providerId: string, currentEnabled: boolean) => {
    try {
      const res = await fetch('/api/llm/providers/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ providerId, enabled: !currentEnabled })
      });
      if (res.ok) {
        setProviders(prev => prev.map(p => p.id === providerId ? { ...p, isEnabled: !currentEnabled } : p));
        onProvidersUpdated?.();
      }
    } catch (e) {
      console.error('Toggle failed:', e);
    }
  };

  const handleSaveKey = async (overrideKey?: string) => {
    if (!selectedProviderForEdit) return;
    const keyToSave = overrideKey !== undefined ? overrideKey : keyInput.trim();
    try {
      setIsSavingKey(true);
      setKeySaveMessage(null);
      const res = await fetch('/api/llm/providers/key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerId: selectedProviderForEdit.id,
          apiKey: keyToSave
        })
      });
      const data = await res.json();
      if (res.ok) {
        const syncNote = data.syncMessage ? ` (${data.syncMessage})` : '';
        setKeySaveMessage((data.message || t.providerHub.keySavedFallback) + syncNote);
        setKeyInput('');
        await fetchProviders();
        await fetchAnalytics();
        onProvidersUpdated?.();
      } else {
        setKeySaveMessage(`${t.providerHub.keySaveErrorPrefix} ${data.error || t.providerHub.modelsSyncFailedFallback}`);
      }
    } catch (e: any) {
      setKeySaveMessage(`${t.providerHub.keySaveErrorPrefix} ${e.message}`);
    } finally {
      setIsSavingKey(false);
    }
  };

  const handleRefreshLiveModels = async () => {
    if (!selectedProviderForEdit) return;
    try {
      setIsSyncingModels(true);
      setModelSyncStatus(null);
      const res = await fetch(`/api/llm/providers/${encodeURIComponent(selectedProviderForEdit.id)}/models/refresh`, {
        method: 'POST'
      });
      const data = await res.json();
      setModelSyncStatus(data.message || (res.ok ? t.providerHub.modelsSyncedFallback : t.providerHub.modelsSyncFailedFallback));
      await fetchProviders();
      await fetchAnalytics();
      onProvidersUpdated?.();
    } catch (e: any) {
      setModelSyncStatus(`${t.providerHub.keySaveErrorPrefix} ${e.message}`);
    } finally {
      setIsSyncingModels(false);
    }
  };

  const handleAddCustomModelToProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProviderForEdit || !customModelInput.trim()) return;
    try {
      setIsAddingModel(true);
      setModelSyncStatus(null);
      const res = await fetch(`/api/llm/providers/${encodeURIComponent(selectedProviderForEdit.id)}/models`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modelId: customModelInput.trim() })
      });
      const data = await res.json();
      if (res.ok) {
        setCustomModelInput('');
        setModelSyncStatus(data.message || t.providerHub.customModelAddedFallback);
        await fetchProviders();
        onProvidersUpdated?.();
      } else {
        setModelSyncStatus(`${t.providerHub.keySaveErrorPrefix} ${data.message || t.providerHub.couldNotAddModel}`);
      }
    } catch (e: any) {
      setModelSyncStatus(`${t.providerHub.keySaveErrorPrefix} ${e.message}`);
    } finally {
      setIsAddingModel(false);
    }
  };

  const handleRemoveProviderModel = async (providerId: string, modelId: string) => {
    try {
      const res = await fetch(`/api/llm/providers/${encodeURIComponent(providerId)}/models`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modelId })
      });
      if (res.ok) {
        await fetchProviders();
        onProvidersUpdated?.();
      }
    } catch (e) {
      console.error('Remove model failed:', e);
    }
  };

  if (!isOpen) return null;

  const keylessCount = providers.filter(p => p.category === 'keyless' || p.category === 'key_optional').length;
  const healthyCount = providers.filter(p => p.status === 'healthy' && p.isEnabled).length;

  const filteredProviders = providers.filter(p => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.id.toLowerCase().includes(q) ||
      p.models.some(m => m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q));

    if (!matchesSearch) return false;
    if (filterCategory === 'keyless') return p.category === 'keyless' || p.category === 'key_optional';
    if (filterCategory === 'key_required') return p.category === 'key_required';
    if (filterCategory === 'healthy') return p.status === 'healthy';
    return true;
  });

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-[80] flex items-center justify-center p-2 sm:p-4 bg-black/85 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl h-[92vh] sm:h-[88vh] bg-card text-card-foreground border border-border rounded-2xl flex flex-col shadow-2xl overflow-hidden animate-fade-in-up relative"
        onClick={e => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-border gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/5 border border-border flex items-center justify-center text-foreground shrink-0">
              <Layers size={17} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-semibold text-foreground tracking-tight truncate">
                  {t.providerHub.title}
                </h2>
                <span className="text-[11px] font-mono text-muted-foreground">
                  {t.providerHub.activeKeylessSummary(healthyCount, keylessCount)}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5 truncate hidden sm:block">
                {t.providerHub.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.providerHub.closeAria}
            className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 transition-all duration-150 touch-manipulation select-none cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-6 border-b border-border bg-background/40">
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-hide min-w-0">
            <button
              type="button"
              onClick={() => setActiveTab('providers')}
              className={`px-3 sm:px-3.5 py-2.5 sm:py-3 text-xs sm:text-sm font-medium border-b-2 transition-all duration-150 active:bg-white/10 active:scale-[0.98] touch-manipulation select-none flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'providers'
                  ? 'border-foreground text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              <Key size={14} /> {t.providerHub.tabProviders}
            </button>
            <button
              type="button"
              onClick={() => { setActiveTab('analytics'); fetchAnalytics(); }}
              className={`px-3 sm:px-3.5 py-2.5 sm:py-3 text-xs sm:text-sm font-medium border-b-2 transition-all duration-150 active:bg-white/10 active:scale-[0.98] touch-manipulation select-none flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'analytics'
                  ? 'border-foreground text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              <BarChart3 size={14} /> {t.providerHub.tabAnalytics}
            </button>
            <button
              type="button"
              onClick={() => { setActiveTab('logs'); fetchAnalytics(); }}
              className={`px-3 sm:px-3.5 py-2.5 sm:py-3 text-xs sm:text-sm font-medium border-b-2 transition-all duration-150 active:bg-white/10 active:scale-[0.98] touch-manipulation select-none flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'logs'
                  ? 'border-foreground text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              <Activity size={14} /> {t.providerHub.tabLogs}
            </button>
            <button
              type="button"
              onClick={() => { setActiveTab('system'); fetchAnalytics(); }}
              className={`px-3 sm:px-3.5 py-2.5 sm:py-3 text-xs sm:text-sm font-medium border-b-2 transition-all duration-150 active:bg-white/10 active:scale-[0.98] touch-manipulation select-none flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'system'
                  ? 'border-foreground text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              <Terminal size={14} /> {t.providerHub.tabSystem}
            </button>
          </div>

          {activeTab === 'providers' ? (
            <button
              type="button"
              onClick={handleRunBenchmark}
              disabled={isBenchmarking}
              className="flex items-center gap-1.5 px-3 py-1.5 mb-2 sm:mb-0 text-xs font-medium bg-white text-black hover:bg-white/90 active:bg-white/80 active:scale-95 rounded-xl transition-all duration-150 touch-manipulation select-none cursor-pointer disabled:opacity-50 shrink-0"
            >
              <RefreshCw size={13} className={isBenchmarking ? 'animate-spin' : ''} />
              <span>{isBenchmarking ? t.providerHub.testingAll : t.providerHub.verifyAll}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={fetchAnalytics}
              className="flex items-center gap-1.5 px-3 py-1.5 mb-2 sm:mb-0 text-xs font-medium bg-white/5 hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 border border-border text-foreground rounded-xl transition-all duration-150 touch-manipulation select-none cursor-pointer shrink-0"
            >
              <RefreshCw size={13} />
              <span>{t.common.refresh}</span>
            </button>
          )}
        </div>

        {/* Tab 1: Providers & Keys */}
        {activeTab === 'providers' && (
          <div className="flex-1 flex flex-col overflow-hidden p-3.5 sm:p-6 gap-3.5 sm:gap-4">
            {/* Search & Filter Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="relative flex-1 min-w-0">
                <Search size={15} className="absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  dir={getSmartInputDir(searchQuery, dir)}
                  placeholder={t.providerHub.searchPlaceholder}
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full ps-9 pe-3 py-2 text-xs sm:text-sm bg-transparent border border-border rounded-xl text-foreground text-start placeholder:text-start placeholder:text-muted-foreground/60 focus:outline-none focus:border-ring transition-colors"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-background/60 border border-border rounded-xl text-xs overflow-x-auto scrollbar-hide shrink-0">
                {(['all', 'keyless', 'key_required', 'healthy'] as const).map(cat => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFilterCategory(cat)}
                    className={`px-2.5 sm:px-3 py-1 rounded-lg font-medium transition-all duration-150 active:scale-95 touch-manipulation select-none cursor-pointer whitespace-nowrap ${
                      filterCategory === cat
                        ? 'bg-white text-black active:bg-white/85'
                        : 'text-muted-foreground hover:text-foreground active:bg-white/15 active:text-white'
                    }`}
                  >
                    {cat === 'all'
                      ? t.providerHub.filterAll
                      : cat === 'keyless'
                        ? t.providerHub.filterKeyless
                        : cat === 'key_required'
                          ? t.providerHub.filterKeyRequired
                          : t.providerHub.filterHealthy}
                  </button>
                ))}
              </div>
            </div>

            {/* Providers Grid */}
            <div className="flex-1 overflow-y-auto overscroll-contain lorph-scroll-area pe-0.5 grid grid-cols-1 md:grid-cols-2 gap-3 custom-scrollbar">
              {isLoading && providers.length === 0 ? (
                <div className="col-span-full py-12 text-center text-sm text-muted-foreground">
                  {t.providerHub.loadingProviders}
                </div>
              ) : filteredProviders.length === 0 ? (
                <div className="col-span-full py-12 text-center text-sm text-muted-foreground">
                  {t.providerHub.noMatchingProviders}
                </div>
              ) : (
                filteredProviders.map(provider => {
                  const isKeyless = provider.category === 'keyless';
                  const hasKey = Boolean(provider.key);
                  const isTestingThis = testingProviderId === provider.id;
                  const isExpandedCard = Boolean(expandedCards[provider.id]);
                  const displayedModels = isExpandedCard ? provider.models : provider.models.slice(0, 4);
                  const testFeedback = testResults[provider.id];

                  return (
                    <div
                      key={provider.id}
                      className="p-3.5 sm:p-4 rounded-xl bg-white/[0.02] border border-border hover:border-white/25 transition-colors flex flex-col justify-between gap-3"
                    >
                      <div className="min-w-0">
                        {/* Top row: Status dot, Name, Switch */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span
                              className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                                !provider.isEnabled ? 'bg-zinc-600' :
                                provider.status === 'healthy' ? 'bg-emerald-400' :
                                provider.status === 'degraded' ? 'bg-amber-400' :
                                provider.status === 'fail' ? 'bg-rose-400' : 'bg-zinc-600'
                              }`}
                              title={`${t.providerHub.statusPrefix} ${localizeProviderStatus(provider.status, provider.isEnabled, lang)}`}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 dir="ltr" className="text-sm font-semibold text-foreground truncate [unicode-bidi:isolate]">{provider.name}</h3>
                                <span className="text-[11px] font-mono text-muted-foreground">
                                  {localizeProviderTier(provider.tierLabel, provider.category, lang)}
                                </span>
                              </div>
                              <div className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap mt-0.5 tabular-nums">
                                <span>{provider.latencyMs > 0 ? (lang === 'ar' ? `${provider.latencyMs} مللي ثانية` : `${provider.latencyMs}ms`) : t.providerHub.notTested}</span>
                                {hasKey && (
                                  <span className="font-mono text-[11px] text-foreground/80">
                                    · {t.providerHub.keyPrefix} <span dir="ltr" className="[unicode-bidi:isolate]">{provider.key}</span>
                                  </span>
                                )}
                                <span className="font-mono text-[11px] text-muted-foreground/80">· {formatModelsCount(provider.models.length, lang)}</span>
                              </div>
                            </div>
                          </div>

                          {/* Toggle switch (LTR track so translate-x-4 is consistent in both RTL & LTR) */}
                          <button
                            type="button"
                            dir="ltr"
                            onClick={() => handleToggleProvider(provider.id, provider.isEnabled)}
                            aria-label={t.providerHub.toggleProviderAria(provider.name)}
                            className={`w-9 h-5 shrink-0 flex items-center rounded-full p-0.5 transition-all duration-150 active:scale-90 touch-manipulation cursor-pointer ${
                              provider.isEnabled ? 'bg-white' : 'bg-white/15'
                            }`}
                          >
                            <div
                              className={`w-4 h-4 rounded-full transition-transform ${
                                provider.isEnabled ? 'translate-x-4 bg-black' : 'translate-x-0 bg-white/70'
                              }`}
                            />
                          </button>
                        </div>

                        {/* Live Test Result Preview */}
                        {testFeedback && testFeedback.status === 'healthy' && (
                          <div className="mt-2 text-[11px] px-2.5 py-1.5 rounded-lg bg-transparent border border-white/15 text-foreground font-mono flex items-center gap-1.5">
                            <CheckCircle2 size={13} className="shrink-0 text-emerald-400" />
                            <span dir="ltr" className="truncate [unicode-bidi:isolate]">
                              {testFeedback.modelTested ? `${testFeedback.modelTested}: ` : ''}
                              "{testFeedback.responsePreview || 'OK'}" · {testFeedback.latencyMs}ms
                            </span>
                          </div>
                        )}

                        {/* Error banner if failed */}
                        {(provider.lastError || (testFeedback && testFeedback.status !== 'healthy' && testFeedback.errorDetail)) && (
                          <div className="mt-2 text-[11px] px-2.5 py-1.5 rounded-lg bg-transparent border border-white/15 text-muted-foreground font-mono flex items-start gap-1.5">
                            <AlertCircle size={13} className="shrink-0 text-rose-400 mt-0.5" />
                            <span dir="ltr" className="break-all line-clamp-2 text-left [unicode-bidi:isolate]">
                              {provider.lastError || testFeedback?.errorDetail}
                            </span>
                          </div>
                        )}

                        {/* Clickable Model List with Expand Toggle */}
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {displayedModels.map(model => {
                            const mh = provider.modelHealth?.[model.id] || testFeedback?.modelHealth?.[model.id];
                            const baseTooltip = t.providerHub.useModelTooltip(model.name, provider.name);
                            const mhTitle = mh
                              ? mh.ok
                                ? `${baseTooltip} · ${t.providerHub.verifiedOk(mh.latencyMs)}`
                                : `${baseTooltip} · ${t.providerHub.testFailed(mh.error || t.providerHub.unavailable)}`
                              : baseTooltip;
                            return (
                              <button
                                key={model.id}
                                type="button"
                                onClick={() => onSelectModel && onSelectModel(model.id)}
                                title={mhTitle}
                                className="inline-flex items-center gap-1.5 text-[11px] px-2 py-1 rounded-lg bg-white/[0.04] hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 border border-border hover:border-white/25 text-muted-foreground hover:text-foreground transition-all duration-150 touch-manipulation select-none cursor-pointer max-w-[205px]"
                              >
                                {mh && (
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                      mh.ok ? 'bg-emerald-400' : 'bg-rose-400'
                                    }`}
                                  />
                                )}
                                <span dir="ltr" className="truncate [unicode-bidi:isolate]">{model.name}</span>
                              </button>
                            );
                          })}
                          {provider.models.length > 4 && (
                            <button
                              type="button"
                              onClick={() => setExpandedCards(prev => ({ ...prev, [provider.id]: !isExpandedCard }))}
                              className="text-[11px] px-2 py-1 rounded-lg bg-white/[0.03] hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 border border-border/60 text-foreground/80 hover:text-foreground transition-all duration-150 touch-manipulation select-none cursor-pointer font-mono"
                            >
                              {isExpandedCard ? t.providerHub.showLess : t.providerHub.moreModels(provider.models.length - 4)}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Bottom Action Bar */}
                      <div className="pt-2.5 border-t border-border/60 flex items-center justify-between gap-2 text-xs">
                        {provider.signupUrl ? (
                          <a
                            href={provider.signupUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors font-medium text-[11px] truncate"
                          >
                            <span>{isKeyless ? t.providerHub.providerDocs : t.providerHub.getFreeKey}</span>
                            {isRtl ? <ArrowUpLeft size={12} className="shrink-0" /> : <ArrowUpRight size={12} className="shrink-0" />}
                          </a>
                        ) : <div />}

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleTestSingleProvider(provider.id)}
                            disabled={isTestingThis || isBenchmarking || !provider.isEnabled || (provider.category === 'key_required' && !hasKey)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-transparent hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 border border-border text-muted-foreground hover:text-foreground transition-all duration-150 touch-manipulation select-none cursor-pointer font-medium text-[11px] disabled:opacity-40 disabled:cursor-not-allowed"
                            title={t.providerHub.testLiveTooltip}
                          >
                            {isTestingThis ? <RefreshCw size={11} className="animate-spin" /> : <Play size={11} />}
                            <span>{isTestingThis ? t.providerHub.testing : t.providerHub.test}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProviderForEdit(provider);
                              setKeyInput('');
                              setCustomModelInput('');
                              setKeySaveMessage(null);
                              setModelSyncStatus(null);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 active:bg-white/20 active:text-white active:scale-95 border border-border text-foreground transition-all duration-150 touch-manipulation select-none cursor-pointer font-medium text-[11px]"
                          >
                            {isKeyless ? t.providerHub.modelsBtn : hasKey ? t.providerHub.configureBtn : t.providerHub.setKeyBtn}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Analytics */}
        {activeTab === 'analytics' && analytics && (
          <div className="flex-1 overflow-y-auto overscroll-contain lorph-scroll-area p-3.5 sm:p-6 space-y-5 custom-scrollbar">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 tabular-nums">
              <div className="p-3.5 sm:p-4 rounded-xl bg-white/[0.02] border border-border">
                <span className="text-xs text-muted-foreground">{t.providerHub.totalRequests}</span>
                <p className="text-xl sm:text-2xl font-semibold text-foreground mt-1">{analytics.summary.totalRequests}</p>
                <span className="text-[11px] text-emerald-400">{t.providerHub.successRate(analytics.summary.successRate)}</span>
              </div>
              <div className="p-3.5 sm:p-4 rounded-xl bg-white/[0.02] border border-border">
                <span className="text-xs text-muted-foreground">{t.providerHub.tokensProcessed}</span>
                <p className="text-xl sm:text-2xl font-semibold text-foreground mt-1">
                  <span dir="ltr" className="inline-block [unicode-bidi:isolate]">
                    {((analytics.summary.totalTokensIn + analytics.summary.totalTokensOut) / 1000).toFixed(1)}k
                  </span>
                </p>
                <span className="text-[11px] text-muted-foreground">
                  {t.providerHub.tokensInOut(analytics.summary.totalTokensIn, analytics.summary.totalTokensOut)}
                </span>
              </div>
              <div className="p-3.5 sm:p-4 rounded-xl bg-white/[0.02] border border-border">
                <span className="text-xs text-muted-foreground">{t.providerHub.avgLatency}</span>
                <p className="text-xl sm:text-2xl font-semibold text-foreground mt-1">
                  {lang === 'ar' ? `${analytics.summary.avgLatencyMs} مللي ثانية` : `${analytics.summary.avgLatencyMs} ms`}
                </p>
                <span className="text-[11px] text-muted-foreground">{t.providerHub.liveGatewayTiming}</span>
              </div>
              <div className="p-3.5 sm:p-4 rounded-xl bg-white/[0.02] border border-border">
                <span className="text-xs text-muted-foreground">{t.providerHub.estimatedSavings}</span>
                <p className="text-xl sm:text-2xl font-semibold text-emerald-400 mt-1">
                  <span dir="ltr" className="inline-block [unicode-bidi:isolate]">{analytics.summary.costSavedFormatted}</span>
                </p>
                <span className="text-[11px] text-muted-foreground">{t.providerHub.freeTierEndpoints}</span>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-white/[0.02] overflow-hidden">
              <div className="px-4 py-3 border-b border-border font-semibold text-sm text-foreground flex items-center justify-between gap-2 flex-wrap">
                <span>{t.providerHub.perfByProvider}</span>
                <span className="text-xs text-muted-foreground font-normal">{t.providerHub.directRouting}</span>
              </div>
              <div className="divide-y divide-border/60 tabular-nums">
                {analytics.providerBreakdown?.length > 0 ? (
                  analytics.providerBreakdown.map((item: any, idx: number) => (
                    <div key={idx} className="px-4 py-3 flex items-center justify-between gap-3 text-sm flex-wrap">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-medium text-foreground capitalize">{item.provider}</span>
                        <span className="text-xs text-muted-foreground font-mono">
                          {formatCallsCount(item.requests, lang)}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 text-xs font-mono shrink-0">
                        <span className="text-emerald-400">{t.providerHub.successPct(item.successRate)}</span>
                        <span className="text-muted-foreground">{t.providerHub.avgMs(item.avgLatencyMs)}</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-8 text-center text-sm text-muted-foreground">
                    {t.providerHub.noAnalyticsYet}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Request Logs */}
        {activeTab === 'logs' && analytics && (
          <div className="flex-1 flex flex-col overflow-hidden p-3.5 sm:p-6">
            <div className="flex-1 flex flex-col rounded-xl border border-border bg-white/[0.02] overflow-hidden">
              <div className="px-4 py-3 border-b border-border font-semibold text-sm text-foreground flex items-center justify-between gap-2 flex-wrap shrink-0">
                <span>{t.providerHub.recentInvocations}</span>
                <span className="text-xs text-muted-foreground font-normal">{t.providerHub.selectRowInspect}</span>
              </div>
              <div className="flex-1 overflow-auto overscroll-contain custom-scrollbar">
                <div className="min-w-max divide-y divide-border/60 font-mono text-xs">
                  {analytics.recentCalls?.length > 0 ? (
                    analytics.recentCalls.map((call: any) => (
                      <div
                        key={call.id}
                        onClick={() => setSelectedCallDetail(call)}
                        className="px-3.5 sm:px-4 py-3 flex items-center justify-between gap-5 hover:bg-white/5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${call.status === 'success' ? 'bg-emerald-400' : 'bg-rose-500'}`} />
                          <span dir="ltr" className="text-muted-foreground shrink-0 [unicode-bidi:isolate]">{call.timestamp}</span>
                          <span dir="ltr" className="text-foreground font-semibold shrink-0 [unicode-bidi:isolate]">{call.provider}</span>
                          <span dir="ltr" className="text-muted-foreground shrink-0 [unicode-bidi:isolate]">{call.model}</span>
                        </div>
                        <div className="flex items-center gap-3 text-muted-foreground shrink-0 tabular-nums">
                          <span dir="ltr" className="[unicode-bidi:isolate]">{call.latencyMs}ms</span>
                          <span className={`font-semibold ${
                            call.status === 'success' ? 'text-emerald-400' : 'text-rose-400'
                          }`}>
                            {localizeCallStatus(call.status, lang)}
                          </span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="p-8 text-center text-sm text-muted-foreground font-sans">
                      {t.providerHub.noRecentCalls}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Live Transport Logs */}
        {activeTab === 'system' && analytics && (
          <div className="flex-1 flex flex-col overflow-hidden p-3.5 sm:p-6 font-mono text-xs">
            <div className="flex-1 flex flex-col rounded-xl border border-border bg-black/50 p-3.5 sm:p-4 overflow-hidden">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-border text-muted-foreground font-sans text-xs shrink-0">
                <span>{t.providerHub.transportStream(analytics.systemLogs?.length || 0)}</span>
                <span>{t.providerHub.liveBuffer}</span>
              </div>
              {analytics.systemLogs?.length > 0 ? (
                <div className="flex-1 overflow-auto overscroll-contain custom-scrollbar pb-1">
                  <div className="min-w-max">
                    {analytics.systemLogs.map((log: any) => (
                      <div key={log.id} dir="ltr" className="flex items-center gap-2.5 whitespace-nowrap leading-relaxed py-1.5 border-b border-white/[0.04] last:border-0 text-left">
                        <span className="text-zinc-500 shrink-0 tabular-nums">{log.timestamp}</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold uppercase shrink-0 ${
                          log.level === 'error' ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30' :
                          log.level === 'warn' ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30' :
                          'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                        }`}>
                          {log.level}
                        </span>
                        <span className="font-semibold text-foreground/90 shrink-0">[{log.source}]</span>
                        <span className="text-zinc-300 whitespace-nowrap">{log.message}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-zinc-500 py-4 text-center font-sans">{t.providerHub.noTransportEvents}</div>
              )}
            </div>
          </div>
        )}

        {/* Configure Provider (API Key + Live Models + Custom Models) Backdrop */}
        {selectedProviderForEdit && (
          <div className="absolute inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/85 animate-fade-in">
            <div className="w-full max-w-lg max-h-[86vh] bg-card border border-border rounded-2xl p-4 sm:p-6 shadow-2xl flex flex-col gap-4 overflow-y-auto overscroll-contain lorph-scroll-area custom-scrollbar">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Key size={16} className="text-muted-foreground shrink-0" />
                  <h3 className="text-sm sm:text-base font-semibold text-foreground truncate">
                    {t.providerHub.configureTitle(selectedProviderForEdit.name)}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProviderForEdit(null)}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 transition-all duration-150 touch-manipulation select-none cursor-pointer shrink-0"
                  aria-label={t.common.close}
                >
                  <X size={16} />
                </button>
              </div>

              {/* API Key Section (for key_required / key_optional) */}
              {selectedProviderForEdit.category !== 'keyless' && (
                <div className="space-y-3 border-b border-border pb-4">
                  <div className="p-3 rounded-xl bg-white/[0.03] border border-border text-xs text-muted-foreground space-y-1.5">
                    <p>
                      {t.providerHub.enterApiKeyBefore} <strong className="text-foreground">{selectedProviderForEdit.name}</strong>
                      {selectedProviderForEdit.tierLabel ? ` (${localizeProviderTier(selectedProviderForEdit.tierLabel, selectedProviderForEdit.category, lang)})` : ''}.
                    </p>
                    {selectedProviderForEdit.keyHint && (
                      <p className="font-mono text-[11px] text-foreground/80">
                        {t.providerHub.formatPrefix} <span dir="ltr">{selectedProviderForEdit.keyHint}</span>
                      </p>
                    )}
                    {selectedProviderForEdit.signupUrl && (
                      <a
                        href={selectedProviderForEdit.signupUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-foreground hover:underline font-medium pt-0.5"
                      >
                        <span>{t.providerHub.openKeyPage}</span>
                        {isRtl ? <ArrowUpLeft size={13} /> : <ArrowUpRight size={13} />}
                      </a>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-medium text-foreground">{t.providerHub.apiKeyLabel}</label>
                      {selectedProviderForEdit.key && (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-muted-foreground">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                          <span>{t.providerHub.activePrefix} <span dir="ltr">{selectedProviderForEdit.key}</span></span>
                        </span>
                      )}
                    </div>
                    <div dir="ltr" className="relative">
                      <input
                        type={showKeyText ? 'text' : 'password'}
                        dir={keyInput ? 'ltr' : dir}
                        placeholder={selectedProviderForEdit.keyHint || t.providerHub.pasteKeyPlaceholder}
                        value={keyInput}
                        onChange={e => setKeyInput(e.target.value)}
                        className="w-full pl-3 pr-10 py-2 text-sm font-mono bg-transparent border border-border rounded-xl text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-ring text-start"
                      />
                      <button
                        type="button"
                        onClick={() => setShowKeyText(!showKeyText)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 transition-all duration-150 touch-manipulation cursor-pointer"
                      >
                        {showKeyText ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>

                  {keySaveMessage && (
                    <div className="text-xs p-2.5 rounded-xl font-medium bg-transparent border border-white/15 text-foreground flex items-start gap-2">
                      {keySaveMessage.includes('Error') || keySaveMessage.includes(t.providerHub.keySaveErrorPrefix) ? (
                        <AlertCircle size={14} className="shrink-0 text-rose-400 mt-0.5" />
                      ) : (
                        <CheckCircle2 size={14} className="shrink-0 text-emerald-400 mt-0.5" />
                      )}
                      <span className="break-words leading-relaxed">{keySaveMessage}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    {selectedProviderForEdit.key ? (
                      <button
                        type="button"
                        onClick={() => handleSaveKey('')}
                        disabled={isSavingKey}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-foreground bg-transparent hover:bg-white/10 active:bg-white/20 active:scale-95 border border-white/15 rounded-xl touch-manipulation select-none cursor-pointer disabled:opacity-50 transition-all duration-150"
                      >
                        <XCircle size={13} className="shrink-0 text-rose-400" />
                        <span>{t.providerHub.clearKey}</span>
                      </button>
                    ) : <div />}

                    <button
                      type="button"
                      onClick={() => handleSaveKey()}
                      disabled={isSavingKey || !keyInput.trim()}
                      className="px-4 py-2 text-xs font-semibold bg-white hover:bg-white/90 active:bg-white/80 active:scale-95 text-black rounded-xl transition-all duration-150 touch-manipulation select-none cursor-pointer disabled:opacity-40"
                    >
                      {isSavingKey ? t.providerHub.savingSyncing : t.providerHub.saveKey}
                    </button>
                  </div>
                </div>
              )}

              {/* Models Management & Live Sync Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-foreground">
                    {t.providerHub.providerModelsHeading(selectedProviderForEdit.models.length)}
                  </span>
                  <button
                    type="button"
                    onClick={handleRefreshLiveModels}
                    disabled={isSyncingModels || (selectedProviderForEdit.category === 'key_required' && !selectedProviderForEdit.key)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-lg bg-white/5 hover:bg-white/15 active:bg-white/20 active:text-white active:scale-95 border border-border text-foreground transition-all duration-150 touch-manipulation select-none cursor-pointer disabled:opacity-40"
                  >
                    <DownloadCloud size={12} className={isSyncingModels ? 'animate-pulse' : ''} />
                    <span>{isSyncingModels ? t.providerHub.fetching : t.providerHub.fetchLiveModels}</span>
                  </button>
                </div>

                {/* Add custom model form */}
                <form onSubmit={handleAddCustomModelToProvider} className="flex items-center gap-2">
                  <input
                    type="text"
                    dir={customModelInput ? 'ltr' : dir}
                    placeholder={t.providerHub.addCustomModelPlaceholder(selectedProviderForEdit.models[0]?.name || 'model-id')}
                    value={customModelInput}
                    onChange={e => setCustomModelInput(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-1.5 text-xs font-mono bg-transparent border border-border rounded-xl text-foreground text-start placeholder:text-start placeholder:text-muted-foreground/50 focus:outline-none focus:border-ring"
                  />
                  <button
                    type="submit"
                    disabled={isAddingModel || !customModelInput.trim()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white text-black hover:bg-white/90 active:bg-white/80 active:scale-95 rounded-xl transition-all duration-150 touch-manipulation select-none cursor-pointer disabled:opacity-40 shrink-0"
                  >
                    <Plus size={13} />
                    <span>{t.common.add}</span>
                  </button>
                </form>

                {modelSyncStatus && (
                  <div className="text-xs p-2.5 rounded-xl bg-transparent border border-white/15 text-foreground flex items-start gap-2">
                    {modelSyncStatus.includes('Error') || modelSyncStatus.includes(t.providerHub.keySaveErrorPrefix) || modelSyncStatus.includes('Could not') || modelSyncStatus.includes('Failed') || modelSyncStatus.includes('تعذر') ? (
                      <AlertCircle size={14} className="shrink-0 text-rose-400 mt-0.5" />
                    ) : (
                      <CheckCircle2 size={14} className="shrink-0 text-emerald-400 mt-0.5" />
                    )}
                    <span className="break-words leading-relaxed">{modelSyncStatus}</span>
                  </div>
                )}

                <div className="max-h-40 overflow-y-auto space-y-1.5 pe-1 custom-scrollbar">
                  {selectedProviderForEdit.models.map(m => {
                    const mh = selectedProviderForEdit.modelHealth?.[m.id] || testResults[selectedProviderForEdit.id]?.modelHealth?.[m.id];
                    return (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/[0.03] border border-border/60 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectModel && onSelectModel(m.id)}
                          title={mh ? (mh.ok ? t.providerHub.verifiedOk(mh.latencyMs) : mh.error || t.providerHub.unavailable) : undefined}
                          className="flex items-center gap-2 min-w-0 flex-1 text-start cursor-pointer hover:text-blue-400 active:text-white active:scale-[0.99] transition-all duration-150 touch-manipulation select-none"
                        >
                          {mh && (
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                mh.ok ? 'bg-emerald-400' : 'bg-rose-400'
                              }`}
                            />
                          )}
                          <span dir="ltr" className="font-mono truncate [unicode-bidi:isolate]">{m.name}</span>
                          {mh && (
                            <span dir="ltr" className="text-[10px] font-mono text-muted-foreground/80 shrink-0 tabular-nums [unicode-bidi:isolate]">
                              {mh.ok ? `${mh.latencyMs}ms` : t.providerHub.errShort}
                            </span>
                          )}
                          {m.isCustom && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-white/10 text-foreground font-mono shrink-0">{t.common.custom}</span>
                          )}
                        </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveProviderModel(selectedProviderForEdit.id, m.id)}
                        className="p-1 text-muted-foreground hover:text-rose-400 hover:bg-rose-500/10 active:bg-rose-500/20 active:text-rose-300 active:scale-95 rounded-md transition-all duration-150 touch-manipulation cursor-pointer shrink-0"
                        title={t.providerHub.removeModelTooltip}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setSelectedProviderForEdit(null)}
                  className="px-4 py-2 text-xs font-medium border border-border hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 text-foreground rounded-xl transition-all duration-150 touch-manipulation select-none cursor-pointer"
                >
                  {t.common.done}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Call Detail Modal Backdrop */}
        {selectedCallDetail && (
          <div className="absolute inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
            <div className="w-full max-w-lg bg-card border border-border rounded-2xl p-4 sm:p-6 shadow-2xl flex flex-col gap-4 font-mono text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-border">
                <span className="font-bold text-sm text-foreground font-sans">{t.providerHub.requestHeading(selectedCallDetail.id)}</span>
                <button
                  type="button"
                  onClick={() => setSelectedCallDetail(null)}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 transition-all duration-150 touch-manipulation cursor-pointer"
                  aria-label={t.common.close}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-zinc-300">
                <div><span className="text-zinc-500 font-sans">{t.providerHub.providerLabel}</span> <span dir="ltr" className="[unicode-bidi:isolate]">{selectedCallDetail.provider}</span></div>
                <div><span className="text-zinc-500 font-sans">{t.providerHub.statusLabel}</span> {localizeCallStatus(selectedCallDetail.status, lang)}</div>
                <div className="truncate"><span className="text-zinc-500 font-sans">{t.providerHub.modelLabel}</span> <span dir="ltr" className="[unicode-bidi:isolate]">{selectedCallDetail.model}</span></div>
                <div><span className="text-zinc-500 font-sans">{t.providerHub.latencyLabel}</span> <span dir="ltr" className="[unicode-bidi:isolate]">{selectedCallDetail.latencyMs}ms</span></div>
                <div><span className="text-zinc-500 font-sans">{t.providerHub.tokensInLabel}</span> {selectedCallDetail.tokensIn}</div>
                <div><span className="text-zinc-500 font-sans">{t.providerHub.tokensOutLabel}</span> {selectedCallDetail.tokensOut}</div>
              </div>

              {selectedCallDetail.errorMsg && (
                <div className="p-3 rounded-xl bg-transparent border border-white/15 text-foreground break-words flex items-start gap-2">
                  <AlertCircle size={14} className="shrink-0 text-rose-400 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <span className="font-bold block mb-1 text-foreground font-sans">{t.providerHub.errorMessageLabel}</span>
                    <span dir="ltr" className="block text-muted-foreground text-left [unicode-bidi:isolate]">{selectedCallDetail.errorMsg}</span>
                  </div>
                </div>
              )}

              {selectedCallDetail.fallbackChain && selectedCallDetail.fallbackChain.length > 0 && (
                <div>
                  <span className="text-zinc-400 font-bold block mb-2 font-sans">{t.providerHub.executionTraceLabel}</span>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {selectedCallDetail.fallbackChain.map((step: any, idx: number) => (
                      <div key={idx} className="p-2 rounded-lg bg-transparent border border-white/15 flex items-center justify-between gap-2 flex-wrap">
                        <span className="truncate text-foreground">{t.providerHub.stepPrefix(step.step)} {step.provider}</span>
                        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                          {step.status === 'ok' ? (
                            <CheckCircle2 size={12} className="shrink-0 text-emerald-400" />
                          ) : (
                            <AlertCircle size={12} className="shrink-0 text-rose-400" />
                          )}
                          <span>{localizeCallStatus(step.status, lang)} {step.note ? `(${step.note})` : ''}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
