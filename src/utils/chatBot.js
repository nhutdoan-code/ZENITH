// Bộ máy hội thoại rule-based cho trợ lý AI (mascot gấu trúc).
// Phát hiện "ý định" (intent) của khách theo từ khóa, sau đó trả lời tương ứng.
// Không gọi API ngoài — mọi thứ chạy phía client, phù hợp với kiến trúc "lưu trong JS".

import { recommendBooks } from "./aiRecommend";
import { findFaq, normalizeText } from "../data/faq";
import translations from "../data/translations";

const tt = (lang, key) => (translations[lang] || translations.en)[key] ?? translations.en[key] ?? key;
const AUTHOR_INTENT = [
  "dang ky tac gia", "lam tac gia", "tro thanh tac gia", "become author", "become an author", "viet truyen",
  "dang truyen", "dang chuong", "sang tac", "write story", "write a story", "publish story", "upload story", "dang bai",
];

const GREETING_WORDS = ["chào", "hi", "hello", "alo", "xin chào"];
const THANK_WORDS = ["cảm ơn", "cám ơn", "thanks", "thank you"];

const ORDER_LOOKUP_WORDS = [
  "đơn hàng",
  "đơn của tôi",
  "tình trạng đơn",
  "order",
  "mã đơn",
  "kiểm tra đơn",
  "theo dõi đơn",
  "track",
];

const HOW_TO_BUY_WORDS = ["mua hàng", "cách mua", "how to buy", "đặt hàng như thế nào", "cách đặt hàng"];
const SHIPPING_WORDS = ["giao hàng", "vận chuyển", "ship", "phí ship", "bao lâu"];
const PAYMENT_WORDS = ["thanh toán", "payment", "trả tiền", "cod", "chuyển khoản"];
const RETURN_WORDS = ["đổi trả", "hoàn tiền", "return", "refund", "trả hàng"];
const ACCOUNT_HELP_WORDS = ["tài khoản", "đăng ký", "đăng nhập", "quên mật khẩu", "account"];

function containsAny(text, words) {
  return words.some((w) => text.includes(w));
}

