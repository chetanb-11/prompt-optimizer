# ⚡ PromptForge — AI Prompt Optimizer

A full-stack web application that optimizes, scores, compares, converts, and chains prompts using the **Google Gemini API**.

**Live app:** [https://prompt-optimizer-ochre-two.vercel.app/](https://prompt-optimizer-ochre-two.vercel.app/)

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini_3.5-Flash--Lite-4285F4?logo=google&logoColor=white)

---

## 🎯 What It Does

Enter a prompt, pick an optimization mode (and optional preset or context), and receive a rewritten prompt with an explanation, token count, estimated cost, diff view, and quality score.

---

## ✨ Features

### Core
- **5 Optimization Modes** — Clarity (upgrades a rough prompt with an expert role, useful additions, edge cases, output format and quality checks), Concise, Reasoning, System Prompt, and Tone (`formal`, `technical`, `creative`)
- **5 Optional Presets** — ChatGPT, Claude, Gemini, API Efficient, Beginner
- **Strength** — Light, Strong or Max, remembered per mode (Clarity, Reasoning and System Prompt start at Strong; Concise and Tone at Light). Strong and Max review the first version once and keep whichever is better
- **Allow questions** — Off by default. When on, asks up to 3 optional questions first, only if the prompt is unclear
- **Landing page** — `/welcome` explains PromptForge to people you share it with and passes their idea to the optimizer
- **Prompt Scoring** — 4-dimension evaluation (clarity 30%, specificity 30%, completeness 25%, token efficiency 15%) with actionable suggestions
- **Diff View** — Side-by-side and inline word-level diff with added/removed/unchanged counts
- **Live Counters** — Word, character, and rough token estimate (~4 chars/token)
- **Live SSE Streaming** — Server-Sent Events streaming with decoded preview text, reset handling on retry/fallback, keepalives, and abort on disconnect or navigation

### Workflows & Tools
- **Iterative Re-Optimization** — Refine an optimized prompt sequentially with version badges (`v2`, `v3`, ...)
- **A/B Testing** — Generate 2–5 distinct variants (`default: 3`) with approach labels and winner selection
- **Template Gallery** — 8 pre-built templates across 5 categories (`coding`, `writing`, `research`, `system`, `business`) with search and expand/collapse
- **Format Converter** — Convert prompts to JSON, Chat (system/user/assistant), or API-ready code
- **Prompt Chain Builder** — Run up to 5 ordered steps in a single Gemini call, returning each step's result plus the final prompt
- **Context Upload** — Paste context or upload `.txt`, `.md`, `.csv`, `.json`, or `.pdf` files up to **5 MB** (client-side PDF text extraction via `pdfjs-dist`; prompts and context are sliced to **12,000 characters** on optimization)
- **Token Cost Estimator** — Uses the model that actually returned the response (primary or fallback), including the scheduled January 1, 2027 UTC price change for `gemini-3.8-flash`
- **Analytics Dashboard** — Daily usage (last 30 days), mode usage breakdown, and score trend (last 20 of up to 100 stored scores) rendered with Recharts
- **Prompt History** — Search, tag, favorite, expand, reload, and export as JSON or Markdown (last 200 entries stored in `localStorage`)

### Performance & Reliability
- **Route Code-Splitting** — All pages except `Optimizer` are loaded with `React.lazy` and `Suspense` (keeping `recharts` out of the initial bundle), wrapped in a route error boundary with a Reload button
- **Two-Step Destructive Confirmation** — Inline confirmation with `Escape` cancel for clearing history or resetting analytics
- **Server Status Indicator** — Automatic startup wake ping (`GET /healthz`) and periodic health checks (`GET /api/health` every 4 minutes)

---

## 🏗️ Architecture

```
┌──────────────────┐     Proxy /api/*      ┌───────────────────────┐
│   React + Vite   │ ──────────────────▶  │    Express Server     │
│   :5173          │                       │    :3002              │
│                  │                       │                       │
│  • Zustand       │  ◀─── JSON / SSE ───  │  • Diagnostics + CORS │
│  • Tailwind v4   │                       │  • Rate Limit + Valid │
│  • Lazy Routes   │                       │  • Services + Cache   │
│  • LocalStorage  │                       │  • Gemini Requests    │
└──────────────────┘                       └──────────┬────────────┘
                                                      │
                                                      ▼
                                           ┌──────────────────────────────┐
                                           │      Google Gemini API       │
                                           │ Primary: gemini-3.5-flash-   │
                                           │          lite                │
                                           │ Fallback: gemini-3.8-flash   │
                                           └──────────────────────────────┘
```

