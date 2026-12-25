import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { waitlistStatus, EARLY_ACCESS } from "@/lib/supabase";
import { configuredSiteUrl } from "@/lib/site";
import { Share } from "./Share";
import { lookupAllowed } from "@/lib/join";

export const dynamic = "force-dynamic";
// Personal page: keep it out of search engines.
export const metadata: Metadata = { title: "Your place in line · MuslimProMax", robots: { index: false, follow: false } };

export default async function StatusPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!(await lookupAllowed(await headers()))) return <TooMany />;
  const s = await waitlistStatus(code);
  if (!s) notFound();

  // Invite links use the real domain (NEXT_PUBLIC_SITE_URL); without it, the address this page was opened on.
  let origin = configuredSiteUrl();
  if (!origin) {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "muslimpromax.app";
    const proto = h.get("x-forwarded-proto") ?? "https";
    origin = `${proto}://${host}`;
  }
  const url = `${origin}/?ref=${code.toUpperCase()}`;

  const toNext = 3 - (s.referrals % 3);
  const early = s.position <= EARLY_ACCESS;
  const name = s.first_name ? `, ${s.first_name}` : "";

  return (
    <main className="wrap">
      <nav className="nav">
        <a className="brand" href="/">
          <img src="/icon.svg" alt="" /> MUSLIMPROMAX
        </a>
      </nav>
      <div className="status card">
        <div className="kicker">{`You're on the list${name}`}</div>
        <p className="lede" style={{ margin: "10px auto 0" }}>
          Your place in line
        </p>
        <div className="big">#{s.position.toLocaleString()}</div>
        <p className="fine">of {s.total.toLocaleString()} people waiting</p>

        <div className="meter" aria-hidden="true">
          <div style={{ width: `${((3 - toNext) / 3) * 100}%` }} />
        </div>
        <p className="fine" style={{ marginBottom: 18 }}>
          {s.referrals} friend{s.referrals === 1 ? "" : "s"} joined with your link · {toNext} more to move up
        </p>

        <p className="lede" style={{ fontSize: 16, margin: "0 auto 6px" }}>
          {early
            ? "You're in the early-access group: you'll get the iPhone beta first, in shā' Allāh."
            : `The top ${EARLY_ACCESS} get the iPhone beta first. Invite friends to move up.`}
        </p>
        <Share url={url} />
        <p className="fine" style={{ marginTop: 18 }}>
          Bookmark this page to check your place. It&rsquo;s your personal link, so keep it to yourself and share the invite
          link above instead.
        </p>
      </div>
    </main>
  );
}

function TooMany() {
  return (
    <main className="wrap">
      <div className="status card" style={{ marginTop: 80 }}>
        <h2>Too many lookups</h2>
        <p className="sub">Please wait a few minutes, then open your link again.</p>
      </div>
    </main>
  );
}
