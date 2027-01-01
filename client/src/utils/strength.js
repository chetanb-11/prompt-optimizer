export const STRENGTHS = [
  { id: 'light', label: 'Light' },
  { id: 'strong', label: 'Strong' },
  { id: 'max', label: 'Max' },
];

export const DEFAULT_STRENGTHS = {
  clarity: 'strong',
  concise: 'light',
  reasoning: 'strong',
  system_prompt: 'strong',
  tone: 'light',
};

export const STRENGTH_HINTS = {
  clarity: {
    light: 'Tidies your prompt and adds only the essentials. Fastest.',
    strong: 'Full expert upgrade, then reviewed once.',
    max: 'Goes deepest, then reviewed once. Slowest.',
  },
  concise: {
    light: 'Trims filler and keeps your structure. Fastest.',
    strong: 'Restructures it compactly, then reviewed once.',
    max: 'As short as possible with every requirement kept. Slowest.',
  },
  reasoning: {
    light: 'Adds a goal and a short final check. Fastest.',
    strong: 'Adds checks that can be measured, then reviewed once.',
    max: 'Adds the strictest goals and checks, then reviewed once. Slowest.',
  },
  system_prompt: {
    light: 'Short role, rules and format. Fastest.',
    strong: 'Also covers unclear requests and limits, then reviewed once.',
    max: 'Production-ready and complete, then reviewed once. Slowest.',
  },
  tone: {
    light: 'Changes the wording only. Fastest.',
    strong: 'Reworks wording and flow, then reviewed once.',
    max: 'Rewrites every line in this tone, then reviewed once. Slowest.',
  },
};

export function strengthLabel(id) {
  return STRENGTHS.find(strength => strength.id === id)?.label;
}
