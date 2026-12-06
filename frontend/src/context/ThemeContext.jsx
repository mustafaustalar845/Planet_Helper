import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const KEY = 'lg_theme';
const ThemeContext = createContext(null);

function initial() {
  try {
    return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'; // light is the default
  } catch {
    return 'light';
  }
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(initial);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  const setTheme = useCallback((v) => {
    setThemeState(v);
    try {
      localStorage.setItem(KEY, v);
    } catch {
      /* ignore */
    }
  }, []);

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
