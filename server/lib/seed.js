import { db, dayOf, kvDelete, kvGet, kvHas, kvSet } from "./db.js";
import { createUser, hashPassword } from "./auth.js";
import seedBooks from "../../src/data/books.js";

const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString();

// Chuyển dữ liệu cũ (bản demo lưu mật khẩu thô trong kv) sang cấu trúc mới an toàn
export function migrateLegacy() {
  const legacyUsers = kvGet("zenith_users", null);
  if (Array.isArray(legacyUsers)) {
    for (const u of legacyUsers) {
      if (!u?.email || db.prepare("SELECT 1 FROM users WHERE email = ?").get(String(u.email).toLowerCase())) continue;
      const { id, email, password, role, createdAt, ...data } = u;
      db.prepare("INSERT INTO users (id, email, password_hash, role, created_at, data) VALUES (?,?,?,?,?,?)")
        .run(id, String(email).toLowerCase(), hashPassword(String(password || Math.random())), role === "admin" ? "admin" : "customer", createdAt || new Date().toISOString(), JSON.stringify(data));
    }
    kvDelete("zenith_users");
    console.log(`Đã chuyển ${legacyUsers.length} tài khoản cũ sang bảng users (mật khẩu đã được băm).`);
  }
  const ledger = kvGet("zenith_points_ledger", null);
  if (Array.isArray(ledger)) {
    const ins = db.prepare("INSERT OR IGNORE INTO ledger (id, user_id, delta, reason, unique_key, created_at, day) VALUES (?,?,?,?,?,?,?)");
    ledger.forEach((l) => ins.run(l.id, l.userId, l.delta, l.reason, l.uniqueKey || null, l.createdAt, dayOf(new Date(l.createdAt))));
  }
  const profiles = kvGet("zenith_points_profiles", null);
  if (profiles && typeof profiles === "object") Object.entries(profiles).forEach(([uid, data]) => db.prepare("INSERT OR IGNORE INTO point_profiles (user_id, data) VALUES (?, ?)").run(uid, JSON.stringify(data)));
  const hot = kvGet("zenith_story_hot", null);
  if (Array.isArray(hot)) hot.forEach((e) => db.prepare("INSERT INTO hot (story_id, day, n) VALUES (?,?,?) ON CONFLICT(story_id, day) DO UPDATE SET n = n + excluded.n").run(e.s, e.d, e.n ?? 1));
  const unlocks = kvGet("zenith_story_unlocks", null);
  if (Array.isArray(unlocks)) unlocks.forEach((u) => db.prepare("INSERT OR IGNORE INTO unlocks (user_id, chapter_id, created_at) VALUES (?,?,?)").run(u.userId, u.chapterId, new Date().toISOString()));
  const reads = kvGet("zenith_story_reads", null);
  if (reads && typeof reads === "object") Object.entries(reads).forEach(([uid, m]) => Object.entries(m || {}).forEach(([sid, n]) => db.prepare("INSERT OR IGNORE INTO reads (user_id, story_id, n) VALUES (?,?,?)").run(uid, sid, Number(n) || 1)));
  ["zenith_points_ledger", "zenith_points_profiles", "zenith_story_hot", "zenith_story_unlocks", "zenith_story_reads"].forEach((k) => kvDelete(k));
}

// Các bộ dữ liệu luôn tồn tại (rỗng) để giao diện không phải tự khởi tạo
function ensureDefaults() {
  ["zenith_vouchers", "zenith_orders", "zenith_reviews", "zenith_stories", "zenith_story_chapters", "zenith_story_likes",
    "zenith_story_follows", "zenith_story_comments", "zenith_audiobooks", "zenith_audio_likes", "zenith_audio_comments", "zenith_mails"]
    .forEach((k) => { if (!kvHas(k)) kvSet(k, []); });
  if (!kvHas("zenith_wishlist")) kvSet("zenith_wishlist", {});
  if (!kvHas("zenith_flash_sale")) kvSet("zenith_flash_sale", { active: false, endsAt: new Date().toISOString(), items: [] });
}

