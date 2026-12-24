export interface ProgressEvent {
  step: string;
  message: string;
  status: 'pending' | 'active' | 'done';
}

export type ResearchStepType = 'thinking' | 'searching' | 'reading' | 'done';

export interface ResearchStep {
  id: string;
  type: ResearchStepType;
  title: string;
  content?: string;
  queries?: string[];
  results?: { title: string; url: string; domain: string }[];
  status: 'pending' | 'active' | 'done' | 'error';
}

export type ProgressLedgerStage =
  | 'planning'
  | 'searching'
  | 'reading'
  | 'verifying'
  | 'synthesizing'
  | 'executing'
  | 'completed'
  | 'blocked'
  | 'warning';

export interface ProgressLedgerEntry {
  id: string;
  stage: ProgressLedgerStage;
  tool?: string;
  query?: string;
  summary: string;
  status: 'active' | 'done' | 'warning' | 'blocked';
  durationMs?: number;
  details?: string;
  timestamp: number;
}

export interface ResearchFunnelStats {
  discovered: number;
  read: number;
  verifiedRelevant: number;
  cited: number;
  discarded: number;
}

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  thinking?: string;
  isThinking?: boolean;
  thinkingDuration?: string;
  timestamp: number;
  model?: string;
  searchResults?: SearchResult[]; // Results found for this message
  relatedQuestions?: string[];    // Questions suggested by AI
  isSearching?: boolean;          // UI State: Is this message currently searching?
  researchSteps?: ResearchStep[];
  progressEvents?: ProgressEvent[];
  progressLedger?: ProgressLedgerEntry[];
  researchFunnel?: ResearchFunnelStats;
  generationDuration?: string;
  researchDuration?: string;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  model?: string;
  hasDeepResearch?: boolean;
  interactionMode?: AppInteractionMode;
  isSaved?: boolean;
  isTitleLocked?: boolean;
  isGeneratingTitle?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface UserMemoryProfile {
  version: number;
  updatedAt: number;
  lastUpdatedByModel: string;
  totalSessionsAnalyzed: number;
  totalTurnsAnalyzed: number;
  profileAr: string;
  profileEn: string;
  compactContext: string;
  insightsCount: number;
  memoryEpoch?: number;
}

export type MemoryLastStatus =
  | 'idle'
  | 'queued'
  | 'updating'
  | 'waiting_capacity'
  | 'retry_scheduled'
  | 'ok'
  | 'paused'
  | 'error'
  | 'skipped';

export interface UserMemorySettings {
  memoryEnabled: boolean;
  allowCrossProviderFallback: boolean;
  useDedicatedMemoryModel?: boolean;
  dedicatedMemoryModel?: string;
  memoryEpoch: number;
  lastStatus: MemoryLastStatus;
  lastError: string;
  lastAttemptAt: number;
  lastSuccessAt: number;
  nextRetryAt?: number;
  waitingReason?: string;
  errorClass?: string;
  updatedAt: number;
}

export interface MemoryJobStatus {
  activeCount: number;
  pendingCount: number;
  failedCount: number;
  completedCount: number;
  lastStatus: MemoryLastStatus;
  lastError: string;
  lastAttemptAt: number;
  lastSuccessAt: number;
  nextRetryAt?: number;
  waitingReason?: string;
  errorClass?: string;
}

export interface MemoryStateResponse {
  memory: UserMemoryProfile;
  settings: UserMemorySettings;
  jobStatus: MemoryJobStatus;
}

export interface ModelCapabilities {
  streaming?: boolean;
  tools?: boolean;
  vision?: boolean;
  reasoning?: boolean;
  jsonMode?: boolean;
}

export interface OllamaModelMetadata {
  sizeBytes?: number;
  family?: string;
  parameterSize?: string;
  quantization?: string;
  modifiedAt?: string;
}

