import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useLang } from "../context/LangContext";
import { useBooks } from "../context/BooksContext";
import { CATEGORIES } from "../data/books";
import BookCard from "../components/BookCard";
import Pagination from "../components/Pagination";
import { formatVND } from "../utils/helpers";

const PAGE_SIZE = 12;
const MAX_PRICE = 500000;

export default function Shop() {
  const { t } = useLang();
  const { books } = useBooks();
  const [params, setParams] = useSearchParams();

  const q = params.get("q") || "";
  const category = params.get("category") || "";
  const [priceMax, setPriceMax] = useState(Number(params.get("priceMax")) || MAX_PRICE);
  const [minRating, setMinRating] = useState(Number(params.get("minRating")) || 0);
  const [sort, setSort] = useState(params.get("sort") || "relevance");
  const [page, setPage] = useState(Number(params.get("page")) || 1);

  useEffect(() => {
    setPage(1);
  }, [q, category, priceMax, minRating, sort]);

  const filtered = useMemo(() => {
    let list = books.filter((b) => {
      const matchesQuery =
        !q ||
        b.title.toLowerCase().includes(q.toLowerCase()) ||
        b.author.toLowerCase().includes(q.toLowerCase()) ||
        b.category.toLowerCase().includes(q.toLowerCase());
      const matchesCategory = !category || b.category === category;
      const matchesPrice = b.price <= priceMax;
      const matchesRating = b.rating >= minRating;
      return matchesQuery && matchesCategory && matchesPrice && matchesRating;
    });

    switch (sort) {
      case "price_asc":
        list = [...list].sort((a, b) => a.price - b.price);
        break;
      case "price_desc":
        list = [...list].sort((a, b) => b.price - a.price);
        break;
      case "rating":
        list = [...list].sort((a, b) => b.rating - a.rating);
        break;
      case "newest":
        list = [...list].sort((a, b) => b.publishYear - a.publishYear);
        break;
      default:
        break;
    }
    return list;
  }, [books, q, category, priceMax, minRating, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const clearFilters = () => {
    setParams({});
    setPriceMax(MAX_PRICE);
    setMinRating(0);
    setSort("relevance");
  };

  return (
    <div className="container shop-page">
      <aside className="shop-filters">
        <h3>{t("filters")}</h3>

        <div className="filter-group">
          <label>{t("category")}</label>
          <select
            value={category}
            onChange={(e) => updateParam("category", e.target.value)}
          >
            <option value="">{t("all_categories")}</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label>
            {t("price_range")}: {formatVND(priceMax)}
          </label>
          <input
            type="range"
            min={50000}
            max={MAX_PRICE}
            step={10000}
            value={priceMax}
            onChange={(e) => {
              setPriceMax(Number(e.target.value));
              updateParam("priceMax", e.target.value);
            }}
          />
        </div>

        <div className="filter-group">
          <label>{t("min_rating")}</label>
          <div className="rating-filter">
            {[0, 3, 4, 4.5].map((r) => (
              <button
                key={r}
                className={`rating-chip ${minRating === r ? "active" : ""}`}
                onClick={() => {
                  setMinRating(r);
                  updateParam("minRating", r || "");
                }}
              >
                {r === 0 ? t("all_categories") : `${r}+★`}
              </button>
            ))}
          </div>
        </div>

        <button className="btn btn-ghost btn-block" onClick={clearFilters}>
          {t("clear_filters")}
        </button>
      </aside>

      <div className="shop-main">
        <div className="shop-toolbar">
          <p className="results-count">
            {filtered.length} {t("results_found")}
          </p>
          <select
            className="sort-select"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              updateParam("sort", e.target.value);
            }}
          >
            <option value="relevance">{t("sort_relevance")}</option>
            <option value="price_asc">{t("sort_price_asc")}</option>
            <option value="price_desc">{t("sort_price_desc")}</option>
            <option value="rating">{t("sort_rating")}</option>
            <option value="newest">{t("sort_newest")}</option>
          </select>
        </div>

        {pageItems.length === 0 ? (
          <div className="empty-state">
            <p>{t("no_results")}</p>
          </div>
        ) : (
          <div className="book-grid">
            {pageItems.map((b) => (
              <BookCard key={b.id} book={b} />
            ))}
          </div>
        )}

        <Pagination
          page={page}
          totalPages={totalPages}
          onChange={(p) => {
            setPage(p);
            updateParam("page", p);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      </div>
    </div>
  );
}
