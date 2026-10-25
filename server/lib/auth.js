import crypto from "node:crypto";
import { db, monthOf, kvGet } from "./db.js";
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
const parseData = (row) => ({ ...DEFAULT_DATA, ...JSON.parse(row.data || "{}") });
export const sanitizeUser = (row) => ({ id: row.id, email: row.email, role: row.role, createdAt: row.created_at, ...parseData(row) });
export const publicUser = (row) => {
  const d = parseData(row);
  return { id: row.id, name: d.name, avatar: d.avatar, penName: d.penName, role: row.role, authorStatus: d.authorStatus === "approved" ? "approved" : "none" };
};
export const getUserById = (id) => db.prepare("SELECT * FROM users WHERE id = ?").get(id);
const getUserByEmail = (email) => db.prepare("SELECT * FROM users WHERE email = ?").get(email.trim().toLowerCase());
export const allUsers = () => db.prepare("SELECT * FROM users ORDER BY created_at").all();
const saveData = (id, data) => db.prepare("UPDATE users SET data = ? WHERE id = ?").run(JSON.stringify(data), id);

export function createUser({ id, name, email, password, role = "customer", data = {} }) {
  const uidv = id || uid("user");
  db.prepare("INSERT INTO users (id, email, password_hash, role, created_at, data) VALUES (?,?,?,?,?,?)")
    .run(uidv, email.trim().toLowerCase(), hashPassword(password), role, isoNow(), JSON.stringify({ ...DEFAULT_DATA, name, ...data }));
  return getUserById(uidv);
}

// ===== Phiên đăng nhập (cookie HttpOnly; DB chỉ lưu băm của token) =====
function appendCookie(res, value) {
  const prev = res.getHeader("Set-Cookie");
  res.setHeader("Set-Cookie", prev ? [].concat(prev, value) : value);
}
export function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString("hex");
  const now = Date.now();
  db.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?,?,?,?)").run(sha256(token), userId, now, now + SESSION_MS);
  appendCookie(res, cookieHeader(COOKIE, token, { maxAgeSec: SESSION_MS / 1000, secure: cookieSecure() }));
}
export function endSession(req, res) {
  const token = parseCookies(req)[COOKIE];
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
  appendCookie(res, cookieHeader(COOKIE, "", { maxAgeSec: 0, secure: cookieSecure() }));
}
export function userFromRequest(req) {
  const token = parseCookies(req)[COOKIE];
  if (!token) return null;
  const hash = sha256(token);
  const s = db.prepare("SELECT user_id, expires_at FROM sessions WHERE token_hash = ?").get(hash);
  if (!s || s.expires_at < Date.now()) return null;
  if (s.expires_at - Date.now() < SESSION_MS - 86400000) db.prepare("UPDATE sessions SET expires_at = ? WHERE token_hash = ?").run(Date.now() + SESSION_MS, hash);
  return getUserById(s.user_id) || null;
}
setInterval(() => db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(Date.now()), 3600000).unref();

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
export function register(body) {
  const name = str(body.name, 80);
  const email = str(body.email, 200).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";
  if (!name || !EMAIL_RE.test(email)) throw httpError(400, "invalid_input");
  if (password.length < 8 || password.length > 200) throw httpError(400, "password_too_short");
  if (getUserByEmail(email)) throw httpError(409, "register_error");
  return createUser({ name, email, password });
}
export function login(body) {
  const row = getUserByEmail(str(body.email, 200));
  // luôn băm một lần để thời gian phản hồi không lộ email có tồn tại hay không
  const ok = row ? verifyPassword(String(body.password || ""), row.password_hash) : (verifyPassword("x", "scrypt$AAAAAAAAAAAAAAAAAAAAAA==$AA=="), false);
  if (!ok) throw httpError(401, "login_error");
  return row;
}
export function patchMe(user, body) {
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
  saveData(user.id, d);
  return getUserById(user.id);
}
export function changePassword(user, body) {
  if (!verifyPassword(String(body.current || ""), user.password_hash)) throw httpError(400, "wrong_current_password");
  const next = String(body.next || "");
  if (next.length < 8 || next.length > 200) throw httpError(400, "password_too_short");
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(next), user.id);
}
export function deleteAccount(user, body) {
  if (!verifyPassword(String(body.password || ""), user.password_hash)) throw httpError(400, "wrong_current_password");
  if (user.role === "admin" && db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'").get().n <= 1) throw httpError(400, "last_admin");
  db.transaction(() => {
    ["sessions", "ledger", "reads", "unlocks", "point_profiles"].forEach((t) => db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).run(user.id));
    db.prepare("DELETE FROM users WHERE id = ?").run(user.id);
  })();
}

