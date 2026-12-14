import fs from "node:fs";
import path from "node:path";
import { normalizeWeights, defaultWeights, type FocusWeights } from "./focus";

export type Choice = { id: string; text: string };

export type QuestionPayload = {
  passage?: string;
  question: string;
  choices: Choice[];
  correct: string;
  clue: string;
  explanations: Record<string, string>;
};

export type StoredQuestion = {
  id: string;
  createdAt: string;
  skill: string;
  payload: QuestionPayload;
};

export type Attempt = {
  id: number;
  createdAt: string;
  questionId: string;
  skill: string;
  section: string;
  chosen: string;
  correct: string;
  isCorrect: boolean;
  timeMs: number;
  reviewMs: number;
  reasoning: string;
  feedback: string;
  /** Snapshot of the question so the dashboard can show it without a join. */
  question: string;
  chosenText: string;
  correctText: string;
};

/** Parent-set drill focus. One row, rewritten whenever the weekly plan changes. */
export type Settings = {
  weights: FocusWeights;
  /** Free text the parent can leave for themselves: "week of Sep 21 - two-pass timing". */
  note: string;
  updatedAt: string | null;
};

export const DEFAULT_SETTINGS = (): Settings => ({
  weights: defaultWeights(),
  note: "",
  updatedAt: null,
});

export interface Store {
  saveQuestion(q: StoredQuestion): Promise<void>;
  getQuestion(id: string): Promise<StoredQuestion | null>;
  saveAttempt(a: Omit<Attempt, "id">): Promise<Attempt>;
  updateReview(id: number, reviewMs: number): Promise<void>;
  listAttempts(sinceIso?: string): Promise<Attempt[]>;
  getSettings(): Promise<Settings>;
  saveSettings(s: { weights: unknown; note?: string }): Promise<Settings>;
}

/* ---------- Postgres ---------- */

async function pgStore(): Promise<Store> {
  const postgres = (await import("postgres")).default;
  const sql = postgres(process.env.DATABASE_URL!, { ssl: "require", max: 1 });

  await sql`
    create table if not exists questions (
      id text primary key,
      created_at timestamptz not null,
      skill text not null,
      payload jsonb not null
    )`;
  await sql`
    create table if not exists attempts (
      id serial primary key,
      created_at timestamptz not null,
      question_id text not null,
      skill text not null,
      section text not null,
      chosen text not null,
      correct text not null,
      is_correct boolean not null,
      time_ms integer not null default 0,
      review_ms integer not null default 0,
      reasoning text not null default '',
      feedback text not null default '',
      question text not null default '',
      chosen_text text not null default '',
      correct_text text not null default ''
    )`;
  await sql`
    create table if not exists settings (
      key text primary key,
      value jsonb not null,
      updated_at timestamptz not null
    )`;

  const rowToAttempt = (r: Record<string, unknown>): Attempt => ({
    id: r.id as number,
    createdAt: new Date(r.created_at as string).toISOString(),
    questionId: r.question_id as string,
    skill: r.skill as string,
    section: r.section as string,
    chosen: r.chosen as string,
    correct: r.correct as string,
    isCorrect: r.is_correct as boolean,
    timeMs: r.time_ms as number,
    reviewMs: r.review_ms as number,
    reasoning: r.reasoning as string,
    feedback: r.feedback as string,
    question: r.question as string,
    chosenText: r.chosen_text as string,
    correctText: r.correct_text as string,
  });

  return {
    async saveQuestion(q) {
      await sql`insert into questions (id, created_at, skill, payload)
        values (${q.id}, ${q.createdAt}, ${q.skill}, ${sql.json(q.payload as never)})`;
    },
    async getQuestion(id) {
      const rows = await sql`select * from questions where id = ${id}`;
      if (!rows.length) return null;
      const r = rows[0];
      return {
        id: r.id,
        createdAt: new Date(r.created_at).toISOString(),
        skill: r.skill,
        payload: r.payload as QuestionPayload,
      };
    },
    async saveAttempt(a) {
      const rows = await sql`insert into attempts
        (created_at, question_id, skill, section, chosen, correct, is_correct, time_ms, review_ms, reasoning, feedback, question, chosen_text, correct_text)
        values (${a.createdAt}, ${a.questionId}, ${a.skill}, ${a.section}, ${a.chosen}, ${a.correct}, ${a.isCorrect}, ${a.timeMs}, ${a.reviewMs}, ${a.reasoning}, ${a.feedback}, ${a.question}, ${a.chosenText}, ${a.correctText})
        returning *`;
      return rowToAttempt(rows[0]);
    },
    async updateReview(id, reviewMs) {
      await sql`update attempts set review_ms = ${reviewMs} where id = ${id}`;
    },
    async listAttempts(sinceIso) {
      const rows = sinceIso
        ? await sql`select * from attempts where created_at >= ${sinceIso} order by created_at asc`
        : await sql`select * from attempts order by created_at asc`;
      return rows.map(rowToAttempt);
    },
    async getSettings() {
      const rows = await sql`select * from settings where key = 'focus'`;
      if (!rows.length) return DEFAULT_SETTINGS();
      const v = rows[0].value as { weights?: unknown; note?: string };
      return {
        weights: normalizeWeights(v.weights),
        note: v.note ?? "",
        updatedAt: new Date(rows[0].updated_at).toISOString(),
      };
    },
    async saveSettings(input) {
      const next: Settings = {
        weights: normalizeWeights(input.weights),
        note: (input.note ?? "").slice(0, 2000),
        updatedAt: new Date().toISOString(),
      };
      await sql`
        insert into settings (key, value, updated_at)
        values ('focus', ${sql.json({ weights: next.weights, note: next.note } as never)}, ${next.updatedAt})
        on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at`;
      return next;
    },
  };
}

