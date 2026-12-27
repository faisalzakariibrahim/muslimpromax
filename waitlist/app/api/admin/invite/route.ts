import { handleInvite } from "@/lib/invite";

export const maxDuration = 60;

export function POST(req: Request) {
  return handleInvite(req);
}
