import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth, resetDemoData } from "../context/AuthContext";
import { useLang } from "../context/LangContext";

export default function Login() {
  const { login } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    const res = login(email, password);
    if (!res.ok) {
      setError(t(res.error));
      return;
    }
    const redirectTo = location.state?.from || (res.user.role === "admin" ? "/admin" : "/");
    navigate(redirectTo);
  };

  return (
    <div className="container auth-page">
      <div className="auth-card">
        <h1>{t("login_title")}</h1>
        <p className="auth-subtitle">{t("login_subtitle")}</p>

        <form onSubmit={handleSubmit}>
          <div className="form-field">
            <label>{t("email")}</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="form-field">
            <label>{t("password")}</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {error && <p className="form-error">{error}</p>}
          <button type="submit" className="btn btn-primary btn-block">
            {t("login")}
          </button>
        </form>

        <p className="auth-switch">
          {t("no_account")} <Link to="/register">{t("register")}</Link>
        </p>
        <p className="demo-hint">{t("demo_admin_hint")}</p>
        <button type="button" className="reset-demo-link" onClick={resetDemoData}>
          {t("reset_demo_data")}
        </button>
      </div>
    </div>
  );
}
