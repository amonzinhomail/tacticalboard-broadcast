import { useEffect, useState, useCallback, useRef } from 'react';
import { getSocket } from '../lib/socket.js';
import VmixStadium3D from '../components/VmixStadium3D.jsx';
import TacticalStage from '../components/TacticalStage.jsx';

export default function VmixPage() {
  const [gameState, setGameState] = useState(null);
  const [liveStroke, setLiveStroke] = useState(null);
  const [drawingsFading, setDrawingsFading] = useState(false);
  const [tweenSignal, setTweenSignal] = useState(null);
  const [substituteHighlightId, setSubstituteHighlightId] = useState(null);
  const [remoteCameraSeq, setRemoteCameraSeq] = useState(0);
  const [showCamHud, setShowCamHud] = useState(false);
  const socketRef = useRef(null);
  const fadeTimerRef = useRef(null);

  // /vmix is always rendered in Broadcast 3D mode
  const isAlpha = false;

  useEffect(() => {
    document.documentElement.classList.add('vmix-mode');
    document.body.classList.add('vmix-mode');
    return () => {
      document.documentElement.classList.remove('vmix-mode', 'vmix-alpha');
      document.body.classList.remove('vmix-mode', 'vmix-alpha');
    };
  }, []);

  const triggerHighlight = useCallback((playerId) => {
    if (!playerId) return;
    setSubstituteHighlightId(playerId);
    setTimeout(() => setSubstituteHighlightId(null), 1900);
  }, []);

  useEffect(() => {
    const socket = getSocket();
    socketRef.current = socket;

    const onSync = (state) => setGameState(state);

    const onPlayerMoved = ({ teamId, playerId, x, y }) => {
      setGameState((prev) => {
        if (!prev) return prev;
        const team = prev.teams[teamId];
        if (!team) return prev;
        return {
          ...prev,
          teams: {
            ...prev.teams,
            [teamId]: {
              ...team,
              players: team.players.map((p) => (p.id === playerId ? { ...p, x, y } : p)),
            },
          },
        };
      });
    };

    const onBallMoved = (ball) => setGameState((prev) => (prev ? { ...prev, ball } : prev));

    const onObjectsUpdated = (objects) => setGameState((prev) => (prev ? { ...prev, objects } : prev));

    const onObjectMoved = ({ id, x, y }) => {
      setGameState((prev) =>
        prev
          ? { ...prev, objects: (prev.objects || []).map((o) => (o.id === id ? { ...o, x, y } : o)) }
          : prev
      );
    };

    const onFormationApplied = ({ teamId, formation, players, ball }) => {
      setGameState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          ball: ball || prev.ball,
          teams: { ...prev.teams, [teamId]: { ...prev.teams[teamId], formation, players } },
        };
      });
      setTweenSignal({ id: Date.now(), durationMs: 680 });
    };

    const onFieldInverted = ({ sidesInverted, teams, ball }) => {
      setGameState((prev) => (prev ? { ...prev, sidesInverted, teams, ball } : prev));
      setTweenSignal({ id: Date.now(), durationMs: 680 });
    };

    const onTeamUpdated = ({ teamId, team, substituteHighlight }) => {
      setGameState((prev) => (prev ? { ...prev, teams: { ...prev.teams, [teamId]: team } } : prev));
      if (substituteHighlight) triggerHighlight(substituteHighlight);
    };

    const onVisibilityUpdated = (visibility) => setGameState((prev) => (prev ? { ...prev, visibility } : prev));

    const onCameraUpdated = ({ preset, pose }) => {
      setGameState((prev) => (prev ? { ...prev, cameraPreset: preset, cameraPose: pose ?? null } : prev));
      setRemoteCameraSeq((s) => s + 1);
    };

    const onCameraPoseUpdated = ({ pose }) => {
      setGameState((prev) => (prev ? { ...prev, cameraPose: pose } : prev));
      setRemoteCameraSeq((s) => s + 1);
    };

    const onArenaMediaUpdated = (arenaMedia) => {
      setGameState((prev) => (prev ? { ...prev, arenaMedia } : prev));
    };

    const onVmixModeUpdated = ({ mode }) => {
      setGameState((prev) => (prev ? { ...prev, vmixMode: mode } : prev));
    };

    const onDrawLive = (stroke) => setLiveStroke(stroke);
    const onDrawAdded = (stroke) => {
      setLiveStroke(null);
      setGameState((prev) => (prev ? { ...prev, drawings: [...prev.drawings, stroke] } : prev));
    };
    const onDrawSync = ({ drawings }) => setGameState((prev) => (prev ? { ...prev, drawings } : prev));
    const onDrawCleared = ({ fadeMs = 450 }) => {
      setLiveStroke(null);
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
      setDrawingsFading(true);
      fadeTimerRef.current = setTimeout(() => {
        setGameState((prev) => (prev ? { ...prev, drawings: [] } : prev));
        setDrawingsFading(false);
        fadeTimerRef.current = null;
      }, fadeMs);
    };

    const onAnimUpdated = ({ animation }) => {
      setGameState((prev) => (prev ? { ...prev, animation } : prev));
    };

    const onAnimFrameJump = ({ animation, teams, ball, objects, tweenMs }) => {
      setGameState((prev) =>
        prev ? { ...prev, animation, teams, ball, objects: objects ?? prev.objects } : prev
      );
      setTweenSignal({ id: Date.now() + Math.random(), durationMs: tweenMs ?? 1100 });
    };

    socket.on('state:sync', onSync);
    socket.on('player:moved', onPlayerMoved);
    socket.on('ball:moved', onBallMoved);
    socket.on('objects:updated', onObjectsUpdated);
    socket.on('object:moved', onObjectMoved);
    socket.on('formation:applied', onFormationApplied);
    socket.on('field:inverted', onFieldInverted);
    socket.on('team:updated', onTeamUpdated);
    socket.on('visibility:updated', onVisibilityUpdated);
    socket.on('camera:updated', onCameraUpdated);
    socket.on('camera:poseUpdated', onCameraPoseUpdated);
    socket.on('arenaMedia:updated', onArenaMediaUpdated);
    socket.on('vmixMode:updated', onVmixModeUpdated);
    socket.on('draw:live', onDrawLive);
    socket.on('draw:added', onDrawAdded);
    socket.on('draw:sync', onDrawSync);
    socket.on('draw:cleared', onDrawCleared);
    socket.on('anim:updated', onAnimUpdated);
    socket.on('anim:frameJump', onAnimFrameJump);

    socket.emit('state:request');

    return () => {
      socket.off('state:sync', onSync);
      socket.off('player:moved', onPlayerMoved);
      socket.off('ball:moved', onBallMoved);
      socket.off('objects:updated', onObjectsUpdated);
      socket.off('object:moved', onObjectMoved);
      socket.off('formation:applied', onFormationApplied);
      socket.off('field:inverted', onFieldInverted);
      socket.off('team:updated', onTeamUpdated);
      socket.off('visibility:updated', onVisibilityUpdated);
      socket.off('camera:updated', onCameraUpdated);
      socket.off('camera:poseUpdated', onCameraPoseUpdated);
      socket.off('arenaMedia:updated', onArenaMediaUpdated);
      socket.off('vmixMode:updated', onVmixModeUpdated);
      socket.off('draw:live', onDrawLive);
      socket.off('draw:added', onDrawAdded);
      socket.off('draw:sync', onDrawSync);
      socket.off('draw:cleared', onDrawCleared);
      socket.off('anim:updated', onAnimUpdated);
      socket.off('anim:frameJump', onAnimFrameJump);
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
    };
  }, [triggerHighlight]);

  // Keyboard shortcuts directly on /vmix (clean feed stays 100% hidden until toggled with C or H!)
  const selectPreset = useCallback((preset) => {
    setGameState((prev) => (prev ? { ...prev, cameraPreset: preset, cameraPose: null } : prev));
    setRemoteCameraSeq((s) => s + 1);
    socketRef.current?.emit('camera:update', { preset });
  }, []);

  const handleCameraPoseChange = useCallback((pose) => {
    setGameState((prev) => (prev ? { ...prev, cameraPose: pose } : prev));
    socketRef.current?.emit('camera:pose', pose);
  }, []);

  const toggleVmixMode = useCallback(() => {
    setGameState((prev) => {
      if (!prev) return prev;
      const next = prev.vmixMode === 'parallax2d' ? 'stadium3d' : 'parallax2d';
      socketRef.current?.emit('vmixMode:update', { mode: next });
      return { ...prev, vmixMode: next };
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const key = e.key.toLowerCase();
      if (key === '1' || key === 'r') selectPreset('broadcast');
      else if (key === '2') selectPreset('tactical');
      else if (key === '3') selectPreset('corner');
      else if (key === '4') selectPreset('behindA');
      else if (key === '5') selectPreset('behindB');
      else if (key === 'm') toggleVmixMode();
      else if (key === 'c' || key === 'h') setShowCamHud((v) => !v);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectPreset, toggleVmixMode]);

  void isAlpha;

  const isParallax = gameState?.vmixMode === 'parallax2d';

  const camButtons = [
    { id: 'broadcast', key: '1', label: 'Câmera TV' },
    { id: 'tactical', key: '2', label: 'Tática Alta' },
    { id: 'corner', key: '3', label: 'Diagonal 3/4' },
    { id: 'behindA', key: '4', label: `Atrás ${gameState?.teams?.A?.abbr || 'A'}` },
    { id: 'behindB', key: '5', label: `Atrás ${gameState?.teams?.B?.abbr || 'B'}` },
  ];

  return (
    <div
      className={`fixed inset-0 w-screen h-screen overflow-hidden ${
        isParallax
          ? 'flex items-center justify-center bg-[radial-gradient(ellipse_at_center,#12243f_0%,#060a12_78%)]'
          : 'bg-[#060e1e]'
      }`}
      style={{ cursor: showCamHud ? 'grab' : 'none' }}
    >
      {isParallax ? (
        <div className="w-full h-full flex items-center justify-center">
          <TacticalStage
            gameState={gameState}
            interactive={false}
            liveStroke={liveStroke}
            drawingsFading={drawingsFading}
            tweenSignal={tweenSignal}
            substituteHighlightId={substituteHighlightId}
            showGhostTrails={false}
          />
        </div>
      ) : (
        <VmixStadium3D
          gameState={gameState}
          liveStroke={liveStroke}
          drawingsFading={drawingsFading}
          tweenSignal={tweenSignal}
          substituteHighlightId={substituteHighlightId}
          enableOrbitControls={true}
          onCameraPoseChange={handleCameraPoseChange}
          remoteCameraSeq={remoteCameraSeq}
        />
      )}

      {/* Discreet camera HUD — hidden by default on air (press C or H to toggle!) */}
      {showCamHud && (
        <div
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 flex flex-wrap items-center justify-center gap-1.5 px-3 py-2 rounded-2xl bg-slate-950/85 border border-sky-400/40 backdrop-blur-md shadow-2xl"
          style={{ cursor: 'default' }}
        >
          <button
            type="button"
            onClick={toggleVmixMode}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
              isParallax
                ? 'bg-amber-400 border-amber-300 text-slate-950 shadow'
                : 'bg-emerald-600 border-emerald-400 text-white shadow'
            }`}
            title="Alternar entre Estádio 3D e 2D Parallax (Tecla M)"
          >
            <span className="opacity-70 mr-1">M</span>
            {isParallax ? '2D Parallax' : 'Estádio 3D'}
          </button>

          {!isParallax && (
            <>
              <span className="h-5 w-px bg-slate-700 mx-0.5" />
              {camButtons.map((cam) => {
                const active = !gameState?.cameraPose && (gameState?.cameraPreset || 'broadcast') === cam.id;
                return (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => selectPreset(cam.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      active
                        ? 'bg-sky-500 border-sky-300 text-slate-950 shadow'
                        : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <span className="opacity-60 mr-1">{cam.key}</span>
                    {cam.label}
                  </button>
                );
              })}
            </>
          )}
          <span className="text-[10px] font-semibold text-slate-400 px-2 border-l border-slate-700">
            {isParallax
              ? 'M trocar p/ Estádio 3D • C ocultar'
              : 'WASD voar • Q/E altura • Shift rápido • Arraste p/ girar • Scroll zoom • C ocultar'}
          </span>
        </div>
      )}
    </div>
  );
}
