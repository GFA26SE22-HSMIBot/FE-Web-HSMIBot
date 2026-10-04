import { Waypoint, WallLine, KeepoutZone, MapDoorway } from '../types';

export interface NavGraphNode {
  id: string;
  x: number;
  y: number;
  label?: string;
  isDoor?: boolean;
}

// Pre-mapped standard doorways and corridor junctions
export const FACTORY_DOORWAYS: MapDoorway[] = [
  // Mini Villa 8m x 5m Doorways
  { id: 'v_door_garden', name: 'Cửa Chính Sân Vườn', x: 17, y: 38, width: 8, orientation: 'vertical', swingAngle: 45 },
  { id: 'v_door_dining', name: 'Cửa Vòm Khách - Ăn', x: 50, y: 38, width: 10, orientation: 'vertical', swingAngle: 0 },
  { id: 'v_door_kitchen', name: 'Lối Vào Bếp', x: 72, y: 46, width: 6, orientation: 'vertical', swingAngle: 0 },
  { id: 'v_door_bed1', name: 'Cửa Phòng Ngủ 1', x: 33, y: 55, width: 6, orientation: 'horizontal', swingAngle: 45 },
  { id: 'v_door_bed2', name: 'Cửa Phòng Ngủ 2', x: 61, y: 55, width: 6, orientation: 'horizontal', swingAngle: 45 },

  // Industrial warehouse doorways
  { id: 'door_1', name: 'Door A (Cleanroom)', x: 34, y: 55, width: 6, orientation: 'vertical', swingAngle: 45 },
  { id: 'door_2', name: 'Door B (Assembly)', x: 24.5, y: 50, width: 5, orientation: 'horizontal', swingAngle: -45 },
  { id: 'door_3', name: 'Door C (Warehouse)', x: 70, y: 60, width: 8, orientation: 'vertical', swingAngle: 90 },
  { id: 'door_4', name: 'Door D (Workshop)', x: 55, y: 48, width: 4, orientation: 'vertical', swingAngle: 45 },
  { id: 'door_5', name: 'Door E (Charging Bay)', x: 55, y: 64, width: 4, orientation: 'horizontal', swingAngle: 0 }
];

// Corridor spine and room navigation nodes for automatic bypass routing
export const NAV_GRAPH_NODES: NavGraphNode[] = [
  // Mini Villa 8m x 5m Nodes
  { id: 'villa_garden', x: 12, y: 38, label: 'Sân Vườn' },
  { id: 'villa_door_main', x: 17, y: 38, isDoor: true, label: 'Cửa Chính Sân Vườn' },
  { id: 'villa_living', x: 33, y: 38, label: 'Phòng Khách' },
  { id: 'villa_dock', x: 22, y: 28, label: 'Trạm Sạc Dock' },
  { id: 'villa_arch', x: 50, y: 38, isDoor: true, label: 'Cửa Vòm Khách - Ăn' },
  { id: 'villa_dining', x: 61, y: 38, label: 'Phòng Ăn' },
  { id: 'villa_kitchen', x: 83, y: 38, label: 'Phòng Bếp' },
  { id: 'villa_door_bed1', x: 33, y: 55, isDoor: true, label: 'Cửa Ngủ 1' },
  { id: 'villa_bed1', x: 33, y: 66, label: 'Phòng Ngủ 1' },
  { id: 'villa_door_bed2', x: 61, y: 55, isDoor: true, label: 'Cửa Ngủ 2' },
  { id: 'villa_bed2', x: 61, y: 66, label: 'Phòng Ngủ 2' },

  // Industrial Central Arterial Corridor Nodes
  { id: 'corridor_w', x: 22, y: 58, label: 'West Corridor' },
  { id: 'corridor_cw', x: 34, y: 58, label: 'Cleanroom Junction' },
  { id: 'corridor_center', x: 50, y: 58, label: 'Central Hub' },
  { id: 'corridor_ce', x: 64, y: 58, label: 'East Junction' },
  { id: 'corridor_e', x: 78, y: 58, label: 'Warehouse Arterial' },

  // North / Upper Hallway
  { id: 'north_hub', x: 50, y: 38, label: 'North Dispatch' },
  { id: 'north_west', x: 36, y: 38, label: 'North West Corridor' },
  { id: 'north_east', x: 60, y: 38, label: 'North East Corridor' },

  // South Corridor & Charging Bay
  { id: 'south_charging', x: 55, y: 72, label: 'Charging Area' },
  { id: 'south_bay', x: 64, y: 76, label: 'Docking Corridor' },

  // Room Inner Nodes
  { id: 'room_assembly', x: 24, y: 38, label: 'Assembly Room' },
  { id: 'room_cleanroom', x: 22, y: 72, label: 'Cleanroom Interior' },
  { id: 'room_warehouse_inner', x: 78, y: 74, label: 'Warehouse Bay' },

  // Doorway Nodes
  { id: 'door_node_1', x: 34, y: 55, isDoor: true, label: 'Door 1' },
  { id: 'door_node_2', x: 24.5, y: 50, isDoor: true, label: 'Door 2' },
  { id: 'door_node_3', x: 70, y: 60, isDoor: true, label: 'Door 3' },
  { id: 'door_node_4', x: 55, y: 48, isDoor: true, label: 'Door 4' },
  { id: 'door_node_5', x: 55, y: 64, isDoor: true, label: 'Door 5' }
];

