import { changedKeys, db, tx } from "./db.js";
import { allUsers, publicUser, sanitizeUser } from "./auth.js";
import { earn, publicMap } from "./points.js";
import { httpError } from "./http.js";
import { isoNow } from "./util.js";
import { ORDER_STATUS, transitionOrder } from "./orders.js";
import { normalizeRules } from "./vouchers.js";
import * as R from "./repos.js";

// Kho dữ liệu với PHÂN QUYỀN THEO TỪNG BẢN GHI. Giao diện gửi "thao tác" (upsert/remove); máy chủ kiểm tra
// quyền từng bản ghi, chuẩn hoá dữ liệu, tự cộng Znit khi đủ điều kiện, rồi ghi vào các bảng quan hệ.
const GENRES = ["fantasy", "romance", "mystery", "scifi", "slice", "horror"];
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const bool = (v) => !!v;
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]));
const isAuthor = (u) => !!u && (u.data || {}).authorStatus === "approved";
const displayName = (u) => (u.data || {}).name || u.email;
const imgOk = (v) => typeof v === "string" && v.length <= 700000 && (v === "" || v.startsWith("data:image/") || v.startsWith("/"));
const vipPrice = (v, d = 20) => Math.min(100, Math.max(5, Math.round(num(v, d))));

const adminOnly = (clean) => ({
  create: async (rec, c) => (c.isAdmin ? clean(rec) : null),
  update: async (old, rec, c) => (c.isAdmin ? clean({ ...old, ...rec }) : null),
  remove: async (old, c) => c.isAdmin,
});
const ownPairs = (idFields, validate) => ({
  id: (r) => idFields.map((f) => r[f]).join("|"),
  create: async (rec, c) => (c.user && rec.userId === c.user.id && validate(rec, c) ? pick(rec, [...idFields, "userId"]) : null),
  update: async () => null,
  remove: async (old, c) => !!c.user && old.userId === c.user.id,
});

