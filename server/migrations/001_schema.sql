-- Zenith Books — schema quan hệ (PostgreSQL). Tiền: số nguyên VND (BIGINT). Thời gian: timestamptz.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ===== Tài khoản =====
CREATE TABLE users (
  id                text PRIMARY KEY,
  email             text NOT NULL,
  password_hash     text NOT NULL,
  role              text NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  email_verified_at timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  data              jsonb NOT NULL DEFAULT '{}'::jsonb      -- hồ sơ: tên, avatar, địa chỉ, trạng thái tác giả...
);
CREATE UNIQUE INDEX users_email_lower_key ON users (lower(email));

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id    text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

-- Token một lần dùng: đặt lại mật khẩu / xác minh email (chỉ lưu băm)
CREATE TABLE auth_tokens (
  token_hash text PRIMARY KEY,
  user_id    text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose    text NOT NULL CHECK (purpose IN ('reset_password', 'verify_email')),
  expires_at timestamptz NOT NULL,
  used_at    timestamptz
);
CREATE INDEX auth_tokens_user_idx ON auth_tokens (user_id, purpose);

-- ===== Cửa hàng sách =====
CREATE TABLE categories (name text PRIMARY KEY);

CREATE TABLE books (
  id           text PRIMARY KEY,
  title        text NOT NULL,
  author       text NOT NULL DEFAULT '',
  category     text REFERENCES categories(name) ON UPDATE CASCADE,
  publisher    text NOT NULL DEFAULT '',
  publish_year integer,
  price        bigint NOT NULL CHECK (price >= 0),
  old_price    bigint NOT NULL DEFAULT 0 CHECK (old_price >= 0),
  stock        integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  rating       numeric(3,2) NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 5),
  pages        integer NOT NULL DEFAULT 0 CHECK (pages >= 0),
  cover        text NOT NULL DEFAULT '',
  description  text NOT NULL DEFAULT '',
  extra        jsonb NOT NULL DEFAULT '{}'::jsonb,           -- trường phụ (vd. chương đọc thử)
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX books_category_idx ON books (category);
CREATE INDEX books_title_trgm_idx ON books USING gin (title gin_trgm_ops);
CREATE INDEX books_author_trgm_idx ON books USING gin (author gin_trgm_ops);

CREATE TABLE reviews (
  id         text PRIMARY KEY,
  book_id    text NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  order_id   text,
  user_id    text REFERENCES users(id) ON DELETE SET NULL,
  user_name  text NOT NULL DEFAULT '',
  rating     smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment    text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX reviews_order_book_key ON reviews (order_id, book_id) WHERE order_id IS NOT NULL;
CREATE INDEX reviews_book_idx ON reviews (book_id);

CREATE TABLE wishlist_items (
  user_id    text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  book_id    text NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, book_id)
);

-- ===== Khuyến mãi =====
CREATE TABLE vouchers (
  id               text PRIMARY KEY,
  code             text NOT NULL,
  type             text NOT NULL CHECK (type IN ('percent', 'fixed', 'freeship')),
  value            bigint NOT NULL DEFAULT 0 CHECK (value >= 0),
  min_order        bigint NOT NULL DEFAULT 0 CHECK (min_order >= 0),
  max_uses         integer NOT NULL DEFAULT 1 CHECK (max_uses >= 0),
  used_count       integer NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  start_at         timestamptz,
  expires_at       date,
  active           boolean NOT NULL DEFAULT true,
  max_discount     bigint CHECK (max_discount IS NULL OR max_discount >= 0),
  per_user_limit   integer CHECK (per_user_limit IS NULL OR per_user_limit > 0),
  first_order_only boolean NOT NULL DEFAULT false,
  rules            jsonb NOT NULL DEFAULT '{}'::jsonb         -- sản phẩm/danh mục áp dụng, phương thức thanh toán...
);
CREATE UNIQUE INDEX vouchers_code_key ON vouchers (upper(code));

