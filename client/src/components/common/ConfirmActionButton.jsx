import { useEffect, useState } from 'react';

/**
 * Two-step inline confirmation button to replace blocking browser confirm() dialogs.
 */
export default function ConfirmActionButton({
  onConfirm,
  trigger,
  confirmLabel = 'Confirm',
  className = '',
  title,
}) {
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => setConfirming(false), 4000);
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setConfirming(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [confirming]);

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className={`cursor-pointer ${className}`}
        title={title}
        aria-label={title}
      >
        {trigger}
      </button>
    );
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-2 animate-fade-in">
      <button
        type="button"
        onClick={() => {
          setConfirming(false);
          onConfirm();
        }}
        className="min-h-[40px] sm:min-h-[32px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-error/15 text-error-light border border-error/30 hover:bg-error/25 transition-colors cursor-pointer whitespace-nowrap"
      >
        {confirmLabel}
      </button>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className="min-h-[40px] sm:min-h-[32px] px-3 py-1.5 rounded-lg text-xs text-text-muted hover:text-text hover:bg-surface-hover border border-transparent hover:border-border transition-colors cursor-pointer whitespace-nowrap"
      >
        Cancel
      </button>
    </div>
  );
}
