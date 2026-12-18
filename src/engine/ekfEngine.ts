/**
 * ASTRAVA EKF sensor-fusion engine.
 *
 * State vector (7):
 *   [ px, pz, vx, vz, yaw, gyroBias, accelBias ]
 *
 * The filter fuses noisy body-frame IMU measurements with:
 *   - raw GPS position fixes (gated by a Mahalanobis chi-square guard)
 *   - a non-holonomic constraint (zero lateral body velocity)
 *   - a zero-velocity update (ZUPT) when the vehicle is stationary
 *
 * A separate RawDeadReckoning integrator uses the same IMU stream without
 * bias estimation or updates. It is the "standard GPS / raw IMU" baseline.
 */

export const EKF_STATE_SIZE = 7;
export const MAHALANOBIS_THRESHOLD = 18;

export const IDX = {
  PX: 0,
  PZ: 1,
  VX: 2,
  VZ: 3,
  YAW: 4,
  BG: 5,
  BA: 6,
} as const;

export interface GpsUpdateResult {
  accepted: boolean;
  sigma: number;
  innovation: number;
  innovationX: number;
  innovationZ: number;
}

export interface EkfConfig {
  gpsNoise?: number;
  zuptNoise?: number;
  nhcNoise?: number;
  gate?: number;
}

type Matrix = number[][];

function zeros(rows: number, cols: number): Matrix {
  return Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
}

function identity(n: number): Matrix {
  const m = zeros(n, n);
  for (let i = 0; i < n; i++) m[i][i] = 1;
  return m;
}

function matMul(a: Matrix, b: Matrix): Matrix {
  const rows = a.length;
  const inner = b.length;
  const cols = b[0].length;
  const out = zeros(rows, cols);
  for (let i = 0; i < rows; i++) {
    const ai = a[i];
    const oi = out[i];
    for (let k = 0; k < inner; k++) {
      const aik = ai[k];
      if (aik === 0) continue;
      const bk = b[k];
      for (let j = 0; j < cols; j++) {
        oi[j] += aik * bk[j];
      }
    }
  }
  return out;
}

function transpose(a: Matrix): Matrix {
  const rows = a.length;
  const cols = a[0].length;
  const out = zeros(cols, rows);
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) out[j][i] = a[i][j];
  }
  return out;
}

function matVec(a: Matrix, v: number[]): number[] {
  const out = new Array<number>(a.length).fill(0);
  for (let i = 0; i < a.length; i++) {
    let sum = 0;
    const row = a[i];
    for (let j = 0; j < v.length; j++) sum += row[j] * v[j];
    out[i] = sum;
  }
  return out;
}

function addMat(a: Matrix, b: Matrix): Matrix {
  return a.map((row, i) => row.map((value, j) => value + b[i][j]));
}

function subMat(a: Matrix, b: Matrix): Matrix {
  return a.map((row, i) => row.map((value, j) => value - b[i][j]));
}

function symmetrize(m: Matrix): Matrix {
  const n = m.length;
  const out = zeros(n, n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) out[i][j] = 0.5 * (m[i][j] + m[j][i]);
  }
  return out;
}

function invertSmall(m: Matrix): Matrix {
  const n = m.length;
  if (n === 1) return [[1 / (m[0][0] || 1e-12)]];
  if (n === 2) {
    const det = m[0][0] * m[1][1] - m[0][1] * m[1][0];
    const invDet = 1 / (Math.abs(det) < 1e-12 ? 1e-12 : det);
    return [
      [m[1][1] * invDet, -m[0][1] * invDet],
      [-m[1][0] * invDet, m[0][0] * invDet],
    ];
  }

  const aug = m.map((row, i) => [...row, ...identity(n)[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(aug[row][col]) > Math.abs(aug[pivot][col])) pivot = row;
    }
    if (pivot !== col) {
      const tmp = aug[col];
      aug[col] = aug[pivot];
      aug[pivot] = tmp;
    }
    const div = Math.abs(aug[col][col]) < 1e-12 ? 1e-12 : aug[col][col];
    for (let j = 0; j < 2 * n; j++) aug[col][j] /= div;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = aug[row][col];
      if (factor === 0) continue;
      for (let j = 0; j < 2 * n; j++) aug[row][j] -= factor * aug[col][j];
    }
  }
  return aug.map((row) => row.slice(n));
}

