import { supabase } from "../../lib/supabase";

/** Leaving a circle, and reporting or hiding someone in it. */

export type ReportReason = "name" | "harassment" | "impersonation" | "other";
export const REPORT_REASONS: { id: ReportReason; label: string }[] = [
  { id: "name", label: "Offensive name" },
  { id: "harassment", label: "Bullying or harassment" },
  { id: "impersonation", label: "Pretending to be someone else" },
  { id: "other", label: "Something else" },
];

/** The server passes an owner's circle to the longest-standing member, or closes an empty one. */
export async function leaveCircle(circleId: string) {
  const { error } = await supabase.rpc("leave_circle", { circle: circleId });
  if (error) throw new Error("Couldn't leave, so you're still in this circle. Try again.");
}

export async function reportMember(circleId: string, userId: string, reason: ReportReason, note: string) {
  const { error } = await supabase.rpc("report_member", { circle: circleId, member: userId, reason, note: note.trim() });
  if (error?.code === "53400") throw new Error("That's the most reports we take in a day. Try again tomorrow.");
  if (error) throw new Error("Couldn't send the report. Try again.");
}

/** Ids of people I've hidden. If the list can't be read, nobody is hidden. */
export async function myHidden(): Promise<string[]> {
  const { data, error } = await supabase.from("member_blocks").select("blocked_id");
  if (error) return [];
  return (data ?? []).map((r) => r.blocked_id as string);
}

export async function hideMember(userId: string) {
  const { error } = await supabase.from("member_blocks").insert({ blocked_id: userId });
  if (error && error.code !== "23505") throw new Error("Couldn't hide them. Try again.");
}

export async function unhideMember(userId: string) {
  const { error } = await supabase.from("member_blocks").delete().eq("blocked_id", userId);
  if (error) throw new Error("Couldn't show them again. Try again.");
}

export function leaveNote({ mine, others }: { mine: boolean; others: number }): string {
  if (others === 0) return "You're the only one here, so the circle will be deleted.";
  if (mine) return "Your posts here will be removed. The circle passes to whoever has been in it longest.";
  return "Your posts here will be removed. You can join again with the invite code.";
}
