import { MODE_LABELS } from '../../utils/formatters';
import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { executeChain } from '../../api/client';
import CopyButton from '../common/CopyButton';
import { Plus, Trash2, Play, Loader2, ArrowDown, ArrowUp, ChevronDown, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';

const AVAILABLE_STEPS = [
  { id: 'clarity', label: 'Improve Clarity', color: 'text-blue-400' },
  { id: 'concise', label: 'Make Concise', color: 'text-emerald-400' },
  { id: 'reasoning', label: MODE_LABELS.reasoning, color: 'text-purple-400' },
  { id: 'system_prompt', label: 'System Prompt', color: 'text-amber-400' },
  { id: 'tone_formal', label: 'Tone: Formal', color: 'text-pink-400' },
  { id: 'tone_technical', label: 'Tone: Technical', color: 'text-pink-400' },
  { id: 'tone_creative', label: 'Tone: Creative', color: 'text-pink-400' },
];

export default function ChainBuilder() {
  const location = useLocation();
  const [prompt, setPrompt] = useState(() => location.state?.prompt || '');
  const [steps, setSteps] = useState(['clarity', 'concise']);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (location.state?.prompt) {
      setPrompt(location.state.prompt);
      setResult(null);
      setError(null);
    }
  }, [location.state?.prompt]);

  const addStep = (mode) => {
    if (steps.length >= 5) {
      toast.error('Maximum 5 steps allowed');
      return;
    }
    setSteps([...steps, mode]);
  };

  const removeStep = (index) => {
    setSteps(steps.filter((_, i) => i !== index));
  };

  const moveStep = (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= steps.length) return;
    const updated = [...steps];
    [updated[index], updated[target]] = [updated[target], updated[index]];
    setSteps(updated);
  };

  const changeStep = (index, mode) => {
    const updated = [...steps];
    updated[index] = mode;
    setSteps(updated);
  };

  const handleExecute = async () => {
    if (loading) return;
    if (!prompt.trim()) {
      toast.error('Enter a prompt first');
      return;
    }
    if (steps.length === 0) {
      toast.error('Add at least one step');
      return;
    }

    setLoading(true);
    setResult(null);
    setError(null);

    try {
      const data = await executeChain({ prompt, steps });
      setResult(data);
      toast.success('Chain completed!');
    } catch (err) {
      setError(err?.message || 'Chain execution failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 min-w-0">
      {/* Prompt Input */}
      <div className="glass-card p-1 glow-purple">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          disabled={loading}
          placeholder="Enter the prompt to run through the optimization chain..."
          aria-label="Prompt for optimization chain"
          rows={4}
          className="w-full bg-transparent border-0 rounded-xl resize-none p-4 text-text placeholder-text-dim font-mono text-sm leading-relaxed focus-visible:outline-2 focus-visible:outline-primary-light focus-visible:-outline-offset-2 disabled:opacity-60"
          id="chain-prompt-input"
        />
      </div>

      {/* Pipeline Steps */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
            Pipeline Steps
          </h3>
          <span className="text-xs text-text-muted font-mono">{steps.length}/5</span>
        </div>

        {steps.length === 0 ? (
          <div className="glass-card p-5 text-center border-dashed">
            <p className="text-xs text-text-secondary font-medium">No steps in pipeline</p>
            <p className="text-xs text-text-muted mt-1">Add at least one step below to run the chain</p>
          </div>
        ) : (
          <div className="space-y-2">
            {steps.map((step, index) => (
              <div key={index} className="animate-fade-in">
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-surface-hover flex items-center justify-center text-xs font-mono text-text-muted flex-shrink-0">
                    {index + 1}
                  </span>
                  <div className="relative flex-1 min-w-0">
                    <select
                      value={step}
                      onChange={(e) => changeStep(index, e.target.value)}
                      disabled={loading}
                      aria-label={`Step ${index + 1} optimization mode`}
                      className="w-full min-h-[44px] sm:min-h-[40px] bg-surface border border-border rounded-xl pl-3 pr-8 py-2 text-sm text-text focus:border-primary/50 transition-colors appearance-none cursor-pointer truncate disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {AVAILABLE_STEPS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-text-muted pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => moveStep(index, -1)}
                    disabled={loading || index === 0}
                    aria-label="Move step up"
                    className="min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center rounded-lg text-text-muted hover:text-text hover:bg-surface-hover disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer flex-shrink-0"
                    title="Move step up"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveStep(index, 1)}
                    disabled={loading || index === steps.length - 1}
                    aria-label="Move step down"
                    className="min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center rounded-lg text-text-muted hover:text-text hover:bg-surface-hover disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer flex-shrink-0"
                    title="Move step down"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeStep(index)}
                    disabled={loading}
                    aria-label="Remove step"
                    className="min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center rounded-lg text-text-muted hover:text-error-light hover:bg-error/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer flex-shrink-0"
                    title="Remove step"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                {index < steps.length - 1 && (
                  <div className="flex justify-center py-1" aria-hidden="true">
                    <ArrowDown className="w-4 h-4 text-text-dim" />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Add Step */}
        {steps.length < 5 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Add pipeline step">
            {AVAILABLE_STEPS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => addStep(s.id)}
                disabled={loading}
                className="flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3 py-1.5 rounded-lg text-xs bg-surface border border-border text-text-secondary hover:bg-surface-hover hover:border-border-light disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 flex-shrink-0" />
                {s.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Execute Button */}
      <button
        type="button"
        onClick={handleExecute}
        disabled={loading || !prompt.trim() || steps.length === 0}
        className="w-full min-h-[48px] py-3 rounded-xl font-semibold text-sm bg-gradient-to-r from-accent to-primary text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer"
        id="execute-chain-btn"
      >
        {loading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
            Running Pipeline...
          </>
        ) : (
          <>
            <Play className="w-4 h-4 flex-shrink-0" />
            Execute Chain ({steps.length} {steps.length === 1 ? 'step' : 'steps'})
          </>
        )}
      </button>

      {/* Inline Error */}
      {error && !loading && (
        <div className="rounded-2xl border border-error/30 bg-error/5 flex flex-wrap items-center justify-between gap-3 p-4 animate-fade-in">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertCircle className="w-5 h-5 text-error-light flex-shrink-0 mt-0.5" aria-hidden="true" />
            <p role="alert" className="text-sm text-text break-words">{error}</p>
          </div>
          <button
            type="button"
            onClick={handleExecute}
            disabled={loading || !prompt.trim() || steps.length === 0}
            className="min-h-[40px] sm:min-h-[36px] rounded-lg border border-error/30 bg-surface px-4 py-2 text-sm font-semibold text-text hover:bg-error/15 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div role="status" aria-live="polite" className="space-y-3 animate-fade-in">
          <p className="text-xs text-text-secondary flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-accent-light flex-shrink-0" />
            Running {steps.length}-step optimization pipeline...
          </p>
          <div aria-hidden="true" className="space-y-3">
            {steps.map((_, i) => (
              <div key={i} className="glass-card p-4 space-y-2.5">
                <div className="skeleton h-4 w-32" />
                <div className="skeleton h-3 w-full" />
                <div className="skeleton h-3 w-4/5" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Results */}
      {result && (
        <div className="space-y-4 animate-fade-in min-w-0">
          {/* Step-by-step results */}
          {result.steps.map((step, index) => (
            <div key={index} className="glass-card p-4 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-primary to-accent flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
                    {step.step}
                  </span>
                  <span className="text-sm font-medium text-text capitalize truncate">
                    {step.mode.replace('_', ' ')}
                  </span>
                </div>
                <CopyButton text={step.result} label="Copy" />
              </div>
              <pre className="text-xs text-text-secondary font-mono bg-surface rounded-lg p-3 whitespace-pre-wrap break-words overflow-x-auto border border-border mb-2">
                {step.result}
              </pre>
              <p className="text-xs text-text-muted break-words">{step.explanation}</p>
            </div>
          ))}

          {/* Final Result */}
          <div className="gradient-border p-4 sm:p-5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-bold text-text flex items-center gap-2">
                🎯 Final Result
              </h3>
              <CopyButton text={result.final} label="Copy Final" />
            </div>
            <pre className="text-sm text-text font-mono whitespace-pre-wrap break-words overflow-x-auto leading-relaxed">
              {result.final}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
