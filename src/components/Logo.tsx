/**
 * powpow's own mark: a horseshoe (open end up, for luck) cradling a snow-capped peak, with a
 * snowflake star above. Original artwork, no resort logos or trademarks.
 */
export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      {/* horseshoe */}
      <path d="M14 10 C4 26 6 52 32 56 C58 52 60 26 50 10" fill="none" stroke="#c8962e" strokeWidth="8" strokeLinecap="round" />
      {[
        [11, 22], [9, 33], [12, 44], [53, 22], [55, 33], [52, 44],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" fill="#4a1f12" />
      ))}
      {/* peaks */}
      <path d="M17 47 L28 27 L33 35 L38 29 L47 47 Z" fill="#fffaf0" />
      <path d="M17 47 L28 27 L31.5 33.5 L27 36 L24 33 L21 39 Z" fill="#d9e5f0" />
      <path d="M28 27 L33 35 L38 29 L47 47 L33 47 L30 40 Z" fill="#3f5a45" opacity="0.35" />
      {/* snowflake star */}
      <g stroke="#fffaf0" strokeWidth="2" strokeLinecap="round">
        <line x1="32" y1="9" x2="32" y2="21" />
        <line x1="26.8" y1="12" x2="37.2" y2="18" />
        <line x1="26.8" y1="18" x2="37.2" y2="12" />
      </g>
    </svg>
  );
}

/** Ridge line with pines, used as a footer/hero band. */
export function Ridge({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 1200 120" preserveAspectRatio="none" className={className} aria-hidden="true">
      <path d="M0 120 L0 70 L90 40 L160 62 L250 18 L330 58 L400 35 L470 66 L560 10 L640 60 L720 30 L800 64 L880 22 L960 56 L1040 34 L1120 60 L1200 40 L1200 120 Z" fill="#4b3d2e" />
      <path d="M250 18 L272 30 L262 32 L250 26 L238 33 L232 30 Z M560 10 L585 26 L572 27 L560 20 L548 28 L540 25 Z M880 22 L902 35 L890 36 L880 30 L868 37 L862 34 Z" fill="#fffaf0" />
      <path d="M0 120 L0 92 L120 80 L240 96 L380 78 L520 98 L660 82 L800 100 L940 84 L1080 98 L1200 86 L1200 120 Z" fill="#261e17" />
      {Array.from({ length: 26 }, (_, i) => {
        const x = 20 + i * 46 + ((i * 17) % 13);
        const h = 18 + ((i * 7) % 12);
        const base = 104;
        return <path key={i} d={`M${x} ${base - h} L${x + 7} ${base} L${x - 7} ${base} Z`} fill="#31473a" />;
      })}
    </svg>
  );
}
