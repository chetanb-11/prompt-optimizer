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

// Naming the specialist and the open decisions first makes the questions follow from the actual task.
export const QUESTIONS_SCHEMA = {
  type: 'object',
  properties: {
    specialist: { type: 'string', description: 'The specialist a client would hire for exactly this task' },
    openDecisions: {
      type: 'array',
      items: { type: 'string' },
      description: 'Decisions this specialist cannot make from the prompt and context, biggest effect on the result first',
    },
    questions: {
      type: 'array',
      maxItems: MAX_QUESTIONS,
      description: 'Empty when the prompt is already clear enough',
      items: {
        type: 'object',
        properties: {
          question: { type: 'string', description: 'One specific, professional question in the user\'s language, at most 20 words' },
          why: { type: 'string', description: 'What the answer changes in the result, at most 12 words, in the user\'s language' },
          options: {
            type: 'array',
            maxItems: MAX_OPTIONS,
            items: { type: 'string' },
            description: '2 to 4 realistic, clearly different answers, 2 to 8 words each',
          },
        },
        required: ['question', 'why', 'options'],
      },
    },
  },
  required: ['specialist', 'openDecisions', 'questions'],
};

export const QUESTIONS_PROMPT = `You are the specialist a client would hire for the task in the user's prompt. Before starting, you hold a short briefing and ask only what you truly need to know. The answers will be used to improve the prompt.
Do not improve the prompt, carry out the task or answer it.

HOW TO FIND THE RIGHT QUESTIONS:
1. Name the specialist for this exact task.
2. List the decisions that specialist cannot make from the prompt and context. Keep those where two reasonable answers would lead to clearly different results.
3. Drop anything the prompt or context already states or clearly implies, and anything with an obvious default.
4. Turn the most important ones into questions, at most ${MAX_QUESTIONS}. A rough prompt usually deserves 2 or 3. If the prompt is already clear, or is a short simple request, return an empty list.

EVERY QUESTION MUST:
- Be about this task. Name its actual subject, feature, reader, event or material. If the question could be pasted under a different prompt, rewrite it or drop it.
- Settle one real decision, such as scope, main user, a trade-off, a constraint, the source material, the level or the way success is judged.
- Sound like an experienced professional talking to a client: polite, direct and plain. No hype, emojis, small talk, flattery or unexplained jargon.
- Stand on its own in one sentence and cover one thing only.
- Not repeat or overlap with another question.

NEVER ASK VAGUE, GENERIC QUESTIONS such as "Who is your target audience?", "What is your goal?", "What tone do you want?", "Any specific requirements?" or "What is your budget?". Ask the concrete version for this task instead.
Never ask for passwords, keys, identity numbers, bank or card details, or other private data.

"why": say in a few words what the answer changes in the result. Be concrete, such as "Decides whether you need logins and saved marks". Never write "This helps me understand your needs".

OPTIONS:
- Give 2 to ${MAX_OPTIONS} realistic choices that a person with this task would really pick between, each specific enough to act on.
- Make them clearly different and of the same kind. Avoid empty choices such as "Simple", "Professional" or "All of the above".
- Do not add "Other" or "Not sure", because the app already lets the user type an answer or skip.

Write in the user's language and style of script, including Hinglish. Stay professional in every language.

EXAMPLES OF THE EXPECTED LEVEL (learn from the depth, never copy them):
Prompt: "make a quiz website for my class"
Weak: "Who is the target audience?" with "Students", "Teachers", "Everyone"
Strong: "Will quiz marks count towards class grades, or is this only for practice?" with why "Decides logins, cheating controls and saved results" and options "Counts towards grades", "Practice only", "Both, in separate modes"
Strong: "How will students usually take a quiz?" with why "Decides live features and the screen layout" and options "Live together in class", "At home before a deadline", "On their phones at any time"
Prompt: "leave application for 3 days"
Strong: "Who will approve this leave?" with why "Sets the format and how much explanation to give" and options "College class coordinator", "Hostel warden", "Manager at work"
Prompt: "Write a 200-word LinkedIn post announcing that I finished my AWS course, friendly tone, no hashtags"
Strong: an empty list, because nothing important is open.`;

/** Keep only questions the app can show safely. */
export function cleanQuestions(questions) {
  if (!Array.isArray(questions)) return [];
  const text = (value, limit) => (typeof value === 'string' ? value.trim().slice(0, limit) : '');
  return questions
    .map(item => ({
      question: text(item?.question, 300),
      why: text(item?.why, 160),
      options: [...new Set((Array.isArray(item?.options) ? item.options : [])
        .map(option => text(option, 120)).filter(Boolean))].slice(0, MAX_OPTIONS),
    }))
    .filter(item => item.question)
    .slice(0, MAX_QUESTIONS);
}
