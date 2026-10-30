import { db, dayOf } from "./db.js";
import { createUser } from "./auth.js";
import * as R from "./repos.js";
import seedBooks from "../../src/data/books.js";

const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString();

export async function seedAll() {
  const demo = process.env.SEED_DEMO === "1" || (process.env.SEED_DEMO !== "0" && process.env.NODE_ENV !== "production");

  // Danh mục sách gốc (chỉ khi bảng sách còn trống)
  if ((await db.one("SELECT COUNT(*) AS n FROM books")).n === 0) for (const b of seedBooks) await R.books.save(b);

  // Tài khoản quản trị: từ biến môi trường (production) hoặc tài khoản demo (phát triển)
  if (!(await db.one("SELECT 1 FROM users WHERE role = 'admin'"))) {
    if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
      await createUser({ name: process.env.ADMIN_NAME || "Quản trị viên", email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD, role: "admin", verified: true });
      console.log(`Đã tạo tài khoản quản trị: ${process.env.ADMIN_EMAIL}`);
    } else if (demo) {
      await createUser({ id: "admin_seed", name: "Zenith Admin", email: "admin@zenith.com", password: "admin123", role: "admin", verified: true });
    } else {
      console.warn("⚠ Chưa có tài khoản quản trị. Đặt ADMIN_EMAIL và ADMIN_PASSWORD rồi khởi động lại.");
    }
  }
  if (!demo) return;

  const ensure = async (u) => { if (!(await db.one("SELECT 1 FROM users WHERE lower(email) = lower($1)", [u.email]))) await createUser({ ...u, verified: true }); };
  await ensure({ id: "customer_seed", name: "Nguyễn Văn A", email: "customer@zenith.com", password: "customer123",
    data: { addresses: [{ id: "addr_seed_1", label: "Nhà riêng", name: "Nguyễn Văn A", phone: "0901234567", address: "12 Nguyễn Huệ", city: "TP. Hồ Chí Minh", isDefault: true }] } });
  await ensure({ id: "author_seed", name: "Lạc Nhật", email: "author@zenith.com", password: "author123", data: { authorStatus: "approved", penName: "Lạc Nhật" } });

  if ((await db.one("SELECT COUNT(*) AS n FROM vouchers")).n === 0) {
    const exp = "2030-12-31";
    for (const v of [
      { id: "v_welcome10", code: "WELCOME10", type: "percent", value: 10, minOrder: 150000, maxUses: 100, usedCount: 12, expiresAt: exp, active: true },
      { id: "v_sach50k", code: "SACH50K", type: "fixed", value: 50000, minOrder: 300000, maxUses: 50, usedCount: 8, expiresAt: exp, active: true },
      { id: "v_freeship", code: "FREESHIP", type: "freeship", value: 0, minOrder: 0, maxUses: 200, usedCount: 45, expiresAt: exp, active: true },
    ]) await R.vouchers.save(v);
  }
  if ((await db.one("SELECT COUNT(*) AS n FROM flash_sale_items")).n === 0) {
    await R.flashSale.save({ active: true, endsAt: iso(Date.now() + 18 * 3600000), items: [
      { bookId: 15, salePrice: 169000, stockLimit: 40, soldCount: 27 }, { bookId: 17, salePrice: 219000, stockLimit: 30, soldCount: 11 },
      { bookId: 19, salePrice: 149000, stockLimit: 50, soldCount: 38 }, { bookId: 2, salePrice: 119000, stockLimit: 35, soldCount: 20 },
    ] });
  }
  if ((await db.one("SELECT COUNT(*) AS n FROM stories")).n === 0) {
    const now = Date.now();
    const st = (id, title, genres, synopsis, ago) => ({ id, authorId: "author_seed", authorName: "Lạc Nhật", title, genres, synopsis, cover: "", createdAt: iso(now - DAY * ago), updatedAt: null });
    const ch = (id, storyId, title, content, status, ago) => ({ id, storyId, title, content, status, rejectReason: "", charCount: content.length, createdAt: iso(now - DAY * ago), vip: false, vipPrice: 20 });
    for (const s of [
      st("story_seed_1", "Người giữ đèn cuối cùng", ["fantasy", "mystery"], "Trên một hòn đảo nơi ngọn hải đăng không bao giờ tắt, cô gái trẻ Mai nhận ra ánh sáng ấy đang che giấu một bí mật cổ xưa. (Truyện mẫu.)", 9),
      st("story_seed_2", "Thư gửi mùa đông", ["romance", "slice"], "Mỗi tuần, một lá thư không người gửi xuất hiện trong hòm thư của Lan. Cô quyết định viết thư trả lời. (Truyện mẫu.)", 3),
      st("story_seed_3", "Hồ sơ số mười ba", ["mystery", "horror"], "Một thám tử về hưu nhận được tập hồ sơ cuối cùng — vụ án duy nhất ông chưa bao giờ dám mở. (Truyện mẫu.)", 1),
    ]) await R.stories.save(s);
    for (const c of [
      ch("chap_seed_1", "story_seed_1", "Chương 1 — Ngọn đèn không tắt", "Mai đến đảo vào một chiều sương mù. Con thuyền nhỏ chòng chành, và từ xa, ngọn hải đăng vẫn cháy như một vì sao bị giữ lại giữa trần gian.\n\nÔng lão giữ đèn không nói nhiều. Ông chỉ đưa cho cô một chiếc chìa khoá cũ và dặn: 'Đừng bao giờ để lửa nguội.'\n\nĐêm đó, Mai nghe thấy tiếng ai đó thì thầm bên dưới tầng hầm của ngọn tháp.", "approved", 8),
      ch("chap_seed_2", "story_seed_1", "Chương 2 — Tiếng thì thầm dưới tầng hầm", "Cánh cửa tầng hầm nặng và lạnh. Khi chiếc chìa khoá xoay, một luồng gió ấm tràn lên, mang theo mùi dầu đèn và mùi của biển.\n\nDưới ấy không phải kho chứa, mà là một căn phòng đầy những ngọn đèn nhỏ, mỗi ngọn mang tên một người từng ra khơi và chưa quay về.", "approved", 7),
      ch("chap_seed_3", "story_seed_1", "Chương 3 — Cái tên thứ một trăm lẻ một (chờ duyệt)", "Mai lướt ngón tay qua những ngọn đèn, và dừng lại ở một ngọn còn trống tên. Chữ trên đế đèn bỗng sáng lên, từ từ hiện ra cái tên của chính cô.", "pending", 0),
      ch("chap_seed_4", "story_seed_2", "Chương 1 — Lá thư đầu tiên", "Phong bì màu kem, không tem, không địa chỉ. Lan lật đi lật lại vài lần rồi mới dám mở.\n\n'Hôm nay trời lạnh. Mong bạn nhớ mặc thêm áo.' — chỉ có thế, và một nét chữ nghiêng rất đẹp.", "approved", 3),
      ch("chap_seed_5", "story_seed_3", "Chương 1 — Tập hồ sơ cuối cùng", "Tập hồ sơ nằm trên bàn từ sáng, bìa xám, dây buộc đã sờn. Ông Thành nhìn nó đúng như nhìn một người quen cũ mà mình vẫn né tránh.\n\nNgoài cửa sổ, mưa bắt đầu rơi. Ông kéo sợi dây ra.", "approved", 1),
    ]) await R.chapters.save(c);
  }
  if ((await db.one("SELECT COUNT(*) AS n FROM hot_daily")).n === 0) {
    for (const [sid, total] of [["story_seed_1", 46], ["story_seed_2", 21], ["story_seed_3", 9]]) {
      for (let i = 0; i < 12; i++) await db.run("INSERT INTO hot_daily (story_id, day, n) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [sid, dayOf(new Date(Date.now() - DAY * i)), Math.max(1, Math.round(total / 12))]);
    }
  }
}
