// Tiện ích sách nói. Giọng đọc AI dùng Microsoft Azure Text-to-Speech, được gọi từ MÁY CHỦ
// (khoá Azure không bao giờ nằm trong trình duyệt) — xem server/lib/actions.js.
export const MAX_AUDIO_PARTS = 2;
export const LANGS = ["vi", "en", "zh", "ja", "th", "fr", "de"];
// Ước lượng thời lượng (giây) khi chưa có file: ~15 ký tự/giây ở tốc độ 1.0
export const estimateDuration = (text, rate = 1) => Math.max(1, Math.ceil((text || "").trim().length / (15 * (rate || 1))));
export const fmtTime = (sec) => {
  const s = Math.max(0, Math.round(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
