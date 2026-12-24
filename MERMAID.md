**English** | [العربية](MERMAID.ar.md)

# Lorph Architecture & Sequence Diagrams (MERMAID.md)

<a href="./lorph_v3_en_16x9.mp4">lorph_v3_en_16x9.mp4</a> · <a href="./MERMAID.ar.md">العربية</a>

This document provides comprehensive architectural diagrams, security flows, execution sequences, state machines, and database entity relationships for the **Lorph AI Platform** — covering the **zero-touch Ollama Cloud/Local protocol**, **multi-provider routing & encrypted vault**, **Deep Research & Trawl engine**, **Autonomous Local Agent**, **strictly separated environment modals**, and **SQLite persistence layer**.

> For setup instructions, feature overview, historical fixes, and community contribution guidelines, see [`README.md`](./README.md) ([النسخة العربية](./README.ar.md)).

---

## 1. Full System Overview Architecture

```mermaid
flowchart TB
    subgraph Client [Browser Frontend — React 19 / Vite / Tailwind v4]
        UI[Chat, Deep Research & Agent Timeline]
        Sidebar[Chat Sidebar\nPer-Session Mode/Model + Search Highlight]
        Composer[Message Composer\nMode / Telescope Toggle + Model Picker]
        Tray[Nested Shadow Tray\nWorkspaces · MCP Servers · Skills]
        WModal[WorkspaceModal\nIndependent]
        MModal[McpServersModal\nIndependent]
        SModal[SkillsModal\nIndependent]
        Settings[Models & API Keys Modal\nOllama · Official · Custom]
        Hub[Provider Hub Modal\n46 Free Providers / 488 Models]
        FP[Local Document Processor\nOCR · PDF · DOCX · XLSX]
        Three[ThreeViewport\nThree.js / R3F]
    end

    subgraph Security [Security & Middleware Layer]
        Auth[authMiddleware.ts\nOrigin Check · Local Session]
        RL[SlidingWindowRateLimiter]
        Guard[urlGuard.ts\nSSRF & DNS-Pinned Lookup]
        Vault[(SecretVault\nAES-Encrypted Keys)]
    end

    subgraph Backend [Node.js 22+ / Express Server]
        Router[llmRouter.ts + providerAdapters.ts\n5 Wire Formats + Fallback Scheduler]
        DRE[deepResearch.ts + trawlEngine.ts\nMulti-Iteration Search & Scrape]
        Mem[memoryAndTitleEngine.ts\nCross-Model Memory Profile]
        DB[(node:sqlite — DatabaseSync\n21 Relational Tables)]
    end

    subgraph AgentCore [Autonomous Agent Runtime]
        AR[AgentRuntime + AgentLoop]
        TG[TaskGraph\nEvidence-Backed Progress]
        PE[PolicyEngine + ApprovalManager\nRisk Tiers & Diff Rollback]
        Tools[32 Registered Tools\n30 Built-in · 2 Skill · +MCP]
        Graph[CodeGraphEngine & SitemapFlowEngine]
        MCP[MCPManager\nstdio / HTTP Client]
        SL[SkillLoader\n5 Lazy SKILL.md Packs]
        PW[PlaywrightBridge\nRegistered Loopback Preview Guard]
        Design[UI UX Pro Max · DESIGN.md · ThreeJS Tools]
    end

    subgraph External [AI Providers & Web Sources]
        Ollama[Ollama Cloud & Local\nZero-Touch Protocol]
        Official[OpenAI · Anthropic · Gemini\nxAI · DeepSeek · Qwen]
        FreeCat[46 Free/Community Providers\n488 Models]
        Custom[Custom Compatible Endpoints]
        Search[Wikipedia REST · Topic APIs\nyt-search · HTML/Lite Fallbacks · Cheerio]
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

## 2. DevTools Security & Encrypted Secret Vault Flow

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant DevTools as Browser DevTools (Network/Storage)
    participant Client as React Frontend
    participant Sec as Auth & Rate Limiter
    participant Vault as SecretVault (SQLite Encrypted)
    participant Router as llmRouter.ts
    participant Upstream as Ollama / Official / Free / Custom Provider

    Note over User,Client: First local boot auto-generates LORPH_MASTER_KEY & LORPH_SESSION_SECRET (.env chmod 0600)
    User->>Client: Enter Provider API Key in "Models & API Keys"
    Client->>Sec: POST /api/settings/keys or /api/llm/providers/key
    Sec->>Vault: Encrypt raw key using LORPH_MASTER_KEY & persist
    Vault-->>Client: { configured: true, keyPreview: "sk-...94fa" }
    Note over DevTools,Client: Browser sees only masked preview — raw key never leaves backend.

    User->>Client: Submit Prompt
    Client->>Sec: POST /api/chat { model, messages, sessionId }
    Note over DevTools,Sec: DevTools shows ZERO upstream Authorization headers or CORS proxies.
    Sec->>Router: Validate origin, session & rate limit
    Router->>Vault: Decrypt key in memory for target provider only
    Router->>Upstream: Authenticated request (native wire format)
    Upstream-->>Router: HTTP 200 Stream
    Router-->>Client: SSE / Streamed Chunks
    Client-->>User: Real-time UI response
```