const POLICIES = {
  zenith_books: adminOnly((r) => ({
    ...r, id: r.id, title: str(r.title, 200), author: str(r.author, 120), category: str(r.category, 60), publisher: str(r.publisher, 120),
    price: Math.max(0, Math.round(num(r.price))), oldPrice: Math.max(0, Math.round(num(r.oldPrice))), stock: Math.max(0, Math.floor(num(r.stock))),
    pages: Math.max(0, Math.floor(num(r.pages))), rating: Math.min(5, Math.max(0, num(r.rating))), publishYear: r.publishYear ? Math.floor(num(r.publishYear)) : null,
    description: str(r.description, 4000), cover: typeof r.cover === "string" ? r.cover.slice(0, 700000) : "",
  })),
  zenith_audiobooks: adminOnly((r) => {
    if (JSON.stringify(r).length > 3_000_000) throw httpError(413, "too_large");
    return r;
  }),
  zenith_vouchers: adminOnly((r) => ({
    ...r, code: str(r.code, 40).toUpperCase(), type: ["percent", "fixed", "freeship"].includes(r.type) ? r.type : "fixed",
    value: Math.max(0, Math.round(num(r.value))), minOrder: Math.max(0, Math.round(num(r.minOrder))),
    maxUses: Math.max(0, Math.floor(num(r.maxUses, 1))), usedCount: Math.max(0, Math.floor(num(r.usedCount))), active: bool(r.active),
    expiresAt: str(r.expiresAt, 10) || null,
    startAt: r.startAt ? new Date(r.startAt).toISOString() : null,
    maxDiscount: r.maxDiscount == null || r.maxDiscount === "" ? null : Math.max(0, Math.round(num(r.maxDiscount))),
    perUserLimit: r.perUserLimit == null || r.perUserLimit === "" ? null : Math.max(1, Math.floor(num(r.perUserLimit, 1))),
    firstOrderOnly: bool(r.firstOrderOnly), rules: normalizeRules(r.rules),
  })),
  // Đơn hàng chỉ được tạo qua POST /api/orders; admin chỉ đổi được trạng thái
  zenith_orders: {
    create: async () => null,
    // Chuyển trạng thái qua máy trạng thái (có tác dụng phụ: hoàn kho khi huỷ, thu COD khi giao); chuyển sai thứ tự bị bỏ qua
    update: async (old, rec, c) => {
      if (!c.isAdmin || !ORDER_STATUS.includes(rec.status)) return null;
      try { return await transitionOrder(old.id, rec.status); } catch (e) { if (e.status === 409) return null; throw e; }
    },
    remove: async () => false,
  },
  zenith_reviews: {
    create: async (rec, c) => {
      if (!c.user || rec.userId !== c.user.id) return null;
      const order = await R.orders.get(String(rec.orderId));
      if (!order || order.userId !== c.user.id || order.status !== "delivered" || !order.items.some((i) => String(i.id) === String(rec.bookId))) return null;
      if (await db.one("SELECT 1 FROM reviews WHERE order_id = $1 AND book_id = $2", [order.id, String(rec.bookId)])) return null;
      return {
        id: str(rec.id, 80), bookId: rec.bookId, orderId: order.id, userId: c.user.id, userName: displayName(c.user),
        rating: Math.min(5, Math.max(1, Math.round(num(rec.rating, 5)))), comment: str(rec.comment, 1500), createdAt: isoNow(),
      };
    },
    afterCreate: async (r, c) => { if (r.comment.length >= 50 && (await earn(c.user.id, 15, "review", `review:${r.orderId}:${r.bookId}`))) c.award(c.user.id, 15, "review"); },
    update: async () => null,
    remove: async (old, c) => c.isAdmin,
  },
  zenith_stories: {
    create: async (rec, c) => (isAuthor(c.user) ? {
      id: str(rec.id, 80), authorId: c.user.id, authorName: (c.user.data || {}).penName || displayName(c.user),
      title: str(rec.title, 120), synopsis: str(rec.synopsis, 2000),
      genres: (Array.isArray(rec.genres) ? rec.genres : []).filter((g) => GENRES.includes(g)).slice(0, 3),
      cover: imgOk(rec.cover) ? rec.cover : "", createdAt: isoNow(), updatedAt: null,
    } : null),
    update: async (old, rec, c) => ((c.isAdmin || old.authorId === c.user?.id) ? {
      ...old, title: str(rec.title, 120) || old.title, synopsis: str(rec.synopsis, 2000),
      genres: (Array.isArray(rec.genres) ? rec.genres : old.genres).filter((g) => GENRES.includes(g)).slice(0, 3),
      cover: imgOk(rec.cover) ? rec.cover : old.cover, updatedAt: isoNow(),
    } : null),
    remove: async (old, c) => c.isAdmin || old.authorId === c.user?.id,
  },
  zenith_story_chapters: {
    create: async (rec, c) => {
      const st = await R.stories.get(String(rec.storyId));
      if (!st || !c.user || st.authorId !== c.user.id || !isAuthor(c.user)) return null;
      const content = str(rec.content, 200000);
      return {
        id: str(rec.id, 80), storyId: st.id, title: str(rec.title, 150), content, status: "pending", rejectReason: "",
        charCount: content.length, createdAt: isoNow(), vip: bool(rec.vip), vipPrice: vipPrice(rec.vipPrice),
      };
    },
    update: async (old, rec, c) => {
      const st = await R.stories.get(old.storyId);
      if (!st) return null;
      if (c.isAdmin) {
        if (!["approved", "rejected", "pending"].includes(rec.status)) return null;
        return { ...old, status: rec.status, rejectReason: str(rec.rejectReason, 300) };
      }
      if (st.authorId !== c.user?.id) return null;
      const title = str(rec.title, 150) || old.title;
      const content = typeof rec.content === "string" ? str(rec.content, 200000) : old.content;
      const changed = title !== old.title || content !== old.content;
      return {
        ...old, title, content, charCount: content.length, vip: bool(rec.vip), vipPrice: vipPrice(rec.vipPrice, old.vipPrice || 20),
        status: changed ? "pending" : old.status, rejectReason: changed ? "" : old.rejectReason,
      };
    },
    afterUpdate: async (old, upd) => {
      if (old.status !== "approved" && upd.status === "approved") {
        const st = await R.stories.get(upd.storyId);
        if (st?.authorId) await earn(st.authorId, 50, "author", `author:${upd.id}`);
      }
    },
    remove: async (old, c) => c.isAdmin || (await R.stories.get(old.storyId))?.authorId === c.user?.id,
  },
  zenith_story_likes: ownPairs(["userId", "key"], (r) => typeof r.key === "string" && /^(story|chapter):/.test(r.key) && r.key.length < 120),
  zenith_story_follows: ownPairs(["userId", "authorId"], (r, c) => typeof r.authorId === "string" && r.authorId !== c.user.id),
  zenith_story_comments: {
    create: async (rec, c) => {
      const ch = await R.chapters.get(String(rec.chapterId));
      const text = str(rec.text, 2000);
      if (!c.user || !ch || ch.status !== "approved" || !text) return null;
      return { id: str(rec.id, 80), chapterId: ch.id, userId: c.user.id, userName: displayName(c.user), text, createdAt: isoNow(), editedAt: null };
    },
    afterCreate: async (r, c) => { if (r.text.length >= 50 && (await earn(c.user.id, 10, "comment", `comment:${r.chapterId}`))) c.award(c.user.id, 10, "comment"); },
    update: async (old, rec, c) => (c.user && old.userId === c.user.id && str(rec.text, 2000) ? { ...old, text: str(rec.text, 2000), editedAt: isoNow() } : null),
    remove: async (old, c) => {
      if (!c.user) return false;
      if (c.isAdmin || old.userId === c.user.id) return true;
      const ch = await R.chapters.get(old.chapterId);
      return !!ch && (await R.stories.get(ch.storyId))?.authorId === c.user.id;
    },
  },
  zenith_audio_likes: ownPairs(["userId", "bookId"], (r) => typeof r.bookId === "string"),
  zenith_audio_comments: {
    create: async (rec, c) => {
      const text = str(rec.text, 2000);
      if (!c.user || !text || !(await R.audiobooks.get(String(rec.bookId)))) return null;
      return { id: str(rec.id, 80), bookId: rec.bookId, userId: c.user.id, userName: displayName(c.user), text, createdAt: isoNow(), editedAt: null };
    },
    update: async (old, rec, c) => (c.user && old.userId === c.user.id && str(rec.text, 2000) ? { ...old, text: str(rec.text, 2000), editedAt: isoNow() } : null),
    remove: async (old, c) => !!c.user && (c.isAdmin || old.userId === c.user.id),
  },
  zenith_mails: {
    create: async () => null,
    update: async (old, rec, c) => (c.user && old.userId === c.user.id ? { ...old, read: bool(rec.read) } : null),
    remove: async (old, c) => !!c.user && old.userId === c.user.id,
  },
  // Tài liệu nguyên khối
  zenith_flash_sale: {
    doc: async (value, c) => {
      if (!c.isAdmin) throw httpError(403, "forbidden");
      if (!value || !Array.isArray(value.items)) throw httpError(400, "invalid_input");
      await R.flashSale.save({ active: bool(value.active), endsAt: str(value.endsAt, 40), items: value.items.slice(0, 50).map((i) => ({
        bookId: i.bookId, salePrice: Math.max(0, Math.round(num(i.salePrice))), stockLimit: Math.max(1, Math.floor(num(i.stockLimit, 1))), soldCount: Math.max(0, Math.floor(num(i.soldCount))),
      })) });
    },
  },
  zenith_wishlist: {
    doc: async (value, c) => {
      if (!c.user) throw httpError(401, "login_required");
      const mine = Array.isArray(value?.[c.user.id]) ? value[c.user.id].filter((x) => typeof x === "string" || typeof x === "number").slice(0, 500) : [];
      await R.wishlist.saveFor(c.user.id, mine);
    },
  },
};
// Đơn hàng: transitionOrder đã ghi trạng thái nên save là no-op
const REPOS = { ...R.RECORD_REPOS, zenith_orders: { ...R.orders, save: async () => {} } };

