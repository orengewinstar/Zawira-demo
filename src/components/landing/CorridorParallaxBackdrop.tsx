import React, { useEffect, useState } from 'react';

export const CorridorParallaxBackdrop: React.FC = () => {
  const [scrollY, setScrollY] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        setScrollY(window.scrollY || 0);
        rafId = 0;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // Gentle clamped parallax translation (~0.12x scroll speed)
  const photoTranslateY = -Math.min(180, Math.round(scrollY * 0.12));
  const arcOffsetPrimary = Math.max(0, 220 - scrollY * 0.25);
  const arcOffsetSecondary = Math.max(0, 160 - scrollY * 0.18);
  const nodeDriftY = Math.min(32, scrollY * 0.03);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none bg-[#F7F5F0]"
    >
      {/* Layer A: Slow-Parallax High-Altitude Aerial Maritime Container Port Horizon */}
      <img
        src="https://images.unsplash.com/photo-1494412574643-ff11b0a5c1c3?auto=format&fit=crop&w=2200&q=80"
        alt=""
        loading="eager"
        className="absolute -top-8 left-0 w-full h-[128vh] object-cover object-center opacity-[0.22] grayscale-[35%] sepia-[22%] mix-blend-multiply will-change-transform"
        style={{
          transform: `translate3d(0, ${photoTranslateY}px, 0)`,
        }}
      />

      {/* Directional Warm Alabaster Veil — Crisp Left-Column Readability, Visible Maritime Right/Mid */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#F7F5F0]/92 via-[#F7F5F0]/64 to-[#F7F5F0]/22" />
      <div className="absolute inset-0 bg-gradient-to-b from-[#F7F5F0]/35 via-transparent to-[#F7F5F0]/75" />

      {/* Layer B: Scroll-Driven Afro-Asian Trade Meridian SVG */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full"
        style={{ transform: `translate3d(0, ${-nodeDriftY * 0.5}px, 0)` }}
      >
        {/* Subtle Architectural Meridian & Latitude Grid */}
        <g stroke="#18181B" strokeOpacity="0.07" strokeWidth="1" fill="none">
          <line x1="180" y1="0" x2="180" y2="900" />
          <line x1="480" y1="0" x2="480" y2="900" />
          <line x1="780" y1="0" x2="780" y2="900" />
          <line x1="1080" y1="0" x2="1080" y2="900" />
          <line x1="1320" y1="0" x2="1320" y2="900" />
          <line x1="0" y1="210" x2="1440" y2="210" />
          <line x1="0" y1="450" x2="1440" y2="450" />
          <line x1="0" y1="690" x2="1440" y2="690" />
          <circle cx="760" cy="460" r="320" strokeDasharray="3 7" />
          <circle cx="760" cy="460" r="520" strokeDasharray="2 9" />
        </g>

        {/* 3 Graceful Afro-Asian Trade Corridor Arcs (NBO/MBA -> DXB -> CAN/SZX) */}
        <g fill="none">
          <path
            d="M 270 650 Q 520 410 770 355"
            stroke="#0F5132"
            strokeOpacity="0.28"
            strokeWidth="1.75"
            strokeDasharray="6 6"
            strokeDashoffset={arcOffsetPrimary}
          />
          <path
            d="M 770 355 Q 1030 220 1275 305"
            stroke="#0F5132"
            strokeOpacity="0.28"
            strokeWidth="1.75"
            strokeDasharray="6 6"
            strokeDashoffset={arcOffsetSecondary}
          />
          <path
            d="M 270 650 Q 790 605 1275 305"
            stroke="#0F5132"
            strokeOpacity="0.18"
            strokeWidth="1.35"
            strokeDasharray="4 8"
            strokeDashoffset={arcOffsetPrimary * 0.7}
          />
        </g>

        {/* Corridor Micro-Nodes */}
        <g transform={`translate(0, ${nodeDriftY * 0.4})`}>
          {/* NBO / MBA */}
          <circle cx="270" cy="650" r="15" fill="#0F5132" fillOpacity="0.09" />
          <circle cx="270" cy="650" r="4.5" fill="#0F5132" fillOpacity="0.6" />
          <text
            x="288"
            y="654"
            fill="#18181B"
            fillOpacity="0.46"
            fontSize="10.5"
            fontFamily="JetBrains Mono, monospace"
            letterSpacing="0.08em"
          >
            NBO / MBA
          </text>

          {/* DXB */}
          <circle cx="770" cy="355" r="14" fill="#0F5132" fillOpacity="0.09" />
          <circle cx="770" cy="355" r="4.5" fill="#0F5132" fillOpacity="0.6" />
          <text
            x="786"
            y="359"
            fill="#18181B"
            fillOpacity="0.46"
            fontSize="10.5"
            fontFamily="JetBrains Mono, monospace"
            letterSpacing="0.08em"
          >
            DXB · VARA
          </text>

          {/* CAN / SZX */}
          <circle cx="1275" cy="305" r="15" fill="#0F5132" fillOpacity="0.09" />
          <circle cx="1275" cy="305" r="4.5" fill="#0F5132" fillOpacity="0.6" />
          <text
            x="1186"
            y="289"
            fill="#18181B"
            fillOpacity="0.46"
            fontSize="10.5"
            fontFamily="JetBrains Mono, monospace"
            letterSpacing="0.08em"
          >
            CAN / SZX
          </text>
        </g>
      </svg>
    </div>
  );
};