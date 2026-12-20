import type { EndpointView, ZoneView } from '../../../services/mappingApi';
import type { MissionView as Mission } from '../../../services/missionApi';

export type Action = 'patrol' | 'go' | 'inspect' | 'dock' | 'wait';
export type Place = { id: string; name: string; group?: string; key: string };
export type Catalog = { mapId: number; zones: Place[]; points: Place[]; dock?: Place; wait?: Place };
export type Activity = { busy: boolean; mission: Mission | null };
export type Plan = {
  action: Action;
  places: Place[];
  robotId: number;
  mapId: number;
  replace?: Mission;
};
export type Choice = { action: Action; query: string };
export const commandText = {
  patrol: 'Tuần tra',
  go: 'Đi đến',
  inspect: 'Kiểm tra',
  dock: 'Về trạm sạc',
  wait: 'Về điểm chờ',
};
export function actionName(action: Action, vi: boolean) {
  return vi
    ? commandText[action]
    : {
        patrol: 'Patrol',
        go: 'Go to',
        inspect: 'Check',
        dock: 'Return to dock',
        wait: 'Return to waiting point',
      }[action];
}

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(
      /\bphong ngu (?:so )?(mot|hai|\d+)\b/g,
      (_, n) => 'phong ngu ' + (n === 'mot' ? '1' : n === 'hai' ? '2' : n),
    );

// Only parse text already classified as a movement request, never a speaker message.
export function movement(value: string): Choice | null {
  const words = value.trim().split(/\s+/);
  const text = words.map(fold).join(' ');
  if (
    /\b(noi|phat|truyen|doc|speak|say|play audio)\b/.test(
      text.split(/\b(tuan tra|di den|di toi|kiem tra|patrol|go to|ve tram sac)\b/)[0],
    )
  )
    return null;
  if (/\b(ve tram sac|ve dock|return to dock)\b/.test(text)) return { action: 'dock', query: '' };
  if (/\b(ve diem cho|ve wait|return to wait)\b/.test(text)) return { action: 'wait', query: '' };
  const match =
    /\b(tuan tra|canh gioi|patrol|kiem tra|kiem sat|inspect|check|di den|di toi|den|toi|go to|navigate to)\b/g;
  // "Tôi muốn..." is a prefix, not the destination verb "tới".
  for (const hit of text.matchAll(match)) {
    const end = text.slice(0, hit.index! + hit[0].length).split(' ').length;
    if (hit[0] === 'toi' && !/^tới$/iu.test(words[end - 1])) continue;
    const action = /^(tuan tra|canh gioi|patrol)$/.test(hit[0])
      ? 'patrol'
      : /^(kiem tra|kiem sat|inspect|check)$/.test(hit[0])
        ? 'inspect'
        : 'go';
    const query = words
      .slice(end)
      .join(' ')
      .replace(/^(?:(?:tới|đến|khu vực|giúp mình|giúp tôi|the)\s+)+/iu, '')
      .replace(/[.?!,]+$/u, '')
      .replace(/(?:^|\s)(?:đi|nhé|nha|giúp mình|giúp tôi|please)$/iu, '')
      .trim();
    return { action, query };
  }
  return null;
}

export function catalog(mapId: number, zones: ZoneView[], endpoints: EndpointView[]): Catalog {
  const usable = zones.filter((z) => ['SPEED', 'FREE_SPEED'].includes(z.zoneType ?? '') && z.name?.trim());
  const points: Place[] = endpoints
    .filter((e) => e.name?.trim() && !e.navigationBlocked && e.endpointType !== 'EXIT')
    .map((e) => ({
      id: 'ENDPOINT:' + e.endpointId,
      name: e.name.trim(),
      key: e.endpointKey,
      group: usable.find((z) => z.zoneId === e.zoneId)?.name,
    }));
  const station = (key: string) => {
    const e = endpoints.find(
      (p) => p.endpointKey?.toUpperCase() === key && ['PARK', 'CHARGER'].includes(p.endpointType ?? ''),
    );
    return e && points.find((p) => p.id === 'ENDPOINT:' + e.endpointId);
  };
  return {
    mapId,
    points: points.filter((p) => !['EP_DOCK', 'EP_WAIT'].includes(p.key.toUpperCase())),
    dock: station('EP_DOCK'),
    wait: station('EP_WAIT'),
    zones: usable
      .filter((z) => {
        const stops = endpoints.filter((e) => e.zoneId === z.zoneId);
        return (
          stops.length > 0 &&
          stops.length <= 16 &&
          stops.every((e) => !e.navigationBlocked && e.endpointType === 'WAYPOINT')
        );
      })
      .map((z) => ({ id: 'ZONE:' + z.zoneId, name: z.name.trim(), key: z.zoneKey })),
  };
}

export function available(c: Catalog, action: Action): Place[] {
  if (action === 'patrol') return c.zones;
  if (action === 'dock') return c.dock ? [c.dock] : [];
  if (action === 'wait') return c.wait ? [c.wait] : [];
  return c.points;
}

// Rank possible typos without ever authorizing one as an exact destination.
function distance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const diagonal = previous;
      previous = row[j];
      row[j] = Math.min(diagonal + Number(a[i - 1] !== b[j - 1]), row[j - 1] + 1, previous + 1);
    }
  }
  return row[b.length];
}

export function choices(places: Place[], query: string) {
  const q = fold(query);
  if (!q) return { kind: 'all', items: places } as const;
  const exact = places.filter((p) => fold(p.name) === q);
  if (exact.length) return { kind: exact.length === 1 ? 'exact' : 'many', items: exact } as const;
  const partial = places.filter((p) => fold(p.name).includes(q) || (p.group && fold(p.group) === q));
  if (partial.length) return { kind: partial.length === 1 ? 'suggest' : 'many', items: partial } as const;
  const similar =
    q.length >= 4 && q.length <= 100
      ? places.filter((p) => distance(fold(p.name), q) <= Math.min(2, Math.ceil(q.length / 8)))
      : [];
  return similar.length
    ? ({ kind: 'suggest', items: similar } as const)
    : ({ kind: 'missing', items: places } as const);
}

export function stillValid(plan: Plan, current: Catalog) {
  const list = available(current, plan.action);
  return (
    plan.mapId === current.mapId &&
    plan.places.length > 0 &&
    plan.places.length <= (plan.action === 'patrol' ? 12 : 1) &&
    new Set(plan.places.map((p) => p.id)).size === plan.places.length &&
    plan.places.every((p) =>
      list.some(
        (row) => row.id === p.id && row.name === p.name && row.key === p.key && row.group === p.group,
      ),
    )
  );
}

export function sameActivity(expected: Mission | undefined, current: Activity) {
  if (!expected) return !current.busy && !current.mission;
  const m = current.mission;
  return !!(
    current.busy &&
    m &&
    m.id === expected.id &&
    m.robotId === expected.robotId &&
    m.houseId === expected.houseId &&
    m.name === expected.name &&
    m.requestedByAccountId === expected.requestedByAccountId &&
    ['RUNNING', 'QUEUED', 'PAUSED'].includes(m.status)
  );
}

export function selectedTarget(plan: Plan) {
  // Dock and wait commands resolve the designated station on the active map.
  if (plan.action === 'dock' || plan.action === 'wait') return {};
  return plan.places.length === 1
    ? { selectedOptionId: plan.places[0].id }
    : { selectedOptionIds: plan.places.map((p) => p.id) };
}
