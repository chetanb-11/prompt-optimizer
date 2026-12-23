import ABTestPanel from '../components/testing/ABTestPanel';
import FormatConverter from '../components/converter/FormatConverter';
import { FlaskConical, ArrowRightLeft } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export default function ABTesting() {
  const location = useLocation();
  const [activeView, setActiveView] = useState(() => location.state?.tab === 'converter' ? 'converter' : 'ab');
  const initialPrompt = location.state?.prompt || '';

  useEffect(() => {
    if (location.state?.tab === 'converter' || location.state?.tab === 'ab') {
      setActiveView(location.state.tab);
    }
  }, [location.state?.tab]);

  return (
    <div className="space-y-6 max-w-5xl mx-auto min-w-0">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-text tracking-tight flex items-center gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-pink-500 to-rose-500 flex items-center justify-center flex-shrink-0">
            <FlaskConical className="w-5 h-5 text-white" />
          </div>
          <span>A/B Testing &amp; Tools</span>
        </h1>
        <p className="text-xs sm:text-sm text-text-muted mt-1 ml-0 sm:ml-[52px]">
          Compare variants and convert prompt formats
        </p>
      </div>

      {/* View Toggle */}
      <div
        role="tablist"
        aria-label="Testing tools"
        className="flex items-center gap-1 p-1 bg-surface rounded-xl border border-border w-full sm:w-fit"
      >
        <button
          type="button"
          role="tab"
          id="tab-ab"
          aria-selected={activeView === 'ab'}
          aria-controls="tabpanel-ab"
          onClick={() => setActiveView('ab')}
          className={`flex-1 sm:flex-none flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[38px] px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap ${
            activeView === 'ab'
              ? 'bg-surface-hover text-text shadow-sm'
              : 'text-text-muted hover:text-text-secondary'
          }`}
        >
          <FlaskConical className="w-4 h-4 flex-shrink-0" />
          A/B Testing
        </button>
        <button
          type="button"
          role="tab"
          id="tab-converter"
          aria-selected={activeView === 'converter'}
          aria-controls="tabpanel-converter"
          onClick={() => setActiveView('converter')}
          className={`flex-1 sm:flex-none flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[38px] px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap ${
            activeView === 'converter'
              ? 'bg-surface-hover text-text shadow-sm'
              : 'text-text-muted hover:text-text-secondary'
          }`}
        >
          <ArrowRightLeft className="w-4 h-4 flex-shrink-0" />
          Format Converter
        </button>
      </div>

      {/* Content */}
      <div
        role="tabpanel"
        id={`tabpanel-${activeView}`}
        aria-labelledby={`tab-${activeView}`}
        className="min-w-0"
      >
        {activeView === 'ab'
          ? <ABTestPanel initialPrompt={initialPrompt} />
          : <FormatConverter initialPrompt={initialPrompt} />}
      </div>
    </div>
  );
}
