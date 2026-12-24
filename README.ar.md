[English](README.md) | **العربية**

# Lorph — منصة مفتوحة المصدر للدردشة متعددة المزودين، البحث المعمّق، والوكيل الذاتي

<a href="./lorph_v3_ar_16x9.mp4">lorph_v3_ar_16x9.mp4</a> · <a href="./README.md">English</a>

منصة **Lorph** هي بيئة ذكاء اصطناعي متكاملة وموجهة للعمل المحلي أولاً (**Local-First**)، تجمع بين **المحادثة الفورية متعددة المزودين**، و**البحث المعمّق التكراري عبر الويب**، و**الوكيل الذاتي للبرمجة والمتصفح والمقيّد بنظام موافقات أمنية** داخل واجهة موحّدة مبنية بـ React 19 وNode.js/Express.

بدأت المنصة كواجهة بحث مبسّطة لـ Ollama Cloud، ثم تطورت إلى معمارية معيارية ومحصّنة أمنياً تدعم **Ollama Cloud والمحلي**، و**6 مزودين رسميين رئيسيين**، و**46 مزوداً مجانياً ومجتمعياً مُفهرساً مسبقاً (488 نموذجاً)**، و**نقاط نهاية مخصصة متوافقة مع OpenAI وAnthropic وOllama وGemini**، وخوادم **بروتوكول سياق النماذج (MCP)**، ومهارات **`SKILL.md`** المحمّلة عند الحاجة، و**تحليل خريطة الكود (AST Code Graph)**، وأدوات **المشاهد ثلاثية الأبعاد (Three.js)**، و**التحقق الحي عبر Playwright**، مع دعم كامل للغتين **العربية (RTL)** و**الإنجليزية (LTR)**.

> **المخططات المعمارية الكاملة ومخططات التسلسل:** راجع [`MERMAID.ar.md`](./MERMAID.ar.md) ([English version](./MERMAID.md)) للاطلاع على تدفقات النظام الكاملة، مسارات الأمان، حلقات تنفيذ الوكيل، حالات الواجهة، ومخطط قاعدة البيانات.

---

## جدول المحتويات

