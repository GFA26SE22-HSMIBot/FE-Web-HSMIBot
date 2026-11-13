import type { EndpointView, Point } from '../../services/mappingApi';

/** Dock and stop points stand on their own; they are never patrol stops of a Zone. */
const STANDALONE_TYPES = new Set(['CHARGER', 'PARK']);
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

/**
 * Endpoints the owner may add to a Zone's patrol list: not a dock or stop point, not already in another
 * Zone, not already listed, and (when the outline is known) on the map inside the Zone.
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
    && (e.zoneId == null || e.zoneId === zoneId)
    && !taken.has(e.endpointId)
    && (!polygon || polygon.length < 3 || insidePolygon(polygon, e.x, e.y)));
}
