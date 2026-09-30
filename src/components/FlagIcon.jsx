// Windows (mọi trình duyệt) không render emoji cờ quốc gia thành hình ảnh — nó hiển thị
// thành 2 chữ cái rời rạc (vd. "VN") vì thiếu font glyph cho Regional Indicator Symbols.
// Để hiển thị đúng trên mọi hệ điều hành, ta tự vẽ cờ bằng SVG thay vì dùng emoji.

const flags = {
  vi: (
    <svg viewBox="0 0 30 20" width="1em" height="0.67em">
      <rect width="30" height="20" fill="#DA251D" />
      <polygon
        fill="#FFCD00"
        points="15,4 16.76,9.35 22.4,9.35 17.82,12.65 19.58,18 15,14.7 10.42,18 12.18,12.65 7.6,9.35 13.24,9.35"
      />
    </svg>
  ),
  en: (
    <svg viewBox="0 0 30 20" width="1em" height="0.67em">
      <rect width="30" height="20" fill="#012169" />
      <path d="M0,0 30,20M30,0 0,20" stroke="#fff" strokeWidth="4" />
      <path d="M0,0 30,20M30,0 0,20" stroke="#C8102E" strokeWidth="2" />
      <path d="M15,0 15,20M0,10 30,10" stroke="#fff" strokeWidth="6" />
      <path d="M15,0 15,20M0,10 30,10" stroke="#C8102E" strokeWidth="3.5" />
    </svg>
  ),
  zh: (
    <svg viewBox="0 0 30 20" width="1em" height="0.67em">
      <rect width="30" height="20" fill="#DE2910" />
      <polygon fill="#FFDE00" points="6,3 7,6 10,6 7.5,7.8 8.5,10.8 6,9 3.5,10.8 4.5,7.8 2,6 5,6" />
      <circle cx="12" cy="2.5" r="0.9" fill="#FFDE00" />
      <circle cx="14" cy="5" r="0.9" fill="#FFDE00" />
      <circle cx="14" cy="8" r="0.9" fill="#FFDE00" />
      <circle cx="12" cy="10.3" r="0.9" fill="#FFDE00" />
    </svg>
  ),
  ja: (
    <svg viewBox="0 0 30 20" width="1em" height="0.67em">
      <rect width="30" height="20" fill="#fff" />
      <circle cx="15" cy="10" r="6" fill="#BC002D" />
    </svg>
  ),
  th: (
    <svg viewBox="0 0 30 20" width="1em" height="0.67em">
      <rect width="30" height="20" fill="#fff" />
      <rect width="30" height="3.33" y="0" fill="#A51931" />
      <rect width="30" height="3.33" y="3.33" fill="#fff" />
      <rect width="30" height="6.67" y="6.67" fill="#2D2A4A" />
      <rect width="30" height="3.33" y="13.33" fill="#fff" />
      <rect width="30" height="3.33" y="16.67" fill="#A51931" />
    </svg>
  ),
  fr: (
    <svg viewBox="0 0 30 20" width="1em" height="0.67em">
      <rect width="10" height="20" x="0" fill="#0055A4" />
      <rect width="10" height="20" x="10" fill="#fff" />
      <rect width="10" height="20" x="20" fill="#EF4135" />
    </svg>
  ),
  de: (
    <svg viewBox="0 0 30 20" width="1em" height="0.67em">
      <rect width="30" height="6.67" y="0" fill="#000" />
      <rect width="30" height="6.67" y="6.67" fill="#DD0000" />
      <rect width="30" height="6.67" y="13.33" fill="#FFCE00" />
    </svg>
  ),
};

export default function FlagIcon({ code, className = "" }) {
  const svg = flags[code] || flags.en;
  return <span className={`flag-icon ${className}`}>{svg}</span>;
}
