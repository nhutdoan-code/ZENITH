import { db, kvChangedKeys, kvGet, kvHas, kvSet } from "./db.js";
import { allUsers, publicUser, sanitizeUser } from "./auth.js";
import { earn, publicMap } from "./points.js";
import { httpError } from "./http.js";
import { isoNow } from "./util.js";

// Kho dữ liệu dạng tài liệu (key → JSON) với PHÂN QUYỀN THEO TỪNG BẢN GHI.
// Giao diện gửi "thao tác" (upsert/remove); máy chủ kiểm tra quyền từng bản ghi, chuẩn hoá dữ liệu
// và tự cộng Znit khi đủ điều kiện.
const GENRES = ["fantasy", "romance", "mystery", "scifi", "slice", "horror"];
const ORDER_STATUS = ["pending", "processing", "shipped", "delivered", "cancelled"];
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const bool = (v) => !!v;
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]));
const userData = (u) => JSON.parse(u.data || "{}");
const isAuthor = (u) => !!u && userData(u).authorStatus === "approved";
const displayName = (u) => userData(u).name || u.email;
const imgOk = (v) => typeof v === "string" && v.length <= 700000 && (v === "" || v.startsWith("data:image/") || v.startsWith("/"));
const stories = () => kvGet("zenith_stories", []);
const chaptersAll = () => kvGet("zenith_story_chapters", []);
const storyOfChapter = (ch) => stories().find((s) => s.id === ch.storyId);

const adminOnly = (clean) => ({
  create: (rec, c) => (c.isAdmin ? clean(rec) : null),
  update: (old, rec, c) => (c.isAdmin ? clean({ ...old, ...rec }) : null),
  remove: (old, c) => c.isAdmin,
});
const ownLikes = (idFields, validate) => ({
  id: (r) => idFields.map((f) => r[f]).join("|"),
  create: (rec, c) => (c.user && rec.userId === c.user.id && validate(rec, c) ? pick(rec, [...idFields, "userId"]) : null),
  update: () => null,
  remove: (old, c) => !!c.user && old.userId === c.user.id,
});

