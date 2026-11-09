import { AsyncLocalStorage } from "node:async_hooks";
import path from "node:path";
import fs from "node:fs";
import pg from "pg";

// ===== Kết nối PostgreSQL =====
export const DATA_DIR = process.env.DATA_DIR || path.join(import.meta.dirname, "..", "data");
export const MEDIA_DIR = path.join(DATA_DIR, "media");
fs.mkdirSync(MEDIA_DIR, { recursive: true });

// BIGINT/NUMERIC → number (VND và đánh giá nằm trong miền an toàn của số JS); DATE giữ dạng chuỗi YYYY-MM-DD
pg.types.setTypeParser(20, (v) => Number(v));
pg.types.setTypeParser(1700, (v) => Number(v));
pg.types.setTypeParser(1082, (v) => v);

if (!process.env.DATABASE_URL) {
  console.error("Thiếu DATABASE_URL (vd. postgres://user:pass@localhost:5432/zenith). Xem .env.example");
  process.exit(1);
}
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: Number(process.env.PG_POOL_MAX) || 10 });
pool.on("error", (e) => console.error("Lỗi kết nối PostgreSQL ngoài giao dịch:", e.message));

// Giao dịch dùng AsyncLocalStorage: mọi db.q() bên trong tx() tự dùng chung một kết nối
const als = new AsyncLocalStorage();
const exec = () => als.getStore() || pool;
export const db = {
  q: async (text, params) => (await exec().query(text, params)).rows,
  one: async (text, params) => (await exec().query(text, params)).rows[0] ?? null,
  run: async (text, params) => (await exec().query(text, params)).rowCount,
};
export async function tx(fn) {
  if (als.getStore()) return fn(); // đã ở trong giao dịch
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await als.run(client, fn);
    await client.query("COMMIT");
    return result;
  } catch (e) {
    try { await client.query("ROLLBACK"); } catch { /* kết nối đã đóng */ }
    throw e;
  } finally {
    client.release();
  }
}

// ===== Phiên bản dữ liệu theo bộ sưu tập (cho đồng bộ thay đổi) =====
export const touch = (key) =>
  db.run("INSERT INTO data_versions (key, updated_at) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET updated_at = EXCLUDED.updated_at", [key, Date.now()]);
// Tuần tự (không Promise.all): trong giao dịch chỉ có một kết nối, truy vấn song song trên nó là sai/lỗi thời
export const touchMany = async (keys) => { for (const k of keys) await touch(k); };
export const changedKeys = async (since) => (await db.q("SELECT key FROM data_versions WHERE updated_at > $1", [since])).map((r) => r.key);

// Múi giờ tính "ngày" (điểm danh, độ hot): mặc định giờ Việt Nam
export const APP_TZ = process.env.APP_TZ || "Asia/Ho_Chi_Minh";
export const dayOf = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: APP_TZ });
export const monthOf = (d = new Date()) => dayOf(d).slice(0, 7);
