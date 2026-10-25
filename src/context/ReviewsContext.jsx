import { createContext, useContext, useEffect, useState } from "react";
import { loadLS, saveLS, uid } from "../utils/helpers";

const ReviewsContext = createContext(null);

export function ReviewsProvider({ children }) {
  const [reviews, setReviews] = useState(() => loadLS("zenith_reviews", []));

  useEffect(() => saveLS("zenith_reviews", reviews), [reviews]);
  useEffect(() => {
    const onSync = (e) => { if (e.detail.keys.includes("zenith_reviews")) setReviews(loadLS("zenith_reviews", [])); };
    window.addEventListener("zenith-sync", onSync);
    return () => window.removeEventListener("zenith-sync", onSync);
  }, []);

  const addReview = ({ bookId, orderId, userId, userName, rating, comment }) => {
    const review = {
      id: uid("review"),
      bookId,
      orderId,
      userId,
      userName,
      rating,
      comment: comment.trim(),
      createdAt: new Date().toISOString(),
    };
    setReviews((prev) => [review, ...prev]);
    return review;
  };

  const reviewsForBook = (bookId) => reviews.filter((r) => r.bookId === bookId);

  // Một sách chỉ được đánh giá 1 lần cho mỗi đơn hàng đã mua nó
  const hasReviewed = (orderId, bookId) =>
    reviews.some((r) => r.orderId === orderId && r.bookId === bookId);

  const averageRating = (bookId) => {
    const list = reviewsForBook(bookId);
    if (list.length === 0) return null;
    return list.reduce((s, r) => s + r.rating, 0) / list.length;
  };

  return (
    <ReviewsContext.Provider
      value={{ reviews, addReview, reviewsForBook, hasReviewed, averageRating }}
    >
      {children}
    </ReviewsContext.Provider>
  );
}

export function useReviews() {
  return useContext(ReviewsContext);
}
