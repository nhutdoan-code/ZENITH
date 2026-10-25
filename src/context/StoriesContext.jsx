import { createContext, useContext, useEffect, useState } from "react";
import { useAuth } from "./AuthContext";
import { usePoints } from "./PointsContext";
import { api, loadLS, refreshKeys, saveLS } from "../utils/storage";
import { uid } from "../utils/helpers";

const StoriesContext = createContext(null);
export const GENRES = ["fantasy", "romance", "mystery", "scifi", "slice", "horror"];
export const MAX_GENRES = 3;
export const VIP_MIN_PRICE = 5;
export const VIP_MAX_PRICE = 100;
export const VIP_DEFAULT_PRICE = 20;

const DAY = 86400000;
// "Ngày" tính theo giờ Việt Nam, khớp với máy chủ
const dayStr = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
const normalizeStories = (list) => list.map((s) => ({ ...s, genres: s.genres || [], cover: s.cover || "" }));
const awardsEvent = (detail = []) => window.dispatchEvent(new CustomEvent("zenith-awards", { detail }));

export function StoriesProvider({ children }) {
  const { currentUser } = useAuth();
  const { hotZnit } = usePoints();
  const [stories, setStories] = useState(() => normalizeStories(loadLS("zenith_stories", [])));
  const [chapters, setChapters] = useState(() => loadLS("zenith_story_chapters", []));
  const [likes, setLikes] = useState(() => loadLS("zenith_story_likes", []));
  const [comments, setComments] = useState(() => loadLS("zenith_story_comments", []));
  const [follows, setFollows] = useState(() => loadLS("zenith_story_follows", []));
  // Do máy chủ tính (chỉ đọc): độ hot, lượt đọc của tôi, chương VIP đã mở
  const [hot, setHot] = useState(() => loadLS("zenith_story_hot", []));
  const [reads, setReads] = useState(() => loadLS("zenith_story_reads", {}));
  const [unlocks, setUnlocks] = useState(() => loadLS("zenith_story_unlocks", []));

  useEffect(() => saveLS("zenith_stories", stories), [stories]);
  useEffect(() => saveLS("zenith_story_chapters", chapters), [chapters]);
  useEffect(() => saveLS("zenith_story_likes", likes), [likes]);
  useEffect(() => saveLS("zenith_story_comments", comments), [comments]);
  useEffect(() => saveLS("zenith_story_follows", follows), [follows]);
  useEffect(() => {
    const onSync = (e) => {
      const k = e.detail.keys;
      if (k.includes("zenith_stories")) setStories(normalizeStories(loadLS("zenith_stories", [])));
      if (k.includes("zenith_story_chapters")) setChapters(loadLS("zenith_story_chapters", []));
      if (k.includes("zenith_story_likes")) setLikes(loadLS("zenith_story_likes", []));
      if (k.includes("zenith_story_comments")) setComments(loadLS("zenith_story_comments", []));
      if (k.includes("zenith_story_follows")) setFollows(loadLS("zenith_story_follows", []));
      if (k.includes("zenith_story_hot")) setHot(loadLS("zenith_story_hot", []));
      if (k.includes("zenith_story_reads")) setReads(loadLS("zenith_story_reads", {}));
      if (k.includes("zenith_story_unlocks")) setUnlocks(loadLS("zenith_story_unlocks", []));
    };
    window.addEventListener("zenith-sync", onSync);
    return () => window.removeEventListener("zenith-sync", onSync);
  }, []);

  const approvedChapters = (storyId) => chapters.filter((c) => c.storyId === storyId && c.status === "approved").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const allChapters = (storyId) => chapters.filter((c) => c.storyId === storyId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const publicStories = stories.filter((s) => approvedChapters(s.id).length > 0);
  const storiesOfAuthor = (authorId) => stories.filter((s) => s.authorId === authorId);

  const cutoff = (days) => dayStr(new Date(Date.now() - DAY * (days - 1)));
  const hotOf = (storyId, days = null) => hot.filter((e) => e.s === storyId && (!days || e.d >= cutoff(days))).reduce((a, e) => a + e.n, 0);
  const authorHot = (authorId, monthPrefix = null) => {
    const ids = new Set(storiesOfAuthor(authorId).map((x) => x.id));
    return hot.filter((e) => ids.has(e.s) && (!monthPrefix || e.d.startsWith(monthPrefix))).reduce((a, e) => a + e.n, 0);
  };
  const hotZnitOf = (authorId, monthPrefix = null) => (authorId === currentUser?.id ? hotZnit(monthPrefix) : 0);
  // Bấm vào đọc truyện = +1 hot (máy chủ ghi nhận; hiển thị ngay, lượt của tác giả không tính)
  const trackHot = (storyId, authorId) => {
    if (currentUser?.id === authorId) return;
    const d = dayStr();
    setHot((prev) => {
      const i = prev.findIndex((e) => e.s === storyId && e.d === d);
      return i === -1 ? [...prev, { s: storyId, d, n: 1 }] : prev.map((e, idx) => (idx === i ? { ...e, n: e.n + 1 } : e));
    });
    if (currentUser) setReads((prev) => ({ ...prev, [currentUser.id]: { ...(prev[currentUser.id] || {}), [storyId]: ((prev[currentUser.id] || {})[storyId] || 0) + 1 } }));
    api(`/stories/${encodeURIComponent(storyId)}/hot`, { method: "POST", body: {} }).catch(() => {});
  };

  const createStory = ({ title, synopsis, genres, cover }) => {
    const story = { id: uid("story"), authorId: currentUser.id, authorName: currentUser.penName || currentUser.name, title: title.trim(), synopsis: synopsis.trim(), genres, cover: cover || "", createdAt: new Date().toISOString(), updatedAt: null };
    setStories((prev) => [story, ...prev]);
    return story;
  };
  const updateStory = (id, { title, synopsis, genres, cover }) =>
    setStories((prev) => prev.map((s) => (s.id === id && s.authorId === currentUser?.id ? { ...s, title: title.trim(), synopsis: synopsis.trim(), genres, cover: cover || "", updatedAt: new Date().toISOString() } : s)));
  const clampPrice = (p) => Math.min(VIP_MAX_PRICE, Math.max(VIP_MIN_PRICE, Number(p) || VIP_DEFAULT_PRICE));
  const addChapter = (storyId, { title, content, vip = false, vipPrice = VIP_DEFAULT_PRICE }) => {
    const ch = { id: uid("chap"), storyId, title: title.trim(), content: content.trim(), status: "pending", rejectReason: "", charCount: content.trim().length, createdAt: new Date().toISOString(), vip: !!vip, vipPrice: clampPrice(vipPrice) };
    setChapters((prev) => [...prev, ch]);
    return ch;
  };
  const resubmitChapter = (id, { title, content, vip, vipPrice }) =>
    setChapters((prev) => prev.map((c) => c.id === id ? { ...c, title: title.trim(), content: content.trim(), charCount: content.trim().length, status: "pending", rejectReason: "", vip: vip ?? c.vip, vipPrice: clampPrice(vipPrice ?? c.vipPrice) } : c));
  const setChapterVip = (id, vip, vipPrice) =>
    setChapters((prev) => prev.map((c) => {
      if (c.id !== id) return c;
      const st = stories.find((x) => x.id === c.storyId);
      return st && st.authorId === currentUser?.id ? { ...c, vip, vipPrice: clampPrice(vipPrice ?? c.vipPrice) } : c;
    }));
  // Quản trị viên kiểm duyệt; máy chủ tự cộng +50 Znit cho tác giả khi chương được duyệt
  const moderateChapter = (id, status, reason = "") => setChapters((prev) => prev.map((c) => (c.id === id ? { ...c, status, rejectReason: reason } : c)));

  const hasUnlocked = (chapterId) => !!currentUser && unlocks.some((u) => u.userId === currentUser.id && u.chapterId === chapterId);
  // Máy chủ chỉ gửi nội dung đầy đủ cho người được phép; chương bị khoá có cờ `locked`
  const canReadFree = (chapter) => !chapter.locked;
  const unlockWithZnit = async (chapter) => {
    if (!currentUser) return { ok: false, error: "vip_login_needed" };
    try {
      await api(`/chapters/${encodeURIComponent(chapter.id)}/unlock`, { method: "POST", body: {} });
      await refreshKeys(["zenith_story_chapters", "zenith_story_unlocks"]);
      awardsEvent();
      return { ok: true };
    } catch (e) { return { ok: false, error: e.code }; }
  };
  // Xem quảng cáo (mô phỏng) → máy chủ trả nội dung để đọc một lần
  const adPass = async (chapterId) => (await api(`/chapters/${encodeURIComponent(chapterId)}/ad-pass`, { method: "POST", body: {} })).content;

  const likeKey = (type, id) => `${type}:${id}`;
  const isLiked = (type, id) => !!currentUser && likes.some((l) => l.userId === currentUser.id && l.key === likeKey(type, id));
  const likeCount = (type, id) => likes.filter((l) => l.key === likeKey(type, id)).length;
  const toggleLike = (type, id) => {
    if (!currentUser) return;
    const key = likeKey(type, id);
    setLikes((prev) => prev.some((l) => l.userId === currentUser.id && l.key === key) ? prev.filter((l) => !(l.userId === currentUser.id && l.key === key)) : [...prev, { userId: currentUser.id, key }]);
  };
  const storyLikeTotal = (storyId) => likeCount("story", storyId) + allChapters(storyId).reduce((s, c) => s + likeCount("chapter", c.id), 0);
  const isFollowing = (authorId) => !!currentUser && follows.some((f) => f.userId === currentUser.id && f.authorId === authorId);
  const followerCount = (authorId) => follows.filter((f) => f.authorId === authorId).length;
  const toggleFollow = (authorId) => {
    if (!currentUser || currentUser.id === authorId) return;
    setFollows((prev) => prev.some((f) => f.userId === currentUser.id && f.authorId === authorId) ? prev.filter((f) => !(f.userId === currentUser.id && f.authorId === authorId)) : [...prev, { userId: currentUser.id, authorId }]);
  };

  const commentsFor = (chapterId) => comments.filter((c) => c.chapterId === chapterId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // Znit thưởng (bình luận từ 50 ký tự) do máy chủ cộng và báo lại qua sự kiện "zenith-awards"
  const addComment = (chapterId, text) => {
    if (!currentUser || !text.trim()) return 0;
    setComments((prev) => [{ id: uid("cmt"), chapterId, userId: currentUser.id, userName: currentUser.name, text: text.trim(), createdAt: new Date().toISOString() }, ...prev]);
    return 0;
  };
  const editComment = (id, text) => {
    if (!currentUser || !text.trim()) return;
    setComments((prev) => prev.map((c) => (c.id === id && c.userId === currentUser.id ? { ...c, text: text.trim(), editedAt: new Date().toISOString() } : c)));
  };
  const deleteComment = (id) => setComments((prev) => prev.filter((c) => c.id !== id));
  // +5 Znit khi đọc một chương (một lần/chương) — máy chủ kiểm tra điều kiện
  const markRead = (chapterId, authorId) => {
    if (!currentUser || currentUser.id === authorId) return;
    api(`/chapters/${encodeURIComponent(chapterId)}/read`, { method: "POST", body: {} })
      .then((r) => { if (r.awards?.length) awardsEvent(r.awards); }).catch(() => {});
  };

  const newestStories = (n = 4) => [...publicStories].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, n);
  const hottestStories = (n = 4, days = null) => [...publicStories].sort((a, b) => hotOf(b.id, days) - hotOf(a.id, days) || hotOf(b.id) - hotOf(a.id)).slice(0, n);
  const recommendFor = (n = 4) => {
    const fallback = { list: hottestStories(n, 7), personalized: false };
    if (!currentUser) return fallback;
    const aff = {};
    const addAff = (story, w) => story && story.genres.forEach((g) => { aff[g] = (aff[g] || 0) + w; });
    const byId = (id) => stories.find((s) => s.id === id);
    likes.filter((l) => l.userId === currentUser.id).forEach((l) => {
      const [type, id] = l.key.split(":");
      if (type === "story") addAff(byId(id), 3);
      else { const ch = chapters.find((c) => c.id === id); if (ch) addAff(byId(ch.storyId), 3); }
    });
    Object.entries(reads[currentUser.id] || {}).forEach(([sid, n]) => addAff(byId(sid), Math.min(n, 5)));
    const followed = new Set(follows.filter((f) => f.userId === currentUser.id).map((f) => f.authorId));
    stories.filter((s) => followed.has(s.authorId)).forEach((s) => addAff(s, 3));
    if (Object.keys(aff).length === 0) return fallback;
    const score = (s) => s.genres.reduce((a, g) => a + (aff[g] || 0), 0) + (followed.has(s.authorId) ? 4 : 0) + hotOf(s.id, 7) * 0.1;
    return { list: publicStories.filter((s) => s.authorId !== currentUser.id).sort((a, b) => score(b) - score(a)).slice(0, n), personalized: true };
  };

  return (
    <StoriesContext.Provider
      value={{
        stories, chapters, publicStories, storiesOfAuthor, approvedChapters, allChapters,
        createStory, updateStory, addChapter, resubmitChapter, moderateChapter, setChapterVip,
        hasUnlocked, canReadFree, unlockWithZnit, adPass, hotZnitOf,
        isLiked, likeCount, toggleLike, storyLikeTotal, isFollowing, followerCount, toggleFollow,
        commentsFor, addComment, editComment, deleteComment, markRead,
        hotOf, authorHot, trackHot, newestStories, hottestStories, recommendFor,
      }}
    >
      {children}
    </StoriesContext.Provider>
  );
}
export function useStories() { return useContext(StoriesContext); }
