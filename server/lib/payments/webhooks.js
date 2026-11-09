import { db } from "../db.js";
import { AppError } from "../errors.js";
import { settleFailure, settleSuccess } from "./service.js";
import { isSuccess, verifySignature } from "./vnpay.js";
import { mockEnabled, mockSig } from "./providers.js";

// ===== VNPay: IPN (máy chủ VNPay gọi) và trang trả về (trình duyệt) dùng chung một bộ xử lý idempotent =====
export async function handleVnpay(query) {
  if (!verifySignature(query)) return { rsp: { RspCode: "97", Message: "Invalid signature" } };
  const p = await db.one("SELECT * FROM payments WHERE provider = 'vnpay' AND transaction_id = $1", [String(query.vnp_TxnRef || "")]);
  if (!p) return { rsp: { RspCode: "01", Message: "Order not found" } };
  if (Number(query.vnp_Amount) !== p.amount * 100) return { rsp: { RspCode: "04", Message: "Invalid amount" } };
  const eventKey = `${query.vnp_TxnRef}:${query.vnp_TransactionNo || ""}:${query.vnp_ResponseCode}`;
  const r = isSuccess(query)
    ? await settleSuccess(p.id, { provider: "vnpay", eventKey, providerTxnId: String(query.vnp_TransactionNo || ""), amount: Number(query.vnp_Amount) / 100, payload: query })
    : await settleFailure(p.id, { provider: "vnpay", eventKey, payload: query });
  const now = await db.one("SELECT status FROM payments WHERE id = $1", [p.id]);
  return {
    rsp: r.duplicate || r.noop ? { RspCode: "02", Message: "Order already confirmed" } : { RspCode: "00", Message: "Confirm Success" },
    status: now.status, orderId: p.order_id,
  };
}

// ===== Provider mock (chỉ phát triển): người dùng bấm "thành công/thất bại" trên trang giả lập; chữ ký chống đoán paymentId =====
export async function confirmMock(user, { paymentId, sig, outcome }) {
  if (!mockEnabled()) throw new AppError(404, "not_found");
  if (!paymentId || sig !== mockSig(String(paymentId))) throw new AppError(403, "forbidden");
  const p = await db.one("SELECT * FROM payments WHERE id = $1 AND provider = 'mock'", [paymentId]);
  if (!p || p.user_id !== user.id) throw new AppError(404, "not_found");
  if (outcome === "success") await settleSuccess(p.id, { provider: "mock", eventKey: `mock:${p.id}:success`, amount: p.amount, payload: { outcome } });
  else await settleFailure(p.id, { provider: "mock", eventKey: `mock:${p.id}:fail`, payload: { outcome } });
  const now = await db.one("SELECT status, order_id FROM payments WHERE id = $1", [p.id]);
  return { status: now.status, orderId: now.order_id };
}
