import { db, tx, touchMany } from "./db.js";
import { AppError, conflict } from "./errors.js";
import * as R from "./repos.js";
import { settleSuccess } from "./payments/service.js";

// ===== Order: vòng đời tách riêng khỏi thanh toán =====
export const ORDER_STATUS = ["pending", "confirmed", "processing", "shipping", "delivered", "cancelled"];
export const TRANSITIONS = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["shipping", "cancelled"],
  shipping: ["delivered"],
  delivered: [],
  cancelled: [],
};

// Hoàn lại tài nguyên đã giữ khi đặt hàng: tồn kho, lượt flash sale, lượt dùng voucher; huỷ thanh toán đang chờ
async function restoreOrderResources(orderId) {
  const items = await db.q("SELECT * FROM order_items WHERE order_id = $1 ORDER BY book_id", [orderId]);
  for (const i of items) {
    await db.run("UPDATE books SET stock = stock + $2 WHERE id = $1", [i.book_id, i.qty]);
    if (i.flash) await db.run("UPDATE flash_sale_items SET sold_count = GREATEST(0, sold_count - $2) WHERE flash_sale_id = 'current' AND book_id = $1", [i.book_id, i.qty]);
  }
  const usage = await db.one("SELECT voucher_id FROM voucher_usages WHERE order_id = $1", [orderId]);
  if (usage) {
    await db.run("UPDATE vouchers SET used_count = GREATEST(0, used_count - 1) WHERE id = $1", [usage.voucher_id]);
    await db.run("DELETE FROM voucher_usages WHERE order_id = $1", [orderId]);
  }
  await db.run("UPDATE payments SET status = 'CANCELLED', updated_at = now() WHERE order_id = $1 AND status = 'PENDING'", [orderId]);
  await touchMany(["zenith_books", "zenith_flash_sale", "zenith_vouchers"]);
}

export async function transitionOrder(orderId, to) {
  return tx(async () => {
    const order = await db.one("SELECT * FROM orders WHERE id = $1 FOR UPDATE", [orderId]);
    if (!order) throw new AppError(404, "not_found");
    if (order.status === to) return R.orders.get(orderId);
    if (!ORDER_STATUS.includes(to) || !TRANSITIONS[order.status].includes(to)) throw conflict("invalid_transition");
    if (to === "cancelled") await restoreOrderResources(orderId);
    await R.orders.setStatus(orderId, to);
    if (to === "delivered") {
      // Giao thành công: COD thu được tiền → thanh toán chuyển PAID (và tặng Znit)
      const p = await db.one("SELECT * FROM payments WHERE order_id = $1 AND status = 'PENDING' AND method = 'cod' ORDER BY created_at DESC LIMIT 1", [orderId]);
      if (p) await settleSuccess(p.id, { provider: "manual", eventKey: `delivered:${p.id}`, payload: { auto: "cod_delivered" } });
    }
    return R.orders.get(orderId);
  });
}

// Huỷ đơn bởi chính người mua: chỉ khi chưa xử lý và chưa thanh toán
export async function cancelOwnOrder(user, orderId) {
  const order = await R.orders.get(orderId);
  if (!order || order.userId !== user.id) throw new AppError(404, "not_found");
  if (!["pending", "confirmed"].includes(order.status)) throw conflict("invalid_transition");
  if (order.payment && ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"].includes(order.payment.status)) throw conflict("cancel_paid_order");
  return transitionOrder(orderId, "cancelled");
}
export const cancelBySystem = (orderId) => transitionOrder(orderId, "cancelled");
