import { useState } from "react";
import { useParams, Link, Navigate } from "react-router-dom";
import { useBooks } from "../context/BooksContext";
import { useLang } from "../context/LangContext";

export default function BookReader() {
  const { id } = useParams();
  const { getBook } = useBooks();
  const { t } = useLang();
  const book = getBook(id);
  const [activeIdx, setActiveIdx] = useState(0);

  if (!book) return <Navigate to="/shop" replace />;

  const chapters = book.chapters || [];

  if (chapters.length === 0) {
    return (
      <div className="container empty-state">
        <p>{t("no_chapters")}</p>
        <Link to={`/book/${book.id}`} className="btn btn-primary">
          {t("back_to_book")}
        </Link>
      </div>
    );
  }

  const chapter = chapters[activeIdx];

  return (
    <div className="container reader-page">
      <div className="reader-grid">
        <aside className="reader-toc">
          <Link to={`/book/${book.id}`} className="reader-back">
            ← {t("back_to_book")}
          </Link>
          <h3>{book.title}</h3>
          <p className="reader-toc-label">{t("table_of_contents")}</p>
          <ul>
            {chapters.map((c, i) => (
              <li key={c.id}>
                <button
                  className={i === activeIdx ? "active" : ""}
                  onClick={() => setActiveIdx(i)}
                >
                  {c.title}
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <div className="reader-content">
          <p className="reader-demo-notice">ℹ️ {t("demo_content_notice")}</p>
          <h1>{chapter.title}</h1>
          <div className="reader-text">
            {chapter.content.split("\n").map((para, i) =>
              para.trim() ? <p key={i}>{para}</p> : null
            )}
          </div>

          <div className="reader-nav">
            <button
              className="btn btn-ghost"
              disabled={activeIdx === 0}
              onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
            >
              ← {t("prev_chapter")}
            </button>
            <button
              className="btn btn-primary"
              disabled={activeIdx === chapters.length - 1}
              onClick={() => setActiveIdx((i) => Math.min(chapters.length - 1, i + 1))}
            >
              {t("next_chapter")} →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
