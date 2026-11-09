import crypto from "node:crypto";
import { db, tx, touch } from "../db.js";
import { AppError, conflict, businessRule } from "../errors.js";
import { earn, PURCHASE_VND_PER_ZNIT } from "../points.js";
import { uid } from "../util.js";
import * as R from "../repos.js";
import { METHOD_PROVIDER, ONLINE_METHODS, PAYMENT_TTL_MS, initiate } from "./providers.js";

// ===== Payment: vòng đời PENDING → PAID | FAILED | CANCELLED; PAID → PARTIALLY_REFUNDED → REFUNDED =====
// Mọi chuyển trạng thái đều: (1) khoá hàng payment, (2) ghi payment_events với khoá duy nhất để webhook lặp không xử lý hai lần,
// (3) idempotent — gọi lại không tạo thêm tác dụng phụ (Znit, đổi trạng thái đơn).
export const purchaseBonus = (o) => Math.floor((Math.max(0, o.subtotal - o.discount) * 0.01) / PURCHASE_VND_PER_ZNIT);

export async function createPayment(order, method) {
  const online = ONLINE_METHODS.has(method);
  const row = await db.one(
    `INSERT INTO payments (id, order_id, user_id, provider, method, amount, status, transaction_id, expires_at)
     VALUES ($1,$2,$3,$4,$5,$6,'PENDING',$7,$8) RETURNING *`,
    [uid("pay"), order.id, order.userId, METHOD_PROVIDER[method], method, order.total, `ZB${crypto.randomBytes(8).toString("hex")}`, online ? new Date(Date.now() + PAYMENT_TTL_MS) : null]
  );
  await touch("zenith_orders");
  return row;
}

const recordEvent = async (paymentId, provider, eventKey, type, payload) =>
  (await db.run(
    "INSERT INTO payment_events (id, payment_id, provider, event_key, type, payload) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (provider, event_key) DO NOTHING",
    [uid("pe"), paymentId, provider, eventKey, type, JSON.stringify(payload || {})]
  )) === 1;

export async function settleSuccess(paymentId, { provider, eventKey, providerTxnId = null, amount = null, payload = {} }) {
  return tx(async () => {
    const p = await db.one("SELECT * FROM payments WHERE id = $1 FOR UPDATE", [paymentId]);
    if (!p) throw new AppError(404, "not_found");
    if (!(await recordEvent(p.id, provider, eventKey, "success", payload))) return { duplicate: true, payment: p };
    if (p.status === "PAID" || p.status === "REFUNDED" || p.status === "PARTIALLY_REFUNDED") return { noop: true, payment: p };
    if (p.status === "CANCELLED") {
      // Tiền về sau khi đơn đã huỷ/hết hạn: không tự đổi trạng thái, đánh dấu để admin hoàn tiền thủ công
      await db.run("UPDATE payments SET metadata = metadata || '{\"latePayment\":true}'::jsonb, updated_at = now() WHERE id = $1", [p.id]);
      return { late: true, payment: p };
    }
    if (amount != null && Number(amount) !== p.amount) {
      await db.run("UPDATE payments SET status = 'FAILED', failed_at = now(), updated_at = now(), metadata = metadata || $2::jsonb WHERE id = $1", [p.id, JSON.stringify({ amountMismatch: Number(amount) })]);
      return { mismatch: true, payment: p };
    }
    await db.run("UPDATE payments SET status = 'PAID', paid_at = now(), updated_at = now(), provider_transaction_id = $2 WHERE id = $1", [p.id, providerTxnId]);
    const order = await db.one("SELECT * FROM orders WHERE id = $1 FOR UPDATE", [p.order_id]);
    if (order.status === "pending") await db.run("UPDATE orders SET status = 'confirmed' WHERE id = $1", [order.id]);
    // Znit mua hàng chỉ được tặng khi ĐÃ THANH TOÁN (COD: khi giao thành công) — tránh nhận điểm rồi huỷ đơn
    if (order.user_id) await earn(order.user_id, purchaseBonus({ subtotal: order.subtotal, discount: order.discount }), "purchase", `order:${order.id}`);
    await touch("zenith_orders");
    return { paid: true, payment: { ...p, status: "PAID" } };
  });
}

