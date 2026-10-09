import { useEffect } from "react";
import { Link, useParams, Navigate } from "react-router-dom";
import { useStories } from "../context/StoriesContext";
import { useAuth } from "../context/AuthContext";
import { useLang } from "../context/LangContext";
import { StoryCover, GenreChips } from "./Stories";

export default function StoryDetail() {
  const { id } = useParams();
  const { stories, approvedChapters, likeCount, isLiked, toggleLike, isFollowing, toggleFollow, followerCount, hotOf, trackHot } = useStories();
  const { currentUser } = useAuth();
  const { t } = useLang();
  const story = stories.find((s) => s.id === id);
  useEffect(() => {
    if (story) trackHot(story.id, null, story.authorId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, currentUser?.id]);
  if (!story) return <Navigate to="/stories" replace />;

  const chapters = approvedChapters(story.id);
  const isOwner = currentUser?.id === story.authorId;

  return (
    <div className="container story-detail">
      <Link to="/stories" className="reader-back">← {t("st_title")}</Link>
      <p className="community-notice">ℹ️ {t("st_notice")}</p>
      <div className="story-detail-grid">
        <StoryCover story={story} />
        <div>
          <GenreChips genres={story.genres} />
          <h1>{story.title}</h1>
          <p className="book-detail-author">
            {t("st_by")} <strong>{story.authorName}</strong> · {followerCount(story.authorId)} {t("st_followers")} · 🔥 {hotOf(story.id)} {t("st_hot_label")}
          </p>
          <p className="book-detail-desc">{story.synopsis}</p>

          <div className="book-detail-actions">
            {chapters.length > 0 && (
              <Link to={`/stories/${story.id}/chapter/${chapters[0].id}`} className="btn btn-primary">
                📖 {t("st_read_first")}
              </Link>
            )}
            {currentUser ? (
              <>
                <button className={`btn btn-ghost ${isLiked("story", story.id) ? "liked" : ""}`} onClick={() => toggleLike("story", story.id)}>
                  ♥ {isLiked("story", story.id) ? t("st_liked") : t("st_like")} ({likeCount("story", story.id)})
                </button>
                {!isOwner && (
                  <button className="btn btn-outline" onClick={() => toggleFollow(story.authorId)}>
                    {isFollowing(story.authorId) ? t("st_following") : `+ ${t("st_follow")}`}
                  </button>
                )}
              </>
            ) : (
              <p className="text-muted-sm">{t("st_login_to_interact")}</p>
            )}
          </div>

          <h3 style={{ marginTop: 28 }}>{t("table_of_contents")}</h3>
          {chapters.length === 0 ? (
            <p className="empty-note">{t("st_no_chapters")}</p>
          ) : (
            <ol className="chapter-list">
              {chapters.map((c) => (
                <li key={c.id}>
                  <Link to={`/stories/${story.id}/chapter/${c.id}`}>
                    <span>{c.title}</span>
                    <span className="text-muted-sm">{c.charCount} {t("st_chars")} · ♥ {likeCount("chapter", c.id)}</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
