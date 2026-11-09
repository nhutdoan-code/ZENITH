import crypto from "node:crypto";
import { db, tx, touchMany } from "./db.js";
import { AppError, businessRule, conflict } from "./errors.js";
import { evaluateVoucher } from "./vouchers.js";
import { createPayment, purchaseBonus } from "./payments/service.js";
import { enabledMethods, initiate } from "./payments/providers.js";
import * as R from "./repos.js";
import { isoNow, uid } from "./util.js";

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const SHIPPING_FEE = 25000;
const KEY_RE = /^[A-Za-z0-9_-]{8,100}$/;

function parseItems(items) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) throw businessRule("cart_empty");
  const qtyById = new Map();
  for (const it of items) {
    const qty = Math.floor(Number(it?.qty));
    if (!(qty >= 1 && qty <= 99) || it.id == null) throw businessRule("invalid_input");
    qtyById.set(String(it.id), (qtyById.get(String(it.id)) || 0) + qty);
  }
  return qtyById;
}

// Dựng các dòng hàng từ dữ liệu máy chủ (giá, flash sale) — client KHÔNG được quyết định giá.
// reserve=true: khoá hàng, kiểm tra và trừ tồn kho/lượt flash sale nguyên tử; false: chỉ xem trước giá.
async function buildLines(qtyById, { reserve }) {
  const flash = await db.one("SELECT 1 FROM flash_sales WHERE id = 'current' AND active AND ends_at > now()");
  const lock = reserve ? "FOR UPDATE" : "";
  const lines = [];
  for (const id of [...qtyById.keys()].sort()) { // khoá theo thứ tự cố định → không deadlock
    const qty = qtyById.get(id);
    const book = await db.one(`SELECT * FROM books WHERE id = $1 ${lock}`, [id]);
    if (!book) throw businessRule("book_not_found");
    if (reserve && book.stock < qty) throw conflict("out_of_stock", { title: book.title });
    let price = book.price;
    let isFlash = false;
    if (flash) {
      const fi = await db.one(`SELECT * FROM flash_sale_items WHERE flash_sale_id = 'current' AND book_id = $1 ${lock}`, [id]);
      if (fi && fi.sold_count + qty <= fi.stock_limit) {
        price = fi.sale_price;
        isFlash = true;
        if (reserve) await db.run("UPDATE flash_sale_items SET sold_count = sold_count + $2 WHERE flash_sale_id = 'current' AND book_id = $1", [id, qty]);
      }
    }
    if (reserve) await db.run("UPDATE books SET stock = stock - $2 WHERE id = $1", [id, qty]);
    lines.push({ id: R.fid(book.id), title: book.title, author: book.author, cover: book.cover, price, qty, category: book.category, flash: isFlash });
  }
  return lines;
}
const sum = (lines) => lines.reduce((s, l) => s + l.price * l.qty, 0);

// Xem trước voucher (không ghi gì): dùng cùng bộ quy tắc và cùng cách tính giá với lúc đặt hàng
export async function previewVoucher(user, { code, items, paymentMethod }) {
  const lines = await buildLines(parseItems(items), { reserve: false });
  const v = await evaluateVoucher({ code, userId: user.id, lines, subtotal: sum(lines), paymentMethod: paymentMethod || "cod" });
  return { ok: true, discount: v.discount, freeShipping: v.freeShipping, type: v.type, code: v.code };
}

async function buildResult(orderId, ctx, replay) {
  const order = await R.orders.get(orderId);
  const pay = await db.one("SELECT * FROM payments WHERE order_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1", [orderId]);
  const init = pay && pay.status === "PENDING" ? initiate(pay, order, ctx) : {};
  return { order, bonus: purchaseBonus(order), bonusPending: true, redirectUrl: init.redirectUrl || null, instructions: init.instructions || null, replay };
}

// Luồng: validate giỏ → khoá & kiểm kho → flash sale → voucher → server tính lại giá → tạo order → tạo payment → provider.
// Idempotency: cùng (user, idempotencyKey) → trả về đúng đơn đã tạo, không tạo thêm đơn/không trừ kho lần nữa.
export async function createOrder(user, body, ctx = {}) {
  const qtyById = parseItems(body.items);
  const cu = body.customer || {};
  const customer = { name: str(cu.name, 80), phone: str(cu.phone, 30), address: str(cu.address, 200), city: str(cu.city, 80) };
  if (!customer.name || !customer.phone || !customer.address || !customer.city) throw businessRule("invalid_input");
  const method = String(body.paymentMethod || "cod");
  if (!enabledMethods().includes(method)) throw businessRule("payment_method_unavailable");
  const key = body.idempotencyKey == null ? null : String(body.idempotencyKey);
  if (key !== null && !KEY_RE.test(key)) throw businessRule("invalid_input");

  if (key) {
    const existing = await R.orders.byIdempotencyKey(user.id, key);
    if (existing) return buildResult(existing.id, ctx, true);
  }
  try {
    const orderId = await tx(async () => {
      const lines = await buildLines(qtyById, { reserve: true });
      const subtotal = sum(lines);
      let discount = 0, shippingFee = SHIPPING_FEE, voucher = null;
      if (body.voucherCode) {
        voucher = await evaluateVoucher({ code: body.voucherCode, userId: user.id, lines, subtotal, paymentMethod: method });
        // tăng lượt dùng nguyên tử: chỉ thành công khi còn lượt (hai người dùng cùng lúc không vượt giới hạn)
        if (!(await db.run("UPDATE vouchers SET used_count = used_count + 1 WHERE id = $1 AND used_count < max_uses", [voucher.id]))) throw businessRule("voucher_maxed");
        discount = voucher.discount;
        if (voucher.freeShipping) shippingFee = 0;
      }
      const total = Math.max(0, subtotal + shippingFee - discount);
      const order = {
        id: `ORDER_${crypto.randomBytes(5).toString("hex").toUpperCase()}`, userId: user.id, customer, items: lines,
        subtotal, shippingFee, discount, voucherCode: voucher?.code || null, total, paymentMethod: method, status: "pending", createdAt: isoNow(),
      };
      await R.orders.insert(order, key);
      await createPayment(order, method);
      if (voucher) await db.run("INSERT INTO voucher_usages (id, voucher_id, user_id, order_id, discount_amount) VALUES ($1,$2,$3,$4,$5)", [uid("vu"), voucher.id, user.id, order.id, discount]);
      await touchMany(["zenith_books", "zenith_flash_sale", "zenith_vouchers"]);
      return order.id;
    });
    return buildResult(orderId, ctx, false);
  } catch (e) {
    // Hai yêu cầu cùng khoá chạy song song: yêu cầu đến sau thua ở ràng buộc UNIQUE → toàn bộ giao dịch của nó đã hoàn tác
    if (key && e.code === "23505" && String(e.constraint) === "orders_idempotency_key") {
      const existing = await R.orders.byIdempotencyKey(user.id, key);
      if (existing) return buildResult(existing.id, ctx, true);
    }
    throw e;
  }
}
