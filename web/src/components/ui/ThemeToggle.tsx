import { useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';
import type { Language } from '../../types';

const key = 'hsmibot_theme';
const isDark = () => document.documentElement.dataset.theme === 'dark';

function subscribe(notify: () => void) {
  function sync(event: StorageEvent) {
    if (event.key !== key && event.key !== null) return;
    if (event.storageArea !== window.localStorage) return;
    document.documentElement.dataset.theme = event.newValue === 'dark' ? 'dark' : 'light';
    notify();
  }
  window.addEventListener('storage', sync);
  window.addEventListener('themechange', notify);
  return () => {
    window.removeEventListener('storage', sync);
    window.removeEventListener('themechange', notify);
  };
}

function toggleTheme() {
  const next = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem(key, next);
  } catch { /* Keep the selected theme for this page even if storage is disabled. */ }
  window.dispatchEvent(new Event('themechange'));
}

export function ThemeToggle({ lang }: { lang: Language }) {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  const label = lang === 'vi'
    ? (dark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối')
    : (dark ? 'Switch to light mode' : 'Switch to dark mode');
  const Icon = dark ? Sun : Moon;
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={toggleTheme}
      className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 motion-safe:transition-colors"
    >
      <Icon aria-hidden="true" className={dark ? 'h-4 w-4 text-amber-300' : 'h-4 w-4'} />
    </button>
  );
}
