import { AuthError, requireRole, unauthorized } from "@/lib/auth";
import { getStore } from "@/lib/store";

/** Records how long the student spent reading the explanation. */
export async function POST(req: Request) {
  try {
    await requireRole("student");
  } catch (e) {
    if (e instanceof AuthError) return unauthorized();
    throw e;
  }
  const body = (await req.json().catch(() => ({}))) as { attemptId?: number; reviewMs?: number };
  if (!body.attemptId) return Response.json({ ok: false }, { status: 400 });
  const store = await getStore();
  await store.updateReview(body.attemptId, Math.max(0, Math.min(body.reviewMs ?? 0, 30 * 60_000)));
  return Response.json({ ok: true });
}
