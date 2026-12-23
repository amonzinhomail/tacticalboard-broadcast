import { memo } from 'react';
import { PITCH_RECT, STAGE_WIDTH, STAGE_HEIGHT } from '../lib/pitchCoords.js';

const { x, y, w, h } = PITCH_RECT;
const cx = x + w / 2;
const cy = y + h / 2;

// Proportional FIFA-inspired broadcast markings scaled inside PITCH_RECT
const penaltyW = w * 0.157; // ~16.5m / 105m
const penaltyH = h * 0.593; // ~40.3m / 68m
const penaltyY = cy - penaltyH / 2;

const goalAreaW = w * 0.052; // ~5.5m / 105m
const goalAreaH = h * 0.27; // ~18.3m / 68m
const goalAreaY = cy - goalAreaH / 2;

const penSpotOffset = w * 0.105; // ~11m / 105m
const centerCircleR = h * 0.135; // ~9.15m
const arcR = centerCircleR;
const arcDx = penaltyW - penSpotOffset;
const arcAngle = Math.acos(Math.max(-1, Math.min(1, arcDx / arcR)));
const arcDy = Math.sin(arcAngle) * arcR;

const cornerR = 24;
const goalDepth = 30;
const goalH = h * 0.115;
const goalY = cy - goalH / 2;

const NUM_STRIPES = 18;
const stripeW = w / NUM_STRIPES;

