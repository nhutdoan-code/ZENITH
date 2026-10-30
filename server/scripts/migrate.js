import { migrate } from "../lib/migrate.js";
import { pool } from "../lib/db.js";
const n = await migrate();
console.log(n ? `Đã áp dụng ${n} migration.` : "Schema đã mới nhất.");
await pool.end();
