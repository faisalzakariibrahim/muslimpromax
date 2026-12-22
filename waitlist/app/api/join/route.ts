import { NextResponse } from "next/server";
import { joinWaitlist } from "@/lib/supabase";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "bad_request" }, { status: 400 });
  // Honeypot: real people never fill the hidden "website" field.
  if (body.website) return NextResponse.json({ ok: true });

  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  // Vercel tells us the visitor's country; used only for "where is demand" counts.
  const country = str(body.country, 80) || req.headers.get("x-vercel-ip-country") || "";

  const { data, error } = await joinWaitlist({
    email: str(body.email, 254),
    firstName: str(body.firstName, 40),
    platform: str(body.platform, 10),
    city: str(body.city, 80),
    country,
    ref: str(body.ref, 12),
  });
  if (error || !data) {
    const msg = /invalid_email/.test(error ?? "")
      ? "That email doesn't look right."
      : /busy/.test(error ?? "")
        ? "Lots of people are joining right now. Try again in a minute."
        : "Something went wrong. Please try again.";
    return NextResponse.json({ error: msg }, { status: /invalid_email/.test(error ?? "") ? 400 : 503 });
  }
  return NextResponse.json({ code: data.code, already: data.already_joined });
}
