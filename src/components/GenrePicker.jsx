import { GENRES, MAX_GENRES } from "../context/StoriesContext";
import { useLang } from "../context/LangContext";

// Chọn tối đa 3 thể loại (dùng cho truyện cộng đồng và sách nói)
export default function GenrePicker({ value, onChange }) {
  const { t } = useLang();
  const toggle = (g) => {
    if (value.includes(g)) onChange(value.filter((x) => x !== g));
    else if (value.length < MAX_GENRES) onChange([...value, g]);
  };
  return (
    <div className="form-field">
      <label>{t("au_genres")} <span className="text-muted-sm">({t("st_genres_max")})</span></label>
      <div className="genre-picker">
        {GENRES.map((g) => (
          <button type="button" key={g} className={`genre-chip pick ${value.includes(g) ? "on" : ""}`} onClick={() => toggle(g)}>
            {t(`genre_${g}`)}
          </button>
        ))}
      </div>
    </div>
  );
}
