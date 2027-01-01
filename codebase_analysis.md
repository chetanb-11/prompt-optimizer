# PromptForge — Codebase Analysis

## Project Overview

**PromptForge** is a full-stack prompt engineering tool that optimizes, scores, compares, converts, and chains LLM prompts. It uses Google's **Gemini 3.5 Flash-Lite** (`gemini-3.5-flash-lite`) by default with **Gemini 3.8 Flash** (`gemini-3.8-flash`) as fallback, exposed through an Express REST/SSE API and consumed by a React/Vite SPA.

- **Live deployment:** [https://prompt-optimizer-ochre-two.vercel.app/](https://prompt-optimizer-ochre-two.vercel.app/)

---

## Architecture

```
prompt-optimizer/
├── client/          # React 19 + Vite 6 SPA (Vercel)
└── server/          # Express 4 REST/SSE API (Node.js 20+ ESM)
```

Two independent npm packages (`client/package.json` and `server/package.json`). The client sends requests via Axios (and `fetch` for SSE streaming) to the Express server, which validates input, enforces rate limits, attaches request diagnostics, and calls `@google/genai`.

---

## Tech Stack

### Frontend (`client/`)
| Layer | Technology |
|---|---|
| Framework | React 19 |
| Build Tool | Vite 6 + `@vitejs/plugin-react` |
| Routing | React Router DOM 7 (`React.lazy` + `Suspense` + `RouteErrorBoundary`) |
| State Management | Zustand 5 |
| Styling | Tailwind CSS 4 (`@tailwindcss/vite`) |
| HTTP / Streaming | Axios 1.7.9 + Fetch SSE consumer (`src/api/stream.js`) |
| Charts | Recharts 2.15 (code-split inside `/analytics` chunk) |
| Icons | Lucide React 0.469 |
| Notifications | React Hot Toast 2.5.1 |
| Diff Engine | `diff` 9.0.0 |
| PDF Parsing | `pdfjs-dist` 6.5.438 (client-side text extraction) |
| E2E Testing | `@playwright/test` 1.65.2 (`390×844` touch viewport) |
| Deployment | Vercel (SPA rewrite in `client/vercel.json`) |

### Backend (`server/`)
| Layer | Technology |
|---|---|
| Runtime | Node.js 20+ (ESM; uses `AbortSignal.any`) |
| Framework | Express 4.21 |
| AI Provider | `@google/genai` (`^1.0.0`) |
| Rate Limiting | `express-rate-limit` 7.5.0 |
| CORS | `cors` 2.8.5 |
| Config | `dotenv` 16.4.7 |
| Testing | Node.js built-in test runner (`node --test`) |
| Dev Server | `node --watch src/app.js` |

---

## Directory Structure

### Client (`client/`)

```
client/
├── index.html
├── playwright.config.js         # 390×844 touch viewport, serves vite preview on 127.0.0.1:4173
├── vercel.json                  # SPA catch-all rewrite to /index.html
├── vite.config.js               # Dev server :5173 proxying /api -> http://localhost:3002
├── tests/
│   ├── workflows.spec.js        # 404, PDF errors, history touch/tags/filter/clear, templates, chain, reset
│   └── lazy-routes.spec.js      # Route loading across all pages + failed chunk error boundary & Reload
└── src/
    ├── App.jsx                  # Eager Optimizer; lazy routes + Suspense + RouteErrorBoundary + /healthz wake ping
    ├── main.jsx                 # React root + BrowserRouter + Toaster
    ├── index.css                # Design tokens, @layer base focus-visible & reduced-motion rules
    ├── api/
    │   ├── client.js            # Axios client (60s timeout) + SSE stream starter + retry logic
    │   ├── stream.js            # SSE frame parser and stream event dispatcher
    │   └── stream.test.js       # Unit tests for SSE parsing/completion/errors
    ├── pages/
    │   ├── Optimizer.jsx        # / (eagerly loaded)
    │   ├── History.jsx          # /history (lazy)
    │   ├── Templates.jsx        # /templates (lazy)
    │   ├── ChainBuilderPage.jsx # /chain (lazy)
    │   ├── ABTesting.jsx        # /testing (lazy; tabs for A/B Testing & Format Converter)
    │   ├── Analytics.jsx        # /analytics (lazy; brings in Recharts)
    │   ├── Welcome.jsx          # /welcome landing page (lazy, outside the app layout)
    │   └── NotFound.jsx         # * catch-all 404 page (lazy)
    ├── components/
    │   ├── analytics/Dashboard.jsx
    │   ├── chain/ChainBuilder.jsx
    │   ├── common/              # ConfirmActionButton.jsx, CopyButton.jsx, PageLoader.jsx
    │   ├── converter/FormatConverter.jsx
    │   ├── history/HistoryList.jsx
    │   ├── layout/              # Layout.jsx (ServerStatus + mobile drawer + skip link), Sidebar.jsx
    │   ├── prompt/              # PromptInput, OptimizationModes, PresetSelector, OutputPanel, DiffView, PromptScoreCard
    │   ├── templates/TemplateGallery.jsx
    │   └── testing/ABTestPanel.jsx
    ├── store/
    │   ├── promptStore.js       # Transient optimizer state
    │   ├── historyStore.js      # localStorage key: promptforge_history (max 200)
    │   └── analyticsStore.js    # localStorage key: promptforge_analytics (scoreHistory max 100)
    └── utils/
        ├── costEstimator.js     # Client Gemini pricing (incl. 2027-01-01 UTC rollover for 3.8 Flash)
        ├── costEstimator.test.js
        ├── diffUtils.js
        ├── formatters.js
        ├── pdfParser.js         # Client-side PDF text extraction (sliced to 12,000 chars)
        └── tokenCounter.js
```

### Server (`server/`)

```
server/
├── .env.example                 # GEMINI_API_KEY, PORT=3002, NODE_ENV=development
├── tests/
│   └── optimizer.test.js        # Route validation, compare clamping, retry/backoff, decoder, pricing rollover
└── src/
    ├── app.js                   # Express setup, CORS, /api diagnostics, 10mb JSON, rate limit, routes, health checks
    ├── middleware/
    │   ├── errorHandler.js      # AppError class + JSON error serializer
    │   ├── rateLimiter.js       # 30 requests / 60s per IP (RATE_LIMIT_EXCEEDED)
    │   ├── requestDiagnostics.js # AsyncLocalStorage request context, 55s deadline (optimize 75s, questions 25s), X-Request-Id, JSON logs
    │   ├── requestDiagnostics.test.js
    │   └── validateRequest.js   # Body validation factory (type, trim, enum, integer, min/max, maxLength, array)
    ├── prompts/
    │   └── systemPrompts.js     # Response schemas, mode prompts, preset instructions, scoring/compare/convert/chain (~13 KB)
    ├── routes/
    │   ├── optimize.js          # POST /api/optimize & /api/optimize/iterate (JSON or SSE with 10s keepalive)
    │   ├── score.js             # POST /api/score
    │   ├── compare.js           # POST /api/compare
    │   ├── convert.js           # POST /api/convert
    │   └── chain.js             # POST /api/chain
    ├── services/
    │   ├── geminiService.js     # MODEL, thinkingLevel/budget, sampling config, parseJSONResponse, generateJSON/Text/JSONStream, countTokens
    │   ├── geminiService.test.js # Schema serialization, streaming idle/reset, non-stream fallback reserve, abort, sampling, truncation
    │   ├── geminiRequests.js    # FALLBACK_MODEL, retry/backoff, per-attempt/idle timeouts, fallback reserve, countWithDeadline
    │   ├── geminiRequests.test.js
    │   ├── optimizedTextDecoder.js # Incremental JSON string decoder for streaming `optimized` preview
    │   ├── optimizeService.js   # In-memory cache (300 entries, 1h TTL), 12k char slice, model-accurate cost calculation
    │   ├── scoreService.js      # Structured scoring + token/word/char counts
    │   ├── compareService.js    # A/B variant generation
    │   ├── convertService.js    # Format conversion (json/chat/api)
    │   └── chainService.js      # Single-call multi-step optimization (1–5 steps, 12k char slice)
    └── utils/
        └── tokenEstimator.js    # Server Gemini pricing (incl. 2027-01-01 UTC rollover for 3.8 Flash) + roughTokenCount
```

---

## API Endpoints

| Method | Endpoint | Service | Details |
|---|---|---|---|
| `GET` | `/` | — | Returns `{ status: 'ok', service: 'PromptForge API' }` |
| `GET` | `/healthz` | — | Returns `{ ok: true }` (used by client startup wake ping) |
| `GET` | `/api/health` | — | Returns `{ status: 'ok', timestamp, aiConfigured, version: '1.0.0' }` |
| `POST` | `/api/optimize` | `optimizeService` | JSON or SSE (`stream=true`); validates `prompt` ≤ 50k, `context` ≤ 100k; slices both to 12k chars |
| `POST` | `/api/optimize/iterate` | `optimizeService` | Same as `/api/optimize` plus required integer `iteration >= 2` |
| `POST` | `/api/score` | `scoreService` | Validates `prompt` ≤ 50k; returns scores, `overall` (1 decimal), `suggestions`, `tokenCount`, `wordCount`, `charCount` |
| `POST` | `/api/compare` | `compareService` | Validates `prompt` ≤ 50k; optional integer `variants` clamped to 2–5 (default 3); optional `mode` |
| `POST` | `/api/convert` | `convertService` | Validates `prompt` ≤ 50k, `format` in `json \| chat \| api` |
| `POST` | `/api/chain` | `chainService` | Validates `prompt` ≤ 50k, `steps` array length 1–5; single Gemini call with 12k char slice |

---

## Core Optimization Data Flow

```
User Input (PromptInput.jsx, file upload <= 5 MB, prompt sliced to 12k chars)
  → Optimizer.jsx
  → client/src/api/client.js (optimizePromptStream / reOptimizePromptStream)
     • fetchWithRetry: up to 3 retries (2s, 4s, 8s) on 429/503/network before body consumption
     • Client stream timeouts: 45s idle, 110s total
  → POST /api/optimize (stream: true)
  → requestDiagnostics (55s deadline (optimize 75s, questions 25s), X-Request-Id, abort on disconnect)
  → rateLimiter (30 req / 60s per IP) → validateBody
  → optimizeService.optimize()
     • Checks in-memory Map cache (SHA-256 key, max 300 entries, 1h TTL)
     • Builds systemPrompt (MODE_PROMPTS[modeKey] + optional PRESET_INSTRUCTIONS[preset])
     • Starts countTokens(prompt, signal, primaryModel) in parallel
     • Calls generateJSONStream(..., { includeModel: true, onReset })
       └─ generateWithRetry(): primary gemini-3.5-flash-lite → fallback gemini-3.8-flash
     • Recounts prompt tokens if fallback model returned the result
     • Calls estimateCost(original, optimized, model) using the winning model
  ← SSE events: chunk | reset | done | error (+ `: keepalive` every 10s)
  → promptStore (streaming preview, result, iterations)
  → historyStore (localStorage) + analyticsStore (localStorage)
```

---

## Gemini Execution, Timeouts & Retries

### `server/src/services/geminiService.js`
- **Primary model:** `process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'` (exported as `MODEL`).
- **Thinking config:**
  - `gemini-3.5-flash-lite` → `ThinkingLevel.MINIMAL`
  - `gemini-3.8-flash` → `ThinkingLevel.LOW`
  - Other models: `GEMINI_THINKING_BUDGET` integer env var (`>= 0`) if set, else `{ thinkingBudget: 0 }` for `2.5-flash` (excluding `lite`).
- **Sampling config:** Gemini 3+ models omit `temperature` (using model defaults); earlier models default to `temperature: 0.4`.
- **Strength** (`strengthPrompts.js`): Light uses the quick levels above. Strong uses `MEDIUM`, a `16384` output limit and a 20s first-chunk timeout. Max uses `HIGH`, `32768` and 30s
- **Second pass** (`optimizeService.js`): Strong and Max review the draft once at `MEDIUM`, with at most 40s and only if 18s or more remain. The draft stays if the review fails, loses a detail, or makes a Concise or API Efficient prompt longer. Light runs again only to restore lost details. Re-optimize is a single call
- **Questions** (`POST /api/optimize/questions`): up to 3, each with a `why` line, `MEDIUM` thinking, may return none
- **Output limit:** `maxOutputTokens` defaults to `8192` (shared between thinking tokens and visible output).
- **JSON parsing (`parseJSONResponse`):** `FinishReason.MAX_TOKENS` throws `502 TRUNCATED_RESPONSE`; empty text throws `502 EMPTY_RESPONSE`; parse failure throws `502 INVALID_JSON`.

### `server/src/services/geminiRequests.js`
- **Fallback model:** `process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.8-flash'`.
- **Constants:**
  - `MAX_ATTEMPTS = 3` (1 initial attempt + up to 2 retries on primary)
  - `FIRST_CHUNK_TIMEOUT_MS = 10000` (10s)
  - `STREAM_IDLE_TIMEOUT_MS = 10000` (10s, reset by every provider chunk including metadata-only chunks)
  - `NON_STREAM_TIMEOUT_MS = 45000` (45s)
  - `FALLBACK_RESERVE_MS = 20000` (20s reserved for non-streaming fallback)
  - `TOKEN_COUNT_TIMEOUT_MS = 1000` (1s; falls back to `roughTokenCount` = `Math.ceil(text.length / 4)`)
  - `BASE_DELAY_MS = 500` (jittered exponential backoff: `500 * 2^(attempt-1) * (0.75 + Math.random() * 0.5)`)
- **Overall deadline:** `55,000 ms` from `requestDiagnostics.js` (`75,000 ms` for optimize, `25,000 ms` for questions). For non-streaming calls where `primaryModel !== FALLBACK_MODEL`, `primaryDeadline = deadline - 20000 - 1000` (34s budget for primary attempts and backoff).
- **Retry rules:** Retries on `429`, `500`, `503`, `504`, or `TimeoutError` (streaming only for `TimeoutError`; non-streaming timeouts move straight to fallback if budget remains). Skips backoff if `now + delay >= primaryDeadline`.
- **Fallback rules:** Falls back once to `FALLBACK_MODEL` on `404`, `408`, `429`, `>= 500`, or `TimeoutError`.
- **Partial stream safety:** If preview text was already emitted, retry/fallback only occurs when `onReset` is provided; otherwise throws `502 STREAM_INTERRUPTED`.

---

## State Management (Zustand)

- **`promptStore.js`** (transient, except `strengths` and `allowQuestions`, saved in `promptforge_settings`): `prompt`, `mode` (`'clarity'`), `toneStyle` (`'formal'`), `preset`, `context`, `result`, `scores`, `isLoading`, `isScoring`, `isStreaming`, `streamingText`, `activeTab` (`'output' | 'diff' | 'score'`), `iterations[]`.
- **`historyStore.js`** (`localStorage` key `promptforge_history`, max **200** entries): search, tag filtering, favorites filter, add/remove tags, remove/clear, reload. `History.jsx` exports history as JSON or Markdown.
- **`analyticsStore.js`** (`localStorage` key `promptforge_analytics`): `totalOptimizations`, `totalScores`, `modeUsage`, `presetUsage`, `dailyUsage` (chart slices last 30 days), `scoreHistory` (stores last 100; chart displays last 20).

---

## Middleware & Error Handling

```
Express App (server/src/app.js)
├── cors(corsOptions)             # Restricts to CORS_ORIGIN when NODE_ENV=production
├── requestDiagnostics (/api)     # AsyncLocalStorage, 55s deadline (optimize 75s, questions 25s), X-Request-Id, disconnect abort, JSON logs
├── express.json({ limit: '10mb' })
├── rateLimiter                   # 30 req / 60s per IP -> RATE_LIMIT_EXCEEDED
├── Route handlers                # Thin routers using validateBody()
├── Health endpoints              # GET /, GET /healthz, GET /api/health
└── errorHandler                  # { error: true, message, code } (+ retryAfter: 60 for 429)
```

Gemini error mapping (`classifyGeminiError`): `408/504/TimeoutError → 504 AI_TIMEOUT`, `429 → 429 RATE_LIMIT`, `401/403 → 403 AUTH_ERROR`, `400 → 400 BAD_REQUEST`, `503 → 503 AI_OVERLOADED`, other → `503 AI_UNAVAILABLE`.

---

## Environment Variables & Deployment

| Scope | Variable | Default | Purpose |
|---|---|---|---|
| Server | `GEMINI_API_KEY` | Required | Gemini API authentication (missing → startup warning, `503 AI_NOT_CONFIGURED`) |
| Server | `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Primary model override |
| Server | `GEMINI_FALLBACK_MODEL` | `gemini-3.8-flash` | Fallback model override |
| Server | `GEMINI_THINKING_BUDGET` | Unset | Non-negative integer thinking budget for non-Gemini-3 models |
| Server | `PORT` | `3002` | Express listen port |
| Server | `NODE_ENV` | `development` (`.env.example`) | Enables `CORS_ORIGIN` enforcement when `'production'` |
| Server | `CORS_ORIGIN` | Unset | Comma-separated allowed origins in production |
| Server | `RENDER` | Unset | Sets `trust proxy = 1` when `'true'` |
| Client | `VITE_API_URL` | `/api` | Backend base URL (trailing `/api` stripped for `/healthz` ping) |
| Test | `PLAYWRIGHT_CHANNEL` | Unset | Optional browser channel (e.g. `msedge`) |

- **Frontend:** Vercel (`client/vercel.json`) — [https://prompt-optimizer-ochre-two.vercel.app/](https://prompt-optimizer-ochre-two.vercel.app/)
- **Backend:** Any Node.js 20+ host running `npm start` in `server/`.

---

## Pricing Reference

Both `server/src/utils/tokenEstimator.js` and `client/src/utils/costEstimator.js` share these per-1M-token rates:
- `gemini-3.5-flash-lite`: `$0.30` input / `$2.50` output (default)
- `gemini-3.8-flash`: `$0.75` / `$3.75` before `2027-01-01T00:00:00Z`; `$1.50` / `$7.50` from `2027-01-01T00:00:00Z` onward
- `gemini-2.5-flash`: `$0.30` / `$2.50`
- `gemini-2.5-pro`: `$1.25` / `$10.00`
- `gemini-2.5-flash-lite`: `$0.10` / `$0.40`

---

## Test Suites

- **Server (`npm --prefix server test`):** runs `node --test`, covering `server/tests/optimizer.test.js`, `server/src/services/geminiService.test.js`, `server/src/services/geminiRequests.test.js`, and `server/src/middleware/requestDiagnostics.test.js`.
- **Client unit tests:** `node --test client/src/api/stream.test.js client/src/utils/costEstimator.test.js`.
- **Client Playwright smoke tests (`npm --prefix client run test:smoke`):** requires `npm --prefix client run build` first; runs `client/tests/workflows.spec.js` and `client/tests/lazy-routes.spec.js` against `vite preview` on `127.0.0.1:4173` (`390×844` touch viewport).

---

## Notable Design Decisions

1. **Lazy-loaded routes with error boundary** — Only `Optimizer` is loaded eagerly; all other routes (including `Analytics`, the sole importer of `recharts`) use `React.lazy` and `Suspense` (`PageLoader`), wrapped in `RouteErrorBoundary` with a `Reload` button and automatic reset on route change.
2. **Model-accurate cost reporting** — `optimizeService.js` passes `{ includeModel: true }` so fallback invocations report the fallback model's token count and pricing.
3. **Protected fallback window** — Non-streaming calls reserve 20s (plus 1s for token counts) out of the 55s server deadline so a stalled primary model cannot starve the fallback.
4. **Structured JSON + incremental preview streaming** — All AI calls use `responseJsonSchema`; `optimizedTextDecoder.js` streams decoded preview text out of the partial JSON payload as chunks arrive.
5. **Single-call chaining** — `chainService.js` runs up to 5 steps in one Gemini request instead of making separate round trips per step.
6. **Zero-database client persistence** — History and analytics persist in browser `localStorage`.
