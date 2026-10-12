import { createContext, useContext, useEffect, useState } from "react";
import { useAuth } from "./AuthContext";
import { useVouchers } from "./VouchersContext";
import { loadLS, saveLS, uid } from "../utils/helpers";

// Znit: đơn vị điểm của Zenith Books — chỉ để tri ân & cá nhân hoá.
// KHÔNG nạp tiền để mua Znit, KHÔNG đổi ngược ra tiền mặt.
// Toàn bộ con số kinh tế nằm ở đầu file này để dễ chỉnh.
export const TIERS = [
  { id: "bronze", min: 0, color: "#cd7f32" },
  { id: "silver", min: 1000, color: "#b8bec6" },
  { id: "gold", min: 3000, color: "#f5b301" },
  { id: "diamond", min: 8000, color: "#5fd7ff" },
];

// kind: default (ai cũng có) · tier (đặc quyền theo hạng, mở khoá tự động) · shop (đổi bằng Znit)
export const FRAMES = [
  { id: "basic", kind: "default", cost: 0 },
  { id: "tier_silver", kind: "tier", tier: "silver" },
  { id: "tier_gold", kind: "tier", tier: "gold" },
  { id: "tier_diamond", kind: "tier", tier: "diamond" },
  { id: "gold", kind: "shop", cost: 600 },
  { id: "flame", kind: "shop", cost: 1200 },
  { id: "starry", kind: "shop", cost: 2000 },
  { id: "diamond", kind: "shop", cost: 4000 },
];

export const VOUCHER_REWARDS = [
  { id: "v10", cost: 1500, type: "percent", value: 10, minOrder: 100000, labelKey: "rw_voucher_10" },
  { id: "v50k", cost: 3000, type: "fixed", value: 50000, minOrder: 250000, labelKey: "rw_voucher_50k" },
];

export const CHECKIN_REWARDS = [50, 100, 150, 200, 250, 300, 350]; // Ngày 1 → Ngày 7
export const PURCHASE_VND_PER_ZNIT = 100; // mua hàng: tặng 1% giá trị hàng (không tính ship), 100₫ ≈ 1 Znit
export const HOT_ZNIT_DAILY_CAP = 300; // trần Znit tác giả nhận từ độ hot mỗi ngày (chống tạo tài khoản ảo kiếm Znit)

export const tierOf = (lifetime) => [...TIERS].reverse().find((t) => lifetime >= t.min) || TIERS[0];
export const normalizeFrame = (f) => (!f || f === "none" ? "basic" : f);
export const localDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const PointsContext = createContext(null);

