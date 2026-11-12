import React from 'react';
import { Language } from '../../types';

interface AppLayoutSkeletonProps {
  lang?: Language;
}

/**
 * YouTube / Facebook-style Full-Page Skeleton Shimmer
 * Hiển thị ngay sau khi người dùng đăng nhập hoặc khi tải trạng thái nhà lần đầu.
 * Triệt tiêu hoàn toàn 1-2 giây giật nháy màn hình "chưa tạo nhà" hoặc sidebar bị khóa.
 */
export const AppLayoutSkeleton: React.FC<AppLayoutSkeletonProps> = ({ lang = 'vi' }) => {
  const isVI = lang === 'vi';

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#F8FAFC] font-sans select-none animate-pulse">
      {/* 1. Left Sidebar Skeleton (Width: 260px matching actual Sidebar) */}
      <aside className="w-[260px] h-full bg-white border-r border-slate-200/80 flex flex-col shrink-0">
        {/* Brand Header Placeholder */}
        <div className="h-16 border-b border-slate-100 flex items-center px-5 gap-3 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500/20 to-sky-400/20 border border-blue-200/50 flex items-center justify-center">
            <div className="w-5 h-5 rounded-md bg-blue-500/30" />
          </div>
          <div className="flex flex-col gap-1.5 flex-1 min-w-0">
            <div className="h-3.5 w-24 bg-slate-200 rounded" />
            <div className="h-2 w-16 bg-slate-100 rounded" />
          </div>
        </div>

        {/* Navigation Groups Shimmer */}
        <div className="flex-1 py-4 px-3 space-y-6 overflow-hidden">
          {/* Section: Tổng quan (Active style) */}
          <div className="space-y-1.5">
            <div className="h-10 w-full rounded-xl bg-blue-50/70 border border-blue-100/60 flex items-center px-3 gap-3">
              <div className="w-5 h-5 rounded-lg bg-blue-300/60" />
              <div className="h-3.5 w-24 bg-blue-300/50 rounded" />
              <div className="ml-auto w-2 h-2 rounded-full bg-blue-400/60" />
            </div>
          </div>

          {/* Section: Giám sát camera */}
          <div className="space-y-2">
            <div className="h-2 w-16 bg-slate-200/80 rounded ml-2" />
            <div className="space-y-1">
              <div className="h-9 w-full rounded-xl flex items-center px-3 gap-3">
                <div className="w-4 h-4 rounded-md bg-slate-200" />
                <div className="h-3 w-20 bg-slate-200 rounded" />
              </div>
              <div className="h-9 w-full rounded-xl flex items-center px-3 gap-3">
                <div className="w-4 h-4 rounded-md bg-slate-200" />
                <div className="h-3 w-16 bg-slate-200 rounded" />
              </div>
            </div>
          </div>

          {/* Section: Bản đồ không gian */}
          <div className="space-y-2">
            <div className="h-2 w-24 bg-slate-200/80 rounded ml-2" />
            <div className="space-y-1">
              <div className="h-9 w-full rounded-xl flex items-center px-3 gap-3">
                <div className="w-4 h-4 rounded-md bg-slate-200" />
                <div className="h-3 w-24 bg-slate-200 rounded" />
              </div>
              <div className="h-9 w-full rounded-xl flex items-center px-3 gap-3">
                <div className="w-4 h-4 rounded-md bg-slate-200" />
                <div className="h-3 w-28 bg-slate-200 rounded" />
              </div>
              <div className="h-9 w-full rounded-xl flex items-center px-3 gap-3">
                <div className="w-4 h-4 rounded-md bg-slate-200" />
                <div className="h-3 w-20 bg-slate-200 rounded" />
              </div>
            </div>
          </div>

          {/* Section: Điều phối & Gia đình */}
          <div className="space-y-2">
            <div className="h-2 w-20 bg-slate-200/80 rounded ml-2" />
            <div className="space-y-1">
              <div className="h-9 w-full rounded-xl flex items-center px-3 gap-3">
                <div className="w-4 h-4 rounded-md bg-slate-200" />
                <div className="h-3 w-28 bg-slate-200 rounded" />
              </div>
              <div className="h-9 w-full rounded-xl flex items-center px-3 gap-3">
                <div className="w-4 h-4 rounded-md bg-slate-200" />
                <div className="h-3 w-24 bg-slate-200 rounded" />
              </div>
              <div className="h-9 w-full rounded-xl flex items-center px-3 gap-3">
                <div className="w-4 h-4 rounded-md bg-slate-200" />
                <div className="h-3 w-18 bg-slate-200 rounded" />
              </div>
            </div>
          </div>
        </div>

        {/* User Card Shimmer Bottom */}
        <div className="p-3 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-full bg-slate-200 shrink-0" />
            <div className="flex flex-col gap-1.5 flex-1 min-w-0">
              <div className="h-3 w-24 bg-slate-200 rounded" />
              <div className="h-2 w-32 bg-slate-100 rounded" />
            </div>
          </div>
          <div className="w-7 h-7 rounded-lg bg-slate-200/70 shrink-0" />
        </div>
      </aside>

      {/* 2. Main Layout Column */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* Top Header Skeleton (Height: 64px) */}
        <header className="h-16 bg-white border-b border-slate-200/80 px-6 flex items-center justify-between shrink-0">
          {/* House selector placeholder */}
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-slate-100 border border-slate-200/60 flex items-center justify-center">
              <div className="w-4 h-4 rounded bg-slate-200" />
            </div>
            <div className="space-y-1">
              <div className="h-3.5 w-36 bg-slate-200 rounded" />
              <div className="h-2 w-20 bg-slate-100 rounded" />
            </div>
            <div className="h-5 w-16 bg-emerald-50 rounded-full border border-emerald-100 ml-2" />
          </div>

          {/* Header Action Badges & Buttons */}
          <div className="flex items-center gap-3">
            <div className="h-8 w-28 bg-slate-100 rounded-xl hidden sm:block" />
            <div className="h-8 w-20 bg-slate-100 rounded-xl hidden md:block" />
            <div className="w-8 h-8 rounded-xl bg-slate-100" />
            <div className="w-8 h-8 rounded-xl bg-slate-100" />
            <div className="h-8 w-8 rounded-full bg-slate-200 ml-1" />
          </div>
        </header>

        {/* Dashboard Content Shimmer */}
        <main className="flex-1 p-6 md:p-8 overflow-y-auto space-y-6 bg-[#F8FAFC]">
          {/* Top greeting & status bar */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-2">
              <div className="h-6 w-56 bg-slate-200 rounded-lg" />
              <div className="h-3.5 w-80 bg-slate-100 rounded" />
            </div>
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-28 bg-slate-200/80 rounded-xl" />
              <div className="h-9 w-32 bg-blue-100/70 rounded-xl" />
            </div>
          </div>

          {/* 4 Stats Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="h-3 w-20 bg-slate-200 rounded" />
                  <div className="w-8 h-8 rounded-xl bg-slate-100" />
                </div>
                <div className="h-7 w-28 bg-slate-200 rounded-md" />
                <div className="h-2.5 w-32 bg-slate-100 rounded" />
              </div>
            ))}
          </div>

          {/* Main 2-column Content Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left large card (Live camera / Map preview placeholder) */}
            <div className="lg:col-span-2 rounded-2xl bg-white border border-slate-200/80 shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-5 h-5 rounded-md bg-slate-200" />
                  <div className="h-4 w-36 bg-slate-200 rounded" />
                </div>
                <div className="h-7 w-20 bg-slate-100 rounded-full" />
              </div>
              <div className="w-full aspect-video rounded-xl bg-slate-100/80 border border-slate-200/60 flex items-center justify-center">
                <div className="flex flex-col items-center gap-3 text-slate-400">
                  <div className="w-12 h-12 rounded-2xl bg-slate-200 flex items-center justify-center">
                    <div className="w-6 h-6 rounded-md bg-slate-300/70" />
                  </div>
                  <div className="h-3 w-40 bg-slate-200 rounded" />
                </div>
              </div>
            </div>

            {/* Right column card (Robot Telemetry & Quick Action) */}
            <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="h-4 w-32 bg-slate-200 rounded" />
                <div className="w-6 h-6 rounded-lg bg-slate-100" />
              </div>
              <div className="space-y-3 pt-1">
                {[1, 2, 3].map((j) => (
                  <div key={j} className="h-20 w-full rounded-xl bg-slate-50 border border-slate-100 p-3 space-y-2">
                    <div className="h-3 w-28 bg-slate-200 rounded" />
                    <div className="h-2.5 w-full bg-slate-100 rounded" />
                    <div className="h-2 w-3/4 bg-slate-100 rounded" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Floating Status Indicator at bottom right */}
      <div className="fixed bottom-5 right-6 z-50 flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-white/90 backdrop-blur-md border border-slate-200 shadow-md">
        <span className="w-2.5 h-2.5 rounded-full bg-blue-600 animate-ping" />
        <span className="text-xs font-semibold text-slate-600">
          {isVI ? 'Đang đồng bộ không gian ngôi nhà...' : 'Syncing home environment...'}
        </span>
      </div>
    </div>
  );
};