// ===== Đăng ký quyền tác giả (từ 18 tuổi) + email xác nhận =====
export function requestAuthor(user, body, lang) {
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
  saveData(user.id, d);
  sendMail({ userId: user.id, to: p.contactEmail, ...composeMail(p.lang, "pending", { name: p.fullName, pen: p.penName, site: "Zenith Books" }) });
  return getUserById(user.id);
}
export function decideAuthor(targetId, status) {
  if (!["approved", "rejected"].includes(status)) throw httpError(400, "invalid_input");
  const row = getUserById(targetId);
  if (!row) throw httpError(404, "not_found");
  const d = parseData(row);
  if (d.authorStatus !== "pending") throw httpError(400, "invalid_input");
  d.authorStatus = status;
  if (status === "approved") d.authorApprovedAt = isoNow();
  saveData(row.id, d);
  const p = d.authorProfile || {};
  sendMail({
    userId: row.id, to: p.contactEmail || row.email,
    ...composeMail(p.lang || "vi", status === "approved" ? "approved" : "rejected", { name: p.fullName || d.name, pen: d.penName, site: "Zenith Books" }),
  });
}

// ===== Báo cáo tháng gửi vào Hộp thư (tạo khi tác giả mở app sang tháng mới) =====
export function maybeStatement(user) {
  const d = parseData(user);
  if (d.authorStatus !== "approved") return;
  const cur = monthOf();
  const row = db.prepare("SELECT data FROM point_profiles WHERE user_id = ?").get(user.id);
  const prof = row ? JSON.parse(row.data) : {};
  if (prof.stmtMonth === cur) return;
  db.prepare("INSERT INTO point_profiles (user_id, data) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data")
    .run(user.id, JSON.stringify({ ...prof, stmtMonth: cur }));
  if (d.authorApprovedAt && monthOf(new Date(d.authorApprovedAt)) === cur) return; // vừa được duyệt trong tháng này
  const prevDate = new Date();
  prevDate.setUTCDate(1);
  prevDate.setUTCMonth(prevDate.getUTCMonth() - 1);
  const prev = monthOf(prevDate);
  const ids = kvGet("zenith_stories", []).filter((s) => s.authorId === user.id).map((s) => s.id);
  let hot = 0;
  ids.forEach((sid) => { hot += db.prepare("SELECT COALESCE(SUM(n),0) AS v FROM hot WHERE story_id = ? AND day LIKE ?").get(sid, `${prev}%`).v; });
  const znit = db.prepare("SELECT COALESCE(SUM(delta),0) AS v FROM ledger WHERE user_id = ? AND reason = 'hot' AND day LIKE ?").get(user.id, `${prev}%`).v;
  const p = d.authorProfile || {};
  const [y, m] = prev.split("-");
  sendMail({ userId: user.id, to: p.contactEmail || user.email, ...composeMail(p.lang || "vi", "stmt", { name: p.fullName || d.name, month: `${m}/${y}`, hot, znit, site: "Zenith Books" }) });
}
export const meView = (user) => ({ user: sanitizeUser(user), points: meSummary(user.id) });
