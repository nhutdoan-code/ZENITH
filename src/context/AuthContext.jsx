import { createContext, useContext, useEffect, useState } from "react";
import { loadLS, saveLS, uid } from "../utils/helpers";
import { clearKeys } from "../utils/storage";

const AuthContext = createContext(null);

const SEED_USERS = [
  {
    id: "admin_seed",
    name: "Zenith Admin",
    email: "admin@zenith.com",
    password: "admin123",
    role: "admin",
    avatar: "",
    addresses: [],
    createdAt: "2024-01-01T00:00:00.000Z",
  },
  {
    id: "author_seed",
    name: "Lạc Nhật",
    email: "author@zenith.com",
    password: "author123",
    role: "customer",
    avatar: "",
    addresses: [],
    authorStatus: "approved",
    penName: "Lạc Nhật",
    createdAt: "2024-01-03T00:00:00.000Z",
  },
  {
    id: "customer_seed",
    name: "Nguyễn Văn A",
    email: "customer@zenith.com",
    password: "customer123",
    role: "customer",
    avatar: "",
    addresses: [
      {
        id: "addr_seed_1",
        label: "Nhà riêng",
        name: "Nguyễn Văn A",
        phone: "0901234567",
        address: "12 Nguyễn Huệ",
        city: "TP. Hồ Chí Minh",
        isDefault: true,
      },
    ],
    createdAt: "2024-01-02T00:00:00.000Z",
  },
];

function ensureShape(u) {
  // đảm bảo tài khoản cũ (tạo trước khi có avatar/addresses/thông tin mở rộng) vẫn hoạt động bình thường
  return { avatar: "", addresses: [], phone: "", dob: "", gender: "", bio: "", showEmail: false, authorStatus: "none", penName: "", authorProfile: null, ...u };
}

// Luôn đảm bảo 2 tài khoản demo (admin/customer) tồn tại, kể cả khi localStorage
// đang giữ dữ liệu cũ từ phiên bản trước không có 2 tài khoản này hoặc bị thiếu field.
// Đây là bản vá lỗi "không đăng nhập được vào admin" do dữ liệu tồn đọng qua các đợt cập nhật.
function mergeWithSeed(storedUsers) {
  const byEmail = new Map(
    (storedUsers || []).map((u) => [u.email.trim().toLowerCase(), ensureShape(u)])
  );
  SEED_USERS.forEach((seed) => {
    const key = seed.email.toLowerCase();
    const existing = byEmail.get(key);
    // giữ lại thông tin người dùng đã chỉnh sửa (avatar, địa chỉ...) nếu có,
    // nhưng đảm bảo password/role của tài khoản demo không bao giờ bị lệch
    byEmail.set(key, existing ? { ...existing, password: seed.password, role: seed.role } : seed);
  });
  return Array.from(byEmail.values());
}

export async function resetDemoData() {
  await clearKeys(["zenith_users", "zenith_current_user", "zenith_cart", "zenith_wishlist", "zenith_orders", "zenith_vouchers", "zenith_flash_sale", "zenith_reviews", "zenith_stories", "zenith_story_chapters", "zenith_story_likes", "zenith_story_comments", "zenith_story_follows", "zenith_points_ledger", "zenith_points_profiles", "zenith_mails", "zenith_story_hot", "zenith_story_reads", "zenith_story_unlocks", "zenith_audiobooks", "zenith_audio_likes", "zenith_audio_comments"]);
  window.location.reload();
}

