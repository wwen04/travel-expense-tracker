import { useEffect } from 'react';
import { requestPersistentStorage, useThemePreference } from '@/db';

export function ThemeSync() {
  const theme = useThemePreference();

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    if (theme === 'light') {
      root.classList.add('light');
    } else if (theme === 'dark') {
      root.classList.add('dark');
    }
  }, [theme]);

  useEffect(() => {
    void requestPersistentStorage();
  }, []);

  return null;
}
