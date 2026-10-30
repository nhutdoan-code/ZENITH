import nodemailer from "nodemailer";

// Gửi email thật qua SMTP. Cấu hình bằng SMTP_URL (vd smtps://user:pass@smtp.example.com:465)
// hoặc SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS/SMTP_SECURE. Không cấu hình → chỉ lưu Hộp thư trong ứng dụng.
let transporter = null;
function getTransport() {
  if (transporter !== null) return transporter || null;
  if (process.env.SMTP_URL) transporter = nodemailer.createTransport(process.env.SMTP_URL);
  else if (process.env.SMTP_HOST) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT) || 587, secure: process.env.SMTP_SECURE === "1",
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  } else transporter = false;
  return transporter || null;
}
export const mailEnabled = () => !!getTransport();
export const FROM = () => process.env.MAIL_FROM || "Zenith Books <no-reply@localhost>";

export async function sendExternal({ to, subject, text }) {
  const t = getTransport();
  if (!t || !to) return false;
  try {
    await t.sendMail({ from: FROM(), to, subject, text });
    return true;
  } catch (e) {
    console.error("Gửi email lỗi:", e.message);
    return false;
  }
}
