// Theo dõi phiên bản của Zenith Books qua từng đợt cập nhật.
// Mỗi khi hoàn thành một đợt tính năng mới, tăng version và thêm ghi chú vào CHANGELOG.

export const APP_VERSION = "2.2.0";

export const CHANGELOG = [
  {
    version: "2.2.0",
    date: "2026-09-02",
    notes: [
      "Tách trạng thái Đơn hàng (chờ → xác nhận → xử lý → giao → đã giao | huỷ) khỏi trạng thái Thanh toán (chờ, đã thanh toán, thất bại, huỷ, hoàn tiền một phần/toàn bộ), mỗi bên có vòng đời và máy trạng thái riêng",
      "Thanh toán qua nhà cung cấp: COD, chuyển khoản (admin xác nhận), VNPay (kiểm tra chữ ký, IPN idempotent) và cổng giả lập chỉ cho phát triển; không bao giờ tin trạng thái thanh toán do trình duyệt gửi",
      "Checkout idempotent: bấm đúp/thử lại không tạo thêm đơn hay trừ kho hai lần; thanh toán online quá 30 phút tự huỷ và hoàn kho; có thanh toán lại, huỷ đơn, hoàn tiền",
      "Voucher nâng cao: bắt đầu/hết hạn, giảm tối đa, giới hạn theo người dùng, đơn đầu tiên, theo sản phẩm/danh mục, theo phương thức thanh toán; lịch sử VoucherUsage; hoàn lượt dùng khi huỷ đơn",
      "Znit mua hàng chỉ cộng khi đã thanh toán (COD: khi giao thành công); doanh thu dashboard tính theo tiền đã thu, trừ hoàn tiền",
    ],
  },
  {
    version: "2.1.0",
    date: "2026-09-01",
    notes: [
      "Chuyển cơ sở dữ liệu từ SQLite sang PostgreSQL với schema quan hệ đầy đủ: khoá ngoại, ràng buộc CHECK/UNIQUE, chỉ mục, migration có đánh số",
      "Đặt hàng chạy trong một giao dịch có khoá hàng: nhiều người mua cuốn cuối cùng cùng lúc chỉ một người thành công, tồn kho không bao giờ âm; voucher và điểm danh cũng an toàn khi song song",
      "Đổi mật khẩu thu hồi các phiên đăng nhập khác; tách bảng Payment, VoucherUsage (nền cho phase thanh toán)",
      "Script import dữ liệu từ SQLite cũ sang PostgreSQL (giữ mật khẩu đã băm, bỏ qua bản ghi mồ côi và báo cáo)",
    ],
  },
  {
    version: "2.0.0",
    date: "2026-08-31",
    notes: [
      "Backend thật: máy chủ Node + SQLite lưu toàn bộ dữ liệu; web không còn chạy bằng localStorage; sẵn sàng gắn domain (xem DEPLOY.md)",
      "Tài khoản an toàn: mật khẩu băm scrypt, phiên đăng nhập cookie HttpOnly, phân quyền theo vai trò và theo từng bản ghi",
      "Luật Znit chạy ở máy chủ (điểm danh theo giờ Việt Nam, thưởng đọc/bình luận/đánh giá/mua hàng, độ hot, chương VIP, đơn hàng, tồn kho, mã giảm giá) — không thể gian lận từ trình duyệt",
      "Sách nói dùng Microsoft Azure TTS (giọng Hoài My) gọi từ máy chủ; trình phát MP3 tua được; sửa lỗi tua; admin có nút Thêm/Sửa sách nói ngay trên trang Sách nói",
      "Đặt hàng cần đăng nhập; email xác nhận/chúc mừng tác giả và báo cáo tháng do máy chủ tạo (Hộp thư trong ứng dụng)",
    ],
  },
  {
    version: "1.8.0",
    date: "2026-08-30",
    notes: [
      "Sách nói (Audiobook): chỉ quản trị viên đăng tải — tên, tác giả, bản quyền, mô tả, ảnh bìa, tối đa 2 phần; trình phát có thanh độ dài tua được, thích & bình luận; giọng đọc AI (chuyển văn bản thành giọng nói) chỉ admin dùng, hoặc tải file thu sẵn lên máy chủ",
      "Znit hiển thị ngay trên thanh điều hướng (kèm chấm nhắc điểm danh); chưa đăng nhập chỉ hiện 2 nút Đăng nhập / Đăng ký, đăng nhập rồi hiện avatar có khung",
      "Nền header chuyển động chậm (mây trôi, sao lấp lánh)",
      "Độ hot tính +1 mỗi lần bắt đầu đọc truyện (chuyển chương không tính thêm)",
      "Bình luận chương: sửa và xoá (chủ bình luận; tác giả truyện & admin được xoá)",
      "Rút tiền thật bị khoá, gắn nhãn 'sắp ra mắt'; bỏ thẻ 'Chương đã duyệt' ở dashboard tác giả; bỏ icon ℹ️ ở các chú thích",
    ],
  },
  {
    version: "1.7.0",
    date: "2026-08-29",
    notes: [
      "Lưu trữ thật: thêm máy chủ Node + SQLite (thư mục server/); khi chạy, toàn bộ dữ liệu vào cơ sở dữ liệu và dùng chung giữa các trình duyệt; không có máy chủ thì app tự về chế độ offline (chân trang hiển thị trạng thái)",
      "Znit thay cho đ: bỏ mọi hiển thị tiền ước tính; tác giả nhận Znit (chương duyệt, độ hot, chương VIP). Quy đổi tiền sẽ làm ở mục tính tiền cho tác giả sau",
      "Chương VIP: tác giả bật VIP + đặt giá Znit; độc giả xem quảng cáo 5 giây (mô phỏng) hoặc mở vĩnh viễn bằng Znit (chuyển cho tác giả 1:1)",
      "Điểm danh hằng ngày 7 ngày (50→350 Znit, đặt lại 0:00); mua hàng tặng Znit bằng 1% giá trị hàng (không tính ship)",
      "Độ hot: mỗi lần vào chương +1, không giới hạn; tác giả nhận 1 Znit/hot (trần 300/ngày)",
      "Khung avatar: khung mặc định, khung đặc quyền theo hạng (Bạc/Vàng/Kim Cương), khung đổi bằng Znit; cân lại giá Znit cho phù hợp điểm danh",
      "Mục Câu hỏi thường gặp trong tài khoản thay cho các chú thích dài; trợ lý đổi tên Zeni, hướng dẫn đăng ký/viết truyện và trả lời nhanh FAQ",
      "Thiết kế lại nền header (mây xoáy, dải vàng, mặt trời – mặt trăng) và cân đối lại bố cục các trang danh sách/tài khoản",
    ],
  },
  {
    version: "1.6.0",
    date: "2026-08-28",
    notes: [
      "Header nền xanh đêm có mây xoáy, đồng bộ với logo; mục 'Tác giả' tô vàng nổi bật khi đã là tác giả",
      "Điểm thưởng đổi tên thành Znit (biểu tượng mặt trời trung cổ) — 'Tích lũy Znit để đưa trải nghiệm của bạn lên đỉnh cao'",
      "Truyện: nhiều thể loại (tối đa 3), sửa tên/mô tả/thể loại/ảnh bìa; Thế giới truyện gồm Dành cho bạn (cá nhân hoá), Đang hot, Truyện mới",
      "Độ hot (1 người/trang/ngày, không tính tác giả) → thu nhập ước tính 1 hot = 1₫ cập nhật liên tục; báo cáo tháng gửi vào Hộp thư ngày 1 (mô phỏng, chưa thanh toán thật)",
      "Đăng ký tác giả chặt chẽ: họ tên, ngày sinh (18+), SĐT, email liên hệ, thỏa thuận sơ bộ; email xác nhận / chúc mừng vào Hộp thư",
      "Làm rõ: truyện cộng đồng không bán và không nằm trong xếp hạng sách; trang chủ có mục Xếp hạng truyện cộng đồng riêng",
    ],
  },
  {
    version: "1.5.0",
    date: "2026-08-27",
    notes: [
      "Logo mới ở đầu trang & favicon từ ảnh Zenith (mặt trời – mặt trăng); mascot AI Zeno đổi thành mặt trời vẽ kiểu bản thảo châu Âu trung cổ (không khuôn mặt)",
      "Sửa lỗi font dòng chữ tay 'Sách hay, giao tận nơi.' (Caveat không có tiếng Việt) → dùng Dancing Script",
      "Cộng đồng truyện (/stories): người dùng đăng ký quyền tác giả (kèm thỏa thuận), admin duyệt; tác giả đăng truyện/chương, từng chương phải được kiểm duyệt",
      "Thích truyện/chương, theo dõi tác giả, bình luận theo chương; Dashboard tác giả (ký tự, lượt thích, người theo dõi) — chưa tính tiền, chỉ ghi chú chia sẻ doanh thu theo hợp đồng & pháp luật",
      "Admin → Kiểm duyệt: duyệt/từ chối yêu cầu tác giả và từng chương (kèm lý do)",
      "Điểm thưởng (Reward Points): kiếm điểm khi đọc chương, bình luận ≥50 ký tự, đánh giá sách ≥50 ký tự, chương được duyệt; hạng Đồng→Bạc→Vàng→Kim Cương; đổi khung avatar & voucher. Không nạp tiền, không đổi ra tiền mặt",
    ],
  },
  {
    version: "1.4.0",
    date: "2026-08-26",
    notes: [
      "Mã giảm giá: nhập mã ở bước thanh toán (giảm %, giảm tiền cố định, miễn phí ship); admin quản lý mã tại Admin → Mã giảm giá. Mã demo: WELCOME10, SACH50K, FREESHIP",
      "Flash Sale: khu vực đếm ngược trên trang chủ, giá sale + thanh tiến độ trên card và trang chi tiết; admin cấu hình tại Admin → Flash Sale",
      "Bảng xếp hạng (/rankings): Đánh giá cao nhất, Nhiều lượt đánh giá, Ưu đãi tốt nhất, Đáng đọc",
      "Popup hộp quà chào mừng (1 lần/phiên) giới thiệu sách mới, sách hot và mã giảm giá",
      "Typography đa dạng: chữ viết tay Caveat, Fraunces nghiêng/đậm, Inter nhạt, nhãn in hoa giãn chữ",
    ],
  },
  {
    version: "1.3.1",
    date: "2026-07-08",
    notes: [
      "🐛 Cờ quốc gia giờ hiển thị đúng trên mọi hệ điều hành (kể cả Windows): chuyển từ emoji sang SVG tự vẽ, vì Windows không có glyph cho emoji cờ",
      "Thiết kế lại trang Hồ sơ: avatar lớn bên trái, thông tin cá nhân xếp lần lượt bên phải",
      "Tách phần Đổi mật khẩu ra khỏi trang Hồ sơ, chuyển sang tab Cài đặt mới (kiểu Facebook) gồm: Quyền riêng tư & Chính sách, Thông tin hiển thị công khai, Bảo mật tài khoản (đổi mật khẩu + xoá tài khoản)",
    ],
  },
  {
    version: "1.3.0",
    date: "2026-07-07",
    notes: [
      "🐛 Sửa lỗi không đăng nhập được tài khoản admin: hệ thống giờ tự khôi phục 2 tài khoản demo dù dữ liệu trình duyệt cũ ra sao, kèm nút 'Đặt lại dữ liệu demo' ở trang đăng nhập để tự xử lý khi cần",
      "Hồ sơ cá nhân mở rộng: thêm SĐT, ngày sinh, giới tính, tiểu sử, và chức năng đổi mật khẩu",
      "Hệ thống đánh giá sao + bình luận: khách hàng đánh giá sách sau khi đơn hàng được giao (từ tab Đơn hàng), hiển thị đầy đủ trên trang chi tiết sách",
      "Đa ngôn ngữ: bổ sung Trung, Nhật, Thái, Pháp, Đức (tổng 7 ngôn ngữ), chuyển sang dropdown chọn ngôn ngữ có cờ quốc gia thay vì nút bật/tắt",
      "Admin Dashboard: thêm biểu đồ trực quan (doanh thu 14 ngày, tỉ lệ trạng thái đơn hàng, top 5 sách bán chạy) bằng Recharts",
      "Tối ưu hiệu năng: khu vực quản trị (biểu đồ) giờ tải lười (lazy-load), không làm chậm trang khách hàng",
      "Sửa lỗi CSS ẩn (bảng quản trị bị vỡ do thiếu thuộc tính) phát hiện trong quá trình rà soát",
    ],
  },
  {
    version: "1.2.0",
    date: "2026-07-06",
    notes: [
      "Trang tài khoản đầy đủ: avatar, chỉnh sửa hồ sơ, sách yêu thích (wishlist), sổ địa chỉ giao hàng",
      "Checkout hỗ trợ chọn địa chỉ đã lưu hoặc nhập mới + lưu lại cho lần sau",
      "AI mascot Zeno 🐼 nổi góc phải: chat hỏi-đáp, gợi ý sách, tra cứu tình trạng đơn hàng, hướng dẫn mua hàng/vận chuyển/thanh toán/đổi trả",
      "Đọc trực tuyến (bản demo): 2 đầu sách có sẵn chương mẫu + trang đọc có mục lục, điều hướng chương",
      "Admin: trang quản lý chương riêng cho từng sách (thêm/sửa/xoá), lưu ý dữ liệu chỉ lưu trên trình duyệt hiện tại",
    ],
  },
  {
    version: "1.1.0",
    date: "2026-07-05",
    notes: [
      "Sửa lỗi ảnh bìa sách bị crop mất nội dung — chuyển sang chế độ letterbox (hiện đầy đủ ảnh + nền mờ)",
      "Làm nổi bật mục đang chọn trên thanh điều hướng (active nav)",
      "Thêm số phiên bản ở footer để theo dõi các đợt cập nhật",
    ],
  },
  {
    version: "1.0.0",
    date: "2026-07-04",
    notes: ["Ra mắt phiên bản đầu tiên: cửa hàng, giỏ hàng, thanh toán, trợ lý AI, trang quản trị"],
  },
];
