import { AuthError, requireRole, unauthorized } from "@/lib/auth";
import { getStore } from "@/lib/store";
import { buildWeeklyReview } from "@/lib/export";

export async function GET(req: Request) {
  try {
    await requireRole("parent");
  } catch (e) {
    if (e instanceof AuthError) return unauthorized();
    throw e;
  }
  const url = new URL(req.url);
  const tz = url.searchParams.get("tz") || "America/New_York";
  const days = Math.min(90, Math.max(1, Number(url.searchParams.get("days")) || 7));

  const store = await getStore();
  const [attempts, settings] = await Promise.all([store.listAttempts(), store.getSettings()]);
  const text = buildWeeklyReview({
    attempts,
    weights: settings.weights,
    note: settings.note,
    tz,
    days,
  });

  if (url.searchParams.get("format") === "txt") {
    return new Response(text, {
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "content-disposition": `attachment; filename="sat-review-${new Date()
          .toISOString()
          .slice(0, 10)}.txt"`,
      },
    });
  }
  return Response.json({ text });
}
