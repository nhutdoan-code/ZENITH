import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { MEDIA_DIR, db, dayOf, kvGet, kvSet } from "./db.js";
import { httpError } from "./http.js";
import { HOT_ZNIT_DAILY_CAP, PURCHASE_VND_PER_ZNIT, earn, transfer } from "./points.js";
import { isoNow } from "./util.js";

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const SHIPPING_FEE = 25000;

// ===== Mã giảm giá =====
export function checkVoucher(code, subtotal) {
  const c = str(String(code || ""), 40).toUpperCase();
  const v = kvGet("zenith_vouchers", []).find((x) => x.code === c);
  if (!v) return { ok: false, error: "voucher_not_found" };
  if (!v.active) return { ok: false, error: "voucher_inactive" };
  if (v.expiresAt && new Date(v.expiresAt) < new Date(dayOf())) return { ok: false, error: "voucher_expired" };
  if (v.usedCount >= v.maxUses) return { ok: false, error: "voucher_maxed" };
  if (subtotal < v.minOrder) return { ok: false, error: "voucher_min_order", minOrder: v.minOrder };
  let discount = 0;
  if (v.type === "percent") discount = Math.round((subtotal * v.value) / 100);
  if (v.type === "fixed") discount = Math.min(v.value, subtotal);
  return { ok: true, discount, type: v.type, code: v.code };
}

// ===== Đặt hàng: giá, tồn kho, mã giảm giá, Znit thưởng đều do máy chủ tính =====
export function createOrder(user, body) {
  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length === 0 || items.length > 50) throw httpError(400, "cart_empty");
  const cu = body.customer || {};
  const customer = { name: str(cu.name, 80), phone: str(cu.phone, 30), address: str(cu.address, 200), city: str(cu.city, 80) };
  if (!customer.name || !customer.phone || !customer.address || !customer.city) throw httpError(400, "invalid_input");
  const paymentMethod = body.paymentMethod === "bank" ? "bank" : "cod";

  return db.transaction(() => {
    const books = kvGet("zenith_books", []);
    const flash = kvGet("zenith_flash_sale", null);
    const flashLive = flash && flash.active && new Date(flash.endsAt) > new Date();
    const qtyById = new Map();
    for (const it of items) {
      const qty = Math.floor(Number(it.qty));
      if (!(qty >= 1 && qty <= 99)) throw httpError(400, "invalid_input");
      qtyById.set(String(it.id), (qtyById.get(String(it.id)) || 0) + qty);
    }
    const lines = [];
    for (const [id, qty] of qtyById) {
      const book = books.find((b) => String(b.id) === id);
      if (!book) throw httpError(400, "book_not_found");
      if (book.stock < qty) throw httpError(409, "out_of_stock");
      let price = book.price;
      const fi = flashLive && flash.items.find((i) => String(i.bookId) === id);
      if (fi && fi.soldCount + qty <= fi.stockLimit) { price = fi.salePrice; fi.soldCount += qty; }
      book.stock -= qty;
      lines.push({ id: book.id, title: book.title, author: book.author, cover: book.cover, price, qty });
    }
    const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
    let discount = 0, shippingFee = SHIPPING_FEE, voucherCode = null;
    if (body.voucherCode) {
      const v = checkVoucher(body.voucherCode, subtotal);
      if (!v.ok) throw httpError(400, v.error);
      discount = v.discount;
      voucherCode = v.code;
      if (v.type === "freeship") shippingFee = 0;
      const vouchers = kvGet("zenith_vouchers", []);
      vouchers.find((x) => x.code === v.code).usedCount += 1;
      kvSet("zenith_vouchers", vouchers);
    }
    const total = Math.max(0, subtotal + shippingFee - discount);
    const order = {
      id: `ORDER_${crypto.randomBytes(5).toString("hex").toUpperCase()}`, userId: user.id, customer, items: lines,
      subtotal, shippingFee, discount, voucherCode, total, paymentMethod, status: "pending", createdAt: isoNow(),
    };
    const orders = kvGet("zenith_orders", []);
    orders.unshift(order);
    kvSet("zenith_orders", orders);
    kvSet("zenith_books", books);
    if (flashLive) kvSet("zenith_flash_sale", flash);
    // Mua hàng tặng Znit = 1% giá trị hàng (không tính ship), 100₫ = 1 Znit
    const bonus = Math.floor((Math.max(0, subtotal - discount) * 0.01) / PURCHASE_VND_PER_ZNIT);
    const got = bonus > 0 && earn(user.id, bonus, "purchase", `order:${order.id}`);
    return { order, bonus: got ? bonus : 0 };
  })();
}

