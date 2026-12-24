import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  KeyRound,
  Cpu,
  Trash2,
  Plus,
  Check,
  Eye,
  EyeOff,
  Server,
  ShieldCheck,
  AlertCircle,
  RefreshCw,
  Play,
  ArrowUpRight,
  ArrowUpLeft,
  ArrowRight,
  ArrowLeft,
  DownloadCloud,
  Globe,
  Plug,
  Edit3,
  CheckCircle2,
  XCircle,
  Star,
  ChevronDown,
  ChevronUp,
  Search,
  Cloud,
  Laptop,
} from 'lucide-react';
import {
  AuthMethod,
  ManagedProviderItem,
  ManagedProviderModel,
  Model,
  ModelCapabilities,
  ProviderEndpointOverrides,
  ServerSettingsStatus,
  SupportedProtocolInfo,
} from '../types';
import { useLanguage } from '../i18n/LanguageContext';
import { getSmartInputDir } from '../i18n/translations';
import { ProviderBrandIcon } from './ProviderBrandIcon';
import {
  addSettingsProviderModel,
  createCustomProvider,
  deleteCustomProvider,
  fetchSettingsProviders,
  OllamaDiscoveredModelItem,
  refreshOllamaCloudModels,
  refreshOllamaLocalModels,
  refreshSettingsProviderModels,
  removeSettingsProviderModel,
  SaveKeySettingsPayload,
  setProviderApiKey,
  testOllamaModel,
  testSettingsProvider,
  testSettingsProviderModel,
  toggleSettingsProvider,
  updateCustomProvider,
  updateProviderBaseUrl,
  updateSettingsProviderModel,
} from '../services/api';

export type SettingsTab = 'ollama' | 'official' | 'custom';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: SettingsTab;
  customModels: Model[];
  onAddModel: (model: Model) => void;
  onUpdateModel?: (targetId: string, patch: Partial<Model>) => void;
  onDeleteModel: (id: string) => void;
  serverStatus: ServerSettingsStatus;
  onSaveCredentials: (payload: SaveKeySettingsPayload) => Promise<void>;
  onProvidersUpdated?: () => void;
  onSelectModel?: (modelId: string) => void;
}
type OllamaMode = 'cloud' | 'local';
type CustomViewState =
  | { mode: 'list' }
  | { mode: 'create' }
  | { mode: 'detail'; providerId: string };

interface HeaderRowDraft {
  id: string;
  key: string;
  value: string;
}

interface CustomProviderDraft {
  id: string;
  name: string;
  description: string;
  format: 'openai' | 'anthropic' | 'ollama';
  baseUrl: string;
  authMethod: AuthMethod;
  authHeaderName: string;
  apiKey: string;
  clearKey: boolean;
  requiresKey: boolean;
  customHeaders: HeaderRowDraft[];
  clearSecretHeaders: boolean;
  timeoutMs: string;
  docsUrl: string;
  signupUrl: string;
  supportsDiscovery: boolean;
  endpoints: ProviderEndpointOverrides;
  initialModelId: string;
  initialModelDisplayName: string;
}

const FALLBACK_PROTOCOLS: SupportedProtocolInfo[] = [
  {
    protocol: 'openai',
    label: 'OpenAI Compatible API',
    description: 'Supports /chat/completions, optional /responses, and /models',
    defaultAuthMethod: 'bearer',
    supportsModelsDiscovery: true,
    supportedEndpointFields: ['modelsPath', 'chatPath', 'responsesPath'],
    defaultEndpoints: {
      modelsPath: '/models',
      chatPath: '/chat/completions',
      responsesPath: '/responses',
    },
  },
  {
    protocol: 'anthropic',
    label: 'Anthropic Messages API',
    description: 'Supports /v1/messages and optional /v1/models with x-api-key',
    defaultAuthMethod: 'x-api-key',
    supportsModelsDiscovery: true,
    supportedEndpointFields: ['modelsPath', 'messagesPath'],
    defaultEndpoints: {
      modelsPath: '/v1/models',
      messagesPath: '/v1/messages',
    },
  },
  {
    protocol: 'ollama',
    label: 'Ollama API',
    description: 'Supports /api/chat and /api/tags',
    defaultAuthMethod: 'bearer',
    supportsModelsDiscovery: true,
    supportedEndpointFields: ['modelsPath', 'chatPath'],
    defaultEndpoints: {
      modelsPath: '/api/tags',
      chatPath: '/api/chat',
    },
  },
];

