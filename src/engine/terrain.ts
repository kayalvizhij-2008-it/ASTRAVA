import * as THREE from 'three';

/**
 * ASTRAVA procedural terrain + road model.
 *
 * Coordinate convention:
 *   +X = east, +Z = south, +Y = altitude (metres).
 *   One world unit is one metre. The pass is a 2.6 km square.
 */

export const WORLD_SIZE = 2600;
export const HALF_WORLD = WORLD_SIZE / 2;
export const GRID_SEGMENTS = 256;
export const GRID_SIZE = GRID_SEGMENTS + 1;
export const GRID_STEP = WORLD_SIZE / GRID_SEGMENTS;

export const ROAD_HALF_WIDTH = 7.5;
export const ROAD_BLEND = 95;
export const ROAD_MESH_WIDTH = 11.5;

const ROAD_SAMPLES = 720;

export interface RoadSample {
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  heading: number;
  rightX: number;
  rightZ: number;
  s: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/* -------------------------------------------------------------------------- */
/* Deterministic procedural noise                                             */
/* -------------------------------------------------------------------------- */

function hash2(ix: number, iz: number): number {
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);

  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);

  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

function fbm(x: number, z: number, octaves = 5, lacunarity = 2.0, gain = 0.5): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, z * freq) * amp;
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return sum / norm;
}

function ridged(x: number, z: number, octaves = 5): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = valueNoise(x * freq, z * freq);
    const r = 1 - Math.abs(n * 2 - 1);
    sum += r * r * amp;
    norm += amp;
    amp *= 0.52;
    freq *= 2.03;
  }
  return sum / norm;
}

/* -------------------------------------------------------------------------- */
/* Base mountain field                                                        */
/* -------------------------------------------------------------------------- */

function valleyCenter(z: number): number {
  return 80 * Math.sin(z * 0.0026) + 35 * Math.sin(z * 0.0061 + 1.3);
}

function baseHeight(x: number, z: number): number {
  const vc = valleyCenter(z);
  const floor = 68 + (1060 - z) * 0.118;
  const d = Math.abs(x - vc);
  const valleyWidth = 150 + 35 * Math.sin(z * 0.0045 + 0.4);

  const rise = smoothstep(valleyWidth, 820, d);
  const ridge = ridged(x * 0.0017 + 11.3, z * 0.0017 - 4.2, 5);
  const peaks = rise * (340 + 280 * ridge);
  const crags = smoothstep(250, 980, d) * (fbm(x * 0.006, z * 0.006, 4) - 0.5) * 95;
  const northWall = smoothstep(980, 1300, -z) * 280;
  const southWall = smoothstep(1130, 1300, z) * 110;
  const detail = (fbm(x * 0.011, z * 0.011, 3) - 0.5) * 11 * (0.3 + 0.7 * rise);
  const valleyRoll = (fbm(x * 0.0032 + 4.1, z * 0.0032 - 8.7, 3) - 0.5) * 26;

  return Math.max(30, floor + valleyRoll + peaks + crags + northWall + southWall + detail);
}

/* -------------------------------------------------------------------------- */
/* Winding pass road                                                          */
/* -------------------------------------------------------------------------- */

const ROAD_CONTROL: Array<[number, number]> = [
  [40, 1080],
  [20, 880],
  [-70, 700],
  [-190, 540],
  [-150, 420],
  [20, 350],
  [190, 300],
  [290, 170],
  [250, 30],
  [100, -60],
  [-80, -90],
  [-230, -190],
  [-290, -340],
  [-210, -470],
  [-20, -520],
  [160, -570],
  [280, -680],
  [300, -800],
  [190, -900],
  [20, -970],
];

const roadCurve = new THREE.CatmullRomCurve3(
  ROAD_CONTROL.map(([x, z]) => new THREE.Vector3(x, 0, z)),
  false,
  'centripetal',
  0.5,
);

