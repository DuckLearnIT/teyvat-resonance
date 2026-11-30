import { useId, type ReactNode } from "react";

interface Props {
  label: string;
  className?: string;
  style?: React.CSSProperties;
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}

/**
 * Round game-HUD button: black outline, bevelled grey ring and a hatched
 * carbon disc behind a flat grey glyph. Drawn in reference px (Ø ≈ 79).
 */
export function HudButton({ label, className = "", style, pressed, onClick, children }: Props) {
  const id = useId().replace(/:/g, "");
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`hud-btn pointer-events-auto absolute rounded-full ${className}`}
      style={{ width: "calc(var(--u) * 79px)", height: "calc(var(--u) * 79px)", ...style }}
    >
      <svg viewBox="-40 -40 80 80" className="block h-full w-full" aria-hidden="true">
        <defs>
          <pattern
            id={`hatch-${id}`}
            width="4.2"
            height="4.2"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="4.2" height="4.2" fill="#070707" />
            <rect width="2.1" height="2.1" fill="#181818" />
            <rect x="2.1" y="2.1" width="2.1" height="2.1" fill="#181818" />
          </pattern>
          <linearGradient id={`ring-${id}`} x1="0.15" y1="0.05" x2="0.85" y2="0.95">
            <stop offset="0" stopColor="#57545a" />
            <stop offset="0.5" stopColor="#3d3c3f" />
            <stop offset="1" stopColor="#303031" />
          </linearGradient>
          <radialGradient id={`shade-${id}`} r="0.5">
            <stop offset="0.8" stopColor="#000" stopOpacity="0.62" />
            <stop offset="0.92" stopColor="#000" stopOpacity="0.12" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle r="39.6" fill="#000" />
        <circle r="37.9" fill={`url(#ring-${id})`} />
        <circle r="37.9" fill={`url(#shade-${id})`} />
        <circle r="31" fill="#040404" />
        <circle r="29.6" fill={`url(#hatch-${id})`} />
        <g fill="#404040" stroke="#404040">
          {children}
        </g>
      </svg>
    </button>
  );
}

export function PowerGlyph() {
  return (
    <g fill="none" strokeWidth="5.8" strokeLinecap="round">
      <path d="M -9.2 -13 A 15.9 15.9 0 1 0 9.2 -13" strokeWidth="6" />
      <line x1="0" y1="-19.5" x2="0" y2="-3" />
      <circle cx="0" cy="-0.5" r="5" fill="#404040" stroke="none" />
    </g>
  );
}

function gearPath() {
  const pts: string[] = [];
  const n = 96;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const tooth = Math.max(-1, Math.min(1, Math.cos(a * 8) * 1.7));
    const r = 17.2 + 3.3 * tooth;
    pts.push(`${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`);
  }
  return `M ${pts.join(" L ")} Z`;
}
const GEAR = gearPath();

export function GearGlyph() {
  return (
    <g stroke="none">
      <path d={GEAR} strokeLinejoin="round" />
      <circle r="7.6" fill="#090909" />
      <path d="M 2 -4.4 A 4.8 4.8 0 1 1 -2.4 4 A 3.7 3.7 0 1 0 2 -4.4 Z" fill="#404040" />
    </g>
  );
}

export function MegaphoneGlyph() {
  return (
    <g stroke="none" transform="scale(1.08) translate(-0.5 -0.5)">
      <rect x="-16" y="-7.5" width="11" height="15" rx="4" />
      <path d="M -6 -7.5 L 10.5 -15 L 10.5 15 L -6 7.5 Z" strokeLinejoin="round" />
      <rect x="9.5" y="-15.5" width="4" height="31" rx="2" />
      <path d="M 14.5 -4.2 A 4.4 4.4 0 0 1 14.5 4.2 Z" />
      <path d="M -7.5 7 L 0 7 L 3 16.5 L -4.5 16.5 Z" strokeLinejoin="round" />
    </g>
  );
}

export function SyncGlyph() {
  return (
    <g transform="scale(1.04)">
      <path d="M -13.2 -2.5 A 13.5 13.5 0 0 1 10.5 -8.6" fill="none" strokeWidth="6.2" />
      <path d="M 5 -16 L 17.5 -10.5 L 7.5 -1.5 Z" stroke="none" />
      <path d="M 13.2 2.5 A 13.5 13.5 0 0 1 -10.5 8.6" fill="none" strokeWidth="6.2" />
      <path d="M -5 16 L -17.5 10.5 L -7.5 1.5 Z" stroke="none" />
    </g>
  );
}

export function CompanionGlyph() {
  return (
    <g stroke="none" transform="scale(1.05)">
      <path d="M 0 14.5 C -2 12.6 -15.5 2.5 -15.5 -6.2 C -15.5 -12.4 -10.6 -16.8 -4.8 -16.8 C -1.4 -16.8 0 -14.5 0 -14.5 C 0 -14.5 1.4 -16.8 4.8 -16.8 C 10.6 -16.8 15.5 -12.4 15.5 -6.2 C 15.5 2.5 2 12.6 0 14.5 Z" />
    </g>
  );
}
