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
          <NavLink to="/admin/vouchers">{t("admin_vouchers")}</NavLink>
          <NavLink to="/admin/flash-sale">{t("admin_flash_sale")}</NavLink>
          <NavLink to="/admin/moderation">{t("mod_title")}</NavLink>
          <NavLink to="/admin/audio">{t("admin_audio")}</NavLink>
        </nav>
      </aside>
      <div className="admin-content">
        <Outlet />
      </div>
    </div>
  );
}
