-- Phase 2: tách vòng đời Order / Payment, idempotency, nhật ký sự kiện thanh toán, quy tắc voucher mở rộng.

-- ===== Order: vòng đời mới (pending → confirmed → processing → shipping → delivered | cancelled) =====
ALTER TABLE orders DROP CONSTRAINT orders_status_check;
UPDATE orders SET status = 'shipping' WHERE status = 'shipped';
ALTER TABLE orders ADD CONSTRAINT orders_status_check CHECK (status IN ('pending', 'confirmed', 'processing', 'shipping', 'delivered', 'cancelled'));
ALTER TABLE orders ADD COLUMN idempotency_key text;
ALTER TABLE orders ADD COLUMN cancelled_at timestamptz;
CREATE UNIQUE INDEX orders_idempotency_key ON orders (user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
ALTER TABLE order_items ADD COLUMN flash boolean NOT NULL DEFAULT false;     -- dòng hàng mua theo giá flash sale (để hoàn lại khi huỷ)

-- ===== Payment =====
ALTER TABLE payments ADD COLUMN refunded_amount bigint NOT NULL DEFAULT 0 CHECK (refunded_amount >= 0);
ALTER TABLE payments ADD COLUMN expires_at timestamptz;
ALTER TABLE payments ADD CONSTRAINT payments_refund_le_amount CHECK (refunded_amount <= amount);
UPDATE payments SET provider = CASE WHEN method = 'bank' THEN 'bank_transfer' ELSE 'cod' END WHERE provider = 'manual';
-- Dữ liệu cũ: đơn đã giao coi như đã thanh toán; đơn đã huỷ → thanh toán huỷ
UPDATE payments p SET status = 'PAID', paid_at = o.created_at FROM orders o WHERE p.order_id = o.id AND o.status = 'delivered' AND p.status = 'PENDING';
UPDATE payments p SET status = 'CANCELLED' FROM orders o WHERE p.order_id = o.id AND o.status = 'cancelled' AND p.status = 'PENDING';

-- Nhật ký sự kiện thanh toán: (provider, event_key) duy nhất → webhook gửi lặp không xử lý hai lần
CREATE TABLE payment_events (
  id         text PRIMARY KEY,
  payment_id text NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  provider   text NOT NULL,
  event_key  text NOT NULL,
  type       text NOT NULL,
  payload    jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, event_key)
);
CREATE INDEX payment_events_payment_idx ON payment_events (payment_id);
CREATE INDEX payments_pending_expiry_idx ON payments (expires_at) WHERE status = 'PENDING';
