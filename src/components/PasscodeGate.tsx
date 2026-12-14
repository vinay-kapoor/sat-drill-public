"use client";

import { useState } from "react";

export default function PasscodeGate({
  onSignedIn,
  title = "SAT drill",
}: {
  onSignedIn: (role: "student" | "parent") => void;
  title?: string;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(data.error ?? "Couldn't sign in");
      return;
    }
    onSignedIn(data.role);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 text-muted">Enter your passcode to start.</p>
      <div className="mt-6 flex gap-2">
        <input
          type="password"
          inputMode="text"
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && code && submit()}
          aria-label="Passcode"
          className="w-full rounded-md border border-line bg-white px-3 py-2 text-lg"
        />
        <button
          onClick={submit}
          disabled={busy || !code}
          className="rounded-md bg-accent px-4 py-2 font-medium text-white disabled:opacity-50"
        >
          Go
        </button>
      </div>
      {error && <p className="mt-3 text-sm text-bad">{error}</p>}
    </main>
  );
}
