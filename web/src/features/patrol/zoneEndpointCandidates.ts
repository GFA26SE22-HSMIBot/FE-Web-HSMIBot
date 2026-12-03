import type { EndpointView, Point } from '../../services/mappingApi';

/** Dock and exit markers stand on their own; they are never patrol stops of a Zone. */
const STANDALONE_TYPES = new Set(['CHARGER', 'PARK', 'EXIT']);
/** A point drawn on the Zone outline still belongs to it. */
const EDGE_TOLERANCE_M = 0.05;

export function insidePolygon(polygon: Point[], x: number, y: number): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if (segmentDistance(x, y, a, b) <= EDGE_TOLERANCE_M) return true;
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function segmentDistance(x: number, y: number, a: Point, b: Point): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / length));
  return Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy));
}

/** The Backend patrols at most this many Endpoints per Zone (MqttContract.PATROL_MAX_STOPS). */
export const ZONE_MAX_ENDPOINTS = 16;

/** SPEED and FREE_SPEED both hold patrol stops; only KEEP_OUT is excluded. */
export function isPatrolableZoneType(zoneType: string | null | undefined): boolean {
  return zoneType === 'SPEED' || zoneType === 'FREE_SPEED';
}

/**
 * The patrol list a Zone gets when it is saved: every candidate inside its outline. Endpoints already listed keep
 * their order; new ones follow by nearest neighbour from the last stop. KEEP_OUT gets none.
 */
export function autoZoneEndpoints(
  endpoints: EndpointView[],
  zoneId: number | null,
  zoneType: string,
  polygon: Point[],
  previousIds: number[],
): EndpointView[] {
  if (!isPatrolableZoneType(zoneType)) return [];
  const inside = zoneEndpointCandidates(endpoints, zoneId ?? -1, [], polygon);
  const byId = new Map(inside.map(e => [e.endpointId, e]));
  const ordered = previousIds.map(id => byId.get(id)).filter((e): e is EndpointView => !!e);
  const rest = inside.filter(e => !ordered.includes(e));
  let from = ordered[ordered.length - 1] ?? null;
  while (rest.length) {
    let best = 0;
    if (from) {
      const at = from;
      rest.forEach((e, i) => { if (Math.hypot(e.x - at.x, e.y - at.y) < Math.hypot(rest[best].x - at.x, rest[best].y - at.y)) best = i; });
    }
    from = rest.splice(best, 1)[0];
    ordered.push(from);
  }
  return ordered.slice(0, ZONE_MAX_ENDPOINTS);
}

/**
 * Endpoints the owner may add to a Zone's patrol list: WAYPOINT only, not blocked by KEEP_OUT, not already in
 * another Zone, not already listed, and (when the outline is known) on the map inside the Zone.
 */
export function zoneEndpointCandidates(
  endpoints: EndpointView[],
  zoneId: number,
  listed: EndpointView[],
  polygon?: Point[],
): EndpointView[] {
  const taken = new Set(listed.map(e => e.endpointId));
  return endpoints.filter(e =>
    !STANDALONE_TYPES.has(e.endpointType)
    && e.endpointType === 'WAYPOINT'
    && !e.navigationBlocked
    && (e.zoneId == null || e.zoneId === zoneId)
    && !taken.has(e.endpointId)
    && (!polygon || polygon.length < 3 || insidePolygon(polygon, e.x, e.y)));
}

/** MOVE_TO_POINT / workflow destination pickers: hide EXIT and KEEP_OUT-blocked points. */
export function navigableMoveEndpoints(endpoints: EndpointView[]): EndpointView[] {
  return endpoints.filter(e => e.endpointType === 'WAYPOINT' && !e.navigationBlocked);
}
