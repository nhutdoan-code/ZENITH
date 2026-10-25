import translations from "../../src/data/translations.js";
import { kvGet, kvSet } from "./db.js";
import { isoNow, uid } from "./util.js";

// Soạn email theo ngôn ngữ người nhận (dùng chung bản dịch với giao diện)
export function composeMail(lang, kind, vars = {}) {
  const dict = translations[lang] || translations.en;
  const get = (k) => dict[k] ?? translations.en[k] ?? "";
  const fill = (s) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
  return { subject: fill(get(`mail_${kind}_subject`)), body: fill(get(`mail_${kind}_body`)) };
}
// Lưu email vào Hộp thư trong ứng dụng. Gửi email thật cần cấu hình SMTP — chưa bật mặc định.
export function sendMail({ userId, to, subject, body }) {
  const list = kvGet("zenith_mails", []);
  list.unshift({ id: uid("mail"), userId, to, subject, body, createdAt: isoNow(), read: false });
  kvSet("zenith_mails", list.slice(0, 5000));
}
