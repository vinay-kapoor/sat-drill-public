import { AuthError, requireRole, unauthorized } from "@/lib/auth";
import { getStore } from "@/lib/store";

/** Student needs the weights too, so the picker can hide skills turned off. */
export async function GET() {
  try {
    await requireRole("student");
  } catch (e) {
    if (e instanceof AuthError) return unauthorized();
    throw e;
  }
  const store = await getStore();
  return Response.json(await store.getSettings());
}

export async function PUT(req: Request) {
  try {
    await requireRole("parent");
  } catch (e) {
    if (e instanceof AuthError) return unauthorized();
    throw e;
  }
  const body = (await req.json().catch(() => null)) as {
    weights?: unknown;
    note?: string;
  } | null;
  if (!body || typeof body.weights !== "object" || body.weights === null) {
    return Response.json({ error: "Missing weights" }, { status: 400 });
  }
  const store = await getStore();
  return Response.json(await store.saveSettings({ weights: body.weights, note: body.note }));
}
