export type UILanguage = 'ar' | 'en';

export interface Translations {
  langName: string;
  switchToLabel: string;
  switchTooltip: string;
  common: {
    close: string;
    cancel: string;
    done: string;
    save: string;
    delete: string;
    add: string;
    copy: string;
    copied: string;
    export: string;
    refresh: string;
    custom: string;
    source: string;
    loading: string;
  };
  topBar: {
    collapseSidebar: string;
    openSidebar: string;
    freeProviders: string;
    freeProvidersTooltip: string;
    settingsMenu: string;
  };
  guestMenu: {
    freeProviders: string;
    modelsAndKeys: string;
    links: string;
  };
  chat: {
    you: string;
    askAnything: string;
    disclaimer: string;
    attachFile: string;
    deepShort: string;
    deepFull: string;
    deepActiveTooltip: string;
    deepInactiveTooltip: string;
    selectModel: string;
    providers: string;
    manage: string;
    searchingWeb: string;
    readingFiles: string;
    related: string;
    editMessage: string;
    editPlaceholder: string;
    copyMessage: string;
    editMessageTooltip: string;
    retryResponse: string;
    exportResponse: string;
    exportMarkdown: string;
    exportPlainText: string;
    exportHtml: string;
    exportPdf: string;
    suggestedGeminiAlt: string;
    suggestedOllamaAlt: string;
    freePlan: string;
    availableInModels: string;
    addAndSwitch: string;
    switch: string;
    emptyResponseTitle: string;
    emptyResponseBody: string;
    connectionErrorTitle: string;
    fileReadError: string;
  };
  sidebar: {
    ariaLabel: string;
    newChat: string;
    closeSidebar: string;
    searchPlaceholder: string;
    clearSearch: string;
    groupSaved: string;
    groupToday: string;
    groupYesterday: string;
    groupLastWeek: string;
    groupEarlier: string;
    noMatchingChats: string;
    noSavedChats: string;
    emptyStateHint: string;
    saveTitle: string;
    deleteConfirm: string;
    cancelDelete: string;
    analyzingIntent: string;
    unsaveSession: string;
    saveSession: string;
    renameChat: string;
    deleteChat: string;
    memoryTitle: string;
    memoryTooltip: string;
    memoryUpdating: string;
    memoryQueued: string;
    memoryWaitingCapacity: string;
    memoryRetryScheduled: string;
    memoryEmptySubtitle: string;
    memoryPausedSubtitle: string;
    memoryErrorSubtitle: string;
  };
  memoryModal: {
    titleAr: string;
    titleEn: string;
    updatingAr: string;
    updatingEn: string;
    close: string;
  };
  thinking: {
    thinkingLive: string;
    thoughtForPrefix: string;
    thoughtProcess: string;
    analyzing: string;
  };
  research: {
    researching: string;
    researchComplete: string;
    tabProcess: string;
    tabSources: string;
    videoBadge: string;
    showMoreSources: (shown: number, total: number) => string;
    noSourcesYet: string;
    watchOnYoutube: string;
    openInYoutube: string;
    progressCompleted: string;
    progressInProgress: string;
    followLive: string;
    funnelDiscovered: string;
    funnelRead: string;
    funnelVerified: string;
    funnelCited: string;
    progressLedgerTitle: string;
  };
  searchWidget: {
    sources: string;
    viewMore: (count: number) => string;
    showLess: string;
  };
  settingsModal: {
    title: string;
    subtitle: string;
    tabOllama: string;
    tabOfficial: string;
    tabCustom: string;
    ollamaCloudTab: string;
    ollamaLocalTab: string;
    ollamaCloudSubtitle: string;
    ollamaLocalSubtitle: string;
    ollamaCloudBadge: string;
    ollamaLocalBadge: string;
    credentialsHeading: string;
    activePrefix: string;
    noKeySet: string;
    apiKeyLabel: string;
    apiKeyPlaceholderUpdate: string;
    apiKeyPlaceholderNew: string;
    endpointLabel: string;
    ollamaLocalEndpointLabel: string;
    ollamaLocalEndpointPlaceholder: string;
    ollamaLocalNote: string;
    saveCredentials: string;
    saveLocalEndpoint: string;
    savedSecurely: string;
    clearKey: string;
    failedSaveCredentials: string;
    fetchLiveModels: string;
    fetchingLiveModels: string;
    liveModelsHeading: (count: number) => string;
    addLiveModel: string;
    addedToModels: string;
    addCustomModelHeading: string;
    modelIdLabel: string;
    modelIdPlaceholder: string;
    modelIdLocalPlaceholder: string;
    displayNameLabel: string;
    displayNamePlaceholder: string;
    displayNameLocalPlaceholder: string;
    customEndpointLabel: string;
    customEndpointPlaceholder: string;
    customEndpointLocalPlaceholder: string;
    modelIdRequiredError: string;
    addToModelList: string;
    configuredCustomModels: (count: number) => string;
    configuredLocalModels: (count: number) => string;
    appearsInDropdown: string;
    noCustomModels: string;
    noLocalModels: string;
    idLabel: string;
    deleteCustomModel: string;
    officialHeading: string;
    officialSubtitle: string;
    loadingProviders: string;
    envVarLabel: string;
    protocolLabel: string;
    baseUrlLabel: string;
    docsLinkLabel: string;
    getApiKeyLabel: string;
    regionPresetLabel: string;
    saveEndpoint: string;
    endpointSaved: string;
    testConnection: string;
    testingConnection: string;
    providerModelsHeading: (count: number) => string;
    addProviderModelPlaceholder: string;
    noProviderModels: string;
    saveKeyBtn: string;
    savingKeyBtn: string;
    configureBtn: string;
    customProvidersHeading: string;
    customProvidersSubtitle: string;
    addCustomProviderBtn: string;
    createCustomProviderHeading: string;
    providerNameLabel: string;
    providerNamePlaceholder: string;
    protocolTypeLabel: string;
    protocolOpenAI: string;
    protocolAnthropic: string;
    protocolOllama: string;
    providerEndpointLabel: string;
    providerEndpointPlaceholder: string;
    optionalApiKeyLabel: string;
    initialModelLabel: string;
    initialModelPlaceholder: string;
    requiresKeyToggle: string;
    createProviderSubmit: string;
    creatingProvider: string;
    noCustomProviders: string;
    deleteProviderBtn: string;
    saveProviderChanges: string;
    editProviderBtn: string;
    unsavedChangesConfirm: string;
    backToList: string;
    providerIdLabel: string;
    providerIdPlaceholder: string;
    providerIdImmutableHint: string;
    providerDescLabel: string;
    providerDescPlaceholder: string;
    authSectionTitle: string;
    authMethodLabel: string;
    authMethodBearer: string;
    authMethodXApiKey: string;
    authMethodCustomHeader: string;
    authMethodNone: string;
    customAuthHeaderLabel: string;
    customHeadersTitle: string;
    addHeaderBtn: string;
    headerNamePlaceholder: string;
    headerValuePlaceholder: string;
    secretHeaderMaskedHint: string;
    advancedSettingsTitle: string;
    timeoutLabel: string;
    timeoutPlaceholder: string;
    endpointOverridesTitle: string;
    modelsPathLabel: string;
    chatPathLabel: string;
    responsesPathLabel: string;
    messagesPathLabel: string;
    supportsDiscoveryLabel: string;
    optionalDocsUrlLabel: string;
    optionalSignupUrlLabel: string;
    discoverLocalModelsBtn: string;
    discoveringLocalModelsBtn: string;
    localDaemonOffline: string;
    localDaemonEmpty: string;
    editModelTitle: string;
    rawModelIdHint: string;
    displayNameRenameNote: string;
    modelDescriptionLabel: string;
    modelDescriptionPlaceholder: string;
    contextWindowLabel: string;
    maxOutputTokensLabel: string;
    capabilitiesLabel: string;
    capStreaming: string;
    capTools: string;
    capVision: string;
    capReasoning: string;
    capJsonMode: string;
    setDefaultModelBtn: string;
    defaultModelBadge: string;
    enableModelLabel: string;
    disableModelLabel: string;
    disabledBadge: string;
    manualSourceBadge: string;
    discoveredSourceBadge: string;
    missingDiscoveryBadge: string;
    testModelBtn: string;
    testingModelBtn: string;
    advancedMetadataToggle: string;
    saveModelBtn: string;
    editModelBtn: string;
    configuredProvidersCount: (count: number) => string;
    noDefaultModel: string;
    updateApiKeyTitle: string;
  };
  subscriptionModal: {
    geminiTitle: string;
    ollamaTitle: string;
    genericTitle: string;
    geminiBodyBefore: string;
    geminiBodyAfter: string;
    ollamaBodyBefore: string;
    ollamaBodyAfter: string;
    geminiUpgrade: string;
    ollamaUpgrade: string;
    geminiSource: string;
    ollamaSource: string;
    suggestedFreeAlt: string;
    freePlan: string;
    addAndSwitch: string;
    availableInList: string;
    readyToSwitch: string;
    switchNow: string;
    maybeLater: string;
  };
  providerHub: {
    title: string;
    subtitle: string;
    closeAria: string;
    activeKeylessSummary: (healthy: number, keyless: number) => string;
    tabProviders: string;
    tabAnalytics: string;
    tabLogs: string;
    tabSystem: string;
    verifyAll: string;
    testingAll: string;
    searchPlaceholder: string;
    filterAll: string;
    filterKeyless: string;
    filterKeyRequired: string;
    filterHealthy: string;
    loadingProviders: string;
    noMatchingProviders: string;
    statusPrefix: string;
    notTested: string;
    keyPrefix: string;
    showLess: string;
    moreModels: (count: number) => string;
    providerDocs: string;
    getFreeKey: string;
    testLiveTooltip: string;
    test: string;
    testing: string;
    modelsBtn: string;
    configureBtn: string;
    setKeyBtn: string;
    totalRequests: string;
    successRate: (rate: number) => string;
    tokensProcessed: string;
    tokensInOut: (inTokens: number, outTokens: number) => string;
    avgLatency: string;
    liveGatewayTiming: string;
    estimatedSavings: string;
    freeTierEndpoints: string;
    perfByProvider: string;
    directRouting: string;
    successPct: (rate: number) => string;
    avgMs: (ms: number) => string;
    noAnalyticsYet: string;
    recentInvocations: string;
    selectRowInspect: string;
    noRecentCalls: string;
    transportStream: (count: number) => string;
    liveBuffer: string;
    noTransportEvents: string;
    configureTitle: (name: string) => string;
    enterApiKeyBefore: string;
    formatPrefix: string;
    openKeyPage: string;
    apiKeyLabel: string;
    activePrefix: string;
    pasteKeyPlaceholder: string;
    clearKey: string;
    saveKey: string;
    savingSyncing: string;
    keySavedFallback: string;
    keySaveErrorPrefix: string;
    providerModelsHeading: (count: number) => string;
    fetchLiveModels: string;
    fetching: string;
    modelsSyncedFallback: string;
    modelsSyncFailedFallback: string;
    addCustomModelPlaceholder: (example: string) => string;
    customModelAddedFallback: string;
    couldNotAddModel: string;
    removeModelTooltip: string;
    requestHeading: (id: string | number) => string;
    providerLabel: string;
    statusLabel: string;
    modelLabel: string;
    latencyLabel: string;
    tokensInLabel: string;
    tokensOutLabel: string;
    errorMessageLabel: string;
    executionTraceLabel: string;
    stepPrefix: (step: number | string) => string;
    useModelTooltip: (modelName: string, providerName: string) => string;
    verifiedOk: (ms: number) => string;
    testFailed: (err: string) => string;
    unavailable: string;
    errShort: string;
    toggleProviderAria: (name: string) => string;
  };
  mermaid: {
    diagram: string;
    showPreview: string;
    viewSource: string;
    copySource: string;
    downloadDiagram: string;
    downloadSvg: string;
    downloadPng: string;
    expandFullscreen: string;
    expandDiagram: string;
    collapseDiagram: string;
    fallbackBanner: string;
    zoomOut: string;
    resetZoom: string;
    zoomIn: string;
    resetView: string;
    closeFullscreen: string;
    rendering: (typeLabel: string) => string;
    preparing: string;
    lightboxHint: string;
  };
  dataTable: {
    title: string;
    copyTooltip: string;
    exportTooltip: string;
    fullscreenTooltip: string;
    closeFullscreenTooltip: string;
  };
  markdown: {
    document: string;
    pdfDocument: string;
    wordDocument: string;
    spreadsheetData: string;
    presentation: string;
    researchPaper: string;
    fromDomain: (typeLabel: string, domain: string) => string;
    downloaded: string;
    downloadType: (typeLabel: string) => string;
    copyCode: string;
    downloadAsExt: (ext: string) => string;
    watchOnYoutube: string;
    videoThumbnail: string;
  };
  agent: {
    modeChat: string;
    modeDeepResearch: string;
    modeAgent: string;
    agentGoalPlaceholder: string;
    workspaceLabel: string;
    noWorkspaceSelected: string;
    addWorkspaceBtn: string;
    workspacePathPlaceholder: string;
    workspaceNamePlaceholder: string;
    readOnlyLabel: string;
    approvalModeLabel: string;
    approvalStrict: string;
    approvalSmart: string;
    approvalAutonomous: string;
    sandboxReady: string;
    sandboxDisabled: string;
    localizeExecutionReason: (rawReason: string) => string;
    toolsVerified: string;
    toolsUnverified: string;
    toolsUnsupported: string;
    changesBtn: (count: number) => string;
    taskPlanTitle: string;
    planRevision: (version: number) => string;
    stepProgress: (step: number, max: number) => string;
    dependenciesLabel: string;
    toolsLabel: string;
    subtasksTitle: string;
    statusPlanning: string;
    statusRunning: string;
    statusWaitingModel: string;
    statusWaitingTool: string;
    statusRecovering: string;
    statusAwaitingApproval: string;
    statusPaused: string;
    statusInterrupted: string;
    statusCompleted: string;
    statusFailed: string;
    statusCancelled: string;
    taskPending: string;
    taskInProgress: string;
    taskCompleted: string;
    taskNeedHelp: string;
    taskFailed: string;
    taskCancelled: string;
    priorityHigh: string;
    priorityMedium: string;
    priorityLow: string;
    approvalRequiredTitle: string;
    riskTierLabel: string;
    targetPathsLabel: string;
    diffPreviewLabel: string;
    approvalNotePlaceholder: string;
    approveBtn: string;
    denyBtn: string;
    terminalTitle: string;
    exitCodeLabel: string;
    artifactSavedLabel: string;
    pauseBtn: string;
    resumeBtn: string;
    cancelBtn: string;
    inspectDiffsBtn: string;
    rollbackBtn: string;
    rollbackConfirm: string;
    rollbackSuccess: (count: number) => string;
    diffModalTitle: string;
    noDiffsYet: string;
    gitStatusTitle: string;
    mentionFilesTitle: string;
    mentionSkillsTitle: string;
    tabWorkspaces: string;
    tabMcp: string;
    tabSkills: string;
    workspacesHeading: string;
    workspacesSubtitle: string;
    noWorkspaces: string;
    activateWorkspace: string;
    activeWorkspaceBadge: string;
    mcpHeading: string;
    mcpSubtitle: string;
    mcpNamePlaceholder: string;
    mcpCommandPlaceholder: string;
    mcpArgsPlaceholder: string;
    mcpEnvKeysPlaceholder: string;
    mcpUrlPlaceholder: string;
    mcpConnectBtn: string;
    mcpDisconnectBtn: string;
    mcpNoServers: string;
    skillsHeading: string;
    skillsSubtitle: string;
    skillsRediscoverBtn: string;
    skillsNoFound: string;
    skillAllowScripts: string;
    skillHasScripts: string;
    browseLinuxFsBtn: string;
    fsBrowserTitle: string;
    fsRootsTitle: string;
    fsShowHidden: string;
    fsSelectFolder: string;
    fsSelectFile: string;
    fsOpenFile: string;
    fsLoadMore: string;
    fsPermissionDenied: string;
    fsEmptyDir: string;
    fsBackBtn: string;
    fsUpBtn: string;
    fsExitFullBtn: string;
    fileViewerBackBtn: string;
    fsNewFolderPlaceholder: string;
    fsCreateFolderBtn: string;
    fsPathPlaceholder: string;
    fileViewerTitle: string;
    fileViewerLines: (start: number, end: number, total: number) => string;
    fileViewerLoadMore: string;
    fileViewerLoadPrev: string;
    fileViewerSearchPlaceholder: string;
    fileViewerJumpLinePlaceholder: string;
    fileViewerJumpBtn: string;
    fileViewerNoMatches: string;
    fileViewerBinaryNotice: string;
    fileViewerWrapLines: string;
    selectedContextCount: (count: number) => string;
    workspaceTaskCheckboxHint: string;
    primaryWorkspaceTag: string;
    fileWorkspaceTag: string;
    folderWorkspaceTag: string;
    noWorkspaceNeededHint: string;
    tierWorkspaceWrite: string;
    tierExternalWrite: string;
    tierElevatedExec: string;
    elevatedAuthHint: string;
    toolHealthTitle: string;
    toolHealthCount: (ready: number, total: number) => string;
    toolReady: string;
    toolNeedsSetup: string;
    toolUnsupported: string;
    toolRequiresWorkspace: string;
    toolRequiresConfig: string;
    toolRequiresApproval: string;
    toolRuntimeFailure: string;
    toolUninstalled: string;
    toolRegistered: string;
    toolVerifyLiveBtn: string;
    toolVerifyRunning: string;
    toolVerifyPassed: string;
    toolVerifyFailed: string;
    toolVerifyRateLimited: (seconds?: number) => string;
    mcpReconnectBtn: string;
    mcpReconnectAllBtn: string;
    pinnedTasksTitle: string;
    pinnedTasksProgress: (done: number, total: number) => string;
    skillsInstallBtn: string;
    skillsInspectBtn: string;
    skillsApproveInstallBtn: string;
    skillsSourceLabel: string;
    skillsSourceAuto: string;
    skillsSourceLocal: string;
    skillsSourceArchive: string;
    skillsSourceGit: string;
    skillsSourceUrl: string;
    skillsRiskFindings: string;
    skillsValidationPassed: string;
    skillsValidationFailed: string;
    skillsUpdateBtn: string;
    skillsValidateBtn: string;
    skillsUninstallBtn: string;
    skillsScopeUser: string;
    skillsScopeWorkspace: string;
    skillsManageBtn: string;
    skillsNoScripts: string;
    mentionLinuxFsTitle: string;
    mentionWorkspaceTab: string;
    mentionOsTab: string;
    mentionSelectItem: string;
    mentionOpenDir: string;
    actRead: string;
    actEdited: string;
    actCreated: string;
    actDeleted: string;
    actTerminal: string;
    actSearch: string;
    actProjectSearch: string;
    actMatchesCount: (matches: number, files: number) => string;
    actAnalysis: string;
    actTool: string;
    actApproval: string;
    actWarning: string;
    actRetry: string;
    actShowMoreReads: (count: number) => string;
    actCollapseReads: string;
    actExpandAll: string;
    actCollapseAll: string;
    actSourcesRead: (count: number) => string;
    actPartialPreserved: string;
    actElevatedBadge: string;
    workingThroughSteps: string;
    thoughtForDuration: (duration: string) => string;
    runningForLabel: string;
    ranForLabel: string;
    actLookedThroughProject: string;
    actReadGroup: (count: number) => string;
    actCreatedGroup: (count: number) => string;
    actEditedGroup: (count: number) => string;
    actSearchedWebSummary: (count: number) => string;
    actSourcesInclude: string;
    actAndMore: (count: number) => string;
    actThinkingLive: string;
    progressLedgerTitle: string;
    sandboxBlockedLabel: string;
    approveRememberRunBtn: string;
    approveRememberFolderBtn: string;
    editGoalTooltip: string;
    retryRunTooltip: string;
    copyOutputTooltip: string;
    liveWorkspaceTitle: string;
    liveExpandBtn: string;
    liveCollapseBtn: string;
    liveTabBrowser: string;
    liveTabThree: string;
    liveTabGraph: string;
    liveTabSitemap: string;
    takeControlBtn: string;
    returnControlBtn: string;
    humanControlActiveBadge: string;
    threeModeText: string;
    threeModeImg2three: string;
    img2threeSourceLabel: string;
    img2threeLicenseLabel: string;
    img2threeOcclusionLabel: string;
    graphExtractedLabel: string;
    graphInferredLabel: string;
    graphBlastRadiusLabel: string;
    sitemapRefreshBtn: string;
    sitemapExcludedSecretsLabel: (count: number) => string;
    componentMatrixTitle: string;
    sandboxIsolatedWorker: string;
    sandboxIsolatedWorkerFull: string;
    sandboxSupervised: string;
    sandboxSupervisedFull: string;
    toggleOn: string;
    toggleOff: string;
    startingAgentRun: string;
    liveMaximizeBtn: string;
    liveRestoreBtn: string;
    liveRetryStreamBtn: string;
    liveOpenNewTabBtn: string;
    loadingThreeViewport: string;
    graphFilterAll: string;
    graphDirectLabel: string;
    graphTransitiveLabel: string;
    graphImpactedRoutesLabel: string;
    ledgerBlockedLabel: string;
    ledgerWarnLabel: string;
    localizeBrowserActivity: (raw: string) => string;
  };
}

