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
  const { data, error } = await supabase
    .from("circles")
    .insert({ name, owner_id: uid })
    .select()
    .single();
  if (error) throw error;
  await supabase.from("circle_members").insert({ circle_id: data.id, user_id: uid, role: "owner" });
  return data as Circle;
}

/**
 * Join by invite code. Runs server-side (join_circle RPC) because non-members
 * can't read circles, so the client can't look the code up itself.
 */
export async function joinByCode(code: string): Promise<Circle> {
  const mine = await myCircles().catch(() => [] as Circle[]);
  const { data, error } = await supabase.rpc("join_circle", { code: code.trim() });
  if (error && error.code !== "P0002") throw new Error(error.message);
  if (error || !data) throw new Error("No circle uses that code. Check it with the person who invited you.");
  const circle = data as Circle;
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

/** Leaderboard = members joined to their profile score, ranked. */
export async function leaderboard(circleId: string): Promise<LeaderRow[]> {
  const { data, error } = await supabase
    .from("circle_members")
    .select("user_id, profiles(username, display_name, avatar_emoji, noor_score, current_streak)")
    .eq("circle_id", circleId);
  if (error) throw error;
  return (data ?? [])
    .map((r: any) => ({ user_id: r.user_id, ...r.profiles }))
    .sort((a: LeaderRow, b: LeaderRow) => b.noor_score - a.noor_score);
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
