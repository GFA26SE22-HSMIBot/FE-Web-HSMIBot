import React from 'react';

interface ShimmerBlockProps {
  className?: string;
  as?: 'div' | 'span';
}

/** Shared YouTube-style shimmering block driven by `.animate-shimmer`. */
export const ShimmerBlock: React.FC<ShimmerBlockProps> = ({ className = 'h-4 w-full rounded-md', as = 'div' }) => {
  const Tag = as;
  return <Tag aria-hidden="true" className={`animate-shimmer ${className}`} />;
};

/** Skeleton matching Mission Coordination table rows (`#mission-coordination/missions` & `history`). */
export const MissionTableSkeleton: React.FC<{ rows?: number; ariaLabel?: string }> = ({
  rows = 5,
  ariaLabel = 'Loading',
}) => (
  <div className="divide-y divide-slate-100 p-4 space-y-2.5" role="status" aria-label={ariaLabel}>
    {Array.from({ length: rows }).map((_, idx) => (
      <div
        key={idx}
        className="flex items-center justify-between gap-4 rounded-xl border border-slate-100 bg-white px-4 py-3.5"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <ShimmerBlock className="h-9 w-9 rounded-xl shrink-0" />
          <div className="space-y-2 min-w-0 flex-1">
            <ShimmerBlock className="h-3.5 w-44 max-w-full rounded-md" />
            <ShimmerBlock className="h-2.5 w-28 rounded-md" />
          </div>
        </div>
        <ShimmerBlock className="h-6 w-24 rounded-full shrink-0" />
        <ShimmerBlock className="hidden sm:block h-3.5 w-28 rounded-md shrink-0" />
        <ShimmerBlock className="hidden md:block h-6 w-20 rounded-lg shrink-0" />
      </div>
    ))}
  </div>
);

/** Skeleton matching Mission step execution timeline inside detail panel. */
export const MissionStepListSkeleton: React.FC<{ rows?: number }> = ({ rows = 3 }) => (
  <div className="space-y-2.5" role="status" aria-hidden="true">
    {Array.from({ length: rows }).map((_, idx) => (
      <div key={idx} className="flex items-start gap-3 rounded-xl border border-slate-100 bg-white px-3.5 py-3">
        <ShimmerBlock className="h-6 w-6 rounded-full shrink-0" />
        <div className="flex-1 space-y-2">
          <ShimmerBlock className="h-3.5 w-2/3 rounded-md" />
          <ShimmerBlock className="h-2.5 w-1/3 rounded-md" />
        </div>
      </div>
    ))}
  </div>
);

/** Skeleton matching the right-side Mission detail drawer. */
export const MissionDetailSkeleton: React.FC<{ ariaLabel?: string }> = ({ ariaLabel = 'Loading details' }) => (
  <div className="space-y-4" role="status" aria-label={ariaLabel}>
    <div className="flex items-center justify-between">
      <ShimmerBlock className="h-6 w-24 rounded-full" />
      <ShimmerBlock className="h-6 w-20 rounded-full" />
    </div>
    <ShimmerBlock className="h-16 w-full rounded-xl" />
    <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div key={idx} className="space-y-1.5">
          <ShimmerBlock className="h-2.5 w-16 rounded" />
          <ShimmerBlock className="h-3.5 w-24 rounded" />
        </div>
      ))}
    </div>
    <MissionStepListSkeleton rows={3} />
  </div>
);

/** Skeleton matching Mission Route map & target breakdown inside detail panel. */
export const RoutePlanSkeleton: React.FC<{ ariaLabel?: string }> = ({ ariaLabel = 'Loading route' }) => (
  <div className="space-y-3" role="status" aria-label={ariaLabel}>
    <ShimmerBlock className="h-44 w-full rounded-xl" />
    <div className="space-y-2">
      <ShimmerBlock className="h-12 w-full rounded-xl" />
      <ShimmerBlock className="h-12 w-full rounded-xl" />
    </div>
  </div>
);