export const TRANSLATIONS: Record<UILanguage, Translations> = {
  ar: {
    langName: 'العربية',
    switchToLabel: 'EN',
    switchTooltip: 'التبديل إلى اللغة الإنجليزية',
    common: {
      close: 'إغلاق',
      cancel: 'إلغاء',
      done: 'تم',
      save: 'حفظ',
      delete: 'حذف',
      add: 'إضافة',
      copy: 'نسخ',
      copied: 'تم النسخ',
      export: 'تصدير',
      refresh: 'تحديث',
      custom: 'مخصص',
      source: 'مصدر',
      loading: 'جارٍ التحميل...',
    },
    topBar: {
      collapseSidebar: 'طي الشريط الجانبي',
      openSidebar: 'فتح سجل المحادثات والذاكرة',
      freeProviders: 'مزودو الذكاء الاصطناعي المجانيون',
      freeProvidersTooltip: 'إدارة مزودي النماذج المجانيين والمفاتيح وحالة الاتصال',
      settingsMenu: 'الإعدادات والقائمة',
    },
    guestMenu: {
      freeProviders: 'مزودو النماذج المجانيون',
      modelsAndKeys: 'النماذج ومفاتيح API',
      links: 'الروابط',
    },
    chat: {
      you: 'أنت',
      askAnything: 'اسأل عن أي شيء...',
      disclaimer: 'قد يرتكب Lorph بعض الأخطاء. يرجى التحقق من المعلومات المهمة.',
      attachFile: 'إرفاق ملف',
      deepShort: 'بحث معمق',
      deepFull: 'بحث معمق',
      deepActiveTooltip: 'البحث المعمق نشط (انقر للعودة إلى المحادثة السريعة)',
      deepInactiveTooltip: 'تفعيل البحث المعمق',
      selectModel: 'اختر النموذج',
      providers: 'المزودون',
      manage: 'إدارة',
      searchingWeb: 'جارٍ البحث في الويب وتحليل المصادر...',
      readingFiles: 'جارٍ قراءة الملفات...',
      related: 'أسئلة ذات صلة',
      editMessage: 'تعديل الرسالة',
      editPlaceholder: 'عدّل رسالتك...',
      copyMessage: 'نسخ الرسالة',
      editMessageTooltip: 'تعديل الرسالة',
      retryResponse: 'إعادة توليد الرد',
      exportResponse: 'تصدير الرد',
      exportMarkdown: 'Markdown (.md)',
      exportPlainText: 'نص عادي (.txt)',
      exportHtml: 'صفحة ويب (.html)',
      exportPdf: 'مستند PDF (.pdf)',
      suggestedGeminiAlt: 'بديل مجاني مقترح من Google Gemini',
      suggestedOllamaAlt: 'بديل مجاني مقترح من Ollama',
      freePlan: 'خطة مجانية',
      availableInModels: 'متاح في قائمة نماذجك',
      addAndSwitch: 'إضافة وتبديل',
      switch: 'تبديل',
      emptyResponseTitle: 'استجابة فارغة من النموذج',
      emptyResponseBody: 'لم يُصدر النموذج المختار أي رموز نصية. يرجى إعادة المحاولة أو اختيار نموذج آخر.',
      connectionErrorTitle: 'خطأ في الاتصال',
      fileReadError: '[النظام: تعذرت قراءة الملفات المرفقة]',
    },
    sidebar: {
      ariaLabel: 'الشريط الجانبي لسجل المحادثات',
      newChat: 'محادثة جديدة',
      closeSidebar: 'إغلاق الشريط الجانبي',
      searchPlaceholder: 'ابحث في المحادثات...',
      clearSearch: 'مسح البحث',
      groupSaved: 'المحفوظة',
      groupToday: 'اليوم',
      groupYesterday: 'أمس',
      groupLastWeek: 'آخر 7 أيام',
      groupEarlier: 'سابقاً',
      noMatchingChats: 'لا توجد محادثات مطابقة',
      noSavedChats: 'لا توجد محادثات محفوظة بعد',
      emptyStateHint: 'ابدأ محادثة جديدة لتظهر هنا.',
      saveTitle: 'حفظ العنوان',
      deleteConfirm: 'حذف المحادثة؟',
      cancelDelete: 'إلغاء الحذف',
      analyzingIntent: 'جارٍ تسمية المحادثة...',
      unsaveSession: 'إلغاء التثبيت',
      saveSession: 'حفظ وتثبيت المحادثة',
      renameChat: 'إعادة تسمية المحادثة',
      deleteChat: 'حذف المحادثة',
      memoryTitle: 'الذاكرة',
      memoryTooltip: 'عرض ملف الذاكرة الشامل عبر جميع النماذج',
      memoryUpdating: 'جارٍ تحديث الملف...',
      memoryQueued: 'في قائمة التحديث...',
      memoryWaitingCapacity: 'بانتظار سعة المزود...',
      memoryRetryScheduled: 'إعادة المحاولة مجدولة...',
      memoryEmptySubtitle: 'ملف مشترك لجميع النماذج',
      memoryPausedSubtitle: 'الذاكرة متوقفة مؤقتاً',
      memoryErrorSubtitle: 'تعذر تحديث الذاكرة',
    },
    memoryModal: {
      titleAr: 'الذاكرة',
      titleEn: 'User Memory',
      updatingAr: 'جارٍ التحديث...',
      updatingEn: 'Updating...',
      close: 'إغلاق',
    },
    thinking: {
      thinkingLive: 'جارٍ التفكير...',
      thoughtForPrefix: 'فكّر لمدة',
      thoughtProcess: 'مسار التفكير',
      analyzing: 'جارٍ التحليل...',
    },
    research: {
      researching: 'جارٍ البحث المعمق...',
      researchComplete: 'اكتمل البحث',
      tabProcess: 'مسار البحث',
      tabSources: 'المصادر',
      videoBadge: 'فيديو',
      showMoreSources: (shown, total) => `عرض المزيد من المصادر (${shown} من ${total})`,
      noSourcesYet: 'لم يتم العثور على مصادر بعد.',
      watchOnYoutube: 'المشاهدة على يوتيوب',
      openInYoutube: 'فتح مباشرة في يوتيوب',
      progressCompleted: 'اكتمل البحث المعمق',
      progressInProgress: 'جارٍ تنفيذ البحث المعمق...',
      followLive: 'متابعة التقدم المباشر',
      funnelDiscovered: 'مكتشفة',
      funnelRead: 'مقروءة',
      funnelVerified: 'متحقق من صلتها',
      funnelCited: 'مقتبسة',
      progressLedgerTitle: 'سجل التقدم والأدلة',
    },
    searchWidget: {
      sources: 'المصادر',
      viewMore: (count) => `عرض ${count} إضافية`,
      showLess: 'عرض أقل',
    },
    settingsModal: {
      title: 'النماذج ومفاتيح API',
      subtitle: 'إدارة Ollama السحابي والمحلي والمزودين الرسميين والمزودين المخصصين',
      tabOllama: 'Ollama',
      tabOfficial: 'المزودون الرسميون',
      tabCustom: 'مزودون مخصصون',
      ollamaCloudTab: 'Ollama Cloud',
      ollamaLocalTab: 'Ollama المحلي',
      ollamaCloudSubtitle: 'اجلب النماذج الحية مباشرة أو أضف مفتاح API للتشغيل السحابي',
      ollamaLocalSubtitle: 'اتصل بخادم Ollama على جهازك واجلب النماذج المثبتة بدون مفتاح API',
      ollamaCloudBadge: 'سحابي',
      ollamaLocalBadge: 'محلي',
      credentialsHeading: 'إعدادات Ollama Cloud',
      activePrefix: 'نشط:',
      noKeySet: 'بدون مفتاح',
      apiKeyLabel: 'مفتاح Ollama Cloud API',
      apiKeyPlaceholderUpdate: 'أدخل مفتاحاً جديداً لاستبدال الحالي...',
      apiKeyPlaceholderNew: 'مثال: ollama_live_xxxxxxxxxxxxxxxx...',
      endpointLabel: 'رابط خدمة Ollama Cloud',
      ollamaLocalEndpointLabel: 'رابط خادم Ollama المحلي',
      ollamaLocalEndpointPlaceholder: 'http://localhost:11434/api/chat',
      ollamaLocalNote: 'يعمل عبر جهازك المحلي ولا يستخدم مفتاح Ollama السحابي.',
      saveCredentials: 'حفظ الإعدادات',
      saveLocalEndpoint: 'حفظ الرابط',
      savedSecurely: 'تم الحفظ',
      clearKey: 'حذف المفتاح',
      failedSaveCredentials: 'تعذر حفظ الإعدادات',
      fetchLiveModels: 'جلب النماذج الحية',
      fetchingLiveModels: 'جارٍ الجلب...',
      liveModelsHeading: (count) => `النماذج المتاحة (${count})`,
      addLiveModel: 'إضافة',
      addedToModels: 'مُضاف',
      addCustomModelHeading: 'إضافة نموذج يدوياً',
      modelIdLabel: 'معرّف النموذج *',
      modelIdPlaceholder: 'مثال: llama3.3:70b-cloud',
      modelIdLocalPlaceholder: 'مثال: qwen2.5:14b أو llama3.2',
      displayNameLabel: 'الاسم الظاهر (اختياري)',
      displayNamePlaceholder: 'مثال: Llama 3.3 70B Cloud',
      displayNameLocalPlaceholder: 'مثال: Qwen 2.5 14B (محلي)',
      customEndpointLabel: 'رابط نقطة اتصال مخصصة (اختياري)',
      customEndpointPlaceholder: 'يستخدم رابط Ollama السحابي الافتراضي إذا تُرك فارغاً',
      customEndpointLocalPlaceholder: 'يستخدم رابط Ollama المحلي الافتراضي إذا تُرك فارغاً',
      modelIdRequiredError: 'يرجى إدخال معرّف النموذج',
      addToModelList: 'إضافة النموذج',
      configuredCustomModels: (count) => `نماذج Ollama Cloud (${count})`,
      configuredLocalModels: (count) => `نماذج Ollama المحلي (${count})`,
      appearsInDropdown: 'متاحة في الدردشة',
      noCustomModels: 'لا توجد نماذج مضافة في Ollama Cloud بعد.',
      noLocalModels: 'لا توجد نماذج محلية مضافة بعد.',
      idLabel: 'المعرّف:',
      deleteCustomModel: 'حذف النموذج',
      officialHeading: 'المزودون الرسميون',
      officialSubtitle: 'أضف مفاتيح API، اختر المنطقة المناسبة، واجلب النماذج وافحص الاتصال مباشرة',
      loadingProviders: 'جارٍ تحميل المزودين...',
      envVarLabel: 'متغير البيئة:',
      protocolLabel: 'البروتوكول:',
      baseUrlLabel: 'رابط الخدمة (Base URL)',
      docsLinkLabel: 'وثائق API',
      getApiKeyLabel: 'الحصول على مفتاح API',
      regionPresetLabel: 'المنطقة',
      saveEndpoint: 'حفظ الرابط',
      endpointSaved: 'تم تحديث الرابط',
      testConnection: 'اختبار الاتصال',
      testingConnection: 'جارٍ الاختبار...',
      providerModelsHeading: (count) => `النماذج (${count})`,
      addProviderModelPlaceholder: 'أضف معرّف نموذج...',
      noProviderModels: 'لا توجد نماذج مضافة بعد.',
      saveKeyBtn: 'حفظ المفتاح',
      savingKeyBtn: 'جارٍ الحفظ...',
      configureBtn: 'إعداد',
      customProvidersHeading: 'المزودون المخصصون',
      customProvidersSubtitle: 'اربط أي بوابة متوافقة مع OpenAI أو Anthropic أو Ollama وأدر مفاتيحها ونماذجها',
      addCustomProviderBtn: 'إضافة مزود مخصص',
      createCustomProviderHeading: 'إضافة مزود مخصص',
      providerNameLabel: 'اسم المزود *',
      providerNamePlaceholder: 'مثال: My Gateway أو LiteLLM',
      protocolTypeLabel: 'بروتوكول الاتصال',
      protocolOpenAI: 'OpenAI Compatible',
      protocolAnthropic: 'Anthropic Messages',
      protocolOllama: 'Ollama API',
      providerEndpointLabel: 'رابط نقطة الاتصال (Base URL) *',
      providerEndpointPlaceholder: 'https://api.example.com/v1',
      optionalApiKeyLabel: 'مفتاح API (اختياري)',
      initialModelLabel: 'معرّف النموذج الأولي (اختياري)',
      initialModelPlaceholder: 'مثال: my-model-v1',
      requiresKeyToggle: 'يتطلب مفتاح API للمصادقة',
      createProviderSubmit: 'إنشاء المزود',
      creatingProvider: 'جارٍ الإنشاء...',
      noCustomProviders: 'لم تقم بإضافة أي مزود مخصص بعد.',
      deleteProviderBtn: 'حذف المزود',
      saveProviderChanges: 'حفظ التغييرات',
      editProviderBtn: 'تعديل الإعدادات',
      unsavedChangesConfirm: 'لديك تعديلات غير محفوظة. هل تريد المغادرة وتجاهل التغييرات؟',
      backToList: 'العودة',
      providerIdLabel: 'معرّف المزود (ID)',
      providerIdPlaceholder: 'اختياري (يُولّد تلقائياً مثال: openrouter_gw)',
      providerIdImmutableHint: 'معرّف ثابت لا يتغير بعد الإنشاء',
      providerDescLabel: 'وصف المزود (اختياري)',
      providerDescPlaceholder: 'مثال: بوابة داخلية أو خادم سريع',
      authSectionTitle: 'المصادقة والترويسات',
      authMethodLabel: 'طريقة المصادقة',
      authMethodBearer: 'Bearer Token',
      authMethodXApiKey: 'x-api-key',
      authMethodCustomHeader: 'ترويسة مخصصة',
      authMethodNone: 'بدون مصادقة',
      customAuthHeaderLabel: 'اسم ترويسة المصادقة',
      customHeadersTitle: 'ترويسات HTTP إضافية',
      addHeaderBtn: 'إضافة ترويسة',
      headerNamePlaceholder: 'اسم الترويسة (مثال: HTTP-Referer)',
      headerValuePlaceholder: 'القيمة',
      secretHeaderMaskedHint: 'القيم السرية تُحفظ في الخادم ولا يُعرض منها إلا رمز مختصر.',
      advancedSettingsTitle: 'إعدادات متقدمة ومسارات البروتوكول',
      timeoutLabel: 'مهلة الانتظار (مللي ثانية)',
      timeoutPlaceholder: 'مثال: 60000',
      endpointOverridesTitle: 'تخصيص المسارات (اختياري)',
      modelsPathLabel: 'مسار قائمة النماذج (/models أو /tags)',
      chatPathLabel: 'مسار المحادثة (/chat/completions أو /api/chat)',
      responsesPathLabel: 'مسار Responses (/responses)',
      messagesPathLabel: 'مسار الرسائل (/v1/messages)',
      supportsDiscoveryLabel: 'يدعم جلب النماذج تلقائياً عبر API',
      optionalDocsUrlLabel: 'رابط الوثائق (اختياري)',
      optionalSignupUrlLabel: 'رابط لوحة المفاتيح (اختياري)',
      discoverLocalModelsBtn: 'جلب النماذج المحلية',
      discoveringLocalModelsBtn: 'جارٍ الجلب...',
      localDaemonOffline: 'تعذر الاتصال بخادم Ollama المحلي على هذا الرابط',
      localDaemonEmpty: 'Ollama المحلي يعمل، لكن لا توجد نماذج محمّلة بعد',
      editModelTitle: 'تعديل النموذج',
      rawModelIdHint: 'المعرّف المرسل إلى الـ API (Model ID)',
      displayNameRenameNote: 'يغيّر الاسم الظاهر لك فقط دون تعديل المعرّف المرسل للمزود.',
      modelDescriptionLabel: 'الوصف (اختياري)',
      modelDescriptionPlaceholder: 'مثال: مناسب للبرمجة أو التحليل',
      contextWindowLabel: 'سعة السياق (Tokens)',
      maxOutputTokensLabel: 'الحد الأقصى للمخرجات (Tokens)',
      capabilitiesLabel: 'القدرات (اختياري)',
      capStreaming: 'بث مباشر (Streaming)',
      capTools: 'استدعاء الأدوات (Tools)',
      capVision: 'الرؤية والصور (Vision)',
      capReasoning: 'تفكير منطقي (Reasoning)',
      capJsonMode: 'وضع JSON',
      setDefaultModelBtn: 'تعيين كافتراضي',
      defaultModelBadge: 'افتراضي',
      enableModelLabel: 'تفعيل النموذج',
      disableModelLabel: 'تعطيل النموذج',
      disabledBadge: 'معطّل',
      manualSourceBadge: 'يدوي',
      discoveredSourceBadge: 'تلقائي',
      missingDiscoveryBadge: 'غير موجود بآخر فحص',
      testModelBtn: 'اختبار',
      testingModelBtn: 'جارٍ الفحص...',
      advancedMetadataToggle: 'إعدادات النموذج المتقدمة (الوصف والحدود)',
      saveModelBtn: 'حفظ',
      editModelBtn: 'تعديل',
      configuredProvidersCount: (count) => `المزودون المضافون (${count})`,
      noDefaultModel: 'بدون افتراضي',
      updateApiKeyTitle: 'تحديث أو استبدال مفتاح API',
    },
    subscriptionModal: {
      geminiTitle: 'حد الخطة والحصة في Google Gemini',
      ollamaTitle: 'يتطلب اشتراكاً في Ollama',
      genericTitle: 'يتطلب ترقية الخطة',
      geminiBodyBefore: 'تجاوز النموذج المحدد (',
      geminiBodyAfter: ') حصته الحالية في الخطة المجانية أو يتطلب تفعيل الفوترة في Google AI Studio.',
      ollamaBodyBefore: 'يتطلب النموذج المحدد (',
      ollamaBodyAfter: ') رصيد استخدام أو خطة اشتراك نشطة في Ollama.',
      geminiUpgrade: 'مراجعة خطة وفوترة Google AI',
      ollamaUpgrade: 'ترقية الخطة',
      geminiSource: 'خطة Google Gemini المجانية',
      ollamaSource: 'Ollama · الخطة المجانية',
      suggestedFreeAlt: 'بديل مجاني مقترح',
      freePlan: 'خطة مجانية',
      addAndSwitch: 'إضافة وتبديل',
      availableInList: 'متاح بالفعل في قائمة نماذجك:',
      readyToSwitch: 'جاهز للتبديل فوراً',
      switchNow: 'التبديل الآن',
      maybeLater: 'ربما لاحقاً',
    },
    providerHub: {
      title: 'مركز مزودي الذكاء الاصطناعي المجانيين',
      subtitle: 'دليل مباشر متعدد المزودين، استكشاف حي للنماذج، روابط مفاتيح موثقة، وفحص حالة الاتصال',
      closeAria: 'إغلاق مركز المزودين',
      activeKeylessSummary: (healthy, keyless) => `${healthy} نشط · ${keyless} بدون مفتاح`,
      tabProviders: 'المزودون والمفاتيح',
      tabAnalytics: 'التحليلات',
      tabLogs: 'الطلبات',
      tabSystem: 'النقل والسجل',
      verifyAll: 'فحص جميع المزودين',
      testingAll: 'جارٍ فحص الكل...',
      searchPlaceholder: 'ابحث عن مزود أو نموذج (مثل OVH، Pollinations، Groq، Gemini)...',
      filterAll: 'الكل',
      filterKeyless: 'بدون مفتاح',
      filterKeyRequired: 'مفتاح API',
      filterHealthy: 'نشط',
      loadingProviders: 'جارٍ تحميل المزودين...',
      noMatchingProviders: 'لا يوجد مزودون مطابقون لخيارات البحث.',
      statusPrefix: 'الحالة:',
      notTested: 'لم يُختبر بعد',
      keyPrefix: 'المفتاح',
      showLess: 'عرض أقل',
      moreModels: (count) => `+${count} إضافية`,
      providerDocs: 'وثائق المزود',
      getFreeKey: 'احصل على مفتاح مجاني',
      testLiveTooltip: 'اختبار الاستجابة الحية',
      test: 'اختبار',
      testing: 'جارٍ الاختبار',
      modelsBtn: 'النماذج',
      configureBtn: 'إعداد',
      setKeyBtn: 'إضافة مفتاح',
      totalRequests: 'إجمالي الطلبات',
      successRate: (rate) => `نسبة النجاح: ${rate}%`,
      tokensProcessed: 'الرموز المُعالجة',
      tokensInOut: (inTokens, outTokens) => `داخل ${inTokens} · خارج ${outTokens}`,
      avgLatency: 'متوسط زمن الاستجابة',
      liveGatewayTiming: 'توقيت البوابة المباشر',
      estimatedSavings: 'التوفير التقديري',
      freeTierEndpoints: 'نقاط اتصال الخطة المجانية',
      perfByProvider: 'الأداء حسب المزود',
      directRouting: 'توجيه مباشر للمزودين',
      successPct: (rate) => `النجاح ${rate}%`,
      avgMs: (ms) => `المتوسط ${ms} مللي ثانية`,
      noAnalyticsYet: 'لم تُسجّل طلبات بعد. أرسل رسالة أو شغّل فحص المزودين لعرض الإحصاءات الحية.',
      recentInvocations: 'أحدث الاستدعاءات وتتبع المزودين',
      selectRowInspect: 'اختر صفاً لعرض التفاصيل',
      noRecentCalls: 'لا توجد طلبات مسجلة حديثاً.',
      transportStream: (count) => `بث سجل بوابة النقل (${count} حدث)`,
      liveBuffer: 'سجل مباشر',
      noTransportEvents: 'لم تُسجّل أي أحداث نقل بعد.',
      configureTitle: (name) => `إعداد ${name}`,
      enterApiKeyBefore: 'أدخل مفتاح API الخاص بـ',
      formatPrefix: 'الصيغة:',
      openKeyPage: 'فتح صفحة إنشاء مفتاح API مباشرة',
      apiKeyLabel: 'مفتاح API',
      activePrefix: 'نشط:',
      pasteKeyPlaceholder: 'الصق مفتاح API هنا...',
      clearKey: 'حذف المفتاح',
      saveKey: 'حفظ المفتاح',
      savingSyncing: 'جارٍ الحفظ والمزامنة...',
      keySavedFallback: 'تم حفظ المفتاح بنجاح.',
      keySaveErrorPrefix: 'خطأ:',
      providerModelsHeading: (count) => `نماذج المزود (${count})`,
      fetchLiveModels: 'جلب النماذج الحية',
      fetching: 'جارٍ الجلب...',
      modelsSyncedFallback: 'تمت مزامنة النماذج بنجاح.',
      modelsSyncFailedFallback: 'تعذرت مزامنة النماذج.',
      addCustomModelPlaceholder: (example) => `أضف معرّف نموذج مخصص (مثال: ${example})`,
      customModelAddedFallback: 'تمت إضافة النموذج المخصص.',
      couldNotAddModel: 'تعذرت إضافة النموذج',
      removeModelTooltip: 'إزالة النموذج من القائمة',
      requestHeading: (id) => `الطلب #${id}`,
      providerLabel: 'المزود:',
      statusLabel: 'الحالة:',
      modelLabel: 'النموذج:',
      latencyLabel: 'زمن الاستجابة:',
      tokensInLabel: 'رموز الإدخال:',
      tokensOutLabel: 'رموز الإخراج:',
      errorMessageLabel: 'رسالة الخطأ:',
      executionTraceLabel: 'مسار التنفيذ:',
      stepPrefix: (step) => `الخطوة ${step}:`,
      useModelTooltip: (modelName, providerName) => `استخدام ${modelName} (${providerName})`,
      verifiedOk: (ms) => `متحقق (${ms} مللي ثانية)`,
      testFailed: (err) => `فشل الاختبار: ${err}`,
      unavailable: 'غير متاح',
      errShort: 'خطأ',
      toggleProviderAria: (name) => `تبديل تفعيل ${name}`,
    },
    mermaid: {
      diagram: 'مخطط',
      showPreview: 'عرض المخطط المرئي',
      viewSource: 'عرض شيفرة Mermaid',
      copySource: 'نسخ شيفرة Mermaid',
      downloadDiagram: 'تنزيل المخطط',
      downloadSvg: 'تنزيل SVG',
      downloadPng: 'تنزيل PNG (دقة مضاعفة)',
      expandFullscreen: 'توسيع ملء الشاشة',
      expandDiagram: 'توسيع المخطط',
      collapseDiagram: 'طي المخطط',
      fallbackBanner: 'عرض شيفرة Mermaid المصدرية (تعذر التصيير المباشر للصيغة)',
      zoomOut: 'تصغير',
      resetZoom: 'إعادة ضبط التكبير',
      zoomIn: 'تكبير',
      resetView: 'إعادة ضبط العرض',
      closeFullscreen: 'إغلاق ملء الشاشة (Esc)',
      rendering: (typeLabel) => `جارٍ رسم ${typeLabel}...`,
      preparing: 'جارٍ تجهيز المخطط...',
      lightboxHint: 'اسحب للتحريك · مرّر للتكبير والتصغير · اضغط Esc للإغلاق',
    },
    dataTable: {
      title: 'جدول البيانات',
      copyTooltip: 'نسخ الجدول بصيغة Markdown',
      exportTooltip: 'تصدير الجدول',
      fullscreenTooltip: 'ملء الشاشة',
      closeFullscreenTooltip: 'إغلاق ملء الشاشة (Esc)',
    },
    markdown: {
      document: 'مستند',
      pdfDocument: 'مستند PDF',
      wordDocument: 'مستند Word',
      spreadsheetData: 'جدول بيانات',
      presentation: 'عرض تقديمي',
      researchPaper: 'ورقة بحثية',
      fromDomain: (typeLabel, domain) => `${typeLabel} من ${domain}`,
      downloaded: 'تم التنزيل',
      downloadType: (typeLabel) => `تنزيل ${typeLabel}`,
      copyCode: 'نسخ الشيفرة',
      downloadAsExt: (ext) => `تنزيل بصيغة .${ext}`,
      watchOnYoutube: 'المشاهدة على يوتيوب',
      videoThumbnail: 'معاينة الفيديو',
    },
    agent: {
      modeChat: 'محادثة',
      modeDeepResearch: 'بحث معمق',
      modeAgent: 'الوكيل',
      agentGoalPlaceholder: 'صف المهمة للوكيل (استخدم @ للملفات و / للمهارات)...',
      workspaceLabel: 'مساحة العمل:',
      noWorkspaceSelected: 'بدون مساحة عمل نشطة',
      addWorkspaceBtn: 'إضافة مساحة عمل',
      workspacePathPlaceholder: 'المسار على لينكس (مثال: /home/user/project)',
      workspaceNamePlaceholder: 'الاسم (اختياري)',
      readOnlyLabel: 'للقراءة فقط',
      approvalModeLabel: 'الموافقة:',
      approvalStrict: 'صارم',
      approvalSmart: 'ذكي',
      approvalAutonomous: 'تلقائي',
      sandboxReady: 'بيئة bwrap المعزولة جاهزة',
      sandboxDisabled: 'تنفيذ الأوامر معطّل',
      localizeExecutionReason: (rawReason) => {
        const msg = String(rawReason || '').trim();
        if (!msg) return '';
        if (/uid=0\s*\(root\)|running as uid=0/i.test(msg)) {
          return 'تم تعطيل تنفيذ الأوامر حمايةً للنظام لأن الخادم يعمل بصلاحيات الجذر (uid=0 root). للتشغيل الآمن على لينكس، شغّل LORPH كمستخدم عادي غير جذري مع أداة bubblewrap (bwrap).';
        }
        if (/bubblewrap \(bwrap\) is not installed/i.test(msg)) {
          return 'تم تعطيل تنفيذ الأوامر لأن أداة العزل bubblewrap (bwrap) غير مثبتة في هذه البيئة. ثبّتها على لينكس بالأمر: sudo apt update && sudo apt install -y bubblewrap';
        }
        const platformMatch = msg.match(/detected platform:\s*([^)]+)\)/i);
        if (/requires Linux \+ bubblewrap/i.test(msg)) {
          const plat = platformMatch ? platformMatch[1].trim() : '';
          return plat
            ? `التنفيذ المعزول محلياً يتطلب نظام لينكس مع bubblewrap (النظام المكتشف حالياً: ${plat}).`
            : 'التنفيذ المعزول محلياً يتطلب نظام لينكس مع أداة bubblewrap.';
        }
        if (/^bubblewrap active/i.test(msg)) {
          return msg.replace(/^bubblewrap active/i, 'بيئة bubblewrap المعزولة نشطة');
        }
        if (/isolated worker/i.test(msg)) {
          return 'وضع العامل المعزول نشط: تُنفّذ الأوامر بصلاحيات محدودة (uid=65534) مع طلب موافقات الأمان عند الحاجة.';
        }
        if (/supervised/i.test(msg)) {
          return 'الوضع الإشرافي نشط: يتطلب تنفيذ الأوامر موافقة صريحة منك قبل التشغيل.';
        }
        return msg;
      },
      toolsVerified: 'استدعاء الأدوات مدعوم',
      toolsUnverified: 'دعم الأدوات غير مؤكد',
      toolsUnsupported: 'وضع محرك LORPH للأدوات',
      changesBtn: (count) => `التغييرات (${count})`,
      taskPlanTitle: 'خطة التنفيذ',
      planRevision: (version) => `الإصدار ${version}`,
      stepProgress: (step, max) => `الخطوة ${step} من ${max}`,
      dependenciesLabel: 'يعتمد على:',
      toolsLabel: 'الأدوات:',
      subtasksTitle: 'المهام الفرعية',
      statusPlanning: 'جارٍ التخطيط',
      statusRunning: 'قيد التنفيذ',
      statusWaitingModel: 'بانتظار استجابة النموذج',
      statusWaitingTool: 'جارٍ تنفيذ الأداة',
      statusRecovering: 'جارٍ الاستئناف',
      statusAwaitingApproval: 'بانتظار الموافقة',
      statusPaused: 'متوقف مؤقتاً',
      statusInterrupted: 'انقطع التشغيل',
      statusCompleted: 'مكتمل',
      statusFailed: 'فشل',
      statusCancelled: 'أُلغي',
      taskPending: 'معلّق',
      taskInProgress: 'قيد العمل',
      taskCompleted: 'مكتمل',
      taskNeedHelp: 'يحتاج تدخلاً',
      taskFailed: 'فشل',
      taskCancelled: 'ملغى',
      priorityHigh: 'أولوية عالية',
      priorityMedium: 'متوسطة',
      priorityLow: 'منخفضة',
      approvalRequiredTitle: 'مطلوب موافقتك لتنفيذ الإجراء',
      riskTierLabel: 'مستوى الخطورة:',
      targetPathsLabel: 'المسارات المستهدفة:',
      diffPreviewLabel: 'معاينة التعديلات:',
      approvalNotePlaceholder: 'ملاحظة اختيارية للقرار...',
      approveBtn: 'موافقة وتنفيذ',
      denyBtn: 'رفض',
      terminalTitle: 'الطرفية المعزولة',
      exitCodeLabel: 'رمز الخروج:',
      artifactSavedLabel: 'حُفظ المخرج الكامل في:',
      pauseBtn: 'إيقاف مؤقت',
      resumeBtn: 'استئناف',
      cancelBtn: 'إيقاف',
      inspectDiffsBtn: 'مراجعة التعديلات',
      rollbackBtn: 'التراجع عن تعديلات التشغيل',
      rollbackConfirm: 'تأكيد التراجع واستعادة الملفات؟',
      rollbackSuccess: (count) => `تمت استعادة ${count} ملفات بنجاح.`,
      diffModalTitle: 'مراجعة تغييرات مساحة العمل',
      noDiffsYet: 'لم يُعدّل الوكيل أي ملفات في هذا التشغيل بعد.',
      gitStatusTitle: 'حالة Git',
      mentionFilesTitle: 'ملفات مساحة العمل',
      mentionSkillsTitle: 'المهارات المثبتة',
      tabWorkspaces: 'مساحات العمل',
      tabMcp: 'خوادم MCP',
      tabSkills: 'المهارات',
      workspacesHeading: 'مساحات العمل المصرح بها',
      workspacesSubtitle: 'حدد المجلدات التي يُسمح للوكيل بقراءتها أو تعديلها محلياً على جهازك',
      noWorkspaces: 'لا توجد مساحات عمل مسجلة بعد.',
      activateWorkspace: 'تعيين كنشطة',
      activeWorkspaceBadge: 'نشطة',
      mcpHeading: 'خوادم بروتوكول MCP',
      mcpSubtitle: 'أدر خوادم MCP المحلية (stdio) أو البعيدة (HTTP/SSE) ومستوى صلاحياتها',
      mcpNamePlaceholder: 'اسم الخادم (مثال: GitHub Docs)',
      mcpCommandPlaceholder: 'الأمر (مثال: npx)',
      mcpArgsPlaceholder: 'المعاملات مفصولة بمسافة (مثال: -y @modelcontextprotocol/server-filesystem /tmp)',
      mcpEnvKeysPlaceholder: 'أسماء متغيرات البيئة المسموحة (مفصولة بفاصلة)',
      mcpUrlPlaceholder: 'رابط الخادم (مثال: http://127.0.0.1:4000/mcp)',
      mcpConnectBtn: 'اتصال',
      mcpDisconnectBtn: 'قطع الاتصال',
      mcpNoServers: 'لم يتم تسجيل أي خادم MCP بعد.',
      skillsHeading: 'مهارات الوكيل (SKILL.md)',
      skillsSubtitle: 'تُكتشف تلقائياً من .lorph/skills و .skills وتُحمّل تعليماتها عند الحاجة فقط',
      skillsRediscoverBtn: 'إعادة فحص المهارات',
      skillsNoFound: 'لم يتم العثور على ملفات SKILL.md في مساحة العمل النشطة أو ~/.lorph/skills.',
      skillAllowScripts: 'السماح بتشغيل السكربتات',
      skillHasScripts: 'يحتوي سكربتات',
      browseLinuxFsBtn: 'تصفح نظام لينكس…',
      fsBrowserTitle: 'مستعرض الملفات',
      fsRootsTitle: 'الوصول السريع',
      fsShowHidden: 'إظهار المخفية (.dotfiles)',
      fsSelectFolder: 'اختيار المجلد',
      fsSelectFile: 'إضافة الملف للسياق',
      fsOpenFile: 'معاينة',
      fsLoadMore: 'عرض المزيد',
      fsPermissionDenied: 'تم رفض الوصول من نظام التشغيل',
      fsEmptyDir: 'المجلد فارغ',
      fsBackBtn: 'رجوع',
      fsUpBtn: 'المجلد الأعلى',
      fsExitFullBtn: 'إغلاق',
      fileViewerBackBtn: 'رجوع',
      fsNewFolderPlaceholder: 'اسم المجلد الجديد...',
      fsCreateFolderBtn: 'إنشاء مجلد',
      fsPathPlaceholder: 'أدخل مسار لينكس (مثال: /home/kali/projects)...',
      fileViewerTitle: 'معاينة الملف',
      fileViewerLines: (start, end, total) => `الأسطر ${start}–${end} من ${total}`,
      fileViewerLoadMore: 'تحميل الأسطر التالية',
      fileViewerLoadPrev: 'تحميل الأسطر السابقة',
      fileViewerSearchPlaceholder: 'بحث داخل الملف...',
      fileViewerJumpLinePlaceholder: 'سطر #',
      fileViewerJumpBtn: 'انتقال',
      fileViewerNoMatches: 'لا توجد نتائج',
      fileViewerBinaryNotice: 'هذا ملف ثنائي (Binary) ولا يمكن عرضه كنص.',
      fileViewerWrapLines: 'التفاف الأسطر',
      selectedContextCount: (count) => `${count} محدد للمهمة`,
      workspaceTaskCheckboxHint: 'تحديد لمهمة الوكيل الحالية',
      primaryWorkspaceTag: 'أساسي',
      fileWorkspaceTag: 'ملف',
      folderWorkspaceTag: 'مجلد',
      noWorkspaceNeededHint: 'يمكن القراءة والاستكشاف بدون مساحة عمل؛ أضف مجلداً أو ملفاً للتعديل',
      tierWorkspaceWrite: 'المستوى 2 · تعديل داخل مساحة العمل',
      tierExternalWrite: 'المستوى 3 · كتابة خارجية في نظام الملفات',
      tierElevatedExec: 'المستوى 4 · أمر نظام بصلاحيات مرتفعة (pkexec)',
      elevatedAuthHint: 'يتطلب هذا الأمر مصادقة نظام التشغيل عبر نافذة polkit/pkexec عند التنفيذ — لا يتم حفظ أي كلمة مرور داخل LORPH.',
      toolHealthTitle: 'جاهزية الأدوات والمزودين',
      toolHealthCount: (ready, total) => `${ready}/${total} جاهز`,
      toolReady: 'جاهز',
      toolNeedsSetup: 'يحتاج إعداد',
      toolUnsupported: 'غير مدعوم',
      toolRequiresWorkspace: 'يتطلب مساحة عمل',
      toolRequiresConfig: 'يتطلب إعداد',
      toolRequiresApproval: 'يتطلب موافقة',
      toolRuntimeFailure: 'عطل تشغيل',
      toolUninstalled: 'غير مثبت',
      toolRegistered: 'مسجل',
      toolVerifyLiveBtn: 'اختبار الأدوات الآن',
      toolVerifyRunning: 'جارٍ الاختبار...',
      toolVerifyPassed: 'يدعم استدعاء الأدوات فعلياً',
      toolVerifyFailed: 'تعذر التحقق من استدعاء الأدوات',
      toolVerifyRateLimited: (seconds) =>
        seconds && seconds > 0
          ? `المزود وصل لحد الطلبات المؤقت (HTTP 429) — انتظر ${seconds} ثوانٍ ثم أعد المحاولة أو جرّب مزوداً آخر.`
          : 'المزود وصل لحد الطلبات المؤقت (HTTP 429) — انتظر لحظات ثم أعد المحاولة أو جرّب مزوداً آخر.',
      mcpReconnectBtn: 'إعادة اتصال',
      mcpReconnectAllBtn: 'إعادة اتصال الكل',
      pinnedTasksTitle: 'المهام',
      pinnedTasksProgress: (done, total) => `${done}/${total} مكتمل`,
      skillsInstallBtn: 'تثبيت مهارة جديدة',
      skillsInspectBtn: 'فحص المهارة قبل التثبيت',
      skillsApproveInstallBtn: 'الموافقة والتثبيت',
      skillsSourceLabel: 'مصدر المهارة (مسار محلي، أرشيف .tar.gz/.zip، مستودع Git، أو رابط SKILL.md)',
      skillsSourceAuto: 'كشف تلقائي',
      skillsSourceLocal: 'مسار محلي',
      skillsSourceArchive: 'أرشيف (.tar.gz / .zip)',
      skillsSourceGit: 'رابط Git',
      skillsSourceUrl: 'رابط مباشر (SKILL.md)',
      skillsRiskFindings: 'نتائج الفحص الأمني',
      skillsValidationPassed: 'تم التحقق من صحة المهارة',
      skillsValidationFailed: 'توجد أخطاء في بنية المهارة',
      skillsUpdateBtn: 'تحديث',
      skillsValidateBtn: 'تحقق',
      skillsUninstallBtn: 'إزالة',
      skillsScopeUser: 'المستخدم (~/.lorph/skills)',
      skillsScopeWorkspace: 'مساحة العمل (.lorph/skills)',
      skillsManageBtn: 'إدارة المهارات',
      skillsNoScripts: 'تعليمات فقط (بدون سكربتات)',
      mentionLinuxFsTitle: 'ملفات ومجلدات لينكس',
      mentionWorkspaceTab: 'مساحة العمل',
      mentionOsTab: 'نظام لينكس',
      mentionSelectItem: 'إدراج',
      mentionOpenDir: 'فتح المجلد',
      actRead: 'قراءة',
      actEdited: 'تعديل',
      actCreated: 'إنشاء',
      actDeleted: 'حذف',
      actTerminal: 'طرفية',
      actSearch: 'بحث ويب',
      actProjectSearch: 'بحث في المشروع',
      actMatchesCount: (matches, files) => `${matches} نتيجة في ${files} ملف`,
      actAnalysis: 'تحليل',
      actTool: 'أداة',
      actApproval: 'موافقة',
      actWarning: 'تحذير',
      actRetry: 'إعادة محاولة',
      actShowMoreReads: (count) => `عرض ${count} قراءة إضافية`,
      actCollapseReads: 'طي القراءات',
      actExpandAll: 'توسيع الكل',
      actCollapseAll: 'طي الكل',
      actSourcesRead: (count) => `قرأ ${count} صفحات`,
      actPartialPreserved: 'تم الحفاظ على المخرجات الجزئية بعد انقطاع البث.',
      actElevatedBadge: 'صلاحيات مرتفعة (pkexec)',
      workingThroughSteps: 'العمل على الخطوات',
      thoughtForDuration: (duration) => `فكّر لمدة ${duration}`,
      runningForLabel: 'يعمل منذ',
      ranForLabel: 'استغرق',
      actLookedThroughProject: 'تفحّص بنية المشروع',
      actReadGroup: (count) => `قرأ ${formatArabicCount(count, 'ملف', 'ملفين', 'ملفات', 'ملفاً')}`,
      actCreatedGroup: (count) => `أنشأ ${formatArabicCount(count, 'ملف', 'ملفين', 'ملفات', 'ملفاً')}`,
      actEditedGroup: (count) => `عدّل ${formatArabicCount(count, 'ملف', 'ملفين', 'ملفات', 'ملفاً')}`,
      actSearchedWebSummary: (count) => `جُلب ${formatArabicCount(count, 'نتيجة', 'نتيجتين', 'نتائج', 'نتيجة')}`,
      actSourcesInclude: 'المصادر تشمل:',
      actAndMore: (count) => `و${count} أخرى`,
      actThinkingLive: 'جارٍ التنفيذ والتحليل...',
      progressLedgerTitle: 'سجل التقدم والأدلة',
      sandboxBlockedLabel: 'محظور أمنياً (uid=0 أو غياب bwrap)',
      approveRememberRunBtn: 'موافقة وتذكر لهذه المهمة',
      approveRememberFolderBtn: 'موافقة وتذكر للمجلد',
      editGoalTooltip: 'تعديل المهمة وإعادة إرسالها',
      retryRunTooltip: 'إعادة توليد رد الوكيل',
      copyOutputTooltip: 'نسخ رد الوكيل',
      liveWorkspaceTitle: 'مساحة العرض الحية التفاعلية',
      liveExpandBtn: 'توسيع العرض',
      liveCollapseBtn: 'طي العرض',
      liveTabBrowser: 'المتصفح الحي',
      liveTabThree: 'مشهد 3D',
      liveTabGraph: 'بنية الكود والأثر',
      liveTabSitemap: 'خريطة الموقع والتدفق',
      takeControlBtn: 'استلام التحكم',
      returnControlBtn: 'إعادة التحكم للوكيل',
      humanControlActiveBadge: 'التحكم بيدك — الوكيل متوقف مؤقتاً',
      threeModeText: 'Text-to-Three.js (تركيب من النص)',
      threeModeImg2three: 'Img2threejs (إعادة بناء إجرائية procedural-generic)',
      img2threeSourceLabel: 'مصدر الصورة:',
      img2threeLicenseLabel: 'حالة الترخيص:',
      img2threeOcclusionLabel: 'حدود البناء أحادي الصورة:',
      graphExtractedLabel: 'مستخرج AST',
      graphInferredLabel: 'مستنتج',
      graphBlastRadiusLabel: 'نطاق التأثير',
      sitemapRefreshBtn: 'تحديث الخريطة',
      sitemapExcludedSecretsLabel: (count) => `ملفات حساسة مستبعدة أمنياً: ${count}`,
      componentMatrixTitle: 'مصفوفة تكامل المهارات والمحركات في LORPH',
      sandboxIsolatedWorker: 'Isolated Worker',
      sandboxIsolatedWorkerFull: 'Isolated Worker (uid=65534 + Approvals)',
      sandboxSupervised: 'Supervised',
      sandboxSupervisedFull: 'Supervised Mode (Strict Approvals)',
      toggleOn: 'مفعّل',
      toggleOff: 'معطّل',
      startingAgentRun: 'جارٍ بدء تشغيل الوكيل...',
      liveMaximizeBtn: 'تكبير العرض',
      liveRestoreBtn: 'إعادة الحجم',
      liveRetryStreamBtn: 'إعادة الاتصال بالبث',
      liveOpenNewTabBtn: 'فتح في نافذة',
      loadingThreeViewport: 'جارٍ تحميل عارض Three.js ثلاثي الأبعاد...',
      graphFilterAll: 'الكل',
      graphDirectLabel: 'مباشر',
      graphTransitiveLabel: 'غير مباشر',
      graphImpactedRoutesLabel: 'المسارات المتأثرة',
      ledgerBlockedLabel: 'محظور',
      ledgerWarnLabel: 'تحذير',
      localizeBrowserActivity: (raw) => {
        const s = String(raw || '').trim();
        if (!s) return '';
        if (/^starting agent run/i.test(s)) return 'جارٍ بدء تشغيل الوكيل...';
        if (/^initializing task & sandbox checks/i.test(s)) return 'تهيئة المهمة وفحص بيئة التشغيل';
        if (/^continuing from step\s+/i.test(s)) return s.replace(/^continuing from step\s+/i, 'استئناف من الخطوة ');
        if (/^run completed$/i.test(s)) return 'اكتملت المهمة';
        if (/^blocked:\s*/i.test(s)) return s.replace(/^blocked:\s*/i, 'تم حظر: ');
        if (/^human user holds browser control/i.test(s)) return 'التحكم اليدوي بيدك — تم إيقاف الوكيل مؤقتاً';
        if (/^control returned to lorph agent/i.test(s)) return 'تمت إعادة التحكم إلى وكيل LORPH';
        if (/^initializing playwright browser session/i.test(s)) return 'جارٍ تهيئة جلسة المتصفح الحي...';
        if (/^browser session closed/i.test(s)) return 'تم إغلاق جلسة المتصفح';
        if (/security verification\s*\/\s*cloudflare/i.test(s)) {
          return 'تم اكتشاف تحقّق أمني (Cloudflare). أُوقف التحكم التلقائي — يرجى إكمال التحقق يدوياً ثم الضغط على "إعادة التحكم للوكيل".';
        }
        if (/captcha challenge detected/i.test(s)) {
          return 'تم اكتشاف تحدي CAPTCHA. أُوقف التحكم التلقائي — يرجى حلّ التحقق يدوياً ثم الضغط على "إعادة التحكم للوكيل".';
        }
        if (/website blocked automated access/i.test(s)) {
          return 'حظر الموقع الوصول التلقائي (403 / تم الحجب). يمكنك فحصه يدوياً أو تجربة مصدر عام بديل.';
        }
        const pwOpening = s.match(/^playwright\s+[—-]\s+opening\s+(.+)$/i);
        if (pwOpening) return `المتصفح — فتح ${pwOpening[1]}`;
        const pwNav = s.match(/^playwright\s+[—-]\s+navigating to\s+(.+)$/i);
        if (pwNav) return `المتصفح — الانتقال إلى ${pwNav[1]}`;
        const pwFill = s.match(/^playwright\s+[—-]\s+filling\s+(.+)$/i);
        if (pwFill) return `المتصفح — تعبئة الحقل ${pwFill[1]}`;
        const pwClick = s.match(/^playwright\s+[—-]\s+clicking\s+(.+)$/i);
        if (pwClick) return `المتصفح — النقر على ${pwClick[1]}`;
        if (/^playwright\s+[—-]\s+typing text/i.test(s)) return 'المتصفح — كتابة نص';
        if (/^playwright\s+[—-]\s+capturing viewport screenshot/i.test(s)) return 'المتصفح — التقاط لقطة شاشة';
        if (/^playwright\s+[—-]\s+capturing accessibility snapshot/i.test(s)) return 'المتصفح — التقاط بنية الصفحة';
        if (/^playwright\s+[—-]\s+listing open tabs/i.test(s)) return 'المتصفح — جلب قائمة التبويبات المفتوحة';
        if (/^playwright\s+[—-]\s+reloading page/i.test(s)) return 'المتصفح — إعادة تحميل الصفحة';
        if (/^playwright\s+[—-]\s+navigating back/i.test(s)) return 'المتصفح — الرجوع للصفحة السابقة';
        if (/^playwright\s+[—-]\s+navigating forward/i.test(s)) return 'المتصفح — التقدم للصفحة التالية';
        if (/^playwright\s+[—-]\s+closing tab/i.test(s)) return 'المتصفح — إغلاق التبويب';
        const pwTabSel = s.match(/^playwright\s+[—-]\s+switching to tab\s+(\d+)/i);
        if (pwTabSel) return `المتصفح — التبديل إلى التبويب ${pwTabSel[1]}`;
        if (/^playwright\s+[—-]\s+opening new tab/i.test(s)) return 'المتصفح — فتح تبويب جديد';
        const pwScroll = s.match(/^playwright\s+[—-]\s+scrolling\s+(up|down)/i);
        if (pwScroll) return `المتصفح — التمرير ${pwScroll[1].toLowerCase() === 'up' ? 'للأعلى' : 'للأسفل'}`;
        return s;
      },
    },
  },
  en: {
    langName: 'English',
    switchToLabel: 'عربي',
    switchTooltip: 'Switch to Arabic',
    common: {
      close: 'Close',
      cancel: 'Cancel',
      done: 'Done',
      save: 'Save',
      delete: 'Delete',
      add: 'Add',
      copy: 'Copy',
      copied: 'Copied',
      export: 'Export',
      refresh: 'Refresh',
      custom: 'Custom',
      source: 'Source',
      loading: 'Loading...',
    },
    topBar: {
      collapseSidebar: 'Collapse Sidebar',
      openSidebar: 'Open Chat History & Memory',
      freeProviders: 'Free LLM Providers',
      freeProvidersTooltip: 'Manage Free LLM Providers, Keys & Health',
      settingsMenu: 'Settings and Menu',
    },
    guestMenu: {
      freeProviders: 'Free LLM Providers',
      modelsAndKeys: 'Models & API Keys',
      links: 'Links',
    },
    chat: {
      you: 'You',
      askAnything: 'Ask anything...',
      disclaimer: 'Lorph can make mistakes. Check important info.',
      attachFile: 'Attach file',
      deepShort: 'Deep Research',
      deepFull: 'Deep Research',
      deepActiveTooltip: 'Deep Research active (click to switch to fast chat)',
      deepInactiveTooltip: 'Enable Deep Research',
      selectModel: 'Select Model',
      providers: 'Providers',
      manage: 'Manage',
      searchingWeb: 'Searching web & analyzing sources...',
      readingFiles: 'Reading files...',
      related: 'Related',
      editMessage: 'Edit Message',
      editPlaceholder: 'Edit your message...',
      copyMessage: 'Copy message',
      editMessageTooltip: 'Edit message',
      retryResponse: 'Retry response',
      exportResponse: 'Export response',
      exportMarkdown: 'Markdown (.md)',
      exportPlainText: 'Plain Text (.txt)',
      exportHtml: 'HTML (.html)',
      exportPdf: 'PDF Document (.pdf)',
      suggestedGeminiAlt: 'Suggested Free Google Gemini Alternative',
      suggestedOllamaAlt: 'Suggested Free Alternative from Ollama',
      freePlan: 'Free Plan',
      availableInModels: 'Available in your models list',
      addAndSwitch: 'Add & Switch',
      switch: 'Switch',
      emptyResponseTitle: 'Empty Model Response',
      emptyResponseBody: 'The selected model did not emit any text tokens. Please retry or choose another model.',
      connectionErrorTitle: 'Connection Error',
      fileReadError: '[System: Error reading files]',
    },
    sidebar: {
      ariaLabel: 'Chat History Sidebar',
      newChat: 'New Chat',
      closeSidebar: 'Close Sidebar',
      searchPlaceholder: 'Search chats...',
      clearSearch: 'Clear search',
      groupSaved: 'Saved',
      groupToday: 'Today',
      groupYesterday: 'Yesterday',
      groupLastWeek: 'Previous 7 Days',
      groupEarlier: 'Earlier',
      noMatchingChats: 'No matching chats',
      noSavedChats: 'No saved conversations yet',
      emptyStateHint: 'Start a new conversation to see it here.',
      saveTitle: 'Save title',
      deleteConfirm: 'Delete chat?',
      cancelDelete: 'Cancel delete',
      analyzingIntent: 'Naming chat...',
      unsaveSession: 'Unsave session',
      saveSession: 'Save / pin session',
      renameChat: 'Rename chat',
      deleteChat: 'Delete chat',
      memoryTitle: 'Memory',
      memoryTooltip: 'View cross-model User Memory dossier',
      memoryUpdating: 'Updating dossier...',
      memoryQueued: 'Queued for update...',
      memoryWaitingCapacity: 'Waiting for provider capacity...',
      memoryRetryScheduled: 'Retry scheduled...',
      memoryEmptySubtitle: 'Cross-model profile',
      memoryPausedSubtitle: 'Memory paused',
      memoryErrorSubtitle: 'Memory update error',
    },
    memoryModal: {
      titleAr: 'الذاكرة',
      titleEn: 'User Memory',
      updatingAr: 'جارٍ التحديث...',
      updatingEn: 'Updating...',
      close: 'Close',
    },
    thinking: {
      thinkingLive: 'Thinking...',
      thoughtForPrefix: 'Thought for',
      thoughtProcess: 'Thought process',
      analyzing: 'Analyzing...',
    },
    research: {
      researching: 'Researching...',
      researchComplete: 'Research Complete',
      tabProcess: 'Research Process',
      tabSources: 'Sources',
      videoBadge: 'Video',
      showMoreSources: (shown, total) => `Show more sources (${shown} of ${total})`,
      noSourcesYet: 'No sources found yet.',
      watchOnYoutube: 'Watch on YouTube',
      openInYoutube: 'Open directly in YouTube',
      progressCompleted: 'Deep Research Completed',
      progressInProgress: 'Deep Research in progress...',
      followLive: 'Follow live',
      funnelDiscovered: 'Discovered',
      funnelRead: 'Read',
      funnelVerified: 'Verified',
      funnelCited: 'Cited',
      progressLedgerTitle: 'Progress & Evidence Ledger',
    },
    searchWidget: {
      sources: 'Sources',
      viewMore: (count) => `View ${count} more`,
      showLess: 'Show Less',
    },
    settingsModal: {
      title: 'Models & API Keys',
      subtitle: 'Manage Ollama Cloud & Local, official providers, and custom gateways',
      tabOllama: 'Ollama',
      tabOfficial: 'Official Providers',
      tabCustom: 'Custom Providers',
      ollamaCloudTab: 'Ollama Cloud',
      ollamaLocalTab: 'Ollama Local',
      ollamaCloudSubtitle: 'Fetch live models right away or save an API key for Cloud chat',
      ollamaLocalSubtitle: 'Connect to Ollama running on your machine and fetch installed models',
      ollamaCloudBadge: 'Cloud',
      ollamaLocalBadge: 'Local',
      credentialsHeading: 'Ollama Cloud Settings',
      activePrefix: 'Active:',
      noKeySet: 'No Key',
      apiKeyLabel: 'Ollama Cloud API Key',
      apiKeyPlaceholderUpdate: 'Enter a new key to replace the current one...',
      apiKeyPlaceholderNew: 'e.g. ollama_live_xxxxxxxxxxxxxxxx...',
      endpointLabel: 'Ollama Cloud URL',
      ollamaLocalEndpointLabel: 'Local Ollama URL',
      ollamaLocalEndpointPlaceholder: 'http://localhost:11434/api/chat',
      ollamaLocalNote: 'Runs against your local instance and never attaches your Cloud API key.',
      saveCredentials: 'Save Settings',
      saveLocalEndpoint: 'Save URL',
      savedSecurely: 'Saved',
      clearKey: 'Clear Key',
      failedSaveCredentials: 'Failed to save settings',
      fetchLiveModels: 'Fetch Live Models',
      fetchingLiveModels: 'Fetching...',
      liveModelsHeading: (count) => `Available Models (${count})`,
      addLiveModel: 'Add',
      addedToModels: 'Added',
      addCustomModelHeading: 'Add Model Manually',
      modelIdLabel: 'Model ID *',
      modelIdPlaceholder: 'e.g. llama3.3:70b-cloud',
      modelIdLocalPlaceholder: 'e.g. qwen2.5:14b or llama3.2',
      displayNameLabel: 'Display Name (Optional)',
      displayNamePlaceholder: 'e.g. Llama 3.3 70B Cloud',
      displayNameLocalPlaceholder: 'e.g. Qwen 2.5 14B (Local)',
      customEndpointLabel: 'Custom Endpoint URL (Optional)',
      customEndpointPlaceholder: 'Defaults to Ollama Cloud URL if empty',
      customEndpointLocalPlaceholder: 'Defaults to Local Ollama URL if empty',
      modelIdRequiredError: 'Please enter a model ID',
      addToModelList: 'Add Model',
      configuredCustomModels: (count) => `Ollama Cloud Models (${count})`,
      configuredLocalModels: (count) => `Ollama Local Models (${count})`,
      appearsInDropdown: 'Available in chat',
      noCustomModels: 'No Ollama Cloud models added yet.',
      noLocalModels: 'No local Ollama models added yet.',
      idLabel: 'ID:',
      deleteCustomModel: 'Delete model',
      officialHeading: 'Official Providers',
      officialSubtitle: 'Configure API keys, select a region preset, fetch models, and test connections',
      loadingProviders: 'Loading providers...',
      envVarLabel: 'ENV:',
      protocolLabel: 'Protocol:',
      baseUrlLabel: 'Base Endpoint URL',
      docsLinkLabel: 'API Docs',
      getApiKeyLabel: 'Get API Key',
      regionPresetLabel: 'Region',
      saveEndpoint: 'Save URL',
      endpointSaved: 'URL updated',
      testConnection: 'Test Connection',
      testingConnection: 'Testing...',
      providerModelsHeading: (count) => `Models (${count})`,
      addProviderModelPlaceholder: 'Add model ID...',
      noProviderModels: 'No models added yet.',
      saveKeyBtn: 'Save Key',
      savingKeyBtn: 'Saving...',
      configureBtn: 'Configure',
      customProvidersHeading: 'Custom Providers',
      customProvidersSubtitle: 'Connect any OpenAI, Anthropic, or Ollama compatible gateway with its own keys and models',
      addCustomProviderBtn: 'Add Custom Provider',
      createCustomProviderHeading: 'Add Custom Provider',
      providerNameLabel: 'Provider Name *',
      providerNamePlaceholder: 'e.g. My Gateway or LiteLLM',
      protocolTypeLabel: 'API Protocol',
      protocolOpenAI: 'OpenAI Compatible',
      protocolAnthropic: 'Anthropic Messages',
      protocolOllama: 'Ollama API',
      providerEndpointLabel: 'Endpoint Base URL *',
      providerEndpointPlaceholder: 'https://api.example.com/v1',
      optionalApiKeyLabel: 'API Key (Optional)',
      initialModelLabel: 'Initial Model ID (Optional)',
      initialModelPlaceholder: 'e.g. my-model-v1',
      requiresKeyToggle: 'Requires API Key for authentication',
      createProviderSubmit: 'Create Provider',
      creatingProvider: 'Creating...',
      noCustomProviders: 'No custom providers added yet.',
      deleteProviderBtn: 'Delete Provider',
      saveProviderChanges: 'Save Changes',
      editProviderBtn: 'Edit Settings',
      unsavedChangesConfirm: 'You have unsaved changes. Leave and discard changes?',
      backToList: 'Back',
      providerIdLabel: 'Provider ID',
      providerIdPlaceholder: 'Optional slug (auto-generated if empty)',
      providerIdImmutableHint: 'Fixed identifier that cannot change after creation',
      providerDescLabel: 'Description (Optional)',
      providerDescPlaceholder: 'e.g. Internal proxy or dedicated inference host',
      authSectionTitle: 'Authentication & Headers',
      authMethodLabel: 'Auth Method',
      authMethodBearer: 'Bearer Token',
      authMethodXApiKey: 'x-api-key',
      authMethodCustomHeader: 'Custom Header',
      authMethodNone: 'No Auth',
      customAuthHeaderLabel: 'Auth Header Name',
      customHeadersTitle: 'Custom HTTP Headers',
      addHeaderBtn: 'Add Header',
      headerNamePlaceholder: 'Header Name (e.g. HTTP-Referer)',
      headerValuePlaceholder: 'Value',
      secretHeaderMaskedHint: 'Secret values stay on the server and appear masked.',
      advancedSettingsTitle: 'Advanced Settings & Protocol Paths',
      timeoutLabel: 'Request Timeout (ms)',
      timeoutPlaceholder: 'e.g. 60000',
      endpointOverridesTitle: 'Path Overrides (Optional)',
      modelsPathLabel: 'Models Path (/models or /tags)',
      chatPathLabel: 'Chat Path (/chat/completions or /api/chat)',
      responsesPathLabel: 'Responses Path (/responses)',
      messagesPathLabel: 'Messages Path (/v1/messages)',
      supportsDiscoveryLabel: 'Supports live model fetching via API',
      optionalDocsUrlLabel: 'Docs URL (Optional)',
      optionalSignupUrlLabel: 'API Key Console URL (Optional)',
      discoverLocalModelsBtn: 'Fetch Local Models',
      discoveringLocalModelsBtn: 'Fetching...',
      localDaemonOffline: 'Could not reach local Ollama daemon at this URL',
      localDaemonEmpty: 'Local Ollama daemon is running, but no models are installed yet',
      editModelTitle: 'Edit Model',
      rawModelIdHint: 'Upstream Model ID sent verbatim to API',
      displayNameRenameNote: 'Changes the display label only without altering the API Model ID.',
      modelDescriptionLabel: 'Description (Optional)',
      modelDescriptionPlaceholder: 'e.g. Coding or deep analysis model',
      contextWindowLabel: 'Context Window (tokens)',
      maxOutputTokensLabel: 'Max Output Tokens',
      capabilitiesLabel: 'Capabilities (optional)',
      capStreaming: 'Streaming',
      capTools: 'Tools',
      capVision: 'Vision',
      capReasoning: 'Reasoning',
      capJsonMode: 'JSON Mode',
      setDefaultModelBtn: 'Set Default',
      defaultModelBadge: 'Default',
      enableModelLabel: 'Enable model',
      disableModelLabel: 'Disable model',
      disabledBadge: 'Disabled',
      manualSourceBadge: 'Manual',
      discoveredSourceBadge: 'Auto',
      missingDiscoveryBadge: 'Missing in sync',
      testModelBtn: 'Test',
      testingModelBtn: 'Testing...',
      advancedMetadataToggle: 'Model Description & Token Limits',
      saveModelBtn: 'Save',
      editModelBtn: 'Edit',
      configuredProvidersCount: (count) => `Custom Providers (${count})`,
      noDefaultModel: 'No default',
      updateApiKeyTitle: 'Update or replace API Key',
    },
    subscriptionModal: {
      geminiTitle: 'Google Gemini Plan & Quota Limit',
      ollamaTitle: 'Ollama Subscription Required',
      genericTitle: 'Plan Upgrade Required',
      geminiBodyBefore: 'The selected model (',
      geminiBodyAfter: ') exceeded its current free-tier quota or requires billing in Google AI Studio.',
      ollamaBodyBefore: 'The selected model (',
      ollamaBodyAfter: ') requires usage credits or an active subscription plan in Ollama.',
      geminiUpgrade: 'Check Google AI Plan & Billing',
      ollamaUpgrade: 'Upgrade Plan',
      geminiSource: 'Google Gemini Free Tier',
      ollamaSource: 'Ollama · Free Tier',
      suggestedFreeAlt: 'Suggested Free Alternative',
      freePlan: 'Free Plan',
      addAndSwitch: 'Add & Switch',
      availableInList: 'Available in your models list:',
      readyToSwitch: 'Ready to switch',
      switchNow: 'Switch Now',
      maybeLater: 'Maybe Later',
    },
    providerHub: {
      title: 'Free LLM Providers Hub',
      subtitle: 'Direct multi-provider catalog, live model discovery, verified key links, and health checks',
      closeAria: 'Close Providers Hub',
      activeKeylessSummary: (healthy, keyless) => `${healthy} active · ${keyless} keyless`,
      tabProviders: 'Providers & Keys',
      tabAnalytics: 'Analytics',
      tabLogs: 'Requests',
      tabSystem: 'Transport',
      verifyAll: 'Verify All Providers',
      testingAll: 'Testing All...',
      searchPlaceholder: 'Search providers or models (e.g. OVH, Pollinations, Groq, Gemini)...',
      filterAll: 'All',
      filterKeyless: 'No Key Needed',
      filterKeyRequired: 'API Key',
      filterHealthy: 'Healthy',
      loadingProviders: 'Loading providers...',
      noMatchingProviders: 'No providers match your filter.',
      statusPrefix: 'Status:',
      notTested: 'Not tested',
      keyPrefix: 'Key',
      showLess: 'Show less',
      moreModels: (count) => `+${count} more`,
      providerDocs: 'Provider Docs',
      getFreeKey: 'Get Free API Key',
      testLiveTooltip: 'Test live response',
      test: 'Test',
      testing: 'Testing',
      modelsBtn: 'Models',
      configureBtn: 'Configure',
      setKeyBtn: 'Set Key',
      totalRequests: 'Total Requests',
      successRate: (rate) => `Success rate: ${rate}%`,
      tokensProcessed: 'Tokens Processed',
      tokensInOut: (inTokens, outTokens) => `In ${inTokens} · Out ${outTokens}`,
      avgLatency: 'Avg Latency',
      liveGatewayTiming: 'Live gateway timing',
      estimatedSavings: 'Estimated Savings',
      freeTierEndpoints: 'Free tier endpoints',
      perfByProvider: 'Performance by Provider',
      directRouting: 'Direct Provider Routing',
      successPct: (rate) => `Success ${rate}%`,
      avgMs: (ms) => `Avg ${ms}ms`,
      noAnalyticsYet: 'No requests recorded yet. Send a message or run verification tests to populate live stats.',
      recentInvocations: 'Recent Invocations & Provider Trace',
      selectRowInspect: 'Select a row to inspect',
      noRecentCalls: 'No recent calls logged.',
      transportStream: (count) => `Gateway Transport Stream (${count} events)`,
      liveBuffer: 'Live Buffer',
      noTransportEvents: 'No transport events recorded yet.',
      configureTitle: (name) => `Configure ${name}`,
      enterApiKeyBefore: 'Enter your API key for',
      formatPrefix: 'Format:',
      openKeyPage: 'Open direct API key creation page',
      apiKeyLabel: 'API Key',
      activePrefix: 'Active:',
      pasteKeyPlaceholder: 'Paste your API key...',
      clearKey: 'Clear Key',
      saveKey: 'Save Key',
      savingSyncing: 'Saving & Syncing...',
      keySavedFallback: 'Key saved successfully.',
      keySaveErrorPrefix: 'Error:',
      providerModelsHeading: (count) => `Provider Models (${count})`,
      fetchLiveModels: 'Fetch Live Models',
      fetching: 'Fetching...',
      modelsSyncedFallback: 'Models synced.',
      modelsSyncFailedFallback: 'Failed to sync models.',
      addCustomModelPlaceholder: (example) => `Add custom model ID (e.g. ${example})`,
      customModelAddedFallback: 'Custom model added.',
      couldNotAddModel: 'Could not add model',
      removeModelTooltip: 'Remove model from list',
      requestHeading: (id) => `Request #${id}`,
      providerLabel: 'Provider:',
      statusLabel: 'Status:',
      modelLabel: 'Model:',
      latencyLabel: 'Latency:',
      tokensInLabel: 'Tokens In:',
      tokensOutLabel: 'Tokens Out:',
      errorMessageLabel: 'Error Message:',
      executionTraceLabel: 'Execution Trace:',
      stepPrefix: (step) => `Step ${step}:`,
      useModelTooltip: (modelName, providerName) => `Use ${modelName} (${providerName})`,
      verifiedOk: (ms) => `Verified OK (${ms}ms)`,
      testFailed: (err) => `Test failed: ${err}`,
      unavailable: 'Unavailable',
      errShort: 'err',
      toggleProviderAria: (name) => `Toggle ${name}`,
    },
    mermaid: {
      diagram: 'Diagram',
      showPreview: 'Show diagram preview',
      viewSource: 'View Mermaid source',
      copySource: 'Copy Mermaid source',
      downloadDiagram: 'Download diagram',
      downloadSvg: 'Download SVG',
      downloadPng: 'Download PNG (2x)',
      expandFullscreen: 'Expand fullscreen',
      expandDiagram: 'Expand diagram',
      collapseDiagram: 'Collapse diagram',
      fallbackBanner: 'Showing Mermaid source (syntax could not be rendered directly)',
      zoomOut: 'Zoom out',
      resetZoom: 'Reset zoom',
      zoomIn: 'Zoom in',
      resetView: 'Reset view',
      closeFullscreen: 'Close fullscreen (Esc)',
      rendering: (typeLabel) => `Rendering ${typeLabel.toLowerCase()}...`,
      preparing: 'Preparing diagram...',
      lightboxHint: 'Drag to pan · Scroll to zoom · Press Esc to close',
    },
    dataTable: {
      title: 'Data Table',
      copyTooltip: 'Copy table as Markdown',
      exportTooltip: 'Export table',
      fullscreenTooltip: 'Full screen',
      closeFullscreenTooltip: 'Close full screen (Esc)',
    },
    markdown: {
      document: 'Document',
      pdfDocument: 'PDF Document',
      wordDocument: 'Word Document',
      spreadsheetData: 'Spreadsheet Data',
      presentation: 'Presentation',
      researchPaper: 'Research Paper',
      fromDomain: (typeLabel, domain) => `${typeLabel} from ${domain}`,
      downloaded: 'Downloaded',
      downloadType: (typeLabel) => `Download ${typeLabel}`,
      copyCode: 'Copy code',
      downloadAsExt: (ext) => `Download as .${ext}`,
      watchOnYoutube: 'Watch on YouTube',
      videoThumbnail: 'Video thumbnail',
    },
    agent: {
      modeChat: 'Chat',
      modeDeepResearch: 'Deep Research',
      modeAgent: 'Agent',
      agentGoalPlaceholder: 'Describe a task for the Agent (use @ for files, / for skills)...',
      workspaceLabel: 'Workspace:',
      noWorkspaceSelected: 'No active workspace',
      addWorkspaceBtn: 'Add Workspace',
      workspacePathPlaceholder: 'Linux path (e.g. /home/user/project)',
      workspaceNamePlaceholder: 'Name (optional)',
      readOnlyLabel: 'Read-only',
      approvalModeLabel: 'Approval:',
      approvalStrict: 'Strict',
      approvalSmart: 'Smart',
      approvalAutonomous: 'Autonomous',
      sandboxReady: 'bwrap sandbox ready',
      sandboxDisabled: 'Execution disabled',
      toolsVerified: 'Tools verified',
      toolsUnverified: 'Tools unverified',
      toolsUnsupported: 'LORPH Engine tool mode',
      changesBtn: (count) => `Changes (${count})`,
      taskPlanTitle: 'Execution Plan',
      planRevision: (version) => `Rev ${version}`,
      stepProgress: (step, max) => `Step ${step} of ${max}`,
      dependenciesLabel: 'Depends on:',
      toolsLabel: 'Tools:',
      subtasksTitle: 'Subtasks',
      statusPlanning: 'Planning',
      statusRunning: 'Running',
      statusWaitingModel: 'Waiting for model',
      statusWaitingTool: 'Running tool',
      statusRecovering: 'Recovering',
      statusAwaitingApproval: 'Awaiting Approval',
      statusPaused: 'Paused',
      statusInterrupted: 'Interrupted',
      statusCompleted: 'Completed',
      statusFailed: 'Failed',
      statusCancelled: 'Cancelled',
      taskPending: 'Pending',
      taskInProgress: 'In Progress',
      taskCompleted: 'Completed',
      taskNeedHelp: 'Needs Help',
      taskFailed: 'Failed',
      taskCancelled: 'Cancelled',
      priorityHigh: 'High',
      priorityMedium: 'Medium',
      priorityLow: 'Low',
      approvalRequiredTitle: 'Approval required to proceed',
      riskTierLabel: 'Risk tier:',
      targetPathsLabel: 'Target paths:',
      diffPreviewLabel: 'Diff preview:',
      approvalNotePlaceholder: 'Optional note for this decision...',
      approveBtn: 'Approve & Execute',
      denyBtn: 'Deny',
      terminalTitle: 'Sandboxed Terminal',
      exitCodeLabel: 'Exit code:',
      artifactSavedLabel: 'Full output saved to:',
      pauseBtn: 'Pause',
      resumeBtn: 'Resume',
      cancelBtn: 'Stop',
      inspectDiffsBtn: 'Inspect Changes',
      rollbackBtn: 'Rollback Run Changes',
      rollbackConfirm: 'Confirm rollback and restore modified files?',
      rollbackSuccess: (count) => `Restored ${count} file(s).`,
      diffModalTitle: 'Workspace Changes Review',
      noDiffsYet: 'No files have been modified by this run yet.',
      gitStatusTitle: 'Git Status',
      mentionFilesTitle: 'Workspace Files',
      mentionSkillsTitle: 'Installed Skills',
      tabWorkspaces: 'Workspaces',
      tabMcp: 'MCP Servers',
      tabSkills: 'Skills',
      workspacesHeading: 'Authorized Workspaces',
      workspacesSubtitle: 'Manage local Linux project directories the Agent is permitted to inspect and edit',
      noWorkspaces: 'No workspaces registered yet.',
      activateWorkspace: 'Set Active',
      activeWorkspaceBadge: 'Active',
      mcpHeading: 'MCP Servers',
      mcpSubtitle: 'Configure local stdio or HTTP/SSE Model Context Protocol servers and permission tiers',
      mcpNamePlaceholder: 'Server name (e.g. Docs MCP)',
      mcpCommandPlaceholder: 'Command (e.g. npx)',
      mcpArgsPlaceholder: 'Space-separated args (e.g. -y @modelcontextprotocol/server-filesystem /tmp)',
      mcpEnvKeysPlaceholder: 'Allowed env var keys (comma-separated)',
      mcpUrlPlaceholder: 'Server URL (e.g. http://127.0.0.1:4000/mcp)',
      mcpConnectBtn: 'Connect',
      mcpDisconnectBtn: 'Disconnect',
      mcpNoServers: 'No MCP servers configured yet.',
      skillsHeading: 'Agent Skills (SKILL.md)',
      skillsSubtitle: 'Discovered from .lorph/skills, .skills, and ~/.lorph/skills with lazy instruction loading',
      skillsRediscoverBtn: 'Rescan Skills',
      skillsNoFound: 'No SKILL.md skills found in the active workspace or ~/.lorph/skills.',
      skillAllowScripts: 'Allow scripts',
      skillHasScripts: 'Has scripts',
      browseLinuxFsBtn: 'Browse Files…',
      fsBrowserTitle: 'Filesystem Browser',
      fsRootsTitle: 'Quick Roots',
      fsShowHidden: 'Show hidden (.dotfiles)',
      fsSelectFolder: 'Select Folder',
      fsSelectFile: 'Add File to Context',
      fsOpenFile: 'Preview',
      fsLoadMore: 'Load more',
      fsPermissionDenied: 'Permission denied by OS',
      fsEmptyDir: 'Directory is empty',
      fsBackBtn: 'Back',
      fsUpBtn: 'Up',
      fsExitFullBtn: 'Close',
      fileViewerBackBtn: 'Back',
      fsNewFolderPlaceholder: 'New directory name...',
      fsCreateFolderBtn: 'Create Folder',
      fsPathPlaceholder: 'Enter Linux path (e.g. /home/user/projects)...',
      fileViewerTitle: 'File Viewer',
      fileViewerLines: (start, end, total) => `Lines ${start}–${end} of ${total}`,
      fileViewerLoadMore: 'Load next lines',
      fileViewerLoadPrev: 'Load previous lines',
      fileViewerSearchPlaceholder: 'Find in file...',
      fileViewerJumpLinePlaceholder: 'Line #',
      fileViewerJumpBtn: 'Go',
      fileViewerNoMatches: 'No matches',
      fileViewerBinaryNotice: 'Binary file detected — text preview is unavailable.',
      fileViewerWrapLines: 'Wrap',
      selectedContextCount: (count) => `${count} selected for task`,
      workspaceTaskCheckboxHint: 'Include in current Agent task context',
      primaryWorkspaceTag: 'Primary',
      fileWorkspaceTag: 'File',
      folderWorkspaceTag: 'Folder',
      noWorkspaceNeededHint: 'Read & browse OS anywhere; select folders/files when editing is needed',
      tierWorkspaceWrite: 'Tier 2 · Workspace Write',
      tierExternalWrite: 'Tier 3 · External Host Write',
      tierElevatedExec: 'Tier 4 · Elevated OS Command (pkexec)',
      elevatedAuthHint: 'This command requests native OS polkit/pkexec authentication at runtime — LORPH never stores OS passwords.',
      toolHealthTitle: 'Tool & MCP Readiness',
      toolHealthCount: (ready, total) => `${ready}/${total} ready`,
      toolReady: 'Ready',
      toolNeedsSetup: 'Needs setup',
      toolUnsupported: 'Unsupported',
      toolRequiresWorkspace: 'Needs workspace',
      toolRequiresConfig: 'Needs setup',
      toolRequiresApproval: 'Approval required',
      toolRuntimeFailure: 'Runtime failure',
      toolUninstalled: 'Not installed',
      toolRegistered: 'Registered',
      toolVerifyLiveBtn: 'Verify Tool Calling',
      toolVerifyRunning: 'Verifying...',
      toolVerifyPassed: 'Live tool calling verified',
      toolVerifyFailed: 'Tool-calling check failed',
      toolVerifyRateLimited: (seconds) =>
        seconds && seconds > 0
          ? `Provider rate limit reached (HTTP 429) — wait ${seconds}s before retrying or switch providers.`
          : 'Provider rate limit reached (HTTP 429) — wait a few seconds before retrying or switch providers.',
      mcpReconnectBtn: 'Reconnect',
      mcpReconnectAllBtn: 'Reconnect All',
      pinnedTasksTitle: 'Tasks',
      pinnedTasksProgress: (done, total) => `${done}/${total} Completed`,
      skillsInstallBtn: 'Install Skill',
      skillsInspectBtn: 'Inspect Source',
      skillsApproveInstallBtn: 'Approve & Install',
      skillsSourceLabel: 'Skill source (local path, .tar.gz/.zip archive, Git URL, or direct SKILL.md URL)',
      skillsSourceAuto: 'Auto-detect',
      skillsSourceLocal: 'Local path',
      skillsSourceArchive: 'Archive (.tar.gz / .zip)',
      skillsSourceGit: 'Git URL',
      skillsSourceUrl: 'HTTPS SKILL.md URL',
      skillsRiskFindings: 'Security Inspection Findings',
      skillsValidationPassed: 'Skill validation passed',
      skillsValidationFailed: 'Skill validation errors found',
      skillsUpdateBtn: 'Update',
      skillsValidateBtn: 'Validate',
      skillsUninstallBtn: 'Uninstall',
      skillsScopeUser: 'User (~/.lorph/skills)',
      skillsScopeWorkspace: 'Workspace (.lorph/skills)',
      skillsManageBtn: 'Manage Skills',
      skillsNoScripts: 'Instructions only (no scripts)',
      mentionLinuxFsTitle: 'Linux Files & Folders',
      mentionWorkspaceTab: 'Workspace',
      mentionOsTab: 'Linux FS',
      mentionSelectItem: 'Insert',
      mentionOpenDir: 'Open',
      actRead: 'Read',
      actEdited: 'Edited',
      actCreated: 'Created',
      actDeleted: 'Deleted',
      actTerminal: 'Terminal',
      actSearch: 'Web Research',
      actProjectSearch: 'Project Search',
      actMatchesCount: (matches, files) => `${matches} matches in ${files} files`,
      actAnalysis: 'Analysis',
      actTool: 'Tool',
      actApproval: 'Approval',
      actWarning: 'Warning',
      actRetry: 'Retry',
      actShowMoreReads: (count) => `Show ${count} more reads`,
      actCollapseReads: 'Collapse reads',
      actExpandAll: 'Expand all',
      actCollapseAll: 'Collapse all',
      actSourcesRead: (count) => `Read ${count} pages`,
      actPartialPreserved: 'Partial output preserved after upstream interruption.',
      actElevatedBadge: 'Elevated (pkexec)',
      workingThroughSteps: 'Working through steps',
      thoughtForDuration: (duration) => `Thought for ${duration}`,
      runningForLabel: 'Running for',
      ranForLabel: 'Ran for',
      actLookedThroughProject: 'Looked through project',
      actReadGroup: (count) => `Read ${count} ${count === 1 ? 'file' : 'files'}`,
      actCreatedGroup: (count) => `Created ${count} ${count === 1 ? 'file' : 'files'}`,
      actEditedGroup: (count) => `Edited ${count} ${count === 1 ? 'file' : 'files'}`,
      actSearchedWebSummary: (count) => `Fetched ${count} ${count === 1 ? 'result' : 'results'}`,
      actSourcesInclude: 'Sources include:',
      actAndMore: (count) => `and ${count} more`,
      actThinkingLive: 'Analyzing & executing...',
      progressLedgerTitle: 'Progress & Evidence Ledger',
      sandboxBlockedLabel: 'Security Blocked (uid=0 or missing bwrap)',
      approveRememberRunBtn: 'Approve & Remember Run',
      approveRememberFolderBtn: 'Approve & Remember Folder',
      editGoalTooltip: 'Edit task & resend',
      retryRunTooltip: 'Regenerate agent response',
      copyOutputTooltip: 'Copy agent response',
      liveWorkspaceTitle: 'Live Interactive Workspace',
      liveExpandBtn: 'Expand',
      liveCollapseBtn: 'Collapse',
      liveTabBrowser: 'Live Browser',
      liveTabThree: '3D Viewport',
      liveTabGraph: 'Code Graph & Impact',
      liveTabSitemap: 'Sitemap & User Flow',
      takeControlBtn: 'Take Control',
      returnControlBtn: 'Return Control to Agent',
      humanControlActiveBadge: 'Human Control Active — Agent Paused',
      threeModeText: 'Text-to-Three.js (Prompt Scene)',
      threeModeImg2three: 'Img2threejs (procedural-generic)',
      img2threeSourceLabel: 'Source Image:',
      img2threeLicenseLabel: 'License Status:',
      img2threeOcclusionLabel: 'Single-Image Limitation:',
      graphExtractedLabel: 'AST Extracted',
      graphInferredLabel: 'Inferred',
      graphBlastRadiusLabel: 'Blast Radius',
      sitemapRefreshBtn: 'Refresh Map',
      sitemapExcludedSecretsLabel: (count) => `Security-excluded sensitive files: ${count}`,
      componentMatrixTitle: 'LORPH Component & Skill Integration Matrix',
      localizeExecutionReason: (rawReason) => String(rawReason || '').trim(),
      sandboxIsolatedWorker: 'Isolated Worker',
      sandboxIsolatedWorkerFull: 'Isolated Worker (uid=65534 + Approvals)',
      sandboxSupervised: 'Supervised',
      sandboxSupervisedFull: 'Supervised Mode (Strict Approvals)',
      toggleOn: 'ON',
      toggleOff: 'OFF',
      startingAgentRun: 'Starting agent run…',
      liveMaximizeBtn: 'Maximize',
      liveRestoreBtn: 'Restore Size',
      liveRetryStreamBtn: 'Retry Stream',
      liveOpenNewTabBtn: 'Open Viewer',
      loadingThreeViewport: 'Loading Three.js WebGL Viewport...',
      graphFilterAll: 'All',
      graphDirectLabel: 'Direct',
      graphTransitiveLabel: 'Transitive',
      graphImpactedRoutesLabel: 'Impacted Routes',
      ledgerBlockedLabel: 'BLOCKED',
      ledgerWarnLabel: 'WARN',
      localizeBrowserActivity: (raw) => String(raw || '').trim(),
    },
  },
};

