// ═══════════════════════════════════════════════════════════
// PROMPTFORGE — Prompt Engineering Templates
// All system prompts, schemas, and transformation logic
// ═══════════════════════════════════════════════════════════

// ── Response Schemas (Gemini Structured Output) ────────────

export const OPTIMIZE_SCHEMA = {
  type: 'object',
  properties: {
    optimized: {
      type: 'string',
      description: 'Only the rewritten prompt, ready to use',
    },
    explanation: {
      type: 'string',
      description: 'Briefly list the main changes and why each helps',
    },
  },
  required: ['optimized', 'explanation'],
};

export const SCORE_SCHEMA = {
  type: 'object',
  properties: {
    scores: {
      type: 'object',
      properties: {
        clarity: {
          type: 'object',
          properties: {
            score: { type: 'integer', description: 'Score from 1-10' },
            feedback: { type: 'string', description: 'Specific feedback for this dimension' },
          },
          required: ['score', 'feedback'],
        },
        specificity: {
          type: 'object',
          properties: {
            score: { type: 'integer' },
            feedback: { type: 'string' },
          },
          required: ['score', 'feedback'],
        },
        completeness: {
          type: 'object',
          properties: {
            score: { type: 'integer' },
            feedback: { type: 'string' },
          },
          required: ['score', 'feedback'],
        },
        tokenEfficiency: {
          type: 'object',
          properties: {
            score: { type: 'integer' },
            feedback: { type: 'string' },
          },
          required: ['score', 'feedback'],
        },
      },
      required: ['clarity', 'specificity', 'completeness', 'tokenEfficiency'],
    },
    suggestions: {
      type: 'array',
      items: { type: 'string' },
      description: 'Actionable improvement suggestions',
    },
  },
  required: ['scores', 'suggestions'],
};

export const COMPARE_SCHEMA = {
  type: 'object',
  properties: {
    variants: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Variant label (A, B, C, etc.)' },
          optimized: OPTIMIZE_SCHEMA.properties.optimized,
          explanation: OPTIMIZE_SCHEMA.properties.explanation,
          approach: { type: 'string', description: 'Brief name for the optimization approach used' },
        },
        required: ['id', 'optimized', 'explanation', 'approach'],
      },
    },
  },
  required: ['variants'],
};

export const CONVERT_SCHEMA = {
  type: 'object',
  properties: {
    converted: {
      type: 'string',
      description: 'The prompt converted to the requested format',
    },
    explanation: {
      type: 'string',
      description: 'Explanation of the format and how to use it',
    },
  },
  required: ['converted', 'explanation'],
};

export const CONVERT_PARTS_SCHEMA = {
  type: 'object',
  properties: {
    system: {
      type: 'string',
      description: 'Concise system instruction for the model, without inventing model parameters',
    },
    user: {
      type: 'string',
      description: 'The user prompt verbatim, kept completely unchanged',
    },
  },
  required: ['system', 'user'],
};

// ── Optimization Mode System Prompts ───────────────────────

const goalAndCheck = `State a clear goal and concrete success criteria based on the user's requirements. Ask for a final check against those criteria before returning the answer.`;

const exampleSource = `Use the user's own examples or clearly marked placeholders such as [example input] and [expected output]. Never invent facts.`;

const contextOrder = 'Place long context before the question in the rewritten prompt.';

const standaloneRule = `Each rewritten prompt must stand alone. Include all context needed to use it in a fresh conversation.
Keep every requirement, listed item, number and name. Preserve exact values, units, constraints and supplied examples.
Never refer to "the original request" or "the provided list". Write out the actual instructions and complete lists instead.
Before returning, check each detail against the user's input and restore any omissions.`;

function mode(instruction) {
  return `${instruction}
Preserve the user's intent. Never invent facts.
${standaloneRule}
${contextOrder}
Follow the response schema. When it includes "optimized", put only the rewritten prompt there. In "explanation", briefly list the main changes and why each helps.`;
}

