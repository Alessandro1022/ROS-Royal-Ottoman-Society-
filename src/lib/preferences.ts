import AsyncStorage from '@react-native-async-storage/async-storage';

// Lokala inställningar som inte behöver synkas mellan enheter.

const KEYS = {
  theme: 'ros.pref.theme',
  language: 'ros.pref.language',
  pushEnabled: 'ros.pref.pushEnabled',
  pattern: 'ros.pref.pattern',
} as const;

export type ThemePreference = 'system' | 'light' | 'dark';

async function read(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

async function write(key: string, value: string): Promise<void> {
  try {
    await AsyncStorage.setItem(key, value);
  } catch {
    // Inte kritiskt – inställningen gäller fortfarande under sessionen.
  }
}

export const preferences = {
  async getTheme(): Promise<ThemePreference> {
    const value = await read(KEYS.theme);
    return value === 'light' || value === 'dark' ? value : 'system';
  },
  setTheme: (value: ThemePreference) => write(KEYS.theme, value),

  getLanguage: () => read(KEYS.language),
  setLanguage: (value: string) => write(KEYS.language, value),

  async getPushEnabled(): Promise<boolean> {
    return (await read(KEYS.pushEnabled)) !== 'false';
  },
  setPushEnabled: (value: boolean) => write(KEYS.pushEnabled, value ? 'true' : 'false'),

  async getPattern(): Promise<boolean> {
    return (await read(KEYS.pattern)) !== 'false';
  },
  setPattern: (value: boolean) => write(KEYS.pattern, value ? 'true' : 'false'),
};
