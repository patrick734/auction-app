import { SITE } from "@/config/site";

/** The Auction mark: falling price steps (orange) with a down arrow (sky). Drawn on a 64 grid. */
export const STEPS = "M6 14h12v12h12v12h12v12h16v8H6z";
export const ARROW = "M46 6h8v12h7L50 30 39 18h7z";

export function LogoMark({ size = 32, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" style={glow ? { filter: "drop-shadow(0 0 10px rgba(251,146,60,0.45))" } : undefined}>
      <path d={STEPS} fill="#FB923C" />
      <path d={ARROW} fill="#38BDF8" />
    </svg>
  );
}

/** The brand name as a logo, in orange. */
export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`font-semibold tracking-tight text-gold ${className}`}>{SITE.brand.name}</span>;
}
