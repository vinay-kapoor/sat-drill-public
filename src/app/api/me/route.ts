import { getRole } from "@/lib/auth";

export async function GET() {
  return Response.json({ role: await getRole() });
}
