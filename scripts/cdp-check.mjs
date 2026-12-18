import { writeFileSync } from 'node:fs';

const PORT = 9333;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = 'C:/Users/dhurg/AppData/Local/Temp/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForEdge() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`${BASE}/json/version`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await sleep(250);
  }
  throw new Error('Edge remote debugging did not start');
}

await waitForEdge();
const target = await (
  await fetch(`${BASE}/json/new?http://127.0.0.1:5173/`, { method: 'PUT' })
).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});

let msgId = 0;
const pending = new Map();
const events = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  } else if (msg.method) {
    events.push(msg);
  }
};
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception ?? r.exceptionDetails));
  return r.result.value;
};
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(OUT + name, Buffer.from(r.data, 'base64'));
  console.log('SHOT', name);
};
const clickButton = (text, exact = false) =>
  evaluate(`(() => {
    const btns = [...document.querySelectorAll('button')];
    const b = btns.find((el) => ${exact ? `el.innerText.trim() === ${JSON.stringify(text)}` : `el.innerText.includes(${JSON.stringify(text)})`});
    if (!b) return 'NOT FOUND: ' + ${JSON.stringify(text)};
    b.click();
    return 'clicked: ' + b.innerText.replace(/\\s+/g, ' ').slice(0, 60);
  })()`);
const simState = () =>
  evaluate(`(async () => {
    const s = window.__ASTRAVA__.getSnapshot();
    return {
      t: +s.missionTime.toFixed(1),
      playing: s.playing,
      camera: s.cameraMode,
      split: s.splitMode,
      jammerMode: s.jammerMode,
      contour: s.contour,
      jammers: s.jammers.map((j) => ({ id: j.id, r: j.radius })),
      selectedJammer: s.selectedJammerId,
      vehicles: s.vehicles.map((v) => ({ c: v.callsign, gps: v.gpsStatus, sigma: +v.sigma.toFixed(1), ekf: +v.ekfError.toFixed(1), gap: Math.round(v.gapArc), broken: v.brokenLink })),
      alerts: s.alerts.map((a) => a.title),
      packets: s.packets.length,
      lastPacketBytes: s.packets.length ? s.packets[s.packets.length - 1].bytes.length : 0,
      threats: s.threats.length,
    };
  })()`);
const mouseClick = async (x, y) => {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await sleep(120);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await sleep(60);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
};

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'http://127.0.0.1:5173/' });
await sleep(6500);

console.log('START', JSON.stringify(await simState()));
await shot('astrava-01-start.png');

// Camera presets
console.log(await clickButton('CHASE CAM'));
await sleep(1800);
await shot('astrava-02-chase.png');
console.log(await clickButton('TOP-DOWN MAP'));
await sleep(1800);
await shot('astrava-03-top.png');
console.log(await clickButton('TACTICAL ORBIT'));
await sleep(1500);

// Jammer via top bar button
console.log(await clickButton('DROP JAMMER'));
await sleep(2500);
console.log('JAM', JSON.stringify(await simState()));
await shot('astrava-04-jammer.png');

// Spoof
console.log(await clickButton('INJECT GPS SPOOF'));
await sleep(1800);
console.log('SPOOF', JSON.stringify(await simState()));
await shot('astrava-05-spoof.png');

// Split comparison
console.log(await clickButton('GPS vs ASTRAVA', true));
await sleep(2200);
console.log('SPLIT', JSON.stringify(await simState()), 'canvases', await evaluate('document.querySelectorAll("canvas").length'));
await shot('astrava-06-split.png');
console.log(await clickButton('GPS vs ASTRAVA', true));
await sleep(1200);

// Reset, then jammer brush terrain click + packet inspector + gap test
console.log(await clickButton('RESET', true));
await sleep(1500);
console.log('RESET', JSON.stringify(await simState()));
console.log(await clickButton('JAMMER BRUSH: OFF'));
await sleep(500);
const before = await simState();
await mouseClick(800, 430);
await sleep(900);
const after = await simState();
console.log('BRUSH', 'dome count', before.jammers.length, '->', after.jammers.length, JSON.stringify(after.jammers), 'jammerMode', after.jammerMode);
await shot('astrava-07-brush.png');

console.log(await clickButton('JAMMER BRUSH: ON'));
await sleep(300);
console.log(await clickButton('PACKET INSPECTOR'));
await sleep(1300);
console.log(await clickButton('INJECT GAP TEST'));
await sleep(1000);
await shot('astrava-08-packets.png');
console.log('PACKET-DOM', await evaluate(`({ has24B: document.body.innerText.includes('— 24B'), hasTitle: document.body.innerText.includes('24-BYTE PACKET INSPECTOR') })`));
await sleep(6500);
const gapState = await simState();
console.log('GAP', JSON.stringify({ alerts: gapState.alerts, vehicles: gapState.vehicles }));
await shot('astrava-09-gap.png');

// Console / runtime errors
const errors = events
  .filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') || (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error'))
  .map((e) => JSON.stringify(e.params).slice(0, 400));
console.log('ERRORS', errors.length, errors.slice(0, 6));
ws.close();
