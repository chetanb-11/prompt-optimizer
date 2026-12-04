/**
 * Decode the root optimized string as it arrives. The full response is still
 * parsed separately when generation completes.
 */
export function optimizedTextDecoder() {
  let depth = 0;
  let inString = false;
  let expectingKey = false;
  let key;
  let readingKey = false;
  let readingOutput = false;
  let keyText = '';
  let escape = '';
  let pending = '';

  return (chunk) => {
    let output = '';
    for (const char of chunk) {
      if (!inString) {
        if (char === '{' || char === '[') {
          depth++;
          if (depth === 1) expectingKey = char === '{';
        } else if (char === '}' || char === ']') {
          depth--;
        } else if (depth === 1 && char === ',') {
          expectingKey = true;
          key = undefined;
        } else if (char === '"') {
          inString = true;
          readingKey = depth === 1 && expectingKey;
          readingOutput = depth === 1 && !expectingKey && key === 'optimized';
          keyText = '';
        }
        continue;
      }

      let decoded = char;
      if (escape || char === '\\') {
        escape += char;
        if (escape.length === 1 || (escape[1] === 'u' && escape.length < 6)) continue;
        try {
          decoded = JSON.parse('"' + escape + '"');
        } catch {
          decoded = '';
        }
        escape = '';
      } else if (char === '"') {
        inString = false;
        if (readingKey) {
          key = keyText;
          expectingKey = false;
        }
        if (readingOutput) {
          output += pending;
          pending = '';
        }
        continue;
      }

      if (readingKey) keyText += decoded;
      if (readingOutput && decoded) {
        output += pending;
        pending = '';
        if (/[\uD800-\uDBFF]$/.test(decoded)) {
          pending = decoded.at(-1);
          output += decoded.slice(0, -1);
        } else {
          output += decoded;
        }
      }
    }
    return output;
  };
}
