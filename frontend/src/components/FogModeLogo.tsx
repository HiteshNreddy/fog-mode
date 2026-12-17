/**
 * Original Fog Mode geometric brand mark: two connecting railway legs meeting
 * at a central transfer junction, paired with a railway signal aspect.
 * Uses clean paths on a transparent background for light and blue surfaces.
 */
export function FogModeLogo({
  size = 28,
  className
}: {
  readonly size?: number;
  readonly className?: string;
}): React.JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Leg 1 incoming rail (Deep Midnight Navy) */}
      <path
        d="M5 22H14.5"
        stroke="#091529"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      {/* Connecting transfer switch to Leg 2 (Electric Blue) */}
      <path
        d="M14.5 22C18.5 22 17.5 10 21.5 10H26.5"
        stroke="#155EEF"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      {/* Continuing straight main-line spur (muted navy rail) */}
      <path
        d="M19 22H27"
        stroke="#091529"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeOpacity="0.35"
      />
      {/* Leg 1 origin station node */}
      <circle cx="5.5" cy="22" r="3" fill="#091529" />
      {/* Central transfer junction hub */}
      <circle cx="14.5" cy="22" r="3.75" fill="#FFFFFF" stroke="#091529" strokeWidth="2.5" />
      {/* Leg 2 signal aspect / destination node */}
      <circle cx="26.5" cy="10" r="3.5" fill="#155EEF" />
      <circle cx="26.5" cy="10" r="1.35" fill="#FFFFFF" />
      {/* Signal gantry bar above junction */}
      <path
        d="M10 10H14.5"
        stroke="#091529"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="8" cy="10" r="2" fill="#091529" />
    </svg>
  );
}
