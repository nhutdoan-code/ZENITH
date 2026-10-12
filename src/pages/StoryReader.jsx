import { useEffect, useRef, useState } from "react";
import { Link, useParams, Navigate } from "react-router-dom";
import { useStories } from "../context/StoriesContext";
import { useAuth } from "../context/AuthContext";
import { useLang } from "../context/LangContext";
import { useToast } from "../context/ToastContext";
import UserAvatar, { TierLabel } from "../components/UserAvatar";
import AdGate from "../components/AdGate";
import ZnitIcon from "../components/ZnitIcon";
import { usePoints } from "../context/PointsContext";
import { loadSession, saveSession } from "../utils/session";

export default function StoryReader() {
  const { id, cid } = useParams();
  const { stories, approvedChapters, isLiked, likeCount, toggleLike, commentsFor, addComment, markRead, trackHot, canReadFree, unlockWithZnit } = useStories();
  const { balanceOf } = usePoints();
  const { currentUser, users } = useAuth();
  const { t, lang } = useLang();
  const { showToast } = useToast();
  const [text, setText] = useState("");
  const [adOpen, setAdOpen] = useState(false);
  const [adList, setAdList] = useState(() => {
    const v = loadSession("zenith_ad_unlock", []);
    return Array.isArray(v) ? v : [];
  });
  const tracked = useRef(null);

  const story = stories.find((s) => s.id === id);
  const chapters = story ? approvedChapters(story.id) : [];
  const idx = chapters.findIndex((c) => c.id === cid);
  const chapter = chapters[idx];

  const canRead = !!story && !!chapter && (canReadFree(chapter, story) || adList.includes(chapter.id));

  // Mỗi lần vào một chương = +1 hot (thoát ra rồi vào lại vẫn tính +1)
  useEffect(() => {
    if (story && chapter && tracked.current !== chapter.id) {
      tracked.current = chapter.id;
      trackHot(story.id, story.authorId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cid]);
  // Điểm đọc chương chỉ tính khi thực sự đọc được nội dung
  useEffect(() => {
    if (story && chapter && canRead) markRead(chapter.id, story.authorId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cid, canRead, currentUser?.id]);

  if (!story || !chapter) return <Navigate to={story ? `/stories/${story.id}` : "/stories"} replace />;

  const comments = commentsFor(chapter.id);

  const afterAd = () => {
    const next = [...adList, chapter.id];
    setAdList(next);
    saveSession("zenith_ad_unlock", next);
    setAdOpen(false);
  };
  const doUnlock = () => {
    const res = unlockWithZnit(chapter, story);
    showToast(res.ok ? t("vip_unlocked") : t(res.error || "rw_not_enough"));
  };

  const submit = (e) => {
    e.preventDefault();
    const pts = addComment(chapter.id, text);
    setText("");
    if (pts > 0) showToast(t("st_points_earned").replace("{n}", pts));
  };

  return (
    <div className="container reader-page">
      <Link to={`/stories/${story.id}`} className="reader-back">← {story.title}</Link>
      <div className="reader-content" style={{ margin: "0 auto" }}>
        <h1>{chapter.title}</h1>
        <p className="text-muted-sm">{t("st_by")} {story.authorName} · {chapter.charCount} {t("st_chars")}</p>
        {canRead ? (
          <div className="reader-text">
            {chapter.content.split("\n").map((p, i) => (p.trim() ? <p key={i}>{p}</p> : null))}
          </div>
        ) : (
          <div className="vip-gate">
            <div className="reader-text vip-teaser">
              <p>{chapter.content.slice(0, 160)}…</p>
            </div>
            <div className="vip-card">
              <span className="vip-badge big">VIP</span>
              <h3>{t("vip_locked_title")}</h3>
              <p>{t("vip_locked_desc")}</p>
              <div className="vip-actions">
                <button className="btn btn-ghost" onClick={() => setAdOpen(true)}>▶ {t("vip_watch_ad")}</button>
                <button className="btn btn-primary" onClick={doUnlock} disabled={!currentUser}>
                  <ZnitIcon size={18} /> {t("vip_unlock_znit").replace("{n}", chapter.vipPrice)}
                </button>
              </div>
              {currentUser ? (
                <p className="text-muted-sm">Znit: {balanceOf(currentUser.id).toLocaleString()}</p>
              ) : (
                <p className="text-muted-sm">{t("vip_login_needed")}</p>
              )}
            </div>
          </div>
        )}
        {adOpen && <AdGate onDone={afterAd} onClose={() => setAdOpen(false)} />}

        <div className="reader-nav">
          {idx > 0 ? (
            <Link className="btn btn-ghost" to={`/stories/${story.id}/chapter/${chapters[idx - 1].id}`}>← {t("prev_chapter")}</Link>
          ) : <span />}
          {currentUser && (
            <button className={`btn btn-ghost ${isLiked("chapter", chapter.id) ? "liked" : ""}`} onClick={() => toggleLike("chapter", chapter.id)}>
              ♥ {likeCount("chapter", chapter.id)}
            </button>
          )}
          {idx < chapters.length - 1 ? (
            <Link className="btn btn-primary" to={`/stories/${story.id}/chapter/${chapters[idx + 1].id}`}>{t("next_chapter")} →</Link>
          ) : <span />}
        </div>

        <section className="comments">
          <h3>{t("st_comments")} ({comments.length})</h3>
          {currentUser ? (
            <form onSubmit={submit} className="comment-form">
              <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("st_comment_ph")} required />
              <div className="comment-form-foot">
                <span className={`text-muted-sm ${text.trim().length >= 50 ? "ok" : ""}`}>{text.trim().length}/50</span>
                <button className="btn btn-primary btn-sm" type="submit">{t("st_post_comment")}</button>
              </div>
            </form>
          ) : (
            <p className="text-muted-sm">{t("st_login_to_interact")}</p>
          )}
          {comments.length === 0 ? (
            <p className="empty-note">{t("st_no_comments")}</p>
          ) : (
            <div className="review-list">
              {comments.map((c) => {
                const u = users.find((x) => x.id === c.userId) || { id: c.userId, name: c.userName };
                return (
                  <div key={c.id} className="review-card comment-card">
                    <UserAvatar user={u} size={38} showBadge />
                    <div>
                      <div className="review-card-head">
                        <strong>{c.userName}</strong>
                        <TierLabel userId={c.userId} />
                        <span className="review-date">{new Date(c.createdAt).toLocaleDateString(lang === "vi" ? "vi-VN" : "en-US")}</span>
                      </div>
                      <p>{c.text}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
