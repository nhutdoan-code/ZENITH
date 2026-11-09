import { db, dayOf } from "./db.js";
import { businessRule } from "./errors.js";

export const PAYMENT_METHODS = ["cod", "bank", "vnpay", "mock"];

// Quy tắc nằm trong cột `rules` (jsonb) để mở rộng được mà không đổi schema:
//   { applicableProducts: [id...], applicableCategories: [tên...], allowedPaymentMethods: ["cod", ...] }
export function normalizeRules(r = {}) {
  const arr = (v, max = 200) => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean).slice(0, max) : []);
  return {
    applicableProducts: arr(r.applicableProducts),
    applicableCategories: arr(r.applicableCategories),
    allowedPaymentMethods: arr(r.allowedPaymentMethods, 10).filter((m) => PAYMENT_METHODS.includes(m)),
  };
}

// Kiểm tra voucher theo toàn bộ quy tắc. Không ghi gì vào DB (an toàn để gọi khi xem trước giá).
//   lines: [{ id, category, price, qty }]   — giá đơn vị đã tính lại ở máy chủ
export async function evaluateVoucher({ code, userId, lines, subtotal, paymentMethod, now = new Date() }) {
  const v = await db.one("SELECT * FROM vouchers WHERE upper(code) = upper($1)", [String(code || "").trim()]);
  if (!v) throw businessRule("voucher_not_found");
  if (!v.active) throw businessRule("voucher_inactive");
  if (v.start_at && new Date(v.start_at) > now) throw businessRule("voucher_not_started");
  if (v.expires_at && v.expires_at < dayOf(now)) throw businessRule("voucher_expired"); // hết hạn hết ngày expires_at
  if (v.used_count >= v.max_uses) throw businessRule("voucher_maxed");
  const rules = normalizeRules(v.rules);
  if (rules.allowedPaymentMethods.length && !rules.allowedPaymentMethods.includes(paymentMethod)) throw businessRule("voucher_payment_method");
  if (subtotal < v.min_order) throw businessRule("voucher_min_order", { minOrder: v.min_order });

  if (v.per_user_limit && userId) {
    const used = (await db.one("SELECT COUNT(*) AS n FROM voucher_usages WHERE voucher_id = $1 AND user_id = $2", [v.id, userId])).n;
    if (used >= v.per_user_limit) throw businessRule("voucher_user_limit");
  }
  if (v.first_order_only && userId) {
    const prev = (await db.one("SELECT COUNT(*) AS n FROM orders WHERE user_id = $1 AND status <> 'cancelled'", [userId])).n;
    if (prev > 0) throw businessRule("voucher_first_order_only");
  }

  // Phần giá trị đủ điều kiện (theo sản phẩm / danh mục) mới được giảm
  const restricted = rules.applicableProducts.length > 0 || rules.applicableCategories.length > 0;
  const eligible = restricted
    ? lines.filter((l) => rules.applicableProducts.includes(String(l.id)) || rules.applicableCategories.includes(l.category))
    : lines;
  const eligibleSubtotal = eligible.reduce((s, l) => s + l.price * l.qty, 0);
  if (restricted && eligibleSubtotal === 0) throw businessRule("voucher_not_applicable");

  let discount = 0;
  let freeShipping = false;
  if (v.type === "percent") discount = Math.round((eligibleSubtotal * v.value) / 100);
  else if (v.type === "fixed") discount = Math.min(v.value, eligibleSubtotal);
  else if (v.type === "freeship") freeShipping = true;
  if (v.max_discount != null) discount = Math.min(discount, v.max_discount);
  discount = Math.max(0, Math.min(discount, eligibleSubtotal));
  return { id: v.id, code: v.code, type: v.type, discount, freeShipping, eligibleSubtotal };
}
