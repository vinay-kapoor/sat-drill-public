import { SKILLS, SKILL_BY_ID } from "./skills";
import type { Attempt } from "./store";

export type DayStat = {
  day: string; // YYYY-MM-DD in the requested timezone
  questions: number;
  correct: number;
  minutes: number; // active time: answering + reading explanations
};

export type SkillStat = {
  id: string;
  label: string;
  section: string;
  priority: number;
  attempts: number;
  correct: number;
  accuracy: number | null;
  recentAccuracy: number | null; // last 10
  avgSeconds: number | null;
  trend: "up" | "down" | "flat" | null; // last 10 vs previous 10
};

export type Stats = {
  today: DayStat;
  streakDays: number;
  totals: { questions: number; correct: number; minutes: number; days: number };
  last14: DayStat[];
  skills: SkillStat[];
  recentMisses: Attempt[];
  sessions: { start: string; end: string; questions: number; minutes: number }[];
};

function dayKey(iso: string, tz: string) {
  // en-CA gives YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

const minutesOf = (list: Attempt[]) =>
  Math.round(list.reduce((s, a) => s + a.timeMs + a.reviewMs, 0) / 6000) / 10;

export function computeStats(attempts: Attempt[], tz: string): Stats {
  const byDay = new Map<string, Attempt[]>();
  for (const a of attempts) {
    const k = dayKey(a.createdAt, tz);
    byDay.set(k, [...(byDay.get(k) ?? []), a]);
  }
  const dayStat = (day: string): DayStat => {
    const list = byDay.get(day) ?? [];
    return {
      day,
      questions: list.length,
      correct: list.filter((a) => a.isCorrect).length,
      minutes: minutesOf(list),
    };
  };

  const todayKey = dayKey(new Date().toISOString(), tz);
  const last14: DayStat[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    last14.push(dayStat(dayKey(d.toISOString(), tz)));
  }

  // Streak: consecutive days ending today (or yesterday, if today hasn't started).
  let streak = 0;
  const cursor = new Date();
  if ((byDay.get(todayKey)?.length ?? 0) === 0) cursor.setUTCDate(cursor.getUTCDate() - 1);
  while ((byDay.get(dayKey(cursor.toISOString(), tz))?.length ?? 0) > 0) {
    streak++;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  const skills = SKILLS.map<SkillStat>((s) => {
    const mine = attempts.filter((a) => a.skill === s.id);
    const last10 = mine.slice(-10);
    const prev10 = mine.slice(-20, -10);
    const acc = (l: Attempt[]) => (l.length ? l.filter((a) => a.isCorrect).length / l.length : null);
    const recent = acc(last10);
    const prev = acc(prev10);
    let trend: SkillStat["trend"] = null;
    if (recent !== null && prev !== null) {
      trend = recent - prev > 0.1 ? "up" : prev - recent > 0.1 ? "down" : "flat";
    }
    return {
      id: s.id,
      label: s.label,
      section: s.section,
      priority: s.priority,
      attempts: mine.length,
      correct: mine.filter((a) => a.isCorrect).length,
      accuracy: acc(mine),
      recentAccuracy: recent,
      avgSeconds: mine.length
        ? Math.round(mine.reduce((x, a) => x + a.timeMs, 0) / mine.length / 1000)
        : null,
      trend,
    };
  });

  // Sessions: split on gaps longer than 20 minutes.
  const sessions: Stats["sessions"] = [];
  let cur: Attempt[] = [];
  const flush = () => {
    if (!cur.length) return;
    sessions.push({
      start: cur[0].createdAt,
      end: cur[cur.length - 1].createdAt,
      questions: cur.length,
      minutes: minutesOf(cur),
    });
    cur = [];
  };
  for (const a of attempts) {
    const prev = cur[cur.length - 1];
    if (prev && new Date(a.createdAt).getTime() - new Date(prev.createdAt).getTime() > 20 * 60_000) flush();
    cur.push(a);
  }
  flush();

  return {
    today: dayStat(todayKey),
    streakDays: streak,
    totals: {
      questions: attempts.length,
      correct: attempts.filter((a) => a.isCorrect).length,
      minutes: minutesOf(attempts),
      days: byDay.size,
    },
    last14,
    skills,
    recentMisses: attempts
      .filter((a) => !a.isCorrect)
      .slice(-15)
      .reverse()
      .map((a) => ({ ...a, skill: SKILL_BY_ID[a.skill]?.label ?? a.skill })),
    sessions: sessions.slice(-20).reverse(),
  };
}
