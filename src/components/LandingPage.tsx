import { ArrowRight, CheckCircle2, Compass, ShieldCheck, XCircle } from 'lucide-react';
import FlipCardGrid from './FlipCardGrid';
import Hero3DScene from './Hero3DScene';
import MissionTimeline from './MissionTimeline';

interface LandingPageProps {
  onLaunchTwin: () => void;
}

const COMPARISON_ROWS = [
  {
    feature: 'Offline Mountain Operation',
    gmaps: false,
    fleetGps: false,
    ringLaser: true,
    astrava: true,
  },
  {
    feature: 'EW Jamming Survival',
    gmaps: false,
    fleetGps: false,
    ringLaser: true,
    astrava: true,
  },
  {
    feature: 'GPS Spoofing Quarantine (<100ms)',
    gmaps: false,
    fleetGps: false,
    ringLaser: 'Partial',
    astrava: true,
  },
  {
    feature: '24-Byte Convoy Mesh Sync',
    gmaps: false,
    fleetGps: false,
    ringLaser: false,
    astrava: true,
  },
  {
    feature: 'Cost per Vehicle',
    gmaps: 'Free (Fails)',
    fleetGps: '₹15k+',
    ringLaser: '₹10L – ₹50L+',
    astrava: '₹0 (Pure Software)',
  },
];

