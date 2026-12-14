"use client";

import { useCallback, useEffect, useState } from "react";
import PasscodeGate from "@/components/PasscodeGate";
import type { Stats, SkillStat } from "@/lib/stats";
import { SKILLS, SECTION_LABEL, type Section } from "@/lib/skills";
import {
  FOCUS_LEVELS,
  FOCUS_LABEL,
  FOCUS_BLURB,
  defaultWeight,
  type FocusLevel,
  type FocusWeights,
} from "@/lib/focus";

export default function ParentDashboard() {
  const [role, setRole] = useState<"student" | "parent" | null | "loading">("loading");
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [review, setReview] = useState<string | null>(null);
  const [settings, setSettings] = useState<{
    weights: FocusWeights;
    note: string;
    updatedAt: string | null;
  } | null>(null);

  const load = useCallback(async () => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    // Fetched together so "Copy" is a direct click, with nothing awaited in between
    // (Safari drops clipboard permission if you await inside the handler).
    const [statsRes, exportRes, settingsRes] = await Promise.all([
      fetch(`/api/stats?tz=${encodeURIComponent(tz)}`),
      fetch(`/api/export?days=7&tz=${encodeURIComponent(tz)}`),
      fetch("/api/settings"),
    ]);
    if (!statsRes.ok) {
      setError("Couldn't load progress");
      return;
    }
    setStats(await statsRes.json());
    if (exportRes.ok) setReview((await exportRes.json()).text);
    if (settingsRes.ok) setSettings(await settingsRes.json());
  }, []);

  useEffect(() => {
    fetch("/api/me")
      .then((r) => r.json())
      .then((d) => setRole(d.role));
  }, []);

  useEffect(() => {
    if (role === "parent") load();
  }, [role, load]);

  if (role === "loading") return null;
  if (role !== "parent") {
    return (
      <PasscodeGate
        title="Progress"
        onSignedIn={(r) => {
          if (r === "parent") setRole(r);
          else setError("That's the student passcode. Use the parent one here.");
        }}
      />
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-5 pb-24 pt-6">
      <header className="flex items-baseline justify-between">
        <h1 className="text-lg font-semibold tracking-tight">Progress</h1>
        <div className="flex gap-4 text-sm text-muted">
          <a href="/" className="underline">
            Open the drill
          </a>
          <button
            onClick={async () => {
              await fetch("/api/logout", { method: "POST" });
              setRole(null);
            }}
            className="underline"
          >
            Sign out
          </button>
        </div>
      </header>

      {error && <p className="mt-6 text-bad">{error}</p>}
      {!stats && !error && <p className="mt-16 text-center text-muted">Loading…</p>}

      {stats && (
        <>
          <Headline stats={stats} />
          <Fortnight days={stats.last14} />
          <WeeklyReview text={review} />
          <Focus settings={settings} onSaved={setSettings} />
          <Skills skills={stats.skills} />
          <Sessions sessions={stats.sessions} />
          <Misses misses={stats.recentMisses} />
        </>
      )}
    </main>
  );
}

/* ---------------- Headline numbers ---------------- */

function Headline({ stats }: { stats: Stats }) {
  const t = stats.today;
  const acc = t.questions ? Math.round((100 * t.correct) / t.questions) : null;
  const allAcc = stats.totals.questions
    ? Math.round((100 * stats.totals.correct) / stats.totals.questions)
    : null;
  return (
    <section className="mt-8 grid grid-cols-2 gap-6 sm:grid-cols-4">
      <Stat label="Today" value={t.questions ? `${t.minutes} min` : "Nothing yet"} sub={t.questions ? `${t.questions} questions · ${acc}% right` : ""} />
      <Stat label="Streak" value={`${stats.streakDays} day${stats.streakDays === 1 ? "" : "s"}`} sub={stats.streakDays ? "consecutive days with practice" : "no practice yesterday or today"} />
      <Stat label="All time" value={`${stats.totals.questions} questions`} sub={allAcc !== null ? `${allAcc}% right · ${Math.round(stats.totals.minutes)} min` : ""} />
      <Stat label="Days practiced" value={String(stats.totals.days)} sub="" />
    </section>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
      {sub && <p className="text-sm text-muted">{sub}</p>}
    </div>
  );
}

/* ---------------- 14-day activity ---------------- */

