import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Activity,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns2,
  Compass,
  Crosshair,
  Gauge,
  Layers,
  Map,
  MoveUpRight,
  Navigation,
  Pause,
  Play,
  Radar,
  RotateCcw,
  Satellite,
  Shield,
  ShieldAlert,
  Smartphone,
  Terminal,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  simulation,
  type Alert,
  type CameraMode,
  type SimSnapshot,
  type ThreatEvent,
  type VehicleSnapshot,
} from '../engine/simulation';
import { DriftChart } from './hud/DriftChart';
import { MahalanobisGauge } from './hud/MahalanobisGauge';
import { PacketInspector } from './hud/PacketInspector';

export interface HudOverlayProps {
  snap: SimSnapshot;
  brushRadius: number;
  onBrushRadius: (radius: number) => void;
}

/* -------------------------------------------------------------------------- */
/* Formatting helpers                                                         */
/* -------------------------------------------------------------------------- */

function fmtClock(t: number): string {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function fmtClockTenths(t: number): string {
  return Math.floor((t % 1) * 10).toString();
}

/* -------------------------------------------------------------------------- */
/* Small shared UI pieces                                                     */
/* -------------------------------------------------------------------------- */

function SectionTitle({ icon, title, right }: { icon: ReactNode; title: string; right?: string }) {
  return (
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <span className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-[0.14em] text-slate-100">
        <span className="text-astra">{icon}</span>
        {title}
      </span>
      {right && (
        <span className="shrink-0 font-mono text-[8.5px] tracking-[0.1em] text-slate-500">{right}</span>
      )}
    </div>
  );
}

function SectionDivider() {
  return <div className="h-px bg-gradient-to-r from-transparent via-slate-700/70 to-transparent" />;
}

function ToolButton({
  active,
  disabled,
  onClick,
  icon,
  label,
  title,
  tone = 'astra',
  extra,
}: {
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: ReactNode;
  title?: string;
  tone?: 'astra' | 'warn' | 'alert';
  extra?: ReactNode;
}) {
  const activeCls =
    tone === 'warn'
      ? 'border-warn/70 bg-warn/20 text-amber-100 shadow-[0_0_16px_rgba(245,158,11,0.22)]'
      : tone === 'alert'
        ? 'border-alert/70 bg-alert/20 text-red-100 shadow-alert'
        : 'border-astra/60 bg-astra/15 text-astra shadow-glow';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 font-mono text-[9.5px] font-semibold tracking-[0.1em] transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-35 ${
        active
          ? activeCls
          : 'border-slate-700/70 bg-slate-950/40 text-slate-300 hover:border-slate-500 hover:text-white'
      }`}
    >
      {icon}
      <span className="whitespace-nowrap">{label}</span>
      {extra}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Top command bar                                                            */
/* -------------------------------------------------------------------------- */

function TopBar({ snap, brushRadius }: { snap: SimSnapshot; brushRadius: number }) {
  const anySpoof = snap.vehicles.some((v) => v.spoofActive);
  const topBtn =
    'flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[10px] font-semibold tracking-[0.1em] transition active:scale-[0.97]';

  return (
    <header className="glass pointer-events-auto absolute left-2 right-2 top-2 z-30 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl px-3 py-2">
      {/* Brand */}
      <div className="flex items-center gap-2.5">
        <div className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-astra/40 bg-astra/10 shadow-glow">
          <Crosshair size={18} className="text-astra" />
          <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-astra shadow-[0_0_8px_#00f5d4]" />
        </div>
        <div className="leading-none">
          <div className="text-[15px] font-semibold tracking-[0.3em] text-white">ASTRAVA</div>
          <div className="mt-1 hidden font-mono text-[8.5px] tracking-[0.18em] text-slate-400 xl:block">
            GPS-DENIED CONVOY COMMAND
          </div>
        </div>
      </div>

      {/* Mission clock */}
      <div className="flex items-center gap-2 rounded-lg border border-slate-700/50 bg-slate-950/40 px-2.5 py-1.5">
        <Clock size={13} className="text-astra" />
        <div>
          <div className="hud-label">MISSION CLOCK · LAP {snap.lap + 1}</div>
          <div className="font-mono text-[15px] font-semibold leading-none tracking-wider text-slate-100">
            T+{fmtClock(snap.missionTime)}
            <span className="text-[10px] text-slate-400">.{fmtClockTenths(snap.missionTime)}</span>
          </div>
        </div>
      </div>

      {/* Route progress */}
      <div className="hidden min-w-[110px] max-w-[190px] flex-1 xl:block">
        <div className="flex justify-between font-mono text-[8.5px] tracking-[0.12em] text-slate-400">
          <span>PASS ROUTE</span>
          <span className="text-astra">{Math.round(snap.routeProgress * 100)}%</span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-astra/60 to-astra transition-[width] duration-300"
            style={{ width: `${Math.max(2, snap.routeProgress * 100)}%` }}
          />
        </div>
      </div>

      {/* Offline mesh badge */}
      <div className="flex items-center gap-2 rounded-lg border border-astra/30 bg-astra/[0.07] px-2.5 py-2">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-astra opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-astra" />
        </span>
        <span className="whitespace-nowrap font-mono text-[9.5px] font-semibold tracking-[0.14em] text-astra">
          OFFLINE MESH ACTIVE
        </span>
      </div>

      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            const sel = snap.selectedVehicle;
            simulation.addJammer(sel.truthPos.x, sel.truthPos.z, brushRadius);
          }}
          className={`${topBtn} border-alert/50 bg-alert/10 text-red-200 hover:bg-alert/20`}
          title="Deploy an EW denial dome centred on the selected vehicle"
        >
          <Radar size={13} /> DROP JAMMER
        </button>
        <button
          type="button"
          onClick={() => simulation.injectSpoof()}
          className={`${topBtn} ${
            anySpoof
              ? 'animate-pulseAlert border-alert bg-alert/25 text-white'
              : 'border-warn/50 bg-warn/10 text-amber-200 hover:bg-warn/20'
          }`}
          title="Inject a GPS spoof: teleport the raw GPS ghost 1.5–2 km into a cliff"
        >
          <Satellite size={13} /> INJECT GPS SPOOF
        </button>
        <button
          type="button"
          onClick={() => simulation.reset()}
          className={`${topBtn} border-slate-600/70 bg-slate-900/60 text-slate-200 hover:border-slate-400 hover:text-white`}
          title="Reset mission"
        >
          <RotateCcw size={13} /> RESET
        </button>
      </div>
    </header>
  );
}

/* -------------------------------------------------------------------------- */
/* Alert banners                                                              */
/* -------------------------------------------------------------------------- */

function AlertStack({ alerts }: { alerts: Alert[] }) {
  if (alerts.length === 0) return null;
  const shown = [...alerts]
    .sort((a, b) => (a.type === 'spoof' ? -1 : b.type === 'spoof' ? 1 : 0))
    .slice(0, 3);
  return (
    <div className="pointer-events-none absolute left-1/2 top-[108px] z-40 flex w-[min(690px,calc(100vw-16px))] -translate-x-1/2 flex-col gap-1.5 lg:top-[68px]">
      {shown.map((a) => (
        <div
          key={a.id}
          className={`flex items-center gap-2.5 rounded-xl border px-3 py-1.5 shadow-lg backdrop-blur-md ${
            a.type === 'spoof'
              ? 'animate-pulseAlert border-alert/80 bg-red-950/85 text-red-50'
              : a.type === 'gap'
                ? 'border-warn/60 bg-amber-950/80 text-amber-50'
                : 'border-alert/60 bg-red-950/75 text-red-50'
          }`}
        >
          {a.type === 'gap' ? (
            <AlertTriangle size={16} className="shrink-0 text-amber-300" />
          ) : (
            <ShieldAlert size={16} className="shrink-0 text-red-300" />
          )}
          <div className="min-w-0">
            <div className="font-mono text-[11px] font-bold tracking-[0.14em]">{a.title}</div>
            <div className="truncate font-mono text-[9.5px] opacity-85">{a.detail}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Left panel: convoy telemetry                                               */
/* -------------------------------------------------------------------------- */

function Stat({
  label,
  value,
  unit,
  warn,
}: {
  label: string;
  value: string;
  unit?: string;
  warn?: boolean;
}) {
  return (
    <div className="min-w-0">
      <div className="font-mono text-[8px] tracking-[0.1em] text-slate-500">{label}</div>
      <div className={`truncate font-mono text-[12px] font-semibold ${warn ? 'text-amber-300' : 'text-slate-100'}`}>
        {value}
        {unit && <span className="ml-0.5 text-[8.5px] font-normal text-slate-500">{unit}</span>}
      </div>
    </div>
  );
}

function roleIcon(role: VehicleSnapshot['role']) {
  if (role === 'scout') return <Navigation size={12} />;
  if (role === 'recovery') return <Shield size={12} />;
  return <Truck size={12} />;
}

function VehicleCard({ v, selected }: { v: VehicleSnapshot; selected: boolean }) {
  const isLead = v.index === 0;
  const statusPill =
    v.gpsStatus === 'LOCK'
      ? 'border-astra/40 bg-astra/10 text-astra'
      : v.gpsStatus === 'JAMMED'
        ? 'border-alert/60 bg-alert/15 text-red-200'
        : 'border-alert bg-alert/25 text-red-100 animate-blink';
  const statusText =
    v.gpsStatus === 'LOCK' ? 'text-astra/80' : v.gpsStatus === 'JAMMED' ? 'text-red-300' : 'animate-blink text-red-200';

  return (
    <button
      type="button"
      onClick={() => simulation.selectVehicle(v.id)}
      className={`block w-full rounded-xl border px-2.5 py-2 text-left transition ${
        selected
          ? 'border-astra/60 bg-astra/[0.07] shadow-glow'
          : v.brokenLink
            ? 'border-warn/50 bg-warn/[0.05] hover:border-warn/70'
            : 'border-slate-700/60 bg-slate-950/40 hover:border-slate-500/70'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className={selected ? 'text-astra' : 'text-slate-400'}>{roleIcon(v.role)}</span>
          <span className="font-mono text-[11.5px] font-semibold tracking-[0.08em] text-slate-100">
            {v.callsign}
          </span>
          <span className="font-mono text-[8px] tracking-wider text-slate-500">
            N{v.nodeId}
          </span>
        </div>
        <span className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[8px] font-semibold tracking-[0.08em] ${statusPill}`}>
          {v.gpsStatus}
        </span>
      </div>

      <div className={`mt-0.5 font-mono text-[8.5px] tracking-[0.1em] ${statusText}`}>
        {v.statusLabel}
      </div>

      <div className="mt-1.5 grid grid-cols-4 gap-1">
        <Stat label="SPEED" value={v.speed.toFixed(1)} unit="m/s" />
        <Stat label="HDG" value={`${String(Math.round(v.headingDeg) % 360).padStart(3, '0')}°`} />
        <Stat
          label="GAP"
          value={isLead ? 'LEAD' : `${Math.round(v.gapArc)}`}
          unit={isLead ? undefined : 'm'}
          warn={v.brokenLink}
        />
        <Stat
          label="EKF ERR"
          value={v.ekfError < 10 ? v.ekfError.toFixed(1) : Math.round(v.ekfError).toString()}
          unit="m"
        />
      </div>

      {v.brokenLink && (
        <div className="mt-1.5 flex items-center justify-between rounded-md border border-warn/50 bg-warn/10 px-1.5 py-1 font-mono text-[8.5px] tracking-[0.06em] text-amber-200">
          <span className="flex items-center gap-1">
            <AlertTriangle size={10} /> CONVOY GAP BREAK
          </span>
          <span>CATCH-UP {v.recommendedSpeed.toFixed(1)} m/s</span>
        </div>
      )}

      {selected && (
        <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-md border border-slate-700/50 bg-slate-950/55 px-1.5 py-1 font-mono text-[8px] text-slate-500">
          <span>
            RAW <b className="text-red-300">{Math.round(v.rawDrift)}m</b>
          </span>
          <span>
            σ{' '}
            <b className={v.sigmaValid ? (v.sigma > 18 ? 'text-red-300' : 'text-astra') : 'text-slate-500'}>
              {v.sigmaValid ? v.sigma.toFixed(1) : '—'}
            </b>
          </span>
          <span>
            ZUPT <b className={v.zuptActive ? 'text-astra' : 'text-slate-500'}>{v.zuptActive ? 'ON' : 'STBY'}</b>
          </span>
          <span>
            NHC <b className={v.nhcActive ? 'text-astra' : 'text-slate-500'}>{v.nhcActive ? 'ON' : 'OFF'}</b>
          </span>
        </div>
      )}
    </button>
  );
}

function ConvoyPanel({
  snap,
  open,
  onOpen,
  onClose,
}: {
  snap: SimSnapshot;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  if (!open) {
    return (
      <button
        type="button"
        onClick={onOpen}
        title="Open convoy telemetry"
        className="glass pointer-events-auto absolute left-2 top-[108px] z-20 flex items-center gap-2 rounded-xl px-3 py-2 font-mono text-[10px] tracking-[0.14em] text-astra lg:top-[68px]"
      >
        <Truck size={14} /> CONVOY <ChevronRight size={14} />
      </button>
    );
  }

  const showImuBlock =
    snap.liveImuMode === 'live' ||
    snap.liveImuStatus === 'PERMISSION DENIED' ||
    snap.liveImuStatus === 'UNAVAILABLE' ||
    snap.liveImuStatus === 'NO SENSOR DATA';

  return (
    <aside className="glass pointer-events-auto absolute left-2 top-[108px] z-20 flex max-h-[calc(100vh-200px)] w-[300px] flex-col overflow-hidden rounded-2xl hud-panel-width lg:top-[68px] lg:max-h-[calc(100vh-178px)]">
      <div className="flex items-center justify-between border-b border-slate-700/50 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <Truck size={15} className="text-astra" />
          <div>
            <div className="font-mono text-[11px] font-semibold tracking-[0.16em] text-slate-100">
              CONVOY TELEMETRY
            </div>
            <div className="hud-label mt-0.5">5 NODES · OFFLINE MESH · CLICK TO FOCUS</div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          title="Collapse convoy panel"
        >
          <ChevronLeft size={15} />
        </button>
      </div>

      <div className="hud-scroll flex-1 space-y-1.5 overflow-y-auto p-2.5">
        {snap.vehicles.map((v) => (
          <VehicleCard key={v.id} v={v} selected={v.id === snap.selectedVehicleId} />
        ))}

        {showImuBlock && (
          <div
            className={`rounded-xl border px-2.5 py-2 ${
              snap.liveImuMode === 'live'
                ? 'border-warn/40 bg-warn/[0.06]'
                : 'border-alert/40 bg-alert/[0.06]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-[0.12em] text-amber-200">
                <Smartphone size={12} /> LIVE PHONE IMU
              </span>
              <span
                className={`font-mono text-[8.5px] tracking-wider ${
                  snap.liveImuStatus === 'LIVE' ? 'text-astra' : 'text-amber-300'
                }`}
              >
                {snap.liveImuStatus}
              </span>
            </div>
            <div className="mt-1.5 grid grid-cols-4 gap-1 font-mono text-[9px] text-slate-300">
              <span>γ {snap.liveImuData.gamma.toFixed(0)}°</span>
              <span>β {snap.liveImuData.beta.toFixed(0)}°</span>
              <span>Ay {snap.liveImuData.accelY.toFixed(1)}</span>
              <span>Ax {snap.liveImuData.accelX.toFixed(1)}</span>
            </div>
            <div className="mt-1 font-mono text-[8.5px] leading-snug text-slate-400">
              Tilt left/right to steer the lead scout. Move the phone forward/back to change speed.
            </div>
          </div>
        )}
      </div>

      <div className="space-y-1.5 border-t border-slate-700/50 px-3 py-2">
        <button
          type="button"
          onClick={() => simulation.injectGapTest()}
          disabled={snap.gapTestActive}
          className={`flex w-full items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 font-mono text-[9.5px] font-semibold tracking-[0.1em] transition ${
            snap.gapTestActive
              ? 'animate-pulse border-warn/70 bg-warn/15 text-amber-100'
              : 'border-warn/40 bg-warn/[0.06] text-amber-200 hover:bg-warn/15'
          }`}
        >
          <MoveUpRight size={12} />
          {snap.gapTestActive ? 'GAP DRILL ACTIVE · TAIL FALLING BACK' : 'INJECT GAP TEST'}
        </button>
        <div>
          <div className="flex justify-between font-mono text-[8.5px] tracking-[0.1em] text-slate-400">
            <span>GAP LIMIT</span>
            <span className="font-semibold text-amber-300">{snap.gapThreshold} m</span>
          </div>
          <input
            type="range"
            min={150}
            max={800}
            step={10}
            value={snap.gapThreshold}
            onChange={(e) => simulation.setGapThreshold(Number(e.target.value))}
            className="hud-range range-warn"
            aria-label="Convoy gap threshold"
          />
        </div>
      </div>
    </aside>
  );
}

