import React from 'react';

export type PaginationToken = number | 'ellipsis-left' | 'ellipsis-right';

/**
 * Builds windowed 1-based page numbers with `...` ellipses (sibling radius = 2 around active page):
 * - Page 1 / 25  -> `[1, 2, 3, 'ellipsis-right', 25]`
 * - Page 5 / 25  -> `[1, 'ellipsis-left', 3, 4, 5, 6, 7, 'ellipsis-right', 25]`
 * - Page 25 / 25 -> `[1, 'ellipsis-left', 23, 24, 25]`
 */
export function buildPaginationTokens(pageZeroBased: number, totalPages: number): PaginationToken[] {
  if (totalPages <= 1) return [];
  const current = Math.min(Math.max(1, pageZeroBased + 1), totalPages);
  const winStart = Math.max(1, current - 2);
  const winEnd = Math.min(totalPages, current + 2);
  const tokens: PaginationToken[] = [];

  if (winStart > 1) {
    tokens.push(1);
    if (winStart > 2) tokens.push('ellipsis-left');
  }
  for (let p = winStart; p <= winEnd; p += 1) {
    tokens.push(p);
  }
  if (winEnd < totalPages) {
    if (winEnd < totalPages - 1) tokens.push('ellipsis-right');
    tokens.push(totalPages);
  }
  return tokens;
}

interface PaginationBarProps {
  /** Zero-based current page index. */
  page: number;
  totalPages: number;
  onPageChange: (nextPageZeroBased: number) => void;
  /** Optional callback to warm up a nearby page on hover or keyboard focus. */
  onPrefetchPage?: (pageZeroBased: number) => void;
  vi?: boolean;
  /** Optional summary text rendered on the left (e.g. `Trang 5 / 25`). */
  showSummary?: boolean;
  className?: string;
}

/** Shared Cyber-Clean windowed pagination bar matching multi-page tables & card grids. */
export const PaginationBar: React.FC<PaginationBarProps> = ({
  page,
  totalPages,
  onPageChange,
  onPrefetchPage,
  vi = true,
  showSummary = true,
  className = '',
}) => {
  if (totalPages <= 1) return null;
  const current = Math.min(Math.max(1, page + 1), totalPages);
  const tokens = buildPaginationTokens(page, totalPages);

  const warmPage = (targetZeroBased: number) => {
    if (!onPrefetchPage || targetZeroBased < 0 || targetZeroBased >= totalPages) return;
    onPrefetchPage(targetZeroBased);
  };

  return (
    <nav
      aria-label={vi ? 'Phân trang' : 'Pagination'}
      className={`flex flex-wrap items-center justify-between gap-3 ${className}`}
    >
      {showSummary ? (
        <span className="text-xs text-slate-500">
          {vi ? 'Trang' : 'Page'}{' '}
          <strong className="font-semibold text-slate-800">{current}</strong>{' '}
          / {totalPages}
        </span>
      ) : (
        <span />
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        {current > 1 && (
          <button
            type="button"
            onClick={() => onPageChange(current - 2)}
            onMouseEnter={() => warmPage(current - 2)}
            onFocus={() => warmPage(current - 2)}
            className="inline-flex h-9 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-sky-300 hover:bg-sky-50/70 hover:text-sky-700 cursor-pointer"
          >
            {vi ? '« Trước' : '« Prev'}
          </button>
        )}

        {tokens.map((token) => {
          if (token === 'ellipsis-left' || token === 'ellipsis-right') {
            return (
              <span
                key={token}
                aria-hidden="true"
                className="inline-flex h-9 min-w-[28px] items-center justify-center px-1 text-xs font-semibold text-slate-400 select-none"
              >
                ...
              </span>
            );
          }

          const active = token === current;
          return (
            <button
              key={token}
              type="button"
              onClick={() => {
                if (!active) onPageChange(token - 1);
              }}
              onMouseEnter={() => {
                if (!active) warmPage(token - 1);
              }}
              onFocus={() => {
                if (!active) warmPage(token - 1);
              }}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex h-9 min-w-[36px] items-center justify-center rounded-xl border px-2.5 text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'border-sky-600 bg-sky-600 text-white shadow-sm shadow-sky-600/20'
                  : 'border-slate-200 bg-white text-slate-700 shadow-2xs hover:border-sky-300 hover:bg-sky-50/70 hover:text-sky-700'
              }`}
            >
              {token}
            </button>
          );
        })}

        {current < totalPages && (
          <button
            type="button"
            onClick={() => onPageChange(current)}
            onMouseEnter={() => warmPage(current)}
            onFocus={() => warmPage(current)}
            className="inline-flex h-9 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-sky-300 hover:bg-sky-50/70 hover:text-sky-700 cursor-pointer"
          >
            {vi ? 'Tiếp »' : 'Next »'}
          </button>
        )}
      </div>
    </nav>
  );
};
