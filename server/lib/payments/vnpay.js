import crypto from "node:crypto";

// ===== Cổng VNPay (sandbox hoặc thật, theo VNPAY_* trong môi trường) =====
// Thuật toán ký theo tài liệu VNPay 2.1.0: sắp xếp khoá A→Z, mã hoá URL (khoảng trắng → "+"), HMAC-SHA512 bằng hash secret.
// LƯU Ý: chưa thử được với VNPay thật (cần tài khoản merchant); đã kiểm thử tính đúng đắn của ký/kiểm tra chữ ký bằng test.
export const vnpayEnabled = () => !!(process.env.VNPAY_TMN_CODE && process.env.VNPAY_HASH_SECRET);
export const publicUrl = () => (process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 3001}`).replace(/\/$/, "");
const endpoint = () => process.env.VNPAY_URL || "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";

function sortObject(obj) {
  const out = {};
  Object.keys(obj).sort().forEach((k) => { out[encodeURIComponent(k)] = encodeURIComponent(obj[k]).replace(/%20/g, "+"); });
  return out;
}
export const signData = (params) => Object.entries(sortObject(params)).map(([k, v]) => `${k}=${v}`).join("&");
export const sign = (data) => crypto.createHmac("sha512", process.env.VNPAY_HASH_SECRET).update(Buffer.from(data, "utf-8")).digest("hex");
const vnDate = (d = new Date()) => new Date(d.getTime() + 7 * 3600000).toISOString().replace(/[-:T]/g, "").slice(0, 14); // yyyyMMddHHmmss (GMT+7)

export function buildPayUrl(payment, ip) {
  const params = {
    vnp_Version: "2.1.0", vnp_Command: "pay", vnp_TmnCode: process.env.VNPAY_TMN_CODE,
    vnp_Amount: payment.amount * 100, vnp_CreateDate: vnDate(), vnp_CurrCode: "VND", vnp_IpAddr: ip || "127.0.0.1",
    vnp_Locale: "vn", vnp_OrderInfo: `Thanh toan don hang ${payment.transaction_id}`, vnp_OrderType: "other",
    vnp_ReturnUrl: `${publicUrl()}/payment/result`, vnp_TxnRef: payment.transaction_id,
  };
  const data = signData(params);
  return `${endpoint()}?${data}&vnp_SecureHash=${sign(data)}`;
}

export function verifySignature(query) {
  const { vnp_SecureHash, vnp_SecureHashType, ...rest } = query; // eslint-disable-line no-unused-vars
  if (!vnp_SecureHash) return false;
  const expected = Buffer.from(sign(signData(rest)));
  const actual = Buffer.from(String(vnp_SecureHash).toLowerCase());
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}
export const isSuccess = (q) => q.vnp_ResponseCode === "00" && q.vnp_TransactionStatus === "00";
