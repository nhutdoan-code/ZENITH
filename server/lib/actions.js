import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { MEDIA_DIR, db, dayOf, tx } from "./db.js";
import { httpError } from "./http.js";
import { HOT_ZNIT_DAILY_CAP, earn, transfer } from "./points.js";
import * as R from "./repos.js";
import { isoNow } from "./util.js";

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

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
