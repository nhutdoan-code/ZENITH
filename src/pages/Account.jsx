import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useOrders } from "../context/OrdersContext";
import { useReviews } from "../context/ReviewsContext";
import { useWishlist } from "../context/WishlistContext";
import { useBooks } from "../context/BooksContext";
import { useLang } from "../context/LangContext";
import { useToast } from "../context/ToastContext";
import BookCard from "../components/BookCard";
import ReviewFormModal from "../components/ReviewFormModal";
import { formatVND } from "../utils/helpers";

const TABS = ["info", "wishlist", "addresses", "orders", "settings"];

export default function Account() {
  const { t } = useLang();
  const [tab, setTab] = useState("info");

  return (
    <div className="container account-page">
      <h1>{t("account_title")}</h1>

      <div className="account-tabs">
        {TABS.map((tb) => (
          <button
            key={tb}
            className={`account-tab ${tab === tb ? "active" : ""}`}
            onClick={() => setTab(tb)}
          >
            {t(`tab_${tb}`)}
          </button>
        ))}
      </div>

      {tab === "info" && <ProfileTab />}
      {tab === "wishlist" && <WishlistTab />}
      {tab === "addresses" && <AddressesTab />}
      {tab === "orders" && <OrdersTab />}
      {tab === "settings" && <SettingsTab />}
    </div>
  );
}

// ----------------------------------------------------------------------
// Hồ sơ — avatar lớn bên trái, thông tin cá nhân xếp lần lượt bên phải.
// Không còn đổi mật khẩu ở đây (đã chuyển sang tab Cài đặt).
// ----------------------------------------------------------------------
function ProfileTab() {
  const { currentUser, updateProfile } = useAuth();
  const { t } = useLang();
  const { showToast } = useToast();
  const fileRef = useRef(null);
  const [form, setForm] = useState({
    name: currentUser.name,
    phone: currentUser.phone || "",
    dob: currentUser.dob || "",
    gender: currentUser.gender || "",
    bio: currentUser.bio || "",
  });

  const handlePhoto = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      updateProfile({ avatar: reader.result });
      showToast(t("profile_updated"));
    };
    reader.readAsDataURL(file);
  };

  const handleChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const handleSave = (e) => {
    e.preventDefault();
    updateProfile({ ...form, name: form.name.trim() });
    showToast(t("profile_updated"));
  };

  return (
    <div className="account-card profile-card-wide">
      <div className="profile-layout">
        <div className="profile-side">
          <div className="profile-avatar profile-avatar-lg" onClick={() => fileRef.current.click()}>
            {currentUser.avatar ? (
              <img src={currentUser.avatar} alt={currentUser.name} />
            ) : (
              <span>{currentUser.name.slice(0, 1).toUpperCase()}</span>
            )}
            <div className="profile-avatar-overlay">✎</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => fileRef.current.click()}>
            {t("upload_photo")}
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={handlePhoto} />
          <p className="profile-email">{currentUser.email}</p>
          <span className={`role-badge role-${currentUser.role}`}>{currentUser.role}</span>
        </div>

        <form onSubmit={handleSave} className="profile-form profile-fields">
          <div className="form-field">
            <label>{t("full_name")}</label>
            <input name="name" value={form.name} onChange={handleChange} required />
          </div>
          <div className="form-field">
            <label>{t("phone")}</label>
            <input name="phone" value={form.phone} onChange={handleChange} />
          </div>
          <div className="form-row">
            <div className="form-field">
              <label>{t("date_of_birth")}</label>
              <input type="date" name="dob" value={form.dob} onChange={handleChange} />
            </div>
            <div className="form-field">
              <label>{t("gender")}</label>
              <select name="gender" value={form.gender} onChange={handleChange}>
                <option value="">—</option>
                <option value="male">{t("gender_male")}</option>
                <option value="female">{t("gender_female")}</option>
                <option value="other">{t("gender_other")}</option>
              </select>
            </div>
          </div>
          <div className="form-field">
            <label>{t("bio")}</label>
            <textarea
              name="bio"
              rows={3}
              value={form.bio}
              onChange={handleChange}
              placeholder={t("bio_placeholder")}
            />
          </div>
          <button type="submit" className="btn btn-primary">
            {t("save_changes")}
          </button>
        </form>
      </div>
    </div>
  );
}

function WishlistTab() {
  const { wishlist } = useWishlist();
  const { books } = useBooks();
  const { t } = useLang();

  const items = books.filter((b) => wishlist.includes(b.id));

  if (items.length === 0) {
    return (
      <div className="empty-state small">
        <p>{t("wishlist_empty")}</p>
        <Link to="/shop" className="btn btn-primary">
          {t("continue_shopping")}
        </Link>
      </div>
    );
  }

  return (
    <div className="book-grid">
      {items.map((b) => (
        <BookCard key={b.id} book={b} />
      ))}
    </div>
  );
}