// Corridor Graph Adjacency Connections
export const NAV_GRAPH_EDGES: [string, string][] = [
  // Mini Villa 8x5 Connections
  ['villa_garden', 'villa_door_main'],
  ['villa_door_main', 'villa_living'],
  ['villa_living', 'villa_dock'],
  ['villa_living', 'villa_door_bed1'],
  ['villa_door_bed1', 'villa_bed1'],
  ['villa_living', 'villa_arch'],
  ['villa_arch', 'villa_dining'],
  ['villa_dining', 'villa_door_bed2'],
  ['villa_door_bed2', 'villa_bed2'],
  ['villa_dining', 'villa_kitchen'],

  // Industrial Warehouse Connections
  ['corridor_w', 'door_node_2'],
  ['door_node_2', 'room_assembly'],
  ['corridor_w', 'corridor_cw'],
  ['corridor_cw', 'door_node_1'],
  ['door_node_1', 'room_cleanroom'],
  ['corridor_cw', 'corridor_center'],
  ['corridor_center', 'corridor_ce'],
  ['corridor_center', 'north_hub'],
  ['corridor_center', 'door_node_5'],
  ['door_node_5', 'south_charging'],
  ['south_charging', 'south_bay'],
  ['corridor_ce', 'corridor_e'],
  ['corridor_ce', 'door_node_3'],
  ['door_node_3', 'room_warehouse_inner'],
  ['corridor_e', 'room_warehouse_inner'],
  ['north_hub', 'north_west'],
  ['north_hub', 'north_east'],
  ['north_hub', 'door_node_4'],
  ['north_west', 'room_assembly']
];

// Helper: Check if line segment (x1, y1)-(x2, y2) intersects with (x3, y3)-(x4, y4)
function lineSegmentsIntersect(
  x1: number, y1: number, x2: number, y2: number,
  x3: number, y3: number, x4: number, y4: number
): boolean {
  const ccw = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => {
    return (cy - ay) * (bx - ax) > (by - ay) * (cx - ax);
  };
  return (
    ccw(x1, y1, x3, y3, x4, y4) !== ccw(x2, y2, x3, y3, x4, y4) &&
    ccw(x1, y1, x2, y2, x3, y3) !== ccw(x1, y1, x2, y2, x4, y4)
  );
}

// Helper: Check if line segment intersects a rectangle (Keepout Zone)
function lineIntersectsRect(
  x1: number, y1: number, x2: number, y2: number,
  rx: number, ry: number, rw: number, rh: number
): boolean {
  // Check against all 4 borders of the rectangle
  const left = lineSegmentsIntersect(x1, y1, x2, y2, rx, ry, rx, ry + rh);
  const right = lineSegmentsIntersect(x1, y1, x2, y2, rx + rw, ry, rx + rw, ry + rh);
  const top = lineSegmentsIntersect(x1, y1, x2, y2, rx, ry, rx + rw, ry);
  const bottom = lineSegmentsIntersect(x1, y1, x2, y2, rx, ry + rh, rx + rw, ry + rh);
  return left || right || top || bottom;
}

// Check if direct line between (x1, y1) and (x2, y2) is blocked by any wall or keep-out zone
export function isLineBlocked(
  x1: number, y1: number, x2: number, y2: number,
  walls: WallLine[],
  keepoutZones: KeepoutZone[]
): boolean {
  // Check against all walls (physical and virtual walls)
  for (const w of walls) {
    if (lineSegmentsIntersect(x1, y1, x2, y2, w.x1, w.y1, w.x2, w.y2)) {
      return true;
    }
  }

  // Check against keepout zones (with 0.5% margin)
  for (const kz of keepoutZones) {
    if (lineIntersectsRect(x1, y1, x2, y2, kz.x - 0.5, kz.y - 0.5, kz.w + 1, kz.h + 1)) {
      return true;
    }
  }

  return false;
}

