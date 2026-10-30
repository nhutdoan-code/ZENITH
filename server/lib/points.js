import { db, dayOf, tx } from "./db.js";
import { vouchers } from "./repos.js";
import { uid } from "./util.js";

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

export const balanceOf = async (userId) => (await db.one("SELECT COALESCE(SUM(delta),0) AS v FROM point_transactions WHERE user_id = $1", [userId])).v;
export const lifetimeOf = async (userId) => (await db.one("SELECT COALESCE(SUM(delta) FILTER (WHERE delta > 0),0) AS v FROM point_transactions WHERE user_id = $1", [userId])).v;
// Khoá theo người dùng để hai thao tác cộng/trừ đồng thời không làm số dư âm
const lockUser = (userId) => db.run("SELECT pg_advisory_xact_lock(hashtext($1))", [userId]);

async function insertTx(userId, delta, reason, uniqueKey) {
  return (await db.run(
    "INSERT INTO point_transactions (id, user_id, delta, reason, unique_key, day) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING",
    [uid("pt"), userId, delta, reason, uniqueKey, dayOf()]
  )) === 1;
}

// Cộng Znit. uniqueKey: mỗi hành động chỉ thưởng một lần (ràng buộc UNIQUE trong DB). dailyCap: trần theo ngày.
export async function earn(userId, delta, reason, uniqueKey = null, dailyCap = null) {
  if (!userId || !(delta > 0)) return false;
  return tx(async () => {
    if (dailyCap) {
      await lockUser(userId);
      const got = (await db.one("SELECT COALESCE(SUM(delta),0) AS v FROM point_transactions WHERE user_id = $1 AND reason = $2 AND day = $3", [userId, reason, dayOf()])).v;
      if (got + delta > dailyCap) return false;
    }
    return insertTx(userId, delta, reason, uniqueKey);
  });
}
export async function spend(userId, amount, reason, uniqueKey = null) {
  return tx(async () => {
    await lockUser(userId);
    if ((await balanceOf(userId)) < amount) return false;
    return insertTx(userId, -amount, reason, uniqueKey);
  });
}
// Chuyển Znit 1:1 giữa hai người (chương VIP)
export async function transfer(fromId, toId, amount, reasonFrom, reasonTo, uniqueKey) {
  return tx(async () => {
    await lockUser(fromId);
    if ((await balanceOf(fromId)) < amount) return false;
    await insertTx(fromId, -amount, reasonFrom, uniqueKey);
    await insertTx(toId, amount, reasonTo, `${uniqueKey}:to`);
    return true;
  });
}

// ===== Hồ sơ Znit (khung avatar, voucher đã đổi) + điểm danh =====
export async function getProfile(userId) {
  const a = await db.one("SELECT * FROM point_accounts WHERE user_id = $1", [userId]);
  const c = await db.one("SELECT day, streak_day FROM daily_checkins WHERE user_id = $1 ORDER BY day DESC LIMIT 1", [userId]);
  return {
    ownedFrames: a?.owned_frames || [], vouchers: a?.vouchers || [], frame: a?.frame || "basic",
    checkin: { last: c?.day || null, streak: c?.streak_day || 0 },
  };
}
async function saveAccount(userId, { frame, ownedFrames, voucherList }) {
  await db.run(
    `INSERT INTO point_accounts (user_id, frame, owned_frames, vouchers) VALUES ($1, COALESCE($2,'basic'), COALESCE($3,'{}'), COALESCE($4,'[]'::jsonb))
     ON CONFLICT (user_id) DO UPDATE SET frame = COALESCE($2, point_accounts.frame), owned_frames = COALESCE($3, point_accounts.owned_frames), vouchers = COALESCE($4, point_accounts.vouchers)`,
    [userId, frame ?? null, ownedFrames ?? null, voucherList ? JSON.stringify(voucherList) : null]
  );
}

