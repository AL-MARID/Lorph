[English](MERMAID.md) | **العربية**

# المخططات المعمارية ومخططات التسلسل لمنصة Lorph (MERMAID.ar.md)

<a href="./lorph_v3_ar_16x9.mp4">lorph_v3_ar_16x9.mp4</a> · <a href="./MERMAID.md">English</a>

تقدّم هذه الوثيقة المخططات المعمارية الشاملة، وتدفقات الأمان، وتسلسلات التنفيذ، وآلات الحالة، ومخطط علاقات قاعدة البيانات لمنصة **Lorph AI** — وتشمل **بروتوكول Ollama Cloud والمحلي**، و**التوجيه متعدد المزودين وخزنة الأسرار المشفّرة**، و**محرك البحث المعمّق وTrawl**، و**الوكيل المحلي الذاتي**، و**النوافذ المستقلة لإعدادات البيئة**، و**طبقة التخزين SQLite**.

> لتعليمات التثبيت ونظرة عامة على الميزات والإصلاحات التاريخية وإرشادات المساهمة، راجع [`README.ar.md`](./README.ar.md) ([English version](./MERMAID.md)).

---

## 1. نظرة عامة على المعمارية الكاملة للنظام

```mermaid
flowchart TB
    subgraph Client [الواجهة الأمامية في المتصفح — React 19 / Vite / Tailwind v4]
        UI[الدردشة والبحث المعمّق والخط الزمني للوكيل]
        Sidebar[الشريط الجانبي\nوضع/نموذج لكل جلسة + إبراز البحث]
        Composer[مربع الكتابة\nتبديل الوضع / التلسكوب + اختيار النموذج]
        Tray[الشريط المدمج أسفل الإدخال\nمساحات العمل · خوادم MCP · المهارات]
        WModal[WorkspaceModal\nمستقلة]
        MModal[McpServersModal\nمستقلة]
        SModal[SkillsModal\nمستقلة]
        Settings[نافذة النماذج ومفاتيح API\nOllama · الرسميون · المخصصون]
        Hub[نافذة مركز المزودين\n46 مزوداً مجانياً / 488 نموذجاً]
        FP[معالج المستندات محلياً\nOCR · PDF · DOCX · XLSX]
        Three[ThreeViewport\nThree.js / R3F]
    end

    subgraph Security [طبقة الأمان والوسائط]
        Auth[authMiddleware.ts\nفحص الأصل · الجلسة المحلية]
        RL[SlidingWindowRateLimiter]
        Guard[urlGuard.ts\nحماية SSRF وتثبيت DNS]
        Vault[(SecretVault\nمفاتيح مشفّرة AES)]
    end

    subgraph Backend [خادم Node.js 22+ / Express]
        Router[llmRouter.ts + providerAdapters.ts\n5 صيغ اتصال + جدولة البدائل]
        DRE[deepResearch.ts + trawlEngine.ts\nبحث وجلب تكراري متعدد الجولات]
        Mem[memoryAndTitleEngine.ts\nملف الذاكرة المشترك]
        DB[(node:sqlite — DatabaseSync\n21 جدولاً علائقياً)]
    end

    subgraph AgentCore [بيئة تشغيل الوكيل الذاتي]
        AR[AgentRuntime + AgentLoop]
        TG[TaskGraph\nتقدّم موثّق بالأدلة]
        PE[PolicyEngine + ApprovalManager\nمستويات الخطورة والتراجع]
        Tools[32 أداة مسجّلة\n30 مدمجة · 2 مهارات · +MCP]
        Graph[CodeGraphEngine & SitemapFlowEngine]
        MCP[MCPManager\nعميل stdio / HTTP]
        SL[SkillLoader\n5 حزم SKILL.md عند الحاجة]
        PW[PlaywrightBridge\nحارس المعاينة المحلية المسجّلة]
        Design[أدوات UI UX Pro Max · DESIGN.md · ThreeJS]
    end

    subgraph External [مزودو الذكاء الاصطناعي ومصادر الويب]
        Ollama[Ollama Cloud والمحلي\nالبروتوكول الأصلي]
        Official[OpenAI · Anthropic · Gemini\nxAI · DeepSeek · Qwen]
        FreeCat[46 مزوداً مجانياً ومجتمعياً\n488 نموذجاً]
        Custom[نقاط نهاية مخصصة متوافقة]
        Search[Wikipedia REST · واجهات المواضيع\nyt-search · مسارات HTML/Lite · Cheerio]
    end

    Composer --> Tray
    Tray --> WModal
    Tray --> MModal
    Tray --> SModal
    UI --> Composer
    UI --> Sidebar
    UI --> FP
    UI --> Three
    Settings --> Auth
    Hub --> Auth
    WModal --> Auth
    MModal --> Auth
    SModal --> Auth
    UI --> Auth

    Auth --> RL
    RL --> Router
    RL --> DRE
    RL --> AR
    RL --> Mem

    Router --> Vault
    Router --> Guard
    Router --> DB
    AR --> DB
    Mem --> DB

    Router --> Ollama
    Router --> Official
    Router --> FreeCat
    Router --> Custom

    DRE --> Guard
    DRE --> Search
    DRE --> Router

    AR --> TG
    AR --> PE
    PE --> Tools
    PE --> Graph
    PE --> MCP
    PE --> SL
    PE --> PW
    PE --> Design
```