// Trích mã đơn hàng dạng ORDER_xxxxx hoặc chuỗi chữ+số dài từ tin nhắn
function extractOrderId(text) {
  const match = text.match(/order[_\s]?[a-z0-9]+/i) || text.match(/#?[a-z0-9]{8,}/i);
  return match ? match[0].replace(/^#/, "").toUpperCase() : null;
}

export function generateReply({ text, lang, currentUser, orders, books }) {
  const raw = text.trim();
  const lower = raw.toLowerCase();

  if (!raw) return null;

  // 1) Chào hỏi
  if (containsAny(lower, GREETING_WORDS) && lower.length < 20) {
    return {
      type: "text",
      text:
        lang === "vi"
          ? `Chào bạn! Mình là Zeni — trợ lý của Zenith Books. Mình có thể giúp bạn tìm sách, theo dõi đơn hàng, hoặc hướng dẫn mua sắm. Bạn cần gì nào?`
          : `Hi there! I'm Zeni, your Zenith Books assistant. I can help you find books, track orders, or guide you through shopping. What do you need?`,
    };
  }

  if (containsAny(lower, THANK_WORDS)) {
    return {
      type: "text",
      text: lang === "vi" ? "Không có gì đâu, chúc bạn đọc sách vui vẻ! 📖" : "You're welcome — happy reading! 📖",
    };
  }

  const norm = normalizeText(raw);

  // 1b) Đăng ký làm tác giả / cách viết & đăng truyện — hướng dẫn theo trạng thái của chính người dùng
  if (AUTHOR_INTENT.some((k) => norm.includes(k))) {
    const status = currentUser?.authorStatus || "none";
    const faqLink = { to: "/account?tab=faq&open=author", label: tt(lang, "tab_faq") };
    if (!currentUser) {
      return { type: "text", text: tt(lang, "chat_author_guest"), links: [{ to: "/login", label: tt(lang, "login") }, { to: "/register", label: tt(lang, "register") }, faqLink] };
    }
    if (status === "approved") return { type: "text", text: tt(lang, "chat_write_steps"), links: [{ to: "/author", label: tt(lang, "au_menu") }, faqLink] };
    if (status === "pending") return { type: "text", text: tt(lang, "chat_author_pending"), links: [{ to: "/account?tab=mail", label: tt(lang, "tab_mail") }, faqLink] };
    return { type: "text", text: tt(lang, "chat_author_apply"), links: [{ to: "/author", label: tt(lang, "au_menu") }, faqLink] };
  }

  // 1c) Câu hỏi thường gặp (Znit, điểm danh, độ hot, VIP, thu nhập tác giả, lưu trữ dữ liệu...)
  const faq = findFaq(raw);
  if (faq) {
    return {
      type: "faq",
      q: tt(lang, `faq_${faq.id}_q`),
      a: tt(lang, `faq_${faq.id}_a`),
      links: [{ to: `/account?tab=faq&open=${faq.group}`, label: tt(lang, "tab_faq") }],
    };
  }

  // 2) Tra cứu đơn hàng
  if (containsAny(lower, ORDER_LOOKUP_WORDS)) {
    const explicitId = extractOrderId(raw);

    if (explicitId) {
      const found = orders.find((o) => o.id.toUpperCase() === explicitId);
      if (found) {
        return { type: "order", order: found };
      }
      return {
        type: "text",
        text:
          lang === "vi"
            ? `Mình không tìm thấy đơn hàng có mã "${explicitId}". Bạn kiểm tra lại mã đơn giúp mình nhé (xem trong email xác nhận hoặc mục "Đơn hàng của tôi").`
            : `I couldn't find an order with code "${explicitId}". Please double-check it in your confirmation or "My Orders" page.`,
      };
    }

    if (!currentUser) {
      return {
        type: "text",
        text:
          lang === "vi"
            ? "Bạn cần đăng nhập để mình tra được danh sách đơn hàng, hoặc bạn có thể cho mình mã đơn hàng cụ thể (vd. ORDER_ABC123)."
            : "Please log in so I can look up your orders, or give me a specific order code (e.g. ORDER_ABC123).",
      };
    }

    const myOrders = orders.filter((o) => o.userId === currentUser.id).slice(0, 5);
    if (myOrders.length === 0) {
      return {
        type: "text",
        text: lang === "vi" ? "Bạn chưa có đơn hàng nào cả." : "You don't have any orders yet.",
      };
    }
    return { type: "order_list", orders: myOrders };
  }

  // 3) Hướng dẫn mua hàng
  if (containsAny(lower, HOW_TO_BUY_WORDS)) {
    return {
      type: "text",
      text:
        lang === "vi"
          ? "Mua hàng rất đơn giản: 1) Chọn sách và bấm 'Thêm vào giỏ' hoặc 'Mua ngay'. 2) Vào giỏ hàng, kiểm tra số lượng. 3) Bấm 'Tiến hành thanh toán', điền địa chỉ giao hàng. 4) Chọn phương thức thanh toán (COD hoặc chuyển khoản) rồi đặt hàng. Xong xuôi mình sẽ báo mã đơn cho bạn theo dõi!"
          : "It's easy: 1) Pick a book and click 'Add to cart' or 'Buy now'. 2) Review your cart. 3) Go to checkout and fill in shipping info. 4) Choose COD or bank transfer, then place the order. You'll get an order code to track it!",
    };
  }

  // 4) Vận chuyển
  if (containsAny(lower, SHIPPING_WORDS)) {
    return {
      type: "text",
      text:
        lang === "vi"
          ? "Phí vận chuyển hiện tại là 25.000₫ cho mọi đơn hàng, giao trong khoảng 2-5 ngày làm việc tùy khu vực."
          : "Shipping costs a flat 25,000₫ and typically arrives within 2-5 business days depending on your area.",
    };
  }

  // 5) Thanh toán
  if (containsAny(lower, PAYMENT_WORDS)) {
    return {
      type: "text",
      text:
        lang === "vi"
          ? "Zenith Books hỗ trợ 2 hình thức thanh toán: Thanh toán khi nhận hàng (COD) và Chuyển khoản ngân hàng. Bạn chọn ở bước thanh toán nhé."
          : "We support Cash on Delivery (COD) and Bank Transfer. You can choose either at checkout.",
    };
  }

  // 6) Đổi trả
  if (containsAny(lower, RETURN_WORDS)) {
    return {
      type: "text",
      text:
        lang === "vi"
          ? "Sách lỗi in ấn hoặc giao sai được đổi trả miễn phí trong vòng 7 ngày kể từ khi nhận hàng. Bạn liên hệ hello@zenithbooks.example kèm mã đơn hàng để được hỗ trợ nhé."
          : "Misprinted or wrong items can be returned free within 7 days of delivery. Contact hello@zenithbooks.example with your order code.",
    };
  }

  // 7) Tài khoản
  if (containsAny(lower, ACCOUNT_HELP_WORDS)) {
    return {
      type: "text",
      text:
        lang === "vi"
          ? "Bạn có thể tạo tài khoản ở trang Đăng ký, hoặc đăng nhập nếu đã có sẵn. Nếu quên mật khẩu, hiện tại bạn cần liên hệ hỗ trợ để được cấp lại (tính năng tự khôi phục sẽ sớm có)."
          : "You can create an account on the Register page, or log in if you already have one. Forgot your password? Please contact support for now — self-reset is coming soon.",
    };
  }

  // 8) Mặc định: thử tìm gợi ý sách theo nội dung câu hỏi
  const matches = recommendBooks(raw, books, 4);
  if (matches.length > 0) {
    return { type: "books", books: matches };
  }

  // 9) Fallback
  return {
    type: "text",
    text:
      lang === "vi"
        ? "Mình chưa chắc hiểu ý bạn lắm 🤔 Bạn có thể hỏi mình về: gợi ý sách, tình trạng đơn hàng, cách mua hàng, phí vận chuyển, thanh toán, hoặc đổi trả nhé."
        : "I'm not quite sure I understood that 🤔 Try asking me about: book recommendations, order status, how to buy, shipping, payment, or returns.",
  };
}
