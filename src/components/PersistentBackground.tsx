export default function PersistentBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#FFFFFF]"
    >
      {/* Ultra-soft lavender base wash */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(1200px 700px at 85% 10%, rgba(250, 248, 252, 0.95) 0%, rgba(255, 255, 255, 0.6) 60%, transparent 100%)',
        }}
      />

      {/* Tactical grid in ultra-light eggplant */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(59, 13, 94, 0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(59, 13, 94, 0.04) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
        }}
      />

      {/* Subtle SVG Topographic Contour Lines */}
      <svg
        className="absolute inset-0 h-full w-full opacity-70"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <g stroke="rgba(59, 13, 94, 0.05)" strokeWidth="1.2">
          <path d="M-80 180 C 220 90, 420 260, 740 160 C 1020 75, 1220 220, 1520 120" />
          <path d="M-80 260 C 240 170, 460 340, 760 230 C 1050 130, 1240 290, 1520 190" />
          <path d="M-80 350 C 260 250, 500 420, 790 310 C 1070 210, 1260 360, 1520 270" />
          <path d="M-80 560 C 210 470, 480 650, 810 530 C 1080 430, 1260 580, 1520 490" />
          <path d="M-80 660 C 240 570, 510 740, 840 620 C 1110 520, 1290 660, 1520 580" />
          <path d="M-80 760 C 270 670, 540 830, 870 710 C 1140 610, 1320 750, 1520 670" />
        </g>
      </svg>

      {/* Slowly drifting ambient radial glow orbs in translucent Pink & Sunset Orange */}
      <div
        className="animate-floatOrb absolute -left-32 top-[-8%] h-[520px] w-[520px] rounded-full blur-3xl"
        style={{
          background: 'radial-gradient(circle, rgba(236, 72, 153, 0.09) 0%, rgba(236, 72, 153, 0) 70%)',
        }}
      />
      <div
        className="animate-floatOrb absolute -right-24 bottom-[-10%] h-[560px] w-[560px] rounded-full blur-3xl"
        style={{
          animationDelay: '-6s',
          background: 'radial-gradient(circle, rgba(249, 115, 22, 0.08) 0%, rgba(249, 115, 22, 0) 70%)',
        }}
      />
    </div>
  );
}
