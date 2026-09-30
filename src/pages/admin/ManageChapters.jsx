import { useState } from "react";
import { useParams, Link, Navigate } from "react-router-dom";
import { useBooks } from "../../context/BooksContext";
import { useLang } from "../../context/LangContext";
import { useToast } from "../../context/ToastContext";

export default function ManageChapters() {
  const { id } = useParams();
  const { getBook, saveChapter, deleteChapter } = useBooks();
  const { t } = useLang();
  const { showToast } = useToast();
  const book = getBook(id);
  const [editing, setEditing] = useState(null); // null closed, {} new, {...} editing
  const [deleteId, setDeleteId] = useState(null);

  if (!book) return <Navigate to="/admin/books" replace />;

  const chapters = book.chapters || [];

  const handleSave = (form) => {
    saveChapter(book.id, form);
    setEditing(null);
    showToast(t("admin_save") + " ✓");
  };

  const confirmDelete = () => {
    deleteChapter(book.id, deleteId);
    setDeleteId(null);
    showToast(t("admin_delete_book") + " ✓");
  };

  return (
    <div>
      <Link to="/admin/books" className="reader-back">
        ← {t("admin_books")}
      </Link>

      <div className="admin-page-head">
        <h1>
          {t("admin_manage_chapters")} — {book.title}
        </h1>
        <button className="btn btn-primary" onClick={() => setEditing({})}>
          + {t("admin_add_chapter")}
        </button>
      </div>

      <p className="admin-notice">{t("admin_chapters_local_notice")}</p>

      {chapters.length === 0 ? (
        <p className="empty-note">{t("admin_no_chapters_yet")}</p>
      ) : (
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("admin_chapter_title_field")}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {chapters.map((c) => (
              <tr key={c.id}>
                <td>{c.title}</td>
                <td className="admin-actions">
                  <button className="btn btn-ghost btn-sm" onClick={() => setEditing(c)}>
                    {t("admin_edit_chapter")}
                  </button>
                  <button className="btn btn-danger btn-sm" onClick={() => setDeleteId(c.id)}>
                    {t("admin_delete_book")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {editing !== null && (
        <ChapterFormModal
          chapter={editing.id ? editing : null}
          onSave={handleSave}
          onClose={() => setEditing(null)}
        />
      )}

      {deleteId && (
        <div className="modal-overlay" onClick={() => setDeleteId(null)}>
          <div className="modal confirm-modal" onClick={(e) => e.stopPropagation()}>
            <p>{t("admin_confirm_delete")}</p>
            <div className="form-actions">
              <button className="btn btn-ghost" onClick={() => setDeleteId(null)}>
                {t("admin_cancel")}
              </button>
              <button className="btn btn-danger" onClick={confirmDelete}>
                {t("admin_delete_book")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ChapterFormModal({ chapter, onSave, onClose }) {
  const { t } = useLang();
  const [form, setForm] = useState(chapter || { title: "", content: "" });

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(form);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>
          ×
        </button>
        <h2>{chapter ? t("admin_edit_chapter") : t("admin_add_chapter")}</h2>
        <form onSubmit={handleSubmit} className="book-form">
          <div className="form-field">
            <label>{t("admin_chapter_title_field")}</label>
            <input
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              required
            />
          </div>
          <div className="form-field">
            <label>{t("admin_chapter_content_field")}</label>
            <textarea
              rows={10}
              value={form.content}
              onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
              required
            />
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              {t("admin_cancel")}
            </button>
            <button type="submit" className="btn btn-primary">
              {t("admin_save")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
