import usePromptStore from '../../store/promptStore';
import { STRENGTHS, STRENGTH_HINTS } from '../../utils/strength';

export default function StrengthControl() {
  const { mode, strengths, setStrength, allowQuestions, setAllowQuestions, isLoading } = usePromptStore();
  const strength = strengths[mode];

  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div
        role="group"
        aria-labelledby="strength-heading"
        aria-describedby="strength-hint"
        className="w-full sm:w-auto space-y-2"
      >
        <p id="strength-heading" className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
          Strength
        </p>
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-surface border border-border sm:w-72">
          {STRENGTHS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              id={`strength-${id}`}
              onClick={() => setStrength(id)}
              disabled={isLoading}
              aria-pressed={strength === id}
              className={`min-h-[40px] sm:min-h-[34px] rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                strength === id
                  ? 'bg-primary/20 text-primary-light'
                  : 'text-text-secondary hover:bg-surface-hover hover:text-text'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <p id="strength-hint" className="text-xs text-text-secondary">{STRENGTH_HINTS[mode][strength]}</p>
      </div>

      <button
        type="button"
        role="switch"
        id="allow-questions"
        aria-checked={allowQuestions}
        onClick={() => setAllowQuestions(!allowQuestions)}
        disabled={isLoading}
        aria-describedby="allow-questions-hint"
        className="flex items-center gap-2.5 min-h-[44px] sm:mt-6 sm:min-h-[42px] text-left text-xs font-medium text-text-secondary hover:text-text cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
      >
        <span
          aria-hidden="true"
          className={`relative w-9 h-5 rounded-full flex-shrink-0 transition-colors ${
            allowQuestions ? 'bg-primary' : 'bg-surface-hover border border-border-light'
          }`}
        >
          <span
            className={`absolute top-1/2 -translate-y-1/2 left-0.5 w-3.5 h-3.5 rounded-full bg-white transition-transform ${
              allowQuestions ? 'translate-x-4' : ''
            }`}
          />
        </span>
        <span>
          Allow questions
          <span id="allow-questions-hint" className="block mt-0.5 font-normal text-text-muted">
            Asks up to 3 first, if your prompt is unclear
          </span>
        </span>
      </button>
    </div>
  );
}
