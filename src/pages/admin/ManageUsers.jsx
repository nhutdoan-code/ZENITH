import { useAuth } from "../../context/AuthContext";
import { useOrders } from "../../context/OrdersContext";
import { useLang } from "../../context/LangContext";

export default function ManageUsers() {
  const { users } = useAuth();
  const { ordersForUser } = useOrders();
  const { t, lang } = useLang();

  return (
    <div>
      <h1>{t("admin_users")}</h1>
      <table className="admin-table">
        <thead>
          <tr>
            <th>{t("full_name")}</th>
            <th>{t("email")}</th>
            <th>{t("admin_role")}</th>
            <th>{t("admin_joined")}</th>
            <th>{t("admin_total_orders")}</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td>{u.name}</td>
              <td>{u.email}</td>
              <td>
                <span className={`role-badge role-${u.role}`}>{u.role}</span>
              </td>
              <td>{new Date(u.createdAt).toLocaleDateString(lang === "vi" ? "vi-VN" : "en-US")}</td>
              <td>{ordersForUser(u.id).length}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
