import { Link } from "react-router-dom";
import { useLang } from "../context/LangContext";
import FaqHint from "../components/FaqHint";
import { useBooks } from "../context/BooksContext";
import { useFlashSale } from "../context/FlashSaleContext";
import Countdown from "../components/Countdown";
import { useStories } from "../context/StoriesContext";
import { StoryCover, GenreChips } from "./Stories";
import { CATEGORIES } from "../data/books";
import BookCard from "../components/BookCard";

export default function Home({ onOpenAI }) {
  const { t } = useLang();
  const { books } = useBooks();
  const { flashSale, isLive } = useFlashSale();
  const { hottestStories, hotOf } = useStories();
  const communityTop = hottestStories(5);
  const flashItems = flashSale.items
    .map((i) => ({ info: i, book: books.find((b) => b.id === i.bookId) }))
    .filter((x) => x.book);

  const featured = [...books].sort((a, b) => b.rating - a.rating).slice(0, 4);
  const newArrivals = [...books].sort((a, b) => b.publishYear - a.publishYear).slice(0, 4);
  const bestSellers = [...books]
    .sort((a, b) => (b.oldPrice - b.price) / b.oldPrice - (a.oldPrice - a.price) / a.oldPrice)
    .slice(0, 4);

  return (
    <div className="home-page">
      <section className="hero">
        <div className="container hero-inner">
          <div className="hero-text">
            <span className="hand hero-hand">{t("brand_tagline")}</span>
            <h1>{t("hero_title")}</h1>
            <p>{t("hero_subtitle")}</p>
            <div className="hero-actions">
              <Link to="/shop" className="btn btn-primary">
                {t("hero_cta")}
              </Link>
              <button className="btn btn-ghost" onClick={onOpenAI}>
                ✦ {t("hero_cta_ai")}
              </button>
            </div>
          </div>
          <div className="hero-visual" aria-hidden="true">
            <div className="hero-stack">
              {featured.slice(0, 3).map((b, i) => (
                <img key={b.id} src={b.cover} alt="" className={`stack-item stack-${i}`} />
              ))}
            </div>
          </div>
        </div>
      </section>

      {isLive && flashItems.length > 0 && (
        <section className="container section flash-section">
          <div className="flash-head">
            <h2 className="flash-title">{t("flash_sale_title")}</h2>
            <div className="flash-timer">
              <span>{t("flash_sale_ends_in")}</span>
              <Countdown endsAt={flashSale.endsAt} />
            </div>
          </div>
          <div className="book-grid">
            {flashItems.map(({ info, book }) => (
              <BookCard key={book.id} book={book} flashSale={info} />
            ))}
          </div>
        </section>
      )}

      <section className="container section">
        <div className="section-head">
          <h2>{t("browse_category")}</h2>
        </div>
        <div className="category-grid">
          {CATEGORIES.map((cat) => (
            <Link key={cat} to={`/shop?category=${encodeURIComponent(cat)}`} className="category-chip">
              {cat}
            </Link>
          ))}
        </div>
      </section>

      <BookRow title={t("featured")} books={featured} />
      <BookRow title={t("new_arrivals")} books={newArrivals} />
      <BookRow title={t("best_sellers")} books={bestSellers} />

      <section className="container section">
        <div className="section-head">
          <h2>📖 {t("st_hub_ranking")}</h2>
          <Link to="/stories" className="link-more">{t("view_all")} →</Link>
        </div>
        <FaqHint textKey="st_notice" open="community" />
        <ol className="rank-list">
          {communityTop.map((s, i) => (
            <li key={s.id}>
              <Link to={`/stories/${s.id}`} className={`rank-item ${i < 3 ? `rank-top-${i + 1}` : ""}`}>
                <span className="rank-number">{i + 1}</span>
                <div className="rank-cover-wrap"><StoryCover story={s} /></div>
                <div className="rank-info">
                  <h3>{s.title}</h3>
                  <p>{s.authorName}</p>
                  <GenreChips genres={s.genres} />
                </div>
                <div className="rank-meta"><strong>🔥 {hotOf(s.id)}</strong><span className="text-muted-sm">{t("st_hot_label")}</span></div>
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function BookRow({ title, books }) {
  const { t } = useLang();
  return (
    <section className="container section">
      <div className="section-head">
        <h2>{title}</h2>
        <Link to="/shop" className="link-more">
          {t("view_all")} →
        </Link>
      </div>
      <div className="book-grid">
        {books.map((b) => (
          <BookCard key={b.id} book={b} />
        ))}
      </div>
    </section>
  );
}
