import { simulation } from '../src/engine/simulation';
import { ROAD_LENGTH, TERRAIN_META, heightAt, sampleRoad } from '../src/engine/terrain';
import { PACKET_SIZE } from '../src/engine/packetSim';

function run(seconds: number, dt = 1 / 60) {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) simulation.step(dt);
}

console.log('TERRAIN', {
  roadLength: ROAD_LENGTH.toFixed(1),
  minHeight: TERRAIN_META.minHeight.toFixed(1),
  maxHeight: TERRAIN_META.maxHeight.toFixed(1),
  start: sampleRoad(0),
  end: sampleRoad(ROAD_LENGTH),
});

simulation.reset();
run(30);
let snap = simulation.getSnapshot();
console.log(
  'T+30',
  snap.vehicles.map((v) => ({
    id: v.callsign,
    speed: v.speed.toFixed(1),
    gap: v.gapArc.toFixed(0),
    gps: v.gpsStatus,
    sigma: v.sigma.toFixed(2),
    ekfErr: v.ekfError.toFixed(2),
    rawDrift: v.rawDrift.toFixed(1),
    gpsErr: v.gpsError.toFixed(1),
  })),
);

run(60);
snap = simulation.getSnapshot();
console.log(
  'T+90',
  snap.vehicles.map((v) => ({
    id: v.callsign,
    gap: v.gapArc.toFixed(0),
    sigma: v.sigma.toFixed(2),
    ekfErr: v.ekfError.toFixed(2),
    rawDrift: v.rawDrift.toFixed(1),
    gpsErr: v.gpsError.toFixed(1),
  })),
);

// Jam the lead scout by placing a dome on it.
const lead = simulation.vehicles[0];
simulation.addJammer(lead.truth.x, lead.truth.z, 1500);
run(20);
snap = simulation.getSnapshot();
console.log(
  'JAMMED T+20',
  snap.vehicles.map((v) => ({
    id: v.callsign,
    gps: v.gpsStatus,
    sigma: v.sigma.toFixed(2),
    ekfErr: v.ekfError.toFixed(2),
    rawDrift: v.rawDrift.toFixed(1),
    gpsErr: v.gpsError.toFixed(1),
  })),
);

// Spoof the selected lead.
simulation.selectVehicle('scout-01');
simulation.injectSpoof();
run(2);
snap = simulation.getSnapshot();
const sv = snap.selectedVehicle;
console.log('SPOOF', {
  gps: sv.gpsStatus,
  sigma: sv.sigma.toFixed(1),
  ekfErr: sv.ekfError.toFixed(2),
  gpsErr: sv.gpsError.toFixed(1),
  alerts: snap.alerts.map((a) => a.title),
  spoofPos: sv.gpsPos,
  truthPos: sv.truthPos,
  offRoadHeight: heightAt(sv.gpsPos.x, sv.gpsPos.z).toFixed(1),
});

// Gap test.
simulation.clearJammers();
simulation.injectGapTest();
run(22);
snap = simulation.getSnapshot();
console.log(
  'GAP TEST',
  snap.vehicles.map((v) => ({
    id: v.callsign,
    gap: v.gapArc.toFixed(0),
    broken: v.brokenLink,
    rec: v.recommendedSpeed.toFixed(1),
  })),
  snap.alerts.map((a) => a.title),
);

// Packet check.
const p = snap.packets[snap.packets.length - 1];
console.log('PACKET', {
  size: PACKET_SIZE,
  bytes: p?.bytes.length,
  hex: p?.hex,
  delivered: p?.delivered,
  reason: p?.reason,
  stats: snap.packetStats,
});
