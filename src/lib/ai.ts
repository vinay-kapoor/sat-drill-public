import Anthropic from "@anthropic-ai/sdk";
import { Skill, SECTION_LABEL } from "./skills";
import type { QuestionPayload } from "./store";

/**
 * Writing a hard-module SAT question with four defensible distractors is a
 * harder task than critiquing one answer, so generation and coaching run on
 * different models. Both are overridable from the environment.
 */
const GENERATE_MODEL = process.env.ANTHROPIC_MODEL_GENERATE || "claude-opus-5";
const COACH_MODEL = process.env.ANTHROPIC_MODEL_COACH || "claude-sonnet-5";

function client() {
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
}

const GENERATOR_SYSTEM = `You write practice questions for the digital SAT. Match the real test exactly: one short passage or problem, one question, four choices labeled A-D, exactly one defensible correct answer, and distractors that are wrong for a reason a student could articulate.

Rules:
- Difficulty: the hard adaptive module. No trivial questions.
- Never require a figure, graph, or image. Describe everything in words. Tables may be written in plain text.
- Math notation in plain text: use ^ for exponents (x^2), / for fractions with parentheses when needed ((3/5)x), sqrt() for roots, and a plain minus sign. No LaTeX, no unicode superscripts.
- Reading & Writing passages must be original, 40-120 words, and must not reproduce any published text.
- Every question must have a single specific clue or method that determines the answer. State it in the "clue" field in one sentence.
- Explanations: one or two sentences per choice. For the correct choice, say why. For each wrong choice, say precisely why it is wrong — name the trap (matches mood but not logic, restates content instead of function, supports the wrong claim, absolute word, wrong quantity, wrong direction of shift, etc).
- Vary topics widely: science, history, arts, sports, technology, literature. Do not repeat a topic from the recent-topics list.

Respond with JSON only, no prose, no code fences:
{
  "passage": "string or omit for math problems with no passage",
  "question": "string",
  "choices": [{"id":"A","text":"..."},{"id":"B","text":"..."},{"id":"C","text":"..."},{"id":"D","text":"..."}],
  "correct": "A",
  "clue": "string",
  "explanations": {"A":"...","B":"...","C":"...","D":"..."}
}`;

export async function generateQuestion(
  skill: Skill,
  recentTopics: string[],
): Promise<QuestionPayload> {
  if (process.env.MOCK_AI === "1" || !process.env.ANTHROPIC_API_KEY) {
    return mockQuestion(skill);
  }

  const user = `Section: ${SECTION_LABEL[skill.section]}
Skill: ${skill.label}
What to generate: ${skill.generation}
This student's known error pattern in this skill (design distractors that would catch it): ${skill.knownPattern}
Recent topics to avoid: ${recentTopics.length ? recentTopics.join("; ") : "none"}

Write one question now.`;

  const res = await client().messages.create({
    model: GENERATE_MODEL,
    max_tokens: 2000,
    system: GENERATOR_SYSTEM,
    messages: [{ role: "user", content: user }],
  });

  const text = res.content
    .filter((b) => b.type === "text")
    .map((b) => (b as { text: string }).text)
    .join("");
  const parsed = JSON.parse(stripFences(text)) as QuestionPayload;
  validate(parsed);
  return parsed;
}

const COACH_SYSTEM = `You are an SAT tutor reviewing one answer from a student. You will see the question, the correct answer, what the student chose, and the one-line reasoning the student wrote before seeing the answer.

Write 2-4 sentences of coaching, addressed to the student as "you". Be specific and direct, not effusive.
- If the answer was correct and the reasoning was sound: confirm what made the reasoning work, in one or two sentences.
- If the answer was correct but the reasoning was weak or lucky: say so and name the clue they should have used.
- If the answer was wrong: name the specific trap in their reasoning (for example: matching the mood instead of the sentence's logic, describing content instead of function, supporting the wrong claim, stopping one step early, shifting the wrong direction). Then say the one thing to do differently next time.
Plain text only. No headings, no bullet points, no praise words like "great job".`;

export async function coachReasoning(args: {
  skill: Skill;
  payload: QuestionPayload;
  chosen: string;
  reasoning: string;
}): Promise<string> {
  const { skill, payload, chosen, reasoning } = args;
  if (process.env.MOCK_AI === "1" || !process.env.ANTHROPIC_API_KEY) {
    return chosen === payload.correct
      ? "Your reasoning identified the clue correctly. Keep naming the clue before you look at the choices."
      : "You matched the topic rather than the sentence's logic. Next time, find the word in the sentence that forces the answer before reading the choices.";
  }

  const choiceText = (id: string) => payload.choices.find((c) => c.id === id)?.text ?? id;
  const user = `Skill: ${skill.label}
Student's known pattern in this skill: ${skill.knownPattern}

${payload.passage ? `Passage: ${payload.passage}\n\n` : ""}Question: ${payload.question}
Choices:
${payload.choices.map((c) => `${c.id}. ${c.text}`).join("\n")}

Correct answer: ${payload.correct} (${choiceText(payload.correct)})
Clue: ${payload.clue}
Student chose: ${chosen} (${choiceText(chosen)})
Student's reasoning before seeing the answer: "${reasoning}"`;

  const res = await client().messages.create({
    model: COACH_MODEL,
    max_tokens: 400,
    system: COACH_SYSTEM,
    messages: [{ role: "user", content: user }],
  });
  return res.content
    .filter((b) => b.type === "text")
    .map((b) => (b as { text: string }).text)
    .join("")
    .trim();
}

/* ---------- helpers ---------- */

function stripFences(s: string) {
  return s.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
}

function validate(q: QuestionPayload) {
  if (!q.question || !Array.isArray(q.choices) || q.choices.length !== 4) {
    throw new Error("Generated question is malformed");
  }
  const ids = q.choices.map((c) => c.id);
  if (!ids.includes(q.correct)) throw new Error("Correct answer not among choices");
  q.explanations ||= {};
  q.clue ||= "";
}

function mockQuestion(skill: Skill): QuestionPayload {
  if (skill.section === "math") {
    return {
      question:
        "The line y = 4x - 12 is graphed in the xy-plane. What is the x-coordinate of the x-intercept?",
      choices: [
        { id: "A", text: "-12" },
        { id: "B", text: "3" },
        { id: "C", text: "4" },
        { id: "D", text: "12" },
      ],
      correct: "B",
      clue: "The x-intercept is where y = 0, so solve 0 = 4x - 12.",
      explanations: {
        A: "-12 is the y-intercept (the constant term), not the x-intercept.",
        B: "Set y = 0: 4x = 12, so x = 3.",
        C: "4 is the slope.",
        D: "12 is the constant with the sign dropped; it is not an intercept.",
      },
    };
  }
  return {
    passage:
      "Though the committee had expected the new bridge design to draw criticism, the public response was almost entirely ______: residents praised its low profile and the way it preserved views of the river.",
    question: "Which choice completes the text with the most logical and precise word or phrase?",
    choices: [
      { id: "A", text: "ambivalent" },
      { id: "B", text: "favorable" },
      { id: "C", text: "muted" },
      { id: "D", text: "skeptical" },
    ],
    correct: "B",
    clue: "'Though ... expected criticism' sets up a contrast, and the colon introduces praise.",
    explanations: {
      A: "Ambivalent means mixed, but the sentence describes praise with no mixed feelings.",
      B: "The contrast with expected criticism and the praise after the colon require a positive word.",
      C: "Muted matches the bridge's low profile (topic) but not the residents' reaction (logic).",
      D: "Skeptical is what the committee expected, not what happened.",
    },
  };
}
