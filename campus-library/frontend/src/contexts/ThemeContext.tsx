import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';

export type ThemeMode = 'light' | 'dark';

const THEME_STORAGE_KEY = 'campus_library_theme';

interface ThemeContextValue {
  theme: ThemeMode;
  toggleTheme: (originElement?: HTMLElement | null) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function readInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage access errors
  }
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

function applyThemeToDom(nextTheme: ThemeMode) {
  if (nextTheme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
  } catch {
    // Ignore storage access errors
  }
}

function spawnWaveOverlay(nextTheme: ThemeMode) {
  const overlay = document.createElement('div');
  overlay.className = `theme-wave-overlay ${
    nextTheme === 'dark' ? 'theme-wave-overlay--to-dark' : 'theme-wave-overlay--to-light'
  }`;
  document.body.appendChild(overlay);
  window.setTimeout(() => {
    overlay.remove();
  }, 750);
}

interface DocumentWithViewTransition {
  startViewTransition?: (callback: () => void) => {
    ready: Promise<void>;
    finished: Promise<void>;
  };
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>(() => readInitialTheme());

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  const toggleTheme = useCallback(
    (originElement?: HTMLElement | null) => {
      const nextTheme: ThemeMode = theme === 'light' ? 'dark' : 'light';
      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (prefersReducedMotion) {
        setTheme(nextTheme);
        applyThemeToDom(nextTheme);
        return;
      }

      const rect = originElement?.getBoundingClientRect();
      // Start wave from the top-right toggle button (or top-right corner) down to bottom-left
      const originX = rect ? rect.left + rect.width / 2 : window.innerWidth - 24;
      const originY = rect ? rect.top + rect.height / 2 : 24;
      const endRadius = Math.hypot(
        Math.max(originX, window.innerWidth - originX),
        Math.max(originY, window.innerHeight - originY),
      );

      spawnWaveOverlay(nextTheme);

      const doc = document as unknown as DocumentWithViewTransition;
      if (typeof doc.startViewTransition === 'function') {
        const transition = doc.startViewTransition(() => {
          flushSync(() => {
            setTheme(nextTheme);
          });
          applyThemeToDom(nextTheme);
        });

        transition.ready
          .then(() => {
            document.documentElement.animate(
              {
                clipPath: [
                  `circle(0px at ${originX}px ${originY}px)`,
                  `circle(${endRadius}px at ${originX}px ${originY}px)`,
                ],
              },
              {
                duration: 650,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                pseudoElement: '::view-transition-new(root)',
              },
            );
          })
          .catch(() => {
            // Fallback already handled inside callback
          });
      } else {
        window.setTimeout(() => {
          setTheme(nextTheme);
          applyThemeToDom(nextTheme);
        }, 180);
      }
    },
    [theme],
  );

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
