import { useAuth } from "../context/AuthContext";
import { usePoints, CHECKIN_REWARDS } from "../context/PointsContext";
import { useLang } from "../context/LangContext";
import { useToast } from "../context/ToastContext";
import ZnitIcon from "./ZnitIcon";

// Bảng điểm danh 7 ngày: Ngày 1 = 50 Znit, Ngày 2 = 100, ... Ngày 7 = 350
export default function CheckinPanel({ onClaimed }) {
  const { currentUser } = useAuth();
  const { checkinState, claimCheckin } = usePoints();
  const { t } = useLang();
  const { showToast } = useToast();
  const st = checkinState(currentUser.id);

  const claim = async () => {
    const res = await claimCheckin();
    if (res.ok) {
      showToast(t("checkin_done").replace("{n}", res.reward));
      onClaimed && onClaimed(res);
    }
  };

  return (
    <div className="checkin">
      <div className="checkin-days">
        {CHECKIN_REWARDS.map((amount, i) => {
          const day = i + 1;
          const claimed = day <= st.claimedDays;
          const isNext = !st.claimedToday && day === st.nextDay;
          return (
            <div key={day} className={`checkin-day ${claimed ? "claimed" : ""} ${isNext ? "next" : ""} ${day === 7 ? "big" : ""}`}>
              <span className="checkin-day-label">{t("checkin_day").replace("{n}", day)}</span>
              <ZnitIcon size={day === 7 ? 30 : 24} />
              <strong>+{amount}</strong>
              {claimed && <span className="checkin-tick">✓</span>}
            </div>
          );
        })}
      </div>
      <button className="btn btn-primary btn-block" onClick={claim} disabled={st.claimedToday}>
        {st.claimedToday ? `✓ ${t("checkin_claimed")}` : `☀ ${t("checkin_claim")} (+${CHECKIN_REWARDS[st.nextDay - 1]})`}
      </button>
    </div>
  );
}
