"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabase } from "./client";
import { Panel } from "./Panel";

/** Signed out after this long without a click or a key press. */
const IDLE_MS = 15 * 60_000;

type Stage =
  | { name: "loading" }
  | { name: "email" }
  | { name: "code"; email: string }
  | { name: "enroll"; factorId: string; qr: string; secret: string }
  | { name: "totp"; factorId: string }
  | { name: "ready" };

export function AdminApp() {
  const [stage, setStage] = useState<Stage>({ name: "loading" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const signOut = useCallback(async (message = "") => {
    await supabase().auth.signOut();
    setError(message);
    setStage({ name: "email" });
  }, []);

  // Where is this visitor up to? The database answers, not the page.
  const route = useCallback(async () => {
    const db = supabase();
    const { data } = await db.auth.getSession();
    if (!data.session) return setStage({ name: "email" });
    const who = await db.rpc("admin_whoami");
    if (who.error) return void signOut("Couldn't check access. Is migration 0015 applied?");
    if (!who.data.owner) return void signOut("This account has no access.");
    if (who.data.ready) return setStage({ name: "ready" });

    const factors = await db.auth.mfa.listFactors();
    if (factors.error) return void signOut(factors.error.message);
    const verified = factors.data.totp[0];
    if (verified) return setStage({ name: "totp", factorId: verified.id });
    // Clear out a set-up that was started and never finished.
    for (const f of factors.data.all.filter((f) => f.status !== "verified")) await db.auth.mfa.unenroll({ factorId: f.id });
    const enrolled = await db.auth.mfa.enroll({ factorType: "totp", friendlyName: "MuslimProMax admin" });
    if (enrolled.error) return void signOut(enrolled.error.message);
    setStage({ name: "enroll", factorId: enrolled.data.id, qr: enrolled.data.totp.qr_code, secret: enrolled.data.totp.secret });
  }, [signOut]);

  useEffect(() => {
    void route();
  }, [route]);

  useEffect(() => {
    if (stage.name !== "ready") return;
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void signOut("Signed out after 15 minutes without activity."), IDLE_MS);
    };
    reset();
    window.addEventListener("pointerdown", reset);
    window.addEventListener("keydown", reset);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", reset);
      window.removeEventListener("keydown", reset);
    };
  }, [stage.name, signOut]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const value = String(new FormData(e.currentTarget).get("value") ?? "").trim();
    if (!value) return;
    setBusy(true);
    setError("");
    const db = supabase();
    try {
      if (stage.name === "email") {
        // Never creates an account, and looks the same whether or not the address exists.
        const { error } = await db.auth.signInWithOtp({ email: value, options: { shouldCreateUser: false } });
        if (error && error.status === 429) setError("Too many codes requested. Wait a minute.");
        else setStage({ name: "code", email: value });
      } else if (stage.name === "code") {
        const { error } = await db.auth.verifyOtp({ email: stage.email, token: value, type: "email" });
        if (error) setError("That code didn't work.");
        else await route();
      } else if (stage.name === "enroll" || stage.name === "totp") {
        const { error } = await db.auth.mfa.challengeAndVerify({ factorId: stage.factorId, code: value });
        if (error) setError("That code didn't work.");
        else await route();
      }
    } finally {
      setBusy(false);
    }
  }

  if (stage.name === "ready") return <Panel onSignOut={() => void signOut()} />;

  return (
    <main className="adm-gate">
      <div className="card">
        <p className="kicker">MuslimProMax</p>
        <h2>Admin</h2>
        {stage.name === "loading" && <p className="dim">Checking…</p>}
        {stage.name === "enroll" && (
          <>
            <p className="dim">
              One-time set-up. Scan this with an authenticator app (1Password, Google Authenticator, Apple Passwords), then
              enter the 6-digit code.
            </p>
            {/* The code is an inline SVG from Supabase. */}
            <img className="adm-qr" src={stage.qr} alt="Authenticator QR code" />
            <p className="dim">
              Can&rsquo;t scan? Key: <code>{stage.secret}</code>
            </p>
          </>
        )}
        {stage.name !== "loading" && (
          <form onSubmit={submit} key={stage.name}>
            <label>
              <span className="dim">
                {stage.name === "email" ? "Your email" : stage.name === "code" ? "Code from your email" : "Authenticator code"}
              </span>
              <input
                name="value"
                type={stage.name === "email" ? "email" : "text"}
                inputMode={stage.name === "email" ? "email" : "numeric"}
                autoComplete={stage.name === "email" ? "email" : "one-time-code"}
                required
                autoFocus
              />
            </label>
            <button className="btn" disabled={busy}>
              {busy ? "One moment…" : stage.name === "email" ? "Email me a code" : "Continue"}
            </button>
          </form>
        )}
        {stage.name === "code" && <p className="dim">If {stage.email} has an account, a code is on its way.</p>}
        {error && (
          <p className="adm-error" role="alert">
            {error}
          </p>
        )}
        {(stage.name === "code" || stage.name === "totp" || stage.name === "enroll") && (
          <button className="adm-link" onClick={() => void signOut()}>
            Start again
          </button>
        )}
      </div>
    </main>
  );
}
