import { createContext, useContext, useEffect, useState } from "react";
import { useAuth } from "./AuthContext";
import { usePoints } from "./PointsContext";
import { loadLS, saveLS, uid } from "../utils/helpers";

const StoriesContext = createContext(null);

export const GENRES = ["fantasy", "romance", "mystery", "scifi", "slice", "horror"];

const NOW = Date.now();
const SEED_STORIES = [
  {
    id: "story_seed_1",
    authorId: "author_seed",
    authorName: "Lạc Nhật",
    title: "Người giữ đèn cuối cùng",
    genre: "fantasy",
    synopsis:
      "Trên một hòn đảo nơi ngọn hải đăng không bao giờ tắt, cô gái trẻ Mai nhận ra ánh sáng ấy đang che giấu một bí mật cổ xưa. (Truyện mẫu do Zenith Books tạo để minh hoạ tính năng.)",
    createdAt: new Date(NOW - 86400000 * 5).toISOString(),
  },
];
const SEED_CHAPTERS = [
  {
    id: "chap_seed_1",
    storyId: "story_seed_1",
    title: "Chương 1 — Ngọn đèn không tắt",
    content:
      "Mai đến đảo vào một chiều sương mù. Con thuyền nhỏ chòng chành, và từ xa, ngọn hải đăng vẫn cháy như một vì sao bị giữ lại giữa trần gian.\n\nÔng lão giữ đèn không nói nhiều. Ông chỉ đưa cho cô một chiếc chìa khoá cũ và dặn: 'Đừng bao giờ để lửa nguội.'\n\nĐêm đó, Mai nghe thấy tiếng ai đó thì thầm bên dưới tầng hầm của ngọn tháp.",
    status: "approved",
    rejectReason: "",
    charCount: 0,
    createdAt: new Date(NOW - 86400000 * 4).toISOString(),
  },
  {
    id: "chap_seed_2",
    storyId: "story_seed_1",
    title: "Chương 2 — Tiếng thì thầm dưới tầng hầm",
    content:
      "Cánh cửa tầng hầm nặng và lạnh. Khi chiếc chìa khoá xoay, một luồng gió ấm tràn lên, mang theo mùi dầu đèn và mùi của biển.\n\nDưới ấy không phải kho chứa, mà là một căn phòng đầy những ngọn đèn nhỏ, mỗi ngọn mang tên một người từng ra khơi và chưa quay về.",
    status: "approved",
    rejectReason: "",
    charCount: 0,
    createdAt: new Date(NOW - 86400000 * 3).toISOString(),
  },
  {
    id: "chap_seed_3",
    storyId: "story_seed_1",
    title: "Chương 3 — Cái tên thứ một trăm lẻ một (chờ duyệt)",
    content:
      "Mai lướt ngón tay qua những ngọn đèn, và dừng lại ở một ngọn còn trống tên. Chữ trên đế đèn bỗng sáng lên, từ từ hiện ra cái tên của chính cô.",
    status: "pending",
    rejectReason: "",
    charCount: 0,
    createdAt: new Date(NOW - 3600000).toISOString(),
  },
].map((c) => ({ ...c, charCount: c.content.length }));

