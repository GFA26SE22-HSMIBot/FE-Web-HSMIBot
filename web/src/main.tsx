import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AppDialogProvider } from './components/ui/AppDialogProvider';
import './index.css';
import './i18n';

const CHUNK_RELOAD_STORAGE_KEY = 'hsmibot_chunk_reload_at';
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

function tryOnceChunkReload(): boolean {
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY) || '0');
    const now = Date.now();
    if (!Number.isFinite(last) || now - last > CHUNK_RELOAD_COOLDOWN_MS) {
      sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
      window.location.reload();
      return true;
    }
  } catch {
    /* ignore storage errors */
  }
  return false;
}

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    tryOnceChunkReload();
  });
}

class RootErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean }> {
  declare props: { children: React.ReactNode };
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    const msg = error?.message || '';
    const isChunkLoadError =
      /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError/i.test(msg);
    if (isChunkLoadError) {
      tryOnceChunkReload();
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen w-full items-center justify-center bg-[#F8FAFC] p-6">
          <div className="max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm space-y-3">
            <h1 className="text-base font-bold text-slate-900">Phiên bản ứng dụng đã được cập nhật</h1>
            <p className="text-xs text-slate-600">
              Vui lòng tải lại trang để đồng bộ tài nguyên mới nhất.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 transition cursor-pointer"
            >
              Tải lại ứng dụng
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootErrorBoundary>
      <AppDialogProvider>
        <App />
      </AppDialogProvider>
    </RootErrorBoundary>
  </StrictMode>,
);
