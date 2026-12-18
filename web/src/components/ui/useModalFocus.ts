import { useEffect, useRef } from 'react';

/** Keep keyboard navigation inside the open panel and return to its opener. */
export function useModalFocus(open: boolean, onClose: () => void) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    const element: HTMLDivElement | null = panel.current;
    if (!open || !element) return;
    const opener = document.activeElement;
    element.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      // A successful action can remove the focused button (for example, Load more).
      // In that case the browser sends the next key to the document body.
      if (event.defaultPrevented || (document.activeElement !== document.body && !element.contains(document.activeElement))) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        close.current();
      }
      if (event.key !== 'Tab') return;
      const controls = Array.from(element.querySelectorAll<HTMLElement>(
        'button:enabled, a[href], input:enabled, select:enabled, textarea:enabled, [tabindex="0"]'
      )).filter(node => node.getClientRects().length);
      const index = controls.indexOf(document.activeElement as HTMLElement);
      if (index < 0 || (event.shiftKey ? index === 0 : index === controls.length - 1)) {
        event.preventDefault();
        (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open]);
  return panel;
}
