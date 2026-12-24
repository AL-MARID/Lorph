**English** | [العربية](README.ar.md)

# Lorph — Open-Source Multi-Provider AI Chat, Deep Research & Autonomous Agent Platform

<a href="./lorph_v3_en_16x9.mp4">lorph_v3_en_16x9.mp4</a> · <a href="./README.ar.md">العربية</a>

Lorph is a full-stack, local-first AI platform combining **high-speed multi-provider chat**, **iterative Deep Web Research**, and a **permission-gated Autonomous Coding & Browser Agent** inside a unified React 19 + Node.js/Express workspace.

Originally built as a streamlined Cloud Ollama research interface, Lorph has evolved into a modular, security-hardened platform supporting **Ollama Cloud & Local**, **6 official flagship providers**, **46 pre-cataloged free/community providers (488 models)**, **custom OpenAI/Anthropic/Ollama/Gemini-compatible endpoints**, **Model Context Protocol (MCP)** servers, **lazy-loaded `SKILL.md` skills**, **native AST code graph analysis**, **Three.js 3D scene tooling**, **Playwright live verification**, and full **Arabic (RTL) / English (LTR)** support.

> **Complete Architecture & Sequence Diagrams:** See [`MERMAID.md`](./MERMAID.md) ([النسخة العربية](./MERMAID.ar.md)) for full flowcharts, security sequences, Agent execution loops, state diagrams, and database entity relationships.

---

## Table of Contents

