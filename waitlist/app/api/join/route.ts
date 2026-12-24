import { after } from "next/server";
import { handleJoin } from "@/lib/join";

// Node runtime: the handler uses node:crypto to hash IP addresses.
export const runtime = "nodejs";

export async function POST(req: Request) {
  // `after` runs the confirmation email once the response has gone out
  // (on Vercel it keeps the function alive until the email is sent).
  return handleJoin(req, (task) => after(task));
}
