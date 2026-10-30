import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { MEDIA_DIR, db, dayOf, touch, tx } from "./db.js";
import { httpError } from "./http.js";
import { HOT_ZNIT_DAILY_CAP, PURCHASE_VND_PER_ZNIT, earn, transfer } from "./points.js";
import * as R from "./repos.js";
import { isoNow, uid } from "./util.js";

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const SHIPPING_FEE = 25000;

// ===== Mã giảm giá =====
export async function checkVoucher(code, subtotal) {
  const v = await R.vouchers.byCode(str(String(code || ""), 40));
  if (!v) return { ok: false, error: "voucher_not_found" };
  if (!v.active) return { ok: false, error: "voucher_inactive" };
  if (v.expiresAt && v.expiresAt < dayOf()) return { ok: false, error: "voucher_expired" };
  if (v.usedCount >= v.maxUses) return { ok: false, error: "voucher_maxed" };
  if (subtotal < v.minOrder) return { ok: false, error: "voucher_min_order", minOrder: v.minOrder };
  let discount = 0;
  if (v.type === "percent") discount = Math.round((subtotal * v.value) / 100);
  if (v.type === "fixed") discount = Math.min(v.value, subtotal);
  return { ok: true, discount, type: v.type, code: v.code, id: v.id };
}

// ===== Đặt hàng: giá, tồn kho, mã giảm giá, Znit thưởng đều do máy chủ tính, trong MỘT giao dịch =====
export async function createOrder(user, body) {
  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length === 0 || items.length > 50) throw httpError(400, "cart_empty");
  const cu = body.customer || {};
  const customer = { name: str(cu.name, 80), phone: str(cu.phone, 30), address: str(cu.address, 200), city: str(cu.city, 80) };
  if (!customer.name || !customer.phone || !customer.address || !customer.city) throw httpError(400, "invalid_input");
  const paymentMethod = body.paymentMethod === "bank" ? "bank" : "cod";

  const qtyById = new Map();
  for (const it of items) {
    const qty = Math.floor(Number(it.qty));
    if (!(qty >= 1 && qty <= 99)) throw httpError(400, "invalid_input");
    qtyById.set(String(it.id), (qtyById.get(String(it.id)) || 0) + qty);
  }
  const ids = [...qtyById.keys()].sort(); // khoá theo thứ tự cố định để tránh deadlock

  return tx(async () => {
    const flash = await db.one("SELECT * FROM flash_sales WHERE id = 'current' AND active AND ends_at > now()");
    const lines = [];
    for (const id of ids) {
      const qty = qtyById.get(id);
      const book = await db.one("SELECT * FROM books WHERE id = $1 FOR UPDATE", [id]); // khoá hàng: hai người mua cùng lúc sẽ xếp hàng
      if (!book) throw httpError(400, "book_not_found");
      if (book.stock < qty) throw httpError(409, "out_of_stock");
      await db.run("UPDATE books SET stock = stock - $2 WHERE id = $1", [id, qty]);
      let price = book.price;
      if (flash) {
        const fi = await db.one("SELECT * FROM flash_sale_items WHERE flash_sale_id = 'current' AND book_id = $1 FOR UPDATE", [id]);
        if (fi && fi.sold_count + qty <= fi.stock_limit) {
          price = fi.sale_price;
          await db.run("UPDATE flash_sale_items SET sold_count = sold_count + $2 WHERE flash_sale_id = 'current' AND book_id = $1", [id, qty]); // hàng đã bị khoá FOR UPDATE ở trên
        }
      }
      lines.push({ id: R.fid(book.id), title: book.title, author: book.author, cover: book.cover, price, qty });
    }
    const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
    let discount = 0, shippingFee = SHIPPING_FEE, voucherCode = null, voucherId = null;
    if (body.voucherCode) {
      const v = await checkVoucher(body.voucherCode, subtotal);
      if (!v.ok) throw httpError(400, v.error);
      // tăng lượt dùng nguyên tử: chỉ thành công khi còn lượt
      if (!(await db.run("UPDATE vouchers SET used_count = used_count + 1 WHERE id = $1 AND used_count < max_uses", [v.id]))) throw httpError(400, "voucher_maxed");
      discount = v.discount; voucherCode = v.code; voucherId = v.id;
      if (v.type === "freeship") shippingFee = 0;
    }
    const total = Math.max(0, subtotal + shippingFee - discount);
    const order = {
      id: `ORDER_${crypto.randomBytes(5).toString("hex").toUpperCase()}`, userId: user.id, customer, items: lines,
      subtotal, shippingFee, discount, voucherCode, total, paymentMethod, status: "pending", createdAt: isoNow(),
    };
    await R.orders.insert(order);
    await db.run(
      "INSERT INTO payments (id, order_id, user_id, provider, method, amount, status, transaction_id) VALUES ($1,$2,$3,'manual',$4,$5,'PENDING',$6)",
      [uid("pay"), order.id, user.id, paymentMethod, total, uid("txn")]
    );
    if (voucherId) await db.run("INSERT INTO voucher_usages (id, voucher_id, user_id, order_id, discount_amount) VALUES ($1,$2,$3,$4,$5)", [uid("vu"), voucherId, user.id, order.id, discount]);
    await Promise.all(["zenith_books", "zenith_flash_sale", "zenith_vouchers"].map(touch));
    // Mua hàng tặng Znit = 1% giá trị hàng (không tính ship), 100₫ = 1 Znit
    const bonus = Math.floor((Math.max(0, subtotal - discount) * 0.01) / PURCHASE_VND_PER_ZNIT);
    const got = bonus > 0 && (await earn(user.id, bonus, "purchase", `order:${order.id}`));
    return { order, bonus: got ? bonus : 0 };
  });
}
// ===== Truyện cộng đồng: độ hot / thưởng đọc / chương VIP =====
const approvedChapter = async (id) => { const c = await R.chapters.get(id); return c && c.status === "approved" ? c : null; };
const hasUnlock = async (userId, chapterId) => !!(await db.one("SELECT 1 FROM chapter_unlocks WHERE user_id = $1 AND chapter_id = $2", [userId, chapterId]));
const canAccess = async (user, ch, story) => !ch.vip || user?.role === "admin" || user?.id === story.authorId || (user && (await hasUnlock(user.id, ch.id)));