- [Core Modes & What's Evolved](#core-modes--whats-evolved)
- [High-Level Architecture](#high-level-architecture)
- [Key Capabilities](#key-capabilities)
- [Provider Ecosystem](#provider-ecosystem)
- [Autonomous Agent, Tools & Skills](#autonomous-agent-tools--skills)
- [Security & Isolation Model](#security--isolation-model)
- [Project Structure](#project-structure)
- [Installation and Setup](#installation-and-setup)
- [API Overview](#api-overview)
- [Resolved Historical Issues](#resolved-historical-issues)
- [Join the Community & Contribute](#join-the-community--contribute)
- [License](#license)

---

## Core Modes & What's Evolved

Lorph organizes every conversation around three explicit, per-session persisted modes—plus instant model switching and full history search:

| Mode | Trigger | Description |
| :--- | :--- | :--- |
| **Standard Chat** | Default | Fast streaming conversations with any configured LLM, clean thinking block rendering, local document attachments (OCR, PDF, DOCX, XLSX, code), and cross-model Memory Profile context. |
| **Deep Research** | Telescope Toggle (`🔭`) | Explicit user-controlled multi-iteration research engine powered by `DeepResearch` + `TrawlSession`: decomposes prompts into targeted queries, searches Wikipedia REST, structured topic APIs, YouTube (`yt-search`), and resilient HTML/Lite fallback retrieval paths, scrapes content with Cheerio, renders its thinking block neatly below the timeline card, and synthesizes cited answers with rich media. |
| **Autonomous Agent** | Agent Mode | Full local-first engineering runtime with task planning (`TaskGraph`), **32 registered tools** (`30` built-in + `2` dynamic skill tools, plus connected MCP server tools), isolated low-privilege command execution, live workspace diffs & rollback, approval gates, AST code graphing, sitemap discovery, 3D scene tools, registered preview sessions, and Playwright live verification. |

### Major Architectural Upgrades

- **Zero-Touch Ollama Cloud & Local Preservation**: Preserves Cloud Ollama and local Ollama streaming protocols and headers alongside live cloud/local model discovery and health testing.
- **Strictly Separated Environment Controls (Nested Composer Tray)**: Workspaces, MCP Servers, and Skills live in a subtle nested shadow tray directly underneath the message composer—**not** inside the *Models & API Keys* modal—and each opens its own completely independent modal dialog with isolated state and dependencies.
- **Encrypted Credential Vault & Hardened Local Security**: All provider API keys are kept strictly server-side inside an AES-encrypted `SecretVault` backed by SQLite (`node:sqlite`), with automatic local `.env` secret bootstrapping (`chmod 0600`), CSRF/Origin validation, session auth, rate limiting, and DNS-pinned SSRF protection (`urlGuard.ts`).
- **Multi-Provider Routing & Error Recovery**: Unified `llmRouter` supporting 5 wire formats (`openai`, `anthropic`, `ollama`, `gemini`, `aihorde`), dynamic model discovery, provider health benchmarking, clear error diagnostics, and one-click fallback model retry.
- **Per-Session Persistence & Instant Search Jump**: Remembers each chat's last `interactionMode` and `model` across reloads (including Agent-only sessions). Sidebar search supports Arabic normalization, smooth scrolling directly to the matched message, and temporary inline hit highlighting.
- **Cross-Model Memory Profile**: Shared user memory layer across all providers with opt-in settings, pause/resume, manual edits, background sync jobs, and dedicated model selection.
- **Native Code Graph & Sitemap Flow Engines**: Built-in dependency graphing (`codeGraphEngine.ts`) with CommonJS/ESM imports, HTML/CSS references, Python symbols, reverse dependencies, and DFS cycle detection, plus route/flow scanning (`sitemapFlowEngine.ts`).
- **Registered Live Preview & Browser Verification**: Run-scoped loopback preview registration (`127.0.0.1:<port>`) with ephemeral tokens and 30-minute TTLs, allowing Playwright verification while blocking unregistered, cross-run, private-network, and metadata URLs.
- **3D Scene Studio**: Integrated Three.js / React Three Fiber / Drei tooling (`threejsWorkspaceTools.ts` & `ThreeViewport.tsx`) for procedural scene generation and inspection.
- **Bilingual RTL/LTR Craft**: Purpose-built Arabic (`IBM Plex Sans Arabic`, `Cairo`) and English (`Inter`) typography with dark and light themes across desktop and mobile viewports.

---

## High-Level Architecture

```mermaid
flowchart TB
    subgraph Client [Frontend — React 19 / Vite / Tailwind v4]
        UI[Chat, Deep Research & Agent Timeline]
        Sidebar[History Sidebar & Normalized Search]
        Composer[Composer Box & Telescope / Mode Toggle]
        Tray[Nested Shadow Tray\nWorkspaces · MCP Servers · Skills]
        Modals[Independent Modals\nWorkspaceModal · McpServersModal · SkillsModal]
        Settings[Models & API Keys Modal + Provider Hub]
        FP[In-Browser Document Processor\nOCR · PDF · DOCX · XLSX]
        Three[ThreeViewport — R3F / Three.js]
    end

    subgraph Backend [Backend — Node.js 22+ / Express Proxy]
        Sec[Security Layer\nAuth · Origin Check · Rate Limiter · URL Guard]
        Vault[(Encrypted SecretVault)]
        DB[(node:sqlite Storage\n21 Relational Tables)]
        Router[Multi-Provider LLM Router & Scheduler]
        DRE[Deep Research & Trawl Engine]
        Mem[Memory & Title Engine]
        Agent[Agent Runtime\nLoop · TaskGraph · Policy · Approvals]
    end

    subgraph Capabilities [Agent Subsystems]
        Tools[32 Registered Tools\n30 Built-in · 2 Skill · +MCP]
        Graph[Code Graph & Sitemap Flow Engines]
        MCP[MCP Client Manager\nstdio / HTTP]
        Skills[SKILL.md Loader\n5 Pre-Installed Skills]
        PW[Playwright Bridge\nRegistered Preview Guard]
        Design[UI UX Pro Max & DESIGN.md Tools]
    end

    subgraph External [AI Providers & Web Sources]
        Ollama[Ollama Cloud & Local]
        Official[6 Official Providers\nOpenAI · Anthropic · Gemini · xAI · DeepSeek · Qwen]
        FreeCat[46 Free/Community Providers\n488 Pre-Cataloged Models]
        Custom[Custom Compatible Endpoints]
        Search[Wikipedia REST · Topic APIs · yt-search · Cheerio]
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

*For detailed sequence diagrams (security flow, Deep Research loop, Agent approval cycle, database ER schema), see [`MERMAID.md`](./MERMAID.md).*

---

## Key Capabilities

### Conversation, Media & Documents
- **Local In-Browser File Extraction**: Images (Arabic & English OCR via `tesseract.js` with `ara.traineddata` + `eng.traineddata`), PDFs (`pdfjs-dist`), Word (`.docx` via `mammoth`), Excel (`.xlsx` via `read-excel-file`), and source files—processed locally without leaking raw documents to third-party converters.
- **Rich Output Rendering**: Markdown + GFM (`react-markdown`, `remark-gfm`), syntax-highlighted code blocks (`react-syntax-highlighter`), interactive Mermaid diagrams (`mermaid`), structured data tables, inline cited sources, and YouTube embeds.
- **Export**: High-fidelity PDF export via `jspdf` and `html2canvas` with Arabic shaping support.
- **Streaming Resilience**: Live pause/cancel controls, optimistic Agent run display, structured error diagnosis, and one-click fallback model retry when rate limits (`HTTP 429`) or provider outages occur.

### UI & Workspace Experience
- **Nested Composer Shadow Tray**: Sleek bottom rim directly beneath the chat input holding quick triggers with live counts/active workspace indicator for:
  - **Workspaces** (`WorkspaceModal`) — register local directories, toggle read-only mode, browse Linux paths, inspect diffs & rollback.
  - **MCP Servers** (`McpServersModal`) — configure local `stdio` or remote `HTTP` MCP servers, permission tiers, connect/reconnect/disconnect.
  - **Skills** (`SkillsModal`) — discover, inspect, install, validate, enable/disable, and update modular `SKILL.md` packs.
- **Models & API Keys Modal** (`SettingsModal`) — cleanly focused exclusively on **Ollama (Cloud & Local)**, **Official Providers**, and **Custom Providers**.
- **Provider Hub** (`ProviderHubModal`) — browse, enable, benchmark, and configure the 46 free/community AI providers and their 488 models.

---

## Provider Ecosystem

| Category | Count | Included Providers / Formats |
| :--- | :--- | :--- |
| **Ollama** | Cloud + Local | Native zero-touch Ollama `/api/chat` protocol, live cloud & local model refresh, direct model testing. |
| **Official Built-in** | 6 Providers | OpenAI, Anthropic, Google Gemini, xAI Grok, DeepSeek, Alibaba Qwen / DashScope. |
| **Pre-Cataloged Free / Community** | 46 Providers (488 Models) | Pollinations, OVHcloud AI Endpoints, Kilo Gateway, AI Horde, LLM7, Groq, OpenRouter, Mistral AI, NVIDIA NIM, Cohere, Cloudflare Workers AI, Zhipu AI (Z.ai), Hugging Face Router, Cerebras, SambaNova, Requesty, ModelScope, Moondream, SEA-LION, Typhoon, and 26 more. |
| **Custom Providers** | Unlimited | Any user-defined endpoint using `openai`, `anthropic`, `ollama`, `gemini`, or `aihorde` wire formats (SSRF-validated). |

---

## Autonomous Agent, Tools & Skills

### 32 Registered Agent Tools (`server/agent/toolRegistry.ts` + `skillLoader.ts`)
Lorph registers **30 built-in tools** plus **2 dynamic skill tools** (`32` total before connecting external MCP servers, which append their tools dynamically via `mcpManager.ts`). Without an active workspace attached, the tool health indicator reports `28/32` (`27 ready` + `1 requires_approval`), while `3` workspace-edit tools report `requires_workspace` and `exec_elevated_command` reports `provider_unsupported` when running as root.

- **Workspace & Filesystem (13)**: `workspace_list_files`, `workspace_search`, `workspace_read_file`, `workspace_write_file`, `workspace_apply_patch`, `workspace_edit_file`, `workspace_rollback`, `fs_list`, `fs_search`, `fs_read`, `fs_mkdir`, `fs_write_file`, `fs_delete`
- **Execution & Git (4)**: `git_status`, `git_diff`, `exec_command`, `exec_elevated_command`
- **Code Intelligence & Architecture (5)**: `project_overview`, `project_search_content`, `project_find_symbol`, `code_graph_analyze`, `sitemap_flow_scan`
- **Planning & Research (3)**: `task_plan_update`, `web_search_and_read`, `web_deep_research`
- **Design, 3D & Live Verification (5)**: `ui_ux_pro_max_search`, `awesome_design_md_fetch`, `threejs_generate_scene`, `img2threejs_reconstruct`, `playwright_browser` *(includes `action="register_preview"` for run-scoped `127.0.0.1:<port>` previews)*
- **Dynamic Skill Tools (2)**: `load_skill`, `run_skill_script` *(plus dynamic MCP tools from connected servers)*

### Pre-Installed Modular Skills (`.lorph/skills/`)
Skills are discovered automatically and loaded lazily only when needed:
1. **`ui-ux-pro-max`** — UI/UX design intelligence, color palettes, typography pairings, accessibility, chart guidance, and stack-specific best practices.
2. **`design-taste-frontend`** — Distinctive frontend art direction, brief-driven layouts, and responsive review standards.
3. **`impeccable`** — Frontend critique, polishing, animation, audit, and `DESIGN.md` workflows.
4. **`img2threejs`** — Procedural Three.js model reconstruction and 3D scene workflows.
5. **`playwright-cli`** — Browser automation, interactive verification, and end-to-end testing patterns.

---

## Security & Isolation Model

Lorph is built with local-first, defense-in-depth engineering:

- **Server-Side Key Vault (`SecretVault`)**: Raw provider API keys never return to the browser; only masked previews reach the client UI.
- **Automatic Local Secret Bootstrap (`localEnvSecrets.ts`)**: On first local startup (including Linux/Kali environments), Lorph automatically generates `LORPH_MASTER_KEY` and `LORPH_SESSION_SECRET` in `.env` with `chmod 0600` permissions if missing.
- **Origin, Session & Rate Controls**: `authMiddleware.ts` enforces allowed host/origin validation and local owner sessions (`LORPH_AUTH_MODE="local_single_user"`), paired with `SlidingWindowRateLimiter` on sensitive routes.
- **SSRF Protection (`urlGuard.ts`)**: Validates outbound provider/download/scraping URLs with IP classification and DNS-pinned lookup agents to block private networks and cloud metadata endpoints.
- **Isolated Execution & Approval Tiers**: Shell commands run under a low-privilege worker (`setpriv --no-new-privs`, `uid=65534` when available) with explicit approval policies across all 6 `ToolRiskTier` levels: `read_only`, `workspace_write`, `external_write`, `command_exec`, `elevated_exec`, and `external_network`.
- **Run-Scoped Browser Preview & Autonomous Control (`playwrightBridge.ts`)**: `playwright_browser` supports multi-tab management (`tab_list`, `tab_new`, `tab_select`, `tab_close`), navigation (`go_back`, `go_forward`, `reload`, `find`), form controls (`select`, `check`, `uncheck`, recovery-verified `fill`), security challenge detection that pauses for manual human takeover, and an optional run-scoped Browser Autonomous Mode (OFF by default, browser-only, revocable mid-run, keeping explicit confirmation for irreversible high-impact actions). Local previews remain strictly limited to explicitly registered loopback sessions bound to the active `runId` (`127.0.0.1:<port>`, ephemeral token, 30-min TTL) or approved public HTTPS origins.
- **Workspace Diff & Rollback**: Every workspace mutation is tracked in SQLite (`agent_run_diffs`) so changes can be inspected and rolled back cleanly.

---

## Project Structure

```text
.
├── server.ts                       # Express API server + Vite dev/static host
├── server/
│   ├── llmRouter.ts                # Multi-provider routing, vault binding & fallback
│   ├── providerAdapters.ts         # Wire-format adapters (OpenAI/Anthropic/Ollama/Gemini/AI Horde)
│   ├── providerScheduler.ts        # Scheduling & provider selection heuristics
│   ├── freellmCatalogData.ts       # 46 free/community providers & 488 cataloged models
│   ├── deepResearch.ts             # Multi-iteration web & YouTube research engine
│   ├── trawl/                      # Research state manager & trawl orchestration
│   ├── memoryAndTitleEngine.ts     # Cross-model Memory Profile & smart title generator
│   ├── storageDb.ts                # Native node:sqlite persistence layer
│   ├── dbMigrations.ts             # Additive schema migrations (21 tables)
│   ├── security/                   # SecretVault, authMiddleware, urlGuard, rateLimiter, localEnvSecrets
│   └── agent/                      # AgentRuntime, AgentLoop, TaskGraph, PolicyEngine,
│                                   # 30 built-in tools, MCPManager, SkillLoader (+2 tools),
│                                   # CodeGraphEngine, SitemapFlowEngine, PlaywrightBridge,
│                                   # ThreeJS & Design tools
├── src/
│   ├── App.tsx                     # Root application, composer & nested shadow tray
│   ├── components/                 # 36 modular UI components (independent Workspace, MCP,
│   │                               # Skills & Settings modals, AgentTimeline, ThreeViewport, etc.)
│   ├── hooks/                      # Agent run streaming & state hooks
│   ├── services/                   # Client API, session sync & agent API layers
│   ├── i18n/                       # Full Arabic (RTL) & English (LTR) translations
│   └── lib/                        # PDF export & scroll utilities
├── shared/                         # Shared helpers across frontend & backend
├── .lorph/skills/                  # 5 pre-installed modular SKILL.md skill packs
├── lorph_v3_en_16x9.mp4            # English MP4
├── lorph_v3_ar_16x9.mp4            # Arabic MP4
├── tests/                          # Automated Vitest suites covering adapters,
│                                   # agent core, security, skills/MCP & workspace safety
├── .env.example                    # Safe environment variable template
├── MERMAID.md                      # Complete architecture & sequence diagrams (English)
├── MERMAID.ar.md                   # Complete architecture & sequence diagrams (Arabic)
├── README.md                       # Project documentation (English)
└── README.ar.md                    # Project documentation (Arabic)
```

---

## Installation and Setup

### 1. Prerequisites
- **Node.js 22.5+** (required for built-in `node:sqlite` `DatabaseSync`)
- **npm** (or compatible package manager)
- Optional: API keys for **Ollama Cloud**, **OpenAI**, **Anthropic**, **Google Gemini**, **xAI**, **DeepSeek**, **Alibaba DashScope**, or any of the 46 free/community providers—or run completely locally with **Ollama Local**.

### 2. Clone the Repository
```bash
git clone https://github.com/AL-MARID/Lorph.git
cd Lorph
```

### 3. Configure Environment (Optional)
Copy `.env.example` to `.env` if you want to customize runtime settings:
```bash
cp .env.example .env
```
Key variables in `.env.example`:
```env
LORPH_MASTER_KEY=               # Auto-generated locally (chmod 0600) if omitted
LORPH_SESSION_SECRET=           # Auto-generated locally (chmod 0600) if omitted
LORPH_AUTH_MODE="local_single_user"
LORPH_BIND_HOST="127.0.0.1"
APP_URL=""                      # Optional public origin when self-hosting
```
> *You can add, update, test, and remove provider API keys directly inside the app's **Models & API Keys** modal at runtime without restarting the server.*

### 4. Install Dependencies
```bash
npm install
```

### 5. Run Development Server
```bash
npm run dev
```
Runs both Express `/api/*` routes and Vite frontend middleware on `http://127.0.0.1:3000`.

### 6. Build, Lint & Test
```bash
npm run lint     # TypeScript type-check (tsc --noEmit)
npm test         # Run all 18 Vitest test suites (111 tests)
npm run build    # Production Vite build
npm start        # Start server (tsx server.ts)
```

---

## API Overview

| Group | Key Endpoints |
| :--- | :--- |
| **Health & Auth** | `GET /api/health`, `GET/POST /api/auth/session`, `POST /api/auth/logout` |
| **Sessions & Memory** | `GET/POST /api/sessions`, `PATCH/DELETE /api/sessions/:id`, `POST /api/sessions/:id/generate-title`, `GET/DELETE /api/memory`, `PATCH /api/memory/settings`, `POST /api/memory/sync`, `POST /api/memory/update` |
| **Providers & Keys** | `GET /api/llm/providers`, `GET /api/llm/models`, `POST /api/llm/providers/key`, `POST/PATCH/DELETE /api/llm/providers/:providerId/models`, `POST /api/llm/benchmark`, `GET /api/llm/analytics`, `GET/POST /api/settings/keys`, `POST /api/settings/ollama/models/refresh`, `POST /api/settings/ollama/local/models/refresh`, `GET/POST/PATCH/DELETE /api/settings/custom-providers` |
| **Chat & Research** | `POST /api/chat`, `POST /api/deep-research`, `GET /api/download-proxy` |
| **Filesystem & Workspaces** | `GET /api/fs/roots`, `GET /api/fs/list`, `GET /api/fs/search`, `GET /api/fs/read`, `GET /api/fs/content-search`, `POST /api/fs/mkdir`, `GET/POST/PATCH/DELETE /api/workspaces`, `GET /api/workspaces/:id/files`, `GET /api/workspaces/:id/diff` |
| **Agent Runtime** | `POST/GET /api/agent/runs`, `GET /api/agent/runs/:id/stream`, `POST /api/agent/runs/:id/approve|pause|resume|cancel|rollback|takeover|return-control|revoke-browser-approval|browser-autonomous|browser-action`, `GET /api/agent/tools/health`, `POST /api/agent/verify-tools`, `GET /api/code-graph`, `GET /api/sitemap-flow` |
| **Skills & MCP** | `GET /api/skills`, `POST /api/skills/discover|inspect|install`, `PATCH/DELETE /api/skills/:id`, `GET/POST /api/mcp/servers`, `POST /api/mcp/servers/:id/connect|reconnect|disconnect`, `POST /api/mcp/reconnect-all` |

---

## Resolved Historical Issues

| Bug / Vulnerability | Root Cause | Fix Applied |
| :--- | :--- | :--- |
| **API Key Exposure in DevTools** | Frontend sent `Authorization: Bearer` headers directly and used public CORS proxies (`corsproxy.io`) when requests failed. | All external requests routed strictly through internal `/api/*` Express proxy backed by an AES-256-GCM encrypted SQLite `SecretVault` (upgraded from initial in-memory storage). Browser receives masked previews only, and all public CORS proxies (`corsproxy.io`, `allorigins`, etc.) have been completely removed — HTML scraping now runs strictly through DNS-pinned `safeFetchWithUrlGuard`. |
| **DuckDuckGo Search Failure** | Scraping `https://lite.duckduckgo.com/lite/` triggered automated bot anomaly challenge pages and CAPTCHAs. | Overhauled primary retrieval to use Wikipedia REST Search API, structured topic APIs, and `yt-search`, paired with Cheerio parsing and resilient HTML/Lite fallback paths when direct fetches fail. |
| **Search Trigger Indeterminism** | Regex intent detection fired automatically even when the user just wanted a fast direct LLM answer. | Added explicit Telescope Toggle Button inside the message input bar (now persisted per session alongside Chat and Agent modes). |
| **Inflexible Model Selection** | Static list hardcoded in constants without UI model addition/deletion. | Added interactive *Models & API Keys* modal and Provider Hub with persistent SQLite + local state, instant dropdown registration, Ollama Cloud/Local, 6 official providers, 46 free/community providers (488 models), and unlimited custom endpoints. |

---

## Join the Community & Contribute

Lorph started as a personal engineering mission to bridge fast multi-model research with real, trustworthy local execution—and it is now ready for the open-source community to push it even further. **Whether you are a systems engineer, frontend designer, AI researcher, prompt/skill author, or Arabic/English translator, your ideas and pull requests are genuinely welcome.**

### High-Impact Ways to Contribute
- **New AI Provider Adapters & Free Catalog Updates**: Add emerging open/local endpoints, update free model catalogs, or strengthen streaming tool-call normalization in `server/providerAdapters.ts` and `server/llmRouter.ts`.
- **Reusable Agent Skills (`SKILL.md`)**: Contribute vetted, domain-specific skills (mobile dev, security auditing, data science, shader art, DevOps, accessibility) that load lazily via `skillLoader.ts`.
- **MCP Server Integrations**: Expand safe, permission-tiered `stdio`/HTTP MCP server integrations and developer workflows.
- **Deep Research & Retrieval Quality**: Improve multilingual query expansion (especially Arabic/English), ranking deduplication, citation grounding, and resilient scraping.
- **Code Graph Language Parsers**: Extend `codeGraphEngine.ts` with richer AST support for Go, Rust, Java, C/C++, or SQL schemas.
- **UI/UX, Accessibility & RTL/LTR Polish**: Refine keyboard navigation, screen-reader accessibility, mobile ergonomics, themes, and bilingual translations in `src/i18n/translations.ts`.
- **Security Audits & Test Suites**: Help stress-test `urlGuard.ts`, `policyEngine.ts`, sandboxed execution, and add Vitest coverage in `tests/`.

### Quick Contribution Workflow
1. Fork the repository and create a focused feature branch (`git checkout -b feat/your-improvement`).
2. Keep changes clean, typed, and free of secrets (never commit `.env`, API keys, `data/`, or `*.db*` files).
3. Run verification checks before opening a PR:
   ```bash
   npm run lint
   npm test
   npm run build
   ```
4. Open a Pull Request describing the problem solved, design rationale, and how you tested it (screenshots or test output are always appreciated for UI/Agent changes).

> Found a rough edge or have a bold architectural idea? Open an Issue to start the discussion—let's build a faster, safer, truly open AI workspace together.

---

## License

This project is distributed under the MIT License. See the [LICENSE](LICENSE) file for details.