CREATE TABLE flash_sales (
  id      text PRIMARY KEY,
  active  boolean NOT NULL DEFAULT false,
  ends_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE flash_sale_items (
  flash_sale_id text NOT NULL REFERENCES flash_sales(id) ON DELETE CASCADE,
  book_id       text NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  sale_price    bigint NOT NULL CHECK (sale_price >= 0),
  stock_limit   integer NOT NULL CHECK (stock_limit > 0),
  sold_count    integer NOT NULL DEFAULT 0 CHECK (sold_count >= 0),
  PRIMARY KEY (flash_sale_id, book_id)
);

-- ===== Đơn hàng & thanh toán =====
CREATE TABLE orders (
  id               text PRIMARY KEY,
  user_id          text REFERENCES users(id) ON DELETE SET NULL,
  customer_name    text NOT NULL,
  customer_phone   text NOT NULL,
  customer_address text NOT NULL,
  customer_city    text NOT NULL,
  subtotal         bigint NOT NULL CHECK (subtotal >= 0),
  shipping_fee     bigint NOT NULL DEFAULT 0 CHECK (shipping_fee >= 0),
  discount         bigint NOT NULL DEFAULT 0 CHECK (discount >= 0),
  voucher_code     text,
  total            bigint NOT NULL CHECK (total >= 0),
  payment_method   text NOT NULL DEFAULT 'cod',
  status           text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'shipped', 'delivered', 'cancelled')),
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_user_idx ON orders (user_id, created_at DESC);

CREATE TABLE order_items (
  order_id text NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  line_no  integer NOT NULL,
  book_id  text NOT NULL,                                     -- không FK: giữ lịch sử khi sách bị xoá
  title    text NOT NULL,
  author   text NOT NULL DEFAULT '',
  cover    text NOT NULL DEFAULT '',
  price    bigint NOT NULL CHECK (price >= 0),
  qty      integer NOT NULL CHECK (qty > 0),
  PRIMARY KEY (order_id, line_no)
);

