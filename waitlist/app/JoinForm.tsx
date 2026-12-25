"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function JoinForm({ cta = "Join the waitlist" }: { cta?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [already, setAlready] = useState<"emailed" | "on-list" | null>(null);
  const [ref, setRef] = useState("");

  // ?ref=CODE from a friend's link; remembered so it survives navigating around.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("ref");
    try {
      if (q) localStorage.setItem("mpm.ref", q);
      setRef(q ?? localStorage.getItem("mpm.ref") ?? "");
    } catch {
      setRef(q ?? "");
    }
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const f = new FormData(e.currentTarget);
    const body = Object.fromEntries(f.entries());
    try {
      const r = await fetch("/api/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, ref }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Something went wrong.");
      if (j.code) {
        try {
          localStorage.setItem("mpm.code", j.code);
        } catch {}
        router.push(`/w/${j.code}`);
      } else {
        setAlready(j.already ? (j.emailed ? "emailed" : "on-list") : null);
        setDone(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  }

  if (done)
    return (
      <p className="lede" role="status">
        {already === "emailed"
          ? "You're already on the list. We've sent your personal link to that email address. Check your inbox (and spam folder)."
          : already === "on-list"
            ? "You're already on the list. Your personal link is in the email we sent when you joined."
            : "You're on the list. We'll email you when it's your turn."}
      </p>
    );

  return (
    <form className="join card" onSubmit={submit} noValidate={false}>
      <div className="row">
        <input name="firstName" placeholder="First name" autoComplete="given-name" maxLength={40} aria-label="First name" />
        <input name="email" type="email" required placeholder="Email address" autoComplete="email" maxLength={254} aria-label="Email address" />
      </div>
      <div className="seg" role="radiogroup" aria-label="Your phone">
        <label>
          <input type="radio" name="platform" value="ios" defaultChecked /> iPhone
        </label>
        <label>
          <input type="radio" name="platform" value="android" /> Android
        </label>
        <label>
          <input type="radio" name="platform" value="other" /> Other
        </label>
      </div>
      <div className="row">
        <input name="city" placeholder="City" autoComplete="address-level2" maxLength={80} aria-label="City" />
        <input name="country" placeholder="Country" autoComplete="country-name" maxLength={80} aria-label="Country" />
      </div>
      {/* Honeypot for bots; hidden from people and screen readers. */}
      <div className="hp" aria-hidden="true">
        <input name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <button className="btn" type="submit" disabled={busy}>
        {busy ? "Joining…" : cta}
      </button>
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <p className="fine">
        {ref ? "You were invited by a friend. " : ""}No spam: one email when it's your turn, then launch news. See our{" "}
        <a href="/privacy">privacy note</a>.
      </p>
    </form>
  );
}