export interface Model {
  id: string;
  modelId?: string;
  name: string;
  displayName?: string;
  description?: string;
  endpoint?: string;
  isCustom?: boolean;
  isEnabled?: boolean;
  isDefault?: boolean;
  source?: 'builtin' | 'discovered' | 'manual';
  discoveryStatus?: 'active' | 'missing_from_discovery';
  contextWindow?: number;
  maxOutputTokens?: number;
  inputCapabilities?: string[];
  outputCapabilities?: string[];
  capabilities?: ModelCapabilities;
  toolCapability?: ModelToolCapability;
  metadata?: OllamaModelMetadata & Record<string, unknown>;
  providerType?: 'ollama_cloud' | 'ollama_local' | 'official' | 'custom_provider' | 'free_hub';
  providerId?: string;
}

export interface ApiConfig {
  endpoint: string;
  apiKey: string;
}

export interface ServerSettingsStatus {
  hasOllamaKey: boolean;
  keyPreview: string;
  ollamaEndpoint: string;
  ollamaLocalEndpoint: string;
}

export interface ProviderRegionPreset {
  id: string;
  labelAr: string;
  labelEn: string;
  baseUrl: string;
}

export type AuthMethod = 'bearer' | 'x-api-key' | 'custom_header' | 'none';

export interface ProviderEndpointOverrides {
  modelsPath?: string;
  chatPath?: string;
  responsesPath?: string;
  messagesPath?: string;
}

export interface SupportedProtocolInfo {
  protocol: 'openai' | 'anthropic' | 'ollama';
  label: string;
  description: string;
  defaultAuthMethod: AuthMethod;
  supportsModelsDiscovery: boolean;
  supportedEndpointFields: Array<'modelsPath' | 'chatPath' | 'responsesPath' | 'messagesPath'>;
  defaultEndpoints: ProviderEndpointOverrides;
}

export interface ManagedProviderModel {
  id: string;
  modelId?: string;
  name: string;
  displayName?: string;
  providerId?: string;
  providerName?: string;
  description?: string;
  isKeyless?: boolean;
  isCustom?: boolean;
  isEnabled?: boolean;
  isDefault?: boolean;
  source?: 'builtin' | 'discovered' | 'manual';
  discoveryStatus?: 'active' | 'missing_from_discovery';
  contextWindow?: number;
  maxOutputTokens?: number;
  inputCapabilities?: string[];
  outputCapabilities?: string[];
  capabilities?: ModelCapabilities;
  metadata?: Record<string, unknown>;
}

export interface ManagedProviderItem {
  id: string;
  name: string;
  description?: string;
  tierLabel?: string;
  category: 'keyless' | 'key_optional' | 'key_required';
  catalogScope?: 'free_hub' | 'official_settings' | 'both' | 'custom_settings';
  signupUrl: string;
  docsUrl?: string;
  messagesEndpoint?: string;
  allowEndpointOverride?: boolean;
  regionPresets?: ProviderRegionPreset[];
  isUserCustomProvider?: boolean;
  keyHint?: string;
  baseUrl: string;
  format: 'openai' | 'anthropic' | 'ollama' | 'gemini' | 'aihorde';
  authMethod?: AuthMethod;
  authHeaderName?: string;
  customHeaders?: Record<string, string>;
  timeoutMs?: number;
  endpoints?: ProviderEndpointOverrides;
  supportedEndpointFields?: Array<'modelsPath' | 'chatPath' | 'responsesPath' | 'messagesPath'>;
  supportsDiscovery?: boolean;
  defaultModelId?: string;
  keyEnvVar: string;
  key: string;
  isEnabled: boolean;
  status: 'healthy' | 'degraded' | 'fail' | 'not_configured';
  latencyMs: number;
  lastChecked?: string;
  lastError?: string | null;
  modelsSyncedAt?: string;
  modelHealth?: Record<string, { ok: boolean; latencyMs: number; error?: string; preview?: string; checkedAt?: string }>;
  models: ManagedProviderModel[];
}

export interface SearchResult {
  title: string;
  link: string;
  snippet: string;
  source: string;
  imageUrl?: string; // Optional image
  type: 'web' | 'image' | 'video';
}

// =========================================================================
// PHASE 1+: UNIVERSAL TOOL CALLING & NATIVE LORPH AGENT TYPES
// =========================================================================

