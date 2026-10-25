import { createContext, useContext, useEffect, useState } from "react";
import { api, loadLS, saveLS } from "../utils/storage";
import { uid } from "../utils/helpers";

// Danh sách mã chỉ gửi cho quản trị viên; khách hàng kiểm tra mã qua máy chủ.
const VouchersContext = createContext(null);

export function VouchersProvider({ children }) {
  const [vouchers, setVouchers] = useState(() => loadLS("zenith_vouchers", []));
  useEffect(() => saveLS("zenith_vouchers", vouchers), [vouchers]);
  useEffect(() => {
    const onSync = (e) => { if (e.detail.keys.includes("zenith_vouchers")) setVouchers(loadLS("zenith_vouchers", [])); };
    window.addEventListener("zenith-sync", onSync);
    return () => window.removeEventListener("zenith-sync", onSync);
  }, []);

  const addVoucher = (v) => setVouchers((prev) => [{ ...v, id: uid("voucher"), usedCount: 0, code: v.code.toUpperCase().trim() }, ...prev]);
  const updateVoucher = (id, patch) => setVouchers((prev) => prev.map((v) => (v.id === id ? { ...v, ...patch } : v)));
  const deleteVoucher = (id) => setVouchers((prev) => prev.filter((v) => v.id !== id));
  // → { ok, discount, type, code } hoặc { ok:false, error, minOrder? }
  const validateVoucher = async (code, subtotal) => {
    try { return await api("/vouchers/validate", { method: "POST", body: { code, subtotal } }); }
    catch (e) { return { ok: false, error: e.code === "login_required" ? "login_required" : "voucher_not_found" }; }
  };
  return <VouchersContext.Provider value={{ vouchers, addVoucher, updateVoucher, deleteVoucher, validateVoucher }}>{children}</VouchersContext.Provider>;
}
export function useVouchers() { return useContext(VouchersContext); }