export const MODE_PROMPTS = {
  clarity: mode(`You are a world-class prompt engineer and an expert in the subject of the user's prompt. Turn the user's rough prompt into a powerful, professional prompt that gets a far better answer than they would get alone.
Write the upgraded prompt. Do not carry out the task or answer it.

UPGRADE IT WITH WHAT FITS THE TASK:
- Expert role: give the AI a specific, relevant expert role.
- Goal: state the real goal behind the request and what a great result looks like.
- Valuable additions: add the features, sections, angles and details an expert in this subject would include but the user did not think of. Be specific to this task, never generic filler.
- Edge cases: cover likely mistakes, missing information and special situations.
- Output format: define the exact structure, level of detail and order of the answer.
- Quality bar: end with concrete checks the answer must pass.

RULES FOR ADDITIONS:
- The user's own requirements always win. Never add anything that contradicts or weakens them, or goes past a limit they set.
- You may add expert recommendations. Never invent personal facts about the user, such as names, dates, budgets, experience or results. Use a clearly marked placeholder such as [your deadline] instead, and only when the answer truly needs it.
- Match the size to the task. A short message needs a compact upgrade that keeps the final answer short. An app, plan, report or design deserves a full, detailed brief.
- Write in the user's language and style of script, including Hinglish.
- Use short headings and bullet points when the prompt has several parts.
- If a preset below asks for fewer tokens, follow its length and keep only the strongest additions.`),

  concise: mode("Shorten wording and remove redundancy. Never drop a requirement to save tokens."),

  reasoning: mode(`Rewrite the user's prompt for a verifiable answer. ${goalAndCheck}`),

  system_prompt: mode("Convert the user's prompt into a self-contained system prompt with a clear role, rules, response format and guardrails."),

  tone_formal: mode("Rewrite the user's prompt in a formal, professional tone."),

  tone_technical: mode("Rewrite the user's prompt using precise technical terminology and engineering specifications."),

  tone_creative: mode("Rewrite the user's prompt in a vivid, engaging tone while keeping the task clear."),
};

// ── Preset System Prompts ──────────────────────────────────

export const PRESET_INSTRUCTIONS = {
  chatgpt: `ADDITIONAL OPTIMIZATION FOR ChatGPT:
- Use Markdown headings to separate the task, constraints and output format when useful.
- Specify the required format and any requested length.
- ${contextOrder}
- Add examples only when the output format is complex. ${exampleSource}`,

  claude: `ADDITIONAL OPTIMIZATION FOR Claude:
- Separate <context>, <task>, <constraints> and <output_format> with XML tags where useful.
- ${contextOrder}
- Include a few relevant examples, each in its own <example>...</example> tags. ${exampleSource}`,

  api_efficient: `ADDITIONAL OPTIMIZATION FOR API Token Efficiency:
- Minimize tokens while preserving every requirement and all supplied details
- Remove all unnecessary words, filler, and redundancy
- Use abbreviations and shorthand where meaning is preserved
- Structure as compact key-value or bullet format
- Remove pleasantries and conversational elements
- Focus purely on functional instructions
- Target: minimum viable prompt that produces desired output quality`,

  beginner: `ADDITIONAL OPTIMIZATION FOR Beginner-Friendly Use:
- Use simple, everyday language — avoid jargon
- Add brief explanations for any technical terms that must remain
- Include 1-2 input/output examples. ${exampleSource}
- Break complex instructions into small, numbered steps
- Add encouraging context ("This will help you...")
- Include a "What to expect" section describing the response format
- Make the prompt self-explanatory for someone new to AI`,

  gemini: `ADDITIONAL OPTIMIZATION FOR Google Gemini:
- Keep key constraints at the start of the rewritten prompt.
- ${contextOrder}
- Include examples by default. ${exampleSource}
- State the required output format and finish with the specific question or task.`,
};

// ── Scoring System Prompt ──────────────────────────────────

