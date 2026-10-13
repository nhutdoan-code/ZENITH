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

## 🗄️ Lưu dữ liệu vào cơ sở dữ liệu (máy chủ)

Dữ liệu (tài khoản, sách, đơn hàng, truyện, Znit, hộp thư…) được lưu vào **SQLite** (`server/data/zenith.db`) khi máy chủ chạy:

```bash
# Terminal 1 — máy chủ dữ liệu (cổng 3001)
cd server && npm install && npm start

# Terminal 2 — giao diện
npm install && npm run dev
```

- Không bật máy chủ → app tự chạy **chế độ offline** (lưu tạm trong trình duyệt); chân trang hiển thị trạng thái kết nối.
- ⚠️ Máy chủ hiện là **bản demo**: chưa có đăng nhập/phân quyền phía máy chủ và mật khẩu chưa được băm. Cần bổ sung trước khi chạy thật.
- Sách nói: file âm thanh tải lên được lưu ở `server/data/media/` (cần máy chủ đang chạy). Giọng đọc AI dùng bộ đọc có sẵn của trình duyệt/thiết bị.
- Email trong Hộp thư là **mô phỏng** (lưu vào DB, chưa gửi ra ngoài).
- Dữ liệu ghi theo kiểu "bản ghi cuối cùng thắng": nhiều người sửa cùng lúc có thể ghi đè nhau.

## 🚀 Chạy dự án

```bash
npm install
npm run dev
```

Build bản production:

```bash
npm run build
npm run preview
```

## 🗂️ Cấu trúc thư mục

```
src/
  data/            # Dữ liệu gốc: books.js (kho sách), translations.js (i18n)
  context/         # State toàn cục: Theme, Lang, Auth, Books, Cart, Orders, Toast
  components/      # Header, Footer, BookCard, Pagination, AIAssistant, BookFormModal...
  pages/           # Home, Shop, BookDetail, Cart, Checkout, Login, Register, Account
  pages/admin/     # Dashboard, ManageBooks, ManageOrders, ManageUsers
  utils/           # helpers.js (localStorage, format tiền), aiRecommend.js (gợi ý AI)
public/books/      # Ảnh bìa sách
```

## 🎨 Bảng màu

| Vai trò | Mã màu |
|---|---|
| Background | `#181818` |
| Card | `#242424` |
| Text | `#ECECEC` |
| Accent | `#D97706` |

Chế độ sáng dùng tông giấy ấm tương ứng, giữ nguyên màu nhấn `#D97706`.

## 🧠 Về tính năng "Hỏi AI"

Bộ gợi ý hiện tại là một **bộ so khớp từ khóa + trọng số chạy hoàn toàn trên trình duyệt** (không tốn phí API, không cần internet), hiểu được các yêu cầu như:

- "sách kinh dị dưới 300k"
- "một cuốn fantasy nhẹ nhàng cho ngày mưa"
- "giống Harry Potter"

Nếu muốn nâng cấp thành AI thực sự (ví dụ gọi Claude API), chỉ cần thay nội dung hàm `recommendBooks()` trong `src/utils/aiRecommend.js` bằng một lệnh gọi API, giao diện `AIAssistant.jsx` không cần thay đổi.

## 📦 Lưu ý về dữ liệu

Toàn bộ sách/đơn hàng/tài khoản được khởi tạo từ các file JS trong `src/data/` rồi đồng bộ hai chiều với `localStorage` của trình duyệt. Điều này có nghĩa:

- Không cần cài đặt database
- Dữ liệu được giữ lại giữa các lần tải lại trang (trên cùng một trình duyệt)
- Xoá bộ nhớ đệm trình duyệt (hoặc dùng chế độ ẩn danh) sẽ đưa dữ liệu về trạng thái mặc định ban đầu