---

## 2. تدفق أمان أدوات المطور وخزنة الأسرار المشفّرة

```mermaid
sequenceDiagram
    autonumber
    actor User as المستخدم
    participant DevTools as أدوات المطور (Network/Storage)
    participant Client as واجهة React
    participant Sec as المصادقة ومحدد الطلبات
    participant Vault as SecretVault (SQLite مشفّر)
    participant Router as llmRouter.ts
    participant Upstream as مزود Ollama / رسمي / مجاني / مخصص

    Note over User,Client: أول تشغيل محلي يولّد LORPH_MASTER_KEY و LORPH_SESSION_SECRET داخل .env بصلاحية 0600
    User->>Client: إدخال مفتاح API في "النماذج ومفاتيح API"
    Client->>Sec: POST /api/settings/keys أو /api/llm/providers/key
    Sec->>Vault: تشفير المفتاح الخام باستخدام LORPH_MASTER_KEY وحفظه
    Vault-->>Client: { configured: true, keyPreview: "sk-...94fa" }
    Note over DevTools,Client: لا يرى المتصفح سوى المعاينة المقنّعة — المفتاح الخام لا يغادر الخادم أبداً.

    User->>Client: إرسال رسالة
    Client->>Sec: POST /api/chat { model, messages, sessionId }
    Note over DevTools,Sec: لا تظهر أي ترويسات Authorization خارجية أو وسطاء CORS في أدوات المطور.
    Sec->>Router: التحقق من الأصل والجلسة وحد الطلبات
    Router->>Vault: فك تشفير المفتاح في الذاكرة للمزود المستهدف فقط
    Router->>Upstream: طلب موثّق بالصيغة الأصلية للمزود
    Upstream-->>Router: بث HTTP 200
    Router-->>Client: تدفق SSE / أجزاء النص
    Client-->>User: عرض فوري في الواجهة
```

---

## 3. التوجيه متعدد المزودين وجدولة البدائل

```mermaid
flowchart LR
    Req["POST /api/chat\nأو خطوة وكيل"] --> Resolve[تحديد معرّف النموذج\nوالمزود المستهدف]
    Resolve --> Format{محول صيغة الاتصال}
    Format -->|ollama| OLL[Ollama Cloud / Local\nالبروتوكول الأصلي]
    Format -->|openai| OAI[متوافق مع OpenAI\nOpenAI · xAI · DeepSeek · Qwen · مجاني/مخصص]
    Format -->|anthropic| ANT[Anthropic Messages API]
    Format -->|gemini| GEM[Google Gemini API]
    Format -->|aihorde| HOR[محول صف AI Horde]

    OLL --> Stream[مجمّع البث\nو toolCallAssembler.ts]
    OAI --> Stream
    ANT --> Stream
    GEM --> Stream
    HOR --> Stream

    Stream -->|نجاح| Out[رموز SSE واستدعاءات الأدوات]
    Stream -->|HTTP 429 / خطأ| Diag[تشخيص منظم للأخطاء\nبالعربية والإنجليزية]
    Diag --> Retry[إعادة المحاولة بنموذج بديل\nبنقرة واحدة في الدردشة والوكيل]
```

---

## 4. حلقة تنفيذ البحث المعمّق وTrawl

