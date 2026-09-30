import { Link } from "react-router-dom";
import { useLang } from "../context/LangContext";
import { APP_VERSION } from "../data/version";

export default function Footer() {
  const { t } = useLang();
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div className="footer-col footer-brand">
          <div className="brand">
            <span className="brand-mark">Z</span>
            <span className="brand-name">Zenith Books</span>
          </div>
          <p>{t("footer_about")}</p>
        </div>

        <div className="footer-col">
          <h4>{t("footer_links")}</h4>
          <Link to="/shop">{t("nav_shop")}</Link>
          <Link to="/cart">{t("cart")}</Link>
          <Link to="/login">{t("login")}</Link>
        </div>

        <div className="footer-col">
          <h4>{t("footer_contact")}</h4>
          <p>hello@zenithbooks.example</p>
          <p>+84 28 1234 5678</p>
          <p>Ho Chi Minh City, Vietnam</p>
        </div>
      </div>
      <div className="footer-bottom container">
        <span>© {new Date().getFullYear()} Zenith Books. {t("footer_rights")}</span>
        <span className="footer-version">v{APP_VERSION}</span>
      </div>
    </footer>
  );
}
