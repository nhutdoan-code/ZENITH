import crypto from "node:crypto";
import { db, monthOf, tx } from "./db.js";
import { cookieHeader, httpError, parseCookies } from "./http.js";
import { isoNow, sha256, uid } from "./util.js";
import { composeMail, sendMail } from "./mail.js";
import { meSummary } from "./points.js";

const SESSION_MS = 30 * 86400000;
const COOKIE = "zsid";
export const cookieSecure = () =>
  process.env.COOKIE_SECURE === "1" || (process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "0");

// ===== Mật khẩu: scrypt + muối ngẫu nhiên =====
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString("base64")}$${h.toString("base64")}`;
}
export function verifyPassword(pw, stored) {
  try {
    const [, saltB64, hashB64] = stored.split("$");
    const expected = Buffer.from(hashB64, "base64");
    const actual = crypto.scryptSync(pw, Buffer.from(saltB64, "base64"), expected.length);
    return crypto.timingSafeEqual(actual, expected);
  } catch { return false; }
}

// ===== Người dùng =====
const DEFAULT_DATA = {
  name: "", avatar: "", addresses: [], phone: "", dob: "", gender: "", bio: "", showEmail: false,
  authorStatus: "none", penName: "", authorProfile: null,
};
export const parseData = (row) => ({ ...DEFAULT_DATA, ...(row.data || {}) });
const createdIso = (row) => new Date(row.created_at).toISOString();
export const sanitizeUser = (row) => ({ id: row.id, email: row.email, role: row.role, createdAt: createdIso(row), emailVerified: !!row.email_verified_at, ...parseData(row) });
export const publicUser = (row) => {
  const d = parseData(row);
  return { id: row.id, name: d.name, avatar: d.avatar, penName: d.penName, role: row.role, authorStatus: d.authorStatus === "approved" ? "approved" : "none" };
};
export const getUserById = (id) => db.one("SELECT * FROM users WHERE id = $1", [id]);
const getUserByEmail = (email) => db.one("SELECT * FROM users WHERE lower(email) = lower($1)", [email.trim()]);
export const allUsers = () => db.q("SELECT * FROM users ORDER BY created_at");
const saveData = (id, data) => db.run("UPDATE users SET data = $2 WHERE id = $1", [id, JSON.stringify(data)]);

export async function createUser({ id, name, email, password, role = "customer", data = {}, verified = false }) {
  const uidv = id || uid("user");
  try {
    await db.run(
      "INSERT INTO users (id, email, password_hash, role, email_verified_at, data) VALUES ($1,$2,$3,$4,$5,$6)",
      [uidv, email.trim().toLowerCase(), hashPassword(password), role, verified ? new Date() : null, JSON.stringify({ ...DEFAULT_DATA, name, ...data })]
    );
  } catch (e) {
    if (e.code === "23505") throw httpError(409, "register_error");
    throw e;
  }
  return getUserById(uidv);
}

// ===== Phiên đăng nhập (cookie HttpOnly; DB chỉ lưu băm của token) =====
function appendCookie(res, value) {
  const prev = res.getHeader("Set-Cookie");
  res.setHeader("Set-Cookie", prev ? [].concat(prev, value) : value);
}
export async function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString("hex");
  await db.run("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1,$2,$3)", [sha256(token), userId, new Date(Date.now() + SESSION_MS)]);
  appendCookie(res, cookieHeader(COOKIE, token, { maxAgeSec: SESSION_MS / 1000, secure: cookieSecure() }));
}
export const sessionHashOf = (req) => { const t = parseCookies(req)[COOKIE]; return t ? sha256(t) : null; };
export async function endSession(req, res) {
  const h = sessionHashOf(req);
  if (h) await db.run("DELETE FROM sessions WHERE token_hash = $1", [h]);
  appendCookie(res, cookieHeader(COOKIE, "", { maxAgeSec: 0, secure: cookieSecure() }));
}
export async function userFromRequest(req) {
  const hash = sessionHashOf(req);
  if (!hash) return null;
  const s = await db.one("SELECT user_id, expires_at FROM sessions WHERE token_hash = $1", [hash]);
  if (!s || new Date(s.expires_at).getTime() < Date.now()) return null;
  if (new Date(s.expires_at).getTime() - Date.now() < SESSION_MS - 86400000) {
    await db.run("UPDATE sessions SET expires_at = $2 WHERE token_hash = $1", [hash, new Date(Date.now() + SESSION_MS)]);
  }
  return getUserById(s.user_id);
}
export const purgeSessions = () => db.run("DELETE FROM sessions WHERE expires_at < now()");

// ===== Kiểm tra đầu vào =====
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export function ageOf(dobStr) {
  const b = new Date(dobStr);
  if (Number.isNaN(b.getTime())) return -1;
  const n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  const m = n.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && n.getDate() < b.getDate())) a--;
  return a;
}

// ===== Hành động tài khoản =====
export async function register(body) {
  const name = str(body.name, 80);
  const email = str(body.email, 200).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";
  if (!name || !EMAIL_RE.test(email)) throw httpError(400, "invalid_input");
  if (password.length < 8 || password.length > 200) throw httpError(400, "password_too_short");
  return createUser({ name, email, password });
}
export async function login(body) {
  const row = await getUserByEmail(str(body.email, 200));
  // luôn băm một lần để thời gian phản hồi không lộ email có tồn tại hay không
  const ok = row ? verifyPassword(String(body.password || ""), row.password_hash) : (verifyPassword("x", "scrypt$AAAAAAAAAAAAAAAAAAAAAA==$AA=="), false);
  if (!ok) throw httpError(401, "login_error");
  return row;
}
export async function patchMe(user, body) {
  const d = parseData(user);
  if ("name" in body) { const n = str(body.name, 80); if (!n) throw httpError(400, "invalid_input"); d.name = n; }
  if ("phone" in body) d.phone = str(body.phone, 30);
  if ("dob" in body) d.dob = str(body.dob, 10);
  if ("gender" in body) d.gender = ["", "male", "female", "other"].includes(body.gender) ? body.gender : "";
  if ("bio" in body) d.bio = str(body.bio, 500);
  if ("showEmail" in body) d.showEmail = !!body.showEmail;
  if ("avatar" in body) {
    if (typeof body.avatar !== "string" || body.avatar.length > 700000 || (body.avatar && !body.avatar.startsWith("data:image/"))) throw httpError(400, "invalid_input");
    d.avatar = body.avatar;
  }
  if ("addresses" in body) {
    if (!Array.isArray(body.addresses) || body.addresses.length > 10) throw httpError(400, "invalid_input");
    d.addresses = body.addresses.map((a) => ({
      id: str(a.id, 60) || uid("addr"), label: str(a.label, 60), name: str(a.name, 80), phone: str(a.phone, 30),
      address: str(a.address, 200), city: str(a.city, 80), isDefault: !!a.isDefault,
    }));
  }
  await saveData(user.id, d);
  return getUserById(user.id);
}
// Đổi mật khẩu → thu hồi mọi phiên đăng nhập khác (chỉ giữ phiên hiện tại)
export async function changePassword(user, body, currentHash) {
  if (!verifyPassword(String(body.current || ""), user.password_hash)) throw httpError(400, "wrong_current_password");
  const next = String(body.next || "");
  if (next.length < 8 || next.length > 200) throw httpError(400, "password_too_short");
  await tx(async () => {
    await db.run("UPDATE users SET password_hash = $2 WHERE id = $1", [user.id, hashPassword(next)]);
    await db.run("DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2", [user.id, currentHash || ""]);
  });
}
export async function deleteAccount(user, body) {
  if (!verifyPassword(String(body.password || ""), user.password_hash)) throw httpError(400, "wrong_current_password");
  if (user.role === "admin" && (await db.one("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'")).n <= 1) throw httpError(400, "last_admin");
  await db.run("DELETE FROM users WHERE id = $1", [user.id]); // các bảng liên quan tự xoá theo (ON DELETE CASCADE / SET NULL)
}

// ===== Đăng ký quyền tác giả (từ 18 tuổi) + email xác nhận =====
export async function requestAuthor(user, body, lang) {
  const d = parseData(user);
  if (d.authorStatus === "pending" || d.authorStatus === "approved") throw httpError(400, "invalid_input");
  const p = {
    fullName: str(body.fullName, 80), dob: str(body.dob, 10), phone: str(body.phone, 30),
    contactEmail: str(body.contactEmail, 200), penName: str(body.penName, 40), lang: str(lang, 5) || "vi",
  };
  if (!p.fullName || !p.phone || !p.penName || !EMAIL_RE.test(p.contactEmail)) throw httpError(400, "invalid_input");
  if (ageOf(p.dob) < 18) throw httpError(400, "au_age_error");
  d.authorStatus = "pending";
  d.penName = p.penName;
  d.authorProfile = { ...p, contractVersion: "0.1" };
  d.authorAgreedAt = isoNow();
  await saveData(user.id, d);
  await sendMail({ userId: user.id, to: p.contactEmail, ...composeMail(p.lang, "pending", { name: p.fullName, pen: p.penName, site: "Zenith Books" }) });
  return getUserById(user.id);
}
export async function decideAuthor(targetId, status) {
  if (!["approved", "rejected"].includes(status)) throw httpError(400, "invalid_input");
  const row = await getUserById(targetId);
  if (!row) throw httpError(404, "not_found");
  const d = parseData(row);
  if (d.authorStatus !== "pending") throw httpError(400, "invalid_input");
  d.authorStatus = status;
  if (status === "approved") d.authorApprovedAt = isoNow();
  await saveData(row.id, d);
  const p = d.authorProfile || {};
  await sendMail({
    userId: row.id, to: p.contactEmail || row.email,
    ...composeMail(p.lang || "vi", status === "approved" ? "approved" : "rejected", { name: p.fullName || d.name, pen: d.penName, site: "Zenith Books" }),
  });
}

// ===== Báo cáo tháng gửi vào Hộp thư (tạo khi tác giả mở app sang tháng mới) =====
export async function maybeStatement(user) {
  const d = parseData(user);
  if (d.authorStatus !== "approved") return;
  const cur = monthOf();
  // Đánh dấu nguyên tử: chỉ một yêu cầu đầu tiên trong tháng được gửi
  const claimed = await db.run(
    `INSERT INTO point_accounts (user_id, stmt_month) VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET stmt_month = EXCLUDED.stmt_month WHERE point_accounts.stmt_month IS DISTINCT FROM EXCLUDED.stmt_month`, [user.id, cur]);
  if (!claimed) return;
  if (d.authorApprovedAt && monthOf(new Date(d.authorApprovedAt)) === cur) return; // vừa được duyệt trong tháng này
  const prevDate = new Date();
  prevDate.setUTCDate(1);
  prevDate.setUTCMonth(prevDate.getUTCMonth() - 1);
  const prev = monthOf(prevDate);
  const hot = (await db.one("SELECT COALESCE(SUM(h.n),0) AS v FROM hot_daily h JOIN stories s ON s.id = h.story_id WHERE s.author_id = $1 AND to_char(h.day,'YYYY-MM') = $2", [user.id, prev])).v;
  const znit = (await db.one("SELECT COALESCE(SUM(delta),0) AS v FROM point_transactions WHERE user_id = $1 AND reason = 'hot' AND to_char(day,'YYYY-MM') = $2", [user.id, prev])).v;
  const p = d.authorProfile || {};
  const [y, m] = prev.split("-");
  await sendMail({ userId: user.id, to: p.contactEmail || user.email, ...composeMail(p.lang || "vi", "stmt", { name: p.fullName || d.name, month: `${m}/${y}`, hot, znit, site: "Zenith Books" }) });
}
export const meView = async (user) => ({ user: sanitizeUser(user), points: await meSummary(user.id) });
