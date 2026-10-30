// Chuyển dữ liệu từ bản SQLite cũ (zenith.db của phiên bản ≤ 2.0) sang PostgreSQL.
//   DATABASE_URL=postgres://... node scripts/import-sqlite.js /đường/dẫn/zenith.db
// - Chạy migration trước; mật khẩu giữ nguyên (đã băm); phiên đăng nhập cũ bị bỏ (người dùng đăng nhập lại).
// - Bản ghi con thiếu bản ghi cha (vd. chương của truyện đã xoá) được bỏ qua và liệt kê, không làm hỏng cả lần import.
import { db, pool, tx, dayOf } from "../lib/db.js";
import { migrate } from "../lib/migrate.js";
import * as R from "../lib/repos.js";

const file = process.argv[2];
if (!file) { console.error("Cách dùng: node scripts/import-sqlite.js <zenith.db>"); process.exit(1); }
let Database;
try { Database = (await import("better-sqlite3")).default; } catch { console.error("Cần cài better-sqlite3 để đọc SQLite: npm install better-sqlite3 (trong thư mục server)"); process.exit(1); }

const src = new Database(file, { readonly: true, fileMustExist: true });
const has = (t) => !!src.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t);
const kv = (k) => { const r = has("kv") && src.prepare("SELECT value FROM kv WHERE key=?").get(k); try { return r ? JSON.parse(r.value) : null; } catch { return null; } };
const report = {};
const skipped = [];
const count = (name, n = 1) => { report[name] = (report[name] || 0) + n; };
const skip = (what, id, why) => skipped.push(`${what} ${id}: ${why}`);

await migrate({ log: () => {} });
const existing = (await db.one("SELECT COUNT(*) AS n FROM users")).n;
if (existing > 0 && !process.argv.includes("--merge")) {
  console.error(`DB đích đã có ${existing} người dùng. Thêm --merge nếu muốn nhập thêm (bản ghi trùng id sẽ được cập nhật).`);
  process.exit(1);
}