const roadXZ = roadCurve.getSpacedPoints(ROAD_SAMPLES);
const roadCount = roadXZ.length;

const roadX = new Float32Array(roadCount);
const roadZ = new Float32Array(roadCount);
const roadY = new Float32Array(roadCount);
const roadCum = new Float32Array(roadCount);

for (let i = 0; i < roadCount; i++) {
  roadX[i] = roadXZ[i].x;
  roadZ[i] = roadXZ[i].z;
  roadY[i] = baseHeight(roadX[i], roadZ[i]);
}

// Smooth the elevation profile so the road climbs like a graded pass road.
for (let pass = 0; pass < 3; pass++) {
  const copy = roadY.slice();
  const radius = 22;
  for (let i = 0; i < roadCount; i++) {
    let sum = 0;
    let count = 0;
    for (let k = -radius; k <= radius; k++) {
      const j = clamp(i + k, 0, roadCount - 1);
      sum += copy[j];
      count++;
    }
    roadY[i] = sum / count;
  }
}

// Enforce a gentle, monotonic climb with a maximum grade of ~13%.
for (let i = 1; i < roadCount; i++) {
  const ds = Math.hypot(roadX[i] - roadX[i - 1], roadZ[i] - roadZ[i - 1]);
  roadY[i] = Math.max(roadY[i], roadY[i - 1] + 0.015 * ds);
  roadY[i] = Math.min(roadY[i], roadY[i - 1] + 0.13 * ds);
}

/* -------------------------------------------------------------------------- */
/* Height grid (carved around the road)                                       */
/* -------------------------------------------------------------------------- */

const heights = new Float32Array(GRID_SIZE * GRID_SIZE);

function nearestRoadSample(x: number, z: number): { index: number; dist: number } {
  let best = Infinity;
  let bestI = 0;
  for (let i = 0; i < roadCount; i += 4) {
    const dx = x - roadX[i];
    const dz = z - roadZ[i];
    const d2 = dx * dx + dz * dz;
    if (d2 < best) {
      best = d2;
      bestI = i;
    }
  }
  const lo = Math.max(0, bestI - 6);
  const hi = Math.min(roadCount - 1, bestI + 6);
  for (let i = lo; i <= hi; i++) {
    const dx = x - roadX[i];
    const dz = z - roadZ[i];
    const d2 = dx * dx + dz * dz;
    if (d2 < best) {
      best = d2;
      bestI = i;
    }
  }
  return { index: bestI, dist: Math.sqrt(best) };
}

for (let iz = 0; iz < GRID_SIZE; iz++) {
  const z = -HALF_WORLD + iz * GRID_STEP;
  for (let ix = 0; ix < GRID_SIZE; ix++) {
    const x = -HALF_WORLD + ix * GRID_STEP;
    const base = baseHeight(x, z);
    const near = nearestRoadSample(x, z);
    const weight = 1 - smoothstep(ROAD_HALF_WIDTH, ROAD_BLEND, near.dist);
    heights[iz * GRID_SIZE + ix] = lerp(base, roadY[near.index], weight);
  }
}

/* -------------------------------------------------------------------------- */
/* Exact elevation sampling                                                   */
/* -------------------------------------------------------------------------- */

export function heightAt(x: number, z: number): number {
  const fx = clamp((x + HALF_WORLD) / GRID_STEP, 0, GRID_SIZE - 1.000001);
  const fz = clamp((z + HALF_WORLD) / GRID_STEP, 0, GRID_SIZE - 1.000001);
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;

  const i00 = iz * GRID_SIZE + ix;
  const h00 = heights[i00];
  const h10 = heights[i00 + 1];
  const h01 = heights[i00 + GRID_SIZE];
  const h11 = heights[i00 + GRID_SIZE + 1];

  return lerp(lerp(h00, h10, tx), lerp(h01, h11, tx), tz);
}

