import translations from "../data/translations";

// Soạn nội dung email theo ngôn ngữ của người nhận. kind: pending | approved | rejected | stmt
export function composeMail(lang, kind, vars = {}) {
  const dict = translations[lang] || translations.en;
  const get = (k) => dict[k] ?? translations.en[k] ?? "";
  const fill = (s) => s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ""));
  return { subject: fill(get(`mail_${kind}_subject`)), body: fill(get(`mail_${kind}_body`)) };
}
