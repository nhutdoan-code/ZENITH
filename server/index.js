// Máy chủ nhỏ của Zenith Books: lưu toàn bộ dữ liệu vào cơ sở dữ liệu SQLite (server/data/zenith.db).
// API dạng key–value: mỗi "key" là một bộ dữ liệu (sách, đơn hàng, truyện, Znit, ...).
// LƯU Ý: đây là bản DEMO — chưa có đăng nhập phía máy chủ, mật khẩu chưa băm.
// Trước khi chạy thật cần: băm mật khẩu, xác thực/phiên đăng nhập, phân quyền theo vai trò, kiểm tra dữ liệu.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import Database from "better-sqlite3";

const PORT = Number(process.env.PORT) || 3001;
const dataDir = path.join(import.meta.dirname, "data");
fs.mkdirSync(dataDir, { recursive: true });
// Thư mục lưu file âm thanh (sách nói) do quản trị viên tải lên
const mediaDir = path.join(dataDir, "media");
fs.mkdirSync(mediaDir, { recursive: true });
const MIME = { ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".wav": "audio/wav", ".ogg": "audio/ogg", ".webm": "audio/webm" };
const MAX_MEDIA = 80 * 1024 * 1024;
const MEDIA_RE = /^[a-f0-9-]{36}\.(mp3|m4a|wav|ogg|webm)$/;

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
    "Access-Control-Allow-Methods": "GET,PUT,POST,DELETE,OPTIONS",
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

function readRaw(req, max) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > max) { reject(new Error("too_large")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

// Phát file âm thanh có hỗ trợ Range (tua nhanh trong trình phát)
function streamMedia(req, res, file) {
  const full = path.join(mediaDir, file);
  if (!fs.existsSync(full)) return send(res, 404, { error: "not_found" });
  const size = fs.statSync(full).size;
  const type = MIME[path.extname(file)] || "application/octet-stream";
  const range = req.headers.range;
  const base = { "Content-Type": type, "Accept-Ranges": "bytes", "Access-Control-Allow-Origin": "*" };
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    const start = m && m[1] ? parseInt(m[1], 10) : 0;
    const end = m && m[2] ? Math.min(parseInt(m[2], 10), size - 1) : size - 1;
    res.writeHead(206, { ...base, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": end - start + 1 });
    fs.createReadStream(full, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { ...base, "Content-Length": size });
    fs.createReadStream(full).pipe(res);
  }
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
    if (url.pathname === "/api/media" && req.method === "POST") {
      const name = url.searchParams.get("name") || "";
      const ext = path.extname(name).toLowerCase();
      if (!MIME[ext]) return send(res, 400, { error: "unsupported_type" });
      const buf = await readRaw(req, MAX_MEDIA);
      const file = `${crypto.randomUUID()}${ext}`;
      fs.writeFileSync(path.join(mediaDir, file), buf);
      return send(res, 200, { url: `/api/media/${file}` });
    }
    const mm = url.pathname.match(/^\/api\/media\/([^/]+)$/);
    if (mm && req.method === "GET") {
      if (!MEDIA_RE.test(mm[1])) return send(res, 400, { error: "invalid_file" });
      return streamMedia(req, res, mm[1]);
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
