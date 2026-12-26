import assert from "node:assert/strict";
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  chmodSync,
  readdirSync,
  renameSync,
  utimesSync,
  existsSync,
  lstatSync,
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
if (existsSync(dist)) {
  assert(
    lstatSync(dist).isDirectory(),
    "Refuse to replace non-directory output",
  );
  rmSync(dist, { recursive: true });
}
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
// Retain full license texts alongside esbuild's per-module notices.
const noticeFile = "app.js.LEGAL.txt";
const notices = [readFileSync(resolve(dist, noticeFile), "utf8")];
for (const name of [
  "react",
  "react-dom",
  "scheduler",
  "three",
  "lucide-react",
]) {
  notices.push(
    name +
      "\n" +
      readFileSync(resolve("local/node_modules", name, "LICENSE"), "utf8"),
  );
}
write(noticeFile, notices.join("\n\n"));
const file = "delivery/harvexi-review.zip";
// Keep the approved archive reproducible. Do not depend on local time,
// the build machine's umask, or the order returned by the filesystem.
const entries = readdirSync(dist, { recursive: true })
  .filter((path) => {
    const item = lstatSync(resolve(dist, path));
    assert(item.isDirectory() || item.isFile(), "Unexpected file type");
    return item.isFile();
  })
  .sort();
assert.equal(entries.length, 28);
const epoch = new Date("2000-01-01T00:00:00Z");
for (const path of entries) {
  const target = resolve(dist, path);
  chmodSync(target, 0o644);
  utimesSync(target, epoch, epoch);
}
const pending = "harvexi-review-" + process.pid + ".zip";
const temporary = resolve("delivery", pending);
assert(!existsSync(temporary), "Unfinished archive already exists");
try {
  execFileSync("zip", ["-q", "-X", "../" + pending, "-@"], {
    cwd: dist,
    input: entries.join("\n") + "\n",
    env: { ...process.env, TZ: "UTC", ZIPOPT: "" },
  });
  execFileSync("unzip", ["-tq", temporary]);
  renameSync(temporary, file);
} finally {
  rmSync(temporary, { force: true });
}
console.log(file, statSync(file).size, "bytes · demo only");
console.log(
  "SHA-256",
  createHash("sha256").update(readFileSync(file)).digest("hex"),
);