function formatBytesCompact(bytes?: number): string | null {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return null;
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function formatTokensCompact(tokens?: number): string | null {
  if (typeof tokens !== 'number' || !Number.isFinite(tokens) || tokens <= 0) return null;
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(tokens % 1_000_000 === 0 ? 0 : 1)}M`;
  if (tokens >= 1000) return `${Math.round(tokens / 1000)}k`;
  return String(tokens);
}

function buildEmptyProviderDraft(protocol: 'openai' | 'anthropic' | 'ollama' = 'openai'): CustomProviderDraft {
  return {
    id: '',
    name: '',
    description: '',
    format: protocol,
    baseUrl: '',
    authMethod: protocol === 'anthropic' ? 'x-api-key' : 'bearer',
    authHeaderName: '',
    apiKey: '',
    clearKey: false,
    requiresKey: false,
    customHeaders: [],
    clearSecretHeaders: false,
    timeoutMs: '',
    docsUrl: '',
    signupUrl: '',
    supportsDiscovery: true,
    endpoints: {},
    initialModelId: '',
    initialModelDisplayName: '',
  };
}

function draftFromManagedProvider(prov: ManagedProviderItem): CustomProviderDraft {
  const fmt: 'openai' | 'anthropic' | 'ollama' =
    prov.format === 'anthropic' || prov.format === 'ollama' ? prov.format : 'openai';
  const authMethod: AuthMethod =
    prov.authMethod ||
    (prov.category === 'keyless' ? 'none' : fmt === 'anthropic' ? 'x-api-key' : 'bearer');
  const headerEntries = Object.entries(prov.customHeaders || {}).map(([key, value], idx) => ({
    id: `hdr-${idx}-${key}`,
    key,
    value,
  }));
  return {
    id: prov.id,
    name: prov.name || '',
    description: prov.description || '',
    format: fmt,
    baseUrl: prov.baseUrl || '',
    authMethod,
    authHeaderName: prov.authHeaderName || '',
    apiKey: '',
    clearKey: false,
    requiresKey: authMethod !== 'none' && prov.category === 'key_required',
    customHeaders: headerEntries,
    clearSecretHeaders: false,
    timeoutMs: typeof prov.timeoutMs === 'number' ? String(prov.timeoutMs) : '',
    docsUrl: prov.docsUrl || '',
    signupUrl: prov.signupUrl || '',
    supportsDiscovery: prov.supportsDiscovery !== false,
    endpoints: { ...(prov.endpoints || {}) },
    initialModelId: '',
    initialModelDisplayName: '',
  };
}

interface UnifiedModelDraft {
  targetId: string;
  modelId: string;
  displayName: string;
  description: string;
  contextWindow: string;
  maxOutputTokens: string;
  capabilities: ModelCapabilities;
  isDefault: boolean;
  endpoint: string;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  initialTab,
  customModels,
  onAddModel,
  onUpdateModel,
  onDeleteModel,
  serverStatus,
  onSaveCredentials,
  onProvidersUpdated,
  onSelectModel,
}) => {
  const { lang, dir, isRtl, t } = useLanguage();

  // Tactile feedback helper matching app standards
  const tactileBtn =
    'active:bg-white/20 active:text-white active:scale-95 transition-all duration-150 touch-manipulation select-none cursor-pointer';

  // Top-level modal tabs
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab || 'ollama');
  const [ollamaMode, setOllamaMode] = useState<OllamaMode>('cloud');

  // Unsaved-changes inline confirmation guard
  const [pendingNavAction, setPendingNavAction] = useState<(() => void) | null>(null);

  // Ollama Cloud state
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [endpointInput, setEndpointInput] = useState(serverStatus.ollamaEndpoint || 'https://ollama.com/api/chat');
  const [showKey, setShowKey] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isFetchingOllamaLive, setIsFetchingOllamaLive] = useState(false);
  const [ollamaLiveModels, setOllamaLiveModels] = useState<OllamaDiscoveredModelItem[]>([]);
  const [ollamaLiveStatus, setOllamaLiveStatus] = useState<{ ok: boolean; message: string } | null>(null);

  // Ollama Local state
  const [localEndpointInput, setLocalEndpointInput] = useState(
    serverStatus.ollamaLocalEndpoint || 'http://localhost:11434/api/chat'
  );
  const [isSavingLocal, setIsSavingLocal] = useState(false);
  const [saveLocalSuccess, setSaveLocalSuccess] = useState(false);
  const [saveLocalError, setSaveLocalError] = useState<string | null>(null);
  const [isFetchingLocalModels, setIsFetchingLocalModels] = useState(false);
  const [ollamaLocalLiveModels, setOllamaLocalLiveModels] = useState<OllamaDiscoveredModelItem[]>([]);
  const [ollamaLocalLiveStatus, setOllamaLocalLiveStatus] = useState<{
    ok: boolean;
    reachable?: boolean;
    empty?: boolean;
    message: string;
  } | null>(null);

  // Ollama add model + test state
  const [modelIdInput, setModelIdInput] = useState('');
  const [modelNameInput, setModelNameInput] = useState('');
  const [modelDescInput, setModelDescInput] = useState('');
  const [modelEndpointInput, setModelEndpointInput] = useState('');
  const [modelContextInput, setModelContextInput] = useState('');
  const [modelMaxOutInput, setModelMaxOutInput] = useState('');
  const [showOllamaAdvAdd, setShowOllamaAdvAdd] = useState(false);
  const [modelFormError, setModelFormError] = useState<string | null>(null);
  const [testingOllamaModelId, setTestingOllamaModelId] = useState<string | null>(null);
  const [ollamaModelTests, setOllamaModelTests] = useState<
    Record<string, { ok: boolean; latencyMs?: number; preview?: string; error?: string }>
  >({});

  // Editing model state (shared across Ollama Cloud/Local & Backend Providers)
  const [editingOllamaModel, setEditingOllamaModel] = useState<UnifiedModelDraft | null>(null);
  const [editingProviderModel, setEditingProviderModel] = useState<{
    providerId: string;
    isManual: boolean;
    draft: UnifiedModelDraft;
  } | null>(null);

  // Official & Custom Providers state
  const [officialProviders, setOfficialProviders] = useState<ManagedProviderItem[]>([]);
  const [customProviders, setCustomProviders] = useState<ManagedProviderItem[]>([]);
  const [supportedProtocols, setSupportedProtocols] = useState<SupportedProtocolInfo[]>(FALLBACK_PROTOCOLS);
  const [isLoadingProviders, setIsLoadingProviders] = useState(false);
  const [providersError, setProvidersError] = useState<string | null>(null);

  // Active detail provider (Official tab)
  const [selectedOfficialId, setSelectedOfficialId] = useState<string | null>(null);
  const [providerKeyInput, setProviderKeyInput] = useState('');
  const [showProviderKey, setShowProviderKey] = useState(false);
  const [isSavingProviderKey, setIsSavingProviderKey] = useState(false);
  const [providerFeedback, setProviderFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [baseUrlInput, setBaseUrlInput] = useState('');
  const [isSavingBaseUrl, setIsSavingBaseUrl] = useState(false);
  const [isSyncingProviderModels, setIsSyncingProviderModels] = useState(false);
  const [testingProviderId, setTestingProviderId] = useState<string | null>(null);
  const [testingSingleModelKey, setTestingSingleModelKey] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, any>>({});

  // Shared "Add model to managed provider" state
  const [newProviderModelId, setNewProviderModelId] = useState('');
  const [newProviderModelDisplay, setNewProviderModelDisplay] = useState('');
  const [newProviderModelDesc, setNewProviderModelDesc] = useState('');
  const [newProviderModelCtx, setNewProviderModelCtx] = useState('');
  const [newProviderModelMaxOut, setNewProviderModelMaxOut] = useState('');
  const [newProviderModelDefault, setNewProviderModelDefault] = useState(false);
  const [showAddProvModelAdv, setShowAddProvModelAdv] = useState(false);
  const [isAddingProviderModel, setIsAddingProviderModel] = useState(false);

  // Custom Providers 3-state view machine
  const [customView, setCustomView] = useState<CustomViewState>({ mode: 'list' });
  const [customDraft, setCustomDraft] = useState<CustomProviderDraft>(() => buildEmptyProviderDraft('openai'));
  const [customInitialDraftJson, setCustomInitialDraftJson] = useState<string>('');
  const [showCustomKeyInput, setShowCustomKeyInput] = useState(false);
  const [showCustomAdvanced, setShowCustomAdvanced] = useState(false);
  const [isSubmittingCustom, setIsSubmittingCustom] = useState(false);
  const [customFormFeedback, setCustomFormFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [confirmDeleteProviderId, setConfirmDeleteProviderId] = useState<string | null>(null);

  const loadProviders = async () => {
    setIsLoadingProviders(true);
    setProvidersError(null);
    try {
      const data = await fetchSettingsProviders();
      const official: ManagedProviderItem[] = Array.isArray(data.officialProviders) ? data.officialProviders : [];
      const custom: ManagedProviderItem[] = Array.isArray(data.customProviders) ? data.customProviders : [];
      if (Array.isArray(data.supportedProtocols) && data.supportedProtocols.length > 0) {
        setSupportedProtocols(data.supportedProtocols);
      }
      setOfficialProviders(official);
      setCustomProviders(custom);
      if (selectedOfficialId) {
        const refreshed = official.find((p) => p.id === selectedOfficialId);
        if (refreshed) {
          setBaseUrlInput(refreshed.baseUrl);
        }
      }
      if (customView.mode === 'detail') {
        const refreshedCustom = custom.find((p) => p.id === customView.providerId);
        if (!refreshedCustom) {
          setCustomView({ mode: 'list' });
        }
      }
    } catch (e: any) {
      setProvidersError(e?.message || 'Failed to load providers');
    } finally {
      setIsLoadingProviders(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    if (initialTab) {
      setActiveTab(initialTab);
    }
    setEndpointInput(serverStatus.ollamaEndpoint || 'https://ollama.com/api/chat');
    setLocalEndpointInput(serverStatus.ollamaLocalEndpoint || 'http://localhost:11434/api/chat');
    void loadProviders();
  }, [isOpen, initialTab, serverStatus.ollamaEndpoint, serverStatus.ollamaLocalEndpoint]);

  useEffect(() => {
    if (!isOpen) {
      setSelectedOfficialId(null);
      setProviderFeedback(null);
      setOllamaLiveStatus(null);
      setOllamaLocalLiveStatus(null);
      setCustomView({ mode: 'list' });
      setCustomFormFeedback(null);
      setPendingNavAction(null);
      setEditingOllamaModel(null);
      setEditingProviderModel(null);
      setConfirmDeleteProviderId(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!selectedOfficialId) return;
    const found = officialProviders.find((p) => p.id === selectedOfficialId);
    if (found) {
      setBaseUrlInput(found.baseUrl);
      setProviderKeyInput('');
      setShowProviderKey(false);
      setProviderFeedback(null);
      resetAddProviderModelForm();
      setEditingProviderModel(null);
    }
  }, [selectedOfficialId]);

  const activeCustomProvider = useMemo(
    () =>
      customView.mode === 'detail'
        ? customProviders.find((p) => p.id === customView.providerId) || null
        : null,
    [customView, customProviders]
  );

  const isCustomDraftDirty = useMemo(() => {
    if (activeTab !== 'custom') return false;
    if (customView.mode === 'list') return false;
    return JSON.stringify(customDraft) !== customInitialDraftJson;
  }, [activeTab, customView.mode, customDraft, customInitialDraftJson]);

  const hasAnyUnsavedEdits = isCustomDraftDirty || Boolean(editingOllamaModel) || Boolean(editingProviderModel);

  const runWithUnsavedGuard = (action: () => void) => {
    if (hasAnyUnsavedEdits) {
      setPendingNavAction(() => action);
      return;
    }
    action();
  };

  if (!isOpen) return null;

  const cloudCustomModels = customModels.filter((m) => m.providerType !== 'ollama_local');
  const localCustomModels = customModels.filter((m) => m.providerType === 'ollama_local');

  const resetAddProviderModelForm = () => {
    setNewProviderModelId('');
    setNewProviderModelDisplay('');
    setNewProviderModelDesc('');
    setNewProviderModelCtx('');
    setNewProviderModelMaxOut('');
    setNewProviderModelDefault(false);
    setShowAddProvModelAdv(false);
  };

  const resetOllamaAddForm = () => {
    setModelIdInput('');
    setModelNameInput('');
    setModelDescInput('');
    setModelEndpointInput('');
    setModelContextInput('');
    setModelMaxOutInput('');
    setShowOllamaAdvAdd(false);
    setModelFormError(null);
  };

  const openCreateCustomView = () => {
    const empty = buildEmptyProviderDraft('openai');
    setCustomDraft(empty);
    setCustomInitialDraftJson(JSON.stringify(empty));
    setShowCustomKeyInput(false);
    setShowCustomAdvanced(false);
    setCustomFormFeedback(null);
    setConfirmDeleteProviderId(null);
    setEditingProviderModel(null);
    resetAddProviderModelForm();
    setCustomView({ mode: 'create' });
  };

  const openDetailCustomView = (prov: ManagedProviderItem) => {
    const draft = draftFromManagedProvider(prov);
    setCustomDraft(draft);
    setCustomInitialDraftJson(JSON.stringify(draft));
    setShowCustomKeyInput(false);
    setShowCustomAdvanced(false);
    setCustomFormFeedback(null);
    setConfirmDeleteProviderId(null);
    setEditingProviderModel(null);
    resetAddProviderModelForm();
    setCustomView({ mode: 'detail', providerId: prov.id });
  };

  // ============================================================================
  // OLLAMA CLOUD & LOCAL HANDLERS
  // ============================================================================
  const handleSaveCloudCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setIsSaving(true);
    try {
      await onSaveCredentials({
        ...(apiKeyInput.trim() ? { ollamaApiKey: apiKeyInput.trim() } : {}),
        ...(endpointInput.trim() ? { ollamaEndpoint: endpointInput.trim() } : {}),
      });
      setSaveSuccess(true);
      setApiKeyInput('');
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch (err: any) {
      setSaveError(err.message || t.settingsModal.failedSaveCredentials);
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearCloudKey = async () => {
    setSaveError(null);
    setIsSaving(true);
    try {
      await onSaveCredentials({ clearOllamaKey: true });
      setApiKeyInput('');
    } catch (err: any) {
      setSaveError(err.message || t.settingsModal.failedSaveCredentials);
    } finally {
      setIsSaving(false);
    }
  };

  const handleFetchOllamaCloudLiveModels = async () => {
    setIsFetchingOllamaLive(true);
    setOllamaLiveStatus(null);
    try {
      const res = await refreshOllamaCloudModels(endpointInput.trim() || serverStatus.ollamaEndpoint);
      const list = res.models || [];
      setOllamaLiveModels(list);
      setOllamaLiveStatus({
        ok: res.success,
        message:
          isRtl && res.success
            ? `تم جلب ${list.length} نموذجاً حياً من Ollama Cloud`
            : res.message,
      });
    } catch (err: any) {
      setOllamaLiveStatus({ ok: false, message: err?.message || 'Failed to fetch live models' });
    } finally {
      setIsFetchingOllamaLive(false);
    }
  };

  const handleFetchOllamaLocalLiveModels = async () => {
    setIsFetchingLocalModels(true);
    setOllamaLocalLiveStatus(null);
    try {
      const targetEp = localEndpointInput.trim() || serverStatus.ollamaLocalEndpoint;
      const res = await refreshOllamaLocalModels(targetEp);
      setOllamaLocalLiveModels(res.models || []);
      setOllamaLocalLiveStatus({
        ok: res.success,
        reachable: res.reachable,
        empty: res.empty,
        message: res.reachable === false ? t.settingsModal.localDaemonOffline : res.empty ? t.settingsModal.localDaemonEmpty : res.message,
      });
    } catch (err: any) {
      setOllamaLocalLiveStatus({
        ok: false,
        reachable: false,
        message: err?.message || t.settingsModal.localDaemonOffline,
      });
    } finally {
      setIsFetchingLocalModels(false);
    }
  };

  const handleToggleDiscoveredOllamaModel = (
    liveModel: OllamaDiscoveredModelItem,
    mode: OllamaMode
  ) => {
    const isLocal = mode === 'local';
    const existingMatch = customModels.find((m) => {
      const mRawId = (m.modelId || m.id).replace(/^ollama_(?:local|cloud)::/i, '');
      return (
        mRawId === liveModel.id &&
        (isLocal ? m.providerType === 'ollama_local' : m.providerType !== 'ollama_local')
      );
    });
    if (existingMatch) {
      onDeleteModel(existingMatch.id);
      return;
    }

    const fallbackLocalEp =
      localEndpointInput.trim() || serverStatus.ollamaLocalEndpoint || 'http://localhost:11434/api/chat';
    const baseLabel = liveModel.name || liveModel.id;
    onAddModel({
      id: isLocal ? `ollama_local::${liveModel.id}` : liveModel.id,
      modelId: liveModel.modelId || liveModel.id,
      name: `${baseLabel} [${isLocal ? 'Ollama Local' : 'Ollama Cloud'}]`,
      displayName: baseLabel,
      description: liveModel.description,
      endpoint: isLocal ? fallbackLocalEp : undefined,
      isCustom: true,
      isEnabled: true,
      source: 'discovered',
      ...(liveModel.capabilities ? { capabilities: liveModel.capabilities } : {}),
      metadata: {
        ...(liveModel.family ? { family: liveModel.family } : {}),
        ...(liveModel.parameterSize ? { parameterSize: liveModel.parameterSize } : {}),
        ...(liveModel.quantization ? { quantization: liveModel.quantization } : {}),
        ...(typeof liveModel.sizeBytes === 'number' ? { sizeBytes: liveModel.sizeBytes } : {}),
        ...(liveModel.modifiedAt ? { modifiedAt: liveModel.modifiedAt } : {}),
      },
      providerType: isLocal ? 'ollama_local' : 'ollama_cloud',
      providerId: isLocal ? 'ollama_local' : 'ollama_cloud',
    });
  };

  const handleSaveLocalEndpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveLocalError(null);
    setIsSavingLocal(true);
    try {
      await onSaveCredentials({
        ollamaLocalEndpoint: localEndpointInput.trim() || 'http://localhost:11434/api/chat',
      });
      setSaveLocalSuccess(true);
      setTimeout(() => setSaveLocalSuccess(false), 2500);
    } catch (err: any) {
      setSaveLocalError(err.message || t.settingsModal.failedSaveCredentials);
    } finally {
      setIsSavingLocal(false);
    }
  };

  const handleAddOllamaModel = (e: React.FormEvent, mode: OllamaMode) => {
    e.preventDefault();
    setModelFormError(null);
    const trimmedId = modelIdInput.trim();
    if (!trimmedId) {
      setModelFormError(t.settingsModal.modelIdRequiredError);
      return;
    }

    const duplicate = customModels.some((m) => {
      const mRawId = (m.modelId || m.id).replace(/^ollama_(?:local|cloud)::/i, '').toLowerCase();
      return (
        mRawId === trimmedId.toLowerCase() &&
        (mode === 'local' ? m.providerType === 'ollama_local' : m.providerType !== 'ollama_local')
      );
    });
    if (duplicate) {
      setModelFormError(isRtl ? `النموذج "${trimmedId}" مضاف بالفعل` : `Model "${trimmedId}" is already added`);
      return;
    }

    const fallbackLocalEp =
      localEndpointInput.trim() || serverStatus.ollamaLocalEndpoint || 'http://localhost:11434/api/chat';
    const customLabel = modelNameInput.trim();
    const resolvedName = `${customLabel || trimmedId} [${mode === 'local' ? 'Ollama Local' : 'Ollama Cloud'}]`;

    const ctxNum = modelContextInput.trim() ? Number(modelContextInput.trim()) : undefined;
    const maxOutNum = modelMaxOutInput.trim() ? Number(modelMaxOutInput.trim()) : undefined;

    const newModel: Model = {
      id: mode === 'local' ? `ollama_local::${trimmedId}` : trimmedId,
      modelId: trimmedId,
      name: resolvedName,
      ...(customLabel ? { displayName: customLabel } : {}),
      ...(modelDescInput.trim() ? { description: modelDescInput.trim() } : {}),
      endpoint:
        mode === 'local'
          ? modelEndpointInput.trim() || fallbackLocalEp
          : modelEndpointInput.trim() || undefined,
      isCustom: true,
      isEnabled: true,
      source: 'manual',
      ...(ctxNum && Number.isFinite(ctxNum) && ctxNum > 0 ? { contextWindow: Math.floor(ctxNum) } : {}),
      ...(maxOutNum && Number.isFinite(maxOutNum) && maxOutNum > 0
        ? { maxOutputTokens: Math.floor(maxOutNum) }
        : {}),
      providerType: mode === 'local' ? 'ollama_local' : 'ollama_cloud',
      providerId: mode === 'local' ? 'ollama_local' : 'ollama_cloud',
    };

    onAddModel(newModel);
    resetOllamaAddForm();
  };

  const handleTestOllamaSingleModel = async (model: Model, mode: OllamaMode) => {
    const key = `${mode}:${model.id}`;
    setTestingOllamaModelId(key);
    try {
      const res = await testOllamaModel({
        mode,
        modelId: model.modelId || model.id,
        endpoint:
          model.endpoint ||
          (mode === 'local'
            ? localEndpointInput.trim() || serverStatus.ollamaLocalEndpoint
            : endpointInput.trim() || serverStatus.ollamaEndpoint),
      });
      setOllamaModelTests((prev) => ({
        ...prev,
        [key]: {
          ok: res.ok,
          latencyMs: res.latencyMs,
          preview: res.preview,
          error: res.error,
        },
      }));
    } catch (e: any) {
      setOllamaModelTests((prev) => ({
        ...prev,
        [key]: { ok: false, error: e?.message || 'Test failed' },
      }));
    } finally {
      setTestingOllamaModelId(null);
    }
  };

  const saveOllamaModelEdits = (mode: OllamaMode) => {
    if (!editingOllamaModel || !onUpdateModel) return;
    const targetId = editingOllamaModel.targetId;
    const rawId = editingOllamaModel.modelId.trim() || targetId.replace(/^ollama_(?:local|cloud)::/i, '');
    const displayTrim = editingOllamaModel.displayName.trim();
    const ctxNum = editingOllamaModel.contextWindow.trim()
      ? Number(editingOllamaModel.contextWindow.trim())
      : undefined;
    const maxOutNum = editingOllamaModel.maxOutputTokens.trim()
      ? Number(editingOllamaModel.maxOutputTokens.trim())
      : undefined;
    const cleanCaps = Object.fromEntries(
      Object.entries(editingOllamaModel.capabilities).filter(([, v]) => v === true)
    ) as ModelCapabilities;

    const nextStorageId = mode === 'local' ? `ollama_local::${rawId}` : rawId;
    onUpdateModel(targetId, {
      id: nextStorageId,
      modelId: rawId,
      displayName: displayTrim || undefined,
      name: `${displayTrim || rawId} [${mode === 'local' ? 'Ollama Local' : 'Ollama Cloud'}]`,
      description: editingOllamaModel.description.trim() || undefined,
      contextWindow: ctxNum && Number.isFinite(ctxNum) && ctxNum > 0 ? Math.floor(ctxNum) : undefined,
      maxOutputTokens:
        maxOutNum && Number.isFinite(maxOutNum) && maxOutNum > 0 ? Math.floor(maxOutNum) : undefined,
      capabilities: Object.keys(cleanCaps).length > 0 ? cleanCaps : undefined,
      isDefault: editingOllamaModel.isDefault,
      endpoint: editingOllamaModel.endpoint.trim() || undefined,
    });
    setEditingOllamaModel(null);
  };

  // ============================================================================
  // BACKEND PROVIDERS (OFFICIAL & CUSTOM) ACTIONS
  // ============================================================================
  const selectedOfficialProvider = selectedOfficialId
    ? officialProviders.find((p) => p.id === selectedOfficialId) || null
    : null;

  const handleSaveOfficialKey = async (providerId: string, clear = false) => {
    setIsSavingProviderKey(true);
    setProviderFeedback(null);
    try {
      const res = await setProviderApiKey(providerId, clear ? '' : providerKeyInput.trim());
      setProviderFeedback({
        ok: true,
        message: res.syncMessage ? `${res.message} (${res.syncMessage})` : res.message || 'Key updated',
      });
      setProviderKeyInput('');
      await loadProviders();
      onProvidersUpdated?.();
    } catch (e: any) {
      setProviderFeedback({ ok: false, message: e?.message || 'Failed to save key' });
    } finally {
      setIsSavingProviderKey(false);
    }
  };

  const handleSaveOfficialBaseUrl = async (providerId: string, overrideUrl?: string) => {
    const targetUrl = (overrideUrl ?? baseUrlInput).trim();
    if (!targetUrl) return;
    setIsSavingBaseUrl(true);
    setProviderFeedback(null);
    try {
      const res = await updateProviderBaseUrl(providerId, targetUrl);
      setBaseUrlInput(res.baseUrl || targetUrl);
      setProviderFeedback({ ok: true, message: t.settingsModal.endpointSaved });
      await loadProviders();
      onProvidersUpdated?.();
    } catch (e: any) {
      setProviderFeedback({ ok: false, message: e?.message || 'Failed to update endpoint' });
    } finally {
      setIsSavingBaseUrl(false);
    }
  };

  const handleSyncProviderModels = async (providerId: string, isCustom = false) => {
    setIsSyncingProviderModels(true);
    if (isCustom) setCustomFormFeedback(null);
    else setProviderFeedback(null);
    try {
      const res = await refreshSettingsProviderModels(providerId);
      const fb = { ok: Boolean(res.success), message: res.message };
      if (isCustom) setCustomFormFeedback(fb);
      else setProviderFeedback(fb);
      await loadProviders();
      onProvidersUpdated?.();
    } catch (e: any) {
      const fb = { ok: false, message: e?.message || 'Failed to fetch live models' };
      if (isCustom) setCustomFormFeedback(fb);
      else setProviderFeedback(fb);
    } finally {
      setIsSyncingProviderModels(false);
    }
  };

  const handleTestProvider = async (providerId: string, isCustom = false) => {
    setTestingProviderId(providerId);
    try {
      const res = await testSettingsProvider(providerId);
      if (res.result) {
        setTestResults((prev) => ({ ...prev, [providerId]: res.result }));
        const fb = {
          ok: res.result.status === 'healthy',
          message:
            res.result.status === 'healthy'
              ? `${res.result.modelTested || ''}: "${res.result.responsePreview || 'OK'}" · ${res.result.latencyMs}ms`
              : res.result.errorDetail || res.result.note || 'Test failed',
        };
        if (isCustom) setCustomFormFeedback(fb);
        else setProviderFeedback(fb);
      }
      await loadProviders();
      onProvidersUpdated?.();
    } catch (e: any) {
      const fb = { ok: false, message: e?.message || 'Test failed' };
      if (isCustom) setCustomFormFeedback(fb);
      else setProviderFeedback(fb);
    } finally {
      setTestingProviderId(null);
    }
  };

  const handleTestSingleBackendModel = async (providerId: string, modelId: string, isCustom = false) => {
    const key = `${providerId}::${modelId}`;
    setTestingSingleModelKey(key);
    try {
      const res = await testSettingsProviderModel(providerId, modelId);
      const fb = {
        ok: res.ok,
        message: res.ok
          ? `${modelId}: "${res.preview || 'OK'}" · ${res.latencyMs}ms`
          : `${modelId}: ${res.error || 'Failed'}`,
      };
      if (isCustom) setCustomFormFeedback(fb);
      else setProviderFeedback(fb);
      await loadProviders();
      onProvidersUpdated?.();
    } catch (e: any) {
      const fb = { ok: false, message: e?.message || 'Model test failed' };
      if (isCustom) setCustomFormFeedback(fb);
      else setProviderFeedback(fb);
    } finally {
      setTestingSingleModelKey(null);
    }
  };

  const handleAddModelToBackendProvider = async (providerId: string, isCustomProv = false) => {
    const clean = newProviderModelId.trim();
    if (!clean) return;
    setIsAddingProviderModel(true);
    try {
      const ctxNum = newProviderModelCtx.trim() ? Number(newProviderModelCtx.trim()) : undefined;
      const maxOutNum = newProviderModelMaxOut.trim() ? Number(newProviderModelMaxOut.trim()) : undefined;

      const res = await addSettingsProviderModel(providerId, {
        modelId: clean,
        ...(newProviderModelDisplay.trim() ? { displayName: newProviderModelDisplay.trim() } : {}),
        ...(newProviderModelDesc.trim() ? { description: newProviderModelDesc.trim() } : {}),
        ...(ctxNum && Number.isFinite(ctxNum) && ctxNum > 0 ? { contextWindow: Math.floor(ctxNum) } : {}),
        ...(maxOutNum && Number.isFinite(maxOutNum) && maxOutNum > 0
          ? { maxOutputTokens: Math.floor(maxOutNum) }
          : {}),
        ...(newProviderModelDefault ? { isDefault: true } : {}),
      });

      resetAddProviderModelForm();
      const fb = { ok: true, message: res.message || 'Model added' };
      if (isCustomProv) setCustomFormFeedback(fb);
      else setProviderFeedback(fb);
      await loadProviders();
      onProvidersUpdated?.();
    } catch (e: any) {
      const fb = { ok: false, message: e?.message || 'Could not add model' };
      if (isCustomProv) setCustomFormFeedback(fb);
      else setProviderFeedback(fb);
    } finally {
      setIsAddingProviderModel(false);
    }
  };

  const handleSaveBackendModelEdits = async () => {
    if (!editingProviderModel) return;
    const { providerId, isManual, draft } = editingProviderModel;
    const isCustom = customProviders.some((p) => p.id === providerId);
    try {
      const ctxNum = draft.contextWindow.trim() ? Number(draft.contextWindow.trim()) : null;
      const maxOutNum = draft.maxOutputTokens.trim() ? Number(draft.maxOutputTokens.trim()) : null;
      const cleanCaps = Object.fromEntries(
        Object.entries(draft.capabilities).filter(([, v]) => v === true)
      ) as ModelCapabilities;

      const res = await updateSettingsProviderModel(providerId, {
        targetModelId: draft.targetId,
        ...(isManual && draft.modelId.trim() && draft.modelId.trim() !== draft.targetId
          ? { newModelId: draft.modelId.trim() }
          : {}),
        displayName: draft.displayName.trim() || null,
        description: draft.description.trim() || null,
        contextWindow: ctxNum && Number.isFinite(ctxNum) && ctxNum > 0 ? Math.floor(ctxNum) : null,
        maxOutputTokens:
          maxOutNum && Number.isFinite(maxOutNum) && maxOutNum > 0 ? Math.floor(maxOutNum) : null,
        capabilities: Object.keys(cleanCaps).length > 0 ? cleanCaps : null,
        isDefault: draft.isDefault,
      });

      setEditingProviderModel(null);
      const fb = { ok: true, message: res.message || 'Model updated' };
      if (isCustom) setCustomFormFeedback(fb);
      else setProviderFeedback(fb);
      await loadProviders();
      onProvidersUpdated?.();
    } catch (e: any) {
      const fb = { ok: false, message: e?.message || 'Failed to update model' };
      if (isCustom) setCustomFormFeedback(fb);
      else setProviderFeedback(fb);
    }
  };

  const handleToggleBackendModelEnabled = async (
    providerId: string,
    modelId: string,
    nextEnabled: boolean
  ) => {
    try {
      await updateSettingsProviderModel(providerId, {
        targetModelId: modelId,
        isEnabled: nextEnabled,
      });
      await loadProviders();
      onProvidersUpdated?.();
    } catch (e: any) {
      setCustomFormFeedback({ ok: false, message: e?.message || 'Failed to update model status' });
    }
  };

  const handleSetDefaultBackendModel = async (providerId: string, modelId: string) => {
    const isCustom = customProviders.some((p) => p.id === providerId);
    try {
      const res = await updateSettingsProviderModel(providerId, {
        targetModelId: modelId,
        isDefault: true,
      });
      const fb = { ok: true, message: res.message || 'Default model updated' };
      if (isCustom) setCustomFormFeedback(fb);
      else setProviderFeedback(fb);
      await loadProviders();
      onProvidersUpdated?.();
    } catch (e: any) {
      const fb = { ok: false, message: e?.message || 'Failed to set default model' };
      if (isCustom) setCustomFormFeedback(fb);
      else setProviderFeedback(fb);
    }
  };

  const handleRemoveModelFromProvider = async (providerId: string, modelId: string) => {
    const isCustom = customProviders.some((p) => p.id === providerId);
    try {
      await removeSettingsProviderModel(providerId, modelId);
      await loadProviders();
      onProvidersUpdated?.();
    } catch (e: any) {
      const fb = { ok: false, message: e?.message || 'Could not remove model' };
      if (isCustom) setCustomFormFeedback(fb);
      else setProviderFeedback(fb);
    }
  };

  const handleToggleAnyProvider = async (providerId: string, currentEnabled: boolean) => {
    try {
      await toggleSettingsProvider(providerId, !currentEnabled);
      await loadProviders();
      onProvidersUpdated?.();
    } catch (e) {
      console.error('Toggle failed:', e);
    }
  };

  // ============================================================================
  // CUSTOM PROVIDER CREATE / SAVE / DELETE
  // ============================================================================
  const buildHeadersObjectFromDraft = (rows: HeaderRowDraft[]): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const row of rows) {
      const k = row.key.trim();
      const v = row.value.trim();
      if (k && v) {
        out[k] = v;
      }
    }
    return out;
  };

  const buildEndpointsObjectFromDraft = (
    ep: ProviderEndpointOverrides,
    protocol: 'openai' | 'anthropic' | 'ollama'
  ): ProviderEndpointOverrides | undefined => {
    const protoMeta =
      supportedProtocols.find((p) => p.protocol === protocol) || FALLBACK_PROTOCOLS[0];
    const allowed = new Set(protoMeta.supportedEndpointFields);
    const out: ProviderEndpointOverrides = {};
    if (allowed.has('modelsPath') && ep.modelsPath?.trim()) out.modelsPath = ep.modelsPath.trim();
    if (allowed.has('chatPath') && ep.chatPath?.trim()) out.chatPath = ep.chatPath.trim();
    if (allowed.has('responsesPath') && ep.responsesPath?.trim())
      out.responsesPath = ep.responsesPath.trim();
    if (allowed.has('messagesPath') && ep.messagesPath?.trim())
      out.messagesPath = ep.messagesPath.trim();
    return Object.keys(out).length > 0 ? out : undefined;
  };

  const handleCreateCustomProviderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomFormFeedback(null);
    if (!customDraft.name.trim() || !customDraft.baseUrl.trim()) {
      setCustomFormFeedback({
        ok: false,
        message: isRtl
          ? 'يرجى إدخال اسم المزود ورابط نقطة الاتصال'
          : 'Provider name and endpoint base URL are required',
      });
      return;
    }

    setIsSubmittingCustom(true);
    try {
      const timeoutNum = customDraft.timeoutMs.trim() ? Number(customDraft.timeoutMs.trim()) : undefined;
      const customHeaders = buildHeadersObjectFromDraft(customDraft.customHeaders);
      const endpoints = buildEndpointsObjectFromDraft(customDraft.endpoints, customDraft.format);

      const res = await createCustomProvider({
        ...(customDraft.id.trim() ? { id: customDraft.id.trim() } : {}),
        name: customDraft.name.trim(),
        ...(customDraft.description.trim() ? { description: customDraft.description.trim() } : {}),
        baseUrl: customDraft.baseUrl.trim(),
        format: customDraft.format,
        authMethod: customDraft.authMethod,
        ...(customDraft.authMethod === 'custom_header' && customDraft.authHeaderName.trim()
          ? { authHeaderName: customDraft.authHeaderName.trim() }
          : {}),
        ...(customDraft.apiKey.trim() ? { apiKey: customDraft.apiKey.trim() } : {}),
        requiresKey: customDraft.authMethod !== 'none' && customDraft.requiresKey,
        ...(Object.keys(customHeaders).length > 0 ? { customHeaders } : {}),
        ...(timeoutNum && Number.isFinite(timeoutNum) && timeoutNum >= 1000
          ? { timeoutMs: Math.floor(timeoutNum) }
          : {}),
        ...(customDraft.docsUrl.trim() ? { docsUrl: customDraft.docsUrl.trim() } : {}),
        ...(customDraft.signupUrl.trim() ? { signupUrl: customDraft.signupUrl.trim() } : {}),
        ...(endpoints ? { endpoints } : {}),
        supportsDiscovery: customDraft.supportsDiscovery,
        ...(customDraft.initialModelId.trim()
          ? {
              initialModel: {
                modelId: customDraft.initialModelId.trim(),
                ...(customDraft.initialModelDisplayName.trim()
                  ? { displayName: customDraft.initialModelDisplayName.trim() }
                  : {}),
                isDefault: true,
              },
            }
          : {}),
      });

      await loadProviders();
      onProvidersUpdated?.();
      if (res?.provider) {
        const createdDraft = draftFromManagedProvider(res.provider);
        setCustomDraft(createdDraft);
        setCustomInitialDraftJson(JSON.stringify(createdDraft));
        setCustomView({ mode: 'detail', providerId: res.provider.id });
        setCustomFormFeedback({ ok: true, message: res.message || 'Created custom provider' });
      } else {
        setCustomView({ mode: 'list' });
      }
    } catch (err: any) {
      setCustomFormFeedback({ ok: false, message: err?.message || 'Failed to create custom provider' });
    } finally {
      setIsSubmittingCustom(false);
    }
  };

  const handleSaveCustomProviderDetail = async (e: React.FormEvent, clearKey = false) => {
    e.preventDefault();
    if (!activeCustomProvider) return;
    setCustomFormFeedback(null);
    setIsSubmittingCustom(true);
    try {
      const timeoutNum = customDraft.timeoutMs.trim() ? Number(customDraft.timeoutMs.trim()) : null;
      const customHeaders = buildHeadersObjectFromDraft(customDraft.customHeaders);
      const endpoints = buildEndpointsObjectFromDraft(customDraft.endpoints, customDraft.format) || {};

      const res = await updateCustomProvider(activeCustomProvider.id, {
        name: customDraft.name.trim(),
        description: customDraft.description.trim(),
        baseUrl: customDraft.baseUrl.trim(),
        format: customDraft.format,
        authMethod: customDraft.authMethod,
        authHeaderName:
          customDraft.authMethod === 'custom_header' ? customDraft.authHeaderName.trim() : '',
        requiresKey: customDraft.authMethod !== 'none' && customDraft.requiresKey,
        ...(clearKey
          ? { clearKey: true }
          : customDraft.apiKey.trim()
          ? { apiKey: customDraft.apiKey.trim() }
          : {}),
        customHeaders,
        clearSecretHeaders: customDraft.clearSecretHeaders,
        timeoutMs: timeoutNum && Number.isFinite(timeoutNum) && timeoutNum >= 1000 ? Math.floor(timeoutNum) : null,
        docsUrl: customDraft.docsUrl.trim(),
        signupUrl: customDraft.signupUrl.trim(),
        endpoints,
        supportsDiscovery: customDraft.supportsDiscovery,
      });

      await loadProviders();
      onProvidersUpdated?.();
      if (res?.provider) {
        const nextDraft = draftFromManagedProvider(res.provider);
        setCustomDraft(nextDraft);
        setCustomInitialDraftJson(JSON.stringify(nextDraft));
      }
      setCustomFormFeedback({ ok: true, message: res.message || 'Updated provider settings' });
    } catch (err: any) {
      setCustomFormFeedback({ ok: false, message: err?.message || 'Failed to save changes' });
    } finally {
      setIsSubmittingCustom(false);
    }
  };

  const handleDeleteCustomProviderConfirmed = async (providerId: string) => {
    try {
      await deleteCustomProvider(providerId);
      setConfirmDeleteProviderId(null);
      setCustomView({ mode: 'list' });
      await loadProviders();
      onProvidersUpdated?.();
    } catch (e: any) {
      setCustomFormFeedback({ ok: false, message: e?.message || 'Failed to delete provider' });
    }
  };

  // ============================================================================
  // RENDER HELPERS
  // ============================================================================
  const renderStatusDot = (prov: ManagedProviderItem) => {
    const colorClass = !prov.isEnabled
      ? 'bg-zinc-600'
      : prov.status === 'healthy'
      ? 'bg-emerald-400'
      : prov.status === 'degraded'
      ? 'bg-amber-400'
      : prov.status === 'fail'
      ? 'bg-rose-400'
      : 'bg-zinc-600';
    return <span className={`w-2 h-2 rounded-full shrink-0 ${colorClass}`} />;
  };

  const renderGenuineMetadataBadges = (params: {
    contextWindow?: number;
    maxOutputTokens?: number;
    capabilities?: ModelCapabilities;
    metadata?: Record<string, unknown>;
  }) => {
    const chips: string[] = [];
    const ctx = formatTokensCompact(params.contextWindow);
    const out = formatTokensCompact(params.maxOutputTokens);
    if (ctx) chips.push(`${ctx} ctx`);
    if (out) chips.push(`${out} out`);

    const meta = params.metadata || {};
    if (typeof meta.family === 'string' && meta.family) chips.push(meta.family);
    if (typeof meta.parameterSize === 'string' && meta.parameterSize) chips.push(meta.parameterSize);
    if (typeof meta.quantization === 'string' && meta.quantization) chips.push(meta.quantization);
    const sizeFormatted = formatBytesCompact(typeof meta.sizeBytes === 'number' ? meta.sizeBytes : undefined);
    if (sizeFormatted) chips.push(sizeFormatted);

    const caps = params.capabilities || {};
    if (caps.vision === true) chips.push('Vision');
    if (caps.tools === true) chips.push('Tools');
    if (caps.reasoning === true) chips.push('Reasoning');
    if (caps.streaming === true) chips.push('Stream');
    if (caps.jsonMode === true) chips.push('JSON');

    if (chips.length === 0) return null;
    return (
      <div className="flex flex-wrap gap-1 mt-1">
        {chips.map((c) => (
          <span
            key={c}
            dir="ltr"
            className="text-[10px] font-mono px-1.5 py-0.2 rounded border border-border/80 bg-white/[0.02] text-muted-foreground [unicode-bidi:isolate]"
          >
            {c}
          </span>
        ))}
      </div>
    );
  };

  const renderBackendProviderModelsSection = (prov: ManagedProviderItem, isCustomProv: boolean) => {
    const canDiscover = isCustomProv ? prov.supportsDiscovery !== false : true;
    const models = prov.models || [];
    const currentEditing = editingProviderModel?.providerId === prov.id ? editingProviderModel : null;

    return (
      <div className="border border-border rounded-xl p-3.5 sm:p-4 bg-transparent space-y-3.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="text-start">
            <h4 className="text-xs font-semibold text-foreground">
              {t.settingsModal.providerModelsHeading(models.length)}
            </h4>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {t.settingsModal.displayNameRenameNote}
            </p>
          </div>
          {canDiscover && (
            <button
              type="button"
              onClick={() => handleSyncProviderModels(prov.id, isCustomProv)}
              disabled={isSyncingProviderModels || (prov.category === 'key_required' && !prov.key)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-white/5 hover:bg-white/10 text-xs font-medium text-foreground disabled:opacity-40 ${tactileBtn}`}
            >
              <DownloadCloud size={13} className={isSyncingProviderModels ? 'animate-bounce' : ''} />
              <span>
                {isSyncingProviderModels ? t.settingsModal.fetchingLiveModels : t.settingsModal.fetchLiveModels}
              </span>
            </button>
          )}
        </div>

        {/* Add Manual Model Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleAddModelToBackendProvider(prov.id, isCustomProv);
          }}
          className="space-y-2.5 p-3 rounded-xl border border-border/70 bg-white/[0.015]"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              dir={newProviderModelId ? 'ltr' : dir}
              value={newProviderModelId}
              onChange={(e) => setNewProviderModelId(e.target.value)}
              placeholder={t.settingsModal.addProviderModelPlaceholder}
              className="w-full bg-transparent border border-border rounded-lg px-3 py-1.5 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring text-start"
            />
            <input
              type="text"
              dir={getSmartInputDir(newProviderModelDisplay, dir)}
              value={newProviderModelDisplay}
              onChange={(e) => setNewProviderModelDisplay(e.target.value)}
              placeholder={t.settingsModal.displayNameLabel}
              className="w-full bg-transparent border border-border rounded-lg px-3 py-1.5 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring text-start"
            />
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowAddProvModelAdv(!showAddProvModelAdv)}
              className={`inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground px-2 py-1 rounded-lg hover:bg-white/5 ${tactileBtn}`}
            >
              {showAddProvModelAdv ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              <span>{t.settingsModal.advancedMetadataToggle}</span>
            </button>

            <button
              type="submit"
              disabled={isAddingProviderModel || !newProviderModelId.trim()}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white text-black hover:bg-white/90 text-xs font-semibold disabled:opacity-40 shrink-0 ${tactileBtn}`}
            >
              <Plus size={13} />
              <span>{t.common.add}</span>
            </button>
          </div>

          {showAddProvModelAdv && (
            <div className="pt-2 border-t border-border/60 space-y-2.5 animate-fade-in">
              <input
                type="text"
                dir={getSmartInputDir(newProviderModelDesc, dir)}
                value={newProviderModelDesc}
                onChange={(e) => setNewProviderModelDesc(e.target.value)}
                placeholder={t.settingsModal.modelDescriptionPlaceholder}
                className="w-full bg-transparent border border-border rounded-lg px-3 py-1.5 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring text-start"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1}
                  dir="ltr"
                  value={newProviderModelCtx}
                  onChange={(e) => setNewProviderModelCtx(e.target.value)}
                  placeholder={t.settingsModal.contextWindowLabel}
                  className="w-full bg-transparent border border-border rounded-lg px-3 py-1.5 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring"
                />
                <input
                  type="number"
                  min={1}
                  dir="ltr"
                  value={newProviderModelMaxOut}
                  onChange={(e) => setNewProviderModelMaxOut(e.target.value)}
                  placeholder={t.settingsModal.maxOutputTokensLabel}
                  className="w-full bg-transparent border border-border rounded-lg px-3 py-1.5 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={newProviderModelDefault}
                  onChange={(e) => setNewProviderModelDefault(e.target.checked)}
                  className="rounded border-border bg-transparent"
                />
                <span>{t.settingsModal.setDefaultModelBtn}</span>
              </label>
            </div>
          )}
        </form>

        {/* Models List */}
        {models.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4 border border-border/60 rounded-xl">
            {t.settingsModal.noProviderModels}
          </p>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto custom-scrollbar pe-0.5">
            {models.map((m: ManagedProviderModel) => {
              const rawModelId = m.modelId || m.name;
              const label = m.displayName || m.name;
              const isEnabled = m.isEnabled !== false;
              const health = prov.modelHealth?.[m.id];
              const isTestingThis = testingSingleModelKey === `${prov.id}::${m.id}`;
              const isEditingThis = currentEditing?.draft.targetId === m.id;
              const isDefault = Boolean(m.isDefault || prov.defaultModelId === m.id);

              return (
                <div
                  key={m.id}
                  className={`rounded-xl border p-3 transition-colors space-y-2 ${
                    isEnabled
                      ? 'border-border bg-white/[0.015] hover:border-white/25'
                      : 'border-border/50 bg-transparent opacity-65'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 text-start">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => {
                            if (!isEnabled) return;
                            onSelectModel?.(m.id);
                            onClose();
                          }}
                          disabled={!isEnabled}
                          className={`text-xs font-semibold text-foreground hover:text-white hover:underline underline-offset-2 truncate max-w-full ${
                            !isEnabled ? 'cursor-not-allowed' : 'cursor-pointer'
                          }`}
                        >
                          <span dir="auto" className="[unicode-bidi:isolate]">{label}</span>
                        </button>
                        {isDefault && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.2 rounded border border-white/30 bg-white/10 text-foreground">
                            <Star size={9} className="fill-current" />
                            {t.settingsModal.defaultModelBadge}
                          </span>
                        )}
                        {!isEnabled && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded border border-border text-muted-foreground">
                            {t.settingsModal.disabledBadge}
                          </span>
                        )}
                        {m.source === 'manual' && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded border border-border/80 text-muted-foreground">
                            {t.settingsModal.manualSourceBadge}
                          </span>
                        )}
                        {m.source === 'discovered' && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded border border-border/80 text-muted-foreground">
                            {t.settingsModal.discoveredSourceBadge}
                          </span>
                        )}
                        {m.discoveryStatus === 'missing_from_discovery' && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded border border-amber-500/40 bg-amber-500/10 text-amber-300">
                            {t.settingsModal.missingDiscoveryBadge}
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] font-mono text-muted-foreground mt-0.5 truncate">
                        {t.settingsModal.idLabel}{' '}
                        <span dir="ltr" className="text-foreground/80 [unicode-bidi:isolate]">{rawModelId}</span>
                      </div>

                      {m.description && (
                        <p dir="auto" className="text-[11px] text-muted-foreground mt-1 break-words">
                          {m.description}
                        </p>
                      )}

                      {renderGenuineMetadataBadges({
                        contextWindow: m.contextWindow,
                        maxOutputTokens: m.maxOutputTokens,
                        capabilities: m.capabilities,
                        metadata: m.metadata,
                      })}

                      {health && (
                        <div
                          className={`mt-1.5 text-[10px] font-mono inline-flex items-center gap-1.5 px-2 py-0.5 rounded border ${
                            health.ok
                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                              : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                          }`}
                        >
                          {health.ok ? <CheckCircle2 size={10} /> : <XCircle size={10} />}
                          <span dir="ltr" className="[unicode-bidi:isolate]">
                            {health.ok
                              ? `${health.latencyMs}ms · "${health.preview || 'OK'}"`
                              : health.error || 'Failed'}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Action Controls */}
                    <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end">
                      <button
                        type="button"
                        onClick={() => handleTestSingleBackendModel(prov.id, m.id, isCustomProv)}
                        disabled={isTestingThis || !prov.isEnabled}
                        title={t.settingsModal.testModelBtn}
                        className={`p-1.5 rounded-lg border border-border bg-transparent hover:bg-white/10 text-muted-foreground hover:text-foreground disabled:opacity-40 ${tactileBtn}`}
                      >
                        {isTestingThis ? <RefreshCw size={12} className="animate-spin" /> : <Play size={12} />}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSetDefaultBackendModel(prov.id, m.id)}
                        title={t.settingsModal.setDefaultModelBtn}
                        className={`p-1.5 rounded-lg border transition-colors ${tactileBtn} ${
                          isDefault
                            ? 'border-white/40 bg-white/10 text-foreground'
                            : 'border-border bg-transparent hover:bg-white/10 text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <Star size={12} className={isDefault ? 'fill-current' : ''} />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          isEditingThis
                            ? setEditingProviderModel(null)
                            : setEditingProviderModel({
                                providerId: prov.id,
                                isManual: m.source === 'manual' || Boolean(m.isCustom),
                                draft: {
                                  targetId: m.id,
                                  modelId: rawModelId,
                                  displayName: m.displayName || '',
                                  description: m.description || '',
                                  contextWindow: typeof m.contextWindow === 'number' ? String(m.contextWindow) : '',
                                  maxOutputTokens:
                                    typeof m.maxOutputTokens === 'number' ? String(m.maxOutputTokens) : '',
                                  capabilities: { ...(m.capabilities || {}) },
                                  isDefault,
                                  endpoint: '',
                                },
                              })
                        }
                        title={t.settingsModal.editModelBtn}
                        className={`p-1.5 rounded-lg border border-border bg-transparent hover:bg-white/10 text-muted-foreground hover:text-foreground ${tactileBtn}`}
                      >
                        <Edit3 size={12} />
                      </button>

                      <button
                        type="button"
                        dir="ltr"
                        onClick={() => handleToggleBackendModelEnabled(prov.id, m.id, !isEnabled)}
                        title={isEnabled ? t.settingsModal.disableModelLabel : t.settingsModal.enableModelLabel}
                        className={`w-7 h-4 shrink-0 flex items-center rounded-full p-0.5 transition-all duration-150 active:scale-90 touch-manipulation cursor-pointer ${
                          isEnabled ? 'bg-white' : 'bg-white/15'
                        }`}
                      >
                        <div
                          className={`w-3 h-3 rounded-full transition-transform ${
                            isEnabled ? 'translate-x-3 bg-black' : 'translate-x-0 bg-white/70'
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRemoveModelFromProvider(prov.id, m.id)}
                        title={t.common.delete}
                        className={`p-1.5 rounded-lg border border-border bg-transparent hover:bg-rose-500/10 text-muted-foreground hover:text-rose-400 ${tactileBtn}`}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>

                  {/* Inline Edit Model Drawer */}
                  {isEditingThis && currentEditing && (
                    <div className="pt-2.5 border-t border-border/70 space-y-2.5 animate-fade-in">
                      <div className="text-[11px] font-semibold text-foreground text-start">
                        {t.settingsModal.editModelTitle}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] text-muted-foreground mb-1 text-start">
                            {t.settingsModal.rawModelIdHint}
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={currentEditing.draft.modelId}
                            readOnly={!currentEditing.isManual}
                            onChange={(e) =>
                              setEditingProviderModel({
                                ...currentEditing,
                                draft: { ...currentEditing.draft, modelId: e.target.value },
                              })
                            }
                            className={`w-full bg-transparent border border-border rounded-lg px-2.5 py-1.5 text-xs font-mono text-foreground focus:outline-none focus:border-ring ${
                              !currentEditing.isManual ? 'opacity-70 cursor-default' : ''
                            }`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-muted-foreground mb-1 text-start">
                            {t.settingsModal.displayNameLabel}
                          </label>
                          <input
                            type="text"
                            dir={getSmartInputDir(currentEditing.draft.displayName, dir)}
                            value={currentEditing.draft.displayName}
                            onChange={(e) =>
                              setEditingProviderModel({
                                ...currentEditing,
                                draft: { ...currentEditing.draft, displayName: e.target.value },
                              })
                            }
                            placeholder={rawModelId}
                            className="w-full bg-transparent border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring text-start"
                          />
                        </div>
                      </div>

                      <input
                        type="text"
                        dir={getSmartInputDir(currentEditing.draft.description, dir)}
                        value={currentEditing.draft.description}
                        onChange={(e) =>
                          setEditingProviderModel({
                            ...currentEditing,
                            draft: { ...currentEditing.draft, description: e.target.value },
                          })
                        }
                        placeholder={t.settingsModal.modelDescriptionPlaceholder}
                        className="w-full bg-transparent border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring text-start"
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] text-muted-foreground mb-1 text-start">
                            {t.settingsModal.contextWindowLabel}
                          </label>
                          <input
                            type="number"
                            min={1}
                            dir="ltr"
                            value={currentEditing.draft.contextWindow}
                            onChange={(e) =>
                              setEditingProviderModel({
                                ...currentEditing,
                                draft: { ...currentEditing.draft, contextWindow: e.target.value },
                              })
                            }
                            placeholder="128000"
                            className="w-full bg-transparent border border-border rounded-lg px-2.5 py-1.5 text-xs font-mono text-foreground focus:outline-none focus:border-ring"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-muted-foreground mb-1 text-start">
                            {t.settingsModal.maxOutputTokensLabel}
                          </label>
                          <input
                            type="number"
                            min={1}
                            dir="ltr"
                            value={currentEditing.draft.maxOutputTokens}
                            onChange={(e) =>
                              setEditingProviderModel({
                                ...currentEditing,
                                draft: { ...currentEditing.draft, maxOutputTokens: e.target.value },
                              })
                            }
                            placeholder="8192"
                            className="w-full bg-transparent border border-border rounded-lg px-2.5 py-1.5 text-xs font-mono text-foreground focus:outline-none focus:border-ring"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingProviderModel(null)}
                          className={`px-3 py-1 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground ${tactileBtn}`}
                        >
                          {t.common.cancel}
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveBackendModelEdits}
                          className={`px-3 py-1 rounded-lg bg-white text-black hover:bg-white/90 text-xs font-semibold ${tactileBtn}`}
                        >
                          {t.settingsModal.saveModelBtn}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderOllamaConfiguredModelsList = (modelsList: Model[], mode: OllamaMode) => {
    const isLocal = mode === 'local';
    if (modelsList.length === 0) {
      return (
        <div className="border border-border rounded-xl p-5 text-center text-muted-foreground bg-transparent">
          <p className="text-xs">{isLocal ? t.settingsModal.noLocalModels : t.settingsModal.noCustomModels}</p>
        </div>
      );
    }

    return (
      <div className="space-y-2">
        {modelsList.map((model) => {
          const rawId = model.modelId || model.id;
          const label = model.displayName || model.name;
          const isEnabled = model.isEnabled !== false;
          const isDefault = Boolean(model.isDefault);
          const testKey = `${mode}:${model.id}`;
          const testResult = ollamaModelTests[testKey];
          const isTesting = testingOllamaModelId === testKey;
          const isEditingThis = editingOllamaModel?.targetId === model.id;

          return (
            <div
              key={model.id}
              className={`rounded-xl border p-3 transition-colors space-y-2 ${
                isEnabled
                  ? 'border-border bg-white/[0.015] hover:border-white/25'
                  : 'border-border/50 bg-transparent opacity-65'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-lg border border-border/80 bg-white/[0.02] flex items-center justify-center shrink-0 mt-0.5">
                    <ProviderBrandIcon
                      provider={isLocal ? 'ollama_local' : 'ollama_cloud'}
                      size={16}
                    />
                  </div>
                  <div className="min-w-0 flex-1 text-start">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          if (!isEnabled) return;
                          onSelectModel?.(model.id);
                          onClose();
                        }}
                        disabled={!isEnabled}
                        className={`text-xs font-semibold text-foreground hover:text-white hover:underline underline-offset-2 truncate max-w-full ${
                          !isEnabled ? 'cursor-not-allowed' : 'cursor-pointer'
                        }`}
                      >
                        <span dir="auto" className="[unicode-bidi:isolate]">{label}</span>
                      </button>
                      <span className="text-[10px] text-muted-foreground border border-border px-1.5 py-0.2 rounded font-mono">
                        {isLocal ? t.settingsModal.ollamaLocalBadge : t.settingsModal.ollamaCloudBadge}
                      </span>
                      {isDefault && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.2 rounded border border-white/30 bg-white/10 text-foreground">
                          <Star size={9} className="fill-current" />
                          {t.settingsModal.defaultModelBadge}
                        </span>
                      )}
                      {!isEnabled && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded border border-border text-muted-foreground">
                          {t.settingsModal.disabledBadge}
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] text-muted-foreground font-mono truncate mt-0.5">
                      {t.settingsModal.idLabel}{' '}
                      <span dir="ltr" className="text-foreground/80 [unicode-bidi:isolate]">{rawId}</span>
                      {model.endpoint && (
                        <span dir="ltr" className="text-muted-foreground/70 ms-2 [unicode-bidi:isolate]">
                          · {model.endpoint}
                        </span>
                      )}
                    </div>

                    {model.description && (
                      <p dir="auto" className="text-[11px] text-muted-foreground mt-1 break-words">
                        {model.description}
                      </p>
                    )}

                    {renderGenuineMetadataBadges({
                      contextWindow: model.contextWindow,
                      maxOutputTokens: model.maxOutputTokens,
                      capabilities: model.capabilities,
                      metadata: model.metadata,
                    })}

                    {testResult && (
                      <div
                        className={`mt-1.5 text-[10px] font-mono inline-flex items-center gap-1.5 px-2 py-0.5 rounded border ${
                          testResult.ok
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                        }`}
                      >
                        {testResult.ok ? <CheckCircle2 size={10} /> : <XCircle size={10} />}
                        <span dir="ltr" className="[unicode-bidi:isolate]">
                          {testResult.ok
                            ? `${testResult.latencyMs ?? 0}ms · "${testResult.preview || 'OK'}"`
                            : testResult.error || 'Failed'}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end">
                  <button
                    type="button"
                    onClick={() => handleTestOllamaSingleModel(model, mode)}
                    disabled={isTesting}
                    title={t.settingsModal.testModelBtn}
                    className={`p-1.5 rounded-lg border border-border bg-transparent hover:bg-white/10 text-muted-foreground hover:text-foreground disabled:opacity-40 ${tactileBtn}`}
                  >
                    {isTesting ? <RefreshCw size={12} className="animate-spin" /> : <Play size={12} />}
                  </button>

                  {onUpdateModel && (
                    <>
                      <button
                        type="button"
                        onClick={() => onUpdateModel(model.id, { isDefault: !isDefault })}
                        title={t.settingsModal.setDefaultModelBtn}
                        className={`p-1.5 rounded-lg border ${tactileBtn} ${
                          isDefault
                            ? 'border-white/40 bg-white/10 text-foreground'
                            : 'border-border bg-transparent hover:bg-white/10 text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <Star size={12} className={isDefault ? 'fill-current' : ''} />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          isEditingThis
                            ? setEditingOllamaModel(null)
                            : setEditingOllamaModel({
                                targetId: model.id,
                                modelId: rawId,
                                displayName: model.displayName || '',
                                description: model.description || '',
                                contextWindow: typeof model.contextWindow === 'number' ? String(model.contextWindow) : '',
                                maxOutputTokens:
                                  typeof model.maxOutputTokens === 'number' ? String(model.maxOutputTokens) : '',
                                capabilities: { ...(model.capabilities || {}) },
                                isDefault,
                                endpoint: model.endpoint || '',
                              })
                        }
                        title={t.settingsModal.editModelBtn}
                        className={`p-1.5 rounded-lg border border-border bg-transparent hover:bg-white/10 text-muted-foreground hover:text-foreground ${tactileBtn}`}
                      >
                        <Edit3 size={12} />
                      </button>

                      <button
                        type="button"
                        dir="ltr"
                        onClick={() => onUpdateModel(model.id, { isEnabled: !isEnabled })}
                        title={isEnabled ? t.settingsModal.disableModelLabel : t.settingsModal.enableModelLabel}
                        className={`w-7 h-4 shrink-0 flex items-center rounded-full p-0.5 transition-all duration-150 active:scale-90 touch-manipulation cursor-pointer ${
                          isEnabled ? 'bg-white' : 'bg-white/15'
                        }`}
                      >
                        <div
                          className={`w-3 h-3 rounded-full transition-transform ${
                            isEnabled ? 'translate-x-3 bg-black' : 'translate-x-0 bg-white/70'
                          }`}
                        />
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => onDeleteModel(model.id)}
                    className={`p-1.5 rounded-lg border border-border bg-transparent hover:bg-rose-500/10 text-rose-400/80 hover:text-rose-400 ${tactileBtn}`}
                    title={t.settingsModal.deleteCustomModel}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>

              {isEditingThis && editingOllamaModel && (
                <div className="pt-2.5 border-t border-border/70 space-y-2.5 animate-fade-in">
                  <div className="text-[11px] font-semibold text-foreground text-start">
                    {t.settingsModal.editModelTitle}
                  </div>
                  <p className="text-[10px] text-muted-foreground text-start">
                    {t.settingsModal.displayNameRenameNote}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-muted-foreground mb-1 text-start">
                        {t.settingsModal.rawModelIdHint}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={editingOllamaModel.modelId}
                        onChange={(e) =>
                          setEditingOllamaModel({ ...editingOllamaModel, modelId: e.target.value })
                        }
                        className="w-full bg-transparent border border-border rounded-lg px-2.5 py-1.5 text-xs font-mono text-foreground focus:outline-none focus:border-ring"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-muted-foreground mb-1 text-start">
                        {t.settingsModal.displayNameLabel}
                      </label>
                      <input
                        type="text"
                        dir={getSmartInputDir(editingOllamaModel.displayName, dir)}
                        value={editingOllamaModel.displayName}
                        onChange={(e) =>
                          setEditingOllamaModel({ ...editingOllamaModel, displayName: e.target.value })
                        }
                        placeholder={rawId}
                        className="w-full bg-transparent border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring text-start"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      dir={getSmartInputDir(editingOllamaModel.description, dir)}
                      value={editingOllamaModel.description}
                      onChange={(e) =>
                        setEditingOllamaModel({ ...editingOllamaModel, description: e.target.value })
                      }
                      placeholder={t.settingsModal.modelDescriptionPlaceholder}
                      className="w-full bg-transparent border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring text-start"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={editingOllamaModel.endpoint}
                      onChange={(e) =>
                        setEditingOllamaModel({ ...editingOllamaModel, endpoint: e.target.value })
                      }
                      placeholder={
                        isLocal
                          ? t.settingsModal.ollamaLocalEndpointPlaceholder
                          : t.settingsModal.customEndpointPlaceholder
                      }
                      className="w-full bg-transparent border border-border rounded-lg px-2.5 py-1.5 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      dir="ltr"
                      value={editingOllamaModel.contextWindow}
                      onChange={(e) =>
                        setEditingOllamaModel({ ...editingOllamaModel, contextWindow: e.target.value })
                      }
                      placeholder={t.settingsModal.contextWindowLabel}
                      className="w-full bg-transparent border border-border rounded-lg px-2.5 py-1.5 text-xs font-mono text-foreground focus:outline-none focus:border-ring"
                    />
                    <input
                      type="number"
                      min={1}
                      dir="ltr"
                      value={editingOllamaModel.maxOutputTokens}
                      onChange={(e) =>
                        setEditingOllamaModel({ ...editingOllamaModel, maxOutputTokens: e.target.value })
                      }
                      placeholder={t.settingsModal.maxOutputTokensLabel}
                      className="w-full bg-transparent border border-border rounded-lg px-2.5 py-1.5 text-xs font-mono text-foreground focus:outline-none focus:border-ring"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setEditingOllamaModel(null)}
                      className={`px-3 py-1 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground ${tactileBtn}`}
                    >
                      {t.common.cancel}
                    </button>
                    <button
                      type="button"
                      onClick={() => saveOllamaModelEdits(mode)}
                      className={`px-3 py-1 rounded-lg bg-white text-black hover:bg-white/90 text-xs font-semibold ${tactileBtn}`}
                    >
                      {t.settingsModal.saveModelBtn}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const renderOllamaAddModelForm = (mode: OllamaMode) => {
    const isLocal = mode === 'local';
    return (
      <div className="border border-border rounded-xl p-3.5 sm:p-4 bg-transparent space-y-3.5">
        <div className="flex items-center gap-2">
          {isLocal ? (
            <Server size={15} className="text-muted-foreground" />
          ) : (
            <Cpu size={15} className="text-muted-foreground" />
          )}
          <h4 className="text-xs font-semibold text-foreground tracking-wide">
            {t.settingsModal.addCustomModelHeading}
          </h4>
        </div>

        <form onSubmit={(e) => handleAddOllamaModel(e, mode)} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-muted-foreground mb-1 text-start">
                {t.settingsModal.modelIdLabel}
              </label>
              <input
                type="text"
                dir={modelIdInput ? 'ltr' : dir}
                value={modelIdInput}
                onChange={(e) => setModelIdInput(e.target.value)}
                placeholder={
                  isLocal ? t.settingsModal.modelIdLocalPlaceholder : t.settingsModal.modelIdPlaceholder
                }
                className="w-full bg-transparent border border-border rounded-lg px-3.5 py-2 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring transition-all font-mono text-start"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-muted-foreground mb-1 text-start">
                {t.settingsModal.displayNameLabel}
              </label>
              <input
                type="text"
                dir={getSmartInputDir(modelNameInput, dir)}
                value={modelNameInput}
                onChange={(e) => setModelNameInput(e.target.value)}
                placeholder={
                  isLocal
                    ? t.settingsModal.displayNameLocalPlaceholder
                    : t.settingsModal.displayNamePlaceholder
                }
                className="w-full bg-transparent border border-border rounded-lg px-3.5 py-2 text-xs text-foreground text-start placeholder:text-start placeholder-muted-foreground focus:outline-none focus:border-ring transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-muted-foreground mb-1 text-start">
              {t.settingsModal.customEndpointLabel}
            </label>
            <input
              type="text"
              dir={modelEndpointInput ? 'ltr' : dir}
              value={modelEndpointInput}
              onChange={(e) => setModelEndpointInput(e.target.value)}
              placeholder={
                isLocal
                  ? t.settingsModal.customEndpointLocalPlaceholder
                  : t.settingsModal.customEndpointPlaceholder
              }
              className="w-full bg-transparent border border-border rounded-lg px-3.5 py-2 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring transition-all font-mono text-start"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowOllamaAdvAdd(!showOllamaAdvAdd)}
            className={`inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground px-2 py-1 rounded-lg hover:bg-white/5 ${tactileBtn}`}
          >
            {showOllamaAdvAdd ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            <span>{t.settingsModal.advancedMetadataToggle}</span>
          </button>

          {showOllamaAdvAdd && (
            <div className="pt-2 border-t border-border/60 space-y-2.5 animate-fade-in">
              <input
                type="text"
                dir={getSmartInputDir(modelDescInput, dir)}
                value={modelDescInput}
                onChange={(e) => setModelDescInput(e.target.value)}
                placeholder={t.settingsModal.modelDescriptionPlaceholder}
                className="w-full bg-transparent border border-border rounded-lg px-3 py-1.5 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring text-start"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="number"
                  min={1}
                  dir="ltr"
                  value={modelContextInput}
                  onChange={(e) => setModelContextInput(e.target.value)}
                  placeholder={t.settingsModal.contextWindowLabel}
                  className="w-full bg-transparent border border-border rounded-lg px-3 py-1.5 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring"
                />
                <input
                  type="number"
                  min={1}
                  dir="ltr"
                  value={modelMaxOutInput}
                  onChange={(e) => setModelMaxOutInput(e.target.value)}
                  placeholder={t.settingsModal.maxOutputTokensLabel}
                  className="w-full bg-transparent border border-border rounded-lg px-3 py-1.5 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring"
                />
              </div>
            </div>
          )}

          {modelFormError && (
            <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg text-start">
              {modelFormError}
            </div>
          )}

          <div className="flex items-center justify-end pt-1">
            <button
              type="submit"
              disabled={!modelIdInput.trim()}
              className={`inline-flex items-center gap-1.5 px-4 py-2 bg-white text-black hover:bg-white/90 text-xs font-semibold rounded-xl shadow-sm disabled:opacity-40 ${tactileBtn}`}
            >
              <Plus size={13} />
              <span>{t.settingsModal.addToModelList}</span>
            </button>
          </div>
        </form>
      </div>
    );
  };

  const renderCustomProviderFormFields = (isCreateMode: boolean) => {
    const activeProto =
      supportedProtocols.find((p) => p.protocol === customDraft.format) || FALLBACK_PROTOCOLS[0];
    const allowedEndpoints = new Set(activeProto.supportedEndpointFields);

    return (
      <div className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-muted-foreground mb-1 text-start">
              {t.settingsModal.providerNameLabel}
            </label>
            <input
              type="text"
              dir={getSmartInputDir(customDraft.name, dir)}
              value={customDraft.name}
              onChange={(e) => setCustomDraft({ ...customDraft, name: e.target.value })}
              placeholder={t.settingsModal.providerNamePlaceholder}
              className="w-full bg-transparent border border-border rounded-lg px-3 py-2 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring text-start"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-muted-foreground mb-1 text-start">
              {t.settingsModal.providerIdLabel}
            </label>
            <input
              type="text"
              dir="ltr"
              value={customDraft.id}
              readOnly={!isCreateMode}
              onChange={(e) => setCustomDraft({ ...customDraft, id: e.target.value })}
              placeholder={t.settingsModal.providerIdPlaceholder}
              className={`w-full bg-transparent border border-border rounded-lg px-3 py-2 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring text-left ${
                !isCreateMode ? 'opacity-70 cursor-default' : ''
              }`}
            />
            <p className="text-[10px] text-muted-foreground mt-1 text-start">
              {t.settingsModal.providerIdImmutableHint}
            </p>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-muted-foreground mb-1 text-start">
            {t.settingsModal.providerDescLabel}
          </label>
          <input
            type="text"
            dir={getSmartInputDir(customDraft.description, dir)}
            value={customDraft.description}
            onChange={(e) => setCustomDraft({ ...customDraft, description: e.target.value })}
            placeholder={t.settingsModal.providerDescPlaceholder}
            className="w-full bg-transparent border border-border rounded-lg px-3 py-2 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring text-start"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-muted-foreground mb-1 text-start">
            {t.settingsModal.protocolTypeLabel}
          </label>
          <div className="flex flex-wrap gap-1.5">
            {supportedProtocols.map((fmt) => (
              <button
                key={fmt.protocol}
                type="button"
                onClick={() => {
                  const nextAuth: AuthMethod =
                    isCreateMode &&
                    (customDraft.authMethod === 'bearer' || customDraft.authMethod === 'x-api-key')
                      ? fmt.defaultAuthMethod
                      : customDraft.authMethod;
                  setCustomDraft({ ...customDraft, format: fmt.protocol, authMethod: nextAuth });
                }}
                className={`px-3 py-1.5 rounded-lg border text-xs ${tactileBtn} ${
                  customDraft.format === fmt.protocol
                    ? 'border-white/40 bg-white/[0.08] text-foreground font-semibold'
                    : 'border-border bg-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                {fmt.protocol === 'openai'
                  ? t.settingsModal.protocolOpenAI
                  : fmt.protocol === 'anthropic'
                  ? t.settingsModal.protocolAnthropic
                  : t.settingsModal.protocolOllama}
              </button>
            ))}
          </div>
          <p className="text-[10px] text-muted-foreground mt-1 text-start">{activeProto.description}</p>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-muted-foreground mb-1 text-start">
            {t.settingsModal.providerEndpointLabel}
          </label>
          <input
            type="text"
            dir="ltr"
            value={customDraft.baseUrl}
            onChange={(e) => setCustomDraft({ ...customDraft, baseUrl: e.target.value })}
            placeholder={
              customDraft.format === 'anthropic'
                ? 'https://api.anthropic.com'
                : customDraft.format === 'ollama'
                ? 'https://ollama-gateway.example.com'
                : t.settingsModal.providerEndpointPlaceholder
            }
            className="w-full bg-transparent border border-border rounded-lg px-3 py-2 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring text-left"
          />
        </div>

        {/* Auth Section */}
        <div className="p-3 rounded-xl border border-border/80 bg-white/[0.015] space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-semibold text-foreground">
              {t.settingsModal.authSectionTitle}
            </span>
            {!isCreateMode && activeCustomProvider?.key && (
              <span className="text-[11px] font-mono text-emerald-400">
                {t.settingsModal.activePrefix}{' '}
                <span dir="ltr" className="[unicode-bidi:isolate]">{activeCustomProvider.key}</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'bearer', label: t.settingsModal.authMethodBearer },
                { id: 'x-api-key', label: t.settingsModal.authMethodXApiKey },
                { id: 'custom_header', label: t.settingsModal.authMethodCustomHeader },
                { id: 'none', label: t.settingsModal.authMethodNone },
              ] as const
            ).map((am) => (
              <button
                key={am.id}
                type="button"
                onClick={() =>
                  setCustomDraft({
                    ...customDraft,
                    authMethod: am.id,
                    requiresKey: am.id !== 'none',
                  })
                }
                className={`px-2.5 py-1 rounded-lg border text-[11px] ${tactileBtn} ${
                  customDraft.authMethod === am.id
                    ? 'border-white/40 bg-white/[0.08] text-foreground font-semibold'
                    : 'border-border bg-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                {am.label}
              </button>
            ))}
          </div>

          {customDraft.authMethod === 'custom_header' && (
            <div>
              <label className="block text-[10px] text-muted-foreground mb-1 text-start">
                {t.settingsModal.customAuthHeaderLabel}
              </label>
              <input
                type="text"
                dir="ltr"
                value={customDraft.authHeaderName}
                onChange={(e) => setCustomDraft({ ...customDraft, authHeaderName: e.target.value })}
                placeholder="X-Gateway-Key"
                className="w-full bg-transparent border border-border rounded-lg px-3 py-1.5 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring"
              />
            </div>
          )}

          {customDraft.authMethod !== 'none' && (
            <>
              <div>
                <label className="block text-[10px] text-muted-foreground mb-1 text-start">
                  {isCreateMode
                    ? t.settingsModal.optionalApiKeyLabel
                    : t.settingsModal.updateApiKeyTitle}
                </label>
                <div dir="ltr" className="relative">
                  <input
                    type={showCustomKeyInput ? 'text' : 'password'}
                    value={customDraft.apiKey}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomDraft({
                        ...customDraft,
                        apiKey: val,
                        ...(isCreateMode && val.trim().length > 0 ? { requiresKey: true } : {}),
                      });
                    }}
                    placeholder={
                      !isCreateMode && activeCustomProvider?.key
                        ? t.settingsModal.apiKeyPlaceholderUpdate
                        : 'sk-...'
                    }
                    className="w-full bg-transparent border border-border rounded-lg pl-3 pr-9 py-1.5 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCustomKeyInput(!showCustomKeyInput)}
                    className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-muted-foreground hover:text-foreground hover:bg-white/10 ${tactileBtn}`}
                  >
                    {showCustomKeyInput ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={customDraft.requiresKey}
                  onChange={(e) => setCustomDraft({ ...customDraft, requiresKey: e.target.checked })}
                  className="rounded border-border bg-transparent"
                />
                <span>{t.settingsModal.requiresKeyToggle}</span>
              </label>
            </>
          )}
        </div>

        {/* Initial model inputs ONLY on create */}
        {isCreateMode && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-muted-foreground mb-1 text-start">
                {t.settingsModal.initialModelLabel}
              </label>
              <input
                type="text"
                dir={customDraft.initialModelId ? 'ltr' : dir}
                value={customDraft.initialModelId}
                onChange={(e) => setCustomDraft({ ...customDraft, initialModelId: e.target.value })}
                placeholder={t.settingsModal.initialModelPlaceholder}
                className="w-full bg-transparent border border-border rounded-lg px-3 py-2 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring text-start"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-muted-foreground mb-1 text-start">
                {t.settingsModal.displayNameLabel}
              </label>
              <input
                type="text"
                dir={getSmartInputDir(customDraft.initialModelDisplayName, dir)}
                value={customDraft.initialModelDisplayName}
                onChange={(e) =>
                  setCustomDraft({ ...customDraft, initialModelDisplayName: e.target.value })
                }
                placeholder={t.settingsModal.displayNamePlaceholder}
                className="w-full bg-transparent border border-border rounded-lg px-3 py-2 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring text-start"
              />
            </div>
          </div>
        )}

        {/* Collapsible Advanced Settings */}
        <div className="border border-border/70 rounded-xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowCustomAdvanced(!showCustomAdvanced)}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-foreground hover:bg-white/[0.03] ${tactileBtn}`}
          >
            <span>{t.settingsModal.advancedSettingsTitle}</span>
            {showCustomAdvanced ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>

          {showCustomAdvanced && (
            <div className="px-3.5 pb-3.5 pt-2 border-t border-border/60 space-y-3.5 animate-fade-in">
              {/* Supports Discovery */}
              <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={customDraft.supportsDiscovery}
                  onChange={(e) =>
                    setCustomDraft({ ...customDraft, supportsDiscovery: e.target.checked })
                  }
                  className="rounded border-border bg-transparent"
                />
                <span>{t.settingsModal.supportsDiscoveryLabel}</span>
              </label>

              {/* Timeout & URLs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] text-muted-foreground mb-1 text-start">
                    {t.settingsModal.timeoutLabel}
                  </label>
                  <input
                    type="number"
                    min={1000}
                    dir="ltr"
                    value={customDraft.timeoutMs}
                    onChange={(e) => setCustomDraft({ ...customDraft, timeoutMs: e.target.value })}
                    placeholder={t.settingsModal.timeoutPlaceholder}
                    className="w-full bg-transparent border border-border rounded-lg px-2.5 py-1.5 text-xs font-mono text-foreground focus:outline-none focus:border-ring"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-muted-foreground mb-1 text-start">
                    {t.settingsModal.optionalDocsUrlLabel}
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={customDraft.docsUrl}
                    onChange={(e) => setCustomDraft({ ...customDraft, docsUrl: e.target.value })}
                    placeholder="https://..."
                    className="w-full bg-transparent border border-border rounded-lg px-2.5 py-1.5 text-xs font-mono text-foreground focus:outline-none focus:border-ring"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-muted-foreground mb-1 text-start">
                    {t.settingsModal.optionalSignupUrlLabel}
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={customDraft.signupUrl}
                    onChange={(e) => setCustomDraft({ ...customDraft, signupUrl: e.target.value })}
                    placeholder="https://..."
                    className="w-full bg-transparent border border-border rounded-lg px-2.5 py-1.5 text-xs font-mono text-foreground focus:outline-none focus:border-ring"
                  />
                </div>
              </div>

              {/* Protocol Endpoint Overrides */}
              <div className="space-y-2">
                <div className="text-[11px] font-medium text-muted-foreground text-start">
                  {t.settingsModal.endpointOverridesTitle}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {allowedEndpoints.has('modelsPath') && (
                    <div>
                      <label className="block text-[10px] text-muted-foreground mb-1 text-start">
                        {t.settingsModal.modelsPathLabel}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={customDraft.endpoints.modelsPath || ''}
                        onChange={(e) =>
                          setCustomDraft({
                            ...customDraft,
                            endpoints: { ...customDraft.endpoints, modelsPath: e.target.value },
                          })
                        }
                        placeholder={activeProto.defaultEndpoints?.modelsPath || '/models'}
                        className="w-full bg-transparent border border-border rounded-lg px-2.5 py-1.5 text-xs font-mono text-foreground focus:outline-none focus:border-ring"
                      />
                    </div>
                  )}
                  {allowedEndpoints.has('chatPath') && (
                    <div>
                      <label className="block text-[10px] text-muted-foreground mb-1 text-start">
                        {t.settingsModal.chatPathLabel}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={customDraft.endpoints.chatPath || ''}
                        onChange={(e) =>
                          setCustomDraft({
                            ...customDraft,
                            endpoints: { ...customDraft.endpoints, chatPath: e.target.value },
                          })
                        }
                        placeholder={activeProto.defaultEndpoints?.chatPath || '/chat/completions'}
                        className="w-full bg-transparent border border-border rounded-lg px-2.5 py-1.5 text-xs font-mono text-foreground focus:outline-none focus:border-ring"
                      />
                    </div>
                  )}
                  {allowedEndpoints.has('responsesPath') && (
                    <div>
                      <label className="block text-[10px] text-muted-foreground mb-1 text-start">
                        {t.settingsModal.responsesPathLabel}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={customDraft.endpoints.responsesPath || ''}
                        onChange={(e) =>
                          setCustomDraft({
                            ...customDraft,
                            endpoints: { ...customDraft.endpoints, responsesPath: e.target.value },
                          })
                        }
                        placeholder="/responses"
                        className="w-full bg-transparent border border-border rounded-lg px-2.5 py-1.5 text-xs font-mono text-foreground focus:outline-none focus:border-ring"
                      />
                    </div>
                  )}
                  {allowedEndpoints.has('messagesPath') && (
                    <div>
                      <label className="block text-[10px] text-muted-foreground mb-1 text-start">
                        {t.settingsModal.messagesPathLabel}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={customDraft.endpoints.messagesPath || ''}
                        onChange={(e) =>
                          setCustomDraft({
                            ...customDraft,
                            endpoints: { ...customDraft.endpoints, messagesPath: e.target.value },
                          })
                        }
                        placeholder="/v1/messages"
                        className="w-full bg-transparent border border-border rounded-lg px-2.5 py-1.5 text-xs font-mono text-foreground focus:outline-none focus:border-ring"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Custom Headers */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {t.settingsModal.customHeadersTitle}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCustomDraft({
                        ...customDraft,
                        customHeaders: [
                          ...customDraft.customHeaders,
                          { id: `hdr-${Date.now()}-${Math.random()}`, key: '', value: '' },
                        ],
                      })
                    }
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-border bg-white/5 hover:bg-white/10 text-[11px] text-foreground ${tactileBtn}`}
                  >
                    <Plus size={11} />
                    <span>{t.settingsModal.addHeaderBtn}</span>
                  </button>
                </div>

                {customDraft.customHeaders.map((row, idx) => (
                  <div key={row.id} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      dir="ltr"
                      value={row.key}
                      onChange={(e) => {
                        const next = [...customDraft.customHeaders];
                        next[idx] = { ...row, key: e.target.value };
                        setCustomDraft({ ...customDraft, customHeaders: next });
                      }}
                      placeholder={t.settingsModal.headerNamePlaceholder}
                      className="flex-1 bg-transparent border border-border rounded-lg px-2.5 py-1 text-xs font-mono text-foreground focus:outline-none focus:border-ring"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={row.value}
                      onChange={(e) => {
                        const next = [...customDraft.customHeaders];
                        next[idx] = { ...row, value: e.target.value };
                        setCustomDraft({ ...customDraft, customHeaders: next });
                      }}
                      placeholder={t.settingsModal.headerValuePlaceholder}
                      className="flex-1 bg-transparent border border-border rounded-lg px-2.5 py-1 text-xs font-mono text-foreground focus:outline-none focus:border-ring"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = customDraft.customHeaders.filter((_, i) => i !== idx);
                        setCustomDraft({ ...customDraft, customHeaders: next });
                      }}
                      className={`p-1.5 rounded-lg text-muted-foreground hover:text-rose-400 hover:bg-white/10 ${tactileBtn}`}
                      aria-label={t.common.delete}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}

                <p className="text-[10px] text-muted-foreground text-start">
                  {t.settingsModal.secretHeaderMaskedHint}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-md p-2.5 sm:p-4 animate-fade-in"
      onClick={() => runWithUnsavedGuard(onClose)}
    >
      <div
        className="bg-card text-card-foreground border border-border w-full max-w-2xl max-h-[90vh] sm:max-h-[88vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-fade-in-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-border gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <KeyRound size={18} className="text-muted-foreground shrink-0" />
            <div className="min-w-0 text-start">
              <h3 className="font-semibold text-sm sm:text-base text-foreground leading-tight truncate">
                {t.settingsModal.title}
              </h3>
              <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5 truncate">
                {t.settingsModal.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => runWithUnsavedGuard(onClose)}
            aria-label={t.common.close}
            className={`text-muted-foreground hover:text-foreground p-1.5 rounded-lg hover:bg-white/10 shrink-0 ${tactileBtn}`}
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation Tabs Bar */}
        <div className="flex items-center gap-1 px-4 sm:px-6 border-b border-border bg-background/40 overflow-x-auto scrollbar-hide shrink-0">
          <button
            type="button"
            onClick={() => runWithUnsavedGuard(() => setActiveTab('ollama'))}
            className={`px-3 sm:px-3.5 py-2.5 text-xs sm:text-sm font-medium border-b-2 transition-all duration-150 active:bg-white/15 active:text-white active:scale-[0.98] touch-manipulation select-none flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'ollama'
                ? 'border-foreground text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <ProviderBrandIcon provider="ollama" size={15} />
            <span>{t.settingsModal.tabOllama}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              runWithUnsavedGuard(() => {
                setActiveTab('official');
                if (officialProviders.length === 0) void loadProviders();
              })
            }
            className={`px-3 sm:px-3.5 py-2.5 text-xs sm:text-sm font-medium border-b-2 transition-all duration-150 active:bg-white/15 active:text-white active:scale-[0.98] touch-manipulation select-none flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'official'
                ? 'border-foreground text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <ShieldCheck size={14} />
            <span>{t.settingsModal.tabOfficial}</span>
            <span className="text-[10px] font-mono text-muted-foreground/80 px-1.5 py-0.2 rounded border border-border/70">
              {officialProviders.length || 6}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              runWithUnsavedGuard(() => {
                setActiveTab('custom');
                if (customProviders.length === 0) void loadProviders();
              })
            }
            className={`px-3 sm:px-3.5 py-2.5 text-xs sm:text-sm font-medium border-b-2 transition-all duration-150 active:bg-white/15 active:text-white active:scale-[0.98] touch-manipulation select-none flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'custom'
                ? 'border-foreground text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <Plug size={14} />
            <span>{t.settingsModal.tabCustom}</span>
            {customProviders.length > 0 && (
              <span className="text-[10px] font-mono text-muted-foreground/80 px-1.5 py-0.2 rounded border border-border/70">
                {customProviders.length}
              </span>
            )}
          </button>
        </div>

        {/* Inline Unsaved Changes Guard Banner */}
        {pendingNavAction && (
          <div className="px-4 sm:px-6 py-2.5 border-b border-amber-500/40 bg-amber-500/10 flex items-center justify-between gap-2 flex-wrap shrink-0 animate-fade-in">
            <div className="flex items-center gap-2 text-xs text-amber-200 text-start">
              <AlertCircle size={14} className="shrink-0 text-amber-400" />
              <span>{t.settingsModal.unsavedChangesConfirm}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPendingNavAction(null)}
                className={`px-2.5 py-1 rounded-lg border border-border text-xs text-foreground hover:bg-white/10 ${tactileBtn}`}
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = pendingNavAction;
                  setPendingNavAction(null);
                  setEditingOllamaModel(null);
                  setEditingProviderModel(null);
                  setCustomInitialDraftJson(JSON.stringify(customDraft));
                  fn();
                }}
                className={`px-2.5 py-1 rounded-lg bg-amber-400 text-black text-xs font-semibold hover:bg-amber-300 ${tactileBtn}`}
              >
                {isRtl ? 'تجاهل ومتابعة' : 'Discard & Leave'}
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain lorph-scroll-area px-4 sm:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5 custom-scrollbar">
          {/* ============================================================== */}
          {/* TAB 1: OLLAMA (CLOUD / LOCAL SWITCHER)                          */}
          {/* ============================================================== */}
          {activeTab === 'ollama' && (
            <div className="space-y-4 sm:space-y-5 animate-fade-in">
              {/* Cloud / Local Segmented Switcher */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      setOllamaMode('cloud');
                      resetOllamaAddForm();
                      setEditingOllamaModel(null);
                    }}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-transparent border text-xs ${tactileBtn} whitespace-nowrap ${
                      ollamaMode === 'cloud'
                        ? 'border-white/40 text-foreground font-semibold bg-white/[0.04] shadow-sm'
                        : 'border-border text-muted-foreground hover:text-foreground hover:border-white/25 font-medium'
                    }`}
                  >
                    <ProviderBrandIcon provider="ollama_cloud" size={15} />
                    <span>{t.settingsModal.ollamaCloudTab}</span>
                    <Cloud size={11} className="text-muted-foreground shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOllamaMode('local');
                      resetOllamaAddForm();
                      setEditingOllamaModel(null);
                    }}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-transparent border text-xs ${tactileBtn} whitespace-nowrap ${
                      ollamaMode === 'local'
                        ? 'border-white/40 text-foreground font-semibold bg-white/[0.04] shadow-sm'
                        : 'border-border text-muted-foreground hover:text-foreground hover:border-white/25 font-medium'
                    }`}
                  >
                    <ProviderBrandIcon provider="ollama_local" size={15} />
                    <span>{t.settingsModal.ollamaLocalTab}</span>
                    <Laptop size={11} className="text-muted-foreground shrink-0" />
                  </button>
                </div>

                <span className="text-[11px] text-muted-foreground text-start">
                  {ollamaMode === 'cloud'
                    ? t.settingsModal.ollamaCloudSubtitle
                    : t.settingsModal.ollamaLocalSubtitle}
                </span>
              </div>

              {ollamaMode === 'cloud' ? (
                <div key="ollama-cloud-panel" className="space-y-4 sm:space-y-5 animate-fade-in">
                  {/* Cloud Credentials + Live Fetch */}
                  <div className="border border-border rounded-xl p-3.5 sm:p-4 bg-transparent space-y-3.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <ProviderBrandIcon provider="ollama_cloud" size={16} />
                        <Cloud size={12} className="text-muted-foreground shrink-0" />
                        <h4 className="text-xs font-semibold text-foreground tracking-wide">
                          {t.settingsModal.credentialsHeading}
                        </h4>
                      </div>
                      {serverStatus.hasOllamaKey ? (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-border bg-transparent text-[11px] font-medium text-emerald-400">
                          <ShieldCheck size={13} />
                          <span>
                            {t.settingsModal.activePrefix}{' '}
                            <span dir="ltr" className="font-mono [unicode-bidi:isolate]">
                              {serverStatus.keyPreview}
                            </span>
                          </span>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-border bg-transparent text-[11px] font-medium text-amber-400">
                          <AlertCircle size={13} />
                          <span>{t.settingsModal.noKeySet}</span>
                        </div>
                      )}
                    </div>

                    <form onSubmit={handleSaveCloudCredentials} className="space-y-3">
                      <div>
                        <label className="block text-[11px] font-medium text-muted-foreground mb-1 text-start">
                          {t.settingsModal.apiKeyLabel}
                        </label>
                        <div dir="ltr" className="relative">
                          <input
                            type={showKey ? 'text' : 'password'}
                            dir={apiKeyInput ? 'ltr' : dir}
                            value={apiKeyInput}
                            onChange={(e) => setApiKeyInput(e.target.value)}
                            placeholder={
                              serverStatus.hasOllamaKey
                                ? t.settingsModal.apiKeyPlaceholderUpdate
                                : t.settingsModal.apiKeyPlaceholderNew
                            }
                            className="w-full bg-transparent border border-border rounded-lg pl-3.5 pr-10 py-2 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring transition-all font-mono text-start"
                          />
                          <button
                            type="button"
                            onClick={() => setShowKey(!showKey)}
                            className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-white/10 ${tactileBtn}`}
                          >
                            {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-muted-foreground mb-1 text-start">
                          {t.settingsModal.endpointLabel}
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={endpointInput}
                          onChange={(e) => setEndpointInput(e.target.value)}
                          placeholder="https://ollama.com/api/chat"
                          className="w-full bg-transparent border border-border rounded-lg px-3.5 py-2 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring transition-all font-mono text-left"
                        />
                      </div>

                      {saveError && (
                        <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg text-start">
                          {saveError}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={handleFetchOllamaCloudLiveModels}
                            disabled={isFetchingOllamaLive}
                            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-white/5 hover:bg-white/10 text-xs font-medium text-foreground disabled:opacity-50 ${tactileBtn}`}
                          >
                            <DownloadCloud size={13} className={isFetchingOllamaLive ? 'animate-bounce' : ''} />
                            <span>
                              {isFetchingOllamaLive
                                ? t.settingsModal.fetchingLiveModels
                                : t.settingsModal.fetchLiveModels}
                            </span>
                          </button>

                          {serverStatus.hasOllamaKey && (
                            <button
                              type="button"
                              onClick={handleClearCloudKey}
                              disabled={isSaving}
                              className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-border bg-transparent hover:bg-rose-500/10 hover:text-rose-300 text-xs font-medium text-muted-foreground disabled:opacity-40 ${tactileBtn}`}
                            >
                              <Trash2 size={12} />
                              <span>{t.settingsModal.clearKey}</span>
                            </button>
                          )}
                        </div>

                        <button
                          type="submit"
                          disabled={
                            isSaving || (!apiKeyInput.trim() && endpointInput.trim() === serverStatus.ollamaEndpoint)
                          }
                          className={`inline-flex items-center gap-1.5 px-4 py-2 bg-white text-black hover:bg-white/90 text-xs font-semibold rounded-xl shadow-sm disabled:opacity-40 ${tactileBtn}`}
                        >
                          {saveSuccess ? (
                            <>
                              <Check size={13} className="text-emerald-600" />
                              <span>{t.settingsModal.savedSecurely}</span>
                            </>
                          ) : (
                            <span>{t.settingsModal.saveCredentials}</span>
                          )}
                        </button>
                      </div>
                    </form>

                    {ollamaLiveStatus && (
                      <div
                        className={`text-xs px-3 py-2 rounded-lg border flex items-center gap-2 text-start ${
                          ollamaLiveStatus.ok
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                        }`}
                      >
                        {ollamaLiveStatus.ok ? (
                          <CheckCircle2 size={13} className="shrink-0" />
                        ) : (
                          <XCircle size={13} className="shrink-0" />
                        )}
                        <span dir="auto">{ollamaLiveStatus.message}</span>
                      </div>
                    )}

                    {ollamaLiveModels.length > 0 && (
                      <div className="pt-2 border-t border-border/70 space-y-2">
                        <div className="text-[11px] font-medium text-muted-foreground">
                          {t.settingsModal.liveModelsHeading(ollamaLiveModels.length)}
                        </div>
                        <div className="max-h-44 overflow-y-auto custom-scrollbar flex flex-wrap gap-1.5">
                          {ollamaLiveModels.map((lm) => {
                            const isAdded = customModels.some(
                              (m) =>
                                (m.modelId || m.id).replace(/^ollama_(?:local|cloud)::/i, '') === lm.id &&
                                m.providerType !== 'ollama_local'
                            );
                            return (
                              <button
                                key={lm.id}
                                type="button"
                                onClick={() => handleToggleDiscoveredOllamaModel(lm, 'cloud')}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono ${tactileBtn} ${
                                  isAdded
                                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                                    : 'border-border bg-white/[0.03] hover:bg-white/10 text-foreground/90'
                                }`}
                              >
                                {isAdded ? <Check size={11} /> : <Plus size={11} />}
                                <span dir="ltr" className="[unicode-bidi:isolate]">{lm.name}</span>
                                {lm.parameterSize && (
                                  <span className="text-[10px] opacity-70">{lm.parameterSize}</span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {renderOllamaAddModelForm('cloud')}

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {t.settingsModal.configuredCustomModels(cloudCustomModels.length)}
                      </h4>
                      <span className="text-[11px] text-muted-foreground">
                        {t.settingsModal.appearsInDropdown}
                      </span>
                    </div>
                    {renderOllamaConfiguredModelsList(cloudCustomModels, 'cloud')}
                  </div>
                </div>
              ) : (
                <div key="ollama-local-panel" className="space-y-4 sm:space-y-5 animate-fade-in">
                  {/* Local Endpoint + Real /api/tags Discovery (STRICTLY NO API KEY FIELD) */}
                  <div className="border border-border rounded-xl p-3.5 sm:p-4 bg-transparent space-y-3.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <ProviderBrandIcon provider="ollama_local" size={16} />
                        <Laptop size={12} className="text-muted-foreground shrink-0" />
                        <h4 className="text-xs font-semibold text-foreground tracking-wide">
                          {t.settingsModal.ollamaLocalTab}
                        </h4>
                      </div>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-border text-[11px] font-medium text-muted-foreground">
                        {t.settingsModal.ollamaLocalBadge}
                      </span>
                    </div>

                    <form onSubmit={handleSaveLocalEndpoint} className="space-y-3">
                      <div>
                        <label className="block text-[11px] font-medium text-muted-foreground mb-1 text-start">
                          {t.settingsModal.ollamaLocalEndpointLabel}
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={localEndpointInput}
                          onChange={(e) => setLocalEndpointInput(e.target.value)}
                          placeholder={t.settingsModal.ollamaLocalEndpointPlaceholder}
                          className="w-full bg-transparent border border-border rounded-lg px-3.5 py-2 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring transition-all font-mono text-left"
                        />
                        <p className="text-[11px] text-muted-foreground mt-1.5 text-start">
                          {t.settingsModal.ollamaLocalNote}
                        </p>
                      </div>

                      {saveLocalError && (
                        <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg text-start">
                          {saveLocalError}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleFetchOllamaLocalLiveModels}
                          disabled={isFetchingLocalModels}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-white/5 hover:bg-white/10 text-xs font-medium text-foreground disabled:opacity-50 ${tactileBtn}`}
                        >
                          <Search size={13} className={isFetchingLocalModels ? 'animate-pulse' : ''} />
                          <span>
                            {isFetchingLocalModels
                              ? t.settingsModal.discoveringLocalModelsBtn
                              : t.settingsModal.discoverLocalModelsBtn}
                          </span>
                        </button>

                        <button
                          type="submit"
                          disabled={isSavingLocal || localEndpointInput.trim() === serverStatus.ollamaLocalEndpoint}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 bg-white text-black hover:bg-white/90 text-xs font-semibold rounded-xl shadow-sm disabled:opacity-40 ${tactileBtn}`}
                        >
                          {saveLocalSuccess ? (
                            <>
                              <Check size={13} className="text-emerald-600" />
                              <span>{t.settingsModal.savedSecurely}</span>
                            </>
                          ) : (
                            <span>{t.settingsModal.saveLocalEndpoint}</span>
                          )}
                        </button>
                      </div>
                    </form>

                    {ollamaLocalLiveStatus && (
                      <div
                        className={`text-xs px-3 py-2 rounded-lg border flex items-center gap-2 text-start ${
                          ollamaLocalLiveStatus.ok
                            ? ollamaLocalLiveStatus.empty
                              ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                        }`}
                      >
                        {ollamaLocalLiveStatus.ok ? (
                          ollamaLocalLiveStatus.empty ? (
                            <AlertCircle size={13} className="shrink-0" />
                          ) : (
                            <CheckCircle2 size={13} className="shrink-0" />
                          )
                        ) : (
                          <XCircle size={13} className="shrink-0" />
                        )}
                        <span dir="auto">{ollamaLocalLiveStatus.message}</span>
                      </div>
                    )}

                    {ollamaLocalLiveModels.length > 0 && (
                      <div className="pt-2 border-t border-border/70 space-y-2">
                        <div className="text-[11px] font-medium text-muted-foreground">
                          {t.settingsModal.liveModelsHeading(ollamaLocalLiveModels.length)}
                        </div>
                        <div className="max-h-48 overflow-y-auto custom-scrollbar flex flex-wrap gap-1.5">
                          {ollamaLocalLiveModels.map((lm) => {
                            const isAdded = customModels.some(
                              (m) =>
                                (m.modelId || m.id).replace(/^ollama_(?:local|cloud)::/i, '') === lm.id &&
                                m.providerType === 'ollama_local'
                            );
                            const sizeTag = formatBytesCompact(lm.sizeBytes);
                            return (
                              <button
                                key={lm.id}
                                type="button"
                                onClick={() => handleToggleDiscoveredOllamaModel(lm, 'local')}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono ${tactileBtn} ${
                                  isAdded
                                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                                    : 'border-border bg-white/[0.03] hover:bg-white/10 text-foreground/90'
                                }`}
                              >
                                {isAdded ? <Check size={11} /> : <Plus size={11} />}
                                <span dir="ltr" className="[unicode-bidi:isolate]">{lm.name}</span>
                                {(lm.parameterSize || sizeTag) && (
                                  <span className="text-[10px] opacity-70">
                                    {[lm.parameterSize, lm.quantization, sizeTag].filter(Boolean).join(' · ')}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {renderOllamaAddModelForm('local')}

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {t.settingsModal.configuredLocalModels(localCustomModels.length)}
                      </h4>
                      <span className="text-[11px] text-muted-foreground">
                        {t.settingsModal.appearsInDropdown}
                      </span>
                    </div>
                    {renderOllamaConfiguredModelsList(localCustomModels, 'local')}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: OFFICIAL DEFAULT PROVIDERS (6 BUILT-IN PROVIDERS)       */}
          {/* ============================================================== */}
          {activeTab === 'official' && (
            <div className="space-y-4 animate-fade-in">
              {selectedOfficialProvider ? (
                <div key={selectedOfficialProvider.id} className="space-y-4 animate-fade-in">
                  {/* Detail Header Bar */}
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-border/70">
                    <button
                      type="button"
                      onClick={() => runWithUnsavedGuard(() => setSelectedOfficialId(null))}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-transparent hover:bg-white/10 text-xs font-medium text-muted-foreground hover:text-foreground ${tactileBtn}`}
                    >
                      {isRtl ? <ArrowRight size={13} /> : <ArrowLeft size={13} />}
                      <span>{t.settingsModal.tabOfficial}</span>
                    </button>

                    <div className="flex items-center gap-2">
                      {renderStatusDot(selectedOfficialProvider)}
                      <div className="w-7 h-7 rounded-lg border border-border/80 bg-white/[0.03] flex items-center justify-center shrink-0">
                        <ProviderBrandIcon provider={selectedOfficialProvider.id} size={16} />
                      </div>
                      <span dir="ltr" className="text-sm font-semibold text-foreground [unicode-bidi:isolate]">
                        {selectedOfficialProvider.name}
                      </span>
                    </div>
                  </div>

                  {/* Provider Metadata + Direct Links */}
                  <div className="border border-border rounded-xl p-3.5 sm:p-4 bg-transparent space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-2 text-muted-foreground font-mono">
                        {selectedOfficialProvider.keyEnvVar && (
                          <span className="px-2 py-0.5 rounded-md border border-border bg-white/[0.02]">
                            {t.settingsModal.envVarLabel}{' '}
                            <span dir="ltr" className="text-foreground/90 [unicode-bidi:isolate]">
                              {selectedOfficialProvider.keyEnvVar}
                            </span>
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md border border-border bg-white/[0.02]">
                          {selectedOfficialProvider.tierLabel || selectedOfficialProvider.format}
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        {selectedOfficialProvider.signupUrl && (
                          <a
                            href={selectedOfficialProvider.signupUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-foreground/90 hover:text-white underline-offset-2 hover:underline font-medium"
                          >
                            <span>{t.settingsModal.getApiKeyLabel}</span>
                            {isRtl ? <ArrowUpLeft size={12} /> : <ArrowUpRight size={12} />}
                          </a>
                        )}
                        {selectedOfficialProvider.docsUrl && (
                          <a
                            href={selectedOfficialProvider.docsUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground underline-offset-2 hover:underline font-medium"
                          >
                            <span>{t.settingsModal.docsLinkLabel}</span>
                            {isRtl ? <ArrowUpLeft size={12} /> : <ArrowUpRight size={12} />}
                          </a>
                        )}
                      </div>
                    </div>

                    {/* API Key Input */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-medium text-muted-foreground">API Key</label>
                        {selectedOfficialProvider.key ? (
                          <span className="text-[11px] font-mono text-emerald-400">
                            {t.settingsModal.activePrefix}{' '}
                            <span dir="ltr" className="[unicode-bidi:isolate]">
                              {selectedOfficialProvider.key}
                            </span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-amber-400">{t.settingsModal.noKeySet}</span>
                        )}
                      </div>

                      <div dir="ltr" className="relative">
                        <input
                          type={showProviderKey ? 'text' : 'password'}
                          value={providerKeyInput}
                          onChange={(e) => setProviderKeyInput(e.target.value)}
                          placeholder={selectedOfficialProvider.keyHint || 'sk-...'}
                          className="w-full bg-transparent border border-border rounded-lg pl-3.5 pr-10 py-2 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setShowProviderKey(!showProviderKey)}
                          className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-white/10 ${tactileBtn}`}
                        >
                          {showProviderKey ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleTestProvider(selectedOfficialProvider.id)}
                            disabled={
                              testingProviderId === selectedOfficialProvider.id ||
                              !selectedOfficialProvider.key ||
                              !selectedOfficialProvider.isEnabled
                            }
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-transparent hover:bg-white/10 text-xs font-medium text-foreground disabled:opacity-40 ${tactileBtn}`}
                          >
                            {testingProviderId === selectedOfficialProvider.id ? (
                              <RefreshCw size={12} className="animate-spin" />
                            ) : (
                              <Play size={12} />
                            )}
                            <span>
                              {testingProviderId === selectedOfficialProvider.id
                                ? t.settingsModal.testingConnection
                                : t.settingsModal.testConnection}
                            </span>
                          </button>

                          {selectedOfficialProvider.key && (
                            <button
                              type="button"
                              onClick={() => handleSaveOfficialKey(selectedOfficialProvider.id, true)}
                              disabled={isSavingProviderKey}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-border bg-transparent hover:bg-rose-500/10 hover:text-rose-300 text-xs font-medium text-muted-foreground disabled:opacity-40 ${tactileBtn}`}
                            >
                              <Trash2 size={12} />
                              <span>{t.settingsModal.clearKey}</span>
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleSaveOfficialKey(selectedOfficialProvider.id, false)}
                          disabled={isSavingProviderKey || !providerKeyInput.trim()}
                          className={`inline-flex items-center gap-1.5 px-4 py-1.5 bg-white text-black hover:bg-white/90 text-xs font-semibold rounded-xl shadow-sm disabled:opacity-40 ${tactileBtn}`}
                        >
                          <span>
                            {isSavingProviderKey ? t.settingsModal.savingKeyBtn : t.settingsModal.saveKeyBtn}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Base URL & Region Presets */}
                    <div className="pt-3 border-t border-border/70 space-y-2.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                        <Globe size={12} />
                        <span>{t.settingsModal.baseUrlLabel}</span>
                      </div>

                      {selectedOfficialProvider.regionPresets &&
                        selectedOfficialProvider.regionPresets.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {selectedOfficialProvider.regionPresets.map((preset) => {
                              const activePreset =
                                baseUrlInput.replace(/\/+$/, '') === preset.baseUrl.replace(/\/+$/, '');
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  onClick={() =>
                                    handleSaveOfficialBaseUrl(selectedOfficialProvider.id, preset.baseUrl)
                                  }
                                  disabled={isSavingBaseUrl}
                                  className={`px-2.5 py-1 rounded-lg border text-[11px] ${tactileBtn} ${
                                    activePreset
                                      ? 'border-white/40 bg-white/[0.06] text-foreground font-semibold'
                                      : 'border-border bg-transparent text-muted-foreground hover:text-foreground'
                                  }`}
                                >
                                  {isRtl ? preset.labelAr : preset.labelEn}
                                </button>
                              );
                            })}
                          </div>
                        )}

                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          dir="ltr"
                          value={baseUrlInput}
                          onChange={(e) => setBaseUrlInput(e.target.value)}
                          readOnly={!selectedOfficialProvider.allowEndpointOverride}
                          className={`flex-1 bg-transparent border border-border rounded-lg px-3 py-1.5 text-xs font-mono text-foreground focus:outline-none focus:border-ring ${
                            !selectedOfficialProvider.allowEndpointOverride ? 'opacity-75 cursor-default' : ''
                          }`}
                        />
                        {selectedOfficialProvider.allowEndpointOverride && (
                          <button
                            type="button"
                            onClick={() => handleSaveOfficialBaseUrl(selectedOfficialProvider.id)}
                            disabled={
                              isSavingBaseUrl ||
                              baseUrlInput.trim().replace(/\/+$/, '') ===
                                selectedOfficialProvider.baseUrl.replace(/\/+$/, '')
                            }
                            className={`px-3 py-1.5 rounded-lg border border-border bg-white/5 hover:bg-white/10 text-xs font-medium text-foreground disabled:opacity-40 shrink-0 ${tactileBtn}`}
                          >
                            {t.settingsModal.saveEndpoint}
                          </button>
                        )}
                      </div>
                    </div>

                    {providerFeedback && (
                      <div
                        className={`text-xs px-3 py-2 rounded-lg border flex items-center gap-2 text-start ${
                          providerFeedback.ok
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                        }`}
                      >
                        {providerFeedback.ok ? (
                          <CheckCircle2 size={13} className="shrink-0" />
                        ) : (
                          <XCircle size={13} className="shrink-0" />
                        )}
                        <span dir="auto">{providerFeedback.message}</span>
                      </div>
                    )}

                    {testResults[selectedOfficialProvider.id] && (
                      <div className="text-[11px] px-3 py-2 rounded-lg border border-white/15 font-mono flex items-center gap-2">
                        {testResults[selectedOfficialProvider.id].status === 'healthy' ? (
                          <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
                        ) : (
                          <AlertCircle size={13} className="text-rose-400 shrink-0" />
                        )}
                        <span dir="ltr" className="truncate [unicode-bidi:isolate]">
                          {testResults[selectedOfficialProvider.id].status === 'healthy'
                            ? `${testResults[selectedOfficialProvider.id].modelTested || ''}: "${
                                testResults[selectedOfficialProvider.id].responsePreview || 'OK'
                              }" · ${testResults[selectedOfficialProvider.id].latencyMs}ms`
                            : testResults[selectedOfficialProvider.id].errorDetail ||
                              testResults[selectedOfficialProvider.id].note}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Unified Models Panel for Official Provider */}
                  {renderBackendProviderModelsSection(selectedOfficialProvider, false)}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-start">
                    <h4 className="text-xs font-semibold text-foreground">{t.settingsModal.officialHeading}</h4>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{t.settingsModal.officialSubtitle}</p>
                  </div>

                  {providersError && (
                    <div className="text-xs text-rose-400 border border-rose-500/30 bg-rose-500/10 rounded-xl p-3">
                      {providersError}
                    </div>
                  )}

                  {isLoadingProviders && officialProviders.length === 0 ? (
                    <div className="py-10 text-center text-xs text-muted-foreground">
                      {t.settingsModal.loadingProviders}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {officialProviders.map((provider) => (
                        <div
                          key={provider.id}
                          className="p-3.5 rounded-xl border border-border bg-white/[0.02] hover:border-white/25 transition-colors flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-9 h-9 rounded-xl border border-border/80 bg-white/[0.03] flex items-center justify-center shrink-0 p-1.5">
                                  <ProviderBrandIcon provider={provider.id} size={18} />
                                </div>
                                <div className="min-w-0 text-start">
                                  <div className="flex items-center gap-1.5">
                                    {renderStatusDot(provider)}
                                    <span
                                      dir="ltr"
                                      className="text-xs sm:text-sm font-semibold text-foreground truncate [unicode-bidi:isolate]"
                                    >
                                      {provider.name}
                                    </span>
                                  </div>
                                  <div className="text-[10px] font-mono text-muted-foreground truncate mt-0.5">
                                    {provider.keyEnvVar}
                                  </div>
                                </div>
                              </div>

                              <button
                                type="button"
                                dir="ltr"
                                onClick={() => handleToggleAnyProvider(provider.id, provider.isEnabled)}
                                className={`w-8 h-4.5 shrink-0 flex items-center rounded-full p-0.5 transition-all duration-150 active:scale-90 touch-manipulation cursor-pointer ${
                                  provider.isEnabled ? 'bg-white' : 'bg-white/15'
                                }`}
                                aria-label={provider.name}
                              >
                                <div
                                  className={`w-3.5 h-3.5 rounded-full transition-transform ${
                                    provider.isEnabled ? 'translate-x-3.5 bg-black' : 'translate-x-0 bg-white/70'
                                  }`}
                                />
                              </button>
                            </div>

                            <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
                              <span>
                                {provider.key ? (
                                  <span className="text-emerald-400">
                                    {t.settingsModal.activePrefix}{' '}
                                    <span dir="ltr" className="[unicode-bidi:isolate]">{provider.key}</span>
                                  </span>
                                ) : (
                                  <span className="text-amber-400">{t.settingsModal.noKeySet}</span>
                                )}
                              </span>
                              <span>
                                {provider.models.length} {lang === 'ar' ? 'نموذج' : 'models'}
                              </span>
                            </div>
                          </div>

                          <div className="pt-2 border-t border-border/60 flex items-center justify-between gap-2">
                            {provider.signupUrl ? (
                              <a
                                href={provider.signupUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground truncate"
                              >
                                <span>{t.settingsModal.getApiKeyLabel}</span>
                                {isRtl ? <ArrowUpLeft size={11} /> : <ArrowUpRight size={11} />}
                              </a>
                            ) : (
                              <span />
                            )}

                            <button
                              type="button"
                              onClick={() => setSelectedOfficialId(provider.id)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-white/5 hover:bg-white/10 text-[11px] font-medium text-foreground shrink-0 ${tactileBtn}`}
                            >
                              <KeyRound size={11} />
                              <span>{t.settingsModal.configureBtn}</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 3: CUSTOM PROVIDERS (3-STATE VIEW MACHINE)                  */}
          {/* ============================================================== */}
          {activeTab === 'custom' && (
            <div className="space-y-4 animate-fade-in">
              {/* STATE 1: LIST VIEW */}
              {customView.mode === 'list' && (
                <>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="text-start">
                      <h4 className="text-xs font-semibold text-foreground">
                        {t.settingsModal.customProvidersHeading}
                      </h4>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {t.settingsModal.customProvidersSubtitle}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={openCreateCustomView}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-black hover:bg-white/90 text-xs font-semibold shrink-0 ${tactileBtn}`}
                    >
                      <Plus size={13} />
                      <span>{t.settingsModal.addCustomProviderBtn}</span>
                    </button>
                  </div>

                  {customProviders.length === 0 ? (
                    <div className="border border-border rounded-xl p-6 text-center text-muted-foreground bg-transparent space-y-2">
                      <p className="text-xs">{t.settingsModal.noCustomProviders}</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-start">
                        {t.settingsModal.configuredProvidersCount(customProviders.length)}
                      </div>
                      <div className="grid grid-cols-1 gap-3">
                        {customProviders.map((prov) => {
                          const enabledCount = prov.models.filter((m) => m.isEnabled !== false).length;
                          const defModel = prov.models.find((m) => m.isDefault || m.id === prov.defaultModelId);
                          return (
                            <div
                              key={prov.id}
                              className="p-3.5 rounded-xl border border-border bg-white/[0.02] hover:border-white/25 transition-colors flex flex-col gap-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-9 h-9 rounded-xl border border-border/80 bg-white/[0.03] flex items-center justify-center shrink-0 p-1.5">
                                    <ProviderBrandIcon provider="custom" size={18} />
                                  </div>
                                  <div className="min-w-0 text-start">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      {renderStatusDot(prov)}
                                      <span
                                        dir="auto"
                                        className="text-xs sm:text-sm font-semibold text-foreground [unicode-bidi:isolate]"
                                      >
                                        {prov.name}
                                      </span>
                                      <span className="text-[10px] font-mono px-1.5 py-0.2 rounded border border-border text-muted-foreground">
                                        {prov.tierLabel || prov.format}
                                      </span>
                                      {!prov.isEnabled && (
                                        <span className="text-[10px] font-mono px-1.5 py-0.2 rounded border border-red-500/30 bg-red-500/10 text-red-400">
                                          {t.settingsModal.disabledBadge}
                                        </span>
                                      )}
                                    </div>
                                    <div
                                      dir="ltr"
                                      className="text-[11px] font-mono text-muted-foreground truncate mt-0.5 [unicode-bidi:isolate]"
                                    >
                                      {prov.baseUrl}
                                    </div>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  dir="ltr"
                                  onClick={() => handleToggleAnyProvider(prov.id, prov.isEnabled)}
                                  className={`w-8 h-4.5 shrink-0 flex items-center rounded-full p-0.5 transition-all duration-150 active:scale-90 touch-manipulation cursor-pointer ${
                                    prov.isEnabled ? 'bg-white' : 'bg-white/15'
                                  }`}
                                  aria-label={prov.name}
                                >
                                  <div
                                    className={`w-3.5 h-3.5 rounded-full transition-transform ${
                                      prov.isEnabled ? 'translate-x-3.5 bg-black' : 'translate-x-0 bg-white/70'
                                    }`}
                                  />
                                </button>
                              </div>

                              <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground font-mono flex-wrap">
                                <div className="flex items-center gap-2 flex-wrap">
                                  {prov.key ? (
                                    <span className="text-emerald-400">
                                      {t.settingsModal.activePrefix}{' '}
                                      <span dir="ltr" className="[unicode-bidi:isolate]">{prov.key}</span>
                                    </span>
                                  ) : (
                                    <span>
                                      {prov.category === 'key_required' ? t.settingsModal.noKeySet : 'No Key'}
                                    </span>
                                  )}
                                  <span>·</span>
                                  <span>
                                    {enabledCount}/{prov.models.length}{' '}
                                    {lang === 'ar' ? 'نماذج' : 'models'}
                                  </span>
                                  {defModel && (
                                    <>
                                      <span>·</span>
                                      <span className="text-foreground/80">
                                        {defModel.displayName || defModel.modelId || defModel.name}
                                      </span>
                                    </>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  onClick={() => openDetailCustomView(prov)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-white/5 hover:bg-white/10 text-[11px] font-medium text-foreground font-sans ${tactileBtn}`}
                                >
                                  <KeyRound size={11} />
                                  <span>{t.settingsModal.configureBtn}</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* STATE 2: CREATE VIEW (NO + button, NO empty-state box, NO duplicate inner X!) */}
              {customView.mode === 'create' && (
                <div className="space-y-4 animate-fade-in">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-border/70">
                    <button
                      type="button"
                      onClick={() =>
                        runWithUnsavedGuard(() => {
                          setCustomFormFeedback(null);
                          setCustomView({ mode: 'list' });
                        })
                      }
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-transparent hover:bg-white/10 text-xs font-medium text-muted-foreground hover:text-foreground ${tactileBtn}`}
                    >
                      {isRtl ? <ArrowRight size={13} /> : <ArrowLeft size={13} />}
                      <span>{t.settingsModal.backToList}</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg border border-border/80 bg-white/[0.03] flex items-center justify-center shrink-0">
                        <ProviderBrandIcon provider="custom" size={16} />
                      </div>
                      <span className="text-sm font-semibold text-foreground">
                        {t.settingsModal.createCustomProviderHeading}
                      </span>
                    </div>
                  </div>

                  <form
                    onSubmit={handleCreateCustomProviderSubmit}
                    className="border border-border rounded-xl p-3.5 sm:p-4 bg-white/[0.015] space-y-4"
                  >
                    {renderCustomProviderFormFields(true)}

                    {customFormFeedback && (
                      <div
                        className={`text-xs px-3 py-2 rounded-lg border flex items-center gap-2 text-start ${
                          customFormFeedback.ok
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                        }`}
                      >
                        {customFormFeedback.ok ? (
                          <CheckCircle2 size={13} className="shrink-0" />
                        ) : (
                          <XCircle size={13} className="shrink-0" />
                        )}
                        <span dir="auto">{customFormFeedback.message}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          runWithUnsavedGuard(() => {
                            setCustomFormFeedback(null);
                            setCustomView({ mode: 'list' });
                          })
                        }
                        className={`px-3 py-1.5 rounded-xl border border-border bg-transparent hover:bg-white/10 text-xs font-medium text-muted-foreground hover:text-foreground ${tactileBtn}`}
                      >
                        {t.common.cancel}
                      </button>
                      <button
                        type="submit"
                        disabled={
                          isSubmittingCustom || !customDraft.name.trim() || !customDraft.baseUrl.trim()
                        }
                        className={`px-4 py-1.5 rounded-xl bg-white text-black hover:bg-white/90 text-xs font-semibold disabled:opacity-40 ${tactileBtn}`}
                      >
                        {isSubmittingCustom
                          ? t.settingsModal.creatingProvider
                          : t.settingsModal.createProviderSubmit}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* STATE 3: DETAIL / MANAGE VIEW (Matches Official Providers UX cleanly) */}
              {customView.mode === 'detail' && activeCustomProvider && (
                <div key={activeCustomProvider.id} className="space-y-4 animate-fade-in">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-border/70">
                    <button
                      type="button"
                      onClick={() =>
                        runWithUnsavedGuard(() => {
                          setCustomFormFeedback(null);
                          setConfirmDeleteProviderId(null);
                          setCustomView({ mode: 'list' });
                        })
                      }
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-transparent hover:bg-white/10 text-xs font-medium text-muted-foreground hover:text-foreground ${tactileBtn}`}
                    >
                      {isRtl ? <ArrowRight size={13} /> : <ArrowLeft size={13} />}
                      <span>{t.settingsModal.backToList}</span>
                    </button>

                    <div className="flex items-center gap-2 min-w-0">
                      {renderStatusDot(activeCustomProvider)}
                      <div className="w-7 h-7 rounded-lg border border-border/80 bg-white/[0.03] flex items-center justify-center shrink-0">
                        <ProviderBrandIcon provider="custom" size={16} />
                      </div>
                      <span
                        dir="auto"
                        className="text-sm font-semibold text-foreground truncate [unicode-bidi:isolate]"
                      >
                        {activeCustomProvider.name}
                      </span>
                    </div>
                  </div>

                  {/* Quick Summary & Actions Card */}
                  <form
                    onSubmit={(e) => handleSaveCustomProviderDetail(e, false)}
                    className="border border-border rounded-xl p-3.5 sm:p-4 bg-white/[0.015] space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded border border-border text-muted-foreground">
                          {activeCustomProvider.tierLabel || activeCustomProvider.format}
                        </span>
                        {activeCustomProvider.docsUrl && (
                          <a
                            href={activeCustomProvider.docsUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground underline-offset-2 hover:underline"
                          >
                            <span>{t.settingsModal.docsLinkLabel}</span>
                            {isRtl ? <ArrowUpLeft size={11} /> : <ArrowUpRight size={11} />}
                          </a>
                        )}
                        {activeCustomProvider.signupUrl && (
                          <a
                            href={activeCustomProvider.signupUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-foreground/90 hover:text-white underline-offset-2 hover:underline"
                          >
                            <span>{t.settingsModal.getApiKeyLabel}</span>
                            {isRtl ? <ArrowUpLeft size={11} /> : <ArrowUpRight size={11} />}
                          </a>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleTestProvider(activeCustomProvider.id, true)}
                          disabled={
                            testingProviderId === activeCustomProvider.id || !activeCustomProvider.isEnabled
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-transparent hover:bg-white/10 text-xs font-medium text-foreground disabled:opacity-40 ${tactileBtn}`}
                        >
                          {testingProviderId === activeCustomProvider.id ? (
                            <RefreshCw size={11} className="animate-spin" />
                          ) : (
                            <Play size={11} />
                          )}
                          <span>
                            {testingProviderId === activeCustomProvider.id
                              ? t.settingsModal.testingConnection
                              : t.settingsModal.testConnection}
                          </span>
                        </button>

                        <button
                          type="button"
                          dir="ltr"
                          onClick={() =>
                            handleToggleAnyProvider(activeCustomProvider.id, activeCustomProvider.isEnabled)
                          }
                          className={`w-8 h-4.5 shrink-0 flex items-center rounded-full p-0.5 transition-all duration-150 active:scale-90 touch-manipulation cursor-pointer ${
                            activeCustomProvider.isEnabled ? 'bg-white' : 'bg-white/15'
                          }`}
                          aria-label={activeCustomProvider.name}
                        >
                          <div
                            className={`w-3.5 h-3.5 rounded-full transition-transform ${
                              activeCustomProvider.isEnabled
                                ? 'translate-x-3.5 bg-black'
                                : 'translate-x-0 bg-white/70'
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {renderCustomProviderFormFields(false)}

                    {customFormFeedback && (
                      <div
                        className={`text-xs px-3 py-2 rounded-lg border flex items-center gap-2 text-start ${
                          customFormFeedback.ok
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                        }`}
                      >
                        {customFormFeedback.ok ? (
                          <CheckCircle2 size={13} className="shrink-0" />
                        ) : (
                          <XCircle size={13} className="shrink-0" />
                        )}
                        <span dir="auto">{customFormFeedback.message}</span>
                      </div>
                    )}

                    {/* Action Footer inside Detail Form */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/70">
                      <div className="flex items-center gap-2 flex-wrap">
                        {confirmDeleteProviderId === activeCustomProvider.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomProviderConfirmed(activeCustomProvider.id)}
                              className={`px-2.5 py-1 rounded-lg bg-rose-500 text-white text-xs font-semibold hover:bg-rose-600 ${tactileBtn}`}
                            >
                              {isRtl ? 'تأكيد الحذف' : 'Confirm Delete'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteProviderId(null)}
                              className={`px-2 py-1 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground ${tactileBtn}`}
                            >
                              {t.common.cancel}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProviderId(activeCustomProvider.id)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border text-xs text-rose-400 hover:bg-rose-500/10 ${tactileBtn}`}
                          >
                            <Trash2 size={12} />
                            <span>{t.settingsModal.deleteProviderBtn}</span>
                          </button>
                        )}

                        {activeCustomProvider.key && (
                          <button
                            type="button"
                            onClick={(e) => handleSaveCustomProviderDetail(e, true)}
                            disabled={isSubmittingCustom}
                            className={`px-2.5 py-1.5 rounded-lg border border-border text-xs text-rose-300 hover:bg-rose-500/10 ${tactileBtn}`}
                          >
                            {t.settingsModal.clearKey}
                          </button>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={
                          isSubmittingCustom || !customDraft.name.trim() || !customDraft.baseUrl.trim()
                        }
                        className={`px-4 py-1.5 rounded-xl bg-white text-black hover:bg-white/90 text-xs font-semibold disabled:opacity-40 ${tactileBtn}`}
                      >
                        {t.settingsModal.saveProviderChanges}
                      </button>
                    </div>
                  </form>

                  {/* Unified Models Panel inside Custom Provider Detail */}
                  {renderBackendProviderModelsSection(activeCustomProvider, true)}
                </div>
              )}
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-6 py-3.5 border-t border-border shrink-0">
          <button
            type="button"
            onClick={() => runWithUnsavedGuard(onClose)}
            className={`px-4 py-2 text-xs font-medium border border-border bg-transparent hover:bg-white/10 text-foreground rounded-xl ${tactileBtn}`}
          >
            {t.common.done}
          </button>
        </div>
      </div>
    </div>
  );
};
