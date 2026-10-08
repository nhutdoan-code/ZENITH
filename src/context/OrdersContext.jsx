import { createContext, useContext, useEffect, useState } from "react";
import { loadLS, saveLS, uid } from "../utils/helpers";

const OrdersContext = createContext(null);

export function OrdersProvider({ children }) {
  const [orders, setOrders] = useState(() => loadLS("zenith_orders", []));

  useEffect(() => saveLS("zenith_orders", orders), [orders]);

  const placeOrder = ({
    userId,
    customer,
    items,
    subtotal,
    shippingFee,
    paymentMethod,
    discount = 0,
    voucherCode = null,
  }) => {
    const order = {
      id: uid("order").toUpperCase(),
      userId,
      customer,
      items,
      subtotal,
      shippingFee,
      discount,
      voucherCode,
      total: Math.max(0, subtotal + shippingFee - discount),
      paymentMethod,
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    setOrders((prev) => [order, ...prev]);
    return order;
  };

  const updateStatus = (id, status) =>
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)));

  const ordersForUser = (userId) => orders.filter((o) => o.userId === userId);

  return (
    <OrdersContext.Provider value={{ orders, placeOrder, updateStatus, ordersForUser }}>
      {children}
    </OrdersContext.Provider>
  );
}

export function useOrders() {
  return useContext(OrdersContext);
}
