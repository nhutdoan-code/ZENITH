import { useEffect, useState } from "react";
import { useLang } from "../context/LangContext";

function getRemaining(endsAt) {
  const diff = new Date(endsAt).getTime() - Date.now();
  if (diff <= 0) return null;
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  const seconds = Math.floor((diff % 60000) / 1000);
  return { days, hours, minutes, seconds };
}

export default function Countdown({ endsAt, onEnd, compact = false }) {
  const { t } = useLang();
  const [remaining, setRemaining] = useState(() => getRemaining(endsAt));

  useEffect(() => {
    const interval = setInterval(() => {
      const r = getRemaining(endsAt);
      setRemaining(r);
      if (!r && onEnd) onEnd();
    }, 1000);
    return () => clearInterval(interval);
  }, [endsAt, onEnd]);

  if (!remaining) {
    return <span className="countdown-ended">{t("flash_sale_ended")}</span>;
  }

  const pad = (n) => String(n).padStart(2, "0");

  if (compact) {
    return (
      <span className="countdown compact">
        {remaining.days > 0 && `${remaining.days}${t("time_days")} `}
        {pad(remaining.hours)}:{pad(remaining.minutes)}:{pad(remaining.seconds)}
      </span>
    );
  }

  return (
    <span className="countdown">
      {remaining.days > 0 && (
        <span className="countdown-unit">
          <strong>{remaining.days}</strong>
          {t("time_days")}
        </span>
      )}
      <span className="countdown-unit">
        <strong>{pad(remaining.hours)}</strong>
        {t("time_hours")}
      </span>
      <span className="countdown-unit">
        <strong>{pad(remaining.minutes)}</strong>
        {t("time_minutes")}
      </span>
      <span className="countdown-unit">
        <strong>{pad(remaining.seconds)}</strong>
        {t("time_seconds")}
      </span>
    </span>
  );
}
