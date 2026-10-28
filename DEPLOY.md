# Đưa Zenith Books lên domain thật

Kiến trúc: **một tiến trình Node** (`server/`) vừa cung cấp API vừa phục vụ giao diện đã build (`dist/`). Dữ liệu nằm trong **SQLite** (`DATA_DIR/zenith.db`), file âm thanh ở `DATA_DIR/media/`. Đặt sau reverse proxy có HTTPS (Caddy/Nginx).

## 1. Chuẩn bị
- VPS Linux (Ubuntu 22.04+), Node.js ≥ 20.19 (khuyến nghị 22 LTS), tên miền trỏ A/AAAA về IP máy chủ.
- Tài khoản Azure → tạo **Speech service**, lấy Key và Region (nếu dùng giọng đọc sách nói).

## 2. Cài đặt
```bash
npm run setup                                   # cài thư viện + build giao diện (dist/)
cp .env.example .env && nano .env               # ADMIN_EMAIL, ADMIN_PASSWORD, AZURE_*, DATA_DIR ...
set -a; . ./.env; set +a; node server/index.js  # chạy thử: http://IP:3001
```

## 3. Chạy nền (systemd) — `/etc/systemd/system/zenith.service`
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

## 4. HTTPS + domain (Caddy tự cấp chứng chỉ) — `/etc/caddy/Caddyfile`
```
yourdomain.com {
    request_body { max_size 90MB }      # cho phép tải file âm thanh
    reverse_proxy 127.0.0.1:3001
}
```
Nginx: cần `proxy_set_header Host $host; proxy_set_header X-Forwarded-For $remote_addr; proxy_set_header X-Forwarded-Proto $scheme; client_max_body_size 90m;`

## 5. Docker (tuỳ chọn)
`cp .env.example .env && docker compose up -d --build` — dữ liệu ở volume `zenith_data`.

## 6. Sao lưu
Sao lưu thư mục `DATA_DIR` hằng ngày (ví dụ `sqlite3 zenith.db ".backup backup.db"` + copy `media/`). Không sao lưu = mất dữ liệu khi hỏng ổ đĩa.

## 7. Cần bổ sung trước khi mở cho khách thật
Đã có: mật khẩu băm (scrypt), phiên đăng nhập cookie HttpOnly, phân quyền theo vai trò và theo từng bản ghi, luật Znit/đơn hàng/VIP chạy ở máy chủ, giới hạn tần suất, chặn gửi chéo trang, khoá Azure chỉ ở máy chủ.

Chưa có:
- **Gửi email thật** (SMTP/SendGrid…) và quên mật khẩu/xác minh email: hiện email chỉ nằm trong Hộp thư của ứng dụng.
- **Thanh toán trực tuyến** (VNPay/MoMo…): hiện chỉ COD/chuyển khoản thủ công. **Rút tiền cho tác giả: chưa có (đang khoá, "sắp ra mắt").**
- **Quảng cáo VIP**: bản mô phỏng 5 giây, máy chủ chưa kiểm chứng được người dùng đã xem thật.
- **Pháp lý**: Điều khoản, Chính sách bảo mật, thỏa thuận tác giả hiện là văn bản mẫu — cần luật sư soạn; lưu ý dữ liệu cá nhân (họ tên, ngày sinh, SĐT) và thuế khi trả tiền cho tác giả.
- Kiểm duyệt nội dung bằng người; xác minh tuổi 18+ hiện chỉ theo ngày sinh tự khai.
- SQLite phù hợp một máy chủ, lưu lượng vừa; khi lớn nên chuyển PostgreSQL. Cân nhắc Sentry/log tập trung.
