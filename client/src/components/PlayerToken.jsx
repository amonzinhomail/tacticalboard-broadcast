import { forwardRef, memo } from 'react';
import { getPlayerSpriteSheetSrc } from '../lib/sprites.js';

function getShortName(fullName = '') {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return parts[0] || '';
  return parts[0].length >= 4 ? parts[0] : `${parts[0]} ${parts[1][0]}.`;
}

const PlayerToken = forwardRef(function PlayerToken(
  {
    player,
    team,
    showName = true,
    showNumber = true,
    tokenStyle = 'sprite',
    is3D = false,
    isDragging = false,
    isHighlighted = false,
    interactive = false,
    onPointerDown,
    initialStyle,
  },
  ref
) {
  const displayName = getShortName(player.name);
  const useSprite = tokenStyle === 'sprite';
  const spriteSheetSrc = useSprite ? getPlayerSpriteSheetSrc(player, team) : null;
  const isGK = (player.role || '').toUpperCase() === 'GOL';
  const accentColor = isGK && useSprite ? '#f97316' : team.primaryColor || '#dc2626';
  const accentTextColor = isGK && useSprite ? '#ffffff' : team.numberColor || '#ffffff';
  const showLabel = (showName && displayName) || showNumber;

  return (
    <div
      ref={ref}
      data-player-id={player.id}
      data-team-id={team.id}
      onPointerDown={interactive ? (e) => onPointerDown?.(e, team.id, player) : undefined}
      className={`absolute flex flex-col items-center select-none ${
        interactive ? 'cursor-grab active:cursor-grabbing touch-none' : 'pointer-events-none'
      } ${isHighlighted ? 'sub-highlight' : ''}`}
      style={{
        left: `${(player.x ?? 0.5) * 100}%`,
        top: `${(player.y ?? 0.5) * 100}%`,
        // Anchor right at the player's FEET so in 3D perspective every player stays
        // firmly planted on their exact pitch coordinate without drifting outside lines!
        transform: is3D
          ? `translate(-50%, -92%) rotateX(-17deg) scale(${isDragging ? 1.14 : 1})`
          : `translate(-50%, ${useSprite ? '-82%' : '-62%'}) scale(${isDragging ? 1.14 : 1})`,
        transformOrigin: 'center bottom',
        zIndex: isDragging ? 48 : Math.round((player.y ?? 0.5) * 20) + 12,
        opacity: player.bench ? 0.52 : 1,
        transition: isDragging
          ? 'none'
          : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 250ms ease',
        willChange: 'left, top, transform',
        ...initialStyle,
      }}
    >
      {/* Unified Clean Pill ABOVE Player Head: [ # | NAME ] */}
      {showLabel && (
        <div
          className="relative z-20 flex items-center rounded-[5px] overflow-hidden shadow-md pointer-events-none whitespace-nowrap"
          style={{
            marginBottom: useSprite ? '-1px' : '3px',
            background: 'rgba(6, 10, 18, 0.9)',
            border: '1px solid rgba(255, 255, 255, 0.16)',
            maxWidth: 'clamp(76px, 8.2vw, 148px)',
          }}
        >
          {/* Optional tiny uploaded club crest */}
          {team.crest && (
            <img
              src={team.crest}
              alt=""
              className="w-[14px] h-[14px] object-cover bg-white/95 p-[0.5px] shrink-0 ml-[2px] rounded-[2px]"
              draggable={false}
            />
          )}

          {/* Shirt Number beside the Name */}
          {showNumber && (
            <span
              className="font-display font-extrabold leading-none flex items-center justify-center shrink-0 tabular-nums"
              style={{
                background: accentColor,
                color: accentTextColor,
                fontSize: 'clamp(9px, 0.85vw, 13px)',
                padding: '2px 5px',
                minWidth: 'clamp(15px, 1.35vw, 22px)',
              }}
            >
              {player.number}
            </span>
          )}

          {/* Short Name */}
          {showName && displayName && (
            <span
              className="font-semibold uppercase tracking-[0.03em] text-slate-100 leading-none truncate"
              style={{
                fontSize: 'clamp(7.5px, 0.7vw, 11px)',
                padding: '2px 5px',
              }}
            >
              {displayName}
            </span>
          )}
        </div>
      )}

      {useSprite ? (
        /* ---------- PIXEL-ART CHIBI PLAYER SPRITE ---------- */
        <div className="relative flex flex-col items-center">
          {/* Ground AR contact shadow directly under cleats */}
          <div
            className="pointer-events-none rounded-full"
            style={{
              position: 'absolute',
              bottom: '1px',
              width: is3D ? '34px' : '32px',
              height: is3D ? '9px' : '8px',
              background: 'radial-gradient(ellipse at center, rgba(0,0,0,0.65) 0%, rgba(0,0,0,0) 72%)',
              zIndex: 0,
            }}
          />

          <div
            data-sprite-actor="true"
            className="relative z-10 pointer-events-none select-none block"
            style={{
              width: 'clamp(38px, 4.1vw, 64px)',
              height: 'clamp(38px, 4.1vw, 64px)',
              backgroundImage: `url(${spriteSheetSrc})`,
              backgroundSize: '400% 500%',
              backgroundPosition: '0% 100%', // Row 4, Col 0 = PARADO (idle front)
              backgroundRepeat: 'no-repeat',
              imageRendering: 'pixelated',
              filter: isDragging
                ? 'drop-shadow(0 8px 12px rgba(0,0,0,0.65)) drop-shadow(0 0 8px rgba(250,204,21,0.9))'
                : 'drop-shadow(0 3px 4px rgba(0,0,0,0.45))',
            }}
          />
        </div>
      ) : (
        /* ---------- CLASSIC BROADCAST CIRCLE TOKEN ---------- */
        <div className="relative flex flex-col items-center">
          <div
            className="pointer-events-none rounded-full"
            style={{
              position: 'absolute',
              bottom: '-3px',
              width: is3D ? '32px' : '28px',
              height: is3D ? '9px' : '8px',
              background: 'radial-gradient(ellipse at center, rgba(0,0,0,0.58) 0%, rgba(0,0,0,0) 72%)',
              zIndex: -1,
            }}
          />
          <div
            className="relative flex items-center justify-center rounded-full"
            style={{
              width: 'clamp(22px, 2.3vw, 36px)',
              height: 'clamp(22px, 2.3vw, 36px)',
              background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,0.32) 0%, rgba(255,255,255,0) 48%), ${team.primaryColor}`,
              border: `3px solid ${team.secondaryColor}`,
              boxShadow: isDragging
                ? '0 8px 20px rgba(0,0,0,0.72), 0 0 0 3px rgba(250,204,21,0.9)'
                : '0 4px 10px rgba(0,0,0,0.6), inset 0 -3px 6px rgba(0,0,0,0.28)',
            }}
          />
        </div>
      )}
    </div>
  );
});

export default memo(PlayerToken);
