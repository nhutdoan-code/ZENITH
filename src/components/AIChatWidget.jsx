import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useLang } from "../context/LangContext";
import { useAuth } from "../context/AuthContext";
import { useOrders } from "../context/OrdersContext";
import { useBooks } from "../context/BooksContext";
import { generateReply } from "../utils/chatBot";
import { formatVND } from "../utils/helpers";
import SunMascot from "./SunMascot";

const QUICK_REPLIES_VI = [
  "Gợi ý sách hay",
  "Cách đăng ký làm tác giả",
  "Kiếm Znit như thế nào?",
  "Kiểm tra đơn hàng của tôi",
];
const QUICK_REPLIES_EN = [
  "Suggest a good book",
  "How to become an author",
  "How do I earn Znit?",
  "Check my order status",
];

export default function AIChatWidget() {
  const { lang, t } = useLang();
  const { currentUser } = useAuth();
  const { orders } = useOrders();
  const { books } = useBooks();

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState(() => [
    {
      id: "welcome",
      role: "bot",
      content: {
        type: "text",
        text:
          lang === "vi"
            ? "Xin chào! Mình là Zeni — trợ lý ảo của Zenith Books. Mình có thể giúp bạn tìm sách, theo dõi đơn hàng, hoặc hướng dẫn mua sắm."
            : "Hi! I'm Zeni, Zenith Books' assistant. I can help you find books, track orders, or guide you through shopping.",
      },
    },
  ]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, typing, open]);

  const pushMessage = (msg) => setMessages((prev) => [...prev, msg]);

  const handleSend = (text) => {
    const value = (text ?? input).trim();
    if (!value) return;

    pushMessage({ id: Date.now() + "_u", role: "user", content: { type: "text", text: value } });
    setInput("");
    setTyping(true);

    setTimeout(() => {
      const reply = generateReply({ text: value, lang, currentUser, orders, books });
      pushMessage({ id: Date.now() + "_b", role: "bot", content: reply });
      setTyping(false);
    }, 550);
  };

  const quickReplies = lang === "vi" ? QUICK_REPLIES_VI : QUICK_REPLIES_EN;

  return (
    <div className="ai-widget">
      {open && (
        <div className="ai-chat-panel">
          <div className="ai-chat-header">
            <div className="ai-chat-avatar"><SunMascot size={34} /></div>
            <div>
              <strong>Zeni</strong>
              <p>{lang === "vi" ? "Trợ lý Zenith Books" : "Zenith Books assistant"}</p>
            </div>
            <button className="modal-close ai-chat-close" onClick={() => setOpen(false)}>
              ×
            </button>
          </div>

          <div className="ai-chat-body" ref={scrollRef}>
            {messages.map((m) => (
              <ChatBubble key={m.id} message={m} />
            ))}
            {typing && (
              <div className="chat-bubble bot">
                <span className="spinner" /> {t("ai_thinking")}
              </div>
            )}

            {messages.length <= 1 && !typing && (
              <div className="quick-replies">
                {quickReplies.map((q) => (
                  <button key={q} onClick={() => handleSend(q)}>
                    {q}
                  </button>
                ))}
              </div>
            )}
          </div>

          <form
            className="ai-chat-input"
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={lang === "vi" ? "Nhắn cho Zeni..." : "Message Zeni..."}
            />
            <button type="submit" disabled={!input.trim()}>
              ➤
            </button>
          </form>
        </div>
      )}

      <button
        className="ai-fab"
        onClick={() => setOpen((o) => !o)}
        aria-label="Zeni AI assistant"
      >
        {open ? "×" : <SunMascot size={46} />}
      </button>
    </div>
  );
}

function ChatBubble({ message }) {
  const { role, content } = message;
  const { t, lang } = useLang();

  if (content.type === "text") {
    return (
      <div className={`chat-bubble ${role} ${content.links ? "chat-bubble-rich" : ""}`}>
        <span className="chat-pre">{content.text}</span>
        <ChatLinks links={content.links} />
      </div>
    );
  }

  if (content.type === "faq") {
    return (
      <div className={`chat-bubble ${role} chat-bubble-rich`}>
        <strong>{content.q}</strong>
        <span className="chat-pre">{content.a}</span>
        <ChatLinks links={content.links} />
      </div>
    );
  }

  if (content.type === "books") {
    return (
      <div className={`chat-bubble ${role} chat-bubble-rich`}>
        <p>{t("ai_suggestions")}</p>
        <div className="chat-book-list">
          {content.books.map((b) => (
            <Link key={b.id} to={`/book/${b.id}`} className="chat-book-item">
              <img src={b.cover} alt={b.title} />
              <div>
                <strong>{b.title}</strong>
                <span>{formatVND(b.price)}</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    );
  }

  if (content.type === "order") {
    const o = content.order;
    return (
      <div className={`chat-bubble ${role} chat-bubble-rich`}>
        <p>
          {lang === "vi" ? "Đơn hàng" : "Order"} <strong>#{o.id}</strong>
        </p>
        <p>
          {t("order_status")}: <span className={`status-badge status-${o.status}`}>{t(`status_${o.status}`)}</span>
        </p>
        <p>{t("total")}: <strong>{formatVND(o.total)}</strong></p>
      </div>
    );
  }

  if (content.type === "order_list") {
    return (
      <div className={`chat-bubble ${role} chat-bubble-rich`}>
        <p>{lang === "vi" ? "Đơn hàng gần đây của bạn:" : "Your recent orders:"}</p>
        {content.orders.map((o) => (
          <p key={o.id}>
            #{o.id} — <span className={`status-badge status-${o.status}`}>{t(`status_${o.status}`)}</span>{" "}
            ({formatVND(o.total)})
          </p>
        ))}
        <Link to="/account" className="link-more">
          {t("my_orders")} →
        </Link>
      </div>
    );
  }

  return null;
}

function ChatLinks({ links }) {
  if (!links || links.length === 0) return null;
  return (
    <span className="chat-links">
      {links.map((l) => (
        <Link key={l.to + l.label} to={l.to} className="chat-link-btn">{l.label} →</Link>
      ))}
    </span>
  );
}
