import {createContext, useContext, useEffect, useState, type ReactNode} from 'react';

export type ThemeMode = 'light' | 'dark' | 'eyecare';
export type EyeCareLevel = 'soft' | 'warm' | 'night';

interface ThemeContextValue {
  mode: ThemeMode;
  eyeCareLevel: EyeCareLevel;
  largeText: boolean;
  setMode: (mode: ThemeMode) => void;
  setEyeCareLevel: (level: EyeCareLevel) => void;
  setLargeText: (large: boolean) => void;
}

const STORAGE_MODE = 'zmc_theme_mode';
const STORAGE_LEVEL = 'zmc_eyecare_level';
const STORAGE_TEXT = 'zmc_comfort_text';

function readInitialMode(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  const saved = window.localStorage.getItem(STORAGE_MODE);
  if (saved === 'light' || saved === 'dark' || saved === 'eyecare') return saved;
  if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
  return 'light';
}

function readInitialLevel(): EyeCareLevel {
  if (typeof window === 'undefined') return 'warm';
  const saved = window.localStorage.getItem(STORAGE_LEVEL);
  if (saved === 'soft' || saved === 'warm' || saved === 'night') return saved;
  return 'warm';
}

function readInitialLargeText(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(STORAGE_TEXT) === 'large';
}

function applyThemeAttributes(mode: ThemeMode, level: EyeCareLevel, large: boolean) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', mode);
  root.setAttribute('data-eyecare-level', level);
  root.setAttribute('data-comfort-text', large ? 'large' : 'default');
}

// Apply immediately on module load to prevent flash of wrong theme
if (typeof window !== 'undefined') {
  applyThemeAttributes(readInitialMode(), readInitialLevel(), readInitialLargeText());
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({children}: {children: ReactNode}) {
  const [mode, setModeState] = useState<ThemeMode>(readInitialMode);
  const [eyeCareLevel, setEyeCareLevelState] = useState<EyeCareLevel>(readInitialLevel);
  const [largeText, setLargeTextState] = useState<boolean>(readInitialLargeText);

  useEffect(() => {
    applyThemeAttributes(mode, eyeCareLevel, largeText);
    try {
      window.localStorage.setItem(STORAGE_MODE, mode);
      window.localStorage.setItem(STORAGE_LEVEL, eyeCareLevel);
      window.localStorage.setItem(STORAGE_TEXT, largeText ? 'large' : 'default');
    } catch {
      // Ignore storage quota errors
    }
  }, [mode, eyeCareLevel, largeText]);

  return (
    <ThemeContext.Provider
      value={{
        mode,
        eyeCareLevel,
        largeText,
        setMode: setModeState,
        setEyeCareLevel: setEyeCareLevelState,
        setLargeText: setLargeTextState,
      }}
    >
      {children}
      <div className="zmc-eyecare-veil" aria-hidden="true" />
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
