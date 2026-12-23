# Agent work log

Read this file before making a change or decision. Update it with each file
changed, the reason, and the resulting findings and verification.

## PromptForge Phase 1

The user approved Phase 1 only. The audit identified raw JSON in the live
preview, redundant calls on permanent errors, mixed output on retries,
disconnects that left server work running, and stale refinement details.

- `server/src/services/optimizedTextDecoder.js`: Added an incremental decoder
  for the root JSON string field named optimized. The preview can display text
  and escaped characters before the structured response is complete.
- `server/src/services/geminiService.js`: Fail fast on permanent errors, reset
  the preview before retry/fallback, and pass cancellation through streaming,
  token counts, and backoff. The complete response still uses the JSON schema.
- `server/src/services/optimizeService.js`: Shared prompt construction and token
  accounting across streaming and non-streaming variants. Refinements reuse
  preset and context and report the previous prompt and new output token counts.
- `server/src/routes/optimize.js`: Share the SSE lifecycle and watch response
  close because Express has already consumed the request body. Emit reset events
  and validate refinement tone, preset, context, and iteration.
- `server/src/middleware/validateRequest.js`: Added bounded safe-integer
  validation for the refinement iteration number.
- `client/src/api/client.js`: Shared both streaming requests, retained partial
  SSE frames between reads, handled resets and premature EOF, and added an HTTP
  status fallback when a proxy returns an error page.
- `client/src/store/promptStore.js`: Added a text-only reset so retrying keeps
  the streaming panel active.
- `client/src/pages/Optimizer.jsx`: Preserve the settings from the original run
  when refining. Append completed refinements to history so earlier versions
  remain available. Wire reset events to the preview.
- `client/src/components/prompt/DiffView.jsx`: Compare the original submitted
  prompt with the latest completed version, and label that version.
- `client/src/components/prompt/OutputPanel.jsx`: Display the latest token
  breakdown and estimated cost. Label the preceding iteration as Previous.
- `agent.md`: Created this log at the user's request and backfilled the
  Phase 1 edits and their reasons.

The worktree started clean. The initial diff whitespace check and backend
entry-point syntax check passed. Further verification is in progress.

- Follow-up in `geminiService.js`: Simplified the fail-fast branch after review and corrected the streaming documentation. The frontend production build passed with Vite’s bundle-size warning.

- Follow-up in `optimizedTextDecoder.js`: The first executable check caught a misescaped backslash in the authored JavaScript. Fixed the literal so the backend module loads.

- Verification: The decoder passed comparisons with JSON.parse across all tested
  uniform chunk sizes, including nested lookalike keys and split escapes.
- Verification: The real Express route handlers with a mocked Gemini SDK passed
  retry/reset, decoded text, preset and context preservation, refinement token
  counts, fractional-iteration rejection, single-call 403 handling, and
  disconnect cancellation without post-stream token calls.
- Verification: The client SSE consumer passed byte-by-byte frame splits,
  multibyte UTF-8 decoding, reset, and completion. The HTTP error parser passed
  an HTML 502 response.
- The sandbox refused a localhost HTTP connection with EACCES. Route coverage
  used direct handlers and a simulated response close. Live Gemini and manual
  browser verification remain outstanding.

## Phase 1 Review Fixes

- `client/src/pages/Optimizer.jsx`: Updated `handleScore` to score the latest
  refined iteration (`store.iterations.at(-1)?.optimized`) instead of staying
  stuck on `v1`, cleared stale `scores` when a re-optimization completes, and
  disabled the Score button while streaming/loading.
- `server/src/middleware/validateRequest.js` & `server/src/routes/optimize.js`:
  Avoided duplicate type/integer error messages, rejected `NaN`, formatted open-ended
  integer bounds cleanly (`>= 2`) without `Number.MAX_SAFE_INTEGER` noise.
- `server/src/services/geminiService.js`: Forwarded `options` (including
  `abortSignal`) in `generateJSON` and `generateText`, preserved fallback errors
  in `callWithRetry`, and checked `options.signal?.throwIfAborted()` immediately
  after `onChunk(delta)` during streaming.
- `client/src/api/client.js`: Hardened `consumeSSEStream` for `\r?\n` line endings,
  multi-line `data:` frames, malformed JSON payloads, and distinct 429 vs 503
  error messaging.
- Verification (Phase 1 Review Fixes): `node --check` passed on all modified
  backend files, `npm --prefix client run build` passed (`vite build` in 16.65s),
  `verify_phase1.mjs` (`node --test`) passed 4/4 (decoder chunk/surrogate-pair
  cases and `validateBody` bounds/type checks), and `verify_routes.mjs` passed
  1/1 (mocked `@google/genai` retry/reset, 403 fail-fast, validation, and
  disconnect abort, which also caught and verified the post-`onChunk` abort
  check in `geminiService.js`). Live Gemini API and manual browser verification
  remain outstanding.

