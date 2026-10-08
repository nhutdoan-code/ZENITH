import { useState } from "react";
import { useFlashSale } from "../../context/FlashSaleContext";
import { useBooks } from "../../context/BooksContext";
import { useLang } from "../../context/LangContext";
import { useToast } from "../../context/ToastContext";
import { formatVND } from "../../utils/helpers";

export default function ManageFlashSale() {
  const { flashSale, setActive, setEndsAt, addItem, removeItem } = useFlashSale();
  const { books } = useBooks();
  const { t } = useLang();
  const { showToast } = useToast();
  const [form, setForm] = useState({ bookId: "", salePrice: "", stockLimit: 20 });

  const itemBooks = flashSale.items
    .map((i) => ({ ...i, book: books.find((b) => b.id === i.bookId) }))
    .filter((i) => i.book);

  const availableBooks = books.filter((b) => !flashSale.items.some((i) => i.bookId === b.id));

  const handleAdd = (e) => {
    e.preventDefault();
    if (!form.bookId) return;
    addItem(Number(form.bookId), Number(form.salePrice), Number(form.stockLimit));
    setForm({ bookId: "", salePrice: "", stockLimit: 20 });
    showToast(t("admin_save") + " ✓");
  };

  const toLocalInputValue = (iso) => {
    const d = new Date(iso);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  return (
    <div>
      <h1>{t("admin_flash_sale")}</h1>

      <div className="account-card" style={{ maxWidth: 520 }}>
        <label className="checkbox-row" style={{ marginBottom: 14 }}>
          <input type="checkbox" checked={flashSale.active} onChange={(e) => setActive(e.target.checked)} />
          {t("admin_flash_sale_active")}
        </label>
        <div className="form-field">
          <label>{t("admin_flash_sale_ends")}</label>
          <input
            type="datetime-local"
            value={toLocalInputValue(flashSale.endsAt)}
            onChange={(e) => setEndsAt(new Date(e.target.value).toISOString())}
          />
        </div>
      </div>

      <h2 style={{ marginTop: 28 }}>{t("admin_flash_sale_items")}</h2>

      {itemBooks.length === 0 ? (
        <p className="empty-note">{t("admin_no_chapters_yet")}</p>
      ) : (
        <table className="admin-table">
          <thead>
            <tr>
              <th></th>
              <th>{t("admin_title_field")}</th>
              <th>{t("admin_price_field")}</th>
              <th>{t("admin_flash_sale_price")}</th>
              <th>{t("admin_flash_sale_progress")}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {itemBooks.map((i) => (
              <tr key={i.bookId}>
                <td>
                  <img src={i.book.cover} alt="" className="admin-thumb" />
                </td>
                <td>{i.book.title}</td>
                <td>{formatVND(i.book.price)}</td>
                <td style={{ color: "var(--accent)", fontWeight: 700 }}>{formatVND(i.salePrice)}</td>
                <td>
                  <div className="flash-progress-mini">
                    <div
                      className="flash-progress-mini-fill"
                      style={{ width: `${Math.min(100, (i.soldCount / i.stockLimit) * 100)}%` }}
                    />
                  </div>
                  <span className="text-muted-sm">
                    {i.soldCount}/{i.stockLimit}
                  </span>
                </td>
                <td>
                  <button className="btn btn-danger btn-sm" onClick={() => removeItem(i.bookId)}>
                    {t("remove")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <form className="account-card address-form" onSubmit={handleAdd} style={{ marginTop: 18 }}>
        <p className="settings-subheader">{t("admin_flash_sale_add_item")}</p>
        <div className="form-row">
          <div className="form-field">
            <label>{t("admin_title_field")}</label>
            <select
              value={form.bookId}
              onChange={(e) => setForm((f) => ({ ...f, bookId: e.target.value }))}
              required
            >
              <option value="">—</option>
              {availableBooks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label>{t("admin_flash_sale_price")}</label>
            <input
              type="number"
              min={0}
              value={form.salePrice}
              onChange={(e) => setForm((f) => ({ ...f, salePrice: e.target.value }))}
              required
            />
          </div>
          <div className="form-field">
            <label>{t("admin_flash_sale_limit")}</label>
            <input
              type="number"
              min={1}
              value={form.stockLimit}
              onChange={(e) => setForm((f) => ({ ...f, stockLimit: e.target.value }))}
              required
            />
          </div>
        </div>
        <button type="submit" className="btn btn-primary">
          + {t("admin_flash_sale_add_item")}
        </button>
      </form>
    </div>
  );
}
