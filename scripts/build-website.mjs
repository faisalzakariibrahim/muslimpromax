/**
 * Builds the web app and puts everything the website host needs in
 * dist-website/: the exported app, compressed copies, and the small server.
 * The "test" workflow publishes that folder to the `website` branch.
 */
import { execFileSync } from "node:child_process";
import { cpSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { brotliCompressSync, constants } from "node:zlib";

const OUT = "dist-website";
rmSync(OUT, { recursive: true, force: true });
execFileSync("npx", ["expo", "export", "-p", "web", "--clear", "--output-dir", `${OUT}/dist`], { stdio: "inherit" });

let count = 0;
for (const e of readdirSync(`${OUT}/dist`, { recursive: true, withFileTypes: true })) {
  if (!e.isFile() || ![".js", ".css", ".html", ".json", ".svg", ".ttf"].includes(extname(e.name))) continue;
  const file = join(e.parentPath, e.name);
  const raw = readFileSync(file);
  writeFileSync(`${file}.br`, brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 10, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }));
  count++;
}
for (const f of ["server.js", "package.json"]) cpSync(`website/${f}`, `${OUT}/${f}`);
console.log(`Website ready in ${OUT}/ (${count} files compressed)`);
