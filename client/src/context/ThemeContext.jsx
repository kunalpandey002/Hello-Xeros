
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState
} from "react";

import { apiRequest } from "../services/api";
import { useAuth } from "./AuthContext";

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const { user } = useAuth();

  const [themePreference, setThemePreference] = useState(
    user?.themePreference || "system"
  );

  const [saving, setSaving] = useState(false);

  const getSystemTheme = () => {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  };

  const [systemTheme, setSystemTheme] = useState(getSystemTheme);

  const activeTheme =
    themePreference === "system"
      ? systemTheme
      : themePreference;

  // Sync preference when user logs in or changes
  useEffect(() => {
    setThemePreference(user?.themePreference || "system");
  }, [user?._id, user?.id, user?.themePreference]);

  // Listen to system theme changes
  useEffect(() => {
    const mediaQuery = window.matchMedia(
      "(prefers-color-scheme: dark)"
    );

    const handleChange = (event) => {
      setSystemTheme(event.matches ? "dark" : "light");
    };

    mediaQuery.addEventListener("change", handleChange);

    return () => {
      mediaQuery.removeEventListener("change", handleChange);
    };
  }, []);

  // Apply theme globally
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", activeTheme);
    document.documentElement.style.colorScheme = activeTheme;
  }, [activeTheme]);

  // Update theme and save to backend
  const changeTheme = useCallback(async (newTheme) => {
    const allowedThemes = ["dark", "light", "system"];

    if (!allowedThemes.includes(newTheme)) {
      return;
    }

    const previousTheme = themePreference;

    setThemePreference(newTheme);
    setSaving(true);

    try {
      if (user) {
        await apiRequest("/users/theme", {
          method: "PATCH",
          body: JSON.stringify({
            themePreference: newTheme
          })
        });
      }
    } catch (error) {
      console.error("Theme update error:", error);
      setThemePreference(previousTheme);
      throw error;
    } finally {
      setSaving(false);
    }
  }, [themePreference, user]);

  return (
    <ThemeContext.Provider
      value={{
        themePreference,
        activeTheme,
        saving,
        changeTheme
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }

  return context;
}
