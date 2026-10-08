// Mặt trời vẽ kiểu bản thảo châu Âu trung cổ: tia thẳng xen tia lượn sóng,
// vòng tròn đồng tâm, hoa văn chấm — không có khuôn mặt.
const GOLD = "#f2b134";
const DEEP = "#b45309";
const LIGHT = "#ffd977";

export default function SunMascot({ size = 40, spin = true }) {
  const straight = Array.from({ length: 8 }, (_, i) => i * 45);
  const wavy = Array.from({ length: 8 }, (_, i) => i * 45 + 22.5);

  return (
    <svg
      className={`sun-mascot ${spin ? "spin" : ""}`}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-hidden="true"
    >
      <g className="sun-rays">
        {straight.map((a) => (
          <polygon
            key={`s${a}`}
            points="45.5,24 50,2 54.5,24"
            fill={GOLD}
            stroke={DEEP}
            strokeWidth="1"
            strokeLinejoin="round"
            transform={`rotate(${a} 50 50)`}
          />
        ))}
        {wavy.map((a) => (
          <path
            key={`w${a}`}
            d="M50 26 C54 21 46 16 50 11 C54 7 47 4 50 3"
            fill="none"
            stroke={LIGHT}
            strokeWidth="2.6"
            strokeLinecap="round"
            transform={`rotate(${a} 50 50)`}
          />
        ))}
      </g>
      <circle cx="50" cy="50" r="25" fill={GOLD} stroke={DEEP} strokeWidth="2" />
      <circle cx="50" cy="50" r="20" fill="none" stroke={DEEP} strokeWidth="1.2" />
      <circle cx="50" cy="50" r="14" fill={LIGHT} stroke={DEEP} strokeWidth="1" />
      {Array.from({ length: 12 }, (_, i) => (
        <circle
          key={i}
          cx="50"
          cy="32.5"
          r="1.3"
          fill={DEEP}
          transform={`rotate(${i * 30} 50 50)`}
        />
      ))}
      <path d="M50 40 L52.5 47.5 L60 50 L52.5 52.5 L50 60 L47.5 52.5 L40 50 L47.5 47.5 Z" fill={DEEP} />
    </svg>
  );
}
