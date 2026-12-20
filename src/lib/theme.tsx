import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Moon, Sun } from 'lucide-react';

export type ThemeMode = 'dark' | 'light';

const STORAGE_KEY = 'retailpulse_theme';

export interface ChartPalette {
  primary: string;
  secondary: string;
  tertiary: string;
  champagne: string;
  positive: string;
  negative: string;
  warning: string;
  grid: string;
  axis: string;
  axisLine: string;
  mutedBar: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  tooltipMuted: string;
}

const DARK_CHART_PALETTE: ChartPalette = {
  primary: '#39C6B0',
  secondary: '#7B9CF5',
  tertiary: '#B69AE8',
  champagne: '#E8B96A',
  positive: '#53C99A',
  negative: '#F07878',
  warning: '#F0B45D',
  grid: '#234047',
  axis: '#A8BCB9',
  axisLine: '#2B4E56',
  mutedBar: '#2C4F57',
  tooltipBg: '#1B3439',
  tooltipBorder: '#325962',
  tooltipText: '#EAF3F1',
  tooltipMuted: '#A8BCB9',
};

const LIGHT_CHART_PALETTE: ChartPalette = {
  primary: '#087F78',
  secondary: '#7B9CF5',
  tertiary: '#B69AE8',
  champagne: '#A66B19',
  positive: '#53C99A',
  negative: '#F07878',
  warning: '#F0B45D',
  grid: '#DCE6E2',
  axis: '#627572',
  axisLine: '#C7D6D0',
  mutedBar: '#9FB8B1',
  tooltipBg: '#FFFFFF',
  tooltipBorder: '#D5E1DC',
  tooltipText: '#172B2A',
  tooltipMuted: '#627572',
};

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
  chartPalette: ChartPalette;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // Ignore storage read failures
  }
  return 'dark';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(readInitialTheme);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage write failures
    }
  }, [theme]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      setTheme: setThemeState,
      toggleTheme: () => setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark')),
      chartPalette: theme === 'dark' ? DARK_CHART_PALETTE : LIGHT_CHART_PALETTE,
    }),
    [theme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider.');
  }
  return ctx;
}

export function ThemeToggleButton({ className = '' }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Switch to Ivory & Deep Teal light theme' : 'Switch to Midnight Teal dark theme'}
      className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rp-btn-secondary rounded-lg whitespace-nowrap shrink-0 cursor-pointer no-print ${className}`}
    >
      {isDark ? (
        <Sun className="w-3.5 h-3.5 text-[var(--rp-champagne)]" />
      ) : (
        <Moon className="w-3.5 h-3.5 text-[var(--rp-accent)]" />
      )}
      <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
    </button>
  );
}
