import { useEffect, useState, useCallback, useRef } from 'react';
import {
  MousePointer2,
  Pencil,
  MoveUpRight,
  Spline,
  Minus,
  Circle,
  Pentagon,
  Eraser,
  Undo2,
  Redo2,
  Trash2,
  Users,
  LayoutGrid,
  Eye,
  EyeOff,
  ArrowLeftRight,
  Wifi,
  WifiOff,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Maximize,
  Minimize,
  Tv,
  FlipHorizontal2,
  Copy,
  Check,
  Radio,
  Film,
  Box,
  CircleDot,
  UserRound,
  Video,
  BoxSelect,
  Settings2,
} from 'lucide-react';
import { getSocket } from '../lib/socket.js';
import { computeFormationPositions, mirrorStagePositions } from '../lib/formations.js';
import TacticalStage from '../components/TacticalStage.jsx';
import VmixStadium3D from '../components/VmixStadium3D.jsx';
import TeamManagerModal from '../components/TeamManagerModal.jsx';
import FormationDrawer from '../components/FormationDrawer.jsx';
import AnimationTimeline from '../components/AnimationTimeline.jsx';
import ObjectsPalette from '../components/ObjectsPalette.jsx';
import Toast from '../components/Toast.jsx';

const DRAWING_TOOLS = [
  { id: 'select', label: 'Mover', icon: MousePointer2 },
  { id: 'pen', label: 'Caneta', icon: Pencil },
  { id: 'arrow', label: 'Seta', icon: MoveUpRight },
  { id: 'curvedArrow', label: 'Curva', icon: Spline },
  { id: 'dashed', label: 'Corrida', icon: Minus },
  { id: 'circle', label: 'Destaque', icon: Circle },
  { id: 'polygon', label: 'Zona', icon: Pentagon },
  { id: 'eraser', label: 'Borracha', icon: Eraser },
];

const STROKE_COLORS = [
  { id: 'yellow', hex: '#facc15', label: 'Amarelo' },
  { id: 'red', hex: '#ef4444', label: 'Vermelho' },
  { id: 'white', hex: '#ffffff', label: 'Branco' },
  { id: 'cyan', hex: '#22d3ee', label: 'Ciano' },
  { id: 'green', hex: '#22c55e', label: 'Verde' },
];

