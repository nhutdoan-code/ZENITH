import { db, touch } from "./db.js";

// ===== Lớp truy cập dữ liệu: mỗi domain một repository, trả về đúng hình dạng JSON mà giao diện đang dùng =====
const iso = (v) => (v ? new Date(v).toISOString() : null);
// Id sách cũ là số (1..31); sách mới là chuỗi. Giữ nguyên kiểu để giao diện so sánh `===` vẫn đúng.
export const fid = (x) => (typeof x === "string" && /^\d+$/.test(x) ? Number(x) : x);

// --- Bộ dựng repository cho bảng đơn giản (một khoá chính "id") ---
// cols: [thuộc tính JSON, cột SQL, loại?]  loại: "ts" (timestamptz→ISO) | "fid" (id sách) | "arr" (text[])
function simple({ key, table, cols, order, immutable = [], idCol = "id" }) {
  const out = (r) => {
    const o = {};
    for (const [prop, col, kind] of cols) {
      const v = r[col];
      o[prop] = kind === "ts" ? iso(v) : kind === "fid" ? fid(v) : v;
    }
    return o;
  };
  const names = cols.map((c) => c[1]);
  const params = (o) => cols.map(([prop, , kind]) => {
    const v = o[prop];
    if (kind === "ts") return v ? new Date(v) : null;
    if (kind === "fid") return v == null ? null : String(v);
    if (kind === "json") return JSON.stringify(v ?? {});
    return v === undefined ? null : v;
  });
  const updates = names.filter((n) => n !== idCol && !immutable.includes(n)).map((n) => `${n} = EXCLUDED.${n}`).join(", ");
  const sql = `INSERT INTO ${table} (${names.join(", ")}) VALUES (${names.map((_, i) => `$${i + 1}`).join(", ")}) ON CONFLICT (${idCol}) DO UPDATE SET ${updates}`;
  return {
    key, out,
    async all(where = "", p = []) { return (await db.q(`SELECT * FROM ${table} ${where} ${order ? `ORDER BY ${order}` : ""}`, p)).map(out); },
    async get(id) { const r = await db.one(`SELECT * FROM ${table} WHERE ${idCol} = $1`, [String(id)]); return r ? out(r) : null; },
    async save(o) { await db.run(sql, params(o)); await touch(key); return o; },
    async remove(id) { await db.run(`DELETE FROM ${table} WHERE ${idCol} = $1`, [String(id)]); await touch(key); },
  };
}

