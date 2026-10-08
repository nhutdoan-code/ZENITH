import { usePoints, tierOf, TIERS } from "../context/PointsContext";
import { useLang } from "../context/LangContext";

// Avatar + khung (mua bằng điểm thưởng) + huy hiệu hạng (theo tổng điểm tích luỹ)
export default function UserAvatar({ user, size = 40, showBadge = false, className = "" }) {
  const { profileOf, lifetimeOf } = usePoints();
  const { t } = useLang();
  if (!user) return null;
  const frame = profileOf(user.id).frame || "none";
  const tier = tierOf(lifetimeOf(user.id));
  const initial = (user.name || user.userName || "?").slice(0, 1).toUpperCase();

  return (
    <span className={`uavatar frame-${frame} ${className}`} style={{ width: size, height: size, fontSize: size * 0.4 }}>
      <span className="uavatar-inner">
        {user.avatar ? <img src={user.avatar} alt="" /> : <span>{initial}</span>}
      </span>
      {showBadge && (
        <span
          className="tier-badge"
          style={{ background: tier.color }}
          title={t(`tier_${tier.id}`)}
        >
          {TIERS.findIndex((x) => x.id === tier.id) + 1}
        </span>
      )}
    </span>
  );
}

export function TierLabel({ userId }) {
  const { lifetimeOf } = usePoints();
  const { t } = useLang();
  const tier = tierOf(lifetimeOf(userId));
  return (
    <span className="tier-label" style={{ color: tier.color, borderColor: tier.color }}>
      ◆ {t(`tier_${tier.id}`)}
    </span>
  );
}