/* -------------------------------------------------------------------------- */
/* Right panel: fusion, EW controls, threat log                               */
/* -------------------------------------------------------------------------- */

function JammerSection({
  snap,
  brushRadius,
  onBrushRadius,
}: {
  snap: SimSnapshot;
  brushRadius: number;
  onBrushRadius: (radius: number) => void;
}) {
  const jam = snap.selectedJammer;
  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={() => simulation.setJammerMode(!snap.jammerMode)}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 font-mono text-[9.5px] font-semibold tracking-[0.1em] transition ${
          snap.jammerMode
            ? 'border-alert bg-alert/20 text-red-50 shadow-alert'
            : 'border-alert/40 bg-alert/[0.06] text-red-200 hover:bg-alert/15'
        }`}
      >
        <span className="flex items-center gap-1.5">
          <Radar size={13} />
          {snap.jammerMode ? 'BRUSH ACTIVE · CLICK TERRAIN' : 'JAMMER BRUSH: OFF'}
        </span>
        <span
          className={`rounded px-1.5 py-0.5 text-[8px] ${
            snap.jammerMode ? 'bg-alert/40 text-white' : 'bg-slate-800 text-slate-400'
          }`}
        >
          {snap.jammerMode ? 'ON' : 'OFF'}
        </span>
      </button>

      <div>
        <div className="flex justify-between font-mono text-[8.5px] tracking-[0.1em] text-slate-400">
          <span>BRUSH RADIUS</span>
          <span className="font-semibold text-red-200">{brushRadius} m</span>
        </div>
        <input
          type="range"
          min={500}
          max={3000}
          step={50}
          value={brushRadius}
          onChange={(e) => onBrushRadius(Number(e.target.value))}
          className="hud-range range-alert"
          aria-label="Jammer brush radius"
        />
        <div className="flex justify-between font-mono text-[8px] text-slate-500">
          <span>500 m</span>
          <span>1.5 km</span>
          <span>3 km</span>
        </div>
      </div>

      {snap.jammers.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {snap.jammers.map((j, idx) => {
            const active = snap.selectedJammerId === j.id;
            return (
              <button
                key={j.id}
                type="button"
                onClick={() => simulation.selectJammer(j.id)}
                className={`rounded-md border px-1.5 py-1 font-mono text-[8.5px] tracking-wider transition ${
                  active
                    ? 'border-alert bg-alert/20 text-red-50'
                    : 'border-slate-700 bg-slate-950/50 text-slate-300 hover:border-alert/50'
                }`}
              >
                DOME {idx + 1} · {Math.round(j.radius)}m
              </button>
            );
          })}
        </div>
      )}

      {jam && (
        <div className="space-y-2 rounded-lg border border-alert/40 bg-red-950/20 p-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[8.5px] tracking-[0.08em] text-red-200">
              SELECTED DOME · GRID {Math.round(jam.x)} / {Math.round(jam.z)}
            </span>
            <button
              type="button"
              onClick={() => simulation.removeJammer(jam.id)}
              className="rounded-md border border-alert/50 p-1 text-red-200 transition hover:bg-alert/25"
              title="Remove selected dome"
            >
              <Trash2 size={12} />
            </button>
          </div>
          <div>
            <div className="flex justify-between font-mono text-[8.5px] tracking-[0.1em] text-slate-400">
              <span>DOME RADIUS</span>
              <span className="font-semibold text-red-200">{Math.round(jam.radius)} m</span>
            </div>
            <input
              type="range"
              min={500}
              max={3000}
              step={50}
              value={Math.round(jam.radius)}
              onChange={(e) => simulation.updateJammerRadius(jam.id, Number(e.target.value))}
              className="hud-range range-alert"
              aria-label="Selected jammer radius"
            />
          </div>
          <button
            type="button"
            onClick={() => simulation.clearJammers()}
            className="w-full rounded-md border border-slate-600/60 py-1 font-mono text-[8.5px] tracking-[0.12em] text-slate-300 transition hover:border-alert/60 hover:text-red-200"
          >
            CLEAR ALL DOMES
          </button>
        </div>
      )}

      {snap.jammers.length === 0 && (
        <div className="font-mono text-[8.5px] leading-snug text-slate-500">
          No EW domes. Toggle the brush and click terrain, or press DROP JAMMER.
        </div>
      )}
    </div>
  );
}

function ThreatLog({ threats }: { threats: ThreatEvent[] }) {
  const list = [...threats].reverse();
  return (
    <div className="hud-scroll max-h-[148px] space-y-1.5 overflow-y-auto pr-1">
      {list.length === 0 && (
        <div className="font-mono text-[9px] tracking-wider text-slate-500">NO THREATS LOGGED</div>
      )}
      {list.map((t) => {
        const color =
          t.severity === 'critical'
            ? 'border-alert/70 text-red-200'
            : t.severity === 'warn'
              ? 'border-warn/60 text-amber-200'
              : t.severity === 'success'
                ? 'border-astra/50 text-astra'
                : 'border-slate-600/60 text-slate-300';
        return (
          <div
            key={t.id}
            className={`rounded-md border-l-2 bg-slate-950/40 px-2 py-1.5 ${color}`}
          >
            <div className="flex items-center justify-between gap-2 font-mono text-[9px] tracking-[0.08em]">
              <span className="font-semibold">{t.title}</span>
              <span className="shrink-0 text-slate-500">T+{fmtClock(t.time)}</span>
            </div>
            <div className="mt-0.5 text-[10px] leading-snug text-slate-400">{t.detail}</div>
          </div>
        );
      })}
    </div>
  );
}

function RightPanel({
  snap,
  open,
  onOpen,
  onClose,
  brushRadius,
  onBrushRadius,
}: {
  snap: SimSnapshot;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  brushRadius: number;
  onBrushRadius: (radius: number) => void;
}) {
  if (!open) {
    return (
      <button
        type="button"
        onClick={onOpen}
        title="Open fusion and EW telemetry"
        className="glass pointer-events-auto absolute right-2 top-[108px] z-20 flex items-center gap-2 rounded-xl px-3 py-2 font-mono text-[10px] tracking-[0.14em] text-astra lg:top-[68px]"
      >
        <ChevronLeft size={14} /> TELEMETRY <Activity size={14} />
      </button>
    );
  }

  return (
    <aside className="glass pointer-events-auto absolute right-2 top-[108px] z-20 flex max-h-[calc(100vh-200px)] w-[336px] flex-col overflow-hidden rounded-2xl hud-panel-width lg:top-[68px] lg:max-h-[calc(100vh-178px)]">
      <div className="flex items-center justify-between border-b border-slate-700/50 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <Activity size={15} className="text-astra" />
          <div>
            <div className="font-mono text-[11px] font-semibold tracking-[0.16em] text-slate-100">
              FUSION &amp; EW TELEMETRY
            </div>
            <div className="hud-label mt-0.5">
              {snap.selectedVehicle.callsign} · {snap.selectedVehicle.statusLabel}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          title="Collapse telemetry panel"
        >
          <ChevronRight size={15} />
        </button>
      </div>

      <div className="hud-scroll flex-1 space-y-2.5 overflow-y-auto p-3">
        <section>
          <SectionTitle
            icon={<Activity size={12} />}
            title="DRIFT ERROR COMPARISON"
            right={`${snap.selectedVehicle.callsign} · RAW vs EKF`}
          />
          <DriftChart data={snap.chart} />
        </section>

        <SectionDivider />

        <section>
          <SectionTitle icon={<Gauge size={12} />} title="MAHALANOBIS GUARD" right="GATE 18σ" />
          <MahalanobisGauge vehicle={snap.selectedVehicle} />
        </section>

        <SectionDivider />

        <section>
          <SectionTitle
            icon={<Radar size={12} />}
            title="EW JAMMER BRUSH"
            right={`${snap.jammers.length} DOME${snap.jammers.length === 1 ? '' : 'S'}`}
          />
          <JammerSection snap={snap} brushRadius={brushRadius} onBrushRadius={onBrushRadius} />
        </section>

        <SectionDivider />

        <section>
          <SectionTitle
            icon={<ShieldAlert size={12} />}
            title="EW THREAT LOG"
            right={`${snap.threats.length} EVENTS`}
          />
          <ThreatLog threats={snap.threats} />
        </section>
      </div>
    </aside>
  );
}

/* -------------------------------------------------------------------------- */
/* Bottom bar                                                                 */
/* -------------------------------------------------------------------------- */

function BottomBar({
  snap,
  packetOpen,
  onTogglePacket,
}: {
  snap: SimSnapshot;
  packetOpen: boolean;
  onTogglePacket: () => void;
}) {
  const live = snap.liveImuMode === 'live';
  const handleImu = () => {
    if (live) simulation.disableLiveImu();
    else void simulation.enableLiveImu().catch(() => undefined);
  };

  return (
    <footer className="glass pointer-events-auto absolute bottom-2 left-1/2 z-30 flex max-w-[calc(100vw-16px)] flex-wrap items-center justify-center gap-1.5 rounded-2xl px-2.5 py-2">
      <button
        type="button"
        onClick={() => simulation.setPlaying(!snap.playing)}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-astra/50 bg-astra/10 text-astra shadow-glow transition hover:bg-astra/20"
        title={snap.playing ? 'Pause simulation' : 'Resume simulation'}
      >
        {snap.playing ? <Pause size={15} /> : <Play size={15} className="translate-x-[1px]" />}
      </button>

      <div className="flex w-[124px] flex-col px-1">
        <div className="flex justify-between font-mono text-[8.5px] tracking-[0.1em] text-slate-400">
          <span>TIME SCALE</span>
          <span className="font-semibold text-astra">×{snap.timeScale.toFixed(1)}</span>
        </div>
        <input
          type="range"
          min={0.5}
          max={4}
          step={0.1}
          value={snap.timeScale}
          onChange={(e) => simulation.setTimeScale(Number(e.target.value))}
          className="hud-range"
          aria-label="Simulation time scale"
        />
      </div>

      <span className="mx-0.5 hidden h-7 w-px bg-slate-700/70 sm:block" />

      {/* Camera presets */}
      <div className="flex items-center gap-1">
        <ToolButton
          active={snap.cameraMode === 'orbit' && !snap.splitMode}
          disabled={snap.splitMode}
          onClick={() => simulation.setCameraMode('orbit')}
          icon={<Compass size={13} />}
          label={
            <>
              <span className="xl:hidden">ORBIT</span>
              <span className="hidden xl:inline">TACTICAL ORBIT</span>
            </>
          }
          title="Tactical orbit camera"
        />
        <ToolButton
          active={snap.cameraMode === 'chase' && !snap.splitMode}
          disabled={snap.splitMode}
          onClick={() => simulation.setCameraMode('chase')}
          icon={<Navigation size={13} />}
          label={
            <>
              <span className="xl:hidden">CHASE</span>
              <span className="hidden xl:inline">CHASE CAM</span>
            </>
          }
          title="Chase camera behind the selected vehicle"
        />
        <ToolButton
          active={snap.cameraMode === 'top' && !snap.splitMode}
          disabled={snap.splitMode}
          onClick={() => simulation.setCameraMode('top')}
          icon={<Map size={13} />}
          label={
            <>
              <span className="xl:hidden">TOP</span>
              <span className="hidden xl:inline">TOP-DOWN MAP</span>
            </>
          }
          title="Top-down tactical map"
        />
      </div>

      <span className="mx-0.5 hidden h-7 w-px bg-slate-700/70 sm:block" />

      <ToolButton
        active={snap.splitMode}
        onClick={() => simulation.setSplitMode(!snap.splitMode)}
        icon={<Columns2 size={13} />}
        label="GPS vs ASTRAVA"
        title="Split comparison: standard GPS (left) vs ASTRAVA EKF fusion (right)"
      />
      <ToolButton
        active={snap.contour}
        onClick={() => simulation.setContour(!snap.contour)}
        icon={<Layers size={13} />}
        label="CONTOUR"
        title="Toggle terrain contour wireframe"
      />
      <ToolButton
        active={snap.gapTestActive}
        tone="warn"
        onClick={() => simulation.injectGapTest()}
        icon={<MoveUpRight size={13} />}
        label={snap.gapTestActive ? 'GAP DRILL' : 'GAP TEST'}
        title="Inject a convoy spacing drill"
      />
      <ToolButton
        active={live}
        tone="warn"
        onClick={handleImu}
        icon={<Smartphone size={13} />}
        label={live ? 'LIVE PHONE IMU' : 'SIMULATION'}
        title="Switch between simulated motion and live phone IMU (DeviceMotion + DeviceOrientation)"
      />
      <ToolButton
        active={packetOpen}
        onClick={onTogglePacket}
        icon={<Terminal size={13} />}
        label="PACKET INSPECTOR"
        title="Toggle the 24-byte binary packet inspector"
      />
    </footer>
  );
}

/* -------------------------------------------------------------------------- */
/* Overlay root                                                               */
/* -------------------------------------------------------------------------- */

export default function HudOverlay({ snap, brushRadius, onBrushRadius }: HudOverlayProps) {
  const [leftOpen, setLeftOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 900);
  const [rightOpen, setRightOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 900);
  const [packetOpen, setPacketOpen] = useState(false);
  const preSplit = useRef<{ left: boolean; right: boolean } | null>(null);
  const splitWasOn = useRef(false);

  // Split comparison needs clear views of both halves; restore panels on exit.
  useEffect(() => {
    if (snap.splitMode && !splitWasOn.current) {
      preSplit.current = { left: leftOpen, right: rightOpen };
      setLeftOpen(false);
      setRightOpen(false);
    } else if (!snap.splitMode && splitWasOn.current) {
      const saved = preSplit.current;
      if (saved) {
        setLeftOpen(saved.left);
        setRightOpen(saved.right);
      }
      preSplit.current = null;
    }
    splitWasOn.current = snap.splitMode;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap.splitMode]);

  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      <TopBar snap={snap} brushRadius={brushRadius} />
      <AlertStack alerts={snap.alerts} />

      <ConvoyPanel
        snap={snap}
        open={leftOpen}
        onOpen={() => setLeftOpen(true)}
        onClose={() => setLeftOpen(false)}
      />

      <RightPanel
        snap={snap}
        open={rightOpen}
        onOpen={() => setRightOpen(true)}
        onClose={() => setRightOpen(false)}
        brushRadius={brushRadius}
        onBrushRadius={onBrushRadius}
      />

      {snap.jammerMode && !rightOpen && (
        <button
          type="button"
          onClick={() => simulation.setJammerMode(false)}
          className="glass pointer-events-auto absolute right-2 top-[108px] z-20 flex items-center gap-2 rounded-xl border-alert/60 px-3 py-2 font-mono text-[9.5px] tracking-[0.1em] text-red-100 lg:top-[68px]"
          title="Click terrain to deploy a dome. Click here to switch the brush off."
        >
          <Radar size={13} /> BRUSH ON · {brushRadius} m · CLICK TERRAIN <X size={12} />
        </button>
      )}

      {packetOpen && <PacketInspector snap={snap} onClose={() => setPacketOpen(false)} />}

      <BottomBar
        snap={snap}
        packetOpen={packetOpen}
        onTogglePacket={() => setPacketOpen((v) => !v)}
      />
    </div>
  );
}
