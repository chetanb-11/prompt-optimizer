import toast from 'react-hot-toast';
import usePromptStore from '../../store/promptStore';
import { estimateTokens, countWords, countChars } from '../../utils/tokenCounter';
import { X, Upload, Loader2, AlertTriangle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const MAX_CHARS = 12000;

export default function PromptInput({ onSubmit }) {
  const { prompt, setPrompt, context, setContext, isLoading } = usePromptStore();
  const [showContext, setShowContext] = useState(Boolean(context));
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [promptWarning, setPromptWarning] = useState(null);
  const [contextWarning, setContextWarning] = useState(null);
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const lastTruncatedPromptRef = useRef(null);
  const lastTruncatedContextRef = useRef(null);

  const tokens = estimateTokens(prompt);
  const words = countWords(prompt);
  const chars = countChars(prompt);

  useEffect(() => {
    if (promptWarning && prompt !== lastTruncatedPromptRef.current) {
      setPromptWarning(null);
      lastTruncatedPromptRef.current = null;
    }
  }, [prompt, promptWarning]);

  useEffect(() => {
    if (contextWarning && context !== lastTruncatedContextRef.current) {
      setContextWarning(null);
      lastTruncatedContextRef.current = null;
    }
  }, [context, contextWarning]);

  const handlePromptChange = (e) => {
    const rawValue = e.target.value;
    if (rawValue.length > MAX_CHARS) {
      const trimmed = rawValue.slice(0, MAX_CHARS);
      lastTruncatedPromptRef.current = trimmed;
      setPrompt(trimmed);
      setPromptWarning({
        removed: rawValue.length - MAX_CHARS,
        originalLength: rawValue.length,
      });
    } else {
      lastTruncatedPromptRef.current = null;
      setPrompt(rawValue);
      setPromptWarning(null);
    }
  };

  const handleClearPrompt = () => {
    lastTruncatedPromptRef.current = null;
    setPromptWarning(null);
    setPrompt('');
  };

  const handleContextChange = (e) => {
    lastTruncatedContextRef.current = null;
    setContextWarning(null);
    setContext(e.target.value);
  };

  const handleClearContext = () => {
    lastTruncatedContextRef.current = null;
    setContextWarning(null);
    setContext('');
  };

  const processFile = async (file) => {
    if (!file) return;

    setIsParsingFile(true);
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('Choose a file of 5 MB or less.');
      let text = '';
      let originalLength = 0;

      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        // Load PDF parsing code only when a PDF is uploaded
        let pdfParser;
        try {
          pdfParser = await import('../../utils/pdfParser');
        } catch (loadErr) {
          console.error('Failed to load PDF reader:', loadErr);
          throw new Error('Could not load the PDF reader. Please refresh the page and try again.');
        }
        const extracted = await pdfParser.extractTextFromPDF(file);
        text = extracted.text;
        originalLength = extracted.originalLength;
        if (!text.trim()) {
          throw new Error('No readable text found in this PDF. It may be a scanned/image-based PDF.');
        }
      } else {
        // Plain text files (.txt, .md, .csv, .json, etc.)
        text = await file.text();
        originalLength = text.length;
      }

      const trimmed = text.slice(0, MAX_CHARS);
      if (originalLength > MAX_CHARS) {
        lastTruncatedContextRef.current = trimmed;
        setContextWarning({
          usedLength: MAX_CHARS,
          originalLength,
        });
      } else {
        lastTruncatedContextRef.current = null;
        setContextWarning(null);
      }

      setContext(trimmed);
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
    <div className="space-y-3 min-w-0">
      {/* Main Prompt Input */}
      <div className="glass-card p-1 glow-blue min-w-0">
        <div className="relative">
          <textarea
            ref={textareaRef}
            value={prompt}
            onChange={handlePromptChange}
            onKeyDown={handleKeyDown}
            placeholder="Enter your prompt here... (e.g., 'Write a Python function that sorts a list')"
            rows={6}
            disabled={isLoading}
            aria-label="Prompt input"
            aria-describedby={promptWarning ? 'prompt-truncation-warning' : undefined}
            className="w-full bg-transparent border-0 rounded-xl p-4 pr-12 text-text placeholder-text-dim font-mono text-sm leading-relaxed resize-none focus-visible:outline-2 focus-visible:outline-primary-light focus-visible:-outline-offset-2 disabled:opacity-60"
            id="prompt-input"
          />

          {/* Clear button */}
          {prompt && !isLoading && (
            <button
              type="button"
              onClick={handleClearPrompt}
              className="absolute top-2.5 right-2.5 min-h-[40px] min-w-[40px] sm:min-h-[32px] sm:min-w-[32px] flex items-center justify-center rounded-lg text-text-muted hover:text-text hover:bg-surface-hover transition-colors cursor-pointer"
              title="Clear prompt"
              aria-label="Clear prompt"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Stats Bar */}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 sm:px-4 py-2 border-t border-border text-xs text-text-muted">
          <div className="flex flex-wrap items-center gap-x-3 sm:gap-x-4 gap-y-1">
            <span>
              <span className="text-text-secondary font-medium">{words}</span> words
            </span>
            <span className={chars >= 11000 ? 'text-warning-light' : undefined}>
              <span className="text-text-secondary font-medium">{chars}</span>
              {chars >= 11000 && '/12000'} chars
            </span>
            <span>
              ~<span className="text-text-secondary font-medium">{tokens}</span> tokens
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 ml-auto">
            <span className="hidden sm:inline text-[11px] text-text-dim">Ctrl+Enter to optimize</span>
            <button
              type="button"
              onClick={() => setShowContext(!showContext)}
              aria-expanded={showContext}
              aria-controls="context-panel"
              className={`flex items-center gap-1.5 min-h-[40px] sm:min-h-[32px] px-3 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                showContext || context
                  ? 'bg-primary/10 text-primary-light'
                  : 'hover:bg-surface-hover text-text-muted hover:text-text-secondary'
              }`}
            >
              <Upload className="w-3.5 h-3.5 flex-shrink-0" />
              Context
            </button>
          </div>
        </div>
      </div>

      {/* Prompt Truncation Warning */}
      {promptWarning && (
        <div
          id="prompt-truncation-warning"
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2.5 text-xs text-warning-light min-w-0 animate-fade-in"
        >
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <p className="min-w-0 break-words leading-relaxed">
            Prompt cut at {MAX_CHARS.toLocaleString('en-US')} characters.{' '}
            {promptWarning.removed.toLocaleString('en-US')}{' '}
            {promptWarning.removed === 1 ? 'character was' : 'characters were'} removed.
          </p>
        </div>
      )}

      {/* Context Panel (collapsible) */}
      {showContext && (
        <div
          id="context-panel"
          onDragOver={(e) => {
            e.preventDefault();
            if (!isLoading) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`glass-card p-3.5 sm:p-4 animate-fade-in transition-colors ${
            isDragging ? 'border-primary/60 bg-primary/5' : ''
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <label
              htmlFor="context-input"
              className="text-xs font-medium text-text-secondary uppercase tracking-wide"
            >
              Additional Context
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.csv,.json,.pdf"
                onChange={handleFileUpload}
                className="hidden"
                aria-label="Upload context file"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoading || isParsingFile}
                aria-busy={isParsingFile}
                className="min-h-[40px] sm:min-h-[30px] text-xs px-3 py-1 rounded-lg bg-surface-hover text-text-secondary hover:text-text transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {isParsingFile ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" />
                    Parsing...
                  </>
                ) : (
                  'Upload File'
                )}
              </button>
              {context && !isLoading && (
                <button
                  type="button"
                  onClick={handleClearContext}
                  className="min-h-[40px] sm:min-h-[30px] text-xs px-3 py-1 rounded-lg text-error-light hover:bg-error/10 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
          <textarea
            id="context-input"
            value={context}
            onChange={handleContextChange}
            disabled={isLoading}
            aria-describedby={contextWarning ? 'context-truncation-warning' : undefined}
            placeholder="Paste additional context or drop a .txt, .md, .csv, .json, or .pdf file here..."
            rows={3}
            className="w-full bg-surface rounded-lg border border-border p-3 text-sm text-text placeholder-text-dim focus:border-primary/50 resize-none font-mono disabled:opacity-60"
          />
          {contextWarning && (
            <div
              id="context-truncation-warning"
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning-light mt-2 min-w-0 animate-fade-in"
            >
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" aria-hidden="true" />
              <p className="min-w-0 break-words leading-relaxed">
                Used the first {contextWarning.usedLength.toLocaleString('en-US')} of{' '}
                {contextWarning.originalLength.toLocaleString('en-US')} characters.
              </p>
            </div>
          )}
          {context && (
            <p className={`text-xs mt-1.5 ${context.length > MAX_CHARS ? 'text-warning-light' : 'text-text-muted'}`}>
              {countWords(context)} words of context will be included in the optimization
              {context.length > MAX_CHARS ? ' (truncated to the first 12,000 characters when sent).' : '.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
