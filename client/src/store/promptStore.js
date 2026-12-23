import { create } from 'zustand';
import { MODE_LABELS } from '../utils/formatters';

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

export function latestOptimizedText({ iterations, result }) {
  return iterations.at(-1)?.optimized ?? result?.optimized;
}

const initialDraft = readDraft();
const usePromptStore = create((set) => ({
  // ── Input State ───────────────────────────────────────
  ...initialDraft,
  showContext: Boolean(initialDraft.context),
  promptWarning: null,
  contextWarning: null,

  // ── Output State ──────────────────────────────────────
  result: null,
  scores: null,
  isLoading: false,
  isScoring: false,
  isStreaming: false,
  streamingText: '',
  activeTab: 'output', // output | diff | score
  iterations: [], // For multi-iteration optimization

  // ── Actions ───────────────────────────────────────────
  setPrompt: (prompt, promptWarning = null) => set({ prompt, promptWarning }),
  setShowContext: (showContext) => set({ showContext }),
  setMode: (mode) => set({ mode }),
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
  setStreaming: (isStreaming) => set({ isStreaming }),
  appendStreamingText: (chunk) =>
    set((s) => ({ streamingText: s.streamingText + chunk })),
  resetStreamingText: () => set({ streamingText: '' }),
  clearStreaming: () => set({ isStreaming: false, streamingText: '' }),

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

export default usePromptStore;
