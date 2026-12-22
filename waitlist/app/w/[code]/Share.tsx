"use client";
import { useState } from "react";

export function Share({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const text = "I just joined the MuslimProMax waitlist: an app that calls you to prayer by name and keeps your circle praying together. Join with my link:";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "MuslimProMax", text, url });
      } catch {}
    } else copy();
  };
  const enc = encodeURIComponent;
  return (
    <>
      <div className="link">
        <input readOnly value={url} aria-label="Your invite link" onFocus={(e) => e.currentTarget.select()} />
        <button className="btn" onClick={copy}>
          {copied ? "Copied ✓" : "Copy"}
        </button>
      </div>
      <button className="btn gold" onClick={share} style={{ marginBottom: 10 }}>
        Share your link
      </button>
      <div className="share">
        <a href={`https://wa.me/?text=${enc(`${text} ${url}`)}`} target="_blank" rel="noopener noreferrer">
          WhatsApp
        </a>
        <a href={`https://twitter.com/intent/tweet?text=${enc(text)}&url=${enc(url)}`} target="_blank" rel="noopener noreferrer">
          X
        </a>
        <a href={`sms:?&body=${enc(`${text} ${url}`)}`}>Messages</a>
      </div>
    </>
  );
}
