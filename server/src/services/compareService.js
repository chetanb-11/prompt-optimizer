import { generateJSON } from './geminiService.js';
import {
  COMPARISON_PROMPT,
  COMPARE_SCHEMA,
  MODE_PROMPTS,
} from '../prompts/systemPrompts.js';
import { AppError } from '../middleware/errorHandler.js';

const TONE_LABELS = {
  tone_formal: 'formal, professional',
  tone_technical: 'precise technical',
  tone_creative: 'vivid, creative, engaging',
};

/**
 * Resolve a compare mode (mapping legacy "tone" to "tone_formal") or reject unknown modes.
 */
export function resolveCompareMode(mode = 'clarity') {
  const modeKey = mode === 'tone' ? 'tone_formal' : mode;
  if (!Object.hasOwn(MODE_PROMPTS, modeKey)) {
    throw new AppError(`Unsupported mode: "${mode}".`, 400, 'INVALID_MODE');
  }
  return modeKey;
}

/**
 * Build the system prompt for A/B comparison, enforcing the chosen mode/tone for every variant.
 */
export function buildCompareSystemPrompt(modeKey, variants) {
  const modePrompt = MODE_PROMPTS[modeKey];
  const toneRule = TONE_LABELS[modeKey]
    ? `\n\nTONE REQUIREMENT: Every single variant must be written strictly in a ${TONE_LABELS[modeKey]} tone. Do not drop or change this tone for any variant strategy.`
    : '';
  return `${modePrompt}\n\n${COMPARISON_PROMPT}${toneRule}\n\nGenerate exactly ${variants} variants.`;
}

/**
 * Generate multiple optimized variants of a prompt for A/B testing.
 */
export async function comparePrompts({ prompt, variants = 3, mode = 'clarity' }) {
  const modeKey = resolveCompareMode(mode);
  const systemPrompt = buildCompareSystemPrompt(modeKey, variants);

  const userMessage = `PROMPT TO CREATE ${variants} VARIANTS OF:\n${JSON.stringify(prompt)}`;

  const result = await generateJSON(systemPrompt, userMessage, COMPARE_SCHEMA);

  return {
    original: prompt,
    mode: modeKey,
    variants: result.variants,
  };
}
