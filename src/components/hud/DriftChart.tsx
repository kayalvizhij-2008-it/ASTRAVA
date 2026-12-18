import type { ChartPoint } from '../../engine/simulation';

const W = 320;
const H = 132;
const PAD_L = 34;
const PAD_R = 10;
const PAD_T = 10;
const PAD_B = 20;

const SERIES = [
  { key: 'rawDrift' as const, color: '#ef4444', label: 'RAW DRIFT' },
  { key: 'gpsError' as const, color: '#f59e0b', label: 'GPS ERROR' },
  { key: 'ekfError' as const, color: '#00f5d4', label: 'EKF ERROR' },
];

function fmtMeters(v: number): string {
  if (v < 10) return `${v.toFixed(1)} m`;
  if (v < 1000) return `${Math.round(v)} m`;
  return `${(v / 1000).toFixed(2)} km`;
}

export function DriftChart({ data }: { data: ChartPoint[] }) {
  const latest = data[data.length - 1];
  const maxValue = Math.max(
    50,
    ...data.map((d) => Math.max(d.rawDrift, d.ekfError, d.gpsError)),
  );
  const logMax = Math.log10(1 + maxValue);

  const x = (i: number) =>
    PAD_L + (i / Math.max(1, data.length - 1)) * (W - PAD_L - PAD_R);
  const y = (value: number) =>
    PAD_T + (1 - Math.log10(1 + Math.max(0, value)) / logMax) * (H - PAD_T - PAD_B);

  const ticks = [0, 10, 100, 1000, 3000].filter((v) => v === 0 || v <= maxValue * 1.05);
  const span = data.length > 1 ? data[data.length - 1].t - data[0].t : 0;

  return (
    <div>
      <div className="mb-1.5 grid grid-cols-3 gap-1">
        {SERIES.map((s) => (
          <div
            key={s.key}
            className="rounded-md border border-slate-700/50 bg-slate-950/40 px-1.5 py-1"
          >
            <div className="flex items-center gap-1 whitespace-nowrap font-mono text-[8.5px] tracking-[0.08em] text-slate-400">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: s.color }} />
              {s.label}
            </div>
            <div className="font-mono text-[13px] font-semibold" style={{ color: s.color }}>
              {latest ? fmtMeters(latest[s.key]) : '—'}
            </div>
          </div>
        ))}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label="Drift error comparison chart"
      >
        <defs>
          <linearGradient id="ekfFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#00f5d4" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#00f5d4" stopOpacity="0" />
          </linearGradient>
        </defs>

        {ticks.map((tick) => {
          const ty = y(tick);
          return (
            <g key={tick}>
              <line
                x1={PAD_L}
                x2={W - PAD_R}
                y1={ty}
                y2={ty}
                stroke="rgba(148,178,204,0.14)"
                strokeDasharray="2 4"
              />
              <text
                x={PAD_L - 5}
                y={ty + 3}
                textAnchor="end"
                fontSize="8"
                fill="rgba(148,178,204,0.7)"
                fontFamily="ui-monospace, Menlo, monospace"
              >
                {tick >= 1000 ? `${tick / 1000}k` : tick}
              </text>
            </g>
          );
        })}

        {[0.25, 0.5, 0.75].map((f) => (
          <line
            key={f}
            x1={PAD_L + f * (W - PAD_L - PAD_R)}
            x2={PAD_L + f * (W - PAD_L - PAD_R)}
            y1={PAD_T}
            y2={H - PAD_B}
            stroke="rgba(148,178,204,0.08)"
          />
        ))}

        {data.length > 1 &&
          SERIES.map((s) => {
            if (s.key === 'ekfError') {
              const area = `${data
                .map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(d[s.key]).toFixed(1)}`)
                .join(' ')} L${x(data.length - 1).toFixed(1)},${H - PAD_B} L${PAD_L},${
                H - PAD_B
              } Z`;
              return <path key={`${s.key}-area`} d={area} fill="url(#ekfFill)" />;
            }
            return null;
          })}

        {data.length > 1 &&
          SERIES.map((s) => {
            const points = data
              .map((d, i) => `${x(i).toFixed(1)},${y(d[s.key]).toFixed(1)}`)
              .join(' ');
            return (
              <polyline
                key={s.key}
                points={points}
                fill="none"
                stroke={s.color}
                strokeWidth={s.key === 'ekfError' ? 1.9 : 1.4}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            );
          })}

        {data.length > 1 &&
          SERIES.map((s) => {
            const last = data[data.length - 1];
            const cx = x(data.length - 1);
            const cy = y(last[s.key]);
            return (
              <g key={`${s.key}-dot`}>
                <circle cx={cx} cy={cy} r={3.4} fill={s.color} opacity={0.25} />
                <circle cx={cx} cy={cy} r={1.7} fill={s.color} />
              </g>
            );
          })}

        {data.length < 2 && (
          <text
            x={W / 2}
            y={H / 2}
            textAnchor="middle"
            fontSize="9"
            fill="rgba(148,178,204,0.65)"
            fontFamily="ui-monospace, Menlo, monospace"
          >
            COLLECTING TELEMETRY…
          </text>
        )}

        <text
          x={PAD_L}
          y={H - 6}
          fontSize="8"
          fill="rgba(148,178,204,0.6)"
          fontFamily="ui-monospace, Menlo, monospace"
        >
          {span > 1 ? `-${Math.round(span)}s` : 'T+0'}
        </text>
        <text
          x={W - PAD_R}
          y={H - 6}
          textAnchor="end"
          fontSize="8"
          fill="rgba(0,245,212,0.75)"
          fontFamily="ui-monospace, Menlo, monospace"
        >
          NOW
        </text>
      </svg>
      <div className="mt-0.5 text-right font-mono text-[8.5px] tracking-[0.12em] text-slate-500">
        LOG SCALE · METRES ERROR
      </div>
    </div>
  );
}