// Euclidean distance
function dist(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

// Find closest reachable NavGraphNode for a given point
function findClosestNode(
  x: number, y: number,
  walls: WallLine[],
  keepoutZones: KeepoutZone[]
): NavGraphNode {
  let closest: NavGraphNode = NAV_GRAPH_NODES[0];
  let minD = Infinity;

  // First try direct line-of-sight nodes
  for (const node of NAV_GRAPH_NODES) {
    const d = dist(x, y, node.x, node.y);
    const blocked = isLineBlocked(x, y, node.x, node.y, walls, keepoutZones);
    const score = d + (blocked ? 100 : 0);
    if (score < minD) {
      minD = score;
      closest = node;
    }
  }

  return closest;
}

// Dijkstra / A* shortest path on the Corridor NavGraph
function routeOnNavGraph(startNodeId: string, endNodeId: string): NavGraphNode[] {
  if (startNodeId === endNodeId) {
    const n = NAV_GRAPH_NODES.find(node => node.id === startNodeId);
    return n ? [n] : [];
  }

  // Build adjacency list
  const adj = new Map<string, Array<{ id: string; weight: number }>>();
  NAV_GRAPH_NODES.forEach(n => adj.set(n.id, []));

  NAV_GRAPH_EDGES.forEach(([u, v]) => {
    const nu = NAV_GRAPH_NODES.find(n => n.id === u);
    const nv = NAV_GRAPH_NODES.find(n => n.id === v);
    if (nu && nv) {
      const d = dist(nu.x, nu.y, nv.x, nv.y);
      adj.get(u)?.push({ id: v, weight: d });
      adj.get(v)?.push({ id: u, weight: d });
    }
  });

  const distances = new Map<string, number>();
  const previous = new Map<string, string | null>();
  const unvisited = new Set<string>();

  NAV_GRAPH_NODES.forEach(n => {
    distances.set(n.id, Infinity);
    previous.set(n.id, null);
    unvisited.add(n.id);
  });

  distances.set(startNodeId, 0);

  while (unvisited.size > 0) {
    // Find node with smallest distance
    let current: string | null = null;
    let minD = Infinity;
    for (const id of unvisited) {
      const d = distances.get(id)!;
      if (d < minD) {
        minD = d;
        current = id;
      }
    }

    if (!current || minD === Infinity || current === endNodeId) break;

    unvisited.delete(current);

    const neighbors = adj.get(current) || [];
    for (const neighbor of neighbors) {
      if (!unvisited.has(neighbor.id)) continue;
      const alt = distances.get(current)! + neighbor.weight;
      if (alt < distances.get(neighbor.id)!) {
        distances.set(neighbor.id, alt);
        previous.set(neighbor.id, current);
      }
    }
  }

  // Reconstruct path
  const path: NavGraphNode[] = [];
  let curr: string | null = endNodeId;
  while (curr) {
    const node = NAV_GRAPH_NODES.find(n => n.id === curr);
    if (node) path.unshift(node);
    curr = previous.get(curr) || null;
  }

  return path.length > 0 && path[0].id === startNodeId ? path : [];
}

export interface PathSegmentResult {
  fromId: string;
  toId: string;
  isBlocked: boolean;
  points: Array<{ x: number; y: number }>;
  lengthMeters: number;
}

// Calculate the smart bypass path between two waypoints
export function calculateSmartPatrolPath(
  fromWp: Waypoint,
  toWp: Waypoint,
  walls: WallLine[],
  keepoutZones: KeepoutZone[],
  autoBypass: boolean = true
): PathSegmentResult {
  const directBlocked = isLineBlocked(fromWp.x, fromWp.y, toWp.x, toWp.y, walls, keepoutZones);

  // If no obstacle or autoBypass is disabled, return direct line
  if (!directBlocked || !autoBypass) {
    const d = dist(fromWp.x, fromWp.y, toWp.x, toWp.y) * 0.48; // scale to meters
    return {
      fromId: fromWp.id,
      toId: toWp.id,
      isBlocked: directBlocked,
      points: [
        { x: fromWp.x, y: fromWp.y },
        { x: toWp.x, y: toWp.y }
      ],
      lengthMeters: Math.round(d * 10) / 10
    };
  }

  // OBSTACLE DETECTED! Route through hallway / doorway nodes
  const startNode = findClosestNode(fromWp.x, fromWp.y, walls, keepoutZones);
  const endNode = findClosestNode(toWp.x, toWp.y, walls, keepoutZones);

  const graphNodes = routeOnNavGraph(startNode.id, endNode.id);

  const rawPoints: Array<{ x: number; y: number }> = [
    { x: fromWp.x, y: fromWp.y },
    ...graphNodes.map(n => ({ x: n.x, y: n.y })),
    { x: toWp.x, y: toWp.y }
  ];

  // Simplify & clean duplicate adjacent points
  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < rawPoints.length; i++) {
    const p = rawPoints[i];
    if (points.length === 0) {
      points.push(p);
    } else {
      const prev = points[points.length - 1];
      if (dist(prev.x, prev.y, p.x, p.y) > 1.0) {
        points.push(p);
      }
    }
  }

  // Calculate total path distance in meters
  let totalDist = 0;
  for (let i = 1; i < points.length; i++) {
    totalDist += dist(points[i - 1].x, points[i - 1].y, points[i].x, points[i].y);
  }

  return {
    fromId: fromWp.id,
    toId: toWp.id,
    isBlocked: true,
    points,
    lengthMeters: Math.round(totalDist * 0.48 * 10) / 10
  };
}