---

## 3. Multi-Provider LLM Routing & Fallback Scheduler

```mermaid
flowchart LR
    Req["POST /api/chat\nor Agent Step"] --> Resolve[Resolve Model ID\n& Target Provider]
    Resolve --> Format{Wire Format Adapter}
    Format -->|ollama| OLL[Ollama Cloud / Local\nZero-Touch Protocol]
    Format -->|openai| OAI[OpenAI-Compatible\nOpenAI · xAI · DeepSeek · Qwen · Free/Custom]
    Format -->|anthropic| ANT[Anthropic Messages API]
    Format -->|gemini| GEM[Google Gemini API]
    Format -->|aihorde| HOR[AI Horde Queue Adapter]

    OLL --> Stream[Stream Assembler\n& toolCallAssembler.ts]
    OAI --> Stream
    ANT --> Stream
    GEM --> Stream
    HOR --> Stream

    Stream -->|Success| Out[SSE Tokens & Tool Calls]
    Stream -->|HTTP 429 / Error| Diag[Structured Error Diagnostics\nArabic & English]
    Diag --> Retry[One-Click Fallback Model Retry\nin Chat & Agent Timeline]
```

---

## 4. Deep Research & Trawl Execution Loop

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as Chat View (ResearchTimeline)
    participant Engine as deepResearch.ts + TrawlSession
    participant Guard as urlGuard.ts (SSRF Guard)
    participant Search as Wikipedia REST · Topic APIs · yt-search
    participant Web as Target Sites + Cheerio Scraper
    participant LLM as Selected LLM via llmRouter

    User->>UI: Activate Telescope Toggle ("Deep Research") & Send Query
    UI->>Engine: POST /api/deep-research { query, model }
    Engine-->>UI: Emit structured step: Analyzing intent & planning queries
    Engine->>LLM: Decompose intent into targeted search queries
    LLM-->>Engine: Query plan

    loop Multi-Iteration Research Pass
        Engine-->>UI: Emit step: Parallel web & video search
        par Parallel Sources
            Engine->>Search: Wikipedia REST Search
            Engine->>Search: Structured Topic APIs
            Engine->>Search: YouTube Search (yt-search)
            Engine->>Search: Resilient HTML/Lite Fallback Paths
        end
        Search-->>Engine: Deduplicated candidate sources
        Engine-->>UI: Emit step: Reading & extracting top pages
        loop Fetch & Parse Pages
            Engine->>Guard: Validate target URL & pin DNS
            Guard->>Web: Fetch HTML safely
            Web-->>Engine: Cheerio sanitized text, OpenGraph & video metadata
        end
        opt Additional knowledge gap detected
            Engine->>LLM: Generate refinement queries
        end
    end

    Engine-->>UI: Render ThinkingBlock neatly BELOW timeline card
    Engine->>LLM: Synthesize answer with scraped context & inline citations
    LLM-->>Engine: Streamed report + verified links + rich media
    Engine-->>UI: Final interactive research report & follow-up suggestions