const POLICIES = {
  zenith_books: adminOnly((r) => ({
    ...r, id: r.id, title: str(r.title, 200), author: str(r.author, 120), category: str(r.category, 60), publisher: str(r.publisher, 120),
    price: num(r.price), oldPrice: num(r.oldPrice), stock: Math.max(0, Math.floor(num(r.stock))), pages: num(r.pages),
    rating: Math.min(5, Math.max(0, num(r.rating))), publishYear: num(r.publishYear), description: str(r.description, 4000),
    cover: typeof r.cover === "string" ? r.cover.slice(0, 700000) : "",
  })),
  zenith_audiobooks: adminOnly((r) => {
    if (JSON.stringify(r).length > 3_000_000) throw httpError(413, "too_large");
    return r;
  }),
  zenith_vouchers: adminOnly((r) => ({
    ...r, code: str(r.code, 40).toUpperCase(), value: num(r.value), minOrder: num(r.minOrder), maxUses: num(r.maxUses, 1),
    usedCount: num(r.usedCount), active: bool(r.active),
  })),
  // Đơn hàng chỉ được tạo qua POST /api/orders; admin chỉ đổi được trạng thái
  zenith_orders: {
    create: () => null,
    update: (old, rec, c) => (c.isAdmin && ORDER_STATUS.includes(rec.status) ? { ...old, status: rec.status } : null),
    remove: () => false,
  },
  zenith_reviews: {
    create: (rec, c) => {
      if (!c.user || rec.userId !== c.user.id) return null;
      const order = kvGet("zenith_orders", []).find((o) => o.id === rec.orderId && o.userId === c.user.id && o.status === "delivered" && o.items.some((i) => String(i.id) === String(rec.bookId)));
      if (!order) return null;
      if (c.list.some((r) => r.orderId === rec.orderId && String(r.bookId) === String(rec.bookId))) return null;
      return {
        id: str(rec.id, 80), bookId: rec.bookId, orderId: rec.orderId, userId: c.user.id, userName: displayName(c.user),
        rating: Math.min(5, Math.max(1, Math.round(num(rec.rating, 5)))), comment: str(rec.comment, 1500), createdAt: isoNow(),
      };
    },
    afterCreate: (r, c) => { if (r.comment.length >= 50 && earn(c.user.id, 15, "review", `review:${r.orderId}:${r.bookId}`)) c.award(c.user.id, 15, "review"); },
    update: () => null,
    remove: (old, c) => c.isAdmin,
  },
  zenith_stories: {
    create: (rec, c) => (isAuthor(c.user) ? {
      id: str(rec.id, 80), authorId: c.user.id, authorName: userData(c.user).penName || displayName(c.user),
      title: str(rec.title, 120), synopsis: str(rec.synopsis, 2000),
      genres: (Array.isArray(rec.genres) ? rec.genres : []).filter((g) => GENRES.includes(g)).slice(0, 3),
      cover: imgOk(rec.cover) ? rec.cover : "", createdAt: isoNow(), updatedAt: null,
    } : null),
    update: (old, rec, c) => ((c.isAdmin || old.authorId === c.user?.id) ? {
      ...old, title: str(rec.title, 120) || old.title, synopsis: str(rec.synopsis, 2000),
      genres: (Array.isArray(rec.genres) ? rec.genres : old.genres).filter((g) => GENRES.includes(g)).slice(0, 3),
      cover: imgOk(rec.cover) ? rec.cover : old.cover, updatedAt: isoNow(),
    } : null),
    remove: (old, c) => c.isAdmin || old.authorId === c.user?.id,
  },
  zenith_story_chapters: {
    create: (rec, c) => {
      const st = stories().find((s) => s.id === rec.storyId);
      if (!st || !c.user || st.authorId !== c.user.id || !isAuthor(c.user)) return null;
      const content = str(rec.content, 200000);
      return {
        id: str(rec.id, 80), storyId: st.id, title: str(rec.title, 150), content, status: "pending", rejectReason: "",
        charCount: content.length, createdAt: isoNow(), vip: bool(rec.vip), vipPrice: Math.min(100, Math.max(5, Math.round(num(rec.vipPrice, 20)))),
      };
    },
    update: (old, rec, c) => {
      const st = storyOfChapter(old);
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
        ...old, title, content, charCount: content.length, vip: bool(rec.vip),
        vipPrice: Math.min(100, Math.max(5, Math.round(num(rec.vipPrice, old.vipPrice || 20)))),
        status: changed ? "pending" : old.status, rejectReason: changed ? "" : old.rejectReason,
      };
    },
    afterUpdate: (old, upd) => {
      if (old.status !== "approved" && upd.status === "approved") {
        const st = storyOfChapter(upd);
        if (st) earn(st.authorId, 50, "author", `author:${upd.id}`);
      }
    },
    remove: (old, c) => c.isAdmin || storyOfChapter(old)?.authorId === c.user?.id,
  },
  zenith_story_likes: ownLikes(["userId", "key"], (r) => typeof r.key === "string" && /^(story|chapter):/.test(r.key) && r.key.length < 120),
  zenith_story_follows: ownLikes(["userId", "authorId"], (r, c) => typeof r.authorId === "string" && r.authorId !== c.user.id),
  zenith_story_comments: {
    create: (rec, c) => {
      const ch = chaptersAll().find((x) => x.id === rec.chapterId && x.status === "approved");
      const text = str(rec.text, 2000);
      if (!c.user || !ch || !text) return null;
      return { id: str(rec.id, 80), chapterId: ch.id, userId: c.user.id, userName: displayName(c.user), text, createdAt: isoNow() };
    },
    afterCreate: (r, c) => { if (r.text.length >= 50 && earn(c.user.id, 10, "comment", `comment:${r.chapterId}`)) c.award(c.user.id, 10, "comment"); },
    update: (old, rec, c) => (c.user && old.userId === c.user.id && str(rec.text, 2000) ? { ...old, text: str(rec.text, 2000), editedAt: isoNow() } : null),
    remove: (old, c) => {
      if (!c.user) return false;
      if (c.isAdmin || old.userId === c.user.id) return true;
      const ch = chaptersAll().find((x) => x.id === old.chapterId);
      return !!ch && storyOfChapter(ch)?.authorId === c.user.id;
    },
  },
  zenith_audio_likes: ownLikes(["userId", "bookId"], (r) => typeof r.bookId === "string"),
  zenith_audio_comments: {
    create: (rec, c) => {
      const text = str(rec.text, 2000);
      if (!c.user || !text || !kvGet("zenith_audiobooks", []).some((b) => b.id === rec.bookId)) return null;
      return { id: str(rec.id, 80), bookId: rec.bookId, userId: c.user.id, userName: displayName(c.user), text, createdAt: isoNow() };
    },
    update: (old, rec, c) => (c.user && old.userId === c.user.id && str(rec.text, 2000) ? { ...old, text: str(rec.text, 2000), editedAt: isoNow() } : null),
    remove: (old, c) => !!c.user && (c.isAdmin || old.userId === c.user.id),
  },
  zenith_mails: {
    create: () => null,
    update: (old, rec, c) => (c.user && old.userId === c.user.id ? { ...old, read: bool(rec.read) } : null),
    remove: (old, c) => !!c.user && old.userId === c.user.id,
  },
  zenith_flash_sale: {
    doc: (old, value, c) => {
      if (!c.isAdmin) throw httpError(403, "forbidden");
      if (!value || !Array.isArray(value.items)) throw httpError(400, "invalid_input");
      return { active: bool(value.active), endsAt: str(value.endsAt, 40), items: value.items.slice(0, 50).map((i) => ({
        bookId: i.bookId, salePrice: num(i.salePrice), stockLimit: Math.max(1, Math.floor(num(i.stockLimit, 1))), soldCount: Math.max(0, Math.floor(num(i.soldCount))),
      })) };
    },
  },
  zenith_wishlist: {
    doc: (old, value, c) => {
      if (!c.user) throw httpError(401, "login_required");
      const mine = Array.isArray(value?.[c.user.id]) ? value[c.user.id].filter((x) => typeof x === "string" || typeof x === "number").slice(0, 500) : [];
      return { ...(old || {}), [c.user.id]: mine };
    },
  },
};

