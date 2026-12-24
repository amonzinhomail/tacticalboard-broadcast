import {
  listClubs,
  getClubById,
  listCustomFormations,
  saveCustomFormation,
  removeCustomFormation,
  loadLiveStateFromDb,
  saveLiveStateToDb,
  listSavedPlays,
} from './db.js';

const STAGE_WIDTH = 1920;
const STAGE_HEIGHT = 1080;
const PITCH_RECT = { x: 112, y: 66, w: 1696, h: 948 };

export function pitchToStage(px, py) {
  return {
    x: Number(((PITCH_RECT.x + px * PITCH_RECT.w) / STAGE_WIDTH).toFixed(4)),
    y: Number(((PITCH_RECT.y + py * PITCH_RECT.h) / STAGE_HEIGHT).toFixed(4)),
  };
}

// Formation coordinate map for server-side initial seeding and club loading
const FORMATION_COORDS = {
  '4-3-3': [
    { px: 0.055, py: 0.5 }, { px: 0.19, py: 0.85 }, { px: 0.155, py: 0.62 }, { px: 0.155, py: 0.38 }, { px: 0.19, py: 0.15 },
    { px: 0.27, py: 0.5 }, { px: 0.335, py: 0.72 }, { px: 0.335, py: 0.28 }, { px: 0.43, py: 0.82 }, { px: 0.455, py: 0.5 }, { px: 0.43, py: 0.18 },
  ],
  '4-4-2 Linha': [
    { px: 0.055, py: 0.5 }, { px: 0.185, py: 0.85 }, { px: 0.16, py: 0.62 }, { px: 0.16, py: 0.38 }, { px: 0.185, py: 0.15 },
    { px: 0.33, py: 0.84 }, { px: 0.315, py: 0.61 }, { px: 0.315, py: 0.39 }, { px: 0.33, py: 0.16 }, { px: 0.445, py: 0.61 }, { px: 0.445, py: 0.39 },
  ],
  '4-4-2 Losango': [
    { px: 0.055, py: 0.5 }, { px: 0.195, py: 0.86 }, { px: 0.16, py: 0.62 }, { px: 0.16, py: 0.38 }, { px: 0.195, py: 0.14 },
    { px: 0.255, py: 0.5 }, { px: 0.325, py: 0.72 }, { px: 0.325, py: 0.28 }, { px: 0.38, py: 0.5 }, { px: 0.45, py: 0.62 }, { px: 0.45, py: 0.38 },
  ],
  '4-2-3-1': [
    { px: 0.055, py: 0.5 }, { px: 0.185, py: 0.85 }, { px: 0.155, py: 0.62 }, { px: 0.155, py: 0.38 }, { px: 0.185, py: 0.15 },
    { px: 0.275, py: 0.62 }, { px: 0.275, py: 0.38 }, { px: 0.375, py: 0.82 }, { px: 0.375, py: 0.5 }, { px: 0.375, py: 0.18 }, { px: 0.455, py: 0.5 },
  ],
  '3-5-2': [
    { px: 0.055, py: 0.5 }, { px: 0.16, py: 0.72 }, { px: 0.145, py: 0.5 }, { px: 0.16, py: 0.28 }, { px: 0.315, py: 0.9 },
    { px: 0.275, py: 0.62 }, { px: 0.275, py: 0.38 }, { px: 0.315, py: 0.1 }, { px: 0.365, py: 0.5 }, { px: 0.45, py: 0.62 }, { px: 0.45, py: 0.38 },
  ],
  '3-4-2-1': [
    { px: 0.055, py: 0.5 }, { px: 0.16, py: 0.72 }, { px: 0.145, py: 0.5 }, { px: 0.16, py: 0.28 }, { px: 0.31, py: 0.89 },
    { px: 0.29, py: 0.62 }, { px: 0.29, py: 0.38 }, { px: 0.31, py: 0.11 }, { px: 0.39, py: 0.66 }, { px: 0.39, py: 0.34 }, { px: 0.46, py: 0.5 },
  ],
  '3-4-3': [
    { px: 0.055, py: 0.5 }, { px: 0.16, py: 0.72 }, { px: 0.145, py: 0.5 }, { px: 0.16, py: 0.28 }, { px: 0.3, py: 0.89 },
    { px: 0.29, py: 0.62 }, { px: 0.29, py: 0.38 }, { px: 0.3, py: 0.11 }, { px: 0.43, py: 0.8 }, { px: 0.455, py: 0.5 }, { px: 0.43, py: 0.2 },
  ],
  '5-3-2': [
    { px: 0.055, py: 0.5 }, { px: 0.215, py: 0.89 }, { px: 0.16, py: 0.71 }, { px: 0.145, py: 0.5 }, { px: 0.16, py: 0.29 },
    { px: 0.215, py: 0.11 }, { px: 0.32, py: 0.7 }, { px: 0.29, py: 0.5 }, { px: 0.32, py: 0.3 }, { px: 0.445, py: 0.61 }, { px: 0.445, py: 0.39 },
  ],
};

