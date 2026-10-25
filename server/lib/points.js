import { db, dayOf, kvGet, kvSet } from "./db.js";
import { isoNow, uid } from "./util.js";

// ===== Bảng kinh tế Znit (nguồn sự thật nằm ở máy chủ) =====
export const TIERS = [
  { id: "bronze", min: 0 }, { id: "silver", min: 1000 }, { id: "gold", min: 3000 }, { id: "diamond", min: 8000 },
];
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
export const CHECKIN_REWARDS = [50, 100, 150, 200, 250, 300, 350];
export const PURCHASE_VND_PER_ZNIT = 100;
export const HOT_ZNIT_DAILY_CAP = 300;

const qBalance = db.prepare("SELECT COALESCE(SUM(delta),0) AS v FROM ledger WHERE user_id = ?");
const qLifetime = db.prepare("SELECT COALESCE(SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END),0) AS v FROM ledger WHERE user_id = ?");
const qInsert = db.prepare("INSERT INTO ledger (id, user_id, delta, reason, unique_key, created_at, day) VALUES (?,?,?,?,?,?,?)");
const qDayReason = db.prepare("SELECT COALESCE(SUM(delta),0) AS v FROM ledger WHERE user_id = ? AND reason = ? AND day = ?");

export const balanceOf = (userId) => qBalance.get(userId).v;
export const lifetimeOf = (userId) => qLifetime.get(userId).v;
const insert = (userId, delta, reason, uniqueKey) => qInsert.run(uid("pt"), userId, delta, reason, uniqueKey, isoNow(), dayOf());

// Cộng Znit. uniqueKey: mỗi hành động chỉ thưởng một lần (ràng buộc UNIQUE trong DB). dailyCap: trần theo ngày.
export function earn(userId, delta, reason, uniqueKey = null, dailyCap = null) {
  if (!userId || !(delta > 0)) return false;
  if (dailyCap && qDayReason.get(userId, reason, dayOf()).v + delta > dailyCap) return false;
  try { insert(userId, delta, reason, uniqueKey); return true; } catch { return false; }
}
export function spend(userId, amount, reason, uniqueKey = null) {
  return db.transaction(() => {
    if (balanceOf(userId) < amount) return false;
    insert(userId, -amount, reason, uniqueKey);
    return true;
  })();
}
// Chuyển Znit 1:1 giữa hai người (chương VIP)
export function transfer(fromId, toId, amount, reasonFrom, reasonTo, uniqueKey) {
  return db.transaction(() => {
    if (balanceOf(fromId) < amount) return false;
    insert(fromId, -amount, reasonFrom, uniqueKey);
    insert(toId, amount, reasonTo, `${uniqueKey}:to`);
    return true;
  })();
}

// ===== Hồ sơ Znit (khung avatar, voucher đã đổi, chuỗi điểm danh) =====
const qProfGet = db.prepare("SELECT data FROM point_profiles WHERE user_id = ?");
const qProfSet = db.prepare("INSERT INTO point_profiles (user_id, data) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data");
export function getProfile(userId) {
  const row = qProfGet.get(userId);
  const p = row ? JSON.parse(row.data) : {};
  const frame = !p.frame || p.frame === "none" ? "basic" : p.frame;
  return { ownedFrames: [], vouchers: [], checkin: { last: null, streak: 0 }, ...p, frame };
}
const setProfile = (userId, patch) => qProfSet.run(userId, JSON.stringify({ ...getProfile(userId), ...patch }));

