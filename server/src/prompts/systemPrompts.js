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
      description: 'The optimized version of the user prompt',
    },
    explanation: {
      type: 'string',
      description: 'Brief explanation of what was improved and why',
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
    overall: {
      type: 'number',
      description: 'Weighted average score (1-10)',
    },
    suggestions: {
      type: 'array',
      items: { type: 'string' },
      description: 'Actionable improvement suggestions',
    },
  },
  required: ['scores', 'overall', 'suggestions'],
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
          optimized: { type: 'string' },
          explanation: { type: 'string' },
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

// ── Optimization Mode System Prompts ───────────────────────

export const MODE_PROMPTS = {
  clarity: `Rewrite the user's prompt to be maximally clear, structured, and unambiguous while preserving original intent. Output ONLY the improved prompt. No preamble, no explanation, no alternatives.`,

  concise: `Compress the user's prompt to use the fewest tokens possible while preserving all essential requirements, constraints, and examples. Output ONLY the improved prompt. No preamble, no explanation, no alternatives.`,

  reasoning: `Enhance the user's prompt with concise, task-specific step-by-step reasoning and verification instructions while preserving original intent. Output ONLY the improved prompt. No preamble, no explanation, no alternatives.`,

  system_prompt: `Convert the user's prompt into a self-contained, production-ready LLM system prompt with clear role, rules, response format, and guardrails. Output ONLY the improved prompt. No preamble, no explanation, no alternatives.`,

  tone_formal: `Rewrite the user's prompt in a formal, professional tone while preserving all functional requirements and constraints. Output ONLY the improved prompt. No preamble, no explanation, no alternatives.`,

  tone_technical: `Rewrite the user's prompt using precise technical terminology and engineering specifications while preserving all functional requirements. Output ONLY the improved prompt. No preamble, no explanation, no alternatives.`,

  tone_creative: `Rewrite the user's prompt with a vivid, creative, engaging tone while preserving all functional requirements and clarity. Output ONLY the improved prompt. No preamble, no explanation, no alternatives.`,
};

// ── Preset System Prompts ──────────────────────────────────

export const PRESET_INSTRUCTIONS = {
  chatgpt: `ADDITIONAL OPTIMIZATION FOR ChatGPT:
- Use markdown formatting (headers, bold, code blocks) in the prompt
- Include explicit output format instructions (ChatGPT responds well to these)
- Add "Let's think about this step by step" for complex tasks
- Use role-play framing ("Act as a...") which ChatGPT excels at
- Add examples in the prompt when possible (few-shot style)
- Specify response length expectations`,

  claude: `ADDITIONAL OPTIMIZATION FOR Claude:
- Use XML tags for structured sections (<context>, <task>, <constraints>, <output_format>)
- Claude responds exceptionally well to XML-structured prompts
- Add explicit chain-of-thought instructions with <thinking> tags
- Include detailed context — Claude handles long context very well
- Be very specific about constraints — Claude follows them precisely
- Use "Please" and natural language — Claude's alignment responds well to polite prompts`,

  api_efficient: `ADDITIONAL OPTIMIZATION FOR API Token Efficiency:
- Minimize tokens while preserving all critical information
- Remove all unnecessary words, filler, and redundancy
- Use abbreviations and shorthand where meaning is preserved
- Structure as compact key-value or bullet format
- Remove pleasantries and conversational elements
- Focus purely on functional instructions
- Target: minimum viable prompt that produces desired output quality`,

  beginner: `ADDITIONAL OPTIMIZATION FOR Beginner-Friendly Use:
- Use simple, everyday language — avoid jargon
- Add brief explanations for any technical terms that must remain
- Include 1-2 concrete examples of expected input→output
- Break complex instructions into small, numbered steps
- Add encouraging context ("This will help you...")
- Include a "What to expect" section describing the response format
- Make the prompt self-explanatory for someone new to AI`,

  gemini: `ADDITIONAL OPTIMIZATION FOR Google Gemini:
- Use clear system instruction framing — Gemini excels with explicit role definitions
- Structure prompts for JSON/structured output when the task suits it
- Leverage Gemini's strong instruction-following by being precise and direct
- Add grounding context — Gemini handles long context windows exceptionally well
- Use numbered steps for multi-part tasks — Gemini follows sequential instructions accurately
- Specify output format explicitly (Gemini supports JSON, markdown, plain text natively)
- For reasoning tasks, add "Think step by step and show your reasoning" — Gemini's thinking models benefit greatly
- Include constraints and edge cases — Gemini adheres to guardrails precisely`,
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

Calculate the overall score as a weighted average using the weights above.
Provide 3-5 specific, actionable suggestions for improvement.`;

// ── Comparison System Prompt ───────────────────────────────

export const COMPARISON_PROMPT = `You are a world-class prompt engineer. Your task is to generate MULTIPLE DISTINCT optimized variants of the user's prompt.

RULES:
- Each variant must use a DIFFERENT optimization approach/strategy
- Variants should be meaningfully different, not minor rewording variations
- Label each variant (A, B, C, etc.)
- Give each variant a brief "approach" name (e.g., "Structured Specification", "Minimal & Direct", "Chain-of-Thought")
- Explain what makes each variant unique

VARIANT STRATEGIES TO CHOOSE FROM:
1. Structured Specification: Heavy structure, explicit sections, formal
2. Minimal & Direct: Ultra-concise, command-style, no fluff
3. Chain-of-Thought: Reasoning steps, verification, systematic
4. Example-Driven: Include input/output examples, few-shot style
5. Role-Based: Strong persona definition, behavioral rules
6. Conversational: Natural language, context-rich, engaging

Generate exactly the number of variants requested.`;

// ── Conversion Prompts ─────────────────────────────────────

export const CONVERSION_PROMPTS = {
  json: `You are a prompt format conversion expert.

YOUR TASK: Convert the given prompt into a structured JSON format suitable for use in API calls.

OUTPUT FORMAT: A valid JSON object with these fields:
- "system": System instruction (string)
- "messages": Array of message objects with "role" and "content"
- "parameters": Suggested model parameters (temperature, max_tokens, etc.)

Make the JSON syntactically valid and properly escaped.
Wrap the entire JSON in a markdown code block with \`\`\`json syntax.`,

  chat: `You are a prompt format conversion expert.

YOUR TASK: Convert the given prompt into a multi-turn chat format with distinct system, user, and assistant messages.

OUTPUT FORMAT:
**System:** [system instruction]
**User:** [user message]
**Assistant:** [expected assistant behavior/example response preview]

Break complex prompts into logical conversation turns where appropriate.
Include a system message that sets up the assistant's behavior.`,

  api: `You are a prompt format conversion expert.

YOUR TASK: Convert the given prompt into an API-ready format optimized for programmatic use.

OUTPUT FORMAT: Production-ready code showing how to use this prompt with an API.
Include:
1. The structured prompt object
2. Recommended API parameters
3. A code example (JavaScript/Python) showing the API call
4. Error handling considerations

Make it copy-paste ready for a developer.`,
};

// ── Chain Step Prompts ─────────────────────────────────────

export const CHAIN_STEP_PROMPT = `You are a prompt engineer performing ONE STEP in a multi-step optimization pipeline.

CURRENT STEP: {STEP_MODE}

You are receiving a prompt that may have already been partially optimized by previous steps.
Apply ONLY the optimization specified by the current step mode.
Do not re-do work from previous steps — build on what's already there.

IMPORTANT: Your optimization should complement (not duplicate or undo) previous transformations.`;