/** Skeleton matching Workflow sidebar items (`#mission-coordination/workflows`). */
export const WorkflowListSkeleton: React.FC<{ rows?: number; ariaLabel?: string }> = ({
  rows = 6,
  ariaLabel = 'Loading workflows',
}) => (
  <div className="space-y-2" role="status" aria-label={ariaLabel}>
    {Array.from({ length: rows }).map((_, idx) => (
      <div key={idx} className="rounded-xl border border-slate-100 bg-white p-3 space-y-2.5">
        <ShimmerBlock className="h-3.5 w-4/5 rounded-md" />
        <div className="flex items-center justify-between gap-2">
          <ShimmerBlock className="h-5 w-24 rounded-full" />
          <div className="flex items-center gap-1.5">
            <ShimmerBlock className="h-4 w-14 rounded" />
            <ShimmerBlock className="h-3.5 w-6 rounded" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

/** Skeleton matching Workflow detail panel (header banner + toolbar + step cards). */
export const WorkflowDetailSkeleton: React.FC<{ ariaLabel?: string }> = ({ ariaLabel = 'Loading workflow' }) => (
  <div className="space-y-5" role="status" aria-label={ariaLabel}>
    <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex-1 min-w-0 space-y-3">
          <div className="flex flex-wrap gap-2">
            <ShimmerBlock className="h-5 w-24 rounded-full" />
            <ShimmerBlock className="h-5 w-20 rounded-full" />
            <ShimmerBlock className="h-5 w-24 rounded-full" />
          </div>
          <ShimmerBlock className="h-6 w-64 max-w-full rounded-lg" />
          <ShimmerBlock className="h-3.5 w-80 max-w-full rounded-md" />
        </div>
        <div className="flex items-center gap-4 rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3">
          <div className="space-y-1.5 flex flex-col items-center">
            <ShimmerBlock className="h-5 w-7 rounded" />
            <ShimmerBlock className="h-2.5 w-12 rounded" />
          </div>
          <div className="h-6 w-px bg-slate-200" />
          <div className="space-y-1.5 flex flex-col items-center">
            <ShimmerBlock className="h-5 w-7 rounded" />
            <ShimmerBlock className="h-2.5 w-12 rounded" />
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
        <ShimmerBlock className="h-9 w-32 rounded-xl" />
        <ShimmerBlock className="h-9 w-32 rounded-xl" />
        <ShimmerBlock className="h-9 w-28 rounded-xl" />
      </div>
    </div>

    <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
      <div className="space-y-1.5">
        <ShimmerBlock className="h-5 w-52 rounded-md" />
        <ShimmerBlock className="h-3 w-72 max-w-full rounded-md" />
      </div>
      <div className="rounded-2xl border border-slate-100 bg-slate-50/50 p-4 space-y-2.5">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-white px-3.5 py-3">
            <ShimmerBlock className="h-8 w-8 rounded-xl shrink-0" />
            <div className="flex-1 space-y-2">
              <ShimmerBlock className="h-3.5 w-48 max-w-full rounded-md" />
              <ShimmerBlock className="h-2.5 w-32 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

/** Skeleton matching Schedules grid (`#mission-coordination/schedules`). */
export const ScheduleGridSkeleton: React.FC<{ cards?: number; ariaLabel?: string }> = ({
  cards = 6,
  ariaLabel = 'Loading schedules',
}) => (
  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label={ariaLabel}>
    {Array.from({ length: cards }).map((_, idx) => (
      <div key={idx} className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-2 flex-1">
              <ShimmerBlock className="h-4 w-36 rounded-md" />
              <ShimmerBlock className="h-3 w-48 max-w-full rounded-md" />
            </div>
            <ShimmerBlock className="h-6 w-20 rounded-full shrink-0" />
          </div>
          <div className="rounded-xl bg-slate-50 p-3 border border-slate-100 space-y-2">
            <ShimmerBlock className="h-2.5 w-20 rounded" />
            <ShimmerBlock className="h-3.5 w-44 max-w-full rounded-md" />
          </div>
          <div className="space-y-2">
            <ShimmerBlock className="h-3.5 w-40 rounded-md" />
            <ShimmerBlock className="h-3 w-36 rounded-md" />
          </div>
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 pt-3.5">
          <div className="flex gap-2">
            <ShimmerBlock className="h-7 w-16 rounded-xl" />
            <ShimmerBlock className="h-7 w-16 rounded-xl" />
          </div>
          <div className="flex gap-1.5">
            <ShimmerBlock className="h-7 w-7 rounded-xl" />
            <ShimmerBlock className="h-7 w-7 rounded-xl" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

/** Skeleton matching Schedule execution history rows inside modal. */
export const ScheduleHistorySkeleton: React.FC<{ rows?: number; ariaLabel?: string }> = ({
  rows = 4,
  ariaLabel = 'Loading history',
}) => (
  <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white" role="status" aria-label={ariaLabel}>
    {Array.from({ length: rows }).map((_, idx) => (
      <div key={idx} className="flex items-center justify-between p-4 gap-3">
        <div className="space-y-2 flex-1">
          <div className="flex items-center gap-2">
            <ShimmerBlock className="h-5 w-16 rounded-full" />
            <ShimmerBlock className="h-3.5 w-32 rounded-md" />
          </div>
          <ShimmerBlock className="h-3 w-48 max-w-full rounded-md" />
        </div>
        <ShimmerBlock className="h-3 w-20 rounded-md shrink-0" />
      </div>
    ))}
  </div>
);

/** Skeleton matching Simulation workspace (`#mission-coordination/simulation`). */
export const SimulationWorkspaceSkeleton: React.FC<{ ariaLabel?: string }> = ({ ariaLabel = 'Loading workspace' }) => (
  <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]" role="status" aria-label={ariaLabel}>
    <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <div className="space-y-1.5">
          <ShimmerBlock className="h-4 w-40 rounded-md" />
          <ShimmerBlock className="h-3 w-28 rounded-md" />
        </div>
        <div className="flex gap-2">
          <ShimmerBlock className="h-7 w-7 rounded-lg" />
          <ShimmerBlock className="h-7 w-7 rounded-lg" />
        </div>
      </div>
      <div className="p-4">
        <ShimmerBlock className="h-[420px] w-full rounded-xl" />
      </div>
    </div>
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 space-y-3">
        <ShimmerBlock className="h-4 w-32 rounded-md" />
        <ShimmerBlock className="h-10 w-full rounded-xl" />
        <ShimmerBlock className="h-10 w-full rounded-xl" />
        <ShimmerBlock className="h-10 w-full rounded-xl" />
      </div>
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 space-y-2.5">
        <ShimmerBlock className="h-4 w-36 rounded-md" />
        <ShimmerBlock className="h-14 w-full rounded-xl" />
        <ShimmerBlock className="h-14 w-full rounded-xl" />
      </div>
    </div>
  </div>
);

/** Skeleton matching Map Management list + preview layout. */
export const MapManagementSkeleton: React.FC<{ ariaLabel?: string }> = ({ ariaLabel = 'Loading maps' }) => (
  <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]" role="status" aria-label={ariaLabel}>
    <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4">
      <ShimmerBlock className="h-4 w-32 rounded-md" />
      {Array.from({ length: 4 }).map((_, idx) => (
        <div key={idx} className="rounded-xl border border-slate-100 p-3 space-y-2">
          <ShimmerBlock className="h-4 w-3/4 rounded-md" />
          <ShimmerBlock className="h-3 w-1/2 rounded-md" />
        </div>
      ))}
    </div>
    <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
      <div className="flex items-center justify-between">
        <ShimmerBlock className="h-6 w-48 rounded-lg" />
        <ShimmerBlock className="h-9 w-28 rounded-xl" />
      </div>
      <ShimmerBlock className="h-[340px] w-full rounded-xl" />
    </div>
  </div>
);

/** Skeleton matching 2D Blueprint Version History modal rows. */
export const VersionListSkeleton: React.FC<{ rows?: number; ariaLabel?: string }> = ({
  rows = 4,
  ariaLabel = 'Loading versions',
}) => (
  <div className="space-y-2.5" role="status" aria-label={ariaLabel}>
    {Array.from({ length: rows }).map((_, idx) => (
      <div key={idx} className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white p-3.5 gap-3">
        <div className="space-y-2 flex-1">
          <ShimmerBlock className="h-3.5 w-36 rounded-md" />
          <ShimmerBlock className="h-3 w-56 max-w-full rounded-md" />
        </div>
        <ShimmerBlock className="h-8 w-24 rounded-lg shrink-0" />
      </div>
    ))}
  </div>
);

/** Skeleton matching Family Members rows. */
export const MemberListSkeleton: React.FC<{ rows?: number; ariaLabel?: string }> = ({
  rows = 3,
  ariaLabel = 'Loading members',
}) => (
  <div className="divide-y divide-slate-100 p-2" role="status" aria-label={ariaLabel}>
    {Array.from({ length: rows }).map((_, idx) => (
      <div key={idx} className="flex items-center justify-between p-4 gap-3">
        <div className="flex items-center gap-3">
          <ShimmerBlock className="h-11 w-11 rounded-full shrink-0" />
          <div className="space-y-2">
            <ShimmerBlock className="h-4 w-32 rounded-md" />
            <ShimmerBlock className="h-3 w-24 rounded-md" />
          </div>
        </div>
        <ShimmerBlock className="h-8 w-20 rounded-xl shrink-0" />
      </div>
    ))}
  </div>
);

/** Skeleton matching Family Access Permissions toggle cards. */
export const PermissionsSkeleton: React.FC<{ rows?: number; ariaLabel?: string }> = ({
  rows = 3,
  ariaLabel = 'Loading permissions',
}) => (
  <div className="p-6 space-y-4" role="status" aria-label={ariaLabel}>
    {Array.from({ length: rows }).map((_, idx) => (
      <div key={idx} className="flex items-center justify-between p-4 rounded-xl bg-slate-50 border border-slate-100 gap-3">
        <div className="space-y-2 flex-1">
          <ShimmerBlock className="h-4 w-40 rounded-md" />
          <ShimmerBlock className="h-3 w-64 max-w-full rounded-md" />
        </div>
        <ShimmerBlock className="w-12 h-6 rounded-full shrink-0" />
      </div>
    ))}
  </div>
);

/** Skeleton matching Capture Gallery card grid (`4x4` / `8` cards). */
export const CaptureGridSkeleton: React.FC<{ count?: number; ariaLabel?: string }> = ({
  count = 8,
  ariaLabel = 'Loading captures',
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4" role="status" aria-label={ariaLabel}>
    {Array.from({ length: count }).map((_, idx) => (
      <div key={idx} className="flex flex-col rounded-3xl border border-slate-200 bg-white overflow-hidden shadow-2xs p-3 space-y-3">
        <ShimmerBlock className="aspect-video w-full rounded-2xl" />
        <div className="space-y-2 p-1">
          <ShimmerBlock className="h-3.5 w-3/4 rounded-md" />
          <div className="flex items-center justify-between pt-1">
            <ShimmerBlock className="h-3 w-1/3 rounded-md" />
            <ShimmerBlock className="h-3 w-1/4 rounded-md" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

/** Skeleton matching summary KPI metric cards so numbers never flash `0 0 0 0`. */
export const KpiCardsSkeleton: React.FC<{
  count?: number;
  colsClass?: string;
  ariaLabel?: string;
}> = ({
  count = 4,
  colsClass = 'grid grid-cols-2 gap-3 lg:grid-cols-4',
  ariaLabel = 'Loading summary',
}) => (
  <div className={colsClass} role="status" aria-label={ariaLabel}>
    {Array.from({ length: count }).map((_, idx) => (
      <div key={idx} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-2.5">
        <ShimmerBlock className="h-3 w-24 rounded" />
        <ShimmerBlock className="h-7 w-14 rounded-md" />
        <ShimmerBlock className="h-2.5 w-28 rounded" />
      </div>
    ))}
  </div>
);

/** Skeleton matching Robot Command Center session history cards (`#robot_commands`). */
export const CommandSessionListSkeleton: React.FC<{ rows?: number; ariaLabel?: string }> = ({
  rows = 5,
  ariaLabel = 'Loading command sessions',
}) => (
  <div className="space-y-1.5" role="status" aria-label={ariaLabel}>
    {Array.from({ length: rows }).map((_, idx) => (
      <div key={idx} className="rounded-2xl border border-slate-100 bg-white p-3 space-y-2">
        <ShimmerBlock className="h-2.5 w-20 rounded" />
        <ShimmerBlock className="h-3.5 w-4/5 rounded-md" />
        <ShimmerBlock className="h-3 w-3/5 rounded-md" />
      </div>
    ))}
  </div>
);

/** Skeleton matching Robot Command Center conversation messages (`#robot_commands`). */
export const CommandMessagesSkeleton: React.FC<{ rows?: number; ariaLabel?: string }> = ({
  rows = 4,
  ariaLabel = 'Loading command messages',
}) => (
  <div className="space-y-4" role="status" aria-label={ariaLabel}>
    {Array.from({ length: rows }).map((_, idx) => {
      const isUser = idx % 2 === 1;
      return (
        <div key={idx} className={`flex items-start gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}>
          {!isUser && <ShimmerBlock className="h-8 w-8 rounded-xl shrink-0" />}
          <div className={`max-w-[75%] space-y-1.5 flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
            <ShimmerBlock className="h-2.5 w-24 rounded" />
            <ShimmerBlock
              className={`rounded-2xl ${isUser ? 'h-11 w-48 sm:w-64 rounded-tr-sm' : 'h-16 w-60 sm:w-80 rounded-tl-sm'}`}
            />
          </div>
          {isUser && <ShimmerBlock className="h-8 w-8 rounded-xl shrink-0" />}
        </div>
      );
    })}
  </div>
);

/** Skeleton matching Account Profile page (`UserProfilePage`). */
export const UserProfileSkeleton: React.FC<{ ariaLabel?: string }> = ({
  ariaLabel = 'Loading profile',
}) => (
  <div className="mx-auto max-w-4xl p-6 space-y-6" role="status" aria-label={ariaLabel}>
    <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-2xs">
      <ShimmerBlock className="h-20 w-20 rounded-2xl shrink-0" />
      <div className="flex-1 space-y-2.5">
        <ShimmerBlock className="h-6 w-52 rounded-lg" />
        <ShimmerBlock className="h-4 w-64 max-w-full rounded-md" />
        <div className="flex gap-2 pt-1">
          <ShimmerBlock className="h-5 w-20 rounded-full" />
          <ShimmerBlock className="h-5 w-24 rounded-full" />
        </div>
      </div>
    </div>
    <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-5">
      <ShimmerBlock className="h-5 w-44 rounded-md" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="space-y-2">
            <ShimmerBlock className="h-3.5 w-28 rounded" />
            <ShimmerBlock className="h-10 w-full rounded-xl" />
          </div>
        ))}
      </div>
      <div className="flex justify-end pt-2">
        <ShimmerBlock className="h-10 w-36 rounded-xl" />
      </div>
    </div>
  </div>
);

/** Skeleton matching System Admin accounts table (`SystemAdminPage`). */
export const AdminTableSkeleton: React.FC<{ rows?: number; ariaLabel?: string }> = ({
  rows = 6,
  ariaLabel = 'Loading accounts table',
}) => (
  <div className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden" role="status" aria-label={ariaLabel}>
    <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 grid grid-cols-4 gap-3">
      <ShimmerBlock className="h-3.5 w-24 rounded" />
      <ShimmerBlock className="h-3.5 w-20 rounded" />
      <ShimmerBlock className="h-3.5 w-16 rounded" />
      <ShimmerBlock className="h-3.5 w-16 rounded ml-auto" />
    </div>
    <div className="divide-y divide-slate-100">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="px-4 py-3.5 grid grid-cols-4 gap-3 items-center">
          <div className="space-y-1.5 min-w-0">
            <ShimmerBlock className="h-3.5 w-32 max-w-full rounded" />
            <ShimmerBlock className="h-2.5 w-40 max-w-full rounded" />
          </div>
          <ShimmerBlock className="h-5 w-16 rounded-full" />
          <ShimmerBlock className="h-5 w-20 rounded-full" />
          <div className="flex justify-end gap-2">
            <ShimmerBlock className="h-7 w-14 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

/** Skeleton matching System Admin audit logs (`SystemAdminPage`). */
export const AdminAuditSkeleton: React.FC<{ rows?: number; ariaLabel?: string }> = ({
  rows = 6,
  ariaLabel = 'Loading audit logs',
}) => (
  <div className="space-y-2.5" role="status" aria-label={ariaLabel}>
    {Array.from({ length: rows }).map((_, idx) => (
      <div key={idx} className="rounded-2xl border border-slate-200/80 bg-white p-3.5 flex items-center justify-between gap-4">
        <div className="space-y-1.5 flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <ShimmerBlock className="h-4 w-24 rounded-full" />
            <ShimmerBlock className="h-3.5 w-44 max-w-full rounded" />
          </div>
          <ShimmerBlock className="h-3 w-3/4 rounded" />
        </div>
        <ShimmerBlock className="h-3.5 w-28 rounded shrink-0" />
      </div>
    ))}
  </div>
);

/** Skeleton matching System Admin maintenance setting panel (`SystemAdminPage`). */
export const AdminMaintenanceSkeleton: React.FC<{ ariaLabel?: string }> = ({
  ariaLabel = 'Loading maintenance settings',
}) => (
  <div className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-4" role="status" aria-label={ariaLabel}>
    <div className="flex items-center justify-between gap-4">
      <div className="space-y-2 flex-1">
        <ShimmerBlock className="h-4 w-48 rounded-md" />
        <ShimmerBlock className="h-3 w-72 max-w-full rounded" />
      </div>
      <ShimmerBlock className="h-7 w-12 rounded-full shrink-0" />
    </div>
    <ShimmerBlock className="h-24 w-full rounded-xl" />
    <div className="flex justify-end">
      <ShimmerBlock className="h-9 w-32 rounded-xl" />
    </div>
  </div>
);

/** Skeleton matching 2D/SLAM Map Canvas viewport (`SlamStudioPage`, `MappingStudioPage`). */
export const MapViewportSkeleton: React.FC<{ className?: string; ariaLabel?: string }> = ({
  className = 'w-full h-full min-h-[280px]',
  ariaLabel = 'Loading map viewport',
}) => (
  <div
    className={`relative rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 flex flex-col justify-between overflow-hidden ${className}`}
    role="status"
    aria-label={ariaLabel}
  >
    <div className="flex items-center justify-between gap-3">
      <ShimmerBlock className="h-6 w-36 rounded-lg" />
      <ShimmerBlock className="h-6 w-24 rounded-full" />
    </div>
    <div className="my-auto mx-auto w-3/4 max-w-md space-y-3 py-6">
      <ShimmerBlock className="h-32 w-full rounded-2xl" />
      <div className="grid grid-cols-3 gap-3">
        <ShimmerBlock className="h-10 rounded-xl" />
        <ShimmerBlock className="h-10 rounded-xl" />
        <ShimmerBlock className="h-10 rounded-xl" />
      </div>
    </div>
    <div className="flex items-center justify-between gap-3">
      <ShimmerBlock className="h-5 w-28 rounded-md" />
      <ShimmerBlock className="h-5 w-32 rounded-md" />
    </div>
  </div>
);

/** Skeleton matching Settings Robot & Hardware panel (`SettingsPage`). */
export const SettingsRobotSkeleton: React.FC<{ ariaLabel?: string }> = ({
  ariaLabel = 'Loading robot settings',
}) => (
  <div className="space-y-4" role="status" aria-label={ariaLabel}>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {Array.from({ length: 2 }).map((_, idx) => (
        <div key={idx} className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <ShimmerBlock className="h-4 w-36 rounded-md" />
            <ShimmerBlock className="h-5 w-20 rounded-full" />
          </div>
          <ShimmerBlock className="h-3.5 w-48 rounded" />
          <div className="grid grid-cols-2 gap-2 pt-1">
            <ShimmerBlock className="h-8 rounded-xl" />
            <ShimmerBlock className="h-8 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

/** Skeleton matching generic Settings sub-page list rows (`SettingsPage`). */
export const SettingsRowsSkeleton: React.FC<{ rows?: number; ariaLabel?: string }> = ({
  rows = 4,
  ariaLabel = 'Loading settings data',
}) => (
  <div className="space-y-2.5" role="status" aria-label={ariaLabel}>
    {Array.from({ length: rows }).map((_, idx) => (
      <div key={idx} className="rounded-2xl border border-slate-200/80 bg-white p-4 flex items-center justify-between gap-4">
        <div className="space-y-2 flex-1 min-w-0">
          <ShimmerBlock className="h-4 w-44 max-w-full rounded-md" />
          <ShimmerBlock className="h-3 w-64 max-w-full rounded" />
        </div>
        <ShimmerBlock className="h-8 w-24 rounded-xl shrink-0" />
      </div>
    ))}
  </div>
);

/** Skeleton matching Face Profile Modal body (`FaceProfileModal`). */
export const FaceProfileModalSkeleton: React.FC<{ ariaLabel?: string }> = ({
  ariaLabel = 'Loading face profile',
}) => (
  <div className="space-y-4 py-4" role="status" aria-label={ariaLabel}>
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
      <div className="space-y-2 flex-1">
        <ShimmerBlock className="h-4 w-40 rounded-md" />
        <ShimmerBlock className="h-3 w-56 max-w-full rounded" />
      </div>
      <ShimmerBlock className="h-6 w-20 rounded-full" />
    </div>
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
      {Array.from({ length: 5 }).map((_, idx) => (
        <div key={idx} className="rounded-2xl border border-slate-200/80 bg-white p-2.5 space-y-2">
          <ShimmerBlock className="aspect-square w-full rounded-xl" />
          <ShimmerBlock className="h-3 w-12 mx-auto rounded" />
        </div>
      ))}
    </div>
  </div>
);
