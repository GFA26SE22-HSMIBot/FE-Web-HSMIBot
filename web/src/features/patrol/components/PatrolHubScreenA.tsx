import { useAppTranslation } from '../../../i18n';
import { useAppDialog } from '../../../components/ui/AppDialogProvider';
import React, { useState } from 'react';
import { PatrolSchedule } from '../../../types';
import {
  CalendarClock,
  Plus,
  Play,
  Pause,
  Anchor,
  Search,
  Filter,
  Shield,
  Clock,
  Navigation,
  ToggleLeft,
  ToggleRight,
  Edit3,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Radio,
  Sparkles,
  ArrowUpRight,
  ArrowRight,
  Layers,
  BatteryCharging,
  Activity,
  RotateCcw
} from 'lucide-react';
import { 
  ExecutionState, 
  INITIAL_EXECUTION_STATE 
} from '../types';

interface PatrolHubScreenAProps {
  schedules: PatrolSchedule[];
  onSelectSchedule: (scheduleId: string) => void;
  onEditSchedule?: (scheduleId: string) => void;
  onCreateNewSchedule: () => void;
  onToggleScheduleActive: (scheduleId: string) => void;
  onRunNow: (schedule: PatrolSchedule) => void;
  onDeleteSchedule: (scheduleId: string) => void;
  onNavigateToWorkflow?: (workflowId?: string, workflowName?: string) => void;
  activeExecution?: ExecutionState;
  onExecutionControl?: (action: 'pause' | 'resume' | 'dock') => void;
  onNavigateToOperatorControl?: (executionId?: string) => void;
  lang: 'vi' | 'en';
}