const VIRTUAL = ["zenith_users", "zenith_story_hot", "zenith_story_reads", "zenith_story_unlocks", "zenith_points_public"];
export const STATE_KEYS = [...Object.keys(POLICIES), ...VIRTUAL];
const VOLATILE = ["zenith_story_hot", "zenith_points_public", "zenith_story_unlocks"];

// ===== Đọc: mỗi người chỉ thấy phần dữ liệu của mình =====
function chaptersFor(user) {
  const sts = new Map(stories().map((s) => [s.id, s]));
  const unlocked = user ? new Set(db.prepare("SELECT chapter_id FROM unlocks WHERE user_id = ?").all(user.id).map((r) => r.chapter_id)) : new Set();
  const admin = user?.role === "admin";
  return chaptersAll()
    .filter((c) => c.status === "approved" || admin || (user && sts.get(c.storyId)?.authorId === user.id))
    .map((c) => {
      if (!c.vip) return c;
      const entitled = admin || (user && sts.get(c.storyId)?.authorId === user.id) || unlocked.has(c.id);
      return entitled ? c : { ...c, content: `${c.content.slice(0, 160)}…`, locked: true };
    });
}
export function readKey(key, user) {
  switch (key) {
    case "zenith_users": return user?.role === "admin" ? allUsers().map(sanitizeUser) : allUsers().map(publicUser);
    case "zenith_orders": { const l = kvGet(key, []); return user?.role === "admin" ? l : user ? l.filter((o) => o.userId === user.id) : []; }
    case "zenith_mails": return user ? kvGet(key, []).filter((m) => m.userId === user.id) : [];
    case "zenith_vouchers": return user?.role === "admin" ? kvGet(key, []) : [];
    case "zenith_story_hot": return db.prepare("SELECT story_id AS s, day AS d, n FROM hot").all();
    case "zenith_story_reads": {
      if (!user) return {};
      const m = {};
      db.prepare("SELECT story_id, n FROM reads WHERE user_id = ?").all(user.id).forEach((r) => { m[r.story_id] = r.n; });
      return { [user.id]: m };
    }
    case "zenith_story_unlocks": return user ? db.prepare("SELECT user_id AS userId, chapter_id AS chapterId FROM unlocks WHERE user_id = ?").all(user.id) : [];
    case "zenith_points_public": return publicMap();
    case "zenith_story_chapters": return chaptersFor(user);
    case "zenith_wishlist": { const w = kvGet(key, {}); return user && w[user.id] ? { [user.id]: w[user.id] } : {}; }
    default: return kvHas(key) ? kvGet(key) : undefined;
  }
}
export function stateFor(user, keys = null) {
  const state = {};
  for (const k of keys || STATE_KEYS) {
    if (!STATE_KEYS.includes(k)) continue;
    const v = readKey(k, user);
    if (v !== undefined) state[k] = v;
  }
  return state;
}
export function changesFor(user, since) {
  const changed = new Set([...kvChangedKeys(since).filter((k) => STATE_KEYS.includes(k)), ...VOLATILE]);
  if (user) changed.add("zenith_users");
  return stateFor(user, [...changed]);
}

