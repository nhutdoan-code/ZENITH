import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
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
import { usePoints, tierOf, TIERS, FRAMES, VOUCHER_REWARDS, normalizeFrame } from "../context/PointsContext";
import { FAQ_ITEMS, FAQ_GROUPS } from "../data/faq";
import CheckinPanel from "../components/CheckinPanel";
import UserAvatar from "../components/UserAvatar";
import FaqHint from "../components/FaqHint";
import { useMail } from "../context/MailContext";
import ZnitIcon from "../components/ZnitIcon";

const TABS = ["info", "wishlist", "addresses", "orders", "rewards", "mail", "faq", "settings"];

export default function Account() {
  const { t } = useLang();
  const [params] = useSearchParams();
  const initial = params.get("tab");
  const [tab, setTab] = useState(TABS.includes(initial) ? initial : "info");
  useEffect(() => {
    const q = params.get("tab");
    if (TABS.includes(q)) setTab(q);
  }, [params]);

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
      {tab === "rewards" && <RewardsTab />}
      {tab === "mail" && <MailTab />}
      {tab === "faq" && <FaqTab openGroup={params.get("open")} />}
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
  const { profileOf, lifetimeOf } = usePoints();
  const tier = tierOf(lifetimeOf(currentUser.id));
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
          <div className="profile-avatar-wrap" onClick={() => fileRef.current.click()}>
            <UserAvatar user={currentUser} size={136} />
            <div className="profile-avatar-overlay">✎</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => fileRef.current.click()}>
            {t("upload_photo")}
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={handlePhoto} />
          <p className="profile-email">{currentUser.email}</p>
          <span className={`role-badge role-${currentUser.role}`}>{currentUser.role}</span>
          <span className="tier-label" style={{ color: tier.color, borderColor: tier.color }}>◆ {t(`tier_${tier.id}`)}</span>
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
  const { ordersForUser, cancelOrder, retryPayment } = useOrders();
  const { showToast } = useToast();
  const { hasReviewed } = useReviews();
  const { t, te, lang } = useLang();
  const act = async (fn) => { const r = await fn(); if (!r.ok) showToast(te(r.error)); else if (r.redirectUrl) window.location.assign(r.redirectUrl); };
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
          <div className="order-pay-row">
            {o.payment && <span className={`pay-badge pay-${o.payment.status}`}>{t(`pay_status_${o.payment.status}`)}</span>}
            {["pending", "confirmed"].includes(o.status) && o.payment && !["PAID", "PARTIALLY_REFUNDED", "REFUNDED"].includes(o.payment.status) && (
              <button className="btn btn-ghost btn-sm" onClick={() => window.confirm(t("order_cancel_confirm")) && act(() => cancelOrder(o.id))}>{t("order_cancel")}</button>
            )}
            {o.status === "pending" && ["vnpay", "mock"].includes(o.paymentMethod) && ["PENDING", "FAILED"].includes(o.payment?.status) && (
              <button className="btn btn-primary btn-sm" onClick={() => act(() => retryPayment(o.payment.id))}>{t("pay_retry")}</button>
            )}
          </div>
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
  const { t, te } = useLang();
  const { showToast } = useToast();
  const [delPw, setDelPw] = useState("");
  const [delError, setDelError] = useState("");
  const [pwForm, setPwForm] = useState({ current: "", next: "", confirm: "" });
  const [pwError, setPwError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handlePwChange = (e) => setPwForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const handlePwSubmit = async (e) => {
    e.preventDefault();
    setPwError("");
    if (pwForm.next !== pwForm.confirm) {
      setPwError(t("password_mismatch"));
      return;
    }
    const res = await changePassword(pwForm.current, pwForm.next);
    if (!res.ok) {
      setPwError(te(res.error));
      return;
    }
    setPwForm({ current: "", next: "", confirm: "" });
    showToast(t("password_changed"));
  };

  const handleDelete = async () => {
    setDelError("");
    const res = await deleteAccount(delPw); // thành công: máy chủ xoá tài khoản và trang tự về trang chủ
    if (!res.ok) setDelError(te(res.error));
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
              minLength={8}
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
              minLength={8}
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
            <div className="form-field" style={{ textAlign: "left" }}>
              <label>{t("password")}</label>
              <input type="password" value={delPw} onChange={(e) => setDelPw(e.target.value)} autoFocus />
            </div>
            {delError && <p className="form-error">{delError}</p>}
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

// ----------------------------------------------------------------------
// Znit — chỉ dùng trong website. Quy tắc chi tiết nằm ở tab "Câu hỏi thường gặp".
// ----------------------------------------------------------------------
function RewardsTab() {
  const { currentUser } = useAuth();
  const { balanceOf, lifetimeOf, profileOf, entriesOf, buyFrame, equipFrame, redeemVoucher, frameUnlocked } = usePoints();
  const { t, te, lang } = useLang();
  const { showToast } = useToast();
  const uidv = currentUser.id;
  const balance = balanceOf(uidv);
  const lifetime = lifetimeOf(uidv);
  const tier = tierOf(lifetime);
  const nextTier = TIERS.find((x) => x.min > lifetime);
  const prof = profileOf(uidv);
  const pct = nextTier ? Math.min(100, ((lifetime - tier.min) / (nextTier.min - tier.min)) * 100) : 100;

  const report = async (promise, okMsg) => {
    const res = await promise;
    if (res.ok) showToast(okMsg);
    else if (res.error) showToast(te(res.error));
  };

  const FrameCard = ({ f }) => {
    const unlocked = frameUnlocked(uidv, f);
    const equipped = prof.frame === f.id;
    const tierDef = f.kind === "tier" ? TIERS.find((x) => x.id === f.tier) : null;
    return (
      <div className={`frame-card ${unlocked ? "" : "locked"}`}>
        <span className={`uavatar frame-${f.id}`} style={{ width: 64, height: 64 }}>
          <span className="uavatar-inner">
            {currentUser.avatar ? <img src={currentUser.avatar} alt="" /> : <span>{currentUser.name.slice(0, 1).toUpperCase()}</span>}
          </span>
        </span>
        <strong>{t(`frame_${f.id}`)}</strong>
        {unlocked ? (
          <button className="btn btn-ghost btn-sm" disabled={equipped} onClick={() => equipFrame(f.id)}>
            {equipped ? t("rw_equipped") : t("rw_equip")}
          </button>
        ) : f.kind === "tier" ? (
          <span className="text-muted-sm">{t("rw_frames_locked").replace("{tier}", t(`tier_${tierDef.id}`))}</span>
        ) : (
          <button className="btn btn-outline btn-sm" onClick={() => report(buyFrame(f.id), "✓")}>
            {f.cost.toLocaleString()} · {t("rw_buy")}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="rewards">
      <div className="account-card rewards-hero">
        <div>
          <p className="settings-desc" style={{ margin: 0 }}>{t("rw_balance")}</p>
          <p className="rewards-balance"><ZnitIcon size={44} /> {balance.toLocaleString()}</p>
          <p className="znit-tagline">{t("rw_tagline")}</p>
        </div>
        <div className="rewards-tier">
          <span className="tier-label big" style={{ color: tier.color, borderColor: tier.color }}>◆ {t(`tier_${tier.id}`)}</span>
          <div className="flash-progress-mini" style={{ width: "100%", height: 8, margin: "8px 0 4px" }}>
            <div className="flash-progress-mini-fill" style={{ width: `${pct}%`, background: tier.color }} />
          </div>
          <span className="text-muted-sm">
            {nextTier
              ? t("rw_next_tier").replace("{n}", (nextTier.min - lifetime).toLocaleString()).replace("{tier}", t(`tier_${nextTier.id}`))
              : t("rw_max_tier")}
          </span>
        </div>
      </div>
      <FaqHint textKey="rw_faq_hint" open="znit" />

      <h3 style={{ marginTop: 22 }}>☀ {t("checkin_title")}</h3>
      <div className="account-card"><CheckinPanel /></div>

      <h3>{t("rw_frames_default")}</h3>
      <div className="frame-grid">{FRAMES.filter((f) => f.kind === "default").map((f) => <FrameCard key={f.id} f={f} />)}</div>
      <h3 style={{ marginTop: 22 }}>{t("rw_frames_tier")}</h3>
      <div className="frame-grid">{FRAMES.filter((f) => f.kind === "tier").map((f) => <FrameCard key={f.id} f={f} />)}</div>
      <h3 style={{ marginTop: 22 }}>{t("rw_frames_buy")}</h3>
      <div className="frame-grid">{FRAMES.filter((f) => f.kind === "shop").map((f) => <FrameCard key={f.id} f={f} />)}</div>

      <h3 style={{ marginTop: 24 }}>{t("rw_shop_vouchers")}</h3>
      <div className="frame-grid">
        {VOUCHER_REWARDS.map((v) => (
          <div key={v.id} className="frame-card">
            <span style={{ fontSize: 30 }}>🎟️</span>
            <strong>{t(v.labelKey)}</strong>
            <button className="btn btn-outline btn-sm" onClick={() => report(redeemVoucher(v.id), "✓")}>
              {v.cost.toLocaleString()} · {t("rw_buy")}
            </button>
          </div>
        ))}
      </div>

      {prof.vouchers.length > 0 && (
        <div className="settings-card" style={{ marginTop: 16 }}>
          <h3 className="settings-header">{t("rw_my_vouchers")}</h3>
          {prof.vouchers.map((v) => (
            <div key={v.code} className="settings-row">
              <span>{t(v.labelKey)}</span>
              <code className="voucher-code-tag">{v.code}</code>
            </div>
          ))}
        </div>
      )}

      <h3 style={{ marginTop: 24 }}>{t("rw_history")}</h3>
      {entriesOf(uidv).length === 0 ? (
        <p className="empty-note">—</p>
      ) : (
        <div className="settings-card">
          {entriesOf(uidv).slice(0, 10).map((l) => (
            <div key={l.id} className="settings-row">
              <span>
                {t(`rw_reason_${l.reason}`)}
                <span className="text-muted-sm"> · {new Date(l.createdAt).toLocaleDateString(lang === "vi" ? "vi-VN" : "en-US")}</span>
              </span>
              <strong style={{ color: l.delta > 0 ? "var(--success)" : "var(--danger)" }}>
                {l.delta > 0 ? "+" : ""}{l.delta}
              </strong>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------
// Câu hỏi thường gặp — nơi tập trung mọi quy tắc tính Znit, độ hot, tác giả, VIP.
// ----------------------------------------------------------------------
function FaqTab({ openGroup }) {
  const { t } = useLang();
  const idToGroup = Object.fromEntries(FAQ_ITEMS.map((i) => [i.id, i.group]));
  const wanted = { znit: "znit_what", author: "author_register", community: "community" }[openGroup] || openGroup;
  return (
    <div className="faq">
      <p className="settings-desc">{t("faq_intro")}</p>
      {FAQ_GROUPS.map((g) => (
        <div key={g} className="faq-group">
          <h3>{t(`faq_g_${g}`)}</h3>
          {FAQ_ITEMS.filter((i) => i.group === g).map((i) => (
            <details key={i.id} className="faq-item" open={i.id === wanted || (openGroup && idToGroup[wanted] === g && openGroup === g)}>
              <summary>{t(`faq_${i.id}_q`)}</summary>
              <div className="faq-answer">{t(`faq_${i.id}_a`)}</div>
            </details>
          ))}
        </div>
      ))}
    </div>
  );
}

// ----------------------------------------------------------------------
// Hộp thư (mô phỏng): các email hệ thống "gửi" tới email liên hệ của bạn.
// ----------------------------------------------------------------------
function MailTab() {
  const { currentUser } = useAuth();
  const { mailsFor, markRead } = useMail();
  const { t, lang } = useLang();
  const [openId, setOpenId] = useState(null);
  const list = mailsFor(currentUser.id);

  return (
    <div>
      <p className="admin-notice">{t("mail_demo_note")}</p>
      {list.length === 0 ? (
        <p className="empty-note">{t("mail_empty")}</p>
      ) : (
        <div className="mail-list">
          {list.map((m) => (
            <div key={m.id} className={`mail-item ${m.read ? "" : "unread"}`}>
              <button
                className="mail-head"
                onClick={() => {
                  setOpenId(openId === m.id ? null : m.id);
                  if (!m.read) markRead(m.id);
                }}
              >
                <strong>{m.subject}</strong>
                <span className="text-muted-sm">
                  {m.to} · {new Date(m.createdAt).toLocaleDateString(lang === "vi" ? "vi-VN" : "en-US")}
                </span>
              </button>
              {openId === m.id && <div className="mail-body">{m.body}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
