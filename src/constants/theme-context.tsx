
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react';

import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemeMode = 'dark' | 'light';

const THEME_STORAGE_KEY = '@moments:theme';

const palettes = {
  dark: {
    background: '#0D1220',
    surface: '#1B2234',
    surfaceAlt: '#282F45',
    surfaceSelected: '#2B3049',
    border: '#303950',
    text: '#FFFFFF',
    textSecondary: '#929BAD',
    textMuted: '#69748A',
    accent: '#B9A5FF',
    accentStrong: '#A78BFA',
    accentSurface: '#30294A',
    accentBorder: '#A78BFA',
    input: '#282F45',
    inputText: '#FFFFFF',
    chip: '#1B2234',
    chipSelected: '#2B3049',
    iconSurface: '#282F45',
    separator: '#303950',
    tabBackground: '#0D1220',
    tabIndicator: '#1B2234',
    statusBar: 'light-content' as const,
  },
  light: {
    background: '#F7F7FB',
    surface: '#FFFFFF',
    surfaceAlt: '#F0F0F6',
    surfaceSelected: '#EAE5FA',
    border: '#E2E1EA',
    text: '#171525',
    textSecondary: '#656477',
    textMuted: '#9291A2',
    accent: '#7657C8',
    accentStrong: '#8B6DE0',
    accentSurface: '#F0EBFC',
    accentBorder: '#B9A5E8',
    input: '#F0F0F6',
    inputText: '#171525',
    chip: '#FFFFFF',
    chipSelected: '#F0EBFC',
    iconSurface: '#EEEAF8',
    separator: '#E2E1EA',
    tabBackground: '#FFFFFF',
    tabIndicator: '#F0EBFC',
    statusBar: 'dark-content' as const,
  },
};

type ThemeColors = typeof palettes.dark;

type ThemeContextType = {
  theme: ThemeMode;
  colors: ThemeColors;
  setTheme: (theme: ThemeMode) => Promise<void>;
  themeReady: boolean;
};

const ThemeContext = createContext<ThemeContextType | null>(null);

export function AppThemeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [theme, setThemeState] = useState<ThemeMode>('dark');
  const [themeReady, setThemeReady] = useState(false);

  useEffect(() => {
    async function loadTheme() {
      try {
        const savedTheme = await AsyncStorage.getItem(THEME_STORAGE_KEY);

        if (savedTheme === 'light' || savedTheme === 'dark') {
          setThemeState(savedTheme);
        }
      } catch (error) {
        console.log('Erro ao carregar tema:', error);
      } finally {
        setThemeReady(true);
      }
    }

    loadTheme();
  }, []);

  async function setTheme(newTheme: ThemeMode) {
    setThemeState(newTheme);

    try {
      await AsyncStorage.setItem(THEME_STORAGE_KEY, newTheme);
    } catch (error) {
      console.log('Erro ao salvar tema:', error);
    }
  }

  return (
    <ThemeContext.Provider
      value={{
        theme,
        colors: palettes[theme],
        setTheme,
        themeReady,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useAppTheme() {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error(
      'useAppTheme precisa ser usado dentro de AppThemeProvider.'
    );
  }

  return context;
}
