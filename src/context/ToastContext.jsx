import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useLang } from "./LangContext";

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const { t } = useLang();

  const showToast = useCallback((message, type = "success") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2600);
  }, []);

  // Máy chủ vừa cộng Znit (bình luận, đánh giá...) → báo cho người dùng
  useEffect(() => {
    const onAwards = (e) => {
      const total = e.detail.reduce((s, a) => s + a.delta, 0);
      if (total > 0) showToast(t("st_points_earned").replace("{n}", total));
    };
    window.addEventListener("zenith-awards", onAwards);
    return () => window.removeEventListener("zenith-awards", onAwards);
  }, [showToast, t]);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.type}`}>
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