export type AppInteractionMode = 'chat' | 'deep-research' | 'agent';
export type AgentApprovalMode = 'strict' | 'smart' | 'autonomous';
export type AgentApprovalRememberScope = 'once' | 'path' | 'run_workspace';
export type ModelToolCapability = 'verified' | 'unverified' | 'unsupported';

export interface ModelToolCapabilityDetail {
  modelId?: string;
  providerId?: string;
  capability: ModelToolCapability;
  status?: 'supported' | 'protocol_supported' | 'unverified' | 'unsupported';
  reason: string;
  protocol?: string;
  supportsParallelToolCalls?: boolean;
}

export type ToolRiskTier =
  | 'read_only'
  | 'workspace_write'
  | 'external_write'
  | 'command_exec'
  | 'elevated_exec'
  | 'external_network';

export type ToolAvailabilityStatus =
  | 'registered'
  | 'initialized'
  | 'ready'
  | 'requires_workspace'
  | 'requires_configuration'
  | 'requires_approval'
  | 'provider_unsupported'
  | 'runtime_failure'
  | 'uninstalled'
  | 'unconfigured'
  | 'connection_failed'
  | 'needs_setup'
  | 'unsupported';

export interface ToolHealthItem {
  name: string;
  source: 'builtin' | 'skill' | 'mcp';
  riskTier: ToolRiskTier;
  status: ToolAvailabilityStatus;
  reason: string;
  resolutionHint?: string;
  serverName?: string;
}

export interface ToolHealthCounts {
  registered: number;
  ready: number;
  requiresWorkspace: number;
  requiresConfiguration: number;
  requiresApproval: number;
  providerUnsupported: number;
  runtimeFailure: number;
  uninstalled: number;
}

export interface ToolRegistryHealthReport {
  checkedAt: number;
  totalTools: number;
  readyCount: number;
  degradedCount?: number;
  counts?: ToolHealthCounts;
  modelCapability?: ModelToolCapabilityDetail;
  executionAvailable: boolean;
  executionReason: string;
  elevatedAvailable: boolean;
  elevatedMethod?: string;
  mcpConnectedServers: number;
  mcpTotalServers: number;
  tools: ToolHealthItem[];
}

export interface ToolParameterSchema {
  type: 'object';
  properties: Record<string, Record<string, any>>;
  required?: string[];
  additionalProperties?: boolean;
}

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: ToolParameterSchema;
  riskTier?: ToolRiskTier;
  source?: 'builtin' | 'skill' | 'mcp';
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, any>;
  rawArguments?: string;
  parseError?: string;
}

export interface ToolCallDelta {
  index: number;
  id?: string;
  name?: string;
  argumentsDelta?: string;
  parsedArguments?: Record<string, any>;
}

export interface ToolResult {
  toolCallId: string;
  toolName: string;
  status: 'ok' | 'error' | 'denied';
  content: string;
  metadata?: Record<string, any>;
}

export type ToolChoice = 'auto' | 'none' | 'required' | { name: string };

export interface StructuredMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | Array<Record<string, any>>;
  toolCalls?: ToolCall[];
  toolCallId?: string;
  toolName?: string;
  isError?: boolean;
}

export type ToolExecutionStatus = 'pending' | 'running' | 'completed' | 'failed' | 'denied';

export interface StructuredStreamChunk {
  type: 'text' | 'reasoning' | 'tool_call_delta' | 'tool_call' | 'done';
  delta?: string;
  toolCallDelta?: ToolCallDelta;
  toolCall?: ToolCall;
  toolCalls?: ToolCall[];
  parseErrors?: Array<{
    index: number;
    id: string;
    name: string;
    rawArguments: string;
    error: string;
  }>;
  finishReason?: string;
  interrupted?: boolean;
  interruptReason?: string;
}

export type AgentRunStatus =
  | 'planning'
  | 'running'
  | 'waiting_model'
  | 'waiting_tool'
  | 'awaiting_approval'
  | 'recovering'
  | 'paused'
  | 'paused_interrupted'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface AgentCheckpointSnapshot {
  stepIndex: number;
  turnIndex: number;
  maxSteps?: number;
  phase?: 'planning' | 'executing' | 'verifying' | 'recovering';
  lastToolName?: string;
  consecutiveFailures?: number;
  failedSignatures?: Record<string, number>;
  conversation?: StructuredMessage[];
  approvedPaths?: string[];
  rememberedRunAutoApprove?: boolean;
  browserReadViewApproved?: boolean;
  browserAutonomousMode?: boolean;
  savedAt: number;
}

