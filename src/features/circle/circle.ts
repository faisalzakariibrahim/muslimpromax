import { supabase } from "../../lib/supabase";

/** Prayer Circle API — the social accountability layer. */

export type Circle = { id: string; name: string; invite_code: string; owner_id: string };
export type FeedItem = {
  id: string;
  user_id: string;
  kind: string;
  payload: Record<string, unknown>;
  created_at: string;
  profiles?: { username: string; display_name: string | null; avatar_emoji: string };
};
export type LeaderRow = {
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_emoji: string;
  noor_score: number;
  current_streak: number;
};

export async function createCircle(name: string): Promise<Circle> {
  const { data: u } = await supabase.auth.getUser();
  const uid = u.user!.id;
  // The server makes the invite code and trims the name (1-60 characters).
  const { data, error } = await supabase
    .from("circles")
    .insert({ name: name.trim(), owner_id: uid })
    .select()
    .single();
  if (error) throw new Error(circleErrorMessage(error) ?? error.message);
  const { error: memberError } = await supabase
    .from("circle_members")
    .insert({ circle_id: data.id, user_id: uid, role: "owner" });
  if (memberError) throw new Error(circleErrorMessage(memberError) ?? memberError.message);
  return data as Circle;
}

/** Plain words for the server's circle limits. Null when it's something else. */
export function circleErrorMessage(error: { code?: string; message?: string } | null | undefined): string | null {
  const m = error?.message ?? "";
  if (/too_many_attempts/.test(m)) return "Too many codes that didn't match. Wait an hour, then try again.";
  if (/circle_full/.test(m)) return "That circle is full (50 people).";
  if (/too_many_circles/.test(m)) return "You're in as many circles as the app allows. Leave one to join or start another.";
  return null;
}

/**
 * Join by invite code. Runs server-side (join_circle RPC) because non-members
 * can't read circles, so the client can't look the code up itself. The server
 * returns no rows for an unknown code and locks joining for an hour after 10
 * codes that didn't match.
 */
export async function joinByCode(code: string): Promise<Circle> {
  const mine = await myCircles().catch(() => [] as Circle[]);
  const { data, error } = await supabase.rpc("join_circle", { code: code.trim() });
  if (error) {
    const friendly = circleErrorMessage(error);
    if (friendly) throw new Error(friendly);
    if (error.code !== "P0002") throw new Error(error.message);
  }
  // Older servers returned the circle itself; newer ones a list of 0 or 1.
  const circle = (Array.isArray(data) ? data[0] : data) as Circle | undefined;
  if (error || !circle?.id) throw new Error("No circle uses that code. Check it with the person who invited you.");
  // Joining again is harmless, but it shouldn't be announced twice.
  if (!mine.some((c) => c.id === circle.id)) await postToFeed(circle.id, "join", {});
  return circle;
}

export async function myCircles(): Promise<Circle[]> {
  // Filter to my own memberships: RLS also lets me read my circle-mates'
  // rows, which would list each circle once per member.
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return [];
  const { data, error } = await supabase
    .from("circle_members")
    .select("circles(*)")
    .eq("user_id", u.user.id)
    .order("joined_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r: any) => r.circles) as Circle[];
}

export async function getFeed(circleId: string, limit = 50): Promise<FeedItem[]> {
  const { data, error } = await supabase
    .from("circle_feed")
    .select("*, profiles(username, display_name, avatar_emoji)")
    .eq("circle_id", circleId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as FeedItem[];
}

export async function postToFeed(
  circleId: string,
  kind: string,
  payload: Record<string, unknown>
) {
  const { data: u } = await supabase.auth.getUser();
  await supabase
    .from("circle_feed")
    .insert({ circle_id: circleId, user_id: u.user!.id, kind, payload });
}

/**
 * Leaderboard from the server (circle_leaderboard RPC): Noor and streak are
 * worked out from each member's prayer log there, so nobody can post their
 * own numbers. Members only.
 */
export async function leaderboard(circleId: string): Promise<LeaderRow[]> {
  const { data, error } = await supabase.rpc("circle_leaderboard", { circle: circleId });
  if (error) throw error;
  return ((data ?? []) as LeaderRow[]).slice().sort((a, b) => b.noor_score - a.noor_score);
}

/** Gentle nudge to a circle-mate ("your circle is waiting for Fajr"). */
export async function nudge(circleId: string, toUsername: string) {
  await postToFeed(circleId, "nudge", { to: toUsername });
}

/** Live feed subscription for a circle. */
export function subscribeFeed(circleId: string, onInsert: (item: FeedItem) => void) {
  return supabase
    .channel(`circle:${circleId}`)
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "circle_feed", filter: `circle_id=eq.${circleId}` },
      (payload) => onInsert(payload.new as FeedItem)
    )
    .subscribe();
}

// ---------------------------------------------------------------------------
// Reactions ("Ameen" / "MashaAllah") — one per member per post.
// ---------------------------------------------------------------------------

export type ReactionKind = "ameen" | "masha";
export type ReactionRow = { feed_id: string; user_id: string; kind: ReactionKind };
export type ReactionTally = Record<string, { count: number; mine: boolean }>;

/** Count reactions per post and mark the ones that are mine. */
export function tallyReactions(rows: ReactionRow[], me: string | null): ReactionTally {
  const out: ReactionTally = {};
  for (const r of rows) {
    const t = (out[r.feed_id] ??= { count: 0, mine: false });
    t.count += 1;
    if (r.user_id === me) t.mine = true;
  }
  return out;
}

export async function getReactions(circleId: string, feedIds: string[]): Promise<ReactionRow[]> {
  if (!feedIds.length) return [];
  const { data, error } = await supabase
    .from("circle_reactions")
    .select("feed_id, user_id, kind")
    .eq("circle_id", circleId)
    .in("feed_id", feedIds);
  if (error) throw error;
  return (data ?? []) as ReactionRow[];
}

export async function addReaction(circleId: string, feedId: string, kind: ReactionKind) {
  const { error } = await supabase.from("circle_reactions").insert({ circle_id: circleId, feed_id: feedId, kind });
  // Already reacted (e.g. a double tap raced) is fine.
  if (error && error.code !== "23505") throw error;
}

export async function removeReaction(feedId: string) {
  const { data: u } = await supabase.auth.getUser();
  const { error } = await supabase.from("circle_reactions").delete().eq("feed_id", feedId).eq("user_id", u.user!.id);
  if (error) throw error;
}

/**
 * Live reaction inserts for a circle. Removals aren't streamed (Postgres
 * changes can't filter deletes by circle without leaking ids to non-members),
 * so counts reconcile on the next refresh.
 */
export function subscribeReactions(circleId: string, onInsert: (row: ReactionRow) => void) {
  return supabase
    .channel(`circle-reactions:${circleId}`)
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "circle_reactions", filter: `circle_id=eq.${circleId}` },
      (payload) => onInsert(payload.new as ReactionRow)
    )
    .subscribe();
}
