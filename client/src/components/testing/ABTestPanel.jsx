import { MODE_LABELS } from '../../utils/formatters';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import usePromptStore from '../../store/promptStore';
import { comparePrompts } from '../../api/client';
import CopyButton from '../common/CopyButton';
import { FlaskConical, Loader2, Trophy, ExternalLink, ChevronDown, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';

const MODES = [
  { id: 'clarity', label: 'Clarity' },
  { id: 'concise', label: 'Concise' },
  { id: 'reasoning', label: MODE_LABELS.reasoning },
  { id: 'system_prompt', label: 'System Prompt' },
  { id: 'tone_formal', label: 'Tone: Formal' },
  { id: 'tone_technical', label: 'Tone: Technical' },
  { id: 'tone_creative', label: 'Tone: Creative' },
];

const VARIANT_COLORS = [
  'from-blue-500 to-cyan-500',
  'from-emerald-500 to-teal-500',
  'from-purple-500 to-violet-500',
  'from-amber-500 to-orange-500',
  'from-pink-500 to-rose-500',
];

export default function ABTestPanel({ initialPrompt = '' }) {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [mode, setMode] = useState('clarity');
  const [variantCount, setVariantCount] = useState(3);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedWinner, setSelectedWinner] = useState(null);
  const { loadPrompt } = usePromptStore();
  const navigate = useNavigate();

  useEffect(() => {
    if (initialPrompt) {
      setPrompt(initialPrompt);
      setResult(null);
      setError(null);
      setSelectedWinner(null);
    }
  }, [initialPrompt]);

  const handleGenerate = async () => {
    if (loading) return;
    if (!prompt.trim()) {
      toast.error('Enter a prompt first');
      return;
    }

    setLoading(true);
    setResult(null);
    setError(null);
    setSelectedWinner(null);

    try {
      const data = await comparePrompts({ prompt, variants: variantCount, mode });
      setResult(data);
      toast.success(`${data.variants.length} variants generated`);
    } catch (err) {
      setError(err?.message || 'Failed to generate variants. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 min-w-0">
      {/* Input */}
      <div className="glass-card p-1">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          disabled={loading}
          placeholder="Enter a prompt to generate optimized variants..."
          aria-label="Prompt for A/B testing"
          rows={4}
          className="w-full bg-transparent border-0 rounded-xl resize-none p-4 text-text placeholder-text-dim font-mono text-sm leading-relaxed focus-visible:outline-2 focus-visible:outline-primary-light focus-visible:-outline-offset-2 disabled:opacity-60"
          id="ab-prompt-input"
        />
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3 sm:gap-4">
        <div className="flex items-center gap-2">
          <label htmlFor="ab-mode-select" className="text-xs text-text-muted">Mode:</label>
          <div className="relative">
            <select
              id="ab-mode-select"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              disabled={loading}
              className="min-h-[44px] sm:min-h-[38px] bg-surface border border-border rounded-xl pl-3 pr-9 py-2 text-sm text-text focus:border-primary/50 appearance-none cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {MODES.map((m) => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
            </select>
            <ChevronDown
              className="w-4 h-4 text-text-muted pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>
        </div>

        <div className="flex items-center gap-2" role="group" aria-label="Number of variants">
          <span className="text-xs text-text-muted">Variants:</span>
          <div className="flex items-center gap-1.5">
            {[2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                disabled={loading}
                aria-pressed={variantCount === n}
                aria-label={`${n} variants`}
                onClick={() => setVariantCount(n)}
                className={`w-11 h-11 sm:w-9 sm:h-9 rounded-lg text-sm font-medium transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  variantCount === n
                    ? 'bg-primary text-white'
                    : 'bg-surface text-text-secondary hover:bg-surface-hover border border-border'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading || !prompt.trim()}
          className="w-full sm:w-auto sm:ml-auto min-h-[44px] px-6 py-2.5 rounded-xl font-semibold text-sm bg-gradient-to-r from-primary to-accent text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          id="generate-variants-btn"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
              Generating...
            </>
          ) : (
            <>
              <FlaskConical className="w-4 h-4 flex-shrink-0" />
              Generate Variants
            </>
          )}
        </button>
      </div>

      {/* Inline Error */}
      {error && !loading && (
        <div className="rounded-2xl border border-error/30 bg-error/5 flex flex-wrap items-center justify-between gap-3 p-4 animate-fade-in">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertCircle className="w-5 h-5 text-error-light flex-shrink-0 mt-0.5" aria-hidden="true" />
            <p role="alert" className="text-sm text-text break-words">{error}</p>
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading || !prompt.trim()}
            className="min-h-[40px] sm:min-h-[36px] rounded-lg border border-error/30 bg-surface px-4 py-2 text-sm font-semibold text-text hover:bg-error/15 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
          >
            Retry
          </button>
        </div>
      )}

      {/* Empty State */}
      {!loading && !result && !error && (
        <div className="glass-card p-8 sm:p-10 text-center">
          <div className="w-11 h-11 rounded-2xl bg-surface-hover mx-auto mb-3 flex items-center justify-center">
            <FlaskConical className="w-5 h-5 text-text-muted" />
          </div>
          <p className="text-text-secondary text-sm font-medium">No variants generated yet</p>
          <p className="text-text-muted text-xs mt-1">Enter a prompt above, choose a mode, and click &quot;Generate Variants&quot;</p>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div role="status" aria-live="polite" className="space-y-3 animate-fade-in">
          <p className="text-xs text-text-secondary flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-primary-light flex-shrink-0" />
            Generating {variantCount} distinct variants...
          </p>
          <div aria-hidden="true" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: variantCount }).map((_, i) => (
              <div key={i} className="glass-card p-5 space-y-3">
                <div className="skeleton h-4 w-20" />
                <div className="skeleton h-3 w-full" />
                <div className="skeleton h-3 w-5/6" />
                <div className="skeleton h-3 w-4/6" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Variants */}
      {result && (
        <div className="space-y-4 animate-fade-in">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {result.variants.map((variant, index) => {
              const isWinner = selectedWinner === variant.id;
              return (
                <div
                  key={variant.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isWinner}
                  aria-label={`Select variant ${variant.id} (${variant.approach}) as winner`}
                  className={`glass-card p-4 sm:p-5 flex flex-col min-w-0 cursor-pointer transition-all ${
                    isWinner
                      ? 'ring-2 ring-primary glow-blue'
                      : 'hover:border-border-light'
                  }`}
                  onClick={() => setSelectedWinner(variant.id)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedWinner(variant.id);
                    }
                  }}
                >
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-lg bg-gradient-to-br ${
                          VARIANT_COLORS[index % VARIANT_COLORS.length]
                        } flex items-center justify-center text-sm font-bold text-white flex-shrink-0`}
                      >
                        {variant.id}
                      </span>
                      <span className="text-xs text-text-muted font-medium truncate">
                        {variant.approach}
                      </span>
                    </div>
                    {isWinner && (
                      <Trophy className="w-4 h-4 text-amber-400 animate-scale-in flex-shrink-0" aria-hidden="true" />
                    )}
                  </div>

                  <pre className="text-xs text-text-secondary font-mono bg-surface rounded-lg p-3 whitespace-pre-wrap break-words overflow-x-auto border border-border mb-3 max-h-48 overflow-y-auto leading-relaxed">
                    {variant.optimized}
                  </pre>

                  <p className="text-xs text-text-muted break-words">{variant.explanation}</p>

                  <div className="mt-auto pt-3 border-t border-border/70 flex items-center gap-2">
                    <CopyButton text={variant.optimized} label="Copy" className="flex-1 justify-center" />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        loadPrompt(variant.optimized);
                        toast.success(`Variant ${variant.id} loaded in Optimizer`);
                        navigate('/');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[32px] px-3 py-1.5 rounded-lg text-xs font-medium bg-surface text-text-secondary hover:text-primary-light hover:bg-primary/10 border border-border transition-colors cursor-pointer whitespace-nowrap"
                      title="Use in Optimizer"
                    >
                      <ExternalLink className="w-3.5 h-3.5 flex-shrink-0" />
                      Use
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
