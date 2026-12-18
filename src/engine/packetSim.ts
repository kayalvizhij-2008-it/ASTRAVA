/**
 * ASTRAVA virtual tactical radio + 24-byte binary frame simulator.
 *
 * Frame layout (24 bytes, big-endian):
 *   0      sync            0xAA
 *   1      version/type    0x01 = EKF telemetry
 *   2      sender node     1..5
 *   3      receiver node   1..5 (0xFF = broadcast)
 *   4..7   sequence        uint32
 *   8..11  mission time    uint32 milliseconds
 *   12..15 EKF easting     int32 centimetres
 *   16..19 EKF northing    int32 centimetres
 *   20..21 speed           uint16 centimetres/second
 *   22     heading         uint8 (0..255 maps to 0..2π)
 *   23     CRC-8           poly 0x07 over bytes 0..22
 *
 * Bytes 4..22 are XOR-masked with a rolling stream keyed by the mission key
 * and sequence number. This is a self-contained simulation cipher, not a
 * substitute for real AES-GCM link encryption.
 */

export const PACKET_SIZE = 24;
const SYNC_BYTE = 0xaa;
const FRAME_TYPE = 0x01;
const MISSION_KEY = 0x5a17c0de;

export interface PacketVehicle {
  id: string;
  nodeId: number;
  callsign: string;
  x: number;
  z: number;
  speed: number;
  heading: number;
}

export interface PacketRecord {
  id: string;
  bytes: Uint8Array;
  hex: string;
  from: string;
  to: string;
  fromNode: number;
  toNode: number;
  seq: number;
  simTime: number;
  delivered: boolean;
  reason: 'OK' | 'LOSS' | 'RANGE';
  size: number;
  distance: number;
}

export interface PacketStats {
  sent: number;
  delivered: number;
  lost: number;
  rangeRejects: number;
  lossPct: number;
}

export interface PacketPayload {
  fromNode: number;
  toNode: number;
  seq: number;
  timeMs: number;
  x: number;
  z: number;
  speed: number;
  heading: number;
}

export function crc8(bytes: Uint8Array, length: number): number {
  let crc = 0;
  for (let i = 0; i < length; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
    }
  }
  return crc & 0xff;
}

export function encodePacket(payload: PacketPayload): Uint8Array {
  const bytes = new Uint8Array(PACKET_SIZE);
  const view = new DataView(bytes.buffer);

  bytes[0] = SYNC_BYTE;
  bytes[1] = FRAME_TYPE;
  bytes[2] = payload.fromNode & 0xff;
  bytes[3] = payload.toNode & 0xff;

  view.setUint32(4, payload.seq >>> 0, false);
  view.setUint32(8, payload.timeMs >>> 0, false);
  view.setInt32(12, Math.round(payload.x * 100), false);
  view.setInt32(16, Math.round(payload.z * 100), false);
  view.setUint16(20, Math.max(0, Math.min(65535, Math.round(payload.speed * 100))), false);

  const headingNorm = ((payload.heading % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  bytes[22] = Math.round((headingNorm / (Math.PI * 2)) * 255) & 0xff;

  // Rolling XOR mask for the payload region.
  let state = (MISSION_KEY ^ Math.imul(payload.seq + 1, 0x9e3779b1)) >>> 0;
  for (let i = 4; i <= 22; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    bytes[i] ^= (state >>> 24) & 0xff;
  }

  bytes[23] = crc8(bytes, 23);
  return bytes;
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => `0x${b.toString(16).toUpperCase().padStart(2, '0')}`).join(' ');
}

export class PacketSimulator {
  lossPct = 8;
  radioRange = 1800;
  log: PacketRecord[] = [];
  stats: PacketStats = { sent: 0, delivered: 0, lost: 0, rangeRejects: 0, lossPct: 0 };

  private seqByNode = new Map<number, number>();
  private accumulator = 0;
  private readonly interval = 0.5;
  private readonly maxLog = 56;
  private packetCounter = 0;

  reset(): void {
    this.seqByNode.clear();
    this.log = [];
    this.stats = { sent: 0, delivered: 0, lost: 0, rangeRejects: 0, lossPct: 0 };
    this.accumulator = 0;
    this.packetCounter = 0;
  }

  update(dt: number, simTime: number, vehicles: PacketVehicle[]): void {
    if (dt <= 0 || vehicles.length === 0) return;
    this.accumulator += dt;
    let guard = 0;
    while (this.accumulator >= this.interval && guard < 8) {
      this.accumulator -= this.interval;
      guard++;
      this.transmit(simTime, vehicles);
    }
  }

  private transmit(simTime: number, vehicles: PacketVehicle[]): void {
    const count = vehicles.length;
    for (let i = 0; i < count; i++) {
      const from = vehicles[i];
      const to = vehicles[(i + 1) % count];
      const seq = (this.seqByNode.get(from.nodeId) ?? 0) + 1;
      this.seqByNode.set(from.nodeId, seq);

      const dx = to.x - from.x;
      const dz = to.z - from.z;
      const distance = Math.hypot(dx, dz);

      let delivered = true;
      let reason: PacketRecord['reason'] = 'OK';
      if (distance > this.radioRange) {
        delivered = false;
        reason = 'RANGE';
        this.stats.rangeRejects++;
      } else if (Math.random() * 100 < this.lossPct) {
        delivered = false;
        reason = 'LOSS';
      }

      const bytes = encodePacket({
        fromNode: from.nodeId,
        toNode: to.nodeId,
        seq,
        timeMs: Math.floor(simTime * 1000),
        x: from.x,
        z: from.z,
        speed: from.speed,
        heading: from.heading,
      });

      const record: PacketRecord = {
        id: `${this.packetCounter++}-${from.nodeId}-${seq}`,
        bytes,
        hex: toHex(bytes),
        from: from.callsign,
        to: to.callsign,
        fromNode: from.nodeId,
        toNode: to.nodeId,
        seq,
        simTime,
        delivered,
        reason,
        size: PACKET_SIZE,
        distance,
      };

      this.log.push(record);
      this.stats.sent++;
      if (delivered) this.stats.delivered++;
      else this.stats.lost++;
    }

    if (this.log.length > this.maxLog) {
      this.log.splice(0, this.log.length - this.maxLog);
    }
    this.stats.lossPct = this.stats.sent > 0 ? (this.stats.lost / this.stats.sent) * 100 : 0;
  }
}