export type AgentTaskStatus =
  | 'pending'
  | 'in-progress'
  | 'completed'
  | 'need-help'
  | 'failed'
  | 'cancelled';

export interface AgentSubtaskItem {
  id: string;
  parentTaskId: string;
  title: string;
  description: string;
  status: AgentTaskStatus;
  priority: 'high' | 'medium' | 'low';
  tools?: string[];
  sortOrder: number;
}

export interface AgentTaskItem {
  id: string;
  runId: string;
  planVersion: number;
  title: string;
  description: string;
  status: AgentTaskStatus;
  priority: 'high' | 'medium' | 'low';
  level: number;
  dependencies: string[];
  tools: string[];
  subtasks: AgentSubtaskItem[];
  revisionNote?: string;
  sortOrder: number;
  updatedAt: number;
}

export interface AgentApprovalRequest {
  id: string;
  runId: string;
  taskId?: string;
  toolName: string;
  riskTier: ToolRiskTier;
  argsSummary: string;
  targetPaths: string[];
  diffPreview?: string;
  reason?: string;
  elevatedCommand?: string;
  requestHash: string;
  decision: 'pending' | 'approved' | 'denied' | 'expired';
  rememberScope?: AgentApprovalRememberScope;
  expiresAt: number;
  createdAt: number;
}

export interface AgentTerminalLog {
  id: string;
  command: string;
  cwd: string;
  exitCode: number | null;
  durationMs: number;
  status: 'running' | 'completed' | 'failed' | 'timed_out' | 'cancelled' | 'disabled';
  stdout: string;
  stderr: string;
  truncated?: boolean;
  artifactPath?: string;
  elevated?: boolean;
}

export interface WorkspaceSettings {
  defaultApprovalMode?: AgentApprovalMode;
  allowHiddenFiles?: boolean;
  ignoredGlobs?: string[];
}

export interface WorkspaceInfo {
  id: string;
  name: string;
  rootPath: string;
  entryType?: 'directory' | 'file';
  isActive: boolean;
  selectedForTask?: boolean;
  readOnly: boolean;
  exists: boolean;
  settings?: WorkspaceSettings;
  fileCount?: number;
  gitBranch?: string;
  createdAt: number;
  updatedAt: number;
}

export interface FsEntryItem {
  name: string;
  path: string;
  relPath?: string;
  type: 'file' | 'dir' | 'symlink';
  targetType?: 'file' | 'dir' | 'other';
  extension: string;
  sizeBytes: number;
  modifiedAt: number;
  isHidden: boolean;
  readable: boolean;
  writable: boolean;
  restricted?: boolean;
  restrictionReason?: string;
}

export interface FsListResult {
  currentPath: string;
  parentPath: string | null;
  entries: FsEntryItem[];
  nextCursor: number | null;
  totalCount: number;
  includeHidden: boolean;
  permissionError?: string;
}

export interface FsReadResult {
  path: string;
  name: string;
  content: string;
  sha256: string;
  totalLines: number;
  startLine: number;
  endLine: number;
  nextStartLine?: number | null;
  hasMore?: boolean;
  truncated: boolean;
  sizeBytes: number;
  totalBytes?: number;
  byteOffset?: number;
  bytesRead?: number;
  encoding?: string;
  isBinary?: boolean;
  extension: string;
  lines?: Array<{ lineNumber: number; text: string }>;
}

export interface WorkspaceDiffEntry {
  path: string;
  action: 'created' | 'modified' | 'deleted';
  diff: string;
  additions: number;
  deletions: number;
  snapshotId?: string;
  timestamp: number;
}

