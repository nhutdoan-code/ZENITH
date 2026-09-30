import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useBooks } from "../../context/BooksContext";
import { useLang } from "../../context/LangContext";
import { useToast } from "../../context/ToastContext";
import BookFormModal from "../../components/BookFormModal";
import Pagination from "../../components/Pagination";
import { formatVND } from "../../utils/helpers";

const PAGE_SIZE = 8;

export default function ManageBooks() {
  const { books, addBook, updateBook, deleteBook } = useBooks();
  const { t } = useLang();
  const { showToast } = useToast();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null); // null = closed, {} = new, {...} = edit
  const [deleteId, setDeleteId] = useState(null);

  const filtered = useMemo(
    () =>
      books.filter(
        (b) =>
          b.title.toLowerCase().includes(query.toLowerCase()) ||
          b.author.toLowerCase().includes(query.toLowerCase())
      ),
    [books, query]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleSave = (form) => {
    if (form.id) {
      updateBook(form.id, form);
      showToast(t("admin_save") + " ✓");
    } else {
      addBook(form);
      showToast(t("admin_save") + " ✓");
    }
    setEditing(null);
  };

  const confirmDelete = () => {
    deleteBook(deleteId);
    setDeleteId(null);
    showToast(t("admin_delete_book") + " ✓");
  };

  return (
    <div>
      <div className="admin-page-head">
        <h1>{t("admin_books")}</h1>
        <button className="btn btn-primary" onClick={() => setEditing({})}>
          + {t("admin_add_book")}
        </button>
      </div>

      <input
        className="admin-search"
        placeholder={t("admin_search_books")}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setPage(1);
        }}
      />

      {pageItems.length === 0 ? (
        <p className="empty-note">{t("admin_no_books")}</p>
      ) : (
        <table className="admin-table">
          <thead>
            <tr>
              <th></th>
              <th>{t("admin_title_field")}</th>
              <th>{t("admin_category_field")}</th>
              <th>{t("admin_price_field")}</th>
              <th>{t("admin_stock_field")}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {pageItems.map((b) => (
              <tr key={b.id}>
                <td>
                  <img src={b.cover} alt="" className="admin-thumb" />
                </td>
                <td>
                  <div className="admin-book-title">{b.title}</div>
                  <div className="admin-book-author">{b.author}</div>
                </td>
                <td>{b.category}</td>
                <td>{formatVND(b.price)}</td>
                <td>
                  <span className={b.stock <= 15 ? "badge-warning" : ""}>{b.stock}</span>
                </td>
                <td className="admin-actions">
                  <button className="btn btn-ghost btn-sm" onClick={() => setEditing(b)}>
                    {t("admin_edit_book")}
                  </button>
                  <Link to={`/admin/books/${b.id}/chapters`} className="btn btn-ghost btn-sm">
                    {t("admin_chapters")}
                  </Link>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={() => setDeleteId(b.id)}
                  >
                    {t("admin_delete_book")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <Pagination page={page} totalPages={totalPages} onChange={setPage} />

      {editing !== null && (
        <BookFormModal
          book={editing.id ? editing : null}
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
