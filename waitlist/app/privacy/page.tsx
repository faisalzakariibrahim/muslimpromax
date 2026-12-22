export const metadata = { title: "Privacy · MuslimProMax waitlist" };

export default function Privacy() {
  return (
    <main className="wrap" style={{ maxWidth: 720, paddingBottom: 80 }}>
      <nav className="nav">
        <a className="brand" href="/">
          <img src="/icon.svg" alt="" /> MUSLIMPROMAX
        </a>
      </nav>
      <div className="card" style={{ lineHeight: 1.6 }}>
        <h2 style={{ textAlign: "left" }}>Waitlist privacy note</h2>
        <p>When you join, we store the email address, first name, phone type, city and country you give us, the date you joined, and who invited you, if anyone. We also note the country your connection comes from, to see where people are waiting.</p>
        <p>We use this only to keep your place in line, invite you to the beta, and tell you about the MuslimProMax launch. We don&rsquo;t sell or share it with advertisers. It&rsquo;s stored with our database provider, Supabase.</p>
        <p>Your personal status page shows only your first name, your place and your number of invites. Nobody else on the list can see your details.</p>
        <p>To be removed from the list or to get a copy of your data, email us from the address you joined with and we&rsquo;ll do it.</p>
        <p>
          <a href="/">Back to the waitlist</a>
        </p>
      </div>
    </main>
  );
}
