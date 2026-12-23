import { Loader2 } from 'lucide-react';

export default function PageLoader() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex min-h-[65vh] flex-col items-center justify-center gap-3 text-center"
    >
      <Loader2 className="w-6 h-6 text-primary-light animate-spin" aria-hidden="true" />
      <p className="text-sm font-medium text-text-secondary">Loading page...</p>
    </div>
  );
}
