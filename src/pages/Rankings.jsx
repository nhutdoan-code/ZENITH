import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useBooks } from "../context/BooksContext";
import { useReviews } from "../context/ReviewsContext";
import { useLang } from "../context/LangContext";
import StarRating from "../components/StarRating";
import { formatVND } from "../utils/helpers";

const TABS = ["top_rated", "most_reviewed", "best_deals", "worth_reading"];

export default function Rankings() {
  const { books } = useBooks();
  const { reviews } = useReviews();
  const { t } = useLang();
  const [tab, setTab] = useState("top_rated");

  const ranked = useMemo(() => {
    const reviewCount = (id) => reviews.filter((r) => r.bookId === id).length;
    const discountPct = (b) => (b.oldPrice > b.price ? (b.oldPrice - b.price) / b.oldPrice : 0);
    let list = [...books];
    if (tab === "top_rated") list.sort((a, b) => b.rating - a.rating || a.price - b.price);
    if (tab === "most_reviewed") list.sort((a, b) => reviewCount(b.id) - reviewCount(a.id) || b.rating - a.rating);
    if (tab === "best_deals") list.sort((a, b) => discountPct(b) - discountPct(a));
    if (tab === "worth_reading")
      list = list.filter((b) => b.rating >= 4.6 && b.pages > 0 && b.pages < 350).sort((a, b) => b.rating - a.rating);
    return list.slice(0, 10).map((b) => ({ book: b, reviews: reviewCount(b.id), discount: Math.round(discountPct(b) * 100) }));
  }, [books, reviews, tab]);

  return (
    <div className="container rankings-page">
      <p className="eyebrow">{t("nav_rankings")}</p>
      <h1>{t("rankings_title")}</h1>
      <p className="rankings-sub">{t("rankings_subtitle")}</p>

      <div className="account-tabs">
        {TABS.map((tb) => (
          <button key={tb} className={`account-tab ${tab === tb ? "active" : ""}`} onClick={() => setTab(tb)}>
            {t(`rank_tab_${tb}`)}
          </button>
        ))}
      </div>
      {tab === "worth_reading" && <p className="rankings-note">{t("rank_worth_reading_desc")}</p>}

      <ol className="rank-list">
        {ranked.map(({ book, reviews: rc, discount }, i) => (
          <li key={book.id}>
            <Link to={`/book/${book.id}`} className={`rank-item ${i < 3 ? `rank-top-${i + 1}` : ""}`}>
              <span className="rank-number">{i + 1}</span>
              <img src={book.cover} alt={book.title} className="rank-cover" />
              <div className="rank-info">
                <h3>{book.title}</h3>
                <p>{book.author} · {book.category}</p>
                <StarRating value={book.rating} size={13} />
              </div>
              <div className="rank-meta">
                <strong>{formatVND(book.price)}</strong>
                {tab === "best_deals" && discount > 0 && <span className="badge-warning">-{discount}%</span>}
                {tab === "most_reviewed" && (
                  <span className="text-muted-sm">{rc} {t("rank_reviews_label")}</span>
                )}
                {tab === "worth_reading" && <span className="text-muted-sm">{book.pages} {t("pages")}</span>}
              </div>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