export interface ExecutionEnvironmentStatus {
  isRoot: boolean;
  euid: number | null;
  bwrapAvailable: boolean;
  bwrapVersion?: string;
  pkexecAvailable?: boolean;
  sudoAvailable?: boolean;
  executionAvailable: boolean;
  sandboxMode?: 'bwrap' | 'isolated_worker' | 'root_supervised' | 'supervised_no_bwrap' | 'unavailable';
  backendName: string;
  reason: string;
}

export interface SkillMetadataItem {
  id: string;
  name: string;
  description: string;
  scope: 'workspace' | 'user';
  sourcePath: string;
  hasScripts: boolean;
  scripts?: string[];
  isEnabled: boolean;
  allowScripts: boolean;
  version?: string;
  sourceType?: 'local' | 'archive' | 'git' | 'url' | 'workspace';
  installSource?: string;
  permissions?: string[];
  verified?: boolean;
  validationErrors?: string[];
  installedAt?: number;
}

export interface SkillInspectionReport {
  stagingToken: string;
  name: string;
  description: string;
  version?: string;
  source: string;
  sourceType: 'local' | 'archive' | 'git' | 'url';
  files: string[];
  scripts: string[];
  hasScripts: boolean;
  requestedPermissions: string[];
  riskFindings: Array<{ severity: 'low' | 'medium' | 'high'; file: string; detail: string }>;
  valid: boolean;
  errors: string[];
  instructionsPreview: string;
}

export interface McpServerItem {
  id: string;
  name: string;
  transport: 'stdio' | 'http';
  command?: string;
  args?: string[];
  envKeys?: string[];
  url?: string;
  permissionTier: 'read_only' | 'workspace_write' | 'elevated';
  isEnabled: boolean;
  lastStatus: 'connected' | 'disconnected' | 'error';
  lastError?: string;
  tools: Array<{ name: string; namespacedName: string; description: string }>;
}

export interface AgentActivitySourceItem {
  title: string;
  url: string;
  domain: string;
  reason?: string;
  excerpt?: string;
  readOk?: boolean;
}

export interface AgentActivityProjectMatch {
  filePath: string;
  lineNumber: number;
  preview: string;
}

export interface AgentActivityEventBase {
  id: string;
  runId: string;
  seq: number;
  taskId?: string;
  toolCallId?: string;
  timestamp: number;
  title: string;
  summary?: string;
  status: 'in_progress' | 'completed' | 'failed' | 'warning' | 'waiting_approval' | 'cancelled';
}

export type DistributiveOmit<T, K extends keyof any> = T extends any ? Omit<T, K> : never;

