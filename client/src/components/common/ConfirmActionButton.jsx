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
    return () => clearTimeout(timer);
  }, [confirming]);

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className={`cursor-pointer ${className}`}
        title={title}
      >
        {trigger}
      </button>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5 animate-fade-in">
      <button
        type="button"
        onClick={() => {
          setConfirming(false);
          onConfirm();
        }}
        className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-error/15 text-error-light border border-error/30 hover:bg-error/25 transition-colors cursor-pointer"
      >
        {confirmLabel}
      </button>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className="px-2 py-1 rounded-lg text-xs text-text-muted hover:text-text hover:bg-surface-hover transition-colors cursor-pointer"
      >
        Cancel
      </button>
    </div>
  );
}