function AddressesTab() {
  const { currentUser, addAddress, removeAddress, setDefaultAddress } = useAuth();
  const { t } = useLang();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    label: "",
    name: currentUser.name,
    phone: "",
    address: "",
    city: "",
    isDefault: false,
  });

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((f) => ({ ...f, [name]: type === "checkbox" ? checked : value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    addAddress(form);
    setForm({ label: "", name: currentUser.name, phone: "", address: "", city: "", isDefault: false });
    setShowForm(false);
  };

  const addresses = currentUser.addresses || [];

  return (
    <div>
      {addresses.length === 0 ? (
        <p className="empty-note">{t("no_addresses")}</p>
      ) : (
        <div className="address-list">
          {addresses.map((a) => (
            <div key={a.id} className="address-card">
              <div className="address-card-head">
                <strong>{a.label || t("address_label")}</strong>
                {a.isDefault && <span className="badge-warning">{t("default_address")}</span>}
              </div>
              <p>{a.name} · {a.phone}</p>
              <p>{a.address}, {a.city}</p>
              <div className="address-card-actions">
                {!a.isDefault && (
                  <button className="btn btn-ghost btn-sm" onClick={() => setDefaultAddress(a.id)}>
                    {t("set_default")}
                  </button>
                )}
                <button className="btn btn-danger btn-sm" onClick={() => removeAddress(a.id)}>
                  {t("remove")}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {!showForm ? (
        <button className="btn btn-outline" onClick={() => setShowForm(true)}>
          + {t("add_new_address")}
        </button>
      ) : (
        <form className="account-card address-form" onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="form-field">
              <label>{t("address_label")}</label>
              <input name="label" value={form.label} onChange={handleChange} />
            </div>
            <div className="form-field">
              <label>{t("full_name")}</label>
              <input name="name" value={form.name} onChange={handleChange} required />
            </div>
          </div>
          <div className="form-row">
            <div className="form-field">
              <label>{t("phone")}</label>
              <input name="phone" value={form.phone} onChange={handleChange} required />
            </div>
            <div className="form-field">
              <label>{t("city")}</label>
              <input name="city" value={form.city} onChange={handleChange} required />
            </div>
          </div>
          <div className="form-field">
            <label>{t("address")}</label>
            <input name="address" value={form.address} onChange={handleChange} required />
          </div>
          <label className="checkbox-row">
            <input
              type="checkbox"
              name="isDefault"
              checked={form.isDefault}
              onChange={handleChange}
            />
            {t("set_default")}
          </label>
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>
              {t("admin_cancel")}
            </button>
            <button type="submit" className="btn btn-primary">
              {t("save_address")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function OrdersTab() {
  const { currentUser } = useAuth();
  const { ordersForUser } = useOrders();
  const { hasReviewed } = useReviews();
  const { t, lang } = useLang();
  const [reviewTarget, setReviewTarget] = useState(null);

  const orders = ordersForUser(currentUser.id);

  if (orders.length === 0) {
    return <p className="empty-note">{t("no_orders")}</p>;
  }

  return (
    <div className="order-list">
      {orders.map((o) => (
        <div key={o.id} className="order-card">
          <div className="order-card-head">
            <div>
              <strong>#{o.id}</strong>
              <span className={`status-badge status-${o.status}`}>
                {t(`status_${o.status}`)}
              </span>
            </div>
            <span>
              {t("order_placed_on")}{" "}
              {new Date(o.createdAt).toLocaleDateString(lang === "vi" ? "vi-VN" : "en-US")}
            </span>
          </div>
          <ul className="order-items">
            {o.items.map((i) => (
              <li key={i.id} className="order-item-row">
                <span>
                  {i.title} × {i.qty}
                </span>
                {o.status === "delivered" &&
                  (hasReviewed(o.id, i.id) ? (
                    <span className="reviewed-tag">✓ {t("already_reviewed")}</span>
                  ) : (
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() =>
                        setReviewTarget({ orderId: o.id, bookId: i.id, bookTitle: i.title })
                      }
                    >
                      {t("write_review")}
                    </button>
                  ))}
              </li>
            ))}
          </ul>
          <div className="order-card-total">
            {t("total")}: <strong>{formatVND(o.total)}</strong>
          </div>
        </div>
      ))}

      {reviewTarget && (
        <ReviewFormModal
          bookId={reviewTarget.bookId}
          orderId={reviewTarget.orderId}
          bookTitle={reviewTarget.bookTitle}
          onClose={() => setReviewTarget(null)}
        />
      )}
    </div>
  );
}

// ----------------------------------------------------------------------
// Cài đặt — theo phong cách Facebook: gọn, có header rõ ràng cho từng mục,
// dễ tra cứu. Gồm: Quyền riêng tư, Thông tin hiển thị, Bảo mật tài khoản.
// ----------------------------------------------------------------------
function SettingsTab() {
  const { t } = useLang();

  return (
    <div className="settings-list">
      <PrivacySection />
      <DisplayInfoSection />
      <SecuritySection />
    </div>
  );
}

function PrivacySection() {
  const { t } = useLang();
  return (
    <div className="settings-card">
      <h3 className="settings-header">{t("settings_privacy")}</h3>
      <p className="settings-desc">{t("settings_privacy_desc")}</p>
      <div className="settings-row">
        <span>{t("settings_privacy_policy")}</span>
        <button className="btn btn-ghost btn-sm" type="button">
          {t("settings_view")}
        </button>
      </div>
      <div className="settings-row">
        <span>{t("settings_terms")}</span>
        <button className="btn btn-ghost btn-sm" type="button">
          {t("settings_view")}
        </button>
      </div>
    </div>
  );
}

function DisplayInfoSection() {
  const { currentUser, updateProfile } = useAuth();
  const { t } = useLang();
  const { showToast } = useToast();

  const toggleShowEmail = () => {
    updateProfile({ showEmail: !currentUser.showEmail });
    showToast(t("profile_updated"));
  };

  return (
    <div className="settings-card">
      <h3 className="settings-header">{t("settings_display")}</h3>
      <p className="settings-desc">{t("settings_display_desc")}</p>
      <label className="settings-row settings-toggle-row">
        <span>{t("settings_show_email")}</span>
        <input type="checkbox" checked={!!currentUser.showEmail} onChange={toggleShowEmail} />
      </label>
    </div>
  );
}

function SecuritySection() {
  const { currentUser, changePassword, deleteAccount } = useAuth();
  const { t } = useLang();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [pwForm, setPwForm] = useState({ current: "", next: "", confirm: "" });
  const [pwError, setPwError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handlePwChange = (e) => setPwForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const handlePwSubmit = (e) => {
    e.preventDefault();
    setPwError("");
    if (pwForm.next !== pwForm.confirm) {
      setPwError(t("password_mismatch"));
      return;
    }
    const res = changePassword(pwForm.current, pwForm.next);
    if (!res.ok) {
      setPwError(t(res.error));
      return;
    }
    setPwForm({ current: "", next: "", confirm: "" });
    showToast(t("password_changed"));
  };

  const handleDelete = () => {
    deleteAccount();
    navigate("/");
  };

  return (
    <div className="settings-card">
      <h3 className="settings-header">{t("settings_security")}</h3>
      <p className="settings-desc">{t("settings_security_desc")}</p>

      <form onSubmit={handlePwSubmit} className="profile-form settings-subform">
        <p className="settings-subheader">{t("change_password")}</p>
        <div className="form-field">
          <label>{t("current_password")}</label>
          <input
            type="password"
            name="current"
            value={pwForm.current}
            onChange={handlePwChange}
            required
          />
        </div>
        <div className="form-row">
          <div className="form-field">
            <label>{t("new_password")}</label>
            <input
              type="password"
              name="next"
              value={pwForm.next}
              onChange={handlePwChange}
              minLength={6}
              required
            />
          </div>
          <div className="form-field">
            <label>{t("confirm_password")}</label>
            <input
              type="password"
              name="confirm"
              value={pwForm.confirm}
              onChange={handlePwChange}
              minLength={6}
              required
            />
          </div>
        </div>
        {pwError && <p className="form-error">{pwError}</p>}
        <button type="submit" className="btn btn-outline">
          {t("change_password")}
        </button>
      </form>

      <div className="settings-danger-zone">
        <p className="settings-subheader">{t("settings_delete_account")}</p>
        <p className="settings-desc">{t("settings_delete_desc")}</p>
        <button className="btn btn-danger" onClick={() => setConfirmDelete(true)}>
          {t("settings_delete_account")}
        </button>
      </div>

      {confirmDelete && (
        <div className="modal-overlay" onClick={() => setConfirmDelete(false)}>
          <div className="modal confirm-modal" onClick={(e) => e.stopPropagation()}>
            <p>{t("settings_delete_confirm")}</p>
            <div className="form-actions">
              <button className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>
                {t("admin_cancel")}
              </button>
              <button className="btn btn-danger" onClick={handleDelete}>
                {t("settings_delete_account")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