export function StoriesProvider({ children }) {
  const { currentUser } = useAuth();
  const { earn } = usePoints();
  const [stories, setStories] = useState(() => loadLS("zenith_stories", SEED_STORIES));
  const [chapters, setChapters] = useState(() => loadLS("zenith_story_chapters", SEED_CHAPTERS));
  const [likes, setLikes] = useState(() => loadLS("zenith_story_likes", []));
  const [comments, setComments] = useState(() => loadLS("zenith_story_comments", []));
  const [follows, setFollows] = useState(() => loadLS("zenith_story_follows", []));

  useEffect(() => saveLS("zenith_stories", stories), [stories]);
  useEffect(() => saveLS("zenith_story_chapters", chapters), [chapters]);
  useEffect(() => saveLS("zenith_story_likes", likes), [likes]);
  useEffect(() => saveLS("zenith_story_comments", comments), [comments]);
  useEffect(() => saveLS("zenith_story_follows", follows), [follows]);

  const approvedChapters = (storyId) =>
    chapters.filter((c) => c.storyId === storyId && c.status === "approved").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const allChapters = (storyId) =>
    chapters.filter((c) => c.storyId === storyId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  // Truyện chỉ hiển thị công khai khi có ít nhất 1 chương đã được duyệt
  const publicStories = stories.filter((s) => approvedChapters(s.id).length > 0);
  const storiesOfAuthor = (authorId) => stories.filter((s) => s.authorId === authorId);

  const createStory = ({ title, synopsis, genre }) => {
    const story = {
      id: uid("story"),
      authorId: currentUser.id,
      authorName: currentUser.penName || currentUser.name,
      title: title.trim(),
      synopsis: synopsis.trim(),
      genre,
      createdAt: new Date().toISOString(),
    };
    setStories((prev) => [story, ...prev]);
    return story;
  };

  const addChapter = (storyId, { title, content }) => {
    const ch = {
      id: uid("chap"),
      storyId,
      title: title.trim(),
      content: content.trim(),
      status: "pending",
      rejectReason: "",
      charCount: content.trim().length,
      createdAt: new Date().toISOString(),
    };
    setChapters((prev) => [...prev, ch]);
    return ch;
  };

  // Sửa chương bị từ chối rồi gửi duyệt lại
  const resubmitChapter = (id, { title, content }) =>
    setChapters((prev) =>
      prev.map((c) =>
        c.id === id
          ? { ...c, title: title.trim(), content: content.trim(), charCount: content.trim().length, status: "pending", rejectReason: "" }
          : c
      )
    );

  // Admin kiểm duyệt từng chương
  const moderateChapter = (id, status, reason = "") => {
    const ch = chapters.find((c) => c.id === id);
    setChapters((prev) => prev.map((c) => (c.id === id ? { ...c, status, rejectReason: reason } : c)));
    if (status === "approved" && ch) {
      const story = stories.find((s) => s.id === ch.storyId);
      if (story) earn(story.authorId, 50, "author", `author:${id}`);
    }
  };

  const likeKey = (type, targetId) => `${type}:${targetId}`;
  const isLiked = (type, targetId) =>
    !!currentUser && likes.some((l) => l.userId === currentUser.id && l.key === likeKey(type, targetId));
  const likeCount = (type, targetId) => likes.filter((l) => l.key === likeKey(type, targetId)).length;
  const toggleLike = (type, targetId) => {
    if (!currentUser) return;
    const key = likeKey(type, targetId);
    setLikes((prev) =>
      prev.some((l) => l.userId === currentUser.id && l.key === key)
        ? prev.filter((l) => !(l.userId === currentUser.id && l.key === key))
        : [...prev, { userId: currentUser.id, key }]
    );
  };
  const storyLikeTotal = (storyId) =>
    likeCount("story", storyId) + allChapters(storyId).reduce((s, c) => s + likeCount("chapter", c.id), 0);

  const isFollowing = (authorId) => !!currentUser && follows.some((f) => f.userId === currentUser.id && f.authorId === authorId);
  const followerCount = (authorId) => follows.filter((f) => f.authorId === authorId).length;
  const toggleFollow = (authorId) => {
    if (!currentUser || currentUser.id === authorId) return;
    setFollows((prev) =>
      prev.some((f) => f.userId === currentUser.id && f.authorId === authorId)
        ? prev.filter((f) => !(f.userId === currentUser.id && f.authorId === authorId))
        : [...prev, { userId: currentUser.id, authorId }]
    );
  };

  const commentsFor = (chapterId) =>
    comments.filter((c) => c.chapterId === chapterId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // Trả về số điểm nhận được (comment >= 50 ký tự được thưởng, mỗi chương 1 lần)
  const addComment = (chapterId, text) => {
    if (!currentUser || !text.trim()) return 0;
    setComments((prev) => [
      { id: uid("cmt"), chapterId, userId: currentUser.id, userName: currentUser.name, text: text.trim(), createdAt: new Date().toISOString() },
      ...prev,
    ]);
    if (text.trim().length >= 50 && earn(currentUser.id, 10, "comment", `comment:${chapterId}`)) return 10;
    return 0;
  };

  const markRead = (chapterId, authorId) => {
    if (!currentUser || currentUser.id === authorId) return;
    earn(currentUser.id, 5, "read", `read:${chapterId}`);
  };

  return (
    <StoriesContext.Provider
      value={{
        stories, chapters, publicStories, storiesOfAuthor, approvedChapters, allChapters,
        createStory, addChapter, resubmitChapter, moderateChapter,
        isLiked, likeCount, toggleLike, storyLikeTotal,
        isFollowing, followerCount, toggleFollow,
        commentsFor, addComment, markRead,
      }}
    >
      {children}
    </StoriesContext.Provider>
  );
}

export function useStories() {
  return useContext(StoriesContext);
}
