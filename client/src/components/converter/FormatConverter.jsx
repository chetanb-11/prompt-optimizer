import { useState, useEffect } from 'react';
import { convertPrompt } from '../../api/client';
import CopyButton from '../common/CopyButton';
import { ArrowRightLeft, Loader2, FileJson, MessageCircle, Code, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';

const FORMATS = [
  { id: 'json', label: 'JSON Format', icon: FileJson, desc: 'Structured API-ready JSON' },
  { id: 'chat', label: 'Chat Format', icon: MessageCircle, desc: 'System/User/Assistant messages' },
  { id: 'api', label: 'API-Ready Code', icon: Code, desc: 'Copy-paste ready code snippet' },
];

export default function FormatConverter({ initialPrompt = '' }) {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [format, setFormat] = useState('json');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (initialPrompt) {
      setPrompt(initialPrompt);
      setResult(null);
      setError(null);
    }
  }, [initialPrompt]);

  const handleConvert = async () => {
    if (loading) return;
    if (!prompt.trim()) {
      toast.error('Enter a prompt first');
      return;
    }

    setLoading(true);
    setResult(null);
    setError(null);

    try {
      const data = await convertPrompt({ prompt, format });
      setResult(data);
      toast.success('Prompt converted!');
    } catch (err) {
      setError(err?.message || 'Conversion failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const activeFormat = FORMATS.find((f) => f.id === format);

  return (
    <div className="space-y-6 min-w-0">
      {/* Input */}
      <div className="glass-card p-1">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          disabled={loading}
          placeholder="Enter a prompt to convert to a different format..."
          aria-label="Prompt to convert"
          rows={4}
          className="w-full bg-transparent border-0 rounded-xl resize-none p-4 text-text placeholder-text-dim font-mono text-sm leading-relaxed focus-visible:outline-2 focus-visible:outline-primary-light focus-visible:-outline-offset-2 disabled:opacity-60"
          id="converter-prompt-input"
        />
      </div>

      {/* Format Selection */}
      <div
        className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3"
        role="group"
        aria-label="Output format"
      >
        {FORMATS.map((f) => {
          const Icon = f.icon;
          const isActive = format === f.id;
          return (
            <button
              key={f.id}
              type="button"
              disabled={loading}
              aria-pressed={isActive}
              onClick={() => setFormat(f.id)}
              className={`flex flex-row sm:flex-col items-center gap-3 sm:gap-2 min-h-[56px] p-3.5 sm:p-4 rounded-xl border text-left sm:text-center transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed min-w-0 ${
                isActive
                  ? 'bg-primary/10 border-primary/30 text-primary-light'
                  : 'bg-surface border-border text-text-secondary hover:bg-surface-hover'
              }`}
            >
              <Icon className="w-5 h-5 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold">{f.label}</p>
                <p className="text-[11px] sm:text-[10px] text-text-muted mt-0.5">{f.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Convert Button */}
      <button
        type="button"
        onClick={handleConvert}
        disabled={loading || !prompt.trim()}
        className="w-full min-h-[48px] py-3 rounded-xl font-semibold text-sm bg-gradient-to-r from-primary to-accent text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer"
        id="convert-btn"
      >
        {loading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
            Converting...
          </>
        ) : (
          <>
            <ArrowRightLeft className="w-4 h-4 flex-shrink-0" />
            Convert to {activeFormat?.label}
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
            onClick={handleConvert}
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
            <ArrowRightLeft className="w-5 h-5 text-text-muted" />
          </div>
          <p className="text-text-secondary text-sm font-medium">Converted output will appear here</p>
          <p className="text-text-muted text-xs mt-1">Select a target format and click &quot;Convert&quot;</p>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div role="status" aria-live="polite" className="glass-card p-5 space-y-3 animate-fade-in">
          <p className="text-xs text-text-secondary flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-primary-light flex-shrink-0" />
            Converting to {activeFormat?.label}...
          </p>
          <div aria-hidden="true" className="space-y-2.5">
            <div className="skeleton h-4 w-36" />
            <div className="skeleton h-3 w-full" />
            <div className="skeleton h-3 w-5/6" />
            <div className="skeleton h-3 w-2/3" />
          </div>
        </div>
      )}

      {/* Result */}
      {result && (
        <div className="space-y-4 animate-fade-in min-w-0">
          <div className="glass-card p-4 sm:p-5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-semibold text-text">Converted Output</h3>
              <CopyButton text={result.converted} label="Copy" />
            </div>
            <pre className="text-sm text-text font-mono bg-surface rounded-xl p-3.5 sm:p-4 whitespace-pre-wrap break-words overflow-x-auto border border-border leading-relaxed">
              {result.converted}
            </pre>
          </div>

          <div className="glass-card p-4 min-w-0">
            <h4 className="text-xs font-semibold text-text-secondary uppercase tracking-wide mb-2">
              Usage Notes
            </h4>
            <p className="text-sm text-text-secondary break-words">{result.explanation}</p>
          </div>
        </div>
      )}
    </div>
  );
}
