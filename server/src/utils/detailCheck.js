const MAX_REPORTED = 20;
const MAX_QUOTES = 10;

// Treat १२, 12 and 12,000 / 12k consistently before comparing.
function normalize(text) {
  return String(text)
    .normalize('NFKC')
    .replace(/[०-९]/g, digit => String(digit.charCodeAt(0) - 0x0966))
    .replace(/(\d),(?=\d)/g, '$1')
    .replace(/\b(\d+(?:\.\d+)?)k\b/gi, (_, value) => String(Number(value) * 1000))
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function numbersIn(text) {
  return new Set((text.match(/\d+(?:\.\d+)?/g) || []).map(value => String(Number(value))));
}

/**
 * Find exact details from the user's prompt that a rewrite dropped.
 * Single digits are skipped because a good rewrite may spell them out.
 *
 * @returns {string[]} Missing links, emails, quoted text and numbers
 */
export function findMissingDetails(original, rewritten) {
  const source = normalize(original);
  const target = normalize(rewritten);
  const missing = [];

  const links = (source.match(/https?:\/\/[^\s<>"'`)\]]+/g) || []).map(link => link.replace(/[.,;:!?]+$/, ''));
  const emails = source.match(/[\w.+-]+@[\w-]+\.[\w.-]*\w/g) || [];
  const quotes = [...source.matchAll(/"([^"]{3,80})"/g)].map(match => match[1].trim());
  for (const detail of [...links, ...emails, ...(quotes.length <= MAX_QUOTES ? quotes : [])]) {
    if (!target.includes(detail)) missing.push(detail);
  }

  // Numbers inside links and emails were already checked above.
  const plain = [...links, ...emails].reduce((text, detail) => text.replaceAll(detail, ' '), source);
  const kept = numbersIn(target);
  for (const number of numbersIn(plain)) {
    if ((Number(number) >= 10 || number.includes('.')) && !kept.has(number)) missing.push(number);
  }

  return [...new Set(missing)].slice(0, MAX_REPORTED);
}
