import crypto from "node:crypto";
import * as vnpay from "./vnpay.js";

// ===== Nhà cung cấp thanh toán =====
// Interface: initiate(payment, order, ctx) → { redirectUrl?, instructions? }. Thanh toán thật được xác nhận qua webhook/trang trả về
// (xem service.js) — KHÔNG BAO GIỜ tin trạng thái thanh toán do trình duyệt gửi lên.
export const METHOD_PROVIDER = { cod: "cod", bank: "bank_transfer", vnpay: "vnpay", mock: "mock" };
export const ONLINE_METHODS = new Set(["vnpay", "mock"]);
export const PAYMENT_TTL_MS = 30 * 60000; // thanh toán online quá hạn sau 30 phút

// Provider "mock" CHỈ dành cho phát triển/kiểm thử; không bao giờ bật khi NODE_ENV=production.
export const mockEnabled = () => process.env.PAYMENT_MOCK === "1" && process.env.NODE_ENV !== "production";
const mockSecret = process.env.MOCK_PAYMENT_SECRET || crypto.randomBytes(16).toString("hex");
export const mockSig = (paymentId) => crypto.createHmac("sha256", mockSecret).update(paymentId).digest("hex").slice(0, 32);

export function enabledMethods() {
  const m = ["cod", "bank"];
  if (vnpay.vnpayEnabled()) m.push("vnpay");
  if (mockEnabled()) m.push("mock");
  return m;
}
export const bankInstructions = () => (process.env.BANK_ACCOUNT_NO
  ? { bankName: process.env.BANK_NAME || "", accountNo: process.env.BANK_ACCOUNT_NO, accountName: process.env.BANK_ACCOUNT_NAME || "" }
  : null);

export function initiate(payment, order, ctx = {}) {
  switch (payment.provider) {
    case "vnpay": return { redirectUrl: vnpay.buildPayUrl(payment, ctx.ip) };
    case "mock": return { redirectUrl: `${vnpay.publicUrl()}/payment/mock?pid=${payment.id}&sig=${mockSig(payment.id)}` };
    case "bank_transfer": return { instructions: bankInstructions() };
    default: return {};
  }
}
