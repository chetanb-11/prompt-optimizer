/**
 * Token cost estimation utilities.
 * Default model: gemini-3.5-flash-lite ($0.30 input / $2.50 output per 1M tokens)
 * Fallback model: gemini-3.8-flash ($0.75 / $3.75 intro through Dec 31, 2026)
 */

const FLASH_38_STANDARD_FROM = Date.UTC(2027, 0, 1);

const PRICING = {
  'gemini-3.5-flash-lite': {
    input: 0.30 / 1_000_000,   // $0.00000030 per token
    output: 2.50 / 1_000_000,  // $0.00000250 per token
  },
  get 'gemini-3.8-flash'() {
    return Date.now() < FLASH_38_STANDARD_FROM
      ? { input: 0.75 / 1_000_000, output: 3.75 / 1_000_000 }
      : { input: 1.50 / 1_000_000, output: 7.50 / 1_000_000 };
  },
  'gemini-2.5-flash': {
    input: 0.30 / 1_000_000,
    output: 2.50 / 1_000_000,
  },
  'gemini-2.5-pro': {
    input: 1.25 / 1_000_000,
    output: 10.0 / 1_000_000,
  },
  'gemini-2.5-flash-lite': {
    input: 0.10 / 1_000_000,
    output: 0.40 / 1_000_000,
  },
};

/**
 * Estimate the cost of a Gemini API call.
 * @param {number} inputTokens - Number of input tokens
 * @param {number} outputTokens - Number of output tokens
 * @param {string} model - Model name (default: gemini-3.5-flash-lite)
 * @returns {{ inputCost: string, outputCost: string, totalCost: string }}
 */
export function estimateCost(inputTokens, outputTokens, model = 'gemini-3.5-flash-lite') {
  const pricing = PRICING[model] || PRICING['gemini-3.5-flash-lite'];

  const inputCost = inputTokens * pricing.input;
  const outputCost = outputTokens * pricing.output;
  const totalCost = inputCost + outputCost;

  return {
    inputCost: `$${inputCost.toFixed(6)}`,
    outputCost: `$${outputCost.toFixed(6)}`,
    totalCost: `$${totalCost.toFixed(6)}`,
    model,
  };
}

/**
 * Rough token estimate from text length (~4 chars per token).
 */
export function roughTokenCount(text) {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}