export function gaussianRandom(): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function angleDifference(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class ExtendedKalmanFilter {
  x: number[] = new Array(EKF_STATE_SIZE).fill(0);
  P: Matrix = identity(EKF_STATE_SIZE);

  private readonly gpsNoise: number;
  private readonly zuptNoise: number;
  private readonly nhcNoise: number;
  private readonly gate: number;

  constructor(config: EkfConfig = {}) {
    this.gpsNoise = config.gpsNoise ?? 3.8;
    this.zuptNoise = config.zuptNoise ?? 0.08;
    this.nhcNoise = config.nhcNoise ?? 0.16;
    this.gate = config.gate ?? MAHALANOBIS_THRESHOLD;
  }

  init(px: number, pz: number, vx: number, vz: number, yaw: number): void {
    this.x = [px, pz, vx, vz, yaw, 0, 0];
    this.P = zeros(EKF_STATE_SIZE, EKF_STATE_SIZE);
    this.P[IDX.PX][IDX.PX] = 9;
    this.P[IDX.PZ][IDX.PZ] = 9;
    this.P[IDX.VX][IDX.VX] = 4;
    this.P[IDX.VZ][IDX.VZ] = 4;
    this.P[IDX.YAW][IDX.YAW] = 0.02;
    this.P[IDX.BG][IDX.BG] = 0.0004;
    this.P[IDX.BA][IDX.BA] = 0.04;
  }

  get px(): number {
    return this.x[IDX.PX];
  }
  get pz(): number {
    return this.x[IDX.PZ];
  }
  get vx(): number {
    return this.x[IDX.VX];
  }
  get vz(): number {
    return this.x[IDX.VZ];
  }
  get yaw(): number {
    return this.x[IDX.YAW];
  }
  get gyroBias(): number {
    return this.x[IDX.BG];
  }
  get accelBias(): number {
    return this.x[IDX.BA];
  }
  get speed(): number {
    return Math.hypot(this.x[IDX.VX], this.x[IDX.VZ]);
  }

  /**
   * Propagate one step with a coordinated-turn vehicle model. Forward is
   * (sin(yaw), cos(yaw)); the velocity vector rotates with the heading so a
   * turn never leaks speed or bias into the lateral axis.
   */
  private propagate(state: number[], accelMeas: number, gyroMeas: number, dt: number): number[] {
    const px = state[IDX.PX];
    const pz = state[IDX.PZ];
    const vx = state[IDX.VX];
    const vz = state[IDX.VZ];
    const yaw = state[IDX.YAW];
    const omega = gyroMeas - state[IDX.BG];
    const accel = accelMeas - state[IDX.BA];

    const s0 = Math.sin(yaw);
    const c0 = Math.cos(yaw);
    const vForward = vx * s0 + vz * c0;
    const vLateral = vx * c0 - vz * s0;

    const yawNew = yaw + omega * dt;
    const vForwardNew = vForward + accel * dt;
    const s1 = Math.sin(yawNew);
    const c1 = Math.cos(yawNew);
    const vxNew = vForwardNew * s1 + vLateral * c1;
    const vzNew = vForwardNew * c1 - vLateral * s1;

    return [
      px + 0.5 * (vx + vxNew) * dt,
      pz + 0.5 * (vz + vzNew) * dt,
      vxNew,
      vzNew,
      yawNew,
      state[IDX.BG],
      state[IDX.BA],
    ];
  }

  predict(accelMeas: number, gyroMeas: number, dt: number): void {
    if (dt <= 0) return;
    const n = EKF_STATE_SIZE;
    const x = this.x;
    const next = this.propagate(x, accelMeas, gyroMeas, dt);

    // Numerical Jacobian of the transition (central difference).
    const eps = [0.05, 0.05, 0.005, 0.005, 1e-4, 1e-5, 1e-5];
    const F = zeros(n, n);
    for (let j = 0; j < n; j++) {
      const plus = next.slice();
      const minus = next.slice();
      plus[j] += eps[j];
      minus[j] -= eps[j];
      const fp = this.propagate(plus, accelMeas, gyroMeas, dt);
      const fm = this.propagate(minus, accelMeas, gyroMeas, dt);
      for (let i = 0; i < n; i++) F[i][j] = (fp[i] - fm[i]) / (2 * eps[j]);
    }

    this.x = next;

    // Process noise: continuous white-noise spectral densities integrated over dt.
    const Q = zeros(n, n);
    const qPos = 0.07;
    const qVel = 0.3;
    const qYaw = 0.006;
    const qBg = 0.00035;
    const qBa = 0.006;
    Q[IDX.PX][IDX.PX] = qPos * qPos * dt;
    Q[IDX.PZ][IDX.PZ] = qPos * qPos * dt;
    Q[IDX.VX][IDX.VX] = qVel * qVel * dt;
    Q[IDX.VZ][IDX.VZ] = qVel * qVel * dt;
    Q[IDX.YAW][IDX.YAW] = qYaw * qYaw * dt;
    Q[IDX.BG][IDX.BG] = qBg * qBg * dt;
    Q[IDX.BA][IDX.BA] = qBa * qBa * dt;

    this.P = symmetrize(addMat(matMul(matMul(F, this.P), transpose(F)), Q));
  }

  private update(
    z: number[],
    H: Matrix,
    R: Matrix,
    gate?: number,
    hx?: number[],
  ): GpsUpdateResult {
    const n = EKF_STATE_SIZE;
    const m = z.length;
    const x = this.x;
    const P = this.P;

    // Linear measurements use H*x. Nonlinear measurements pass h(x) directly.
    const Hx = hx ?? matVec(H, x);
    const y = z.map((value, i) => value - Hx[i]);
    const Ht = transpose(H);
    const PHt = matMul(P, Ht);
    const S = addMat(matMul(H, PHt), R);
    const SInv = invertSmall(S);

    const SinvY = matVec(SInv, y);
    let d2 = 0;
    for (let i = 0; i < m; i++) d2 += y[i] * SinvY[i];
    const sigma = Math.sqrt(Math.max(0, d2));

    if (gate !== undefined && sigma > gate) {
      return {
        accepted: false,
        sigma,
        innovation: Math.hypot(...y),
        innovationX: y[0] ?? 0,
        innovationZ: y[1] ?? 0,
      };
    }

    const K = matMul(PHt, SInv); // n x m
    for (let i = 0; i < n; i++) {
      let delta = 0;
      for (let j = 0; j < m; j++) delta += K[i][j] * y[j];
      x[i] += delta;
    }

    // Joseph-form covariance update for numerical stability.
    const I = identity(n);
    const KH = matMul(K, H);
    const IKH = subMat(I, KH);
    const first = matMul(matMul(IKH, P), transpose(IKH));
    const second = matMul(matMul(K, R), transpose(K));
    this.P = symmetrize(addMat(first, second));

    return {
      accepted: true,
      sigma,
      innovation: Math.hypot(...y),
      innovationX: y[0] ?? 0,
      innovationZ: y[1] ?? 0,
    };
  }

  updateGPS(gpsX: number, gpsZ: number): GpsUpdateResult {
    const H = zeros(2, EKF_STATE_SIZE);
    H[0][IDX.PX] = 1;
    H[1][IDX.PZ] = 1;
    const R = [
      [this.gpsNoise * this.gpsNoise, 0],
      [0, this.gpsNoise * this.gpsNoise],
    ];
    return this.update([gpsX, gpsZ], H, R, this.gate);
  }

  updateZUPT(): void {
    const H = zeros(2, EKF_STATE_SIZE);
    H[0][IDX.VX] = 1;
    H[1][IDX.VZ] = 1;
    const r = this.zuptNoise * this.zuptNoise;
    this.update([0, 0], H, [[r, 0], [0, r]]);
  }

  updateNonHolonomic(): void {
    const yaw = this.x[IDX.YAW];
    // Right-hand lateral axis for forward = (sin(yaw), cos(yaw)) is
    // (cos(yaw), -sin(yaw)). Constrain velocity along that axis to zero.
    // h(x) = vx*cos(yaw) - vz*sin(yaw), including the yaw derivative so the
    // filter can use the constraint to correct heading.
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const lateral = this.x[IDX.VX] * c - this.x[IDX.VZ] * s;
    const H = zeros(1, EKF_STATE_SIZE);
    H[0][IDX.VX] = c;
    H[0][IDX.VZ] = -s;
    H[0][IDX.YAW] = -(this.x[IDX.VX] * s + this.x[IDX.VZ] * c);
    const r = this.nhcNoise * this.nhcNoise;
    this.update([0], H, [[r]], undefined, [lateral]);
  }
}

/**
 * Pure inertial dead-reckoning baseline. It integrates the same noisy IMU
 * stream with no bias estimation, no GPS, no ZUPT and no non-holonomic update.
 */
export class RawDeadReckoning {
  px = 0;
  pz = 0;
  vx = 0;
  vz = 0;
  yaw = 0;

  init(px: number, pz: number, vx: number, vz: number, yaw: number): void {
    this.px = px;
    this.pz = pz;
    this.vx = vx;
    this.vz = vz;
    this.yaw = yaw;
  }

  predict(accelMeas: number, gyroMeas: number, dt: number): void {
    if (dt <= 0) return;
    this.yaw += gyroMeas * dt;
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    this.vx += accelMeas * s * dt;
    this.vz += accelMeas * c * dt;
    this.px += this.vx * dt;
    this.pz += this.vz * dt;
  }
}
