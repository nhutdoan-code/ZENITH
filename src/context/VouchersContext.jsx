import { createContext, useContext, useEffect, useState } from "react";
import { loadLS, saveLS, uid } from "../utils/helpers";

const VouchersContext = createContext(null);

const SEED_VOUCHERS = [
  {
    id: "v_welcome10",
    code: "WELCOME10",
    type: "percent", // percent | fixed | freeship
    value: 10,
    minOrder: 150000,
    maxUses: 100,
    usedCount: 12,
    expiresAt: "2026-12-31",
    active: true,
  },
  {
    id: "v_sach50k",
    code: "SACH50K",
    type: "fixed",
    value: 50000,
    minOrder: 300000,
    maxUses: 50,
    usedCount: 8,
    expiresAt: "2026-12-31",
    active: true,
  },
  {
    id: "v_freeship",
    code: "FREESHIP",
    type: "freeship",
    value: 0,
    minOrder: 0,
    maxUses: 200,
    usedCount: 45,
    expiresAt: "2026-12-31",
    active: true,
  },
];

export function VouchersProvider({ children }) {
  const [vouchers, setVouchers] = useState(() => loadLS("zenith_vouchers", SEED_VOUCHERS));

  useEffect(() => saveLS("zenith_vouchers", vouchers), [vouchers]);

  const addVoucher = (v) => {
    const newV = { ...v, id: uid("voucher"), usedCount: 0, code: v.code.toUpperCase().trim() };
    setVouchers((prev) => [newV, ...prev]);
  };

  const updateVoucher = (id, patch) =>
    setVouchers((prev) => prev.map((v) => (v.id === id ? { ...v, ...patch } : v)));

  const deleteVoucher = (id) => setVouchers((prev) => prev.filter((v) => v.id !== id));

  const incrementUse = (code) =>
    setVouchers((prev) =>
      prev.map((v) => (v.code === code.toUpperCase() ? { ...v, usedCount: v.usedCount + 1 } : v))
    );

  // Kiểm tra và tính toán mức giảm cho 1 mã, trả về {ok, error?, discount, voucher}
  const validateVoucher = (code, subtotal) => {
    const v = vouchers.find((v) => v.code === code.toUpperCase().trim());
    if (!v) return { ok: false, error: "voucher_not_found" };
    if (!v.active) return { ok: false, error: "voucher_inactive" };
    if (v.expiresAt && new Date(v.expiresAt) < new Date()) return { ok: false, error: "voucher_expired" };
    if (v.usedCount >= v.maxUses) return { ok: false, error: "voucher_maxed" };
    if (subtotal < v.minOrder) return { ok: false, error: "voucher_min_order", minOrder: v.minOrder };

    let discount = 0;
    if (v.type === "percent") discount = Math.round((subtotal * v.value) / 100);
    if (v.type === "fixed") discount = Math.min(v.value, subtotal);
    // freeship xử lý riêng ở checkout (miễn phí ship, discount tiền = 0 ở đây)

    return { ok: true, discount, voucher: v };
  };

  return (
    <VouchersContext.Provider
      value={{ vouchers, addVoucher, updateVoucher, deleteVoucher, incrementUse, validateVoucher }}
    >
      {children}
    </VouchersContext.Provider>
  );
}

export function useVouchers() {
  return useContext(VouchersContext);
}