// Smart input/textarea direction: follows active UI direction when empty/neutral,
// switches cleanly to 'auto' as soon as any Arabic or Latin letter is entered.
export function getSmartInputDir(value: string, fallbackDir: 'rtl' | 'ltr'): 'rtl' | 'ltr' | 'auto' {
  if (!value || !/[A-Za-z\u0600-\u06FF\u0590-\u05FF]/.test(value)) {
    return fallbackDir;
  }
  return 'auto';
}

// Natural Arabic plural helper for counts
function formatArabicCount(
  n: number,
  singular: string,
  dual: string,
  pluralFew: string,
  singularAccusative: string
): string {
  if (n === 1) return `1 ${singular}`;
  if (n === 2) return `2 ${dual}`;
  if (n >= 3 && n <= 10) return `${n} ${pluralFew}`;
  return `${n} ${singularAccusative}`;
}

export function formatStepsCount(n: number, lang: UILanguage): string {
  if (lang === 'ar') return formatArabicCount(n, 'خطوة', 'خطوتان', 'خطوات', 'خطوة');
  return `${n} ${n === 1 ? 'step' : 'steps'}`;
}

export function formatSourcesCount(n: number, lang: UILanguage): string {
  if (lang === 'ar') return formatArabicCount(n, 'مصدر', 'مصدران', 'مصادر', 'مصدر');
  return `${n} ${n === 1 ? 'source' : 'sources'}`;
}

