import { useState, useRef, useEffect, useLayoutEffect } from 'react';
import usePromptStore, { hasDraft, latestOptimizedText } from '../store/promptStore';
import useHistoryStore from '../store/historyStore';
import useAnalyticsStore from '../store/analyticsStore';
import { fetchQuestions, optimizePromptStream, reOptimizePromptStream, scorePrompt } from '../api/client';
import PromptInput from '../components/prompt/PromptInput';
import OptimizationModes from '../components/prompt/OptimizationModes';
import StrengthControl from '../components/prompt/StrengthControl';
import QuestionsCard, { AskingCard } from '../components/prompt/QuestionsCard';
import PresetSelector from '../components/prompt/PresetSelector';
import OutputPanel from '../components/prompt/OutputPanel';
import DiffView from '../components/prompt/DiffView';
import PromptScoreCard from '../components/prompt/PromptScoreCard';
import { Wand2, Target, RefreshCw, Loader2, RotateCcw, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';

const EXAMPLES = [
  { label: 'Quiz website', prompt: 'make a quiz website for my class' },
  { label: 'Leave application', prompt: 'leave application for 3 days for my sister\'s wedding' },
  { label: 'Study plan', prompt: 'study plan for my exams, 15 days left, 4 subjects, weak in maths' },
];

export default function Optimizer() {
  const store = usePromptStore();
  const { addEntry, history } = useHistoryStore();
  // Decided once, so the page does not jump when the first result is saved.
  const [firstVisit] = useState(() => history.length === 0);
  const { trackOptimization, trackScore } = useAnalyticsStore();

  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    function checkKeyboard() {
      setKeyboardOpen(window.innerHeight - viewport.height > 100);
    }
    checkKeyboard();
    viewport.addEventListener('resize', checkKeyboard);
    return () => viewport.removeEventListener('resize', checkKeyboard);
  }, []);

  const [cleared, setCleared] = useState(null);
  useEffect(() => {
    if (!cleared) return;
    const timer = setTimeout(() => setCleared(null), 8000);
    return () => clearTimeout(timer);
  }, [cleared]);

  const [failure, setFailure] = useState(null);
  const [activeAction, setActiveAction] = useState(null);
  const [completion, setCompletion] = useState('');
  const results = useRef(null);
  const output = useRef(null);
  const activeRequest = useRef(null);
  const busy = store.isLoading || store.isScoring;

  // Questions belong to one exact prompt. Editing it makes them out of date.
  const [questions, setQuestions] = useState(null);
  const openQuestions = questions && !busy &&
    ['prompt', 'context', 'mode'].every(key => questions.for[key] === store[key]) ? questions : null;
  const asking = activeAction === 'questions';

  // Scroll once when the action mounts its panel, never on chunks or completion.
  useLayoutEffect(() => {
    if (!activeAction) return;
    setCleared(null);
    setCompletion('');
    results.current?.scrollIntoView({
      block: 'start',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }, [activeAction]);

  useEffect(() => {
    if (!completion || !store.result || store.scores) return;
    // Allow the one native scroll to finish even on a fast cached response.
    const timer = setTimeout(() => {
      const panel = output.current;
      const rect = panel?.getBoundingClientRect();
      const header = document.querySelector('header').getBoundingClientRect();
      if (panel?.id !== 'tabpanel-output' || rect.top >= window.innerHeight || rect.bottom <= header.bottom) {
        toast.success(completion, { ariaProps: { role: 'status', 'aria-live': 'off' } });
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [completion, store.result, store.scores]);

  useEffect(() => () => {
    const request = activeRequest.current;
    if (!request) return;
    activeRequest.current = null;
    request.controller?.abort();
    const state = usePromptStore.getState();
    state.clearStreaming();
    state.setLoading(false);
    state.setScoring(false);
  }, []);

  async function startOptimize() {
    if (activeRequest.current || busy) return;
    if (openQuestions) return answerQuestions();
    if (!store.allowQuestions || !store.prompt.trim()) return optimize();

    const { prompt, context, mode } = store;
    const request = { controller: new AbortController() };
    activeRequest.current = request;
    setActiveAction('questions');
    setFailure(null);
    setQuestions(null);
    store.setLoading(true);
    let items = [];
    try {
      items = await fetchQuestions({ prompt, context, mode }, request.controller.signal);
    } catch {
      if (activeRequest.current !== request) return;
      if (!request.skipped) toast('Could not prepare questions, so I went ahead without them.', { icon: 'ℹ️' });
    }
    if (activeRequest.current !== request) return;
    activeRequest.current = null;
    setActiveAction(null);
    store.setLoading(false);
    if (!items.length || request.skipped) return optimize();
    setQuestions({ for: { prompt, context, mode }, items, answers: [] });
    setCompletion(items.length === 1 ? 'One quick question first' : `${items.length} quick questions first`);
  }

  function skipAsking() {
    const request = activeRequest.current;
    if (!request) return;
    request.skipped = true;
    request.controller.abort();
  }

  function answerQuestions(skip = false) {
    const answers = skip ? [] : openQuestions.items
      .map(({ question }, index) => ({ question, answer: openQuestions.answers[index]?.text.trim() }))
      .filter(({ answer }) => answer);
    optimize(false, answers);
  }

  function optimize(refine = false, answers = []) {
    if (activeRequest.current) return;
    const prompt = refine ? latestOptimizedText(store) : store.prompt;
    if (!prompt?.trim()) {
      toast.error('Please enter a prompt to optimize');
      return;
    }

    const request = { startedAt: performance.now() };
    activeRequest.current = request;
    setActiveAction(refine ? 'refine' : 'optimize');
    setFailure(null);
    setQuestions(null);
    store.setLoading(true);
    store.clearStreaming();
    store.setStreaming(true, !refine && store.strengths[store.mode] !== 'light');
    store.setActiveTab('output');

    const iteration = store.iterations.length + 2;
    const mode = refine ? store.result?.mode ?? store.mode : store.mode;
    const strength = store.strengths[mode];
    const toneStyle = mode === 'tone' ? (refine ? store.result?.toneStyle ?? store.toneStyle : store.toneStyle) : undefined;
    const preset = refine ? store.result?.preset ?? store.preset : store.preset;
    const context = (refine ? store.result?.context ?? store.context : store.context) || undefined;
    const startStream = refine ? reOptimizePromptStream : optimizePromptStream;
    request.controller = startStream({
      prompt,
      mode,
      strength,
      toneStyle,
      preset,
      context,
      ...(refine ? { iteration } : answers.length ? { answers } : {}),
    }, {
      onReset() {
        if (activeRequest.current === request) store.resetStreamingText();
      },
      onReview() {
        if (activeRequest.current === request) store.setReviewing(true);
      },
      onChunk(text) {
        if (activeRequest.current === request) store.appendStreamingText(text);
      },
      onDone(result) {
        if (activeRequest.current !== request) return;
        activeRequest.current = null;
        setActiveAction(null);
        if (refine) {
          store.addIteration(result);
        } else {
          store.clearIterations();
          store.setResult({ ...result, toneStyle, context });
        }
        const durationMs = Math.round(performance.now() - request.startedAt);
        addEntry({
          original: refine ? store.result?.original ?? prompt : prompt,
          optimized: result.optimized,
          mode,
          strength,
          preset,
          explanation: result.explanation,
          durationMs,
        });
        store.setScores(null);
        store.clearStreaming();
        store.setLoading(false);
        trackOptimization(mode, preset);
        setCompletion(refine ? `Iteration ${iteration} complete` : 'Prompt optimized!');
      },
      onError(error) {
        if (activeRequest.current !== request) return;
        activeRequest.current = null;
        setActiveAction(null);
        store.clearStreaming();
        store.setLoading(false);
        setFailure({
          action: refine ? 'refine' : 'optimize',
          answers,
          message: error.message || 'Optimization failed. Please try again.',
        });
      },
    });
  }

  async function handleScore() {
    if (activeRequest.current || busy) return;
    const text = latestOptimizedText(store) || store.prompt;
    if (!text.trim()) {
      toast.error('Enter or optimize a prompt first');
      return;
    }

    const request = { startedAt: performance.now() };
    activeRequest.current = request;
    setActiveAction('score');
    setFailure(null);
    setQuestions(null);
    store.setScoring(true);
    store.setActiveTab('score');
    try {
      const scores = await scorePrompt(text);
      if (activeRequest.current !== request) return;
      const current = usePromptStore.getState();
      if ((latestOptimizedText(current) || current.prompt) !== text) return;
      store.setScores(scores);
      trackScore(scores.overall);
      setCompletion(`Scoring complete. Overall score: ${scores.overall} out of 10.`);
    } catch (error) {
      if (activeRequest.current === request) {
        setFailure({ action: 'score', message: error.message || 'Scoring failed. Please try again.' });
      }
    } finally {
      if (activeRequest.current === request) {
        activeRequest.current = null;
        setActiveAction(null);
        store.setScoring(false);
      }
    }
  }

  function retry() {
    if (failure.action === 'score') return handleScore();
    optimize(failure.action === 'refine', failure.answers);
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto min-w-0">
      {firstVisit ? (
        <div className="max-w-2xl pt-1 sm:pt-2">
          <h1 className="text-[2rem] sm:text-[2.5rem] font-bold text-text tracking-tight leading-[1.1] text-balance">
            Turn a rough idea into a powerful prompt
          </h1>
          <p className="mt-3 text-base text-text-secondary leading-relaxed">
            Adds what an expert would ask for, and protects the details you gave.
          </p>
        </div>
      ) : (
        // Phones already show the app name in the top bar.
        <div className="max-sm:sr-only">
          <h1 className="text-2xl font-bold text-text tracking-tight flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center flex-shrink-0">
              <Wand2 className="w-5 h-5 text-white" />
            </div>
            <span>Prompt Optimizer</span>
          </h1>
          <p className="text-sm text-text-muted mt-1 ml-[52px]">
            Turn a rough idea into a prompt that gets better answers
          </p>
        </div>
      )}

      {/* Input Section */}
      <PromptInput onSubmit={startOptimize} />

      {firstVisit && (
        <div role="group" aria-label="Example prompts" className="flex flex-wrap items-center gap-2 -mt-2">
          <span className="text-xs text-text-muted">Try:</span>
          {EXAMPLES.map(({ label, prompt }) => (
            <button
              key={label}
              type="button"
              disabled={busy}
              onClick={() => store.setPrompt(prompt)}
              className="min-h-[44px] sm:min-h-[36px] px-3.5 rounded-full border border-border-light text-xs font-medium text-text-secondary hover:text-text hover:bg-surface transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-5">
        <OptimizationModes />
        <StrengthControl />
        <PresetSelector />
      </div>

      {/* Action Buttons */}
      <div
        data-refinable={store.isLoading || !!store.result}
        className={`optimizer-actions flex flex-wrap items-center gap-2.5 sm:gap-3 ${keyboardOpen ? '' : 'max-sm:sticky bottom-0 z-20'}`}
      >
        <button
          type="button"
          onClick={startOptimize}
          disabled={busy || !store.prompt.trim()}
          className="flex-1 sm:flex-none min-h-[44px] px-5 sm:px-8 py-2.5 rounded-xl font-semibold text-sm btn-primary disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 shadow-lg shadow-primary/20 cursor-pointer whitespace-nowrap"
          id="optimize-btn"
        >
          {store.isLoading && activeAction !== 'refine' ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
              {asking ? 'Checking...' : store.isReviewing ? 'Reviewing...' : store.isStreaming ? 'Streaming...' : 'Optimizing...'}
            </>
          ) : (
            <>
              <Wand2 className="w-4 h-4 flex-shrink-0" />
              Optimize
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleScore}
          disabled={busy || (!store.prompt.trim() && !store.result)}
          className="flex-1 sm:flex-none min-h-[44px] px-4 sm:px-6 py-2.5 rounded-xl font-semibold text-sm bg-surface border border-border text-text-secondary hover:text-text hover:bg-surface-hover hover:border-border-light disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          id="score-btn"
        >
          {store.isScoring ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
              Scoring...
            </>
          ) : (
            <>
              <Target className="w-4 h-4 flex-shrink-0" />
              Score
            </>
          )}
        </button>

        {store.result && (
          <button
            type="button"
            onClick={() => optimize(true)}
            disabled={busy}
            className="min-h-[44px] px-4 sm:px-6 py-2.5 rounded-xl font-semibold text-sm bg-surface border border-accent/20 text-accent-light hover:bg-accent/10 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 animate-fade-in cursor-pointer whitespace-nowrap"
            id="reoptimize-btn"
          >
            {store.isLoading && activeAction === 'refine' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
                Refining...
              </>
            ) : (
              <>
                <RefreshCw className="w-4 h-4 flex-shrink-0" />
                Re-optimize
              </>
            )}
            {store.iterations.length > 0 && (
              <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-accent/20 font-mono">
                v{store.iterations.length + 2}
              </span>
            )}
          </button>
        )}

        {(hasDraft(store) || store.result || store.scores || failure) && (
          <button
            type="button"
            onClick={() => {
              setCleared({ snapshot: store, failure });
              setCompletion('');
              setFailure(null);
              store.reset();
            }}
            disabled={busy}
            className="sm:ml-auto min-h-[44px] px-4 py-2.5 rounded-xl font-medium text-sm text-text-muted hover:text-text hover:bg-surface border border-transparent hover:border-border disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            id="reset-btn"
            title="Reset prompt and results"
          >
            <RotateCcw className="w-4 h-4 flex-shrink-0" />
            Reset
          </button>
        )}

        {cleared && (
          <div className="flex items-center gap-2 sm:ml-auto text-sm text-text-secondary">
            <span role="status">Cleared</span>
            <button
              type="button"
              className="min-h-[44px] px-3 rounded-xl font-semibold text-primary-light hover:bg-surface cursor-pointer"
              onClick={() => {
                usePromptStore.setState(cleared.snapshot);
                setFailure(cleared.failure);
                setCleared(null);
              }}
            >
              Undo
            </button>
          </div>
        )}
      </div>

      <span role="status" aria-atomic="true" className="sr-only">{completion}</span>

      {/* Output Tabs & Content */}
      {(openQuestions || failure || store.result || store.scores || store.isLoading || store.isScoring || store.isStreaming) && (
        <section
          ref={results}
          aria-labelledby="results-heading"
          className={`space-y-4 min-w-0 scroll-mt-18 lg:scroll-mt-4 ${busy || openQuestions ? 'min-h-[calc(100dvh-5rem)] lg:min-h-[calc(100dvh-2rem)]' : ''}`}
        >
          <h2 id="results-heading" className="text-lg font-semibold text-text">
            {asking || openQuestions ? 'Quick questions' : 'Results'}
          </h2>
          {asking && <AskingCard onSkip={skipAsking} />}
          {openQuestions && (
            <QuestionsCard
              items={openQuestions.items}
              answers={openQuestions.answers}
              onAnswer={(index, answer) => setQuestions(current => {
                const answers = [...current.answers];
                answers[index] = answer;
                return { ...current, answers };
              })}
              onContinue={() => answerQuestions()}
              onSkip={() => answerQuestions(true)}
            />
          )}
          {!asking && !openQuestions && <>
          {/* Tab Bar — horizontal scroll on mobile */}
          <div
            role="tablist"
            aria-label="Optimization results"
            className="flex items-center gap-1 p-1 bg-surface rounded-xl border border-border w-full sm:w-fit overflow-x-auto"
          >
            {[
              { id: 'output', label: 'Output', show: true },
              { id: 'diff', label: 'Diff View', show: !!store.result },
              { id: 'score', label: 'Score', show: true },
            ]
              .filter((t) => t.show)
              .map((tab) => {
                const isActive = store.activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    id={`tab-${tab.id}`}
                    aria-selected={isActive}
                    aria-controls={`tabpanel-${tab.id}`}
                    onClick={() => store.setActiveTab(tab.id)}
                    className={`flex-1 sm:flex-none min-h-[40px] sm:min-h-[34px] px-4 py-2 rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-surface-hover text-text shadow-xs font-semibold'
                        : 'text-text-muted hover:text-text-secondary'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
          </div>

          {failure && (
            <div className="rounded-2xl border border-error/30 bg-error/5 flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <AlertCircle className="w-5 h-5 text-error-light flex-shrink-0 mt-0.5" aria-hidden="true" />
                <p role="alert" className="text-sm text-text break-words">{failure.message}</p>
              </div>
              <button
                type="button"
                onClick={retry}
                disabled={busy}
                className="min-h-[40px] sm:min-h-[36px] rounded-lg border border-error/30 bg-surface px-4 py-2 text-sm font-semibold text-text hover:bg-error/15 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              >
                Retry
              </button>
            </div>
          )}
          {/* Tab Content */}
          <div
            ref={output}
            role="tabpanel"
            id={`tabpanel-${store.activeTab}`}
            aria-labelledby={`tab-${store.activeTab}`}
            className="min-w-0"
          >
            {store.activeTab === 'output' && <OutputPanel />}
            {store.activeTab === 'diff' && <DiffView />}
            {store.activeTab === 'score' && <PromptScoreCard />}
          </div>
          </>}
        </section>
      )}
    </div>
  );
}
