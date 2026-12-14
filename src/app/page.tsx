"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import PasscodeGate from "@/components/PasscodeGate";
import { SKILLS, SECTION_LABEL, type Section } from "@/lib/skills";
import { FOCUS_LABEL, defaultWeight, type FocusWeights } from "@/lib/focus";

type Choice = { id: string; text: string };
type Question = {
  id: string;
  skill: { id: string; label: string; section: Section };
  passage: string | null;
  question: string;
  choices: Choice[];
};
type Result = {
  attemptId: number;
  isCorrect: boolean;
  correct: string;
  clue: string;
  explanations: Record<string, string>;
  feedback: string;
};
type Summary = { today: { questions: number; correct: number; minutes: number }; streak: number };

const SESSION_LENGTH = 10;

export default function StudentApp() {
  const [role, setRole] = useState<"student" | "parent" | null | "loading">("loading");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [mode, setMode] = useState<"pick" | "drill" | "done">("pick");
  const [skillChoice, setSkillChoice] = useState<string | undefined>(undefined);

  const refreshSummary = useCallback(async () => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const res = await fetch(`/api/stats?tz=${encodeURIComponent(tz)}`);
    if (res.ok) setSummary(await res.json());
  }, []);

  useEffect(() => {
    fetch("/api/me")
      .then((r) => r.json())
      .then((d) => setRole(d.role));
  }, []);

  useEffect(() => {
    if (role === "student" || role === "parent") refreshSummary();
  }, [role, refreshSummary]);

  if (role === "loading") return null;
  if (!role) return <PasscodeGate onSignedIn={setRole} />;

  return (
    <main className="mx-auto max-w-2xl px-5 pb-24 pt-6">
      <header className="flex items-baseline justify-between">
        <h1 className="text-lg font-semibold tracking-tight">SAT drill</h1>
        {summary && (
          <p className="text-sm text-muted">
            Today {summary.today.questions} questions
            {summary.today.questions > 0 && ` · ${summary.today.correct} right`}
            {summary.streak > 1 && ` · ${summary.streak}-day streak`}
          </p>
        )}
      </header>

      {mode === "pick" && (
        <SkillPicker
          onStart={(skill) => {
            setSkillChoice(skill);
            setMode("drill");
          }}
        />
      )}

      {mode === "drill" && (
        <Drill
          skill={skillChoice}
          onFinish={() => {
            refreshSummary();
            setMode("done");
          }}
          onQuit={() => {
            refreshSummary();
            setMode("pick");
          }}
        />
      )}

      {mode === "done" && (
        <SessionDone
          summary={summary}
          onAgain={() => setMode("drill")}
          onPick={() => setMode("pick")}
        />
      )}
    </main>
  );
}

/* ---------------- Skill picker ---------------- */

