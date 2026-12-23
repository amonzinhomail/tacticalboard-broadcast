import { useEffect, useRef, useState } from 'react';
import PitchSVG from './PitchSVG.jsx';
import PlayerToken from './PlayerToken.jsx';
import TelestratorCanvas from './TelestratorCanvas.jsx';
import EquipmentLayer from './EquipmentLayer.jsx';
import { clampStage, STAGE_WIDTH, STAGE_HEIGHT } from '../lib/pitchCoords.js';

function SoccerBall({ ballRef, ball, is3D, isDragging, interactive, onPointerDown }) {
  return (
    <div
      ref={ballRef}
      onPointerDown={interactive ? onPointerDown : undefined}
      className={`absolute select-none ${
        interactive ? 'cursor-grab active:cursor-grabbing touch-none' : 'pointer-events-none'
      }`}
      style={{
        left: `${(ball?.x ?? 0.5) * 100}%`,
        top: `${(ball?.y ?? 0.5) * 100}%`,
        transform: is3D
          ? `translate(-50%, -62%) rotateX(-17deg) scale(${isDragging ? 1.25 : 1})`
          : `translate(-50%, -50%) scale(${isDragging ? 1.25 : 1})`,
        transformOrigin: 'center bottom',
        zIndex: isDragging ? 50 : 38,
        transition: isDragging ? 'none' : 'transform 200ms ease',
        willChange: 'left, top, transform',
      }}
    >
      <div
        className="absolute left-1/2 -translate-x-1/2 rounded-full pointer-events-none"
        style={{
          bottom: '-3px',
          width: '20px',
          height: '7px',
          background: 'radial-gradient(ellipse at center, rgba(0,0,0,0.65) 0%, transparent 72%)',
        }}
      />
      <svg
        viewBox="0 0 36 36"
        className="block drop-shadow-md"
        style={{ width: 'clamp(16px, 1.75vw, 27px)', height: 'clamp(16px, 1.75vw, 27px)' }}
      >
        <defs>
          <radialGradient id="ball-shade" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="70%" stopColor="#e2e8f0" />
            <stop offset="100%" stopColor="#94a3b8" />
          </radialGradient>
        </defs>
        <circle cx="18" cy="18" r="16" fill="url(#ball-shade)" stroke="#0f172a" strokeWidth="2.2" />
        <polygon points="18,11 23,15 21,21 15,21 13,15" fill="#0f172a" />
        <path d="M18 11 L18 3 M23 15 L31 12 M21 21 L27 29 M15 21 L9 29 M13 15 L5 12" stroke="#0f172a" strokeWidth="1.8" />
      </svg>
    </div>
  );
}

// Onion-skin ghost trails on /control showing movement from previous keyframe -> current positions
function GhostTrailsSVG({ gameState, showGhostTrails }) {
  if (!showGhostTrails) return null;
  const anim = gameState?.animation;
  if (!anim || !Array.isArray(anim.frames) || anim.frames.length === 0) return null;
  if (anim.playing) return null;

  const refIdx = anim.activeFrameIndex > 0 ? anim.activeFrameIndex - 1 : 0;
  const refFrame = anim.frames[refIdx];
  if (!refFrame) return null;

  const lines = [];
  for (const teamId of ['A', 'B']) {
    const color = teamId === 'A' ? 'rgba(248, 113, 113, 0.72)' : 'rgba(56, 189, 248, 0.72)';
    for (const p of gameState.teams?.[teamId]?.players || []) {
      if (!p.onPitch) continue;
      const prev = refFrame.players?.[`${teamId}:${p.id}`];
      if (!prev) continue;
      const dist = Math.hypot(p.x - prev.x, p.y - prev.y);
      if (dist > 0.015) {
        lines.push({
          key: `${teamId}:${p.id}`,
          x1: prev.x * STAGE_WIDTH,
          y1: prev.y * STAGE_HEIGHT,
          x2: p.x * STAGE_WIDTH,
          y2: p.y * STAGE_HEIGHT,
          color,
        });
      }
    }
  }

  if (refFrame.ball && gameState.ball) {
    const bd = Math.hypot(gameState.ball.x - refFrame.ball.x, gameState.ball.y - refFrame.ball.y);
    if (bd > 0.015) {
      lines.push({
        key: 'BALL',
        x1: refFrame.ball.x * STAGE_WIDTH,
        y1: refFrame.ball.y * STAGE_HEIGHT,
        x2: gameState.ball.x * STAGE_WIDTH,
        y2: gameState.ball.y * STAGE_HEIGHT,
        color: 'rgba(250, 204, 21, 0.9)',
        isBall: true,
      });
    }
  }

  if (lines.length === 0) return null;

  return (
    <svg
      viewBox={`0 0 ${STAGE_WIDTH} ${STAGE_HEIGHT}`}
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      style={{ zIndex: 11 }}
      preserveAspectRatio="xMidYMid meet"
    >
      {lines.map((ln) => (
        <g key={ln.key}>
          <circle cx={ln.x1} cy={ln.y1} r={ln.isBall ? 8 : 11} fill="none" stroke={ln.color} strokeWidth="3" opacity="0.65" />
          <line
            x1={ln.x1}
            y1={ln.y1}
            x2={ln.x2}
            y2={ln.y2}
            stroke={ln.color}
            strokeWidth={ln.isBall ? '4' : '3.5'}
            strokeDasharray="14 10"
            strokeLinecap="round"
          />
        </g>
      ))}
    </svg>
  );
}