/* ---------- Local JSON file (development only) ---------- */

type FileData = {
  questions: StoredQuestion[];
  attempts: Attempt[];
  settings?: { weights: unknown; note: string; updatedAt: string };
};

function fileStore(): Store {
  const file = path.join(process.cwd(), "data", "store.json");
  const read = (): FileData => {
    try {
      return JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
      return { questions: [], attempts: [] };
    }
  };
  const write = (d: FileData) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(d, null, 2));
  };
  return {
    async saveQuestion(q) {
      const d = read();
      d.questions.push(q);
      write(d);
    },
    async getQuestion(id) {
      return read().questions.find((q) => q.id === id) ?? null;
    },
    async saveAttempt(a) {
      const d = read();
      const id = (d.attempts.at(-1)?.id ?? 0) + 1;
      const full = { ...a, id };
      d.attempts.push(full);
      write(d);
      return full;
    },
    async updateReview(id, reviewMs) {
      const d = read();
      const a = d.attempts.find((x) => x.id === id);
      if (a) {
        a.reviewMs = reviewMs;
        write(d);
      }
    },
    async listAttempts(sinceIso) {
      const all = read().attempts;
      return sinceIso ? all.filter((a) => a.createdAt >= sinceIso) : all;
    },
    async getSettings() {
      const st = read().settings;
      if (!st) return DEFAULT_SETTINGS();
      return {
        weights: normalizeWeights(st.weights),
        note: st.note ?? "",
        updatedAt: st.updatedAt ?? null,
      };
    },
    async saveSettings(input) {
      const d = read();
      const next: Settings = {
        weights: normalizeWeights(input.weights),
        note: (input.note ?? "").slice(0, 2000),
        updatedAt: new Date().toISOString(),
      };
      d.settings = { weights: next.weights, note: next.note, updatedAt: next.updatedAt! };
      write(d);
      return next;
    },
  };
}

let cached: Promise<Store> | null = null;

export function getStore(): Promise<Store> {
  if (!cached) {
    cached = process.env.DATABASE_URL ? pgStore() : Promise.resolve(fileStore());
  }
  return cached;
}
