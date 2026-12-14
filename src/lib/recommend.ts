import type { Skill } from "./skills";
import type { Attempt } from "./store";
import { FOCUS_MULTIPLIER, levelOf, type FocusWeights } from "./focus";

/**
 * Pick the next skill to drill.
 *
 * The parent's weekly focus level is the main term: heavy skills come up about
 * three times as often as normal ones, maintenance skills rarely, off never.
 * On top of that, a skill the student is currently getting wrong is favoured over
 * one they are getting right, the static priority in skills.ts breaks ties,
 * and a skill drilled three times in the last five questions is damped so a
 * session doesn't become one endless topic. The final pick is weighted-random.
 */
export function recommendSkill(
  skills: Skill[],
  recent: Attempt[],
  weights: FocusWeights,
): Skill {
  const lastFive = recent.slice(-5).map((a) => a.skill);
  const eligible = skills.filter((s) => levelOf(weights, s) !== "off");
  const pool = eligible.length ? eligible : skills;

  const scored = pool.map((s) => {
    const mine = recent.filter((a) => a.skill === s.id).slice(-12);
    const errRate = mine.length ? mine.filter((a) => !a.isCorrect).length / mine.length : 0.5;
    const fatigue = lastFive.filter((id) => id === s.id).length; // 0..5
    const nudge = 1 + 0.3 / s.priority; // 1.30 down to 1.06 — a tiebreaker, not a driver
    const w =
      (FOCUS_MULTIPLIER[levelOf(weights, s)] || 1) *
      nudge *
      (1 + errRate) *
      (fatigue >= 3 ? 0.15 : 1);
    return { s, w };
  });

  const total = scored.reduce((acc, x) => acc + x.w, 0);
  let r = Math.random() * total;
  for (const { s, w } of scored) {
    r -= w;
    if (r <= 0) return s;
  }
  return scored[0].s;
}