CREATE TABLE payments (
  id                      text PRIMARY KEY,
  order_id                text NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id                 text REFERENCES users(id) ON DELETE SET NULL,
  provider                text NOT NULL,
  method                  text NOT NULL,
  amount                  bigint NOT NULL CHECK (amount >= 0),
  currency                text NOT NULL DEFAULT 'VND',
  status                  text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED')),
  transaction_id          text NOT NULL,
  provider_transaction_id text,
  idempotency_key         text,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  paid_at                 timestamptz,
  failed_at               timestamptz,
  refunded_at             timestamptz,
  metadata                jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE UNIQUE INDEX payments_transaction_key ON payments (transaction_id);
CREATE UNIQUE INDEX payments_provider_txn_key ON payments (provider, provider_transaction_id) WHERE provider_transaction_id IS NOT NULL;
CREATE UNIQUE INDEX payments_idempotency_key ON payments (user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX payments_order_idx ON payments (order_id);

CREATE TABLE voucher_usages (
  id              text PRIMARY KEY,
  voucher_id      text NOT NULL REFERENCES vouchers(id) ON DELETE CASCADE,
  user_id         text REFERENCES users(id) ON DELETE SET NULL,
  order_id        text NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  discount_amount bigint NOT NULL CHECK (discount_amount >= 0),
  used_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (voucher_id, order_id)
);
CREATE INDEX voucher_usages_user_idx ON voucher_usages (voucher_id, user_id);

-- ===== Znit =====
CREATE TABLE point_transactions (
  id         text PRIMARY KEY,
  user_id    text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delta      integer NOT NULL CHECK (delta <> 0),
  reason     text NOT NULL,
  unique_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  day        date NOT NULL
);
CREATE UNIQUE INDEX point_tx_unique_key ON point_transactions (user_id, unique_key) WHERE unique_key IS NOT NULL;
CREATE INDEX point_tx_user_idx ON point_transactions (user_id, created_at DESC);
CREATE INDEX point_tx_reason_day_idx ON point_transactions (user_id, reason, day);

CREATE TABLE point_accounts (
  user_id      text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  frame        text NOT NULL DEFAULT 'basic',
  owned_frames text[] NOT NULL DEFAULT '{}',
  vouchers     jsonb NOT NULL DEFAULT '[]'::jsonb,
  stmt_month   text
);
CREATE TABLE daily_checkins (
  user_id    text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day        date NOT NULL,
  streak_day smallint NOT NULL CHECK (streak_day BETWEEN 1 AND 7),
  reward     integer NOT NULL CHECK (reward > 0),
  PRIMARY KEY (user_id, day)
);

-- ===== Truyện cộng đồng =====
CREATE TABLE stories (
  id          text PRIMARY KEY,
  author_id   text REFERENCES users(id) ON DELETE SET NULL,
  author_name text NOT NULL DEFAULT '',
  title       text NOT NULL,
  synopsis    text NOT NULL DEFAULT '',
  genres      text[] NOT NULL DEFAULT '{}',
  cover       text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz
);
CREATE INDEX stories_author_idx ON stories (author_id);

CREATE TABLE chapters (
  id            text PRIMARY KEY,
  story_id      text NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  title         text NOT NULL,
  content       text NOT NULL DEFAULT '',
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reject_reason text NOT NULL DEFAULT '',
  char_count    integer NOT NULL DEFAULT 0,
  vip           boolean NOT NULL DEFAULT false,
  vip_price     integer NOT NULL DEFAULT 20 CHECK (vip_price BETWEEN 5 AND 100),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX chapters_story_idx ON chapters (story_id, created_at);

CREATE TABLE story_comments (
  id         text PRIMARY KEY,
  chapter_id text NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  user_id    text REFERENCES users(id) ON DELETE SET NULL,
  user_name  text NOT NULL DEFAULT '',
  text       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at  timestamptz
);
CREATE INDEX story_comments_chapter_idx ON story_comments (chapter_id, created_at DESC);

CREATE TABLE story_likes (
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key     text NOT NULL,                                      -- "story:<id>" hoặc "chapter:<id>"
  PRIMARY KEY (user_id, key)
);
CREATE TABLE story_follows (
  user_id   text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, author_id),
  CHECK (user_id <> author_id)
);
CREATE TABLE hot_daily (
  story_id text NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  day      date NOT NULL,
  n        integer NOT NULL CHECK (n >= 0),
  PRIMARY KEY (story_id, day)
);
CREATE TABLE story_reads (
  user_id  text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  story_id text NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  n        integer NOT NULL CHECK (n >= 0),
  PRIMARY KEY (user_id, story_id)
);
CREATE TABLE chapter_unlocks (
  user_id    text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chapter_id text NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, chapter_id)
);

-- ===== Sách nói =====
CREATE TABLE audiobooks (
  id          text PRIMARY KEY,
  title       text NOT NULL,
  writer      text NOT NULL DEFAULT '',
  copyright   text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  lang        text NOT NULL DEFAULT 'vi',
  genres      text[] NOT NULL DEFAULT '{}',
  cover       text NOT NULL DEFAULT '',
  plays       integer NOT NULL DEFAULT 0 CHECK (plays >= 0),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE audiobook_parts (
  id            text PRIMARY KEY,
  audiobook_id  text NOT NULL REFERENCES audiobooks(id) ON DELETE CASCADE,
  position      smallint NOT NULL,
  title         text NOT NULL DEFAULT '',
  text_content  text NOT NULL DEFAULT '',
  voice         text NOT NULL DEFAULT '',
  rate          numeric(3,2) NOT NULL DEFAULT 1,
  file_url      text NOT NULL DEFAULT '',
  duration_sec  integer NOT NULL DEFAULT 0 CHECK (duration_sec >= 0)
);
CREATE INDEX audiobook_parts_book_idx ON audiobook_parts (audiobook_id, position);
CREATE TABLE audio_likes (
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  book_id text NOT NULL REFERENCES audiobooks(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, book_id)
);
CREATE TABLE audio_comments (
  id         text PRIMARY KEY,
  book_id    text NOT NULL REFERENCES audiobooks(id) ON DELETE CASCADE,
  user_id    text REFERENCES users(id) ON DELETE SET NULL,
  user_name  text NOT NULL DEFAULT '',
  text       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at  timestamptz
);

-- ===== Hộp thư trong ứng dụng, chi trả tác giả, theo dõi thay đổi =====
CREATE TABLE mails (
  id         text PRIMARY KEY,
  user_id    text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_email   text NOT NULL,
  subject    text NOT NULL,
  body       text NOT NULL,
  read       boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mails_user_idx ON mails (user_id, created_at DESC);

CREATE TABLE payouts (
  id           text PRIMARY KEY,
  user_id      text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  znit         integer NOT NULL CHECK (znit > 0),
  vnd          bigint NOT NULL CHECK (vnd >= 0),
  rate         integer NOT NULL CHECK (rate > 0),
  bank_name    text NOT NULL,
  account_no   text NOT NULL,
  account_name text NOT NULL,
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'rejected')),
  note         text NOT NULL DEFAULT '',
  created_at   timestamptz NOT NULL DEFAULT now(),
  decided_at   timestamptz
);
CREATE INDEX payouts_user_idx ON payouts (user_id);

-- Mỗi bộ dữ liệu một dấu thời gian để giao diện đồng bộ thay đổi (thay cho polling toàn bộ)
CREATE TABLE data_versions (key text PRIMARY KEY, updated_at bigint NOT NULL);