All Gemini calls use **structured JSON output** (`responseJsonSchema`) via `@google/genai`.

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, Vite 6 |
| Styling | Tailwind CSS v4 |
| State | Zustand 5 (`localStorage` for history and analytics) |
| Routing | React Router 7 (lazy routes with `Suspense` + error boundary) |
| Charts | Recharts 2.15 (loaded on `/analytics`) |
| Icons | Lucide React |
| Notifications | React Hot Toast |
| HTTP Client | Axios 1.7 + Fetch (SSE streaming) |
| Diff Engine | `diff` 9 |
| PDF Parsing | `pdfjs-dist` 6.5 (client-side) |
| Testing | Node.js built-in test runner (`node --test`), Playwright (`@playwright/test`) |
| Backend | Node.js 22.13+ (ESM), Express 4 |
| LLM SDK | `@google/genai` (default `gemini-3.5-flash-lite`, fallback `gemini-3.8-flash`) |

---

## 🚀 Getting Started

### Prerequisites

- **Node.js 22.13+**
- **Google Gemini API key** from [Google AI Studio](https://aistudio.google.com/)

### Installation

```bash
git clone https://github.com/chetanb-11/prompt-optimizer.git
cd prompt-optimizer

# Backend dependencies and env
cd server
npm ci
cp .env.example .env
# Edit .env and set GEMINI_API_KEY

# Frontend dependencies
cd ../client
npm ci
```

### Running in Development

```bash
# Terminal 1 — Backend (http://localhost:3002)
cd server
npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd client
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Vite proxies `/api/*` requests to `http://localhost:3002`.

### Building for Production

```bash
cd client
npm run build        # Outputs to client/dist/
```

The frontend is configured for Vercel SPA routing in [`client/vercel.json`](client/vercel.json) and deployed at [https://prompt-optimizer-ochre-two.vercel.app/](https://prompt-optimizer-ochre-two.vercel.app/).

Start the backend in production with:

```bash
cd server
npm start
```

---

## 📡 API Reference

Base URL in development: `http://localhost:3002`

### `POST /api/optimize`

Optimize a prompt. Pass `?stream=true` or `"stream": true` in the body for SSE streaming (`chunk`, `reset`, `done`, `error` events; `: keepalive` comment every 10s). Validation accepts `prompt` up to 50,000 chars and `context` up to 100,000 chars; `optimizeService` slices both to 12,000 chars before sending to Gemini. Results are cached in memory for 1 hour (up to 300 entries).

```json
// Request
{
  "prompt": "Write me a python function",
  "mode": "clarity",
  "toneStyle": "formal",
  "preset": "chatgpt",
  "context": "Optional context...",
  "stream": true
}

// Response (or SSE "done" payload)
{
  "original": "Write me a python function",
  "mode": "clarity",
  "preset": "chatgpt",
  "optimized": "...",
  "explanation": "...",
  "tokenCount": { "original": 7, "optimized": 48 },
  "estimatedCost": {
    "inputCost": "$0.000002",
    "outputCost": "$0.000120",
    "totalCost": "$0.000122",
    "model": "gemini-3.5-flash-lite"
  }
}
```

Valid values:
- `mode`: `clarity` | `concise` | `reasoning` | `system_prompt` | `tone`
- `strength` (optional): `light` | `strong` | `max`. Defaults to the mode's own strength
- `answers` (optional, first optimization only): up to 3 `{ question, answer }` items from `POST /api/optimize/questions`, which takes `prompt`, `mode` and `context` and returns `{ questions: [{ question, why, options }] }` (empty when the prompt is clear)
- The response includes `strength` and, for Strong and Max, `review`: `improved` | `kept` | `skipped`. Streams send a `review` event when the second pass starts
- `toneStyle` (used when `mode` is `tone`): `formal` | `technical` | `creative`
- `preset` (optional): `chatgpt` | `claude` | `gemini` | `api_efficient` | `beginner`

### `POST /api/optimize/iterate`

Re-optimize an already-optimized prompt. Accepts the same fields as `/api/optimize` plus required integer `iteration` (`>= 2`). Returns `iteration` instead of `original`, `mode`, and `preset`.

### `POST /api/score`

Score a prompt (`prompt` up to 50,000 chars) on `clarity`, `specificity`, `completeness`, and `tokenEfficiency` (1–10 each). Returns `prompt`, `scores`, `overall` (rounded to 1 decimal place), `suggestions`, `tokenCount`, `wordCount`, and `charCount`.

### `POST /api/compare`

Generate A/B variants (`prompt` up to 50,000 chars, optional integer `variants` clamped to 2–5 with default 3, optional `mode`). Returns `{ original, mode, variants }`.

### `POST /api/convert`

Convert a prompt (`prompt` up to 50,000 chars) to `format`: `json` | `chat` | `api`. Returns `{ original, format, converted, explanation }`.

### `POST /api/chain`

Execute 1–5 steps (`steps` items: `clarity`, `concise`, `reasoning`, `system_prompt`, `tone`, `tone_formal`, `tone_technical`, `tone_creative`) in a single Gemini call (`prompt` sliced to 12,000 chars). Returns `{ original, steps, final }`.

### Health Checks

- `GET /` → `{ "status": "ok", "service": "PromptForge API" }`
- `GET /healthz` → `{ "ok": true }`
- `GET /api/health` → `{ "status": "ok", "timestamp": "...", "aiConfigured": true, "version": "1.0.0" }`

---

## ⚙️ Configuration

### Server Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `GEMINI_API_KEY` | Google Gemini API key (required for AI calls) | None (warns on startup; returns `503 AI_NOT_CONFIGURED`) |
| `GEMINI_MODEL` | Primary Gemini model ID | `gemini-3.5-flash-lite` |
| `GEMINI_FALLBACK_MODEL` | Fallback Gemini model ID | `gemini-3.8-flash` |
| `GEMINI_THINKING_BUDGET` | Optional non-negative integer thinking budget for non-Gemini-3 models (`gemini-3.5-flash-lite` uses `MINIMAL`; `gemini-3.8-flash` uses `LOW`; Strong uses `MEDIUM` and Max uses `HIGH` on both) | Unset (`0` for `2.5-flash` non-lite) |
| `PORT` | Backend server port | `3002` |
| `NODE_ENV` | Environment mode (`production` enables `CORS_ORIGIN` restriction) | `development` in `.env.example` |
| `CORS_ORIGIN` | Comma-separated allowed origins when `NODE_ENV=production` | Unset (allows all origins) |
| `RENDER` | Set to `true` to enable Express `trust proxy = 1` | Unset (`false`) |

### Client Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `VITE_API_URL` | API base URL (trailing `/api` is stripped for startup `/healthz` wake ping) | `/api` |

### Playwright Environment Variable

| Variable | Description | Default |
|----------|-------------|---------|
| `PLAYWRIGHT_CHANNEL` | Browser channel override (e.g., `msedge`) | Unset (Playwright Chromium) |

### Timeouts, Retries & Limits

| Setting | Value | Source |
|---------|-------|--------|
| Server overall `POST` deadline | 55s (75s for optimize, 25s for questions) | `server/src/middleware/requestDiagnostics.js` |
| Primary model attempts | 3 (1 initial + up to 2 retries) | `server/src/services/geminiRequests.js` |
| Retry backoff | 500ms base exponential with jitter (`0.75×`–`1.25×`) | `server/src/services/geminiRequests.js` |
| Streaming first-chunk timeout | 10s (20s for Strong, 30s for Max, then the fallback model) | `server/src/services/geminiRequests.js` |
| Streaming idle timeout | 10s between provider chunks | `server/src/services/geminiRequests.js` |
| Non-streaming attempt timeout | 45s max | `server/src/services/geminiRequests.js` |
| Non-streaming fallback reserve | 20s (+ 1s token count reserve) | `server/src/services/geminiRequests.js` |
| Token count timeout | 1s (falls back to `Math.ceil(len / 4)`) | `server/src/services/geminiRequests.js` |
| SSE keepalive interval | 10s | `server/src/routes/optimize.js` |
| Rate limit | 30 requests / 60s per IP | `server/src/middleware/rateLimiter.js` |
| JSON body limit | 10 MB | `server/src/app.js` |
| Optimization cache | 300 entries, 1 hour TTL (in-memory) | `server/src/services/optimizeService.js` |
| Client Axios timeout | 60s | `client/src/api/client.js` |
| Client SSE pre-body retries | 3 retries (2s, 4s, 8s) on `429`, `503`, or network errors | `client/src/api/client.js` |
| Client SSE idle / max timeout | 45s idle / 110s total | `client/src/api/client.js` |

### Model Behavior

- **Gemini 3 and later** (`gemini-3.5-flash-lite`, `gemini-3.8-flash`) omit `temperature` to use the model's sampling defaults; older models default to `temperature: 0.4`.
- **`maxOutputTokens`** defaults to `8192`, `16384` for Strong and `32768` for Max (shared between thinking and visible output).
- **Detail check:** if a rewrite drops a number of 10 or more, a decimal, link, email or short quoted text from the prompt, the server redoes it once when enough time remains (`server/src/utils/detailCheck.js`).
- Truncated JSON (`FinishReason.MAX_TOKENS`) returns `502 TRUNCATED_RESPONSE`; empty output returns `502 EMPTY_RESPONSE`; invalid JSON returns `502 INVALID_JSON`.

---

## 📁 Project Structure

```
prompt-optimizer/
├── client/                              # React + Vite frontend
│   ├── src/
│   │   ├── api/                         # client.js, stream.js, stream.test.js
│   │   ├── components/
│   │   │   ├── analytics/Dashboard.jsx
│   │   │   ├── chain/ChainBuilder.jsx
│   │   │   ├── common/                  # ConfirmActionButton, CopyButton, PageLoader
│   │   │   ├── converter/FormatConverter.jsx
│   │   │   ├── history/HistoryList.jsx
│   │   │   ├── layout/                  # Layout, Sidebar
│   │   │   ├── prompt/                  # PromptInput, OptimizationModes, PresetSelector, OutputPanel, DiffView, PromptScoreCard
│   │   │   ├── templates/TemplateGallery.jsx
│   │   │   └── testing/ABTestPanel.jsx
│   │   ├── pages/                       # Optimizer (eager) + History, Templates, ChainBuilderPage, ABTesting, Analytics, NotFound (lazy)
│   │   ├── store/                       # promptStore, historyStore, analyticsStore
│   │   ├── utils/                       # costEstimator (+ test), diffUtils, formatters, pdfParser, tokenCounter
│   │   ├── App.jsx                      # Router, Suspense, RouteErrorBoundary
│   │   ├── index.css                    # Design tokens & base styles
│   │   └── main.jsx
│   ├── tests/                           # workflows.spec.js, lazy-routes.spec.js
│   ├── index.html
│   ├── playwright.config.js
│   ├── vercel.json
│   └── vite.config.js
│
├── server/                              # Express backend
│   ├── src/
│   │   ├── middleware/                  # errorHandler, rateLimiter, requestDiagnostics (+ test), validateRequest
│   │   ├── prompts/systemPrompts.js
│   │   ├── routes/                      # optimize, score, compare, convert, chain
│   │   ├── services/                    # geminiService (+ test), geminiRequests (+ test), optimizedTextDecoder, optimize, score, compare, convert, chain
│   │   ├── utils/tokenEstimator.js
│   │   └── app.js
│   ├── tests/optimizer.test.js
│   └── .env.example
│
├── codebase_analysis.md
├── package.json
└── README.md
```

---

## 🔒 Security

- `GEMINI_API_KEY` stays server-side only (`.env` is gitignored); the frontend never calls Gemini directly.
- Request bodies are validated with `validateBody` before reaching services.
- IP-based rate limiting (30 req/min) protects API quota.
- Production CORS restricts origins when `NODE_ENV=production` and `CORS_ORIGIN` is configured.
- Diagnostics logs emit structured metadata (`requestId`, `operation`, `outcome`, `status`, `errorCode`, `durationMs`, `providerStatus`) without logging prompt content.

---

## 📊 Gemini Pricing Reference

Used in [`server/src/utils/tokenEstimator.js`](server/src/utils/tokenEstimator.js) and [`client/src/utils/costEstimator.js`](client/src/utils/costEstimator.js) (per 1M tokens):

| Model | Input | Output | Notes |
|-------|-------|--------|-------|
| `gemini-3.5-flash-lite` | $0.30 | $2.50 | Default primary model |
| `gemini-3.8-flash` | $0.75 / $1.50 | $3.75 / $7.50 | Default fallback; switches from intro to standard rates on Jan 1, 2027 UTC |
| `gemini-2.5-flash` | $0.30 | $2.50 | Legacy pricing entry |
| `gemini-2.5-pro` | $1.25 | $10.00 | Legacy pricing entry |
| `gemini-2.5-flash-lite` | $0.10 | $0.40 | Legacy pricing entry |

---

## 🧪 Tests & Verification

```bash
# Server unit & route tests (discovers server/tests/*.test.js and server/src/**/*.test.js)
npm --prefix server test

# Client unit tests
node --test client/src/api/stream.test.js client/src/utils/costEstimator.test.js

# Build client, then run Playwright smoke tests (390×844 touch viewport)
npm --prefix client run build
npm --prefix client run test:smoke
```

Install the Playwright browser first with `npx playwright install chromium` inside `client/`, or set `PLAYWRIGHT_CHANNEL=msedge` to use an installed Edge browser.
