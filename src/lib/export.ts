import { SKILLS, SKILL_BY_ID, SECTION_LABEL } from "./skills";
import { FOCUS_LABEL, levelOf, type FocusWeights } from "./focus";
import type { Attempt } from "./store";

/** The exam this plan is pointed at (YYYY-MM-DD), from the TEST_DATE env var. Optional. */
export const TEST_DATE = /^\d{4}-\d{2}-\d{2}$/.test(process.env.TEST_DATE ?? "")
  ? process.env.TEST_DATE!
  : null;

/** Per-question time target from the two-pass module strategy. */
const PACE_TARGET_SECONDS = 90;

const MAX_MISSES = 15;
const MAX_QUESTION_CHARS = 200;

function dayKey(iso: string, tz: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function shortDay(day: string) {
  return new Date(day + "T12:00:00").toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function pct(n: number, d: number) {
  return d ? `${Math.round((100 * n) / d)}%` : "–";
}

function clip(s: string, n: number) {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > n ? one.slice(0, n - 1) + "…" : one;
}

/** Fixed-width column: truncate long labels so the table stays aligned. */
function pad(s: string, n: number) {
  if (s.length > n - 1) return s.slice(0, n - 2) + "… ";
  return s + " ".repeat(n - s.length);
}

export function buildWeeklyReview(args: {
  attempts: Attempt[];
  weights: FocusWeights;
  note: string;
  tz: string;
  days: number;
}): string {
  const { attempts, weights, note, tz, days } = args;

  const cutoff = Date.now() - days * 864e5;
  const window = attempts.filter((a) => new Date(a.createdAt).getTime() >= cutoff);

  const out: string[] = [];
  const line = (s = "") => out.push(s);

  /* ---------- header ---------- */

  const dayKeys = [...new Set(window.map((a) => dayKey(a.createdAt, tz)))].sort();
  const first = new Date(cutoff);

  line("SAT DRILL — WEEKLY REVIEW");
  line(
    `Window: last ${days} days (${shortDay(dayKey(first.toISOString(), tz))} – ${shortDay(
      dayKey(new Date().toISOString(), tz),
    )})`,
  );
  if (TEST_DATE) {
    const daysOut = Math.round((new Date(TEST_DATE + "T12:00:00").getTime() - Date.now()) / 864e5);
    line(`Test date: ${shortDay(TEST_DATE)}, ${daysOut} days out`);
  }
  if (note.trim()) line(`Parent note from last week: ${note.trim()}`);
  line();

  if (!window.length) {
    line("No questions answered in this window.");
    line();
    line(`All-time: ${attempts.length} questions, ${pct(attempts.filter((a) => a.isCorrect).length, attempts.length)} correct.`);
    return out.join("\n");
  }

  /* ---------- activity ---------- */

  const minutes = Math.round(window.reduce((s, a) => s + a.timeMs + a.reviewMs, 0) / 60000);
  const rightCount = window.filter((a) => a.isCorrect).length;
  const slow = window.filter((a) => a.timeMs > PACE_TARGET_SECONDS * 1000);

  line("ACTIVITY");
  line(
    `${dayKeys.length} of ${days} days practiced · ${minutes} min · ${window.length} questions · ${pct(
      rightCount,
      window.length,
    )} correct`,
  );
  const perDay = dayKeys.map((k) => {
    const list = window.filter((a) => dayKey(a.createdAt, tz) === k);
    const mins = Math.round(list.reduce((s, a) => s + a.timeMs + a.reviewMs, 0) / 60000);
    return `${shortDay(k).replace(/,.*/, "")} ${mins}m/${list.length}q`;
  });
  line(`Daily: ${perDay.join(" · ")}`);
  line(
    `Pace: ${slow.length} of ${window.length} questions took over ${PACE_TARGET_SECONDS}s` +
      (slow.length
        ? ` (slowest ${Math.round(Math.max(...slow.map((a) => a.timeMs)) / 1000)}s, ${
            SKILL_BY_ID[slow.reduce((a, b) => (a.timeMs > b.timeMs ? a : b)).skill]?.label ?? "?"
          })`
        : ""),
  );
  line();

  /* ---------- per skill ---------- */

  line("BY SKILL");
  line(`${pad("skill", 26)}${pad("focus", 11)}${pad("window", 16)}${pad("all-time", 14)}avg time`);
  for (const section of ["math", "rw"] as const) {
    line(`— ${SECTION_LABEL[section]} —`);
    const rows = SKILLS.filter((s) => s.section === section);
    for (const s of rows) {
      const mine = window.filter((a) => a.skill === s.id);
      const all = attempts.filter((a) => a.skill === s.id);
      const avg = mine.length
        ? `${Math.round(mine.reduce((x, a) => x + a.timeMs, 0) / mine.length / 1000)}s`
        : "–";
      const w = mine.length
        ? `${mine.length}q ${pct(mine.filter((a) => a.isCorrect).length, mine.length)}`
        : "none";
      const a = all.length
        ? `${all.length}q ${pct(all.filter((x) => x.isCorrect).length, all.length)}`
        : "none";
      line(
        `${pad(s.label, 26)}${pad(FOCUS_LABEL[levelOf(weights, s)], 11)}${pad(w, 16)}${pad(a, 14)}${avg}`,
      );
    }
  }
  line();

  /* ---------- misses ---------- */

  const misses = window.filter((a) => !a.isCorrect).slice(-MAX_MISSES).reverse();
  line(`MISSES (${window.length - rightCount} this window, showing ${misses.length}, newest first)`);
  line();
  misses.forEach((m, i) => {
    const label = SKILL_BY_ID[m.skill]?.label ?? m.skill;
    line(
      `${i + 1}. ${label} · ${shortDay(dayKey(m.createdAt, tz))} · ${Math.round(m.timeMs / 1000)}s`,
    );
    line(`   Q: ${clip(m.question, MAX_QUESTION_CHARS)}`);
    line(`   Chose ${m.chosen}: ${clip(m.chosenText, 90)}`);
    line(`   Answer ${m.correct}: ${clip(m.correctText, 90)}`);
    if (m.reasoning) line(`   Their reasoning: ${clip(m.reasoning, 300)}`);
    if (m.feedback) line(`   Coach said: ${clip(m.feedback, 300)}`);
    line();
  });

  /* ---------- what to send back ---------- */

  line("---");
  line(
    "Asking for: next week's focus level for each skill (off / maintenance / normal / heavy), " +
      "the one method fix to work on out loud, and whether the pace numbers warrant timed drilling yet.",
  );

  return out.join("\n");
}