export function normalAt(x: number, z: number, eps = 2.5): Vec3 {
  const hL = heightAt(x - eps, z);
  const hR = heightAt(x + eps, z);
  const hD = heightAt(x, z - eps);
  const hU = heightAt(x, z + eps);
  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / len, y: ny / len, z: nz / len };
}

export function surfacePoint(x: number, z: number, lift = 0): Vec3 {
  return { x, y: heightAt(x, z) + lift, z };
}

/* -------------------------------------------------------------------------- */
/* Final road samples + arc-length table                                      */
/* -------------------------------------------------------------------------- */

const finalRoadX = new Float32Array(roadCount);
const finalRoadY = new Float32Array(roadCount);
const finalRoadZ = new Float32Array(roadCount);

for (let i = 0; i < roadCount; i++) {
  finalRoadX[i] = roadX[i];
  finalRoadZ[i] = roadZ[i];
  finalRoadY[i] = heightAt(roadX[i], roadZ[i]);
}

roadCum[0] = 0;
for (let i = 1; i < roadCount; i++) {
  const dx = finalRoadX[i] - finalRoadX[i - 1];
  const dy = finalRoadY[i] - finalRoadY[i - 1];
  const dz = finalRoadZ[i] - finalRoadZ[i - 1];
  roadCum[i] = roadCum[i - 1] + Math.hypot(dx, dy, dz);
}

export const ROAD_LENGTH = roadCum[roadCount - 1];

function roadIndexAt(s: number): { i: number; t: number } {
  const clamped = clamp(s, 0, ROAD_LENGTH);
  let lo = 0;
  let hi = roadCount - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (roadCum[mid] <= clamped) lo = mid;
    else hi = mid;
  }
  const span = roadCum[hi] - roadCum[lo] || 1;
  return { i: lo, t: (clamped - roadCum[lo]) / span };
}

function roadPositionAt(s: number): Vec3 {
  const { i, t } = roadIndexAt(s);
  const j = Math.min(i + 1, roadCount - 1);
  return {
    x: lerp(finalRoadX[i], finalRoadX[j], t),
    y: lerp(finalRoadY[i], finalRoadY[j], t),
    z: lerp(finalRoadZ[i], finalRoadZ[j], t),
  };
}

export function sampleRoad(s: number): RoadSample {
  const clamped = clamp(s, 0, ROAD_LENGTH);
  const p = roadPositionAt(clamped);
  const before = roadPositionAt(Math.max(0, clamped - 1.5));
  const after = roadPositionAt(Math.min(ROAD_LENGTH, clamped + 1.5));
  let tx = after.x - before.x;
  let ty = after.y - before.y;
  let tz = after.z - before.z;
  const len = Math.hypot(tx, ty, tz) || 1;
  tx /= len;
  ty /= len;
  tz /= len;
  const hLen = Math.hypot(tx, tz) || 1;
  const rtx = tx / hLen;
  const rtz = tz / hLen;

  return {
    x: p.x,
    y: p.y,
    z: p.z,
    tx,
    ty,
    tz,
    heading: Math.atan2(rtx, rtz),
    rightX: rtz,
    rightZ: -rtx,
    s: clamped,
  };
}

export function roadDistanceTo(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < roadCount; i += 2) {
    const dx = x - finalRoadX[i];
    const dz = z - finalRoadZ[i];
    const d2 = dx * dx + dz * dz;
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}

/* -------------------------------------------------------------------------- */
/* Geometry builders                                                          */
/* -------------------------------------------------------------------------- */

