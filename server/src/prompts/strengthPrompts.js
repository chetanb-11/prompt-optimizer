import { MODE_PROMPTS, PRESET_INSTRUCTIONS, LIGHT_CLARITY_PROMPT } from './systemPrompts.js';

export const STRENGTHS = ['light', 'strong', 'max'];

export const DEFAULT_STRENGTH = {
  clarity: 'strong',
  concise: 'light',
  reasoning: 'strong',
  system_prompt: 'strong',
  tone: 'light',
};

// Light keeps the model's quick setting.
export const STRENGTH_THINKING = { light: undefined, strong: 'medium', max: 'high' };

const sizeRule = 'Strength never overrides the size of the task: a short message stays short, and a length the user set always wins.';

const STRENGTH_INSTRUCTIONS = {
  clarity: {
    light: '',
    strong: `STRENGTH: STRONG. Apply the full upgrade above. ${sizeRule}`,
    max: `STRENGTH: MAX. Apply the full upgrade above, then go deeper than a good expert usually would: the less obvious features, risks and trade-offs, how the parts work together, and stricter checks. Put the most valuable ideas first and mark nice-to-have ideas as optional. Depth means better thinking, never repetition or padding. ${sizeRule}`,
  },
  concise: {
    light: 'STRENGTH: LIGHT. Trim filler and repetition. Keep the user\'s structure and most of their wording.',
    strong: 'STRENGTH: STRONG. Merge overlapping points and restructure into the most compact clear form. Keep every requirement.',
    max: 'STRENGTH: MAX. Make it the shortest version that another person would still follow exactly the same way. Use compact phrases and lists. Every requirement, value and condition must survive, and it must never become cryptic.',
  },
  reasoning: {
    light: 'STRENGTH: LIGHT. Keep the user\'s structure. Add one clear goal, the essential success criteria and a short final check.',
    strong: 'STRENGTH: STRONG. Make every success criterion measurable or checkable, cover likely mistakes, and say what to do when information is missing.',
    max: 'STRENGTH: MAX. Make every success criterion measurable, cover likely and unusual mistakes, state how to handle missing or conflicting information, say what evidence the answer must show, and make the final check strict. Never pad.',
  },
  system_prompt: {
    light: 'STRENGTH: LIGHT. Keep it short: role, main rules and response format.',
    strong: 'STRENGTH: STRONG. Also cover scope, tone, unclear or off-topic input, missing information and things the assistant must never do, all specific to this task.',
    max: 'STRENGTH: MAX. Write a production-ready system prompt: scope, priorities when rules conflict, tone, unclear, off-topic or hostile input, missing information, limits, response formats for each common case, and a final self-check. Keep every rule specific to this task. Never pad.',
  },
  tone: {
    light: 'STRENGTH: LIGHT. Change the wording to fit the tone. Keep the structure and length close to the user\'s.',
    strong: 'STRENGTH: STRONG. Rework the wording, sentence flow and structure so the tone is unmistakable. Do not add new requirements.',
    max: 'STRENGTH: MAX. Rebuild it as the best writer in this tone would, with a distinct voice in every line. Keep the same requirements and add none.',
  },
};

/** Build the system prompt for one mode at one strength. */
export function buildSystemPrompt({ mode, modeKey, strength, preset }) {
  const base = mode === 'clarity' && strength === 'light' ? LIGHT_CLARITY_PROMPT : MODE_PROMPTS[modeKey];
  return [
    base,
    STRENGTH_INSTRUCTIONS[mode][strength],
    preset && Object.hasOwn(PRESET_INSTRUCTIONS, preset) ? PRESET_INSTRUCTIONS[preset] : '',
  ].filter(Boolean).join('\n\n');
}

export const ANSWERS_INSTRUCTION = `The user also answered some clarifying questions. Treat each answer as the user's own requirement and write it into the rewritten prompt as a plain fact, without mentioning the questions. If an answer conflicts with the prompt, the answer wins because it is newer.
In "explanation", start one bullet with "From your answers:" and say what came from them.`;

export const REVIEW_INSTRUCTION = `SECOND PASS. You now get a draft written with the rules above. Review it once as a strict expert, then return the final version.
Check it against the user's input in this order:
1. Lost details: every requirement, number, name, link, example and condition from the user is present and unchanged.
2. Contradictions: nothing conflicts with the user, goes past a limit they set, or conflicts with another line of the draft.
3. Invented facts: remove any personal fact about the user that they never gave.
4. Gaps: what would a top expert in this exact subject notice is missing or vague? Fix only what would clearly improve the answer, within the mode, strength and preset above.
5. Filler: cut repetition and generic lines that would fit any prompt.
6. Size and language: it suits the task, and uses the user's language and style of script.
Make specific fixes. Keep everything that already works word for word, and if a part is good, leave it alone. Longer is not better.
In "optimized", return the complete final prompt, not notes or only the changed parts. In "explanation", describe the main changes from the user's input to the final prompt. Do not mention a draft or a review.`;

export const RESTORE_INSTRUCTION = `SECOND PASS. You now get a draft written with the rules above. It left out details from the user's input.
Put the missing details back where they belong, exactly as the user gave them. Keep the rest of the draft word for word.
In "optimized", return the complete final prompt. In "explanation", describe the main changes from the user's input to the final prompt. Do not mention a draft.`;

// ── Clarifying questions ───────────────────────────────────

export const MAX_QUESTIONS = 3;
const MAX_OPTIONS = 4;

export const QUESTIONS_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      maxItems: MAX_QUESTIONS,
      description: 'Empty when the prompt is already clear enough',
      items: {
        type: 'object',
        properties: {
          question: { type: 'string', description: 'One short question in the user\'s language' },
          options: {
            type: 'array',
            maxItems: MAX_OPTIONS,
            items: { type: 'string' },
            description: '2 to 4 short, clearly different answers the user can tap',
          },
        },
        required: ['question', 'options'],
      },
    },
  },
  required: ['questions'],
};

export const QUESTIONS_PROMPT = `You are an expert prompt engineer. The user wants their rough prompt improved. Decide whether you must ask them anything first.
Do not improve the prompt, carry out the task or answer it.

WHEN TO ASK:
- Ask only when the answer would clearly change the improved prompt and a sensible default would probably be wrong.
- If the prompt is clear, short and simple, or already answers it, return an empty list. An empty list is a good result.
- Return at most ${MAX_QUESTIONS} questions, the most important first. One good question beats three weak ones.

WHAT TO ASK:
- Prefer questions that make the user think about what they really want: who it is for, what success looks like, what matters most when two goals compete.
- Never ask about anything already stated in the prompt or context.
- Never ask for passwords, keys, identity numbers, bank or card details, or other private data.
- Ask one thing per question, in plain words, in the user's language and style of script, including Hinglish.
- Give 2 to ${MAX_OPTIONS} short options that are real, different choices for this task. Do not add "Other" or "Not sure", because the app already lets the user type an answer or skip.`;

/** Keep only questions the app can show safely. */
export function cleanQuestions(questions) {
  if (!Array.isArray(questions)) return [];
  const text = (value, limit) => (typeof value === 'string' ? value.trim().slice(0, limit) : '');
  return questions
    .map(item => ({
      question: text(item?.question, 300),
      options: [...new Set((Array.isArray(item?.options) ? item.options : [])
        .map(option => text(option, 120)).filter(Boolean))].slice(0, MAX_OPTIONS),
    }))
    .filter(item => item.question)
    .slice(0, MAX_QUESTIONS);
}
