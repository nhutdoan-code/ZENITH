import { Link } from "react-router-dom";
import StarRating from "./StarRating";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { useLang } from "../context/LangContext";
import { useWishlist } from "../context/WishlistContext";
import { formatVND } from "../utils/helpers";

export default function BookCard({ book, flashSale }) {
  const { addItem } = useCart();
  const { showToast } = useToast();
  const { t } = useLang();
  const { isWishlisted, toggleWishlist } = useWishlist();

  const displayPrice = flashSale ? flashSale.salePrice : book.price;
  const displayOldPrice = flashSale ? book.price : book.oldPrice;
  const discount =
    displayOldPrice > displayPrice
      ? Math.round(((displayOldPrice - displayPrice) / displayOldPrice) * 100)
      : 0;
  const liked = isWishlisted(book.id);
  const soldOut = flashSale ? flashSale.soldCount >= flashSale.stockLimit : book.stock <= 0;

  const handleAdd = (e) => {
    e.preventDefault();
    if (soldOut || book.stock <= 0) return;
    addItem(flashSale ? { ...book, price: flashSale.salePrice } : book, 1);
    showToast(t("toast_added_cart"));
  };

  const handleWishlist = (e) => {
    e.preventDefault();
    toggleWishlist(book.id);
  };

  return (
    <Link to={`/book/${book.id}`} className="book-card">
      <div className="book-card-cover">
        <div
          className="cover-backdrop"
          style={{ backgroundImage: `url(${book.cover})` }}
          aria-hidden="true"
        />
        <img src={book.cover} alt={book.title} loading="lazy" className="cover-img" />
        {discount > 0 && <span className="badge-discount">-{discount}%</span>}
        {(book.stock <= 0 || soldOut) && <span className="badge-oos">{t("out_of_stock")}</span>}
        {flashSale && !soldOut && <span className="badge-flash">⚡</span>}
        <button
          className={`wishlist-btn ${liked ? "active" : ""}`}
          onClick={handleWishlist}
          aria-label={liked ? t("remove_from_wishlist") : t("add_to_wishlist")}
          title={liked ? t("remove_from_wishlist") : t("add_to_wishlist")}
        >
          <HeartIcon filled={liked} />
        </button>
      </div>
      <div className="book-card-body">
        <p className="book-card-category">{book.category}</p>
        <h3 className="book-card-title" title={book.title}>
          {book.title}
        </h3>
        <p className="book-card-author">{book.author}</p>
        <StarRating value={book.rating} size={12} />
        {flashSale && (
          <div className="flash-progress">
            <div
              className="flash-progress-fill"
              style={{ width: `${Math.min(100, (flashSale.soldCount / flashSale.stockLimit) * 100)}%` }}
            />
            <span className="flash-progress-label">
              {flashSale.soldCount}/{flashSale.stockLimit} {t("flash_sale_sold")}
            </span>
          </div>
        )}
        <div className="book-card-price-row">
          <div>
            <span className={`price-current ${flashSale ? "price-flash" : ""}`}>
              {formatVND(displayPrice)}
            </span>
            {displayOldPrice > displayPrice && (
              <span className="price-old">{formatVND(displayOldPrice)}</span>
            )}
          </div>
          <button
            className="icon-btn add-cart-btn"
            onClick={handleAdd}
            disabled={book.stock <= 0 || soldOut}
            aria-label={t("add_to_cart")}
            title={t("add_to_cart")}
          >
            <CartPlusIcon />
          </button>
        </div>
      </div>
    </Link>
  );
}

function CartPlusIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="9" cy="21" r="1" />
      <circle cx="20" cy="21" r="1" />
      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
      <path d="M12 8v4M10 10h4" />
    </svg>
  );
}

function HeartIcon({ filled }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z" />
    </svg>
  );
}