export function formatQueriesCount(n: number, lang: UILanguage): string {
  if (lang === 'ar') return formatArabicCount(n, 'استعلام', 'استعلامان', 'استعلامات', 'استعلام');
  return `${n} ${n === 1 ? 'query' : 'queries'}`;
}

export function formatPagesCount(n: number, lang: UILanguage): string {
  if (lang === 'ar') return formatArabicCount(n, 'صفحة', 'صفحتان', 'صفحات', 'صفحة');
  return `${n} ${n === 1 ? 'page' : 'pages'}`;
}

export function formatResultsCount(n: number, lang: UILanguage): string {
  if (lang === 'ar') return formatArabicCount(n, 'نتيجة', 'نتيجتان', 'نتائج', 'نتيجة');
  return `${n} ${n === 1 ? 'result' : 'results'}`;
}

export function formatModelsCount(n: number, lang: UILanguage): string {
  if (lang === 'ar') return formatArabicCount(n, 'نموذج', 'نموذجان', 'نماذج', 'نموذج');
  return `${n} ${n === 1 ? 'model' : 'models'}`;
}

export function formatCallsCount(n: number, lang: UILanguage): string {
  if (lang === 'ar') return formatArabicCount(n, 'طلب', 'طلبان', 'طلبات', 'طلب');
  return `${n} ${n === 1 ? 'call' : 'calls'}`;
}

