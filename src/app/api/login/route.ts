import { checkPasscode, setSession } from "@/lib/auth";

export async function POST(req: Request) {
  const { code } = (await req.json().catch(() => ({}))) as { code?: string };
  if (!code) return Response.json({ error: "Enter the passcode" }, { status: 400 });
  const role = checkPasscode(code.trim());
  if (!role) return Response.json({ error: "That passcode isn't right" }, { status: 401 });
  await setSession(role);
  return Response.json({ role });
}
