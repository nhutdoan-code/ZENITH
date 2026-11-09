import { useMemo } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { useBooks } from "../../context/BooksContext";
import { useOrders } from "../../context/OrdersContext";
import { useAuth } from "../../context/AuthContext";
import { useLang } from "../../context/LangContext";
import { formatVND } from "../../utils/helpers";

// Doanh thu chỉ tính đơn đã THU TIỀN (COD: khi giao thành công), trừ phần đã hoàn
const isRevenue = (o) => !!o.payment && ["PAID", "PARTIALLY_REFUNDED"].includes(o.payment.status);
const netRevenue = (o) => o.total - (o.payment?.refundedAmount || 0);
const STATUS_COLORS = {
  pending: "#d97706",
  processing: "#3b82f6",
  confirmed: "#38bdf8",
  shipping: "#8b5cf6",
  delivered: "#3ba55d",
  cancelled: "#e5484d",
};

export default function Dashboard() {
  const { books } = useBooks();
  const { orders } = useOrders();
  const { users } = useAuth();
  const { t, lang } = useLang();

  const totalStock = books.reduce((s, b) => s + b.stock, 0);
  const revenue = orders
    .filter(isRevenue)
    .reduce((s, o) => s + netRevenue(o), 0);
  const lowStock = books.filter((b) => b.stock > 0 && b.stock <= 15).sort((a, b) => a.stock - b.stock);

  // ----- Dữ liệu doanh thu 14 ngày gần nhất -----
  const revenueByDay = useMemo(() => {
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      days.push(d);
    }
    return days.map((d) => {
      const dayTotal = orders
        .filter((o) => {
          const od = new Date(o.createdAt);
          return (
            isRevenue(o) &&
            od.getFullYear() === d.getFullYear() &&
            od.getMonth() === d.getMonth() &&
            od.getDate() === d.getDate()
          );
        })
        .reduce((s, o) => s + netRevenue(o), 0);
      return {
        label: d.toLocaleDateString(lang === "vi" ? "vi-VN" : "en-US", { day: "2-digit", month: "2-digit" }),
        revenue: dayTotal,
      };
    });
  }, [orders, lang]);

  // ----- Phân bổ trạng thái đơn hàng -----
  const statusData = useMemo(() => {
    const counts = {};
    orders.forEach((o) => {
      counts[o.status] = (counts[o.status] || 0) + 1;
    });
    return Object.entries(counts).map(([status, count]) => ({
      name: t(`status_${status}`),
      value: count,
      status,
    }));
  }, [orders, t]);

  // ----- Top 5 sách bán chạy -----
  const topBooks = useMemo(() => {
    const qtyMap = {};
    orders.forEach((o) => {
      if (o.status === "cancelled") return;
      o.items.forEach((i) => {
        qtyMap[i.id] = (qtyMap[i.id] || 0) + i.qty;
      });
    });
    return Object.entries(qtyMap)
      .map(([id, qty]) => {
        const book = books.find((b) => String(b.id) === String(id));
        return { name: book ? book.title : id, qty };
      })
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);
  }, [orders, books]);

  const hasOrders = orders.length > 0;

  return (
    <div>
      <h1>{t("admin_dashboard")}</h1>

      <div className="stat-grid">
        <StatCard label={t("admin_total_books")} value={books.length} />
        <StatCard label={t("admin_total_stock")} value={totalStock} />
        <StatCard label={t("admin_total_orders")} value={orders.length} />
        <StatCard label={t("admin_revenue")} value={formatVND(revenue)} />
        <StatCard label={t("admin_users")} value={users.length} />
      </div>

      {!hasOrders ? (
        <p className="empty-note">{t("admin_no_orders")}</p>
      ) : (
        <div className="chart-grid">
          <div className="chart-card chart-card-wide">
            <h3>{t("chart_revenue_14d")}</h3>
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={revenueByDay} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="label" stroke="var(--text-faint)" fontSize={11} />
                <YAxis
                  stroke="var(--text-faint)"
                  fontSize={11}
                  tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)}
                />
                <Tooltip
                  formatter={(v) => formatVND(v)}
                  contentStyle={{
                    background: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    fontSize: 12.5,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  stroke="#d97706"
                  strokeWidth={2.5}
                  dot={false}
                  name={t("admin_revenue")}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="chart-card">
            <h3>{t("chart_order_status")}</h3>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={statusData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={75}
                  paddingAngle={2}
                >
                  {statusData.map((entry) => (
                    <Cell key={entry.status} fill={STATUS_COLORS[entry.status] || "#999"} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    fontSize: 12.5,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11.5 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="chart-card chart-card-wide">
            <h3>{t("chart_top_books")}</h3>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart
                data={topBooks}
                layout="vertical"
                margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                <XAxis type="number" stroke="var(--text-faint)" fontSize={11} allowDecimals={false} />
                <YAxis
                  type="category"
                  dataKey="name"
                  stroke="var(--text-faint)"
                  fontSize={11}
                  width={160}
                  tickFormatter={(v) => (v.length > 22 ? v.slice(0, 22) + "…" : v)}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    fontSize: 12.5,
                  }}
                />
                <Bar dataKey="qty" fill="#d97706" radius={[0, 6, 6, 0]} name={t("admin_total_stock")} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <section className="section">
        <div className="section-head">
          <h2>{t("admin_low_stock")}</h2>
        </div>
        {lowStock.length === 0 ? (
          <p className="empty-note">—</p>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t("admin_title_field")}</th>
                <th>{t("admin_stock_field")}</th>
                <th>{t("admin_category_field")}</th>
              </tr>
            </thead>
            <tbody>
              {lowStock.map((b) => (
                <tr key={b.id}>
                  <td>{b.title}</td>
                  <td>
                    <span className="badge-warning">{b.stock}</span>
                  </td>
                  <td>{b.category}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function StatCard({ label, value }) {
  return (
    <div className="stat-card">
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}
