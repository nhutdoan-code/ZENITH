import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useStories, GENRES } from "../context/StoriesContext";
import { useLang } from "../context/LangContext";
import { useToast } from "../context/ToastContext";

export default function AuthorDashboard() {
  const { currentUser } = useAuth();
  const { t } = useLang();
  const status = currentUser.authorStatus || "none";

  return (
    <div className="container account-page">
      <p className="eyebrow">{t("au_menu")}</p>
      <h1>{t("au_title")}</h1>
      {status === "approved" ? <Dashboard /> : <Apply status={status} />}
    </div>
  );
}

function Apply({ status }) {
  const { currentUser, requestAuthor } = useAuth();
  const { t } = useLang();
  const [pen, setPen] = useState(currentUser.penName || currentUser.name);
  const [agree, setAgree] = useState(false);

  if (status === "pending") return <p className="admin-notice">⏳ {t("au_status_pending")}</p>;

  return (
    <div className="account-card profile-card-wide">
      <h3>{t("au_apply_title")}</h3>
      <p className="settings-desc">{t("au_apply_desc")}</p>
      {status === "rejected" && <p className="form-error">{t("au_status_rejected")}</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          requestAuthor(pen);
        }}
      >
        <div className="form-field">
          <label>{t("au_pen_name")}</label>
          <input value={pen} onChange={(e) => setPen(e.target.value)} required />
        </div>
        <label className="checkbox-row agreement">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          {t("au_agree")}
        </label>
        <button className="btn btn-primary" type="submit" disabled={!agree || !pen.trim()}>
          {t("au_submit_request")}
        </button>
      </form>
    </div>
  );
}

function Dashboard() {
  const { currentUser } = useAuth();
  const { storiesOfAuthor, allChapters, approvedChapters, storyLikeTotal, followerCount, createStory } = useStories();
  const { t } = useLang();
  const { showToast } = useToast();
  const [form, setForm] = useState({ title: "", synopsis: "", genre: GENRES[0] });
  const [showForm, setShowForm] = useState(false);

  const mine = storiesOfAuthor(currentUser.id);
  const totalChars = mine.reduce((s, st) => s + approvedChapters(st.id).reduce((a, c) => a + c.charCount, 0), 0);
  const totalLikes = mine.reduce((s, st) => s + storyLikeTotal(st.id), 0);
  const totalApproved = mine.reduce((s, st) => s + approvedChapters(st.id).length, 0);

  const submit = (e) => {
    e.preventDefault();
    createStory(form);
    setForm({ title: "", synopsis: "", genre: GENRES[0] });
    setShowForm(false);
    showToast(t("admin_save") + " ✓");
  };

  return (
    <>
      <div className="stat-grid" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
        <div className="stat-card"><span className="stat-value">{totalChars.toLocaleString()}</span><span className="stat-label">{t("au_stat_chars")}</span></div>
        <div className="stat-card"><span className="stat-value">{totalLikes}</span><span className="stat-label">{t("au_stat_likes")}</span></div>
        <div className="stat-card"><span className="stat-value">{followerCount(currentUser.id)}</span><span className="stat-label">{t("au_stat_followers")}</span></div>
        <div className="stat-card"><span className="stat-value">{totalApproved}</span><span className="stat-label">{t("au_stat_chapters")}</span></div>
      </div>
      <p className="admin-notice">ℹ️ {t("au_revenue_note")}</p>

      <div className="admin-page-head">
        <h2>{t("au_my_stories")}</h2>
        <button className="btn btn-primary" onClick={() => setShowForm((v) => !v)}>+ {t("au_new_story")}</button>
      </div>

      {showForm && (
        <form className="account-card address-form" onSubmit={submit} style={{ maxWidth: 620 }}>
          <div className="form-row">
            <div className="form-field">
              <label>{t("au_story_title")}</label>
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </div>
            <div className="form-field">
              <label>{t("au_genre")}</label>
              <select value={form.genre} onChange={(e) => setForm({ ...form, genre: e.target.value })}>
                {GENRES.map((g) => <option key={g} value={g}>{t(`genre_${g}`)}</option>)}
              </select>
            </div>
          </div>
          <div className="form-field">
            <label>{t("au_synopsis")}</label>
            <textarea rows={3} value={form.synopsis} onChange={(e) => setForm({ ...form, synopsis: e.target.value })} required />
          </div>
          <button className="btn btn-primary" type="submit">{t("au_create")}</button>
        </form>
      )}

      {mine.length === 0 && <p className="empty-note">{t("st_empty")}</p>}
      {mine.map((st) => (
        <StoryManager key={st.id} story={st} chapters={allChapters(st.id)} />
      ))}
    </>
  );
}

function StoryManager({ story, chapters }) {
  const { addChapter, resubmitChapter } = useStories();
  const { t } = useLang();
  const { showToast } = useToast();
  const [editing, setEditing] = useState(null); // null | {} (mới) | chapter (sửa lại)
  const [form, setForm] = useState({ title: "", content: "" });

  const open = (ch) => {
    setEditing(ch || {});
    setForm(ch ? { title: ch.title, content: ch.content } : { title: "", content: "" });
  };

  const submit = (e) => {
    e.preventDefault();
    if (editing?.id) resubmitChapter(editing.id, form);
    else addChapter(story.id, form);
    setEditing(null);
    showToast(t("au_submit_chapter") + " ✓");
  };

  return (
    <div className="account-card story-manager">
      <div className="admin-page-head" style={{ marginBottom: 8 }}>
        <div>
          <h3 style={{ margin: 0 }}>{story.title}</h3>
          <span className="text-muted-sm">{t(`genre_${story.genre}`)}</span>
        </div>
        <div className="admin-actions">
          <Link to={`/stories/${story.id}`} className="btn btn-ghost btn-sm">{t("settings_view")}</Link>
          <button className="btn btn-outline btn-sm" onClick={() => open(null)}>+ {t("au_add_chapter")}</button>
        </div>
      </div>

      {chapters.length > 0 && (
        <ul className="order-items" style={{ listStyle: "none", padding: 0 }}>
          {chapters.map((c) => (
            <li key={c.id} className="order-item-row">
              <span>
                {c.title} <span className="text-muted-sm">({c.charCount} {t("st_chars")})</span>
                {c.status === "rejected" && c.rejectReason && (
                  <span className="form-error" style={{ display: "block", margin: 0 }}>
                    {t("au_reject_reason")}: {c.rejectReason}
                  </span>
                )}
              </span>
              <span className="admin-actions">
                <span className={`status-badge ch-${c.status}`}>{t(`ch_status_${c.status}`)}</span>
                {c.status === "rejected" && (
                  <button className="btn btn-ghost btn-sm" onClick={() => open(c)}>{t("au_edit_resubmit")}</button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {editing !== null && (
        <form onSubmit={submit} className="chapter-form">
          <div className="form-field">
            <label>{t("au_chapter_title")}</label>
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          </div>
          <div className="form-field">
            <label>{t("au_chapter_content")} ({form.content.trim().length} {t("st_chars")})</label>
            <textarea rows={10} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} required />
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>{t("admin_cancel")}</button>
            <button type="submit" className="btn btn-primary">{t("au_submit_chapter")}</button>
          </div>
        </form>
      )}
    </div>
  );
}
