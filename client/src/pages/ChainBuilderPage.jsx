import ChainBuilder from '../components/chain/ChainBuilder';
import { GitBranch } from 'lucide-react';

export default function ChainBuilderPage() {
  return (
    <div className="space-y-6 max-w-4xl mx-auto min-w-0">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-text tracking-tight flex items-center gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-500 flex items-center justify-center flex-shrink-0">
            <GitBranch className="w-5 h-5 text-white" />
          </div>
          <span>Prompt Chain Builder</span>
        </h1>
        <p className="text-xs sm:text-sm text-text-muted mt-1 ml-0 sm:ml-[52px]">
          Build multi-step optimization pipelines
        </p>
      </div>

      <ChainBuilder />
    </div>
  );
}
