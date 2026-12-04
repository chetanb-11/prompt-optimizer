import { generateJSON, generateJSONStream, countTokens } from './geminiService.js';
import { MODE_PROMPTS, PRESET_INSTRUCTIONS, OPTIMIZE_SCHEMA } from '../prompts/systemPrompts.js';
import { estimateCost } from '../utils/tokenEstimator.js';
import { AppError } from '../middleware/errorHandler.js';

async function optimize({ prompt, mode, toneStyle, preset, context, iteration }, onChunk, options = {}) {
  const modeKey = mode === 'tone' ? 'tone_' + (toneStyle || 'formal') : mode;
  if (!Object.hasOwn(MODE_PROMPTS, modeKey)) {
    throw new AppError('Unsupported optimization mode or tone.', 400, mode === 'tone' ? 'INVALID_TONE' : 'INVALID_MODE');
  }

  let systemPrompt = MODE_PROMPTS[modeKey];
  if (preset && Object.hasOwn(PRESET_INSTRUCTIONS, preset)) {
    systemPrompt += '\n\n' + PRESET_INSTRUCTIONS[preset];
  }

  let label = 'PROMPT TO OPTIMIZE';
  if (iteration !== undefined) {
    label = 'PROMPT TO FURTHER OPTIMIZE (iteration ' + iteration + ')';
    systemPrompt += '\n\nNOTE: This prompt has already been optimized ' + (iteration - 1) +
      ' time(s). Apply further refinements. Focus on areas that could still be improved and preserve previous improvements.';
  }

  let userMessage = label + ':\n' + JSON.stringify(prompt);
  if (context) {
    userMessage = 'CONTEXT (use this to inform your optimization):\n' + JSON.stringify(context) + '\n\n' + userMessage;
  }

  const result = onChunk
    ? await generateJSONStream(systemPrompt, userMessage, OPTIMIZE_SCHEMA, onChunk, options)
    : await generateJSON(systemPrompt, userMessage, OPTIMIZE_SCHEMA);

  const { signal } = options;
  signal?.throwIfAborted();
  const [original, optimized] = await Promise.all([
    countTokens(prompt, signal),
    countTokens(result.optimized, signal),
  ]);
  signal?.throwIfAborted();

  return {
    ...(iteration === undefined ? { original: prompt, mode, preset: preset || null } : { iteration }),
    optimized: result.optimized,
    explanation: result.explanation,
    tokenCount: { original, optimized },
    estimatedCost: estimateCost(original, optimized),
  };
}

export function optimizePrompt(input) {
  return optimize({ ...input, iteration: undefined });
}

export function reOptimize(input) {
  return optimize(input);
}

export function optimizePromptStream(input, onChunk, options) {
  return optimize({ ...input, iteration: undefined }, onChunk, options);
}

export function reOptimizeStream(input, onChunk, options) {
  return optimize(input, onChunk, options);
}
