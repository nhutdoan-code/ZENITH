import { useState, useRef, useEffect } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useTheme } from "../context/ThemeContext";
import { useLang } from "../context/LangContext";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { LANGUAGES, getLanguage } from "../data/languages";
import FlagIcon from "./FlagIcon";
import ZnitChip from "./ZnitChip";
import UserAvatar from "./UserAvatar";

export default function Header({ onOpenAI }) {
  const { theme, toggleTheme } = useTheme();
  const { lang, setLang, t } = useLang();
  const { count } = useCart();
  const { currentUser, logout, isAdmin, isAuthor } = useAuth();
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuRef = useRef(null);
  const langMenuRef = useRef(null);
  const navigate = useNavigate();
  const currentLang = getLanguage(lang);

  useEffect(() => {
    function onClick(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
      if (langMenuRef.current && !langMenuRef.current.contains(e.target)) setLangMenuOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const submitSearch = (e) => {
    e.preventDefault();
    navigate(`/shop?q=${encodeURIComponent(query.trim())}`);
    setMobileOpen(false);
  };

  return (
    <header className="site-header">
      <div className="header-inner container">
        <button
          className="hamburger"
          onClick={() => setMobileOpen((o) => !o)}
          aria-label="Menu"
        >
          <span />
          <span />
          <span />
        </button>

        <Link to="/" className="brand">
          <img src="/logo-zenith.png" alt="Zenith Books" className="brand-logo" />
        </Link>

        <nav className={`main-nav ${mobileOpen ? "open" : ""}`}>
          <NavLink to="/" end onClick={() => setMobileOpen(false)}>
            {t("nav_home")}
          </NavLink>
          <NavLink to="/shop" onClick={() => setMobileOpen(false)}>
            {t("nav_shop")}
          </NavLink>
          <NavLink to="/rankings" onClick={() => setMobileOpen(false)}>
            {t("nav_rankings")}
          </NavLink>
          <NavLink to="/stories" onClick={() => setMobileOpen(false)}>
            {t("nav_stories")}
          </NavLink>
          <NavLink to="/audio" onClick={() => setMobileOpen(false)}>
            {t("nav_audio")}
          </NavLink>
          {isAuthor && (
            <NavLink
              to="/author"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) => `nav-author${isActive ? " active" : ""}`}
            >
              ✦ {t("nav_author")}
            </NavLink>
          )}
          {isAdmin && (
            <NavLink to="/admin" onClick={() => setMobileOpen(false)}>
              {t("nav_admin")}
            </NavLink>
          )}
        </nav>

        <form className="header-search" onSubmit={submitSearch}>
          <SearchIcon />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("search_placeholder")}
          />
          <button
            type="button"
            className="ai-search-btn"
            onClick={onOpenAI}
            title={t("ask_ai")}
            aria-label={t("ask_ai")}
          >
            <SparkleIcon />
          </button>
        </form>

        <div className="header-actions">
          <div className="lang-menu" ref={langMenuRef}>
            <button
              className="icon-btn lang-btn"
              onClick={() => setLangMenuOpen((o) => !o)}
              title={t("lang_name")}
            >
              <FlagIcon code={currentLang.code} />
              <span className="lang-code">{currentLang.code.toUpperCase()}</span>
            </button>
            {langMenuOpen && (
              <div className="dropdown lang-dropdown">
                {LANGUAGES.map((l) => (
                  <button
                    key={l.code}
                    className={l.code === lang ? "active" : ""}
                    onClick={() => {
                      setLang(l.code);
                      setLangMenuOpen(false);
                    }}
                  >
                    <FlagIcon code={l.code} /> {l.name}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            className="icon-btn"
            onClick={toggleTheme}
            title={theme === "dark" ? t("theme_light") : t("theme_dark")}
          >
            {theme === "dark" ? <SunIcon /> : <MoonIcon />}
          </button>

          <Link to="/cart" className="icon-btn cart-btn" aria-label={t("cart")}>
            <CartIcon />
            {count > 0 && <span className="cart-count">{count}</span>}
          </Link>

          {currentUser ? (
            <>
              <ZnitChip />
              <div className="user-menu" ref={menuRef}>
                <button className="icon-btn avatar-btn" onClick={() => setMenuOpen((o) => !o)} aria-label={t("my_account")}>
                  <UserAvatar user={currentUser} size={32} />
                </button>
                {menuOpen && (
                  <div className="dropdown">
                    <div className="dropdown-user">{currentUser.name}</div>
                    <Link to="/account" onClick={() => setMenuOpen(false)}>{t("my_account")}</Link>
                    <Link to="/account?tab=rewards" onClick={() => setMenuOpen(false)}>Znit</Link>
                    <Link to="/author" onClick={() => setMenuOpen(false)}>✎ {t("au_menu")}</Link>
                    {isAdmin && (
                      <>
                        <Link to="/admin" onClick={() => setMenuOpen(false)}>{t("dashboard")}</Link>
                        <Link to="/admin/audio" onClick={() => setMenuOpen(false)}>{t("admin_audio")}</Link>
                      </>
                    )}
                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        logout();
                      }}
                    >
                      {t("logout")}
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="auth-buttons">
              <Link to="/login" className="btn btn-ghost btn-sm">{t("login")}</Link>
              <Link to="/register" className="btn btn-primary btn-sm">{t("register")}</Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}
function SparkleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2l1.8 5.4L19 9l-5.2 1.6L12 16l-1.8-5.4L5 9l5.2-1.6L12 2z" />
      <path d="M19 14l.9 2.6L22.5 17.5l-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9L19 14z" opacity="0.7" />
    </svg>
  );
}
function SunIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}
function MoonIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  );
}
function CartIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="9" cy="21" r="1" />
      <circle cx="20" cy="21" r="1" />
      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
    </svg>
  );
}
function UserIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c0-4 3.5-6 8-6s8 2 8 6" />
    </svg>
  );
}
