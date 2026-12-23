/**
 * Client-side cost estimation using Gemini pricing.
 */
const FLASH_38_STANDARD_FROM = Date.UTC(2027, 0, 1);

const PRICING = {
  'gemini-3.5-flash-lite': { input: 0.30, output: 2.50 },
  get 'gemini-3.8-flash'() {
    return Date.now() < FLASH_38_STANDARD_FROM
      ? { input: 0.75, output: 3.75 }
      : { input: 1.50, output: 7.50 };
  },
  'gemini-2.5-flash': { input: 0.30, output: 2.50 },
  'gemini-2.5-pro': { input: 1.25, output: 10.0 },
  'gemini-2.5-flash-lite': { input: 0.10, output: 0.40 },
};

export function estimateCost(inputTokens, outputTokens, model = 'gemini-3.5-flash-lite') {
  const p = PRICING[model] || PRICING['gemini-3.5-flash-lite'];
  const inputCost = (inputTokens / 1_000_000) * p.input;
  const outputCost = (outputTokens / 1_000_000) * p.output;
  return {
    input: formatCost(inputCost),
    output: formatCost(outputCost),
    total: formatCost(inputCost + outputCost),
  };
}

function formatCost(cost) {
  if (cost < 0.01) return `$${cost.toFixed(6)}`;
  return `$${cost.toFixed(4)}`;
}

export const MODEL_INFO = [
  { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite' },
  { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash' },
  { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash' },
  { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro' },
  { id: 'gemini-2.5-flash-lite', name: 'Gemini 2.5 Flash-Lite' },
].map(({ id, name }) => ({
  id,
  name,
  get input() { return '$' + PRICING[id].input.toFixed(2); },
  get output() { return '$' + PRICING[id].output.toFixed(2); },
}));