export function checkinState(userId) {
  const { checkin } = getProfile(userId);
  const today = dayOf();
  const yesterday = dayOf(new Date(Date.now() - 86400000));
  if (checkin.last === today) return { claimedToday: true, claimedDays: checkin.streak, nextDay: (checkin.streak % 7) + 1 };
  if (checkin.last === yesterday && checkin.streak < 7) return { claimedToday: false, claimedDays: checkin.streak, nextDay: checkin.streak + 1 };
  return { claimedToday: false, claimedDays: 0, nextDay: 1 };
}
export function claimCheckin(userId) {
  return db.transaction(() => {
    const st = checkinState(userId);
    if (st.claimedToday) return null;
    const today = dayOf();
    const reward = CHECKIN_REWARDS[st.nextDay - 1];
    if (!earn(userId, reward, "checkin", `checkin:${today}`)) return null;
    setProfile(userId, { checkin: { last: today, streak: st.nextDay } });
    return { day: st.nextDay, reward };
  })();
}
export function buyFrame(userId, frameId) {
  const f = FRAMES.find((x) => x.id === frameId);
  if (!f || f.kind !== "shop") return { ok: false, error: "invalid_input" };
  return db.transaction(() => {
    const prof = getProfile(userId);
    if (prof.ownedFrames.includes(frameId)) return { ok: false, error: "invalid_input" };
    if (!spend(userId, f.cost, "redeem")) return { ok: false, error: "rw_not_enough" };
    setProfile(userId, { ownedFrames: [...prof.ownedFrames, frameId], frame: frameId });
    return { ok: true };
  })();
}
export function equipFrame(userId, frameId) {
  const f = FRAMES.find((x) => x.id === frameId);
  if (!f) return false;
  const prof = getProfile(userId);
  const allowed =
    f.kind === "default" ||
    (f.kind === "tier" && lifetimeOf(userId) >= TIERS.find((t) => t.id === f.tier).min) ||
    (f.kind === "shop" && prof.ownedFrames.includes(f.id));
  if (!allowed) return false;
  setProfile(userId, { frame: frameId });
  return true;
}
export function redeemVoucher(userId, rewardId) {
  const r = VOUCHER_REWARDS.find((x) => x.id === rewardId);
  if (!r) return { ok: false, error: "invalid_input" };
  return db.transaction(() => {
    if (!spend(userId, r.cost, "redeem")) return { ok: false, error: "rw_not_enough" };
    const code = `PT${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const exp = new Date();
    exp.setMonth(exp.getMonth() + 3);
    const list = kvGet("zenith_vouchers", []);
    list.unshift({ id: uid("voucher"), code, type: r.type, value: r.value, minOrder: r.minOrder, maxUses: 1, usedCount: 0, expiresAt: exp.toISOString().slice(0, 10), active: true });
    kvSet("zenith_vouchers", list);
    setProfile(userId, { vouchers: [{ code, labelKey: r.labelKey }, ...getProfile(userId).vouchers] });
    return { ok: true, code };
  })();
}

// ===== Dữ liệu trả về cho giao diện =====
const qEntries = db.prepare("SELECT id, delta, reason, created_at AS createdAt FROM ledger WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 100");
const qHotMonths = db.prepare("SELECT substr(day,1,7) AS m, SUM(delta) AS v FROM ledger WHERE user_id = ? AND reason = 'hot' GROUP BY m");
export function meSummary(userId) {
  const byMonth = {};
  let total = 0;
  qHotMonths.all(userId).forEach((r) => { byMonth[r.m] = r.v; total += r.v; });
  return {
    balance: balanceOf(userId), lifetime: lifetimeOf(userId), entries: qEntries.all(userId),
    profile: getProfile(userId), checkin: checkinState(userId), hotZnit: { total, byMonth },
  };
}
// Thông tin công khai (hạng & khung avatar hiển thị cạnh bình luận)
export function publicMap() {
  const out = {};
  db.prepare("SELECT user_id AS id, SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END) AS lifetime FROM ledger GROUP BY user_id").all()
    .forEach((r) => { out[r.id] = { lifetime: r.lifetime, frame: "basic" }; });
  db.prepare("SELECT user_id AS id, data FROM point_profiles").all().forEach((r) => {
    const f = JSON.parse(r.data).frame;
    out[r.id] = { lifetime: out[r.id]?.lifetime || 0, frame: !f || f === "none" ? "basic" : f };
  });
  return out;
}
