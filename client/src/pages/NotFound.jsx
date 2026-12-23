import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="flex min-h-[65vh] flex-col items-center justify-center text-center">
      <p className="bg-gradient-to-r from-primary-light to-accent-light bg-clip-text text-6xl sm:text-7xl font-bold tracking-tight text-transparent">
        404
      </p>
      <h1 className="mt-4 text-xl sm:text-2xl font-bold tracking-tight">Page not found</h1>
      <p className="mt-2 text-sm text-text-secondary">Check the address or return to the Optimizer.</p>
      <Link
        to="/"
        className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary-hover px-5 text-sm font-semibold text-white hover:bg-primary-dark transition-colors"
      >
        Go to Optimizer
        <ArrowRight className="w-4 h-4" aria-hidden="true" />
      </Link>
    </div>
  );
}
