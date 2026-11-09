import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useLang } from "../context/LangContext";
import { api, refreshKeys } from "../utils/storage";

// Trang VNPay đưa người dùng quay về. Trạng thái thanh toán KHÔNG lấy từ URL: máy chủ tự kiểm tra chữ ký rồi mới trả kết quả.
export default function PaymentResult() {
  const { t } = useLang();
  const [state, setState] = useState({ phase: "checking" });

  useEffect(() => {
    const qs = window.location.search;
    if (!qs.includes("vnp_")) { setState({ phase: "invalid" }); return; }
    api(`/payments/vnpay/return${qs}`)
      .then(async (r) => {
        await refreshKeys(["zenith_orders", "zenith_books"]).catch(() => {});
        window.dispatchEvent(new CustomEvent("zenith-awards", { detail: [] }));
        setState({ phase: r.ok ? (r.status === "PAID" ? "paid" : "pending") : r.code === "97" ? "invalid" : "failed", orderId: r.orderId });
      })
      .catch(() => setState({ phase: "failed" }));
  }, []);

  const msg = { checking: "pay_result_checking", paid: "pay_result_success", pending: "pay_result_pending", failed: "pay_result_failed", invalid: "pay_result_invalid" }[state.phase];
  return (
    <div className="container empty-state success-state">
      <div className={state.phase === "paid" ? "success-icon" : "success-icon warn"}>{state.phase === "paid" ? "✓" : state.phase === "checking" ? "…" : "!"}</div>
      <h2>{t("pay_result_title")}</h2>
      <p>{t(msg)}</p>
      {state.orderId && <p className="order-id-line">{t("order_id")}: <strong>{state.orderId}</strong></p>}
      <div className="hero-actions">
        <Link to="/account?tab=orders" className="btn btn-primary">{t("my_orders")}</Link>
        <Link to="/" className="btn btn-ghost">{t("back_to_home")}</Link>
      </div>
    </div>
  );
}
