import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
// Kiểm thử tích hợp API trên PostgreSQL THẬT. Cách chạy: TEST_DATABASE_URL=postgres://user:pass@localhost:5432/zenith_test npm run test:api
// (DB này sẽ bị XOÁ SẠCH mỗi lần chạy — tuyệt đối không trỏ vào DB thật.)
const ROOT = path.join(import.meta.dirname, "..");
const PORT = 3111, DATA = path.join(import.meta.dirname, ".tmp-data");
const DB_URL = process.env.TEST_DATABASE_URL;
process.env.VNPAY_TMN_CODE = "TESTTMN"; process.env.VNPAY_HASH_SECRET = "testsecret-123"; // để test tự ký giống VNPay
if (!DB_URL || !/test/i.test(DB_URL)) { console.error("Đặt TEST_DATABASE_URL trỏ tới một DB có chữ \"test\" trong tên."); process.exit(1); }
fs.rmSync(DATA, { recursive: true, force: true });
{ const c = new pg.Client({ connectionString: DB_URL }); await c.connect(); await c.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;"); await c.end(); }
const srv = spawn("node", ["index.js"], { cwd: ROOT, env: { ...process.env, PORT, DATA_DIR: DATA, SEED_DEMO: "1", DATABASE_URL: DB_URL, RATE_REGISTER_MAX: "1000", RATE_ORDER_MAX: "1000", RATE_PUT_MAX: "5000", PAYMENT_MOCK: "1", VNPAY_TMN_CODE: "TESTTMN", VNPAY_HASH_SECRET: "testsecret-123", PUBLIC_URL: "http://localhost:5173", BANK_NAME: "TestBank", BANK_ACCOUNT_NO: "0123456789", BANK_ACCOUNT_NAME: "ZENITH" }, stdio: ["ignore", "pipe", "pipe"] });
let logs = ""; srv.stdout.on("data", (d) => (logs += d)); srv.stderr.on("data", (d) => (logs += d));
await new Promise((r) => setTimeout(r, 4000));
const base = `http://localhost:${PORT}`;
const J = () => ({ cookie: "" });
async function call(jar, method, path, body, extra = {}) {
  const headers = { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(jar.cookie ? { Cookie: jar.cookie } : {}), ...extra };
  const res = await fetch(base + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  (res.headers.getSetCookie?.() || []).forEach((c) => { const kv = c.split(";")[0]; jar.cookie = kv.endsWith("=") ? "" : kv; });
  let data = null; try { data = await res.json(); } catch { /* không phải JSON */ }
  return { status: res.status, data };
}
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; if (!c) console.log("✗ FAIL", n, x); };
const anon = J(), admin = J(), cust = J(), author = J();

let b = (await call(anon, "GET", "/api/bootstrap")).data;
ok("ẩn danh không lộ voucher/mật khẩu", b.me === null && b.state.zenith_vouchers.length === 0 && !JSON.stringify(b.state).includes("scrypt"));
ok("có 31 sách + 3 truyện", b.state.zenith_books.length >= 31 && b.state.zenith_stories.length === 3);
ok("chương chờ duyệt không lộ", !b.state.zenith_story_chapters.some((c) => c.id === "chap_seed_3"));
ok("đăng nhập sai → 401", (await call(anon, "POST", "/api/auth/login", { email: "admin@zenith.com", password: "sai" })).status === 401);
ok("admin đăng nhập", (await call(admin, "POST", "/api/auth/login", { email: "admin@zenith.com", password: "admin123" })).data.user.role === "admin");
ok("mật khẩu ngắn → 400", (await call(J(), "POST", "/api/auth/register", { name: "A", email: "a@x.com", password: "123" })).status === 400);
let r = await call(cust, "POST", "/api/auth/register", { name: "Khách Test", email: "khach@test.com", password: "matkhau123" });
const custId = r.data.user.id;
ok("đăng ký + đăng nhập", r.status === 200);
ok("trùng email → 409", (await call(J(), "POST", "/api/auth/register", { name: "B", email: "KHACH@test.com", password: "matkhau123" })).status === 409);

const book0 = (await call(cust, "GET", "/api/bootstrap")).data.state.zenith_books[0];
r = await call(cust, "PUT", "/api/state/zenith_books", { ops: { upsert: [{ ...book0, price: 1 }] } });
ok("khách KHÔNG sửa được giá", r.data.value.find((x) => x.id === book0.id).price === book0.price);
r = await call(admin, "PUT", "/api/state/zenith_books", { ops: { upsert: [{ ...book0, price: book0.price + 1000 }] } });
ok("admin sửa được giá", r.data.value.find((x) => x.id === book0.id).price === book0.price + 1000);
r = await call(cust, "PUT", "/api/state/zenith_orders", { ops: { upsert: [{ id: "FAKE", userId: custId, total: 0, status: "delivered", items: [] }] } });
ok("khách KHÔNG tự tạo đơn", !r.data.value.some((o) => o.id === "FAKE"));
ok("khoá chỉ-đọc → 403", (await call(cust, "PUT", "/api/state/zenith_story_hot", { value: [] })).status === 403);
r = await call(cust, "PUT", "/api/state/zenith_stories", { ops: { upsert: [{ id: "x1", authorId: custId, title: "Lậu", synopsis: "a", genres: ["fantasy"] }] } });
ok("chưa là tác giả KHÔNG đăng truyện", !r.data.value.some((s) => s.id === "x1"));
ok("chưa đăng nhập không ghi được", (await call(anon, "PUT", "/api/state/zenith_wishlist", { value: {} })).status === 401);

const price = book0.price + 1000, stock0 = book0.stock;
const cu = { name: "K", phone: "090", address: "1 A", city: "HCM" };
r = await call(cust, "POST", "/api/orders", { items: [{ id: book0.id, qty: 2 }], customer: cu, paymentMethod: "cod", voucherCode: "welcome10" });
const disc = Math.round(price * 2 * 0.1);
ok("đặt hàng + WELCOME10", r.status === 200 && r.data.order.discount === disc && r.data.order.total === price * 2 + 25000 - disc, JSON.stringify(r.data).slice(0, 160));
ok("Znit thưởng 1%", r.data.bonus === Math.floor(((price * 2 - disc) * 0.01) / 100));
const orderId = r.data.order.id;
b = (await call(cust, "GET", "/api/bootstrap")).data;
ok("tồn kho giảm; khách chỉ thấy đơn mình", b.state.zenith_books.find((x) => x.id === book0.id).stock === stock0 - 2 && b.state.zenith_orders.length === 1);
ok("voucher sai → 400", (await call(cust, "POST", "/api/orders", { items: [{ id: book0.id, qty: 1 }], customer: cu, voucherCode: "KHONGCO" })).status === 400);
ok("vượt tồn kho → 409", (await call(cust, "POST", "/api/orders", { items: [{ id: book0.id, qty: 99 }], customer: cu })).status === 409);

const rv = { id: "rv1", bookId: book0.id, orderId, userId: custId, rating: 5, comment: "x".repeat(60) };
ok("chưa giao → không đánh giá được", !(await call(cust, "PUT", "/api/state/zenith_reviews", { ops: { upsert: [rv] } })).data.value.some((x) => x.id === "rv1"));
for (const st of ["confirmed", "processing", "shipping", "delivered"]) await call(admin, "PUT", "/api/state/zenith_orders", { ops: { upsert: [{ id: orderId, status: st }] } });
r = await call(cust, "PUT", "/api/state/zenith_reviews", { ops: { upsert: [rv] } });
ok("đã giao → đánh giá +15 Znit", r.data.value.some((x) => x.id === "rv1") && r.data.awards.some((a) => a.delta === 15));

r = await call(cust, "POST", "/api/points/checkin");
ok("điểm danh ngày 1 = 50", r.data.reward === 50 && r.data.day === 1);
ok("điểm danh lần 2 → 409", (await call(cust, "POST", "/api/points/checkin")).status === 409);

const reqB = { fullName: "Khách Test", dob: "2015-01-01", phone: "0901234567", contactEmail: "khach@test.com", penName: "Bút Test", lang: "vi" };
ok("dưới 18 tuổi bị chặn", (await call(cust, "POST", "/api/me/author-request", reqB)).status === 400);
r = await call(cust, "POST", "/api/me/author-request", { ...reqB, dob: "1995-05-05" });
ok("yêu cầu tác giả → pending", r.data.user.authorStatus === "pending");
ok("khách không tự duyệt", (await call(cust, "POST", `/api/admin/users/${custId}/author-status`, { status: "approved" })).status === 403);
ok("admin duyệt", (await call(admin, "POST", `/api/admin/users/${custId}/author-status`, { status: "approved" })).status === 200);
const mails = (await call(cust, "GET", "/api/bootstrap")).data.state.zenith_mails;
ok("đúng 2 email (chờ + chúc mừng) tới email liên hệ", mails.length === 2 && mails.some((m) => m.subject.includes("Chúc mừng")) && mails.every((m) => m.to === "khach@test.com"), String(mails.length));

await call(author, "POST", "/api/auth/login", { email: "author@zenith.com", password: "author123" });
r = await call(author, "PUT", "/api/state/zenith_stories", { ops: { upsert: [{ id: "st_new", authorId: "hack", title: "Truyện mới", synopsis: "mô tả", genres: ["fantasy", "romance", "horror", "scifi"] }] } });
const ns = r.data.value.find((s) => s.id === "st_new");
ok("tạo truyện: ép authorId, tối đa 3 thể loại", ns && ns.authorId === "author_seed" && ns.genres.length === 3);
r = await call(author, "PUT", "/api/state/zenith_story_chapters", { ops: { upsert: [{ id: "ch_new", storyId: "st_new", title: "C1", content: "Nội dung VIP bí mật ".repeat(30), status: "approved", vip: true, vipPrice: 20 }] } });
ok("chương mới ép về pending", r.data.value.find((c) => c.id === "ch_new").status === "pending");
const ab0 = (await call(author, "GET", "/api/points/me")).data.balance;
await call(admin, "PUT", "/api/state/zenith_story_chapters", { ops: { upsert: [{ id: "ch_new", status: "approved" }] } });
ok("duyệt chương → tác giả +50", (await call(author, "GET", "/api/points/me")).data.balance === ab0 + 50);
await call(admin, "PUT", "/api/state/zenith_story_chapters", { ops: { upsert: [{ id: "ch_new", status: "rejected" }] } });
await call(admin, "PUT", "/api/state/zenith_story_chapters", { ops: { upsert: [{ id: "ch_new", status: "approved" }] } });
ok("duyệt lại không cộng thêm", (await call(author, "GET", "/api/points/me")).data.balance === ab0 + 50);

b = (await call(cust, "GET", "/api/bootstrap")).data;
const locked = b.state.zenith_story_chapters.find((c) => c.id === "ch_new");
ok("VIP bị cắt nội dung", locked.locked && locked.content.length < 200);
ok("ad-pass trả đủ nội dung", (await call(anon, "POST", "/api/chapters/ch_new/ad-pass", {})).data.content.length > 300);
const cb = (await call(cust, "GET", "/api/points/me")).data.balance, ab = (await call(author, "GET", "/api/points/me")).data.balance;
ok("mở VIP bằng Znit", (await call(cust, "POST", "/api/chapters/ch_new/unlock", {})).status === 200);
ok("Znit chuyển 1:1", (await call(author, "GET", "/api/points/me")).data.balance === ab + 20 && (await call(cust, "GET", "/api/points/me")).data.balance === cb - 20);
ok("mở lại không trừ thêm", (await call(cust, "POST", "/api/chapters/ch_new/unlock", {})).status === 200 && (await call(cust, "GET", "/api/points/me")).data.balance === cb - 20);
ok("sau khi mở thấy đủ nội dung", !(await call(cust, "GET", "/api/bootstrap")).data.state.zenith_story_chapters.find((c) => c.id === "ch_new").locked);

r = await call(cust, "PUT", "/api/state/zenith_story_comments", { ops: { upsert: [{ id: "cm1", chapterId: "chap_seed_1", userId: custId, text: "Bình luận rất dài và có tâm ".repeat(3) }] } });
ok("bình luận ≥50 ký tự +10", r.data.awards.some((a) => a.delta === 10));
r = await call(cust, "PUT", "/api/state/zenith_story_comments", { ops: { upsert: [{ id: "cm2", chapterId: "chap_seed_1", userId: custId, text: "Bình luận thứ hai cũng đủ dài để vượt qua năm mươi ký tự nhé bạn" }] } });
ok("bình luận 2 cùng chương không thưởng", r.data.awards.length === 0);
r = await call(cust, "PUT", "/api/state/zenith_story_comments", { ops: { upsert: [{ id: "cm1", text: "Đã sửa" }] } });
ok("sửa bình luận của mình", r.data.value.find((c) => c.id === "cm1").text === "Đã sửa");
r = await call(author, "PUT", "/api/state/zenith_story_comments", { ops: { upsert: [{ id: "cm1", text: "Hack" }] } });
ok("người khác KHÔNG sửa được", r.data.value.find((c) => c.id === "cm1").text === "Đã sửa");
r = await call(cust, "PUT", "/api/state/zenith_story_comments", { ops: { remove: ["cm2"] } });
ok("xoá bình luận của mình", !r.data.value.some((c) => c.id === "cm2"));

const hotSum = async () => (await call(anon, "GET", "/api/bootstrap")).data.state.zenith_story_hot.filter((h) => h.s === "story_seed_1").reduce((a, h) => a + h.n, 0);
const h0 = await hotSum(), a1 = (await call(author, "GET", "/api/points/me")).data.balance;
await call(cust, "POST", "/api/stories/story_seed_1/hot", {}); await call(cust, "POST", "/api/stories/story_seed_1/hot", {});
ok("mỗi lần bấm đọc +1 hot", (await hotSum()) === h0 + 2);
ok("tác giả +1 Znit/hot", (await call(author, "GET", "/api/points/me")).data.balance === a1 + 2);
ok("lượt tác giả không tính", (await call(author, "POST", "/api/stories/story_seed_1/hot", {})).data.counted === false);
r = await call(cust, "POST", "/api/chapters/chap_seed_1/read", {});
ok("đọc chương +5 một lần", r.data.awards.length === 1 && (await call(cust, "POST", "/api/chapters/chap_seed_1/read", {})).data.awards.length === 0);

ok("không đủ Znit đổi khung → 400", (await call(cust, "POST", "/api/points/frames/buy", { id: "diamond" })).status === 400);
ok("khung hạng chưa đủ → không equip", (await call(cust, "POST", "/api/points/frames/equip", { id: "tier_gold" })).data.ok === false);
r = await call(cust, "PATCH", "/api/me", { name: "Tên Mới", role: "admin" });
ok("sửa hồ sơ, không nâng quyền", r.data.user.name === "Tên Mới" && r.data.user.role === "customer");
ok("đổi mật khẩu sai cũ → 400", (await call(cust, "POST", "/api/me/password", { current: "sai", next: "matkhaumoi1" })).status === 400);
ok("đổi mật khẩu OK", (await call(cust, "POST", "/api/me/password", { current: "matkhau123", next: "matkhaumoi1" })).status === 200);
ok("đăng nhập mật khẩu mới", (await call(J(), "POST", "/api/auth/login", { email: "khach@test.com", password: "matkhaumoi1" })).status === 200);

ok("Origin lạ → 403", (await call(cust, "POST", "/api/points/checkin", {}, { Origin: "http://evil.example" })).status === 403);
ok("path traversal bị chặn", (await call(anon, "GET", "/api/media/..%2F..%2Fetc%2Fpasswd")).status === 400);
const rl = J(); let last = 0;
for (let i = 0; i < 10; i++) last = (await call(rl, "POST", "/api/auth/login", { email: "doan@x.com", password: "sai" + i })).status;
ok("giới hạn thử mật khẩu 429", last === 429);

ok("khách không dùng TTS → 403", (await call(cust, "POST", "/api/admin/tts", { text: "a", voice: "vi-VN-HoaiMyNeural" })).status === 403);
r = await call(admin, "POST", "/api/admin/tts", { text: "xin chào", voice: "vi-VN-HoaiMyNeural" });
ok("chưa cấu hình Azure → 503", r.status === 503 && r.data.error === "tts_not_configured");
process.env.DATABASE_URL = DB_URL;
const { buildSsml } = await import(path.join(ROOT, "lib", "actions.js"));
const ssml = buildSsml("Chào <bạn> & \"mình\"", "vi-VN-HoaiMyNeural", 1.1);
ok("SSML Hoài My, +10%, thoát XML", ssml.includes("name='vi-VN-HoaiMyNeural'") && ssml.includes("rate='+10%'") && ssml.includes("&lt;bạn&gt; &amp;") && ssml.includes("xml:lang='vi-VN'"), ssml);
const mp3 = Buffer.alloc(4000, 7);
const up = await (await fetch(`${base}/api/admin/media?name=a.mp3`, { method: "POST", headers: { Cookie: admin.cookie }, body: mp3 })).json();
ok("admin tải audio", up.url?.endsWith(".mp3"));
ok("khách không tải được audio", (await fetch(`${base}/api/admin/media?name=a.mp3`, { method: "POST", headers: { Cookie: cust.cookie }, body: mp3 })).status === 403);
const full = await fetch(base + up.url); ok("phát đủ", full.status === 200 && (await full.arrayBuffer()).byteLength === 4000);
const part = await fetch(base + up.url, { headers: { Range: "bytes=1000-1999" } });
ok("tua Range 206 = 1000 byte", part.status === 206 && part.headers.get("content-range") === "bytes 1000-1999/4000" && (await part.arrayBuffer()).byteLength === 1000);
const tail = await fetch(base + up.url, { headers: { Range: "bytes=3000-" } }); ok("tua đến cuối", tail.status === 206 && (await tail.arrayBuffer()).byteLength === 1000);
ok("Range ngoài file → 416", (await fetch(base + up.url, { headers: { Range: "bytes=9000-9999" } })).status === 416);

// sách nói: admin tạo, khách không
const ab1 = { id: "audio_t1", title: "T", writer: "W", copyright: "C", description: "d", lang: "vi", genres: ["fantasy"], cover: "", plays: 0, parts: [{ id: "p1", title: "P1", fileUrl: up.url, durationSec: 5 }] };
ok("khách KHÔNG đăng sách nói", !(await call(cust, "PUT", "/api/state/zenith_audiobooks", { ops: { upsert: [ab1] } })).data.value.some((x) => x.id === "audio_t1"));
ok("admin đăng sách nói", (await call(admin, "PUT", "/api/state/zenith_audiobooks", { ops: { upsert: [ab1] } })).data.value.some((x) => x.id === "audio_t1"));
await call(cust, "POST", "/api/audio/audio_t1/play", {});
ok("đếm lượt nghe", (await call(anon, "GET", "/api/bootstrap")).data.state.zenith_audiobooks.find((x) => x.id === "audio_t1").plays === 1);
r = await call(cust, "PUT", "/api/state/zenith_audio_comments", { ops: { upsert: [{ id: "ac1", bookId: "audio_t1", userId: custId, text: "Hay quá" }] } });
ok("bình luận sách nói", r.data.value.some((c) => c.id === "ac1"));

ok("xoá tài khoản cần mật khẩu", (await call(cust, "DELETE", "/api/me", { password: "sai" })).status === 400 && (await call(cust, "DELETE", "/api/me", { password: "matkhaumoi1" })).status === 200);
ok("xoá xong không đăng nhập được", (await call(J(), "POST", "/api/auth/login", { email: "khach@test.com", password: "matkhaumoi1" })).status === 401);


// ===== ĐỒNG THỜI: giao dịch đặt hàng =====
const books2 = (await call(admin, "GET", "/api/bootstrap")).data.state.zenith_books;
const target = books2.find((x) => x.stock > 5 && x.id !== book0.id);
await call(admin, "PUT", "/api/state/zenith_books", { ops: { upsert: [{ ...target, stock: 1 }] } });
const racers = [];
for (let i = 0; i < 6; i++) { const j = J(); await call(j, "POST", "/api/auth/register", { name: "R" + i, email: `race${i}@test.com`, password: "matkhau123" }); racers.push(j); }
const orderBody = (id, extra = {}) => ({ items: [{ id, qty: 1 }], customer: cu, paymentMethod: "cod", ...extra });
const results = await Promise.all(racers.map((j) => call(j, "POST", "/api/orders", orderBody(target.id))));
const okCount = results.filter((x) => x.status === 200).length, conflict = results.filter((x) => x.status === 409).length;
ok("6 người mua cuốn cuối cùng cùng lúc → đúng 1 thành công", okCount === 1 && conflict === 5, JSON.stringify(results.map((x) => x.status)));
const afterRace = (await call(admin, "GET", "/api/bootstrap")).data.state.zenith_books.find((x) => x.id === target.id);
ok("tồn kho = 0, không bao giờ âm", afterRace.stock === 0);
ok("chỉ có 1 đơn được tạo cho cuốn đó", (await call(admin, "GET", "/api/bootstrap")).data.state.zenith_orders.filter((o) => o.items.some((i) => i.id === target.id)).length === 1);

const target2 = books2.find((x) => x.stock > 5 && x.id !== book0.id && x.id !== target.id);
await call(admin, "PUT", "/api/state/zenith_vouchers", { ops: { upsert: [{ id: "v_race", code: "RACE1", type: "fixed", value: 1000, minOrder: 0, maxUses: 1, usedCount: 0, expiresAt: "2030-12-31", active: true }] } });
const vr = await Promise.all(racers.slice(0, 4).map((j) => call(j, "POST", "/api/orders", orderBody(target2.id, { voucherCode: "RACE1" }))));
ok("voucher chỉ còn 1 lượt, 4 người dùng cùng lúc → đúng 1 thành công", vr.filter((x) => x.status === 200).length === 1 && vr.filter((x) => x.status === 400).length === 3, JSON.stringify(vr.map((x) => x.status)));
const s2 = (await call(admin, "GET", "/api/bootstrap")).data.state;
ok("đơn thất bại được hoàn tác: tồn kho chỉ giảm đúng 1", s2.zenith_books.find((x) => x.id === target2.id).stock === target2.stock - 1);
ok("voucher usedCount = 1 (không vượt giới hạn)", s2.zenith_vouchers.find((x) => x.code === "RACE1").usedCount === 1);
ok("check-in đồng thời cùng một người: chỉ được thưởng 1 lần", (await Promise.all([1, 2, 3, 4].map(() => call(racers[5], "POST", "/api/points/checkin")))).filter((x) => x.status === 200).length === 1);
const spendRace = J(); await call(spendRace, "POST", "/api/auth/register", { name: "S", email: "spend@test.com", password: "matkhau123" });
await call(spendRace, "POST", "/api/points/checkin");
const buys = await Promise.all([1, 2, 3].map(() => call(spendRace, "POST", "/api/points/vouchers/redeem", { id: "v10" })));
ok("số dư không âm khi đổi quà đồng thời", buys.every((x) => x.status === 400) && (await call(spendRace, "GET", "/api/points/me")).data.balance === 50);


// ================== PHASE 2: Order / Payment / Voucher ==================
const vnpay = await import(path.join(ROOT, "lib", "payments", "vnpay.js"));
const payService = await import(path.join(ROOT, "lib", "payments", "service.js"));
const ordersSvc = await import(path.join(ROOT, "lib", "orders.js"));
const pgc = new pg.Client({ connectionString: DB_URL }); await pgc.connect();
const mk = async (name) => { const j = J(); const r = await call(j, "POST", "/api/auth/register", { name, email: `${name}@p2.test`, password: "matkhau123" }); return { jar: j, id: r.data.user.id }; };
const st2 = async () => (await call(admin, "GET", "/api/bootstrap")).data.state;
const stockOf = async (id) => (await st2()).zenith_books.find((x) => x.id === id).stock;
const balance = async (u) => (await call(u.jar, "GET", "/api/points/me")).data.balance;
const order = (u, items, extra = {}) => call(u.jar, "POST", "/api/orders", { items, customer: cu, paymentMethod: "cod", ...extra });
const adminStatus = (id, status) => call(admin, "POST", `/api/admin/orders/${id}/status`, { status });
const putVoucher = (v) => call(admin, "PUT", "/api/state/zenith_vouchers", { ops: { upsert: [{ type: "fixed", value: 0, minOrder: 0, maxUses: 100, usedCount: 0, expiresAt: "2030-12-31", active: true, ...v }] } });
const validate = (u, code, items, pm = "cod") => call(u.jar, "POST", "/api/vouchers/validate", { code, items, paymentMethod: pm }).then((x) => x.data);
const fresh = (await st2()).zenith_books.filter((b) => b.stock > 40);
const A = fresh[0], B = fresh.find((b) => b.category !== A.category), priceA = A.price;
const itemA = (q = 1) => ({ id: A.id, qty: q }), itemB = (q = 1) => ({ id: B.id, qty: q });
const u1 = await mk("p2u1"), u2 = await mk("p2u2"), u3 = await mk("p2u3");

// --- Order và Payment tách trạng thái; client không quyết định giá ---
let r2 = await order(u1, [{ ...itemA(2), price: 1, salePrice: 1 }], { total: 1, discount: 999999, shippingFee: 0 });
ok("đơn mới: order=pending, payment=PENDING (hai trạng thái riêng)", r2.status === 200 && r2.data.order.status === "pending" && r2.data.order.payment.status === "PENDING" && r2.data.order.payment.method === "cod", JSON.stringify(r2.data).slice(0, 200));
ok("server tự tính giá: bỏ qua price/total/discount/shipping do client gửi", r2.data.order.total === priceA * 2 + 25000 && r2.data.order.discount === 0 && r2.data.order.shippingFee === 25000);
const o1 = r2.data.order.id;
ok("phương thức thanh toán không có → 400", (await order(u1, [itemA()], { paymentMethod: "paypal" })).data.error === "payment_method_unavailable");

// --- Máy trạng thái đơn hàng ---
ok("pending → delivered bị từ chối (409 invalid_transition)", (await adminStatus(o1, "delivered")).data.error === "invalid_transition");
await call(admin, "PUT", "/api/state/zenith_orders", { ops: { upsert: [{ id: o1, status: "delivered" }] } });
ok("đường KV cũ cũng không nhảy cóc được", (await st2()).zenith_orders.find((o) => o.id === o1).status === "pending");
ok("khách không đổi được trạng thái đơn", (await call(u1.jar, "POST", `/api/admin/orders/${o1}/status`, { status: "confirmed" })).status === 403);
const balBefore = await balance(u1);
for (const s2 of ["confirmed", "processing", "shipping", "delivered"]) ok(`pending→…→${s2}`, (await adminStatus(o1, s2)).status === 200);
const delivered = (await st2()).zenith_orders.find((o) => o.id === o1);
ok("giao thành công: COD tự chuyển PAID", delivered.status === "delivered" && delivered.payment.status === "PAID" && delivered.payment.paidAt);
ok("Znit mua hàng được cộng khi đã thanh toán (không cộng lúc tạo đơn)", (await balance(u1)) === balBefore + r2.data.bonus && r2.data.bonus > 0);
ok("đơn đã giao không huỷ được", (await adminStatus(o1, "cancelled")).data.error === "invalid_transition");

// --- Huỷ đơn hoàn lại tài nguyên ---
await putVoucher({ id: "v_cancel", code: "CANCEL1", type: "fixed", value: 1000, maxUses: 5 });
const stockBefore = await stockOf(A.id);
r2 = await order(u1, [itemA(3)], { voucherCode: "CANCEL1" });
ok("đặt hàng có voucher: tồn kho -3, voucher +1 lượt", (await stockOf(A.id)) === stockBefore - 3 && (await st2()).zenith_vouchers.find((v) => v.code === "CANCEL1").usedCount === 1);
const oc = r2.data.order.id;
ok("người mua tự huỷ đơn chưa thanh toán", (await call(u1.jar, "POST", `/api/orders/${oc}/cancel`, {})).status === 200);
ok("huỷ → hoàn tồn kho, hoàn lượt voucher, payment=CANCELLED", (await stockOf(A.id)) === stockBefore
  && (await st2()).zenith_vouchers.find((v) => v.code === "CANCEL1").usedCount === 0 && (await st2()).zenith_orders.find((o) => o.id === oc).payment.status === "CANCELLED");
ok("huỷ lần 2 → 409, không hoàn kho hai lần", (await call(u1.jar, "POST", `/api/orders/${oc}/cancel`, {})).status === 409 && (await stockOf(A.id)) === stockBefore);
ok("người khác không huỷ được đơn của mình", (await call(u2.jar, "POST", `/api/orders/${o1}/cancel`, {})).status === 404);

// --- Idempotency ---
const key = "idem-key-" + Date.now();
const sb = await stockOf(B.id);
const dup = await Promise.all([1, 2, 3, 4, 5].map(() => order(u2, [itemB(1)], { idempotencyKey: key })));
const ids = new Set(dup.map((x) => x.data.order?.id));
ok("5 yêu cầu song song cùng idempotency key → 1 đơn duy nhất", dup.every((x) => x.status === 200) && ids.size === 1, JSON.stringify(dup.map((x) => x.status)));
ok("tồn kho chỉ bị trừ 1 lần", (await stockOf(B.id)) === sb - 1);
const again = await order(u2, [itemB(1)], { idempotencyKey: key });
ok("gửi lại sau đó → trả đơn cũ (replay), không tạo đơn mới", again.data.order.id === [...ids][0] && again.data.replay === true && (await stockOf(B.id)) === sb - 1);
ok("khoá khác → tạo đơn mới", (await order(u2, [itemB(1)], { idempotencyKey: key + "-2" })).data.order.id !== [...ids][0]);
ok("khoá sai định dạng → 400", (await order(u2, [itemB(1)], { idempotencyKey: "x" })).status === 400);

// --- Quy tắc voucher ---
const yesterday = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
await putVoucher({ id: "v_future", code: "FUTURE1", type: "fixed", value: 1000, startAt: new Date(Date.now() + 86400000).toISOString() });
await putVoucher({ id: "v_expired", code: "EXPIRED1", type: "fixed", value: 1000, expiresAt: yesterday });
await putVoucher({ id: "v_off", code: "OFF1", type: "fixed", value: 1000, active: false });
await putVoucher({ id: "v_min", code: "MIN1", type: "fixed", value: 1000, minOrder: 900000000 });
await putVoucher({ id: "v_cap", code: "CAP1", type: "percent", value: 50, maxDiscount: 5000 });
await putVoucher({ id: "v_user1", code: "USER1", type: "fixed", value: 2000, perUserLimit: 1 });
await putVoucher({ id: "v_first", code: "FIRST1", type: "fixed", value: 3000, firstOrderOnly: true });
await putVoucher({ id: "v_cat", code: "CAT1", type: "percent", value: 10, rules: { applicableCategories: [A.category] } });
await putVoucher({ id: "v_prod", code: "PROD1", type: "fixed", value: 1500, rules: { applicableProducts: [String(B.id)] } });
await putVoucher({ id: "v_pay", code: "PAY1", type: "fixed", value: 1000, rules: { allowedPaymentMethods: ["bank"] } });
await putVoucher({ id: "v_ship", code: "SHIP1", type: "freeship" });
const code = async (c, items = [itemA()], pm = "cod", u = u3) => (await validate(u, c, items, pm));
ok("voucher chưa bắt đầu", (await code("FUTURE1")).error === "voucher_not_started");
ok("voucher hết hạn", (await code("EXPIRED1")).error === "voucher_expired");
ok("voucher bị tắt", (await code("OFF1")).error === "voucher_inactive");
ok("không tìm thấy voucher", (await code("NOPE")).error === "voucher_not_found");
const minRes = await code("MIN1"); ok("chưa đủ giá trị tối thiểu (trả kèm minOrder)", minRes.error === "voucher_min_order" && minRes.minOrder === 900000000);
ok("giảm theo % có trần maxDiscount", (await code("CAP1", [itemA(5)])).discount === 5000);
ok("giới hạn theo phương thức thanh toán", (await code("PAY1", [itemA()], "cod")).error === "voucher_payment_method" && (await code("PAY1", [itemA()], "bank")).ok === true);
ok("voucher theo danh mục: giỏ không có sản phẩm hợp lệ → không áp dụng", (await code("CAT1", [itemB()])).error === "voucher_not_applicable");
ok("voucher theo danh mục: chỉ giảm trên phần sản phẩm hợp lệ", (await code("CAT1", [itemA(2), itemB(1)])).discount === Math.round(priceA * 2 * 0.1));
ok("voucher theo sản phẩm", (await code("PROD1", [itemB()])).discount === 1500 && (await code("PROD1", [itemA()])).error === "voucher_not_applicable");
ok("freeship → shipping 0", (await code("SHIP1")).freeShipping === true);
r2 = await order(u3, [itemA()], { voucherCode: "SHIP1" });
ok("đặt hàng với freeship: phí ship = 0", r2.data.order.shippingFee === 0 && r2.data.order.total === priceA);
r2 = await order(u3, [itemA(2)], { voucherCode: "USER1" });
ok("usageLimitPerUser=1: lần 1 dùng được, ghi VoucherUsage", r2.status === 200 && (await pgc.query("select count(*)::int n from voucher_usages where voucher_id='v_user1' and user_id=$1", [u3.id])).rows[0].n === 1);
ok("usageLimitPerUser=1: lần 2 bị chặn", (await order(u3, [itemA()], { voucherCode: "USER1" })).data.error === "voucher_user_limit");
ok("firstOrderOnly: người đã có đơn bị chặn", (await code("FIRST1", [itemA()], "cod", u3)).error === "voucher_first_order_only");
const u4 = await mk("p2u4");
ok("firstOrderOnly: người chưa có đơn dùng được", (await code("FIRST1", [itemA()], "cod", u4)).ok === true);
const sA0 = await stockOf(A.id);
const failOrder = await order(u3, [itemA()], { voucherCode: "EXPIRED1" });
ok("đặt hàng với voucher sai → 400 và không trừ kho", failOrder.status === 400 && (await stockOf(A.id)) === sA0);

// --- Thanh toán MOCK (chỉ dev) ---
const bonusExpected = (o) => Math.floor((Math.max(0, o.subtotal - o.discount) * 0.01) / 100);
let m1 = await order(u1, [itemA()], { paymentMethod: "mock" });
const pid = m1.data.order.payment.id, mockUrl = new URL(m1.data.redirectUrl);
ok("mock: payment PENDING + có redirectUrl, order vẫn pending", m1.data.order.payment.status === "PENDING" && mockUrl.pathname === "/payment/mock" && m1.data.order.status === "pending");
ok("mock: sai chữ ký → 403", (await call(u1.jar, "POST", "/api/payments/mock/confirm", { paymentId: pid, sig: "bad", outcome: "success" })).status === 403);
ok("mock: người khác không xác nhận được", (await call(u2.jar, "POST", "/api/payments/mock/confirm", { paymentId: pid, sig: mockUrl.searchParams.get("sig"), outcome: "success" })).status === 404);
const balM = await balance(u1);
const cf = await call(u1.jar, "POST", "/api/payments/mock/confirm", { paymentId: pid, sig: mockUrl.searchParams.get("sig"), outcome: "success" });
ok("mock: thành công → payment PAID, order CONFIRMED", cf.data.status === "PAID" && (await st2()).zenith_orders.find((o) => o.id === m1.data.order.id).status === "confirmed");
ok("mock: Znit mua hàng cộng đúng 1 lần", (await balance(u1)) === balM + bonusExpected(m1.data.order));
await call(u1.jar, "POST", "/api/payments/mock/confirm", { paymentId: pid, sig: mockUrl.searchParams.get("sig"), outcome: "success" });
ok("mock: xác nhận lặp (webhook trùng) không cộng Znit lần 2", (await balance(u1)) === balM + bonusExpected(m1.data.order));
ok("mock: huỷ đơn đã thanh toán bị chặn (cần hoàn tiền)", (await call(u1.jar, "POST", `/api/orders/${m1.data.order.id}/cancel`, {})).data.error === "cancel_paid_order");

m1 = await order(u1, [itemA()], { paymentMethod: "mock" });
const failUrl = new URL(m1.data.redirectUrl);
const ff = await call(u1.jar, "POST", "/api/payments/mock/confirm", { paymentId: m1.data.order.payment.id, sig: failUrl.searchParams.get("sig"), outcome: "fail" });
ok("mock: thất bại → payment FAILED, order vẫn pending", ff.data.status === "FAILED" && (await st2()).zenith_orders.find((o) => o.id === m1.data.order.id).status === "pending");
const rt = await call(u1.jar, "POST", `/api/payments/${m1.data.order.payment.id}/retry`, {});
ok("thanh toán lại: tạo payment mới PENDING cho cùng đơn", rt.status === 200 && rt.data.payment.status === "PENDING" && rt.data.payment.id !== m1.data.order.payment.id && !!rt.data.redirectUrl);
const rtUrl = new URL(rt.data.redirectUrl);
await call(u1.jar, "POST", "/api/payments/mock/confirm", { paymentId: rt.data.payment.id, sig: rtUrl.searchParams.get("sig"), outcome: "success" });
ok("thanh toán lại thành công → PAID", (await st2()).zenith_orders.find((o) => o.id === m1.data.order.id).payment.status === "PAID");

// --- Hết hạn thanh toán + tiền về muộn ---
const sbA = await stockOf(A.id);
m1 = await order(u2, [itemA(2)], { paymentMethod: "mock" });
const lateUrl = new URL(m1.data.redirectUrl);
await pgc.query("update payments set expires_at = now() - interval '1 minute' where id = $1", [m1.data.order.payment.id]);
await payService.expireStale(ordersSvc.cancelBySystem);
const ex = (await st2()).zenith_orders.find((o) => o.id === m1.data.order.id);
ok("quá hạn: payment CANCELLED, đơn bị huỷ, tồn kho hoàn lại", ex.status === "cancelled" && ex.payment.status === "CANCELLED" && (await stockOf(A.id)) === sbA);
const balLate = await balance(u2);
await call(u2.jar, "POST", "/api/payments/mock/confirm", { paymentId: m1.data.order.payment.id, sig: lateUrl.searchParams.get("sig"), outcome: "success" });
const lateRow = (await pgc.query("select status, metadata from payments where id=$1", [m1.data.order.payment.id])).rows[0];
ok("tiền về muộn: không tự mở lại đơn, không cộng Znit, đánh dấu latePayment", lateRow.status === "CANCELLED" && lateRow.metadata.latePayment === true && (await balance(u2)) === balLate);

// --- VNPay (ký/kiểm tra chữ ký theo tài liệu; chưa thử với VNPay thật) ---
const v1 = await order(u1, [itemA()], { paymentMethod: "vnpay" });
const vq = Object.fromEntries(new URL(v1.data.redirectUrl).searchParams);
ok("VNPay: URL thanh toán có chữ ký hợp lệ, vnp_Amount = tổng × 100", vnpay.verifySignature(vq) && Number(vq.vnp_Amount) === v1.data.order.total * 100 && vq.vnp_TmnCode === "TESTTMN");
const signed = (extra) => { const base = { vnp_TmnCode: "TESTTMN", vnp_TxnRef: vq.vnp_TxnRef, vnp_Amount: String(v1.data.order.total * 100), vnp_ResponseCode: "00", vnp_TransactionStatus: "00", vnp_TransactionNo: "14000001", ...extra }; return new URLSearchParams({ ...base, vnp_SecureHash: vnpay.sign(vnpay.signData(base)) }).toString(); };
const ipn = (qs) => call(anon, "GET", `/api/payments/vnpay/ipn?${qs}`).then((x) => x.data);
const balV = await balance(u1);
ok("IPN sai chữ ký → 97", (await ipn(signed({}).replace("14000001", "99999999"))).RspCode === "97");
ok("IPN sai số tiền (chữ ký đúng) → 04, không đổi trạng thái", (await ipn(signed({ vnp_Amount: "100" }))).RspCode === "04" && (await st2()).zenith_orders.find((o) => o.id === v1.data.order.id).payment.status === "PENDING");
ok("IPN không tìm thấy giao dịch → 01", (await ipn(signed({ vnp_TxnRef: "ZBkhongco" }))).RspCode === "01");
ok("IPN hợp lệ → 00, payment PAID, order CONFIRMED", (await ipn(signed({}))).RspCode === "00" && (await st2()).zenith_orders.find((o) => o.id === v1.data.order.id).status === "confirmed");
ok("IPN gửi lặp → 02, không cộng Znit lần 2", (await ipn(signed({}))).RspCode === "02" && (await balance(u1)) === balV + bonusExpected(v1.data.order));
const rtn = await call(anon, "GET", `/api/payments/vnpay/return?${signed({})}`);
ok("trang trả về VNPay: xác thực server-side, trả trạng thái PAID", rtn.data.ok === true && rtn.data.status === "PAID");
const v2 = await order(u1, [itemA()], { paymentMethod: "vnpay" });
const vq2 = Object.fromEntries(new URL(v2.data.redirectUrl).searchParams);
const failBase = { vnp_TmnCode: "TESTTMN", vnp_TxnRef: vq2.vnp_TxnRef, vnp_Amount: String(v2.data.order.total * 100), vnp_ResponseCode: "24", vnp_TransactionStatus: "02", vnp_TransactionNo: "0" };
await ipn(new URLSearchParams({ ...failBase, vnp_SecureHash: vnpay.sign(vnpay.signData(failBase)) }).toString());
ok("VNPay người dùng huỷ (mã 24) → payment FAILED", (await st2()).zenith_orders.find((o) => o.id === v2.data.order.id).payment.status === "FAILED");
ok("khách không thể tự đặt PAID qua API ghi dữ liệu", (await call(u1.jar, "PUT", "/api/state/zenith_orders", { ops: { upsert: [{ id: v2.data.order.id, status: "confirmed", paymentStatus: "PAID" }] } })).data.value.find((o) => o.id === v2.data.order.id).payment.status === "FAILED");

// --- Chuyển khoản thủ công + hoàn tiền ---
const b1 = await order(u1, [itemA(2)], { paymentMethod: "bank" });
ok("chuyển khoản: trả kèm thông tin tài khoản nhận", b1.data.instructions?.accountNo === "0123456789" && b1.data.order.payment.provider === "bank_transfer");
const bp = b1.data.order.payment.id;
ok("khách không xác nhận đã thanh toán được", (await call(u1.jar, "POST", `/api/admin/payments/${bp}/mark-paid`, {})).status === 403);
ok("admin xác nhận đã nhận tiền → PAID", (await call(admin, "POST", `/api/admin/payments/${bp}/mark-paid`, {})).status === 200 && (await st2()).zenith_orders.find((o) => o.id === b1.data.order.id).payment.status === "PAID");
ok("xác nhận lần 2 → 409", (await call(admin, "POST", `/api/admin/payments/${bp}/mark-paid`, {})).data.error === "payment_not_pending");
ok("không xác nhận thủ công cho thanh toán online", (await call(admin, "POST", `/api/admin/payments/${rt.data.payment.id}/mark-paid`, {})).data.error === "payment_not_manual");
const total = b1.data.order.total;
ok("hoàn tiền một phần → PARTIALLY_REFUNDED", (await call(admin, "POST", `/api/admin/payments/${bp}/refund`, { amount: 1000, reason: "test" })).data.status === "PARTIALLY_REFUNDED");
ok("hoàn quá số đã thu → 409 refund_exceeds", (await call(admin, "POST", `/api/admin/payments/${bp}/refund`, { amount: total, reason: "x" })).data.error === "refund_exceeds");
ok("hoàn phần còn lại → REFUNDED", (await call(admin, "POST", `/api/admin/payments/${bp}/refund`, { amount: total - 1000 })).data.status === "REFUNDED");
ok("không hoàn tiền cho thanh toán chưa thu", (await call(admin, "POST", `/api/admin/payments/${(await order(u1, [itemA()])).data.order.payment.id}/refund`, { amount: 10 })).data.error === "payment_not_refundable");
await pgc.end();

console.log(`${pass} đạt, ${fail} lỗi`);
if (fail) console.log(logs.slice(-1200));
srv.kill(); fs.rmSync(DATA, { recursive: true, force: true }); process.exit(fail ? 1 : 0);
