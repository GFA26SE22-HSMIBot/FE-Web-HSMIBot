import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import * as THREE from 'three';
import { GAZEBO_SIM_MAP } from '../simulationWorkspace';
import {
  classroomBounds,
  GAZEBO_FLOOR_THICKNESS,
  GAZEBO_WALL_HEIGHT,
  wallsFromPixels,
  WallBox,
} from '../gazeboClassroom';

export interface ScenePose {
  x: number;
  y: number;
  heading: number;
}

function MapRig({ target, distance, resetToken }: { target: THREE.Vector3; distance: number; resetToken: number }) {
  const { camera, gl } = useThree();
  const controls = useRef<OrbitControls | null>(null);

  useEffect(() => {
    const orbit = new OrbitControls(camera, gl.domElement);
    orbit.enableDamping = true;
    orbit.target.copy(target);
    orbit.maxPolarAngle = Math.PI / 2.05;
    orbit.minDistance = 1.2;
    orbit.maxDistance = 18;
    controls.current = orbit;
    return () => orbit.dispose();
  }, [camera, gl, target, resetToken]);

  useEffect(() => {
    const offset = new THREE.Vector3(0.42, 1.55, 0.55).normalize().multiplyScalar(distance);
    camera.position.copy(target).add(offset);
    controls.current?.target.copy(target);
    controls.current?.update();
  }, [camera, target, distance, resetToken]);

  useFrame(() => controls.current?.update());
  return null;
}

function Walls({ walls }: { walls: WallBox[] }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const current = mesh.current;
    if (!current) return;
    const dummy = new THREE.Object3D();
    walls.forEach((wall, index) => {
      dummy.position.set(wall.x, GAZEBO_WALL_HEIGHT / 2, wall.y);
      dummy.scale.set(wall.sizeX, GAZEBO_WALL_HEIGHT, wall.sizeY);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      current.setMatrixAt(index, dummy.matrix);
    });
    current.instanceMatrix.needsUpdate = true;
  }, [walls]);
  if (walls.length === 0) return null;
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, walls.length]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#6f727a" roughness={0.86} metalness={0.04} />
    </instancedMesh>
  );
}

function Robot({ pose, live }: { pose: ScenePose; live: boolean }) {
  return (
    <group position={[pose.x, 0, pose.y]} rotation={[0, -pose.heading, 0]}>
      <mesh position={[0, 0.09, 0.17]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.07, 0.07, 0.04, 16]} />
        <meshStandardMaterial color="#1e293b" />
      </mesh>
      <mesh position={[0, 0.09, -0.17]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.07, 0.07, 0.04, 16]} />
        <meshStandardMaterial color="#1e293b" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[0.28, 0.38, 28]} />
        <meshBasicMaterial color={live ? '#0284c7' : '#64748b'} />
      </mesh>
      <mesh position={[0, 0.14, 0]} castShadow>
        <boxGeometry args={[0.46, 0.16, 0.3]} />
        <meshStandardMaterial color={live ? '#0284c7' : '#64748b'} />
      </mesh>
      <mesh position={[0.2, 0.16, 0]}>
        <boxGeometry args={[0.08, 0.08, 0.12]} />
        <meshStandardMaterial color="#e11d48" />
      </mesh>
      <mesh position={[0, 0.26, 0]}>
        <cylinderGeometry args={[0.07, 0.07, 0.03, 20]} />
        <meshStandardMaterial color="#0f172a" />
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
          <boxGeometry args={[segment.length, 0.02, 0.035]} />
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
  resetToken,
}: {
  walls: WallBox[];
  pose: ScenePose;
  live: boolean;
  plan: { x: number; y: number }[] | null;
  distance: number;
  resetToken: number;
}) {
  const bounds = useMemo(() => classroomBounds(), []);
  const target = useMemo(
    () => new THREE.Vector3(bounds.centerX, 0, bounds.centerY),
    [bounds.centerX, bounds.centerY],
  );
  return (
    <>
      <color attach="background" args={['#e7eef5']} />
      <ambientLight intensity={0.72} />
      <directionalLight position={[4, 9, 2]} intensity={1.05} />
      <mesh position={[bounds.centerX, -GAZEBO_FLOOR_THICKNESS / 2, bounds.centerY]}>
        <boxGeometry args={[bounds.floorX, GAZEBO_FLOOR_THICKNESS, bounds.floorY]} />
        <meshStandardMaterial color="#dddcd4" roughness={1} />
      </mesh>
      <Walls walls={walls} />
      {plan && plan.length > 1 && <Plan points={plan} />}
      <Robot pose={pose} live={live} />
      <MapRig target={target} distance={distance} resetToken={resetToken} />
    </>
  );
}

export const GazeboClassroomView: React.FC<{
  pose: ScenePose;
  live: boolean;
  plan: { x: number; y: number }[] | null;
  vi: boolean;
}> = ({ pose, live, plan, vi }) => {
  const [walls, setWalls] = useState<WallBox[]>([]);
  const [error, setError] = useState('');
  const [distance, setDistance] = useState(9.2);
  const [resetToken, setResetToken] = useState(0);

  useEffect(() => {
    let current = true;
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d');
      if (!context) return;
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, image.width, image.height).data;
      const next = wallsFromPixels(
        pixels,
        image.width,
        image.height,
        GAZEBO_SIM_MAP.resolution,
        GAZEBO_SIM_MAP.originX,
        GAZEBO_SIM_MAP.originY,
        4,
      );
      if (current) setWalls(next);
    };
    image.onerror = () => {
      if (current) setError(vi ? 'Không tải được lưới Gazebo.' : 'Could not load the Gazebo grid.');
    };
    image.src = GAZEBO_SIM_MAP.imageUrl;
    return () => { current = false; };
  }, [vi]);

  return (
    <div className="absolute inset-0">
      <Canvas camera={{ fov: 42, near: 0.05, far: 80 }} dpr={[1, 2]}>
        <ClassroomScene
          walls={walls}
          pose={pose}
          live={live}
          plan={plan}
          distance={distance}
          resetToken={resetToken}
        />
      </Canvas>
      <div className="absolute right-3 top-3 flex items-center gap-2">
        <button type="button" onClick={() => setDistance((value) => Math.max(2.2, value - 0.8))} className="rounded-lg border border-slate-200 bg-white/95 px-2 py-1 text-xs">+</button>
        <button type="button" onClick={() => setDistance((value) => Math.min(16, value + 0.8))} className="rounded-lg border border-slate-200 bg-white/95 px-2 py-1 text-xs">−</button>
        <button
          type="button"
          onClick={() => { setDistance(9.2); setResetToken((value) => value + 1); }}
          className="rounded-lg border border-slate-200 bg-white/95 px-2 py-1 text-xs"
        >
          {vi ? 'Reset' : 'Reset'}
        </button>
      </div>
      {error && (
        <div className="absolute inset-x-4 top-14 rounded-xl bg-white/95 px-3 py-2 text-xs font-semibold text-rose-700 shadow-sm ring-1 ring-rose-200">
          {error}
        </div>
      )}
    </div>
  );
};