export function formatMemorySummary(insights: number, sessions: number, lang: UILanguage): string {
  if (lang === 'ar') {
    const ins = formatArabicCount(insights, 'نقطة', 'نقطتان', 'نقاط', 'نقطة');
    const ses = formatArabicCount(sessions, 'محادثة', 'محادثتان', 'محادثات', 'محادثة');
    return `${ins} · ${ses}`;
  }
  return `${insights} ${insights === 1 ? 'insight' : 'insights'} · ${sessions} ${sessions === 1 ? 'session' : 'sessions'}`;
}

export function formatDurationLocalized(value?: string | number, lang: UILanguage = 'ar'): string {
  if (value === undefined || value === null || value === '') return '';
  let totalSec: number;
  if (typeof value === 'number') {
    totalSec = value;
  } else {
    const str = String(value).trim();
    const minSecMatch = str.match(/^(\d+)\s*m\s*([\d.]+)\s*s?$/i);
    if (minSecMatch) {
      totalSec = parseInt(minSecMatch[1], 10) * 60 + parseFloat(minSecMatch[2]);
    } else {
      const secMatch = str.match(/^([\d.]+)\s*s?$/i);
      totalSec = secMatch ? parseFloat(secMatch[1]) : parseFloat(str);
    }
  }
  if (Number.isNaN(totalSec)) return String(value);

  if (totalSec < 60) {
    return lang === 'ar' ? `${totalSec.toFixed(1)} ث` : `${totalSec.toFixed(1)}s`;
  }
  const mins = Math.floor(totalSec / 60);
  const secs = (totalSec % 60).toFixed(1);
  return lang === 'ar' ? `${mins} د ${secs} ث` : `${mins}m ${secs}s`;
}

