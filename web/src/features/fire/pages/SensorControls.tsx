import { Loader2, Save } from 'lucide-react';
import { useAppTranslation } from '../../../i18n';

export function AlertSwitch({ name, enabled, disabled, onChange }: {
  name: string;
  enabled: boolean;
  disabled: boolean;
  onChange: (enabled: boolean) => void;
}) {
  const { t, isVI } = useAppTranslation();
  return (
    <label className="inline-flex flex-col items-end gap-1 cursor-pointer shrink-0 mt-0.5">
      <span className="relative inline-flex items-center">
        <input type="checkbox" className="sr-only peer" aria-label={`${t('fire:monitoringToggle')} — ${name}`}
          disabled={disabled} checked={enabled} onChange={event => onChange(event.target.checked)} />
        <span className="w-10 h-5.5 bg-slate-200 rounded-full peer-focus-visible:ring-2 peer-focus-visible:ring-blue-400 peer-disabled:opacity-60 peer-checked:bg-emerald-600 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4.5 after:w-4.5 after:transition-all" />
      </span>
      <span className={`text-[10px] font-bold ${enabled ? 'text-emerald-700' : 'text-slate-400'}`}>
        {enabled ? (isVI ? 'Cảnh báo: Bật' : 'Alerts: On') : (isVI ? 'Cảnh báo: Tắt' : 'Alerts: Off')}
      </span>
    </label>
  );
}

type ThresholdProps = {
  level: 'warning' | 'critical';
  label: string;
  value: number | null;
  unit: string;
  disabled: boolean;
  onChange: (value: number | null) => void;
  help?: string;
  recovery?: {
    label: string;
    value: number | null;
    onChange: (value: number | null) => void;
  };
};

export function ThresholdField({ level, label, value, unit, disabled, onChange, help, recovery }: ThresholdProps) {
  const { t } = useAppTranslation();
  const warning = level === 'warning';
  const panel = warning ? 'bg-amber-50/50 border-amber-200/80 text-amber-950' : 'bg-red-50/50 border-red-200/80 text-red-950';
  const badge = warning ? 'text-amber-800 bg-amber-100 border-amber-300' : 'text-red-800 bg-red-100 border-red-300';
  const border = warning ? 'border-amber-300 focus:border-amber-500 focus:ring-amber-200' : 'border-red-300 focus:border-red-500 focus:ring-red-200';

  function input(title: string, current: number | null, change: ThresholdProps['onChange']) {
    return (
      <div className="relative mt-1">
        <input type="number" aria-label={title} disabled={disabled}
          {...(recovery && { required: true, min: 0, max: 1023, step: 1 })}
          value={current ?? ''}
          onChange={event => change(event.target.value === '' ? null : Number(event.target.value))}
          className={`w-full pl-3.5 pr-14 py-2 bg-white rounded-xl border focus:ring-2 text-xs font-black text-slate-900 outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${border}`}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 select-none">{unit}</span>
      </div>
    );
  }

  return (
    <div className={`min-w-0 p-3.5 rounded-2xl border flex flex-col justify-between space-y-2 ${panel}`}>
      <div>
        <div className="flex items-start justify-between gap-1.5 min-h-[38px]">
          <span className="text-xs font-bold leading-snug">{label}</span>
          <span className={`text-[10px] font-mono font-bold border px-1.5 py-0.5 rounded shrink-0 ${badge}`}>
            {t(warning ? 'fire:badgeYellow' : 'fire:badgeRed')}
          </span>
        </div>
        {input(label, value, onChange)}
      </div>
      {recovery && (
        <div>
          <span className="text-[11px] font-semibold">{recovery.label}</span>
          {input(recovery.label, recovery.value, recovery.onChange)}
        </div>
      )}
      {help && <p className={`text-[10px] leading-tight min-h-[28px] flex items-center ${warning ? 'text-amber-800' : 'text-red-800'}`}>{help}</p>}
    </div>
  );
}

export function SaveThresholds({ busy, disabled, changed, onClick }: {
  busy: boolean;
  disabled: boolean;
  changed: boolean;
  onClick?: () => void;
}) {
  const { t } = useAppTranslation();
  return (
    <button type={onClick ? 'button' : 'submit'} disabled={busy || disabled} onClick={onClick}
      className={`px-4 py-2 rounded-xl text-xs font-extrabold shadow-sm transition flex items-center space-x-1.5 cursor-pointer disabled:opacity-50 text-white ${
        changed ? 'bg-blue-600 hover:bg-blue-700 ring-2 ring-blue-300 ring-offset-1' : 'bg-slate-800 hover:bg-slate-900'
      }`}>
      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
      <span>{t(busy ? 'fire:btnSaving' : 'fire:btnSave')}</span>
      {changed && !busy && <span className="w-2 h-2 rounded-full bg-amber-300 animate-pulse ml-0.5" title={t('fire:hasUnsavedChanges')} />}
    </button>
  );
}
