import { createContext, useContext, useEffect, useState } from "react";
import { api, loadLS, refreshKeys, saveLS } from "../utils/storage";

// Đơn hàng do máy chủ tạo (giá, tồn kho, mã giảm giá, Znit thưởng được tính ở server).
const OrdersContext = createContext(null);

export function OrdersProvider({ children }) {
  const [orders, setOrders] = useState(() => loadLS("zenith_orders", []));
  useEffect(() => saveLS("zenith_orders", orders), [orders]);
  useEffect(() => {
    const onSync = (e) => { if (e.detail.keys.includes("zenith_orders")) setOrders(loadLS("zenith_orders", [])); };
    window.addEventListener("zenith-sync", onSync);
    return () => window.removeEventListener("zenith-sync", onSync);
  }, []);

  // payload: { items:[{id,qty}], customer, paymentMethod, voucherCode } → { ok, order, bonus } | { ok:false, error }
  const createOrder = async (payload) => {
    try {
      const data = await api("/orders", { method: "POST", body: payload });
      await refreshKeys(["zenith_orders", "zenith_books", "zenith_flash_sale", "zenith_vouchers"]).catch(() => {});
      window.dispatchEvent(new CustomEvent("zenith-awards", { detail: [] }));
      return { ok: true, ...data };
    } catch (e) { return { ok: false, error: e.code }; }
  };
  const updateStatus = (id, status) => setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)));
  const ordersForUser = (userId) => orders.filter((o) => o.userId === userId);
  return <OrdersContext.Provider value={{ orders, createOrder, updateStatus, ordersForUser }}>{children}</OrdersContext.Provider>;
}
export function useOrders() { return useContext(OrdersContext); }
