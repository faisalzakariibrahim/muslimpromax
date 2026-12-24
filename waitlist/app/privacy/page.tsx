import type { Metadata } from "next";
import { PRIVACY, UPDATED } from "@/lib/appPrivacy";
import { contactEmail } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy policy · MuslimProMax",
  description: "What MuslimProMax and its waitlist collect, why, who helps us run it, and how to delete your data.",
  alternates: { canonical: "/privacy" },
};

const h2 = { textAlign: "left" as const, marginTop: 36 };
const h3 = { marginTop: 22, marginBottom: 6 };

export default function Privacy() {
  const contact = contactEmail();
  return (
    <main className="wrap" style={{ maxWidth: 720, paddingBottom: 80 }}>
      <nav className="nav">
        <a className="brand" href="/">
          <img src="/icon.svg" alt="" /> MUSLIMPROMAX
        </a>
      </nav>
      <div className="card" style={{ lineHeight: 1.6 }}>
        <h1 style={{ fontSize: 32, margin: "0 0 6px" }}>Privacy policy</h1>
        <p className="fine">
          Covers the MuslimProMax app and this waitlist website. App section updated {UPDATED}. Questions or requests:{" "}
          <a href={`mailto:${contact}`}>{contact}</a>.
        </p>
        <p>
          <a href="#waitlist">The waitlist</a> · <a href="#app">The MuslimProMax app</a> · <a href="#contact">Contact us</a>
        </p>

        <h2 id="waitlist" style={h2}>
          The waitlist
        </h2>
        <p>
          When you join, we store the email address, first name, phone type, city and country you give us, the date you
          joined, and who invited you, if anyone. We also note the country your connection comes from, to see where people
          are waiting.
        </p>
        <p>
          We use this only to keep your place in line, invite you to the beta, and tell you about the MuslimProMax launch.
          We don&rsquo;t sell it or share it with advertisers. It&rsquo;s stored with our database provider, Supabase.
        </p>
        <h3 style={h3}>Emails</h3>
        <p>
          Right after you join, we send you one confirmation email with your place in line and your invite link. Later we
          email you when it&rsquo;s your turn for the beta and at launch. Emails are sent through Resend, an email delivery
          service, which receives your email address, your first name and the content of the email so it can deliver it.
        </p>
        <h3 style={h3}>Spam protection</h3>
        <p>
          To stop automated sign-ups, we keep a scrambled, one-way code made from your IP address (never the address
          itself) for up to one day, to limit how many sign-ups come from one place. This website is hosted by Vercel, which
          handles your connection to it.
        </p>
        <h3 style={h3}>What others see</h3>
        <p>
          Your personal status page shows only your first name, your place and your number of invites. Nobody else on the
          list can see your details.
        </p>
        <h3 style={h3}>Leaving the list</h3>
        <p>
          To be removed from the list or to get a copy of your data, reply to any of our emails or write to{" "}
          <a href={`mailto:${contact}`}>{contact}</a> from the address you joined with, and we&rsquo;ll do it.
        </p>

        <h2 id="app" style={h2}>
          The MuslimProMax app
        </h2>
        <p className="fine">This is the same policy you can read inside the app, under Privacy.</p>
        {PRIVACY.map((s) => (
          <div key={s.title}>
            <h3 style={h3}>{s.title}</h3>
            {s.body.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
        ))}

        <h2 id="contact" style={h2}>
          Contact us
        </h2>
        <p>
          For anything about your data, the waitlist or the app, including deleting your information, email{" "}
          <a href={`mailto:${contact}`}>{contact}</a>.
        </p>
        <p>
          <a href="/">Back to the waitlist</a>
        </p>
      </div>
    </main>
  );
}
