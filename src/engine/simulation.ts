import {
  ExtendedKalmanFilter,
  RawDeadReckoning,
  angleDifference,
  gaussianRandom,
  MAHALANOBIS_THRESHOLD,
} from './ekfEngine';
import {
  PacketSimulator,
  type PacketRecord,
  type PacketStats,
  type PacketVehicle,
} from './packetSim';
import {
  HALF_WORLD,
  ROAD_LENGTH,
  clamp,
  heightAt,
  lerp,
  roadDistanceTo,
  sampleRoad,
  type Vec3,
} from './terrain';

export type VehicleRole = 'scout' | 'cargo' | 'recovery';
export type GpsStatus = 'LOCK' | 'JAMMED' | 'SPOOFED';
export type CameraMode = 'orbit' | 'chase' | 'top';
export type LiveImuMode = 'simulation' | 'live';
export type ThreatSeverity = 'info' | 'warn' | 'critical' | 'success';

export interface TrailPoint {
  x: number;
  y: number;
  z: number;
}

export interface Jammer {
  id: string;
  x: number;
  z: number;
  y: number;
  radius: number;
  createdAt: number;
}

export interface ThreatEvent {
  id: string;
  time: number;
  severity: ThreatSeverity;
  title: string;
  detail: string;
}

export interface ChartPoint {
  t: number;
  rawDrift: number;
  ekfError: number;
  gpsError: number;
}

export interface LiveImuData {
  alpha: number;
  beta: number;
  gamma: number;
  accelX: number;
  accelY: number;
  accelZ: number;
  interval: number;
  lastUpdate: number;
  active: boolean;
}

export interface VehicleRuntime {
  id: string;
  nodeId: number;
  callsign: string;
  role: VehicleRole;
  index: number;
  baseSpeed: number;
  s: number;
  speed: number;
  prevSpeed: number;
  heading: number;
  prevHeading: number;
  truth: Vec3;
  ekfPos: Vec3;
  rawDrPos: Vec3;
  gpsPos: Vec3;
  lastLockGps: { x: number; z: number };
  gpsStatus: GpsStatus;
  jammedBy: string | null;
  insideJammer: boolean;
  spoof: {
    x: number;
    z: number;
    until: number;
    startedAt: number;
    logged: boolean;
    sigma: number;
  } | null;
  sigma: number;
  sigmaValid: boolean;
  ekfError: number;
  rawDrift: number;
  gpsError: number;
  zuptActive: boolean;
  nhcActive: boolean;
  ekf: ExtendedKalmanFilter;
  rawDr: RawDeadReckoning;
  gyroBias: number;
  accelBias: number;
  imuAccel: number;
  imuGyro: number;
  liveOffset: number;
  trailEkf: TrailPoint[];
  trailGps: TrailPoint[];
  chart: ChartPoint[];
  lastTrailEkfTime: number;
  lastTrailGpsTime: number;
  lastChartTime: number;
  gapArc: number;
  gapEuclid: number;
  brokenLink: boolean;
  recommendedSpeed: number;
  wasBroken: boolean;
  wasJammed: boolean;
  wasSpoofed: boolean;
}

export interface VehicleSnapshot {
  id: string;
  nodeId: number;
  callsign: string;
  role: VehicleRole;
  index: number;
  speed: number;
  headingDeg: number;
  altitude: number;
  s: number;
  gapArc: number;
  gapEuclid: number;
  gpsStatus: GpsStatus;
  statusLabel: string;
  sigma: number;
  sigmaValid: boolean;
  ekfError: number;
  rawDrift: number;
  gpsError: number;
  ekfPos: Vec3;
  truthPos: Vec3;
  gpsPos: Vec3;
  rawDrPos: Vec3;
  jammedBy: string | null;
  spoofActive: boolean;
  brokenLink: boolean;
  recommendedSpeed: number;
  zuptActive: boolean;
  nhcActive: boolean;
  insideJammer: boolean;
}

export interface Alert {
  id: string;
  type: 'spoof' | 'gap' | 'jam';
  title: string;
  detail: string;
  severity: 'critical' | 'warn';
}

export interface SimSnapshot {
  missionTime: number;
  playing: boolean;
  timeScale: number;
  cameraMode: CameraMode;
  splitMode: boolean;
  jammerMode: boolean;
  contour: boolean;
  selectedVehicleId: string;
  selectedJammerId: string | null;
  vehicles: VehicleSnapshot[];
  selectedVehicle: VehicleSnapshot;
  jammers: Jammer[];
  selectedJammer: Jammer | null;
  threats: ThreatEvent[];
  chart: ChartPoint[];
  packets: PacketRecord[];
  packetStats: PacketStats;
  packetLossPct: number;
  radioRange: number;
  gapThreshold: number;
  alerts: Alert[];
  liveImuMode: LiveImuMode;
  liveImuStatus: string;
  liveImuData: LiveImuData;
  routeProgress: number;
  lap: number;
  gapTestActive: boolean;
}

interface VehicleDef {
  id: string;
  nodeId: number;
  callsign: string;
  role: VehicleRole;
  baseSpeed: number;
  gyroBias: number;
  accelBias: number;
  gap: number;
}

