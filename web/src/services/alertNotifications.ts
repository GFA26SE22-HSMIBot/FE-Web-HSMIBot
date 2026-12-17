export const ALERT_SOUND_STORAGE_KEY = 'hsmibot_alert_sound_enabled';

const URGENT_SEVERITIES = new Set(['CRITICAL', 'HIGH', 'DANGER']);
const URGENT_TYPE_KEYWORDS = ['FIRE', 'SMOKE', 'GAS', 'INTRUSION', 'UNKNOWN_PERSON', 'PERSON_DETECTED'];

export interface AlertDisplayPayload {
  type?: unknown;
  alertType?: unknown;
  category?: unknown;
  title?: unknown;
  message?: unknown;
  zoneNameSnapshot?: unknown;
  location?: { zoneName?: unknown } | null;
  locationStatus?: unknown;
}

const UNKNOWN_LOCATION_NAME_RE =
  /^(?:chưa xác định|không xác định(?:\s+được\s+vị trí)?|khu vực chưa(?:\s+được)?\s+đặt tên|khu vực chưa xác định|chưa đặt tên|unknown|unnamed|area unknown|unnamed area|unavailable|location unavailable)$/i;

const UNKNOWN_LOCATION_CLAUSE_PATTERNS: RegExp[] = [
  /(?:^|\s*)Khu vực robot ghi nhận:\s*(?:chưa xác định|không xác định(?:\s+được\s+vị trí)?|khu vực chưa(?:\s+được)?\s+đặt tên|chưa đặt tên)\s*(?:[.;•·—–-]+\s*|$)/giu,
  /(?:^|\s*)(?:Khu vực|Vị trí)(?:\s+ước tính|\s+robot\s+ghi\s+nhận)?:\s*(?:chưa xác định|không xác định(?:\s+được\s+vị trí)?|khu vực chưa(?:\s+được)?\s+đặt tên|chưa đặt tên)\s*(?:[.;•·—–-]+\s*|$)/giu,
  /(?:^|\s*)(?:không xác định được vị trí|chưa xác định được vị trí|khu vực chưa xác định|vị trí chưa xác định)\s*(?:[.;•·—–-]+\s*|$)/giu,
  /(?:^|\s*)(?:Robot-recorded area|Estimated area|Area|Location):\s*(?:unknown|unnamed|unavailable)\s*(?:[.;•·—–-]+\s*|$)/gi,
  /(?:^|\s*)(?:Area unknown|Unnamed area|Location unavailable)\s*(?:[.;•·—–-]+\s*|$)/gi,
];

function nonEmptyString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function isStrangerAlertPayload(payload?: AlertDisplayPayload | null): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const type = (nonEmptyString(payload.type) || nonEmptyString(payload.alertType)).toUpperCase();
  if (type.includes('UNKNOWN_PERSON') || type.includes('STRANGER') || type.includes('INTRUSION')) {
    return true;
  }
  const category = nonEmptyString(payload.category).toUpperCase();
  if (category === 'INTRUSION') return true;
  const title = nonEmptyString(payload.title);
  return /người\s*lạ|stranger/i.test(title);
}

export function sanitizeAlertMessageForDisplay(payload?: AlertDisplayPayload | null): string {
  const raw = nonEmptyString(payload?.message);
  if (!raw || !isStrangerAlertPayload(payload)) return raw;
  let cleaned = raw;
  for (const pattern of UNKNOWN_LOCATION_CLAUSE_PATTERNS) {
    cleaned = cleaned.replace(pattern, ' ');
  }
  return cleaned
    .replace(/\s{2,}/g, ' ')
    .replace(/^[.;•·—–:\-\s]+|[•·—–:\-\s]+$/g, '')
    .trim();
}

export function formatBrowserAlertNotificationContent(
  payload: AlertDisplayPayload | null | undefined,
  isVI: boolean
): { title: string; body: string | undefined } {
  const title =
    nonEmptyString(payload?.title) ||
    (isVI ? 'Cảnh báo khẩn cấp từ Robot HSMIBot' : 'Urgent Robot Alert');
  const cleaned = sanitizeAlertMessageForDisplay(payload);
  const area = nonEmptyString(payload?.zoneNameSnapshot) || nonEmptyString(payload?.location?.zoneName);
  return {
    title,
    body: !shouldHideAlertLocation(payload) && area && !UNKNOWN_LOCATION_NAME_RE.test(area) && !cleaned.includes(area)
      ? [cleaned, area].filter(Boolean).join('\n')
      : cleaned || undefined,
  };
}

export function shouldHideAlertLocation(payload?: AlertDisplayPayload | null): boolean {
  if (!isStrangerAlertPayload(payload)) return false;
  const zoneName = nonEmptyString(payload?.zoneNameSnapshot) || nonEmptyString(payload?.location?.zoneName);
  if (zoneName && !UNKNOWN_LOCATION_NAME_RE.test(zoneName)) {
    return false;
  }
  return true;
}

export function alertAreaLabel(payload: AlertDisplayPayload, isVI: boolean): string | null {
  switch (payload.locationStatus) {
    case 'PENDING': return isVI ? 'Đang xác định khu vực…' : 'Finding the area…';
    case 'TRANSITION': return isVI ? 'Giữa hai khu vực' : 'Between areas';
    case 'UNNAMED': return isVI ? 'Ngoài khu vực đã thiết lập' : 'Outside configured areas';
    case 'UNKNOWN': return isVI ? 'Khu vực chưa xác định' : 'Area unknown';
  }
  if (shouldHideAlertLocation(payload)) return null;
  const name = nonEmptyString(payload.zoneNameSnapshot) || nonEmptyString(payload.location?.zoneName);
  if (name && payload.locationStatus === 'ESTIMATED') {
    return isVI ? `Khu vực ước tính: ${name}` : `Estimated area: ${name}`;
  }
  return name || (payload.locationStatus ? (isVI ? 'Khu vực chưa xác định' : 'Area unknown') : null);
}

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