function terrainColor(x: number, z: number, h: number, normalY: number): THREE.Color {
  const slope = 1 - normalY;
  const variation = (fbm(x * 0.018 + 3.7, z * 0.018 - 1.9, 2) - 0.5) * 0.1;

  const valley = new THREE.Color('#162f3d');
  const lowRock = new THREE.Color('#3a5066');
  const highRock = new THREE.Color('#96a4b6');
  const snow = new THREE.Color('#f5faff');
  const snowShade = new THREE.Color('#c8dcf4');

  const rockMix = smoothstep(110, 330, h);
  const color = valley.clone().lerp(lowRock, rockMix);
  color.lerp(highRock, smoothstep(300, 560, h));

  const snowLine = 438 + (fbm(x * 0.004 + 9.1, z * 0.004 - 2.3, 3) - 0.5) * 80;
  let snowAmount = smoothstep(snowLine - 35, snowLine + 55, h);
  snowAmount *= 1 - smoothstep(0.32, 0.72, slope);
  snowAmount *= 0.86 + 0.14 * fbm(x * 0.02, z * 0.02, 2);
  if (snowAmount > 0.001) {
    const snowTone = snowShade.clone().lerp(snow, clamp(0.45 + normalY * 0.55, 0, 1));
    color.lerp(snowTone, clamp(snowAmount, 0, 1));
  }

  color.offsetHSL(0, 0, variation * 0.35);
  return color;
}

