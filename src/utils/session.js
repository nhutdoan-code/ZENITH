// Dữ liệu chỉ tồn tại trong phiên duyệt web hiện tại (đóng tab là mất)
export function loadSession(key, fallback) {
  try { const r = sessionStorage.getItem(key); return r === null ? fallback : JSON.parse(r); } catch { return fallback; }
}
export function saveSession(key, value) {
  try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* bỏ qua */ }
}
