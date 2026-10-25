// Lớp kết nối với máy chủ Zenith (cơ sở dữ liệu thật). Phiên đăng nhập là cookie HttpOnly.
// Chỉ giao diện/ngôn ngữ/giỏ hàng của thiết bị nằm trong trình duyệt.
const LOCAL_ONLY = new Set(["zenith_theme", "zenith_lang", "zenith_cart", "zenith_visitor"]);
const READ_ONLY = new Set(["zenith_users", "zenith_story_hot", "zenith_story_reads", "zenith_story_unlocks", "zenith_points_public"]);
const DOC_KEYS = new Set(["zenith_flash_sale", "zenith_wishlist"]); // ghi nguyên khối
const ID_FN = {
  zenith_story_likes: (r) => `${r.userId}|${r.key}`,
  zenith_story_follows: (r) => `${r.userId}|${r.authorId}`,
  zenith_audio_likes: (r) => `${r.userId}|${r.bookId}`,
};
const idOf = (key, r) => (ID_FN[key] ? ID_FN[key](r) : r.id);

let cache = {};
let boot = { me: null, config: { voices: [], ttsConfigured: false } };
let lastSync = 0;
let lastMeJson = "";
const queues = {};
const emit = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));

export class ApiError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

// Gọi API (cookie phiên tự gửi kèm). Lỗi → ApiError(status, code)
export async function api(path, { method = "GET", body, raw, timeout = 15000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(`/api${path}`, {
      method,
      credentials: "same-origin",
      headers: raw ? { "Content-Type": "application/octet-stream" } : body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: raw ? raw : body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    let data = null;
    try { data = await res.json(); } catch { /* không có JSON */ }
    if (!res.ok) throw new ApiError(res.status, data?.error || "server_error");
    return data;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(0, "network_error");
  } finally {
    clearTimeout(timer);
  }
}

export async function initStorage() {
  const data = await api("/bootstrap", { timeout: 10000 });
  cache = data.state || {};
  boot = { me: data.me, config: data.config || boot.config };
  lastSync = data.time || Date.now();
  lastMeJson = JSON.stringify(data.me);
  setInterval(poll, 5000);
}
export const getBoot = () => boot;
export const isLoggedIn = () => !!boot.me;

async function poll() {
  if (document.hidden) return;
  try {
    const data = await api(`/changes?since=${lastSync}`, { timeout: 8000 });
    lastSync = data.time || lastSync;
    // Đăng nhập/đăng xuất ở tab khác → tải lại để đồng bộ phiên
    if ((data.me?.user?.id || null) !== (boot.me?.user?.id || null)) { window.location.reload(); return; }
    const meJson = JSON.stringify(data.me);
    if (meJson !== lastMeJson) { lastMeJson = meJson; boot.me = data.me; emit("zenith-me", data.me); }
    applyIncoming(data.state);
  } catch { /* mất kết nối tạm thời */ }
}
function applyIncoming(state) {
  const changed = [];
  for (const [key, value] of Object.entries(state || {})) {
    if (JSON.stringify(cache[key]) !== JSON.stringify(value)) { cache[key] = value; changed.push(key); }
  }
  if (changed.length) emit("zenith-sync", { keys: changed });
}
export async function refreshKeys(keys) {
  const data = await api(`/state?keys=${encodeURIComponent(keys.join(","))}`);
  applyIncoming(data.state);
}

export function loadLS(key, fallback) {
  if (LOCAL_ONLY.has(key)) {
    try { const raw = localStorage.getItem(key); return raw === null ? fallback : JSON.parse(raw); } catch { return fallback; }
  }
  return key in cache ? cache[key] : fallback;
}
function diffOps(key, prev, next) {
  const prevMap = new Map((prev || []).map((r) => [idOf(key, r), r]));
  const seen = new Set();
  const upsert = [];
  for (const r of next) {
    const id = idOf(key, r);
    seen.add(id);
    const old = prevMap.get(id);
    if (!old || JSON.stringify(old) !== JSON.stringify(r)) upsert.push(r);
  }
  return { upsert, remove: [...prevMap.keys()].filter((id) => !seen.has(id)) };
}
export function saveLS(key, value) {
  if (LOCAL_ONLY.has(key)) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* hết dung lượng */ }
    return;
  }
  if (READ_ONLY.has(key)) return;
  const prev = cache[key];
  if (JSON.stringify(prev) === JSON.stringify(value)) return;
  cache[key] = value; // cập nhật lạc quan; máy chủ trả lại bản chuẩn
  if (!boot.me) return; // chưa đăng nhập: không có quyền ghi
  const body = DOC_KEYS.has(key) ? { value } : { ops: diffOps(key, prev, value) };
  if (body.ops && body.ops.upsert.length === 0 && body.ops.remove.length === 0) return;
  queues[key] = (queues[key] || Promise.resolve()).then(async () => {
    try {
      const res = await api(`/state/${encodeURIComponent(key)}`, { method: "PUT", body, timeout: 30000 });
      const changed = JSON.stringify(res.value) !== JSON.stringify(cache[key]);
      cache[key] = res.value;
      if (changed) emit("zenith-sync", { keys: [key] });
      if (res.awards?.length) emit("zenith-awards", res.awards);
    } catch (e) {
      console.warn("Không lưu được", key, e.code);
      if (e.status !== 0) refreshKeys([key]).catch(() => {});
    }
  });
}