export async function settleFailure(paymentId, { provider, eventKey, payload = {} }) {
  return tx(async () => {
    const p = await db.one("SELECT * FROM payments WHERE id = $1 FOR UPDATE", [paymentId]);
    if (!p) throw new AppError(404, "not_found");
    if (!(await recordEvent(p.id, provider, eventKey, "failure", payload))) return { duplicate: true, payment: p };
    if (p.status !== "PENDING") return { noop: true, payment: p };
    await db.run("UPDATE payments SET status = 'FAILED', failed_at = now(), updated_at = now() WHERE id = $1", [p.id]);
    await touch("zenith_orders");
    return { failed: true, payment: { ...p, status: "FAILED" } };
  });
}

// Admin xác nhận đã nhận tiền (chuyển khoản / thu tiền mặt)
export async function markPaidManual(admin, paymentId) {
  const p = await db.one("SELECT * FROM payments WHERE id = $1", [paymentId]);
  if (!p) throw new AppError(404, "not_found");
  if (ONLINE_METHODS.has(p.method)) throw conflict("payment_not_manual");
  if (p.status !== "PENDING") throw conflict("payment_not_pending");
  const order = await db.one("SELECT status FROM orders WHERE id = $1", [p.order_id]);
  if (order.status === "cancelled") throw conflict("order_cancelled");
  return settleSuccess(paymentId, { provider: "manual", eventKey: `manual:${paymentId}`, payload: { by: admin.id } });
}

export async function refund(admin, paymentId, amount, reason = "") {
  const amt = Math.floor(Number(amount));
  if (!(amt > 0)) throw businessRule("invalid_input");
  return tx(async () => {
    const p = await db.one("SELECT * FROM payments WHERE id = $1 FOR UPDATE", [paymentId]);
    if (!p) throw new AppError(404, "not_found");
    if (!["PAID", "PARTIALLY_REFUNDED"].includes(p.status)) throw conflict("payment_not_refundable");
    if (p.refunded_amount + amt > p.amount) throw conflict("refund_exceeds");
    const total = p.refunded_amount + amt;
    const status = total === p.amount ? "REFUNDED" : "PARTIALLY_REFUNDED";
    await db.run("UPDATE payments SET refunded_amount = $2, status = $3, refunded_at = now(), updated_at = now() WHERE id = $1", [p.id, total, status]);
    await recordEvent(p.id, "manual", `refund:${p.id}:${total}`, "refund", { by: admin.id, amount: amt, reason: String(reason).slice(0, 300) });
    await touch("zenith_orders");
    return { status, refundedAmount: total };
  });
}

// Thanh toán lại một đơn còn chờ (thanh toán online thất bại hoặc người dùng đóng trang giữa chừng)
export async function retry(user, paymentId, ctx = {}) {
  return tx(async () => {
    const p = await db.one("SELECT * FROM payments WHERE id = $1 FOR UPDATE", [paymentId]);
    if (!p || p.user_id !== user.id) throw new AppError(404, "not_found");
    if (!ONLINE_METHODS.has(p.method) || !["PENDING", "FAILED"].includes(p.status)) throw conflict("payment_not_retryable");
    const order = await db.one("SELECT * FROM orders WHERE id = $1 FOR UPDATE", [p.order_id]);
    if (order.status !== "pending") throw conflict("payment_not_retryable");
    if (p.status === "PENDING") await db.run("UPDATE payments SET status = 'CANCELLED', updated_at = now() WHERE id = $1", [p.id]);
    const next = await createPayment({ id: order.id, userId: order.user_id, total: order.total }, p.method);
    return { payment: R.paymentOut(next), ...initiate(next, order, ctx) };
  });
}

// Thanh toán online quá hạn → huỷ thanh toán; đơn chưa có thanh toán nào khác thì huỷ và hoàn lại tồn kho
export async function expireStale(cancelOrder) {
  const stale = await db.q("SELECT id, order_id FROM payments WHERE status = 'PENDING' AND expires_at IS NOT NULL AND expires_at < now()");
  let n = 0;
  for (const s of stale) {
    await tx(async () => {
      const p = await db.one("SELECT * FROM payments WHERE id = $1 FOR UPDATE", [s.id]);
      if (!p || p.status !== "PENDING") return;
      await db.run("UPDATE payments SET status = 'CANCELLED', updated_at = now() WHERE id = $1", [p.id]);
      const open = await db.one("SELECT 1 FROM payments WHERE order_id = $1 AND status IN ('PENDING','PAID')", [p.order_id]);
      if (!open) await cancelOrder(p.order_id);
      n++;
    });
  }
  return n;
}
