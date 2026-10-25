import { Link, useParams, Navigate } from "react-router-dom";
import { useAudio } from "../context/AudioContext";
import { useAuth } from "../context/AuthContext";
import { useLang } from "../context/LangContext";
import { StoryCover, GenreChips } from "./Stories";
import AudioPlayer from "../components/AudioPlayer";
import CommentThread from "../components/CommentThread";
import { fmtTime } from "../utils/tts";

export default function AudioDetail() {
  const { id } = useParams();
  const { books, totalDuration, addPlay, isLiked, likeCount, toggleLike, commentsFor, addComment, editComment, deleteComment } = useAudio();
  const { currentUser } = useAuth();
  const { t } = useLang();
  const book = books.find((b) => b.id === id);
  if (!book) return <Navigate to="/audio" replace />;

  return (
    <div className="container story-detail">
      <Link to="/audio" className="reader-back">← {t("audio_title")}</Link>
      <div className="story-detail-grid">
        <div className="audio-cover"><StoryCover story={book} /><span className="audio-badge">AUDIO</span></div>
        <div>
          <GenreChips genres={book.genres} />
          <h1>{book.title}</h1>
          <p className="book-detail-author">
            {t("st_by")} <strong>{book.writer}</strong> · {t("audio_total")}: {fmtTime(totalDuration(book))} · {book.plays || 0} {t("audio_plays")}
          </p>
          <p className="audio-copyright">© {t("audio_copyright")}: {book.copyright}</p>
          <p className="book-detail-desc">{book.description}</p>

          <div className="book-detail-actions">
            {currentUser?.role === "admin" && (
              <Link to={`/admin/audio?edit=${book.id}`} className="btn btn-outline">{t("aud_edit")}</Link>
            )}
            {currentUser ? (
              <button className={`btn btn-ghost ${isLiked(book.id) ? "liked" : ""}`} onClick={() => toggleLike(book.id)}>
                ♥ {isLiked(book.id) ? t("st_liked") : t("st_like")} ({likeCount(book.id)})
              </button>
            ) : (
              <p className="text-muted-sm">{t("st_login_to_interact")}</p>
            )}
          </div>

          <div className="audio-parts">
            {book.parts.map((p, i) => (
              <div key={p.id} className="audio-part">
                <div className="audio-part-head">
                  <strong>{p.title || t("audio_part").replace("{n}", i + 1)}</strong>
                  <span className="text-muted-sm">{fmtTime(p.durationSec)}</span>
                </div>
                <AudioPlayer part={p} onStart={() => addPlay(book.id)} />
              </div>
            ))}
          </div>

          <CommentThread
            comments={commentsFor(book.id)}
            onAdd={(txt) => addComment(book.id, txt)}
            onEdit={editComment}
            onDelete={deleteComment}
          />
        </div>
      </div>
    </div>
  );
}
