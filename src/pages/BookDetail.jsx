import { useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useBooks } from "../context/BooksContext";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { useLang } from "../context/LangContext";
import { useWishlist } from "../context/WishlistContext";
import { useReviews } from "../context/ReviewsContext";
import { useFlashSale } from "../context/FlashSaleContext";
import Countdown from "../components/Countdown";
import StarRating from "../components/StarRating";
import BookCard from "../components/BookCard";
import { formatVND } from "../utils/helpers";

export default function BookDetail() {
  const { id } = useParams();
  const { getBook, books } = useBooks();
  const { addItem } = useCart();
  const { showToast } = useToast();
  const { t } = useLang();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { reviewsForBook, averageRating } = useReviews();
  const { flashSale, isLive, getSaleInfo } = useFlashSale();
  const navigate = useNavigate();
  const [qty, setQty] = useState(1);

  const book = getBook(id);

  if (!book) {
    return (
      <div className="container empty-state">
        <p>Book not found.</p>
        <Link to="/shop" className="btn btn-primary">
          {t("continue_shopping")}
        </Link>
      </div>
    );
  }

  const related = books
    .filter((b) => b.category === book.category && b.id !== book.id)
    .slice(0, 4);

  const saleInfo = isLive ? getSaleInfo(book.id) : null;
  const flashActive = saleInfo && saleInfo.soldCount < saleInfo.stockLimit;
  const displayPrice = flashActive ? saleInfo.salePrice : book.price;
  const displayOldPrice = flashActive ? book.price : book.oldPrice;
  const cartBook = flashActive ? { ...book, price: saleInfo.salePrice } : book;
  const discount =
    displayOldPrice > displayPrice
      ? Math.round(((displayOldPrice - displayPrice) / displayOldPrice) * 100)
      : 0;

  const handleAdd = () => {
    addItem(cartBook, qty);
    showToast(t("toast_added_cart"));
  };

  const handleBuyNow = () => {
    addItem(cartBook, qty);
    navigate("/cart");
  };

  return (
    <div className="container book-detail">
      <div className="book-detail-grid">
        <div className="book-detail-cover">
          <div
            className="cover-backdrop"
            style={{ backgroundImage: `url(${book.cover})` }}
            aria-hidden="true"
          />
          <img src={book.cover} alt={book.title} className="cover-img" />
          {discount > 0 && <span className="badge-discount">-{discount}%</span>}
        </div>

        <div className="book-detail-info">
          <p className="book-card-category">{book.category}</p>
          <h1>{book.title}</h1>
          <p className="book-detail-author">
            {t("by_author")} <strong>{book.author}</strong>
          </p>
          <StarRating value={book.rating} size={16} />

          <div className="book-detail-price">
            <span className={`price-current ${flashActive ? "price-flash" : ""}`}>
              {formatVND(displayPrice)}
            </span>
            {displayOldPrice > displayPrice && (
              <span className="price-old">{formatVND(displayOldPrice)}</span>
            )}
          </div>

          {flashActive && (
            <div className="flash-banner">
              <strong>{t("flash_sale_title")}</strong>
              <span>{t("flash_sale_ends_in")}</span>
              <Countdown endsAt={flashSale.endsAt} compact />
            </div>
          )}

          <p className={`stock-line ${book.stock <= 0 ? "oos" : ""}`}>
            {book.stock > 0
              ? `${t("in_stock")} — ${book.stock} ${t("left_in_stock")}`
              : t("out_of_stock")}
          </p>

          <p className="book-detail-desc">{book.description}</p>

          <div className="qty-row">
            <label>{t("quantity")}</label>
            <div className="qty-stepper">
              <button onClick={() => setQty((q) => Math.max(1, q - 1))}>−</button>
              <input
                type="number"
                value={qty}
                min={1}
                max={book.stock}
                onChange={(e) =>
                  setQty(Math.max(1, Math.min(book.stock, Number(e.target.value) || 1)))
                }
              />
              <button onClick={() => setQty((q) => Math.min(book.stock, q + 1))}>+</button>
            </div>
          </div>

          <div className="book-detail-actions">
            <button className="btn btn-outline" onClick={handleAdd} disabled={book.stock <= 0}>
              {t("add_to_cart")}
            </button>
            <button className="btn btn-primary" onClick={handleBuyNow} disabled={book.stock <= 0}>
              {t("buy_now")}
            </button>
            <button
              className={`icon-btn wishlist-btn-lg ${isWishlisted(book.id) ? "active" : ""}`}
              onClick={() => toggleWishlist(book.id)}
              aria-label={
                isWishlisted(book.id) ? t("remove_from_wishlist") : t("add_to_wishlist")
              }
              title={isWishlisted(book.id) ? t("remove_from_wishlist") : t("add_to_wishlist")}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill={isWishlisted(book.id) ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2">
                <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z" />
              </svg>
            </button>
          </div>

          {book.chapters && book.chapters.length > 0 ? (
            <Link to={`/book/${book.id}/read`} className="read-online-cta">
              📖 {t("read_online_now")} →
            </Link>
          ) : (
            <p className="read-online-note">📖 {t("read_online_soon")}</p>
          )}

          <table className="details-table">
            <tbody>
              <tr>
                <td>{t("publisher")}</td>
                <td>{book.publisher}</td>
              </tr>
              <tr>
                <td>{t("publish_year")}</td>
                <td>{book.publishYear}</td>
              </tr>
              <tr>
                <td>{t("pages")}</td>
                <td>{book.pages}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <ReviewsSection book={book} reviewsForBook={reviewsForBook} averageRating={averageRating} />

      {related.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>{t("related_books")}</h2>
          </div>
          <div className="book-grid">
            {related.map((b) => (
              <BookCard key={b.id} book={b} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function ReviewsSection({ book, reviewsForBook, averageRating }) {
  const { t, lang } = useLang();
  const list = reviewsForBook(book.id);
  const avg = averageRating(book.id);

  return (
    <section className="section reviews-section">
      <div className="section-head">
        <h2>{t("customer_reviews")}</h2>
        {avg != null && (
          <div className="reviews-avg">
            <StarRating value={avg} size={15} />
            <span>({list.length} {t("reviews_count")})</span>
          </div>
        )}
      </div>

      {list.length === 0 ? (
        <p className="empty-note">{t("no_reviews_yet")}</p>
      ) : (
        <div className="review-list">
          {list.map((r) => (
            <div key={r.id} className="review-card">
              <div className="review-card-head">
                <strong>{r.userName}</strong>
                <StarRating value={r.rating} size={13} showValue={false} />
                <span className="review-date">
                  {new Date(r.createdAt).toLocaleDateString(lang === "vi" ? "vi-VN" : "en-US")}
                </span>
              </div>
              <p>{r.comment}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
