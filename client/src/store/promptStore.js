import { create } from 'zustand';
import { MODE_LABELS } from '../utils/formatters';
import { DEFAULT_STRENGTHS, STRENGTHS } from '../utils/strength';

const DRAFT_KEY = 'promptforge_draft';
const defaults = { prompt: '', context: '', mode: 'clarity', toneStyle: 'formal', preset: null };
const draftFields = Object.keys(defaults);

export function hasDraft(state) {
  return draftFields.some(key => state[key] !== defaults[key]);
}

function readDraft() {
  try {
    const saved = JSON.parse(localStorage.getItem(DRAFT_KEY));
    if (!saved) return defaults;
    const { prompt, context, mode, toneStyle, preset } = saved;
    return {
      prompt: typeof prompt === 'string' ? prompt : '',
      context: typeof context === 'string' ? context : '',
      mode: typeof mode === 'string' && Object.hasOwn(MODE_LABELS, mode) ? mode : defaults.mode,
      toneStyle: ['formal', 'technical', 'creative'].includes(toneStyle) ? toneStyle : defaults.toneStyle,
      preset: ['chatgpt', 'claude', 'gemini', 'api_efficient', 'beginner'].includes(preset) ? preset : null,
    };
  } catch {
    return defaults;
  }
}

// Settings are kept apart from the draft, so Reset does not change them.
const SETTINGS_KEY = 'promptforge_settings';

function readSettings() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(SETTINGS_KEY));
  } catch {
    // Use the defaults when storage is blocked or damaged.
  }
  const strengths = Object.fromEntries(Object.entries(DEFAULT_STRENGTHS).map(([mode, fallback]) => {
    const choice = saved?.strengths?.[mode];
    return [mode, STRENGTHS.some(({ id }) => id === choice) ? choice : fallback];
  }));
  return { strengths, allowQuestions: saved?.allowQuestions === true };
}

export function latestOptimizedText({ iterations, result }) {
  return iterations.at(-1)?.optimized ?? result?.optimized;
}

const initialDraft = readDraft();
const usePromptStore = create((set) => ({
  // ── Input State ───────────────────────────────────────
  ...initialDraft,
  ...readSettings(), // strengths per mode and allowQuestions
  showContext: Boolean(initialDraft.context),
  promptWarning: null,
  contextWarning: null,

  // ── Output State ──────────────────────────────────────
  result: null,
  scores: null,
  isLoading: false,
  isScoring: false,
  isStreaming: false,
  willReview: false, // This request includes a second pass
  isReviewing: false, // The draft is complete and gets its second pass
  streamingText: '',
  activeTab: 'output', // output | diff | score
  iterations: [], // For multi-iteration optimization

  // ── Actions ───────────────────────────────────────────
  setPrompt: (prompt, promptWarning = null) => set({ prompt, promptWarning }),
  setShowContext: (showContext) => set({ showContext }),
  setMode: (mode) => set({ mode }),
  setStrength: (strength) => set((s) => ({ strengths: { ...s.strengths, [s.mode]: strength } })),
  setAllowQuestions: (allowQuestions) => set({ allowQuestions }),
  setToneStyle: (toneStyle) => set({ toneStyle }),
  setPreset: (preset) => set((s) => ({ preset: s.preset === preset ? null : preset })),
  setContext: (context, contextWarning = null) => set({ context, contextWarning }),
  setResult: (result) => set({ result }),
  setScores: (scores) => set({ scores }),
  setLoading: (isLoading) => set({ isLoading }),
  setScoring: (isScoring) => set({ isScoring }),
  setActiveTab: (activeTab) => set({ activeTab }),

  addIteration: (iteration) =>
    set((s) => ({ iterations: [...s.iterations, iteration] })),

  clearIterations: () => set({ iterations: [] }),

  // Streaming actions
  setStreaming: (isStreaming, willReview = false) => set({ isStreaming, willReview }),
  appendStreamingText: (chunk) =>
    set((s) => ({ streamingText: s.streamingText + chunk })),
  setReviewing: (isReviewing) => set({ isReviewing }),
  resetStreamingText: () => set({ streamingText: '', isReviewing: false }),
  clearStreaming: () => set({ isStreaming: false, isReviewing: false, streamingText: '' }),

  // Load a prompt from history or template
  loadPrompt: (prompt) =>
    set({
      prompt,
      promptWarning: null,
      result: null,
      scores: null,
      iterations: [],
      activeTab: 'output',
    }),

  // Reset everything
  reset: () =>
    set({
      ...defaults,
      showContext: false,
      promptWarning: null,
      contextWarning: null,
      result: null,
      scores: null,
      isLoading: false,
      isScoring: false,
      isStreaming: false,
      isReviewing: false,
      streamingText: '',
      activeTab: 'output',
      iterations: [],
    }),
}));

// Streaming and tab changes must never write results to draft storage.
usePromptStore.subscribe((state, previous) => {
  if (!draftFields.some(key => state[key] !== previous[key])) return;
  try {
    if (hasDraft(state)) {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(state, draftFields));
    } else {
      localStorage.removeItem(DRAFT_KEY);
    }
  } catch {
    // Private browsing, quota limits and blocked storage still allow in-memory edits.
  }
});

usePromptStore.subscribe(({ strengths, allowQuestions }, previous) => {
  if (strengths === previous.strengths && allowQuestions === previous.allowQuestions) return;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ strengths, allowQuestions }));
  } catch {
    // The choice still works until the page closes.
  }
});

export default usePromptStore;