export type AgentActivityEvent =
  | (AgentActivityEventBase & { type: 'task_started'; goal: string })
  | (AgentActivityEventBase & { type: 'plan_created'; planVersion: number; taskCount: number })
  | (AgentActivityEventBase & { type: 'step_started'; stepIndex: number; toolName?: string })
  | (AgentActivityEventBase & { type: 'analysis_started'; detail: string })
  | (AgentActivityEventBase & {
      type: 'file_read';
      filePath: string;
      lineNumber?: number;
      endLine?: number;
      totalLines?: number;
      sha256?: string;
      workspaceId?: string;
    })
  | (AgentActivityEventBase & {
      type: 'file_created';
      filePath: string;
      additions: number;
      sizeBytes?: number;
      snapshotId?: string;
      diff?: string;
    })
  | (AgentActivityEventBase & {
      type: 'file_edited';
      filePath: string;
      additions: number;
      deletions: number;
      diff: string;
      snapshotId?: string;
      lineNumber?: number;
    })
  | (AgentActivityEventBase & {
      type: 'project_search';
      query: string;
      rootPath?: string;
      matchCount?: number;
      fileCount?: number;
      matches: AgentActivityProjectMatch[];
      truncated?: boolean;
      engine?: 'rg' | 'node';
    })
  | (AgentActivityEventBase & {
      type: 'terminal_started';
      terminalId: string;
      command: string;
      cwd: string;
      elevated?: boolean;
    })
  | (AgentActivityEventBase & {
      type: 'terminal_output';
      terminalId: string;
      command: string;
      cwd: string;
      exitCode: number | null;
      durationMs: number;
      stdout: string;
      stderr: string;
      truncated?: boolean;
      elevated?: boolean;
    })
  | (AgentActivityEventBase & {
      type: 'search_started';
      query: string;
      refinedQueries?: string[];
    })
  | (AgentActivityEventBase & {
      type: 'search_result';
      query: string;
      refinedQueries?: string[];
      sources: AgentActivitySourceItem[];
      pagesRead: number;
    })
  | (AgentActivityEventBase & {
      type: 'tool_call_started';
      toolCallId: string;
      toolName: string;
      toolSource: 'builtin' | 'skill' | 'mcp';
      riskTier: ToolRiskTier;
      serverName?: string;
      argsSummary?: string;
    })
  | (AgentActivityEventBase & {
      type: 'tool_call_completed';
      toolCallId: string;
      toolName: string;
      toolSource: 'builtin' | 'skill' | 'mcp';
      riskTier: ToolRiskTier;
      serverName?: string;
      argsSummary?: string;
      durationMs: number;
      outputPreview?: string;
      error?: string;
    })
  | (AgentActivityEventBase & {
      type: 'approval_required';
      approvalId: string;
      toolName: string;
      riskTier: ToolRiskTier;
      targetPaths: string[];
      reason: string;
      command?: string;
      diffPreview?: string;
    })
  | (AgentActivityEventBase & {
      type: 'approval_resolved';
      approvalId: string;
      decision: 'approved' | 'denied' | 'expired';
    })
  | (AgentActivityEventBase & {
      type: 'warning';
      detail: string;
    })
  | (AgentActivityEventBase & {
      type: 'retry';
      detail: string;
      attempt: number;
      maxAttempts: number;
    })
  | (AgentActivityEventBase & { type: 'step_completed'; stepIndex: number; durationMs?: number })
  | (AgentActivityEventBase & { type: 'step_failed'; stepIndex: number; error: string })
  | (AgentActivityEventBase & { type: 'task_completed'; stepCount: number })
  | (AgentActivityEventBase & { type: 'task_failed'; error: string; partialPreserved?: boolean })
  | (AgentActivityEventBase & { type: 'task_cancelled'; partialPreserved?: boolean });

export type LiveWorkspaceMode = 'browser' | 'threejs' | 'graph' | 'sitemap';

export interface BrowserTabInfo {
  index: number;
  title: string;
  url: string;
  active: boolean;
}

export interface BrowserChallengeInfo {
  kind: 'captcha' | 'bot_verification' | 'access_blocked';
  message: string;
  url?: string;
  detectedAt: number;
}

export interface LiveWorkspaceBrowserState {
  active: boolean;
  activity: string;
  browserSessionId?: string;
  currentUrl?: string;
  pageTitle?: string;
  viewerPath?: string;
  viewerReady?: boolean;
  humanControlActive: boolean;
  browserAutonomousMode?: boolean;
  tabs?: BrowserTabInfo[];
  activeTabIndex?: number;
  challengeDetected?: BrowserChallengeInfo | null;
  lastSnapshotText?: string;
  lastScreenshotBase64?: string;
  error?: string;
  updatedAt: number;
}

export interface ThreeScenePartSpec {
  id: string;
  label?: string;
  geometry: 'box' | 'sphere' | 'cylinder' | 'cone' | 'torus' | 'capsule' | 'plane' | 'lathe' | 'extrude';
  args?: number[];
  points?: Array<[number, number]>;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  material?: {
    color: string;
    metalness?: number;
    roughness?: number;
    emissive?: string;
    emissiveIntensity?: number;
    opacity?: number;
    transparent?: boolean;
    clearcoat?: number;
    wireframe?: boolean;
  };
}

export interface LiveWorkspaceThreeState {
  mode: 'text_to_threejs' | 'img2threejs';
  reconstructionMode?: 'procedural-generic';
  title: string;
  summary: string;
  background?: string;
  ambientLightIntensity?: number;
  keyLightIntensity?: number;
  cameraPosition?: [number, number, number];
  parts: ThreeScenePartSpec[];
  sourceImageUrl?: string;
  tempImagePath?: string;
  sourceLicenseStatus?: string;
  occlusionLimitationNote?: string;
  mcmtBreakdown?: {
    mass?: string;
    contour?: string;
    materials?: string[];
    transitions?: string;
  };
  updatedAt: number;
}

