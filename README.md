# OmniFuse AI

A **NotebookLM-inspired multi-model AI research & analysis workspace** built with **Next.js 15 (App Router)**, **React 19**, **Clerk Auth**, **Supabase PostgreSQL**, and **OpenRouter**.

Send a single prompt (with optional images, videos, or documents) to multiple AI models side-by-side, ground every answer in your own **private per-user RAG memory and research sources**, synthesize competing answers into one unified analysis, and export reports as Markdown.

---

## Key Features

- **Side-by-Side Multi-Model Comparison** — Run `GPT` (OpenAI), `Gemini` (Google), `DeepSeek`, and `Llama` (Meta, unlocked on Unlimited plan) simultaneously in parallel columns.
- **Minimize Columns (Background Execution)** — Collapse any model column into a compact rail with a live spinning indicator and completion badge; minimized models keep running in the background.
- **Model Selection Menu** — Toggle which providers to run from the prompt bar; premium providers and premium dropdown options are hidden for free users.
- **Multimodal & Document Uploads** — Attach images (multimodal `image_url`), text/code/CSV/MD/JSON files, videos, or PDFs directly from the prompt box.
- **Private Research Notebook (NotebookLM-Style)** — Slide-over drawer with three tabs:
  - **Sources:** Upload or paste notes/documents, toggle active grounding per source, delete anytime.
  - **Memory:** Store private research facts, preferences, and goals scoped exclusively to your account.
  - **RAG Search:** Full-text search across your own indexed memories, sources, and past conversations.
- **Per-User Isolated RAG & Anti-Hallucination Grounding**
  - Automatic chunking and PostgreSQL `TSVECTOR` + GIN indexing (`memory_chunks` table).
  - **Strict Grounding toggle** (ON by default): sets temperature to `0.2`, injects only retrieved user excerpts, cites exact `[Source Title]` chips under each response, and explicitly reports when evidence is missing instead of inventing facts.
  - Every query enforces `WHERE user_email = <authenticated Clerk email>` plus **Supabase Row Level Security (RLS)** on all 5 tables.
- **Fuse / Compare Mode** — One-click **Fuse** button synthesizes 2+ model responses into *Best Combined Answer*, *Key Agreements*, and *Differences / Conflicts*.
- **Research Workflow Utilities** — Starter research prompt chips, copy response, retry failed model, `.md` report export, dark/light/system theme toggle, and dedicated `/settings` page (profile, theme, default models, plan comparison & upgrade).
- **Atomic Free Quota Tracking** — 5 multi-model prompts per 24 hours enforced atomically in Supabase Postgres (no Arcjet/Redis required), with automatic `:free` model fallback retry on upstream HTTP `429`.

---

## Architecture

```mermaid
flowchart LR
    U["User (Browser)"] --> MW["Clerk Middleware (middleware.ts)"]
    MW --> UI["Next.js 15 App Router UI"]
    UI --> Header["Top Bar: Profile, Sidebar Toggle, Notebook"]
    UI --> Sidebar["Collapsible Icon-Rail Sidebar (Chats, Settings)"]
    UI --> Chat["ChatInputBox + AiMultiModels (Parallel Columns)"]
    UI --> Drawer["ResearchNotebook (Sources, Memory, RAG Search)"]
    UI --> Settings["/settings (Plan, Theme, Default Models)"]

    Chat --> API_AI["POST /api/ai-multi-model"]
    Chat --> API_FUSE["POST /api/fuse"]
    Chat --> API_QUOTA["POST /api/user-remaining-msg"]
    Chat --> API_CHAT["GET/POST /api/chat-history"]
    Drawer --> API_SRC["GET/POST/PATCH/DELETE /api/sources"]
    Drawer --> API_MEM["GET/POST/DELETE /api/memory"]
    Drawer --> API_RAG["GET /api/rag/search"]
    Settings --> API_USER["POST/PATCH /api/user"]
    Settings --> API_UP["POST /api/upgrade-plan"]

    API_AI --> RAG["lib/rag.js (Chunking + TSVECTOR Retrieval)"]
    API_CHAT --> RAG
    API_SRC --> RAG
    API_MEM --> RAG
    API_RAG --> RAG

    RAG --> DB[("Supabase PostgreSQL (db.js + RLS)")]
    API_QUOTA --> DB
    API_USER --> DB
    API_CHAT --> DB
    API_SRC --> DB
    API_MEM --> DB
    API_UP --> CLERK["Clerk Server API"]
    API_AI --> OR["OpenRouter API"]
    API_FUSE --> OR
```

