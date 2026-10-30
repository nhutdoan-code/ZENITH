import translations from "../../src/data/translations.js";
import { mails } from "./repos.js";
import { isoNow, uid } from "./util.js";
import { sendExternal } from "./mailer.js";

// Soạn email theo ngôn ngữ người nhận (dùng chung bản dịch với giao diện)
export function composeMail(lang, kind, vars = {}) {
  const dict = translations[lang] || translations.en;
  const get = (k) => dict[k] ?? translations.en[k] ?? "";
  const fill = (s) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
  return { subject: fill(get(`mail_${kind}_subject`)), body: fill(get(`mail_${kind}_body`)) };
}
// Lưu email vào Hộp thư trong ứng dụng và gửi email thật nếu đã cấu hình SMTP (không chặn luồng xử lý)
export async function sendMail({ userId, to, subject, body }) {
  await mails.save({ id: uid("mail"), userId, to, subject, body, read: false, createdAt: isoNow() });
  sendExternal({ to, subject, text: body });
}
