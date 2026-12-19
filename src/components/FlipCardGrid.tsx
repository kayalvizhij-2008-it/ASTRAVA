import { useState } from 'react';
import { Activity, Mountain, Radio, Route, ShieldAlert, Zap } from 'lucide-react';

interface CapabilityCard {
  id: string;
  title: string;
  subtitle: string;
  icon: typeof Activity;
  badge: string;
  math: string;
  detail: string;
}

const CAPABILITIES: CapabilityCard[] = [
  {
    id: 'ekf',
    title: 'EKF Inertial Fusion',
    subtitle: 'Continuous 6-DOF dead-reckoning with Zero-Velocity Updates.',
    icon: Activity,
    badge: '< 1.2% Drift',
    math: 'x̂_k = F_k x̂_{k-1} + B_k u_k  |  P_k = F_k P_{k-1} F_kᵀ + Q_k',
    detail: 'Fuses accelerometer, gyro & non-holonomic wheel constraints to hold convoy truth through total GPS blackout.',
  },
  {
    id: 'spoof',
    title: 'Mahalanobis Spoof Guard',
    subtitle: 'Instant statistical quarantine of hostile GPS teleportation.',
    icon: ShieldAlert,
    badge: '< 100ms Lockout',
    math: 'd_M = √((z_GPS − Hx̂)ᵀ S⁻¹ (z_GPS − Hx̂)) > 10σ',
    detail: 'Detects divergence between satellite fixes and IMU physics, locking out spoofed coordinates before steering corrupts.',
  },
  {
    id: 'jammer',
    title: 'Interactive EW Jammer Brush',
    subtitle: 'God-mode terrain jamming domes from 500m to 3km radius.',
    icon: Zap,
    badge: '500m – 3km',
    math: 'SNR_eff = P_tx − L_path(d) − J_EW(r ≤ R_dome)',
    detail: 'Drop live electronic warfare domes anywhere on the alpine pass to stress-test convoy survival in real time.',
  },
  {
    id: 'packet',
    title: '24-Byte Binary Mesh Sync',
    subtitle: 'Ultra-compact hex frames engineered for VHF/UHF/LoRa links.',
    icon: Radio,
    badge: '24 Bytes / Frame',
    math: '0x0A 0x3F [ID:1B][X:4B][Z:4B][HDG:2B][SPD:2B][FLAGS:1B][CRC:2B]',
    detail: 'Survives up to 90% packet loss with deterministic state interpolation across all 5 convoy vehicles.',
  },
  {
    id: 'gap',
    title: 'Convoy Gap-Break Engine',
    subtitle: '3D Euclidean & road-arc spacing monitor with catch-up advisor.',
    icon: Route,
    badge: '350m Threshold',
    math: 'Δs_i = ∫ ||p_i(s) − p_{i-1}(s)|| ds  >  s_max',
    detail: 'Flags broken formation links in Sunset Orange and computes safe catch-up velocity for trailing vehicles.',
  },
  {
    id: 'offline',
    title: 'Zero-Hardware Offline Twin',
    subtitle: 'Procedural multi-octave terrain running 100% locally in browser.',
    icon: Mountain,
    badge: '₹0 / Vehicle',
    math: 'h(x, z) = Σ_n A_n · noise(f_n x, f_n z)',
    detail: 'Zero cloud, zero cellular, zero new hardware. Launches straight into a 60 FPS tactical twin.',
  },
];

export default function FlipCardGrid() {
  const [flippedId, setFlippedId] = useState<string | null>(null);

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
      {CAPABILITIES.map((card) => {
        const Icon = card.icon;
        const isFlipped = flippedId === card.id;
        return (
          <div
            key={card.id}
            role="button"
            tabIndex={0}
            onClick={() => setFlippedId(isFlipped ? null : card.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setFlippedId(isFlipped ? null : card.id);
              }
            }}
            className={`flip-card flip-perspective h-[250px] cursor-pointer ${isFlipped ? 'is-flipped' : ''}`}
          >
            <div className="flip-inner">
              {/* Front Face */}
              <div className="flip-face glass flex flex-col justify-between overflow-hidden rounded-2xl p-6">
                <div
                  className="absolute inset-x-0 top-0 h-1"
                  style={{ background: 'linear-gradient(90deg, #EC4899 0%, #F97316 100%)' }}
                />
                <div className="flex items-start justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#3B0D5E]/8 text-[#3B0D5E]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-full border border-[#EC4899]/25 bg-[#EC4899]/10 px-2.5 py-1 font-mono text-[10px] font-semibold text-[#DB2777]">
                    {card.badge}
                  </span>
                </div>
                <div>
                  <h3 className="text-lg font-bold tracking-tight text-[#1E0735]">{card.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#374151]">{card.subtitle}</p>
                </div>
                <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#3B0D5E]/60">
                  Hover or tap for math →
                </div>
              </div>

              {/* Back Face */}
              <div
                className="flip-face flip-back flex flex-col justify-between rounded-2xl p-6 text-white shadow-xl"
                style={{
                  background: 'linear-gradient(145deg, #2D0A4E 0%, #3B0D5E 65%, #581C87 100%)',
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#EC4899]">
                    {card.title}
                  </span>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-[10px] text-[#F97316]">
                    {card.badge}
                  </span>
                </div>
                <div className="rounded-xl border border-white/15 bg-black/25 p-3 font-mono text-[11px] leading-relaxed text-pink-200">
                  {card.math}
                </div>
                <p className="text-xs leading-relaxed text-purple-100/90">{card.detail}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