### Request & RAG Grounding Flow

```mermaid
sequenceDiagram
    participant U as User
    participant C as ChatInputBox
    participant Q as /api/user-remaining-msg
    participant A as /api/ai-multi-model
    participant R as lib/rag.js (Supabase)
    participant O as OpenRouter API
    participant H as /api/chat-history

    U->>C: Enter prompt + optional files
    C->>Q: Deduct 1 token (free plan only)
    Q-->>C: Allowed / remaining count
    par For each selected model (including minimized)
        C->>A: POST { model, msg, parentModel, attachments, strictGrounding }
        A->>R: retrieveUserContext(user_email, query)
        R-->>A: Top matching memory/source/chat chunks
        A->>O: Chat completion (temp 0.2 + anti-hallucination system prompt)
        O-->>A: Response text (or retry backup :free model on 429)
        A-->>C: { aiResponse, ragCitations, usedFallback }
    end
    C->>H: Save chat & index conversation chunks into memory_chunks
```

---

## Project Structure

```text
app/
├── api/
│   ├── ai-multi-model/route.js       # OpenRouter completion + RAG context + 429 fallback
│   ├── chat-history/
│   │   ├── route.js                  # GET list / POST upsert + RAG chat indexing
│   │   └── [chatId]/route.js         # GET single / DELETE chat + chunk cleanup
│   ├── fuse/route.js                 # Multi-model synthesis & comparison
│   ├── memory/route.js               # Per-user private memory CRUD + RAG indexing
│   ├── rag/search/route.js           # User-isolated full-text RAG search
│   ├── sources/route.js              # NotebookLM research sources CRUD + RAG indexing
│   ├── upgrade-plan/route.js         # Authenticated dev upgrade (403 in production)
│   ├── user/route.js                 # Get/create user & update model preferences
│   └── user-remaining-msg/route.js   # Atomic 24h free-quota enforcement in Postgres
├── _components/
│   ├── AiMultiModels.jsx             # Parallel columns, minimize rail, citations strip
│   ├── AppHeader.jsx                 # Top-left profile button, sidebar toggle, Notebook trigger
│   ├── AppSidebar.jsx                # Collapsible icon-rail sidebar + Settings link
│   ├── ChatInputBox.jsx              # Uploads, Models menu, Strict Grounding, Fuse, Export
│   ├── PricingModel.jsx              # Clerk <PricingTable /> dialog
│   ├── ProfileModal.jsx              # Optional profile modal
│   ├── ResearchNotebook.jsx          # Sources, Memory & RAG Search drawer
│   └── UsageCreditProgress.jsx       # Daily free quota meter
├── settings/page.jsx                 # Plan upgrade, profile, theme & default models
├── layout.js                         # ClerkProvider, fonts, metadata, Toaster
├── page.js                           # Main workspace
└── provider.jsx                      # Shared context (models, messages, notebook counts)
lib/
├── rag.js                            # Text chunking, indexing, deletion & ranked retrieval
├── client.js / server.js / middleware.js  # Optional @supabase/ssr helpers
└── utils.js                          # Tailwind class merge helper
shared/
├── AiModelList.jsx                   # Provider & model definitions (free/premium gated)
└── AiModelsShared.jsx                # Default enabled models
supabase/
└── schema.sql                        # Full PostgreSQL schema + indexes + RLS
db.js                                 # Singleton postgres client (SSL + pooler-safe)
middleware.ts                         # Clerk middleware
```

---

## Database Schema (Supabase PostgreSQL)

All tables live in `public` with **Row Level Security (RLS) enabled** (blocking direct public PostgREST access while authenticated Next.js API routes query through `DATABASE_URL`):