// Smooth cubic ease-in-out for natural broadcast keyframe movement
function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export default function TacticalStage({
  gameState,
  interactive = false,
  activeTool = 'select',
  strokeColor = '#facc15',
  strokeWidth = 6,
  curveFlip = false,
  liveStroke = null,
  drawingsFading = false,
  tweenSignal = null, // { id: number, durationMs: number }
  substituteHighlightId = null,
  showGhostTrails = true,
  selectedObjectId = null,
  onSelectObject,
  onPlayerMove,
  onPlayerMoveEnd,
  onBallMove,
  onBallMoveEnd,
  onObjectMove,
  onObjectMoveEnd,
  onRotateObject,
  onRemoveObject,
  onLiveStroke,
  onCommitStroke,
  onEraseStroke,
  className = '',
}) {
  const wrapperRef = useRef(null);
  const stageRef = useRef(null);
  const playerElsRef = useRef(new Map());
  const objectElsRef = useRef(new Map());
  const ballElRef = useRef(null);
  const [draggingId, setDraggingId] = useState(null);
  const [stageDims, setStageDims] = useState(null);

  // Interpolation refs (shared by /vmix continuous sync AND /control keyframe playback!)
  const displayPosRef = useRef(new Map());
  const targetPosRef = useRef(new Map());
  const tweenRef = useRef(null);
  const lastTweenIdRef = useRef(0);

  const hasGameState = Boolean(gameState);

  // Guaranteed mathematical 16:9 fit on EVERY screen ratio (4:3, 16:10, 20:9, Android WebView)
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const compute = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      const ratio = 16 / 9;
      let w = rect.width;
      let h = w / ratio;
      if (h > rect.height) {
        h = rect.height;
        w = h * ratio;
      }
      setStageDims({ width: Math.floor(w), height: Math.floor(h) });
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    window.addEventListener('resize', compute);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', compute);
    };
  }, [hasGameState]);

  // /control is ALWAYS flat 2D for pinpoint Apple Pencil / touch precision;
  // /vmix is ALWAYS Broadcast 3D perspective with upright AR sprites planted on the turf.
  const is3D = !interactive;
  const visibility = gameState?.visibility || {};
  const teams = gameState?.teams || {};
  const objects = gameState?.objects || [];
  const isAnimPlaying = Boolean(gameState?.animation?.playing);

  // Keep target positions synced and trigger smooth keyframe tweens when tweenSignal advances
  useEffect(() => {
    if (!gameState) return;

    const tweenId = tweenSignal?.id || 0;
    const isNewTween = tweenId > 0 && tweenId !== lastTweenIdRef.current;
    if (isNewTween) lastTweenIdRef.current = tweenId;

    const starts = new Map();

    for (const teamId of ['A', 'B']) {
      for (const p of teams[teamId]?.players || []) {
        if (!p.onPitch) continue;
        const key = `${teamId}:${p.id}`;
        const next = { x: p.x ?? 0.5, y: p.y ?? 0.5 };
        if (!displayPosRef.current.has(key)) {
          displayPosRef.current.set(key, { ...next });
        }
        starts.set(key, { ...displayPosRef.current.get(key) });
        targetPosRef.current.set(key, next);
      }
    }

    const ballNext = { x: gameState.ball?.x ?? 0.5, y: gameState.ball?.y ?? 0.5 };
    if (!displayPosRef.current.has('BALL')) {
      displayPosRef.current.set('BALL', { ...ballNext });
    }
    starts.set('BALL', { ...displayPosRef.current.get('BALL') });
    targetPosRef.current.set('BALL', ballNext);

    for (const obj of objects) {
      const key = `OBJ:${obj.id}`;
      const next = { x: obj.x ?? 0.5, y: obj.y ?? 0.5 };
      if (!displayPosRef.current.has(key)) {
        displayPosRef.current.set(key, { ...next });
      }
      starts.set(key, { ...displayPosRef.current.get(key) });
      targetPosRef.current.set(key, next);
    }

    if (isNewTween && tweenSignal.durationMs > 0) {
      tweenRef.current = {
        startTime: performance.now(),
        duration: tweenSignal.durationMs,
        starts,
      };
    } else if (isNewTween && tweenSignal.durationMs === 0) {
      tweenRef.current = null;
      for (const [k, v] of targetPosRef.current.entries()) {
        displayPosRef.current.set(k, { ...v });
      }
    }
  }, [gameState, tweenSignal]); // eslint-disable-line react-hooks/exhaustive-deps

  // 60fps direct-DOM interpolation + 4-directional sprite walk animation
  useEffect(() => {
    if (interactive && !isAnimPlaying && !tweenRef.current) return;
    let rafId;
    let lastTime = performance.now();

    const tick = (now) => {
      const dt = Math.min(48, now - lastTime);
      lastTime = now;
      const lerpFactor = 1 - Math.pow(0.0018, dt / 16.666);

      const tween = tweenRef.current;
      let tweenT = null;
      if (tween) {
        const raw = (now - tween.startTime) / tween.duration;
        if (raw >= 1) {
          tweenT = 1;
          tweenRef.current = null;
        } else {
          tweenT = easeInOutCubic(raw);
        }
      }

      for (const [key, target] of targetPosRef.current.entries()) {
        const current = displayPosRef.current.get(key) || { ...target };
        let nx, ny;

        if (tween && tween.starts.has(key) && tweenT !== null) {
          const s = tween.starts.get(key);
          nx = s.x + (target.x - s.x) * tweenT;
          ny = s.y + (target.y - s.y) * tweenT;
        } else if (!interactive) {
          nx = current.x + (target.x - current.x) * Math.max(0.18, Math.min(0.6, lerpFactor));
          ny = current.y + (target.y - current.y) * Math.max(0.18, Math.min(0.6, lerpFactor));
        } else {
          nx = target.x;
          ny = target.y;
        }

        if (Math.abs(nx - target.x) < 0.00012) nx = target.x;
        if (Math.abs(ny - target.y) < 0.00012) ny = target.y;

        const dx = nx - current.x;
        const dy = ny - current.y;
        current.x = nx;
        current.y = ny;
        displayPosRef.current.set(key, current);

        if (key === 'BALL') {
          if (ballElRef.current) {
            ballElRef.current.style.left = `${nx * 100}%`;
            ballElRef.current.style.top = `${ny * 100}%`;
          }
        } else if (key.startsWith('OBJ:')) {
          const el = objectElsRef.current.get(key.slice(4));
          if (el) {
            el.style.left = `${nx * 100}%`;
            el.style.top = `${ny * 100}%`;
          }
        } else {
          const el = playerElsRef.current.get(key);
          if (el) {
            el.style.left = `${nx * 100}%`;
            el.style.top = `${ny * 100}%`;
            el.style.zIndex = String(Math.round(ny * 20) + 12);

            const spriteEl = el.querySelector('[data-sprite-actor="true"]');
            if (spriteEl) {
              const speed = Math.hypot(dx, dy);
              const phaseOffset = key.charCodeAt(key.length - 1) * 0.7;
              if (speed > 0.00015) {
                let row = el.__lastRow ?? 0;
                if (Math.abs(dx) >= Math.abs(dy) * 0.85) {
                  row = dx >= 0 ? 3 : 2;
                } else {
                  row = dy >= 0 ? 0 : 1;
                }
                el.__lastRow = row;
                const frameCol = Math.floor(now / 100 + phaseOffset) % 4;
                spriteEl.style.backgroundPosition = `${(frameCol / 3) * 100}% ${(row / 4) * 100}%`;
              } else {
                spriteEl.style.backgroundPosition = '0% 100%'; // PARADO idle
              }
            }
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      for (const el of playerElsRef.current.values()) {
        const spriteEl = el.querySelector('[data-sprite-actor="true"]');
        if (spriteEl) spriteEl.style.backgroundPosition = '0% 100%';
      }
    };
  }, [interactive, isAnimPlaying, tweenSignal?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pointer drag handlers for players, ball, and training objects
  const dragStateRef = useRef(null);
  const moveRafRef = useRef(null);
  const pendingMoveRef = useRef(null);

  const getStageCoords = (e) => {
    const rect = stageRef.current.getBoundingClientRect();
    return clampStage(
      (e.clientX - rect.left) / rect.width,
      (e.clientY - rect.top) / rect.height,
      0.015,
      0.025
    );
  };

  const attachDragListeners = () => {
    window.addEventListener('pointermove', handleWindowPointerMove, { passive: false });
    window.addEventListener('pointerup', handleWindowPointerUp, { passive: false });
    window.addEventListener('pointercancel', handleWindowPointerUp, { passive: false });
  };

  const handlePlayerPointerDown = (e, teamId, player) => {
    if (!interactive || activeTool !== 'select') return;
    e.preventDefault();
    e.stopPropagation();
    onSelectObject?.(null);
    setDraggingId(`${teamId}:${player.id}`);
    dragStateRef.current = { kind: 'player', teamId, playerId: player.id };
    attachDragListeners();
  };

  const handleBallPointerDown = (e) => {
    if (!interactive || activeTool !== 'select') return;
    e.preventDefault();
    e.stopPropagation();
    onSelectObject?.(null);
    setDraggingId('BALL');
    dragStateRef.current = { kind: 'ball' };
    attachDragListeners();
  };

  const handleObjectPointerDown = (e, obj) => {
    if (!interactive || activeTool !== 'select') return;
    e.preventDefault();
    e.stopPropagation();
    onSelectObject?.(obj.id);
    setDraggingId(`OBJ:${obj.id}`);
    dragStateRef.current = { kind: 'object', objectId: obj.id };
    attachDragListeners();
  };

  const handleWindowPointerMove = (e) => {
    const drag = dragStateRef.current;
    if (!drag || !stageRef.current) return;
    e.preventDefault();
    const pt = getStageCoords(e);

    if (drag.kind === 'player') {
      const key = `${drag.teamId}:${drag.playerId}`;
      displayPosRef.current.set(key, { ...pt });
      targetPosRef.current.set(key, { ...pt });
      const el = playerElsRef.current.get(key);
      if (el) {
        const dx = pt.x - (el.__dragPrevX ?? pt.x);
        const dy = pt.y - (el.__dragPrevY ?? pt.y);
        el.__dragPrevX = pt.x;
        el.__dragPrevY = pt.y;
        el.style.left = `${pt.x * 100}%`;
        el.style.top = `${pt.y * 100}%`;
        el.style.zIndex = '50';
        const spriteEl = el.querySelector('[data-sprite-actor="true"]');
        if (spriteEl && Math.hypot(dx, dy) > 0.0005) {
          let row = 0;
          if (Math.abs(dx) >= Math.abs(dy) * 0.85) row = dx >= 0 ? 3 : 2;
          else row = dy >= 0 ? 0 : 1;
          const frameCol = Math.floor(performance.now() / 110) % 4;
          spriteEl.style.backgroundPosition = `${(frameCol / 3) * 100}% ${(row / 4) * 100}%`;
        }
      }
    } else if (drag.kind === 'ball') {
      displayPosRef.current.set('BALL', { ...pt });
      targetPosRef.current.set('BALL', { ...pt });
      if (ballElRef.current) {
        ballElRef.current.style.left = `${pt.x * 100}%`;
        ballElRef.current.style.top = `${pt.y * 100}%`;
      }
    } else if (drag.kind === 'object') {
      const key = `OBJ:${drag.objectId}`;
      displayPosRef.current.set(key, { ...pt });
      targetPosRef.current.set(key, { ...pt });
      const el = objectElsRef.current.get(drag.objectId);
      if (el) {
        el.style.left = `${pt.x * 100}%`;
        el.style.top = `${pt.y * 100}%`;
      }
    }

    pendingMoveRef.current = { ...drag, ...pt };
    if (!moveRafRef.current) {
      moveRafRef.current = requestAnimationFrame(() => {
        moveRafRef.current = null;
        const p = pendingMoveRef.current;
        if (!p) return;
        if (p.kind === 'player') onPlayerMove?.(p.teamId, p.playerId, p.x, p.y);
        else if (p.kind === 'ball') onBallMove?.(p.x, p.y);
        else if (p.kind === 'object') onObjectMove?.(p.objectId, p.x, p.y);
      });
    }
  };

  const handleWindowPointerUp = (e) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    const pt = stageRef.current ? getStageCoords(e) : null;
    dragStateRef.current = null;
    setDraggingId(null);
    window.removeEventListener('pointermove', handleWindowPointerMove);
    window.removeEventListener('pointerup', handleWindowPointerUp);
    window.removeEventListener('pointercancel', handleWindowPointerUp);

    if (moveRafRef.current) {
      cancelAnimationFrame(moveRafRef.current);
      moveRafRef.current = null;
    }

    if (pt) {
      if (drag.kind === 'player') {
        const el = playerElsRef.current.get(`${drag.teamId}:${drag.playerId}`);
        const spriteEl = el?.querySelector('[data-sprite-actor="true"]');
        if (spriteEl) spriteEl.style.backgroundPosition = '0% 100%';
        onPlayerMoveEnd?.(drag.teamId, drag.playerId, pt.x, pt.y);
      } else if (drag.kind === 'ball') {
        onBallMoveEnd?.(pt.x, pt.y);
      } else if (drag.kind === 'object') {
        onObjectMoveEnd?.(drag.objectId, pt.x, pt.y);
      }
    }
  };

  if (!gameState) return null;

  const teamAPlayers = visibility.showTeamA ? (teams.A?.players || []).filter((p) => p.onPitch) : [];
  const teamBPlayers = visibility.showTeamB ? (teams.B?.players || []).filter((p) => p.onPitch) : [];

  return (
    <div
      ref={wrapperRef}
      className={`relative w-full h-full flex items-center justify-center ${
        is3D ? 'stage-3d-wrapper' : ''
      } ${className}`}
    >
      <div
        ref={stageRef}
        onPointerDown={() => interactive && onSelectObject?.(null)}
        className={`relative shrink-0 shadow-2xl ${is3D ? 'stage-3d-plane' : 'stage-2d-plane'}`}
        style={{
          width: stageDims ? `${stageDims.width}px` : '100%',
          height: stageDims ? `${stageDims.height}px` : 'auto',
          aspectRatio: '16 / 9',
          overflow: is3D ? 'visible' : 'hidden',
          borderRadius: '10px',
          touchAction: 'none',
        }}
      >
        <PitchSVG backgroundMode="2d" />

        {/* Onion-skin keyframe ghost trails (/control only!) */}
        {interactive && <GhostTrailsSVG gameState={gameState} showGhostTrails={showGhostTrails} />}

        {/* Optional Broadcast Scorebug */}
        {visibility.showScorebug && (
          <div
            className="absolute top-2.5 left-1/2 -translate-x-1/2 flex items-center rounded-md overflow-hidden shadow-2xl pointer-events-none"
            style={{ zIndex: 42, border: '1px solid rgba(255,255,255,0.2)' }}
          >
            <div
              className="flex items-center gap-2 px-3 py-1"
              style={{ background: teams.A?.primaryColor || '#dc2626' }}
            >
              {teams.A?.crest && (
                <img src={teams.A.crest} alt="" className="w-4 h-4 rounded-full object-cover bg-white" />
              )}
              <span className="font-display font-extrabold text-sm tracking-wider text-white">
                {teams.A?.abbr}
              </span>
            </div>
            <div className="bg-slate-950/95 px-2.5 py-1 text-[10px] font-black tracking-widest text-amber-400">
              VS
            </div>
            <div
              className="flex items-center gap-2 px-3 py-1"
              style={{ background: teams.B?.primaryColor || '#0284c7' }}
            >
              <span className="font-display font-extrabold text-sm tracking-wider text-white">
                {teams.B?.abbr}
              </span>
              {teams.B?.crest && (
                <img src={teams.B.crest} alt="" className="w-4 h-4 rounded-full object-cover bg-white" />
              )}
            </div>
          </div>
        )}

        {/* Telestrator Drawing Layer */}
        <TelestratorCanvas
          drawings={gameState.drawings || []}
          liveStroke={liveStroke}
          activeTool={activeTool}
          strokeColor={strokeColor}
          strokeWidth={strokeWidth}
          curveFlip={curveFlip}
          interactive={interactive}
          isFadingOut={drawingsFading}
          onLiveStroke={onLiveStroke}
          onCommitStroke={onCommitStroke}
          onEraseStroke={onEraseStroke}
        />

        {/* Field Equipment & Tactical Objects */}
        <EquipmentLayer
          objects={objects}
          objectElsRef={objectElsRef}
          is3D={is3D}
          interactive={interactive && activeTool === 'select'}
          selectedObjectId={selectedObjectId}
          onObjectPointerDown={handleObjectPointerDown}
          onRotateObject={onRotateObject}
          onRemoveObject={onRemoveObject}
        />

        {/* Team A Players */}
        {teamAPlayers.map((player) => {
          const key = `A:${player.id}`;
          return (
            <PlayerToken
              key={key}
              ref={(el) => {
                if (el) playerElsRef.current.set(key, el);
                else playerElsRef.current.delete(key);
              }}
              player={player}
              team={teams.A}
              showName={visibility.showNames !== false}
              showNumber={visibility.showNumbers !== false}
              tokenStyle={visibility.tokenStyle === 'circle' ? 'circle' : 'sprite'}
              is3D={is3D}
              isDragging={draggingId === key}
              isHighlighted={substituteHighlightId === player.id}
              interactive={interactive && activeTool === 'select'}
              onPointerDown={handlePlayerPointerDown}
            />
          );
        })}

        {/* Team B Players */}
        {teamBPlayers.map((player) => {
          const key = `B:${player.id}`;
          return (
            <PlayerToken
              key={key}
              ref={(el) => {
                if (el) playerElsRef.current.set(key, el);
                else playerElsRef.current.delete(key);
              }}
              player={player}
              team={teams.B}
              showName={visibility.showNames !== false}
              showNumber={visibility.showNumbers !== false}
              tokenStyle={visibility.tokenStyle === 'circle' ? 'circle' : 'sprite'}
              is3D={is3D}
              isDragging={draggingId === key}
              isHighlighted={substituteHighlightId === player.id}
              interactive={interactive && activeTool === 'select'}
              onPointerDown={handlePlayerPointerDown}
            />
          );
        })}

        {/* Soccer Ball */}
        {visibility.showBall !== false && (
          <SoccerBall
            ballRef={ballElRef}
            ball={gameState.ball}
            is3D={is3D}
            isDragging={draggingId === 'BALL'}
            interactive={interactive && activeTool === 'select'}
            onPointerDown={handleBallPointerDown}
          />
        )}
      </div>
    </div>
  );
}
