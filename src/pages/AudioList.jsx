import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAudio } from "../context/AudioContext";
import { GENRES } from "../context/StoriesContext";
import { useLang } from "../context/LangContext";
import { useAuth } from "../context/AuthContext";
import Pagination from "../components/Pagination";
import { StoryCover, GenreChips } from "./Stories";
import { fmtTime } from "../utils/tts";

const PAGE_SIZE = 8;

export default function AudioList() {
  const { books, totalDuration, likeCount } = useAudio();
  const { t } = useLang();
  const { currentUser } = useAuth();
  const [q, setQ] = useState("");
  const [genre, setGenre] = useState("");
  const [page, setPage] = useState(1);

  const filtered = useMemo(
    () => books.filter((b) => (!genre || b.genres.includes(genre)) && (!q || `${b.title} ${b.writer}`.toLowerCase().includes(q.toLowerCase()))),
    [books, q, genre]
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const items = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="container stories-page">
      <p className="eyebrow">{t("nav_audio")}</p>
      <h1>{t("audio_title")}</h1>
      <p className="rankings-sub">{t("audio_subtitle")}</p>

      <div className="stories-toolbar">
        {currentUser?.role === "admin" && (
          <Link to="/admin/audio?new=1" className="btn btn-primary">+ {t("aud_add")}</Link>
        )}
        <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder={t("audio_search")} />
        <select value={genre} onChange={(e) => { setGenre(e.target.value); setPage(1); }}>
          <option value="">{t("st_all_genres")}</option>
          {GENRES.map((g) => (<option key={g} value={g}>{t(`genre_${g}`)}</option>))}
        </select>
      </div>

      {items.length === 0 ? (
        <p className="empty-note">{t("audio_empty")}</p>
      ) : (
        <div className="story-grid">
          {items.map((b) => (
            <Link key={b.id} to={`/audio/${b.id}`} className="story-card audio-card">
              <div className="audio-cover">
                <StoryCover story={b} />
                <span className="audio-badge">AUDIO</span>
              </div>
              <div className="story-card-body">
                <GenreChips genres={b.genres} max={2} />
                <h3>{b.title}</h3>
                <p className="book-card-author">{t("st_by")} {b.writer}</p>
                <p className="story-card-meta">
                  {b.parts.length} {t("audio_parts")} · {fmtTime(totalDuration(b))} · ♥ {likeCount(b.id)}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
      <Pagination page={page} totalPages={totalPages} onChange={setPage} />
    </div>
  );
}
