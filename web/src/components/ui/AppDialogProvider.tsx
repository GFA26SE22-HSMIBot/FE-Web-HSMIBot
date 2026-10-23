import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, CircleHelp, Info, Trash2, X } from 'lucide-react';

type DialogTone = 'primary' | 'danger' | 'info';
export type AppDialogOptions = {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: DialogTone;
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
        if (!request.required || value) closeWith(value);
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

  const isDanger = request?.tone === 'danger';
  const isInfo = request?.tone === 'info';
  const Icon = request?.kind === 'alert' ? (isDanger ? AlertTriangle : isInfo ? Info : CheckCircle2)
    : request?.kind === 'prompt' ? CircleHelp : isDanger ? Trash2 : isInfo ? Info : AlertTriangle;

  return <DialogContext.Provider value={{ confirm, prompt, alert }}>
    {children}
    {request && <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[3px]" onMouseDown={(event) => { if (event.target === event.currentTarget && request.kind !== 'alert') closeWith(null); }}>
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="app-dialog-title" aria-describedby="app-dialog-description" className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-950/25">
        <header className="flex items-start gap-3 px-5 pb-4 pt-5">
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${isDanger ? 'bg-rose-50 text-rose-600' : isInfo ? 'bg-sky-50 text-sky-700' : 'bg-indigo-50 text-indigo-600'}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
          <div className="min-w-0 flex-1"><h2 id="app-dialog-title" className="text-base font-bold text-slate-900">{request.title}</h2><p id="app-dialog-description" className="mt-1.5 text-sm leading-6 text-slate-600">{request.description}</p></div>
          {request.kind !== 'alert' && <button type="button" onClick={() => closeWith(null)} aria-label={request.cancelLabel || 'Close'} className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"><X className="h-4 w-4" /></button>}
        </header>
        {request.kind === 'prompt' && <div className="px-5 pb-5"><label className="block text-xs font-semibold text-slate-700">{request.inputLabel}<input ref={inputRef} autoFocus className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-4 focus:ring-sky-100" value={input} placeholder={request.inputPlaceholder} onChange={(event) => setInput(event.target.value)} /></label></div>}
        <footer className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-4">
          {request.kind !== 'alert' && <button ref={cancelRef} type="button" onClick={() => closeWith(null)} className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100">{request.cancelLabel || 'Hủy'}</button>}
          <button ref={confirmRef} type="button" disabled={request.kind === 'prompt' && request.required !== false && !input.trim()} onClick={() => closeWith(request.kind === 'prompt' ? input.trim() : true)} className={`rounded-lg px-3.5 py-2 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-45 ${isDanger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-sky-700 hover:bg-sky-800'}`}>{request.confirmLabel || (request.kind === 'alert' ? 'Đã hiểu' : request.kind === 'prompt' ? 'Tiếp tục' : 'Xác nhận')}</button>
        </footer>
      </section>
    </div>}
  </DialogContext.Provider>;
};
