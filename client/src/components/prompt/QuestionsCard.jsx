import { HelpCircle, Loader2, Wand2 } from 'lucide-react';

export function AskingCard({ onSkip }) {
  return (
    <div className="glass-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 animate-fade-in">
      <p role="status" className="flex items-center gap-2.5 text-sm text-text-secondary">
        <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" aria-hidden="true" />
        Reading your prompt for anything unclear...
      </p>
      <button
        type="button"
        id="skip-asking"
        onClick={onSkip}
        className="min-h-[44px] px-3 rounded-xl text-sm font-semibold text-primary-light hover:bg-surface cursor-pointer"
      >
        Skip questions
      </button>
    </div>
  );
}

/** Each answer is { text, typed }: a tapped option or the user's own words. */
export default function QuestionsCard({ items, answers, onAnswer, onContinue, onSkip }) {
  const answered = answers.filter(answer => answer?.text.trim()).length;

  return (
    <form
      id="questions-card"
      className="glass-card p-4 sm:p-5 space-y-5 animate-fade-in min-w-0"
      onSubmit={(event) => {
        event.preventDefault();
        onContinue();
      }}
    >
      <p className="text-sm text-text-secondary">
        Your answers shape the final prompt. Skip any question and a sensible default is used.
      </p>
      {items.map(({ question, why, options }, index) => {
        const { text = '', typed = false } = answers[index] ?? {};
        const picked = typed ? null : text;
        return (
          <fieldset key={index} aria-describedby={why ? `question-why-${index}` : undefined} className="space-y-2.5 min-w-0">
            <legend className="flex gap-2 text-sm font-semibold text-text break-words">
              <HelpCircle className="w-4 h-4 mt-0.5 text-accent-light flex-shrink-0" aria-hidden="true" />
              {question}
            </legend>
            {why && <p id={`question-why-${index}`} className="pl-6 text-xs text-text-muted break-words">{why}</p>}
            {options.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {options.map(option => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={picked === option}
                    onClick={() => onAnswer(index, { text: picked === option ? '' : option, typed: false })}
                    className={`min-h-[44px] sm:min-h-[36px] max-w-full px-3.5 py-2 rounded-xl border text-xs font-medium text-left break-words transition-colors cursor-pointer ${
                      picked === option
                        ? 'bg-primary/20 text-primary-light border-primary/40'
                        : 'bg-surface text-text-secondary border-border hover:bg-surface-hover hover:text-text'
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            )}
            <input
              type="text"
              value={typed ? text : ''}
              maxLength={1000}
              onChange={event => onAnswer(index, { text: event.target.value, typed: true })}
              aria-label={`Your own answer: ${question}`}
              placeholder="Or type your own answer"
              className="w-full min-h-[44px] bg-surface rounded-xl border border-border px-3.5 text-base sm:text-sm text-text placeholder-text-dim focus:border-primary/50"
            />
          </fieldset>
        );
      })}
      <div className="flex flex-wrap gap-2.5">
        <button
          type="submit"
          id="answer-questions"
          disabled={answered === 0}
          className="flex-1 sm:flex-none min-h-[44px] px-5 py-2.5 rounded-xl font-semibold text-sm bg-gradient-to-r from-primary to-accent text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <Wand2 className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
          Use my answers
        </button>
        <button
          type="button"
          id="skip-questions"
          onClick={onSkip}
          className="min-h-[44px] px-5 py-2.5 rounded-xl font-semibold text-sm bg-surface border border-border text-text-secondary hover:text-text hover:bg-surface-hover cursor-pointer whitespace-nowrap"
        >
          Skip all
        </button>
      </div>
    </form>
  );
}
