import { createContext, useContext, useEffect, useState } from "react";
import { useAuth } from "./AuthContext";
import { useVouchers } from "./VouchersContext";
import { loadLS, saveLS, uid } from "../utils/helpers";

// Điểm thưởng: chỉ để tri ân & cá nhân hoá. KHÔNG nạp tiền để mua điểm, KHÔNG đổi ngược ra tiền mặt.
export const TIERS = [
  { id: "bronze", min: 0, color: "#cd7f32" },
  { id: "silver", min: 200, color: "#b8bec6" },
  { id: "gold", min: 600, color: "#f5b301" },
  { id: "diamond", min: 1500, color: "#5fd7ff" },
];

export const FRAMES = [
  { id: "none", cost: 0 },
  { id: "gold", cost: 150 },
  { id: "flame", cost: 300 },
  { id: "starry", cost: 500 },
  { id: "diamond", cost: 1000 },
];

export const VOUCHER_REWARDS = [
  { id: "v10", cost: 300, type: "percent", value: 10, minOrder: 100000, labelKey: "rw_voucher_10" },
  { id: "v50k", cost: 600, type: "fixed", value: 50000, minOrder: 250000, labelKey: "rw_voucher_50k" },
];

export function tierOf(lifetime) {
  return [...TIERS].reverse().find((t) => lifetime >= t.min) || TIERS[0];
}

const PointsContext = createContext(null);

export function PointsProvider({ children }) {
  const { currentUser } = useAuth();
  const { addVoucher } = useVouchers();
  // ledger: [{id,userId,delta,reason,uniqueKey,createdAt}]
  const [ledger, setLedger] = useState(() => loadLS("zenith_points_ledger", []));
  // profile: { [userId]: { ownedFrames: [], frame: "none", vouchers: [{code,labelKey}] } }
  const [profiles, setProfiles] = useState(() => loadLS("zenith_points_profiles", {}));

  useEffect(() => saveLS("zenith_points_ledger", ledger), [ledger]);
  useEffect(() => saveLS("zenith_points_profiles", profiles), [profiles]);

  const entriesOf = (userId) => ledger.filter((l) => l.userId === userId);
  const balanceOf = (userId) => entriesOf(userId).reduce((s, l) => s + l.delta, 0);
  const lifetimeOf = (userId) =>
    entriesOf(userId).reduce((s, l) => s + (l.delta > 0 ? l.delta : 0), 0);
  const profileOf = (userId) => profiles[userId] || { ownedFrames: [], frame: "none", vouchers: [] };

  // Cộng điểm; uniqueKey giúp mỗi hành động chỉ được thưởng 1 lần
  const earn = (userId, delta, reason, uniqueKey = null) => {
    if (!userId || userId === "guest") return false;
    if (uniqueKey && ledger.some((l) => l.userId === userId && l.uniqueKey === uniqueKey)) return false;
    setLedger((prev) => [
      { id: uid("pt"), userId, delta, reason, uniqueKey, createdAt: new Date().toISOString() },
      ...prev,
    ]);
    return true;
  };

  const setProfile = (userId, patch) =>
    setProfiles((prev) => ({ ...prev, [userId]: { ...profileOf(userId), ...patch } }));

  const buyFrame = (frameId) => {
    const f = FRAMES.find((x) => x.id === frameId);
    const uidv = currentUser?.id;
    if (!f || !uidv) return { ok: false };
    const prof = profileOf(uidv);
    if (prof.ownedFrames.includes(frameId)) return { ok: false };
    if (balanceOf(uidv) < f.cost) return { ok: false, error: "rw_not_enough" };
    setLedger((prev) => [
      { id: uid("pt"), userId: uidv, delta: -f.cost, reason: "redeem", uniqueKey: null, createdAt: new Date().toISOString() },
      ...prev,
    ]);
    setProfile(uidv, { ownedFrames: [...prof.ownedFrames, frameId], frame: frameId });
    return { ok: true };
  };

  const equipFrame = (frameId) => currentUser && setProfile(currentUser.id, { frame: frameId });

  const redeemVoucher = (rewardId) => {
    const r = VOUCHER_REWARDS.find((x) => x.id === rewardId);
    const uidv = currentUser?.id;
    if (!r || !uidv) return { ok: false };
    if (balanceOf(uidv) < r.cost) return { ok: false, error: "rw_not_enough" };
    const code = `PT${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const exp = new Date();
    exp.setMonth(exp.getMonth() + 3);
    addVoucher({
      code,
      type: r.type,
      value: r.value,
      minOrder: r.minOrder,
      maxUses: 1,
      expiresAt: exp.toISOString().slice(0, 10),
      active: true,
    });
    setLedger((prev) => [
      { id: uid("pt"), userId: uidv, delta: -r.cost, reason: "redeem", uniqueKey: null, createdAt: new Date().toISOString() },
      ...prev,
    ]);
    const prof = profileOf(uidv);
    setProfile(uidv, { vouchers: [{ code, labelKey: r.labelKey }, ...prof.vouchers] });
    return { ok: true, code };
  };

  return (
    <PointsContext.Provider
      value={{ ledger, earn, balanceOf, lifetimeOf, profileOf, buyFrame, equipFrame, redeemVoucher, entriesOf }}
    >
      {children}
    </PointsContext.Provider>
  );
}

export function usePoints() {
  return useContext(PointsContext);
}
