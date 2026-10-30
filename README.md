# Zenith Books 📚

Website bán sách trực tuyến chuyên nghiệp, xây dựng bằng **React + Vite**. Toàn bộ dữ liệu (sách, đơn hàng, tài khoản, giỏ hàng) được lưu ở phía client bằng JavaScript (`localStorage`), **không cần backend hay database** — đúng như yêu cầu "lưu thẳng trong JS".

## ✨ Tính năng

### Khách hàng
- Trang chủ với sách nổi bật, sách mới, bán chạy, duyệt theo thể loại
- Trang cửa hàng: lọc theo thể loại / khoảng giá / đánh giá, sắp xếp, **phân trang chuyên nghiệp**
- Trang chi tiết sách, sách liên quan, thêm giỏ hàng, mua ngay
- Giỏ hàng, thanh toán (COD / chuyển khoản), xác nhận đơn hàng
- Tài khoản cá nhân + lịch sử đơn hàng
- **Trợ lý AI tìm sách**: gõ mô tả nhu cầu (thể loại, tâm trạng, ngân sách, tác giả...) bằng tiếng Việt hoặc tiếng Anh để nhận gợi ý sách phù hợp — chạy hoàn toàn phía client, không cần gọi API ngoài (xem `src/utils/aiRecommend.js`)
- Đổi giao diện **Sáng / Tối** (mặc định tự chọn theo giờ trong ngày, sau đó ghi nhớ lựa chọn)
- Đổi ngôn ngữ **Tiếng Việt / English** toàn bộ giao diện
- Ô "Đọc trực tuyến — sắp ra mắt" đã có sẵn trên trang chi tiết sách để dễ dàng bổ sung tính năng đọc sách sau này

### Quản trị viên (Admin)
- Truy cập `/admin` sau khi đăng nhập bằng tài khoản quản trị
- Dashboard: tổng số sách, tồn kho, đơn hàng, doanh thu, cảnh báo sắp hết hàng
- Quản lý sách: thêm / sửa / xoá, tìm kiếm, phân trang
- Quản lý đơn hàng: cập nhật trạng thái (chờ xử lý → đang xử lý → đang giao → đã giao / đã huỷ)
- Quản lý khách hàng: danh sách người dùng, số đơn hàng mỗi người

## 🔑 Tài khoản demo

| Vai trò    | Email                | Mật khẩu   |
|-----------|-----------------------|------------|
| Quản trị  | admin@zenith.com      | admin123   |
| Khách hàng| customer@zenith.com   | customer123|
| Tác giả   | author@zenith.com     | author123  |

Bạn cũng có thể tạo tài khoản khách hàng mới ở trang **Đăng ký**.

## 🚀 Chạy dự án (phát triển)

```bash
npm run setup          # cài thư viện cho giao diện + máy chủ
# cần PostgreSQL chạy sẵn (hoặc: docker compose up -d postgres) và biến DATABASE_URL, xem .env.example
npm run server         # terminal 1 — máy chủ API (cổng 3001), tự chạy migration + seed demo
npm run dev            # terminal 2 — giao diện (cổng 5173, tự chuyển /api sang máy chủ)
```
Tài khoản demo (chỉ khi KHÔNG đặt NODE_ENV=production): admin@zenith.com / admin123 · customer@zenith.com / customer123 · author@zenith.com / author123.

## 🌐 Đưa lên domain thật
Xem **DEPLOY.md** (biến môi trường trong `.env.example`, systemd, Caddy/Nginx, Docker, sao lưu, danh sách việc cần làm trước khi mở cho khách).

## 🔊 Sách nói
Chỉ quản trị viên đăng tải. Giọng đọc AI dùng **Microsoft Azure TTS** (mặc định tiếng Việt: Hoài My) — đặt `AZURE_SPEECH_KEY` và `AZURE_SPEECH_REGION` trên máy chủ. Có thể tải lên file thu sẵn thay thế.
