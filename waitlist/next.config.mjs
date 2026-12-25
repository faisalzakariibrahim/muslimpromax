/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  poweredByHeader: false,
  // muslimpromax.app is the waitlist; the web app lives at app.muslimpromax.app.
  // Links that apps and emails already handed out keep working by forwarding
  // there (307 keeps the query string, e.g. the ?code= on sign-in links).
  async redirects() {
    const APP = "https://app.muslimpromax.app";
    return [
      { source: "/join/:code*", destination: `${APP}/join/:code*`, permanent: false },
      { source: "/auth-callback", destination: `${APP}/auth-callback`, permanent: false },
      { source: "/terms", destination: `${APP}/terms`, permanent: false },
      { source: "/delete-account", destination: `${APP}/delete-account`, permanent: false },
      { source: "/app/:path*", destination: `${APP}/:path*`, permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};
