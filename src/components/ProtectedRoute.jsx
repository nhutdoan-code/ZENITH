import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useLang } from "../context/LangContext";

export function AdminRoute({ children }) {
  const { currentUser, isAdmin } = useAuth();
  const { t } = useLang();

  if (!currentUser) return <Navigate to="/login" replace />;

  if (!isAdmin) {
    return (
      <div className="container empty-state">
        <h2>{t("access_denied")}</h2>
        <p>{t("access_denied_desc")}</p>
      </div>
    );
  }

  return children;
}

export function RequireAuth({ children }) {
  const { currentUser } = useAuth();
  if (!currentUser) return <Navigate to="/login" replace />;
  return children;
}
