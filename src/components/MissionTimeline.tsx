import { useEffect, useRef, useState } from 'react';

interface Milestone {
  step: string;
  title: string;
  description: string;
  tag: string;
}

const MILESTONES: Milestone[] = [
  {
    step: '01',
    title: 'Signal Blackout',
    description:
      'An adversarial EW jamming dome blankets the Zoji La mountain pass. Satellite lock vanishes and cellular towers go dark.',
    tag: 'GPS LOST · EW ACTIVE',
  },
  {
    step: '02',
    title: 'IMU Dead-Reckoning',
    description:
      'ASTRAVA seamlessly switches to on-device 6-DOF accelerometer, gyroscope, and magnetometer fusion at 60 Hz with zero hardware.',
    tag: 'EKF FUSION ENGAGED',
  },
  {
    step: '03',
    title: 'ZUPT & Spoof Quarantine',
    description:
      'Zero-Velocity Updates clamp inertial drift while the Mahalanobis Guard rejects fake GPS jumps (>18σ) in under 100ms.',
    tag: 'MAHALANOBIS > 18σ',
  },
  {
    step: '04',
    title: '24-Byte Tactical Mesh',
    description:
      'Compact 24-byte encrypted binary frames synchronize all 5 convoy vehicles over narrowband VHF/UHF/LoRa links.',
    tag: '24B / PACKET SYNC',
  },
  {
    step: '05',
    title: 'Safe Extraction',
    description:
      'A glowing Pink EKF breadcrumb trail and Gap-Break spacing advisor guide the entire convoy safely out of the contested zone.',
    tag: 'CONVOY EXTRACTED',
  },
];

export default function MissionTimeline() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const viewH = window.innerHeight;
      const total = rect.height + viewH * 0.35;
      const current = viewH * 0.72 - rect.top;
      const pct = Math.max(0, Math.min(1, current / Math.max(1, total)));
      setProgress(pct);
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <div ref={containerRef} className="relative mx-auto max-w-4xl py-4">
      {/* Base Track */}
      <div className="absolute bottom-4 left-5 top-4 w-[3px] rounded-full bg-[#3B0D5E]/15 md:left-1/2 md:-translate-x-1/2" />

      {/* Dynamic Glowing Gradient Fill */}
      <div
        className="absolute left-5 top-4 w-[3px] rounded-full transition-[height] duration-150 ease-out md:left-1/2 md:-translate-x-1/2"
        style={{
          height: `calc(${(progress * 100).toFixed(1)}% - 16px)`,
          maxHeight: 'calc(100% - 32px)',
          background: 'linear-gradient(180deg, #3B0D5E 0%, #EC4899 55%, #F97316 100%)',
          boxShadow: '0 0 14px rgba(236, 72, 153, 0.45)',
        }}
      />

      <div className="space-y-10">
        {MILESTONES.map((item, idx) => {
          const threshold = idx / Math.max(1, MILESTONES.length - 1);
          const active = progress >= threshold * 0.88;
          const isLeft = idx % 2 === 0;

          return (
            <div
              key={item.step}
              className={`relative flex items-start md:items-center ${
                isLeft ? 'md:flex-row' : 'md:flex-row-reverse'
              }`}
            >
              {/* Node */}
              <div
                className={`absolute left-5 z-10 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full border-2 transition-all duration-300 md:left-1/2 ${
                  active
                    ? 'scale-110 border-white bg-[#F97316] shadow-[0_0_16px_rgba(249,115,22,0.65)]'
                    : 'border-[#3B0D5E]/30 bg-white'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    active ? 'bg-white' : 'bg-[#3B0D5E]/30'
                  }`}
                />
              </div>

              {/* Card */}
              <div
                className={`ml-12 w-full transition-all duration-500 md:ml-0 md:w-[calc(50%-2.25rem)] ${
                  active ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-65'
                }`}
              >
                <div className="glass rounded-2xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#EC4899]">
                      STEP {item.step}
                    </span>
                    <span className="rounded-full border border-[#3B0D5E]/15 bg-[#3B0D5E]/5 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#3B0D5E]">
                      {item.tag}
                    </span>
                  </div>
                  <h3 className="mt-2 text-lg font-bold text-[#1E0735]">{item.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#374151]">{item.description}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
