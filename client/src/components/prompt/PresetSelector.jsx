import { useState } from 'react';
import usePromptStore from '../../store/promptStore';
import { MessageSquare, Bot, Gauge, BookOpen, ChevronDown, Sparkles } from 'lucide-react';

const PRESETS = [
  { id: 'chatgpt', label: 'ChatGPT', icon: MessageSquare, desc: 'Optimized for ChatGPT conventions' },
  { id: 'claude', label: 'Claude', icon: Bot, desc: 'XML tags, detailed context' },
  { id: 'gemini', label: 'Gemini', icon: Sparkles, desc: 'Structured output, grounding context' },
  { id: 'api_efficient', label: 'API Efficient', icon: Gauge, desc: 'Minimum tokens, max quality' },
  { id: 'beginner', label: 'Beginner', icon: BookOpen, desc: 'Simple, with examples' },
];

export default function PresetSelector() {
  const { preset, setPreset, isLoading } = usePromptStore();

  const selected = PRESETS.find(p => p.id === preset);
  const [open, setOpen] = useState(Boolean(preset));

  return (
    <div>
      <button
        type="button"
        id="more-options"
        aria-expanded={open}
        aria-controls="more-options-panel"
        onClick={() => setOpen(!open)}
        className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] text-xs font-semibold text-text-secondary hover:text-text cursor-pointer"
      >
        <ChevronDown className={`w-4 h-4 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        More options
        {!open && selected && <span className="font-medium text-accent-light">· Preset: {selected.label}</span>}
      </button>
      <div
        id="more-options-panel"
        hidden={!open}
        className="space-y-3 pt-2"
        role="group"
        aria-labelledby="preset-heading"
      >
      <p id="preset-heading" className="text-xs text-text-secondary">
        Which AI will you paste this into? <span className="text-text-muted">Optional</span>
      </p>

      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => {
          const isActive = preset === p.id;
          const Icon = p.icon;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              disabled={isLoading}
              aria-pressed={isActive}
              id={`preset-${p.id}`}
              title={p.desc}
              aria-describedby={isActive ? 'preset-description' : undefined}
              className={`flex items-center gap-2 min-h-[40px] sm:min-h-[36px] px-3 py-2 rounded-xl text-xs font-medium border transition-all duration-200 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap ${
                isActive
                  ? 'bg-accent/10 text-accent-light border-accent/30'
                  : 'bg-surface text-text-secondary border-border hover:bg-surface-hover hover:border-border-light'
              }`}
            >
              <Icon className="w-3.5 h-3.5 flex-shrink-0" />
              {p.label}
            </button>
          );
        })}
      </div>
      {selected && (
        <p id="preset-description" className="text-xs text-text-secondary">
          {selected.desc}
        </p>
      )}
      </div>
    </div>
  );
}
