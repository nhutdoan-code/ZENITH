import { createContext, useContext, useEffect, useState } from "react";
import { useAuth } from "./AuthContext";
import { estimateDuration } from "../utils/tts";
import { loadLS, saveLS, uid } from "../utils/helpers";
import { api } from "../utils/storage";

// Sách nói: CHỈ quản trị viên đăng tải (âm thanh khó kiểm soát hơn văn bản nên không mở cho cộng đồng).
const AudioContext = createContext(null);

export function AudioProvider({ children }) {
  const { currentUser } = useAuth();
  const [books, setBooks] = useState(() => loadLS("zenith_audiobooks", []));
  const [likes, setLikes] = useState(() => loadLS("zenith_audio_likes", []));
  const [comments, setComments] = useState(() => loadLS("zenith_audio_comments", []));

  useEffect(() => saveLS("zenith_audiobooks", books), [books]);
  useEffect(() => saveLS("zenith_audio_likes", likes), [likes]);
  useEffect(() => saveLS("zenith_audio_comments", comments), [comments]);
  useEffect(() => {
    const onSync = (e) => {
      const k = e.detail.keys;
      if (k.includes("zenith_audiobooks")) setBooks(loadLS("zenith_audiobooks", []));
      if (k.includes("zenith_audio_likes")) setLikes(loadLS("zenith_audio_likes", []));
      if (k.includes("zenith_audio_comments")) setComments(loadLS("zenith_audio_comments", []));
    };
    window.addEventListener("zenith-sync", onSync);
    return () => window.removeEventListener("zenith-sync", onSync);
  }, []);

  const isAdmin = currentUser?.role === "admin";
  const totalDuration = (b) => b.parts.reduce((s, p) => s + (p.durationSec || 0), 0);

  // ----- quản trị (chỉ admin) -----
  const saveAudiobook = (data) => {
    if (!isAdmin) return null;
    const clean = { ...data, parts: data.parts.map((p) => ({ ...p, id: p.id || uid("ap"), durationSec: p.durationSec || estimateDuration(p.text || "", p.rate)  })) };
    if (data.id) {
      setBooks((prev) => prev.map((b) => (b.id === data.id ? { ...b, ...clean } : b)));
      return data.id;
    }
    const nb = { ...clean, id: uid("audio"), plays: 0, createdAt: new Date().toISOString() };
    setBooks((prev) => [nb, ...prev]);
    return nb.id;
  };
  const deleteAudiobook = (id) => isAdmin && setBooks((prev) => prev.filter((b) => b.id !== id));
  // Lượt nghe do máy chủ đếm; hiển thị tăng ngay trên giao diện
  const addPlay = (id) => {
    setBooks((prev) => prev.map((b) => (b.id === id ? { ...b, plays: (b.plays || 0) + 1 } : b)));
    api(`/audio/${encodeURIComponent(id)}/play`, { method: "POST", body: {} }).catch(() => {});
  };

  // ----- thích -----
  const isLiked = (id) => !!currentUser && likes.some((l) => l.userId === currentUser.id && l.bookId === id);
  const likeCount = (id) => likes.filter((l) => l.bookId === id).length;
  const toggleLike = (id) => {
    if (!currentUser) return;
    setLikes((prev) =>
      prev.some((l) => l.userId === currentUser.id && l.bookId === id)
        ? prev.filter((l) => !(l.userId === currentUser.id && l.bookId === id))
        : [...prev, { userId: currentUser.id, bookId: id }]
    );
  };

  // ----- bình luận (đăng / sửa / xoá) -----
  const commentsFor = (id) => comments.filter((c) => c.bookId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const addComment = (id, text) => {
    if (!currentUser || !text.trim()) return 0;
    setComments((prev) => [{ id: uid("acmt"), bookId: id, userId: currentUser.id, userName: currentUser.name, text: text.trim(), createdAt: new Date().toISOString() }, ...prev]);
    return 0;
  };
  const editComment = (id, text) => {
    if (!currentUser || !text.trim()) return;
    setComments((prev) => prev.map((c) => (c.id === id && c.userId === currentUser.id ? { ...c, text: text.trim(), editedAt: new Date().toISOString() } : c)));
  };
  const deleteComment = (id) => {
    if (!currentUser) return;
    setComments((prev) => prev.filter((c) => !(c.id === id && (c.userId === currentUser.id || isAdmin))));
  };

  return (
    <AudioContext.Provider
      value={{ books, totalDuration, saveAudiobook, deleteAudiobook, addPlay, isLiked, likeCount, toggleLike, commentsFor, addComment, editComment, deleteComment }}
    >
      {children}
    </AudioContext.Provider>
  );
}

export function useAudio() {
  return useContext(AudioContext);
}
