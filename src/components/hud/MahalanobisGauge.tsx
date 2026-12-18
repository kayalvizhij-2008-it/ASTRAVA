import { ShieldAlert, ShieldCheck, WifiOff } from 'lucide-react';
import type { VehicleSnapshot } from '../../engine/simulation';

const GATE = 18;
const SCALE_MAX = 24;

export function MahalanobisGauge({ vehicle }: { vehicle: VehicleSnapshot }) {
  const { sigma, sigmaValid, gpsStatus } = vehicle;
  const over = sigmaValid && sigma > GATE;
  const denied = !sigmaValid;
  const pct = sigmaValid ? Math.min(100, (sigma / SCALE_MAX) * 100) : 0;
  const gatePct = (GATE / SCALE_MAX) * 100;

  return (
    <div>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="hud-label">MAHALANOBIS DISTANCE</div>
          <div
            className={`font-mono text-[26px] font-semibold leading-tight ${
              over ? 'animate-blink text-alert' : denied ? 'text-slate-500' : 'text-astra'
            }`}
          >
            {sigmaValid ? sigma.toFixed(1) : '—'}
            <span className="ml-1 text-sm opacity-70">σ</span>
          </div>
        </div>
        <div
          className={`flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[9.5px] tracking-wider ${
            over
              ? 'border-alert/70 bg-alert/15 text-red-200'
              : denied
                ? 'border-warn/50 bg-warn/10 text-amber-200'
                : 'border-astra/40 bg-astra/10 text-astra'
          }`}
        >
          {over ? (
            <ShieldAlert size={12} />
          ) : denied ? (
            <WifiOff size={12} />
          ) : (
            <ShieldCheck size={12} />
          )}
          {over ? 'FIX REJECTED' : denied ? 'GPS DENIED' : 'FIX ACCEPTED'}
        </div>
      </div>

      <div className="relative mt-2 h-3 overflow-hidden rounded-full border border-slate-700/60 bg-slate-950/80">
        <div
          className={`h-full rounded-full transition-[width] duration-150 ${
            over ? 'bg-alert' : denied ? 'bg-slate-700' : 'bg-astra'
          }`}
          style={{ width: `${pct}%`, boxShadow: over ? '0 0 12px rgba(239,68,68,0.7)' : undefined }}
        />
        <div
          className="absolute bottom-0 top-0 w-[2px] bg-amber-300"
          style={{ left: `${gatePct}%` }}
        />
      </div>
      <div className="mt-1 flex justify-between font-mono text-[8.5px] tracking-[0.1em] text-slate-500">
        <span>0σ</span>
        <span className="text-amber-300">GATE 18σ</span>
        <span>24σ+</span>
      </div>

      <div
        className={`mt-2 rounded-md border px-2.5 py-1.5 font-mono text-[10px] leading-relaxed ${
          over
            ? 'animate-pulseAlert border-alert/60 bg-alert/10 text-red-100'
            : denied
              ? 'border-warn/40 bg-warn/[0.07] text-amber-100/90'
              : 'border-slate-700/60 bg-slate-950/40 text-slate-400'
        }`}
      >
        {over
          ? `SPOOF DETECTED (>18σ) · ${gpsStatus} FIX QUARANTINED · EKF KEEPS TRUTH`
          : denied
            ? 'GPS JAMMED · EKF + ZUPT + NON-HOLONOMIC INERTIAL ONLY'
            : 'RAW GPS FIX WITHIN GATE · FUSED INTO EKF'}
      </div>
    </div>
  );
}
