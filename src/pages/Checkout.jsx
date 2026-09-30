import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { useOrders } from "../context/OrdersContext";
import { useBooks } from "../context/BooksContext";
import { useLang } from "../context/LangContext";
import { formatVND } from "../utils/helpers";

const SHIPPING_FEE = 25000;

export default function Checkout() {
  const { items, subtotal, clearCart } = useCart();
  const { currentUser, addAddress } = useAuth();
  const { placeOrder } = useOrders();
  const { decreaseStock } = useBooks();
  const { t } = useLang();
  const navigate = useNavigate();

  const savedAddresses = currentUser?.addresses || [];
  const defaultAddr = savedAddresses.find((a) => a.isDefault) || savedAddresses[0] || null;

  const [selectedAddrId, setSelectedAddrId] = useState(defaultAddr?.id || "new");
  const [saveAddress, setSaveAddress] = useState(false);
  const [form, setForm] = useState({
    name: defaultAddr?.name || currentUser?.name || "",
    phone: defaultAddr?.phone || "",
    address: defaultAddr?.address || "",
    city: defaultAddr?.city || "",
    payment: "cod",
  });
  const [placedOrder, setPlacedOrder] = useState(null);

  if (items.length === 0 && !placedOrder) {
    return (
      <div className="container empty-state">
        <h2>{t("checkout_title")}</h2>
        <p>{t("cart_empty")}</p>
        <Link to="/shop" className="btn btn-primary">
          {t("continue_shopping")}
        </Link>
      </div>
    );
  }

  const handleChange = (e) =>
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const handlePickAddress = (id) => {
    setSelectedAddrId(id);
    if (id === "new") {
      setForm((f) => ({ ...f, name: currentUser?.name || "", phone: "", address: "", city: "" }));
      return;
    }
    const addr = savedAddresses.find((a) => a.id === id);
    if (addr) {
      setForm((f) => ({ ...f, name: addr.name, phone: addr.phone, address: addr.address, city: addr.city }));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (currentUser && selectedAddrId === "new" && saveAddress) {
      addAddress({
        label: t("address_label"),
        name: form.name,
        phone: form.phone,
        address: form.address,
        city: form.city,
        isDefault: savedAddresses.length === 0,
      });
    }
    const order = placeOrder({
      userId: currentUser?.id || "guest",
      customer: { name: form.name, phone: form.phone, address: form.address, city: form.city },
      items,
      subtotal,
      shippingFee: SHIPPING_FEE,
      paymentMethod: form.payment,
    });
    decreaseStock(items.map((i) => ({ id: i.id, qty: i.qty })));
    clearCart();
    setPlacedOrder(order);
  };

  if (placedOrder) {
    return (
      <div className="container empty-state success-state">
        <div className="success-icon">✓</div>
        <h2>{t("order_success_title")}</h2>
        <p>{t("order_success_desc")}</p>
        <p className="order-id-line">
          {t("order_id")}: <strong>{placedOrder.id}</strong>
        </p>
        <div className="hero-actions">
          <Link to="/account" className="btn btn-outline">
            {t("my_orders")}
          </Link>
          <Link to="/" className="btn btn-primary">
            {t("back_to_home")}
          </Link>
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
                <label
                  key={a.id}
                  className={`payment-option ${selectedAddrId === a.id ? "active" : ""}`}
                >
                  <input
                    type="radio"
                    name="addrChoice"
                    checked={selectedAddrId === a.id}
                    onChange={() => handlePickAddress(a.id)}
                  />
                  <span>
                    <strong>{a.label}</strong> — {a.name}, {a.phone}
                    <br />
                    <span className="text-muted-sm">{a.address}, {a.city}</span>
                  </span>
                </label>
              ))}
              <label className={`payment-option ${selectedAddrId === "new" ? "active" : ""}`}>
                <input
                  type="radio"
                  name="addrChoice"
                  checked={selectedAddrId === "new"}
                  onChange={() => handlePickAddress("new")}
                />
                {t("enter_new_address")}
              </label>
            </div>
          )}

          <div className="form-field">
            <label>{t("full_name")}</label>
            <input name="name" value={form.name} onChange={handleChange} required />
          </div>
          <div className="form-field">
            <label>{t("phone")}</label>
            <input name="phone" value={form.phone} onChange={handleChange} required />
          </div>
          <div className="form-field">
            <label>{t("address")}</label>
            <input name="address" value={form.address} onChange={handleChange} required />
          </div>
          <div className="form-field">
            <label>{t("city")}</label>
            <input name="city" value={form.city} onChange={handleChange} required />
          </div>

          {currentUser && selectedAddrId === "new" && (
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={saveAddress}
                onChange={(e) => setSaveAddress(e.target.checked)}
              />
              {t("save_this_address")}
            </label>
          )}

          <h3>{t("payment_method")}</h3>
          <div className="payment-options">
            <label className={`payment-option ${form.payment === "cod" ? "active" : ""}`}>
              <input
                type="radio"
                name="payment"
                value="cod"
                checked={form.payment === "cod"}
                onChange={handleChange}
              />
              {t("cod")}
            </label>
            <label className={`payment-option ${form.payment === "bank" ? "active" : ""}`}>
              <input
                type="radio"
                name="payment"
                value="bank"
                checked={form.payment === "bank"}
                onChange={handleChange}
              />
              {t("bank_transfer")}
            </label>
          </div>
        </div>

        <aside className="cart-summary">
          <h3>{t("order_summary")}</h3>
          {items.map((i) => (
            <div key={i.id} className="summary-line-item">
              <span>
                {i.title} × {i.qty}
              </span>
              <span>{formatVND(i.price * i.qty)}</span>
            </div>
          ))}
          <div className="summary-row">
            <span>{t("subtotal")}</span>
            <span>{formatVND(subtotal)}</span>
          </div>
          <div className="summary-row">
            <span>{t("shipping_fee")}</span>
            <span>{formatVND(SHIPPING_FEE)}</span>
          </div>
          <div className="summary-row total">
            <span>{t("total")}</span>
            <span>{formatVND(subtotal + SHIPPING_FEE)}</span>
          </div>
          <button type="submit" className="btn btn-primary btn-block">
            {t("place_order")}
          </button>
        </aside>
      </form>
    </div>
  );
}
