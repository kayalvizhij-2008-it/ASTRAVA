import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls, Stars } from '@react-three/drei';
import * as THREE from 'three';
import {
  HALF_WORLD,
  WORLD_SIZE,
  createContourGeometry,
  createRoadDashGeometry,
  createRoadEdgeGeometry,
  createRoadGeometry,
  createTerrainGeometry,
  heightAt,
  normalAt,
} from '../engine/terrain';
import {
  simulation,
  type CameraMode,
  type VehicleRole,
  type VehicleRuntime,
} from '../engine/simulation';

export type SceneVariant = 'full' | 'gps' | 'astrava';

export interface TacticalSceneProps {
  variant: SceneVariant;
  cameraMode: CameraMode;
  split: boolean;
  jammerMode: boolean;
  contour: boolean;
  selectedVehicleId: string;
  brushRadius: number;
}

const ORBIT_OFFSET = new THREE.Vector3(74, 82, 102);
const MAX_EKF_TRAIL = 220;
const MAX_GPS_TRAIL = 160;
const MAX_LINKS = 4;
const MAX_DOMES = 8;
const RING_SEGMENTS = 96;
const MAX_GHOST_SEGMENTS = 1600;

/* -------------------------------------------------------------------------- */
/* Shared geometry cache                                                      */
/* -------------------------------------------------------------------------- */

