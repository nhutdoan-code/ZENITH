// Lớp lưu trữ của app:
//  - Khi máy chủ (server/) đang chạy  → dữ liệu được lưu vào CƠ SỞ DỮ LIỆU của hệ thống (SQLite).
//  - Khi không kết nối được máy chủ   → tạm lưu trong trình duyệt (localStorage), app vẫn dùng được.
// Dữ liệu chỉ thuộc về thiết bị (phiên đăng nhập, giao diện, ngôn ngữ, giỏ hàng) luôn ở trình duyệt.

const LOCAL_ONLY = new Set([
  "zenith_current_user",
  "zenith_theme",
  "zenith_lang",
  "zenith_cart",
  "zenith_visitor",
]);

let online = false;
let cache = {};
let lastSync = 0;
const timers = {};

export const isOnline = () => online;
const isLocal = (key) => LOCAL_ONLY.has(key);

async function api(path, options = {}, timeout = 4000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(`/api${path}`, { ...options, signal: ctrl.signal });
    if (!res.ok) throw new Error(String(res.status));
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function initStorage() {
  try {
    const data = await api("/state", {}, 2500);
    cache = data.state || {};
    lastSync = data.time || Date.now();
    online = true;
    // Đồng bộ thay đổi từ trình duyệt/người dùng khác
    setInterval(pollChanges, 5000);
  } catch {
    online = false;
  }
  return online;
}

async function pollChanges() {
  try {
    const data = await api(`/changes?since=${lastSync}`, {}, 3000);
    lastSync = data.time || lastSync;
    const changed = [];
    for (const [key, value] of Object.entries(data.state || {})) {
      if (isLocal(key)) continue;
      if (JSON.stringify(cache[key]) !== JSON.stringify(value)) {
        cache[key] = value;
        changed.push(key);
      }
    }
    if (changed.length) window.dispatchEvent(new CustomEvent("zenith-sync", { detail: { keys: changed } }));
  } catch { /* mất kết nối tạm thời — thử lại ở lần sau */ }
}

export function loadLS(key, fallback) {
  try {
    if (online && !isLocal(key)) {
      if (key in cache) return cache[key];
      // Di chuyển dữ liệu cũ từ trình duyệt lên DB (một lần)
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    }
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function pushToServer(key) {
  clearTimeout(timers[key]);
  timers[key] = setTimeout(async () => {
    try {
      await api(`/state/${encodeURIComponent(key)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value: cache[key] }),
      }, 10000);
    } catch {
      timers[key] = setTimeout(() => pushToServer(key), 3000); // thử lại
    }
  }, 250);
}

export function saveLS(key, value) {
  if (online && !isLocal(key)) {
    cache[key] = value;
    pushToServer(key);
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* hết dung lượng */ }
}

// Xoá một nhóm dữ liệu (dùng cho nút "Đặt lại dữ liệu demo")
export async function clearKeys(keys) {
  for (const k of keys) {
    localStorage.removeItem(k);
    delete cache[k];
    clearTimeout(timers[k]);
    if (online && !isLocal(k)) {
      try { await api(`/state/${encodeURIComponent(k)}`, { method: "DELETE" }, 4000); } catch { /* bỏ qua */ }
    }
  }
}
