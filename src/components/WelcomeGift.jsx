import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useBooks } from "../context/BooksContext";
import { useLang } from "../context/LangContext";

const SESSION_KEY = "zenith_welcome_seen";

// Popup hộp quà chào mừng: hiện 1 lần mỗi phiên, giới thiệu sách mới + sách hot + mã giảm giá
export default function WelcomeGift() {
  const { books } = useBooks();
  const { t } = useLang();
  const location = useLocation();
  const [visible, setVisible] = useState(false);
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem(SESSION_KEY)) return;
    if (location.pathname.startsWith("/admin")) return;
    const timer = setTimeout(() => setVisible(true), 1200);
    return () => clearTimeout(timer);
    // chỉ chạy lần đầu vào trang
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = () => {
    sessionStorage.setItem(SESSION_KEY, "1");
    setVisible(false);
    window.dispatchEvent(new Event("zenith-gift-closed"));
  };

  if (!visible || books.length === 0) return null;

  const newest = [...books].sort((a, b) => b.publishYear - a.publishYear)[0];
  const hottest = [...books].sort((a, b) => b.rating - a.rating)[0];

  return (
    <div className="modal-overlay gift-overlay" onClick={close}>
      <div className="gift-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={close} aria-label={t("close")}>
          ×
        </button>

        {!opened ? (
          <div className="gift-closed">
            <button className="gift-box" onClick={() => setOpened(true)} aria-label={t("welcome_open_gift")}>
              <span className="gift-lid" />
              <span className="gift-body" />
              <span className="gift-ribbon" />
            </button>
            <h2 className="gift-title">{t("welcome_gift_title")}</h2>
            <p className="gift-sub">{t("welcome_gift_subtitle")}</p>
            <button className="btn btn-primary" onClick={() => setOpened(true)}>
              🎁 {t("welcome_open_gift")}
            </button>
          </div>
        ) : (
          <div className="gift-opened">
            <div className="gift-confetti" aria-hidden="true">
              {Array.from({ length: 14 }).map((_, i) => (
                <span key={i} style={{ "--i": i }} />
              ))}
            </div>
            <h2 className="gift-title">{t("welcome_gift_title")}</h2>
            <div className="gift-books">
              {[
                { label: t("welcome_new_book"), book: newest },
                { label: t("welcome_hot_book"), book: hottest },
              ].map(({ label, book }) => (
                <Link key={label} to={`/book/${book.id}`} className="gift-book" onClick={close}>
                  <span className="gift-book-label">{label}</span>
                  <img src={book.cover} alt={book.title} />
                  <strong>{book.title}</strong>
                </Link>
              ))}
            </div>
            <p className="gift-voucher">🎟️ {t("welcome_voucher_hint")}</p>
            <div className="form-actions" style={{ justifyContent: "center" }}>
              <button className="btn btn-ghost" onClick={close}>
                {t("welcome_later")}
              </button>
              <Link to="/shop" className="btn btn-primary" onClick={close}>
                {t("welcome_shop_now")}
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
