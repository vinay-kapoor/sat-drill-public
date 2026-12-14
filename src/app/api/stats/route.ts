import { AuthError, requireRole, unauthorized } from "@/lib/auth";
import { getStore } from "@/lib/store";
import { computeStats } from "@/lib/stats";

export async function GET(req: Request) {
  let role;
  try {
    role = await requireRole("student");
  } catch (e) {
    if (e instanceof AuthError) return unauthorized();
    throw e;
  }
  const url = new URL(req.url);
  const tz = url.searchParams.get("tz") || "America/New_York";
  const store = await getStore();
  const attempts = await store.listAttempts();
  const stats = computeStats(attempts, tz);
  // Students see summary numbers only; parents get the full detail.
  if (role !== "parent") {
    return Response.json({ today: stats.today, streak: stats.streakDays, skills: stats.skills });
  }
  return Response.json(stats);
}
