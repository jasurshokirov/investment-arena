import { json } from "@/lib/http";

export async function POST() {
  return json({ error: "Invite links are no longer used. Sign in with Google to request access." }, 410);
}

export async function GET() {
  return json({ error: "Invite links are no longer used. Sign in with Google to request access." }, 410);
}
