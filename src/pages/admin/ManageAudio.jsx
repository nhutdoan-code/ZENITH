import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAudio } from "../../context/AudioContext";
import { GENRES } from "../../context/StoriesContext";
import { useLang } from "../../context/LangContext";
import { useToast } from "../../context/ToastContext";
import GenrePicker from "../../components/GenrePicker";
import { LANGS, MAX_AUDIO_PARTS, estimateDuration, fmtTime } from "../../utils/tts";
import { api, getBoot } from "../../utils/storage";
import { resizeImage } from "../../utils/helpers";
import translations from "../../data/translations";

const voicesFor = (lang) => getBoot().config.voices.filter((v) => v.lang === lang);
const defaultVoice = (lang) => voicesFor(lang)[0]?.id || "";
const newPart = (lang) => ({ id: "", title: "", text: "", voice: defaultVoice(lang), rate: 1, fileUrl: "", durationSec: 0 });
const emptyForm = () => ({ title: "", writer: "", copyright: "", description: "", lang: "vi", genres: [GENRES[0]], cover: "", rights: false, parts: [newPart("vi")] });

// Quản trị Sách nói — chỉ quản trị viên (máy chủ cũng kiểm tra quyền). Giọng đọc AI: Microsoft Azure TTS.
export default function ManageAudio() {
  const { books, totalDuration, saveAudiobook, deleteAudiobook } = useAudio();
  const { t } = useLang();
  const { showToast } = useToast();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState(null);
  const [deleteId, setDeleteId] = useState(null);

  // Mở sẵn form khi vào từ nút "Thêm/Sửa sách nói" ở trang Sách nói
  useEffect(() => {
    if (params.get("new")) setEditing(emptyForm());
    const id = params.get("edit");
    const b = id && books.find((x) => x.id === id);
    if (b) setEditing({ ...b, rights: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);
  const close = () => { setEditing(null); if (params.toString()) setParams({}); };

  return (
    <div>
      <div className="admin-page-head">
        <h1>{t("admin_audio")}</h1>
        <button className="btn btn-primary" onClick={() => setEditing(emptyForm())}>+ {t("aud_add")}</button>
      </div>
      {!getBoot().config.ttsConfigured && <p className="admin-notice">{t("tts_not_configured")}</p>}
      {editing && (
        <AudioForm key={editing.id || "new"} initial={editing} onCancel={close}
          onSave={(data) => { saveAudiobook(data); close(); showToast(t("admin_save") + " ✓"); }} />
      )}
      {books.length === 0 ? (
        <p className="empty-note">{t("audio_empty")}</p>
      ) : (
        <table className="admin-table">
          <thead><tr><th></th><th>{t("admin_title_field")}</th><th>{t("audio_parts")}</th><th>{t("audio_total")}</th><th>{t("audio_plays")}</th><th></th></tr></thead>
          <tbody>
            {books.map((b) => (
              <tr key={b.id}>
                <td>{b.cover ? <img src={b.cover} alt="" className="admin-thumb" /> : null}</td>
                <td><div className="admin-book-title">{b.title}</div><div className="admin-book-author">{b.writer} · © {b.copyright.slice(0, 40)}</div></td>
                <td>{b.parts.length}</td><td>{fmtTime(totalDuration(b))}</td><td>{b.plays || 0}</td>
                <td className="admin-actions">
                  <button className="btn btn-ghost btn-sm" onClick={() => setEditing({ ...b, rights: true })}>{t("aud_edit")}</button>
                  <button className="btn btn-danger btn-sm" onClick={() => setDeleteId(b.id)}>{t("admin_delete_book")}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {deleteId && (
        <div className="modal-overlay" style={{ alignItems: "center" }} onClick={() => setDeleteId(null)}>
          <div className="modal confirm-modal" onClick={(e) => e.stopPropagation()}>
            <p>{t("admin_confirm_delete")}</p>
            <div className="form-actions">
              <button className="btn btn-ghost" onClick={() => setDeleteId(null)}>{t("admin_cancel")}</button>
              <button className="btn btn-danger" onClick={() => { deleteAudiobook(deleteId); setDeleteId(null); }}>{t("admin_delete_book")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AudioForm({ initial, onSave, onCancel }) {
  const { t } = useLang();
  const fileRef = useRef(null);
  const [f, setF] = useState({ ...initial, parts: initial.parts.map((p) => ({ voice: defaultVoice(initial.lang), rate: 1, text: "", ...p })) });
  const [error, setError] = useState("");
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const setPart = (i, patch) => set({ parts: f.parts.map((p, k) => (k === i ? { ...p, ...patch } : p)) });
  const changeLang = (lang) => set({ lang, parts: f.parts.map((p) => (voicesFor(lang).some((v) => v.id === p.voice) ? p : { ...p, voice: defaultVoice(lang) })) });
  const pickCover = async (e) => { const file = e.target.files?.[0]; if (file) set({ cover: await resizeImage(file) }); };

  const submit = (e) => {
    e.preventDefault();
    if (!f.rights) return;
    if (f.parts.length === 0 || !f.parts.every((p) => p.fileUrl)) { setError(t("aud_none_parts")); return; }
    setError("");
    const { rights, ...data } = f;
    onSave(data);
  };

  return (
    <form className="account-card address-form story-form" onSubmit={submit}>
      <div className="story-form-grid">
        <div className="cover-upload">
          <div className="cover-preview">{f.cover ? <img src={f.cover} alt="" /> : <span>{t("au_cover")}</span>}</div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => fileRef.current.click()}>{t("au_cover_upload")}</button>
          {f.cover && <button type="button" className="btn btn-danger btn-sm" onClick={() => set({ cover: "" })}>{t("au_cover_remove")}</button>}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickCover} />
        </div>
        <div>
          <div className="form-field"><label>{t("admin_title_field")}</label><input value={f.title} onChange={(e) => set({ title: e.target.value })} required /></div>
          <div className="form-row">
            <div className="form-field"><label>{t("aud_writer")}</label><input value={f.writer} onChange={(e) => set({ writer: e.target.value })} required /></div>
            <div className="form-field">
              <label>{t("aud_lang")}</label>
              <select value={f.lang} onChange={(e) => changeLang(e.target.value)}>
                {LANGS.map((l) => <option key={l} value={l}>{translations[l].lang_name}</option>)}
              </select>
            </div>
          </div>
          <div className="form-field"><label>{t("aud_copyright_owner")}</label><input value={f.copyright} onChange={(e) => set({ copyright: e.target.value })} required /></div>
          <GenrePicker value={f.genres} onChange={(genres) => set({ genres })} />
          <div className="form-field"><label>{t("au_synopsis")}</label><textarea rows={3} value={f.description} onChange={(e) => set({ description: e.target.value })} required /></div>
        </div>
      </div>
      {f.parts.map((p, i) => (
        <PartEditor key={i} index={i} part={p} lang={f.lang} onChange={(patch) => setPart(i, patch)}
          onRemove={f.parts.length > 1 ? () => set({ parts: f.parts.filter((_, k) => k !== i) }) : null} />
      ))}
      {f.parts.length < MAX_AUDIO_PARTS && (
        <button type="button" className="btn btn-outline btn-sm" onClick={() => set({ parts: [...f.parts, newPart(f.lang)] })}>+ {t("aud_add_part")}</button>
      )}
      <label className="checkbox-row agreement" style={{ marginTop: 14 }}>
        <input type="checkbox" checked={f.rights} onChange={(e) => set({ rights: e.target.checked })} />{t("aud_rights_confirm")}
      </label>
      {error && <p className="form-error">{error}</p>}
      <div className="form-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>{t("admin_cancel")}</button>
        <button className="btn btn-primary" type="submit" disabled={!f.rights}>{t("admin_save")}</button>
      </div>
    </form>
  );
}

function PartEditor({ part, index, lang, onChange, onRemove }) {
  const { t, te } = useLang();
  const upRef = useRef(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const voices = voicesFor(lang);
  const { ttsConfigured } = getBoot().config;

  // Máy chủ gọi Microsoft Azure TTS (khoá nằm ở máy chủ) và lưu file MP3
  const generate = async () => {
    setBusy("tts"); setErr("");
    try {
      const r = await api("/admin/tts", { method: "POST", body: { text: part.text, voice: part.voice, rate: part.rate }, timeout: 300000 });
      onChange({ fileUrl: r.url, durationSec: r.durationSec });
    } catch (e) { setErr(te(e.code)); }
    setBusy("");
  };
  const upload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy("up"); setErr("");
    try {
      const { url } = await api(`/admin/media?name=${encodeURIComponent(file.name)}`, { method: "POST", raw: file, timeout: 300000 });
      const dur = await new Promise((resolve) => {
        const a = new Audio(url);
        a.onloadedmetadata = () => resolve(Math.round(a.duration) || 0);
        a.onerror = () => resolve(0);
      });
      onChange({ fileUrl: url, durationSec: dur });
    } catch (e2) { setErr(te(e2.code)); }
    setBusy("");
  };

  return (
    <div className="part-editor">
      <div className="admin-page-head" style={{ marginBottom: 8 }}>
        <h4 style={{ margin: 0 }}>{t("audio_part").replace("{n}", index + 1)}</h4>
        {onRemove && <button type="button" className="btn btn-danger btn-sm" onClick={onRemove}>{t("aud_remove_part")}</button>}
      </div>
      <div className="form-field"><label>{t("aud_part_title")}</label><input value={part.title} onChange={(e) => onChange({ title: e.target.value })} /></div>
      <div className="form-field">
        <label>{t("aud_part_text")} ({(part.text || "").trim().length} {t("st_chars")})</label>
        <textarea rows={6} value={part.text} onChange={(e) => onChange({ text: e.target.value })} />
      </div>
      <div className="ai-voice-panel">
        <strong>{t("aud_ai_title")}</strong>
        <p className="text-muted-sm" style={{ margin: "2px 0 10px" }}>{t("aud_ai_note")}</p>
        <div className="form-row">
          <div className="form-field">
            <label>{t("aud_voice")}</label>
            <select value={part.voice} onChange={(e) => onChange({ voice: e.target.value })}>
              {voices.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
            </select>
          </div>
          <div className="form-field">
            <label>{t("aud_rate")}: {Number(part.rate).toFixed(2)}×</label>
            <input type="range" min={0.7} max={1.4} step={0.05} value={part.rate} onChange={(e) => onChange({ rate: Number(e.target.value) })} />
          </div>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={generate} disabled={!ttsConfigured || !(part.text || "").trim() || !!busy}>
          {busy === "tts" ? t("aud_generating") : t("aud_generate")}
        </button>
        <span className="text-muted-sm"> ≈ {fmtTime(estimateDuration(part.text, part.rate))}</span>
      </div>
      <div className="ai-voice-panel" style={{ marginTop: 10 }}>
        <strong>{t("aud_upload")}</strong>
        <div className="admin-actions" style={{ marginTop: 8 }}>
          <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => upRef.current.click()}>{busy === "up" ? t("loading") : t("aud_upload")}</button>
          <input ref={upRef} type="file" accept=".mp3,.m4a,.wav,.ogg,.webm,audio/*" hidden onChange={upload} />
        </div>
      </div>
      {err && <p className="form-error">{err}</p>}
      {part.fileUrl ? (
        <div style={{ marginTop: 10 }}>
          <p className="text-muted-sm">{t("aud_generated")} · {fmtTime(part.durationSec)}</p>
          <audio controls src={part.fileUrl} style={{ width: "100%" }} preload="metadata" />
        </div>
      ) : (
        <p className="text-muted-sm" style={{ marginTop: 10 }}>{t("aud_part_not_ready")}</p>
      )}
    </div>
  );
}
