import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route } from 'react-router-dom';
import Layout from './components/layout/Layout';
import PageLoader from './components/common/PageLoader';
import Optimizer from './pages/Optimizer';

const History = lazy(() => import('./pages/History'));
const Templates = lazy(() => import('./pages/Templates'));
const ChainBuilderPage = lazy(() => import('./pages/ChainBuilderPage'));
const ABTesting = lazy(() => import('./pages/ABTesting'));
const Analytics = lazy(() => import('./pages/Analytics'));
const NotFound = lazy(() => import('./pages/NotFound'));

export default function App() {
  useEffect(() => {
    const baseUrl = (import.meta.env.VITE_API_URL || '').replace(/\/api\/?$/, '');
    fetch(`${baseUrl}/healthz`).catch(() => {});
  }, []);

  return (
    <Layout>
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
    </Layout>
  );
}
