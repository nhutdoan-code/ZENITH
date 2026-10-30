import fs from "node:fs";
import path from "node:path";
import { pool } from "./db.js";

// Chạy các file migrations/NNN_*.sql chưa áp dụng, theo thứ tự, mỗi file trong một giao dịch.
// Dùng advisory lock để nhiều tiến trình khởi động cùng lúc không chạy trùng.
export async function migrate({ log = console.log } = {}) {
  const dir = path.join(import.meta.dirname, "..", "migrations");
  const files = fs.readdirSync(dir).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock(727274)");
    await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    const done = new Set((await client.query("SELECT version FROM schema_migrations")).rows.map((r) => r.version));
    let applied = 0;
    for (const f of files) {
      if (done.has(f)) continue;
      const sql = fs.readFileSync(path.join(dir, f), "utf8");
      try {
        await client.query("BEGIN");
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [f]);
        await client.query("COMMIT");
        log(`✓ migration ${f}`);
        applied++;
      } catch (e) {
        await client.query("ROLLBACK");
        throw new Error(`Migration ${f} thất bại: ${e.message}`);
      }
    }
    return applied;
  } finally {
    await client.query("SELECT pg_advisory_unlock(727274)").catch(() => {});
    client.release();
  }
}
