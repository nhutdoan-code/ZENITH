import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useAuth } from "./AuthContext";
import { api, getBoot, loadLS } from "../utils/storage";

// Znit: toàn bộ luật cộng/trừ điểm do MÁY CHỦ quyết định (không thể gian lận từ trình duyệt).
// Các hằng số dưới đây chỉ để HIỂN THỊ — nguồn sự thật nằm ở server/lib/points.js.
export const TIERS = [
  { id: "bronze", min: 0, color: "#cd7f32" }, { id: "silver", min: 1000, color: "#b8bec6" },
  { id: "gold", min: 3000, color: "#f5b301" }, { id: "diamond", min: 8000, color: "#5fd7ff" },
];
export const FRAMES = [
  { id: "basic", kind: "default", cost: 0 },
  { id: "tier_silver", kind: "tier", tier: "silver" }, { id: "tier_gold", kind: "tier", tier: "gold" }, { id: "tier_diamond", kind: "tier", tier: "diamond" },
  { id: "gold", kind: "shop", cost: 600 }, { id: "flame", kind: "shop", cost: 1200 }, { id: "starry", kind: "shop", cost: 2000 }, { id: "diamond", kind: "shop", cost: 4000 },
];
export const VOUCHER_REWARDS = [
  { id: "v10", cost: 1500, labelKey: "rw_voucher_10" }, { id: "v50k", cost: 3000, labelKey: "rw_voucher_50k" },
];
export const CHECKIN_REWARDS = [50, 100, 150, 200, 250, 300, 350];
export const tierOf = (lifetime) => [...TIERS].reverse().find((t) => lifetime >= t.min) || TIERS[0];
export const normalizeFrame = (f) => (!f || f === "none" ? "basic" : f);

const EMPTY_PROFILE = { ownedFrames: [], vouchers: [], frame: "basic", checkin: { last: null, streak: 0 } };
const PointsContext = createContext(null);

export function PointsProvider({ children }) {
  const { currentUser } = useAuth();
  const [me, setMe] = useState(() => getBoot().me?.points || null);
  const [pub, setPub] = useState(() => loadLS("zenith_points_public", {}));

  const refreshMe = useCallback(async () => {
    if (!getBoot().me) return;
    try { setMe(await api("/points/me")); } catch { /* giữ giá trị cũ */ }
  }, []);

  useEffect(() => {
    const onMe = (e) => { if (e.detail?.points) setMe(e.detail.points); };
    const onSync = (e) => { if (e.detail.keys.includes("zenith_points_public")) setPub(loadLS("zenith_points_public", {})); };
    const onAwards = () => refreshMe();
    window.addEventListener("zenith-me", onMe);
    window.addEventListener("zenith-sync", onSync);
    window.addEventListener("zenith-awards", onAwards);
    return () => { window.removeEventListener("zenith-me", onMe); window.removeEventListener("zenith-sync", onSync); window.removeEventListener("zenith-awards", onAwards); };
  }, [refreshMe]);

  const isMe = (userId) => !!currentUser && userId === currentUser.id;
  const balanceOf = (userId) => (isMe(userId) ? me?.balance || 0 : 0);
  const lifetimeOf = (userId) => (isMe(userId) && me ? me.lifetime : pub[userId]?.lifetime || 0);
  const profileOf = (userId) => (isMe(userId) && me ? { ...EMPTY_PROFILE, ...me.profile } : { ...EMPTY_PROFILE, frame: normalizeFrame(pub[userId]?.frame) });
  const entriesOf = (userId) => (isMe(userId) ? me?.entries || [] : []);
  const checkinState = (userId) => (isMe(userId) && me ? me.checkin : { claimedToday: true, claimedDays: 0, nextDay: 1 });
  const hotZnit = (monthPrefix = null) => (monthPrefix ? me?.hotZnit?.byMonth?.[monthPrefix] || 0 : me?.hotZnit?.total || 0);
  const frameUnlocked = (userId, frame) => {
    if (frame.kind === "default") return true;
    if (frame.kind === "tier") return lifetimeOf(userId) >= TIERS.find((t) => t.id === frame.tier).min;
    return profileOf(userId).ownedFrames.includes(frame.id);
  };
  const act = async (path, body) => {
    try {
      const data = await api(path, { method: "POST", body: body || {} });
      await refreshMe();
      return { ...data, ok: data.ok !== false };
    } catch (e) { return { ok: false, error: e.code }; }
  };

  return (
    <PointsContext.Provider
      value={{
        refreshMe, balanceOf, lifetimeOf, profileOf, entriesOf, checkinState, hotZnit, frameUnlocked,
        claimCheckin: () => act("/points/checkin"), buyFrame: (id) => act("/points/frames/buy", { id }),
        equipFrame: (id) => act("/points/frames/equip", { id }), redeemVoucher: (id) => act("/points/vouchers/redeem", { id }),
      }}
    >
      {children}
    </PointsContext.Provider>
  );
}
export function usePoints() { return useContext(PointsContext); }