export function mapClubToPitchTeam(club, teamId, side = 'left') {
  const coords = FORMATION_COORDS[club.defaultFormation] || FORMATION_COORDS['4-3-3'];
  const starters = club.players.filter((p) => p.isStarter).slice(0, 11);
  const reserves = club.players.filter((p) => !starters.includes(p));

  const pitchPlayers = starters.map((p, idx) => {
    const slot = coords[idx] || coords[coords.length - 1];
    const px = side === 'right' ? 1 - slot.px : slot.px;
    const pos = pitchToStage(px, slot.py);
    return {
      id: `${teamId.toLowerCase()}-${p.id}`,
      sourcePlayerId: p.id,
      number: p.number,
      name: p.name,
      role: p.role,
      x: pos.x,
      y: pos.y,
      onPitch: true,
      bench: false,
    };
  });

  const subPlayers = reserves.map((p) => ({
    id: `${teamId.toLowerCase()}-${p.id}`,
    sourcePlayerId: p.id,
    number: p.number,
    name: p.name,
    role: p.role,
    onPitch: false,
    bench: false,
  }));

  return {
    id: teamId,
    clubId: club.id,
    name: club.name,
    abbr: club.abbr,
    primaryColor: club.primaryColor,
    secondaryColor: club.secondaryColor,
    numberColor: club.numberColor,
    crest: club.crest || null,
    spriteKey: club.spriteKey || 'crb',
    formation: club.defaultFormation || '4-3-3',
    players: [...pitchPlayers, ...subPlayers],
  };
}

function seedDefaultCustomFormations() {
  const existing = listCustomFormations();
  if (existing.length > 0) return existing;

  saveCustomFormation({
    id: 'custom-saida-3-1',
    name: 'Saída de Bola 3+1',
    team: 'A',
    createdAt: Date.now(),
    positions: [
      pitchToStage(0.06, 0.5),
      pitchToStage(0.29, 0.87),
      pitchToStage(0.18, 0.72),
      pitchToStage(0.16, 0.5),
      pitchToStage(0.18, 0.28),
      pitchToStage(0.27, 0.5),
      pitchToStage(0.35, 0.68),
      pitchToStage(0.35, 0.32),
      pitchToStage(0.45, 0.85),
      pitchToStage(0.47, 0.5),
      pitchToStage(0.45, 0.15),
    ],
    ball: pitchToStage(0.16, 0.5),
  });

  return saveCustomFormation({
    id: 'custom-escanteio-ofensivo',
    name: 'Escanteio Ofensivo',
    team: 'A',
    createdAt: Date.now() + 1,
    positions: [
      pitchToStage(0.42, 0.5),
      pitchToStage(0.55, 0.58),
      pitchToStage(0.88, 0.53),
      pitchToStage(0.89, 0.45),
      pitchToStage(0.55, 0.42),
      pitchToStage(0.75, 0.52),
      pitchToStage(0.84, 0.61),
      pitchToStage(0.99, 0.99),
      pitchToStage(0.92, 0.58),
      pitchToStage(0.91, 0.49),
      pitchToStage(0.86, 0.37),
    ],
    ball: pitchToStage(0.99, 0.99),
  });
}

