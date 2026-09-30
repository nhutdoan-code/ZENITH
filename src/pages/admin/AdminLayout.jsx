import { NavLink, Outlet } from "react-router-dom";
import { useLang } from "../../context/LangContext";

export default function AdminLayout() {
  const { t } = useLang();

  return (
    <div className="container admin-layout">
      <aside className="admin-sidebar">
        <h3>{t("admin_dashboard")}</h3>
        <nav>
          <NavLink to="/admin" end>
            {t("admin_dashboard")}
          </NavLink>
          <NavLink to="/admin/books">{t("admin_books")}</NavLink>
          <NavLink to="/admin/orders">{t("admin_orders")}</NavLink>
          <NavLink to="/admin/users">{t("admin_users")}</NavLink>
        </nav>
      </aside>
      <div className="admin-content">
        <Outlet />
      </div>
    </div>
  );
}
