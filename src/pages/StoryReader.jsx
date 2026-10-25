import { useEffect, useRef, useState } from "react";
import { Link, useParams, Navigate } from "react-router-dom";
import { useStories } from "../context/StoriesContext";
import { useAuth } from "../context/AuthContext";
import { useLang } from "../context/LangContext";
import { useToast } from "../context/ToastContext";
import UserAvatar, { TierLabel } from "../components/UserAvatar";
import AdGate from "../components/AdGate";
import CommentThread from "../components/CommentThread";
import ZnitIcon from "../components/ZnitIcon";
import { usePoints } from "../context/PointsContext";

export default function StoryReader() {
  const { id, cid } = useParams();
  const { stories, approvedChapters, isLiked, likeCount, toggleLike, commentsFor, addComment, editComment, deleteComment, markRead, trackHot, canReadFree, unlockWithZnit, adPass } = useStories();
  const { balanceOf } = usePoints();
  const { currentUser, users } = useAuth();
  const { t, te, lang } = useLang();
  const { showToast } = useToast();
  const [adOpen, setAdOpen] = useState(false);
  const [adContent, setAdContent] = useState({}); // { [chapterId]: nội dung } — đọc một lần sau khi xem quảng cáo
  const tracked = useRef(null);

  const story = stories.find((s) => s.id === id);
  const chapters = story ? approvedChapters(story.id) : [];
  const idx = chapters.findIndex((c) => c.id === cid);
  const chapter = chapters[idx];

  const canRead = !!story && !!chapter && (canReadFree(chapter) || !!adContent[chapter.id]);
  const bodyText = chapter ? (adContent[chapter.id] ?? chapter.content) : "";

  // Bấm vào đọc truyện = +1 hot cho cả lượt đọc (chuyển chương trong lúc đang đọc không tính thêm;
  // thoát ra rồi vào đọc lại thì +1 lần nữa)
  useEffect(() => {
    if (story && chapter && tracked.current !== story.id) {
      tracked.current = story.id;
      trackHot(story.id, story.authorId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  // Điểm đọc chương chỉ tính khi thực sự đọc được nội dung
  useEffect(() => {
    if (story && chapter && canRead) markRead(chapter.id, story.authorId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cid, canRead, currentUser?.id]);

  if (!story || !chapter) return <Navigate to={story ? `/stories/${story.id}` : "/stories"} replace />;

  const comments = commentsFor(chapter.id);

  const afterAd = async () => {
    try {
      const content = await adPass(chapter.id);
      setAdContent((prev) => ({ ...prev, [chapter.id]: content }));
    } catch { showToast(t("server_error")); }
    setAdOpen(false);
  };
  const doUnlock = async () => {
    const res = await unlockWithZnit(chapter);
    showToast(res.ok ? t("vip_unlocked") : te(res.error));
  };

  return (
    <div className="container reader-page">
      <Link to={`/stories/${story.id}`} className="reader-back">← {story.title}</Link>
      <div className="reader-content" style={{ margin: "0 auto" }}>
        <h1>{chapter.title}</h1>
        <p className="text-muted-sm">{t("st_by")} {story.authorName} · {chapter.charCount} {t("st_chars")}</p>
        {canRead ? (
          <div className="reader-text">
            {bodyText.split("\n").map((p, i) => (p.trim() ? <p key={i}>{p}</p> : null))}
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

        <CommentThread
          comments={comments}
          onAdd={(txt) => addComment(chapter.id, txt)}
          onEdit={editComment}
          onDelete={deleteComment}
          moderatorIds={[story.authorId]}
          rewardHint
        />
      </div>
    </div>
  );
}
