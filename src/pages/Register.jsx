import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useLang } from "../context/LangContext";

export default function Register() {
  const { register } = useAuth();
  const { t, te } = useLang();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [error, setError] = useState("");

  const handleChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.password !== form.confirm) { setError(t("password_mismatch")); return; }
    const res = await register(form.name, form.email, form.password);
    if (!res.ok) { setError(te(res.error)); return; }
    window.location.assign("/");
  };

  return (
    <div className="container auth-page">
      <div className="auth-card">
        <h1>{t("register_title")}</h1>
        <p className="auth-subtitle">{t("register_subtitle")}</p>

        <form onSubmit={handleSubmit}>
          <div className="form-field">
            <label>{t("full_name")}</label>
            <input name="name" value={form.name} onChange={handleChange} required />
          </div>
          <div className="form-field">
            <label>{t("email")}</label>
            <input
              type="email"
              name="email"
              value={form.email}
              onChange={handleChange}
              required
            />
          </div>
          <div className="form-field">
            <label>{t("password")}</label>
            <input
              type="password"
              name="password"
              value={form.password}
              onChange={handleChange}
              required
              minLength={8}
            />
          </div>
          <div className="form-field">
            <label>{t("confirm_password")}</label>
            <input
              type="password"
              name="confirm"
              value={form.confirm}
              onChange={handleChange}
              required
              minLength={8}
            />
          </div>
          {error && <p className="form-error">{error}</p>}
          <button type="submit" className="btn btn-primary btn-block">
            {t("register")}
          </button>
        </form>

        <p className="auth-switch">
          {t("have_account")} <Link to="/login">{t("login")}</Link>
        </p>
      </div>
    </div>
  );
}