const VEHICLE_DEFS: VehicleDef[] = [
  { id: 'scout-01', nodeId: 1, callsign: 'SCOUT-01', role: 'scout', baseSpeed: 15.6, gyroBias: 0.0034, accelBias: 0.058, gap: 0 },
  { id: 'cargo-02', nodeId: 2, callsign: 'CARGO-02', role: 'cargo', baseSpeed: 13.5, gyroBias: -0.0029, accelBias: 0.046, gap: 96 },
  { id: 'cargo-03', nodeId: 3, callsign: 'CARGO-03', role: 'cargo', baseSpeed: 13.1, gyroBias: 0.0031, accelBias: -0.052, gap: 198 },
  { id: 'cargo-04', nodeId: 4, callsign: 'CARGO-04', role: 'cargo', baseSpeed: 12.7, gyroBias: -0.0036, accelBias: 0.061, gap: 304 },
  { id: 'recovery-05', nodeId: 5, callsign: 'RECOVERY-05', role: 'recovery', baseSpeed: 12.1, gyroBias: 0.0026, accelBias: -0.048, gap: 414 },
];

const START_FRACTION = 0.3;
const MAX_EKF_TRAIL = 220;
const MAX_GPS_TRAIL = 160;
const MAX_CHART_POINTS = 180;
const SPOOF_DURATION = 12;

function statusLabel(status: GpsStatus): string {
  if (status === 'JAMMED') return 'JAMMED — EKF ACTIVE';
  if (status === 'SPOOFED') return 'SPOOFED — EKF ACTIVE';
  return 'GPS LOCK';
}

function emptyLiveImu(): LiveImuData {
  return {
    alpha: 0,
    beta: 0,
    gamma: 0,
    accelX: 0,
    accelY: 0,
    accelZ: 0,
    interval: 16,
    lastUpdate: 0,
    active: false,
  };
}

export class AstravaSimulation {
  vehicles: VehicleRuntime[] = [];
  jammers: Jammer[] = [];
  threats: ThreatEvent[] = [];

  missionTime = 0;
  lap = 0;
  playing = true;
  timeScale = 1;
  cameraMode: CameraMode = 'orbit';
  splitMode = false;
  jammerMode = false;
  contour = false;
  selectedVehicleId = 'scout-01';
  selectedJammerId: string | null = null;
  packetLossPct = 8;
  radioRange = 1800;
  gapThreshold = 350;
  liveImuMode: LiveImuMode = 'simulation';
  liveImuStatus = 'SIMULATION';
  liveImuData: LiveImuData = emptyLiveImu();

  readonly packetSim = new PacketSimulator();

  private listeners = new Set<(snapshot: SimSnapshot) => void>();
  private jammerCounter = 0;
  private threatCounter = 0;
  private gapTestUntil = 0;
  private liveImuTimer: number | null = null;

  constructor() {
    this.reset();
  }

  /* ---------------------------------------------------------------------- */
  /* Subscription                                                           */
  /* ---------------------------------------------------------------------- */

