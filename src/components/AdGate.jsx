import { useEffect, useState } from "react";
import { useLang } from "../context/LangContext";

// Quảng cáo MÔ PHỎNG 5 giây để mở một chương VIP (chưa kết nối mạng quảng cáo thật)
export default function AdGate({ onDone, onClose }) {
  const { t } = useLang();
  const [left, setLeft] = useState(5);

  useEffect(() => {
    if (left <= 0) return;
    const id = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);

  return (
    <div className="modal-overlay" style={{ alignItems: "center" }}>
      <div className="modal ad-modal">
        <span className="ad-tag">{t("vip_ad_title")}</span>
        <div className="ad-creative">
          <span className="ad-sun">☀</span>
          <strong>Zenith Books</strong>
          <p>{t("vip_ad_desc")}</p>
        </div>
        <div className="ad-progress"><div style={{ width: `${((5 - left) / 5) * 100}%` }} /></div>
        {left > 0 ? (
          <p className="text-muted-sm" style={{ textAlign: "center" }}>{t("vip_ad_wait").replace("{n}", left)}</p>
        ) : (
          <button className="btn btn-primary btn-block" onClick={onDone}>{t("vip_ad_continue")}</button>
        )}
        <button className="btn btn-ghost btn-sm btn-block" style={{ marginTop: 8 }} onClick={onClose}>{t("admin_cancel")}</button>
      </div>
    </div>
  );
}
