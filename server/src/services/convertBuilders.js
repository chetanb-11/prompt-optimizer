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

function escapeJsString(value) {
  return JSON.stringify(typeof value === 'string' ? value : '')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/**
 * Build a fixed JavaScript fetch snippet using an env API key, YOUR_MODEL_NAME placeholder,
 * error handling, and JSON.stringify-escaped system and user prompt strings.
 *
 * @param {string} system - System instruction text
 * @param {string} userPrompt - Original user prompt text
 * @returns {string} Valid JavaScript snippet
 */
export function buildApiCode(system, userPrompt) {
  const safeSystem = escapeJsString(system);
  const safePrompt = escapeJsString(userPrompt);

  return `const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  throw new Error('Missing GEMINI_API_KEY environment variable.');
}

const model = 'YOUR_MODEL_NAME';
const systemInstruction = ${safeSystem};
const userPrompt = ${safePrompt};

const endpoint = \`https://generativelanguage.googleapis.com/v1beta/models/\${encodeURIComponent(model)}:generateContent\`;

async function runPrompt() {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userPrompt }],
        },
      ],
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(\`API request failed (\${response.status}): \${errorBody}\`);
  }

  const data = await response.json();
  const output = data.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
  if (!output) {
    throw new Error('No text returned by the model.');
  }
  return output;
}

runPrompt()
  .then((text) => console.log(text))
  .catch((error) => {
    console.error('Request failed:', error.message);
    process.exitCode = 1;
  });`;
}
