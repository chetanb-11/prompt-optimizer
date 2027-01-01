import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Zap } from 'lucide-react';
import usePromptStore from '../store/promptStore';

const BEFORE = 'study plan for my exams, 15 days left, 4 subjects, weak in maths';

// A real result from PromptForge on Strong. Only line breaks were added. Marked parts are details the user gave.
const AFTER = [
  ['Act as an expert academic coach and study strategist. Create an intensive, high-efficiency ', ['15-day'], ' ', ['study plan'], ' for ', ['4 subjects'], ', with a special focus on improving a ', ['weak subject (maths)'], '. Include:'],
  ['1) A strict day-by-day schedule (Days 1 to 15) allocating specific time blocks for each subject;'],
  ['2) Prioritization of high-weightage and weak topics in maths early in the plan;'],
  ['3) Active recall methods, practice problem-solving, and formula retention techniques;'],
  ['4) Dedicated revision slots and full-length mock tests in the final 3 days;'],
  ['5) Actionable tips for avoiding burnout and managing time effectively.'],
  ['Ensure the plan balances all 4 subjects while heavily lifting the maths score.'],
];

const BENEFITS = [
  ['It thinks like an expert', 'You write one line. It adds the structure, edge cases and checks a specialist in that subject would ask for.'],
  ['Your details stay', 'Numbers, links and quoted text are checked after each rewrite. If one goes missing, it tries to put it back.'],
  ['Questions only if you want them', 'Turn on Allow questions and it asks up to three when your idea is unclear. Skip any of them.'],
];

const STEPS = [
  ['Type a rough idea', 'Write it the way you would say it. Hinglish works too.'],
  ['Choose a strength', 'Light tidies it up. Strong and Max go deeper and review the result once.'],
  ['Copy and paste', 'Use it in ChatGPT, Claude, Gemini or any other AI.'],
];

