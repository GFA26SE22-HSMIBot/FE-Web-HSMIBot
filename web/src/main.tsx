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
    if (tryOnceChunkReload()) {
      event.preventDefault();
    }
  });
}

interface RootErrorBoundaryState {
  hasError: boolean;
  reloading: boolean;
  isChunkError: boolean;
}

class RootErrorBoundary extends React.Component<{ children: React.ReactNode }, RootErrorBoundaryState> {
  declare props: { children: React.ReactNode };
  declare setState: (
    partial:
      | Partial<RootErrorBoundaryState>
      | ((prev: RootErrorBoundaryState) => Partial<RootErrorBoundaryState>)
  ) => void;
  state: RootErrorBoundaryState = { hasError: false, reloading: false, isChunkError: false };

  static getDerivedStateFromError(): Partial<RootErrorBoundaryState> {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    const msg = error?.message || '';
    const isChunkLoadError =
      /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError/i.test(msg);
    if (isChunkLoadError && tryOnceChunkReload()) {
      this.setState({ reloading: true, isChunkError: true });
      return;
    }
    this.setState({ isChunkError: isChunkLoadError });
  }

  render() {
    const isEN = typeof window !== 'undefined' && window.localStorage.getItem('hsmibot_lang') === 'en';
    if (this.state.reloading) {
      return (
        <div className="flex min-h-screen w-full items-center justify-center bg-[#F8FAFC] p-6">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-semibold text-slate-500">
              {isEN ? 'Syncing latest version...' : 'Đang đồng bộ phiên bản mới...'}
            </span>
          </div>
        </div>
      );
    }
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen w-full items-center justify-center bg-[#F8FAFC] p-6">
          <div className="max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm space-y-3">
            <h1 className="text-base font-bold text-slate-900">
              {this.state.isChunkError
                ? (isEN ? 'App version updated' : 'Phiên bản ứng dụng đã được cập nhật')
                : (isEN ? 'Display error encountered' : 'Đã xảy ra sự cố hiển thị')}
            </h1>
            <p className="text-xs text-slate-600">
              {this.state.isChunkError
                ? (isEN ? 'Please reload the page to load the latest resources.' : 'Vui lòng tải lại trang để đồng bộ tài nguyên mới nhất.')
                : (isEN ? 'Please try again or reload the application.' : 'Vui lòng thử lại hoặc tải lại ứng dụng.')}
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, reloading: false, isChunkError: false })}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                {isEN ? 'Try again' : 'Thử lại'}
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 transition cursor-pointer"
              >
                {isEN ? 'Reload app' : 'Tải lại ứng dụng'}
              </button>
            </div>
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
