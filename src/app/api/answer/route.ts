import { AuthError, requireRole, unauthorized } from "@/lib/auth";
import { coachReasoning } from "@/lib/ai";
import { SKILL_BY_ID } from "@/lib/skills";
import { getStore } from "@/lib/store";

export async function POST(req: Request) {
  try {
    await requireRole("student");
  } catch (e) {
    if (e instanceof AuthError) return unauthorized();
    throw e;
  }

  const body = (await req.json().catch(() => ({}))) as {
    questionId?: string;
    chosen?: string;
    reasoning?: string;
    timeMs?: number;
  };
  if (!body.questionId || !body.chosen) {
    return Response.json({ error: "Missing answer" }, { status: 400 });
  }
  const reasoning = (body.reasoning ?? "").trim();
  if (reasoning.length < 8) {
    return Response.json({ error: "Write one line of reasoning first" }, { status: 400 });
  }

  const store = await getStore();
  const q = await store.getQuestion(body.questionId);
  if (!q) return Response.json({ error: "Question expired" }, { status: 404 });
  const skill = SKILL_BY_ID[q.skill];
  const { payload } = q;

  const isCorrect = body.chosen === payload.correct;
  const text = (id: string) => payload.choices.find((c) => c.id === id)?.text ?? id;

  let feedback = "";
  try {
    feedback = await coachReasoning({ skill, payload, chosen: body.chosen, reasoning });
  } catch (err) {
    console.error("coachReasoning failed", err);
  }

  const attempt = await store.saveAttempt({
    createdAt: new Date().toISOString(),
    questionId: q.id,
    skill: skill.id,
    section: skill.section,
    chosen: body.chosen,
    correct: payload.correct,
    isCorrect,
    timeMs: Math.max(0, Math.min(body.timeMs ?? 0, 30 * 60_000)),
    reviewMs: 0,
    reasoning,
    feedback,
    question: payload.question,
    chosenText: text(body.chosen),
    correctText: text(payload.correct),
  });

  return Response.json({
    attemptId: attempt.id,
    isCorrect,
    correct: payload.correct,
    clue: payload.clue,
    explanations: payload.explanations,
    feedback,
  });
}
