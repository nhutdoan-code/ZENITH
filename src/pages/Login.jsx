import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useLang } from "../context/LangContext";

export default function Login() {
  const { login } = useAuth();
  const { t, te } = useLang();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    const res = await login(email, password);
    if (!res.ok) { setError(te(res.error)); return; }
    // tải lại trang để nạp dữ liệu theo đúng người dùng
    window.location.assign(location.state?.from || (res.data.user.role === "admin" ? "/admin" : "/"));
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
      </div>
    </div>
  );
}
