# Đưa Zenith Books lên domain thật

Kiến trúc: **một tiến trình Node** (`server/`) vừa cung cấp API vừa phục vụ giao diện đã build (`dist/`). Dữ liệu nằm trong **PostgreSQL** (schema + migration trong `server/migrations/`), file âm thanh ở `DATA_DIR/media/`. Đặt sau reverse proxy có HTTPS (Caddy/Nginx).

## 1. Chuẩn bị
- VPS Linux (Ubuntu 22.04+), Node.js ≥ 20.19 (khuyến nghị 22 LTS), tên miền trỏ A/AAAA về IP máy chủ.
- Tài khoản Azure → tạo **Speech service**, lấy Key và Region (nếu dùng giọng đọc sách nói).

## 2. PostgreSQL
```bash
sudo apt install postgresql        # hoặc dùng docker compose (đã kèm PostgreSQL 16 + pgvector)
sudo -u postgres psql -c "CREATE ROLE zenith LOGIN PASSWORD 'mat-khau-manh'"
sudo -u postgres psql -c "CREATE DATABASE zenith OWNER zenith"
# DATABASE_URL=postgres://zenith:mat-khau-manh@localhost:5432/zenith
```
Migration **tự chạy khi máy chủ khởi động** (hoặc `npm run db:migrate`). Mỗi migration chạy trong một giao dịch và được ghi vào bảng `schema_migrations`.

**Chuyển dữ liệu từ bản SQLite cũ (≤ 2.0):**
```bash
npm --prefix server install --include=optional      # cần better-sqlite3 để đọc file cũ
DATABASE_URL=... npm run db:import -- /đường/dẫn/zenith.db
```
Script giữ nguyên mật khẩu đã băm, bỏ phiên đăng nhập cũ, bỏ qua và liệt kê bản ghi mồ côi; từ chối chạy nếu DB đích đã có người dùng (thêm `--merge` để nhập thêm).

## 3. Cài đặt ứng dụng
```bash
npm run setup                                   # cài thư viện + build giao diện (dist/)
cp .env.example .env && nano .env               # ADMIN_EMAIL, ADMIN_PASSWORD, AZURE_*, DATA_DIR ...
set -a; . ./.env; set +a; node server/index.js  # chạy thử: http://IP:3001
```

### Thanh toán VNPay
1. Đăng ký tài khoản merchant VNPay (sandbox để thử, production khi chạy thật) và lấy `TMN_CODE`, `HASH_SECRET`.
2. Đặt `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_URL`, `PUBLIC_URL` trong `.env`.
3. Trong cổng VNPay khai báo **IPN URL** `https://<domain>/api/payments/vnpay/ipn` (phải truy cập được từ internet) và **Return URL** `https://<domain>/payment/result`.
4. Thử bằng thẻ test của sandbox. Đơn VNPay chỉ được coi là đã thanh toán sau khi máy chủ xác thực chữ ký (IPN hoặc trang trả về). Hoàn tiền: ghi nhận trong trang Đơn hàng, việc trả tiền lại thực hiện ở cổng VNPay/ngân hàng.

## 4. Chạy nền (systemd) — `/etc/systemd/system/zenith.service`
```ini
[Unit]
Description=Zenith Books
After=network.target
[Service]
WorkingDirectory=/opt/zenith
EnvironmentFile=/opt/zenith/.env
ExecStart=/usr/bin/node server/index.js
Restart=always
User=zenith
[Install]
WantedBy=multi-user.target
```
`sudo systemctl enable --now zenith`

## 5. HTTPS + domain (Caddy tự cấp chứng chỉ) — `/etc/caddy/Caddyfile`
```
yourdomain.com {
    request_body { max_size 90MB }      # cho phép tải file âm thanh
    reverse_proxy 127.0.0.1:3001
}
```
Nginx: cần `proxy_set_header Host $host; proxy_set_header X-Forwarded-For $remote_addr; proxy_set_header X-Forwarded-Proto $scheme; client_max_body_size 90m;`

## 6. Docker (tuỳ chọn)
`cp .env.example .env && docker compose up -d --build` — dữ liệu ở volume `zenith_data`.

## 7. Sao lưu
Hằng ngày: `pg_dump -Fc zenith > zenith-$(date +%F).dump` và sao chép thư mục `DATA_DIR/media/`. Khôi phục: `pg_restore -d zenith file.dump`. Không sao lưu = mất dữ liệu khi hỏng ổ đĩa.

## 8. Cần bổ sung trước khi mở cho khách thật
Đã có: mật khẩu băm (scrypt), phiên đăng nhập cookie HttpOnly, phân quyền theo vai trò và theo từng bản ghi, luật Znit/đơn hàng/VIP chạy ở máy chủ, giới hạn tần suất, chặn gửi chéo trang, khoá Azure chỉ ở máy chủ.

Chưa có:
- **Gửi email thật** (SMTP/SendGrid…) và quên mật khẩu/xác minh email: hiện email chỉ nằm trong Hộp thư của ứng dụng.
- **Thanh toán trực tuyến** (VNPay/MoMo…): hiện chỉ COD/chuyển khoản thủ công. **Rút tiền cho tác giả: chưa có (đang khoá, "sắp ra mắt").**
- **Quảng cáo VIP**: bản mô phỏng 5 giây, máy chủ chưa kiểm chứng được người dùng đã xem thật.
- **Pháp lý**: Điều khoản, Chính sách bảo mật, thỏa thuận tác giả hiện là văn bản mẫu — cần luật sư soạn; lưu ý dữ liệu cá nhân (họ tên, ngày sinh, SĐT) và thuế khi trả tiền cho tác giả.
- Kiểm duyệt nội dung bằng người; xác minh tuổi 18+ hiện chỉ theo ngày sinh tự khai.
- Cân nhắc Sentry/log tập trung; rate limit hiện nằm trong bộ nhớ nên chỉ đúng với một tiến trình (chuyển sang Redis/DB nếu chạy nhiều instance).
