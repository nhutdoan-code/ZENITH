import { useState } from "react";
import { useLang } from "../context/LangContext";
import { CATEGORIES } from "../data/books";

const EMPTY = {
  title: "",
  author: "",
  category: CATEGORIES[0],
  publisher: "",
  publishYear: new Date().getFullYear(),
  price: 0,
  oldPrice: 0,
  stock: 0,
  rating: 4.5,
  cover: "",
  description: "",
  pages: 0,
};

export default function BookFormModal({ book, onSave, onClose }) {
  const { t } = useLang();
  const [form, setForm] = useState(book ? { ...book } : { ...EMPTY });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(form);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal book-form-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>
          ×
        </button>
        <h2>{book ? t("admin_edit_book") : t("admin_add_book")}</h2>

        <form onSubmit={handleSubmit} className="book-form">
          <div className="form-field">
            <label>{t("admin_title_field")}</label>
            <input name="title" value={form.title} onChange={handleChange} required />
          </div>
          <div className="form-field">
            <label>{t("admin_author_field")}</label>
            <input name="author" value={form.author} onChange={handleChange} required />
          </div>

          <div className="form-row">
            <div className="form-field">
              <label>{t("admin_category_field")}</label>
              <select name="category" value={form.category} onChange={handleChange}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label>{t("admin_publisher_field")}</label>
              <input name="publisher" value={form.publisher} onChange={handleChange} />
            </div>
          </div>

          <div className="form-row">
            <div className="form-field">
              <label>{t("admin_price_field")}</label>
              <input
                type="number"
                name="price"
                value={form.price}
                onChange={handleChange}
                min={0}
                required
              />
            </div>
            <div className="form-field">
              <label>{t("admin_old_price_field")}</label>
              <input
                type="number"
                name="oldPrice"
                value={form.oldPrice}
                onChange={handleChange}
                min={0}
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-field">
              <label>{t("admin_stock_field")}</label>
              <input
                type="number"
                name="stock"
                value={form.stock}
                onChange={handleChange}
                min={0}
                required
              />
            </div>
            <div className="form-field">
              <label>{t("admin_pages_field")}</label>
              <input
                type="number"
                name="pages"
                value={form.pages}
                onChange={handleChange}
                min={0}
              />
            </div>
            <div className="form-field">
              <label>{t("admin_year_field")}</label>
              <input
                type="number"
                name="publishYear"
                value={form.publishYear}
                onChange={handleChange}
              />
            </div>
          </div>

          <div className="form-field">
            <label>{t("admin_cover_field")}</label>
            <input
              name="cover"
              value={form.cover}
              onChange={handleChange}
              placeholder="/books/my-cover.png hoặc https://..."
            />
          </div>

          <div className="form-field">
            <label>{t("admin_desc_field")}</label>
            <textarea
              name="description"
              rows={4}
              value={form.description}
              onChange={handleChange}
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
