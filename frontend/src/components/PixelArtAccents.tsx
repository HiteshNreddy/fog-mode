/**
 * Original 8-bit pixel-art illustrations crafted for Fog Mode's Indian winter
 * railway aesthetic (stepped snow caps, pixel snowflakes, and steaming chai).
 */

export function PixelSnowCap({ className }: { readonly className?: string }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 240 14"
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M0 14 V8 H12 V4 H36 V2 H68 V6 H92 V10 H120 V6 H148 V2 H184 V5 H212 V8 H240 V14 Z"
        fill="#FFFFFF"
      />
      <path
        d="M0 14 V11 H18 V9 H44 V11 H80 V12 H128 V10 H168 V12 H208 V10 H240 V14 Z"
        fill="#D6ECFC"
      />
    </svg>
  );
}

export function PixelSnowflake({
  size = 24,
  className
}: {
  readonly size?: number;
  readonly className?: string;
}): React.JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      <rect x="7" y="1" width="2" height="14" fill="#FFFFFF" />
      <rect x="1" y="7" width="14" height="2" fill="#FFFFFF" />
      <rect x="5" y="2" width="1" height="2" fill="#5A96CC" />
      <rect x="10" y="2" width="1" height="2" fill="#5A96CC" />
      <rect x="5" y="12" width="1" height="2" fill="#5A96CC" />
      <rect x="10" y="12" width="1" height="2" fill="#5A96CC" />
      <rect x="2" y="5" width="2" height="1" fill="#5A96CC" />
      <rect x="2" y="10" width="2" height="1" fill="#5A96CC" />
      <rect x="12" y="5" width="2" height="1" fill="#5A96CC" />
      <rect x="12" y="10" width="2" height="1" fill="#5A96CC" />
      <rect x="4" y="4" width="2" height="2" fill="#FFFFFF" />
      <rect x="10" y="4" width="2" height="2" fill="#FFFFFF" />
      <rect x="4" y="10" width="2" height="2" fill="#FFFFFF" />
      <rect x="10" y="10" width="2" height="2" fill="#FFFFFF" />
      <rect x="7" y="7" width="2" height="2" fill="#5A96CC" />
    </svg>
  );
}

export function PixelChaiCup({ className }: { readonly className?: string }): React.JSX.Element {
  return (
    <svg
      width="44"
      height="44"
      viewBox="0 0 22 22"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      {/* Rising steam */}
      <rect x="7" y="2" width="2" height="2" fill="#FFFFFF" />
      <rect x="8" y="4" width="2" height="2" fill="#D8EEFC" />
      <rect x="12" y="1" width="2" height="2" fill="#FFFFFF" />
      <rect x="11" y="3" width="2" height="3" fill="#D8EEFC" />

      {/* Cup rim & outline */}
      <rect x="5" y="8" width="10" height="1" fill="#0B1B33" />
      <rect x="4" y="9" width="1" height="8" fill="#0B1B33" />
      <rect x="15" y="9" width="1" height="8" fill="#0B1B33" />
      <rect x="5" y="17" width="10" height="1" fill="#0B1B33" />

      {/* Cup handle */}
      <rect x="16" y="10" width="2" height="1" fill="#0B1B33" />
      <rect x="18" y="11" width="1" height="4" fill="#0B1B33" />
      <rect x="16" y="15" width="2" height="1" fill="#0B1B33" />
      <rect x="16" y="11" width="2" height="4" fill="#FBF1E7" />

      {/* Warm kulhad / chai body */}
      <rect x="5" y="9" width="10" height="2" fill="#A6541C" />
      <rect x="5" y="11" width="10" height="6" fill="#C97435" />
      <rect x="6" y="12" width="2" height="4" fill="#DF965D" />
      <rect x="9" y="13" width="4" height="2" fill="#FBF1E7" />

      {/* Saucer */}
      <rect x="3" y="18" width="14" height="2" fill="#0B1B33" />
      <rect x="4" y="18" width="12" height="1" fill="#FFFFFF" />
    </svg>
  );
}
