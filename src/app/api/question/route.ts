import { randomUUID } from "node:crypto";
import { AuthError, requireRole, unauthorized } from "@/lib/auth";
import { generateQuestion } from "@/lib/ai";
import { SKILLS, SKILL_BY_ID } from "@/lib/skills";
import { getStore } from "@/lib/store";
import { recommendSkill } from "@/lib/recommend";
import { levelOf } from "@/lib/focus";

export async function POST(req: Request) {
  try {
    await requireRole("student");
  } catch (e) {
    if (e instanceof AuthError) return unauthorized();
    throw e;
  }

  const body = (await req.json().catch(() => ({}))) as { skill?: string };
  const store = await getStore();

  const [recent, settings] = await Promise.all([
    store.listAttempts(new Date(Date.now() - 14 * 864e5).toISOString()),
    store.getSettings(),
  ]);

  // An explicit pick is honoured unless the parent has turned that skill off.
  const picked = body.skill ? SKILL_BY_ID[body.skill] : undefined;
  const skill =
    picked && levelOf(settings.weights, picked) !== "off"
      ? picked
      : recommendSkill(SKILLS, recent, settings.weights);

  const recentTopics = recent
    .filter((a) => a.skill === skill.id)
    .slice(-8)
    .map((a) => a.question.slice(0, 80));

  let payload;
  try {
    payload = await generateQuestion(skill, recentTopics);
  } catch (err) {
    console.error("generateQuestion failed", err);
    return Response.json(
      { error: "Couldn't write a question just now. Try again." },
      { status: 502 },
    );
  }

  const id = randomUUID();
  await store.saveQuestion({ id, createdAt: new Date().toISOString(), skill: skill.id, payload });

  // Never send the answer key to the browser.
  return Response.json({
    id,
    skill: { id: skill.id, label: skill.label, section: skill.section },
    passage: payload.passage ?? null,
    question: payload.question,
    choices: payload.choices,
  });
}
