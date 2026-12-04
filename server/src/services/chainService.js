import { generateJSON } from './geminiService.js';
import {
  MODE_PROMPTS,
  CHAIN_STEP_PROMPT,
} from '../prompts/systemPrompts.js';
import { AppError } from '../middleware/errorHandler.js';

const MAX_INPUT_CHARS = 12000;

const CHAIN_COMBINED_SCHEMA = {
  type: 'object',
  properties: {
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          step: { type: 'integer' },
          mode: { type: 'string' },
          result: { type: 'string' },
          explanation: { type: 'string' },
        },
        required: ['step', 'mode', 'result', 'explanation'],
      },
    },
    final: { type: 'string' },
  },
  required: ['steps', 'final'],
};

/**
 * Execute a multi-step optimization chain in a single Gemini call.
 */
export async function executeChain({ prompt, steps }) {
  if (!steps || steps.length === 0) {
    throw new AppError('At least one step is required.', 400, 'INVALID_CHAIN');
  }

  if (steps.length > 5) {
    throw new AppError('Maximum 5 steps allowed per chain.', 400, 'CHAIN_TOO_LONG');
  }

  const safePrompt = prompt.slice(0, MAX_INPUT_CHARS);
  const stepInstructions = steps.map((stepMode, i) => {
    const modeKey = stepMode === 'tone' ? 'tone_formal' : stepMode;
    if (!MODE_PROMPTS[modeKey]) {
      throw new AppError(
        `Invalid step mode: "${stepMode}" at position ${i + 1}.`,
        400,
        'INVALID_STEP'
      );
    }
    const chainContext = CHAIN_STEP_PROMPT.replace('{STEP_MODE}', stepMode);
    return `STEP ${i + 1} (${stepMode}):\n${MODE_PROMPTS[modeKey]}\n${chainContext}`;
  });

  const systemPrompt =
    `Apply the following ${steps.length} optimization steps sequentially in a single pass, ` +
    `feeding each step's result into the next, and return each step plus the final prompt.\n\n` +
    stepInstructions.join('\n\n');

  const userMessage = `PROMPT TO OPTIMIZE THROUGH ${steps.length} STEPS:\n${JSON.stringify(safePrompt)}`;
  const response = await generateJSON(systemPrompt, userMessage, CHAIN_COMBINED_SCHEMA);

  const normalizedSteps = steps.map((stepMode, i) => {
    const item = response.steps?.[i];
    return {
      step: i + 1,
      mode: stepMode,
      result: item?.result || response.final || safePrompt,
      explanation: item?.explanation || '',
    };
  });

  return {
    original: safePrompt,
    steps: normalizedSteps,
    final: response.final || normalizedSteps.at(-1)?.result || safePrompt,
  };
}
