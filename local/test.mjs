import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { createServer } from "node:net";
const dir = mkdtempSync(tmpdir() + "/harvexi-");
const socket = createServer();
socket.listen(0, "127.0.0.1");
await once(socket, "listening");
const port = socket.address().port;
socket.close();
await once(socket, "close");
let child;
async function start() {
  child = spawn(process.execPath, ["local/server.mjs"], {
    env: { HV_PORT: String(port), HV_DB: dir + "/test.sqlite" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await Promise.race([
    once(child.stdout, "data"),
    once(child, "exit").then(() => {
      throw Error("Startup failed");
    }),
  ]);
}
async function stop() {
  if (child?.exitCode === null && !child.killed) {
    child.kill();
    await once(child, "exit");
  }
}
async function request(path, status = 200, body, origin) {
  const resp = await fetch("http://127.0.0.1:" + port + path, {
    method: body ? "POST" : "GET",
    body: body && JSON.stringify(body),
    headers: {
      "Content-Type": "application/json",
      ...(origin ? { Origin: origin } : {}),
    },
  });
  assert.equal(resp.status, status, path);
  return resp.headers.get("Content-Type").includes("application/json")
    ? resp.json()
    : resp.arrayBuffer();
}
const base = "/api/v1/";
try {
  await start();
  for (const p of [
    "/",
    "/dashboard/fields/map",
    "/sources.html",
    "/app.js",
    "/app.css",
    "/dem.bin",
    "/media/orbit.webp",
    "/media/features-2x2.webp",
    "/media/root-scanner.webp",
    "/fonts/HNoto700.ttf",
    "/fonts/HInter400.ttf",
  ])
    assert.ok((await request(p)).byteLength);
  assert.deepEqual(await request(base + "status"), {
    mode: "local",
    provider: "SQLite",
    fields: 3,
    scenes: 21,
    visits: 0,
  });
  let count = 0;
  for (const field of await request(base + "fields")) {
    const obs = await request(base + "fields/" + field.id + "/observations");
    assert.equal(obs.length, 7);
    for (const o of obs) {
      assert.ok((await request("/" + o.photo)).byteLength);
      assert.equal("NDRE" in o.layers, o.scene.startsWith("S2"));
      for (const layer of Object.values(o.layers)) {
        const s = layer.summary;
        assert.ok(
          s.validPixels > 0 &&
            s.coverage > 0 &&
            s.coverage <= 1 &&
            s.min <= s.mean &&
            s.mean <= s.max,
        );
        count++;
      }
    }
  }
  assert.equal(count, 120);
  const row = {
    field: "demo-1",
    scene: "S2A_14SKG_20240618_0_L2A",
    u: 566,
    v: 395,
    layer: "NDVI",
    note: "حفظ محلي",
  };
  for (const item of [
    { field: "demo-9" },
    { u: 0 },
    { note: " " },
    { scene: "x" },
    { layer: "x" },
  ])
    await request(base + "visits", 422, { ...row, ...item });
  await request(base + "visits", 403, row, "https://example.org");
  await request("/local/monitor.sqlite", 404);
  await request("/.env", 404);
  await request(base + "visits", 201, row);
  await stop();
  await start();
  const visits = await request(base + "fields/demo-1/visits");
  assert.equal(visits.length, 1);
  assert.equal(visits[0].note, row.note);
  assert.equal((await request(base + "fields/demo-2/visits")).length, 0);
  console.log(
    "PASS · 21 observations · 120 layers · static assets · visit validation, isolation and persistence",
  );
} finally {
  await stop();
  rmSync(dir, { recursive: true, force: true });
}
