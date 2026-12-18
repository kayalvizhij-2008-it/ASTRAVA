import { useState } from 'react';
import { ChevronDown, Radio, Terminal } from 'lucide-react';
import { simulation, type SimSnapshot } from '../../engine/simulation';
import type { PacketRecord } from '../../engine/packetSim';

function fmtTime(t: number): string {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function reasonStyle(p: PacketRecord): string {
  if (p.delivered) return 'border-astra/50 bg-astra/10 text-astra';
  if (p.reason === 'RANGE') return 'border-warn/60 bg-warn/10 text-amber-200';
  return 'border-alert/60 bg-alert/15 text-red-200';
}

function reasonLabel(p: PacketRecord): string {
  if (p.delivered) return 'DELIVERED';
  if (p.reason === 'RANGE') return 'RANGE REJECT';
  return 'PACKET LOSS';
}

export function PacketInspector({ snap, onClose }: { snap: SimSnapshot; onClose: () => void }) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const latest = snap.packets[snap.packets.length - 1];
  const chosen = snap.packets.find((p) => p.id === pickedId) ?? latest;
  const log = [...snap.packets].reverse();
  const bytes = chosen ? Array.from(chosen.bytes) : [];
  const stats = snap.packetStats;

  return (
    <section className="glass scanlines pointer-events-auto absolute bottom-[100px] left-1/2 z-30 w-[min(1000px,calc(100vw-16px))] -translate-x-1/2 overflow-hidden rounded-2xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/50 px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md border border-astra/40 bg-astra/10 text-astra">
            <Terminal size={13} />
          </span>
          <div>
            <div className="font-mono text-[11px] font-semibold tracking-[0.14em] text-slate-100">
              VIRTUAL TACTICAL RADIO · 24-BYTE PACKET INSPECTOR
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[9px] tracking-wider text-slate-400">
              <span>SENT <b className="text-slate-200">{stats.sent}</b></span>
              <span>DELIVERED <b className="text-astra">{stats.delivered}</b></span>
              <span>LOST <b className="text-red-300">{stats.lost}</b></span>
              <span>LOSS <b className="text-amber-200">{stats.lossPct.toFixed(1)}%</b></span>
              <span>RANGE <b className="text-amber-200">{stats.rangeRejects}</b></span>
              <span className="text-slate-500">2 Hz RING · CRC-8 · XOR MASK</span>
            </div>
          </div>
        </div>
        <button
          onClick={onClose}
          className="rounded-md border border-slate-700/60 p-1.5 text-slate-300 transition hover:border-astra/50 hover:text-astra"
          title="Collapse packet inspector"
        >
          <ChevronDown size={14} />
        </button>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 gap-x-5 gap-y-1 border-b border-slate-700/50 px-3 py-2 sm:grid-cols-2">
        <label className="block">
          <div className="flex justify-between">
            <span className="hud-label">PACKET LOSS</span>
            <span className="font-mono text-[10px] font-semibold text-amber-200">
              {Math.round(snap.packetLossPct)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={90}
            step={1}
            value={snap.packetLossPct}
            onChange={(e) => simulation.setPacketLoss(Number(e.target.value))}
            className="hud-range range-warn"
            aria-label="Packet loss percent"
          />
        </label>
        <label className="block">
          <div className="flex justify-between">
            <span className="hud-label">RADIO RANGE</span>
            <span className="font-mono text-[10px] font-semibold text-astra">
              {Math.round(snap.radioRange)} m
            </span>
          </div>
          <input
            type="range"
            min={200}
            max={4000}
            step={50}
            value={snap.radioRange}
            onChange={(e) => simulation.setRadioRange(Number(e.target.value))}
            className="hud-range"
            aria-label="Radio range in metres"
          />
        </label>
      </div>

      {/* Body */}
      <div className="grid max-h-[230px] grid-cols-1 gap-3 overflow-y-auto p-3 hud-scroll md:grid-cols-[1.15fr_0.85fr] md:overflow-hidden">
        {/* Selected frame */}
        <div className="min-w-0">
          {chosen ? (
            <>
              <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[9.5px] tracking-wider text-slate-300">
                <span className="flex items-center gap-1 text-astra">
                  <Radio size={11} /> NODE {String(chosen.fromNode).padStart(2, '0')} → NODE{' '}
                  {String(chosen.toNode).padStart(2, '0')}
                </span>
                <span>{chosen.from} → {chosen.to}</span>
                <span className="text-slate-500">SEQ #{chosen.seq}</span>
                <span className="text-slate-500">T+{fmtTime(chosen.simTime)}</span>
                <span className={`rounded border px-1.5 py-0.5 text-[8.5px] font-semibold ${reasonStyle(chosen)}`}>
                  {reasonLabel(chosen)}
                </span>
                <span className="text-slate-500">{Math.round(chosen.distance)} m</span>
              </div>

              <div className="grid grid-cols-8 gap-1 sm:grid-cols-12">
                {bytes.map((b, i) => {
                  const isSync = i === 0;
                  const isHeader = i === 1 || i === 2 || i === 3;
                  const isCrc = i === 23;
                  const isMasked = i >= 4 && i <= 22;
                  const hex = b.toString(16).toUpperCase().padStart(2, '0');
                  const color = isSync
                    ? 'text-astra'
                    : isCrc
                      ? 'text-amber-300'
                      : isMasked
                        ? 'text-violet-200'
                        : isHeader
                          ? 'text-slate-200'
                          : 'text-slate-200';
                  const border = isSync
                    ? 'border-astra/60 bg-astra/[0.08]'
                    : isCrc
                      ? 'border-warn/60 bg-warn/[0.08]'
                      : 'border-slate-700/50';
                  return (
                    <div key={i} className={`byte-cell ${border}`} title={`Byte ${i}: 0x${hex}`}>
                      <span className={`text-[11px] font-semibold ${color}`}>{hex}</span>
                      <span className="text-[7px] text-slate-600">{String(i).padStart(2, '0')}</span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-2 rounded-md border border-slate-700/50 bg-slate-950/60 px-2 py-1.5 font-mono text-[9px] leading-relaxed text-slate-300 break-all">
                <span className="text-slate-500">0x</span>
                {chosen.hex.replace(/0x/g, '').trim().split(' ').join(' 0x')}
                <span className="ml-2 text-astra">— 24B</span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[8px] tracking-wider text-slate-500">
                <span><span className="text-astra">■</span> SYNC 0xAA</span>
                <span><span className="text-slate-300">■</span> HEADER</span>
                <span><span className="text-violet-300">■</span> XOR-MASKED PAYLOAD</span>
                <span><span className="text-amber-300">■</span> CRC-8</span>
              </div>
            </>
          ) : (
            <div className="flex h-full min-h-[120px] items-center justify-center font-mono text-[10px] tracking-wider text-slate-500">
              AWAITING FIRST BEACON FRAME…
            </div>
          )}
        </div>

        {/* Frame log */}
        <div className="hud-scroll min-h-[110px] space-y-1 overflow-y-auto pr-1 md:max-h-[196px]">
          {log.length === 0 && (
            <div className="font-mono text-[9px] text-slate-500">NO FRAMES TRANSMITTED YET</div>
          )}
          {log.map((p) => {
            const active = chosen?.id === p.id;
            return (
              <button
                key={p.id}
                onClick={() => setPickedId(p.id)}
                title={p.hex}
                className={`block w-full rounded-md border px-2 py-1 text-left font-mono transition ${
                  active
                    ? 'border-astra/50 bg-astra/[0.07]'
                    : 'border-slate-800/80 bg-slate-950/40 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[8.5px] tracking-wider">
                  <span className="text-slate-400">
                    T+{p.simTime.toFixed(2)}s · {String(p.fromNode).padStart(2, '0')}→
                    {String(p.toNode).padStart(2, '0')} · #{p.seq}
                  </span>
                  <span className={p.delivered ? 'text-astra' : p.reason === 'RANGE' ? 'text-amber-300' : 'text-red-300'}>
                    {p.delivered ? 'OK' : p.reason}
                  </span>
                </div>
                <div className="truncate text-[8.5px] text-slate-500">{p.hex}</div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
