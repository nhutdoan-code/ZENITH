import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useLang } from "../context/LangContext";
import { useToast } from "../context/ToastContext";
import UserAvatar, { TierLabel } from "./UserAvatar";

// Khu bình luận dùng chung (chương truyện, sách nói): đăng, sửa, xoá.
// moderatorIds: những người ngoài chủ bình luận được phép xoá (vd. tác giả truyện); quản trị viên luôn được phép.
export default function CommentThread({ comments, onAdd, onEdit, onDelete, moderatorIds = [], rewardHint = false }) {
  const { currentUser, users } = useAuth();
  const { t, lang } = useLang();
  const { showToast } = useToast();
  const [text, setText] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState("");
  const [deleteId, setDeleteId] = useState(null);

  const submit = (e) => {
    e.preventDefault();
    const pts = onAdd(text);
    setText("");
    if (pts > 0) showToast(t("st_points_earned").replace("{n}", pts));
  };

  return (
    <section className="comments">
      <h3>{t("st_comments")} ({comments.length})</h3>
      {currentUser ? (
        <form onSubmit={submit} className="comment-form">
          <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={rewardHint ? t("st_comment_ph") : t("st_comment_ph2")} required />
          <div className="comment-form-foot">
            {rewardHint ? <span className={`text-muted-sm ${text.trim().length >= 50 ? "ok" : ""}`}>{text.trim().length}/50</span> : <span />}
            <button className="btn btn-primary btn-sm" type="submit">{t("st_post_comment")}</button>
          </div>
        </form>
      ) : (
        <p className="text-muted-sm">{t("st_login_to_interact")}</p>
      )}

      {comments.length === 0 ? (
        <p className="empty-note">{t("st_no_comments")}</p>
      ) : (
        <div className="review-list">
          {comments.map((c) => {
            const u = users.find((x) => x.id === c.userId) || { id: c.userId, name: c.userName };
            const isOwner = currentUser?.id === c.userId;
            const canDelete = isOwner || currentUser?.role === "admin" || (currentUser && moderatorIds.includes(currentUser.id));
            return (
              <div key={c.id} className="review-card comment-card">
                <UserAvatar user={u} size={38} showBadge />
                <div>
                  <div className="review-card-head">
                    <strong>{c.userName}</strong>
                    <TierLabel userId={c.userId} />
                    <span className="review-date">
                      {new Date(c.createdAt).toLocaleDateString(lang === "vi" ? "vi-VN" : "en-US")}
                      {c.editedAt && ` · ${t("st_edited")}`}
                    </span>
                  </div>
                  {editingId === c.id ? (
                    <div className="comment-edit">
                      <textarea rows={3} value={editText} onChange={(e) => setEditText(e.target.value)} />
                      <div className="form-actions" style={{ marginTop: 6 }}>
                        <button className="btn btn-ghost btn-sm" onClick={() => setEditingId(null)}>{t("admin_cancel")}</button>
                        <button
                          className="btn btn-primary btn-sm"
                          disabled={!editText.trim()}
                          onClick={() => { onEdit(c.id, editText); setEditingId(null); }}
                        >
                          {t("admin_save")}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p>{c.text}</p>
                  )}
                  {editingId !== c.id && (isOwner || canDelete) && (
                    <div className="comment-actions">
                      {isOwner && (
                        <button onClick={() => { setEditingId(c.id); setEditText(c.text); }}>{t("st_edit")}</button>
                      )}
                      {canDelete && <button className="danger" onClick={() => setDeleteId(c.id)}>{t("admin_delete_book")}</button>}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {deleteId && (
        <div className="modal-overlay" style={{ alignItems: "center" }} onClick={() => setDeleteId(null)}>
          <div className="modal confirm-modal" onClick={(e) => e.stopPropagation()}>
            <p>{t("st_delete_comment_confirm")}</p>
            <div className="form-actions">
              <button className="btn btn-ghost" onClick={() => setDeleteId(null)}>{t("admin_cancel")}</button>
              <button className="btn btn-danger" onClick={() => { onDelete(deleteId); setDeleteId(null); }}>{t("admin_delete_book")}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
