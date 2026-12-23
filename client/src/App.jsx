import { useEffect } from 'react';
import { Routes, Route } from 'react-router-dom';
import Layout from './components/layout/Layout';
import Optimizer from './pages/Optimizer';
import History from './pages/History';
import Templates from './pages/Templates';
import ChainBuilderPage from './pages/ChainBuilderPage';
import ABTesting from './pages/ABTesting';
import Analytics from './pages/Analytics';
import NotFound from './pages/NotFound';

export default function App() {
  useEffect(() => {
    const baseUrl = (import.meta.env.VITE_API_URL || '').replace(/\/api\/?$/, '');
    fetch(`${baseUrl}/healthz`).catch(() => {});
  }, []);

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Optimizer />} />
        <Route path="/history" element={<History />} />
        <Route path="/templates" element={<Templates />} />
        <Route path="/chain" element={<ChainBuilderPage />} />
        <Route path="/testing" element={<ABTesting />} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  );
}
