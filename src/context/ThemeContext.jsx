import { createContext, useContext, useEffect, useState } from "react";
import { loadLS, saveLS } from "../utils/helpers";

const ThemeContext = createContext(null);

function getPreferredTheme() {
  const saved = loadLS("zenith_theme", null);
  if (saved === "light" || saved === "dark") return saved;
  // buổi tối (18h-6h) -> dark, ban ngày -> light, theo giờ thiết bị của khách
  const hour = new Date().getHours();
  return hour >= 6 && hour < 18 ? "light" : "dark";
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(getPreferredTheme);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    saveLS("zenith_theme", theme);
  }, [theme]);

  const toggleTheme = () => setTheme((t) => (t === "dark" ? "light" : "dark"));

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
