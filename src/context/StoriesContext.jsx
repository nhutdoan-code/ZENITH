import { createContext, useContext, useEffect, useState } from "react";
import { useAuth } from "./AuthContext";
import { usePoints } from "./PointsContext";
import { useMail } from "./MailContext";
import { composeMail } from "../utils/mailTemplates";
import { formatVND, loadLS, saveLS, uid } from "../utils/helpers";

const StoriesContext = createContext(null);

export const GENRES = ["fantasy", "romance", "mystery", "scifi", "slice", "horror"];
export const MAX_GENRES = 3;
export const HOT_VND = 1; // 1 hot = 1₫ (thu nhập ƯỚC TÍNH, chưa phải thanh toán thật)

const NOW = Date.now();
const DAY = 86400000;
const dayStr = (d = new Date()) => d.toISOString().slice(0, 10);
const withChars = (c) => ({ ...c, charCount: c.content.length });

const SEED_STORIES = [
  {
    id: "story_seed_1", authorId: "author_seed", authorName: "Lạc Nhật", title: "Người giữ đèn cuối cùng",
    genres: ["fantasy", "mystery"], cover: "", updatedAt: null,
    synopsis: "Trên một hòn đảo nơi ngọn hải đăng không bao giờ tắt, cô gái trẻ Mai nhận ra ánh sáng ấy đang che giấu một bí mật cổ xưa. (Truyện mẫu do Zenith Books tạo để minh hoạ tính năng.)",
    createdAt: new Date(NOW - DAY * 9).toISOString(),
  },
  {
    id: "story_seed_2", authorId: "author_seed", authorName: "Lạc Nhật", title: "Thư gửi mùa đông",
    genres: ["romance", "slice"], cover: "", updatedAt: null,
    synopsis: "Mỗi tuần, một lá thư không người gửi xuất hiện trong hòm thư của Lan. Cô quyết định viết thư trả lời. (Truyện mẫu.)",
    createdAt: new Date(NOW - DAY * 3).toISOString(),
  },
  {
    id: "story_seed_3", authorId: "author_seed", authorName: "Lạc Nhật", title: "Hồ sơ số mười ba",
    genres: ["mystery", "horror"], cover: "", updatedAt: null,
    synopsis: "Một thám tử về hưu nhận được tập hồ sơ cuối cùng — vụ án duy nhất ông chưa bao giờ dám mở. (Truyện mẫu.)",
    createdAt: new Date(NOW - DAY * 1).toISOString(),
  },
];
const SEED_CHAPTERS = [
  { id: "chap_seed_1", storyId: "story_seed_1", title: "Chương 1 — Ngọn đèn không tắt", status: "approved", rejectReason: "", createdAt: new Date(NOW - DAY * 8).toISOString(),
    content: "Mai đến đảo vào một chiều sương mù. Con thuyền nhỏ chòng chành, và từ xa, ngọn hải đăng vẫn cháy như một vì sao bị giữ lại giữa trần gian.\n\nÔng lão giữ đèn không nói nhiều. Ông chỉ đưa cho cô một chiếc chìa khoá cũ và dặn: 'Đừng bao giờ để lửa nguội.'\n\nĐêm đó, Mai nghe thấy tiếng ai đó thì thầm bên dưới tầng hầm của ngọn tháp." },
  { id: "chap_seed_2", storyId: "story_seed_1", title: "Chương 2 — Tiếng thì thầm dưới tầng hầm", status: "approved", rejectReason: "", createdAt: new Date(NOW - DAY * 7).toISOString(),
    content: "Cánh cửa tầng hầm nặng và lạnh. Khi chiếc chìa khoá xoay, một luồng gió ấm tràn lên, mang theo mùi dầu đèn và mùi của biển.\n\nDưới ấy không phải kho chứa, mà là một căn phòng đầy những ngọn đèn nhỏ, mỗi ngọn mang tên một người từng ra khơi và chưa quay về." },
  { id: "chap_seed_3", storyId: "story_seed_1", title: "Chương 3 — Cái tên thứ một trăm lẻ một (chờ duyệt)", status: "pending", rejectReason: "", createdAt: new Date(NOW - 3600000).toISOString(),
    content: "Mai lướt ngón tay qua những ngọn đèn, và dừng lại ở một ngọn còn trống tên. Chữ trên đế đèn bỗng sáng lên, từ từ hiện ra cái tên của chính cô." },
  { id: "chap_seed_4", storyId: "story_seed_2", title: "Chương 1 — Lá thư đầu tiên", status: "approved", rejectReason: "", createdAt: new Date(NOW - DAY * 3).toISOString(),
    content: "Phong bì màu kem, không tem, không địa chỉ. Lan lật đi lật lại vài lần rồi mới dám mở.\n\n'Hôm nay trời lạnh. Mong bạn nhớ mặc thêm áo.' — chỉ có thế, và một nét chữ nghiêng rất đẹp." },
  { id: "chap_seed_5", storyId: "story_seed_3", title: "Chương 1 — Tập hồ sơ cuối cùng", status: "approved", rejectReason: "", createdAt: new Date(NOW - DAY * 1).toISOString(),
    content: "Tập hồ sơ nằm trên bàn từ sáng, bìa xám, dây buộc đã sờn. Ông Thành nhìn nó đúng như nhìn một người quen cũ mà mình vẫn né tránh.\n\nNgoài cửa sổ, mưa bắt đầu rơi. Ông kéo sợi dây ra." },
].map(withChars);

