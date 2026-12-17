export interface WinterLandscapeProps {
  readonly showTrain?: boolean;
}

/**
 * Continuous 6-layer panoramic winter environment:
 * - Compact mode: Distant snowy hills + foreground stepped snowbank
 * - Hero mode: Unified full-bleed pixel-art flow panorama (train-desktop-flow.png) on desktop,
 *   and dedicated locomotive + kulhad chai composition on mobile
 */
export function WinterLandscape({
  showTrain = true
}: WinterLandscapeProps): React.JSX.Element {
  if (!showTrain) {
    return (
      <div className="fm-panorama fm-panorama--compact" aria-hidden="true">
        <svg
          viewBox="0 0 1440 160"
          preserveAspectRatio="none"
          shapeRendering="crispEdges"
          className="fm-panorama__hills"
        >
          <path
            d="M0 160 V96 H96 V82 H216 V68 H348 V84 H492 V102 H648 V80 H792 V64 H936 V78 H1092 V94 H1236 V74 H1356 V88 H1440 V160 Z"
            fill="#B6DDF8"
          />
          <path
            d="M216 68 H348 V74 H216 Z M792 64 H936 V70 H792 Z M1236 74 H1356 V80 H1236 Z"
            fill="#EFF8FF"
          />
          <path
            d="M0 160 V118 H120 V108 H276 V116 H444 V126 H624 V112 H804 V104 H984 V116 H1164 V124 H1320 V112 H1440 V160 Z"
            fill="#D4ECFC"
          />
        </svg>

        <svg
          viewBox="0 0 1440 52"
          preserveAspectRatio="none"
          shapeRendering="crispEdges"
          className="fm-panorama__snowbank"
        >
          <path
            d="M0 52 V24 H120 V18 H288 V24 H468 V30 H660 V22 H864 V16 H1044 V24 H1224 V28 H1344 V20 H1440 V52 Z"
            fill="#E5F3FD"
          />
          <path
            d="M0 52 V32 H144 V26 H324 V32 H516 V36 H720 V28 H924 V24 H1104 V32 H1284 V34 H1440 V52 Z"
            fill="#FFFFFF"
          />
        </svg>
      </div>
    );
  }

  return (
    <div className="fm-panorama" aria-hidden="true">
      {/* Desktop unified left-to-right pixel-art flow panorama */}
      <div className="fm-panorama__desktop-stage">
        <img
          src="/art/train-desktop-flow.png"
          alt=""
          className="fm-panorama__train-desktop"
          width={1720}
          height={396}
        />

        <svg
          viewBox="0 0 1440 28"
          preserveAspectRatio="none"
          className="fm-panorama__snowbank-desktop"
        >
          <path
            d="M0 28 V14 C180 8, 360 17, 560 11 C760 6, 980 15, 1190 10 C1310 7, 1380 12, 1440 9 V28 Z"
            fill="#FFFFFF"
          />
        </svg>
      </div>

      {/* Dedicated mobile locomotive + kulhad chai composition */}
      <div className="fm-panorama__mobile-stage">
        <svg
          viewBox="0 0 1440 160"
          preserveAspectRatio="none"
          shapeRendering="crispEdges"
          className="fm-panorama__hills"
        >
          <path
            d="M0 160 V96 H96 V82 H216 V68 H348 V84 H492 V102 H648 V80 H792 V64 H936 V78 H1092 V94 H1236 V74 H1356 V88 H1440 V160 Z"
            fill="#B6DDF8"
          />
          <path
            d="M216 68 H348 V74 H216 Z M792 64 H936 V70 H792 Z M1236 74 H1356 V80 H1236 Z"
            fill="#EFF8FF"
          />
          <path
            d="M0 160 V118 H120 V108 H276 V116 H444 V126 H624 V112 H804 V104 H984 V116 H1164 V124 H1320 V112 H1440 V160 Z"
            fill="#D4ECFC"
          />
        </svg>

        <div className="fm-panorama__train-stage">
          <img
            src="/art/train-mobile.png"
            alt=""
            className="fm-panorama__train-mobile"
            width={640}
            height={469}
          />
        </div>

        <svg
          viewBox="0 0 1440 52"
          preserveAspectRatio="none"
          shapeRendering="crispEdges"
          className="fm-panorama__snowbank"
        >
          <path
            d="M0 52 V24 H120 V18 H288 V24 H468 V30 H660 V22 H864 V16 H1044 V24 H1224 V28 H1344 V20 H1440 V52 Z"
            fill="#E5F3FD"
          />
          <path
            d="M0 52 V32 H144 V26 H324 V32 H516 V36 H720 V28 H924 V24 H1104 V32 H1284 V34 H1440 V52 Z"
            fill="#FFFFFF"
          />
        </svg>
      </div>
    </div>
  );
}
