import { Link, useNavigate } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { useLang } from "../context/LangContext";
import { formatVND } from "../utils/helpers";

export default function Cart() {
  const { items, removeItem, setQty, subtotal, count } = useCart();
  const { t } = useLang();
  const navigate = useNavigate();

  if (items.length === 0) {
    return (
      <div className="container empty-state">
        <h2>{t("cart_title")}</h2>
        <p>{t("cart_empty")}</p>
        <Link to="/shop" className="btn btn-primary">
          {t("continue_shopping")}
        </Link>
      </div>
    );
  }

  return (
    <div className="container cart-page">
      <h1>{t("cart_title")}</h1>

      <div className="cart-grid">
        <div className="cart-items">
          {items.map((item) => (
            <div key={item.id} className="cart-item">
              <img src={item.cover} alt={item.title} />
              <div className="cart-item-info">
                <Link to={`/book/${item.id}`} className="cart-item-title">
                  {item.title}
                </Link>
                <p className="cart-item-author">{item.author}</p>
                <span className="price-current">{formatVND(item.price)}</span>
              </div>
              <div className="qty-stepper">
                <button onClick={() => setQty(item.id, item.qty - 1)}>−</button>
                <input
                  type="number"
                  value={item.qty}
                  min={1}
                  max={item.stock}
                  onChange={(e) => setQty(item.id, Number(e.target.value) || 1)}
                />
                <button onClick={() => setQty(item.id, item.qty + 1)}>+</button>
              </div>
              <div className="cart-item-total">{formatVND(item.price * item.qty)}</div>
              <button
                className="icon-btn remove-btn"
                onClick={() => removeItem(item.id)}
                title={t("remove")}
              >
                ✕
              </button>
            </div>
          ))}
        </div>

        <aside className="cart-summary">
          <h3>{t("order_summary")}</h3>
          <div className="summary-row">
            <span>
              {count} {count === 1 ? t("item") : t("items")}
            </span>
            <span>{formatVND(subtotal)}</span>
          </div>
          <div className="summary-row total">
            <span>{t("subtotal")}</span>
            <span>{formatVND(subtotal)}</span>
          </div>
          <button className="btn btn-primary btn-block" onClick={() => navigate("/checkout")}>
            {t("proceed_checkout")}
          </button>
          <Link to="/shop" className="link-more center">
            {t("continue_shopping")}
          </Link>
        </aside>
      </div>
    </div>
  );
}
