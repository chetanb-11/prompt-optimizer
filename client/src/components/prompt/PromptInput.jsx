import toast from 'react-hot-toast';
import usePromptStore from '../../store/promptStore';
import { estimateTokens, countWords, countChars } from '../../utils/tokenCounter';
import { extractTextFromPDF } from '../../utils/pdfParser';
import { X, Upload, Loader2 } from 'lucide-react';
import { useRef, useState } from 'react';

export default function PromptInput({ onSubmit }) {
  const { prompt, setPrompt, context, setContext, isLoading } = usePromptStore();
  const [showContext, setShowContext] = useState(false);
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);

  const tokens = estimateTokens(prompt);
  const words = countWords(prompt);
  const chars = countChars(prompt);

  const processFile = async (file) => {
    if (!file) return;

    setIsParsingFile(true);
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('Choose a file of 5 MB or less.');
      let text = '';

      if (file.type === 'application/pdf' || file.name.endsWith('.pdf')) {
        // Parse PDF to extract readable text
        text = await extractTextFromPDF(file);
        if (!text.trim()) {
          throw new Error('No readable text found in this PDF. It may be a scanned/image-based PDF.');
        }
      } else {
        // Plain text files (.txt, .md, .csv, .json, etc.)
        text = await file.text();
      }

      setContext(text.slice(0, 12000));
      setShowContext(true);
    } catch (err) {
      console.error('File parsing error:', err);
      toast.error(err.message || 'Could not read the file.');
    } finally {
      setIsParsingFile(false);
      // Reset file input so the same file can be re-uploaded
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleFileUpload = (e) => processFile(e.target.files?.[0]);

  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !isLoading && prompt.trim()) {
      e.preventDefault();
      onSubmit?.();
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (isLoading || isParsingFile) return;
    processFile(e.dataTransfer?.files?.[0]);
  };

  return (
    <div className="space-y-3">
      {/* Main Prompt Input */}
      <div className="glass-card p-1 glow-blue">
        <div className="relative">
          <textarea
            ref={textareaRef}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value.slice(0, 12000))}
            onKeyDown={handleKeyDown}
            placeholder="Enter your prompt here... (e.g., 'Write a Python function that sorts a list')"
            rows={6}
            disabled={isLoading}
            className="w-full bg-transparent border-0 outline-none resize-none p-4 pr-10 text-text placeholder-text-dim font-mono text-sm leading-relaxed"
            id="prompt-input"
          />

          {/* Clear button */}
          {prompt && !isLoading && (
            <button
              onClick={() => setPrompt('')}
              className="absolute top-3 right-3 p-1.5 rounded-lg text-text-muted hover:text-text hover:bg-surface-hover transition-colors cursor-pointer"
              title="Clear prompt"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Stats Bar */}
        <div className="flex items-center justify-between px-4 py-2 border-t border-border text-xs text-text-muted">
          <div className="flex items-center gap-4">
            <span>
              <span className="text-text-secondary font-medium">{words}</span> words
            </span>
            <span>
              <span className="text-text-secondary font-medium">{chars}</span> chars
            </span>
            <span>
              ~<span className="text-text-secondary font-medium">{tokens}</span> tokens
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-[11px] text-text-dim">Ctrl+Enter to optimize</span>
            <button
              onClick={() => setShowContext(!showContext)}
              className={`flex items-center gap-1 px-2 py-1 rounded-md transition-colors cursor-pointer ${
                showContext || context
                  ? 'bg-primary/10 text-primary-light'
                  : 'hover:bg-surface-hover text-text-muted hover:text-text-secondary'
              }`}
            >
              <Upload className="w-3 h-3" />
              Context
            </button>
          </div>
        </div>
      </div>

      {/* Context Panel (collapsible) */}
      {showContext && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!isLoading) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`glass-card p-4 animate-fade-in transition-colors ${
            isDragging ? 'border-primary/60 bg-primary/5' : ''
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-medium text-text-secondary uppercase tracking-wide">
              Additional Context
            </label>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.csv,.json,.pdf"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoading || isParsingFile}
                className="text-xs px-2 py-1 rounded-md bg-surface-hover text-text-secondary hover:text-text transition-colors disabled:opacity-50 flex items-center gap-1 cursor-pointer"
              >
                {isParsingFile ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Parsing...
                  </>
                ) : (
                  'Upload File'
                )}
              </button>
              {context && !isLoading && (
                <button
                  onClick={() => setContext('')}
                  className="text-xs px-2 py-1 rounded-md text-error hover:bg-error/10 transition-colors cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
          <textarea
            value={context}
            onChange={(e) => setContext(e.target.value)}
            disabled={isLoading}
            placeholder="Paste additional context or drop a .txt, .md, .csv, .json, or .pdf file here..."
            rows={3}
            className="w-full bg-surface rounded-lg border border-border p-3 text-sm text-text placeholder-text-dim outline-none focus:border-primary/50 resize-none font-mono disabled:opacity-60"
          />
          {context && (
            <p className="text-xs text-text-muted mt-1">
              {countWords(context)} words of context will be included in the optimization.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
