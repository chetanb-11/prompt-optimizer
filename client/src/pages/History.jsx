import HistoryList from '../components/history/HistoryList';
import ConfirmActionButton from '../components/common/ConfirmActionButton';
import useHistoryStore from '../store/historyStore';
import { History as HistoryIcon, Trash2, Download } from 'lucide-react';
import toast from 'react-hot-toast';

function downloadExport(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function toMarkdown(entries) {
  return entries
    .map((entry, idx) => [
      `## ${idx + 1}. ${entry.mode}${entry.preset ? ` (${entry.preset})` : ''}${entry.favorite ? ' ★' : ''}`,
      `- **Date:** ${entry.timestamp}`,
      entry.tags?.length ? `- **Tags:** ${entry.tags.map((t) => `#${t}`).join(', ')}` : null,
      '',
      '### Original',
      '```',
      entry.original,
      '```',
      '',
      '### Optimized',
      '```',
      entry.optimized,
      '```',
      entry.explanation ? `\n**What Changed:** ${entry.explanation}` : null,
    ].filter((line) => line !== null).join('\n'))
    .join('\n\n---\n\n');
}

export default function History() {
  const { history, clearHistory } = useHistoryStore();

  const handleExportJSON = () => {
    downloadExport(
      `promptforge-history-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(history, null, 2),
      'application/json'
    );
    toast.success('Exported history as JSON');
  };

  const handleExportMarkdown = () => {
    downloadExport(
      `promptforge-history-${new Date().toISOString().slice(0, 10)}.md`,
      toMarkdown(history),
      'text/markdown'
    );
    toast.success('Exported history as Markdown');
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-text tracking-tight flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-violet-500 flex items-center justify-center">
              <HistoryIcon className="w-5 h-5 text-white" />
            </div>
            Prompt History
          </h1>
          <p className="text-sm text-text-muted mt-1 ml-[52px]">
            {history.length} saved prompt{history.length !== 1 ? 's' : ''}
          </p>
        </div>

        {history.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportJSON}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-surface border border-border text-text-secondary hover:text-text hover:bg-surface-hover transition-colors cursor-pointer"
              title="Export history as JSON"
            >
              <Download className="w-3.5 h-3.5" />
              JSON
            </button>
            <button
              type="button"
              onClick={handleExportMarkdown}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-surface border border-border text-text-secondary hover:text-text hover:bg-surface-hover transition-colors cursor-pointer"
              title="Export history as Markdown"
            >
              <Download className="w-3.5 h-3.5" />
              MD
            </button>
            <ConfirmActionButton
              onConfirm={() => {
                clearHistory();
                toast.success('History cleared');
              }}
              confirmLabel="Clear All"
              trigger={<Trash2 className="w-5 h-5" />}
              className="p-2 rounded-xl text-text-muted hover:text-error hover:bg-error/10 transition-colors"
              title="Clear all history"
            />
          </div>
        )}
      </div>

      <HistoryList />
    </div>
  );
}
