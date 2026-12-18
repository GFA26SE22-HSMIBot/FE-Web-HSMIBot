import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Archive, CheckCircle2, CircleHelp, Info, PauseCircle, Play, Trash2, X } from 'lucide-react';

type DialogTone = 'primary' | 'danger' | 'info' | 'success' | 'warning';
type DialogIcon = 'default' | 'activate' | 'deactivate' | 'archive' | 'delete';
export type AppDialogOptions = {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: DialogTone;
  icon?: DialogIcon;
  inputLabel?: string;
  inputPlaceholder?: string;
  defaultValue?: string;
  required?: boolean;
};
type DialogRequest = AppDialogOptions & {
  kind: 'confirm' | 'prompt' | 'alert';
  resolve: (value: boolean | string | null) => void;
};
type DialogContextValue = {
  confirm: (options: AppDialogOptions) => Promise<boolean>;
  prompt: (options: AppDialogOptions) => Promise<string | null>;
  alert: (options: Omit<AppDialogOptions, 'confirmLabel' | 'cancelLabel' | 'inputLabel' | 'inputPlaceholder' | 'defaultValue' | 'required'>) => Promise<void>;
};

const DialogContext = createContext<DialogContextValue | null>(null);

export function useAppDialog() {
  const value = useContext(DialogContext);
  if (!value) throw new Error('useAppDialog must be used inside AppDialogProvider.');
  return value;
}

export const AppDialogProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [request, setRequest] = useState<DialogRequest | null>(null);
  const [input, setInput] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const open = useCallback((kind: DialogRequest['kind'], options: AppDialogOptions) => new Promise<boolean | string | null>((resolve) => {
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setInput(options.defaultValue || '');
    setRequest({ ...options, kind, resolve });
  }), []);
  const confirm = useCallback(async (options: AppDialogOptions) => (await open('confirm', options)) === true, [open]);
  const prompt = useCallback(async (options: AppDialogOptions) => {
    const result = await open('prompt', options);
    return typeof result === 'string' ? result : null;
  }, [open]);
  const alert = useCallback(async (options: Parameters<DialogContextValue['alert']>[0]) => { await open('alert', options); }, [open]);

  const closeWith = useCallback((value: boolean | string | null) => {
    const current = request;
    setRequest(null);
    current?.resolve(value);
  }, [request]);

  useEffect(() => {
    if (!request) {
      previousFocusRef.current?.focus({ preventScroll: true });
      previousFocusRef.current = null;
      return;
    }
    const focusTarget = request.kind === 'prompt' ? inputRef.current : request.kind === 'alert' ? confirmRef.current : cancelRef.current;
    focusTarget?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); closeWith(request.kind === 'alert' ? true : null); }
      if (event.key === 'Enter' && request.kind === 'prompt' && (event.target as HTMLElement)?.tagName === 'INPUT') {
        event.preventDefault();
        const value = inputRef.current?.value.trim() || '';
        if (request.required === false || value) closeWith(value);
      }
      if (event.key === 'Tab') {
        const controls = dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)');
        if (!controls?.length) return;
        const first = controls[0]; const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [request, closeWith]);

  const tone = request?.tone ?? 'primary';
  const isDanger = tone === 'danger';
  const isSuccess = tone === 'success';
  const isWarning = tone === 'warning';
  const isInfo = tone === 'info';

  const Icon = request?.icon === 'activate'
    ? Play
    : request?.icon === 'deactivate'
    ? PauseCircle
    : request?.icon === 'archive'
    ? Archive
    : request?.icon === 'delete'
    ? Trash2
    : request?.kind === 'alert'
    ? (isDanger ? AlertTriangle : isInfo ? Info : CheckCircle2)
    : request?.kind === 'prompt'
    ? CircleHelp
    : isDanger
    ? Trash2
    : isSuccess
    ? CheckCircle2
    : isWarning
    ? AlertTriangle
    : isInfo
    ? Info
    : AlertTriangle;

  const badgeClass = isDanger
    ? 'bg-rose-50 text-rose-600 ring-1 ring-rose-200/80'
    : isSuccess
    ? 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80'
    : isWarning
    ? 'bg-amber-50 text-amber-600 ring-1 ring-amber-200/80'
    : isInfo
    ? 'bg-sky-50 text-sky-600 ring-1 ring-sky-200/80'
    : 'bg-blue-50 text-blue-600 ring-1 ring-blue-200/80';

  const confirmBtnClass = isDanger
    ? 'bg-rose-600 hover:bg-rose-700 shadow-sm shadow-rose-600/20'
    : isSuccess
    ? 'bg-emerald-600 hover:bg-emerald-700 shadow-sm shadow-emerald-600/20'
    : isWarning
    ? 'bg-amber-600 hover:bg-amber-700 shadow-sm shadow-amber-600/20'
    : 'bg-blue-600 hover:bg-blue-700 shadow-sm shadow-blue-600/20';

  return <DialogContext.Provider value={{ confirm, prompt, alert }}>
    {children}
    {request && <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs" onMouseDown={(event) => { if (event.target === event.currentTarget && request.kind !== 'alert') closeWith(null); }}>
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="app-dialog-title" aria-describedby="app-dialog-description" className="w-full max-w-[440px] max-h-[calc(100dvh-2rem)] overflow-y-auto [overflow-wrap:anywhere] rounded-3xl border border-slate-200/90 bg-white shadow-2xl shadow-slate-950/20 animate-in fade-in zoom-in-95 duration-150">
        <div className="relative p-6 pb-5">
          {request.kind !== 'alert' && (
            <button
              type="button"
              onClick={() => closeWith(null)}
              aria-label={request.cancelLabel || 'Đóng'}
              className="absolute right-4 top-4 rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <div className="flex flex-col items-start gap-4">
            <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${badgeClass}`}>
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 w-full pr-4">
              <h2 id="app-dialog-title" className="text-[17px] font-bold tracking-tight text-slate-900">
                {request.title}
              </h2>
              <p id="app-dialog-description" className="mt-2 text-sm leading-relaxed text-slate-600">
                {request.description}
              </p>
            </div>
          </div>
          {request.kind === 'prompt' && (
            <div className="mt-4">
              <label className="block text-xs font-semibold text-slate-700">
                {request.inputLabel}
                <input
                  ref={inputRef}
                  autoFocus
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                  value={input}
                  placeholder={request.inputPlaceholder}
                  onChange={(event) => setInput(event.target.value)}
                />
              </label>
            </div>
          )}
        </div>
        <footer className="flex flex-col-reverse sm:flex-row sm:flex-wrap sm:justify-end gap-2.5 border-t border-slate-100 bg-slate-50/60 px-6 py-4">
          {request.kind !== 'alert' && (
            <button
              ref={cancelRef}
              type="button"
              onClick={() => closeWith(null)}
              className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              {request.cancelLabel || 'Hủy'}
            </button>
          )}
          <button
            ref={confirmRef}
            type="button"
            disabled={request.kind === 'prompt' && request.required !== false && !input.trim()}
            onClick={() => closeWith(request.kind === 'prompt' ? input.trim() : true)}
            className={`inline-flex h-10 items-center justify-center rounded-xl px-5 text-sm font-semibold text-white transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 ${confirmBtnClass}`}
          >
            {request.confirmLabel || (request.kind === 'alert' ? 'Đã hiểu' : request.kind === 'prompt' ? 'Tiếp tục' : 'Xác nhận')}
          </button>
        </footer>
      </section>
    </div>}
  </DialogContext.Provider>;
};