await tx(async () => {
  // --- Người dùng ---
  const userIds = new Set();
  if (has("users")) {
    for (const u of src.prepare("SELECT * FROM users").all()) {
      let data = {}; try { data = JSON.parse(u.data || "{}"); } catch { /* hồ sơ hỏng → bỏ qua phần data */ }
      const n = await db.run(
        `INSERT INTO users (id, email, password_hash, role, email_verified_at, created_at, data) VALUES ($1,$2,$3,$4,now(),$5,$6)
         ON CONFLICT DO NOTHING`, [u.id, u.email.toLowerCase(), u.password_hash, u.role === "admin" ? "admin" : "customer", new Date(u.created_at), JSON.stringify(data)]);
      userIds.add(u.id);
      n ? count("users") : skip("user", u.id, "trùng email hoặc id");
    }
  }
  const uid = (id) => (userIds.has(id) ? id : null);

  // --- Sách, voucher, flash sale ---
  const bookIds = new Set();
  for (const b of kv("zenith_books") || []) { await R.books.save(b); bookIds.add(String(b.id)); count("books"); }
  for (const v of kv("zenith_vouchers") || []) { await R.vouchers.save(v); count("vouchers"); }
  const fs = kv("zenith_flash_sale");
  if (fs && Array.isArray(fs.items)) { await R.flashSale.save(fs); count("flash_sale_items", fs.items.filter((i) => bookIds.has(String(i.bookId))).length); }

  // --- Truyện cộng đồng ---
  const storyIds = new Set(), chapterIds = new Set();
  for (const s of kv("zenith_stories") || []) { await R.stories.save({ ...s, authorId: uid(s.authorId) }); storyIds.add(s.id); count("stories"); }
  for (const c of kv("zenith_story_chapters") || []) {
    if (!storyIds.has(c.storyId)) { skip("chapter", c.id, "truyện không tồn tại"); continue; }
    await R.chapters.save({ vip: false, vipPrice: 20, rejectReason: "", ...c }); chapterIds.add(c.id); count("chapters");
  }
  for (const c of kv("zenith_story_comments") || []) {
    if (!chapterIds.has(c.chapterId)) { skip("story_comment", c.id, "chương không tồn tại"); continue; }
    await R.storyComments.save({ editedAt: null, ...c, userId: uid(c.userId) }); count("story_comments");
  }
  for (const l of kv("zenith_story_likes") || []) { if (userIds.has(l.userId)) { await R.storyLikes.save(l); count("story_likes"); } else skip("story_like", l.key, "người dùng không tồn tại"); }
  for (const f of kv("zenith_story_follows") || []) {
    if (userIds.has(f.userId) && userIds.has(f.authorId) && f.userId !== f.authorId) { await R.storyFollows.save(f); count("story_follows"); } else skip("story_follow", `${f.userId}->${f.authorId}`, "không hợp lệ");
  }

  // --- Đánh giá, đơn hàng, yêu thích, thư ---
  for (const r of kv("zenith_reviews") || []) {
    if (!bookIds.has(String(r.bookId))) { skip("review", r.id, "sách không tồn tại"); continue; }
    await R.reviews.save({ ...r, userId: uid(r.userId) }); count("reviews");
  }
  for (const o of kv("zenith_orders") || []) {
    await R.orders.insert({ ...o, userId: uid(o.userId), status: o.status || "pending", paymentMethod: o.paymentMethod || "cod", discount: o.discount || 0, shippingFee: o.shippingFee ?? 0, voucherCode: o.voucherCode || null });
    await db.run("INSERT INTO payments (id, order_id, user_id, provider, method, amount, status, transaction_id) VALUES ($1,$2,$3,'manual',$4,$5,'PENDING',$6)", [`pay_${o.id}`, o.id, uid(o.userId), o.paymentMethod || "cod", o.total, `imp_${o.id}`]);
    count("orders");
  }
  for (const [userId, ids] of Object.entries(kv("zenith_wishlist") || {})) {
    if (userIds.has(userId) && Array.isArray(ids)) { await R.wishlist.saveFor(userId, ids); count("wishlist_users"); }
  }
  for (const m of kv("zenith_mails") || []) { if (userIds.has(m.userId)) { await R.mails.save(m); count("mails"); } else skip("mail", m.id, "người dùng không tồn tại"); }

  // --- Sách nói ---
  const audioIds = new Set();
  for (const a of kv("zenith_audiobooks") || []) {
    await R.audiobooks.save({ ...a, parts: (a.parts || []).map((p, i) => ({ ...p, id: p.id || `ap_imp_${a.id}_${i}` })) });
    await db.run("UPDATE audiobooks SET plays = $2 WHERE id = $1", [a.id, a.plays || 0]); audioIds.add(a.id); count("audiobooks");
  }
  for (const l of kv("zenith_audio_likes") || []) { if (userIds.has(l.userId) && audioIds.has(l.bookId)) { await R.audioLikes.save(l); count("audio_likes"); } }
  for (const c of kv("zenith_audio_comments") || []) { if (audioIds.has(c.bookId)) { await R.audioComments.save({ editedAt: null, ...c, userId: uid(c.userId) }); count("audio_comments"); } }

  // --- Znit ---
  if (has("ledger")) {
    for (const l of src.prepare("SELECT * FROM ledger").all()) {
      if (!userIds.has(l.user_id)) { skip("ledger", l.id, "người dùng không tồn tại"); continue; }
      const n = await db.run("INSERT INTO point_transactions (id, user_id, delta, reason, unique_key, created_at, day) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING",
        [l.id, l.user_id, l.delta, l.reason, l.unique_key, new Date(l.created_at), l.day || dayOf(new Date(l.created_at))]);
      if (n) count("point_transactions");
    }
  }
  if (has("point_profiles")) {
    for (const p of src.prepare("SELECT * FROM point_profiles").all()) {
      if (!userIds.has(p.user_id)) continue;
      const d = JSON.parse(p.data || "{}");
      await db.run("INSERT INTO point_accounts (user_id, frame, owned_frames, vouchers, stmt_month) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (user_id) DO NOTHING",
        [p.user_id, !d.frame || d.frame === "none" ? "basic" : d.frame, d.ownedFrames || [], JSON.stringify(d.vouchers || []), d.stmtMonth || null]);
      if (d.checkin?.last) await db.run("INSERT INTO daily_checkins (user_id, day, streak_day, reward) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING", [p.user_id, d.checkin.last, Math.min(7, Math.max(1, d.checkin.streak || 1)), 50]);
      count("point_accounts");
    }
  }
  if (has("hot")) for (const h of src.prepare("SELECT * FROM hot").all()) { if (storyIds.has(h.story_id)) { await db.run("INSERT INTO hot_daily (story_id, day, n) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [h.story_id, h.day, h.n]); count("hot_daily"); } }
  if (has("reads")) for (const r of src.prepare("SELECT * FROM reads").all()) { if (userIds.has(r.user_id) && storyIds.has(r.story_id)) { await db.run("INSERT INTO story_reads (user_id, story_id, n) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [r.user_id, r.story_id, r.n]); count("story_reads"); } }
  if (has("unlocks")) for (const u of src.prepare("SELECT * FROM unlocks").all()) { if (userIds.has(u.user_id) && chapterIds.has(u.chapter_id)) { await db.run("INSERT INTO chapter_unlocks (user_id, chapter_id, created_at) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [u.user_id, u.chapter_id, new Date(u.created_at)]); count("chapter_unlocks"); } }
});

console.log("Đã nhập:", JSON.stringify(report));
if (skipped.length) console.log(`Bỏ qua ${skipped.length} bản ghi:\n  - ${skipped.slice(0, 30).join("\n  - ")}`);
src.close();
await pool.end();
