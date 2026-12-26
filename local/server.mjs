import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
const home = fileURLToPath(new URL("../", import.meta.url));
const db = new DatabaseSync(process.env.HV_DB || home + "local/monitor.sqlite");
const port = Number(process.env.HV_PORT || 8735);
const seed = readFileSync(home + "local/seed.json");
const version = createHash("sha256").update(seed).digest("hex");
db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS fields(id TEXT PRIMARY KEY,x REAL,y REAL,r REAL,ha REAL);
CREATE TABLE IF NOT EXISTS observations(field TEXT REFERENCES fields,scene TEXT,acquired TEXT,body TEXT,PRIMARY KEY(field,scene));
CREATE TABLE IF NOT EXISTS visits(id INTEGER PRIMARY KEY,field TEXT,scene TEXT,layer TEXT,u REAL,v REAL,note TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(field,scene) REFERENCES observations(field,scene));
CREATE TABLE IF NOT EXISTS provenance(hash TEXT PRIMARY KEY);`);
if (!db.prepare("SELECT 1 FROM provenance WHERE hash=?").get(version)) {
  if (db.prepare("SELECT 1 FROM provenance").get())
    throw Error(
      "Dataset changed. Review the migration and preserve visit history.",
    );
  db.exec("BEGIN");
  for (const f of JSON.parse(seed)) {
    db.prepare("INSERT INTO fields VALUES(?,?,?,?,?)").run(
      f.id,
      f.x,
      f.y,
      f.r,
      f.ha,
    );
    for (const obs of f.history)
      db.prepare("INSERT INTO observations VALUES(?,?,?,?)").run(
        f.id,
        obs.scene,
        obs.date,
        JSON.stringify(obs),
      );
  }
  db.prepare("INSERT INTO provenance VALUES(?)").run(version);
  db.exec("COMMIT");
}
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".webp": "image/webp",
  ".png": "image/png",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
  ".bin": "application/octet-stream",
  ".svg": "image/svg+xml",
};
const server = createServer(async (req, res) => {
  function send(status, payload, mime = "application/json; charset=utf-8") {
    res.writeHead(status, {
      "Content-Type": mime,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        "default-src 'none'; img-src 'self' data:; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    });
    res.end(Buffer.isBuffer(payload) ? payload : JSON.stringify(payload));
  }
  try {
    const host = req.headers.host;
    if (
      !["127.0.0.1:" + port, "localhost:" + port].includes(host) ||
      (req.headers.origin && req.headers.origin !== "http://" + host)
    )
      return send(403, { error: "local only" });
    const url = new URL(req.url, "http://" + host),
      p = url.pathname;
    if (req.method === "GET") {
      if (p === "/api/v1/fields")
        return send(200, db.prepare("SELECT * FROM fields ORDER BY id").all());
      if (p === "/api/v1/status")
        return send(200, {
          mode: "local",
          provider: "SQLite",
          ...db
            .prepare(
              "SELECT (SELECT count(*) FROM fields) fields, (SELECT count(*) FROM observations) scenes,(SELECT count(*) FROM visits) visits",
            )
            .get(),
        });
      const match = p.match(
        /^\/api\/v1\/fields\/(demo-\d+)\/(observations|visits)$/,
      );
      if (match) {
        if (!db.prepare("SELECT id FROM fields WHERE id=?").get(match[1]))
          return send(404, { error: "field" });
        return send(
          200,
          match[2] === "observations"
            ? db
                .prepare(
                  "SELECT body FROM observations WHERE field=? ORDER BY acquired",
                )
                .all(match[1])
                .map((o) => JSON.parse(o.body))
            : db
                .prepare("SELECT * FROM visits WHERE field=? ORDER BY id DESC")
                .all(match[1]),
        );
      }
      const file = ["/", "/dashboard/fields/map"].includes(p)
        ? "/index.html"
        : p;
      if (
        /^\/(index\.html|sources\.html|app\.js|app\.css|mark\.svg|dem\.bin|(media|fonts)\/[a-zA-Z0-9_-]+\.(webp|png|woff2|ttf))$/.test(
          file,
        )
      ) {
        try {
          return send(
            200,
            readFileSync(home + "preview" + file),
            types[extname(file)],
          );
        } catch {
          return send(404, { error: "missing asset" });
        }
      }
    }
    if (req.method === "POST" && p === "/api/v1/visits") {
      if (req.headers["content-type"] !== "application/json")
        return send(415, { error: "JSON only" });
      let s = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        s += chunk;
        if (s.length > 8192) return send(413, { error: "size" });
      }
      const { field, scene, layer, u, v, note } = JSON.parse(s) ?? {};
      if (
        ![field, scene, layer, note].every((x) => typeof x === "string") ||
        !note.trim() ||
        note.length > 1000 ||
        ![u, v].every(Number.isFinite)
      )
        return send(422, { error: "invalid visit" });
      const row = db
        .prepare(
          "SELECT x,y,r,body FROM fields f JOIN observations o ON o.field=f.id WHERE f.id=? AND o.scene=?",
        )
        .get(field, scene);
      if (
        !row ||
        Math.hypot(u - row.x, v - row.y) > row.r ||
        !Object.hasOwn(JSON.parse(row.body).layers, layer)
      )
        return send(422, { error: "scope" });
      const id = db
        .prepare(
          "INSERT INTO visits(field,scene,layer,u,v,note) VALUES(?,?,?,?,?,?)",
        )
        .run(field, scene, layer, u, v, note.trim()).lastInsertRowid;
      return send(201, db.prepare("SELECT * FROM visits WHERE id=?").get(id));
    }
    send(404, { error: "not found" });
  } catch (e) {
    send(e instanceof SyntaxError ? 400 : 500, { error: "request failed" });
  }
});
server.listen(port, "127.0.0.1", () =>
  console.log("Harvexi local http://127.0.0.1:" + port),
);
process.on("SIGTERM", () => {
  server.close();
  db.close();
});
