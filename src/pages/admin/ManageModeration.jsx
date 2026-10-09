import { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useStories } from "../../context/StoriesContext";
import { useLang } from "../../context/LangContext";
import { useToast } from "../../context/ToastContext";
import { useMail } from "../../context/MailContext";
import { composeMail } from "../../utils/mailTemplates";

export default function ManageModeration() {
  const { users, setAuthorStatus } = useAuth();
  const { chapters, stories, moderateChapter } = useStories();
  const { t } = useLang();
  const { showToast } = useToast();
  const { sendMail } = useMail();
  const [reasons, setReasons] = useState({});
  const [open, setOpen] = useState(null);

  const pendingAuthors = users.filter((u) => u.authorStatus === "pending");

  // Gửi email (mô phỏng) tới email liên hệ của người đăng ký, theo ngôn ngữ họ dùng khi đăng ký
  const decide = (u, status) => {
    setAuthorStatus(u.id, status);
    const p = u.authorProfile || {};
    const mail = composeMail(p.lang || "vi", status === "approved" ? "approved" : "rejected", {
      name: p.fullName || u.name,
      pen: u.penName,
      site: "Zenith Books",
    });
    sendMail({ userId: u.id, to: p.contactEmail || u.email, ...mail });
    showToast("✓");
  };
  const pendingChapters = chapters.filter((c) => c.status === "pending");

  return (
    <div>
      <h1>{t("mod_title")}</h1>

      <h2>{t("mod_authors")} ({pendingAuthors.length})</h2>
      {pendingAuthors.length === 0 ? (
        <p className="empty-note">{t("mod_none")}</p>
      ) : (
        <table className="admin-table">
          <thead><tr><th>{t("full_name")}</th><th>{t("date_of_birth")}</th><th>{t("phone")} / {t("au_contact_email")}</th><th>{t("au_pen_name")}</th><th></th></tr></thead>
          <tbody>
            {pendingAuthors.map((u) => {
              const p = u.authorProfile || {};
              return (
                <tr key={u.id}>
                  <td>{p.fullName || u.name}<div className="admin-book-author">{u.email}</div></td>
                  <td>{p.dob || "—"}</td>
                  <td>{p.phone || "—"}<div className="admin-book-author">{p.contactEmail || "—"}</div></td>
                  <td>{u.penName}</td>
                  <td className="admin-actions">
                    <button className="btn btn-primary btn-sm" onClick={() => decide(u, "approved")}>{t("mod_approve")}</button>
                    <button className="btn btn-danger btn-sm" onClick={() => decide(u, "rejected")}>{t("mod_reject")}</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <h2 style={{ marginTop: 32 }}>{t("mod_chapters")} ({pendingChapters.length})</h2>
      {pendingChapters.length === 0 ? (
        <p className="empty-note">{t("mod_none")}</p>
      ) : (
        pendingChapters.map((c) => {
          const story = stories.find((s) => s.id === c.storyId);
          return (
            <div key={c.id} className="account-card">
              <div className="admin-page-head" style={{ marginBottom: 6 }}>
                <div>
                  <strong>{c.title}</strong>
                  <div className="admin-book-author">{story?.title} — {story?.authorName} · {c.charCount} {t("st_chars")}</div>
                </div>
                <button className="btn btn-ghost btn-sm" onClick={() => setOpen(open === c.id ? null : c.id)}>{t("mod_preview")}</button>
              </div>
              {open === c.id && <div className="mod-preview">{c.content}</div>}
              <div className="voucher-input-row" style={{ marginTop: 10 }}>
                <input
                  placeholder={t("mod_reason_ph")}
                  value={reasons[c.id] || ""}
                  onChange={(e) => setReasons({ ...reasons, [c.id]: e.target.value })}
                />
                <button className="btn btn-primary btn-sm" onClick={() => { moderateChapter(c.id, "approved"); showToast("✓"); }}>{t("mod_approve")}</button>
                <button className="btn btn-danger btn-sm" onClick={() => moderateChapter(c.id, "rejected", reasons[c.id] || "")}>{t("mod_reject")}</button>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