const VIRTUAL = ["zenith_users", "zenith_story_hot", "zenith_story_reads", "zenith_story_unlocks", "zenith_points_public"];
export const STATE_KEYS = [...Object.keys(POLICIES), ...VIRTUAL];
const VOLATILE = ["zenith_story_hot", "zenith_points_public", "zenith_story_unlocks"];

// ===== Đọc: mỗi người chỉ thấy phần dữ liệu của mình =====
async function chaptersFor(user) {
  const rows = await db.q(
    `SELECT c.*, s.author_id AS story_author,
            EXISTS (SELECT 1 FROM chapter_unlocks u WHERE u.chapter_id = c.id AND u.user_id = $1) AS unlocked
       FROM chapters c JOIN stories s ON s.id = c.story_id ORDER BY c.created_at`, [user?.id || ""]);
  const admin = user?.role === "admin";
  return rows
    .filter((r) => r.status === "approved" || admin || (user && r.story_author === user.id))
    .map((r) => {
      const c = R.chapters.out(r);
      if (!c.vip) return c;
      const entitled = admin || (user && r.story_author === user.id) || r.unlocked;
      return entitled ? c : { ...c, content: `${c.content.slice(0, 160)}…`, locked: true };
    });
}

export async function readKey(key, user) {
  switch (key) {
    case "zenith_users": { const rows = await allUsers(); return user?.role === "admin" ? rows.map(sanitizeUser) : rows.map(publicUser); }
    case "zenith_orders": return user?.role === "admin" ? R.orders.all() : user ? R.orders.all(user.id) : [];
    case "zenith_mails": return user ? R.mails.all("WHERE user_id = $1", [user.id]) : [];
    case "zenith_vouchers": return user?.role === "admin" ? R.vouchers.all() : [];
    case "zenith_story_hot": return db.q("SELECT story_id AS s, day AS d, n FROM hot_daily");
    case "zenith_story_reads": {
      if (!user) return {};
      const m = {};
      (await db.q("SELECT story_id, n FROM story_reads WHERE user_id = $1", [user.id])).forEach((r) => { m[r.story_id] = r.n; });
      return { [user.id]: m };
    }
    case "zenith_story_unlocks": return user ? db.q("SELECT user_id AS \"userId\", chapter_id AS \"chapterId\" FROM chapter_unlocks WHERE user_id = $1", [user.id]) : [];
    case "zenith_points_public": return publicMap();
    case "zenith_story_chapters": return chaptersFor(user);
    case "zenith_wishlist": return user ? R.wishlist.forUser(user.id) : {};
    case "zenith_flash_sale": return R.flashSale.get();
    default: return REPOS[key] ? REPOS[key].all() : undefined;
  }
}
export async function stateFor(user, keys = null) {
  const state = {};
  for (const k of keys || STATE_KEYS) {
    if (!STATE_KEYS.includes(k)) continue;
    const v = await readKey(k, user);
    if (v !== undefined) state[k] = v;
  }
  return state;
}
export async function changesFor(user, since) {
  const changed = new Set([...(await changedKeys(since)).filter((k) => STATE_KEYS.includes(k)), ...VOLATILE]);
  if (user) changed.add("zenith_users");
  return stateFor(user, [...changed]);
}

