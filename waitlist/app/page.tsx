import { JoinForm } from "./JoinForm";

const FEATURES = [
  { img: "/screens/today.jpg", alt: "Today screen with the Noor lantern and next prayer countdown", title: "Pray on time, every time", text: "Prayer times for where you are, a live countdown, and a lantern that glows brighter as you keep your prayers." },
  { img: "/screens/prayer-time.jpg", alt: "Full-screen Maghrib adhan page", title: "Called by name", text: "\u201cAs-salamu alaykum, Ahmed. It\u2019s time for Maghrib.\u201d Or the full adhan from beloved reciters, with a Fajr adhan of its own." },
  { img: "/screens/circle.jpg", alt: "Prayer Circle with challenge and leaderboard", title: "Pray together", text: "A private circle for family and friends: weekly challenges, gentle nudges, and Ameen and MashaAllah reactions." },
  { img: "/screens/tasbih.jpg", alt: "Tasbih bead counter", title: "Dhikr that feels real", text: "A bead-by-bead tasbih with sound and haptics, and the 33\u00b733\u00b734 after-salah set built in." },
  { img: "/screens/dua-morning.jpg", alt: "Morning adhkar with Arabic, transliteration and English", title: "Du\u2019as you understand", text: "Morning and evening adhkar with Arabic, transliteration, English and the hadith source." },
  { img: "/screens/proof-verified.jpg", alt: "Maghrib verified celebration", title: "Proof, not pressure", text: "Optional Proof Mode: one photo of your prayer spot, checked privately and never stored." },
];

export default function Home() {
  return (
    <main className="wrap">
      <nav className="nav">
        <a className="brand" href="/">
          <img src="/icon.svg" alt="" /> MUSLIMPROMAX
        </a>
        <a className="navlink" href="#join">
          Join the waitlist
        </a>
      </nav>

      <div className="hero">
        <div>
          <div className="kicker">Coming soon to iPhone</div>
          <h1>
            Pray on time.
            <br />
            Scroll less.
            <br />
            <em>Keep your light.</em>
          </h1>
          <p className="lede">
            MuslimProMax calls you to prayer by name, pauses distracting apps when it&rsquo;s time for salah, and keeps your
            circle praying together. Join the waitlist: the first on the list get the beta first.
          </p>
          <div id="join">
            <JoinForm />
          </div>
        </div>
        <div className="phones" aria-hidden="true">
          <div className="phone a">
            <img src="/screens/today.jpg" alt="" />
          </div>
          <div className="phone b">
            <img src="/screens/prayer-time.jpg" alt="" />
          </div>
        </div>
      </div>

      <section>
        <h2>Everything you need for salah</h2>
        <p className="sub">Qur&rsquo;an, Du&rsquo;a, Tasbih, Qibla and Prayer Circles are free, always.</p>
        <div className="features">
          {FEATURES.map((f) => (
            <div className="feature card" key={f.title}>
              <img src={f.img} alt={f.alt} loading="lazy" />
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2>Move up the list</h2>
        <p className="sub">Invite friends with your personal link. Every 3 friends who join moves you up.</p>
        <div className="steps">
          <div className="step card">
            <h3>Join</h3>
            <p>Add your email and get your place in line and your personal invite link.</p>
          </div>
          <div className="step card">
            <h3>Invite 3 friends</h3>
            <p>Share your link with family and friends. Every 3 who join moves you up a level.</p>
          </div>
          <div className="step card">
            <h3>Get early access</h3>
            <p>The top of the list gets the iPhone beta first, before the public launch.</p>
          </div>
        </div>
      </section>

      <section>
        <h2>Questions</h2>
        <div className="faq">
          <details>
            <summary>When does it launch?</summary>
            <p>We&rsquo;re in testing now. The top of the waitlist gets the iPhone beta first; everyone else hears from us at launch.</p>
          </details>
          <details>
            <summary>Is it free?</summary>
            <p>Yes. Prayer times, reminders, Qur&rsquo;an, Du&rsquo;a, Tasbih, Qibla and Prayer Circles are free forever. MuslimProMax Plus adds Proof Mode and app locking at prayer time.</p>
          </details>
          <details>
            <summary>Is there an Android version?</summary>
            <p>iPhone comes first. Pick &ldquo;Android&rdquo; when you join and we&rsquo;ll tell you as soon as it&rsquo;s ready.</p>
          </details>
          <details>
            <summary>What do you do with my email?</summary>
            <p>We use it only to tell you about your place in line and the launch. We never sell it. <a href="/privacy">Privacy note</a>.</p>
          </details>
        </div>
      </section>

      <section id="join-bottom" style={{ display: "grid", justifyItems: "center", gap: 18 }}>
        <h2>Keep your light</h2>
        <div style={{ width: "100%", maxWidth: 520 }}>
          <JoinForm cta="Get early access" />
        </div>
      </section>

      <footer>
        © {new Date().getFullYear()} MuslimProMax · <a href="/privacy">Privacy</a>
      </footer>
    </main>
  );
}
