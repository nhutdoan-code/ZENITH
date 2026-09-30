import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLang } from "../context/LangContext";
import { useBooks } from "../context/BooksContext";
import { recommendBooks } from "../utils/aiRecommend";
import BookCard from "./BookCard";

export default function AIAssistant({ open, onClose }) {
  const { t } = useLang();
  const { books } = useBooks();
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);
  const navigate = useNavigate();

  if (!open) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setResults(null);
    // giả lập độ trễ suy nghĩ để cảm giác tự nhiên hơn (bộ gợi ý chạy hoàn toàn ở client)
    setTimeout(() => {
      const matches = recommendBooks(query, books, 6);
      setResults(matches);
      setLoading(false);
    }, 500);
  };

  const handleClose = () => {
    setQuery("");
    setResults(null);
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={handleClose}>
      <div className="modal ai-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={handleClose} aria-label={t("close")}>
          ×
        </button>

        <div className="ai-modal-header">
          <div className="ai-avatar">✦</div>
          <div>
            <h2>{t("ai_title")}</h2>
            <p>{t("ai_subtitle")}</p>
          </div>
        </div>

        <form className="ai-form" onSubmit={handleSubmit}>
          <textarea
            rows={2}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("ai_placeholder")}
            autoFocus
          />
          <button type="submit" className="btn btn-primary" disabled={loading || !query.trim()}>
            {loading ? t("ai_thinking") : t("ai_send")}
          </button>
        </form>
        <p className="ai-examples">{t("ai_examples")}</p>

        <div className="ai-results">
          {loading && (
            <div className="ai-loading">
              <span className="spinner" />
              {t("ai_thinking")}
            </div>
          )}

          {!loading && results && results.length > 0 && (
            <>
              <h3>{t("ai_suggestions")}</h3>
              <div className="ai-results-grid">
                {results.map((b) => (
                  <div key={b.id} onClick={handleClose}>
                    <BookCard book={b} />
                  </div>
                ))}
              </div>
            </>
          )}

          {!loading && results && results.length === 0 && (
            <p className="ai-no-match">{t("ai_no_match")}</p>
          )}
        </div>
      </div>
    </div>
  );
}
