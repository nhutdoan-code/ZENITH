import { createContext, useContext, useEffect, useState } from "react";
import { api, loadLS, refreshKeys, saveLS } from "../utils/storage";

// Đơn hàng & thanh toán do máy chủ quản lý: giá, tồn kho, voucher, trạng thái thanh toán đều tính/xác nhận ở server.
const OrdersContext = createContext(null);
const ok = (data = {}) => ({ ok: true, ...data });
const fail = (e) => ({ ok: false, error: e.code || "server_error" });

export function OrdersProvider({ children }) {
  const [orders, setOrders] = useState(() => loadLS("zenith_orders", []));
  useEffect(() => saveLS("zenith_orders", orders), [orders]);
  useEffect(() => {
    const onSync = (e) => { if (e.detail.keys.includes("zenith_orders")) setOrders(loadLS("zenith_orders", [])); };
    window.addEventListener("zenith-sync", onSync);
    return () => window.removeEventListener("zenith-sync", onSync);
  }, []);

  const refresh = async (extra = []) => {
    await refreshKeys(["zenith_orders", "zenith_books", "zenith_flash_sale", "zenith_vouchers", ...extra]).catch(() => {});
    window.dispatchEvent(new CustomEvent("zenith-awards", { detail: [] })); // làm mới số dư Znit
  };
  const call = async (path, body) => {
    try { const data = await api(path, { method: "POST", body: body || {} }); await refresh(); return ok(data); } catch (e) { return fail(e); }
  };

  // payload: { items:[{id,qty}], customer, paymentMethod, voucherCode, idempotencyKey }
  // → { ok, order, bonus, redirectUrl?, instructions?, replay } | { ok:false, error }
  const createOrder = (payload) => call("/orders", payload);
  const cancelOrder = (id) => call(`/orders/${encodeURIComponent(id)}/cancel`);
  const retryPayment = (paymentId) => call(`/payments/${encodeURIComponent(paymentId)}/retry`);
  // Admin
  const updateStatus = (id, status) => call(`/admin/orders/${encodeURIComponent(id)}/status`, { status });
  const markPaid = (paymentId) => call(`/admin/payments/${encodeURIComponent(paymentId)}/mark-paid`);
  const refundPayment = (paymentId, amount, reason) => call(`/admin/payments/${encodeURIComponent(paymentId)}/refund`, { amount, reason });

  const ordersForUser = (userId) => orders.filter((o) => o.userId === userId);
  return (
    <OrdersContext.Provider value={{ orders, createOrder, cancelOrder, retryPayment, updateStatus, markPaid, refundPayment, ordersForUser }}>
      {children}
    </OrdersContext.Provider>
  );
}
export function useOrders() { return useContext(OrdersContext); }