export default function LandingPage({ onLaunchTwin }: LandingPageProps) {
  return (
    <div className="relative z-10 min-h-screen text-[#1E0735]">
      {/* Sticky Glassmorphic Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#3B0D5E]/10 bg-white/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <a href="#overview" className="flex items-center gap-2.5">
            <div className="signature-gradient flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-md">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-[#2D0A4E]">ASTRAVA</span>
              <span className="ml-2 hidden rounded-full border border-[#EC4899]/30 bg-[#EC4899]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#DB2777] sm:inline-block">
                INNERVE 11.0
              </span>
            </div>
          </a>

          <nav className="hidden items-center gap-7 text-sm font-medium text-[#5B4B6B] md:flex">
            <a href="#overview" className="transition-colors hover:text-[#2D0A4E]">
              Overview
            </a>
            <a href="#capabilities" className="transition-colors hover:text-[#2D0A4E]">
              Capabilities
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-[#2D0A4E]">
              How It Works
            </a>
            <button
              type="button"
              onClick={onLaunchTwin}
              className="transition-colors hover:text-[#EC4899]"
            >
              Live Twin
            </button>
          </nav>

          <button
            type="button"
            onClick={onLaunchTwin}
            className="signature-gradient inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white shadow-md transition-transform hover:scale-[1.03] sm:px-5 sm:text-sm"
          >
            Launch 3D Twin
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <section id="overview" className="mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 lg:px-8 lg:pt-16">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#3B0D5E]/15 bg-[#FAF8FC] px-3.5 py-1.5 font-mono text-[11px] font-semibold text-[#3B0D5E]">
              <span className="h-2 w-2 rounded-full bg-[#F97316]" />
              Innerve 11.0 • Defence Systems • 100% Pure Software
            </div>

            <h1 className="mt-5 text-4xl font-extrabold leading-[1.1] tracking-tight text-[#1E0735] sm:text-5xl lg:text-[3.35rem]">
              When Satellites Lie &amp; Towers Die,{' '}
              <span className="signature-text">Physics Guides the Convoy Home.</span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#5B4B6B] sm:text-lg">
              Zero-GPS, Zero-Cellular 3D Tactical Digital Twin powered by Extended Kalman Filter
              inertial fusion, Mahalanobis spoofing defense, and 24-byte radio sync.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={onLaunchTwin}
                className="signature-gradient inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.03]"
              >
                Launch Live 3D Tactical Twin
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#how-it-works"
                className="inline-flex items-center gap-2 rounded-full border border-[#3B0D5E]/25 bg-white/80 px-6 py-3.5 text-sm font-semibold text-[#3B0D5E] transition-colors hover:border-[#3B0D5E] hover:bg-[#FAF8FC]"
              >
                Explore Mission Flow
              </a>
            </div>

            <div className="mt-8 grid max-w-lg grid-cols-3 gap-3">
              <div className="glass-soft rounded-xl px-3.5 py-3">
                <div className="font-mono text-xs font-bold text-[#2D0A4E]">₹0</div>
                <div className="mt-0.5 text-[11px] text-[#5B4B6B]">Hardware Cost</div>
              </div>
              <div className="glass-soft rounded-xl px-3.5 py-3">
                <div className="font-mono text-xs font-bold text-[#DB2777]">24 Bytes</div>
                <div className="mt-0.5 text-[11px] text-[#5B4B6B]">Per Radio Packet</div>
              </div>
              <div className="glass-soft rounded-xl px-3.5 py-3">
                <div className="font-mono text-xs font-bold text-[#EA580C]">&lt; 100ms</div>
                <div className="mt-0.5 text-[11px] text-[#5B4B6B]">Spoof Lockout</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="glass relative overflow-hidden rounded-3xl p-2">
              <div className="absolute left-5 top-4 z-10 flex items-center gap-2 rounded-full border border-[#3B0D5E]/15 bg-white/85 px-3 py-1 font-mono text-[10px] font-semibold text-[#3B0D5E]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#EC4899]" />
                LIVE HOLOGRAPHIC PASS · ZOJI LA
              </div>
              <Hero3DScene />
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities 3D Flipping Cards */}
      <section id="capabilities" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-10 max-w-2xl">
          <div className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#EC4899]">
            Core Capabilities
          </div>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-[#1E0735] sm:text-4xl">
            Six-Layer Pure-Software Survival Stack
          </h2>
          <p className="mt-2.5 text-base text-[#5B4B6B]">
            Hover or tap any capability card to inspect the underlying state-estimation math and
            tactical telemetry specs.
          </p>
        </div>
        <FlipCardGrid />
      </section>

      {/* Scroll-Reactive Mission Timeline */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-12 text-center">
          <div className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#F97316]">
            Mission Flow
          </div>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-[#1E0735] sm:text-4xl">
            How ASTRAVA Survives Total Blackout
          </h2>
        </div>
        <MissionTimeline />
      </section>

      {/* Comparison Matrix */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="glass overflow-hidden rounded-3xl p-6 sm:p-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#3B0D5E]">
                Why ASTRAVA Wins
              </div>
              <h2 className="mt-1 text-2xl font-extrabold text-[#1E0735] sm:text-3xl">
                Tactical Comparison Matrix
              </h2>
            </div>
            <button
              type="button"
              onClick={onLaunchTwin}
              className="signature-gradient inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold text-white shadow-md"
            >
              Test in Live 3D Twin
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#3B0D5E]/15 font-mono text-[11px] uppercase tracking-wider text-[#5B4B6B]">
                  <th className="py-3 pr-4">Capability</th>
                  <th className="px-4 py-3">Google / Offline Maps</th>
                  <th className="px-4 py-3">Standard Fleet GPS</th>
                  <th className="px-4 py-3">Military Ring-Laser INS</th>
                  <th className="rounded-t-xl bg-[#3B0D5E]/5 px-4 py-3 text-[#2D0A4E]">
                    ASTRAVA (100% Software)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3B0D5E]/10">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature} className="hover:bg-[#FAF8FC]/60">
                    <td className="py-3.5 pr-4 font-semibold text-[#1E0735]">{row.feature}</td>
                    {[row.gmaps, row.fleetGps, row.ringLaser, row.astrava].map((val, i) => (
                      <td
                        key={i}
                        className={`px-4 py-3.5 ${
                          i === 3 ? 'bg-[#3B0D5E]/5 font-semibold text-[#2D0A4E]' : 'text-[#5B4B6B]'
                        }`}
                      >
                        {val === true ? (
                          <CheckCircle2
                            className={`h-5 w-5 ${i === 3 ? 'text-[#EC4899]' : 'text-emerald-600'}`}
                          />
                        ) : val === false ? (
                          <XCircle className="h-5 w-5 text-slate-300" />
                        ) : (
                          <span>{val}</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#3B0D5E]/10 bg-white/70 py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs text-[#5B4B6B] sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 font-semibold text-[#2D0A4E]">
            <ShieldCheck className="h-4 w-4 text-[#EC4899]" />
            ASTRAVA — Zero-GPS Tactical Digital Twin · Innerve 11.0 (AIT Pune)
          </div>
          <div className="font-mono text-[11px]">
            100% Pure Software · Zero External Hardware · 60 FPS WebGL
          </div>
        </div>
      </footer>
    </div>
  );
}
