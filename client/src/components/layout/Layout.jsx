import Sidebar from './Sidebar';
import { useState, useEffect, useCallback } from 'react';
import { healthCheck } from '../../api/client';
import { Menu, Zap } from 'lucide-react';
import { useLocation } from 'react-router-dom';

// ── Server Status Indicator ─────────────────────────────
// Automatically wakes the backend on page load and keeps it alive.
// Shows a subtle dot: 🟢 awake / 🟡 waking / 🔴 unreachable

const KEEP_ALIVE_INTERVAL_MS = 4 * 60 * 1000; // Re-ping every 4 min to prevent sleep

function ServerStatus({ compact = false }) {
  // 'idle' = haven't checked yet, 'waking' = pinging, 'online' = ok, 'offline' = failed
  const [status, setStatus] = useState('idle');

  const ping = useCallback(async () => {
    setStatus('waking');
    try {
      await healthCheck();
      setStatus('online');
    } catch {
      setStatus('offline');
    }
  }, []);

  useEffect(() => {
    // Auto-ping on first load to wake the server
    ping();

    // Keep-alive: re-ping periodically so the server doesn't sleep during active sessions
    const interval = setInterval(ping, KEEP_ALIVE_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [ping]);

  const dotColor = {
    idle: 'bg-zinc-500',
    waking: 'bg-amber-400',
    online: 'bg-emerald-400',
    offline: 'bg-rose-500',
  }[status];

  const ringColor = {
    idle: 'bg-zinc-500',
    waking: 'bg-amber-400',
    online: 'bg-emerald-400',
    offline: 'bg-rose-500',
  }[status];

  const label = {
    idle: 'Connecting',
    waking: 'Waking server...',
    online: 'Server online',
    offline: 'Server offline',
  }[status];

  return (
    <button
      type="button"
      onClick={ping}
      aria-live="polite"
      title={`${label} — click to refresh connection`}
      className={`inline-flex items-center gap-2 px-3 rounded-full bg-surface/70 hover:bg-surface border border-border/80 hover:border-border transition-all duration-200 backdrop-blur-md shadow-xs cursor-pointer select-none group whitespace-nowrap flex-shrink-0 ${
        compact ? 'text-[11px] min-h-[40px] max-w-[152px]' : 'text-xs min-h-[34px]'
      }`}
    >
      <span className="relative flex h-2 w-2 flex-shrink-0">
        {(status === 'online' || status === 'waking') && (
          <span
            className={`animate-ping absolute inline-flex h-full w-full rounded-full ${ringColor} opacity-50 duration-1000`}
          />
        )}
        <span className={`relative inline-flex rounded-full h-2 w-2 ${dotColor}`} />
      </span>
      <span className="font-medium text-text-muted group-hover:text-text-secondary tracking-tight transition-colors truncate">
        {label}
      </span>
    </button>
  );
}

export default function Layout({ children }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  // Close mobile sidebar on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Close mobile sidebar on Escape and lock background scrolling while open
  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileOpen]);

  return (
    <div className="min-h-screen bg-bg relative">
      {/* Skip link for keyboard navigation */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-primary-hover focus:text-white focus:text-sm focus:font-semibold focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Mobile Top Navigation Bar */}
      <header className="lg:hidden sticky top-0 z-30 min-h-14 py-1.5 bg-bg-secondary/90 backdrop-blur-md border-b border-border flex items-center justify-between gap-2 px-3 sm:px-4">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-text-secondary hover:text-text hover:bg-surface-hover transition-colors cursor-pointer flex-shrink-0"
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            aria-controls="app-sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-primary to-accent flex items-center justify-center flex-shrink-0 shadow-xs">
              <Zap className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-sm text-text tracking-tight truncate">PromptForge</span>
          </div>
        </div>

        {/* Server status indicator in mobile top bar */}
        <ServerStatus compact />
      </header>

      {/* Backdrop overlay for mobile drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden transition-opacity duration-300 animate-fade-in"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar (drawer on mobile, fixed on desktop) */}
      <Sidebar
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
      />

      {/* Main Content — offset by sidebar width on desktop, full width on mobile */}
      <main
        id="main-content"
        tabIndex={-1}
        className={`min-h-screen min-w-0 transition-all duration-300 ml-0 focus:outline-none ${
          collapsed ? 'lg:ml-[68px]' : 'lg:ml-[240px]'
        }`}
      >
        {/* Desktop Top-Right Status Bar (non-overlapping) */}
        <div className="hidden lg:flex justify-end max-w-7xl mx-auto px-6 lg:px-8 pt-4 pb-0">
          <ServerStatus />
        </div>
        <div className="max-w-7xl min-w-0 mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 lg:pt-2">
          {children}
        </div>
      </main>
    </div>
  );
}

