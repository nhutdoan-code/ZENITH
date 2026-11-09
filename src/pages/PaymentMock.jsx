import { useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useLang } from "../context/LangContext";
import { api, getBoot } from "../utils/storage";

// Cổng thanh toán GIẢ LẬP chỉ dành cho phát triển (PAYMENT_MOCK=1, không bao giờ bật ở production).
export default function PaymentMock() {
  const { t, te } = useLang();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (!getBoot().config.payments?.methods?.includes("mock")) return <Navigate to="/" replace />;

  const confirm = async (outcome) => {
    setBusy(true);
    setError("");
    try {
      await api("/payments/mock/confirm", { method: "POST", body: { paymentId: params.get("pid"), sig: params.get("sig"), outcome } });
      navigate("/account?tab=orders");
    } catch (e) { setError(te(e.code)); setBusy(false); }
  };
  return (
    <div className="container empty-state">
      <h2>{t("pay_mock_title")}</h2>
      <p className="form-error">{t("pay_mock_warn")}</p>
      <div className="hero-actions" style={{ justifyContent: "center" }}>
        <button className="btn btn-primary" disabled={busy} onClick={() => confirm("success")}>{t("pay_mock_success")}</button>
        <button className="btn btn-danger" disabled={busy} onClick={() => confirm("fail")}>{t("pay_mock_fail")}</button>
      </div>
      {error && <p className="form-error">{error}</p>}
    </div>
  );
}
