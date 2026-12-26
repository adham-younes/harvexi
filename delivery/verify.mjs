import assert from "node:assert/strict";
import { readFileSync, readdirSync, lstatSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const archive = "delivery/harvexi-review.zip";
const dir = "delivery/dist/";
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const seed = readFileSync("local/seed.json");
assert.equal(
  digest(seed),
  "dc343c2ffa2f0be59215533313e91de735c79590c3079ca950bf2fd345e00470",
);
const fields = JSON.parse(seed);
const expected = new Set([
  "index.html",
  "dashboard/fields/map/index.html",
  "sources.html",
  "mark.svg",
  "app.js",
  "app.js.LEGAL.txt",
  "app.css",
  "dem.bin",
  "icon-license.txt",
  "fonts/HInter400.ttf",
  "fonts/HInter700.ttf",
  "fonts/HNoto400.ttf",
  "fonts/HNoto700.ttf",
  "fonts/NOTICES.txt",
  "sample/fields.json",
  "media/features-2x2.webp",
  "media/orbit.webp",
  "media/root-scanner.webp",
]);
const get = (f) => readFileSync(dir + f);
assert.deepEqual(get("index.html"), get("dashboard/fields/map/index.html"));
assert.deepEqual(
  JSON.parse(get("sample/fields.json")),
  fields.map(({ id, x, y, r, ha }) => ({ id, x, y, r, ha })),
);
let layers = 0,
  readings = 0;
for (const f of fields) {
  const name = "sample/fields/" + f.id + "/observations.json";
  expected.add(name);
  assert.deepEqual(JSON.parse(get(name)), f.history);
  for (const row of f.history) {
    expected.add(row.photo);
    for (const layer of Object.values(row.layers)) {
      const raw = Buffer.from(layer.values, "base64");
      assert.equal(raw.length, layer.w * layer.h * 2);
      let valid = 0,
        sum = 0;
      for (let i = 0; i < raw.length; i += 2) {
        const value = raw.readInt16LE(i);
        if (value === -32768) continue;
        valid++;
        sum += value;
      }
      const s = layer.summary;
      assert.equal(valid, s.validPixels);
      assert.ok(Math.abs(valid / s.insidePixels - s.coverage) < 1e-9);
      // The original observations were rounded to signed 1/10000 units for the browser.
      if (s.quality === "valid")
        assert.ok(Math.abs(sum / 10000 / valid - s.mean) <= 0.000051);
      else assert.equal(s.mean, null);
      layers++;
      readings += valid;
    }
  }
}
assert.equal(layers, 120);
assert.equal(expected.size, 28);
const dem = get("dem.bin");
assert.equal(dem.length, 256 * 256 * 4);
for (let i = 0; i < dem.length; i += 4)
  assert(Number.isFinite(dem.readFloatLE(i)));
const files = readdirSync(dir, { recursive: true })
  .filter((p) => !lstatSync(dir + p).isDirectory())
  .sort();
assert.deepEqual(files, Array.from(expected).sort());
const entries = execFileSync("unzip", ["-Z1", archive], { encoding: "utf8" })
  .trim()
  .split("\n");
assert.deepEqual(entries, files);
for (const name of files) {
  assert(lstatSync(dir + name).isFile(), name);
  const body = get(name);
  assert.ok(body.length > 0, name);
  const zipBody = execFileSync("unzip", ["-p", archive, name], {
    maxBuffer: 10 * 1024 * 1024,
  });
  assert.equal(digest(zipBody), digest(body), name);
  if (name.endsWith(".js") || name.endsWith(".html") || name.endsWith(".css")) {
    assert.doesNotMatch(
      body.toString(),
      /\.amplify\.app|adham-agritech\.com|localhost:\d+|127\.0\.0\.1:\d+|source-upload|monitor\.sqlite/i,
      name,
    );
  }
}
console.log(
  "PASS · %d files · %d layers · %d valid readings · archive matches static site",
  files.length,
  layers,
  readings,
);
console.log("SHA-256", digest(readFileSync(archive)));
