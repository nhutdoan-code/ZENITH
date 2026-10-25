import { createContext, useContext, useEffect, useState } from "react";
import { loadLS, saveLS } from "../utils/storage";

// Hộp thư trong ứng dụng: do MÁY CHỦ tạo (xác nhận đăng ký tác giả, kết quả duyệt, báo cáo tháng).
// Chưa gửi ra email bên ngoài — cần cấu hình dịch vụ gửi email (SMTP) khi vận hành.
const MailContext = createContext(null);

export function MailProvider({ children }) {
  const [mails, setMails] = useState(() => loadLS("zenith_mails", []));
  useEffect(() => saveLS("zenith_mails", mails), [mails]);
  useEffect(() => {
    const onSync = (e) => { if (e.detail.keys.includes("zenith_mails")) setMails(loadLS("zenith_mails", [])); };
    window.addEventListener("zenith-sync", onSync);
    return () => window.removeEventListener("zenith-sync", onSync);
  }, []);
  const mailsFor = (userId) => mails.filter((m) => m.userId === userId);
  const markRead = (id) => setMails((prev) => prev.map((m) => (m.id === id ? { ...m, read: true } : m)));
  return <MailContext.Provider value={{ mails, mailsFor, markRead }}>{children}</MailContext.Provider>;
}
export function useMail() { return useContext(MailContext); }