export function PointsProvider({ children }) {
  const { currentUser } = useAuth();
  const { addVoucher } = useVouchers();
  const [ledger, setLedger] = useState(() => loadLS("zenith_points_ledger", []));
  // profiles: { [userId]: { ownedFrames: [], frame, vouchers: [], checkin: {last, streak} } }
  const [profiles, setProfiles] = useState(() => loadLS("zenith_points_profiles", {}));

  useEffect(() => saveLS("zenith_points_ledger", ledger), [ledger]);
  useEffect(() => saveLS("zenith_points_profiles", profiles), [profiles]);
  useEffect(() => {
    const onSync = (e) => {
      if (e.detail.keys.includes("zenith_points_ledger")) setLedger(loadLS("zenith_points_ledger", []));
      if (e.detail.keys.includes("zenith_points_profiles")) setProfiles(loadLS("zenith_points_profiles", {}));
    };
    window.addEventListener("zenith-sync", onSync);
    return () => window.removeEventListener("zenith-sync", onSync);
  }, []);

  const entriesOf = (userId) => ledger.filter((l) => l.userId === userId);
  const balanceOf = (userId) => entriesOf(userId).reduce((s, l) => s + l.delta, 0);
  const lifetimeOf = (userId) => entriesOf(userId).reduce((s, l) => s + (l.delta > 0 ? l.delta : 0), 0);
  const profileOf = (userId) => {
    const p = profiles[userId] || {};
    return { ownedFrames: [], vouchers: [], checkin: { last: null, streak: 0 }, ...p, frame: normalizeFrame(p.frame) };
  };
  const setProfile = (userId, patch) =>
    setProfiles((prev) => ({ ...prev, [userId]: { ...profileOf(userId), ...(prev[userId] || {}), ...patch } }));

  const push = (entry) =>
    setLedger((prev) => [{ id: uid("pt"), uniqueKey: null, createdAt: new Date().toISOString(), ...entry }, ...prev]);

  // Cộng Znit. uniqueKey: mỗi hành động chỉ thưởng 1 lần. dailyCap: trần theo ngày cho cùng loại.
  const earn = (userId, delta, reason, uniqueKey = null, dailyCap = null) => {
    if (!userId || userId === "guest" || delta <= 0) return false;
    if (uniqueKey && ledger.some((l) => l.userId === userId && l.uniqueKey === uniqueKey)) return false;
    if (dailyCap) {
      const today = localDay();
      const got = ledger
        .filter((l) => l.userId === userId && l.reason === reason && localDay(new Date(l.createdAt)) === today)
        .reduce((s, l) => s + l.delta, 0);
      if (got + delta > dailyCap) return false;
    }
    push({ userId, delta, reason, uniqueKey });
    return true;
  };

  // Chuyển Znit giữa hai người dùng theo tỉ lệ 1:1 (dùng cho chương VIP)
  const transfer = (fromId, toId, amount, reasonFrom, reasonTo, uniqueKey) => {
    if (balanceOf(fromId) < amount) return { ok: false, error: "rw_not_enough" };
    push({ userId: fromId, delta: -amount, reason: reasonFrom, uniqueKey });
    push({ userId: toId, delta: amount, reason: reasonTo, uniqueKey: `${uniqueKey}:to` });
    return { ok: true };
  };

  // ----- Khung avatar -----
  const frameUnlocked = (userId, frame) => {
    if (frame.kind === "default") return true;
    if (frame.kind === "tier") return lifetimeOf(userId) >= TIERS.find((t) => t.id === frame.tier).min;
    return profileOf(userId).ownedFrames.includes(frame.id);
  };
  const buyFrame = (frameId) => {
    const f = FRAMES.find((x) => x.id === frameId);
    const id = currentUser?.id;
    if (!f || f.kind !== "shop" || !id) return { ok: false };
    const prof = profileOf(id);
    if (prof.ownedFrames.includes(frameId)) return { ok: false };
    if (balanceOf(id) < f.cost) return { ok: false, error: "rw_not_enough" };
    push({ userId: id, delta: -f.cost, reason: "redeem" });
    setProfile(id, { ownedFrames: [...prof.ownedFrames, frameId], frame: frameId });
    return { ok: true };
  };
  const equipFrame = (frameId) => {
    const f = FRAMES.find((x) => x.id === frameId);
    if (currentUser && f && frameUnlocked(currentUser.id, f)) setProfile(currentUser.id, { frame: frameId });
  };

  const redeemVoucher = (rewardId) => {
    const r = VOUCHER_REWARDS.find((x) => x.id === rewardId);
    const id = currentUser?.id;
    if (!r || !id) return { ok: false };
    if (balanceOf(id) < r.cost) return { ok: false, error: "rw_not_enough" };
    const code = `PT${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const exp = new Date();
    exp.setMonth(exp.getMonth() + 3);
    addVoucher({ code, type: r.type, value: r.value, minOrder: r.minOrder, maxUses: 1, expiresAt: exp.toISOString().slice(0, 10), active: true });
    push({ userId: id, delta: -r.cost, reason: "redeem" });
    setProfile(id, { vouchers: [{ code, labelKey: r.labelKey }, ...profileOf(id).vouchers] });
    return { ok: true, code };
  };

  // ----- Điểm danh hằng ngày (đặt lại đúng 0:00 theo giờ thiết bị; mỗi ngày 1 lần) -----
  const checkinState = (userId) => {
    const { checkin } = profileOf(userId);
    const today = localDay();
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const yesterday = localDay(y);
    if (checkin.last === today) return { claimedToday: true, claimedDays: checkin.streak, nextDay: (checkin.streak % 7) + 1 };
    if (checkin.last === yesterday && checkin.streak < 7) return { claimedToday: false, claimedDays: checkin.streak, nextDay: checkin.streak + 1 };
    // bỏ lỡ ≥1 ngày, hoặc vừa hoàn thành đủ 7 ngày → bắt đầu chu kỳ mới từ Ngày 1
    return { claimedToday: false, claimedDays: 0, nextDay: 1 };
  };
  const claimCheckin = () => {
    const id = currentUser?.id;
    if (!id) return { ok: false };
    const st = checkinState(id);
    if (st.claimedToday) return { ok: false };
    const today = localDay();
    const reward = CHECKIN_REWARDS[st.nextDay - 1];
    push({ userId: id, delta: reward, reason: "checkin", uniqueKey: `checkin:${today}` });
    setProfile(id, { checkin: { last: today, streak: st.nextDay } });
    return { ok: true, day: st.nextDay, reward };
  };

  return (
    <PointsContext.Provider
      value={{
        ledger, earn, transfer, balanceOf, lifetimeOf, profileOf, entriesOf,
        frameUnlocked, buyFrame, equipFrame, redeemVoucher, checkinState, claimCheckin,
      }}
    >
      {children}
    </PointsContext.Provider>
  );
}

export function usePoints() {
  return useContext(PointsContext);
}