// ===== Truyện cộng đồng: độ hot / thưởng đọc / chương VIP =====
const findChapter = (id) => kvGet("zenith_story_chapters", []).find((c) => c.id === id && c.status === "approved");
const findStory = (id) => kvGet("zenith_stories", []).find((s) => s.id === id);
const hasUnlock = (userId, chapterId) => !!db.prepare("SELECT 1 FROM unlocks WHERE user_id = ? AND chapter_id = ?").get(userId, chapterId);
const canAccess = (user, ch, story) => !ch.vip || user?.role === "admin" || user?.id === story.authorId || (user && hasUnlock(user.id, ch.id));

// Bấm vào đọc truyện = +1 hot (không giới hạn; chuyển chương không tính; lượt của tác giả không tính)
export function trackHot(user, storyId) {
  const story = findStory(storyId);
  if (!story) throw httpError(404, "not_found");
  if (user?.id === story.authorId) return { ok: true, counted: false };
  db.transaction(() => {
    db.prepare("INSERT INTO hot (story_id, day, n) VALUES (?, ?, 1) ON CONFLICT(story_id, day) DO UPDATE SET n = n + 1").run(storyId, dayOf());
    if (user) db.prepare("INSERT INTO reads (user_id, story_id, n) VALUES (?, ?, 1) ON CONFLICT(user_id, story_id) DO UPDATE SET n = n + 1").run(user.id, storyId);
    earn(story.authorId, 1, "hot", null, HOT_ZNIT_DAILY_CAP);
  })();
  return { ok: true, counted: true };
}
export function readReward(user, chapterId) {
  const ch = findChapter(chapterId);
  const story = ch && findStory(ch.storyId);
  if (!ch || !story) throw httpError(404, "not_found");
  if (user.id === story.authorId) return { awards: [] };
  if (!canAccess(user, ch, story)) throw httpError(403, "locked");
  return { awards: earn(user.id, 5, "read", `read:${ch.id}`) ? [{ delta: 5, reason: "read" }] : [] };
}
// Mở vĩnh viễn chương VIP bằng Znit — chuyển 1:1 cho tác giả
export function unlockChapter(user, chapterId) {
  const ch = findChapter(chapterId);
  const story = ch && findStory(ch.storyId);
  if (!ch || !story || !ch.vip) throw httpError(404, "not_found");
  if (canAccess(user, ch, story)) return { ok: true };
  return db.transaction(() => {
    if (!transfer(user.id, story.authorId, ch.vipPrice || 20, "vip_unlock", "vip_income", `vip:${ch.id}:${user.id}`)) throw httpError(402, "rw_not_enough");
    db.prepare("INSERT INTO unlocks (user_id, chapter_id, created_at) VALUES (?,?,?)").run(user.id, ch.id, isoNow());
    return { ok: true };
  })();
}
// Xem quảng cáo (mô phỏng) để đọc chương VIP một lần — trả về nội dung, không lưu mở khoá
export function adPass(chapterId) {
  const ch = findChapter(chapterId);
  if (!ch || !ch.vip) throw httpError(404, "not_found");
  return { content: ch.content };
}
export function addAudioPlay(id) {
  const list = kvGet("zenith_audiobooks", []);
  const b = list.find((x) => x.id === id);
  if (!b) throw httpError(404, "not_found");
  b.plays = (b.plays || 0) + 1;
  kvSet("zenith_audiobooks", list);
  return { ok: true };
}

