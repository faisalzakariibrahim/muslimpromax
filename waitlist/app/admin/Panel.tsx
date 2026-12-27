"use client";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { supabase } from "./client";

type Row = Record<string, any>;
type Say = (message: string) => void;
type Ctx = { reload: () => void; say: Say };
type Column = { label: string; cell: (r: Row, ctx: Ctx) => ReactNode };
type Tab = { id: string; label: string; fn: string; key: string; columns: Column[] };

const PAGE = 50;

const when = (v: unknown) =>
  v ? new Date(String(v)).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "·";
const day = (v: unknown) => (v ? new Date(String(v)).toLocaleDateString(undefined, { dateStyle: "medium" }) : "·");
const col = (label: string, field: string, format: (v: any) => ReactNode = (v) => v ?? "·"): Column => ({
  label,
  cell: (r) => format(r[field]),
});
const time = (label: string, field: string) => col(label, field, when);

/** Runs an action, says what happened, and refreshes the table. */
async function act({ reload, say }: Ctx, confirmText: string | null, fn: string, args: Row, done: string) {
  if (confirmText && !window.confirm(confirmText)) return;
  const { error } = await supabase().rpc(fn, args);
  say(error ? `Didn't work: ${error.message}` : done);
  reload();
}

function banButton(ctx: Ctx, id: string, name: string, banned: boolean) {
  if (banned) {
    return (
      <button className="adm-small" onClick={() => act(ctx, `Unban ${name}?`, "admin_unban_user", { p_user: id }, `${name} unbanned.`)}>
        Unban
      </button>
    );
  }
  return (
    <button
      className="adm-small danger"
      onClick={() => {
        const reason = window.prompt(`Ban ${name}? They are signed out and blocked until you unban them.\nReason (for your log):`, "");
        if (reason !== null) void act(ctx, null, "admin_ban_user", { p_user: id, p_reason: reason }, `${name} banned.`);
      }}
    >
      Ban
    </button>
  );
}

const TABS: Tab[] = [
  {
    id: "users",
    label: "Users",
    fn: "admin_users",
    key: "id",
    columns: [
      { label: "Person", cell: (r) => (<>{r.display_name || r.username || "·"}<small>{r.email}</small></>) },
      col("City", "city"),
      time("Joined", "created_at"),
      time("Last prayer", "last_prayer_at"),
      col("Prayers", "prayers"),
      col("Streak", "current_streak"),
      col("Circles", "circles"),
      { label: "Flags", cell: (r) => [r.is_plus && "Plus", r.reports > 0 && `${r.reports} reports`, r.blocked_by > 0 && `blocked by ${r.blocked_by}`, r.banned_until && "BANNED"].filter(Boolean).join(" · ") || "·" },
      { label: "", cell: (r, ctx) => (r.is_me ? <small>you</small> : banButton(ctx, r.id, r.email ?? r.username, Boolean(r.banned_until))) },
    ],
  },
  {
    id: "prayers",
    label: "Prayers",
    fn: "admin_prayers",
    key: "id",
    columns: [col("Who", "who"), col("Prayer", "name"), col("Status", "status"), col("Proof", "verified", (v) => (v ? "verified" : "·")), col("Day", "local_date", day), time("Received", "server_received_at")],
  },
  {
    id: "verifications",
    label: "Proof checks",
    fn: "admin_verifications",
    key: "id",
    columns: [col("Who", "who"), col("Result", "passed", (v) => (v ? "passed" : "failed")), col("Confidence", "confidence"), col("Prayer", "prayer"), col("Model", "model"), time("When", "created_at")],
  },
  {
    id: "circles",
    label: "Circles",
    fn: "admin_circles",
    key: "id",
    columns: [col("Circle", "name"), col("Owner", "owner"), col("Members", "members"), col("Posts", "posts"), time("Last post", "last_post_at"), time("Created", "created_at")],
  },
  {
    id: "feed",
    label: "Circle feed",
    fn: "admin_feed",
    key: "id",
    columns: [col("Circle", "circle"), col("Who", "who"), col("Kind", "kind", (v) => String(v).replace(/_/g, " ")), col("Details", "payload", (v) => Object.entries(v ?? {}).map(([k, x]) => `${k}: ${x}`).join(", ") || "·"), time("When", "created_at")],
  },
  {
    id: "reports",
    label: "Reports",
    fn: "admin_reports",
    key: "id",
    columns: [
      col("Reported", "reported"),
      col("By", "reporter"),
      { label: "Why", cell: (r) => (<>{r.reason}<small>{r.note}</small></>) },
      col("Circle", "circle_name"),
      time("When", "created_at"),
      {
        label: "",
        cell: (r, ctx) => (
          <span className="adm-actions">
            <button className="adm-small" onClick={() => act(ctx, null, "admin_handle_report", { p_id: r.id, p_handled: !r.handled_at }, r.handled_at ? "Report reopened." : "Report closed.")}>
              {r.handled_at ? "Reopen" : "Mark handled"}
            </button>
            {r.reported_id && banButton(ctx, r.reported_id, r.reported ?? "this person", r.reported_banned)}
          </span>
        ),
      },
    ],
  },
  {
    id: "blocks",
    label: "Blocks",
    fn: "admin_blocks",
    key: "created_at",
    columns: [col("Blocker", "blocker"), col("Blocked", "blocked"), time("When", "created_at")],
  },
  {
    id: "push",
    label: "Push health",
    fn: "admin_push",
    key: "id",
    columns: [col("Who", "who"), col("Push service", "service"), col("Queued", "queued"), time("Next alert", "next_at"), col("Overdue", "overdue"), time("Last seen", "updated_at")],
  },
  {
    id: "audit",
    label: "Activity log",
    fn: "admin_audit_log",
    key: "id",
    columns: [time("When", "at"), col("Action", "action"), col("Target", "target"), col("Details", "detail", (v) => JSON.stringify(v))],
  },
];

