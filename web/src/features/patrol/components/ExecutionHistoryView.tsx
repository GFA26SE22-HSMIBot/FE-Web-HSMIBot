import { useAppTranslation } from '../../../i18n';
import React, { useState, useMemo } from 'react';
import { 
  History, 
  Search, 
  Filter, 
  ChevronDown, 
  Layers, 
  CheckCircle2, 
  AlertTriangle, 
  Clock, 
  Play, 
  Download, 
  FileText, 
  X, 
  Activity, 
  Shield, 
  RotateCcw,
  Eye,
  Bot
} from 'lucide-react';
import { ExecutionHistoryItem } from '../types';
import { Language } from '../../../types';

interface ExecutionHistoryViewProps {
  historyList: ExecutionHistoryItem[];
  lang: Language;
  onNavigateToWorkflow?: (workflowId?: string, workflowName?: string) => void;
  onRunAgain?: (item: ExecutionHistoryItem) => void;
}

export const ExecutionHistoryView: React.FC<ExecutionHistoryViewProps> = ({
  historyList,
  lang,
  onNavigateToWorkflow,
  onRunAgain
}) => {
  const { t, isVI, translateStatus, translateStepType, translateRole, translateSeverity } = useAppTranslation();
  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SUCCESS' | 'FAILED' | 'PARTIAL'>('ALL');
  const [triggerFilter, setTriggerFilter] = useState<'ALL' | 'schedule' | 'manual'>('ALL');
  const [selectedLogItem, setSelectedLogItem] = useState<ExecutionHistoryItem | null>(null);

  // Filtered List
  const filteredList = useMemo(() => {
    return historyList.filter((item) => {
      const q = searchQuery.toLowerCase();
      const title = (lang === 'vi' ? item.titleVI : item.titleEN).toLowerCase();
      const wf = (item.workflowName || '').toLowerCase();
      const robot = item.robotId.toLowerCase();
      const summary = (lang === 'vi' ? item.summaryVI : item.summaryEN).toLowerCase();

      const matchesSearch = title.includes(q) || wf.includes(q) || robot.includes(q) || summary.includes(q);
      if (!matchesSearch) return false;

      if (statusFilter !== 'ALL' && item.status.toUpperCase() !== statusFilter) {
        return false;
      }

      if (triggerFilter !== 'ALL' && item.triggerType !== triggerFilter) {
        return false;
      }

      return true;
    });
  }, [historyList, searchQuery, statusFilter, triggerFilter, lang]);

  // Summary Metrics
  const totalRuns = historyList.length;
  const successRuns = historyList.filter(h => h.status.toUpperCase() === 'SUCCESS').length;
  const successRate = totalRuns > 0 ? Math.round((successRuns / totalRuns) * 100) : 100;
  const totalWaypointsChecked = historyList.reduce((acc, curr) => acc + (curr.completedSteps || 0), 0);

  // Export CSV handler
  const handleExportCSV = () => {
    const headers = ['ID', 'Timestamp', 'Title', 'Workflow', 'Robot', 'Duration', 'Status', 'Trigger', 'Summary'];
    const rows = filteredList.map(item => [
      item.id,
      `"${item.startTime}"`,
      `"${lang === 'vi' ? item.titleVI : item.titleEN}"`,
      `"${item.workflowName || ''}"`,
      item.robotId,
      item.duration,
      item.status,
      item.triggerType,
      `"${(lang === 'vi' ? item.summaryVI : item.summaryEN).replace(/"/g, '""')}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `hsmibot_execution_history_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* 1. TOP STATS CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Total Executions */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4.5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black text-slate-500 uppercase tracking-wider font-mono">
              {t('scheduler:totalExecutions')}
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <History className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black text-slate-900">{totalRuns}</span>
            <span className="text-xs text-slate-500 font-medium">
              {t('scheduler:runsCompleted')}
            </span>
          </div>
        </div>

        {/* Metric 2: Success Rate */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4.5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black text-slate-500 uppercase tracking-wider font-mono">
              {t('scheduler:successRate')}
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black text-emerald-600">{successRate}%</span>
            <span className="text-xs text-slate-500 font-medium">
              {successRuns}/{totalRuns} {t('scheduler:missions')}
            </span>
          </div>
        </div>

        {/* Metric 3: Waypoints Checked */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4.5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black text-slate-500 uppercase tracking-wider font-mono">
              {t('scheduler:waypointsInspected')}
            </span>
            <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <Shield className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black text-slate-900">{totalWaypointsChecked}</span>
            <span className="text-xs text-slate-500 font-medium">
              {t('scheduler:checkpointsCleared')}
            </span>
          </div>
        </div>

        {/* Metric 4: Fleet Status */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4.5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black text-slate-500 uppercase tracking-wider font-mono">
              {t('scheduler:activeRobot')}
            </span>
            <div className="w-8 h-8 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center">
              <Bot className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-xl font-black text-slate-900 font-mono">HSMIBot Alpha</span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              {lang === 'vi' ? 'Trực tuyến' : 'Online'}
            </span>
          </div>
        </div>
      </div>

      {/* 2. MAIN HISTORY TABLE CARD */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Header with Title & Export Button */}
        <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shadow-2xs">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900">
                {t('scheduler:executionMissionHistory')}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {t('scheduler:completeAuditTrailOfActual')}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2.5 self-start md:self-auto">
            <button
              type="button"
              id="btn-export-history-csv"
              onClick={handleExportCSV}
              className="px-3.5 py-2 text-xs font-bold text-slate-700 hover:text-[#0284C7] bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition cursor-pointer flex items-center space-x-1.5 shadow-2xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t('scheduler:exportCsv')}</span>
            </button>
          </div>
        </div>

        {/* Filter Controls Row */}
        <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              id="input-history-search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('scheduler:searchByMissionWorkflowRobot')}
              className="w-full pl-9 pr-4 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 transition"
            />
          </div>

          {/* Dropdown Filters */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Status Filter */}
            <div className="relative inline-flex items-center">
              <select
                id="select-history-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="appearance-none pl-3 pr-8 py-2 bg-white border border-slate-300 hover:border-[#0284C7] rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 cursor-pointer shadow-2xs transition"
              >
                <option value="ALL">{t('scheduler:outcomeAll')}</option>
                <option value="SUCCESS">{t('scheduler:outcomeSuccess')}</option>
                <option value="PARTIAL">{t('scheduler:outcomeWarning')}</option>
                <option value="FAILED">{t('scheduler:outcomeFailed')}</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 pointer-events-none" />
            </div>

            {/* Trigger Type Filter */}
            <div className="relative inline-flex items-center">
              <select
                id="select-history-trigger"
                value={triggerFilter}
                onChange={(e) => setTriggerFilter(e.target.value as any)}
                className="appearance-none pl-3 pr-8 py-2 bg-white border border-slate-300 hover:border-[#0284C7] rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 cursor-pointer shadow-2xs transition"
              >
                <option value="ALL">{t('scheduler:triggerAll')}</option>
                <option value="schedule">{t('scheduler:triggerScheduled')}</option>
                <option value="manual">{t('scheduler:triggerManual')}</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 pointer-events-none" />
            </div>

            {/* Reset Filters */}
            {(searchQuery.trim() !== '' || statusFilter !== 'ALL' || triggerFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                  setTriggerFilter('ALL');
                }}
                className="px-2.5 py-2 text-xs font-bold text-slate-500 hover:text-rose-600 bg-white hover:bg-rose-50 border border-slate-300 hover:border-rose-200 rounded-xl transition cursor-pointer"
                title="Đặt lại bộ lọc"
              >
                {t('scheduler:reset')}
              </button>
            )}
          </div>
        </div>

        {/* Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-black text-slate-500 uppercase tracking-wider font-mono">
              <tr>
                <th className="py-3.5 px-5">{t('scheduler:timestamp')}</th>
                <th className="py-3.5 px-4">{t('scheduler:missionSchedule')}</th>
                <th className="py-3.5 px-4">{t('scheduler:sourceWorkflow')}</th>
                <th className="py-3.5 px-4">{t('scheduler:executorRobot')}</th>
                <th className="py-3.5 px-4">{t('scheduler:thDuration')}</th>
                <th className="py-3.5 px-4">{t('scheduler:outcome')}</th>
                <th className="py-3.5 px-5">{t('scheduler:summary')}</th>
                <th className="py-3.5 px-4 text-right">{t('scheduler:actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <History className="w-8 h-8 mx-auto mb-2 text-slate-300 stroke-[1.5]" />
                    <p className="text-sm font-bold text-slate-600">
                      {t('scheduler:noExecutionHistoryFound')}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      {t('scheduler:tryAdjustingYourSearchTerms')}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredList.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition group">
                    {/* Timestamp */}
                    <td className="py-3.5 px-5 font-mono text-slate-600 whitespace-nowrap">
                      <div className="flex items-center space-x-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{item.startTime}</span>
                      </div>
                    </td>

                    {/* Mission / Schedule Title */}
                    <td className="py-3.5 px-4">
                      <div className="space-y-0.5">
                        <div className="font-bold text-slate-900">
                          {lang === 'vi' ? item.titleVI : item.titleEN}
                        </div>
                        <div className="flex items-center space-x-1.5">
                          <span className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-bold ${
                            item.triggerType === 'manual'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}>
                            {item.triggerType === 'manual'
                              ? (t('scheduler:manual'))
                              : (t('scheduler:scheduled'))}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">{item.id}</span>
                        </div>
                      </div>
                    </td>

                    {/* Source Workflow */}
                    <td className="py-3.5 px-4">
                      {item.workflowName ? (
                        <button
                          type="button"
                          onClick={() => onNavigateToWorkflow?.(item.workflowId, item.workflowName)}
                          className="inline-flex items-center space-x-1.5 text-xs font-bold text-[#0284C7] hover:text-sky-700 bg-sky-50/80 hover:bg-sky-100 px-2.5 py-1 rounded-lg border border-sky-100 transition cursor-pointer"
                          title={t('scheduler:viewThisWorkflowDefinition')}
                        >
                          <Layers className="w-3.5 h-3.5" />
                          <span className="truncate max-w-[150px]">{item.workflowName}</span>
                        </button>
                      ) : (
                        <span className="text-slate-400 text-xs font-mono">—</span>
                      )}
                    </td>

                    {/* Executor Robot */}
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-bold">
                        {item.robotId}
                      </span>
                    </td>

                    {/* Duration */}
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {item.duration}
                    </td>

                    {/* Outcome Status */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold border ${
                        item.status.toUpperCase() === 'SUCCESS'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : item.status.toUpperCase() === 'FAILED'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${
                          item.status.toUpperCase() === 'SUCCESS' ? 'bg-emerald-500' : 'bg-amber-500'
                        }`} />
                        <span>
                          {lang === 'vi'
                            ? item.status.toUpperCase() === 'SUCCESS'
                              ? 'THÀNH CÔNG'
                              : item.status.toUpperCase() === 'FAILED'
                              ? 'THẤT BẠI'
                              : 'CẢNH BÁO'
                            : item.status}{' '}
                          ({item.completedSteps}/{item.totalSteps})
                        </span>
                      </span>
                    </td>

                    {/* Summary Diagnostics */}
                    <td className="py-3.5 px-5 text-slate-600 max-w-sm truncate" title={lang === 'vi' ? item.summaryVI : item.summaryEN}>
                      {lang === 'vi' ? item.summaryVI : item.summaryEN}
                    </td>

                    {/* Action Buttons */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end space-x-2">
                        <button
                          type="button"
                          onClick={() => setSelectedLogItem(item)}
                          className="px-2.5 py-1 text-xs font-bold text-slate-600 hover:text-[#0284C7] bg-white border border-slate-200 hover:border-sky-300 rounded-lg transition cursor-pointer flex items-center space-x-1 shadow-2xs"
                          title={t('scheduler:viewDetailedReportAndSensor')}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{t('scheduler:viewLog')}</span>
                        </button>

                        {onRunAgain && (
                          <button
                            type="button"
                            onClick={() => onRunAgain(item)}
                            className="px-2.5 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100 bg-emerald-50 border border-emerald-200 rounded-lg transition cursor-pointer flex items-center space-x-1 shadow-2xs"
                            title={t('scheduler:rerunThisMissionNow')}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{t('scheduler:rerun')}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. DETAILED MISSION AUDIT LOG MODAL */}
      {selectedLogItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4.5 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                  <Activity className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">
                    {t('scheduler:missionExecutionAuditLog')}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono">
                    {lang === 'vi' ? `Mã: ${selectedLogItem.id} • Robot: ${selectedLogItem.robotId}` : `ID: ${selectedLogItem.id} • Robot: ${selectedLogItem.robotId}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLogItem(null)}
                className="w-8 h-8 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {/* Mission Summary Card */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-black text-slate-900">
                    {lang === 'vi' ? selectedLogItem.titleVI : selectedLogItem.titleEN}
                  </h4>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-emerald-100 text-emerald-800">
                    {lang === 'vi'
                      ? selectedLogItem.status.toUpperCase() === 'SUCCESS'
                        ? 'Thành công'
                        : selectedLogItem.status.toUpperCase() === 'FAILED'
                        ? 'Thất bại'
                        : 'Cảnh báo'
                      : selectedLogItem.status}{' '}
                    ({selectedLogItem.completedSteps}/{selectedLogItem.totalSteps} {t('scheduler:steps')})
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 text-xs font-mono text-slate-600">
                  <div>
                    <span className="text-slate-400 block text-[10px]">
                      {t('scheduler:startTime')}
                    </span>
                    <strong className="text-slate-800">{selectedLogItem.startTime}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">
                      {t('scheduler:duration')}
                    </span>
                    <strong className="text-slate-800">{selectedLogItem.duration}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">
                      {t('scheduler:trigger')}
                    </span>
                    <strong className="text-slate-800 uppercase">
                      {selectedLogItem.triggerType === 'manual'
                        ? (t('scheduler:manual'))
                        : (t('scheduler:scheduled'))}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">
                      {t('scheduler:executorRobot_1')}
                    </span>
                    <strong className="text-slate-800">{selectedLogItem.robotId}</strong>
                  </div>
                </div>
              </div>

              {/* Summary Description */}
              <div>
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">
                  {t('scheduler:sensorEnvironmentalReport')}
                </label>
                <div className="p-3 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 leading-relaxed font-medium">
                  {lang === 'vi' ? selectedLogItem.summaryVI : selectedLogItem.summaryEN}
                </div>
              </div>

              {/* Step Execution Sequence */}
              <div>
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-2">
                  {t('scheduler:waypointExecutionAuditTrail')}
                </label>
                <div className="space-y-2 font-mono text-xs">
                  {Array.from({ length: selectedLogItem.totalSteps }).map((_, idx) => (
                    <div 
                      key={idx}
                      className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between"
                    >
                      <div className="flex items-center space-x-2.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <div>
                          <span className="font-bold text-slate-800">
                            {t('scheduler:waypointScanCompleted', { index: idx + 1 })}
                          </span>
                          <p className="text-[10px] text-slate-400">
                            {t('scheduler:lidar360ClearCameraSnapshot')}
                          </p>
                        </div>
                      </div>
                      <span className="text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded font-bold">
                        {t('scheduler:verified')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end space-x-2">
              <button
                type="button"
                onClick={() => setSelectedLogItem(null)}
                className="px-4 py-2 text-xs font-bold text-slate-700 hover:text-slate-900 bg-white border border-slate-300 rounded-xl cursor-pointer transition shadow-2xs"
              >
                {t('scheduler:close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