function createPickGeometry(): THREE.BufferGeometry {
  const seg = 72;
  const size = seg + 1;
  const positions = new Float32Array(size * size * 3);
  const indices = new Uint32Array(seg * seg * 6);
  let p = 0;
  for (let iz = 0; iz < size; iz++) {
    const z = -HALF_WORLD + (iz / seg) * WORLD_SIZE;
    for (let ix = 0; ix < size; ix++) {
      const x = -HALF_WORLD + (ix / seg) * WORLD_SIZE;
      positions[p++] = x;
      positions[p++] = heightAt(x, z) + 0.6;
      positions[p++] = z;
    }
  }
  let idx = 0;
  for (let iz = 0; iz < seg; iz++) {
    for (let ix = 0; ix < seg; ix++) {
      const a = iz * size + ix;
      const b = a + 1;
      const d = a + size;
      const e = d + 1;
      indices[idx++] = a;
      indices[idx++] = d;
      indices[idx++] = b;
      indices[idx++] = b;
      indices[idx++] = d;
      indices[idx++] = e;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  return geometry;
}

interface GeometryCache {
  terrain: THREE.BufferGeometry;
  contour: THREE.BufferGeometry;
  road: THREE.BufferGeometry;
  edge: THREE.BufferGeometry;
  dash: THREE.BufferGeometry;
  pick: THREE.BufferGeometry;
  unitSphere: THREE.SphereGeometry;
  unitRing: THREE.RingGeometry;
}

let geometryCache: GeometryCache | null = null;

function getGeometries(): GeometryCache {
  if (!geometryCache) {
    geometryCache = {
      terrain: createTerrainGeometry(),
      contour: createContourGeometry(),
      road: createRoadGeometry(),
      edge: createRoadEdgeGeometry(),
      dash: createRoadDashGeometry(),
      pick: createPickGeometry(),
      unitSphere: new THREE.SphereGeometry(1, 48, 24),
      unitRing: new THREE.RingGeometry(0.992, 1, 96),
    };
  }
  return geometryCache;
}

/* -------------------------------------------------------------------------- */
/* Terrain, road, contour wireframe                                           */
/* -------------------------------------------------------------------------- */

function WorldGeometry({ contour }: { contour: boolean }) {
  const geo = useMemo(() => getGeometries(), []);
  return (
    <>
      <mesh geometry={geo.terrain}>
        <meshStandardMaterial vertexColors roughness={0.93} metalness={0.04} />
      </mesh>
      <mesh geometry={geo.road}>
        <meshStandardMaterial color="#18212d" roughness={0.82} metalness={0.18} />
      </mesh>
      <mesh geometry={geo.edge}>
        <meshBasicMaterial
          color="#2ec7d9"
          transparent
          opacity={0.55}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <mesh geometry={geo.dash}>
        <meshBasicMaterial
          color="#f4c76b"
          transparent
          opacity={0.72}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <lineSegments geometry={geo.contour} visible={contour} raycast={() => null}>
        <lineBasicMaterial color="#22d3ee" transparent opacity={0.16} depthWrite={false} />
      </lineSegments>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Dynamic lighting                                                           */
/* -------------------------------------------------------------------------- */

function DynamicLights({ variant }: { variant: SceneVariant }) {
  const keyRef = useRef<THREE.DirectionalLight>(null);
  const fillRef = useRef<THREE.DirectionalLight>(null);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const angle = 0.6 + t * 0.032;
    const key = keyRef.current;
    if (key) {
      key.position.set(Math.cos(angle) * 1500, 1020 + Math.sin(t * 0.07) * 130, Math.sin(angle) * 1200);
      key.intensity = (variant === 'gps' ? 2.1 : 2.65) + Math.sin(t * 0.11) * 0.12;
    }
    const fill = fillRef.current;
    if (fill) {
      fill.position.set(-Math.cos(angle) * 1200, 640, -Math.sin(angle) * 900);
    }
  });

  return (
    <>
      <ambientLight intensity={0.36} color="#93b2d8" />
      <hemisphereLight args={['#bcd7f5', '#141d2b', 0.72]} />
      <directionalLight
        ref={keyRef}
        color={variant === 'gps' ? '#ffd7d0' : '#e8f1ff'}
        intensity={2.65}
        position={[1000, 1000, 800]}
      />
      <directionalLight ref={fillRef} color="#3aa0ba" intensity={0.55} position={[-1200, 500, -700]} />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Vehicle meshes                                                             */
/* -------------------------------------------------------------------------- */

function Wheel({ x, z, r = 0.66 }: { x: number; z: number; r?: number }) {
  return (
    <mesh position={[x, r, z]} rotation={[0, 0, Math.PI / 2]}>
      <cylinderGeometry args={[r, r, 0.52, 14]} />
      <meshStandardMaterial color="#0a1018" roughness={0.85} metalness={0.2} />
    </mesh>
  );
}

function VehicleModel({
  role,
  accent,
  gpsView,
}: {
  role: VehicleRole;
  accent: string;
  gpsView: boolean;
}) {
  const isScout = role === 'scout';
  const isRecovery = role === 'recovery';
  const isCargo = role === 'cargo';

  const body = gpsView ? '#3a2530' : '#1d2b3c';
  const panel = gpsView ? '#4b2c37' : '#27384c';
  const cargo = gpsView ? '#58313c' : '#3a4a5e';
  const wheelZ = isScout ? [2.0, -2.0] : [2.6, -1.2, -3.0];
  const frontZ = isScout ? 3.2 : 3.92;
  const rearZ = isScout ? -3.2 : -3.92;

  return (
    <group>
      {/* Chassis */}
      <mesh position={[0, 1.0, 0]}>
        <boxGeometry args={[3.0, 0.65, isScout ? 6.4 : 7.8]} />
        <meshStandardMaterial color={body} roughness={0.55} metalness={0.55} />
      </mesh>

      {/* Cab */}
      <mesh position={[0, 1.95, isScout ? 1.6 : 2.2]}>
        <boxGeometry args={[2.8, 1.75, 2.3]} />
        <meshStandardMaterial color={panel} roughness={0.5} metalness={0.5} />
      </mesh>

      {/* Windshield */}
      <mesh position={[0, 2.25, isScout ? 2.77 : 3.37]}>
        <boxGeometry args={[2.3, 0.72, 0.08]} />
        <meshStandardMaterial
          color="#7fd6ea"
          emissive="#0c3d4c"
          emissiveIntensity={0.9}
          roughness={0.2}
          metalness={0.4}
        />
      </mesh>

      {/* Roof */}
      <mesh position={[0, 2.9, isScout ? 1.55 : 2.15]}>
        <boxGeometry args={[2.5, 0.14, 1.9]} />
        <meshStandardMaterial color={body} roughness={0.6} metalness={0.45} />
      </mesh>

      {isScout && (
        <>
          <mesh position={[0, 1.78, -1.25]}>
            <boxGeometry args={[2.6, 0.85, 2.7]} />
            <meshStandardMaterial color={panel} roughness={0.55} metalness={0.45} />
          </mesh>
          {/* Light bar */}
          <mesh position={[0, 3.08, 1.75]}>
            <boxGeometry args={[2.0, 0.16, 0.3]} />
            <meshStandardMaterial
              color={accent}
              emissive={accent}
              emissiveIntensity={1.8}
              roughness={0.3}
            />
          </mesh>
          {/* Antenna mast */}
          <mesh position={[1.0, 4.1, -1.85]}>
            <cylinderGeometry args={[0.07, 0.09, 5.0, 8]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.4} metalness={0.8} />
          </mesh>
          <mesh position={[1.0, 6.65, -1.85]}>
            <sphereGeometry args={[0.24, 12, 10]} />
            <meshStandardMaterial
              color={accent}
              emissive={accent}
              emissiveIntensity={2.2}
              roughness={0.3}
            />
          </mesh>
        </>
      )}

      {isCargo && (
        <>
          <mesh position={[0, 2.5, -1.35]}>
            <boxGeometry args={[3.05, 2.3, 4.5]} />
            <meshStandardMaterial color={cargo} roughness={0.72} metalness={0.22} />
          </mesh>
          <mesh position={[0, 3.78, -1.35]}>
            <boxGeometry args={[2.8, 0.28, 4.2]} />
            <meshStandardMaterial color={gpsView ? '#75414b' : '#4c5e74'} roughness={0.8} metalness={0.1} />
          </mesh>
          <mesh position={[1.56, 2.15, -1.35]}>
            <boxGeometry args={[0.07, 0.24, 4.3]} />
            <meshStandardMaterial
              color={accent}
              emissive={accent}
              emissiveIntensity={1.3}
              roughness={0.4}
            />
          </mesh>
          <mesh position={[-1.56, 2.15, -1.35]}>
            <boxGeometry args={[0.07, 0.24, 4.3]} />
            <meshStandardMaterial
              color={accent}
              emissive={accent}
              emissiveIntensity={1.3}
              roughness={0.4}
            />
          </mesh>
        </>
      )}

      {isRecovery && (
        <>
          <mesh position={[0, 1.46, -1.5]}>
            <boxGeometry args={[3.05, 0.36, 4.6]} />
            <meshStandardMaterial color={cargo} roughness={0.6} metalness={0.45} />
          </mesh>
          {/* Crane boom */}
          <mesh position={[-0.85, 3.05, -1.5]} rotation={[0.55, 0, 0]}>
            <boxGeometry args={[0.42, 0.42, 4.4]} />
            <meshStandardMaterial color="#6b7a8d" roughness={0.45} metalness={0.7} />
          </mesh>
          <mesh position={[-0.85, 2.25, 0.4]}>
            <boxGeometry args={[0.75, 1.5, 0.75]} />
            <meshStandardMaterial color={panel} roughness={0.5} metalness={0.55} />
          </mesh>
          <mesh position={[-0.85, 4.42, -3.4]}>
            <sphereGeometry args={[0.26, 12, 10]} />
            <meshStandardMaterial
              color="#f59e0b"
              emissive="#f59e0b"
              emissiveIntensity={2.0}
              roughness={0.3}
            />
          </mesh>
          <mesh position={[1.56, 1.72, -1.5]}>
            <boxGeometry args={[0.07, 0.2, 4.4]} />
            <meshStandardMaterial
              color={accent}
              emissive={accent}
              emissiveIntensity={1.3}
              roughness={0.4}
            />
          </mesh>
        </>
      )}

      {/* Wheels */}
      {wheelZ.map((z) => (
        <group key={`wheel-row-${z}`}>
          <Wheel x={1.56} z={z} />
          <Wheel x={-1.56} z={z} />
        </group>
      ))}

      {/* Headlights */}
      <mesh position={[0.92, 1.34, frontZ]}>
        <boxGeometry args={[0.42, 0.22, 0.1]} />
        <meshStandardMaterial
          color="#fff3d6"
          emissive="#fff0c8"
          emissiveIntensity={2.4}
          roughness={0.3}
        />
      </mesh>
      <mesh position={[-0.92, 1.34, frontZ]}>
        <boxGeometry args={[0.42, 0.22, 0.1]} />
        <meshStandardMaterial
          color="#fff3d6"
          emissive="#fff0c8"
          emissiveIntensity={2.4}
          roughness={0.3}
        />
      </mesh>

      {/* Taillights */}
      <mesh position={[1.05, 1.34, rearZ]}>
        <boxGeometry args={[0.34, 0.16, 0.08]} />
        <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.5} />
      </mesh>
      <mesh position={[-1.05, 1.34, rearZ]}>
        <boxGeometry args={[0.34, 0.16, 0.08]} />
        <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.5} />
      </mesh>
    </group>
  );
}

const _basisX = new THREE.Vector3();
const _basisY = new THREE.Vector3();
const _basisZ = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _matrix = new THREE.Matrix4();
const _quat = new THREE.Quaternion();

function orientVehicle(group: THREE.Group, x: number, z: number, heading: number, snap: boolean, dt: number) {
  const n = normalAt(x, z);
  _basisY.set(n.x, n.y, n.z).normalize();
  _forward.set(Math.sin(heading), 0, Math.cos(heading));
  _forward.addScaledVector(_basisY, -_forward.dot(_basisY));
  if (_forward.lengthSq() < 1e-6) {
    _forward.set(Math.sin(heading), 0, Math.cos(heading));
  }
  _forward.normalize();
  _basisX.crossVectors(_basisY, _forward).normalize();
  _basisZ.crossVectors(_basisX, _basisY).normalize();
  _matrix.makeBasis(_basisX, _basisY, _basisZ);
  _quat.setFromRotationMatrix(_matrix);
  if (snap) group.quaternion.copy(_quat);
  else group.quaternion.slerp(_quat, 1 - Math.exp(-11 * dt));
}

function Vehicles({ variant, showLabels }: { variant: SceneVariant; showLabels: boolean }) {
  const groups = useRef<Array<THREE.Group | null>>([]);
  const gpsView = variant === 'gps';
  const roles: VehicleRole[] = simulation.vehicles.map((v) => v.role);
  const labels = useRef<Array<HTMLDivElement | null>>([]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.1);
    const list = simulation.vehicles;
    for (let i = 0; i < list.length; i++) {
      const g = groups.current[i];
      if (!g) continue;
      const v: VehicleRuntime = list[i];
      const px = gpsView ? v.gpsPos.x : v.truth.x;
      const pz = gpsView ? v.gpsPos.z : v.truth.z;
      const py = gpsView ? heightAt(px, pz) : v.truth.y;
      const fresh = !g.userData.placed;
      g.position.set(px, py + 0.04, pz);
      orientVehicle(g, px, pz, v.heading, fresh, dt);
      g.userData.placed = true;
      if (showLabels) {
        const el = labels.current[i];
        if (el) {
          const color =
            v.gpsStatus === 'LOCK' ? '#7ff7e6' : v.gpsStatus === 'JAMMED' ? '#fbbf24' : '#f87171';
          el.style.color = color;
          const short = v.gpsStatus === 'LOCK' ? 'LOCK' : v.gpsStatus === 'JAMMED' ? 'JAM' : 'SPOOF';
          el.textContent = `${v.callsign} · ${short}`;
        }
      }
    }
  });

  return (
    <>
      {roles.map((role, i) => (
        <group
          key={i}
          ref={(el) => {
            groups.current[i] = el;
          }}
        >
          <VehicleModel role={role} accent={gpsView ? '#ef4444' : '#00f5d4'} gpsView={gpsView} />
          {showLabels && (
            <Html position={[0, 8.6, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
              <div
                ref={(el) => {
                  labels.current[i] = el;
                }}
                style={{
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                  fontSize: 9,
                  letterSpacing: '0.12em',
                  whiteSpace: 'nowrap',
                  padding: '1px 5px',
                  borderRadius: 4,
                  background: 'rgba(4, 9, 18, 0.72)',
                  border: '1px solid rgba(125, 211, 252, 0.22)',
                  color: '#7ff7e6',
                }}
              />
            </Html>
          )}
        </group>
      ))}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Selection ring                                                             */
/* -------------------------------------------------------------------------- */

function SelectionMarker({ visible }: { visible: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  const innerRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const ring = ref.current;
    const inner = innerRef.current;
    if (!ring || !inner) return;
    const v = simulation.getSelectedVehicle();
    const pulse = 1 + 0.07 * Math.sin(clock.elapsedTime * 4.2);
    ring.position.set(v.truth.x, v.truth.y + 0.9, v.truth.z);
    ring.scale.setScalar(pulse);
    inner.position.set(v.truth.x, v.truth.y + 0.85, v.truth.z);
    inner.rotation.z = clock.elapsedTime * 0.5;
  });

  if (!visible) return null;
  return (
    <>
      <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[5.0, 5.9, 48]} />
        <meshBasicMaterial
          color="#00f5d4"
          transparent
          opacity={0.9}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <mesh ref={innerRef} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[7.4, 7.8, 8]} />
        <meshBasicMaterial
          color="#00f5d4"
          transparent
          opacity={0.42}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* EKF cyan ribbon trails                                                     */
/* -------------------------------------------------------------------------- */

function writeRibbon(
  array: Float32Array,
  points: Array<{ x: number; y: number; z: number }>,
  halfWidth: number,
  lift: number,
): number {
  const n = points.length;
  if (n < 2) return 0;
  let vi = 0;
  const maxVerts = array.length / 3;
  for (let k = 0; k < n - 1 && vi + 6 <= maxVerts; k++) {
    const a = points[k];
    const b = points[k + 1];
    const aPrev = points[Math.max(0, k - 1)];
    const aNext = points[Math.min(n - 1, k + 1)];
    const bNext = points[Math.min(n - 1, k + 2)];

    let dax = aNext.x - aPrev.x;
    let daz = aNext.z - aPrev.z;
    const dal = Math.hypot(dax, daz) || 1;
    dax /= dal;
    daz /= dal;

    let dbx = bNext.x - a.x;
    let dbz = bNext.z - a.z;
    const dbl = Math.hypot(dbx, dbz) || 1;
    dbx /= dbl;
    dbz /= dbl;

    const arx = daz * halfWidth;
    const arz = -dax * halfWidth;
    const brx = dbz * halfWidth;
    const brz = -dbx * halfWidth;

    const ax = a.x;
    const ay = a.y + lift;
    const az = a.z;
    const bx = b.x;
    const by = b.y + lift;
    const bz = b.z;

    // aL, bL, aR
    array[vi * 3] = ax - arx;
    array[vi * 3 + 1] = ay;
    array[vi * 3 + 2] = az - arz;
    vi++;
    array[vi * 3] = bx - brx;
    array[vi * 3 + 1] = by;
    array[vi * 3 + 2] = bz - brz;
    vi++;
    array[vi * 3] = ax + arx;
    array[vi * 3 + 1] = ay;
    array[vi * 3 + 2] = az + arz;
    vi++;
    // aR, bL, bR
    array[vi * 3] = ax + arx;
    array[vi * 3 + 1] = ay;
    array[vi * 3 + 2] = az + arz;
    vi++;
    array[vi * 3] = bx - brx;
    array[vi * 3 + 1] = by;
    array[vi * 3 + 2] = bz - brz;
    vi++;
    array[vi * 3] = bx + brx;
    array[vi * 3 + 1] = by;
    array[vi * 3 + 2] = bz + brz;
    vi++;
  }
  return vi;
}

function EkfTrails({ visible }: { visible: boolean }) {
  const coreGeos = useMemo(
    () =>
      Array.from({ length: 5 }, () => {
        const g = new THREE.BufferGeometry();
        const positions = new Float32Array((MAX_EKF_TRAIL - 1) * 6 * 3);
        g.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
        return g;
      }),
    [],
  );
  const glowGeos = useMemo(
    () =>
      Array.from({ length: 5 }, () => {
        const g = new THREE.BufferGeometry();
        const positions = new Float32Array((MAX_EKF_TRAIL - 1) * 6 * 3);
        g.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
        return g;
      }),
    [],
  );

  useFrame(() => {
    if (!visible) return;
    const list = simulation.vehicles;
    for (let i = 0; i < list.length && i < 5; i++) {
      const pts = list[i].trailEkf;
      const coreGeo = coreGeos[i];
      const glowGeo = glowGeos[i];
      const coreAttr = coreGeo.getAttribute('position') as THREE.BufferAttribute;
      const glowAttr = glowGeo.getAttribute('position') as THREE.BufferAttribute;
      const coreCount = writeRibbon(coreAttr.array as Float32Array, pts, 1.0, 0.16);
      const glowCount = writeRibbon(glowAttr.array as Float32Array, pts, 3.1, 0.1);
      coreGeo.setDrawRange(0, coreCount);
      glowGeo.setDrawRange(0, glowCount);
      coreAttr.needsUpdate = true;
      glowAttr.needsUpdate = true;
    }
  });

  if (!visible) return null;
  return (
    <>
      {coreGeos.map((geo, i) => (
        <mesh key={`core-${i}`} geometry={geo} frustumCulled={false} raycast={() => null}>
          <meshBasicMaterial
            color="#00f5d4"
            transparent
            opacity={0.95}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      ))}
      {glowGeos.map((geo, i) => (
        <mesh key={`glow-${i}`} geometry={geo} frustumCulled={false} raycast={() => null}>
          <meshBasicMaterial
            color="#00f5d4"
            transparent
            opacity={0.14}
            side={THREE.DoubleSide}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      ))}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* GPS red dashed trails + ghost markers                                      */
/* -------------------------------------------------------------------------- */

function writeDashedTrail(
  array: Float32Array,
  points: Array<{ x: number; y: number; z: number }>,
  dash: number,
  gap: number,
): number {
  const n = points.length;
  if (n < 2) return 0;
  const period = dash + gap;
  let vi = 0;
  const maxVerts = array.length / 3;
  let phase = 0;
  const lift = 0.18;

  for (let k = 0; k < n - 1 && vi + 2 <= maxVerts; k++) {
    const a = points[k];
    const b = points[k + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) continue;
    let pos = 0;
    let guard = 0;
    while (pos < len && guard++ < 64 && vi + 2 <= maxVerts) {
      const p = (phase + pos) % period;
      if (p < dash) {
        const segEnd = Math.min(len, pos + (dash - p));
        const t0 = pos / len;
        const t1 = segEnd / len;
        array[vi * 3] = a.x + dx * t0;
        array[vi * 3 + 1] = a.y + dy * t0 + lift;
        array[vi * 3 + 2] = a.z + dz * t0;
        vi++;
        array[vi * 3] = a.x + dx * t1;
        array[vi * 3 + 1] = a.y + dy * t1 + lift;
        array[vi * 3 + 2] = a.z + dz * t1;
        vi++;
        pos = segEnd;
        if (segEnd >= len) break;
      } else {
        pos += Math.min(len - pos, period - p);
      }
    }
    phase = (phase + len) % period;
  }
  return vi;
}

function GpsDashedTrails({ visible }: { visible: boolean }) {
  const geos = useMemo(
    () =>
      Array.from({ length: 5 }, () => {
        const g = new THREE.BufferGeometry();
        const positions = new Float32Array(MAX_GHOST_SEGMENTS * 3);
        g.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
        return g;
      }),
    [],
  );
  const mats = useRef<Array<THREE.LineBasicMaterial | null>>([]);

  useFrame(({ clock }) => {
    if (!visible) return;
    const t = clock.elapsedTime;
    const list = simulation.vehicles;
    for (let i = 0; i < list.length && i < 5; i++) {
      const v = list[i];
      const geo = geos[i];
      const attr = geo.getAttribute('position') as THREE.BufferAttribute;
      const count = writeDashedTrail(attr.array as Float32Array, v.trailGps, 14, 9);
      geo.setDrawRange(0, count);
      attr.needsUpdate = true;
      const mat = mats.current[i];
      if (mat) {
        if (v.gpsStatus === 'SPOOFED') mat.opacity = 0.95;
        else if (v.gpsStatus === 'JAMMED') mat.opacity = 0.55 + 0.35 * Math.abs(Math.sin(t * 5 + i));
        else mat.opacity = 0.72;
      }
    }
  });

  if (!visible) return null;
  return (
    <>
      {geos.map((geo, i) => (
        <lineSegments key={`gps-trail-${i}`} geometry={geo} frustumCulled={false} raycast={() => null}>
          <lineBasicMaterial
            ref={(el) => {
              mats.current[i] = el;
            }}
            color="#ef4444"
            transparent
            opacity={0.75}
            depthWrite={false}
          />
        </lineSegments>
      ))}
    </>
  );
}

function GpsGhostMarkers({ visible }: { visible: boolean }) {
  const groups = useRef<Array<THREE.Group | null>>([]);
  const cores = useRef<Array<THREE.Mesh | null>>([]);

  useFrame(({ clock }) => {
    if (!visible) return;
    const t = clock.elapsedTime;
    const list = simulation.vehicles;
    for (let i = 0; i < list.length && i < 5; i++) {
      const g = groups.current[i];
      if (!g) continue;
      const v = list[i];
      g.position.set(v.gpsPos.x, v.gpsPos.y + 4.2, v.gpsPos.z);
      const alert = v.gpsStatus !== 'LOCK';
      const pulse = 1 + (alert ? 0.28 : 0.12) * Math.sin(t * (alert ? 6.5 : 3.2) + i * 1.3);
      g.scale.setScalar(pulse);
      const core = cores.current[i];
      if (core) {
        core.rotation.y = t * (alert ? 2.6 : 1.1) + i;
        core.rotation.x = 0.55;
      }
    }
  });

  if (!visible) return null;
  return (
    <>
      {Array.from({ length: 5 }).map((_, i) => (
        <group
          key={`ghost-${i}`}
          ref={(el) => {
            groups.current[i] = el;
          }}
        >
          <mesh
            ref={(el) => {
              cores.current[i] = el;
            }}
            raycast={() => null}
          >
            <octahedronGeometry args={[2.1, 0]} />
            <meshBasicMaterial color="#ef4444" transparent opacity={0.92} depthWrite={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
            <ringGeometry args={[3.2, 4.0, 28]} />
            <meshBasicMaterial
              color="#ef4444"
              transparent
              opacity={0.6}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[0, 7, 0]} raycast={() => null}>
            <cylinderGeometry args={[0.16, 0.16, 24, 6, 1, true]} />
            <meshBasicMaterial
              color="#ef4444"
              transparent
              opacity={0.38}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Convoy spacing links                                                       */
/* -------------------------------------------------------------------------- */

function ConvoyLinks({ visible }: { visible: boolean }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const positions = new Float32Array(MAX_LINKS * 6 * 3);
    const colors = new Float32Array(MAX_LINKS * 6 * 3);
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage));
    return g;
  }, []);

  useFrame(({ clock }) => {
    if (!visible) return;
    const t = clock.elapsedTime;
    const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = geo.getAttribute('color') as THREE.BufferAttribute;
    const pos = posAttr.array as Float32Array;
    const col = colAttr.array as Float32Array;
    let vi = 0;
    for (let i = 1; i < simulation.vehicles.length && vi + 6 <= MAX_LINKS * 6; i++) {
      const a = simulation.vehicles[i - 1];
      const b = simulation.vehicles[i];
      const ax = a.truth.x;
      const ay = a.truth.y + 4.4;
      const az = a.truth.z;
      const bx = b.truth.x;
      const by = b.truth.y + 4.4;
      const bz = b.truth.z;
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz) || 1;
      const half = b.brokenLink ? 1.8 + 0.5 * Math.sin(t * 9) : 0.9;
      const px = (dz / len) * half;
      const pz = (-dx / len) * half;

      let r: number;
      let g: number;
      let bl: number;
      if (b.brokenLink) {
        const flash = 0.5 + 0.5 * Math.sin(t * 9);
        r = 0.96;
        g = 0.35 + 0.3 * (1 - flash);
        bl = 0.12;
      } else {
        r = 0.0;
        g = 0.78;
        bl = 0.68;
      }

      const quad = [
        [ax - px, ay, az - pz, r * 0.65, g * 0.65, bl * 0.65],
        [bx - px, by, bz - pz, r * 0.65, g * 0.65, bl * 0.65],
        [ax + px, ay, az + pz, r * 0.65, g * 0.65, bl * 0.65],
        [ax + px, ay, az + pz, r * 0.65, g * 0.65, bl * 0.65],
        [bx - px, by, bz - pz, r * 0.65, g * 0.65, bl * 0.65],
        [bx + px, by, bz + pz, r * 0.65, g * 0.65, bl * 0.65],
      ];
      for (const q of quad) {
        pos[vi * 3] = q[0];
        pos[vi * 3 + 1] = q[1];
        pos[vi * 3 + 2] = q[2];
        col[vi * 3] = q[3];
        col[vi * 3 + 1] = q[4];
        col[vi * 3 + 2] = q[5];
        vi++;
      }
    }
    geo.setDrawRange(0, vi);
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    if (meshRef.current) meshRef.current.visible = vi > 0;
  });

  if (!visible) return null;
  return (
    <mesh ref={meshRef} geometry={geo} frustumCulled={false} raycast={() => null}>
      <meshBasicMaterial
        vertexColors
        transparent
        opacity={0.95}
        side={THREE.DoubleSide}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );
}

/* -------------------------------------------------------------------------- */
/* EW jamming domes                                                           */
/* -------------------------------------------------------------------------- */

const DOME_VERTEX = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying vec3 vViewDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vPosW = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const DOME_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uSelected;
  uniform float uKind;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying vec3 vViewDir;
  void main() {
    vec3 n = normalize(vNormalW);
    vec3 v = normalize(vViewDir);
    float fres = pow(1.0 - abs(dot(n, v)), 2.1);
    float pulse = 0.5 + 0.5 * sin(uTime * 2.3 - vPosW.y * 0.03);
    float bands = smoothstep(0.62, 1.0, sin(vPosW.y * 0.04 - uTime * 1.9) * 0.5 + 0.5);
    float az = atan(vPosW.z, vPosW.x);
    float ribs = smoothstep(0.86, 1.0, sin(az * 28.0 + uTime * 0.4) * 0.5 + 0.5);
    float alpha = 0.075 + fres * 0.46 + bands * 0.12 + pulse * 0.045 + ribs * 0.09;
    alpha *= 0.62 + 0.38 * uSelected;
    vec3 col = mix(vec3(0.96, 0.2, 0.22), vec3(1.0, 0.58, 0.38), fres * 0.7 + bands * 0.35);
    col = mix(col, vec3(1.0, 0.74, 0.3), uKind * 0.3);
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.9));
  }
`;

function JammerDomes({ visible }: { visible: boolean }) {
  const geo = useMemo(() => getGeometries(), []);
  const sphereRefs = useRef<Array<THREE.Mesh | null>>([]);
  const ringRefs = useRef<Array<THREE.LineLoop | null>>([]);

  const materials = useMemo(
    () =>
      Array.from(
        { length: MAX_DOMES },
        () =>
          new THREE.ShaderMaterial({
            uniforms: {
              uTime: { value: 0 },
              uSelected: { value: 0 },
              uKind: { value: 0 },
            },
            vertexShader: DOME_VERTEX,
            fragmentShader: DOME_FRAGMENT,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
      ),
    [],
  );
  const ringMaterials = useMemo(
    () =>
      Array.from(
        { length: MAX_DOMES },
        () =>
          new THREE.LineBasicMaterial({
            color: new THREE.Color('#ff5a5a'),
            transparent: true,
            opacity: 0.6,
            depthWrite: false,
          }),
      ),
    [],
  );
  const ringGeometries = useMemo(
    () =>
      Array.from({ length: MAX_DOMES }, () => {
        const g = new THREE.BufferGeometry();
        const positions = new Float32Array(RING_SEGMENTS * 3);
        g.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
        return g;
      }),
    [],
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < MAX_DOMES; i++) {
      const jammer = visible ? simulation.jammers[i] : undefined;
      const sphere = sphereRefs.current[i];
      const ring = ringRefs.current[i];
      const active = Boolean(jammer);
      if (sphere) sphere.visible = active;
      if (ring) ring.visible = active;
      if (!jammer || !sphere || !ring) continue;

      const selected = simulation.selectedJammerId === jammer.id;
      const mat = materials[i];
      mat.uniforms.uTime.value = t;
      mat.uniforms.uSelected.value = selected ? 1 : 0;
      mat.uniforms.uKind.value = jammer.radius > 1900 ? 1 : 0;

      sphere.position.set(jammer.x, jammer.y, jammer.z);
      sphere.scale.setScalar(jammer.radius);

      const ringAttr = ringGeometries[i].getAttribute('position') as THREE.BufferAttribute;
      const arr = ringAttr.array as Float32Array;
      for (let k = 0; k < RING_SEGMENTS; k++) {
        const a = (k / RING_SEGMENTS) * Math.PI * 2;
        const rx = jammer.x + Math.cos(a) * jammer.radius;
        const rz = jammer.z + Math.sin(a) * jammer.radius;
        arr[k * 3] = rx;
        arr[k * 3 + 1] = heightAt(rx, rz) + 2.6;
        arr[k * 3 + 2] = rz;
      }
      ringAttr.needsUpdate = true;

      const rmat = ringMaterials[i];
      rmat.opacity = selected ? 0.95 : 0.42 + 0.14 * Math.sin(t * 3 + i);
      rmat.color.set(selected ? '#ff7b6b' : '#ef4444');
      rmat.needsUpdate = true;
    }
  });

  return (
    <>
      {Array.from({ length: MAX_DOMES }).map((_, i) => (
        <group key={`dome-${i}`}>
          <mesh
            ref={(el) => {
              sphereRefs.current[i] = el;
            }}
            geometry={geo.unitSphere}
            material={materials[i]}
            visible={false}
            raycast={() => null}
            frustumCulled={false}
          />
          <lineLoop
            ref={(el) => {
              ringRefs.current[i] = el;
            }}
            geometry={ringGeometries[i]}
            material={ringMaterials[i]}
            visible={false}
            raycast={() => null}
            frustumCulled={false}
          />
        </group>
      ))}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Jammer brush (click terrain to deploy)                                     */
/* -------------------------------------------------------------------------- */

function JammerBrush({ radius }: { radius: number }) {
  const geo = useMemo(() => getGeometries(), []);
  const previewRef = useRef<THREE.Mesh>(null);
  const previewMat = useRef<THREE.MeshBasicMaterial>(null);
  const state = useRef({ x: 0, z: 0, has: false });

  useFrame(({ clock }) => {
    const ring = previewRef.current;
    if (!ring) return;
    ring.visible = state.current.has;
    if (!state.current.has) return;
    const { x, z } = state.current;
    ring.position.set(x, heightAt(x, z) + 2.6, z);
    ring.scale.setScalar(radius);
    if (previewMat.current) {
      previewMat.current.opacity = 0.55 + 0.2 * Math.sin(clock.elapsedTime * 5);
    }
  });

  return (
    <>
      <mesh
        geometry={geo.pick}
        onPointerMove={(e) => {
          state.current.x = e.point.x;
          state.current.z = e.point.z;
          state.current.has = true;
        }}
        onPointerOut={() => {
          state.current.has = false;
        }}
        onClick={(e) => {
          if (e.delta > 5) return;
          e.stopPropagation();
          simulation.addJammer(e.point.x, e.point.z, radius);
        }}
      >
        <meshBasicMaterial
          transparent
          opacity={0}
          depthWrite={false}
          colorWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh ref={previewRef} visible={false} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} frustumCulled={false}>
        <primitive object={geo.unitRing} attach="geometry" />
        <meshBasicMaterial
          ref={previewMat}
          color="#ff6b5e"
          transparent
          opacity={0.55}
          side={THREE.DoubleSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Camera rig                                                                 */
/* -------------------------------------------------------------------------- */

const _focus = new THREE.Vector3();
const _desiredCam = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();
const _smoothLook = new THREE.Vector3();
const _delta = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();

function CameraRig({
  mode,
  variant,
  split,
}: {
  mode: CameraMode;
  variant: SceneVariant;
  split: boolean;
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const controlsRef = useRef<any>(null);
  const smoothTarget = useRef(new THREE.Vector3());
  const lookAtRef = useRef(new THREE.Vector3());
  const ready = useRef(false);
  const prevMode = useRef('');

  const effectiveMode: CameraMode = split ? 'chase' : mode;

  const readFocus = (v: VehicleRuntime, out: THREE.Vector3) => {
    if (split && variant === 'gps') {
      return out.set(v.gpsPos.x, heightAt(v.gpsPos.x, v.gpsPos.z) + 2, v.gpsPos.z);
    }
    return out.set(v.truth.x, v.truth.y + 2.5, v.truth.z);
  };

  useEffect(() => {
    if (effectiveMode !== 'orbit') return;
    const controls = controlsRef.current;
    const v = simulation.getSelectedVehicle();
    readFocus(v, _focus);
    smoothTarget.current.copy(_focus);
    lookAtRef.current.copy(_focus);
    camera.up.set(0, 1, 0);
    camera.position.copy(_focus).add(ORBIT_OFFSET);
    camera.lookAt(_focus);
    if (controls) {
      controls.target.copy(_focus);
      controls.update();
    }
    ready.current = true;
  }, [effectiveMode, split, camera]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.1);
    const v = simulation.getSelectedVehicle();
    readFocus(v, _focus);
    const previousMode = prevMode.current;
    const modeChanged = previousMode !== effectiveMode;
    prevMode.current = effectiveMode;

    if (effectiveMode === 'orbit') {
      const controls = controlsRef.current;
      if (!controls) return;
      camera.up.set(0, 1, 0);
      const k = 1 - Math.exp(-dt * 4.2);
      smoothTarget.current.lerp(_focus, k);
      _delta.copy(smoothTarget.current).sub(controls.target);
      controls.target.copy(smoothTarget.current);
      camera.position.add(_delta);
      controls.update();
      ready.current = true;
      return;
    }

    const heading = v.heading;
    _fwd.set(Math.sin(heading), 0, Math.cos(heading));
    _right.set(Math.cos(heading), 0, -Math.sin(heading));

    if (effectiveMode === 'chase') {
      camera.up.set(0, 1, 0);
      const behind = split ? 34 : 42;
      const side = split ? 11 : 0;
      const up = 19;
      _desiredCam
        .copy(_focus)
        .addScaledVector(_fwd, -behind)
        .addScaledVector(_right, side);
      _desiredCam.y = Math.max(_desiredCam.y + up, heightAt(_desiredCam.x, _desiredCam.z) + 7);
      _desiredLook.copy(_focus).addScaledVector(_fwd, split ? 12 : 18);
      _desiredLook.y = _focus.y + (split ? 1 : 2);

      if (!ready.current || modeChanged) {
        _smoothLook.copy(_desiredLook);
        if (!ready.current || previousMode === 'top') camera.position.copy(_desiredCam);
        ready.current = true;
      }
      if (camera.position.distanceTo(_desiredCam) > 420) camera.position.copy(_desiredCam);

      camera.position.lerp(_desiredCam, 1 - Math.exp(-dt * 3.4));
      _smoothLook.lerp(_desiredLook, 1 - Math.exp(-dt * 5));
      camera.lookAt(_smoothLook);
      return;
    }

    // Top-down tactical map: north (-Z) points up on screen.
    camera.up.set(0, 0, -1);
    _desiredCam.set(_focus.x, _focus.y + 880, _focus.z + 0.01);
    if (!ready.current || modeChanged) {
      camera.position.copy(_desiredCam);
      lookAtRef.current.copy(_focus);
      smoothTarget.current.copy(_focus);
      ready.current = true;
    }
    camera.position.lerp(_desiredCam, 1 - Math.exp(-dt * 4.5));
    lookAtRef.current.lerp(_focus, 1 - Math.exp(-dt * 4.5));
    camera.lookAt(lookAtRef.current);
  });

  if (split || effectiveMode !== 'orbit') return null;
  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.6}
      zoomSpeed={0.9}
      panSpeed={0.7}
      minDistance={35}
      maxDistance={2400}
      maxPolarAngle={Math.PI * 0.485}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Canvas root                                                                */
/* -------------------------------------------------------------------------- */

export default function TacticalScene({
  variant,
  cameraMode,
  split,
  jammerMode,
  contour,
  selectedVehicleId,
  brushRadius,
}: TacticalSceneProps) {
  const gpsView = variant === 'gps';
  return (
    <Canvas
      dpr={[1, split ? 1.4 : 1.75]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: 48, near: 0.5, far: 9000, position: [240, 330, 640] }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.12;
      }}
      style={{ cursor: jammerMode && variant === 'full' ? 'crosshair' : 'default' }}
    >
      <color attach="background" args={[gpsView ? '#070b12' : '#070b14']} />
      <fog attach="fog" args={[gpsView ? '#1a1320' : '#0b1930', 900, 5200]} />
      <DynamicLights variant={variant} />
      <Stars radius={2600} depth={600} count={1400} factor={4.5} saturation={0} fade speed={0.35} />

      <WorldGeometry contour={contour} />
      <JammerDomes visible />
      <EkfTrails visible={variant !== 'gps'} />
      <GpsDashedTrails visible={variant !== 'astrava'} />
      <GpsGhostMarkers visible={variant !== 'astrava'} />
      <Vehicles variant={variant} showLabels={variant === 'full' && !split} />
      <ConvoyLinks visible={variant !== 'gps'} />
      <SelectionMarker visible={variant !== 'gps'} />

      {variant === 'full' && jammerMode && <JammerBrush radius={brushRadius} />}

      <CameraRig mode={cameraMode} variant={variant} split={split} />
    </Canvas>
  );
}