function PitchSVG({ backgroundMode = '2d', showPitchLinesInAlpha = false }) {
  const isAlpha = backgroundMode === 'alpha';
  const showLines = !isAlpha || showPitchLinesInAlpha;
  const lineColor = isAlpha ? 'rgba(255, 255, 255, 0.72)' : 'rgba(255, 255, 255, 0.9)';
  const lineWidth = isAlpha ? 3.5 : 4;

  return (
    <svg
      viewBox={`0 0 ${STAGE_WIDTH} ${STAGE_HEIGHT}`}
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        {/* Rich stadium grass base gradient */}
        <radialGradient id="broadcast-grass-glow" cx="50%" cy="50%" r="62%">
          <stop offset="0%" stopColor="#267b3e" />
          <stop offset="55%" stopColor="#1b5e2e" />
          <stop offset="100%" stopColor="#103d1e" />
        </radialGradient>

        {/* Outer stadium apron gradient */}
        <radialGradient id="apron-vignette" cx="50%" cy="50%" r="68%">
          <stop offset="0%" stopColor="#134523" />
          <stop offset="72%" stopColor="#0c2e17" />
          <stop offset="100%" stopColor="#071a0e" />
        </radialGradient>

        {/* Subtle floodlight top highlight */}
        <linearGradient id="stadium-sheen" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="rgba(255,255,255,0.08)" />
          <stop offset="35%" stopColor="rgba(255,255,255,0.01)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0.18)" />
        </linearGradient>

        {/* Goal net hatch */}
        <pattern id="goal-net" width="8" height="8" patternUnits="userSpaceOnUse">
          <path
            d="M 8 0 L 0 0 0 8"
            fill="none"
            stroke="rgba(255,255,255,0.28)"
            strokeWidth="1"
          />
        </pattern>
      </defs>

      {/* Grass Background (hidden in Alpha mode) */}
      {!isAlpha && (
        <g>
          {/* Full apron frame */}
          <rect x="0" y="0" width={STAGE_WIDTH} height={STAGE_HEIGHT} fill="url(#apron-vignette)" />

          {/* Subtle track/board border */}
          <rect
            x={x - 38}
            y={y - 30}
            width={w + 76}
            height={h + 60}
            rx="16"
            fill="#144d26"
            stroke="rgba(255,255,255,0.07)"
            strokeWidth="2"
          />

          {/* Main grass rectangle */}
          <rect x={x} y={y} width={w} height={h} fill="url(#broadcast-grass-glow)" />

          {/* Alternating mowed turf stripes */}
          <g>
            {Array.from({ length: NUM_STRIPES }).map((_, i) =>
              i % 2 === 0 ? (
                <rect
                  key={i}
                  x={x + i * stripeW}
                  y={y}
                  width={stripeW}
                  height={h}
                  fill="rgba(255,255,255,0.045)"
                />
              ) : null
            )}
          </g>

          {/* Subtle stadium overhead lighting sheen */}
          <rect x="0" y="0" width={STAGE_WIDTH} height={STAGE_HEIGHT} fill="url(#stadium-sheen)" />

          {/* Subtle diagonal vignette corners */}
          <rect
            x="0"
            y="0"
            width={STAGE_WIDTH}
            height={STAGE_HEIGHT}
            fill="none"
            stroke="rgba(0,0,0,0.4)"
            strokeWidth="80"
            opacity="0.4"
          />
        </g>
      )}

      {/* Pitch Markings */}
      {showLines && (
        <g
          fill="none"
          stroke={lineColor}
          strokeWidth={lineWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={
            isAlpha
              ? { filter: 'drop-shadow(0 0 6px rgba(0,0,0,0.8))' }
              : { filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.35))' }
          }
        >
          {/* Outer Touchline */}
          <rect x={x} y={y} width={w} height={h} />

          {/* Halfway Line */}
          <line x1={cx} y1={y} x2={cx} y2={y + h} />

          {/* Center Circle */}
          <circle cx={cx} cy={cy} r={centerCircleR} />
          <circle cx={cx} cy={cy} r={6} fill={lineColor} stroke="none" />

          {/* Left Penalty Box & 6-Yard Box */}
          <rect x={x} y={penaltyY} width={penaltyW} height={penaltyH} />
          <rect x={x} y={goalAreaY} width={goalAreaW} height={goalAreaH} />
          <circle cx={x + penSpotOffset} cy={cy} r={5.5} fill={lineColor} stroke="none" />
          <path
            d={`M ${x + penaltyW} ${cy - arcDy} A ${arcR} ${arcR} 0 0 1 ${x + penaltyW} ${cy + arcDy}`}
          />

          {/* Right Penalty Box & 6-Yard Box */}
          <rect x={x + w - penaltyW} y={penaltyY} width={penaltyW} height={penaltyH} />
          <rect x={x + w - goalAreaW} y={goalAreaY} width={goalAreaW} height={goalAreaH} />
          <circle cx={x + w - penSpotOffset} cy={cy} r={5.5} fill={lineColor} stroke="none" />
          <path
            d={`M ${x + w - penaltyW} ${cy - arcDy} A ${arcR} ${arcR} 0 0 0 ${x + w - penaltyW} ${cy + arcDy}`}
          />

          {/* Corner Arcs */}
          <path d={`M ${x + cornerR} ${y} A ${cornerR} ${cornerR} 0 0 1 ${x} ${y + cornerR}`} />
          <path d={`M ${x + w - cornerR} ${y} A ${cornerR} ${cornerR} 0 0 0 ${x + w} ${y + cornerR}`} />
          <path d={`M ${x} ${y + h - cornerR} A ${cornerR} ${cornerR} 0 0 1 ${x + cornerR} ${y + h}`} />
          <path d={`M ${x + w} ${y + h - cornerR} A ${cornerR} ${cornerR} 0 0 0 ${x + w - cornerR} ${y + h}`} />

          {/* Goal Nets (Left & Right) */}
          <rect
            x={x - goalDepth}
            y={goalY}
            width={goalDepth}
            height={goalH}
            fill="url(#goal-net)"
            stroke="rgba(255,255,255,0.75)"
            strokeWidth="3"
          />
          <rect
            x={x + w}
            y={goalY}
            width={goalDepth}
            height={goalH}
            fill="url(#goal-net)"
            stroke="rgba(255,255,255,0.75)"
            strokeWidth="3"
          />

          {/* Subtle Technical Area Tick Marks */}
          <line x1={cx - 190} y1={y + h + 12} x2={cx - 190} y2={y + h + 24} strokeWidth="2.5" opacity="0.55" />
          <line x1={cx - 70} y1={y + h + 12} x2={cx - 70} y2={y + h + 24} strokeWidth="2.5" opacity="0.55" />
          <line x1={cx + 70} y1={y + h + 12} x2={cx + 70} y2={y + h + 24} strokeWidth="2.5" opacity="0.55" />
          <line x1={cx + 190} y1={y + h + 12} x2={cx + 190} y2={y + h + 24} strokeWidth="2.5" opacity="0.55" />
        </g>
      )}
    </svg>
  );
}

export default memo(PitchSVG);
