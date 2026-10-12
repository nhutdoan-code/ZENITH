import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { usePoints } from "../context/PointsContext";
import { useLang } from "../context/LangContext";
import CheckinPanel from "./CheckinPanel";
import { loadSession, saveSession } from "../utils/session";

// Hiện khi mở app (đã đăng nhập) nếu hôm nay chưa điểm danh. Đặt lại đúng 0:00 theo giờ thiết bị.
// Chờ popup hộp quà chào mừng đóng xong để hai cửa sổ không chồng lên nhau.
export default function CheckinModal() {
  const { currentUser } = useAuth();
  const { checkinState } = usePoints();
  const { t } = useLang();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const isAdminPage = location.pathname.startsWith("/admin");

  useEffect(() => {
    if (!currentUser || isAdminPage) return;
    if (checkinState(currentUser.id).claimedToday) return;
    if (loadSession("zenith_checkin_dismissed", null) === currentUser.id) return;
    const show = () => setOpen(true);
    if (sessionStorage.getItem("zenith_welcome_seen")) {
      const timer = setTimeout(show, 700);
      return () => clearTimeout(timer);
    }
    window.addEventListener("zenith-gift-closed", show, { once: true });
    return () => window.removeEventListener("zenith-gift-closed", show);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, isAdminPage]);

  if (!open || !currentUser) return null;
  const close = () => {
    saveSession("zenith_checkin_dismissed", currentUser.id);
    setOpen(false);
  };

  return (
    <div className="modal-overlay" style={{ alignItems: "center" }} onClick={close}>
      <div className="modal checkin-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={close} aria-label={t("close")}>×</button>
        <h2 className="gift-title" style={{ marginTop: 0 }}>{t("checkin_title")}</h2>
        <p className="gift-sub">{t("checkin_sub")}</p>
        <CheckinPanel onClaimed={() => setTimeout(close, 900)} />
        <button className="btn btn-ghost btn-sm btn-block" style={{ marginTop: 8 }} onClick={close}>{t("checkin_later")}</button>
      </div>
    </div>
  );
}