function Fortnight({ days }: { days: Stats["last14"] }) {
  const max = Math.max(1, ...days.map((d) => d.minutes));
  return (
    <section className="mt-12">
      <h2 className="font-medium">Last 14 days</h2>
      <p className="text-sm text-muted">Minutes of active practice per day. Hover for detail.</p>
      <div className="mt-4 flex h-32 items-end gap-1.5">
        {days.map((d) => {
          const h = d.minutes ? Math.max(6, (100 * d.minutes) / max) : 0;
          const acc = d.questions ? Math.round((100 * d.correct) / d.questions) : null;
          const label = new Date(d.day + "T12:00:00").toLocaleDateString(undefined, {
            weekday: "short",
            month: "short",
            day: "numeric",
          });
          return (
            <div key={d.day} className="flex h-full flex-1 flex-col justify-end">
              <div
                className={`w-full rounded-sm ${d.minutes ? "bg-accent" : "bg-line"}`}
                style={{ height: d.minutes ? `${h}%` : "3px" }}
                title={
                  d.questions
                    ? `${label}: ${d.minutes} min, ${d.questions} questions, ${acc}% right`
                    : `${label}: no practice`
                }
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted">
        <span>{fmtDay(days[0].day)}</span>
        <span>{fmtDay(days[days.length - 1].day)}</span>
      </div>
    </section>
  );
}

function fmtDay(day: string) {
  return new Date(day + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/* ---------------- Per-skill table ---------------- */

function Skills({ skills }: { skills: SkillStat[] }) {
  const sections: Section[] = ["math", "rw"];
  return (
    <section className="mt-12">
      <h2 className="font-medium">By skill</h2>
      <p className="text-sm text-muted">
        Recent is the last 10 attempts; the arrow compares that with the 10 before.
      </p>
      {sections.map((sec) => (
        <table key={sec} className="mt-5 w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-muted">
              <th className="py-2 font-medium">{SECTION_LABEL[sec]}</th>
              <th className="py-2 text-right font-medium">Attempts</th>
              <th className="py-2 text-right font-medium">Overall</th>
              <th className="py-2 text-right font-medium">Recent</th>
              <th className="py-2 text-right font-medium">Avg time</th>
            </tr>
          </thead>
          <tbody>
            {skills
              .filter((s) => s.section === sec)
              .map((s) => (
                <tr key={s.id} className="border-b border-line">
                  <td className="py-2">
                    {s.label}
                    <span className="ml-2 text-muted">P{s.priority}</span>
                  </td>
                  <td className="py-2 text-right tabular-nums">{s.attempts || "–"}</td>
                  <td className="py-2 text-right tabular-nums">{pct(s.accuracy)}</td>
                  <td className="py-2 text-right tabular-nums">
                    {pct(s.recentAccuracy)}
                    {s.trend === "up" && <span className="ml-1 text-ok">▲</span>}
                    {s.trend === "down" && <span className="ml-1 text-bad">▼</span>}
                    {s.trend === "flat" && <span className="ml-1 text-muted">–</span>}
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {s.avgSeconds !== null ? `${s.avgSeconds}s` : "–"}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      ))}
    </section>
  );
}

function pct(v: number | null) {
  return v === null ? "–" : `${Math.round(v * 100)}%`;
}

/* ---------------- Sessions ---------------- */

function Sessions({ sessions }: { sessions: Stats["sessions"] }) {
  if (!sessions.length) return null;
  return (
    <section className="mt-12">
      <h2 className="font-medium">Sessions</h2>
      <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
        {sessions.map((s) => (
          <li key={s.start} className="flex justify-between py-2">
            <span>
              {new Date(s.start).toLocaleString(undefined, {
                weekday: "short",
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
              })}
            </span>
            <span className="tabular-nums text-muted">
              {s.questions} questions · {s.minutes} min
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------------- Weekly review export ---------------- */

function WeeklyReview({ text }: { text: string | null }) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);

  const copy = () => {
    if (!text) return;
    navigator.clipboard.writeText(text).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      },
      () => setOpen(true),
    );
  };

  return (
    <section className="mt-12 rounded-lg bg-panel p-5">
      <h2 className="font-medium">Weekly review</h2>
      <p className="mt-1 text-sm text-muted">
        The last 7 days as plain text: activity, pace, per-skill accuracy, and every miss with the
        student&apos;s reasoning. Paste it into a Claude chat (or send it to a tutor) to set next
        week&apos;s focus.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          onClick={copy}
          disabled={!text}
          className="rounded-md bg-accent px-4 py-2 text-sm text-white disabled:opacity-50"
        >
          {copied ? "Copied" : "Copy weekly review"}
        </button>
        <a href="/api/export?days=7&format=txt" className="text-sm underline text-muted">
          Download
        </a>
        <button onClick={() => setOpen((o) => !o)} className="text-sm underline text-muted">
          {open ? "Hide" : "Show"} text
        </button>
      </div>
      {open && (
        <textarea
          readOnly
          value={text ?? ""}
          onFocus={(e) => e.currentTarget.select()}
          className="mt-4 h-64 w-full rounded-md border border-line bg-bg p-3 font-mono text-xs"
        />
      )}
    </section>
  );
}

/* ---------------- Focus weights ---------------- */

type Settings = { weights: FocusWeights; note: string; updatedAt: string | null };

function Focus({
  settings,
  onSaved,
}: {
  settings: Settings | null;
  onSaved: (s: Settings) => void;
}) {
  const [draft, setDraft] = useState<FocusWeights | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (settings) {
      setDraft(settings.weights);
      setNote(settings.note);
    }
  }, [settings]);

  if (!settings || !draft) return null;

  const dirty =
    note !== settings.note ||
    SKILLS.some((s) => draft[s.id] !== settings.weights[s.id]);

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ weights: draft, note }),
    });
    setSaving(false);
    if (!res.ok) {
      setSaveError("Couldn't save");
      return;
    }
    onSaved(await res.json());
  };

  const sections: Section[] = ["math", "rw"];

  return (
    <section className="mt-12">
      <h2 className="font-medium">Focus for this week</h2>
      <p className="text-sm text-muted">
        How often each skill comes up in the drill. Heavy is {FOCUS_BLURB.heavy}; maintenance is{" "}
        {FOCUS_BLURB.maintenance}; off {FOCUS_BLURB.off}. Within a level, whatever the student is
        currently getting wrong comes up more.
        {settings.updatedAt &&
          ` Last changed ${new Date(settings.updatedAt).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
          })}.`}
      </p>

      {sections.map((sec) => (
        <div key={sec} className="mt-5">
          <p className="text-sm text-muted">{SECTION_LABEL[sec]}</p>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {SKILLS.filter((s) => s.section === sec).map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <span className="text-sm">{s.label}</span>
                <div className="flex rounded-md border border-line">
                  {FOCUS_LEVELS.map((lvl) => {
                    const on = draft[s.id] === lvl;
                    return (
                      <button
                        key={lvl}
                        onClick={() => setDraft({ ...draft, [s.id]: lvl })}
                        aria-pressed={on}
                        title={FOCUS_BLURB[lvl]}
                        className={`px-2.5 py-1 text-xs first:rounded-l-md last:rounded-r-md ${
                          on ? "bg-accent text-white" : "text-muted hover:bg-panel"
                        }`}
                      >
                        {FOCUS_LABEL[lvl]}
                      </button>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}

      <label className="mt-5 block text-sm text-muted">
        Note to self (shows up in next week&apos;s export)
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. week of Sep 21 — two-pass timing, no calculator on intercepts"
          className="mt-1 w-full rounded-md border border-line bg-bg px-3 py-2 text-sm text-ink"
        />
      </label>

      <div className="mt-4 flex items-center gap-4">
        <button
          onClick={save}
          disabled={!dirty || saving}
          className="rounded-md bg-accent px-4 py-2 text-sm text-white disabled:opacity-40"
        >
          {saving ? "Saving…" : dirty ? "Save focus" : "Saved"}
        </button>
        <button
          onClick={() => {
            setDraft(Object.fromEntries(SKILLS.map((s) => [s.id, defaultWeight(s)])));
          }}
          className="text-sm underline text-muted"
        >
          Reset to defaults
        </button>
        {saveError && <span className="text-sm text-bad">{saveError}</span>}
      </div>
    </section>
  );
}

/* ---------------- Recent misses ---------------- */

function Misses({ misses }: { misses: Stats["recentMisses"] }) {
  return (
    <section className="mt-12">
      <h2 className="font-medium">Recent misses</h2>
      <p className="text-sm text-muted">
        What the student chose, what was right, and the reasoning they wrote before seeing the answer.
      </p>
      {!misses.length && <p className="mt-4 text-muted">None yet.</p>}
      <ul className="mt-4 space-y-6">
        {misses.map((m) => (
          <li key={m.id} className="border-t border-line pt-4">
            <p className="text-sm text-muted">
              {m.skill} ·{" "}
              {new Date(m.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })} ·{" "}
              {Math.round(m.timeMs / 1000)}s
            </p>
            <p className="mt-1">{m.question}</p>
            <p className="mt-2 text-sm">
              <span className="text-bad">Chose {m.chosen}:</span> {m.chosenText}
            </p>
            <p className="text-sm">
              <span className="text-ok">Answer {m.correct}:</span> {m.correctText}
            </p>
            {m.reasoning && (
              <p className="mt-2 text-sm">
                <span className="text-muted">Their reasoning: </span>
                <span className="italic">{m.reasoning}</span>
              </p>
            )}
            {m.feedback && (
              <p className="mt-1 text-sm">
                <span className="text-muted">Coach: </span>
                {m.feedback}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
