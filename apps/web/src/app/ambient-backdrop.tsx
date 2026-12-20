"use client";

/**
 *GPU-accelerated serene Islamic ambient background:
 * - Soft drifting golden aurora orbs
 * - Slowly rotating sacred geometric filigree medallions (zero stars)
 * - Gentle ascending golden light motes (نور)
 */
export function AmbientBackdrop() {
  const motes = [
    { left: "12%", delay: "0s", dur: "14s", size: 5 },
    { left: "26%", delay: "3.2s", dur: "17s", size: 4 },
    { left: "42%", delay: "1.5s", dur: "15s", size: 6 },
    { left: "58%", delay: "5.4s", dur: "18s", size: 4 },
    { left: "73%", delay: "2.1s", dur: "16s", size: 5 },
    { left: "86%", delay: "4.6s", dur: "13s", size: 4 },
    { left: "34%", delay: "7.8s", dur: "19s", size: 3 },
    { left: "66%", delay: "6.2s", dur: "15s", size: 5 },
  ];

  return (
    <div className="ambient-stage" aria-hidden="true">
      {/* Drifting soft luxury light clouds */}
      <div className="ambient-aurora ambient-aurora-1" />
      <div className="ambient-aurora ambient-aurora-2" />

      {/* Slowly rotating geometric Islamic arch-rosette watermark (top-start) */}
      <svg className="ambient-rosette ambient-rosette-top" viewBox="0 0 240 240" width="260" height="260" fill="none">
        <circle cx="120" cy="120" r="108" stroke="var(--gold)" strokeWidth="1" strokeDasharray="4 6" />
        <circle cx="120" cy="120" r="88" stroke="var(--gold)" strokeWidth="0.9" />
        <circle cx="120" cy="120" r="62" stroke="var(--gold)" strokeWidth="0.8" strokeDasharray="2 5" />
        {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
          <path
            key={deg}
            d="M120 32 C136 58, 136 88, 120 112 C104 88, 104 58, 120 32 Z"
            stroke="var(--gold)"
            strokeWidth="0.85"
            transform={`rotate(${deg} 120 120)`}
          />
        ))}
      </svg>

      {/* Slowly rotating geometric Islamic arch-rosette watermark (bottom-end) */}
      <svg className="ambient-rosette ambient-rosette-bottom" viewBox="0 0 240 240" width="240" height="240" fill="none">
        <circle cx="120" cy="120" r="104" stroke="var(--gold)" strokeWidth="0.9" strokeDasharray="5 7" />
        <circle cx="120" cy="120" r="76" stroke="var(--gold)" strokeWidth="0.8" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <path
            key={deg}
            d="M120 28 C140 58, 140 90, 120 114 C100 90, 100 58, 120 28 Z"
            stroke="var(--gold)"
            strokeWidth="0.85"
            transform={`rotate(${deg} 120 120)`}
          />
        ))}
      </svg>

      {/* Gently rising golden light motes */}
      <div className="ambient-motes">
        {motes.map((m, idx) => (
          <span
            key={idx}
            className="ambient-mote"
            style={{
              left: m.left,
              width: `${m.size}px`,
              height: `${m.size}px`,
              animationDelay: m.delay,
              animationDuration: m.dur,
            }}
          />
        ))}
      </div>
    </div>
  );
}
