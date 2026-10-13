import { createContext, useContext, useEffect, useState } from "react";
import { useAuth } from "./AuthContext";
import { usePoints } from "./PointsContext";
import { useMail } from "./MailContext";
import { composeMail } from "../utils/mailTemplates";
import { loadLS, saveLS, uid } from "../utils/helpers";
import { HOT_ZNIT_DAILY_CAP } from "./PointsContext";

const StoriesContext = createContext(null);

export const GENRES = ["fantasy", "romance", "mystery", "scifi", "slice", "horror"];
export const MAX_GENRES = 3;
export const VIP_MIN_PRICE = 5;
export const VIP_MAX_PRICE = 100;
export const VIP_DEFAULT_PRICE = 20;

const NOW = Date.now();
const DAY = 86400000;
const dayStr = (d = new Date()) => d.toISOString().slice(0, 10);
const withChars = (c) => ({ ...c, charCount: c.content.length, vip: !!c.vip, vipPrice: c.vipPrice || 20 });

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

// Độ hot lưu dạng gộp theo (truyện, ngày): { s: storyId, d: "YYYY-MM-DD", n: số lượt vào chương }
function seedHot() {
  const plan = [["story_seed_1", 46], ["story_seed_2", 21], ["story_seed_3", 9]];
  const out = [];
  plan.forEach(([sid, total]) => {
    for (let i = 0; i < 12; i++) out.push({ s: sid, d: dayStr(new Date(NOW - DAY * i)), n: Math.max(1, Math.round(total / 12)) });
  });
  return out;
}
// Chuyển dữ liệu hot cũ (từng sự kiện) sang dạng gộp
function normalizeHot(list) {
  if (!Array.isArray(list)) return seedHot();
  if (!list.some((e) => e.k)) return list;
  const map = {};
  list.forEach((e) => { const key = `${e.s}|${e.d}`; map[key] = (map[key] || 0) + 1; });
  return Object.entries(map).map(([k, n]) => { const [sid, d] = k.split("|"); return { s: sid, d, n }; });
}
const mergeHot = (a, b) => {
  const map = {};
  [...a, ...b].forEach((e) => { const k = `${e.s}|${e.d}`; map[k] = Math.max(map[k]?.n || 0, e.n); map[k] = { s: e.s, d: e.d, n: map[k] }; });
  return Object.values(map);
};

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
  const { earn, transfer, ledger } = usePoints();
  const { sendMail } = useMail();
  const [stories, setStories] = useState(() => normalizeStories(mergeSeeds(loadLS("zenith_stories", []), SEED_STORIES)));
  const [chapters, setChapters] = useState(() => mergeSeeds(loadLS("zenith_story_chapters", []), SEED_CHAPTERS));
  const [likes, setLikes] = useState(() => loadLS("zenith_story_likes", []));
  const [comments, setComments] = useState(() => loadLS("zenith_story_comments", []));
  const [follows, setFollows] = useState(() => loadLS("zenith_story_follows", []));
  const [hot, setHot] = useState(() => normalizeHot(loadLS("zenith_story_hot", null)));
  const [reads, setReads] = useState(() => loadLS("zenith_story_reads", {})); // { userId: { storyId: số chương đã vào } }
  const [unlocks, setUnlocks] = useState(() => loadLS("zenith_story_unlocks", [])); // [{userId, chapterId}] — chương VIP đã mở vĩnh viễn

  useEffect(() => saveLS("zenith_stories", stories), [stories]);
  useEffect(() => saveLS("zenith_story_chapters", chapters), [chapters]);
  useEffect(() => saveLS("zenith_story_likes", likes), [likes]);
  useEffect(() => saveLS("zenith_story_comments", comments), [comments]);
  useEffect(() => saveLS("zenith_story_follows", follows), [follows]);
  useEffect(() => saveLS("zenith_story_hot", hot), [hot]);
  useEffect(() => saveLS("zenith_story_reads", reads), [reads]);
  useEffect(() => saveLS("zenith_story_unlocks", unlocks), [unlocks]);

  // Đồng bộ gần "thời gian thực": thay đổi từ tab/trình duyệt khác (qua DB hoặc localStorage) được gộp vào ngay
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== "zenith_story_hot" || !e.newValue) return;
      try { setHot((prev) => mergeHot(prev, normalizeHot(JSON.parse(e.newValue)))); } catch { /* bỏ qua */ }
    };
    const onSync = (e) => {
      const k = e.detail.keys;
      if (k.includes("zenith_story_hot")) setHot((prev) => mergeHot(prev, normalizeHot(loadLS("zenith_story_hot", []))));
      if (k.includes("zenith_stories")) setStories(normalizeStories(loadLS("zenith_stories", [])));
      if (k.includes("zenith_story_chapters")) setChapters(loadLS("zenith_story_chapters", []));
      if (k.includes("zenith_story_likes")) setLikes(loadLS("zenith_story_likes", []));
      if (k.includes("zenith_story_comments")) setComments(loadLS("zenith_story_comments", []));
      if (k.includes("zenith_story_follows")) setFollows(loadLS("zenith_story_follows", []));
      if (k.includes("zenith_story_unlocks")) setUnlocks(loadLS("zenith_story_unlocks", []));
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("zenith-sync", onSync);
    return () => { window.removeEventListener("storage", onStorage); window.removeEventListener("zenith-sync", onSync); };
  }, []);

  // ---------- truy vấn ----------
  const approvedChapters = (storyId) =>
    chapters.filter((c) => c.storyId === storyId && c.status === "approved").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const allChapters = (storyId) =>
    chapters.filter((c) => c.storyId === storyId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const publicStories = stories.filter((s) => approvedChapters(s.id).length > 0);
  const storiesOfAuthor = (authorId) => stories.filter((s) => s.authorId === authorId);

  // ---------- độ hot ----------
  // Mỗi lần một người vào đọc chương = +1 hot (không giới hạn, thoát ra rồi vào lại vẫn +1).
  // Lượt của chính tác giả không tính.
  const cutoff = (days) => dayStr(new Date(Date.now() - DAY * (days - 1)));
  const hotOf = (storyId, days = null) =>
    hot.filter((e) => e.s === storyId && (!days || e.d >= cutoff(days))).reduce((a, e) => a + e.n, 0);
  const authorHot = (authorId, monthPrefix = null) => {
    const ids = new Set(storiesOfAuthor(authorId).map((x) => x.id));
    return hot.filter((e) => ids.has(e.s) && (!monthPrefix || e.d.startsWith(monthPrefix))).reduce((a, e) => a + e.n, 0);
  };
  const hotZnitOf = (authorId, monthPrefix = null) =>
    ledger
      .filter((l) => l.userId === authorId && l.reason === "hot" && (!monthPrefix || l.createdAt.startsWith(monthPrefix)))
      .reduce((a, l) => a + l.delta, 0);
  const trackHot = (storyId, authorId) => {
    if (currentUser?.id === authorId) return;
    const d = dayStr();
    setHot((prev) => {
      const i = prev.findIndex((e) => e.s === storyId && e.d === d);
      if (i === -1) return [...prev, { s: storyId, d, n: 1 }];
      return prev.map((e, idx) => (idx === i ? { ...e, n: e.n + 1 } : e));
    });
    if (currentUser) setReads((prev) => ({ ...prev, [currentUser.id]: { ...(prev[currentUser.id] || {}), [storyId]: ((prev[currentUser.id] || {})[storyId] || 0) + 1 } }));
    // Tác giả nhận Znit theo độ hot: 1 hot = 1 Znit (có trần mỗi ngày để chống tài khoản ảo)
    earn(authorId, 1, "hot", null, HOT_ZNIT_DAILY_CAP);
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

  const clampPrice = (p) => Math.min(VIP_MAX_PRICE, Math.max(VIP_MIN_PRICE, Number(p) || VIP_DEFAULT_PRICE));
  const addChapter = (storyId, { title, content, vip = false, vipPrice = VIP_DEFAULT_PRICE }) => {
    const ch = { id: uid("chap"), storyId, title: title.trim(), content: content.trim(), status: "pending", rejectReason: "", charCount: content.trim().length, createdAt: new Date().toISOString(), vip: !!vip, vipPrice: clampPrice(vipPrice) };
    setChapters((prev) => [...prev, ch]);
    return ch;
  };
  const resubmitChapter = (id, { title, content, vip, vipPrice }) =>
    setChapters((prev) => prev.map((c) => c.id === id ? { ...c, title: title.trim(), content: content.trim(), charCount: content.trim().length, status: "pending", rejectReason: "", vip: vip ?? c.vip, vipPrice: clampPrice(vipPrice ?? c.vipPrice) } : c));
  // Tác giả bật/tắt VIP và đặt giá (Znit) cho chương của chính mình
  const setChapterVip = (id, vip, vipPrice) =>
    setChapters((prev) => prev.map((c) => {
      if (c.id !== id) return c;
      const st = stories.find((x) => x.id === c.storyId);
      if (!st || st.authorId !== currentUser?.id) return c;
      return { ...c, vip, vipPrice: clampPrice(vipPrice ?? c.vipPrice) };
    }));

  // ---------- Chương VIP ----------
  const hasUnlocked = (chapterId) => !!currentUser && unlocks.some((u) => u.userId === currentUser.id && u.chapterId === chapterId);
  const canReadFree = (chapter, story) =>
    !chapter.vip || currentUser?.id === story.authorId || currentUser?.role === "admin" || hasUnlocked(chapter.id);
  // Mở vĩnh viễn bằng Znit — Znit chuyển cho tác giả theo tỉ lệ 1:1
  const unlockWithZnit = (chapter, story) => {
    if (!currentUser) return { ok: false, error: "vip_login_needed" };
    if (hasUnlocked(chapter.id)) return { ok: true };
    const price = chapter.vipPrice || VIP_DEFAULT_PRICE;
    const res = transfer(currentUser.id, story.authorId, price, "vip_unlock", "vip_income", `vip:${chapter.id}:${currentUser.id}`);
    if (!res.ok) return res;
    setUnlocks((prev) => [...prev, { userId: currentUser.id, chapterId: chapter.id }]);
    return { ok: true };
  };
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
  // Sửa bình luận của chính mình; xoá: chủ bình luận, tác giả truyện hoặc quản trị viên
  const editComment = (id, text) => {
    if (!currentUser || !text.trim()) return;
    setComments((prev) => prev.map((c) => (c.id === id && c.userId === currentUser.id ? { ...c, text: text.trim(), editedAt: new Date().toISOString() } : c)));
  };
  const deleteComment = (id) => {
    if (!currentUser) return;
    const c = comments.find((x) => x.id === id);
    if (!c) return;
    const ch = chapters.find((x) => x.id === c.chapterId);
    const st = ch && stories.find((x) => x.id === ch.storyId);
    if (c.userId === currentUser.id || currentUser.role === "admin" || st?.authorId === currentUser.id) {
      setComments((prev) => prev.filter((x) => x.id !== id));
    }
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
    Object.entries(reads[currentUser.id] || {}).forEach(([sid, n]) => addAff(byId(sid), Math.min(n, 5)));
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
    const monthHot = hot.filter((e) => myIds.has(e.s) && e.d.startsWith(prevMonth)).reduce((a, e) => a + e.n, 0);
    const live = users.find((u) => u.id === currentUser.id);
    const profile = live?.authorProfile || {};
    const znit = ledger
      .filter((l) => l.userId === currentUser.id && l.reason === "hot" && l.createdAt.startsWith(prevMonth))
      .reduce((a, l) => a + l.delta, 0);
    const mail = composeMail(profile.lang || "vi", "stmt", {
      name: profile.fullName || currentUser.name,
      month: `${String(prevDate.getMonth() + 1).padStart(2, "0")}/${prevDate.getFullYear()}`,
      hot: monthHot,
      znit,
      site: "Zenith Books",
    });
    sendMail({ userId: currentUser.id, to: profile.contactEmail || currentUser.email, ...mail });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, currentUser?.authorStatus]);

  return (
    <StoriesContext.Provider
      value={{
        stories, chapters, publicStories, storiesOfAuthor, approvedChapters, allChapters,
        createStory, updateStory, addChapter, resubmitChapter, moderateChapter, setChapterVip,
        hasUnlocked, canReadFree, unlockWithZnit, hotZnitOf,
        isLiked, likeCount, toggleLike, storyLikeTotal,
        isFollowing, followerCount, toggleFollow,
        commentsFor, addComment, editComment, deleteComment, markRead,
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
