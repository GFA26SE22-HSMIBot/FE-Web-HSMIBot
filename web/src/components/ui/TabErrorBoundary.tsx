import React from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import type { Language } from '../../types';

interface TabErrorBoundaryProps {
  tabKey: string;
  lang: Language;
  onGoHome?: () => void;
  children: React.ReactNode;
}

interface TabErrorBoundaryState {
  hasError: boolean;
}

/**
 * Isolates render errors to the active tab viewport so navigation, header, and other tabs stay usable.
 */
export class TabErrorBoundary extends React.Component<TabErrorBoundaryProps, TabErrorBoundaryState> {
  declare props: TabErrorBoundaryProps;
  declare setState: (
    partial:
      | Partial<TabErrorBoundaryState>
      | ((prev: TabErrorBoundaryState) => Partial<TabErrorBoundaryState>)
  ) => void;
  state: TabErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): TabErrorBoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: TabErrorBoundaryProps): void {
    if (prevProps.tabKey !== this.props.tabKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      const isVI = this.props.lang === 'vi';
      return (
        <div className="flex min-h-[360px] w-full items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm space-y-4">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600 border border-amber-200/80">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-bold text-slate-900">
                {isVI ? 'Không thể hiển thị mục này' : 'Unable to display this section'}
              </h2>
              <p className="text-xs leading-relaxed text-slate-600">
                {isVI
                  ? 'Đã xảy ra sự cố tạm thời khi tải giao diện. Bạn có thể thử tải lại mục này hoặc quay về Tổng quan.'
                  : 'A temporary display error occurred. You can retry this view or return to Overview.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false })}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{isVI ? 'Thử lại' : 'Try again'}</span>
              </button>
              {this.props.onGoHome && (
                <button
                  type="button"
                  onClick={() => {
                    this.setState({ hasError: false });
                    this.props.onGoHome?.();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 transition cursor-pointer"
                >
                  <Home className="h-3.5 w-3.5" />
                  <span>{isVI ? 'Về Tổng quan' : 'Back to Overview'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
