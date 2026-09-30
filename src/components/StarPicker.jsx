import { useState } from "react";

export default function StarPicker({ value, onChange, size = 26 }) {
  const [hover, setHover] = useState(0);
  const stars = [1, 2, 3, 4, 5];

  return (
    <div className="star-picker" style={{ fontSize: size }}>
      {stars.map((s) => (
        <button
          key={s}
          type="button"
          className="star-picker-btn"
          onMouseEnter={() => setHover(s)}
          onMouseLeave={() => setHover(0)}
          onClick={() => onChange(s)}
          aria-label={`${s} star`}
        >
          {(hover || value) >= s ? "★" : "☆"}
        </button>
      ))}
    </div>
  );
}
