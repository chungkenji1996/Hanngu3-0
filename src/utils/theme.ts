import { useEffect, useState } from "react";

export type AppTheme = "light" | "dark";

const THEME_STORAGE_KEY = "hanngu_hsk30_theme_v1";
const listeners = new Set<(theme: AppTheme) => void>();

export function getAppTheme(): AppTheme {
  if (typeof window === "undefined") return "light";
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "dark" || saved === "light") {
      return saved;
    }
  } catch {
    // ignore storage failures
  }
  return "light";
}

export function applyAppTheme(theme: AppTheme): void {
  if (typeof document !== "undefined") {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
  }
}

export function setAppTheme(theme: AppTheme): void {
  applyAppTheme(theme);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage failures
    }
  }
  listeners.forEach((cb) => cb(theme));
}

export function toggleAppTheme(): AppTheme {
  const next: AppTheme = getAppTheme() === "dark" ? "light" : "dark";
  setAppTheme(next);
  return next;
}

export function useAppTheme(): [AppTheme, (theme: AppTheme) => void, () => AppTheme] {
  const [theme, setThemeState] = useState<AppTheme>(() => getAppTheme());

  useEffect(() => {
    applyAppTheme(theme);
    const handler = (next: AppTheme) => setThemeState(next);
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, [theme]);

  return [theme, setAppTheme, toggleAppTheme];
}
