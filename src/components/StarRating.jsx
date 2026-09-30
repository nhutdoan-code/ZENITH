export default function StarRating({ value = 0, size = 14, showValue = true }) {
  const rounded = Math.round(value * 2) / 2;
  const stars = [1, 2, 3, 4, 5];

  return (
    <span className="star-rating" style={{ fontSize: size }}>
      {stars.map((s) => {
        const fill = rounded >= s ? 1 : rounded >= s - 0.5 ? 0.5 : 0;
        return (
          <span key={s} className="star" style={{ position: "relative" }}>
            <span className="star-bg">★</span>
            {fill > 0 && (
              <span className="star-fg" style={{ width: `${fill * 100}%` }}>
                ★
              </span>
            )}
          </span>
        );
      })}
      {showValue && <span className="star-value">{value.toFixed(1)}</span>}
    </span>
  );
}
