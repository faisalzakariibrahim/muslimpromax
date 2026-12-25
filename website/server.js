"use strict";
/**
 * Serves the exported web app (dist/) at app.muslimpromax.app, on Hostinger. No dependencies.
 * (muslimpromax.app itself is the waitlist site on Vercel; it forwards old app links here.)
 * App links such as /join/ABC123 or /auth-callback get index.html, and
 * expo-router shows the right screen. Missing files get a real 404.
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "dist");
const PORT = process.env.PORT || 3000;
const HOME = "https://app.muslimpromax.app";

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".png": "image/png",
  ".jpg": "image/jpeg", ".webp": "image/webp", ".mp4": "video/mp4", ".m4a": "audio/mp4", ".wav": "audio/wav",
  ".ttf": "font/ttf", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json",
};

const SECURITY = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Content-Security-Policy": "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  "Strict-Transport-Security": "max-age=31536000",
  // Prayer times and Qibla need location; Proof Mode needs the camera.
  "Permissions-Policy": "geolocation=(self), camera=(self), accelerometer=(self), gyroscope=(self), magnetometer=(self), microphone=(), payment=()",
};

// The list of servable files is fixed at start-up, so a request can only ever
// name one of them: no path from the URL reaches the file system.
const files = new Map();
(function scan(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) scan(full);
    else if (e.isFile()) files.set("/" + path.relative(ROOT, full).split(path.sep).join("/"), { full, size: fs.statSync(full).size });
  }
})(ROOT);

function send(req, res, status, headers, file, range) {
  res.writeHead(status, { ...SECURITY, ...headers });
  if (req.method === "HEAD" || !file) return res.end();
  const stream = fs.createReadStream(file, range);
  stream.on("error", () => res.destroy());
  res.on("close", () => stream.destroy());
  stream.pipe(res);
}

function handle(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") return send(req, res, 405, { Allow: "GET, HEAD", "Content-Length": 0 });

  // One address only: a browser keeps sign-in and settings separately for www.
  if (/^www\./i.test(req.headers.host || "")) {
    return send(req, res, 301, { Location: HOME + (req.url.startsWith("/") ? req.url : "/"), "Content-Length": 0 });
  }

  let name;
  try {
    name = decodeURIComponent(req.url.split(/[?#]/)[0]);
  } catch {
    return send(req, res, 400, { "Content-Length": 0 });
  }

  let key = files.has(name) && !name.endsWith(".br") ? name : null;
  if (!key) {
    const isFile = path.extname(name) !== "" || name.startsWith("/_expo/") || name.startsWith("/assets/");
    if (isFile) return send(req, res, 404, { "Content-Length": 0, "Cache-Control": "no-store" });
    key = "/index.html";
  }

  const file = files.get(key);
  const hashed = /[.-][0-9a-f]{32}\./.test(key);
  const headers = {
    "Content-Type": TYPES[path.extname(key).toLowerCase()] || "application/octet-stream",
    "Cache-Control": hashed ? "public, max-age=31536000, immutable" : "no-cache",
  };

  const br = files.get(key + ".br");
  if (br) {
    headers.Vary = "Accept-Encoding";
    if (/\bbr\b/.test(req.headers["accept-encoding"] || "")) {
      return send(req, res, 200, { ...headers, "Content-Encoding": "br", "Content-Length": br.size }, br.full);
    }
    return send(req, res, 200, { ...headers, "Content-Length": file.size }, file.full);
  }

  // Safari only plays video and audio from servers that answer byte ranges.
  headers["Accept-Ranges"] = "bytes";
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
  if (m && (m[1] || m[2])) {
    const start = m[1] ? Number(m[1]) : Math.max(0, file.size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), file.size - 1) : file.size - 1;
    if (start > end || start >= file.size) {
      return send(req, res, 416, { "Content-Range": `bytes */${file.size}`, "Content-Length": 0 });
    }
    return send(req, res, 206, { ...headers, "Content-Range": `bytes ${start}-${end}/${file.size}`, "Content-Length": end - start + 1 }, file.full, { start, end });
  }
  send(req, res, 200, { ...headers, "Content-Length": file.size }, file.full);
}

const server = http.createServer(handle);
server.listen(PORT, () => console.log(`MuslimProMax web on port ${server.address()?.port ?? PORT}`));
