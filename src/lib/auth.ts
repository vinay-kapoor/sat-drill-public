import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export type Role = "student" | "parent";

const COOKIE = "satdrill";

function secret() {
  // Any long random string. Falls back to the passcodes so the app still works if unset.
  return (
    process.env.SESSION_SECRET ||
    `${process.env.STUDENT_PASSCODE}|${process.env.PARENT_PASSCODE}|fallback`
  );
}

function sign(value: string) {
  return createHmac("sha256", secret()).update(value).digest("hex");
}

export function checkPasscode(code: string): Role | null {
  const student = process.env.STUDENT_PASSCODE;
  const parent = process.env.PARENT_PASSCODE;
  if (parent && safeEq(code, parent)) return "parent";
  if (student && safeEq(code, student)) return "student";
  return null;
}

function safeEq(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export async function setSession(role: Role) {
  const value = `${role}.${sign(role)}`;
  (await cookies()).set(COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 90,
  });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

export async function getRole(): Promise<Role | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [role, sig] = raw.split(".");
  if ((role !== "student" && role !== "parent") || !sig) return null;
  return safeEq(sig, sign(role)) ? role : null;
}

/** Parent can do everything the student can. */
export async function requireRole(min: Role): Promise<Role> {
  const role = await getRole();
  if (!role) throw new AuthError();
  if (min === "parent" && role !== "parent") throw new AuthError();
  return role;
}

export class AuthError extends Error {
  constructor() {
    super("unauthorized");
  }
}

export function unauthorized() {
  return Response.json({ error: "Sign in first" }, { status: 401 });
}