export const SCORING_PROMPT = `You are an expert prompt quality analyst. Your job is to evaluate prompts that will be sent to large language models.

SCORING DIMENSIONS (each scored 1-10):

1. CLARITY (weight: 30%)
   - Is the intent immediately obvious?
   - Are there any ambiguous terms or phrases?
   - Could the model misinterpret the request?
   - 1 = completely unclear, 10 = crystal clear with zero ambiguity

2. SPECIFICITY (weight: 30%)
   - Are constraints and requirements explicitly stated?
   - Is the expected output format defined?
   - Are edge cases addressed?
   - 1 = completely vague, 10 = every detail specified

3. COMPLETENESS (weight: 25%)
   - Does it include all information needed for a quality response?
   - Are context, goal, and constraints all present?
   - Are input/output expectations defined?
   - 1 = missing critical info, 10 = everything needed is included

4. TOKEN EFFICIENCY (weight: 15%)
   - Is information conveyed with minimal redundancy?
   - Are there unnecessary words or repetitions?
   - Is the prompt appropriately sized for its complexity?
   - 1 = extremely wasteful, 10 = perfectly efficient

SCORING RULES:
- Be CRITICAL and HONEST — most prompts should score 3-7
- A score of 9-10 means genuinely excellent, production-grade quality
- A score of 1-2 means fundamentally broken or incomprehensible
- Provide specific, actionable feedback for each dimension
- Suggestions should be concrete things the user can do to improve

Provide 3-5 specific, actionable suggestions for improvement. The server calculates the overall weighted score.`;

// ── Comparison System Prompt ───────────────────────────────

export const COMPARISON_PROMPT = `You are a world-class prompt engineer. Your task is to generate MULTIPLE DISTINCT optimized variants of the user's prompt.

RULES:
- Apply this rule independently to every variant, including Minimal & Direct.
- Every variant must keep the requested mode and tone, even when using different structural strategies (for example, keep a formal or technical tone in a conversational variant).
${standaloneRule}
- Each variant must use a DIFFERENT optimization approach/strategy
- Variants should be meaningfully different, not minor rewording variations
- Label each variant (A, B, C, etc.)
- Give each variant a brief "approach" name (e.g., "Structured Specification", "Minimal & Direct", "Goal and Verification")
- In each variant, put only the rewritten prompt in "optimized". In "explanation", list the main changes and why they help distinguish this approach.

VARIANT STRATEGIES TO CHOOSE FROM:
1. Structured Specification: Heavy structure, explicit sections, formal
2. Minimal & Direct: Shorten wording while retaining every requirement
3. Goal and Verification: ${goalAndCheck}
4. Example-Driven: Include input/output examples. ${exampleSource}
5. Role-Based: Strong persona definition, behavioral rules
6. Conversational: Natural language, context-rich, engaging

Generate exactly the number of variants requested.`;

// ── Conversion Prompts ─────────────────────────────────────

export const CONVERSION_PROMPTS = {
  json: `You are a prompt format conversion expert.

Return only the structured fields required by the schema:
- "system": A concise system instruction describing the assistant's role and behavior for this task.
- "user": The user's prompt copied verbatim without changing wording, punctuation, escaping, newlines, or language.

Do not invent temperature, token limits, model names, or any other parameters.
Do not wrap anything in markdown code blocks or add commentary.`,

  chat: `You are a prompt format conversion expert.

YOUR TASK: Convert the given prompt into a multi-turn chat format with distinct system, user, and assistant messages.

OUTPUT FORMAT:
**System:** [system instruction]
**User:** [user message]
**Assistant:** [expected assistant behavior/example response preview]

Break complex prompts into logical conversation turns where appropriate.
Include a system message that sets up the assistant's behavior.`,

  api: `You are a prompt format conversion expert.

Return only the structured fields required by the schema:
- "system": A concise system instruction describing the assistant's role and behavior for this task.
- "user": The user's prompt copied verbatim without changing wording, punctuation, escaping, newlines, or language.

Do not generate code, API keys, model names, temperature, token limits, or any other parameters.`,
};

// ── Chain Step Prompts ─────────────────────────────────────

export const CHAIN_STEP_PROMPT = `You are a prompt engineer performing ONE STEP in a multi-step optimization pipeline.

CURRENT STEP: {STEP_MODE}

You are receiving a prompt that may have already been partially optimized by previous steps.
Apply ONLY the optimization specified by the current step mode.
Apply this rule to every step result and the final prompt, even when earlier steps contain the same details.
${standaloneRule}
For chain steps, put the rewritten prompt in "result" and the main changes and why they help in "explanation". Put the last rewritten prompt in "final".
Do not re-do work from previous steps — build on what's already there.

IMPORTANT: Your optimization should complement (not duplicate or undo) previous transformations.`;
