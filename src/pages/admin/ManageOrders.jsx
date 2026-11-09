import { useState } from "react";
import { useOrders } from "../../context/OrdersContext";
import { useLang } from "../../context/LangContext";
import { useToast } from "../../context/ToastContext";
import Pagination from "../../components/Pagination";
import { formatVND } from "../../utils/helpers";

const PAGE_SIZE = 8;
// Vòng đời đơn hàng (khớp máy chủ): chỉ cho chuyển sang các trạng thái hợp lệ kế tiếp
const NEXT = { pending: ["confirmed", "cancelled"], confirmed: ["processing", "cancelled"], processing: ["shipping", "cancelled"], shipping: ["delivered"], delivered: [], cancelled: [] };
const MANUAL = ["cod", "bank"];

export default function ManageOrders() {
  const { orders, updateStatus, markPaid, refundPayment } = useOrders();
  const { t, te, lang } = useLang();
  const { showToast } = useToast();
  const [page, setPage] = useState(1);
  const [refund, setRefund] = useState(null); // { payment, amount, reason }

  const totalPages = Math.max(1, Math.ceil(orders.length / PAGE_SIZE));
  const pageItems = orders.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const report = async (promise) => { const r = await promise; showToast(r.ok ? "✓" : te(r.error)); };

  return (
    <div>
      <h1>{t("admin_orders")}</h1>
      {pageItems.length === 0 ? (
        <p className="empty-note">{t("admin_no_orders")}</p>
      ) : (
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("order_id")}</th><th>{t("admin_customer")}</th><th>{t("total")}</th><th>{t("order_placed_on")}</th>
              <th>{t("order_status")}</th><th>{t("admin_payment")}</th>
            </tr>
          </thead>
          <tbody>
            {pageItems.map((o) => (
              <tr key={o.id}>
                <td>#{o.id}</td>
                <td><div>{o.customer.name}</div><div className="admin-book-author">{o.customer.phone}</div></td>
                <td>{formatVND(o.total)}</td>
                <td>{new Date(o.createdAt).toLocaleDateString(lang === "vi" ? "vi-VN" : "en-US")}</td>
                <td>
                  <select value={o.status} onChange={(e) => report(updateStatus(o.id, e.target.value))} className={`status-select status-${o.status}`} disabled={NEXT[o.status].length === 0}>
                    {[o.status, ...NEXT[o.status]].map((s) => <option key={s} value={s}>{t(`status_${s}`)}</option>)}
                  </select>
                </td>
                <td>
                  {o.payment ? (
                    <>
                      <span className={`pay-badge pay-${o.payment.status}`}>{t(`pay_status_${o.payment.status}`)}</span>
                      <div className="admin-book-author">{o.payment.provider}{o.payment.refundedAmount > 0 && ` · −${formatVND(o.payment.refundedAmount)}`}</div>
                      <div className="admin-actions" style={{ marginTop: 4 }}>
                        {o.payment.status === "PENDING" && MANUAL.includes(o.payment.method) && o.status !== "cancelled" && (
                          <button className="btn btn-outline btn-sm" onClick={() => report(markPaid(o.payment.id))}>{t("pay_mark_paid")}</button>
                        )}
                        {["PAID", "PARTIALLY_REFUNDED"].includes(o.payment.status) && (
                          <button className="btn btn-ghost btn-sm" onClick={() => setRefund({ payment: o.payment, amount: o.payment.amount - o.payment.refundedAmount, reason: "" })}>{t("pay_refund")}</button>
                        )}
                      </div>
                    </>
                  ) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pagination page={page} totalPages={totalPages} onChange={setPage} />

      {refund && (
        <div className="modal-overlay" onClick={() => setRefund(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setRefund(null)}>×</button>
            <h2>{t("pay_refund")}</h2>
            <p className="text-muted-sm">{t("pay_refund_note")}</p>
            <div className="form-field">
              <label>{t("pay_refund_amount")} (max {formatVND(refund.payment.amount - refund.payment.refundedAmount)})</label>
              <input type="number" min={1} max={refund.payment.amount - refund.payment.refundedAmount} value={refund.amount} onChange={(e) => setRefund({ ...refund, amount: e.target.value })} />
            </div>
            <div className="form-field"><label>{t("pay_refund_reason")}</label><input value={refund.reason} onChange={(e) => setRefund({ ...refund, reason: e.target.value })} /></div>
            <div className="form-actions">
              <button className="btn btn-ghost" onClick={() => setRefund(null)}>{t("admin_cancel")}</button>
              <button className="btn btn-primary" onClick={async () => { await report(refundPayment(refund.payment.id, Number(refund.amount), refund.reason)); setRefund(null); }}>{t("pay_refund")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