export function localizeResearchStepTitle(title: string, lang: UILanguage): string {
  if (lang !== 'ar' || !title) return title;
  const trimmed = title.trim();

  const exactMap: Record<string, string> = {
    'Analyzing Inquiry & Objectives': 'تحليل الاستفسار والأهداف',
    'Searching Historical & Conceptual Foundation': 'البحث في الأساس التاريخي والمفاهيمي',
    'Searching Structural Architecture & Methodology': 'البحث في البنية والمنهجية',
    'Searching Primary Documentation & Empirical Records': 'البحث في الوثائق الأولية والسجلات',
    'Searching Critical Intersections & Competing Models': 'البحث في التقاطعات والنماذج المقارنة',
    'Searching Quantitative Evidence & Verification': 'البحث في الأدلة الكمية والتحقق',
    'Searching Real-World Case Studies & Impact': 'البحث في دراسات الحالة والأثر الواقعي',
    'Searching Synthesis & Future Outlook': 'البحث في التركيب والرؤية المستقبلية',
    'Research Complete': 'اكتمل البحث',
    'Synthesizing Comprehensive Report': 'صياغة التقرير البحثي الشامل',
    'Synthesizing Final Report': 'صياغة التقرير النهائي',
    'Deep Research Complete': 'اكتمل البحث المعمق',
  };

  if (exactMap[trimmed]) return exactMap[trimmed];

  const evalRound = trimmed.match(/^Evaluating Evidence & Strategy \(Round (\d+)\)$/i);
  if (evalRound) return `تقييم الأدلة والاستراتيجية (الجولة ${evalRound[1]})`;

  const readingMatch = trimmed.match(/^Reading\s*&\s*Extracting\s+(\d+)\s+pages?$/i);
  if (readingMatch) {
    const count = parseInt(readingMatch[1], 10);
    return `قراءة واستخراج ${formatPagesCount(count, 'ar')}`;
  }

  const searchingRound = trimmed.match(/^Searching\s+(.+?)\s*\(Round (\d+)\)$/i);
  if (searchingRound) {
    return `البحث في ${searchingRound[1]} (الجولة ${searchingRound[2]})`;
  }

  if (/^Searching\b/i.test(trimmed)) {
    return trimmed.replace(/^Searching\b/i, 'جارٍ البحث:');
  }
  if (/^Analyzing\b/i.test(trimmed)) {
    return trimmed.replace(/^Analyzing\b/i, 'تحليل:');
  }
  if (/^Evaluating\b/i.test(trimmed)) {
    return trimmed.replace(/^Evaluating\b/i, 'تقييم:');
  }
  if (/^Synthesizing\b/i.test(trimmed)) {
    return trimmed.replace(/^Synthesizing\b/i, 'صياغة:');
  }

  return trimmed;
}