export function AuthProvider({ children }) {
  const [users, setUsers] = useState(() =>
    mergeWithSeed(loadLS("zenith_users", SEED_USERS))
  );
  const [currentUser, setCurrentUser] = useState(() => {
    const u = loadLS("zenith_current_user", null);
    return u ? ensureShape(u) : null;
  });

  useEffect(() => saveLS("zenith_users", users), [users]);
  useEffect(() => saveLS("zenith_current_user", currentUser), [currentUser]);

  const login = (email, password) => {
    const found = users.find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase() && u.password === password
    );
    if (!found) return { ok: false, error: "login_error" };
    const { password: _pw, ...safe } = found;
    setCurrentUser(safe);
    return { ok: true, user: safe };
  };

  const register = (name, email, password) => {
    const exists = users.some((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (exists) return { ok: false, error: "register_error" };
    const newUser = {
      id: uid("user"),
      name: name.trim(),
      email: email.trim(),
      password,
      role: "customer",
      avatar: "",
      addresses: [],
      phone: "",
      dob: "",
      gender: "",
      bio: "",
      createdAt: new Date().toISOString(),
    };
    setUsers((prev) => [...prev, newUser]);
    const { password: _pw, ...safe } = newUser;
    setCurrentUser(safe);
    return { ok: true, user: safe };
  };

  const logout = () => setCurrentUser(null);

  // Xoá tài khoản vĩnh viễn (chỉ xoá khỏi dữ liệu trình duyệt hiện tại)
  const deleteAccount = () => {
    setUsers((prev) => prev.filter((u) => u.id !== currentUser.id));
    setCurrentUser(null);
  };

  // Cập nhật hồ sơ (tên, avatar base64, sđt, ngày sinh, giới tính, tiểu sử...)
  const updateProfile = (patch) => {
    setUsers((prev) =>
      prev.map((u) => (u.id === currentUser.id ? { ...u, ...patch } : u))
    );
    setCurrentUser((prev) => ({ ...prev, ...patch }));
  };

  // Đổi mật khẩu — cần xác thực mật khẩu hiện tại (currentUser không giữ password nên tra trong `users`)
  const changePassword = (currentPassword, newPassword) => {
    const stored = users.find((u) => u.id === currentUser.id);
    if (!stored || stored.password !== currentPassword) {
      return { ok: false, error: "wrong_current_password" };
    }
    setUsers((prev) =>
      prev.map((u) => (u.id === currentUser.id ? { ...u, password: newPassword } : u))
    );
    return { ok: true };
  };

  // ----- Sổ địa chỉ -----
  const addAddress = (addr) => {
    const newAddr = { ...addr, id: uid("addr") };
    setCurrentUser((prev) => {
      let addresses = [...(prev.addresses || [])];
      if (newAddr.isDefault) addresses = addresses.map((a) => ({ ...a, isDefault: false }));
      if (addresses.length === 0) newAddr.isDefault = true;
      const updated = { ...prev, addresses: [...addresses, newAddr] };
      setUsers((users) => users.map((u) => (u.id === prev.id ? updated : u)));
      return updated;
    });
  };

  const removeAddress = (addrId) => {
    setCurrentUser((prev) => {
      const updated = { ...prev, addresses: prev.addresses.filter((a) => a.id !== addrId) };
      setUsers((users) => users.map((u) => (u.id === prev.id ? updated : u)));
      return updated;
    });
  };

  const setDefaultAddress = (addrId) => {
    setCurrentUser((prev) => {
      const addresses = prev.addresses.map((a) => ({ ...a, isDefault: a.id === addrId }));
      const updated = { ...prev, addresses };
      setUsers((users) => users.map((u) => (u.id === prev.id ? updated : u)));
      return updated;
    });
  };

  // ----- Quyền tác giả: người dùng gửi yêu cầu (kèm đồng ý thỏa thuận), admin duyệt -----
  // profile: { fullName, dob, phone, contactEmail, penName, lang }
  const requestAuthor = (profile) => {
    const patch = {
      authorStatus: "pending",
      penName: profile.penName.trim(),
      authorProfile: { ...profile, contractVersion: "0.1" },
      authorAgreedAt: new Date().toISOString(),
    };
    setUsers((prev) => prev.map((u) => (u.id === currentUser.id ? { ...u, ...patch } : u)));
    setCurrentUser((prev) => ({ ...prev, ...patch }));
  };

  const setAuthorStatus = (userId, status) =>
    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, authorStatus: status } : u)));

  // currentUser công khai luôn được đồng bộ từ danh sách users (để thấy ngay khi admin duyệt)
  const me = (() => {
    if (!currentUser) return null;
    const live = users.find((u) => u.id === currentUser.id);
    if (!live) return currentUser;
    const { password: _pw, ...safe } = live;
    return safe;
  })();

  const isAdmin = currentUser?.role === "admin";
  const isAuthor = me?.authorStatus === "approved";

  return (
    <AuthContext.Provider
      value={{
        users,
        currentUser: me,
        requestAuthor,
        setAuthorStatus,
        isAuthor,
        login,
        register,
        logout,
        deleteAccount,
        isAdmin,
        updateProfile,
        changePassword,
        addAddress,
        removeAddress,
        setDefaultAddress,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
