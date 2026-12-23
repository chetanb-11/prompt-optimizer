/**
 * Build a 2-space indented JSON prompt payload without inventing model parameters.
 * Always keeps the supplied user prompt unchanged.
 *
 * @param {string} system - System instruction text
 * @param {string} userPrompt - Original user prompt text
 * @returns {string} Valid formatted JSON string
 */
export function buildConvertedJSON(system, userPrompt) {
  return JSON.stringify(
    {
      system: typeof system === 'string' ? system : '',
      messages: [
        { role: 'user', content: userPrompt },
      ],
    },
    null,
    2
  );
}
