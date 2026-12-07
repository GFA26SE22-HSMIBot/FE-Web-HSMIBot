import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import * as THREE from 'three';
import {
  architecturalHouseWalls,
  GAZEBO_FLOOR_THICKNESS,
  GAZEBO_WALL_HEIGHT,
  gridBox,
  gridToWorldX,
  gridToWorldZ,
  HOUSE_GRID_LENGTH,
  HOUSE_GRID_WIDTH,
  WallBox,
} from '../gazeboClassroom';

export interface ScenePose {
  x: number;
  y: number;
  heading: number;
}

function MapRig({
  target,
  distance,
  topDown,
  resetToken,
}: {
  target: THREE.Vector3;
  distance: number;
  topDown: boolean;
  resetToken: number;
}) {
  const { camera, gl } = useThree();
  const controls = useRef<OrbitControls | null>(null);

  useEffect(() => {
    const orbit = new OrbitControls(camera, gl.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.08;
    orbit.target.copy(target);
    orbit.maxPolarAngle = Math.PI / 2.04;
    orbit.minDistance = 3.0;
    orbit.maxDistance = 28;
    controls.current = orbit;
    return () => orbit.dispose();
  }, [camera, gl, target, resetToken]);

  useEffect(() => {
    const direction = topDown
      ? new THREE.Vector3(0, 1, 0.04).normalize()
      : new THREE.Vector3(0.02, 1.18, 0.92).normalize();
    camera.position.copy(target).add(direction.multiplyScalar(distance));
    controls.current?.target.copy(target);
    controls.current?.update();
  }, [camera, target, distance, topDown, resetToken]);

  useFrame(() => controls.current?.update());
  return null;
}

function ArchitecturalWalls({ walls }: { walls: WallBox[] }) {
  return (
    <group>
      {walls.map((wall, index) => {
        const h = wall.height ?? GAZEBO_WALL_HEIGHT;
        return (
          <group key={index} position={[wall.x, 0, wall.y]}>
            {/* Main wall body */}
            <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[wall.sizeX, h, wall.sizeY]} />
              <meshStandardMaterial
                color={wall.color ?? '#525866'}
                roughness={0.82}
                metalness={0.06}
              />
            </mesh>
            {/* Lighter Gazebo-style top wall cap */}
            <mesh position={[0, h + 0.012, 0]} receiveShadow>
              <boxGeometry args={[wall.sizeX + 0.01, 0.024, wall.sizeY + 0.01]} />
              <meshStandardMaterial color="#6e7685" roughness={0.7} metalness={0.05} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function TiledHouseFloor() {
  const centerX = gridToWorldX(HOUSE_GRID_WIDTH / 2);
  const centerZ = gridToWorldZ(HOUSE_GRID_LENGTH / 2);

  const wcBox = useMemo(() => gridBox(0, 0, 3, 2, 0.01), []);
  const yardBox = useMemo(() => gridBox(0, 12, 9, 14, 0.01), []);

  const gridLines = useMemo(() => {
    const positions: number[] = [];
    const y = 0.008;
    const minX = gridToWorldX(0);
    const maxX = gridToWorldX(HOUSE_GRID_WIDTH);
    const minZ = gridToWorldZ(0);
    const maxZ = gridToWorldZ(HOUSE_GRID_LENGTH);

    for (let u = 0; u <= HOUSE_GRID_WIDTH; u += 1) {
      const x = gridToWorldX(u);
      positions.push(x, y, minZ, x, y, maxZ);
    }
    for (let v = 0; v <= HOUSE_GRID_LENGTH; v += 1) {
      const z = gridToWorldZ(v);
      positions.push(minX, y, z, maxX, y, z);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    return geometry;
  }, []);

  return (
    <group>
      {/* Outer world ground plane & 1m Gazebo world grid */}
      <mesh position={[centerX, -GAZEBO_FLOOR_THICKNESS - 0.01, centerZ]} receiveShadow>
        <boxGeometry args={[36, GAZEBO_FLOOR_THICKNESS, 36]} />
        <meshStandardMaterial color="#dfe5ec" roughness={0.96} />
      </mesh>
      <gridHelper
        args={[36, 36, '#94a3b8', '#b8c2ce']}
        position={[gridToWorldX(4), -0.004, gridToWorldZ(7)]}
      />

      {/* Main 9m x 14m house slab */}
      <mesh position={[centerX, -GAZEBO_FLOOR_THICKNESS / 2, centerZ]} receiveShadow>
        <boxGeometry args={[HOUSE_GRID_WIDTH, GAZEBO_FLOOR_THICKNESS, HOUSE_GRID_LENGTH]} />
        <meshStandardMaterial color="#f1f3f6" roughness={0.9} />
      </mesh>

      {/* WC 2x3 floor zone */}
      <mesh position={[wcBox.x, 0.003, wcBox.y]} receiveShadow>
        <boxGeometry args={[wcBox.sizeX, 0.006, wcBox.sizeY]} />
        <meshStandardMaterial color="#e6eef6" roughness={0.85} />
      </mesh>

      {/* Sân 2x14 patio floor zone */}
      <mesh position={[yardBox.x, 0.003, yardBox.y]} receiveShadow>
        <boxGeometry args={[yardBox.sizeX, 0.006, yardBox.sizeY]} />
        <meshStandardMaterial color="#e5eaf0" roughness={0.92} />
      </mesh>

      {/* Crisp 1m x 1m tile lines across the 9m x 14m floor */}
      <lineSegments geometry={gridLines}>
        <lineBasicMaterial color="#9aa6b5" transparent opacity={0.65} />
      </lineSegments>
    </group>
  );
}

function BedModel({ u1, v1, u2, v2 }: { u1: number; v1: number; u2: number; v2: number }) {
  // 1m x 2m bed (width = 1 unit along u, length = 2 units along v)
  const frame = gridBox(u1, v1, u2, v2);
  const headboard = gridBox(u1, v2 - 0.12, u2, v2);
  const mattress = gridBox(u1 + 0.05, v1 + 0.06, u2 - 0.05, v2 - 0.12);
  const blanket = gridBox(u1 + 0.04, v1 + 0.05, u2 - 0.04, v1 + (v2 - v1) * 0.62);
  const pillow = gridBox(u1 + 0.14, v2 - 0.52, u2 - 0.14, v2 - 0.18);

  return (
    <group>
      {/* Wooden bed base (1x2) */}
      <mesh position={[frame.x, 0.16, frame.y]} castShadow receiveShadow>
        <boxGeometry args={[frame.sizeX, 0.32, frame.sizeY]} />
        <meshStandardMaterial color="#9c7248" roughness={0.8} />
      </mesh>
      {/* Headboard */}
      <mesh position={[headboard.x, 0.44, headboard.y]} castShadow receiveShadow>
        <boxGeometry args={[headboard.sizeX, 0.88, headboard.sizeY]} />
        <meshStandardMaterial color="#855f3a" roughness={0.8} />
      </mesh>
      {/* White mattress */}
      <mesh position={[mattress.x, 0.36, mattress.y]} castShadow receiveShadow>
        <boxGeometry args={[mattress.sizeX, 0.2, mattress.sizeY]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.85} />
      </mesh>
      {/* Soft duvet cover */}
      <mesh position={[blanket.x, 0.38, blanket.y]} castShadow receiveShadow>
        <boxGeometry args={[blanket.sizeX, 0.19, blanket.sizeY]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.88} />
      </mesh>
      {/* Pillow */}
      <mesh position={[pillow.x, 0.49, pillow.y]} castShadow>
        <boxGeometry args={[pillow.sizeX, 0.09, pillow.sizeY]} />
        <meshStandardMaterial color="#ffffff" roughness={0.8} />
      </mesh>
    </group>
  );
}

function HouseFurniture() {
  // WC fixtures (Top-Left: u 0..3, v 0..2)
  const vanity = gridBox(0.16, 1.35, 1.55, 1.88);
  const sink = gridBox(0.45, 1.44, 1.25, 1.78);
  const toiletBase = gridBox(0.18, 0.25, 0.85, 0.72);
  const toiletTank = gridBox(0.14, 0.25, 0.36, 0.72);

  // Kitchen (Top-Right: u 4.8..9, v 0..3.2)
  const fridge1 = gridBox(4.85, 0.14, 5.48, 0.96);
  const fridge2 = gridBox(5.52, 0.14, 6.15, 0.96);
  const kitchenTop = gridBox(6.18, 0.14, 8.88, 1.04);
  const kitchenRight = gridBox(7.96, 1.04, 8.88, 3.15);
  const stovetop = gridBox(6.65, 0.28, 7.65, 0.86);
  const kitchenSink = gridBox(8.1, 1.45, 8.74, 2.35);

  // Living Room Table (Bàn: u 5.8..7.0, v 7.2..9.6)
  const tableTop = gridBox(5.8, 7.2, 7.0, 9.6);
  const tableBase = gridBox(5.98, 7.45, 6.82, 9.35);

  // Right Wall Long Sofa (Sofa 1: u 7.8..8.86, v 6.7..10.2)
  const sofa1Seat = gridBox(7.82, 6.75, 8.86, 10.15);
  const sofa1Back = gridBox(8.62, 6.75, 8.88, 10.15);
  const sofa1ArmTop = gridBox(7.82, 6.75, 8.86, 7.02);
  const sofa1ArmBot = gridBox(7.82, 9.88, 8.86, 10.15);

  // Bottom Living Room Sofa (Sofa 2: u 5.65..7.15, v 10.65..11.84)
  const sofa2Seat = gridBox(5.65, 10.68, 7.15, 11.84);
  const sofa2Back = gridBox(5.65, 11.58, 7.15, 11.86);
  const sofa2ArmLeft = gridBox(5.65, 10.68, 5.9, 11.84);
  const sofa2ArmRight = gridBox(6.9, 10.68, 7.15, 11.84);

  return (
    <group>
      {/* --- WC 2x3 FIXTURES --- */}
      <mesh position={[vanity.x, 0.38, vanity.y]} castShadow receiveShadow>
        <boxGeometry args={[vanity.sizeX, 0.76, vanity.sizeY]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.78} />
      </mesh>
      <mesh position={[sink.x, 0.78, sink.y]} castShadow>
        <boxGeometry args={[sink.sizeX, 0.06, sink.sizeY]} />
        <meshStandardMaterial color="#ffffff" roughness={0.5} />
      </mesh>
      <mesh position={[toiletBase.x, 0.22, toiletBase.y]} castShadow receiveShadow>
        <boxGeometry args={[toiletBase.sizeX, 0.44, toiletBase.sizeY]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.6} />
      </mesh>
      <mesh position={[toiletTank.x, 0.56, toiletTank.y]} castShadow receiveShadow>
        <boxGeometry args={[toiletTank.sizeX, 0.42, toiletTank.sizeY]} />
        <meshStandardMaterial color="#ffffff" roughness={0.6} />
      </mesh>

      {/* --- BEDROOM 1 & BEDROOM 2 (Giường 1x2 theo tỉ lệ 9:14) --- */}
      <BedModel u1={0.08} v1={4.92} u2={1.0} v2={6.92} />
      <BedModel u1={0.08} v1={9.92} u2={1.0} v2={11.92} />

      {/* --- KITCHEN / BẾP (Top-Right) --- */}
      {/* Tall Gazebo-style appliance towers */}
      <mesh position={[fridge1.x, 0.88, fridge1.y]} castShadow receiveShadow>
        <boxGeometry args={[fridge1.sizeX, 1.76, fridge1.sizeY]} />
        <meshStandardMaterial color="#7c8798" roughness={0.72} metalness={0.12} />
      </mesh>
      <mesh position={[fridge2.x, 0.88, fridge2.y]} castShadow receiveShadow>
        <boxGeometry args={[fridge2.sizeX, 1.76, fridge2.sizeY]} />
        <meshStandardMaterial color="#7c8798" roughness={0.72} metalness={0.12} />
      </mesh>

      {/* Warm wood L-shaped kitchen counter (matching Image 3) */}
      <mesh position={[kitchenTop.x, 0.44, kitchenTop.y]} castShadow receiveShadow>
        <boxGeometry args={[kitchenTop.sizeX, 0.88, kitchenTop.sizeY]} />
        <meshStandardMaterial color="#b08968" roughness={0.78} />
      </mesh>
      <mesh position={[kitchenRight.x, 0.44, kitchenRight.y]} castShadow receiveShadow>
        <boxGeometry args={[kitchenRight.sizeX, 0.88, kitchenRight.sizeY]} />
        <meshStandardMaterial color="#b08968" roughness={0.78} />
      </mesh>
      {/* Stovetop & kitchen sink accents */}
      <mesh position={[stovetop.x, 0.89, stovetop.y]}>
        <boxGeometry args={[stovetop.sizeX, 0.02, stovetop.sizeY]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} />
      </mesh>
      <mesh position={[kitchenSink.x, 0.89, kitchenSink.y]}>
        <boxGeometry args={[kitchenSink.sizeX, 0.02, kitchenSink.sizeY]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.35} metalness={0.3} />
      </mesh>

      {/* --- LIVING ROOM: BÀN & 2 SOFAS --- */}
      {/* Central wooden table (Bàn) */}
      <mesh position={[tableBase.x, 0.25, tableBase.y]} castShadow receiveShadow>
        <boxGeometry args={[tableBase.sizeX, 0.5, tableBase.sizeY]} />
        <meshStandardMaterial color="#9c7248" roughness={0.8} />
      </mesh>
      <mesh position={[tableTop.x, 0.54, tableTop.y]} castShadow receiveShadow>
        <boxGeometry args={[tableTop.sizeX, 0.08, tableTop.sizeY]} />
        <meshStandardMaterial color="#b88b64" roughness={0.74} />
      </mesh>

      {/* Long Sofa against right wall */}
      <mesh position={[sofa1Seat.x, 0.22, sofa1Seat.y]} castShadow receiveShadow>
        <boxGeometry args={[sofa1Seat.sizeX, 0.44, sofa1Seat.sizeY]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.85} />
      </mesh>
      <mesh position={[sofa1Back.x, 0.48, sofa1Back.y]} castShadow receiveShadow>
        <boxGeometry args={[sofa1Back.sizeX, 0.52, sofa1Back.sizeY]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.85} />
      </mesh>
      <mesh position={[sofa1ArmTop.x, 0.36, sofa1ArmTop.y]} castShadow receiveShadow>
        <boxGeometry args={[sofa1ArmTop.sizeX, 0.32, sofa1ArmTop.sizeY]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.85} />
      </mesh>
      <mesh position={[sofa1ArmBot.x, 0.36, sofa1ArmBot.y]} castShadow receiveShadow>
        <boxGeometry args={[sofa1ArmBot.sizeX, 0.32, sofa1ArmBot.sizeY]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.85} />
      </mesh>

      {/* Compact Sofa at bottom of living room */}
      <mesh position={[sofa2Seat.x, 0.22, sofa2Seat.y]} castShadow receiveShadow>
        <boxGeometry args={[sofa2Seat.sizeX, 0.44, sofa2Seat.sizeY]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.85} />
      </mesh>
      <mesh position={[sofa2Back.x, 0.48, sofa2Back.y]} castShadow receiveShadow>
        <boxGeometry args={[sofa2Back.sizeX, 0.52, sofa2Back.sizeY]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.85} />
      </mesh>
      <mesh position={[sofa2ArmLeft.x, 0.36, sofa2ArmLeft.y]} castShadow receiveShadow>
        <boxGeometry args={[sofa2ArmLeft.sizeX, 0.32, sofa2ArmLeft.sizeY]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.85} />
      </mesh>
      <mesh position={[sofa2ArmRight.x, 0.36, sofa2ArmRight.y]} castShadow receiveShadow>
        <boxGeometry args={[sofa2ArmRight.sizeX, 0.32, sofa2ArmRight.sizeY]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.85} />
      </mesh>
    </group>
  );
}

function Robot({ pose, live }: { pose: ScenePose; live: boolean }) {
  return (
    <group position={[pose.x, 0, pose.y]} rotation={[0, -pose.heading, 0]}>
      {/* Left & Right wheels */}
      <mesh position={[0, 0.09, 0.2]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.08, 0.05, 18]} />
        <meshStandardMaterial color="#1e293b" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.09, -0.2]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.08, 0.05, 18]} />
        <meshStandardMaterial color="#1e293b" roughness={0.7} />
      </mesh>
      {/* Subtle ground ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[0.32, 0.42, 32]} />
        <meshBasicMaterial color={live ? '#0284c7' : '#f59e0b'} transparent opacity={0.75} />
      </mesh>
      {/* Gazebo-style orange/amber robot chassis */}
      <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.5, 0.18, 0.38]} />
        <meshStandardMaterial color={live ? '#0284c7' : '#f59e0b'} roughness={0.55} />
      </mesh>
      {/* Front direction bumper */}
      <mesh position={[0.23, 0.18, 0]} castShadow>
        <boxGeometry args={[0.08, 0.08, 0.16]} />
        <meshStandardMaterial color="#1e293b" />
      </mesh>
      {/* Cyan LiDAR turret on top (matching Image 3) */}
      <mesh position={[0, 0.29, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.1, 0.08, 24]} />
        <meshStandardMaterial color="#06b6d4" roughness={0.35} metalness={0.2} />
      </mesh>
    </group>
  );
}

function Plan({ points }: { points: { x: number; y: number }[] }) {
  const segments = useMemo(() => {
    const items: { x: number; z: number; length: number; yaw: number }[] = [];
    for (let index = 1; index < points.length; index += 1) {
      const from = points[index - 1];
      const to = points[index];
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const length = Math.hypot(dx, dy);
      if (length < 0.001) continue;
      items.push({
        x: (from.x + to.x) / 2,
        z: (from.y + to.y) / 2,
        length,
        yaw: Math.atan2(dy, dx),
      });
    }
    return items;
  }, [points]);
  return (
    <>
      {segments.map((segment, index) => (
        <mesh key={index} position={[segment.x, 0.05, segment.z]} rotation={[0, -segment.yaw, 0]}>
          <boxGeometry args={[segment.length, 0.025, 0.05]} />
          <meshStandardMaterial color="#0284c7" />
        </mesh>
      ))}
    </>
  );
}

function ClassroomScene({
  walls,
  pose,
  live,
  plan,
  distance,
  topDown,
  resetToken,
}: {
  walls: WallBox[];
  pose: ScenePose;
  live: boolean;
  plan: { x: number; y: number }[] | null;
  distance: number;
  topDown: boolean;
  resetToken: number;
}) {
  const target = useMemo(
    () => new THREE.Vector3(gridToWorldX(HOUSE_GRID_WIDTH / 2), 0, gridToWorldZ(HOUSE_GRID_LENGTH / 2)),
    [],
  );

  return (
    <>
      <color attach="background" args={['#dfe5ec']} />
      <ambientLight intensity={0.78} />
      <hemisphereLight args={['#ffffff', '#cbd5e1', 0.35]} />
      <directionalLight
        position={[9, 16, 8]}
        intensity={1.15}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={1}
        shadow-camera-far={45}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-bias={-0.0005}
      />
      <TiledHouseFloor />
      <ArchitecturalWalls walls={walls} />
      <HouseFurniture />
      {plan && plan.length > 1 && <Plan points={plan} />}
      <Robot pose={pose} live={live} />
      <MapRig target={target} distance={distance} topDown={topDown} resetToken={resetToken} />
    </>
  );
}

export const GazeboClassroomView: React.FC<{
  pose: ScenePose;
  live: boolean;
  plan: { x: number; y: number }[] | null;
  vi: boolean;
}> = ({ pose, live, plan, vi }) => {
  const walls = useMemo(() => architecturalHouseWalls(), []);
  const [distance, setDistance] = useState(14.8);
  const [topDown, setTopDown] = useState(false);
  const [resetToken, setResetToken] = useState(0);

  return (
    <div className="absolute inset-0">
      <Canvas shadows camera={{ fov: 40, near: 0.1, far: 100 }} dpr={[1, 2]}>
        <ClassroomScene
          walls={walls}
          pose={pose}
          live={live}
          plan={plan}
          distance={distance}
          topDown={topDown}
          resetToken={resetToken}
        />
      </Canvas>
      <div className="pointer-events-none absolute left-3 top-3 hidden rounded-lg border border-slate-200/90 bg-white/90 px-2.5 py-1 text-[11px] font-medium text-slate-600 shadow-2xs backdrop-blur-xs sm:block">
        {vi
          ? 'Mô phỏng nhà 3D (9m × 14m): WC 2×3 · 2 Phòng ngủ · Bếp · Phòng khách · Sân 2×14'
          : '3D Home Simulation (9m × 14m): Bath 2×3 · 2 Bedrooms · Kitchen · Living Room · Yard 2×14'}
      </div>
      <div className="absolute right-3 top-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setTopDown((prev) => !prev)}
          className="rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50"
        >
          {topDown ? '3D' : '2D'}
        </button>
        <button
          type="button"
          onClick={() => setDistance((value) => Math.max(4.5, value - 1.2))}
          className="rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => setDistance((value) => Math.min(24, value + 1.2))}
          className="rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50"
        >
          −
        </button>
        <button
          type="button"
          onClick={() => {
            setDistance(14.8);
            setTopDown(false);
            setResetToken((value) => value + 1);
          }}
          className="rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50"
        >
          {vi ? 'Đặt lại' : 'Reset'}
        </button>
      </div>
    </div>
  );
};