function SkillPicker({ onStart }: { onStart: (skill?: string) => void }) {
  const sections: Section[] = ["math", "rw"];
  const [weights, setWeights] = useState<FocusWeights | null>(null);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setWeights(d.weights))
      .catch(() => {});
  }, []);

  const levelOfId = (id: string) => {
    const skill = SKILLS.find((s) => s.id === id)!;
    return weights?.[id] ?? defaultWeight(skill);
  };

  return (
    <section className="mt-10">
      <button
        onClick={() => onStart(undefined)}
        className="w-full rounded-lg bg-accent px-5 py-4 text-left text-white"
      >
        <span className="block text-lg font-medium">Start a session</span>
        <span className="block text-sm opacity-80">
          {SESSION_LENGTH} questions, picked from what needs the most work
        </span>
      </button>

      <p className="mt-10 text-sm text-muted">Or drill one skill</p>
      {sections.map((sec) => (
        <div key={sec} className="mt-5">
          <h2 className="font-medium">{SECTION_LABEL[sec]}</h2>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {SKILLS.filter((s) => s.section === sec)
              .filter((s) => levelOfId(s.id) !== "off")
              .map((s) => (
                <li key={s.id}>
                  <button
                    onClick={() => onStart(s.id)}
                    className="flex w-full items-baseline justify-between gap-4 py-3 text-left hover:bg-panel"
                  >
                    <span>
                      <span className="block">{s.label}</span>
                      <span className="block text-sm text-muted">{s.blurb}</span>
                    </span>
                    <span className="shrink-0 text-sm text-muted">
                      {FOCUS_LABEL[levelOfId(s.id)]}
                    </span>
                  </button>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/* ---------------- Drill ---------------- */

function Drill({
  skill,
  onFinish,
  onQuit,
}: {
  skill?: string;
  onFinish: () => void;
  onQuit: () => void;
}) {
  const [q, setQ] = useState<Question | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [reasoning, setReasoning] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [count, setCount] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const shownAt = useRef(0);
  const revealedAt = useRef(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setQ(null);
    setChosen(null);
    setReasoning("");
    setResult(null);
    const res = await fetch("/api/question", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ skill }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(data.error ?? "Something went wrong");
      return;
    }
    setQ(data);
    shownAt.current = Date.now();
    setElapsed(0);
  }, [skill]);

  useEffect(() => {
    load();
  }, [load]);

  // Visible timer while answering.
  useEffect(() => {
    if (!q || result) return;
    const t = setInterval(() => setElapsed(Date.now() - shownAt.current), 1000);
    return () => clearInterval(t);
  }, [q, result]);

  async function submit() {
    if (!q || !chosen) return;
    setSubmitting(true);
    const timeMs = Date.now() - shownAt.current;
    const res = await fetch("/api/answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId: q.id, chosen, reasoning, timeMs }),
    });
    const data = await res.json();
    setSubmitting(false);
    if (!res.ok) {
      setError(data.error ?? "Couldn't check that answer");
      return;
    }
    setResult(data);
    revealedAt.current = Date.now();
    setCount((c) => c + 1);
  }

  async function next() {
    if (result) {
      fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId: result.attemptId, reviewMs: Date.now() - revealedAt.current }),
      });
    }
    if (count >= SESSION_LENGTH) onFinish();
    else load();
  }

  const mm = Math.floor(elapsed / 60000);
  const ss = Math.floor((elapsed % 60000) / 1000)
    .toString()
    .padStart(2, "0");

  return (
    <section className="mt-8">
      <div className="flex items-baseline justify-between text-sm text-muted">
        <span>
          {q ? q.skill.label : "\u00a0"}
          {count > 0 && ` · ${count} of ${SESSION_LENGTH}`}
        </span>
        <span className="tabular-nums">{q && !result ? `${mm}:${ss}` : ""}</span>
      </div>

      {loading && <p className="mt-16 text-center text-muted">Writing a question…</p>}

      {error && (
        <div className="mt-8 rounded-md bg-bad-tint p-4">
          <p className="text-bad">{error}</p>
          <button onClick={load} className="mt-3 text-sm underline">
            Try again
          </button>
        </div>
      )}

      {q && (
        <>
          {q.passage && (
            <p className="passage mt-5 whitespace-pre-wrap">{q.passage}</p>
          )}
          <p className={`mt-5 font-medium ${q.skill.section === "math" ? "mathtext" : ""}`}>
            {q.question}
          </p>

          <ul className="mt-4 space-y-2">
            {q.choices.map((c) => {
              const isChosen = chosen === c.id;
              const isCorrect = result?.correct === c.id;
              let cls = "border-line bg-white";
              if (result) {
                if (isCorrect) cls = "border-ok bg-ok-tint";
                else if (isChosen) cls = "border-bad bg-bad-tint";
              } else if (isChosen) cls = "border-accent bg-white";
              return (
                <li key={c.id}>
                  <button
                    disabled={!!result}
                    onClick={() => setChosen(c.id)}
                    aria-pressed={isChosen}
                    className={`flex w-full gap-3 rounded-md border px-3 py-3 text-left ${cls} ${
                      q.skill.section === "math" ? "mathtext" : ""
                    }`}
                  >
                    <span className="w-5 shrink-0 font-medium">{c.id}</span>
                    <span>{c.text}</span>
                  </button>
                  {result && result.explanations[c.id] && (
                    <p
                      className={`ml-8 mt-1 pr-2 text-sm ${
                        isCorrect ? "text-ok" : isChosen ? "text-bad" : "text-muted"
                      }`}
                    >
                      {result.explanations[c.id]}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>

          {!result && chosen && (
            <div className="mt-6">
              <label htmlFor="why" className="block font-medium">
                Why {chosen}? One line.
              </label>
              <p className="text-sm text-muted">
                What in the question forces this answer? You can&apos;t check until you write it.
              </p>
              <textarea
                id="why"
                autoFocus
                rows={2}
                value={reasoning}
                onChange={(e) => setReasoning(e.target.value)}
                className="mt-2 w-full rounded-md border border-line bg-white px-3 py-2"
              />
              <div className="mt-3 flex items-center gap-4">
                <button
                  onClick={submit}
                  disabled={submitting || reasoning.trim().length < 8}
                  className="rounded-md bg-accent px-5 py-2 font-medium text-white disabled:opacity-40"
                >
                  {submitting ? "Checking…" : "Check"}
                </button>
                <button onClick={onQuit} className="text-sm text-muted underline">
                  Stop for now
                </button>
              </div>
            </div>
          )}

          {result && (
            <div className="mt-6">
              <p className={`text-lg font-medium ${result.isCorrect ? "text-ok" : "text-bad"}`}>
                {result.isCorrect ? "Right." : `Not this one. The answer is ${result.correct}.`}
              </p>
              {result.clue && (
                <p className="mt-2">
                  <span className="text-muted">The clue: </span>
                  {result.clue}
                </p>
              )}
              {result.feedback && (
                <div className="mt-4 rounded-md bg-panel p-4">
                  <p className="text-sm text-muted">About your reasoning</p>
                  <p className="mt-1 whitespace-pre-wrap">{result.feedback}</p>
                </div>
              )}
              <div className="mt-6 flex items-center gap-4">
                <button
                  onClick={next}
                  className="rounded-md bg-accent px-5 py-2 font-medium text-white"
                >
                  {count >= SESSION_LENGTH ? "Finish session" : "Next question"}
                </button>
                <button onClick={onQuit} className="text-sm text-muted underline">
                  Stop for now
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/* ---------------- Session summary ---------------- */

function SessionDone({
  summary,
  onAgain,
  onPick,
}: {
  summary: Summary | null;
  onAgain: () => void;
  onPick: () => void;
}) {
  return (
    <section className="mt-16 text-center">
      <p className="text-2xl font-semibold">Session done</p>
      {summary && (
        <p className="mt-2 text-muted">
          {summary.today.correct} of {summary.today.questions} right today
          {summary.today.minutes > 0 && ` in ${summary.today.minutes} min`}
        </p>
      )}
      <div className="mt-8 flex justify-center gap-3">
        <button onClick={onAgain} className="rounded-md bg-accent px-5 py-2 font-medium text-white">
          Another session
        </button>
        <button onClick={onPick} className="rounded-md border border-line px-5 py-2">
          Pick a skill
        </button>
      </div>
    </section>
  );
}
