import { createContext, useContext, useEffect, useMemo, useState } from "react";
import translations from "../data/translations";
import { loadLS, saveLS } from "../utils/helpers";

const LangContext = createContext(null);

export function LangProvider({ children }) {
  const [lang, setLang] = useState(() => loadLS("zenith_lang", "vi"));

  useEffect(() => {
    saveLS("zenith_lang", lang);
    document.documentElement.setAttribute("lang", lang);
  }, [lang]);

  const t = useMemo(() => {
    const dict = translations[lang] || translations.en;
    return (key) => dict[key] ?? translations.en[key] ?? key;
  }, [lang]);

  // Dịch mã lỗi từ máy chủ; mã lạ → thông báo chung
  const te = (code) => ((translations[lang] || translations.en)[code] || translations.en[code] ? t(code) : t("server_error"));

  const toggleLang = () => setLang((l) => (l === "vi" ? "en" : "vi"));
  // Vẫn giữ toggleLang (VI/EN) để tương thích ngược, nhưng Header giờ dùng setLang trực tiếp
  // với danh sách đầy đủ trong src/data/languages.js (có cờ quốc gia)

  return (
    <LangContext.Provider value={{ lang, setLang, toggleLang, t, te }}>
      {children}
    </LangContext.Provider>
  );
}

export function useLang() {
  return useContext(LangContext);
}