export const PatrolHubScreenA: React.FC<PatrolHubScreenAProps> = ({
  schedules,
  onSelectSchedule,
  onEditSchedule,
  onCreateNewSchedule,
  onToggleScheduleActive,
  onRunNow,
  onDeleteSchedule,
  onNavigateToWorkflow,
  activeExecution = INITIAL_EXECUTION_STATE,
  onExecutionControl,
  onNavigateToOperatorControl,
  lang
}) => {
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();
  const { confirm } = useAppDialog();
  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<'all' | 'daily' | 'away' | 'weekend'>('all');

  // Internal Execution State overrides for immediate UI reactivity
  const [executionState, setExecutionState] = useState<ExecutionState>(activeExecution);

  // Sync if parent prop changes
  React.useEffect(() => {
    setExecutionState(activeExecution);
  }, [activeExecution]);

  // Filter calculations
  const totalCount = schedules.length;
  const activeCount = schedules.filter((s) => s.active).length;
  const nextScheduled = schedules.find((s) => s.active);

  // Completed steps calculation for active workflow
  const completedStepsCount =
    executionState.status === 'completed'
      ? executionState.totalSteps
      : Math.max(0, executionState.currentStepIndex - 1);
  const completionPercent = Math.round(
    (completedStepsCount / (executionState.totalSteps || 1)) * 100
  );

  const filteredSchedules = schedules.filter((s) => {
    const name = (lang === 'vi' ? s.nameVI : s.nameEN).toLowerCase();
    const routeName = (lang === 'vi' ? s.routeNameVI : s.routeNameEN).toLowerCase();
    const zones = (lang === 'vi' ? s.zonesVI : s.zonesEN).join(' ').toLowerCase();
    const wfName = (s.workflowName || '').toLowerCase();
    const matchesSearch =
      name.includes(searchQuery.toLowerCase()) ||
      routeName.includes(searchQuery.toLowerCase()) ||
      zones.includes(searchQuery.toLowerCase()) ||
      wfName.includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;

    if (filterCategory === 'daily') {
      return (
        s.triggerType === 'time' &&
        (s.days.length === 7 || s.frequencyEN.toLowerCase().includes('daily'))
      );
    }
    if (filterCategory === 'away') {
      return s.triggerType === 'away_mode';
    }
    if (filterCategory === 'weekend') {
      return (
        s.days.includes('Sat') &&
        s.days.includes('Sun') &&
        s.frequencyEN.toLowerCase().includes('weekend')
      );
    }
    return true;
  });

  const handlePauseResume = () => {
    const nextStatus = executionState.status === 'paused' ? 'running' : 'paused';
    setExecutionState(prev => ({
      ...prev,
      status: nextStatus
    }));
    onExecutionControl?.(nextStatus === 'paused' ? 'pause' : 'resume');
  };

  const handleReturnToDock = () => {
    setExecutionState(prev => ({
      ...prev,
      status: 'returning',
      currentStepNameVI: 'Điều hướng khẩn cấp về Trạm Sạc Tự Động',
      currentStepNameEN: 'Navigating to Auto-Docking Station'
    }));
    onExecutionControl?.('dock');
  };

  const isPaused = executionState.status === 'paused';
  const isReturning = executionState.status === 'returning';
  const progressPercent = Math.round((executionState.currentStepIndex / executionState.totalSteps) * 100);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-200">
      {/* =========================================================================
          1. CURRENTLY PATROLLING HERO STATUS BANNER
          ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Active Mission Execution Card (7 cols) */}
        <div 
          id="card-currently-patrolling" 
          className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between relative overflow-hidden"
        >
          {/* Accent top line */}
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#0284C7] via-[#06B6D4] to-[#10B981]" />

          <div>
            {/* Header with Live Ping and Linked Workflow Chip */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center space-x-2.5">
                <span className="relative flex h-3 w-3">
                  <span
                    className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                      isPaused ? 'bg-amber-400' : 'bg-emerald-400'
                    }`}
                  />
                  <span
                    className={`relative inline-flex rounded-full h-3 w-3 ${
                      isPaused ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                  />
                </span>
                <div>
                  <div className="text-[11px] font-mono uppercase font-black tracking-wider text-slate-400">
                    {t('scheduler:currentlyPatrolling')}
                  </div>
                  <h2 className="text-base font-black text-slate-900 tracking-tight flex items-center space-x-2">
                    <span>{lang === 'vi' ? executionState.titleVI : executionState.titleEN}</span>
                  </h2>
                </div>
              </div>

              {/* Status & Robot Info Badges */}
              <div className="flex items-center space-x-2">
                <span className="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200 flex items-center space-x-1">
                  <Activity className="w-3 h-3 text-[#0284C7]" />
                  <span>{executionState.robotId}</span>
                </span>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold border flex items-center space-x-1.5 ${
                    isPaused
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : isReturning
                        ? 'bg-sky-50 text-sky-700 border-sky-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  <Radio className="w-3 h-3" />
                  <span>
                    {isPaused
                      ? t('scheduler:paused_1')
                      : isReturning
                        ? t('scheduler:returningToDock')
                        : t('scheduler:activePatrol')}
                  </span>
                </span>
              </div>
            </div>

            {/* Linked Workflow Definition Pill */}
            {executionState.workflowName && (
              <div className="mt-2.5 flex items-center space-x-2 text-xs">
                <span className="text-slate-400 text-[11px]">
                  {t('scheduler:sourceWorkflow_1')}
                </span>
                <button
                  type="button"
                  id="btn-inspect-running-workflow"
                  onClick={() => onNavigateToWorkflow?.(executionState.workflowId, executionState.workflowName)}
                  className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-sky-50 hover:bg-sky-100 text-[#0284C7] rounded-lg border border-sky-200 font-bold text-[11px] transition cursor-pointer"
                  title={isVI ? 'Xem chi tiết quy trình' : 'Inspect Workflow Definition'}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{executionState.workflowName}</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
            )}

            {/* Waypoints Progress */}
            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center space-x-2 font-mono">
                  <span className="text-slate-500">
                    {t('scheduler:waypointsProgress')}:
                  </span>
                  <strong className="text-slate-900 font-extrabold">
                    {executionState.currentStepIndex}/{executionState.totalSteps} — {progressPercent}%
                  </strong>
                </div>
                <span className="text-[11px] font-mono text-[#0284C7] font-semibold truncate max-w-[280px]">
                  {lang === 'vi' ? executionState.currentStepNameVI : executionState.currentStepNameEN}
                </span>
              </div>

              {/* Progress Bar Segments */}
              <div className="w-full bg-slate-100 rounded-full h-2.5 p-0.5 border border-slate-200 flex gap-1 overflow-hidden">
                {Array.from({ length: executionState.totalSteps }).map((_, idx) => {
                  const isCompleted = idx < executionState.currentStepIndex;
                  const isCurrent = idx === executionState.currentStepIndex;
                  return (
                    <div
                      key={idx}
                      className={`h-full rounded-full flex-1 transition-all ${
                        isCompleted
                          ? 'bg-[#10B981]'
                          : isCurrent
                            ? isPaused
                              ? 'bg-amber-400'
                              : 'bg-[#0284C7] animate-pulse'
                            : 'bg-slate-200'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* Action Buttons: Pause / Resume & Return to Dock */}
          <div className="mt-5 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center space-x-3 text-[11px] text-slate-500 font-mono">
              <div>
                {t('scheduler:estRemaining')}:{' '}
                <strong className="text-slate-800 font-bold">
                  {Math.floor(executionState.estRemainingSeconds / 60)}m {executionState.estRemainingSeconds % 60}s
                </strong>
              </div>
              <span>•</span>
              <div>Tốc độ: <strong>{executionState.speedMps} m/s</strong></div>
            </div>

            <div className="flex items-center space-x-2">
              <button
                type="button"
                id="btn-execution-pause-resume"
                onClick={handlePauseResume}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer border shadow-2xs ${
                  isPaused
                    ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-300'
                    : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                }`}
              >
                {isPaused ? (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{t('scheduler:resume')}</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    <span>{t('scheduler:pause')}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                id="btn-execution-return-dock"
                onClick={handleReturnToDock}
                className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer shadow-2xs"
              >
                <Anchor className="w-3.5 h-3.5 text-slate-500" />
                <span>{t('scheduler:btnReturnDock')}</span>
              </button>

              <button
                type="button"
                id="btn-goto-operator-control"
                onClick={() => onNavigateToOperatorControl?.(executionState.missionId)}
                className="px-3.5 py-1.5 bg-[#0284C7] hover:bg-[#0369A1] text-white rounded-xl text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer shadow-2xs"
              >
                <span>{t('scheduler:operatorControl_1')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Operational Statistics (5 cols) */}
        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3">
          {/* Stat 1: Số bước hiện tại của workflow */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
            <div className="min-w-0 pr-2">
              <span className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider block">
                {t('scheduler:currentStep_1')}
              </span>
              <div className="text-xl font-black text-slate-900 mt-1 flex items-baseline space-x-1.5">
                <span>{t('scheduler:stepOrderNumber', { order: executionState.currentStepIndex })}</span>
                <span className="text-xs font-semibold text-slate-400 font-mono">/ {executionState.totalSteps}</span>
              </div>
              <div
                className="text-[11px] font-medium text-slate-500 truncate mt-1 max-w-[210px]"
                title={lang === 'vi' ? executionState.currentStepNameVI : executionState.currentStepNameEN}
              >
                {lang === 'vi' ? executionState.currentStepNameVI : executionState.currentStepNameEN}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-[#0284C7] flex items-center justify-center font-black shrink-0">
              <Layers className="w-5 h-5" />
            </div>
          </div>

          {/* Stat 2: Số bước đã thực hiện xong */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
            <div className="min-w-0 pr-2">
              <span className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider block">
                {t('scheduler:completedSteps')}
              </span>
              <div className="text-xl font-black text-[#10B981] mt-1 flex items-baseline space-x-1.5">
                <span>{completedStepsCount}</span>
                <span className="text-xs font-semibold text-slate-400 font-mono">/ {executionState.totalSteps} {t('scheduler:steps')}</span>
              </div>
              <div className="text-[11px] font-medium text-slate-500 mt-1">
                {t('scheduler:completionPercentWorkflow', { percent: completionPercent })}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#10B981] flex items-center justify-center font-black shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>

          {/* Stat 3: Workflow tiếp theo nó thực hiện */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
            <div className="min-w-0 pr-2">
              <span className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider block">
                {t('scheduler:nextScheduledWorkflow')}
              </span>
              <div className="text-xs font-bold text-slate-900 mt-1 truncate max-w-[210px]">
                {nextScheduled ? (lang === 'vi' ? (nextScheduled.workflowName || nextScheduled.nameVI) : (nextScheduled.workflowName || nextScheduled.nameEN)) : '—'}
              </div>
              <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                {nextScheduled ? `${t('scheduler:time')}: ${nextScheduled.time || nextScheduled.nextRun || '01:00 AM'}` : '—'}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-black shrink-0">
              <Clock className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          2. ACTION BAR (SEARCH, FILTERS + PRIMARY CTA)
          ========================================================================= */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3.5">
        {/* Search & Filter Group */}
        <div className="flex flex-col sm:flex-row items-center space-y-2 sm:space-y-0 sm:space-x-3 w-full md:w-auto">
          {/* Search Input */}
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              id="input-search-schedules"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('scheduler:searchSchedulesWorkflows')}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0284C7] focus:bg-white transition"
            />
          </div>

          {/* Filter Pills */}
          <div className="flex items-center space-x-1 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
            {(
              [
                { id: 'all', labelVI: 'Tất Cả', labelEN: 'All', count: totalCount },
                { id: 'daily', labelVI: 'Hằng Ngày', labelEN: 'Daily', count: 2 },
                { id: 'away', labelVI: 'Khi Vắng Nhà', labelEN: 'Away-Triggered', count: 1 },
                { id: 'weekend', labelVI: 'Cuối Tuần', labelEN: 'Weekends', count: 1 }
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                id={`filter-btn-${tab.id}`}
                onClick={() => setFilterCategory(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer flex items-center space-x-1.5 ${
                  filterCategory === tab.id
                    ? 'bg-[#0284C7] text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200/80 text-slate-600'
                }`}
              >
                <span>{lang === 'vi' ? tab.labelVI : tab.labelEN}</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                    filterCategory === tab.id
                      ? 'bg-sky-700/70 text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Primary CTA: Create New Schedule */}
        <button
          type="button"
          id="btn-create-new-schedule"
          onClick={onCreateNewSchedule}
          className="w-full md:w-auto px-4.5 py-2.5 bg-[#0284C7] hover:bg-sky-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center shadow-sm shadow-sky-500/20 cursor-pointer"
        >
          <span>{t('scheduler:createNewSchedule')}</span>
        </button>
      </div>

      {/* =========================================================================
          3. SCHEDULE MATRIX TABLE WITH WORKFLOW INTEGRATION
          ========================================================================= */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-50 text-[#0284C7] flex items-center justify-center">
              <CalendarClock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                {t('scheduler:scheduleMatrix')}
              </h3>
              <p className="text-[11px] text-slate-500">
                {t('scheduler:manageSchedulesClickToConfigure')}
              </p>
            </div>
          </div>

          <span className="text-[11px] font-mono text-slate-400 font-semibold">
            {filteredSchedules.length} {t('scheduler:schedules')}
          </span>
        </div>

        {/* Table Content */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-black text-slate-500 uppercase tracking-wider font-mono">
              <tr>
                <th className="py-3.5 px-5">
                  {t('scheduler:scheduleNameMode')}
                </th>
                <th className="py-3.5 px-4">
                  {t('scheduler:linkedWorkflow')}
                </th>
                <th className="py-3.5 px-4">
                  {t('scheduler:triggerTime')}
                </th>
                <th className="py-3.5 px-4">
                  {t('scheduler:routePreset')}
                </th>
                <th className="py-3.5 px-4">
                  {t('scheduler:thFrequency')}
                </th>
                <th className="py-3.5 px-4">
                  {t('scheduler:thStatus')}
                </th>
                <th className="py-3.5 px-5 text-right">
                  {t('scheduler:actions')}
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {filteredSchedules.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <p className="text-xs font-semibold">
                      {t('scheduler:noPatrolSchedulesMatchYour')}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredSchedules.map((sch) => {
                  const name = lang === 'vi' ? sch.nameVI : sch.nameEN;
                  const triggerDisplay =
                    lang === 'vi' ? sch.triggerDisplayVI : sch.triggerDisplayEN;
                  const frequency = lang === 'vi' ? sch.frequencyVI : sch.frequencyEN;
                  const routeName = lang === 'vi' ? sch.routeNameVI : sch.routeNameEN;
                  const zones = lang === 'vi' ? sch.zonesVI : sch.zonesEN;

                  return (
                    <tr
                      key={sch.id}
                      onClick={() => onSelectSchedule(sch.id)}
                      className="hover:bg-slate-50/90 transition-colors cursor-pointer group"
                    >
                      {/* Schedule Name & Security Mode Badge */}
                      <td className="py-4 px-5">
                        <div className="flex items-center space-x-3">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-2xs ${
                              sch.mode === 'stealth'
                                ? 'bg-purple-100 text-purple-700'
                                : sch.mode === 'deterrent'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-sky-100 text-sky-700'
                            }`}
                          >
                            <Shield className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="text-xs font-bold text-slate-900 group-hover:text-[#0284C7] transition-colors flex items-center space-x-1.5">
                              <span>{name}</span>
                              <ArrowUpRight className="w-3 h-3 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                            </div>
                            <div className="flex items-center space-x-1.5 mt-1">
                              <span
                                className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-black uppercase tracking-wider ${
                                  sch.mode === 'stealth'
                                    ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                    : sch.mode === 'deterrent'
                                      ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                      : 'bg-sky-50 text-sky-700 border border-sky-200'
                                }`}
                              >
                                {sch.mode === 'stealth'
                                  ? t('scheduler:stealth')
                                  : sch.mode === 'deterrent'
                                    ? t('scheduler:deterrent')
                                    : t('scheduler:standard')}
                              </span>
                              <span className="text-[10px] font-mono text-slate-400">
                                {sch.waypoints?.length || sch.waypointsCount}{' '}
                                {t('scheduler:pts')}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Linked Workflow Chip */}
                      <td className="py-4 px-4">
                        {sch.workflowName ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onNavigateToWorkflow?.(sch.workflowId, sch.workflowName);
                            }}
                            className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#0284C7] bg-sky-50 hover:bg-sky-100 border border-sky-200 transition cursor-pointer group/wf"
                            title={isVI ? 'Bấm để xem chi tiết quy trình' : 'Click to inspect Workflow details'}
                          >
                            <Layers className="w-3 h-3 text-[#0284C7]" />
                            <span className="truncate max-w-[150px]">{sch.workflowName}</span>
                            <ArrowUpRight className="w-3 h-3 text-[#0284C7] opacity-60 group-hover/wf:opacity-100" />
                          </button>
                        ) : (
                          <span className="text-slate-400 text-[11px] italic font-mono">
                            {t('scheduler:customRoute')}
                          </span>
                        )}
                      </td>

                      {/* Trigger / Time */}
                      <td className="py-4 px-4">
                        <div className="flex items-center space-x-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                          <span className="font-bold text-slate-900 font-mono text-xs">
                            {triggerDisplay}
                          </span>
                        </div>
                      </td>

                      {/* Route Preset */}
                      <td className="py-4 px-4">
                        <div>
                          <div className="text-xs font-bold text-slate-800 flex items-center space-x-1">
                            <Navigation className="w-3 h-3 text-purple-600 shrink-0" />
                            <span className="truncate max-w-[180px]">{routeName}</span>
                          </div>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {zones.slice(0, 3).map((z, idx) => (
                              <span
                                key={idx}
                                className="text-[10px] px-1.5 py-0.2 bg-slate-100 text-slate-700 rounded border border-slate-200"
                              >
                                {z}
                              </span>
                            ))}
                            {zones.length > 3 && (
                              <span className="text-[10px] px-1.5 py-0.2 bg-slate-100 text-slate-500 rounded">
                                +{zones.length - 3}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Frequency */}
                      <td className="py-4 px-4">
                        <div className="text-xs font-semibold text-slate-900">{frequency}</div>
                        <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                          {isVI ? 'Kế tiếp:' : 'Next:'} <strong className="text-slate-800">{sch.nextRun || '—'}</strong>
                        </div>
                      </td>

                      {/* Status Toggle Switch */}
                      <td
                        className="py-4 px-4"
                        onClick={(e) => {
                          e.stopPropagation();
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => onToggleScheduleActive(sch.id)}
                          className="flex items-center space-x-1.5 cursor-pointer select-none"
                        >
                          {sch.active ? (
                            <>
                              <ToggleRight className="w-7 h-7 text-[#10B981]" />
                              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                {t('scheduler:active')}
                              </span>
                            </>
                          ) : (
                            <>
                              <ToggleLeft className="w-7 h-7 text-slate-300" />
                              <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                                {t('scheduler:inactive')}
                              </span>
                            </>
                          )}
                        </button>
                      </td>

                      {/* Actions: Run Now, View Detail / Edit, Delete */}
                      <td
                        className="py-4 px-5 text-right"
                        onClick={(e) => {
                          e.stopPropagation();
                        }}
                      >
                        <div className="flex items-center justify-end space-x-1.5">
                          {/* Run Now Button */}
                          <button
                            type="button"
                            onClick={() => {
                              // Immediately update active execution banner to this schedule
                              setExecutionState({
                                missionId: `exec_${Date.now()}`,
                                scheduleId: sch.id,
                                workflowId: sch.workflowId,
                                titleVI: sch.nameVI,
                                titleEN: sch.nameEN,
                                workflowName: sch.workflowName || sch.nameEN,
                                robotId: 'HSMIBot Alpha',
                                status: 'running',
                                currentStepIndex: 1,
                                totalSteps: sch.waypoints?.length || sch.waypointsCount || 4,
                                currentStepNameVI: sch.waypoints?.[0]?.nameVI || 'Điểm bắt đầu tuần tra',
                                currentStepNameEN: sch.waypoints?.[0]?.nameEN || 'Initial waypoint',
                                batteryPercent: 92,
                                speedMps: 0.4,
                                elapsedSeconds: 0,
                                estRemainingSeconds: 360,
                                mode: sch.mode,
                                stepProgressPercent: 15
                              });
                              onRunNow(sch);
                            }}
                            className="px-2.5 py-1.5 bg-[#0284C7] hover:bg-sky-700 text-white rounded-lg text-[11px] font-bold transition flex items-center space-x-1.5 cursor-pointer shadow-xs"
                            title={t('scheduler:dispatchMissionNow')}
                          >
                            <Play className="w-3 h-3 fill-white text-white" />
                            <span>{t('scheduler:runNow')}</span>
                          </button>

                          {/* View Detail / Edit Button */}
                          <button
                            type="button"
                            onClick={() => (onEditSchedule ? onEditSchedule(sch.id) : onSelectSchedule(sch.id))}
                            className="p-1.5 text-slate-500 hover:text-[#0284C7] rounded-lg hover:bg-slate-100 transition cursor-pointer"
                            title={t('scheduler:editSchedule')}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete Button */}
                          <button
                            type="button"
                            onClick={async () => {
                              const accepted = await confirm({ title: isVI ? 'Xóa lịch tuần tra?' : 'Delete patrol schedule?', description: isVI ? `Lịch “${name}” sẽ bị xóa khỏi danh sách. Robot sẽ không còn lịch này để chạy tự động.` : `“${name}” will be removed from the schedule list and will no longer run automatically.`, confirmLabel: isVI ? 'Xóa lịch' : 'Delete schedule', cancelLabel: isVI ? 'Giữ lại' : 'Keep schedule', tone: 'danger' });
                              if (accepted) onDeleteSchedule(sch.id);
                            }}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition cursor-pointer"
                            title={t('scheduler:delete')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
