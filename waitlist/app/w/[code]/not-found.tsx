export default function NotFound() {
  return (
    <main className="wrap">
      <div className="status card" style={{ marginTop: 80 }}>
        <h2>We couldn&rsquo;t find that spot</h2>
        <p className="sub">Check the link. If you joined before, enter the same email on the waitlist and we&rsquo;ll email you your link again.</p>
        <a className="btn" href="/#join">
          Go to the waitlist
        </a>
      </div>
    </main>
  );
}
