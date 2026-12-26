import assert from "node:assert/strict";
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
  existsSync,
  rmSync,
  statSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
const dist = "delivery/dist";
const fields = JSON.parse(readFileSync("local/seed.json", "utf8"));
assert.equal(fields.length, 3);
const hash = createHash("sha256")
  .update(readFileSync("local/seed.json"))
  .digest("hex");
assert.equal(
  hash,
  "dc343c2ffa2f0be59215533313e91de735c79590c3079ca950bf2fd345e00470",
  "Only reviewed public fixtures may be packaged",
);
if (existsSync(dist)) rmSync(dist, { recursive: true });
function write(name, data) {
  mkdirSync(dirname(dist + "/" + name), { recursive: true });
  writeFileSync(dist + "/" + name, data);
}
for (const file of [
  "index.html",
  "sources.html",
  "app.css",
  "dem.bin",
  "mark.svg",
  "fonts/HInter400.ttf",
  "fonts/HInter700.ttf",
  "fonts/HNoto400.ttf",
  "fonts/HNoto700.ttf",
  "fonts/NOTICES.txt",
  "media/features-2x2.webp",
  "media/orbit.webp",
  "media/root-scanner.webp",
])
  write(file, readFileSync("preview/" + file));
write("dashboard/fields/map/index.html", readFileSync("preview/index.html"));
write("icon-license.txt", readFileSync("local/icon-license.txt"));
write(
  "sample/fields.json",
  JSON.stringify(fields.map(({ id, x, y, r, ha }) => ({ id, x, y, r, ha }))),
);
for (const field of fields) {
  assert.match(field.id, /^demo-[123]$/);
  assert.equal(field.history.length, 7);
  write(
    "sample/fields/" + field.id + "/observations.json",
    JSON.stringify(field.history),
  );
  for (const obs of field.history) {
    assert.match(obs.photo, /^media\/(?:\d+\.webp|L\d+\.png)$/);
    write(obs.photo, readFileSync("preview/" + obs.photo));
  }
}
execFileSync(
  "local/node_modules/.bin/esbuild",
  [
    "local/main.jsx",
    "--bundle",
    "--minify",
    "--outfile=" + dist + "/app.js",
    '--define:process.env.NODE_ENV="production"',
    '--define:process.env.NEXT_PUBLIC_HARVEXI_ARCHIVE="1"',
    "--legal-comments=external",
  ],
  { env: { ...process.env, NODE_PATH: resolve("local/node_modules") } },
);
const file = "delivery/harvexi-review.zip";
if (existsSync(file)) rmSync(file);
execFileSync("zip", ["-q", "-r", "-X", "../harvexi-review.zip", "."], {
  cwd: dist,
});
console.log(file, statSync(file).size, "bytes · demo only");