// ===== Giọng đọc Microsoft Azure TTS (chỉ quản trị viên; khoá nằm ở máy chủ) =====
export const VOICES = [
  { id: "vi-VN-HoaiMyNeural", lang: "vi", label: "Hoài My (Nữ)" },
  { id: "vi-VN-NamMinhNeural", lang: "vi", label: "Nam Minh (Nam)" },
  { id: "en-US-JennyNeural", lang: "en", label: "Jenny (Female)" },
  { id: "zh-CN-XiaoxiaoNeural", lang: "zh", label: "Xiaoxiao (女)" },
  { id: "ja-JP-NanamiNeural", lang: "ja", label: "Nanami (女性)" },
  { id: "th-TH-PremwadeeNeural", lang: "th", label: "Premwadee (หญิง)" },
  { id: "fr-FR-DeniseNeural", lang: "fr", label: "Denise (Femme)" },
  { id: "de-DE-KatjaNeural", lang: "de", label: "Katja (Frau)" },
];
const xmlEscape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
export function buildSsml(text, voice, rate = 1) {
  const pct = Math.round((Math.min(1.4, Math.max(0.7, Number(rate) || 1)) - 1) * 100);
  const lang = voice.split("-").slice(0, 2).join("-");
  return `<speak version='1.0' xml:lang='${lang}'><voice name='${voice}'><prosody rate='${pct >= 0 ? "+" : ""}${pct}%'>${xmlEscape(text)}</prosody></voice></speak>`;
}
function splitForTts(text, max = 1800) {
  const sentences = text.replace(/\s+/g, " ").trim().match(/[^.!?。！？…]+[.!?。！？…]*\s*/g) || [text];
  const out = [];
  let cur = "";
  for (const s of sentences) { if (cur && (cur + s).length > max) { out.push(cur); cur = s; } else cur += s; }
  if (cur) out.push(cur);
  return out;
}
export async function synthesize({ text, voice, rate }) {
  const key = process.env.AZURE_SPEECH_KEY;
  const region = process.env.AZURE_SPEECH_REGION;
  if (!key || !region) throw httpError(503, "tts_not_configured");
  if (!VOICES.some((v) => v.id === voice)) throw httpError(400, "invalid_input");
  const clean = str(text, 40000);
  if (!clean) throw httpError(400, "invalid_input");
  const parts = [];
  for (const chunk of splitForTts(clean)) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 60000);
    let res;
    try {
      res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
        method: "POST",
        headers: { "Ocp-Apim-Subscription-Key": key, "Content-Type": "application/ssml+xml", "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3", "User-Agent": "ZenithBooks" },
        body: buildSsml(chunk, voice, rate), signal: ctrl.signal,
      });
    } catch { throw httpError(502, "tts_failed"); } finally { clearTimeout(timer); }
    if (!res.ok) {
      console.error("Azure TTS lỗi", res.status, (await res.text().catch(() => "")).slice(0, 200));
      throw httpError(502, res.status === 401 || res.status === 403 ? "tts_auth_failed" : "tts_failed");
    }
    parts.push(Buffer.from(await res.arrayBuffer()));
  }
  const buf = Buffer.concat(parts); // các khung MP3 nối tiếp nhau phát liền mạch
  const file = `${crypto.randomUUID()}.mp3`;
  fs.writeFileSync(path.join(MEDIA_DIR, file), buf);
  return { url: `/api/media/${file}`, durationSec: Math.max(1, Math.round((buf.length * 8) / 48000)) };
}

// ===== File âm thanh =====
export const MIME = { ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".wav": "audio/wav", ".ogg": "audio/ogg", ".webm": "audio/webm" };
export const MAX_MEDIA = 80 * 1024 * 1024;
const MEDIA_RE = /^[a-f0-9-]{36}\.(mp3|m4a|wav|ogg|webm)$/;
export function saveMedia(name, buf) {
  const ext = path.extname(name || "").toLowerCase();
  if (!MIME[ext]) throw httpError(400, "unsupported_type");
  const file = `${crypto.randomUUID()}${ext}`;
  fs.writeFileSync(path.join(MEDIA_DIR, file), buf);
  return { url: `/api/media/${file}` };
}
export function streamMedia(req, res, file) {
  if (!MEDIA_RE.test(file)) throw httpError(400, "invalid_file");
  const full = path.join(MEDIA_DIR, file);
  if (!fs.existsSync(full)) throw httpError(404, "not_found");
  const size = fs.statSync(full).size;
  const base = { "Content-Type": MIME[path.extname(file)], "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=31536000, immutable" };
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
  if (m && (m[1] || m[2])) {
    const start = m[1] ? parseInt(m[1], 10) : size - parseInt(m[2], 10);
    let end = m[1] && m[2] ? parseInt(m[2], 10) : size - 1;
    end = Math.min(end, size - 1);
    if (!(start >= 0) || start > end) { res.writeHead(416, { ...base, "Content-Range": `bytes */${size}` }); res.end(); return; }
    res.writeHead(206, { ...base, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": end - start + 1 });
    fs.createReadStream(full, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { ...base, "Content-Length": size });
    fs.createReadStream(full).pipe(res);
  }
}
