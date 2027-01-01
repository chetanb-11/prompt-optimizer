import { Copy, Check } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';

export default function CopyButton({ text, label = 'Copy', primary = false, className = '' }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success('Copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Failed to copy');
    }
  };

  const displayTitle = label || 'Copy';

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        handleCopy();
      }}
      disabled={!text}
      className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] min-w-[40px] sm:min-h-[32px] sm:min-w-[32px] px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap ${
        copied
          ? 'bg-success/20 text-success-light'
          : primary
          ? 'bg-primary-dark text-white hover:bg-primary-hover'
          : 'bg-surface-hover text-text-secondary hover:text-text hover:bg-surface-active'
      } ${className}`}
      title={displayTitle}
      aria-label={copied ? 'Copied to clipboard' : displayTitle}
    >
      {copied ? <Check className="w-3.5 h-3.5 flex-shrink-0" /> : <Copy className="w-3.5 h-3.5 flex-shrink-0" />}
      {label ? (copied ? 'Copied!' : label) : (copied ? <span className="sr-only">Copied!</span> : null)}
    </button>
  );
}