function seedHot() {
  const plan = [["story_seed_1", 46], ["story_seed_2", 21], ["story_seed_3", 9]];
  const ev = [];
  plan.forEach(([sid, n]) => {
    for (let i = 0; i < n; i++) {
      const d = dayStr(new Date(NOW - DAY * (i % 12)));
      ev.push({ s: sid, k: `seed_${i}|${d}|s:${sid}`, d, v: `seed_${i}` });
    }
  });
  return ev;
}

const normalizeStories = (list) =>
  list.map((s) => ({ ...s, genres: s.genres || (s.genre ? [s.genre] : [GENRES[0]]), cover: s.cover || "" }));
const mergeSeeds = (stored, seeds) => {
  const ids = new Set(stored.map((x) => x.id));
  return [...stored, ...seeds.filter((x) => !ids.has(x.id))];
};

function guestId() {
  let g = loadLS("zenith_visitor", null);
  if (!g) { g = uid("guest"); saveLS("zenith_visitor", g); }
  return g;
}

export function StoriesProvider({ children }) {
  const { currentUser, users } = useAuth();
  const { earn } = usePoints();
  const { sendMail } = useMail();
  const [stories, setStories] = useState(() => normalizeStories(mergeSeeds(loadLS("zenith_stories", []), SEED_STORIES)));
  const [chapters, setChapters] = useState(() => mergeSeeds(loadLS("zenith_story_chapters", []), SEED_CHAPTERS));
  const [likes, setLikes] = useState(() => loadLS("zenith_story_likes", []));
  const [comments, setComments] = useState(() => loadLS("zenith_story_comments", []));
  const [follows, setFollows] = useState(() => loadLS("zenith_story_follows", []));
  const [hot, setHot] = useState(() => loadLS("zenith_story_hot", null) || seedHot());

  useEffect(() => saveLS("zenith_stories", stories), [stories]);
  useEffect(() => saveLS("zenith_story_chapters", chapters), [chapters]);
  useEffect(() => saveLS("zenith_story_likes", likes), [likes]);
  useEffect(() => saveLS("zenith_story_comments", comments), [comments]);
  useEffect(() => saveLS("zenith_story_follows", follows), [follows]);
  useEffect(() => saveLS("zenith_story_hot", hot), [hot]);

  // Đồng bộ "thời gian thực" giữa các tab: lượt hot mới từ tab khác được gộp vào ngay
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== "zenith_story_hot" || !e.newValue) return;
      try {
        const incoming = JSON.parse(e.newValue);
        setHot((prev) => {
          const keys = new Set(prev.map((x) => x.k));
          const extra = incoming.filter((x) => !keys.has(x.k));
          return extra.length ? [...prev, ...extra] : prev;
        });
      } catch { /* bỏ qua */ }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // ---------- truy vấn ----------
  const approvedChapters = (storyId) =>
    chapters.filter((c) => c.storyId === storyId && c.status === "approved").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const allChapters = (storyId) =>
    chapters.filter((c) => c.storyId === storyId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const publicStories = stories.filter((s) => approvedChapters(s.id).length > 0);
  const storiesOfAuthor = (authorId) => stories.filter((s) => s.authorId === authorId);

  // ---------- độ hot ----------
  const cutoff = (days) => dayStr(new Date(Date.now() - DAY * (days - 1)));
  const hotOf = (storyId, days = null) =>
    hot.filter((e) => e.s === storyId && (!days || e.d >= cutoff(days))).length;
  const authorHot = (authorId, monthPrefix = null) => {
    const ids = new Set(storiesOfAuthor(authorId).map((s) => s.id));
    return hot.filter((e) => ids.has(e.s) && (!monthPrefix || e.d.startsWith(monthPrefix))).length;
  };
  // Mỗi người xem chỉ tính 1 hot / mỗi trang (truyện hoặc chương) / ngày; không tính lượt của chính tác giả
  const trackHot = (storyId, chapterId, authorId) => {
    if (currentUser?.id === authorId) return;
    const visitor = currentUser?.id || guestId();
    const d = dayStr();
    const k = `${visitor}|${d}|${chapterId ? `c:${chapterId}` : `s:${storyId}`}`;
    setHot((prev) => (prev.some((e) => e.k === k) ? prev : [...prev, { s: storyId, k, d, v: visitor }]));
  };

  // ---------- tạo / sửa ----------
  const createStory = ({ title, synopsis, genres, cover }) => {
    const story = {
      id: uid("story"), authorId: currentUser.id, authorName: currentUser.penName || currentUser.name,
      title: title.trim(), synopsis: synopsis.trim(), genres, cover: cover || "",
      createdAt: new Date().toISOString(), updatedAt: null,
    };
    setStories((prev) => [story, ...prev]);
    return story;
  };
  const updateStory = (id, { title, synopsis, genres, cover }) =>
    setStories((prev) =>
      prev.map((s) =>
        s.id === id && s.authorId === currentUser?.id
          ? { ...s, title: title.trim(), synopsis: synopsis.trim(), genres, cover: cover || "", updatedAt: new Date().toISOString() }
          : s
      )
    );

  const addChapter = (storyId, { title, content }) => {
    const ch = { id: uid("chap"), storyId, title: title.trim(), content: content.trim(), status: "pending", rejectReason: "", charCount: content.trim().length, createdAt: new Date().toISOString() };
    setChapters((prev) => [...prev, ch]);
    return ch;
  };
  const resubmitChapter = (id, { title, content }) =>
    setChapters((prev) => prev.map((c) => c.id === id ? { ...c, title: title.trim(), content: content.trim(), charCount: content.trim().length, status: "pending", rejectReason: "" } : c));
  const moderateChapter = (id, status, reason = "") => {
    const ch = chapters.find((c) => c.id === id);
    setChapters((prev) => prev.map((c) => (c.id === id ? { ...c, status, rejectReason: reason } : c)));
    if (status === "approved" && ch) {
      const story = stories.find((s) => s.id === ch.storyId);
      if (story) earn(story.authorId, 50, "author", `author:${id}`);
    }
  };

  // ---------- thích / theo dõi / bình luận ----------
  const likeKey = (type, id) => `${type}:${id}`;
  const isLiked = (type, id) => !!currentUser && likes.some((l) => l.userId === currentUser.id && l.key === likeKey(type, id));
  const likeCount = (type, id) => likes.filter((l) => l.key === likeKey(type, id)).length;
  const toggleLike = (type, id) => {
    if (!currentUser) return;
    const key = likeKey(type, id);
    setLikes((prev) => prev.some((l) => l.userId === currentUser.id && l.key === key)
      ? prev.filter((l) => !(l.userId === currentUser.id && l.key === key))
      : [...prev, { userId: currentUser.id, key }]);
  };
  const storyLikeTotal = (storyId) => likeCount("story", storyId) + allChapters(storyId).reduce((s, c) => s + likeCount("chapter", c.id), 0);

  const isFollowing = (authorId) => !!currentUser && follows.some((f) => f.userId === currentUser.id && f.authorId === authorId);
  const followerCount = (authorId) => follows.filter((f) => f.authorId === authorId).length;
  const toggleFollow = (authorId) => {
    if (!currentUser || currentUser.id === authorId) return;
    setFollows((prev) => prev.some((f) => f.userId === currentUser.id && f.authorId === authorId)
      ? prev.filter((f) => !(f.userId === currentUser.id && f.authorId === authorId))
      : [...prev, { userId: currentUser.id, authorId }]);
  };

  const commentsFor = (chapterId) => comments.filter((c) => c.chapterId === chapterId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const addComment = (chapterId, text) => {
    if (!currentUser || !text.trim()) return 0;
    setComments((prev) => [{ id: uid("cmt"), chapterId, userId: currentUser.id, userName: currentUser.name, text: text.trim(), createdAt: new Date().toISOString() }, ...prev]);
    if (text.trim().length >= 50 && earn(currentUser.id, 10, "comment", `comment:${chapterId}`)) return 10;
    return 0;
  };
  const markRead = (chapterId, authorId) => {
    if (!currentUser || currentUser.id === authorId) return;
    earn(currentUser.id, 5, "read", `read:${chapterId}`);
  };

  // ---------- Thế giới truyện: mới / hot / dành cho bạn ----------
  const newestStories = (n = 4) =>
    [...publicStories].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, n);
  const hottestStories = (n = 4, days = null) =>
    [...publicStories].sort((a, b) => hotOf(b.id, days) - hotOf(a.id, days) || hotOf(b.id) - hotOf(a.id)).slice(0, n);

  // Gợi ý cá nhân hoá theo thể loại người dùng đã thích / đọc / theo dõi tác giả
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
    hot.filter((e) => e.v === currentUser.id).forEach((e) => addAff(byId(e.s), 1));
    const followed = new Set(follows.filter((f) => f.userId === currentUser.id).map((f) => f.authorId));
    stories.filter((s) => followed.has(s.authorId)).forEach((s) => addAff(s, 3));
    if (Object.keys(aff).length === 0) return fallback;
    const score = (s) => s.genres.reduce((a, g) => a + (aff[g] || 0), 0) + (followed.has(s.authorId) ? 4 : 0) + hotOf(s.id, 7) * 0.1;
    const list = publicStories.filter((s) => s.authorId !== currentUser.id).sort((a, b) => score(b) - score(a)).slice(0, n);
    return { list, personalized: true };
  };

  // ---------- Báo cáo thu nhập ước tính gửi vào ngày 1 hằng tháng (mô phỏng khi tác giả mở app) ----------
  useEffect(() => {
    if (!currentUser || currentUser.authorStatus !== "approved") return;
    const now = new Date();
    const curMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const markerKey = `zenith_stmt_${currentUser.id}`;
    if (loadLS(markerKey, null) === curMonth) return;
    saveLS(markerKey, curMonth);
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, "0")}`;
    const myIds = new Set(stories.filter((s) => s.authorId === currentUser.id).map((s) => s.id));
    const monthHot = hot.filter((e) => myIds.has(e.s) && e.d.startsWith(prevMonth)).length;
    const live = users.find((u) => u.id === currentUser.id);
    const profile = live?.authorProfile || {};
    const mail = composeMail(profile.lang || "vi", "stmt", {
      name: profile.fullName || currentUser.name,
      month: `${String(prevDate.getMonth() + 1).padStart(2, "0")}/${prevDate.getFullYear()}`,
      hot: monthHot,
      amount: formatVND(monthHot * HOT_VND),
    });
    sendMail({ userId: currentUser.id, to: profile.contactEmail || currentUser.email, ...mail });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, currentUser?.authorStatus]);

  return (
    <StoriesContext.Provider
      value={{
        stories, chapters, publicStories, storiesOfAuthor, approvedChapters, allChapters,
        createStory, updateStory, addChapter, resubmitChapter, moderateChapter,
        isLiked, likeCount, toggleLike, storyLikeTotal,
        isFollowing, followerCount, toggleFollow,
        commentsFor, addComment, markRead,
        hotOf, authorHot, trackHot, newestStories, hottestStories, recommendFor,
      }}
    >
      {children}
    </StoriesContext.Provider>
  );
}

export function useStories() {
  return useContext(StoriesContext);
}