export function createTerrainGeometry(): THREE.BufferGeometry {
  const positions = new Float32Array(GRID_SIZE * GRID_SIZE * 3);
  const colors = new Float32Array(GRID_SIZE * GRID_SIZE * 3);
  const normals = new Float32Array(GRID_SIZE * GRID_SIZE * 3);
  const uvs = new Float32Array(GRID_SIZE * GRID_SIZE * 2);
  const indices = new Uint32Array(GRID_SEGMENTS * GRID_SEGMENTS * 6);

  let p = 0;
  let c = 0;
  let n = 0;
  let u = 0;

  for (let iz = 0; iz < GRID_SIZE; iz++) {
    const z = -HALF_WORLD + iz * GRID_STEP;
    for (let ix = 0; ix < GRID_SIZE; ix++) {
      const x = -HALF_WORLD + ix * GRID_STEP;
      const h = heights[iz * GRID_SIZE + ix];
      const hL = heights[iz * GRID_SIZE + Math.max(0, ix - 1)];
      const hR = heights[iz * GRID_SIZE + Math.min(GRID_SIZE - 1, ix + 1)];
      const hD = heights[Math.max(0, iz - 1) * GRID_SIZE + ix];
      const hU = heights[Math.min(GRID_SIZE - 1, iz + 1) * GRID_SIZE + ix];
      let nx = hL - hR;
      let ny = 2 * GRID_STEP;
      let nz = hD - hU;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      positions[p++] = x;
      positions[p++] = h;
      positions[p++] = z;

      const color = terrainColor(x, z, h, ny);
      colors[c++] = color.r;
      colors[c++] = color.g;
      colors[c++] = color.b;

      normals[n++] = nx;
      normals[n++] = ny;
      normals[n++] = nz;

      uvs[u++] = ix / GRID_SEGMENTS;
      uvs[u++] = iz / GRID_SEGMENTS;
    }
  }

  let idx = 0;
  for (let iz = 0; iz < GRID_SEGMENTS; iz++) {
    for (let ix = 0; ix < GRID_SEGMENTS; ix++) {
      const a = iz * GRID_SIZE + ix;
      const b = a + 1;
      const d = a + GRID_SIZE;
      const e = d + 1;
      // Winding chosen so the face normal points up (+Y).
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
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

export function createContourGeometry(): THREE.BufferGeometry {
  const segments = 128;
  const size = segments + 1;
  const positions = new Float32Array(size * size * 3);
  const indices = new Uint32Array(segments * segments * 6);
  let p = 0;
  for (let iz = 0; iz < size; iz++) {
    const z = -HALF_WORLD + (iz / segments) * WORLD_SIZE;
    for (let ix = 0; ix < size; ix++) {
      const x = -HALF_WORLD + (ix / segments) * WORLD_SIZE;
      positions[p++] = x;
      positions[p++] = heightAt(x, z) + 0.35;
      positions[p++] = z;
    }
  }
  let idx = 0;
  for (let iz = 0; iz < segments; iz++) {
    for (let ix = 0; ix < segments; ix++) {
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
  geometry.computeVertexNormals();
  return geometry;
}

function buildRibbon(
  offset: number,
  width: number,
  lift: number,
  startS = 0,
  endS = ROAD_LENGTH,
  step = 4,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const count = Math.max(2, Math.ceil((endS - startS) / step) + 1);

  for (let k = 0; k < count; k++) {
    const s = lerp(startS, endS, k / (count - 1));
    const sample = sampleRoad(s);
    const cx = sample.x + sample.rightX * offset;
    const cz = sample.z + sample.rightZ * offset;
    const y = heightAt(cx, cz) + lift;
    const half = width / 2;
    positions.push(cx - sample.rightX * half, y, cz - sample.rightZ * half);
    positions.push(cx + sample.rightX * half, y, cz + sample.rightZ * half);
    uvs.push(0, k / (count - 1), 1, k / (count - 1));
    if (k < count - 1) {
      const a = k * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createRoadGeometry(): THREE.BufferGeometry {
  return buildRibbon(0, ROAD_MESH_WIDTH, 0.32, 0, ROAD_LENGTH, 3);
}

export function createRoadEdgeGeometry(): THREE.BufferGeometry {
  const edgeOffset = ROAD_MESH_WIDTH / 2 - 0.55;
  const left = buildRibbon(-edgeOffset, 0.28, 0.46, 0, ROAD_LENGTH, 3);
  const right = buildRibbon(edgeOffset, 0.28, 0.46, 0, ROAD_LENGTH, 3);

  const positions = [
    ...(left.getAttribute('position').array as Float32Array),
    ...(right.getAttribute('position').array as Float32Array),
  ];
  const indices: number[] = [];
  const leftIndex = left.getIndex();
  const rightIndex = right.getIndex();
  const leftVertexCount = left.getAttribute('position').count;
  if (leftIndex) for (let i = 0; i < leftIndex.count; i++) indices.push(leftIndex.getX(i));
  if (rightIndex) {
    for (let i = 0; i < rightIndex.count; i++) indices.push(rightIndex.getX(i) + leftVertexCount);
  }
  left.dispose();
  right.dispose();

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createRoadDashGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const dashLength = 6.5;
  const gapLength = 8.5;
  const period = dashLength + gapLength;
  const halfWidth = 0.16;
  let vertexBase = 0;

  for (let s = 4; s + dashLength < ROAD_LENGTH - 4; s += period) {
    const a = sampleRoad(s);
    const b = sampleRoad(s + dashLength);
    const ax = a.x;
    const az = a.z;
    const bx = b.x;
    const bz = b.z;
    const ay = heightAt(ax, az) + 0.5;
    const by = heightAt(bx, bz) + 0.5;

    positions.push(
      ax - a.rightX * halfWidth, ay, az - a.rightZ * halfWidth,
      ax + a.rightX * halfWidth, ay, az + a.rightZ * halfWidth,
      bx - b.rightX * halfWidth, by, bz - b.rightZ * halfWidth,
      bx + b.rightX * halfWidth, by, bz + b.rightZ * halfWidth,
    );
    indices.push(vertexBase, vertexBase + 2, vertexBase + 1, vertexBase + 1, vertexBase + 2, vertexBase + 3);
    vertexBase += 4;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createRoadCenterline(): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= 240; i++) {
    const sample = sampleRoad((i / 240) * ROAD_LENGTH);
    points.push(new THREE.Vector3(sample.x, sample.y + 0.6, sample.z));
  }
  return points;
}

export const TERRAIN_META = {
  worldSize: WORLD_SIZE,
  halfWorld: HALF_WORLD,
  gridSegments: GRID_SEGMENTS,
  roadLength: ROAD_LENGTH,
  roadSamples: roadCount,
  minHeight: Math.min(...Array.from(heights)),
  maxHeight: Math.max(...Array.from(heights)),
};