// Bấm vào đọc truyện = +1 hot (không giới hạn; chuyển chương không tính; lượt của tác giả không tính)
export async function trackHot(user, storyId) {
  const story = await R.stories.get(storyId);
  if (!story) throw httpError(404, "not_found");
  if (user?.id === story.authorId) return { ok: true, counted: false };
  await tx(async () => {
    await db.run("INSERT INTO hot_daily (story_id, day, n) VALUES ($1, $2, 1) ON CONFLICT (story_id, day) DO UPDATE SET n = hot_daily.n + 1", [storyId, dayOf()]);
    if (user) await db.run("INSERT INTO story_reads (user_id, story_id, n) VALUES ($1, $2, 1) ON CONFLICT (user_id, story_id) DO UPDATE SET n = story_reads.n + 1", [user.id, storyId]);
    if (story.authorId) await earn(story.authorId, 1, "hot", null, HOT_ZNIT_DAILY_CAP);
  });
  return { ok: true, counted: true };
}
export async function readReward(user, chapterId) {
  const ch = await approvedChapter(chapterId);
  const story = ch && (await R.stories.get(ch.storyId));
  if (!ch || !story) throw httpError(404, "not_found");
  if (user.id === story.authorId) return { awards: [] };
  if (!(await canAccess(user, ch, story))) throw httpError(403, "locked");
  return { awards: (await earn(user.id, 5, "read", `read:${ch.id}`)) ? [{ delta: 5, reason: "read" }] : [] };
}
// Mở vĩnh viễn chương VIP bằng Znit — chuyển 1:1 cho tác giả
export async function unlockChapter(user, chapterId) {
  const ch = await approvedChapter(chapterId);
  const story = ch && (await R.stories.get(ch.storyId));
  if (!ch || !story || !ch.vip) throw httpError(404, "not_found");
  if (await canAccess(user, ch, story)) return { ok: true };
  return tx(async () => {
    if (!(await transfer(user.id, story.authorId, ch.vipPrice || 20, "vip_unlock", "vip_income", `vip:${ch.id}:${user.id}`))) throw httpError(402, "rw_not_enough");
    await db.run("INSERT INTO chapter_unlocks (user_id, chapter_id) VALUES ($1,$2) ON CONFLICT DO NOTHING", [user.id, ch.id]);
    return { ok: true };
  });
}
// Xem quảng cáo (mô phỏng) để đọc chương VIP một lần — trả về nội dung, không lưu mở khoá
export async function adPass(chapterId) {
  const ch = await approvedChapter(chapterId);
  if (!ch || !ch.vip) throw httpError(404, "not_found");
  return { content: ch.content };
}
export async function addAudioPlay(id) {
  if (!(await R.audiobooks.addPlay(id))) throw httpError(404, "not_found");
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