export function localizeDiagramType(label: string, lang: UILanguage): string {
  if (lang !== 'ar') return label;
  const map: Record<string, string> = {
    Flowchart: 'مخطط تدفق',
    Sequence: 'مخطط تسلسل',
    Class: 'مخطط فئات',
    State: 'مخطط حالات',
    'ER Diagram': 'مخطط علاقات الكيانات',
    Gantt: 'مخطط جانت',
    'Pie Chart': 'مخطط دائري',
    'User Journey': 'رحلة المستخدم',
    'Git Graph': 'مخطط Git',
    Mindmap: 'خريطة ذهنية',
    Timeline: 'خط زمني',
    Quadrant: 'مخطط رباعي',
    Requirement: 'مخطط متطلبات',
    'C4 Architecture': 'معمارية C4',
    Sankey: 'مخطط سانكي',
    'XY Chart': 'مخطط بياني',
    Block: 'مخطط كتل',
    Packet: 'مخطط حزم',
    Kanban: 'لوحة كانبان',
    Architecture: 'مخطط معماري',
    Radar: 'مخطط رادار',
    Treemap: 'خريطة شجرية',
    ZenUML: 'ZenUML',
    Diagram: 'مخطط',
  };
  return map[label] || label;
}

export function localizeProviderTier(
  tierLabel: string | undefined,
  category: 'keyless' | 'key_optional' | 'key_required',
  lang: UILanguage
): string {
  if (lang !== 'ar') {
    return tierLabel || (category === 'keyless' ? 'Keyless' : category === 'key_optional' ? 'Key Optional' : 'Free Key');
  }
  const raw = (tierLabel || '').trim().toLowerCase();
  if (!raw) {
    if (category === 'keyless') return 'بدون مفتاح';
    if (category === 'key_optional') return 'مفتاح اختياري';
    return 'مفتاح مجاني';
  }
  if (raw.includes('keyless') || raw.includes('no key')) return 'بدون مفتاح';
  if (raw.includes('optional')) return 'مفتاح اختياري';
  if (raw.includes('free key')) return 'مفتاح مجاني';
  if (raw.includes('free tier')) return 'خطة مجانية';
  if (raw.includes('free')) return 'مجاني';
  return tierLabel || 'مفتاح مجاني';
}

export function localizeProviderStatus(
  status: string,
  isEnabled: boolean,
  lang: UILanguage
): string {
  if (lang !== 'ar') {
    return !isEnabled ? 'Disabled' : status;
  }
  if (!isEnabled) return 'معطّل';
  switch (status) {
    case 'healthy':
      return 'نشط';
    case 'degraded':
      return 'متباطئ';
    case 'fail':
      return 'فشل الاتصال';
    case 'not_configured':
      return 'غير مُعدّ';
    default:
      return status;
  }
}

export function localizeCallStatus(status: string, lang: UILanguage): string {
  if (lang !== 'ar') return status;
  const lower = (status || '').toLowerCase();
  if (lower === 'success' || lower === 'ok') return 'ناجح';
  if (lower === 'error' || lower === 'fail' || lower === 'failed') return 'فشل';
  if (lower === 'skipped') return 'تم تخطيه';
  return status;
}