export default function ControlPage({ onNavigate }) {
  const [gameState, setGameState] = useState(null);
  const [clubs, setClubs] = useState([]);
  const [connected, setConnected] = useState(false);
  const [clientsCount, setClientsCount] = useState(1);
  const [networkInfo, setNetworkInfo] = useState(null);
  const [showNetworkPop, setShowNetworkPop] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Active telestrator state
  const [activeTool, setActiveTool] = useState('select');
  const [strokeColor, setStrokeColor] = useState('#facc15');
  const [strokeWidth, setStrokeWidth] = useState(6);
  const [curveFlip, setCurveFlip] = useState(false);
  const [drawingsFading, setDrawingsFading] = useState(false);
  const [substituteHighlightId, setSubstituteHighlightId] = useState(null);
  const [savedPlays, setSavedPlays] = useState([]);
  const [tweenSignal, setTweenSignal] = useState(null);
  const [showTimeline, setShowTimeline] = useState(true);
  const [showObjects, setShowObjects] = useState(false);
  const [showGhostTrails, setShowGhostTrails] = useState(true);
  const [selectedObjectId, setSelectedObjectId] = useState(null);
  const [viewMode, setViewMode] = useState('2d'); // '2d' | '3d' (interactive 3D Real stadium preview!)
  const [remoteCameraSeq, setRemoteCameraSeq] = useState(0);

  // UI Panels (right options panel starts hidden by default — click to open)
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(false);
  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );

  useEffect(() => {
    const check = () => setIsPortrait(window.innerHeight > window.innerWidth);
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);
  const [showTeamsModal, setShowTeamsModal] = useState(false);
  const [showFormations, setShowFormations] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [toast, setToast] = useState(null);

  const socketRef = useRef(null);
  const fadeTimerRef = useRef(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((msg) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2200);
  }, []);

  const triggerHighlight = useCallback((playerId) => {
    if (!playerId) return;
    setSubstituteHighlightId(playerId);
    setTimeout(() => setSubstituteHighlightId(null), 1900);
  }, []);

  // Fetch local LAN IP and initial SQLite clubs list
  useEffect(() => {
    fetch('/api/network')
      .then((r) => r.json())
      .then(setNetworkInfo)
      .catch(() => {});
    fetch('/api/clubs')
      .then((r) => r.json())
      .then((data) => Array.isArray(data) && setClubs(data))
      .catch(() => {});
  }, []);

  const refreshClubs = useCallback(async () => {
    try {
      const r = await fetch('/api/clubs');
      const data = await r.json();
      if (Array.isArray(data)) setClubs(data);
    } catch {
      // ignore
    }
  }, []);

  // Track fullscreen changes
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Socket.io setup
  useEffect(() => {
    const socket = getSocket();
    socketRef.current = socket;

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onClientsCount = ({ count }) => setClientsCount(count);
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

    const onFormationApplied = ({ teamId, formation, players, ball }) => {
      setGameState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          ball: ball || prev.ball,
          teams: {
            ...prev.teams,
            [teamId]: { ...prev.teams[teamId], formation, players },
          },
        };
      });
    };

    const onFieldInverted = ({ sidesInverted, teams, ball }) => {
      setGameState((prev) => (prev ? { ...prev, sidesInverted, teams, ball } : prev));
    };

    const onCustomFormations = (customFormations) => {
      setGameState((prev) => (prev ? { ...prev, customFormations } : prev));
    };

    const onTeamUpdated = ({ teamId, team, substituteHighlight }) => {
      setGameState((prev) => {
        if (!prev) return prev;
        return { ...prev, teams: { ...prev.teams, [teamId]: team } };
      });
      if (substituteHighlight) triggerHighlight(substituteHighlight);
    };

    const onClubsUpdated = (list) => {
      if (Array.isArray(list)) setClubs(list);
    };

    const onClubSaved = ({ club, isNew }) => {
      if (club?.name) {
        showToast(isNew ? `Novo time salvo no banco: ${club.name}` : `Banco atualizado: ${club.name}`);
      }
    };

    const onVisibilityUpdated = (visibility) => {
      setGameState((prev) => (prev ? { ...prev, visibility } : prev));
    };

    const onBackgroundUpdated = ({ mode }) => {
      setGameState((prev) => (prev ? { ...prev, backgroundMode: mode } : prev));
    };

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

    const onDrawAdded = (stroke) => {
      setGameState((prev) => {
        if (!prev) return prev;
        if (prev.drawings.some((d) => d.id === stroke.id)) return prev;
        return { ...prev, drawings: [...prev.drawings, stroke] };
      });
    };

    const onDrawSync = ({ drawings }) => {
      setGameState((prev) => (prev ? { ...prev, drawings } : prev));
    };

    const onDrawCleared = ({ fadeMs = 450 }) => {
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
      setDrawingsFading(true);
      fadeTimerRef.current = setTimeout(() => {
        setGameState((prev) => (prev ? { ...prev, drawings: [] } : prev));
        setDrawingsFading(false);
        fadeTimerRef.current = null;
      }, fadeMs);
    };

    const onObjectsUpdated = (objects) => {
      setGameState((prev) => (prev ? { ...prev, objects } : prev));
    };

    const onObjectMoved = ({ id, x, y }) => {
      setGameState((prev) =>
        prev
          ? { ...prev, objects: (prev.objects || []).map((o) => (o.id === id ? { ...o, x, y } : o)) }
          : prev
      );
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

    const onPlaysUpdated = (list) => {
      if (Array.isArray(list)) setSavedPlays(list);
    };

    setConnected(socket.connected);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('clients:count', onClientsCount);
    socket.on('state:sync', onSync);
    socket.on('player:moved', onPlayerMoved);
    socket.on('ball:moved', onBallMoved);
    socket.on('formation:applied', onFormationApplied);
    socket.on('field:inverted', onFieldInverted);
    socket.on('customFormations:updated', onCustomFormations);
    socket.on('team:updated', onTeamUpdated);
    socket.on('clubs:updated', onClubsUpdated);
    socket.on('club:saved', onClubSaved);
    socket.on('visibility:updated', onVisibilityUpdated);
    socket.on('background:updated', onBackgroundUpdated);
    socket.on('camera:updated', onCameraUpdated);
    socket.on('camera:poseUpdated', onCameraPoseUpdated);
    socket.on('arenaMedia:updated', onArenaMediaUpdated);
    socket.on('vmixMode:updated', onVmixModeUpdated);
    socket.on('draw:added', onDrawAdded);
    socket.on('draw:sync', onDrawSync);
    socket.on('draw:cleared', onDrawCleared);
    socket.on('objects:updated', onObjectsUpdated);
    socket.on('object:moved', onObjectMoved);
    socket.on('anim:updated', onAnimUpdated);
    socket.on('anim:frameJump', onAnimFrameJump);
    socket.on('plays:updated', onPlaysUpdated);

    socket.emit('state:request');

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('clients:count', onClientsCount);
      socket.off('state:sync', onSync);
      socket.off('player:moved', onPlayerMoved);
      socket.off('ball:moved', onBallMoved);
      socket.off('formation:applied', onFormationApplied);
      socket.off('field:inverted', onFieldInverted);
      socket.off('customFormations:updated', onCustomFormations);
      socket.off('team:updated', onTeamUpdated);
      socket.off('clubs:updated', onClubsUpdated);
      socket.off('club:saved', onClubSaved);
      socket.off('visibility:updated', onVisibilityUpdated);
      socket.off('background:updated', onBackgroundUpdated);
      socket.off('camera:updated', onCameraUpdated);
      socket.off('camera:poseUpdated', onCameraPoseUpdated);
      socket.off('arenaMedia:updated', onArenaMediaUpdated);
      socket.off('vmixMode:updated', onVmixModeUpdated);
      socket.off('draw:added', onDrawAdded);
      socket.off('draw:sync', onDrawSync);
      socket.off('draw:cleared', onDrawCleared);
      socket.off('objects:updated', onObjectsUpdated);
      socket.off('object:moved', onObjectMoved);
      socket.off('anim:updated', onAnimUpdated);
      socket.off('anim:frameJump', onAnimFrameJump);
      socket.off('plays:updated', onPlaysUpdated);
    };
  }, [triggerHighlight]);

  // Actions
  const handlePlayerMove = useCallback((teamId, playerId, x, y) => {
    socketRef.current?.emit('player:move', { teamId, playerId, x, y });
  }, []);

  const handlePlayerMoveEnd = useCallback((teamId, playerId, x, y) => {
    setGameState((prev) => {
      if (!prev) return prev;
      const team = prev.teams[teamId];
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
    socketRef.current?.emit('player:move:end', { teamId, playerId, x, y });
  }, []);

  const handleBallMove = useCallback((x, y) => {
    socketRef.current?.emit('ball:move', { x, y });
  }, []);

  const handleBallMoveEnd = useCallback((x, y) => {
    setGameState((prev) => (prev ? { ...prev, ball: { x, y } } : prev));
    socketRef.current?.emit('ball:move:end', { x, y });
  }, []);

  const handleLiveStroke = useCallback((stroke) => {
    socketRef.current?.emit('draw:live', stroke);
  }, []);

  const handleCommitStroke = useCallback((stroke) => {
    setGameState((prev) => (prev ? { ...prev, drawings: [...prev.drawings, stroke] } : prev));
    socketRef.current?.emit('draw:add', stroke);
  }, []);

  const handleEraseStroke = useCallback((id) => {
    setGameState((prev) =>
      prev ? { ...prev, drawings: prev.drawings.filter((d) => d.id !== id) } : prev
    );
    socketRef.current?.emit('draw:erase', { id });
  }, []);

  const setTokenStyle = (style) => {
    setGameState((prev) =>
      prev ? { ...prev, visibility: { ...prev.visibility, tokenStyle: style } } : prev
    );
    socketRef.current?.emit('visibility:update', { tokenStyle: style });
    const labels = { sprite: 'Sprites', circle: 'Botões', '3d': 'Bonecos 3D' };
    showToast(`Estilo: ${labels[style] || style}`);
  };

  const setVmixMode = (mode) => {
    setGameState((prev) => (prev ? { ...prev, vmixMode: mode } : prev));
    socketRef.current?.emit('vmixMode:update', { mode });
    showToast(mode === 'parallax2d' ? 'Saída vMix: 2D Parallax' : 'Saída vMix: Estádio 3D');
  };

  const setCameraPreset = (preset, label) => {
    setGameState((prev) => (prev ? { ...prev, cameraPreset: preset, cameraPose: null } : prev));
    socketRef.current?.emit('camera:update', { preset });
    showToast(`Câmera 3D: ${label}`);
  };

  const handleCameraPoseChange = useCallback((pose) => {
    setGameState((prev) => (prev ? { ...prev, cameraPreset: prev.cameraPreset, cameraPose: pose } : prev));
    socketRef.current?.emit('camera:pose', pose);
  }, []);

  const toggleVisibility = (key) => {
    if (!gameState) return;
    socketRef.current?.emit('visibility:update', { [key]: !gameState.visibility[key] });
  };

  const setTeamFocusMode = (mode) => {
    if (mode === 'both') {
      socketRef.current?.emit('visibility:update', { showTeamA: true, showTeamB: true });
      showToast('Exibindo ambos os times');
    } else if (mode === 'A') {
      socketRef.current?.emit('visibility:update', { showTeamA: true, showTeamB: false });
      showToast(`Foco: ${gameState?.teams?.A?.name}`);
    } else {
      socketRef.current?.emit('visibility:update', { showTeamA: false, showTeamB: true });
      showToast(`Foco: ${gameState?.teams?.B?.name}`);
    }
  };

  const setBackgroundMode = (mode) => {
    socketRef.current?.emit('background:update', { mode });
    const labels = { '2d': 'Campo 2D', '3d': 'Perspectiva 3D', alpha: 'Fundo Transparente (Alpha)' };
    showToast(`Saída vMix: ${labels[mode]}`);
  };

  const handleApplyPreset = (teamId, preset) => {
    if (!gameState) return;
    const baseSide = teamId === 'A' ? 'left' : 'right';
    const side = gameState.sidesInverted ? (baseSide === 'left' ? 'right' : 'left') : baseSide;
    const positions = computeFormationPositions(preset.id, side);
    socketRef.current?.emit('formation:apply', {
      teamId,
      formationId: preset.id,
      formationName: preset.name,
      positions,
    });
    showToast(`${gameState.teams[teamId].abbr}: ${preset.name}`);
  };

  const handleApplyCustom = (teamId, custom, { mirror = true } = {}) => {
    const shouldMirror = mirror && custom.team && custom.team !== teamId;
    const positions = shouldMirror ? mirrorStagePositions(custom.positions || []) : custom.positions;
    const ball = shouldMirror && custom.ball ? { x: Number((1 - custom.ball.x).toFixed(4)), y: custom.ball.y } : custom.ball;
    socketRef.current?.emit('formation:apply', {
      teamId,
      formationId: custom.id,
      formationName: custom.name,
      positions,
      ball,
    });
    showToast(`Formação aplicada: ${custom.name}${shouldMirror ? ' (espelhada)' : ''}`);
  };

  const handleApplyPattern = (teamId, label, positions) => {
    socketRef.current?.emit('formation:apply', {
      teamId,
      formationId: `pattern-${label}`,
      formationName: label,
      positions,
    });
    showToast(`${gameState?.teams?.[teamId]?.abbr}: ${label}`);
  };

  const handleSavePattern = (teamId, label, positions) => {
    socketRef.current?.emit('formation:saveCustom', {
      name: label,
      teamId,
      includeBall: false,
      positions,
    });
    socketRef.current?.emit('formation:apply', {
      teamId,
      formationId: `pattern-${label}`,
      formationName: label,
      positions,
    });
    showToast(`Formação personalizada salva: "${label}"`);
  };

  const handleSaveCustom = ({ name, teamId, includeBall }) => {
    socketRef.current?.emit('formation:saveCustom', { name, teamId, includeBall });
    showToast(`Salva: "${name}"`);
  };

  const handleDeleteCustom = (id) => {
    socketRef.current?.emit('formation:deleteCustom', { id });
    showToast('Formação removida');
  };

  const handleInvertSide = () => {
    socketRef.current?.emit('field:invert');
    showToast('Lados invertidos');
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      showToast('Use "Adicionar à Tela Inicial" para tela cheia no iPad');
    }
  };

  const copyControlUrl = () => {
    const url = networkInfo?.controlUrl || window.location.href;
    navigator.clipboard?.writeText(url);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 1800);
  };

  const vis = gameState?.visibility || {};
  const bgMode = gameState?.backgroundMode || '2d';

  return (
    <div className="fixed inset-0 flex flex-col bg-[#060a12] text-slate-100 overflow-hidden select-none">
      {/* Top Broadcast Control Bar */}
      <header className="h-11 sm:h-12 lg:h-13 shrink-0 flex items-center justify-between px-1.5 sm:px-3 border-b border-slate-800/90 bg-[#090f1d]/95 z-40 gap-1 sm:gap-2 overflow-x-auto no-scrollbar">
        {/* Left: Brand & WS Status */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-700 flex items-center justify-center shadow">
              <Radio className="w-4 h-4 text-white" />
            </div>
            <div className="hidden sm:flex flex-col leading-none">
              <span className="font-display font-extrabold text-base tracking-wider uppercase text-white">
                TacticalBoard
              </span>
              <span className="text-[9px] font-bold tracking-[0.22em] text-amber-400 uppercase">
                Broadcast Control
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowNetworkPop((v) => !v)}
            className={`flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-full text-[10px] sm:text-[11px] font-bold border transition cursor-pointer ${
              connected
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-rose-500/20 border-rose-500/50 text-rose-300 animate-pulse'
            }`}
          >
            {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{connected ? 'ONLINE' : 'OFFLINE'}</span>
            {connected && (
              <span className="text-[10px] opacity-75 ml-0.5 hidden md:inline">
                ({clientsCount})
              </span>
            )}
          </button>
        </div>

        {/* Center: Primary Quick Actions */}
        <div className="flex items-center gap-1 sm:gap-1.5 lg:gap-2 shrink-0">
          {/* 2D / 3D Real View Mode Toggle */}
          <button
            type="button"
            onClick={() => {
              setViewMode((v) => {
                const next = v === '3d' ? '2d' : '3d';
                showToast(next === '3d' ? 'Visualização: 3D Real (Estádio)' : 'Visualização: 2D (Precisão)');
                return next;
              });
            }}
            className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl text-xs font-extrabold transition active:scale-95 cursor-pointer ${
              viewMode === '3d'
                ? 'bg-sky-500 text-slate-950 shadow-lg shadow-sky-900/40'
                : 'bg-slate-800/90 hover:bg-slate-700 text-sky-300 border border-sky-500/40'
            }`}
            title="Alternar entre Campo 2D e Estádio 3D Real interativo"
          >
            <Video className="w-4 h-4" />
            <span className="hidden sm:inline">{viewMode === '3d' ? 'Voltar 2D' : '3D Real'}</span>
          </button>

          {/* Keyframe Animation Studio & Objects Buttons */}
          <button
            type="button"
            onClick={() => setShowTimeline((v) => !v)}
            className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer ${
              showTimeline
                ? 'bg-emerald-600 text-white shadow-lg'
                : 'bg-slate-800/90 hover:bg-slate-700 text-white border border-slate-700'
            }`}
            title="Abrir / Ocultar Timeline de Animação Frame a Frame"
          >
            <Film className="w-4 h-4" />
            <span className="hidden md:inline">Animação</span>
            {(gameState?.animation?.frames?.length || 0) > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-black/30 text-[10px] font-black leading-none">
                {gameState.animation.frames.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowObjects((v) => !v)}
            className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer ${
              showObjects
                ? 'bg-amber-400 text-slate-950 shadow-lg'
                : 'bg-slate-800/90 hover:bg-slate-700 text-white border border-slate-700'
            }`}
            title="Inserir cones, mini-gols, barreiras, textos, etc."
          >
            <Box className="w-4 h-4" />
            <span className="hidden md:inline">Objetos</span>
            {(gameState?.objects?.length || 0) > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-black/25 text-[10px] font-black leading-none">
                {gameState.objects.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowFormations((v) => !v)}
            className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer ${
              showFormations
                ? 'bg-amber-400 text-slate-950 shadow-lg'
                : 'bg-slate-800/90 hover:bg-slate-700 text-white border border-slate-700'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            <span className="hidden md:inline">Formações</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTeamsModal(true)}
            className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-white text-xs font-bold transition active:scale-95 cursor-pointer"
          >
            <Users className="w-4 h-4 text-sky-400" />
            <span className="hidden md:inline">Times</span>
            {clubs.length > 0 && (
              <span className="hidden sm:inline px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-[10px] font-black leading-none">
                {clubs.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleInvertSide}
            className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-white text-xs font-bold transition active:scale-95 cursor-pointer"
            title="Inverter Lado de Ataque"
          >
            <ArrowLeftRight className="w-4 h-4 text-emerald-400" />
            <span className="hidden lg:inline">Inverter</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (window.confirm('Resetar apenas as posições dos jogadores e da bola para a formação atual?')) {
                socketRef.current?.emit('state:reset');
                setSelectedObjectId(null);
                showToast('Posições resetadas');
              }
            }}
            className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/50 text-amber-300 text-xs font-bold transition active:scale-95 cursor-pointer"
            title="Resetar Campo"
          >
            <RotateCcw className="w-4 h-4" />
            <span className="hidden sm:inline">Resetar</span>
          </button>

          {/* Undo / Redo */}
          <div className="flex items-center bg-slate-900 border border-slate-800 rounded-xl overflow-hidden ml-0.5 sm:ml-1">
            <button
              type="button"
              onClick={() => socketRef.current?.emit('draw:undo')}
              className="p-1.5 sm:p-2 hover:bg-slate-800 text-slate-200 cursor-pointer active:scale-90 transition"
              title="Desfazer (Undo)"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => socketRef.current?.emit('draw:redo')}
              className="p-1.5 sm:p-2 hover:bg-slate-800 text-slate-200 border-l border-slate-800 cursor-pointer active:scale-90 transition"
              title="Refazer (Redo)"
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right: Big Clear Drawings + Fullscreen + Panel Toggles */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              socketRef.current?.emit('draw:clear');
              showToast('Desenhos limpos');
            }}
            className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold uppercase tracking-wide shadow-lg shadow-rose-900/40 active:scale-95 transition cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span className="hidden sm:inline">Limpar</span>
          </button>

          <button
            type="button"
            onClick={() => (onNavigate ? onNavigate('/config') : (window.location.href = '/config'))}
            className="p-1.5 sm:p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-emerald-300 border border-slate-700 cursor-pointer"
            title="Configurar Telões & Comerciais (/config)"
          >
            <Settings2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer hidden sm:flex"
            title="Tela Cheia"
          >
            {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setLeftOpen((v) => !v)}
            className="p-1.5 sm:p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
            title="Alternar barra de desenho"
          >
            {leftOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setRightOpen((v) => !v)}
            className="p-1.5 sm:p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
            title="Alternar painel de exibição"
          >
            {rightOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Network Info Popover (outside scrollable header so it is never clipped) */}
      {showNetworkPop && (
        <div className="fixed top-12 sm:top-14 left-2 right-2 sm:left-3 sm:right-auto z-[90] broadcast-panel rounded-xl p-3.5 shadow-2xl sm:w-72 space-y-2.5 border border-slate-700">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Conexão na Rede Local
            </span>
            <button
              type="button"
              onClick={() => setShowNetworkPop(false)}
              className="text-xs text-slate-400 hover:text-white px-1 cursor-pointer"
            >
              ✕
            </button>
          </div>
          <div className="space-y-1">
            <div className="text-[10px] uppercase text-slate-400 font-semibold">
              Tablet (Control {networkInfo?.httpsEnabled ? 'HTTPS Seguro' : 'HTTP'})
            </div>
            <div className="flex items-center gap-1.5 bg-slate-950 rounded-lg px-2.5 py-1.5 border border-slate-800">
              <code className="text-[11px] text-emerald-300 truncate flex-1">
                {networkInfo?.controlUrl || window.location.href}
              </code>
              <button
                type="button"
                onClick={copyControlUrl}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
          {networkInfo?.caCertUrl && (
            <a
              href={networkInfo.caCertUrl}
              className="block w-full text-center px-2.5 py-1.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-300 text-[11px] font-bold transition"
            >
              Baixar Certificado CA (iPad / Android)
            </a>
          )}
          <div className="space-y-1">
            <div className="text-[10px] uppercase text-slate-400 font-semibold">vMix Browser Input</div>
            <div className="flex items-center gap-1.5 bg-slate-950 rounded-lg px-2.5 py-1.5 border border-slate-800">
              <code className="text-[11px] text-sky-300 truncate flex-1">
                {networkInfo?.vmixUrl || `${window.location.origin}/vmix`}
              </code>
              <a
                href="/vmix"
                target="_blank"
                rel="noreferrer"
                className="text-[10px] font-bold text-amber-400 hover:underline shrink-0"
              >
                Abrir
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Main Workspace (Vertical stack in portrait, classic 3-column in landscape) */}
      <div className={`flex-1 flex min-h-0 relative overflow-hidden ${isPortrait ? 'flex-col-reverse' : 'flex-row'}`}>
        {/* Retractable Telestrator Dock (horizontal scrollable strip on portrait, vertical sidebar on landscape) */}
        <aside
          className={`shrink-0 flex bg-[#090f1d] border-slate-800/90 transition-all duration-200 no-scrollbar ${
            isPortrait
              ? leftOpen
                ? 'flex-row items-center gap-1.5 border-t px-2 py-1.5 overflow-x-auto w-full'
                : 'h-0 p-0 border-t-0 overflow-hidden'
              : leftOpen
              ? 'flex-col gap-1 sm:gap-1.5 border-r w-[58px] sm:w-[68px] lg:w-[78px] p-1 sm:p-1.5 overflow-y-auto'
              : 'w-0 p-0 border-r-0 overflow-hidden'
          }`}
        >
          {/* Drawing Tools */}
          <div className={`flex shrink-0 ${isPortrait ? 'flex-row gap-1' : 'flex-col gap-1'}`}>
            {DRAWING_TOOLS.map((tool) => {
              const Icon = tool.icon;
              const active = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setActiveTool(tool.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 rounded-xl font-bold transition active:scale-95 cursor-pointer shrink-0 ${
                    isPortrait ? 'min-w-[50px] py-1.5 px-1.5 text-[9px]' : 'py-1.5 text-[9.5px]'
                  } ${
                    active
                      ? 'bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/20'
                      : 'bg-slate-900/90 text-slate-300 hover:bg-slate-800 border border-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tool.label}</span>
                </button>
              );
            })}
          </div>

          {/* Flip Curve direction button (visible when Curved Arrow selected) */}
          {activeTool === 'curvedArrow' && (
            <button
              type="button"
              onClick={() => setCurveFlip((f) => !f)}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-300 text-[9px] font-bold cursor-pointer active:scale-95 shrink-0 ${
                isPortrait ? 'px-2 py-1.5' : 'py-1'
              }`}
              title="Inverter curvatura da seta"
            >
              <FlipHorizontal2 className="w-4 h-4" />
              <span>{curveFlip ? 'Arco B' : 'Arco A'}</span>
            </button>
          )}

          {/* Color Palette */}
          <div
            className={`flex items-center shrink-0 ${
              isPortrait
                ? 'flex-row gap-1.5 border-l border-slate-800 pl-2'
                : 'flex-col gap-1.5 border-t border-slate-800 pt-1.5'
            }`}
          >
            {STROKE_COLORS.map((c) => {
              const active = strokeColor === c.hex;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setStrokeColor(c.hex);
                    if (activeTool === 'select' || activeTool === 'eraser') setActiveTool('pen');
                  }}
                  title={c.label}
                  className={`w-7 h-7 rounded-full border-2 transition cursor-pointer active:scale-90 shrink-0 ${
                    active ? 'scale-110 border-white ring-2 ring-amber-400/60 shadow-lg' : 'border-slate-700'
                  }`}
                  style={{ background: c.hex }}
                />
              );
            })}
          </div>

          {/* Stroke Weight */}
          <div
            className={`flex items-center shrink-0 ${
              isPortrait
                ? 'flex-row gap-1 border-l border-slate-800 pl-2'
                : 'flex-col gap-1 border-t border-slate-800 pt-1.5'
            }`}
          >
            {[
              { w: 4, label: 'Fino' },
              { w: 6, label: 'Méd' },
              { w: 10, label: 'Gros' },
            ].map((sz) => (
              <button
                key={sz.w}
                type="button"
                onClick={() => setStrokeWidth(sz.w)}
                className={`flex items-center justify-center rounded-lg text-[9px] font-bold cursor-pointer shrink-0 ${
                  isPortrait ? 'w-8 h-8' : 'w-full py-1'
                } ${
                  strokeWidth === sz.w
                    ? 'bg-slate-700 text-white ring-1 ring-amber-400'
                    : 'bg-slate-900 text-slate-400 hover:bg-slate-800'
                }`}
              >
                <span
                  className="rounded-full bg-current inline-block"
                  style={{ width: `${sz.w + 2}px`, height: `${sz.w + 2}px` }}
                />
              </button>
            ))}
          </div>
        </aside>

        {/* Center Interactive Tactical Pitch (2D precision OR live 3D Real stadium with OrbitControls!) */}
        <main className="flex-1 min-w-0 min-h-0 flex items-center justify-center p-1 sm:p-2 lg:p-3 bg-[radial-gradient(circle_at_center,#101a2e_0%,#060a12_100%)] overflow-hidden relative">
          {viewMode === '3d' ? (
            <div className="relative w-full h-full rounded-xl overflow-hidden border border-sky-500/35 shadow-2xl">
              <VmixStadium3D
                gameState={gameState}
                drawingsFading={drawingsFading}
                tweenSignal={tweenSignal}
                substituteHighlightId={substituteHighlightId}
                enableOrbitControls={true}
                onCameraPoseChange={handleCameraPoseChange}
                remoteCameraSeq={remoteCameraSeq}
              />
              <div className="absolute top-3 left-3 pointer-events-none flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-950/80 border border-sky-400/40 text-[11px] font-bold text-sky-200 backdrop-blur">
                <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse" />
                3D Real — WASD voar • Q/E altura • Shift rápido • arraste p/ girar • scroll zoom (sincroniza com vMix)
              </div>
            </div>
          ) : (
            <>
              {/* Active Tool Hint Pill (hidden on very short tablet viewports to maximize pitch) */}
              <div className="hidden lg:flex absolute top-2 left-1/2 -translate-x-1/2 z-30 pointer-events-none items-center gap-2 px-3 py-1 rounded-full bg-slate-950/75 border border-slate-700/60 text-[10px] font-semibold text-slate-300 backdrop-blur">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ background: activeTool === 'select' ? '#22c55e' : strokeColor }}
                />
                {activeTool === 'select'
                  ? 'Modo Mover — arraste jogadores ou a bola'
                  : activeTool === 'polygon'
                  ? 'Zona — toque para criar vértices e feche a área'
                  : activeTool === 'eraser'
                  ? 'Borracha — toque ou deslize sobre um desenho'
                  : `Telestrator: ${DRAWING_TOOLS.find((t) => t.id === activeTool)?.label}`}
              </div>

              <div
                className="w-full h-full flex items-center justify-center min-w-0 min-h-0"
                style={{
                  backgroundImage:
                    bgMode === 'alpha'
                      ? 'linear-gradient(45deg, rgba(255,255,255,0.06) 25%, transparent 25%), linear-gradient(-45deg, rgba(255,255,255,0.06) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(255,255,255,0.06) 75%), linear-gradient(-45deg, transparent 75%, rgba(255,255,255,0.06) 75%)'
                      : 'none',
                  backgroundSize: '24px 24px',
                  backgroundPosition: '0 0, 0 12px, 12px -12px, -12px 0px',
                  borderRadius: '10px',
                }}
              >
                <TacticalStage
                  gameState={gameState}
                  interactive={true}
                  activeTool={activeTool}
                  strokeColor={strokeColor}
                  strokeWidth={strokeWidth}
                  curveFlip={curveFlip}
                  drawingsFading={drawingsFading}
                  tweenSignal={tweenSignal}
                  substituteHighlightId={substituteHighlightId}
                  showGhostTrails={showGhostTrails}
                  selectedObjectId={selectedObjectId}
                  onSelectObject={setSelectedObjectId}
                  onPlayerMove={handlePlayerMove}
                  onPlayerMoveEnd={handlePlayerMoveEnd}
                  onBallMove={handleBallMove}
                  onBallMoveEnd={handleBallMoveEnd}
                  onObjectMove={(id, x, y) => socketRef.current?.emit('object:move', { id, x, y })}
                  onObjectMoveEnd={(id, x, y) => {
                    setGameState((prev) =>
                      prev
                        ? { ...prev, objects: (prev.objects || []).map((o) => (o.id === id ? { ...o, x, y } : o)) }
                        : prev
                    );
                    socketRef.current?.emit('object:move:end', { id, x, y });
                  }}
                  onRotateObject={(obj) => {
                    socketRef.current?.emit('object:update', {
                      id: obj.id,
                      patch: { rotation: ((obj.rotation || 0) + 45) % 360 },
                    });
                  }}
                  onRemoveObject={(id) => {
                    setSelectedObjectId(null);
                    socketRef.current?.emit('object:remove', { id });
                    showToast('Objeto removido');
                  }}
                  onLiveStroke={handleLiveStroke}
                  onCommitStroke={handleCommitStroke}
                  onEraseStroke={handleEraseStroke}
                />
              </div>
            </>
          )}
        </main>

        {/* Backdrop when right options drawer floats open in portrait mode */}
        {isPortrait && rightOpen && (
          <div
            className="fixed inset-0 bg-black/50 z-40"
            onClick={() => setRightOpen(false)}
          />
        )}

        {/* Right Retractable Broadcast Options Dock (hidden by default; floats cleanly over pitch in portrait!) */}
        <aside
          className={`flex flex-col gap-2 sm:gap-2.5 bg-[#090f1d] border-l border-slate-800/90 transition-all duration-200 overflow-y-auto no-scrollbar ${
            isPortrait
              ? rightOpen
                ? 'fixed top-11 sm:top-12 right-0 bottom-0 w-[210px] p-3 z-50 shadow-2xl'
                : 'hidden'
              : rightOpen
              ? 'shrink-0 w-[152px] sm:w-[168px] lg:w-[186px] p-2'
              : 'shrink-0 w-0 p-0 border-l-0 overflow-hidden'
          }`}
        >
          {/* Team Focus Mode */}
          {gameState && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Análise de Time
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  onClick={() => setTeamFocusMode('both')}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    vis.showTeamA && vis.showTeamB
                      ? 'bg-slate-700 border-slate-500 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  Ambos os Times
                </button>
                <button
                  type="button"
                  onClick={() => setTeamFocusMode('A')}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    vis.showTeamA && !vis.showTeamB
                      ? 'bg-slate-700 border-amber-400 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-300'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full shrink-0 border"
                    style={{
                      background: gameState.teams.A.primaryColor,
                      borderColor: gameState.teams.A.secondaryColor,
                    }}
                  />
                  Só {gameState.teams.A.abbr}
                </button>
                <button
                  type="button"
                  onClick={() => setTeamFocusMode('B')}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    !vis.showTeamA && vis.showTeamB
                      ? 'bg-slate-700 border-amber-400 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-300'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full shrink-0 border"
                    style={{
                      background: gameState.teams.B.primaryColor,
                      borderColor: gameState.teams.B.secondaryColor,
                    }}
                  />
                  Só {gameState.teams.B.abbr}
                </button>
              </div>
            </div>
          )}

          {/* Player Token Style (Sprites vs Classic Buttons vs 3D Real Figurines) */}
          <div className="space-y-1.5 border-t border-slate-800 pt-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Estilo dos Jogadores
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                onClick={() => setTokenStyle('sprite')}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border transition active:scale-95 cursor-pointer ${
                  (vis.tokenStyle || 'sprite') === 'sprite'
                    ? 'bg-amber-400 border-amber-300 text-slate-950 shadow'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <UserRound className="w-3.5 h-3.5 shrink-0" />
                <span>Sprites</span>
              </button>
              <button
                type="button"
                onClick={() => setTokenStyle('circle')}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border transition active:scale-95 cursor-pointer ${
                  vis.tokenStyle === 'circle'
                    ? 'bg-amber-400 border-amber-300 text-slate-950 shadow'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <CircleDot className="w-3.5 h-3.5 shrink-0" />
                <span>Botões</span>
              </button>
              <button
                type="button"
                onClick={() => setTokenStyle('3d')}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border transition active:scale-95 cursor-pointer ${
                  vis.tokenStyle === '3d'
                    ? 'bg-amber-400 border-amber-300 text-slate-950 shadow'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <BoxSelect className="w-3.5 h-3.5 shrink-0" />
                <span>3D Real</span>
              </button>
            </div>
          </div>

          {/* /vmix Output Mode (Estádio 3D vs 2D Parallax) */}
          <div className="space-y-1.5 border-t border-slate-800 pt-2.5">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <Tv className="w-3 h-3 text-emerald-400" />
              <span>Saída /vmix</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                onClick={() => setVmixMode('stadium3d')}
                className={`px-3 py-2 rounded-xl text-xs font-bold border text-left transition active:scale-95 cursor-pointer ${
                  (gameState?.vmixMode || 'stadium3d') !== 'parallax2d'
                    ? 'bg-emerald-500 border-emerald-300 text-slate-950 shadow'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                }`}
              >
                Estádio 3D
              </button>
              <button
                type="button"
                onClick={() => setVmixMode('parallax2d')}
                className={`px-3 py-2 rounded-xl text-xs font-bold border text-left transition active:scale-95 cursor-pointer ${
                  gameState?.vmixMode === 'parallax2d'
                    ? 'bg-amber-400 border-amber-300 text-slate-950 shadow'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                }`}
              >
                2D Parallax
              </button>
            </div>
          </div>

          {/* 3D Stadium Camera Presets for /vmix + interactive /control 3D Real mode */}
          <div className="space-y-1.5 border-t border-slate-800 pt-2.5">
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <Video className="w-3 h-3 text-sky-400" />
                <span>Câmera 3D</span>
              </div>
              <button
                type="button"
                onClick={() => setViewMode((v) => (v === '3d' ? '2d' : '3d'))}
                className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-400/40 cursor-pointer"
              >
                {viewMode === '3d' ? 'Ver 2D' : 'Ver 3D'}
              </button>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {[
                { id: 'broadcast', label: 'Câmera TV' },
                { id: 'tactical', label: 'Tática Alta' },
                { id: 'corner', label: 'Diagonal 3/4' },
                { id: 'behindA', label: `Atrás ${gameState?.teams?.A?.abbr || 'Gol A'}` },
                { id: 'behindB', label: `Atrás ${gameState?.teams?.B?.abbr || 'Gol B'}` },
              ].map((cam) => {
                const active = !gameState?.cameraPose && (gameState?.cameraPreset || 'broadcast') === cam.id;
                return (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => setCameraPreset(cam.id, cam.label)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border text-left transition active:scale-95 cursor-pointer ${
                      active
                        ? 'bg-sky-500 border-sky-300 text-slate-950 shadow'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {cam.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Visibility Toggles (Ball, Names, Numbers default ON) */}
          <div className="space-y-1.5 border-t border-slate-800 pt-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Visualização
            </div>
            <div className="flex flex-col gap-1.5">
              {[
                { key: 'showBall', label: 'Bola' },
                { key: 'showNames', label: 'Nomes' },
                { key: 'showNumbers', label: 'Números' },
                { key: 'showScorebug', label: 'Placar Tático' },
              ].map((item) => {
                const on = Boolean(vis[item.key]);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleVisibility(item.key)}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold border transition active:scale-95 cursor-pointer ${
                      on
                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                        : 'bg-slate-900 border-slate-800 text-slate-500'
                    }`}
                  >
                    <span>{item.label}</span>
                    {on ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick Reset */}
          <div className="mt-auto border-t border-slate-800 pt-2.5">
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Resetar apenas as posições dos jogadores e da bola para a formação atual?')) {
                  socketRef.current?.emit('state:reset');
                  showToast('Posições resetadas');
                }
              }}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-rose-950/50 border border-slate-800 hover:border-rose-500/40 text-slate-400 hover:text-rose-300 text-[11px] font-semibold transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Resetar Campo
            </button>
          </div>
        </aside>
      </div>

      {/* Bottom Keyframe Frame-by-Frame Animation Timeline */}
      <AnimationTimeline
        isOpen={showTimeline}
        onClose={() => setShowTimeline(false)}
        animation={gameState?.animation}
        savedPlays={savedPlays}
        showGhostTrails={showGhostTrails}
        onToggleGhostTrails={() => setShowGhostTrails((v) => !v)}
        onCaptureFrame={() => {
          socketRef.current?.emit('anim:captureFrame');
          showToast('Quadro capturado!');
        }}
        onOverwriteFrame={(index) => {
          socketRef.current?.emit('anim:overwriteFrame', { index });
          showToast(`Quadro #${index + 1} atualizado`);
        }}
        onDuplicateFrame={(index) => {
          socketRef.current?.emit('anim:duplicateFrame', { index });
          showToast('Quadro duplicado');
        }}
        onDeleteFrame={(index) => {
          socketRef.current?.emit('anim:deleteFrame', { index });
          showToast('Quadro removido');
        }}
        onSelectFrame={(index) => socketRef.current?.emit('anim:selectFrame', { index })}
        onPlay={() => socketRef.current?.emit('anim:play')}
        onPause={() => socketRef.current?.emit('anim:pause')}
        onStop={() => socketRef.current?.emit('anim:stop')}
        onSetConfig={(patch) => socketRef.current?.emit('anim:setConfig', patch)}
        onClearFrames={() => {
          socketRef.current?.emit('anim:clearFrames');
          showToast('Timeline limpa');
        }}
        onSavePlay={(name) => {
          socketRef.current?.emit('play:save', { name });
          showToast(`Jogada "${name}" salva no banco!`);
        }}
        onLoadPlay={(id) => {
          socketRef.current?.emit('play:load', { id });
          showToast('Jogada carregada');
        }}
        onDeletePlay={(id) => {
          socketRef.current?.emit('play:delete', { id });
          showToast('Jogada excluída');
        }}
      />

      {/* Objects & Equipment Palette */}
      <ObjectsPalette
        isOpen={showObjects}
        onClose={() => setShowObjects(false)}
        objectsCount={gameState?.objects?.length || 0}
        onAddObject={(obj) => {
          socketRef.current?.emit('object:add', obj);
          setActiveTool('select');
          showToast('Objeto inserido — arraste no campo');
        }}
        onClearObjects={() => {
          setSelectedObjectId(null);
          socketRef.current?.emit('object:clear');
          showToast('Objetos removidos');
        }}
      />

      {/* Retractable Bottom Formation Drawer */}
      <FormationDrawer
        isOpen={showFormations}
        onClose={() => setShowFormations(false)}
        teams={gameState?.teams}
        sidesInverted={Boolean(gameState?.sidesInverted)}
        customFormations={gameState?.customFormations || []}
        onApplyPreset={handleApplyPreset}
        onApplyCustom={handleApplyCustom}
        onApplyPattern={handleApplyPattern}
        onSaveCustom={handleSaveCustom}
        onSavePattern={handleSavePattern}
        onDeleteCustom={handleDeleteCustom}
        onInvertSide={handleInvertSide}
      />

      {/* Team, Logo & SQLite Database Modal */}
      <TeamManagerModal
        isOpen={showTeamsModal}
        onClose={() => setShowTeamsModal(false)}
        teams={gameState?.teams}
        clubs={clubs}
        onUpdateTeam={(teamId, patch) => socketRef.current?.emit('team:update', { teamId, patch })}
        onUpdatePlayer={(teamId, playerId, patch) =>
          socketRef.current?.emit('player:update', { teamId, playerId, patch })
        }
        onAddPlayer={(teamId, payload) =>
          socketRef.current?.emit('player:add', { teamId, ...payload })
        }
        onRemovePlayer={(teamId, playerId) =>
          socketRef.current?.emit('player:remove', { teamId, playerId })
        }
        onSubstitute={(teamId, outPlayerId, inPlayerId) => {
          socketRef.current?.emit('player:substitute', { teamId, outPlayerId, inPlayerId });
          showToast('Substituição realizada');
        }}
        onBulkImportPlayers={(teamId, payload) => {
          socketRef.current?.emit('team:bulkImportPlayers', { teamId, ...payload });
        }}
        onLoadClubToPitch={(clubId, teamId) => {
          socketRef.current?.emit('club:loadToPitch', { clubId, teamId });
        }}
        onSaveTeamToDb={(teamId, asNew, nameOverride) => {
          socketRef.current?.emit('club:saveFromPitch', { teamId, asNew, nameOverride });
        }}
        onRefreshClubs={refreshClubs}
        onNotify={showToast}
      />

      <Toast message={toast} />
    </div>
  );
}