```

---

## 5. Autonomous Agent, Approval Tiers & Live Preview Loop

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as Agent Timeline & Composer
    participant RT as AgentRuntime & AgentLoop
    participant TG as TaskGraph (Evidence-Backed)
    participant PE as PolicyEngine & ApprovalManager
    participant Exec as ToolRegistry / Worker (uid=65534)
    participant PW as PlaywrightBridge (Preview Guard)

    User->>UI: Submit Task (Agent Mode — optimistic run card shown instantly)
    UI->>RT: POST /api/agent/runs { goal, workspaceId, model }
    RT->>TG: Initialize task plan & stream SSE events
    loop Reasoning & Tool Steps
        RT->>PE: Evaluate proposed tool call risk tier
        alt Approval Required (workspace_write / external_write / command_exec / elevated_exec / external_network)
            PE-->>UI: Emit AgentApprovalCard
            User->>PE: POST /api/agent/runs/:id/approve
        end
        PE->>Exec: Execute tool (FS, Edit, Patch, CodeGraph, Skills, MCP, Git, Shell)
        Exec-->>RT: Tool result + diff recorded in agent_run_diffs
        RT->>TG: Update task status ONLY from verified tool evidence
        opt Live Web Verification Requested
            RT->>PW: register_preview (127.0.0.1:port, runId, ephemeral token, 30m TTL)
            PW->>PW: validateBrowserNavigationUrl (blocks unregistered / cross-run / private / metadata)
            PW-->>RT: Verified screenshot & DOM/console checks
        end
        RT-->>UI: Stream activity, terminal logs, diffs & updated TaskGraph
    end
    RT->>TG: finalizeOpenTasks (failed run marks only active task failed)
    RT-->>UI: Final summary + Jump to Live Workspace + Diff/Rollback controls
```

---

## 6. Strictly Separated Environment Modals & Model Lifecycle

```mermaid
stateDiagram-v2
    [*] --> WorkspaceReady: App Boot (Session Mode & Model Restored)

    state "Models & API Keys Modal (Isolated)" as SettingsFlow {
        SettingsOpen --> OllamaTab: Ollama Cloud / Local
        SettingsOpen --> OfficialTab: 6 Official Providers
        SettingsOpen --> CustomTab: Custom Compatible Providers
        OllamaTab --> KeyVaultSave: POST /api/settings/keys
        OfficialTab --> KeyVaultSave
        CustomTab --> LocalPersist: Sync Dropdown & SQLite
    }

    state "Nested Shadow Tray (Below Composer)" as TrayFlow {
        TrayIdle --> WorkspaceModal: Click Workspaces
        TrayIdle --> McpModal: Click MCP Servers
        TrayIdle --> SkillsModal: Click Skills
        WorkspaceModal --> TrayIdle: Escape / Close
        McpModal --> TrayIdle: Escape / Close
        SkillsModal --> TrayIdle: Escape / Close
    }

    WorkspaceReady --> SettingsFlow: Top/Model Menu -> Manage
    WorkspaceReady --> TrayFlow: Direct Click Under Composer
    SettingsFlow --> WorkspaceReady: Close
    TrayFlow --> WorkspaceReady: Independent Refresh
```

---

## 7. SQLite Persistence Schema Overview (`node:sqlite`)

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

*Additional tables include `users`, `auth_sessions`, `memory_settings`, `memory_jobs`, `custom_providers`, and `app_endpoints`.*

---

## 8. Architectural Upgrade & Vulnerability Resolution Matrix

| Component | Historical Vulnerability / Deficiency | Resolution Architecture | Verification |
| :--- | :--- | :--- | :--- |
| **API Key Storage** | Keys exposed in client-side headers and third-party CORS proxies (`corsproxy.io`) visible in DevTools. | Server-side credential isolation in AES-256-GCM encrypted Express `SecretVault` (`node:sqlite`); zero upstream secrets in DevTools and all public CORS proxies completely removed (`deepResearch.ts` HTML scraping uses DNS-pinned `safeFetchWithUrlGuard`). | Verified: Zero secret headers or public CORS proxies in codebase. |
| **Web Search** | DuckDuckGo Lite scraping blocked by bot anomaly detection / CAPTCHA puzzles. | Multi-tier search architecture: Wikipedia REST Search API + structured topic APIs + `yt-search` + Cheerio scraper (with resilient HTML/Lite fallback paths in `deepResearch.ts`) behind `urlGuard.ts`. | Verified: Resilient multi-source retrieval. |
| **Search Autonomy** | Automatic regex guessing user intent caused unwanted slow deep research. | Explicit Telescope Toggle Button inside the message composer (Default: fast chat; Active: Deep Research mode). | Verified: 100% deterministic per-session control. |
| **Model Customization** | Hardcoded static models only with no dynamic endpoint management. | Dynamic *Models & API Keys* modal + Provider Hub supporting Ollama Cloud/Local, 6 official providers, 46 free/community providers (488 models), and unlimited custom endpoints. | Verified: Persists and syncs live with picker. |