export const DEFAULT_ARENA_MEDIA = {
  jumbotronLeft: {
    mode: 'default', // 'default' | 'image' | 'video' | 'hls' | 'camera'
    url: '',
    deviceId: '',
    badge: '● AO VIVO',
    title: 'TACTICALBOARD',
    subtitle: 'BROADCAST STUDIO 3D',
    bgColor: '#091a36',
    accentColor: '#38bdf8',
    textColor: '#ffffff',
  },
  jumbotronRight: {
    mode: 'same', // 'same' | 'default' | 'image' | 'video' | 'hls' | 'camera'
    url: '',
    deviceId: '',
    badge: '● AO VIVO',
    title: 'TACTICALBOARD',
    subtitle: 'BROADCAST STUDIO 3D',
    bgColor: '#091a36',
    accentColor: '#38bdf8',
    textColor: '#ffffff',
  },
  adBoards: {
    mode: 'default', // 'default' | 'image' | 'video' | 'hls' | 'camera'
    url: '',
    deviceId: '',
    text: 'TACTICALBOARD • BROADCAST LIVE • ANÁLISE TÁTICA •',
    bgColor: '#071426',
    accentColor: '#10b981',
    textColor: '#f8fafc',
    scrollSpeed: 1, // 0 = parado, 0.5..3
    repeat: 3,
  },
};

export function mergeArenaMedia(base, patch = {}) {
  const src = base || DEFAULT_ARENA_MEDIA;
  return {
    jumbotronLeft: { ...DEFAULT_ARENA_MEDIA.jumbotronLeft, ...(src.jumbotronLeft || {}), ...(patch.jumbotronLeft || {}) },
    jumbotronRight: { ...DEFAULT_ARENA_MEDIA.jumbotronRight, ...(src.jumbotronRight || {}), ...(patch.jumbotronRight || {}) },
    adBoards: { ...DEFAULT_ARENA_MEDIA.adBoards, ...(src.adBoards || {}), ...(patch.adBoards || {}) },
  };
}

function createDefaultState() {
  const clubs = listClubs();
  const clubA = getClubById('club-crb') || clubs[0];
  const clubB = getClubById('club-csa') || clubs[1] || clubs[0];
  const customFormations = seedDefaultCustomFormations();

  return {
    version: 3,
    updatedAt: Date.now(),
    sidesInverted: false,
    ball: pitchToStage(0.5, 0.5),
    teams: {
      A: mapClubToPitchTeam(clubA, 'A', 'left'),
      B: mapClubToPitchTeam(clubB, 'B', 'right'),
    },
    visibility: {
      showTeamA: true,
      showTeamB: true,
      showBall: true,
      showNames: true,
      showNumbers: true,
      showScorebug: false,
      showPitchLinesInAlpha: false,
      tokenStyle: 'sprite',
    },
    backgroundMode: '3d',
    vmixMode: 'stadium3d', // 'stadium3d' | 'parallax2d'
    cameraPreset: 'broadcast',
    cameraPose: null,
    arenaMedia: mergeArenaMedia(DEFAULT_ARENA_MEDIA),
    objects: [],
    drawings: [],
    redoStack: [],
    customFormations,
    animation: {
      frames: [],
      activeFrameIndex: 0,
      transitionMs: 1100,
      loop: false,
      speed: 1,
      playing: false,
    },
    savedPlays: listSavedPlays(),
  };
}

let gameState = null;
let saveTimer = null;