  subscribe(listener: (snapshot: SimSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(): void {
    if (this.listeners.size === 0) return;
    const snapshot = this.getSnapshot();
    for (const listener of this.listeners) listener(snapshot);
  }

  /* ---------------------------------------------------------------------- */
  /* Lifecycle                                                              */
  /* ---------------------------------------------------------------------- */

  reset(): void {
    this.disableLiveImu(false);
    this.missionTime = 0;
    this.lap = 0;
    this.playing = true;
    this.timeScale = 1;
    this.cameraMode = 'orbit';
    this.splitMode = false;
    this.jammerMode = false;
    this.contour = false;
    this.selectedVehicleId = 'scout-01';
    this.selectedJammerId = null;
    this.packetLossPct = 8;
    this.radioRange = 1800;
    this.gapThreshold = 350;
    this.jammers = [];
    this.threats = [];
    this.jammerCounter = 0;
    this.threatCounter = 0;
    this.gapTestUntil = 0;
    this.packetSim.reset();
    this.packetSim.lossPct = this.packetLossPct;
    this.packetSim.radioRange = this.radioRange;
    this.initVehicles();
    this.addThreat(
      'info',
      'MISSION START',
      'Convoy ASTRAVA-5 is moving through the pass. Offline tactical mesh is active.',
    );
    this.emit();
  }

  dispose(): void {
    this.disableLiveImu(false);
    this.listeners.clear();
  }

  private initVehicles(): void {
    const startS = Math.max(ROAD_LENGTH * START_FRACTION, 560);
    this.vehicles = VEHICLE_DEFS.map((def, index) => {
      const runtime: VehicleRuntime = {
        id: def.id,
        nodeId: def.nodeId,
        callsign: def.callsign,
        role: def.role,
        index,
        baseSpeed: def.baseSpeed,
        s: startS - def.gap,
        speed: def.baseSpeed,
        prevSpeed: def.baseSpeed,
        heading: 0,
        prevHeading: 0,
        truth: { x: 0, y: 0, z: 0 },
        ekfPos: { x: 0, y: 0, z: 0 },
        rawDrPos: { x: 0, y: 0, z: 0 },
        gpsPos: { x: 0, y: 0, z: 0 },
        lastLockGps: { x: 0, z: 0 },
        gpsStatus: 'LOCK',
        jammedBy: null,
        insideJammer: false,
        spoof: null,
        sigma: 0,
        sigmaValid: false,
        ekfError: 0,
        rawDrift: 0,
        gpsError: 0,
        zuptActive: false,
        nhcActive: true,
        ekf: new ExtendedKalmanFilter(),
        rawDr: new RawDeadReckoning(),
        gyroBias: def.gyroBias,
        accelBias: def.accelBias,
        imuAccel: 0,
        imuGyro: 0,
        liveOffset: 0,
        trailEkf: [],
        trailGps: [],
        chart: [],
        lastTrailEkfTime: 0,
        lastTrailGpsTime: 0,
        lastChartTime: 0,
        gapArc: def.gap,
        gapEuclid: def.gap,
        brokenLink: false,
        recommendedSpeed: def.baseSpeed,
        wasBroken: false,
        wasJammed: false,
        wasSpoofed: false,
      };
      this.resetVehicleKinematics(runtime, startS - def.gap);
      return runtime;
    });
  }

  private resetVehicleKinematics(v: VehicleRuntime, s: number): void {
    const sample = sampleRoad(s);
    const y = heightAt(sample.x, sample.z);
    const truth: Vec3 = { x: sample.x, y, z: sample.z };
    const heading = sample.heading;
    const vx = v.baseSpeed * Math.sin(heading);
    const vz = v.baseSpeed * Math.cos(heading);

    v.s = s;
    v.speed = v.baseSpeed;
    v.prevSpeed = v.baseSpeed;
    v.heading = heading;
    v.prevHeading = heading;
    v.truth = truth;
    v.ekfPos = { ...truth };
    v.rawDrPos = { ...truth };
    v.gpsPos = { x: truth.x, y: truth.y + 2.2, z: truth.z };
    v.lastLockGps = { x: truth.x, z: truth.z };
    v.gpsStatus = 'LOCK';
    v.jammedBy = null;
    v.insideJammer = false;
    v.spoof = null;
    v.sigma = 0;
    v.sigmaValid = false;
    v.ekfError = 0;
    v.rawDrift = 0;
    v.gpsError = 0;
    v.zuptActive = false;
    v.nhcActive = true;
    v.liveOffset = 0;
    v.imuAccel = 0;
    v.imuGyro = 0;
    v.ekf.init(truth.x, truth.z, vx, vz, heading);
    v.rawDr.init(truth.x, truth.z, vx, vz, heading);
    v.trailEkf = [{ x: truth.x, y: truth.y + 0.55, z: truth.z }];
    v.trailGps = [{ x: truth.x, y: truth.y + 2.0, z: truth.z }];
    v.chart = [{ t: this.missionTime, rawDrift: 0, ekfError: 0, gpsError: 0 }];
    v.lastTrailEkfTime = this.missionTime;
    v.lastTrailGpsTime = this.missionTime;
    v.lastChartTime = this.missionTime;
    v.gapArc = 0;
    v.gapEuclid = 0;
    v.brokenLink = false;
    v.recommendedSpeed = v.baseSpeed;
    v.wasBroken = false;
    v.wasJammed = false;
    v.wasSpoofed = false;
  }

  private resetConvoyLap(): void {
    const startS = Math.max(ROAD_LENGTH * START_FRACTION, 560);
    this.lap++;
    for (const v of this.vehicles) {
      const def = VEHICLE_DEFS[v.index];
      this.resetVehicleKinematics(v, startS - def.gap);
    }
    this.addThreat(
      'info',
      'LAP COMPLETE',
      'Convoy reset to the south approach. Mission clock and EW history continue.',
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Simulation step                                                        */
  /* ---------------------------------------------------------------------- */

  step(dtReal: number): void {
    if (!this.playing || dtReal <= 0) return;
    const totalDt = Math.min(dtReal, 0.1) * this.timeScale;
    const steps = Math.max(1, Math.ceil(totalDt / 0.05));
    const dt = totalDt / steps;

    for (let i = 0; i < steps; i++) {
      this.missionTime += dt;
      this.updateVehicles(dt);
      this.updateSpacing();
      this.packetSim.update(dt, this.missionTime, this.getPacketVehicles());
      if (this.vehicles[0].s > ROAD_LENGTH - 28) {
        this.resetConvoyLap();
      }
    }

    if (this.liveImuMode === 'live' && this.liveImuData.active) {
      const stale = performance.now() - this.liveImuData.lastUpdate > 2500;
      this.liveImuStatus = stale ? 'NO SENSOR DATA' : 'LIVE';
    }
  }

  private updateVehicles(dt: number): void {
    const gapTestActive = this.missionTime < this.gapTestUntil;

    for (const v of this.vehicles) {
      const sample = sampleRoad(v.s);
      const ahead = sampleRoad(Math.min(ROAD_LENGTH, v.s + 26));
      const turn = Math.abs(angleDifference(ahead.heading, sample.heading));
      const horizontal = Math.hypot(sample.tx, sample.tz) || 1;
      const grade = Math.abs(sample.ty) / horizontal;

      let target = v.baseSpeed;
      target *= 1 - clamp(turn * 0.42, 0, 0.34);
      target *= 1 - clamp((grade - 0.075) * 1.35, 0, 0.24);

      if (v.index === 0) {
        target += 0.7 * Math.sin(this.missionTime * 0.17 + 0.4);
        if (gapTestActive) target += 5.5;
        if (this.liveImuMode === 'live') {
          const forwardAccel = clamp(this.liveImuData.accelY, -6, 6);
          target *= clamp(1 + forwardAccel / 18, 0.55, 1.8);
        }
      } else {
        const lead = this.vehicles[v.index - 1];
        const gap = lead.s - v.s;
        if (gapTestActive) {
          // Gap drill: followers hold station; the tail recovery throttles hard.
          if (v.index === this.vehicles.length - 1) target -= 9.5;
        } else {
          if (gap > 175) target += Math.min(4.2, (gap - 175) * 0.035);
          if (gap < 72) target -= Math.min(3.2, (72 - gap) * 0.065);
          if (gap > this.gapThreshold) target += 2.2;
        }
      }

      target = clamp(target, 1.4, 24);
      const accelLimit = target > v.speed ? 1.7 : 3.4;
      v.speed += clamp(target - v.speed, -accelLimit * dt, accelLimit * dt);
      v.speed = Math.max(1.2, v.speed);
      v.s = Math.min(ROAD_LENGTH - 4, v.s + v.speed * dt);

      // Live phone IMU: gamma tilts the lead scout left/right on the road.
      if (this.liveImuMode === 'live' && v.index === 0) {
        const targetOffset = clamp((this.liveImuData.gamma / 25) * 6, -6, 6);
        v.liveOffset = lerp(v.liveOffset, targetOffset, 1 - Math.exp(-dt * 3.2));
      } else {
        v.liveOffset = lerp(v.liveOffset, 0, 1 - Math.exp(-dt * 3.2));
      }

      const road = sampleRoad(v.s);
      const tx = road.x + road.rightX * v.liveOffset;
      const tz = road.z + road.rightZ * v.liveOffset;
      const ty = heightAt(tx, tz);
      const prevX = v.truth.x;
      const prevZ = v.truth.z;
      const moved = Math.hypot(tx - prevX, tz - prevZ);
      const heading = moved > 0.002 ? Math.atan2(tx - prevX, tz - prevZ) : road.heading;
      v.truth = { x: tx, y: ty, z: tz };

      const trueAccel = (v.speed - v.prevSpeed) / dt;
      const trueGyro = clamp(angleDifference(heading, v.prevHeading) / dt, -1.6, 1.6);
      v.prevSpeed = v.speed;
      v.prevHeading = heading;
      v.heading = heading;

      // Noisy body-frame IMU with a fixed per-vehicle bias.
      v.imuAccel = trueAccel + v.accelBias + gaussianRandom() * 0.11;
      v.imuGyro = trueGyro + v.gyroBias + gaussianRandom() * 0.0018;

      v.ekf.predict(v.imuAccel, v.imuGyro, dt);
      v.rawDr.predict(v.imuAccel, v.imuGyro, dt);

      // Jammer geometry check.
      let jammedBy: string | null = null;
      for (const jammer of this.jammers) {
        const d = Math.hypot(v.truth.x - jammer.x, v.truth.z - jammer.z);
        if (d <= jammer.radius) {
          jammedBy = jammer.id;
          break;
        }
      }
      v.jammedBy = jammedBy;
      v.insideJammer = jammedBy !== null;

      // Spoof window expiry.
      if (v.spoof && this.missionTime >= v.spoof.until) {
        v.spoof = null;
      }

      if (v.spoof) v.gpsStatus = 'SPOOFED';
      else if (jammedBy) v.gpsStatus = 'JAMMED';
      else v.gpsStatus = 'LOCK';

      // Raw satellite fix: clean, frozen, or teleported.
      let gpsX: number;
      let gpsZ: number;
      if (v.spoof) {
        gpsX = v.spoof.x;
        gpsZ = v.spoof.z;
      } else if (v.gpsStatus === 'JAMMED') {
        gpsX = v.lastLockGps.x;
        gpsZ = v.lastLockGps.z;
      } else {
        gpsX = v.truth.x + gaussianRandom() * 3.2;
        gpsZ = v.truth.z + gaussianRandom() * 3.2;
        v.lastLockGps = { x: gpsX, z: gpsZ };
      }
      v.gpsPos = { x: gpsX, y: heightAt(gpsX, gpsZ) + 2.2, z: gpsZ };

      // EKF GPS update with Mahalanobis guard.
      if (v.gpsStatus !== 'JAMMED') {
        const result = v.ekf.updateGPS(gpsX, gpsZ);
        v.sigma = result.sigma;
        v.sigmaValid = true;
        if (!result.accepted) {
          if (v.spoof) {
            v.spoof.sigma = result.sigma;
            if (!v.spoof.logged) {
              v.spoof.logged = true;
              this.addThreat(
                'critical',
                'GPS SPOOFING ATTACK',
                `${v.callsign}: Mahalanobis guard rejected the fix at ${result.sigma.toFixed(1)}σ (${(result.innovation / 1000).toFixed(2)} km divergence). Fake coordinates quarantined.`,
              );
            }
          } else {
            this.addThreat(
              'warn',
              'GPS FIX REJECTED',
              `${v.callsign}: Mahalanobis guard rejected a ${result.sigma.toFixed(1)}σ outlier.`,
            );
          }
        }
      } else {
        v.sigma = 0;
        v.sigmaValid = false;
      }

      // ZUPT + non-holonomic constraint.
      if (v.speed < 0.25) {
        v.ekf.updateZUPT();
        v.zuptActive = true;
      } else {
        v.zuptActive = false;
      }
      v.ekf.updateNonHolonomic();
      v.nhcActive = true;

      const ekfX = v.ekf.px;
      const ekfZ = v.ekf.pz;
      const rawX = v.rawDr.px;
      const rawZ = v.rawDr.pz;
      v.ekfPos = { x: ekfX, y: heightAt(ekfX, ekfZ), z: ekfZ };
      v.rawDrPos = { x: rawX, y: heightAt(rawX, rawZ), z: rawZ };

      v.rawDrift = Math.hypot(rawX - v.truth.x, rawZ - v.truth.z);
      v.ekfError = Math.hypot(ekfX - v.truth.x, ekfZ - v.truth.z);
      v.gpsError = Math.hypot(gpsX - v.truth.x, gpsZ - v.truth.z);

      // Trails.
      const lastEkf = v.trailEkf[v.trailEkf.length - 1];
      const ekfMoved = lastEkf ? Math.hypot(ekfX - lastEkf.x, ekfZ - lastEkf.z) : Infinity;
      if (this.missionTime - v.lastTrailEkfTime > 0.18 || ekfMoved > 2.4) {
        v.trailEkf.push({ x: ekfX, y: heightAt(ekfX, ekfZ) + 0.55, z: ekfZ });
        if (v.trailEkf.length > MAX_EKF_TRAIL) v.trailEkf.shift();
        v.lastTrailEkfTime = this.missionTime;
      }

      const lastGps = v.trailGps[v.trailGps.length - 1];
      const gpsMoved = lastGps ? Math.hypot(gpsX - lastGps.x, gpsZ - lastGps.z) : Infinity;
      const gpsFrozen = v.gpsStatus === 'JAMMED';
      if (gpsMoved > 4 || (!gpsFrozen && this.missionTime - v.lastTrailGpsTime > 0.35)) {
        v.trailGps.push({ x: gpsX, y: heightAt(gpsX, gpsZ) + 2.0, z: gpsZ });
        if (v.trailGps.length > MAX_GPS_TRAIL) v.trailGps.shift();
        v.lastTrailGpsTime = this.missionTime;
      }

      // Drift chart history.
      if (this.missionTime - v.lastChartTime > 0.5) {
        v.chart.push({
          t: this.missionTime,
          rawDrift: v.rawDrift,
          ekfError: v.ekfError,
          gpsError: v.gpsError,
        });
        if (v.chart.length > MAX_CHART_POINTS) v.chart.shift();
        v.lastChartTime = this.missionTime;
      }

      // Threat transitions.
      if (v.insideJammer && !v.wasJammed) {
        this.addThreat(
          'warn',
          'EW JAMMING DETECTED',
          `${v.callsign} entered RF denial dome ${v.jammedBy}. GPS denied; EKF dead-reckoning active.`,
        );
      } else if (!v.insideJammer && v.wasJammed) {
        this.addThreat(
          'success',
          'GPS LOCK RESTORED',
          `${v.callsign} cleared the jamming dome. Satellite fixes are accepted again.`,
        );
      }
      v.wasJammed = v.insideJammer;

      if (v.spoof && !v.wasSpoofed) {
        this.addThreat(
          'critical',
          'GPS SPOOFING ATTACK',
          `${v.callsign}: raw GPS teleported off-road. Mahalanobis guard evaluating the fix.`,
        );
      } else if (!v.spoof && v.wasSpoofed) {
        this.addThreat(
          'success',
          'SPOOF WINDOW CLOSED',
          `${v.callsign}: spoof source removed. ${v.insideJammer ? 'GPS remains jammed; EKF continues.' : 'GPS lock restored.'}`,
        );
      }
      v.wasSpoofed = v.spoof !== null;
    }
  }

  private updateSpacing(): void {
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (i === 0) {
        v.gapArc = 0;
        v.gapEuclid = 0;
        v.brokenLink = false;
        v.recommendedSpeed = v.speed;
        continue;
      }
      const lead = this.vehicles[i - 1];
      const gapArc = Math.max(0, lead.s - v.s);
      const gapEuclid = Math.hypot(
        lead.truth.x - v.truth.x,
        lead.truth.y - v.truth.y,
        lead.truth.z - v.truth.z,
      );
      v.gapArc = gapArc;
      v.gapEuclid = gapEuclid;
      v.brokenLink = gapArc > this.gapThreshold;
      v.recommendedSpeed = clamp(v.speed + (gapArc - 110) / 20, 0, 30);

      if (v.brokenLink && !v.wasBroken) {
        this.addThreat(
          'warn',
          'CONVOY GAP BREAK',
          `${lead.callsign} → ${v.callsign}: ${gapArc.toFixed(0)} m gap (limit ${this.gapThreshold} m). Recommended catch-up ${v.recommendedSpeed.toFixed(1)} m/s.`,
        );
      } else if (!v.brokenLink && v.wasBroken) {
        this.addThreat(
          'success',
          'CONVOY LINK RESTORED',
          `${v.callsign} closed to ${gapArc.toFixed(0)} m behind ${lead.callsign}.`,
        );
      }
      v.wasBroken = v.brokenLink;
    }
  }

  private getPacketVehicles(): PacketVehicle[] {
    return this.vehicles.map((v) => ({
      id: v.id,
      nodeId: v.nodeId,
      callsign: v.callsign,
      x: v.ekfPos.x,
      z: v.ekfPos.z,
      speed: v.speed,
      heading: v.heading,
    }));
  }

  /* ---------------------------------------------------------------------- */
  /* Commands                                                               */
  /* ---------------------------------------------------------------------- */

  addJammer(x: number, z: number, radius = 1200): Jammer {
    const cx = clamp(x, -HALF_WORLD + 40, HALF_WORLD - 40);
    const cz = clamp(z, -HALF_WORLD + 40, HALF_WORLD - 40);
    // The 3D scene renders eight dome slots; retire the oldest dome first.
    while (this.jammers.length >= 8) {
      const oldest = this.jammers.shift();
      if (oldest && this.selectedJammerId === oldest.id) this.selectedJammerId = null;
    }
    const jammer: Jammer = {
      id: `jam-${++this.jammerCounter}`,
      x: cx,
      z: cz,
      y: heightAt(cx, cz),
      radius: clamp(radius, 500, 3000),
      createdAt: this.missionTime,
    };
    this.jammers.push(jammer);
    this.selectedJammerId = jammer.id;
    this.addThreat(
      'warn',
      'EW JAMMER DEPLOYED',
      `RF/GPS denial dome ${jammer.radius} m at grid ${Math.round(cx)}, ${Math.round(cz)}.`,
    );
    this.emit();
    return jammer;
  }

  updateJammerRadius(id: string, radius: number): void {
    const jammer = this.jammers.find((j) => j.id === id);
    if (!jammer) return;
    jammer.radius = clamp(radius, 500, 3000);
    this.emit();
  }

  removeJammer(id: string): void {
    const jammer = this.jammers.find((j) => j.id === id);
    if (!jammer) return;
    this.jammers = this.jammers.filter((j) => j.id !== id);
    if (this.selectedJammerId === id) this.selectedJammerId = null;
    this.addThreat('info', 'EW JAMMER REMOVED', `Denial dome ${id} switched off.`);
    this.emit();
  }

  clearJammers(): void {
    if (this.jammers.length === 0) return;
    this.jammers = [];
    this.selectedJammerId = null;
    this.addThreat('info', 'EW JAMMERS CLEARED', 'All RF denial domes switched off.');
    this.emit();
  }

  selectJammer(id: string | null): void {
    this.selectedJammerId = id;
    this.emit();
  }

  selectVehicle(id: string): void {
    if (!this.vehicles.some((v) => v.id === id)) return;
    this.selectedVehicleId = id;
    this.emit();
  }

  injectSpoof(): string {
    const target = this.getSelectedVehicle();
    let best: { x: number; z: number } | null = null;
    let bestScore = -Infinity;

    for (let k = 0; k < 48; k++) {
      const angle = (k / 48) * Math.PI * 2 + Math.random() * 0.12;
      const dist = 1550 + Math.random() * 400;
      const x = target.truth.x + Math.cos(angle) * dist;
      const z = target.truth.z + Math.sin(angle) * dist;
      if (Math.abs(x) > HALF_WORLD - 90 || Math.abs(z) > HALF_WORLD - 90) continue;
      const roadDist = roadDistanceTo(x, z);
      if (roadDist < 420) continue;
      const h = heightAt(x, z);
      const score = h + Math.min(roadDist, 1200) * 0.16;
      if (score > bestScore) {
        bestScore = score;
        best = { x, z };
      }
    }

    if (!best) {
      // Fallback: pick the highest of four cardinal offsets.
      let fallbackScore = -Infinity;
      for (let k = 0; k < 16; k++) {
        const angle = (k / 16) * Math.PI * 2;
        const x = clamp(target.truth.x + Math.cos(angle) * 1700, -HALF_WORLD + 100, HALF_WORLD - 100);
        const z = clamp(target.truth.z + Math.sin(angle) * 1700, -HALF_WORLD + 100, HALF_WORLD - 100);
        const score = heightAt(x, z);
        if (score > fallbackScore) {
          fallbackScore = score;
          best = { x, z };
        }
      }
    }

    const spot = best ?? { x: 0, z: 0 };
    target.spoof = {
      x: spot.x,
      z: spot.z,
      until: this.missionTime + SPOOF_DURATION,
      startedAt: this.missionTime,
      logged: false,
      sigma: 0,
    };
    target.wasSpoofed = false;
    this.selectedVehicleId = target.id;
    this.emit();
    return target.id;
  }

  injectGapTest(): void {
    this.gapTestUntil = this.missionTime + 32;
    this.addThreat(
      'warn',
      'GAP TEST INJECTED',
      'Lead scout accelerates while tail recovery throttles for 32 seconds.',
    );
    this.emit();
  }

  setPlaying(value: boolean): void {
    this.playing = value;
    this.emit();
  }

  setTimeScale(value: number): void {
    this.timeScale = clamp(value, 0.5, 4);
    this.emit();
  }

  setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.emit();
  }

  setSplitMode(value: boolean): void {
    this.splitMode = value;
    this.emit();
  }

  setJammerMode(value: boolean): void {
    this.jammerMode = value;
    this.emit();
  }

  setContour(value: boolean): void {
    this.contour = value;
    this.emit();
  }

  setPacketLoss(value: number): void {
    this.packetLossPct = clamp(value, 0, 90);
    this.packetSim.lossPct = this.packetLossPct;
    this.emit();
  }

  setRadioRange(value: number): void {
    this.radioRange = clamp(value, 200, 4000);
    this.packetSim.radioRange = this.radioRange;
    this.emit();
  }

  setGapThreshold(value: number): void {
    this.gapThreshold = clamp(value, 150, 800);
    this.emit();
  }

  /* ---------------------------------------------------------------------- */
  /* Live phone IMU                                                         */
  /* ---------------------------------------------------------------------- */

  private handleOrientation = (event: DeviceOrientationEvent): void => {
    this.liveImuData.alpha = event.alpha ?? 0;
    this.liveImuData.beta = event.beta ?? 0;
    this.liveImuData.gamma = event.gamma ?? 0;
    this.liveImuData.active = true;
    this.liveImuData.lastUpdate = performance.now();
    if (this.liveImuMode === 'live') this.liveImuStatus = 'LIVE';
  };

  private handleMotion = (event: DeviceMotionEvent): void => {
    const accel = event.accelerationIncludingGravity ?? event.acceleration;
    if (accel) {
      this.liveImuData.accelX = accel.x ?? 0;
      this.liveImuData.accelY = accel.y ?? 0;
      this.liveImuData.accelZ = accel.z ?? 0;
    }
    this.liveImuData.interval = event.interval ?? 16;
    this.liveImuData.active = true;
    this.liveImuData.lastUpdate = performance.now();
    if (this.liveImuMode === 'live') this.liveImuStatus = 'LIVE';
  };

  async enableLiveImu(): Promise<void> {
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      this.liveImuStatus = 'UNAVAILABLE';
      this.emit();
      throw new Error('Device motion is not available on this device.');
    }

    const motionCtor = window.DeviceMotionEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    const orientationCtor = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };

    if (motionCtor && typeof motionCtor.requestPermission === 'function') {
      const result = await motionCtor.requestPermission();
      if (result !== 'granted') {
        this.liveImuStatus = 'PERMISSION DENIED';
        this.emit();
        throw new Error('Motion permission was denied.');
      }
    }
    if (orientationCtor && typeof orientationCtor.requestPermission === 'function') {
      const result = await orientationCtor.requestPermission();
      if (result !== 'granted') {
        this.liveImuStatus = 'PERMISSION DENIED';
        this.emit();
        throw new Error('Orientation permission was denied.');
      }
    }

    window.addEventListener('devicemotion', this.handleMotion);
    window.addEventListener('deviceorientation', this.handleOrientation);
    this.liveImuMode = 'live';
    this.liveImuStatus = 'AWAITING SENSOR';
    this.liveImuData = emptyLiveImu();
    this.addThreat(
      'info',
      'LIVE PHONE IMU ENABLED',
      'Tilt the phone left/right to steer the lead scout. Move the phone forward/back to change speed.',
    );
    this.emit();

    if (this.liveImuTimer !== null) window.clearTimeout(this.liveImuTimer);
    this.liveImuTimer = window.setTimeout(() => {
      if (this.liveImuMode === 'live' && !this.liveImuData.active) {
        this.liveImuStatus = 'NO SENSOR DATA';
        this.emit();
      }
    }, 2200);
  }

