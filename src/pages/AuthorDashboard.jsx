import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useStories, GENRES, MAX_GENRES, VIP_MIN_PRICE, VIP_MAX_PRICE, VIP_DEFAULT_PRICE } from "../context/StoriesContext";
import FaqHint from "../components/FaqHint";
import ZnitIcon from "../components/ZnitIcon";
import { useMail } from "../context/MailContext";
import { useLang } from "../context/LangContext";
import { useToast } from "../context/ToastContext";
import { composeMail } from "../utils/mailTemplates";
import { ageOf, resizeImage } from "../utils/helpers";
import { GenreChips } from "./Stories";

export default function AuthorDashboard() {
  const { currentUser } = useAuth();
  const { t } = useLang();
  const status = currentUser.authorStatus || "none";

  return (
    <div className="container account-page">
      <p className="eyebrow">{t("au_menu")}</p>
      <h1>{t("au_title")}</h1>
      <FaqHint textKey="au_faq_hint" open="author" />
      {status === "approved" ? <Dashboard /> : <Apply status={status} />}
    </div>
  );
}

// ---- Đơn đăng ký tác giả (chặt chẽ: họ tên, ngày sinh 18+, SĐT, email, hợp đồng sơ bộ) ----
function Apply({ status }) {
  const { currentUser, requestAuthor } = useAuth();
  const { sendMail } = useMail();
  const { t, lang } = useLang();
  const [f, setF] = useState({
    fullName: currentUser.authorProfile?.fullName || currentUser.name,
    dob: currentUser.authorProfile?.dob || "",
    phone: currentUser.authorProfile?.phone || currentUser.phone || "",
    contactEmail: currentUser.authorProfile?.contactEmail || currentUser.email,
    penName: currentUser.penName || currentUser.name,
  });
  const [agreeContract, setAgreeContract] = useState(false);
  const [agreeInfo, setAgreeInfo] = useState(false);
  const [error, setError] = useState("");

  if (status === "pending") return <p className="admin-notice">⏳ {t("au_status_pending")}</p>;

  const set = (e) => setF((x) => ({ ...x, [e.target.name]: e.target.value }));

  const submit = (e) => {
    e.preventDefault();
    if (!f.dob || ageOf(f.dob) < 18) {
      setError(t("au_age_error"));
      return;
    }
    setError("");
    requestAuthor({ ...f, lang });
    const mail = composeMail(lang, "pending", { name: f.fullName, pen: f.penName, site: "Zenith Books" });
    sendMail({ userId: currentUser.id, to: f.contactEmail, ...mail });
  };

  return (
    <div className="account-card profile-card-wide">
      <h3>{t("au_apply_title")}</h3>
      <p className="settings-desc">{t("au_apply_desc")}</p>
      {status === "rejected" && <p className="form-error">{t("au_status_rejected")}</p>}
      <form onSubmit={submit}>
        <div className="form-row">
          <div className="form-field">
            <label>{t("full_name")}</label>
            <input name="fullName" value={f.fullName} onChange={set} required />
          </div>
          <div className="form-field">
            <label>{t("date_of_birth")} (18+)</label>
            <input type="date" name="dob" value={f.dob} onChange={set} max={new Date().toISOString().slice(0, 10)} required />
          </div>
        </div>
        <div className="form-row">
          <div className="form-field">
            <label>{t("phone")}</label>
            <input name="phone" value={f.phone} onChange={set} pattern="[0-9+\s().-]{8,}" required />
          </div>
          <div className="form-field">
            <label>{t("au_contact_email")}</label>
            <input type="email" name="contactEmail" value={f.contactEmail} onChange={set} required />
          </div>
        </div>
        <div className="form-field">
          <label>{t("au_pen_name")}</label>
          <input name="penName" value={f.penName} onChange={set} required />
        </div>

        <p className="settings-subheader">{t("au_contract_title")}</p>
        <div className="contract-box">{t("au_contract_body")}</div>
        <label className="checkbox-row agreement">
          <input type="checkbox" checked={agreeContract} onChange={(e) => setAgreeContract(e.target.checked)} />
          {t("au_agree")}
        </label>
        <label className="checkbox-row agreement">
          <input type="checkbox" checked={agreeInfo} onChange={(e) => setAgreeInfo(e.target.checked)} />
          {t("au_agree_info")}
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="btn btn-primary" type="submit" disabled={!agreeContract || !agreeInfo}>
          {t("au_submit_request")}
        </button>
      </form>
    </div>
  );
}

