import { simulation } from '../src/engine/simulation';

simulation.reset();
const dt = 1 / 60;
const v = simulation.vehicles[0];
const wrap = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
for (let i = 0; i < 60 * 40; i++) simulation.step(dt);
console.log('pre-jam', { err: v.ekfError.toFixed(2), yawDiff: wrap(v.ekf.yaw - v.heading).toFixed(4), BG: v.ekf.gyroBias.toFixed(5), trueBG: v.gyroBias, BA: v.ekf.accelBias.toFixed(4), trueBA: v.accelBias });

simulation.addJammer(v.truth.x, v.truth.z, 3000);
for (let s = 1; s <= 30; s++) {
  for (let i = 0; i < 60; i++) simulation.step(dt);
  if (s % 2 === 0) {
    console.log(
      `jam+${s}s`,
      'err', v.ekfError.toFixed(1),
      'yawDiff', wrap(v.ekf.yaw - v.heading).toFixed(4),
      'BGerr', (v.ekf.gyroBias - v.gyroBias).toFixed(5),
      'BAerr', (v.ekf.accelBias - v.accelBias).toFixed(4),
      'velErr', (v.ekf.speed - v.speed).toFixed(2),
    );
  }
}
