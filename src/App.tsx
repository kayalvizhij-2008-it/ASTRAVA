import { useEffect, useState } from 'react';
import HudOverlay from './components/HudOverlay';
import TacticalScene from './components/TacticalScene';
import { simulation, type SimSnapshot } from './engine/simulation';

const isDev = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
if (isDev) {
  (window as unknown as { __ASTRAVA__?: typeof simulation }).__ASTRAVA__ = simulation;
}

export default function App() {
  const [snap, setSnap] = useState<SimSnapshot>(() => simulation.getSnapshot());
  const [brushRadius, setBrushRadius] = useState(1200);

  useEffect(() => {
    const unsubscribe = simulation.subscribe(setSnap);
    let raf = 0;
    let last = performance.now();
    let emitAccumulator = 0;

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      simulation.step(dt);
      emitAccumulator += dt;
      if (emitAccumulator >= 0.1) {
        emitAccumulator = 0;
        simulation.emit();
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      unsubscribe();
    };
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-obsidian text-slate-100">
      {snap.splitMode ? (
        <div className="absolute inset-0 z-0 flex">
          <div className="relative h-full w-1/2 min-w-0">
            <TacticalScene
              variant="gps"
              cameraMode="chase"
              split
              jammerMode={false}
              contour={snap.contour}
              selectedVehicleId={snap.selectedVehicleId}
              brushRadius={brushRadius}
            />
            <div className="glass-soft pointer-events-none absolute left-1/2 top-[108px] z-10 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 lg:top-[70px]">
              <span className="h-2 w-2 rounded-full bg-alert shadow-[0_0_8px_#ef4444]" />
              <span className="font-mono text-[10px] font-semibold tracking-[0.14em] text-red-200">
                STANDARD GPS
              </span>
              <span className="hidden font-mono text-[8.5px] tracking-[0.12em] text-slate-400 sm:inline">
                RAW SATELLITE FIX · NO FUSION
              </span>
            </div>
          </div>

          <div className="split-divider pointer-events-none absolute bottom-0 left-1/2 top-0 z-10 w-px" />

          <div className="relative h-full w-1/2 min-w-0">
            <TacticalScene
              variant="astrava"
              cameraMode="chase"
              split
              jammerMode={false}
              contour={snap.contour}
              selectedVehicleId={snap.selectedVehicleId}
              brushRadius={brushRadius}
            />
            <div className="glass-soft pointer-events-none absolute left-1/2 top-[108px] z-10 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 lg:top-[70px]">
              <span className="h-2 w-2 rounded-full bg-astra shadow-[0_0_8px_#00f5d4]" />
              <span className="font-mono text-[10px] font-semibold tracking-[0.14em] text-astra">
                ASTRAVA
              </span>
              <span className="hidden font-mono text-[8.5px] tracking-[0.12em] text-slate-400 sm:inline">
                EKF + ZUPT FUSION · MAHALANOBIS GUARD
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="absolute inset-0 z-0">
          <TacticalScene
            variant="full"
            cameraMode={snap.cameraMode}
            split={false}
            jammerMode={snap.jammerMode}
            contour={snap.contour}
            selectedVehicleId={snap.selectedVehicleId}
            brushRadius={brushRadius}
          />
        </div>
      )}

      <div className="vignette pointer-events-none absolute inset-0 z-10" />

      <HudOverlay snap={snap} brushRadius={brushRadius} onBrushRadius={setBrushRadius} />
    </div>
  );
}