// ===== Ghi: áp dụng thao tác theo chính sách =====
export function applyPut(key, body, user) {
  const pol = POLICIES[key];
  if (!pol) throw httpError(403, "forbidden");
  const ctx = { user, isAdmin: user?.role === "admin", awards: [], list: [] };
  ctx.award = (userId, delta, reason) => { if (user && userId === user.id) ctx.awards.push({ delta, reason }); };
  db.transaction(() => {
    if (pol.doc) { kvSet(key, pol.doc(kvGet(key, null), body.value, ctx)); return; }
    if (!body.ops || typeof body.ops !== "object") throw httpError(400, "invalid_input");
    const idOf = pol.id || ((r) => r.id);
    const existing = kvGet(key, []);
    ctx.list = existing;
    const map = new Map(existing.map((r) => [idOf(r), r]));
    const created = [];
    const upserts = Array.isArray(body.ops.upsert) ? body.ops.upsert.slice(0, 500) : [];
    const removes = Array.isArray(body.ops.remove) ? body.ops.remove.slice(0, 500) : [];
    for (const rec of upserts) {
      if (!rec || typeof rec !== "object") continue;
      const id = idOf(rec);
      if (!id) continue;
      const old = map.get(id);
      if (!old) {
        const made = pol.create?.(rec, ctx);
        if (made) { created.push(made); map.set(idOf(made), made); pol.afterCreate?.(made, ctx); }
      } else {
        const upd = pol.update?.(old, rec, ctx);
        if (upd) { map.set(id, upd); pol.afterUpdate?.(old, upd, ctx); }
      }
    }
    for (const id of removes) {
      const old = map.get(id);
      if (old && pol.remove?.(old, ctx)) map.delete(id);
    }
    const createdIds = new Set(created.map((r) => idOf(r)));
    kvSet(key, [...created, ...[...map.values()].filter((r) => !createdIds.has(idOf(r)))]);
  })();
  return { value: readKey(key, user), awards: ctx.awards };
}