```mermaid
sequenceDiagram
    autonumber
    actor User as المستخدم
    participant UI as واجهة الدردشة (ResearchTimeline)
    participant Engine as deepResearch.ts + TrawlSession
    participant Guard as urlGuard.ts (حماية SSRF)
    participant Search as Wikipedia REST · واجهات المواضيع · yt-search
    participant Web as المواقع المستهدفة + مستخلص Cheerio
    participant LLM as النموذج المختار عبر llmRouter

    User->>UI: تفعيل زر التلسكوب ("بحث معمّق") وإرسال الاستعلام
    UI->>Engine: POST /api/deep-research { query, model }
    Engine-->>UI: بث خطوة: تحليل النية وتخطيط الاستعلامات
    Engine->>LLM: تفكيك الهدف إلى استعلامات بحث موجهة
    LLM-->>Engine: خطة الاستعلامات

    loop جولة بحث متعددة التكرار
        Engine-->>UI: بث خطوة: بحث متوازٍ في الويب والفيديو
        par مصادر متوازية
            Engine->>Search: Wikipedia REST Search
            Engine->>Search: واجهات المواضيع المنظمة
            Engine->>Search: بحث YouTube (yt-search)
            Engine->>Search: مسارات HTML/Lite الاحتياطية المرنة
        end
        Search-->>Engine: مصادر مرشحة بدون تكرار
        Engine-->>UI: بث خطوة: قراءة واستخلاص أبرز الصفحات
        loop جلب وتحليل الصفحات
            Engine->>Guard: التحقق من الرابط وتثبيت DNS
            Guard->>Web: جلب HTML بأمان
            Web-->>Engine: نص منظّف عبر Cheerio وبيانات OpenGraph والفيديو
        end
        opt رصد فجوة معرفية إضافية
            Engine->>LLM: توليد استعلامات تحسين إضافية
        end
    end

    Engine-->>UI: عرض ThinkingBlock بشكل منظم أسفل البطاقة الزمنية
    Engine->>LLM: صياغة التقرير من السياق المستخلص مع توثيق المصادر داخل النص
    LLM-->>Engine: تقرير متدفق + روابط موثقة + وسائط غنية
    Engine-->>UI: تقرير بحثي تفاعلي نهائي وأسئلة متابعة مقترحة
```

---

## 5. الوكيل الذاتي ومستويات الموافقة والمعاينة الحية

```mermaid
sequenceDiagram
    autonumber
    actor User as المستخدم
    participant UI as الخط الزمني للوكيل ومربع الكتابة
    participant RT as AgentRuntime & AgentLoop
    participant TG as TaskGraph (مدعوم بالأدلة)
    participant PE as PolicyEngine & ApprovalManager
    participant Exec as ToolRegistry / عامل التنفيذ (uid=65534)
    participant PW as PlaywrightBridge (حارس المعاينة)

    User->>UI: إرسال مهمة (وضع الوكيل — تظهر بطاقة التشغيل فوراً)
    UI->>RT: POST /api/agent/runs { goal, workspaceId, model }
    RT->>TG: تهيئة خطة المهام وبث أحداث SSE
    loop خطوات التفكير وتنفيذ الأدوات
        RT->>PE: تقييم مستوى خطورة الأداة المقترحة
        alt تتطلب موافقة (تعديل / تنفيذ أوامر / رفع صلاحيات / شبكة خارجية / تفاعل متصفح)
            PE-->>UI: عرض AgentApprovalCard
            User->>PE: POST /api/agent/runs/:id/approve
        end
        PE->>Exec: تنفيذ الأداة (ملفات، تحرير، Patch، خريطة كود، مهارات، MCP، Git، طرفية)
        Exec-->>RT: نتيجة الأداة + تسجيل الفروقات في agent_run_diffs
        RT->>TG: تحديث حالة المهمة فقط من أدلة الأدوات الفعلية
        opt طلب تحقق حي بالمتصفح
            RT->>PW: register_preview (127.0.0.1:port، رمز مؤقت، صلاحية 30 دقيقة)
            PW->>PW: validateBrowserNavigationUrl (حظر غير المسجل أو العابر للجلسات أو الداخلي)
            PW-->>RT: لقطة شاشة موثقة وفحوص DOM
        end
        RT-->>UI: بث النشاط وسجلات الطرفية والفروقات وتحديث TaskGraph
    end
    RT->>TG: finalizeOpenTasks (إغلاق المهام المفتوحة بدقة)
    RT-->>UI: رد نصي مستقل خارج الودجتات + الانتقال للمعاينة + الفروقات والتراجع
```

---

## 6. النوافذ المستقلة لإعدادات البيئة ودورة حياة النماذج

```mermaid
stateDiagram-v2
    [*] --> WorkspaceReady: تشغيل التطبيق (استعادة وضع ونموذج الجلسة)

    state "نافذة النماذج ومفاتيح API (معزولة)" as SettingsFlow {
        SettingsOpen --> OllamaTab: Ollama Cloud / المحلي
        SettingsOpen --> OfficialTab: 6 مزودين رسميين
        SettingsOpen --> CustomTab: مزودون مخصصون متوافقون
        OllamaTab --> KeyVaultSave: POST /api/settings/keys
        OfficialTab --> KeyVaultSave
        CustomTab --> LocalPersist: مزامنة القائمة وSQLite
    }

    state "الشريط المدمج (أسفل مربع الإدخال)" as TrayFlow {
        TrayIdle --> WorkspaceModal: النقر على مساحات العمل
        TrayIdle --> McpModal: النقر على خوادم MCP
        TrayIdle --> SkillsModal: النقر على المهارات
        WorkspaceModal --> TrayIdle: Escape / إغلاق
        McpModal --> TrayIdle: Escape / إغلاق
        SkillsModal --> TrayIdle: Escape / إغلاق
    }

    WorkspaceReady --> SettingsFlow: القائمة العلوية -> إدارة النماذج
    WorkspaceReady --> TrayFlow: نقر مباشر أسفل مربع الكتابة
    SettingsFlow --> WorkspaceReady: إغلاق
    TrayFlow --> WorkspaceReady: تحديث مستقل
```

