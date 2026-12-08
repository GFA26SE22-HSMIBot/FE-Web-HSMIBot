export const ALERT_SOUND_STORAGE_KEY = 'hsmibot_alert_sound_enabled';

const URGENT_SEVERITIES = new Set(['CRITICAL', 'HIGH', 'DANGER']);
const URGENT_TYPE_KEYWORDS = ['FIRE', 'SMOKE', 'GAS', 'INTRUSION', 'UNKNOWN_PERSON'];

export function isAlertSoundEnabled(): boolean {
  try {
    if (typeof localStorage === 'undefined') return true;
    const raw = localStorage.getItem(ALERT_SOUND_STORAGE_KEY);
    if (raw === 'false' || raw === '0') return false;
    return true;
  } catch {
    return true;
  }
}

export function setAlertSoundEnabled(enabled: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ALERT_SOUND_STORAGE_KEY, String(Boolean(enabled)));
    }
  } catch {
    /* ignore private-browsing quota errors */
  }
}

export function isUrgentAlertPayload(payload?: Record<string, unknown> | null): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const severity = typeof payload.severity === 'string' ? payload.severity.toUpperCase() : '';
  if (URGENT_SEVERITIES.has(severity)) return true;
  const type = typeof payload.type === 'string' ? payload.type.toUpperCase() : '';
  return URGENT_TYPE_KEYWORDS.some((kw) => type.includes(kw));
}

export function playAlertTone(severity?: string | null): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as Window & {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctx = win.AudioContext || win.webkitAudioContext;
  if (!Ctx) return false;

  try {
    const ctx = new Ctx();
    const isCritical = typeof severity === 'string' && ['CRITICAL', 'DANGER'].includes(severity.toUpperCase());
    const pulses = isCritical ? 3 : 2;
    const baseFreq = isCritical ? 980 : 780;
    const stepSec = 0.2;

    for (let i = 0; i < pulses; i++) {
      const start = ctx.currentTime + i * stepSec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i % 2 === 0 ? baseFreq : baseFreq * 0.85, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.16);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, pulses * stepSec * 1000 + 300);

    return true;
  } catch {
    return false;
  }
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return 'unsupported';
  if ('isSecureContext' in window && window.isSecureContext === false) return 'unsupported';
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  const permission = getBrowserNotificationPermission();
  if (permission === 'unsupported') return 'unsupported';
  try {
    if (permission === 'granted' || permission === 'denied') {
      return permission;
    }
    return await Notification.requestPermission();
  } catch {
    return 'unsupported';
  }
}

export function showBrowserAlertNotification(options: {
  title: string;
  body?: string;
  tag?: string;
  allowWhenFocused?: boolean;
  onClick?: () => void;
}): boolean {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return false;
  if (Notification.permission !== 'granted') return false;
  if (!options.allowWhenFocused && document.visibilityState === 'visible' && document.hasFocus()) return false;

  try {
    const notif = new Notification(options.title, {
      body: options.body,
      tag: options.tag,
    });
    if (options.onClick) {
      notif.onclick = () => {
        try {
          window.focus();
        } catch {
          /* ignore focus restriction */
        }
        options.onClick?.();
        notif.close();
      };
    }
    return true;
  } catch {
    return false;
  }
}