export interface CodeGraphNode {
  id: string;
  label: string;
  kind: 'file' | 'symbol' | 'route' | 'table';
  path: string;
  line?: number;
  provenance: 'extracted' | 'inferred';
  confidence: number;
}

export interface CodeGraphEdge {
  from: string;
  to: string;
  relation: 'imports' | 'exports' | 'calls' | 'routes_to' | 'queries';
  provenance: 'extracted' | 'inferred';
  confidence: number;
}

export interface LiveWorkspaceGraphState {
  engine: 'LORPH Internal Graph Engine';
  engineReason: string;
  rootPath: string;
  totalFilesScanned: number;
  nodes: CodeGraphNode[];
  edges: CodeGraphEdge[];
  summaryMetrics?: {
    fileCount: number;
    symbolCount: number;
    routeCount: number;
    edgeCount: number;
    hubFiles: Array<{ path: string; inboundCount: number }>;
    orphanFiles: string[];
    circularDependencies: string[][];
  };
  blastRadius?: {
    target: string;
    directDependents: string[];
    transitiveDependents: string[];
    impactedRoutes: string[];
  };
  updatedAt: number;
}

export interface SitemapNode {
  id: string;
  label: string;
  kind: 'view' | 'modal' | 'api_route' | 'external_link';
  path: string;
  sourceFile: string;
  line?: number;
}

export interface SitemapFlowEdge {
  from: string;
  to: string;
  trigger: string;
}

export interface LiveWorkspaceSitemapState {
  engine: 'LORPH Sitemap & User Flow Engine';
  rootPath: string;
  nodes: SitemapNode[];
  flows: SitemapFlowEdge[];
  excludedSensitiveCount: number;
  excludedPatterns: string[];
  scannedAt: number;
}

export interface LiveWorkspaceState {
  runId: string;
  activeTab: LiveWorkspaceMode;
  activity: string;
  browser?: LiveWorkspaceBrowserState;
  three?: LiveWorkspaceThreeState;
  graph?: LiveWorkspaceGraphState;
  sitemap?: LiveWorkspaceSitemapState;
  updatedAt: number;
}

export type ComponentIntegrationStatus = 'PASS' | 'FAIL' | 'BLOCKED' | 'NOT TESTED';

export interface ImageAttachmentPayload {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl?: string;
  processingMode: 'vision' | 'ocr' | 'unsupported';
  ocrText?: string;
  note?: string;
}

export interface ComponentCatalogItem {
  id: string;
  name: string;
  repoUrl: string;
  versionOrSha: string;
  componentType: 'Skill' | 'CLI' | 'Engine' | 'Library' | 'Reference Index';
  lorphIntegration: string[];
  unpackedSizeOrRepoSize: string;
  runtimeDependencies: string;
  license: string;
  inputsOutputs: string;
  runtimeMode: string;
  status: ComponentIntegrationStatus;
  statusNote: string;
}

export interface AgentRunSnapshot {
  id: string;
  sessionId: string;
  workspaceId?: string;
  workspaceRoot: string;
  selectedWorkspaceIds?: string[];
  model: string;
  approvalMode: AgentApprovalMode;
  browserAutonomousMode?: boolean;
  goal: string;
  status: AgentRunStatus;
  planVersion: number;
  stepCount: number;
  maxSteps: number;
  summary: string;
  errorMessage?: string;
  executionAvailable: boolean;
  executionReason?: string;
  checkpoint?: AgentCheckpointSnapshot | null;
  tasks: AgentTaskItem[];
  pendingApproval?: AgentApprovalRequest | null;
  terminals: AgentTerminalLog[];
  diffs: WorkspaceDiffEntry[];
  activityEvents?: AgentActivityEvent[];
  progressLedger?: ProgressLedgerEntry[];
  liveWorkspace?: LiveWorkspaceState | null;
  assistantOutput: string;
  reasoningText?: string;
  relatedQuestions?: string[];
  thinkingDurationMs?: number;
  createdAt: number;
  updatedAt: number;
  completedAt?: number | null;
}