---

## 7. نظرة عامة على مخطط قاعدة البيانات (`node:sqlite`)

```mermaid
erDiagram
    chat_sessions ||--o{ agent_runs : "hosts"
    chat_sessions ||--o{ session_memory_cursors : "tracks"
    workspaces ||--o{ agent_runs : "scoped_to"
    agent_runs ||--o{ agent_tasks : "plans"
    agent_runs ||--o{ agent_steps : "executes"
    agent_runs ||--o{ tool_approvals : "requests"
    agent_runs ||--o{ agent_activity_events : "emits"
    agent_runs ||--o{ agent_run_terminals : "streams"
    agent_runs ||--o{ agent_run_diffs : "records"
    agent_runs ||--o{ tool_execution_ledger : "audits"

    chat_sessions {
        text id PK
        text title
        text messages_json
        text model
        integer has_deep_research
        text interaction_mode
        integer is_saved
        integer is_title_locked
        integer updated_at
    }
    secret_vault {
        text secret_key PK
        text encrypted_blob
        text key_mode
        integer updated_at
    }
    workspaces {
        text id PK
        text name
        text root_path
        integer is_active
        integer read_only
        integer created_at
        integer updated_at
    }
    agent_runs {
        text id PK
        text session_id FK
        text workspace_id FK
        text workspace_root
        text model
        text approval_mode
        text status
        integer step_count
        integer max_steps
    }
    mcp_servers {
        text id PK
        text name
        text transport
        text command
        text url
        text permission_tier
        integer is_enabled
    }
    skill_configs {
        text skill_id PK
        text source_path
        text scope
        integer is_enabled
        integer allow_scripts
        integer updated_at
    }
    user_memory {
        text id PK
        integer version
        text profile_ar
        text profile_en
        text compact_context
        integer insights_count
        integer memory_epoch
    }
```

*تشمل الجداول الإضافية `users` و`auth_sessions` و`memory_settings` و`memory_jobs` و`custom_providers` و`app_endpoints`.*

---

## 8. مصفوفة الترقيات المعمارية ومعالجة الثغرات التاريخية

| المكوّن | الثغرة / القصور التاريخي | معمارية الحل | التحقق |
| :--- | :--- | :--- | :--- |
| **تخزين مفاتيح API** | انكشاف المفاتيح في ترويسات المتصفح ووسطاء CORS العامة (`corsproxy.io`) داخل أدوات المطور. | عزل كامل للمفاتيح على الخادم داخل `SecretVault` المشفّر بـ AES-256-GCM في Express (`node:sqlite`)؛ لا أسرار خارجية في أدوات المطور، وإزالة جميع وسطاء CORS العامة بالكامل (`deepResearch.ts` يجلب عبر `safeFetchWithUrlGuard` المثبت بـ DNS). | مُتحقَّق: صفر ترويسات سرية أو وسطاء CORS عامة في الكود. |
| **البحث على الويب** | حظر سحب DuckDuckGo Lite عبر أنظمة كشف البوتات وصفحات CAPTCHA. | بنية بحث متعددة الطبقات: Wikipedia REST Search API + واجهات المواضيع المنظمة + `yt-search` + مستخلص Cheerio (مع مسارات HTML/Lite احتياطية داخل `deepResearch.ts`) خلف `urlGuard.ts`. | مُتحقَّق: استرجاع متعدد المصادر وأكثر مرونة. |
| **استقلالية تشغيل البحث** | كان تخمين النية بالتعبيرات النمطية يطلق البحث المعمّق البطيء دون طلب المستخدم. | زر تلسكوب صريح داخل مربع الكتابة (الافتراضي: دردشة سريعة؛ المفعّل: وضع البحث المعمّق). | مُتحقَّق: تحكم حتمي كامل لكل جلسة. |
| **تخصيص النماذج** | قائمة نماذج ثابتة داخل الكود دون إدارة ديناميكية لنقاط النهاية. | نافذة *النماذج ومفاتيح API* الديناميكية + مركز المزودين لدعم Ollama Cloud/Local و6 مزودين رسميين و46 مزوداً مجانياً/مجتمعياً (488 نموذجاً) ونقاط نهاية مخصصة غير محدودة. | مُتحقَّق: حفظ ومزامنة فورية مع قائمة النماذج. |