- [الأوضاع الأساسية وما تطور في المنصة](#الأوضاع-الأساسية-وما-تطور-في-المنصة)
- [المعمارية عالية المستوى](#المعمارية-عالية-المستوى)
- [أبرز القدرات](#أبرز-القدرات)
- [منظومة المزودين](#منظومة-المزودين)
- [الوكيل الذاتي والأدوات والمهارات](#الوكيل-الذاتي-والأدوات-والمهارات)
- [نموذج الأمان والعزل](#نموذج-الأمان-والعزل)
- [بنية المشروع](#بنية-المشروع)
- [التثبيت والتشغيل](#التثبيت-والتشغيل)
- [نظرة عامة على واجهات API](#نظرة-عامة-على-واجهات-api)
- [المشكلات التاريخية التي تم حلها](#المشكلات-التاريخية-التي-تم-حلها)
- [الانضمام للمجتمع والمساهمة](#الانضمام-للمجتمع-والمساهمة)
- [الترخيص](#الترخيص)

---

## الأوضاع الأساسية وما تطور في المنصة

تُنظّم Lorph كل محادثة حول ثلاثة أوضاع صريحة محفوظة لكل جلسة، مع تبديل فوري للنماذج وبحث شامل في السجل:

| الوضع | التفعيل | الوصف |
| :--- | :--- | :--- |
| **الدردشة القياسية** | افتراضي | محادثات متدفقة سريعة مع أي مزود مفعّل، عرض واضح لكتل التفكير، مرفقات المستندات محلياً داخل المتصفح (OCR وPDF وDOCX وXLSX وملفات الكود)، وملف ذاكرة مشترك عبر النماذج. |
| **البحث المعمّق** | زر التلسكوب (`🔭`) | محرك بحث تكراري يتحكم فيه المستخدم صراحةً عبر `DeepResearch` و`TrawlSession`: يفكك الطلب إلى استعلامات موجهة، يبحث في Wikipedia REST وواجهات المواضيع المنظمة وYouTube (`yt-search`) ومسارات استرجاع HTML/Lite المرنة، يستخلص المحتوى عبر Cheerio، يعرض كتلة التفكير أسفل البطاقة الزمنية، ويصيغ إجابات موثقة بروابط ووسائط. |
| **الوكيل الذاتي** | وضع الوكيل | بيئة تشغيل هندسية محلية متكاملة تتضمن تخطيط المهام (`TaskGraph`)، و**32 أداة مسجّلة** (`30` مدمجة + `2` أداتَي مهارات ديناميكيتين، إضافة إلى أدوات خوادم MCP المتصلة)، وتنفيذ أوامر منخفض الصلاحية، وتتبع الفروقات والتراجع (Diffs & Rollback)، وبوابات الموافقة الأمنية، وتحليل خريطة الكود، واكتشاف خريطة الموقع، وأدوات Three.js ثلاثية الأبعاد، ومعاينات محلية مسجّلة، والتحقق الحي عبر Playwright. |

### أبرز الترقيات المعمارية

- **الحفاظ الكامل على Ollama Cloud والمحلي**: يحافظ النظام على بروتوكول وترويسات Ollama Cloud والمحلي دون تعديل مكسّر، مع اكتشاف حي للنماذج واختبار الاتصال.
- **فصل صارم لإعدادات البيئة (الشريط المدمج أسفل مربع الكتابة)**: مساحات العمل وخوادم MCP والمهارات توجد في شريط خفي مدمج أسفل مربع الإدخال — **وليس** داخل نافذة *النماذج ومفاتيح API* — ولكل منها نافذة مستقلة تماماً بحالتها واعتمادياتها.
- **خزنة مفاتيح مشفّرة وأمان محلي محصّن**: تبقى جميع مفاتيح API على الخادم فقط داخل `SecretVault` مشفّر بـ AES-256-GCM ومدعوم بـ SQLite (`node:sqlite`)، مع توليد تلقائي لأسرار `.env` المحلية (`chmod 0600`)، والتحقق من CSRF/Origin، وجلسات المالك المحلي، ومحدد معدل الطلبات، وحماية SSRF المثبتة بـ DNS (`urlGuard.ts`).
- **توجيه متعدد المزودين وتعافٍ من الأخطاء**: يوحّد `llmRouter` دعم 5 صيغ اتصال (`openai` و`anthropic` و`ollama` و`gemini` و`aihorde`) مع اكتشاف ديناميكي للنماذج، وفحص الأداء، وتشخيص واضح للأخطاء، وإعادة المحاولة بنموذج بديل بنقرة واحدة.
- **حفظ الجلسات والبحث الفوري والانتقال**: يحفظ النظام آخر وضع ونموذج لكل محادثة عبر إعادة التحميل، مع دعم تطبيع النصوص العربية في البحث والتمرير المباشر للرسالة المطابقة وإبرازها مؤقتاً.
- **ملف ذاكرة مشترك عبر النماذج**: طبقة ذاكرة اختيارية مشتركة عبر جميع المزودين مع إعدادات إيقاف مؤقت واستئناف وتعديل يدوي ومزامنة خلفية وتخصيص نموذج الذاكرة.
- **محركا خريطة الكود وخريطة التدفقات المدمجان**: تحليل اعتماديات محلي (`codeGraphEngine.ts`) يدعم CommonJS/ESM وHTML/CSS وPython واكتشاف الدورات (DFS)، إضافة إلى مسح المسارات والتدفقات (`sitemapFlowEngine.ts`).
- **المعاينة الحية المسجّلة وحماية المتصفح**: تسجيل معاينة محلية مقيدة بنطاق التشغيل (`127.0.0.1:<port>`) برموز مؤقتة ومدة صلاحية 30 دقيقة، مما يتيح التحقق عبر Playwright مع حظر الروابط غير المسجلة أو العابرة للجلسات أو شبكات النظام الداخلية.
- **استوديو المشاهد ثلاثية الأبعاد**: تكامل Three.js / React Three Fiber / Drei (`threejsWorkspaceTools.ts` و`ThreeViewport.tsx`) لتوليد ومعاينة المشاهد ثلاثية الأبعاد.
- **دعم ثنائي اللغة RTL/LTR متقن**: خطوط مصممة بعناية للعربية (`IBM Plex Sans Arabic` و`Cairo`) والإنجليزية (`Inter`) مع الوضعين الداكن والفاتح للحاسوب والهاتف.

---

## المعمارية عالية المستوى

```mermaid
flowchart TB
    subgraph Client [الواجهة الأمامية — React 19 / Vite / Tailwind v4]
        UI[الدردشة والبحث المعمّق والخط الزمني للوكيل]
        Sidebar[الشريط الجانبي والبحث المطبّع]
        Composer[مربع الكتابة وزر التلسكوب / تبديل الوضع]
        Tray[الشريط المدمج أسفل الإدخال\nمساحات العمل · خوادم MCP · المهارات]
        Modals[نوافذ مستقلة\nWorkspaceModal · McpServersModal · SkillsModal]
        Settings[نافذة النماذج ومفاتيح API + مركز المزودين]
        FP[معالج المستندات محلياً\nOCR · PDF · DOCX · XLSX]
        Three[ThreeViewport — R3F / Three.js]
    end

    subgraph Backend [الخادم الخلفي — Node.js 22+ / Express Proxy]
        Sec[طبقة الأمان\nالمصادقة · Origin · Rate Limiter · URL Guard]
        Vault[(خزنة الأسرار المشفّرة SecretVault)]
        DB[(قاعدة بيانات node:sqlite\n21 جدولاً علائقياً)]
        Router[موجّه النماذج متعدد المزودين والجدولة]
        DRE[محرك البحث المعمّق وTrawl]
        Mem[محرك الذاكرة والعناوين]
        Agent[بيئة تشغيل الوكيل\nالحلقة · TaskGraph · السياسات · الموافقات]
    end

    subgraph Capabilities [الأنظمة الفرعية للوكيل]
        Tools[32 أداة مسجّلة\n30 مدمجة · 2 مهارات · +MCP]
        Graph[محركا خريطة الكود وخريطة التدفقات]
        MCP[مدير عميل MCP\nstdio / HTTP]
        Skills[محمّل مهارات SKILL.md\n5 مهارات مثبّتة مسبقاً]
        PW[جسر Playwright\nحارس المعاينة المسجّلة]
        Design[أدوات UI UX Pro Max وDESIGN.md]
    end

    subgraph External [مزودو الذكاء الاصطناعي ومصادر الويب]
        Ollama[Ollama Cloud والمحلي]
        Official[6 مزودين رسميين\nOpenAI · Anthropic · Gemini · xAI · DeepSeek · Qwen]
        FreeCat[46 مزوداً مجانياً ومجتمعياً\n488 نموذجاً مُفهرساً]
        Custom[نقاط نهاية مخصصة متوافقة]
        Search[Wikipedia REST · واجهات المواضيع · yt-search · Cheerio]
    end

    UI --> Composer
    Composer --> Tray
    Tray --> Modals
    UI --> Sidebar
    UI --> FP
    UI --> Three
    Settings --> Sec
    Modals --> Sec

    UI --> Sec
    Sec --> Router
    Sec --> DRE
    Sec --> Agent
    Sec --> Mem
    Router --> Vault
    Router --> DB
    Agent --> DB
    Mem --> DB

    Router --> Ollama
    Router --> Official
    Router --> FreeCat
    Router --> Custom

    DRE --> Search
    DRE --> Router

    Agent --> Tools
    Agent --> Graph
    Agent --> MCP
    Agent --> Skills
    Agent --> PW
    Agent --> Design
```

*للاطلاع على مخططات التسلسل التفصيلية (تدفق الأمان، حلقة البحث المعمّق، دورة موافقات الوكيل، ومخطط قاعدة البيانات)، راجع [`MERMAID.ar.md`](./MERMAID.ar.md).*

---

## أبرز القدرات

### المحادثات والوسائط والمستندات
- **استخراج الملفات محلياً داخل المتصفح**: الصور (OCR عربي وإنجليزي عبر `tesseract.js` مع `ara.traineddata` و`eng.traineddata`)، ملفات PDF (`pdfjs-dist`)، Word (`.docx` عبر `mammoth`)، Excel (`.xlsx` عبر `read-excel-file`)، وملفات الكود — تُعالج محلياً دون رفعها لخدمات تحويل خارجية.
- **عرض مخرجات غني**: Markdown وGFM (`react-markdown` و`remark-gfm`)، تمييز الكود البرمجي (`react-syntax-highlighter`)، مخططات Mermaid تفاعلية (`mermaid`)، جداول منظمة، روابط موثقة داخل النص، وتضمين YouTube.
- **التصدير**: تصدير عالي الجودة إلى PDF عبر `jspdf` و`html2canvas` مع دعم تشكيل الحروف العربية.
- **مرونة البث المباشر**: أزرار الإيقاف المؤقت والإلغاء، عرض فوري لتشغيلات الوكيل، تشخيص منظم للأخطاء، وإعادة المحاولة بنموذج بديل بنقرة واحدة عند حدوث `HTTP 429` أو انقطاع المزود.

### تجربة الواجهة ومساحة العمل
- **الشريط المدمج أسفل مربع الإدخال**: وصول سريع مع عدّادات حية ومؤشر مساحة العمل النشطة إلى:
  - **مساحات العمل** (`WorkspaceModal`) — تسجيل المجلدات المحلية، وضع القراءة فقط، تصفح مسارات النظام، معاينة الفروقات والتراجع.
  - **خوادم MCP** (`McpServersModal`) — تهيئة خوادم `stdio` المحلية أو `HTTP` البعيدة ومستويات الصلاحيات والاتصال/إعادة الاتصال/الفصل.
  - **المهارات** (`SkillsModal`) — اكتشاف وفحص وتثبيت والتحقق من وتفعيل/تعطيل وتحديث حزم `SKILL.md`.
- **نافذة النماذج ومفاتيح API** (`SettingsModal`) — مركّزة حصرياً على **Ollama (السحابي والمحلي)**، و**المزودين الرسميين**، و**المزودين المخصصين**.
- **مركز المزودين** (`ProviderHubModal`) — تصفح وتفعيل واختبار وتهيئة 46 مزوداً مجانياً ومجتمعياً و488 نموذجاً.

---

## منظومة المزودين

| الفئة | العدد | المزودون / الصيغ المدعومة |
| :--- | :--- | :--- |
| **Ollama** | سحابي + محلي | بروتوكول Ollama `/api/chat` الأصلي مع تحديث حي للنماذج واختبار مباشر. |
| **الرسميون المدمجون** | 6 مزودين | OpenAI، Anthropic، Google Gemini، xAI Grok، DeepSeek، Alibaba Qwen / DashScope. |
| **المجانيون والمجتمعيون المُفهرسون** | 46 مزوداً (488 نموذجاً) | Pollinations، OVHcloud AI Endpoints، Kilo Gateway، AI Horde، LLM7، Groq، OpenRouter، Mistral AI، NVIDIA NIM، Cohere، Cloudflare Workers AI، Zhipu AI (Z.ai)، Hugging Face Router، Cerebras، SambaNova، Requesty، ModelScope، Moondream، SEA-LION، Typhoon، و26 مزوداً إضافياً. |
| **مزودون مخصصون** | غير محدود | أي نقطة نهاية يحددها المستخدم بصيغ `openai` أو `anthropic` أو `ollama` أو `gemini` أو `aihorde` (مع فحص SSRF). |

---

## الوكيل الذاتي والأدوات والمهارات

### 32 أداة مسجّلة للوكيل (`server/agent/toolRegistry.ts` + `skillLoader.ts`)
تسجّل Lorph **30 أداة مدمجة** إضافة إلى **أداتَي مهارات ديناميكيتين** (`32` أداة قبل توصيل خوادم MCP الخارجية التي تضيف أدواتها ديناميكياً عبر `mcpManager.ts`). وعند عدم إرفاق مساحة عمل نشطة، يُبلّغ مؤشر صحة الأدوات عن `28/32` (`27 جاهزة` + `1 تتطلب موافقة`)، بينما تطلب `3` أدوات تعديل مساحة عمل `requires_workspace` وتُبلّغ `exec_elevated_command` عن `provider_unsupported` عند التشغيل بصلاحيات root.

- **مساحة العمل ونظام الملفات (13)**: `workspace_list_files`, `workspace_search`, `workspace_read_file`, `workspace_write_file`, `workspace_apply_patch`, `workspace_edit_file`, `workspace_rollback`, `fs_list`, `fs_search`, `fs_read`, `fs_mkdir`, `fs_write_file`, `fs_delete`
- **التنفيذ وGit (4)**: `git_status`, `git_diff`, `exec_command`, `exec_elevated_command`
- **ذكاء الكود والمعمارية (5)**: `project_overview`, `project_search_content`, `project_find_symbol`, `code_graph_analyze`, `sitemap_flow_scan`
- **التخطيط والبحث (3)**: `task_plan_update`, `web_search_and_read`, `web_deep_research`
- **التصميم و3D والتحقق الحي (5)**: `ui_ux_pro_max_search`, `awesome_design_md_fetch`, `threejs_generate_scene`, `img2threejs_reconstruct`, `playwright_browser` *(يتضمن `register_preview` لمعاينات `127.0.0.1:<port>` و`scroll`)*
- **أدوات المهارات الديناميكية (2)**: `load_skill`, `run_skill_script` *(إضافة إلى أدوات MCP المتصلة ديناميكياً)*

### المهارات المعيارية المثبّتة مسبقاً (`.lorph/skills/`)
تُكتشف المهارات تلقائياً وتُحمّل عند الحاجة فقط:
1. **`ui-ux-pro-max`** — ذكاء تصميم واجهات المستخدم وتجربة المستخدم ولوحات الألوان وتنسيق الخطوط وإمكانية الوصول وأنماط الرسوم البيانية.
2. **`design-taste-frontend`** — التوجيه الفني المميز للواجهات الأمامية والتخطيطات المدفوعة بالمحتوى ومراجعة التجاوب.
3. **`impeccable`** — نقد الواجهات الأمامية وصقلها والرسوم المتحركة والتدقيق وسير عمل `DESIGN.md`.
4. **`img2threejs`** — إعادة بناء النماذج ثلاثية الأبعاد الإجرائية في Three.js.
5. **`playwright-cli`** — أتمتة المتصفح والتحقق التفاعلي واختبارات النهاية إلى النهاية.

---

## نموذج الأمان والعزل

تعتمد Lorph مبدأ الدفاع المتعدد الطبقات مع تشغيل محلي أولاً:

- **خزنة المفاتيح على الخادم (`SecretVault`)**: لا تعود مفاتيح API الخام إلى المتصفح مطلقاً؛ لا يظهر في الواجهة سوى معاينة مقنّعة.
- **التهيئة التلقائية للأسرار المحلية (`localEnvSecrets.ts`)**: عند أول تشغيل محلي (بما في ذلك Linux/Kali)، يولّد النظام تلقائياً `LORPH_MASTER_KEY` و`LORPH_SESSION_SECRET` داخل `.env` بصلاحيات `chmod 0600` عند غيابهما.
- **التحقق من الأصل والجلسات ومعدل الطلبات**: يفرض `authMiddleware.ts` التحقق من المضيف/الأصل وجلسات المالك المحلي (`LORPH_AUTH_MODE="local_single_user"`) ورمز `X-Lorph-CSRF` مع `SlidingWindowRateLimiter` على المسارات الحساسة.
- **حماية SSRF (`urlGuard.ts`)**: يتحقق من الروابط الصادرة مع تصنيف عناوين IP وتثبيت DNS لمنع الوصول إلى الشبكات الخاصة ونقاط بيانات السحابة الداخلية.
- **التنفيذ المعزول ومستويات الموافقة**: تُنفّذ أوامر الطرفية بعامل منخفض الصلاحية (`setpriv --no-new-privs` و`uid=65534` عند التوفر) مع سياسات موافقة عبر جميع مستويات الخطورة الستة: `read_only` و`workspace_write` و`external_write` و`command_exec` و`elevated_exec` و`external_network`.
- **حارس معاينة المتصفح والتحكم التلقائي الاختياري (`playwrightBridge.ts`)**: يدعم `playwright_browser` إدارة عدة تبويبات (`tab_list` و`tab_new` و`tab_select` و`tab_close`) والتنقل (`go_back` و`go_forward` و`reload` و`find`) وحقول النماذج (`select` و`check` و`uncheck` واستعادة `fill` مع التحقق من القيمة)، ورصد تحديات الأمان (CAPTCHA/Cloudflare) مع إيقاف مؤقت لتحويل التحكم يدوياً للمستخدم، ووضع متصفح تلقائي اختياري مقيّد بالتشغيل (مُعطّل افتراضياً، قابل للإلغاء فوراً، ومقصور على المتصفح مع إبقاء التأكيد الصريح للإجراءات الحساسة غير القابلة للتراجع). وتبقى المعاينات المحلية محصورة في `127.0.0.1:<port>` المرتبطة بالـ `runId` النشط بصلاحية 30 دقيقة أو روابط HTTPS العامة المعتمدة.
- **تتبع الفروقات والتراجع**: كل تعديل على مساحة العمل يُسجّل في SQLite (`agent_run_diffs`) لإمكانية المراجعة والتراجع النظيف.

---

## بنية المشروع

```text
.
├── server.ts                       # خادم Express API ومضيف Vite للتطوير والإنتاج
├── server/
│   ├── llmRouter.ts                # التوجيه متعدد المزودين وربط الخزنة والبدائل
│   ├── providerAdapters.ts         # محولات الصيغ (OpenAI/Anthropic/Ollama/Gemini/AI Horde)
│   ├── providerScheduler.ts        # الجدولة وخوارزميات اختيار المزودين
│   ├── freellmCatalogData.ts       # 46 مزوداً مجانياً ومجتمعياً و488 نموذجاً
│   ├── deepResearch.ts             # محرك البحث المعمّق عبر الويب وYouTube
│   ├── trawl/                      # إدارة حالة البحث وتنسيق Trawl
│   ├── memoryAndTitleEngine.ts     # ملف الذاكرة المشترك وتوليد العناوين الذكية
│   ├── storageDb.ts                # طبقة التخزين المحلية node:sqlite
│   ├── dbMigrations.ts             # ترحيلات المخطط الإضافية (21 جدولاً)
│   ├── security/                   # SecretVault وauthMiddleware وurlGuard وrateLimiter وlocalEnvSecrets
│   └── agent/                      # AgentRuntime وAgentLoop وTaskGraph وPolicyEngine
│                                   # 30 أداة مدمجة، MCPManager، SkillLoader (+2 أداتين)
│                                   # CodeGraphEngine وSitemapFlowEngine وPlaywrightBridge
│                                   # أدوات ThreeJS والتصميم
├── src/
│   ├── App.tsx                     # التطبيق الجذر ومربع الإدخال والشريط المدمج
│   ├── components/                 # 36 مكون واجهة معياري (نوافذ مستقلة لمساحات العمل
│   │                               # وMCP والمهارات والإعدادات والخط الزمني وThreeViewport)
│   ├── hooks/                      # خطافات بث الوكيل وإدارة الحالة
│   ├── services/                   # خدمات الاتصال والمزامنة وواجهات الوكيل
│   ├── i18n/                       # ترجمات كاملة للعربية (RTL) والإنجليزية (LTR)
│   └── lib/                        # أدوات تصدير PDF والتمرير
├── shared/                         # مساعدات مشتركة بين الواجهة والخادم
├── .lorph/skills/                  # 5 حزم مهارات SKILL.md مثبّتة مسبقاً
├── lorph_v3_ar_16x9.mp4            # النسخة العربية MP4
├── lorph_v3_en_16x9.mp4            # النسخة الإنجليزية MP4
├── tests/                          # اختبارات Vitest الآلية للمحولات ونواة الوكيل
│                                   # والأمان والمهارات وMCP وسلامة مساحة العمل
├── .env.example                    # قالب متغيرات البيئة الآمن
├── MERMAID.md                      # المخططات المعمارية الكاملة (الإنجليزية)
├── MERMAID.ar.md                   # المخططات المعمارية الكاملة (العربية)
├── README.md                       # توثيق المشروع (الإنجليزية)
└── README.ar.md                    # توثيق المشروع (العربية)
```

---

## التثبيت والتشغيل

### 1. المتطلبات الأساسية
- **Node.js 22.5+** (مطلوب لميزة `node:sqlite` المدمجة `DatabaseSync`)
- **npm** (أو مدير حزم متوافق)
- اختيارياً: مفاتيح API لـ **Ollama Cloud** أو **OpenAI** أو **Anthropic** أو **Google Gemini** أو **xAI** أو **DeepSeek** أو **Alibaba DashScope** أو أي من المزودين الـ46 المجانيين — أو التشغيل محلياً بالكامل عبر **Ollama Local**.

### 2. استنساخ المستودع
```bash
git clone https://github.com/AL-MARID/Lorph.git
cd Lorph
```

### 3. تهيئة البيئة (اختياري)
انسخ `.env.example` إلى `.env` إذا أردت تخصيص الإعدادات:
```bash
cp .env.example .env
```
أهم المتغيرات في `.env.example`:
```env
LORPH_MASTER_KEY=               # يُولّد تلقائياً محلياً (chmod 0600) عند تركه فارغاً
LORPH_SESSION_SECRET=           # يُولّد تلقائياً محلياً (chmod 0600) عند تركه فارغاً
LORPH_AUTH_MODE="local_single_user"
LORPH_BIND_HOST="127.0.0.1"
APP_URL=""                      # رابط عام اختياري عند النشر خلف Reverse Proxy
```
> *يمكنك إضافة مفاتيح API وتحديثها واختبارها وحذفها مباشرة من نافذة **النماذج ومفاتيح API** أثناء التشغيل دون إعادة تشغيل الخادم.*

### 4. تثبيت الاعتماديات
```bash
npm install
```

### 5. تشغيل خادم التطوير
```bash
npm run dev
```
يشغّل مسارات Express `/api/*` مع وسيط Vite على `http://127.0.0.1:3000`.

### 6. البناء والتدقيق والاختبارات
```bash
npm run lint     # فحص الأنواع عبر TypeScript (tsc --noEmit)
npm test         # تشغيل جميع مجموعات اختبارات Vitest
npm run build    # بناء نسخة الإنتاج عبر Vite
npm start        # تشغيل الخادم (tsx server.ts)
```

---

## نظرة عامة على واجهات API

| المجموعة | أبرز المسارات |
| :--- | :--- |
| **الصحة والمصادقة** | `GET /api/health`, `GET/POST /api/auth/session`, `POST /api/auth/logout` |
| **الجلسات والذاكرة** | `GET/POST /api/sessions`, `PATCH/DELETE /api/sessions/:id`, `POST /api/sessions/:id/generate-title`, `GET/DELETE /api/memory`, `PATCH /api/memory/settings`, `POST /api/memory/sync`, `POST /api/memory/update` |
| **المزودون والمفاتيح** | `GET /api/llm/providers`, `GET /api/llm/models`, `POST /api/llm/providers/key`, `POST/PATCH/DELETE /api/llm/providers/:providerId/models`, `POST /api/llm/benchmark`, `GET /api/llm/analytics`, `GET/POST /api/settings/keys`, `POST /api/settings/ollama/models/refresh`, `POST /api/settings/ollama/local/models/refresh`, `GET/POST/PATCH/DELETE /api/settings/custom-providers` |
| **الدردشة والبحث** | `POST /api/chat`, `POST /api/deep-research`, `GET /api/download-proxy` |
| **الملفات ومساحات العمل** | `GET /api/fs/roots`, `GET /api/fs/list`, `GET /api/fs/search`, `GET /api/fs/read`, `GET /api/fs/content-search`, `POST /api/fs/mkdir`, `GET/POST/PATCH/DELETE /api/workspaces`, `GET /api/workspaces/:id/files`, `GET /api/workspaces/:id/diff` |
| **تشغيل الوكيل** | `POST/GET /api/agent/runs`, `GET /api/agent/runs/:id/stream`, `POST /api/agent/runs/:id/approve|pause|resume|cancel|rollback|takeover|return-control|revoke-browser-approval|browser-autonomous|browser-action`, `GET /api/agent/tools/health`, `POST /api/agent/verify-tools`, `GET /api/code-graph`, `GET /api/sitemap-flow` |
| **المهارات وMCP** | `GET /api/skills`, `POST /api/skills/discover|inspect|install`, `PATCH/DELETE /api/skills/:id`, `GET/POST /api/mcp/servers`, `POST /api/mcp/servers/:id/connect|reconnect|disconnect`, `POST /api/mcp/reconnect-all` |

---

## المشكلات التاريخية التي تم حلها

| الخلل / الثغرة | السبب الجذري | الحل المُطبّق |
| :--- | :--- | :--- |
| **كشف مفاتيح API في أدوات المطور** | كانت الواجهة ترسل ترويسات `Authorization: Bearer` مباشرة وتستخدم وسطاء CORS عامين (`corsproxy.io`) عند فشل الطلبات. | وُجّهت جميع الطلبات الخارجية عبر وسيط Express الداخلي `/api/*` المدعوم بخزنة `SecretVault` المشفّرة بـ AES-256-GCM داخل SQLite. لا يتلقى المتصفح سوى معاينة مقنّعة، وأُزيلت جميع وسطاء CORS العامة بالكامل — يعمل الجلب الآن حصرياً عبر `safeFetchWithUrlGuard` المثبت بـ DNS. |
| **فشل البحث عبر DuckDuckGo** | كان سحب صفحات `https://lite.duckduckgo.com/lite/` يواجه تحديات الحماية الآلية وصفحات CAPTCHA. | أُعيد بناء مسار الاسترجاع الأساسي ليعتمد على Wikipedia REST Search API وواجهات المواضيع المنظمة و`yt-search`، مقترناً بتحليل Cheerio ومسارات HTML/Lite الاحتياطية عند فشل الجلب المباشر. |
| **عدم حتمية تفعيل البحث** | كان كشف النية بالتعبيرات النمطية يطلق البحث تلقائياً حتى عندما يريد المستخدم إجابة سريعة مباشرة. | أُضيف زر التلسكوب الصريح داخل شريط الإدخال (ويُحفظ الآن لكل جلسة بجانب أوضاع الدردشة والوكيل). |
| **محدودية اختيار النماذج** | قائمة ثابتة داخل الكود دون واجهة لإضافة أو حذف النماذج. | أُضيفت نافذة *النماذج ومفاتيح API* ومركز المزودين مع حفظ محلي وSQLite، وتسجيل فوري في القائمة، ودعم Ollama Cloud/Local و6 مزودين رسميين و46 مزوداً مجانياً/مجتمعياً (488 نموذجاً) ونقاط نهاية مخصصة غير محدودة. |

---

## الانضمام للمجتمع والمساهمة

بدأت Lorph كمهمة هندسية شخصية لجسر الفجوة بين البحث السريع متعدد النماذج والتنفيذ المحلي الموثوق — وهي الآن جاهزة لمجتمع المصادر المفتوحة لتطويرها أبعد من ذلك. **سواء كنت مهندس أنظمة أو مصمم واجهات أو باحث ذكاء اصطناعي أو مطوّر مهارات أو مترجماً، فمساهماتك ومقترحاتك مرحّب بها.**

### مجالات مساهمة عالية الأثر
- **محولات مزودين جدد وتحديث قائمة النماذج المجانية**: إضافة نقاط نهاية مفتوحة/محلية حديثة أو تحسين توحيد استدعاء الأدوات في `server/providerAdapters.ts` و`server/llmRouter.ts`.
- **مهارات وكيل قابلة لإعادة الاستخدام (`SKILL.md`)**: إضافة مهارات متخصصة ومفحوصة (تطوير الهاتف، التدقيق الأمني، علم البيانات، DevOps، إمكانية الوصول) تُحمّل عند الحاجة عبر `skillLoader.ts`.
- **تكاملات خوادم MCP**: توسيع تكاملات خوادم `stdio`/HTTP الآمنة والمقيّدة بمستويات الصلاحيات.
- **جودة البحث المعمّق والاسترجاع**: تحسين توسيع الاستعلامات متعددة اللغات (خاصة العربية/الإنجليزية)، وإزالة التكرار، والتوثيق المرجعي.
- **محللات اللغات في خريطة الكود**: توسيع `codeGraphEngine.ts` لدعم أعمق للغات Go وRust وJava وC/C++ ومخططات SQL.
- **تجربة المستخدم وإمكانية الوصول وRTL/LTR**: تحسين التنقل بلوحة المفاتيح ودعم قارئات الشاشة والأجهزة المحمولة والترجمات في `src/i18n/translations.ts`.
- **التدقيق الأمني ومجموعات الاختبارات**: اختبار `urlGuard.ts` و`policyEngine.ts` والتنفيذ المعزول، وإضافة تغطية Vitest داخل `tests/`.

### خطوات المساهمة السريعة
1. أنشئ Fork للمستودع وفرعاً مخصصاً للميزة (`git checkout -b feat/your-improvement`).
2. اجعل تغييراتك نظيفة ومكتوبة بأنواع TypeScript وخالية من الأسرار (لا ترفع `.env` أو مفاتيح API أو `data/` أو ملفات `*.db*`).
3. شغّل فحوص التحقق قبل فتح Pull Request:
   ```bash
   npm run lint
   npm test
   npm run build
   ```
4. افتح Pull Request يشرح المشكلة والحل وكيفية الاختبار (تُقدّر لقطات الشاشة أو مخرجات الاختبارات لتعديلات الواجهة والوكيل).

---

## الترخيص

يوزّع هذا المشروع بموجب ترخيص MIT. راجع ملف [LICENSE](LICENSE) لمزيد من التفاصيل.