| Table | Purpose | Key Columns |
|---|---|---|
| `users` | Account profile, quota & preferences | `email` (PK), `name`, `plan`, `credits`, `remaining_msg`, `quota_reset_at`, `selected_model_pref` |
| `chat_history` | Saved multi-model threads | `chat_id` (PK), `user_email` (FK), `messages` (JSONB), `last_updated` |
| `user_memory` | Private per-user research memory | `id` (UUID PK), `user_email` (FK), `content`, `category`, `created_at` |
| `research_sources` | NotebookLM-style uploaded notes/files | `id` (UUID PK), `user_email` (FK), `title`, `file_type`, `content`, `active` |
| `memory_chunks` | RAG index across memory, sources & chats | `id` (UUID PK), `user_email` (FK), `source_type`, `source_id`, `source_title`, `chunk_text`, `search_vector` (`TSVECTOR` + GIN index) |

---

## Environment Variables

Copy `.env.example` to `.env.local` and configure:

| Variable | Required | Where to Get It |
|---|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes | Clerk Dashboard → API Keys (`pk_test_...` / `pk_live_...`) |
| `CLERK_SECRET_KEY` | Yes | Clerk Dashboard → API Keys (`sk_test_...` / `sk_live_...`) |
| `OPENROUTER_API_KEY` | Yes | OpenRouter Dashboard → Keys (`sk-or-v1-...`) |
| `DATABASE_URL` | Yes | Supabase Dashboard → Connect (percent-encode special chars like `@` as `%40`) |
| `NEXT_PUBLIC_APP_URL` | Recommended | `http://localhost:3000` locally, or your deployed Vercel URL |
| `NEXT_PUBLIC_SUPABASE_URL` | Optional | Supabase Dashboard → Project Settings → API Keys |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Optional | Supabase Dashboard → Project Settings → API Keys |
| `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_SECRET_KEY` / `SUPABASE_JWKS_URL` | Optional | Supabase Dashboard → Project Settings → API Keys (if using `@supabase/server` later) |

---

## Running Locally

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env.local
   ```
   Fill in your Clerk, OpenRouter, and Supabase `DATABASE_URL` values.

3. **Create the database tables**
   Open **Supabase Dashboard → SQL Editor** and run the contents of [`supabase/schema.sql`](supabase/schema.sql).

4. **Start the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

5. **Verify a production build**
   ```bash
   npm run build
   npm start
   ```

---

## Deploying to Vercel

1. Push this repository to GitHub (never commit `.env.local`).
2. Import the repo into **Vercel**.
3. Add all required environment variables under **Project → Settings → Environment Variables**.
4. **Important — Supabase IPv4 vs IPv6 on Free Tier:**
   - Supabase's *dedicated* IPv4 address for the direct host (`db.<ref>.supabase.co:5432`) is a paid add-on, and direct connections are **IPv6-only** on the free tier.
   - However, Supabase's **Shared Transaction Pooler (Supavisor)** **is included on the free plan and supports IPv4**:
     - Go to **Supabase → Connect → Connection Pooling → Transaction Pooler**
     - Copy the URI shaped like:
       `postgresql://postgres.<project-ref>:<encoded-password>@aws-0-<region>.pooler.supabase.com:6543/postgres`
   - [`db.js`](db.js) already sets `prepare: false` and `ssl: 'require'`, so it works with the Transaction Pooler with zero code changes.
5. In **Clerk Dashboard**, verify your deployed `*.vercel.app` domain is allowed (and switch to production Clerk keys when launching publicly).
6. Note that `POST /api/upgrade-plan` intentionally returns `403` when `NODE_ENV === 'production'`; production upgrades should run through Clerk Billing (`<PricingTable />`).

---

## Security Notes

- Never commit `.env.local` or paste API keys / database passwords into public repositories.
- Rotate any key or password that was ever shared in logs or chat.
- All database queries for user data (`chat_history`, `user_memory`, `research_sources`, `memory_chunks`) verify the caller via Clerk `currentUser()` and strictly scope queries to `user_email`.
