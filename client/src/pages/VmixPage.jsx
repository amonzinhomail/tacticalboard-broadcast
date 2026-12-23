import { useEffect, useState, useCallback, useRef } from 'react';
import { getSocket } from '../lib/socket.js';
import TacticalStage from '../components/TacticalStage.jsx';

export default function VmixPage() {
  const [gameState, setGameState] = useState(null);
  const [liveStroke, setLiveStroke] = useState(null);
  const [drawingsFading, setDrawingsFading] = useState(false);
  const [tweenSignal, setTweenSignal] = useState(null);
  const [substituteHighlightId, setSubstituteHighlightId] = useState(null);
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
      socket.off('draw:live', onDrawLive);
      socket.off('draw:added', onDrawAdded);
      socket.off('draw:sync', onDrawSync);
      socket.off('draw:cleared', onDrawCleared);
      socket.off('anim:updated', onAnimUpdated);
      socket.off('anim:frameJump', onAnimFrameJump);
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
    };
  }, [triggerHighlight]);

  void isAlpha;

  return (
    <div
      className="fixed inset-0 w-screen h-screen overflow-hidden flex items-center justify-center bg-[radial-gradient(ellipse_at_center,#12243f_0%,#060a12_78%)]"
      style={{ cursor: 'none' }}
    >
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
    </div>
  );
}
