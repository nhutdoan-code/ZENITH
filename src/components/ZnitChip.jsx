import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { usePoints } from "../context/PointsContext";
import { useLang } from "../context/LangContext";
import ZnitIcon from "./ZnitIcon";

// Số dư Znit hiển thị ngay trên thanh điều hướng; chấm sáng nhắc điểm danh hôm nay
export default function ZnitChip() {
  const { currentUser } = useAuth();
  const { balanceOf, checkinState } = usePoints();
  const { t } = useLang();
  if (!currentUser) return null;
  const canCheckin = !checkinState(currentUser.id).claimedToday;
  return (
    <Link to="/account?tab=rewards" className="znit-chip" title={canCheckin ? t("checkin_claim") : "Znit"}>
      <ZnitIcon size={20} />
      <span className="znit-chip-num">{balanceOf(currentUser.id).toLocaleString()}</span>
      {canCheckin && <span className="znit-dot" />}
    </Link>
  );
}
