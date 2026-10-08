import { useState } from "react";
import { useVouchers } from "../../context/VouchersContext";
import { useLang } from "../../context/LangContext";
import { useToast } from "../../context/ToastContext";
import { formatVND } from "../../utils/helpers";

const EMPTY = { code: "", type: "percent", value: 10, minOrder: 0, maxUses: 100, expiresAt: "", active: true };

export default function ManageVouchers() {
  const { vouchers, addVoucher, updateVoucher, deleteVoucher } = useVouchers();
  const { t } = useLang();
  const { showToast } = useToast();
  const [editing, setEditing] = useState(null);
  const [deleteId, setDeleteId] = useState(null);

  const handleSave = (form) => {
    if (form.id) {
      updateVoucher(form.id, form);
    } else {
      addVoucher(form);
    }
    setEditing(null);
    showToast(t("admin_save") + " ✓");
  };

  const confirmDelete = () => {
    deleteVoucher(deleteId);
    setDeleteId(null);
    showToast(t("admin_delete_book") + " ✓");
  };

  return (
    <div>
      <div className="admin-page-head">
        <h1>{t("admin_vouchers")}</h1>
        <button className="btn btn-primary" onClick={() => setEditing({ ...EMPTY })}>
          + {t("admin_add_voucher")}
        </button>
      </div>

      {vouchers.length === 0 ? (
        <p className="empty-note">{t("admin_no_vouchers")}</p>
      ) : (
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("admin_voucher_code")}</th>
              <th>{t("admin_voucher_type")}</th>
              <th>{t("admin_voucher_value")}</th>
              <th>{t("admin_voucher_usage")}</th>
              <th>{t("admin_voucher_expires")}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {vouchers.map((v) => (
              <tr key={v.id}>
                <td>
                  <code className="voucher-code-tag">{v.code}</code>
                  {!v.active && <span className="badge-warning" style={{ marginLeft: 6 }}>{t("admin_inactive")}</span>}
                </td>
                <td>{t(`voucher_type_${v.type}`)}</td>
                <td>
                  {v.type === "percent" && `${v.value}%`}
                  {v.type === "fixed" && formatVND(v.value)}
                  {v.type === "freeship" && "—"}
                </td>
                <td>
                  {v.usedCount}/{v.maxUses}
                </td>
                <td>{v.expiresAt || "—"}</td>
                <td className="admin-actions">
                  <button className="btn btn-ghost btn-sm" onClick={() => setEditing(v)}>
                    {t("admin_edit_book")}
                  </button>
                  <button className="btn btn-danger btn-sm" onClick={() => setDeleteId(v.id)}>
                    {t("admin_delete_book")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {editing !== null && (
        <VoucherFormModal voucher={editing} onSave={handleSave} onClose={() => setEditing(null)} />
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

function VoucherFormModal({ voucher, onSave, onClose }) {
  const { t } = useLang();
  const [form, setForm] = useState(voucher);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((f) => ({ ...f, [name]: type === "checkbox" ? checked : value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({
      ...form,
      value: Number(form.value) || 0,
      minOrder: Number(form.minOrder) || 0,
      maxUses: Number(form.maxUses) || 0,
    });
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>
          ×
        </button>
        <h2>{form.id ? t("admin_edit_voucher") : t("admin_add_voucher")}</h2>
        <form onSubmit={handleSubmit} className="book-form">
          <div className="form-field">
            <label>{t("admin_voucher_code")}</label>
            <input
              name="code"
              value={form.code}
              onChange={handleChange}
              style={{ textTransform: "uppercase" }}
              required
            />
          </div>
          <div className="form-row">
            <div className="form-field">
              <label>{t("admin_voucher_type")}</label>
              <select name="type" value={form.type} onChange={handleChange}>
                <option value="percent">{t("voucher_type_percent")}</option>
                <option value="fixed">{t("voucher_type_fixed")}</option>
                <option value="freeship">{t("voucher_type_freeship")}</option>
              </select>
            </div>
            {form.type !== "freeship" && (
              <div className="form-field">
                <label>{t("admin_voucher_value")}</label>
                <input type="number" name="value" value={form.value} onChange={handleChange} min={0} />
              </div>
            )}
          </div>
          <div className="form-row">
            <div className="form-field">
              <label>{t("admin_voucher_min_order")}</label>
              <input type="number" name="minOrder" value={form.minOrder} onChange={handleChange} min={0} />
            </div>
            <div className="form-field">
              <label>{t("admin_voucher_max_uses")}</label>
              <input type="number" name="maxUses" value={form.maxUses} onChange={handleChange} min={1} />
            </div>
          </div>
          <div className="form-field">
            <label>{t("admin_voucher_expires")}</label>
            <input type="date" name="expiresAt" value={form.expiresAt} onChange={handleChange} />
          </div>
          <label className="checkbox-row">
            <input type="checkbox" name="active" checked={form.active} onChange={handleChange} />
            {t("admin_voucher_active")}
          </label>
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
