// Máy chủ nhỏ của Zenith Books: lưu toàn bộ dữ liệu vào cơ sở dữ liệu SQLite (server/data/zenith.db).
// API dạng key–value: mỗi "key" là một bộ dữ liệu (sách, đơn hàng, truyện, Znit, ...).
// LƯU Ý: đây là bản DEMO — chưa có đăng nhập phía máy chủ, mật khẩu chưa băm.
// Trước khi chạy thật cần: băm mật khẩu, xác thực/phiên đăng nhập, phân quyền theo vai trò, kiểm tra dữ liệu.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

const PORT = Number(process.env.PORT) || 3001;
const dataDir = path.join(import.meta.dirname, "data");
fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, "zenith.db"));
db.pragma("journal_mode = WAL");
db.exec(`CREATE TABLE IF NOT EXISTS kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
)`);
const qAll = db.prepare("SELECT key, value FROM kv");
const qSince = db.prepare("SELECT key, value FROM kv WHERE updated_at > ?");
const qUpsert = db.prepare(
  "INSERT INTO kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
);
const qDelete = db.prepare("DELETE FROM kv WHERE key = ?");

const KEY_RE = /^zenith_[A-Za-z0-9_:.\-]{1,120}$/;
const MAX_BODY = 15 * 1024 * 1024;

function toState(rows) {
  const state = {};
  for (const r of rows) {
    try { state[r.key] = JSON.parse(r.value); } catch { /* bỏ qua bản ghi hỏng */ }
  }
  return state;
}
function send(res, code, body) {
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,PUT,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error("too_large")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (req.method === "OPTIONS") return send(res, 204, {});
  try {
    if (url.pathname === "/api/health") return send(res, 200, { ok: true, time: Date.now() });
    if (url.pathname === "/api/state" && req.method === "GET") {
      return send(res, 200, { state: toState(qAll.all()), time: Date.now() });
    }
    if (url.pathname === "/api/changes" && req.method === "GET") {
      const since = Number(url.searchParams.get("since")) || 0;
      return send(res, 200, { state: toState(qSince.all(since)), time: Date.now() });
    }
    const m = url.pathname.match(/^\/api\/state\/(.+)$/);
    if (m) {
      const key = decodeURIComponent(m[1]);
      if (!KEY_RE.test(key)) return send(res, 400, { error: "invalid_key" });
      if (req.method === "PUT") {
        const body = JSON.parse(await readBody(req));
        qUpsert.run(key, JSON.stringify(body.value), Date.now());
        return send(res, 200, { ok: true });
      }
      if (req.method === "DELETE") {
        qDelete.run(key);
        return send(res, 200, { ok: true });
      }
    }
    send(res, 404, { error: "not_found" });
  } catch (e) {
    send(res, e.message === "too_large" ? 413 : 400, { error: e.message });
  }
});

server.listen(PORT, () => {
  console.log(`Zenith Books server đang chạy: http://localhost:${PORT}  (DB: server/data/zenith.db)`);
});
