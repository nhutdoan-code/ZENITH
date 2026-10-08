import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useStories, GENRES } from "../context/StoriesContext";
import { useLang } from "../context/LangContext";
import Pagination from "../components/Pagination";

const PAGE_SIZE = 8;

export function storyHue(title) {
  let h = 0;
  for (const ch of title) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

export function StoryCover({ story }) {
  const hue = storyHue(story.title);
  return (
    <div
      className="story-cover"
      style={{ background: `linear-gradient(145deg, hsl(${hue} 55% 28%), hsl(${(hue + 50) % 360} 60% 14%))` }}
    >
      <span>{story.title}</span>
    </div>
  );
}

export default function Stories() {
  const { publicStories, approvedChapters, storyLikeTotal } = useStories();
  const { t } = useLang();
  const [q, setQ] = useState("");
  const [genre, setGenre] = useState("");
  const [page, setPage] = useState(1);

  const filtered = useMemo(
    () =>
      publicStories.filter(
        (s) =>
          (!genre || s.genre === genre) &&
          (!q || `${s.title} ${s.authorName}`.toLowerCase().includes(q.toLowerCase()))
      ),
    [publicStories, q, genre]
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const items = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="container stories-page">
      <p className="eyebrow">{t("nav_stories")}</p>
      <h1>{t("st_title")}</h1>
      <p className="rankings-sub">{t("st_subtitle")}</p>

      <div className="stories-toolbar">
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }}
          placeholder={t("st_search")}
        />
        <select value={genre} onChange={(e) => { setGenre(e.target.value); setPage(1); }}>
          <option value="">{t("st_all_genres")}</option>
          {GENRES.map((g) => (
            <option key={g} value={g}>{t(`genre_${g}`)}</option>
          ))}
        </select>
        <Link to="/author" className="btn btn-outline">✎ {t("st_write_cta")}</Link>
      </div>

      {items.length === 0 ? (
        <p className="empty-note">{t("st_empty")}</p>
      ) : (
        <div className="story-grid">
          {items.map((s) => (
            <Link key={s.id} to={`/stories/${s.id}`} className="story-card">
              <StoryCover story={s} />
              <div className="story-card-body">
                <span className="book-card-category">{t(`genre_${s.genre}`)}</span>
                <h3>{s.title}</h3>
                <p className="book-card-author">{t("st_by")} {s.authorName}</p>
                <p className="story-card-meta">
                  {approvedChapters(s.id).length} {t("st_chapters")} · ♥ {storyLikeTotal(s.id)}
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