export function seedAll() {
  ensureDefaults();
  const demo = process.env.SEED_DEMO === "1" || (process.env.SEED_DEMO !== "0" && process.env.NODE_ENV !== "production");
  if (!kvHas("zenith_books")) kvSet("zenith_books", seedBooks);

  // Tài khoản quản trị: từ biến môi trường (production) hoặc tài khoản demo (phát triển)
  if (!db.prepare("SELECT 1 FROM users WHERE role = 'admin'").get()) {
    if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
      createUser({ name: process.env.ADMIN_NAME || "Quản trị viên", email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD, role: "admin" });
      console.log(`Đã tạo tài khoản quản trị: ${process.env.ADMIN_EMAIL}`);
    } else if (demo) {
      createUser({ id: "admin_seed", name: "Zenith Admin", email: "admin@zenith.com", password: "admin123", role: "admin" });
    } else {
      console.warn("⚠ Chưa có tài khoản quản trị. Đặt ADMIN_EMAIL và ADMIN_PASSWORD rồi khởi động lại.");
    }
  }
  if (!demo) return;

  const ensure = (u) => { if (!db.prepare("SELECT 1 FROM users WHERE email = ?").get(u.email)) createUser(u); };
  ensure({ id: "customer_seed", name: "Nguyễn Văn A", email: "customer@zenith.com", password: "customer123",
    data: { addresses: [{ id: "addr_seed_1", label: "Nhà riêng", name: "Nguyễn Văn A", phone: "0901234567", address: "12 Nguyễn Huệ", city: "TP. Hồ Chí Minh", isDefault: true }] } });
  ensure({ id: "author_seed", name: "Lạc Nhật", email: "author@zenith.com", password: "author123", data: { authorStatus: "approved", penName: "Lạc Nhật" } });

  if (kvGet("zenith_vouchers", []).length === 0) {
    const exp = "2030-12-31";
    kvSet("zenith_vouchers", [
      { id: "v_welcome10", code: "WELCOME10", type: "percent", value: 10, minOrder: 150000, maxUses: 100, usedCount: 12, expiresAt: exp, active: true },
      { id: "v_sach50k", code: "SACH50K", type: "fixed", value: 50000, minOrder: 300000, maxUses: 50, usedCount: 8, expiresAt: exp, active: true },
      { id: "v_freeship", code: "FREESHIP", type: "freeship", value: 0, minOrder: 0, maxUses: 200, usedCount: 45, expiresAt: exp, active: true },
    ]);
  }
  if (!(kvGet("zenith_flash_sale", {}).items || []).length) {
    kvSet("zenith_flash_sale", { active: true, endsAt: iso(Date.now() + 18 * 3600000), items: [
      { bookId: 15, salePrice: 169000, stockLimit: 40, soldCount: 27 }, { bookId: 17, salePrice: 219000, stockLimit: 30, soldCount: 11 },
      { bookId: 19, salePrice: 149000, stockLimit: 50, soldCount: 38 }, { bookId: 2, salePrice: 119000, stockLimit: 35, soldCount: 20 },
    ] });
  }
  if (kvGet("zenith_stories", []).length === 0) {
    const now = Date.now();
    const st = (id, title, genres, synopsis, ago) => ({ id, authorId: "author_seed", authorName: "Lạc Nhật", title, genres, synopsis, cover: "", createdAt: iso(now - DAY * ago), updatedAt: null });
    const ch = (id, storyId, title, content, status, ago) => ({ id, storyId, title, content, status, rejectReason: "", charCount: content.length, createdAt: iso(now - DAY * ago), vip: false, vipPrice: 20 });
    kvSet("zenith_stories", [
      st("story_seed_1", "Người giữ đèn cuối cùng", ["fantasy", "mystery"], "Trên một hòn đảo nơi ngọn hải đăng không bao giờ tắt, cô gái trẻ Mai nhận ra ánh sáng ấy đang che giấu một bí mật cổ xưa. (Truyện mẫu.)", 9),
      st("story_seed_2", "Thư gửi mùa đông", ["romance", "slice"], "Mỗi tuần, một lá thư không người gửi xuất hiện trong hòm thư của Lan. Cô quyết định viết thư trả lời. (Truyện mẫu.)", 3),
      st("story_seed_3", "Hồ sơ số mười ba", ["mystery", "horror"], "Một thám tử về hưu nhận được tập hồ sơ cuối cùng — vụ án duy nhất ông chưa bao giờ dám mở. (Truyện mẫu.)", 1),
    ]);
    kvSet("zenith_story_chapters", [
      ch("chap_seed_1", "story_seed_1", "Chương 1 — Ngọn đèn không tắt", "Mai đến đảo vào một chiều sương mù. Con thuyền nhỏ chòng chành, và từ xa, ngọn hải đăng vẫn cháy như một vì sao bị giữ lại giữa trần gian.\n\nÔng lão giữ đèn không nói nhiều. Ông chỉ đưa cho cô một chiếc chìa khoá cũ và dặn: 'Đừng bao giờ để lửa nguội.'\n\nĐêm đó, Mai nghe thấy tiếng ai đó thì thầm bên dưới tầng hầm của ngọn tháp.", "approved", 8),
      ch("chap_seed_2", "story_seed_1", "Chương 2 — Tiếng thì thầm dưới tầng hầm", "Cánh cửa tầng hầm nặng và lạnh. Khi chiếc chìa khoá xoay, một luồng gió ấm tràn lên, mang theo mùi dầu đèn và mùi của biển.\n\nDưới ấy không phải kho chứa, mà là một căn phòng đầy những ngọn đèn nhỏ, mỗi ngọn mang tên một người từng ra khơi và chưa quay về.", "approved", 7),
      ch("chap_seed_3", "story_seed_1", "Chương 3 — Cái tên thứ một trăm lẻ một (chờ duyệt)", "Mai lướt ngón tay qua những ngọn đèn, và dừng lại ở một ngọn còn trống tên. Chữ trên đế đèn bỗng sáng lên, từ từ hiện ra cái tên của chính cô.", "pending", 0),
      ch("chap_seed_4", "story_seed_2", "Chương 1 — Lá thư đầu tiên", "Phong bì màu kem, không tem, không địa chỉ. Lan lật đi lật lại vài lần rồi mới dám mở.\n\n'Hôm nay trời lạnh. Mong bạn nhớ mặc thêm áo.' — chỉ có thế, và một nét chữ nghiêng rất đẹp.", "approved", 3),
      ch("chap_seed_5", "story_seed_3", "Chương 1 — Tập hồ sơ cuối cùng", "Tập hồ sơ nằm trên bàn từ sáng, bìa xám, dây buộc đã sờn. Ông Thành nhìn nó đúng như nhìn một người quen cũ mà mình vẫn né tránh.\n\nNgoài cửa sổ, mưa bắt đầu rơi. Ông kéo sợi dây ra.", "approved", 1),
    ]);
  }
  if (db.prepare("SELECT COUNT(*) AS n FROM hot").get().n === 0) {
    [["story_seed_1", 46], ["story_seed_2", 21], ["story_seed_3", 9]].forEach(([sid, total]) => {
      for (let i = 0; i < 12; i++) db.prepare("INSERT OR IGNORE INTO hot (story_id, day, n) VALUES (?,?,?)").run(sid, dayOf(new Date(Date.now() - DAY * i)), Math.max(1, Math.round(total / 12)));
    });
  }
}
