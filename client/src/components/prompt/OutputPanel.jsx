import { useNavigate } from 'react-router-dom';
import usePromptStore, { latestOptimizedText } from '../../store/promptStore';
import CopyButton from '../common/CopyButton';
import { Lightbulb, Coins, RefreshCw, Zap, ArrowUpLeft, FlaskConical, ArrowRightLeft, GitBranch, ChevronDown, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';

const REVIEW_NOTES = {
  improved: 'Reviewed once and improved.',
  kept: 'Reviewed once. The first version was better, so it was kept.',
  skipped: 'The extra review could not finish, so this is the first version. Tap Re-optimize to refine it.',
};

export default function OutputPanel() {
  const { result, isLoading, isStreaming, isReviewing, willReview, streamingText, iterations, loadPrompt } = usePromptStore();
  const navigate = useNavigate();
  const [moreOpen, setMoreOpen] = useState(false);

  const streaming = isStreaming || isLoading;
  if (streaming && !result) return <StreamingPreview text={streamingText} reviewing={isReviewing} willReview={willReview} />;

  if (!result) {
    return (
      <div className="glass-card p-8 text-center">
        <div className="w-12 h-12 rounded-2xl bg-surface-hover mx-auto mb-3 flex items-center justify-center">
          <Lightbulb className="w-6 h-6 text-text-muted" />
        </div>
        <p className="text-text-secondary text-sm">Optimized prompt will appear here</p>
        <p className="text-text-muted text-xs mt-1">Select a mode and click "Optimize"</p>
      </div>
    );
  }

  const latest = iterations.at(-1);
  const latestOptimized = latestOptimizedText({ result, iterations });
  const latestExplanation = latest?.explanation ?? result.explanation;
  const tokenCount = latest?.tokenCount ?? result.tokenCount;
  const estimatedCost = latest?.estimatedCost ?? result.estimatedCost;

  return (
    <div className="space-y-4 animate-fade-in min-w-0">
      {streaming && <StreamingPreview text={streamingText} reviewing={isReviewing} willReview={willReview} />}
      {/* Optimized Prompt Card */}
      <div className="glass-card p-4 sm:p-5 min-w-0">
        {/* Stays in reach while a long prompt scrolls */}
        <div className="sticky top-14 lg:top-0 z-10 flex items-center justify-between gap-2 -mx-4 sm:-mx-5 -mt-4 sm:-mt-5 mb-1 px-4 sm:px-5 py-3 rounded-t-2xl bg-surface">
          <h3 className="text-sm font-semibold text-text flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-gradient-to-r from-primary to-accent flex-shrink-0" />
            <span>Optimized Prompt</span>
            {iterations.length > 0 && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-accent/10 text-accent-light font-medium flex-shrink-0">
                v{iterations.length + 1}
              </span>
            )}
          </h3>
          <div className="flex items-center gap-2 flex-shrink-0">
            <ShareButton text={latestOptimized} />
            <CopyButton text={latestOptimized} label="Copy" primary className="max-sm:min-h-[44px] max-sm:px-4 sm:min-h-[36px]" />
          </div>
        </div>
        <div className="bg-surface rounded-xl p-3.5 sm:p-4 border border-border min-w-0">
          <pre className="whitespace-pre-wrap break-words overflow-x-auto text-[15px] sm:text-sm text-text leading-relaxed font-sans">
            {latestOptimized}
          </pre>
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-border/70">
          <button
            type="button"
            onClick={() => {
              loadPrompt(latestOptimized);
              toast.success('Loaded as new input');
            }}
            className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[32px] px-3 py-1.5 rounded-lg text-xs font-medium bg-surface text-text-secondary hover:text-text hover:bg-surface-hover border border-border transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowUpLeft className="w-3.5 h-3.5 flex-shrink-0" />
            Use as Input
          </button>
          <button
            type="button"
            id="more-actions"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen(!moreOpen)}
            className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[32px] px-3 py-1.5 rounded-lg text-xs font-medium text-text-secondary hover:text-text hover:bg-surface-hover transition-colors cursor-pointer whitespace-nowrap"
          >
            <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-150 ${moreOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
            More
          </button>
          {moreOpen && <>
          <button
            type="button"
            onClick={() => navigate('/testing', { state: { prompt: latestOptimized, tab: 'ab' } })}
            className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[32px] px-3 py-1.5 rounded-lg text-xs font-medium bg-surface text-text-secondary hover:text-text hover:bg-surface-hover border border-border transition-colors cursor-pointer whitespace-nowrap"
          >
            <FlaskConical className="w-3.5 h-3.5 flex-shrink-0" />
            A/B Test
          </button>
          <button
            type="button"
            onClick={() => navigate('/testing', { state: { prompt: latestOptimized, tab: 'converter' } })}
            className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[32px] px-3 py-1.5 rounded-lg text-xs font-medium bg-surface text-text-secondary hover:text-text hover:bg-surface-hover border border-border transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowRightLeft className="w-3.5 h-3.5 flex-shrink-0" />
            Convert
          </button>
          <button
            type="button"
            onClick={() => navigate('/chain', { state: { prompt: latestOptimized } })}
            className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[32px] px-3 py-1.5 rounded-lg text-xs font-medium bg-surface text-text-secondary hover:text-text hover:bg-surface-hover border border-border transition-colors cursor-pointer whitespace-nowrap"
          >
            <GitBranch className="w-3.5 h-3.5 flex-shrink-0" />
            Chain
          </button>
          </>}
        </div>
      </div>

      {/* Explanation Card */}
      <div className="glass-card p-4 sm:p-5 min-w-0">
        <h3 className="text-sm font-semibold text-text mb-2 flex items-center gap-2">
          <Lightbulb className="w-4 h-4 text-amber-400 flex-shrink-0" />
          What Changed
        </h3>
        <ExplanationText text={latestExplanation} />
        {!latest && REVIEW_NOTES[result.review] && (
          <p id="review-note" className="mt-3 pt-3 border-t border-border/70 text-xs text-text-muted">
            {REVIEW_NOTES[result.review]}
          </p>
        )}
      </div>

      {/* Token & Cost Info */}
      {tokenCount && (
        <div className="glass-card p-4 min-w-0">
          <div className="flex items-center gap-2 mb-2">
            <Coins className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wide">
              Token Analysis
            </h3>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            <Stat label={latest ? 'Previous' : 'Original'} value={tokenCount.original} unit="tokens" />
            <Stat label="Optimized" value={tokenCount.optimized} unit="tokens" />
            <Stat
              label="Change"
              value={`${tokenCount.optimized > tokenCount.original ? '+' : ''}${
                tokenCount.optimized - tokenCount.original
              }`}
              unit="tokens"
              color={tokenCount.optimized <= tokenCount.original ? 'text-emerald-400' : 'text-amber-400'}
            />
            {estimatedCost && (
              <Stat label="Est. Cost" value={estimatedCost.totalCost} />
            )}
          </div>
        </div>
      )}

      {/* Iteration History */}
      {iterations.length > 0 && (
        <div className="glass-card p-4 min-w-0">
          <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wide mb-2 flex items-center gap-2">
            <RefreshCw className="w-3.5 h-3.5 flex-shrink-0" />
            Iteration History
          </h3>
          <div className="space-y-1.5">
            {iterations.map((iter, idx) => (
              <details key={idx} className="group">
                <summary className="flex items-center gap-2 min-h-[40px] px-2 -mx-2 rounded-lg cursor-pointer text-xs text-text-secondary hover:text-text hover:bg-surface-hover/50 transition-colors py-2">
                  <span className="px-1.5 py-0.5 rounded bg-surface-hover text-text-muted font-mono flex-shrink-0">
                    v{idx + 2}
                  </span>
                  <span className="truncate">{iter.explanation}</span>
                </summary>
                <pre className="mt-1.5 p-3 bg-surface rounded-lg text-xs text-text-secondary font-mono whitespace-pre-wrap break-words overflow-x-auto border border-border">
                  {iter.optimized}
                </pre>
              </details>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ShareButton({ text }) {
  if (!navigator.share) return null;
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.share({ text });
        } catch (error) {
          if (error.name !== 'AbortError') toast.error('Could not open sharing');
        }
      }}
      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3 rounded-lg text-xs font-medium bg-surface-hover text-text-secondary hover:text-text hover:bg-surface-active transition-colors cursor-pointer"
    >
      <Share2 className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
      Share
    </button>
  );
}

function Progress({ reviewing }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div aria-hidden="true" className="flex items-center gap-2 text-xs text-text-muted">
      <span className={reviewing ? 'text-success-light' : 'text-primary-light font-semibold'}>
        {reviewing ? '✓ Written' : '1 Writing'}
      </span>
      <span className={`h-px w-8 ${reviewing ? 'bg-success' : 'bg-border-light'}`} />
      <span className={reviewing ? 'text-primary-light font-semibold' : ''}>{reviewing ? '2 Reviewing' : '2 Review'}</span>
      <span className="ml-auto font-mono">{seconds}s</span>
    </div>
  );
}

function StreamingPreview({ text, reviewing, willReview }) {
  return (
    <div
      className="glass-card p-4 sm:p-6 space-y-4 animate-fade-in min-w-0"
    >
      <div className="flex items-center justify-between gap-3 mb-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="pulse-dot flex-shrink-0" />
          <p className="text-sm text-text-secondary flex items-center gap-2 min-w-0">
            <Zap className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
            <span role="status" className="truncate">
              {reviewing
                ? 'First version ready. Reviewing it once...'
                : text
                ? 'Writing your prompt...'
                : 'Thinking about your prompt...'}
            </span>
          </p>
        </div>
      </div>

      {(willReview || reviewing) && <Progress reviewing={reviewing} />}

      {text ? (
        <div className="bg-surface rounded-xl p-3.5 sm:p-4 border border-border min-w-0">
          <pre className="whitespace-pre-wrap break-words overflow-x-auto text-[15px] sm:text-sm text-text leading-relaxed font-sans">
            {text}
            {!reviewing && <span className="streaming-cursor" />}
          </pre>
        </div>
      ) : (
        <div aria-hidden="true" className="space-y-3">
          <div className="skeleton h-4 w-full" />
          <div className="skeleton h-4 w-5/6" />
          <div className="skeleton h-4 w-4/6" />
          <div className="skeleton h-4 w-full mt-4" />
          <div className="skeleton h-4 w-3/4" />
        </div>
      )}
    </div>
  );
}

function ExplanationText({ text }) {
  if (!text) return null;

  // The model sometimes returns its "Added:" notes as one paragraph.
  const notes = String(text).replace(/\r\n?/g, '\n').trim();
  const lines = (notes.includes('\n') ? notes
    : notes.replace(/(^|\s)[-*•]?\s*(?=(?:Added|Improved|From your answers): )/g, '\n- ')).split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    if (!lines[i].trim()) {
      i++;
      continue;
    }

    if (/^\s*[-*•]\s+/.test(lines[i])) {
      const items = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul
          key={`ul-${blocks.length}`}
          className="list-disc pl-5 space-y-1.5 text-sm text-text-secondary leading-relaxed"
        >
          {items.map((item, idx) => (
            <li key={idx} className="break-words whitespace-pre-wrap">
              {item}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\s*\d+[.)]\s+/.test(lines[i])) {
      const items = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ''));
        i++;
      }
      blocks.push(
        <ol
          key={`ol-${blocks.length}`}
          className="list-decimal pl-5 space-y-1.5 text-sm text-text-secondary leading-relaxed"
        >
          {items.map((item, idx) => (
            <li key={idx} className="break-words whitespace-pre-wrap">
              {item}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+[.)]\s+/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push(
      <p
        key={`p-${blocks.length}`}
        className="text-sm text-text-secondary leading-relaxed whitespace-pre-wrap break-words"
      >
        {paraLines.join('\n')}
      </p>
    );
  }

  return <div className="space-y-2.5 min-w-0">{blocks}</div>;
}

function Stat({ label, value, unit, color = 'text-text' }) {
  return (
    <div className="bg-surface rounded-lg p-2.5 border border-border min-w-0">
      <p className="text-[11px] text-text-muted uppercase tracking-wide truncate">{label}</p>
      <p className={`text-sm font-semibold ${color} animate-count break-words`}>
        {value} {unit && <span className="text-[11px] text-text-muted font-normal">{unit}</span>}
      </p>
    </div>
  );
}
