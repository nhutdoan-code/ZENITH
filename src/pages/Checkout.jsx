import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { useOrders } from "../context/OrdersContext";
import { useVouchers } from "../context/VouchersContext";
import { useLang } from "../context/LangContext";
import { formatVND } from "../utils/helpers";
import { getBoot } from "../utils/storage";

const SHIPPING_FEE = 25000;
const METHOD_LABEL = { cod: "cod", bank: "bank_transfer", vnpay: "pay_vnpay", mock: "pay_mock" };
const newKey = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `k${Date.now()}${Math.random().toString(36).slice(2, 10)}`);

export default function Checkout() {
  const { items, subtotal, clearCart } = useCart();
  const { currentUser, addAddress } = useAuth();
  const { createOrder } = useOrders();
  const { validateVoucher } = useVouchers();
  const { t, te } = useLang();
  const methods = getBoot().config.payments?.methods || ["cod", "bank"];

  const savedAddresses = currentUser?.addresses || [];
  const defaultAddr = savedAddresses.find((a) => a.isDefault) || savedAddresses[0] || null;
  const [selectedAddrId, setSelectedAddrId] = useState(defaultAddr?.id || "new");
  const [saveAddress, setSaveAddress] = useState(false);
  const [form, setForm] = useState({
    name: defaultAddr?.name || currentUser?.name || "", phone: defaultAddr?.phone || "",
    address: defaultAddr?.address || "", city: defaultAddr?.city || "", payment: "cod",
  });
  const [voucherInput, setVoucherInput] = useState("");
  const [appliedVoucher, setAppliedVoucher] = useState(null);
  const [voucherError, setVoucherError] = useState("");
  const [placed, setPlaced] = useState(null); // kết quả đặt hàng từ máy chủ
  const [submitting, setSubmitting] = useState(false);
  const [orderError, setOrderError] = useState("");
  // Khoá idempotency: bấm đúp hoặc thử lại sau lỗi mạng dùng CÙNG khoá → máy chủ chỉ tạo một đơn
  const keyRef = useRef(null);

  const applyVoucher = async (code, method) => {
    const res = await validateVoucher(code, items, method);
    if (!res.ok) {
      setVoucherError(res.error === "voucher_min_order" ? t("voucher_min_order").replace("{amount}", formatVND(res.minOrder)) : te(res.error));
      setAppliedVoucher(null);
      return false;
    }
    setVoucherError("");
    setAppliedVoucher({ code: res.code, discount: res.discount, type: res.type, freeShipping: res.freeShipping });
    return true;
  };
  // Đổi phương thức thanh toán → kiểm tra lại voucher (có voucher chỉ áp dụng cho một số phương thức)
  useEffect(() => {
    if (appliedVoucher) applyVoucher(appliedVoucher.code, form.payment);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.payment]);

  if (!currentUser && !placed) {
    return (
      <div className="container empty-state">
        <h2>{t("checkout_title")}</h2>
        <p>{t("checkout_login_needed")}</p>
        <div className="hero-actions" style={{ justifyContent: "center" }}>
          <Link to="/login" state={{ from: "/checkout" }} className="btn btn-primary">{t("login")}</Link>
          <Link to="/register" className="btn btn-outline">{t("register")}</Link>
        </div>
      </div>
    );
  }
  if (items.length === 0 && !placed) {
    return (
      <div className="container empty-state">
        <h2>{t("checkout_title")}</h2>
        <p>{t("cart_empty")}</p>
        <Link to="/shop" className="btn btn-primary">{t("continue_shopping")}</Link>
      </div>
    );
  }

  const shippingFee = appliedVoucher?.freeShipping ? 0 : SHIPPING_FEE;
  const discount = appliedVoucher?.discount || 0;
  const total = Math.max(0, subtotal + shippingFee - discount);

  const handleApplyVoucher = () => { if (voucherInput.trim()) applyVoucher(voucherInput.trim(), form.payment); };
  const handleRemoveVoucher = () => { setAppliedVoucher(null); setVoucherInput(""); setVoucherError(""); };
  const handleChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  const handlePickAddress = (id) => {
    setSelectedAddrId(id);
    if (id === "new") { setForm((f) => ({ ...f, name: currentUser?.name || "", phone: "", address: "", city: "" })); return; }
    const addr = savedAddresses.find((a) => a.id === id);
    if (addr) setForm((f) => ({ ...f, name: addr.name, phone: addr.phone, address: addr.address, city: addr.city }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return; // chặn bấm đúp ngay ở giao diện (máy chủ vẫn có idempotency làm lớp bảo vệ thật)
    setOrderError("");
    setSubmitting(true);
    keyRef.current ||= newKey();
    // Giá, tồn kho, voucher, tổng tiền và trạng thái thanh toán đều do máy chủ quyết định
    const res = await createOrder({
      items: items.map((i) => ({ id: i.id, qty: i.qty })),
      customer: { name: form.name, phone: form.phone, address: form.address, city: form.city },
      paymentMethod: form.payment, voucherCode: appliedVoucher?.code || null, idempotencyKey: keyRef.current,
    });
    setSubmitting(false);
    if (!res.ok) {
      if (res.error !== "network_error") keyRef.current = null; // lỗi nghiệp vụ: yêu cầu chưa được áp dụng → lần sau dùng khoá mới
      setOrderError(res.error === "voucher_min_order" ? t("voucher_min_order").replace("{amount}", "") : te(res.error));
      return;
    }
    if (saveAddress && selectedAddrId === "new") {
      addAddress({ label: t("address_label"), name: form.name, phone: form.phone, address: form.address, city: form.city, isDefault: savedAddresses.length === 0 });
    }
    clearCart();
    keyRef.current = null;
    setPlaced(res);
    if (res.redirectUrl) window.location.assign(res.redirectUrl); // thanh toán online: chuyển sang cổng thanh toán
  };

  if (placed) {
    const o = placed.order;
    const pending = o.payment?.status === "PENDING";
    return (
      <div className="container empty-state success-state">
        <div className="success-icon">✓</div>
        <h2>{t("order_success_title")}</h2>
        <p>{pending && placed.redirectUrl ? t("pay_redirecting") : t("order_success_desc")}</p>
        {placed.instructions && (
          <div className="bank-box">
            <strong>{t("pay_bank_info_title")}</strong>
            <div>{placed.instructions.bankName} · {placed.instructions.accountNo}</div>
            <div>{placed.instructions.accountName}</div>
            <div className="text-muted-sm">{t("pay_bank_note").replace("{id}", o.id)}</div>
          </div>
        )}
        {placed.bonus > 0 && <p className="znit-earned">{t("order_znit").replace("{n}", placed.bonus)}</p>}
        <p className="order-id-line">{t("order_id")}: <strong>{o.id}</strong> · {t("total")}: <strong>{formatVND(o.total)}</strong></p>
        <div className="hero-actions">
          {placed.redirectUrl && <a href={placed.redirectUrl} className="btn btn-primary">{t("pay_now")}</a>}
          <Link to="/account?tab=orders" className="btn btn-outline">{t("my_orders")}</Link>
          <Link to="/" className="btn btn-ghost">{t("back_to_home")}</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container checkout-page">
      <h1>{t("checkout_title")}</h1>
      <form className="checkout-grid" onSubmit={handleSubmit}>
        <div className="checkout-form">
          <h3>{t("shipping_info")}</h3>
          {savedAddresses.length > 0 && (
            <div className="saved-address-picker">
              {savedAddresses.map((a) => (
                <label key={a.id} className={`payment-option ${selectedAddrId === a.id ? "active" : ""}`}>
                  <input type="radio" name="addrChoice" checked={selectedAddrId === a.id} onChange={() => handlePickAddress(a.id)} />
                  <span><strong>{a.label}</strong> — {a.name}, {a.phone}<br /><span className="text-muted-sm">{a.address}, {a.city}</span></span>
                </label>
              ))}
              <label className={`payment-option ${selectedAddrId === "new" ? "active" : ""}`}>
                <input type="radio" name="addrChoice" checked={selectedAddrId === "new"} onChange={() => handlePickAddress("new")} />
                {t("enter_new_address")}
              </label>
            </div>
          )}
          <div className="form-field"><label>{t("full_name")}</label><input name="name" value={form.name} onChange={handleChange} required /></div>
          <div className="form-field"><label>{t("phone")}</label><input name="phone" value={form.phone} onChange={handleChange} required /></div>
          <div className="form-field"><label>{t("address")}</label><input name="address" value={form.address} onChange={handleChange} required /></div>
          <div className="form-field"><label>{t("city")}</label><input name="city" value={form.city} onChange={handleChange} required /></div>
          {selectedAddrId === "new" && (
            <label className="checkbox-row">
              <input type="checkbox" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} />
              {t("save_this_address")}
            </label>
          )}
          <h3>{t("payment_method")}</h3>
          <div className="payment-options">
            {methods.map((m) => (
              <label key={m} className={`payment-option ${form.payment === m ? "active" : ""}`}>
                <input type="radio" name="payment" value={m} checked={form.payment === m} onChange={handleChange} />
                {t(METHOD_LABEL[m])}
              </label>
            ))}
          </div>
          {form.payment === "mock" && <p className="form-error" style={{ marginTop: 8 }}>{t("pay_mock_warn")}</p>}
        </div>

        <aside className="cart-summary">
          <h3>{t("order_summary")}</h3>
          {items.map((i) => (
            <div key={i.id} className="summary-line-item"><span>{i.title} × {i.qty}</span><span>{formatVND(i.price * i.qty)}</span></div>
          ))}
          <div className="voucher-box">
            {appliedVoucher ? (
              <div className="voucher-applied-row">
                <span><code className="voucher-code-tag">{appliedVoucher.code}</code></span>
                <button type="button" className="link-more" onClick={handleRemoveVoucher}>{t("remove_voucher")}</button>
              </div>
            ) : (
              <div className="voucher-input-row">
                <input value={voucherInput} onChange={(e) => setVoucherInput(e.target.value)} placeholder={t("voucher_code_placeholder")} style={{ textTransform: "uppercase" }} />
                <button type="button" className="btn btn-ghost btn-sm" onClick={handleApplyVoucher}>{t("apply_voucher")}</button>
              </div>
            )}
            {voucherError && <p className="form-error">{voucherError}</p>}
          </div>
          <div className="summary-row"><span>{t("subtotal")}</span><span>{formatVND(subtotal)}</span></div>
          <div className="summary-row"><span>{t("shipping_fee")}</span><span>{appliedVoucher?.freeShipping ? <s>{formatVND(SHIPPING_FEE)}</s> : formatVND(shippingFee)}</span></div>
          {discount > 0 && <div className="summary-row voucher-discount-row"><span>{t("voucher_discount")}</span><span>-{formatVND(discount)}</span></div>}
          <div className="summary-row total"><span>{t("total")}</span><span>{formatVND(total)}</span></div>
          {orderError && <p className="form-error">{orderError}</p>}
          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>{submitting ? t("loading") : t("place_order")}</button>
        </aside>
      </form>
    </div>
  );
}
