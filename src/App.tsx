import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import CustomCursor from './components/CustomCursor';
import HudOverlay from './components/HudOverlay';
import LandingPage from './components/LandingPage';
import PersistentBackground from './components/PersistentBackground';
import TacticalScene from './components/TacticalScene';
import { simulation, type SimSnapshot } from './engine/simulation';

const isDev = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
if (isDev) {
  (window as unknown as { __ASTRAVA__?: typeof simulation }).__ASTRAVA__ = simulation;
}

export default function App() {
  const [view, setView] = useState<'landing' | 'twin'>('landing');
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
    <div className="relative min-h-screen w-full bg-[#FFFFFF] text-[#1E0735]">
      <PersistentBackground />
      <CustomCursor />

      {view === 'landing' ? (
        <LandingPage onLaunchTwin={() => setView('twin')} />
      ) : (
        <div className="relative h-screen w-screen overflow-hidden">
          {/* Back to Home Floating Pill */}
          <button
            type="button"
            onClick={() => setView('landing')}
            className="glass-soft fixed left-3 top-[64px] z-30 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[11px] font-semibold text-[#2D0A4E] transition-colors hover:border-[#EC4899] hover:text-[#DB2777] lg:left-4 lg:top-[68px]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </button>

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
                  <span className="h-2 w-2 rounded-full bg-[#F97316] shadow-[0_0_8px_#F97316]" />
                  <span className="font-mono text-[10px] font-semibold tracking-[0.14em] text-[#EA580C]">
                    STANDARD GPS
                  </span>
                  <span className="hidden font-mono text-[8.5px] tracking-[0.12em] text-[#5B4B6B] sm:inline">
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
                  <span className="h-2 w-2 rounded-full bg-[#EC4899] shadow-[0_0_8px_#EC4899]" />
                  <span className="font-mono text-[10px] font-semibold tracking-[0.14em] text-[#DB2777]">
                    ASTRAVA
                  </span>
                  <span className="hidden font-mono text-[8.5px] tracking-[0.12em] text-[#5B4B6B] sm:inline">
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

          <HudOverlay
            snap={snap}
            brushRadius={brushRadius}
            onBrushRadiusChange={setBrushRadius}
          />
        </div>
      )}
    </div>
  );
}
