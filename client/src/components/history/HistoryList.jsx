import useHistoryStore from '../../store/historyStore';
import usePromptStore from '../../store/promptStore';
import { strengthLabel } from '../../utils/strength';
import { formatRelativeTime, truncate, MODE_LABELS } from '../../utils/formatters';
import CopyButton from '../common/CopyButton';
import { Trash2, Star, ExternalLink, X, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

export default function HistoryList() {
  const {
    history,
    getFiltered,
    removeEntry,
    toggleFavorite,
    addTag,
    removeTag,
    searchQuery,
    setSearchQuery,
    filterTag,
    setFilterTag,
    favoritesOnly,
    toggleFavoritesOnly,
    getAllTags,
  } = useHistoryStore();
  const { loadPrompt } = usePromptStore();
  const navigate = useNavigate();
  const [tagInput, setTagInput] = useState({});
  const [expandedIds, setExpandedIds] = useState({});

  const items = getFiltered();
  const allTags = getAllTags();
  const hasActiveFilters = Boolean(searchQuery.trim() || filterTag || favoritesOnly);

  const clearFilters = () => {
    setSearchQuery('');
    if (filterTag) setFilterTag(filterTag);
    if (favoritesOnly) toggleFavoritesOnly();
  };

  const toggleExpand = (id) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleLoad = (entry) => {
    loadPrompt(entry.original);
    toast.success('Prompt loaded');
    navigate('/');
  };

  const handleAddTag = (id, e) => {
    e.preventDefault();
    const tag = tagInput[id]?.trim();
    if (!tag) return;
    addTag(id, tag);
    setTagInput((prev) => ({ ...prev, [id]: '' }));
  };

  return (
    <div className="space-y-4 min-w-0">
      {/* Search & Filters */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
          <div className="relative flex-1 min-w-0">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search prompts..."
              aria-label="Search prompt history"
              className="w-full min-h-[44px] bg-surface border border-control rounded-xl px-4 pr-11 py-2.5 text-sm text-text placeholder-text-dim focus:border-primary/50 transition-colors"
              id="history-search"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-text-muted hover:text-text hover:bg-surface-hover transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={toggleFavoritesOnly}
            aria-pressed={favoritesOnly}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap w-full sm:w-auto ${
              favoritesOnly
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                : 'bg-surface text-text-secondary border-border hover:bg-surface-hover'
            }`}
            id="favorites-filter-btn"
          >
            <Star className={`w-3.5 h-3.5 flex-shrink-0 ${favoritesOnly ? 'fill-current' : ''}`} />
            Favorites
          </button>
        </div>
        {allTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by tag">
            {allTags.map((tag) => (
              <button
                key={tag}
                type="button"
                aria-pressed={filterTag === tag}
                title={tag}
                onClick={() => setFilterTag(tag)}
                className={`max-w-full truncate min-h-[36px] sm:min-h-[30px] px-3 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  filterTag === tag
                    ? 'bg-primary/20 text-primary-light border-primary/30'
                    : 'bg-surface text-text-muted border-border hover:text-text-secondary'
                }`}
              >
                #{tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* History Items */}
      {items.length === 0 ? (
        <div className="glass-card p-8 sm:p-12 text-center space-y-3">
          {history.length === 0 ? (
            <>
              <div>
                <p className="text-text-secondary text-sm font-medium">No prompts yet</p>
                <p className="text-text-muted text-xs mt-1">Every prompt you improve is saved here, in this browser</p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="inline-flex items-center justify-center min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold bg-primary/10 text-primary-light border border-primary/25 hover:bg-primary/20 transition-colors cursor-pointer"
              >
                Improve your first one
              </button>
            </>
          ) : (
            <>
              <div>
                <p className="text-text-secondary text-sm font-medium">No matching prompts</p>
                <p className="text-text-muted text-xs mt-1">Try adjusting your search or filters</p>
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center justify-center min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold bg-surface-hover text-text border border-border hover:border-border-light transition-colors cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((entry) => (
            <div key={entry.id} className="glass-card p-4 group animate-fade-in min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4">
                <div className="flex-1 min-w-0">
                  {/* Header */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 mb-2">
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-surface-hover text-text-muted font-medium">
                      {MODE_LABELS[entry.mode] || entry.mode}{strengthLabel(entry.strength) ? ` · ${strengthLabel(entry.strength)}` : ''}
                    </span>
                    {entry.preset && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-accent/10 text-accent-light font-medium">
                        {entry.preset}
                      </span>
                    )}
                    <span className="text-[11px] text-text-dim">
                      {formatRelativeTime(entry.timestamp)}
                    </span>
                    {entry.durationMs != null && (
                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-surface-hover text-text-muted font-mono">
                        {(entry.durationMs / 1000).toFixed(2)}s
                      </span>
                    )}
                    {entry.scores && (
                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-medium">
                        Score: {entry.scores.overall}
                      </span>
                    )}
                  </div>

                  {/* Original & Optimized prompt preview / expanded */}
                  {expandedIds[entry.id] ? (
                    <div className="space-y-2 mt-2">
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-text-dim mb-1">Original</p>
                        <pre className="text-xs text-text-secondary font-mono bg-surface rounded-lg p-3 whitespace-pre-wrap break-words overflow-x-auto border border-border">
                          {entry.original}
                        </pre>
                      </div>
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-text-dim mb-1">Optimized</p>
                        <pre className="text-xs text-text font-mono bg-surface rounded-lg p-3 whitespace-pre-wrap break-words overflow-x-auto border border-border">
                          {entry.optimized}
                        </pre>
                      </div>
                      {entry.explanation && (
                        <p className="text-xs text-text-muted leading-relaxed break-words">{entry.explanation}</p>
                      )}
                    </div>
                  ) : (
                    <>
                      <p className="text-sm text-text-secondary mb-1 font-mono break-words">
                        {truncate(entry.original, 120)}
                      </p>
                      <p className="text-xs text-text-muted break-words">
                        → {truncate(entry.optimized, 100)}
                      </p>
                    </>
                  )}

                  {/* Tags */}
                  <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
                    {entry.tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex max-w-full items-center gap-1 pl-2 sm:pointer-fine:pr-1 sm:pointer-fine:py-0.5 rounded-md bg-surface-hover text-[11px] sm:text-[11px] text-text-muted"
                      >
                        <span className="truncate" title={tag}>#{tag}</span>
                        <button
                          type="button"
                          onClick={() => removeTag(entry.id, tag)}
                          aria-label={`Remove tag ${tag}`}
                          className="size-[44px] shrink-0 sm:pointer-fine:size-[20px] inline-flex items-center justify-center rounded hover:text-error-light hover:bg-error/10 transition-colors cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                    <form
                      onSubmit={(e) => handleAddTag(entry.id, e)}
                      className="inline-flex"
                    >
                      <input
                        value={tagInput[entry.id] || ''}
                        onChange={(e) =>
                          setTagInput((prev) => ({ ...prev, [entry.id]: e.target.value }))
                        }
                        placeholder="+ tag"
                        aria-label="Add tag"
                        className="w-20 min-h-[32px] sm:min-h-[26px] px-2 py-0.5 rounded bg-transparent text-xs sm:text-[11px] text-text-muted border border-transparent focus:border-border hover:border-border transition-colors"
                      />
                    </form>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-end gap-1 pt-2.5 sm:pt-0 border-t border-border/60 sm:border-0 flex-shrink-0 opacity-100 lg:pointer-fine:opacity-0 lg:pointer-fine:group-hover:opacity-100 lg:pointer-fine:group-focus-within:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => toggleExpand(entry.id)}
                    aria-expanded={!!expandedIds[entry.id]}
                    aria-label={expandedIds[entry.id] ? 'Collapse' : 'Expand'}
                    className="min-h-[40px] min-w-[40px] sm:min-h-[32px] sm:min-w-[32px] flex items-center justify-center rounded-lg text-text-muted hover:text-text hover:bg-surface-hover transition-colors cursor-pointer"
                    title={expandedIds[entry.id] ? 'Collapse' : 'Expand'}
                  >
                    {expandedIds[entry.id] ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleFavorite(entry.id)}
                    aria-pressed={!!entry.favorite}
                    aria-label="Favorite"
                    className={`min-h-[40px] min-w-[40px] sm:min-h-[32px] sm:min-w-[32px] flex items-center justify-center rounded-lg transition-colors cursor-pointer hover:bg-surface-hover ${
                      entry.favorite ? 'text-amber-400' : 'text-text-muted hover:text-amber-400'
                    }`}
                    title="Favorite"
                  >
                    <Star className={`w-4 h-4 ${entry.favorite ? 'fill-current' : ''}`} />
                  </button>
                  <CopyButton text={entry.optimized} label="" className="!px-2" />
                  <button
                    type="button"
                    onClick={() => handleLoad(entry)}
                    aria-label="Load in optimizer"
                    className="min-h-[40px] min-w-[40px] sm:min-h-[32px] sm:min-w-[32px] flex items-center justify-center rounded-lg text-text-muted hover:text-primary-light hover:bg-surface-hover transition-colors cursor-pointer"
                    title="Load in optimizer"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeEntry(entry.id)}
                    aria-label="Delete"
                    className="min-h-[40px] min-w-[40px] sm:min-h-[32px] sm:min-w-[32px] flex items-center justify-center rounded-lg text-text-muted hover:text-error-light hover:bg-error/10 transition-colors cursor-pointer"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