// ---- Chọn tối đa 3 thể loại ----
function GenrePicker({ value, onChange }) {
  const { t } = useLang();
  const toggle = (g) => {
    if (value.includes(g)) onChange(value.filter((x) => x !== g));
    else if (value.length < MAX_GENRES) onChange([...value, g]);
  };
  return (
    <div className="form-field">
      <label>{t("au_genres")} <span className="text-muted-sm">({t("st_genres_max")})</span></label>
      <div className="genre-picker">
        {GENRES.map((g) => (
          <button
            type="button"
            key={g}
            className={`genre-chip pick ${value.includes(g) ? "on" : ""}`}
            onClick={() => toggle(g)}
          >
            {t(`genre_${g}`)}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---- Form tạo / sửa truyện (tên, mô tả, thể loại, ảnh bìa) ----
function StoryForm({ initial, submitLabel, onSubmit, onCancel }) {
  const { t } = useLang();
  const fileRef = useRef(null);
  const [form, setForm] = useState(initial || { title: "", synopsis: "", genres: [GENRES[0]], cover: "" });

  const pickCover = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setForm((x) => ({ ...x, cover: "" }));
    const data = await resizeImage(file);
    setForm((x) => ({ ...x, cover: data }));
  };

  return (
    <form
      className="account-card address-form story-form"
      style={{ maxWidth: 680 }}
      onSubmit={(e) => {
        e.preventDefault();
        if (form.genres.length === 0) return;
        onSubmit(form);
      }}
    >
      <div className="story-form-grid">
        <div className="cover-upload">
          <div className="cover-preview">
            {form.cover ? <img src={form.cover} alt="" /> : <span>{t("au_cover")}</span>}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => fileRef.current.click()}>{t("au_cover_upload")}</button>
          {form.cover && (
            <button type="button" className="btn btn-danger btn-sm" onClick={() => setForm({ ...form, cover: "" })}>{t("au_cover_remove")}</button>
          )}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickCover} />
        </div>
        <div>
          <div className="form-field">
            <label>{t("au_story_title")}</label>
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          </div>
          <GenrePicker value={form.genres} onChange={(genres) => setForm({ ...form, genres })} />
          <div className="form-field">
            <label>{t("au_synopsis")}</label>
            <textarea rows={4} value={form.synopsis} onChange={(e) => setForm({ ...form, synopsis: e.target.value })} required />
          </div>
        </div>
      </div>
      <div className="form-actions">
        {onCancel && <button type="button" className="btn btn-ghost" onClick={onCancel}>{t("admin_cancel")}</button>}
        <button className="btn btn-primary" type="submit" disabled={form.genres.length === 0}>{submitLabel}</button>
      </div>
    </form>
  );
}

function Dashboard() {
  const { currentUser } = useAuth();
  const { storiesOfAuthor, approvedChapters, storyLikeTotal, followerCount, createStory, allChapters, authorHot, hotZnitOf } = useStories();
  const { t } = useLang();
  const { showToast } = useToast();
  const [showForm, setShowForm] = useState(false);

  const mine = storiesOfAuthor(currentUser.id);
  const totalChars = mine.reduce((s, st) => s + approvedChapters(st.id).reduce((a, c) => a + c.charCount, 0), 0);
  const totalLikes = mine.reduce((s, st) => s + storyLikeTotal(st.id), 0);
  const totalApproved = mine.reduce((s, st) => s + approvedChapters(st.id).length, 0);
  const now = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const hotTotal = authorHot(currentUser.id);
  const hotMonth = authorHot(currentUser.id, monthKey);

  return (
    <>
      <div className="stat-grid author-stats">
        <div className="stat-card"><span className="stat-value">🔥 {hotTotal.toLocaleString()}</span><span className="stat-label">{t("au_stat_hot")}</span></div>
        <div className="stat-card"><span className="stat-value">{hotMonth.toLocaleString()}</span><span className="stat-label">{t("au_stat_hot_month")}</span></div>
        <div className="stat-card income"><span className="stat-value"><ZnitIcon size={22} /> {hotZnitOf(currentUser.id).toLocaleString()}</span><span className="stat-label">{t("au_stat_income")}</span></div>
        <div className="stat-card"><span className="stat-value">{totalChars.toLocaleString()}</span><span className="stat-label">{t("au_stat_chars")}</span></div>
        <div className="stat-card"><span className="stat-value">{totalLikes}</span><span className="stat-label">{t("au_stat_likes")}</span></div>
        <div className="stat-card"><span className="stat-value">{followerCount(currentUser.id)}</span><span className="stat-label">{t("au_stat_followers")}</span></div>
        <div className="stat-card"><span className="stat-value">{totalApproved}</span><span className="stat-label">{t("au_stat_chapters")}</span></div>
      </div>

      <div className="admin-page-head">
        <h2>{t("au_my_stories")}</h2>
        <button className="btn btn-primary" onClick={() => setShowForm((v) => !v)}>+ {t("au_new_story")}</button>
      </div>

      {showForm && (
        <StoryForm
          submitLabel={t("au_create")}
          onCancel={() => setShowForm(false)}
          onSubmit={(f) => { createStory(f); setShowForm(false); showToast(t("admin_save") + " ✓"); }}
        />
      )}

      {mine.length === 0 && <p className="empty-note">{t("st_empty")}</p>}
      {mine.map((st) => (
        <StoryManager key={st.id} story={st} chapters={allChapters(st.id)} />
      ))}
    </>
  );
}

function StoryManager({ story, chapters }) {
  const { addChapter, resubmitChapter, updateStory, hotOf, setChapterVip } = useStories();
  const { t } = useLang();
  const { showToast } = useToast();
  const [editing, setEditing] = useState(null);
  const [editStory, setEditStory] = useState(false);
  const [form, setForm] = useState({ title: "", content: "", vip: false, vipPrice: VIP_DEFAULT_PRICE });

  const open = (ch) => {
    setEditing(ch || {});
    setForm(ch ? { title: ch.title, content: ch.content, vip: !!ch.vip, vipPrice: ch.vipPrice || VIP_DEFAULT_PRICE } : { title: "", content: "", vip: false, vipPrice: VIP_DEFAULT_PRICE });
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
        <div className="story-manager-head">
          {story.cover && <img src={story.cover} alt="" className="story-manager-cover" />}
          <div>
            <h3 style={{ margin: 0 }}>{story.title}</h3>
            <GenreChips genres={story.genres} />
            <span className="text-muted-sm"> 🔥 {hotOf(story.id)}</span>
          </div>
        </div>
        <div className="admin-actions">
          <Link to={`/stories/${story.id}`} className="btn btn-ghost btn-sm">{t("settings_view")}</Link>
          <button className="btn btn-ghost btn-sm" onClick={() => setEditStory((v) => !v)}>✎ {t("au_edit_story")}</button>
          <button className="btn btn-outline btn-sm" onClick={() => open(null)}>+ {t("au_add_chapter")}</button>
        </div>
      </div>

      {editStory && (
        <StoryForm
          initial={{ title: story.title, synopsis: story.synopsis, genres: story.genres, cover: story.cover }}
          submitLabel={t("au_save_story")}
          onCancel={() => setEditStory(false)}
          onSubmit={(f) => { updateStory(story.id, f); setEditStory(false); showToast(t("admin_save") + " ✓"); }}
        />
      )}

      {chapters.length > 0 && (
        <ul className="order-items" style={{ listStyle: "none", padding: 0 }}>
          {chapters.map((c) => (
            <li key={c.id} className="order-item-row">
              <span>
                {c.title} <span className="text-muted-sm">({c.charCount} {t("st_chars")})</span>
                {c.status === "rejected" && c.rejectReason && (
                  <span className="form-error" style={{ display: "block", margin: 0 }}>{t("au_reject_reason")}: {c.rejectReason}</span>
                )}
              </span>
              <span className="admin-actions">
                <label className="vip-toggle" title={t("au_vip_toggle")}>
                  <input type="checkbox" checked={!!c.vip} onChange={(e) => setChapterVip(c.id, e.target.checked, c.vipPrice)} />
                  VIP
                </label>
                {c.vip && (
                  <input
                    type="number"
                    className="vip-price-input"
                    min={VIP_MIN_PRICE}
                    max={VIP_MAX_PRICE}
                    value={c.vipPrice}
                    onChange={(e) => setChapterVip(c.id, true, e.target.value)}
                    title={t("au_vip_price")}
                  />
                )}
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
          <div className="vip-form-row">
            <label className="checkbox-row" style={{ margin: 0 }}>
              <input type="checkbox" checked={form.vip} onChange={(e) => setForm({ ...form, vip: e.target.checked })} />
              {t("au_vip_toggle")}
            </label>
            {form.vip && (
              <label className="vip-price-label">
                {t("au_vip_price")}
                <input type="number" min={VIP_MIN_PRICE} max={VIP_MAX_PRICE} value={form.vipPrice} onChange={(e) => setForm({ ...form, vipPrice: e.target.value })} />
              </label>
            )}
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
