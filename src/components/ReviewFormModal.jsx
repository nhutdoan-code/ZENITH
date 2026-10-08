import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useReviews } from "../context/ReviewsContext";
import { useToast } from "../context/ToastContext";
import { useLang } from "../context/LangContext";
import StarPicker from "./StarPicker";
import { usePoints } from "../context/PointsContext";

export default function ReviewFormModal({ bookTitle, bookId, orderId, onClose }) {
  const { currentUser } = useAuth();
  const { addReview } = useReviews();
  const { showToast } = useToast();
  const { t } = useLang();
  const { earn } = usePoints();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    addReview({
      bookId,
      orderId,
      userId: currentUser.id,
      userName: currentUser.name,
      rating,
      comment,
    });
    if (comment.trim().length >= 50 && earn(currentUser.id, 15, "review", `review:${orderId}:${bookId}`)) {
      showToast(t("st_points_earned").replace("{n}", 15));
    } else {
      showToast(t("review_submitted"));
    }
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>
          ×
        </button>
        <h2>{t("write_review")}</h2>
        <p className="review-book-title">{bookTitle}</p>

        <form onSubmit={handleSubmit}>
          <div className="form-field">
            <label>{t("your_rating")}</label>
            <StarPicker value={rating} onChange={setRating} />
          </div>
          <div className="form-field">
            <label>{t("your_comment")}</label>
            <textarea
              rows={4}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={t("comment_placeholder")}
              required
            />
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              {t("admin_cancel")}
            </button>
            <button type="submit" className="btn btn-primary">
              {t("submit_review")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
