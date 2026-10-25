import { createContext, useContext, useEffect, useState } from "react";
import { api, getBoot, loadLS, refreshKeys } from "../utils/storage";
import { uid } from "../utils/helpers";

// Tài khoản do MÁY CHỦ quản lý: mật khẩu được băm, phiên đăng nhập là cookie HttpOnly.
const AuthContext = createContext(null);
const run = async (fn) => {
  try { return { ok: true, data: await fn() }; } catch (e) { return { ok: false, error: e.code || "server_error" }; }
};

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(() => getBoot().me?.user || null);
  const [users, setUsers] = useState(() => loadLS("zenith_users", []));

  useEffect(() => {
    const onSync = (e) => { if (e.detail.keys.includes("zenith_users")) setUsers(loadLS("zenith_users", [])); };
    const onMe = (e) => { if (e.detail?.user) setCurrentUser(e.detail.user); };
    window.addEventListener("zenith-sync", onSync);
    window.addEventListener("zenith-me", onMe);
    return () => { window.removeEventListener("zenith-sync", onSync); window.removeEventListener("zenith-me", onMe); };
  }, []);

  const apply = (data) => {
    setCurrentUser(data.user);
    window.dispatchEvent(new CustomEvent("zenith-me", { detail: data }));
  };
  // Đăng nhập / đăng ký / đăng xuất: trang sẽ tải lại để nạp dữ liệu theo đúng người dùng
  const login = (email, password) => run(() => api("/auth/login", { method: "POST", body: { email, password } }));
  const register = (name, email, password) => run(() => api("/auth/register", { method: "POST", body: { name, email, password } }));
  const logout = async () => {
    await run(() => api("/auth/logout", { method: "POST", body: {} }));
    window.location.assign("/");
  };
  const updateProfile = async (patch) => {
    const r = await run(() => api("/me", { method: "PATCH", body: patch }));
    if (r.ok) apply(r.data);
    return r;
  };
  const saveAddresses = (addresses) => updateProfile({ addresses });
  const addAddress = (addr) => {
    const list = currentUser.addresses || [];
    const next = { ...addr, id: uid("addr") };
    let out = [...list, next];
    if (next.isDefault || list.length === 0) out = out.map((a) => ({ ...a, isDefault: a.id === next.id }));
    return saveAddresses(out);
  };
  const removeAddress = (id) => saveAddresses((currentUser.addresses || []).filter((a) => a.id !== id));
  const setDefaultAddress = (id) => saveAddresses((currentUser.addresses || []).map((a) => ({ ...a, isDefault: a.id === id })));
  const changePassword = (current, next) => run(() => api("/me/password", { method: "POST", body: { current, next } }));
  const deleteAccount = async (password) => {
    const r = await run(() => api("/me", { method: "DELETE", body: { password } }));
    if (r.ok) window.location.assign("/");
    return r;
  };
  const requestAuthor = async (profile) => {
    const r = await run(() => api("/me/author-request", { method: "POST", body: profile }));
    if (r.ok) { apply(r.data); refreshKeys(["zenith_mails"]).catch(() => {}); }
    return r;
  };
  const setAuthorStatus = async (userId, status) => {
    const r = await run(() => api(`/admin/users/${encodeURIComponent(userId)}/author-status`, { method: "POST", body: { status } }));
    if (r.ok) await refreshKeys(["zenith_users", "zenith_mails"]).catch(() => {});
    return r;
  };

  return (
    <AuthContext.Provider
      value={{
        users, currentUser, login, register, logout, updateProfile, changePassword, deleteAccount,
        addAddress, removeAddress, setDefaultAddress, requestAuthor, setAuthorStatus,
        isAdmin: currentUser?.role === "admin", isAuthor: currentUser?.authorStatus === "approved",
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
export function useAuth() { return useContext(AuthContext); }