  disableLiveImu(logEvent = true): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('devicemotion', this.handleMotion);
      window.removeEventListener('deviceorientation', this.handleOrientation);
      if (this.liveImuTimer !== null) {
        window.clearTimeout(this.liveImuTimer);
        this.liveImuTimer = null;
      }
    }
    const wasLive = this.liveImuMode === 'live';
    this.liveImuMode = 'simulation';
    this.liveImuStatus = 'SIMULATION';
    this.liveImuData = emptyLiveImu();
    if (wasLive && logEvent) {
      this.addThreat('info', 'LIVE PHONE IMU DISABLED', 'Lead scout returned to simulated motion.');
      this.emit();
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Snapshot                                                               */
  /* ---------------------------------------------------------------------- */

  getSelectedVehicle(): VehicleRuntime {
    return this.vehicles.find((v) => v.id === this.selectedVehicleId) ?? this.vehicles[0];
  }

  private vehicleSnapshot(v: VehicleRuntime): VehicleSnapshot {
    return {
      id: v.id,
      nodeId: v.nodeId,
      callsign: v.callsign,
      role: v.role,
      index: v.index,
      speed: v.speed,
      headingDeg: ((v.heading * 180) / Math.PI + 360) % 360,
      altitude: v.truth.y,
      s: v.s,
      gapArc: v.gapArc,
      gapEuclid: v.gapEuclid,
      gpsStatus: v.gpsStatus,
      statusLabel: statusLabel(v.gpsStatus),
      sigma: v.sigma,
      sigmaValid: v.sigmaValid,
      ekfError: v.ekfError,
      rawDrift: v.rawDrift,
      gpsError: v.gpsError,
      ekfPos: v.ekfPos,
      truthPos: v.truth,
      gpsPos: v.gpsPos,
      rawDrPos: v.rawDrPos,
      jammedBy: v.jammedBy,
      spoofActive: v.spoof !== null,
      brokenLink: v.brokenLink,
      recommendedSpeed: v.recommendedSpeed,
      zuptActive: v.zuptActive,
      nhcActive: v.nhcActive,
      insideJammer: v.insideJammer,
    };
  }

  private buildAlerts(): Alert[] {
    const alerts: Alert[] = [];
    for (const v of this.vehicles) {
      if (v.spoof && v.sigma > MAHALANOBIS_THRESHOLD) {
        alerts.push({
          id: `spoof-${v.id}`,
          type: 'spoof',
          title: 'SPOOF DETECTED (>18σ)',
          detail: `${v.callsign} · ${v.sigma.toFixed(1)}σ · GPS QUARANTINED · EKF CONTINUITY`,
          severity: 'critical',
        });
      }
    }
    for (let i = 1; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.brokenLink) {
        alerts.push({
          id: `gap-${v.id}`,
          type: 'gap',
          title: 'CONVOY GAP BREAK',
          detail: `${this.vehicles[i - 1].callsign} → ${v.callsign} · ${v.gapArc.toFixed(0)} m · CATCH-UP ${v.recommendedSpeed.toFixed(1)} m/s`,
          severity: 'warn',
        });
      }
    }
    const jammed = this.vehicles.filter((v) => v.insideJammer);
    if (jammed.length > 0) {
      alerts.push({
        id: 'jam-active',
        type: 'jam',
        title: 'EW JAMMING ACTIVE',
        detail: `${jammed.length} vehicle${jammed.length > 1 ? 's' : ''} inside RF denial · GPS DENIED · EKF ACTIVE`,
        severity: 'warn',
      });
    }
    return alerts;
  }

  getSnapshot(): SimSnapshot {
    const selected = this.getSelectedVehicle();
    const vehicles = this.vehicles.map((v) => this.vehicleSnapshot(v));
    const selectedVehicle = vehicles.find((v) => v.id === selected.id) ?? vehicles[0];
    const selectedJammer = this.jammers.find((j) => j.id === this.selectedJammerId) ?? null;

    return {
      missionTime: this.missionTime,
      playing: this.playing,
      timeScale: this.timeScale,
      cameraMode: this.cameraMode,
      splitMode: this.splitMode,
      jammerMode: this.jammerMode,
      contour: this.contour,
      selectedVehicleId: this.selectedVehicleId,
      selectedJammerId: this.selectedJammerId,
      vehicles,
      selectedVehicle,
      jammers: this.jammers.map((j) => ({ ...j })),
      selectedJammer: selectedJammer ? { ...selectedJammer } : null,
      threats: this.threats.slice(-40),
      chart: selected.chart.slice(-MAX_CHART_POINTS),
      packets: this.packetSim.log.slice(-28),
      packetStats: { ...this.packetSim.stats },
      packetLossPct: this.packetLossPct,
      radioRange: this.radioRange,
      gapThreshold: this.gapThreshold,
      alerts: this.buildAlerts(),
      liveImuMode: this.liveImuMode,
      liveImuStatus: this.liveImuStatus,
      liveImuData: { ...this.liveImuData },
      routeProgress: clamp(this.vehicles[0].s / ROAD_LENGTH, 0, 1),
      lap: this.lap,
      gapTestActive: this.missionTime < this.gapTestUntil,
    };
  }

  private addThreat(severity: ThreatSeverity, title: string, detail: string): void {
    this.threats.push({
      id: `thr-${++this.threatCounter}`,
      time: this.missionTime,
      severity,
      title,
      detail,
    });
    if (this.threats.length > 80) this.threats.shift();
  }
}

export const simulation = new AstravaSimulation();