## Planning phases 2–4
Created the private My Plans space and the PromptForge phases 2–4 brief to track scope and open choices. Read-only research confirmed that PDF extraction uses pdfjs-dist in the browser and that server/src has no consumers of multer or pdf-parse. Their removal depends on whether server uploads are planned. Compare and chain validation, file error handling, touch controls, configuration cleanup, and a repeatable server test command remain relevant. Phase 1 already addressed iteration validation and streaming HTTP error parsing.
Planning decision: Keep browser PDF extraction and remove the unused backend multer and pdf-parse dependencies during Phase 3. Updated the brief. The compare route currently accepts fractional counts, so Phase 2 still needs a rule for those requests.
Planning decision: Reject fractional comparison counts with HTTP 400 and a clear whole-number message before contacting Gemini. Updated the Phase 2 brief and its Phase 4 acceptance test. The audit supplies the remaining phase order.
The initial Python editing command failed to launch. Reapplied the preceding Phase 2–3 edit batch using Node.
Updated server/package.json and its lockfile with npm offline to remove unused upload dependencies. Added the Node test command for Phase 4.
Added server/tests/optimizer.test.js for offline Express route validation, exact Gemini call counts, trimming and quoting, retry delays and fallback, cancellation, streaming escapes, and token costs.
Added Playwright to the client development manifest and lockfile, a test:smoke script, preview-server config, and two browser workflows covering PDF error/context preservation and touch history controls. The tests use an isolated browser context and stub only the health request.
Removed the obsolete generateText entry from codebase_analysis.md, documented repeatable tests in README.md, and excluded Playwright output directories in .gitignore. Six offline server tests, the production build, and both Edge browser smoke tests passed. A separate real local HTTP check confirmed startup and health with an empty Gemini key and a 503 AI_NOT_CONFIGURED response. The build reports a bundle size warning.
Closed the accepted planning brief after verification. Final backend syntax and diff whitespace checks passed, and both removed packages are absent from the backend manifest and lockfile.
Re-verified after Phases 2–4: `npm --prefix server test` passed 6/6 offline tests, `npm --prefix client run build` succeeded, and `PLAYWRIGHT_CHANNEL=msedge npm --prefix client run test:smoke` passed 2/2 browser smoke tests.
Rebased onto `origin/main` (PRs #1–#3) and reconciled diagnostics, 60s stream timeout, inline recovery, `geminiRequests.js` retry/deadline helpers, `optimizedTextDecoder`, `reset` SSE handling, and `/iterate` preset/context/integer validation.

## UI/UX & Small Features

- `client/src/components/prompt/PromptInput.jsx`, `OptimizationModes.jsx`, `PresetSelector.jsx`, `Optimizer.jsx`, `OutputPanel.jsx`: Added `Ctrl/Cmd+Enter` submit shortcut, `pr-10` clear-button spacing, drag-and-drop Context file upload, loading-state control locks, a Reset button (`store.reset()`), and OutputPanel quick actions (`Use as Input`, `A/B Test`, `Convert`, `Chain`).
- `client/src/store/historyStore.js`, `HistoryList.jsx`, `History.jsx`, `TemplateGallery.jsx`, `Dashboard.jsx`, `ConfirmActionButton.jsx`: Added Favorites-only filter, inline Expand/Collapse for history items, JSON and Markdown history export, template search + full/less toggle, and a shared two-step inline confirmation component replacing `window.confirm()`.
- `client/src/components/layout/Layout.jsx`, `ChainBuilder.jsx`, `ABTesting.jsx`, `ABTestPanel.jsx`, `FormatConverter.jsx`: Moved desktop `ServerStatus` out of `fixed` positioning to prevent top-right overlap, added step reordering (`ArrowUp`/`ArrowDown`) and explicit tone options (`tone_formal`, `tone_technical`, `tone_creative`) in `ChainBuilder`, wired cross-tool `location.state` pre-fill, and added a `Use` button on A/B variants.
- Verification: `npm --prefix server test` passed 6/6, `npm --prefix client run build` succeeded (`vite build` in 18.14s), and `PLAYWRIGHT_CHANNEL=msedge npm --prefix client run test:smoke` passed 4/4 Edge smoke tests (`14.3s`).

## Latency & 60s Timeout Fix

- `server/src/services/geminiService.js`: Switched default `MODEL` to `process.env.GEMINI_MODEL || 'gemini-2.5-flash'` with `thinkingConfig: { thinkingBudget: 0 }` (overridable via `GEMINI_THINKING_BUDGET`) to eliminate silent thinking latency, and combined `requestSignal()` with `options.signal` via `AbortSignal.any` so server deadlines apply to streaming routes.
- `server/src/services/geminiRequests.js`: Switched `FALLBACK_MODEL` to `process.env.GEMINI_FALLBACK_MODEL || 'gemini-2.5-flash-lite'`, reduced `MAX_ATTEMPTS` from `4` to `2`, added 20s/25s per-attempt timeouts so hung calls fail over quickly, and lowered `TOKEN_COUNT_TIMEOUT_MS` to `1000ms`.
- `server/src/services/optimizeService.js` & `server/src/routes/optimize.js`: Overlapped `countTokens(prompt)` with generation and added `: connected` + 10s `: keepalive` SSE heartbeats to prevent proxy idle drops.
- `client/src/api/client.js` & `client/src/api/stream.js`: Replaced the fixed 60s timeout with a 45s activity-resetting idle watchdog and 90s max cap.
- Verification: `npm --prefix server test` passed 6/6 (`2.35s`), `npm --prefix client run build` succeeded (`18.36s`), and `PLAYWRIGHT_CHANNEL=msedge npm --prefix client run test:smoke` passed 4/4 (`14.5s`).

## Streaming, Latency & Resilience Optimization

- `server/src/services/geminiService.js`: Added `[gemini] ttft=Xs total=Ys inputChars=N` timing logs for `generateJSON`, `generateText`, and `generateJSONStream`; enabled `thinkingConfig` on `generateText` and set default `temperature: 0.4` and `maxOutputTokens: 1024` across all Gemini calls.
- `server/src/prompts/systemPrompts.js`: Shortened `MODE_PROMPTS` and ended each with `"Output ONLY the improved prompt. No preamble, no explanation, no alternatives."` while keeping system instructions static.
- `client/src/utils/pdfParser.js`, `client/src/components/prompt/PromptInput.jsx`, `client/src/api/client.js`, `server/src/services/optimizeService.js`: Enforced a 12,000-character limit on extracted PDF text, pasted/typed prompt & context input, and backend optimization input.
- `server/src/services/chainService.js`: Merged multi-step `executeChain` sequential Gemini calls into a single `generateJSON` call using `CHAIN_COMBINED_SCHEMA`.
- `server/src/routes/optimize.js`: Updated SSE `Cache-Control` header to `no-cache, no-transform` (verified `compression` is not used in `app.js`).
- `server/src/app.js` & `client/src/App.jsx`: Added `GET /healthz` returning `{ ok: true }`, trimmed `CORS_ORIGIN` entries, and added a fire-and-forget `/healthz` wake-up fetch on app load.
- `server/src/services/geminiRequests.js` & `server/tests/optimizer.test.js`: Updated `MAX_ATTEMPTS = 3` (up to 2 retries with jittered exponential backoff), `ATTEMPT_TIMEOUT_MS = 10000` (10s), and `isRetryable` to cover `429`, `500`, `503`, `504`, and `TimeoutError` before falling back to `gemini-2.5-flash-lite`; updated the retry test expectation in `optimizer.test.js`.
- `server/src/services/optimizeService.js`: Added a 300-entry, 1-hour TTL in-memory `Map` cache keyed by SHA-256 hash of the normalized prompt and options, streaming cached results immediately on hit.
- Verification: `npm --prefix server test` passed 6/6 (`3.02s`).

## History Request Duration Tracking

- `client/src/pages/Optimizer.jsx`: Captured `startedAt = performance.now()` on optimize/refine start and passed `durationMs = Math.round(performance.now() - request.startedAt)` to `addEntry` in `onDone`.
- `client/src/store/historyStore.js`: Added `durationMs` field to history entries in `addEntry` (defaults to `null` if omitted).
- `client/src/components/history/HistoryList.jsx`: Displayed `(entry.durationMs / 1000).toFixed(2)s` badge in each history item's header when `durationMs` is present.
- Verification: `npm --prefix client run build` succeeded (`vite build` in `19.74s`).

## Gemini upgrade fixes

- `server/src/services/geminiService.test.js` now supplies an unfinished root
  `optimized` string. Reproduced the failure first and confirmed the decoder
  emitted nothing for plain text. The focused test passed with the original
  checks for one request, the exact preview and `STREAM_INTERRUPTED`.
- `server/package.json` uses Node test discovery so `npm test` covers both
  `tests` and `src`. All 21 existing tests passed, including the repaired mock.
- `server/src/services/geminiService.js` uses the installed @google/genai 1.49.0
  enums for Flash-Lite 3.5 (MINIMAL) and Flash 3.8 (LOW). The 8,192-token
  default leaves room for thinking and structured output. Both JSON paths
  report the token limit, invalid JSON and empty responses as distinct 502s.
  `server/src/services/geminiService.test.js` checks serialized SDK requests,
  fallback, overrides and error handling, including a textless final event.
  All 32 server tests passed with mocked Gemini responses.
- `server/src/services/geminiService.js` can return the successful attempt's
  model separately from the parsed response. `server/src/services/optimizeService.js`
  uses it for both token counts and pricing. The primary input count still
  runs concurrently, and only a fallback needs a fresh input count. The cache
  distinguishes requested models and preserves the answering model's estimate.
  `server/src/services/geminiService.test.js` covers primary and fallback costs
  for optimization and streaming refinement, including cache hits. 36/36 passed.
- `server/src/utils/tokenEstimator.js` and `client/src/utils/costEstimator.js`
  switch Flash 3.8 from $0.75/$3.75 to $1.50/$7.50 per million tokens at
  2027-01-01 00:00 UTC. Client labels read the same rates as estimates.
  `server/tests/optimizer.test.js` and `client/src/utils/costEstimator.test.js`
  exercise the millisecond before the change and the boundary in one process.
  37 server and 6 client unit tests passed.
- Ran `npm audit fix` without force in both projects. The updates to
  `server/package-lock.json` and `client/package-lock.json` reduced the
  audit counts from 1 to 0 and 15 to 2, respectively. The remaining low
  (`diff`) and high (`pdfjs-dist`) advisories require major upgrades.
  After clean installs, 37 server tests, 6 client unit tests and 4 Playwright
  tests passed. Chromium 158 was supplied separately after the bundled
  browser download returned 403. Vite 6.4.6 built with a chunk-size warning.

## Gemini release integration

- Merged `ui/polish` and `codex/security-updates` into the release branch
  based on `codex/stream-timeout`. Both clean installs succeeded.
- `client/src/App.jsx` routes unmatched paths to `client/src/pages/NotFound.jsx`
  so the existing layout shows a recovery link instead of an empty page.
  The new Playwright case in `client/tests/workflows.spec.js` verified a
  nested unknown URL and followed the link back to the Optimizer input.
- `client/src/components/history/HistoryList.jsx` gives tag removal buttons
  a 44px square on touch screens. Long labels truncate inside the tag and
  filter, leaving the button visible. `client/tests/workflows.spec.js`
  measures the targets and checks removal at 320px. Chromium reported
  44px squares at 320px, 390px and 768px and 20px squares with a fine
  pointer at 1280px. The main content fit at every width.
- `server/src/middleware/requestDiagnostics.js` exposes the original 55s
  request deadline. `server/src/services/geminiRequests.js` limits the
  non-streaming primary and its retries to the first 34s when a different
  fallback is available. This reserves 20s for generation and 1s for token
  counts. `server/src/services/geminiService.test.js` reproduced a hung
  primary, then verified a 20s fallback completed at 54s with 3s of setup.
  A second test verified that a 503 at 33.9s skips backoff.
- `server/src/services/geminiService.js` uses default sampling for versioned
  Gemini 3 and later models. `server/src/services/geminiService.test.js`
  checks the serialized SDK requests for text, JSON and streamed JSON,
  including fallback, explicit overrides and older model temperatures.
- Release checks passed after `npm ci` in each package. All 47 server tests,
  6 client unit tests and 6 Playwright tests passed with mocked provider
  responses and Chromium 158. Both audits reported zero vulnerabilities.
  The Vite build passed with the existing warning about chunks over 500 kB.

## Answer quality release

- Merged the preset refresh and input warnings into a branch from main.
  `server/src/utils/modelErrors.js` recognizes specific transport failures
  and supplies safe identifiers to `server/src/middleware/requestDiagnostics.js`.
  `server/src/services/geminiRequests.js` applies the existing retry, reset,
  fallback and deadline rules to those failures. The Gemini request and
  service tests cover drops before and after text, truncated SDK frames,
  cancellation, invalid input, local failures and log privacy. All 44
  focused tests passed.
- `server/src/prompts/systemPrompts.js` requires each rewrite, variant,
  step result and final prompt to include all requirements and details.
  Concise mode shortens wording only. All six tests in
  `server/src/prompts/systemPrompts.test.js` passed.
- `client/src/utils/formatters.js` supplies the new reasoning label to
  OptimizationModes, ChainBuilder, ABTestPanel, history and analyticsStore.
  `client/tests/workflows.spec.js` verifies the label and unchanged mode ID.
  All 59 server, 6 client unit and 10 Chromium tests passed. Both npm
  audits found zero vulnerabilities. Vite built with a chunk size warning.
