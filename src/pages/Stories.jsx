import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useStories, GENRES } from "../context/StoriesContext";
import { useLang } from "../context/LangContext";
import FaqHint from "../components/FaqHint";
import Pagination from "../components/Pagination";

const PAGE_SIZE = 8;

export function storyHue(title) {
  let h = 0;
  for (const ch of title) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

export function StoryCover({ story }) {
  if (story.cover) {
    return (
      <div className="story-cover has-img">
        <img src={story.cover} alt={story.title} />
      </div>
    );
  }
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

export function GenreChips({ genres, max = 3 }) {
  const { t } = useLang();
  return (
    <span className="genre-chips">
      {genres.slice(0, max).map((g) => (
        <span key={g} className="genre-chip">{t(`genre_${g}`)}</span>
      ))}
    </span>
  );
}

export function StoryCard({ story }) {
  const { approvedChapters, storyLikeTotal, hotOf } = useStories();
  const { t } = useLang();
  return (
    <Link to={`/stories/${story.id}`} className="story-card">
      <StoryCover story={story} />
      <div className="story-card-body">
        <GenreChips genres={story.genres} max={2} />
        <h3>{story.title}</h3>
        <p className="book-card-author">{t("st_by")} {story.authorName}</p>
        <p className="story-card-meta">
          {approvedChapters(story.id).length} {t("st_chapters")} · ♥ {storyLikeTotal(story.id)} · 🔥 {hotOf(story.id)}
        </p>
      </div>
    </Link>
  );
}

function Section({ title, desc, children }) {
  return (
    <section className="hub-section">
      <div className="section-head" style={{ marginBottom: desc ? 6 : 16 }}>
        <h2>{title}</h2>
      </div>
      {desc && <p className="hub-desc">{desc}</p>}
      {children}
    </section>
  );
}

export default function Stories() {
  const { publicStories, newestStories, hottestStories, recommendFor } = useStories();
  const { t } = useLang();
  const [q, setQ] = useState("");
  const [genre, setGenre] = useState("");
  const [page, setPage] = useState(1);

  const forYou = recommendFor(4);
  const filtered = useMemo(
    () =>
      publicStories.filter(
        (s) =>
          (!genre || s.genres.includes(genre)) &&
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
      <FaqHint textKey="st_notice" open="community" />
      <div style={{ margin: "14px 0 6px" }}>
        <Link to="/author" className="btn btn-outline">✎ {t("st_write_cta")}</Link>
      </div>

      <Section
        title={`✨ ${t("st_hub_for_you")}`}
        desc={forYou.personalized ? t("st_for_you_desc") : t("st_for_you_fallback")}
      >
        <div className="story-grid">{forYou.list.map((s) => <StoryCard key={s.id} story={s} />)}</div>
      </Section>

      <Section title={`🔥 ${t("st_hub_hot")}`}>
        <div className="story-grid">{hottestStories(4, 7).map((s) => <StoryCard key={s.id} story={s} />)}</div>
      </Section>

      <Section title={`🆕 ${t("st_hub_new")}`}>
        <div className="story-grid">{newestStories(4).map((s) => <StoryCard key={s.id} story={s} />)}</div>
      </Section>

      <Section title={t("st_hub_all")}>
        <div className="stories-toolbar">
          <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder={t("st_search")} />
          <select value={genre} onChange={(e) => { setGenre(e.target.value); setPage(1); }}>
            <option value="">{t("st_all_genres")}</option>
            {GENRES.map((g) => (<option key={g} value={g}>{t(`genre_${g}`)}</option>))}
          </select>
        </div>
        {items.length === 0 ? (
          <p className="empty-note">{t("st_empty")}</p>
        ) : (
          <div className="story-grid">{items.map((s) => <StoryCard key={s.id} story={s} />)}</div>
        )}
        <Pagination page={page} totalPages={totalPages} onChange={setPage} />
      </Section>
    </div>
  );
}