// ===== Ghi: áp dụng thao tác theo chính sách (trong một giao dịch) =====
export async function applyPut(key, body, user) {
  const pol = POLICIES[key];
  if (!pol) throw httpError(403, "forbidden");
  const ctx = { user, isAdmin: user?.role === "admin", awards: [] };
  ctx.award = (userId, delta, reason) => { if (user && userId === user.id) ctx.awards.push({ delta, reason }); };
  await tx(async () => {
    if (pol.doc) { await pol.doc(body.value, ctx); return; }
    if (!body.ops || typeof body.ops !== "object") throw httpError(400, "invalid_input");
    const repo = REPOS[key];
    const idOf = pol.id || ((r) => r.id);
    const upserts = Array.isArray(body.ops.upsert) ? body.ops.upsert.slice(0, 500) : [];
    const removes = Array.isArray(body.ops.remove) ? body.ops.remove.slice(0, 500) : [];
    for (const rec of upserts) {
      if (!rec || typeof rec !== "object") continue;
      const id = idOf(rec);
      if (!id) continue;
      const old = await repo.get(id);
      if (!old) {
        const made = await pol.create?.(rec, ctx);
        if (made) { await repo.save(made); await pol.afterCreate?.(made, ctx); }
      } else {
        const upd = await pol.update?.(old, rec, ctx);
        if (upd) { await repo.save(upd); await pol.afterUpdate?.(old, upd, ctx); }
      }
    }
    for (const id of removes) {
      const old = await repo.get(id);
      if (old && (await pol.remove?.(old, ctx))) await repo.remove(id);
    }
  });
  return { value: await readKey(key, user), awards: ctx.awards };
}
