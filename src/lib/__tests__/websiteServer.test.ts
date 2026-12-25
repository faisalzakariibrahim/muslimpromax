import { ChildProcess, spawn } from "child_process";
import fs from "fs";
import http from "http";
import os from "os";
import path from "path";

/** Runs website/server.js the way the host does, beside a small made-up build. */
const HASH = "0123456789abcdef0123456789abcdef";
let dir: string;
let server: ChildProcess;
let port: number;

type Reply = { status: number; headers: http.IncomingHttpHeaders; body: string };
function get(url: string, headers: http.OutgoingHttpHeaders = {}, method = "GET"): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, path: url, method, headers: { Host: "app.muslimpromax.app", ...headers } }, (res) => {
      let body = "";
      res.on("data", (d) => (body += d));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
    });
    req.on("error", reject);
    req.end();
  });
}

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "site-"));
  fs.mkdirSync(path.join(dir, "dist/_expo"), { recursive: true });
  fs.copyFileSync(path.join(__dirname, "../../../website/server.js"), path.join(dir, "server.js"));
  fs.writeFileSync(path.join(dir, "secret.txt"), "secret");
  fs.writeFileSync(path.join(dir, "dist/index.html"), "<title>app</title>");
  fs.writeFileSync(path.join(dir, `dist/_expo/app-${HASH}.js`), "plain");
  fs.writeFileSync(path.join(dir, `dist/_expo/app-${HASH}.js.br`), "small");
  fs.writeFileSync(path.join(dir, "dist/clip.mp4"), "0123456789");
  server = spawn(process.execPath, ["server.js"], { cwd: dir, env: { ...process.env, PORT: "0" } });
  port = await new Promise<number>((resolve, reject) => {
    server.stdout?.on("data", (d) => {
      const m = /port (\d+)/.exec(String(d));
      if (m) resolve(Number(m[1]));
    });
    server.stderr?.on("data", (d) => reject(new Error(String(d))));
  });
});

afterAll(() => {
  server?.kill();
  fs.rmSync(dir, { recursive: true, force: true });
});

it.each(["/", "/join/1BD3F0", "/auth-callback?code=abc", "/privacy"])("opens the app at %s", async (url) => {
  const r = await get(url);
  expect(r.status).toBe(200);
  expect(r.body).toContain("app");
  expect(r.headers["cache-control"]).toBe("no-cache");
});

it("sends www to the main address and keeps the rest of the link", async () => {
  const r = await get("/join/1BD3F0?x=1", { Host: "www.app.muslimpromax.app" });
  expect(r.status).toBe(301);
  expect(r.headers.location).toBe("https://app.muslimpromax.app/join/1BD3F0?x=1");
});

it("never redirects www to another website", async () => {
  const r = await get("//example.org/x", { Host: "www.app.muslimpromax.app" });
  expect(new URL(r.headers.location ?? "").host).toBe("app.muslimpromax.app");
});

it("answers a missing file with 404, not the app", async () => {
  expect((await get("/_expo/old.js")).status).toBe(404);
});

it("cannot be talked into reading files outside the build", async () => {
  for (const url of ["/../secret.txt", "/%2e%2e/secret.txt", "/..%2fsecret.txt"]) {
    expect((await get(url)).body).not.toContain("secret");
  }
});

it("sends the compressed copy only to browsers that take it", async () => {
  const url = `/_expo/app-${HASH}.js`;
  expect((await get(url, { "Accept-Encoding": "gzip, br" })).headers["content-encoding"]).toBe("br");
  const plain = await get(url);
  expect(plain.body).toBe("plain");
  expect(plain.headers["cache-control"]).toContain("immutable");
});

it("sends part of a video, which Safari needs to play it", async () => {
  const r = await get("/clip.mp4", { Range: "bytes=2-4" });
  expect(r.status).toBe(206);
  expect(r.body).toBe("234");
});

it("accepts only reading", async () => {
  expect((await get("/", {}, "POST")).status).toBe(405);
});