// --- Bảng khoá kép {userId, <field>} (like, theo dõi) ---
function pairs({ key, table, a, b, aProp, bProp }) {
  const split = (id) => { const i = id.indexOf("|"); return [id.slice(0, i), id.slice(i + 1)]; };
  return {
    key,
    async all() { return (await db.q(`SELECT ${a}, ${b} FROM ${table}`)).map((r) => ({ [aProp]: r[a], [bProp]: r[b] })); },
    async get(id) { const [x, y] = split(id); const r = await db.one(`SELECT 1 FROM ${table} WHERE ${a} = $1 AND ${b} = $2`, [x, y]); return r ? { [aProp]: x, [bProp]: y } : null; },
    async save(o) { await db.run(`INSERT INTO ${table} (${a}, ${b}) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [o[aProp], o[bProp]]); await touch(key); },
    async remove(id) { const [x, y] = split(id); await db.run(`DELETE FROM ${table} WHERE ${a} = $1 AND ${b} = $2`, [x, y]); await touch(key); },
  };
}

// ===== Sách =====
const BOOK_PROPS = ["id", "title", "author", "category", "publisher", "publishYear", "price", "oldPrice", "stock", "rating", "cover", "description", "pages"];
const bookOut = (r) => ({
  id: fid(r.id), title: r.title, author: r.author, category: r.category, publisher: r.publisher, publishYear: r.publish_year,
  price: r.price, oldPrice: r.old_price, stock: r.stock, rating: r.rating, cover: r.cover, description: r.description, pages: r.pages, ...r.extra,
});
export const books = {
  key: "zenith_books", out: bookOut,
  all: async () => (await db.q("SELECT * FROM books ORDER BY created_at DESC, CASE WHEN id ~ '^[0-9]+$' THEN id::bigint END ASC, id")).map(bookOut),
  get: async (id) => { const r = await db.one("SELECT * FROM books WHERE id = $1", [String(id)]); return r ? bookOut(r) : null; },
  async save(b) {
    if (b.category) await db.run("INSERT INTO categories (name) VALUES ($1) ON CONFLICT DO NOTHING", [b.category]);
    const extra = Object.fromEntries(Object.entries(b).filter(([k]) => !BOOK_PROPS.includes(k)));
    await db.run(
      `INSERT INTO books (id, title, author, category, publisher, publish_year, price, old_price, stock, rating, cover, description, pages, extra)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, author=EXCLUDED.author, category=EXCLUDED.category, publisher=EXCLUDED.publisher,
         publish_year=EXCLUDED.publish_year, price=EXCLUDED.price, old_price=EXCLUDED.old_price, stock=EXCLUDED.stock, rating=EXCLUDED.rating,
         cover=EXCLUDED.cover, description=EXCLUDED.description, pages=EXCLUDED.pages, extra=EXCLUDED.extra`,
      [String(b.id), b.title, b.author || "", b.category || null, b.publisher || "", b.publishYear || null, b.price, b.oldPrice || 0, b.stock, b.rating || 0, b.cover || "", b.description || "", b.pages || 0, extra]
    );
    await touch("zenith_books");
    return b;
  },
  async remove(id) { await db.run("DELETE FROM books WHERE id = $1", [String(id)]); await touch("zenith_books"); },
};

// ===== Đánh giá, thư, voucher, truyện... =====
export const reviews = simple({ key: "zenith_reviews", table: "reviews", order: "created_at DESC", immutable: ["created_at"], cols: [
  ["id", "id"], ["bookId", "book_id", "fid"], ["orderId", "order_id"], ["userId", "user_id"], ["userName", "user_name"], ["rating", "rating"], ["comment", "comment"], ["createdAt", "created_at", "ts"],
] });
export const mails = simple({ key: "zenith_mails", table: "mails", order: "created_at DESC", immutable: ["created_at"], cols: [
  ["id", "id"], ["userId", "user_id"], ["to", "to_email"], ["subject", "subject"], ["body", "body"], ["read", "read"], ["createdAt", "created_at", "ts"],
] });
const voucherBase = simple({ key: "zenith_vouchers", table: "vouchers", order: "code", cols: [
  ["id", "id"], ["code", "code"], ["type", "type"], ["value", "value"], ["minOrder", "min_order"], ["maxUses", "max_uses"], ["usedCount", "used_count"],
  ["startAt", "start_at", "ts"], ["expiresAt", "expires_at"], ["active", "active"], ["maxDiscount", "max_discount"], ["perUserLimit", "per_user_limit"], ["firstOrderOnly", "first_order_only"], ["rules", "rules", "json"],
] });
export const vouchers = {
  ...voucherBase,
  out: (r) => ({ ...voucherBase.out(r), expiresAt: r.expires_at || "" }),
  all: async () => (await voucherBase.all()).map((v) => ({ ...v, expiresAt: v.expiresAt || "" })),
  get: async (id) => { const v = await voucherBase.get(id); return v && { ...v, expiresAt: v.expiresAt || "" }; },
  // bản ghi cũ chưa có các trường quy tắc mới → dùng mặc định an toàn
  save: (v) => voucherBase.save({ firstOrderOnly: false, maxDiscount: null, perUserLimit: null, startAt: null, rules: {}, ...v, expiresAt: v.expiresAt || null }),
  byCode: async (code) => { const r = await db.one("SELECT * FROM vouchers WHERE upper(code) = upper($1)", [String(code)]); return r ? { ...voucherBase.out(r), expiresAt: r.expires_at || "" } : null; },
};
export const stories = simple({ key: "zenith_stories", table: "stories", order: "created_at DESC", immutable: ["created_at"], cols: [
  ["id", "id"], ["authorId", "author_id"], ["authorName", "author_name"], ["title", "title"], ["synopsis", "synopsis"], ["genres", "genres"], ["cover", "cover"], ["createdAt", "created_at", "ts"], ["updatedAt", "updated_at", "ts"],
] });
export const chapters = simple({ key: "zenith_story_chapters", table: "chapters", order: "created_at", immutable: ["created_at", "story_id"], cols: [
  ["id", "id"], ["storyId", "story_id"], ["title", "title"], ["content", "content"], ["status", "status"], ["rejectReason", "reject_reason"], ["charCount", "char_count"], ["vip", "vip"], ["vipPrice", "vip_price"], ["createdAt", "created_at", "ts"],
] });
export const storyComments = simple({ key: "zenith_story_comments", table: "story_comments", order: "created_at DESC", immutable: ["created_at"], cols: [
  ["id", "id"], ["chapterId", "chapter_id"], ["userId", "user_id"], ["userName", "user_name"], ["text", "text"], ["createdAt", "created_at", "ts"], ["editedAt", "edited_at", "ts"],
] });
export const audioComments = simple({ key: "zenith_audio_comments", table: "audio_comments", order: "created_at DESC", immutable: ["created_at"], cols: [
  ["id", "id"], ["bookId", "book_id"], ["userId", "user_id"], ["userName", "user_name"], ["text", "text"], ["createdAt", "created_at", "ts"], ["editedAt", "edited_at", "ts"],
] });
export const storyLikes = pairs({ key: "zenith_story_likes", table: "story_likes", a: "user_id", b: "key", aProp: "userId", bProp: "key" });
export const storyFollows = pairs({ key: "zenith_story_follows", table: "story_follows", a: "user_id", b: "author_id", aProp: "userId", bProp: "authorId" });
export const audioLikes = pairs({ key: "zenith_audio_likes", table: "audio_likes", a: "user_id", b: "book_id", aProp: "userId", bProp: "bookId" });

// ===== Đơn hàng (kèm dòng hàng và thanh toán mới nhất) =====
export const paymentOut = (p) => p && ({
  id: p.id, status: p.status, method: p.method, provider: p.provider, amount: p.amount, currency: p.currency,
  paidAt: iso(p.paid_at), refundedAmount: p.refunded_amount, expiresAt: iso(p.expires_at), createdAt: iso(p.created_at),
});
const orderOut = (r, items, payment) => ({
  id: r.id, userId: r.user_id, customer: { name: r.customer_name, phone: r.customer_phone, address: r.customer_address, city: r.customer_city },
  items, subtotal: r.subtotal, shippingFee: r.shipping_fee, discount: r.discount, voucherCode: r.voucher_code, total: r.total,
  paymentMethod: r.payment_method, status: r.status, createdAt: iso(r.created_at), cancelledAt: iso(r.cancelled_at),
  payment: paymentOut(payment) || null, paymentStatus: payment?.status || null,
});
async function withItems(rows) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const items = await db.q("SELECT * FROM order_items WHERE order_id = ANY($1) ORDER BY order_id, line_no", [ids]);
  const pays = await db.q("SELECT DISTINCT ON (order_id) * FROM payments WHERE order_id = ANY($1) ORDER BY order_id, created_at DESC, id DESC", [ids]);
  const by = {};
  items.forEach((i) => (by[i.order_id] ||= []).push({ id: fid(i.book_id), title: i.title, author: i.author, cover: i.cover, price: i.price, qty: i.qty }));
  const payBy = Object.fromEntries(pays.map((p) => [p.order_id, p]));
  return rows.map((r) => orderOut(r, by[r.id] || [], payBy[r.id]));
}
export const orders = {
  key: "zenith_orders",
  all: async (userId = null) => withItems(userId
    ? await db.q("SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC", [userId])
    : await db.q("SELECT * FROM orders ORDER BY created_at DESC")),
  get: async (id) => (await withItems(await db.q("SELECT * FROM orders WHERE id = $1", [id])))[0] || null,
  byIdempotencyKey: async (userId, key) => (await withItems(await db.q("SELECT * FROM orders WHERE user_id = $1 AND idempotency_key = $2", [userId, key])))[0] || null,
  async insert(o, idempotencyKey = null) {
    await db.run(
      `INSERT INTO orders (id, user_id, customer_name, customer_phone, customer_address, customer_city, subtotal, shipping_fee, discount, voucher_code, total, payment_method, status, created_at, idempotency_key)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [o.id, o.userId, o.customer.name, o.customer.phone, o.customer.address, o.customer.city, o.subtotal, o.shippingFee, o.discount, o.voucherCode, o.total, o.paymentMethod, o.status, new Date(o.createdAt), idempotencyKey]
    );
    let n = 0;
    for (const i of o.items) await db.run("INSERT INTO order_items (order_id, line_no, book_id, title, author, cover, price, qty, flash) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)", [o.id, n++, String(i.id), i.title, i.author || "", i.cover || "", i.price, i.qty, !!i.flash]);
    await touch("zenith_orders");
  },
  async setStatus(id, status) { await db.run("UPDATE orders SET status = $2, cancelled_at = CASE WHEN $2 = 'cancelled' THEN COALESCE(cancelled_at, now()) ELSE cancelled_at END WHERE id = $1", [id, status]); await touch("zenith_orders"); },
};

// ===== Flash sale (một đợt hiện hành) =====
const FLASH_ID = "current";
export const flashSale = {
  key: "zenith_flash_sale",
  async get() {
    const s = await db.one("SELECT * FROM flash_sales WHERE id = $1", [FLASH_ID]);
    const items = await db.q("SELECT * FROM flash_sale_items WHERE flash_sale_id = $1 ORDER BY book_id", [FLASH_ID]);
    return { active: !!s?.active, endsAt: iso(s?.ends_at) || new Date().toISOString(), items: items.map((i) => ({ bookId: fid(i.book_id), salePrice: i.sale_price, stockLimit: i.stock_limit, soldCount: i.sold_count })) };
  },
  async save(doc) {
    await db.run("INSERT INTO flash_sales (id, active, ends_at) VALUES ($1,$2,$3) ON CONFLICT (id) DO UPDATE SET active = EXCLUDED.active, ends_at = EXCLUDED.ends_at", [FLASH_ID, !!doc.active, new Date(doc.endsAt || Date.now())]);
    await db.run("DELETE FROM flash_sale_items WHERE flash_sale_id = $1", [FLASH_ID]);
    for (const i of doc.items) {
      await db.run("INSERT INTO flash_sale_items (flash_sale_id, book_id, sale_price, stock_limit, sold_count) SELECT $1, id, $3, $4, $5 FROM books WHERE id = $2 ON CONFLICT DO NOTHING",
        [FLASH_ID, String(i.bookId), i.salePrice, i.stockLimit, i.soldCount]);
    }
    await touch("zenith_flash_sale");
  },
};

// ===== Sách nói (kèm các phần) =====
async function audioWithParts(rows) {
  if (!rows.length) return [];
  const parts = await db.q("SELECT * FROM audiobook_parts WHERE audiobook_id = ANY($1) ORDER BY audiobook_id, position", [rows.map((r) => r.id)]);
  const by = {};
  parts.forEach((p) => (by[p.audiobook_id] ||= []).push({ id: p.id, title: p.title, text: p.text_content, voice: p.voice, rate: p.rate, fileUrl: p.file_url, durationSec: p.duration_sec }));
  return rows.map((r) => ({ id: r.id, title: r.title, writer: r.writer, copyright: r.copyright, description: r.description, lang: r.lang, genres: r.genres, cover: r.cover, plays: r.plays, createdAt: iso(r.created_at), parts: by[r.id] || [] }));
}
export const audiobooks = {
  key: "zenith_audiobooks",
  all: async () => audioWithParts(await db.q("SELECT * FROM audiobooks ORDER BY created_at DESC")),
  get: async (id) => (await audioWithParts(await db.q("SELECT * FROM audiobooks WHERE id = $1", [id])))[0] || null,
  async save(b) {
    // plays chỉ tăng qua API đếm lượt nghe, không bị bản sao cũ của admin ghi đè
    await db.run(
      `INSERT INTO audiobooks (id, title, writer, copyright, description, lang, genres, cover, plays, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, writer=EXCLUDED.writer, copyright=EXCLUDED.copyright, description=EXCLUDED.description, lang=EXCLUDED.lang, genres=EXCLUDED.genres, cover=EXCLUDED.cover`,
      [b.id, b.title, b.writer || "", b.copyright || "", b.description || "", b.lang || "vi", b.genres || [], b.cover || "", b.plays || 0, new Date(b.createdAt || Date.now())]
    );
    await db.run("DELETE FROM audiobook_parts WHERE audiobook_id = $1", [b.id]);
    let pos = 0;
    for (const p of b.parts || []) {
      await db.run("INSERT INTO audiobook_parts (id, audiobook_id, position, title, text_content, voice, rate, file_url, duration_sec) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
        [p.id, b.id, pos++, p.title || "", p.text || "", p.voice || "", p.rate || 1, p.fileUrl || "", Math.max(0, Math.round(p.durationSec || 0))]);
    }
    await touch("zenith_audiobooks");
  },
  async remove(id) { await db.run("DELETE FROM audiobooks WHERE id = $1", [id]); await touch("zenith_audiobooks"); },
  async addPlay(id) { const n = await db.run("UPDATE audiobooks SET plays = plays + 1 WHERE id = $1", [id]); await touch("zenith_audiobooks"); return n; },
};

// ===== Yêu thích sách: { userId: [bookId...] } =====
export const wishlist = {
  key: "zenith_wishlist",
  async forUser(userId) {
    const rows = await db.q("SELECT book_id FROM wishlist_items WHERE user_id = $1 ORDER BY created_at", [userId]);
    return rows.length ? { [userId]: rows.map((r) => fid(r.book_id)) } : {};
  },
  async saveFor(userId, ids) {
    await db.run("DELETE FROM wishlist_items WHERE user_id = $1", [userId]);
    await db.run("INSERT INTO wishlist_items (user_id, book_id) SELECT $1, id FROM books WHERE id = ANY($2) ON CONFLICT DO NOTHING", [userId, ids.map(String)]);
    await touch("zenith_wishlist");
  },
};

// Các bộ dữ liệu dạng "danh sách bản ghi" mà /api/state/:key xử lý theo thao tác upsert/remove
export const RECORD_REPOS = {
  zenith_books: books, zenith_reviews: reviews, zenith_mails: mails, zenith_vouchers: vouchers, zenith_stories: stories,
  zenith_story_chapters: chapters, zenith_story_comments: storyComments, zenith_story_likes: storyLikes, zenith_story_follows: storyFollows,
  zenith_audiobooks: audiobooks, zenith_audio_likes: audioLikes, zenith_audio_comments: audioComments, zenith_orders: orders,
};
