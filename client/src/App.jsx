import { Component, lazy, Suspense, useEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import Layout from './components/layout/Layout';
import PageLoader from './components/common/PageLoader';
import Optimizer from './pages/Optimizer';

const History = lazy(() => import('./pages/History'));
const Templates = lazy(() => import('./pages/Templates'));
const ChainBuilderPage = lazy(() => import('./pages/ChainBuilderPage'));
const ABTesting = lazy(() => import('./pages/ABTesting'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Welcome = lazy(() => import('./pages/Welcome'));
const NotFound = lazy(() => import('./pages/NotFound'));

function isChunkLoadError(error) {
  return (
    error?.name === 'ChunkLoadError' ||
    /dynamically imported module|importing a module script failed|failed to fetch|load chunk/i.test(
      error?.message || ''
    )
  );
}

class RouteErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, isChunkError: false };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      isChunkError: isChunkLoadError(error),
    };
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, isChunkError: false });
    }
  }

  componentDidCatch(error) {
    console.error('Page failed to load:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex min-h-[65vh] flex-col items-center justify-center px-4 text-center"
        >
          <div className="w-12 h-12 rounded-2xl bg-error/10 border border-error/30 flex items-center justify-center mb-4">
            <AlertTriangle className="w-6 h-6 text-error-light" aria-hidden="true" />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-text">
            Could not load this page
          </h1>
          <p className="mt-2 max-w-md text-sm text-text-secondary break-words">
            {this.state.isChunkError
              ? 'This page may be unavailable after a recent update or because of a network issue. Reload to get the latest version.'
              : 'Something went wrong while displaying this page. Reload to try again.'}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary-hover px-5 text-sm font-semibold text-white hover:bg-primary-dark transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
            Reload
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default function App() {
  const location = useLocation();

  useEffect(() => {
    const baseUrl = (import.meta.env.VITE_API_URL || '').replace(/\/api\/?$/, '');
    fetch(`${baseUrl}/healthz`).catch(() => {});
  }, []);

  // The page people get as a shared link has no app menu around it.
  if (location.pathname.replace(/\/$/, '') === '/welcome') {
    return (
      <RouteErrorBoundary resetKey={location.pathname}>
        <Suspense fallback={<PageLoader />}>
          <Welcome />
        </Suspense>
      </RouteErrorBoundary>
    );
  }

  return (
    <Layout>
      <RouteErrorBoundary resetKey={location.pathname}>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<Optimizer />} />
            <Route path="/history" element={<History />} />
            <Route path="/templates" element={<Templates />} />
            <Route path="/chain" element={<ChainBuilderPage />} />
            <Route path="/testing" element={<ABTesting />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </RouteErrorBoundary>
    </Layout>
  );
}
