import { useEffect, useState } from "react";

// Giọng đọc "AI" của Zenith dùng bộ chuyển văn bản thành giọng nói (Web Speech API) có sẵn trong trình duyệt/thiết bị.
// Chất lượng và danh sách giọng phụ thuộc vào máy. Có thể nối dịch vụ TTS đám mây (cần máy chủ + khoá API) sau này.
export const LANG_BCP = { vi: "vi-VN", en: "en-US", zh: "zh-CN", ja: "ja-JP", th: "th-TH", fr: "fr-FR", de: "de-DE" };
export const MAX_AUDIO_PARTS = 2;

export const ttsSupported = () => typeof window !== "undefined" && "speechSynthesis" in window;

// Ước lượng thời lượng (giây): ~15 ký tự/giây ở tốc độ 1.0
export const estimateDuration = (text, rate = 1) => Math.max(1, Math.ceil(text.trim().length / (15 * (rate || 1))));

export const fmtTime = (sec) => {
  const s = Math.max(0, Math.round(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

// Cắt văn bản thành các đoạn ngắn (trình duyệt hay ngắt giữa chừng với đoạn đọc quá dài)
export function splitChunks(text, max = 200) {
  const clean = text.replace(/\s+/g, " ").trim();
  const sentences = clean.match(/[^.!?。！？…]+[.!?。！？…]*\s*/g) || [clean];
  const chunks = [];
  let cur = "";
  for (const s of sentences) {
    if (cur && (cur + s).length > max) { chunks.push(cur); cur = s; } else cur += s;
  }
  if (cur) chunks.push(cur);
  const starts = [];
  let acc = 0;
  chunks.forEach((c) => { starts.push(acc); acc += c.length; });
  return { chunks, starts, total: Math.max(1, acc) };
}

export function useVoices(lang) {
  const [voices, setVoices] = useState([]);
  useEffect(() => {
    if (!ttsSupported()) return;
    const load = () => setVoices(window.speechSynthesis.getVoices());
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);
  const prefix = (LANG_BCP[lang] || lang || "vi").slice(0, 2).toLowerCase();
  return voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
}

export function pickVoice(lang, voiceURI) {
  if (!ttsSupported()) return null;
  const all = window.speechSynthesis.getVoices();
  if (voiceURI) { const v = all.find((x) => x.voiceURI === voiceURI); if (v) return v; }
  const prefix = (LANG_BCP[lang] || lang || "vi").slice(0, 2).toLowerCase();
  return all.find((v) => v.lang.toLowerCase().startsWith(prefix)) || null;
}
