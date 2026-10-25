import { useState } from "react";
import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { useOrders } from "../context/OrdersContext";
import { useVouchers } from "../context/VouchersContext";
import { useLang } from "../context/LangContext";
import { formatVND } from "../utils/helpers";

const SHIPPING_FEE = 25000;

export default function Checkout() {
  const { items, subtotal, clearCart } = useCart();
  const { currentUser, addAddress } = useAuth();
  const { createOrder } = useOrders();
  const { validateVoucher } = useVouchers();
  const { t, te } = useLang();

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
  const [placedOrder, setPlacedOrder] = useState(null);
  const [placedZnit, setPlacedZnit] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [orderError, setOrderError] = useState("");

  // Đặt hàng cần tài khoản để lưu đơn, tích Znit và theo dõi trạng thái
  if (!currentUser && !placedOrder) {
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
  if (items.length === 0 && !placedOrder) {
    return (
      <div className="container empty-state">
        <h2>{t("checkout_title")}</h2>
        <p>{t("cart_empty")}</p>
        <Link to="/shop" className="btn btn-primary">{t("continue_shopping")}</Link>
      </div>
    );
  }

  const isFreeship = appliedVoucher?.type === "freeship";
  const shippingFee = isFreeship ? 0 : SHIPPING_FEE;
  const discount = appliedVoucher?.discount || 0;
  const total = Math.max(0, subtotal + shippingFee - discount);

  const handleApplyVoucher = async () => {
    setVoucherError("");
    if (!voucherInput.trim()) return;
    const res = await validateVoucher(voucherInput, subtotal);
    if (!res.ok) {
      setVoucherError(res.error === "voucher_min_order" ? t("voucher_min_order").replace("{amount}", formatVND(res.minOrder)) : te(res.error));
      setAppliedVoucher(null);
      return;
    }
    setAppliedVoucher({ code: res.code, discount: res.discount, type: res.type });
  };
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
    setOrderError("");
    setSubmitting(true);
    // Giá, tồn kho, mã giảm giá và Znit thưởng đều do máy chủ tính lại
    const res = await createOrder({
      items: items.map((i) => ({ id: i.id, qty: i.qty })),
      customer: { name: form.name, phone: form.phone, address: form.address, city: form.city },
      paymentMethod: form.payment, voucherCode: appliedVoucher?.code || null,
    });
    setSubmitting(false);
    if (!res.ok) { setOrderError(te(res.error)); return; }
    if (saveAddress && selectedAddrId === "new") {
      addAddress({ label: t("address_label"), name: form.name, phone: form.phone, address: form.address, city: form.city, isDefault: savedAddresses.length === 0 });
    }
    clearCart();
    setPlacedZnit(res.bonus || 0);
    setPlacedOrder(res.order);
  };

  if (placedOrder) {
    return (
      <div className="container empty-state success-state">
        <div className="success-icon">✓</div>
        <h2>{t("order_success_title")}</h2>
        <p>{t("order_success_desc")}</p>
        {placedZnit > 0 && <p className="znit-earned">{t("order_znit").replace("{n}", placedZnit)}</p>}
        <p className="order-id-line">{t("order_id")}: <strong>{placedOrder.id}</strong> · {t("total")}: <strong>{formatVND(placedOrder.total)}</strong></p>
        <div className="hero-actions">
          <Link to="/account?tab=orders" className="btn btn-outline">{t("my_orders")}</Link>
          <Link to="/" className="btn btn-primary">{t("back_to_home")}</Link>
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
            <label className={`payment-option ${form.payment === "cod" ? "active" : ""}`}>
              <input type="radio" name="payment" value="cod" checked={form.payment === "cod"} onChange={handleChange} />{t("cod")}
            </label>
            <label className={`payment-option ${form.payment === "bank" ? "active" : ""}`}>
              <input type="radio" name="payment" value="bank" checked={form.payment === "bank"} onChange={handleChange} />{t("bank_transfer")}
            </label>
          </div>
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
          <div className="summary-row"><span>{t("shipping_fee")}</span><span>{isFreeship ? <s>{formatVND(SHIPPING_FEE)}</s> : formatVND(shippingFee)}</span></div>
          {discount > 0 && <div className="summary-row voucher-discount-row"><span>{t("voucher_discount")}</span><span>-{formatVND(discount)}</span></div>}
          <div className="summary-row total"><span>{t("total")}</span><span>{formatVND(total)}</span></div>
          {orderError && <p className="form-error">{orderError}</p>}
          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>{submitting ? t("loading") : t("place_order")}</button>
        </aside>
      </form>
    </div>
  );
}
