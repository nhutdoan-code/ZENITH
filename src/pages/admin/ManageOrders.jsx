import { useState } from "react";
import { useOrders } from "../../context/OrdersContext";
import { useLang } from "../../context/LangContext";
import Pagination from "../../components/Pagination";
import { formatVND } from "../../utils/helpers";

const PAGE_SIZE = 8;
const STATUSES = ["pending", "processing", "shipped", "delivered", "cancelled"];

export default function ManageOrders() {
  const { orders, updateStatus } = useOrders();
  const { t, lang } = useLang();
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(orders.length / PAGE_SIZE));
  const pageItems = orders.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div>
      <h1>{t("admin_orders")}</h1>

      {pageItems.length === 0 ? (
        <p className="empty-note">{t("admin_no_orders")}</p>
      ) : (
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("order_id")}</th>
              <th>{t("admin_customer")}</th>
              <th>{t("total")}</th>
              <th>{t("order_placed_on")}</th>
              <th>{t("order_status")}</th>
            </tr>
          </thead>
          <tbody>
            {pageItems.map((o) => (
              <tr key={o.id}>
                <td>#{o.id}</td>
                <td>
                  <div>{o.customer.name}</div>
                  <div className="admin-book-author">{o.customer.phone}</div>
                </td>
                <td>{formatVND(o.total)}</td>
                <td>{new Date(o.createdAt).toLocaleDateString(lang === "vi" ? "vi-VN" : "en-US")}</td>
                <td>
                  <select
                    value={o.status}
                    onChange={(e) => updateStatus(o.id, e.target.value)}
                    className={`status-select status-${o.status}`}
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {t(`status_${s}`)}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <Pagination page={page} totalPages={totalPages} onChange={setPage} />
    </div>
  );
}