export default function Welcome() {
  const navigate = useNavigate();
  const loadPrompt = usePromptStore((state) => state.loadPrompt);
  const [idea, setIdea] = useState('');
  const input = useRef(null);

  useEffect(() => {
    const previous = document.title;
    document.title = 'PromptForge: turn a rough idea into a powerful prompt';
    return () => { document.title = previous; };
  }, []);

  function openWithIdea(event) {
    event.preventDefault();
    if (!idea.trim()) {
      input.current.focus();
      return;
    }
    loadPrompt(idea.trim());
    navigate('/');
    window.scrollTo(0, 0);
  }

  return (
    <div className="min-h-dvh bg-bg text-text">
      <header className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <span className="flex items-center gap-2.5 font-bold tracking-tight">
          <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-accent flex items-center justify-center">
            <Zap className="w-4 h-4 text-white" aria-hidden="true" />
          </span>
          PromptForge
        </span>
        <Link
          to="/"
          className="inline-flex items-center min-h-[44px] px-3 -mr-3 rounded-xl text-sm font-semibold text-text-secondary hover:text-text transition-colors"
        >
          Open the app
        </Link>
      </header>

      <main>
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 sm:pt-20 pb-16 sm:pb-24">
          <h1 className="max-w-4xl text-[2rem] sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight leading-[1.08] text-balance">
            Turn a rough idea into a powerful prompt
          </h1>
          <p className="mt-4 sm:mt-5 max-w-xl text-base sm:text-lg text-text-secondary leading-relaxed">
            PromptForge adds what an expert would ask for, and protects the details you gave.
          </p>

          <form
            onSubmit={openWithIdea}
            className="mt-8 max-w-2xl rounded-2xl border border-control bg-surface glow-blue p-2 sm:flex sm:items-end sm:gap-2"
          >
            <textarea
              ref={input}
              id="welcome-idea"
              value={idea}
              onChange={(event) => setIdea(event.target.value.slice(0, 12000))}
              onKeyDown={(event) => {
                if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') openWithIdea(event);
              }}
              required
              rows={2}
              aria-label="Your rough idea"
              placeholder="What do you want to ask an AI?"
              className="block w-full field-sizing-content min-h-[72px] max-h-[40dvh] resize-none rounded-xl bg-transparent p-3 text-base leading-relaxed text-text placeholder-text-dim focus-visible:outline-2 focus-visible:outline-primary-light"
            />
            <button
              type="submit"
              className="btn-primary mt-2 sm:mt-0 w-full sm:w-auto min-h-[48px] px-5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              Improve my prompt
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
          <p className="mt-3 text-sm text-text-muted">No account needed.</p>
        </section>

        <section aria-labelledby="example-heading" className="border-y border-border bg-bg-secondary">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
            <h2 id="example-heading" className="text-2xl sm:text-[2rem] font-bold tracking-tight text-balance">
              One line in, a full brief out
            </h2>
            <div className="mt-8 grid gap-4 lg:grid-cols-[2fr_3fr] lg:gap-6 items-start">
              <figure className="lg:sticky lg:top-8 rounded-2xl border border-border p-5">
                <figcaption className="text-sm font-semibold text-text-muted">What you type</figcaption>
                <blockquote className="mt-3 text-lg leading-relaxed text-text-secondary">{BEFORE}</blockquote>
              </figure>
              <figure className="rounded-2xl border border-border-light bg-surface p-5 sm:p-7">
                <figcaption className="text-sm font-semibold text-primary-light">What you get</figcaption>
                <blockquote className="mt-3 space-y-2.5 text-base leading-relaxed">
                  {AFTER.map((line, index) => (
                    <p key={index}>
                      {line.map((part, i) => (Array.isArray(part)
                        ? <mark key={i} className="rounded px-1 bg-success/15 text-success-light">{part[0]}</mark>
                        : part))}
                    </p>
                  ))}
                </blockquote>
              </figure>
            </div>
            <p className="mt-4 text-sm text-text-muted">
              A real result on Strong. <span className="text-success-light">Green</span> marks the details that came from the original line.
            </p>
          </div>
        </section>

        <section aria-labelledby="benefits-heading" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <h2 id="benefits-heading" className="text-2xl sm:text-[2rem] font-bold tracking-tight text-balance">
            Better answers start with a better question
          </h2>
          <dl className="mt-8 grid gap-8 md:grid-cols-3">
            {BENEFITS.map(([title, text]) => (
              <div key={title} className="border-t border-border-light pt-5">
                <dt className="text-lg font-semibold">{title}</dt>
                <dd className="mt-2 text-base text-text-secondary leading-relaxed">{text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="steps-heading" className="border-t border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20 grid gap-8 lg:grid-cols-[2fr_3fr] lg:gap-6">
            <h2 id="steps-heading" className="text-2xl sm:text-[2rem] font-bold tracking-tight text-balance">How it works</h2>
            <ol className="space-y-6">
              {STEPS.map(([title, text], index) => (
                <li key={title} className="flex gap-4">
                  <span aria-hidden="true" className="w-8 h-8 flex-shrink-0 rounded-full border border-control flex items-center justify-center text-sm font-semibold text-primary-light">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold leading-8">{title}</h3>
                    <p className="text-base text-text-secondary leading-relaxed">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="start-heading" className="border-t border-border bg-bg-secondary">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
            <h2 id="start-heading" className="text-2xl sm:text-[2rem] font-bold tracking-tight text-balance">Try it with your next prompt</h2>
            <Link
              to="/"
              onClick={() => window.scrollTo(0, 0)}
              className="btn-primary mt-6 w-full sm:w-auto min-h-[48px] px-6 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              Improve my prompt
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <p className="mt-6 max-w-xl text-sm text-text-muted leading-relaxed">
              Your prompts are sent to Google&apos;s Gemini to be improved, so leave out passwords and private details.
              Your history is kept only in this browser.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