export function loadState() {
  const stored = loadLiveStateFromDb();
  const customFormations = seedDefaultCustomFormations();
  if (stored && stored.teams && stored.teams.A && stored.teams.B) {
    gameState = {
      ...createDefaultState(),
      ...stored,
      backgroundMode: '3d',
      vmixMode: stored.vmixMode === 'parallax2d' ? 'parallax2d' : 'stadium3d',
      cameraPreset: ['broadcast', 'tactical', 'behindA', 'behindB', 'corner'].includes(stored.cameraPreset)
        ? stored.cameraPreset
        : 'broadcast',
      cameraPose:
        stored.cameraPose && Array.isArray(stored.cameraPose.pos) && Array.isArray(stored.cameraPose.look)
          ? stored.cameraPose
          : null,
      arenaMedia: mergeArenaMedia(stored.arenaMedia),
      visibility: {
        ...createDefaultState().visibility,
        ...(stored.visibility || {}),
        showBall: true,
        showNames: true,
        showNumbers: true,
        tokenStyle: ['sprite', 'circle', '3d'].includes(stored.visibility?.tokenStyle)
          ? stored.visibility.tokenStyle
          : 'sprite',
      },
      drawings: Array.isArray(stored.drawings) ? stored.drawings : [],
      objects: Array.isArray(stored.objects) ? stored.objects : [],
      redoStack: [],
      customFormations,
      animation: {
        frames: Array.isArray(stored.animation?.frames) ? stored.animation.frames : [],
        activeFrameIndex: Number(stored.animation?.activeFrameIndex) || 0,
        transitionMs: Number(stored.animation?.transitionMs) || 1100,
        loop: Boolean(stored.animation?.loop),
        speed: Number(stored.animation?.speed) || 1,
        playing: false,
      },
      savedPlays: listSavedPlays(),
    };
    return gameState;
  }
  gameState = createDefaultState();
  persistNow();
  return gameState;
}

export function getState() {
  if (!gameState) loadState();
  return gameState;
}

export function persistNow() {
  if (!gameState) return;
  try {
    gameState.updatedAt = Date.now();
    const toSave = { ...gameState, redoStack: [] };
    saveLiveStateToDb(toSave);
  } catch (err) {
    console.error('[StateManager] Erro ao salvar no SQLite:', err.message);
  }
}

export function schedulePersist(delayMs = 250) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    persistNow();
  }, delayMs);
}

export function resetState() {
  const state = getState();
  // Reset ONLY player positions (to each team's current formation) and center the ball.
  // Preserve sprites/buttons/3D style, camera preset/pose, vmixMode, arenaMedia,
  // visibility flags, loaded teams, logos, drawings, objects, and saved plays.
  for (const teamId of ['A', 'B']) {
    const team = state.teams?.[teamId];
    if (!team) continue;
    const baseSide = teamId === 'A' ? 'left' : 'right';
    const side = state.sidesInverted ? (baseSide === 'left' ? 'right' : 'left') : baseSide;

    const customMatch = (state.customFormations || []).find((f) => f.name === team.formation);
    const coords = FORMATION_COORDS[team.formation] || FORMATION_COORDS['4-3-3'];
    const onPitch = (team.players || []).filter((p) => p.onPitch);

    onPitch.forEach((player, idx) => {
      if (customMatch && Array.isArray(customMatch.positions) && customMatch.positions[idx]) {
        const cp = customMatch.positions[idx];
        const mirror = customMatch.team && customMatch.team !== teamId;
        player.x = Number((mirror ? 1 - cp.x : cp.x).toFixed(4));
        player.y = Number(cp.y.toFixed(4));
        player.bench = Boolean(cp.bench);
      } else {
        const slot = coords[idx] || coords[coords.length - 1];
        const px = side === 'right' ? 1 - slot.px : slot.px;
        const pos = pitchToStage(px, slot.py);
        player.x = pos.x;
        player.y = pos.y;
        player.bench = false;
      }
    });
  }
  state.ball = pitchToStage(0.5, 0.5);
  state.animation = {
    ...(state.animation || {}),
    playing: false,
  };
  persistNow();
  return state;
}

export function addCustomFormationToState(formation) {
  const list = saveCustomFormation(formation);
  getState().customFormations = list;
  return list;
}

export function deleteCustomFormationFromState(id) {
  const list = removeCustomFormation(id);
  getState().customFormations = list;
  return list;
}
