import { createContext, useContext, useEffect, useState } from "react";
import { loadLS, saveLS, uid } from "../utils/helpers";

// Hộp thư MÔ PHỎNG trong app: lưu các email "gửi tới" địa chỉ người dùng đã khai.
// App chạy hoàn toàn trên trình duyệt nên chưa thể gửi email thật (cần backend).
const MailContext = createContext(null);

export function MailProvider({ children }) {
  const [mails, setMails] = useState(() => loadLS("zenith_mails", []));
  useEffect(() => saveLS("zenith_mails", mails), [mails]);

  const sendMail = ({ userId, to, subject, body }) =>
    setMails((prev) => [
      { id: uid("mail"), userId, to, subject, body, createdAt: new Date().toISOString(), read: false },
      ...prev,
    ]);
  const mailsFor = (userId) => mails.filter((m) => m.userId === userId);
  const markRead = (id) => setMails((prev) => prev.map((m) => (m.id === id ? { ...m, read: true } : m)));

  return (
    <MailContext.Provider value={{ mails, sendMail, mailsFor, markRead }}>{children}</MailContext.Provider>
  );
}

export function useMail() {
  return useContext(MailContext);
}