export async function checkinState(userId) {
  const { checkin } = await getProfile(userId);
  const today = dayOf();
  const yesterday = dayOf(new Date(Date.now() - 86400000));
  if (checkin.last === today) return { claimedToday: true, claimedDays: checkin.streak, nextDay: (checkin.streak % 7) + 1 };
  if (checkin.last === yesterday && checkin.streak < 7) return { claimedToday: false, claimedDays: checkin.streak, nextDay: checkin.streak + 1 };
  return { claimedToday: false, claimedDays: 0, nextDay: 1 };
}
export async function claimCheckin(userId) {
  return tx(async () => {
    await lockUser(userId);
    const st = await checkinState(userId);
    if (st.claimedToday) return null;
    const today = dayOf();
    const reward = CHECKIN_REWARDS[st.nextDay - 1];
    if (!(await insertTx(userId, reward, "checkin", `checkin:${today}`))) return null;
    await db.run("INSERT INTO daily_checkins (user_id, day, streak_day, reward) VALUES ($1,$2,$3,$4)", [userId, today, st.nextDay, reward]);
    return { day: st.nextDay, reward };
  });
}

export async function buyFrame(userId, frameId) {
  const f = FRAMES.find((x) => x.id === frameId);
  if (!f || f.kind !== "shop") return { ok: false, error: "invalid_input" };
  return tx(async () => {
    const prof = await getProfile(userId);
    if (prof.ownedFrames.includes(frameId)) return { ok: false, error: "invalid_input" };
    if (!(await spend(userId, f.cost, "redeem"))) return { ok: false, error: "rw_not_enough" };
    await saveAccount(userId, { ownedFrames: [...prof.ownedFrames, frameId], frame: frameId });
    return { ok: true };
  });
}
export async function equipFrame(userId, frameId) {
  const f = FRAMES.find((x) => x.id === frameId);
  if (!f) return false;
  const prof = await getProfile(userId);
  const allowed = f.kind === "default"
    || (f.kind === "tier" && (await lifetimeOf(userId)) >= TIERS.find((t) => t.id === f.tier).min)
    || (f.kind === "shop" && prof.ownedFrames.includes(f.id));
  if (!allowed) return false;
  await saveAccount(userId, { frame: frameId });
  return true;
}
export async function redeemVoucher(userId, rewardId) {
  const r = VOUCHER_REWARDS.find((x) => x.id === rewardId);
  if (!r) return { ok: false, error: "invalid_input" };
  return tx(async () => {
    if (!(await spend(userId, r.cost, "redeem"))) return { ok: false, error: "rw_not_enough" };
    const code = `PT${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const exp = new Date();
    exp.setMonth(exp.getMonth() + 3);
    await vouchers.save({ id: uid("voucher"), code, type: r.type, value: r.value, minOrder: r.minOrder, maxUses: 1, usedCount: 0, expiresAt: exp.toISOString().slice(0, 10), active: true });
    const prof = await getProfile(userId);
    await saveAccount(userId, { voucherList: [{ code, labelKey: r.labelKey }, ...prof.vouchers] });
    return { ok: true, code };
  });
}

// ===== Dữ liệu trả về cho giao diện =====
export async function meSummary(userId) {
  const byMonth = {};
  let total = 0;
  (await db.q("SELECT to_char(day,'YYYY-MM') AS m, SUM(delta) AS v FROM point_transactions WHERE user_id = $1 AND reason = 'hot' GROUP BY m", [userId]))
    .forEach((r) => { byMonth[r.m] = r.v; total += r.v; });
  const entries = (await db.q("SELECT id, delta, reason, created_at FROM point_transactions WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT 100", [userId]))
    .map((r) => ({ id: r.id, delta: r.delta, reason: r.reason, createdAt: new Date(r.created_at).toISOString() }));
  return {
    balance: await balanceOf(userId), lifetime: await lifetimeOf(userId), entries,
    profile: await getProfile(userId), checkin: await checkinState(userId), hotZnit: { total, byMonth },
  };
}
// Thông tin công khai (hạng & khung avatar hiển thị cạnh bình luận)
export async function publicMap() {
  const out = {};
  (await db.q("SELECT user_id AS id, SUM(delta) FILTER (WHERE delta > 0) AS lifetime FROM point_transactions GROUP BY user_id"))
    .forEach((r) => { out[r.id] = { lifetime: r.lifetime || 0, frame: "basic" }; });
  (await db.q("SELECT user_id AS id, frame FROM point_accounts")).forEach((r) => { out[r.id] = { lifetime: out[r.id]?.lifetime || 0, frame: r.frame || "basic" }; });
  return out;
}