export function Panel({ onSignOut }: { onSignOut: () => void }) {
  const [tab, setTab] = useState("overview");
  const [message, setMessage] = useState("");
  const current = TABS.find((t) => t.id === tab);

  return (
    <main className="adm">
      <header>
        <h1>MuslimProMax admin</h1>
        <button className="adm-small" onClick={onSignOut}>
          Sign out
        </button>
      </header>
      <nav aria-label="Sections">
        {[["overview", "Overview"], ["waitlist", "Waitlist"], ...TABS.map((t) => [t.id, t.label])].map(([id, label]) => (
          <button key={id} aria-current={tab === id ? "page" : undefined} onClick={() => { setTab(id); setMessage(""); }}>
            {label}
          </button>
        ))}
      </nav>
      <p className="adm-status" role="status">{message}</p>
      {tab === "overview" && <Overview say={setMessage} />}
      {tab === "waitlist" && <Waitlist say={setMessage} />}
      {current && <Table key={current.id} tab={current} say={setMessage} />}
    </main>
  );
}

function Overview({ say }: { say: Say }) {
  const [data, setData] = useState<Row | null>(null);
  useEffect(() => {
    void supabase().rpc("admin_overview").then(({ data, error }) => (error ? say(error.message) : setData(data)));
  }, [say]);
  if (!data) return <p className="dim">Loading…</p>;
  const stats: [string, ReactNode, string?][] = [
    ["Users", data.users, `${data.users_7d} new this week`],
    ["Active this week", data.active_7d, "logged a prayer"],
    ["Waitlist", data.waitlist, `${data.waitlist_invited} invited`],
    ["Prayers, 24h", data.prayers_24h],
    ["Proof checks, 24h", data.verified_24h + data.failed_24h, `${data.failed_24h} failed`],
    ["Circles", data.circles],
    ["Plus", data.plus],
    ["Open reports", data.open_reports],
    ["Banned", data.banned],
    ["Push devices", data.push_devices, `${data.push_overdue} alerts overdue`],
  ];
  const top = Math.max(1, ...data.days.map((d: Row) => d.on_time + d.late));
  return (
    <>
      <dl className="adm-stats">
        {stats.map(([label, value, note]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
            {note && <small>{note}</small>}
          </div>
        ))}
      </dl>
      <h2>Prayers logged, last 14 days</h2>
      <ul className="adm-bars">
        {data.days.map((d: Row) => (
          <li key={d.day}>
            <span>{d.day.slice(5)}</span>
            <i>
              <b style={{ width: `${(d.on_time / top) * 100}%` }} />
              <em style={{ width: `${(d.late / top) * 100}%` }} />
            </i>
            <span>
              {d.on_time} on time, {d.late} late
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Search, paging and loading for any {total, rows} list. */
function useList(fn: string, say: Say) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ total: number; rows: Row[] } | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let stale = false;
    const t = setTimeout(async () => {
      const { data, error } = await supabase().rpc(fn, { p_search: search, p_limit: PAGE, p_offset: page * PAGE });
      if (stale) return;
      if (error) say(`Couldn't load: ${error.message}`);
      else setData(data);
    }, 250);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [fn, search, page, tick, say]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  const controls = (
    <div className="adm-controls">
      <input type="search" placeholder="Search" aria-label="Search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} />
      <span className="dim">{data ? `${data.total} total` : "Loading…"}</span>
      <button className="adm-small" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
      <button className="adm-small" disabled={!data || (page + 1) * PAGE >= data.total} onClick={() => setPage(page + 1)}>Next</button>
    </div>
  );
  return { rows: data?.rows ?? [], loaded: data !== null, reload, controls };
}

function Table({ tab, say }: { tab: Tab; say: Say }) {
  const { rows, loaded, reload, controls } = useList(tab.fn, say);
  return (
    <>
      {controls}
      <div className="adm-scroll">
        <table>
          <thead>
            <tr>{tab.columns.map((c) => <th key={c.label}>{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={`${r[tab.key]}-${i}`}>{tab.columns.map((c) => <td key={c.label}>{c.cell(r, { reload, say })}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      {loaded && !rows.length && <p className="dim">Nothing here.</p>}
    </>
  );
}

function Waitlist({ say }: { say: Say }) {
  const { rows, loaded, reload, controls } = useList("admin_waitlist", say);
  const [picked, setPicked] = useState<Map<number, Row>>(new Map());
  const [sending, setSending] = useState(false);

  const toggle = (r: Row) => {
    const next = new Map(picked);
    if (!next.delete(r.id) && next.size < 50) next.set(r.id, r);
    setPicked(next);
  };

  async function invite() {
    if (!window.confirm(`Email a beta invite to ${picked.size} ${picked.size === 1 ? "person" : "people"}?`)) return;
    setSending(true);
    try {
      const { data } = await supabase().auth.getSession();
      const r = await fetch("/api/admin/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token}` },
        body: JSON.stringify({ ids: [...picked.keys()] }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) say(j.error ?? "Didn't work.");
      else {
        const failed = (j.failed ?? []).map((f: Row) => `${f.email} (${f.why})`).join(", ");
        say(`Sent ${j.sent}.${j.already ? ` ${j.already} already invited.` : ""}${failed ? ` Not sent: ${failed}` : ""}`);
        setPicked(new Map());
      }
    } catch {
      say("Didn't work: no connection.");
    } finally {
      setSending(false);
      reload();
    }
  }

  // Google Play testing only admits addresses added to the tester list in Play Console.
  async function copyEmails() {
    await navigator.clipboard.writeText([...picked.values()].map((r) => r.email).join("\n"));
    say(`Copied ${picked.size} email addresses.`);
  }

  return (
    <>
      {controls}
      <div className="adm-controls">
        <button className="adm-small primary" disabled={!picked.size || sending} onClick={invite}>
          {sending ? "Sending…" : `Send invite (${picked.size})`}
        </button>
        <button className="adm-small" disabled={!picked.size} onClick={copyEmails}>Copy emails</button>
        <span className="dim">Android testers must also be added in Play Console. Up to 50 at a time.</span>
      </div>
      <div className="adm-scroll">
        <table>
          <thead>
            <tr>{["", "Place", "Person", "Phone", "Where", "Referrals", "Joined", "Invited"].map((h, i) => <th key={i}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <input type="checkbox" aria-label={`Pick ${r.email}`} checked={picked.has(r.id)} disabled={Boolean(r.beta_invited_at)} onChange={() => toggle(r)} />
                </td>
                <td>{r.place}</td>
                <td>{r.first_name || "·"}<small>{r.email}</small></td>
                <td>{r.platform ?? "·"}</td>
                <td>{[r.city, r.country].filter(Boolean).join(", ") || "·"}</td>
                <td>{r.referrals}</td>
                <td>{day(r.created_at)}</td>
                <td>{day(r.beta_invited_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {loaded && !rows.length && <p className="dim">Nobody yet.</p>}
    </>
  );
}
