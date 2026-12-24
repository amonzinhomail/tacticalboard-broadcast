import express from 'express';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import cors from 'cors';
import { execFileSync } from 'node:child_process';
import { ensureHttpsCredentials, CA_CERT_PATH } from './certs.js';
import {
  UPLOADS_DIR,
  listClubs,
  getClubById,
  createClub,
  updateClub,
  deleteClub,
  duplicateClub,
  addClubPlayer,
  updateClubPlayer,
  deleteClubPlayer,
  persistCrestImage,
  getDbStats,
  listSavedPlays,
  createSavedPlay,
  deleteSavedPlay,
} from './db.js';
import { parseAndEnrichLineup } from './playerLookup.js';
import {
  loadState,
  getState,
  mapClubToPitchTeam,
  schedulePersist,
  persistNow,
  resetState,
  addCustomFormationToState,
  deleteCustomFormationFromState,
  mergeArenaMedia,
} from './stateManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HTTPS_PORT = Number(process.env.HTTPS_PORT) || 3443;
const HOST = '0.0.0.0';

loadState();

const app = express();
app.use(cors());
app.use(express.json({ limit: '12mb' }));

// Serve uploaded team logos / crests and arena media as static files
const ARENA_MEDIA_DIR = path.join(UPLOADS_DIR, 'arena');
if (!fs.existsSync(ARENA_MEDIA_DIR)) fs.mkdirSync(ARENA_MEDIA_DIR, { recursive: true });
app.use('/uploads', express.static(UPLOADS_DIR));

const httpServer = http.createServer(app);
let httpsServer = null;
let httpsEnabled = false;

const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
  },
  maxHttpBufferSize: 12 * 1024 * 1024,
  pingInterval: 10000,
  pingTimeout: 5000,
});

function getLocalIPs() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  const virtualPattern = /tailscale|zerotier|vethernet|wsl|docker|vmware|virtualbox|hyper-v|loopback|tun|tap/i;
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        const isVirtual = virtualPattern.test(name);
        const isLan192 = iface.address.startsWith('192.168.');
        const score = (isVirtual ? 10 : 0) + (isLan192 ? 0 : 2);
        ips.push({ interface: name, address: iface.address, isVirtual, score });
      }
    }
  }
  ips.sort((a, b) => a.score - b.score);
  return ips.map(({ interface: name, address, isVirtual }) => ({ interface: name, address, isVirtual }));
}

function broadcastClubs() {
  io.emit('clubs:updated', listClubs());
}

// ---------- Keyframe Animation Helpers & Server-Coordinated Playback ----------
let animTimer = null;

function captureSnapshotFromState(state) {
  const players = {};
  for (const teamId of ['A', 'B']) {
    for (const p of state.teams[teamId]?.players || []) {
      if (p.onPitch) {
        players[`${teamId}:${p.id}`] = { x: p.x, y: p.y };
      }
    }
  }
  const objects = (state.objects || []).map((o) => ({
    id: o.id,
    x: o.x,
    y: o.y,
    rotation: o.rotation || 0,
  }));
  return {
    id: `kf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    players,
    ball: { x: state.ball.x, y: state.ball.y },
    objects,
    durationMs: state.animation?.transitionMs || 1100,
    note: '',
  };
}

function applySnapshotToState(state, frame) {
  if (!frame) return;
  for (const teamId of ['A', 'B']) {
    for (const p of state.teams[teamId]?.players || []) {
      const pos = frame.players?.[`${teamId}:${p.id}`];
      if (pos) {
        p.x = pos.x;
        p.y = pos.y;
      }
    }
  }
  if (frame.ball) {
    state.ball = { x: frame.ball.x, y: frame.ball.y };
  }
  if (Array.isArray(frame.objects) && Array.isArray(state.objects)) {
    const map = new Map(frame.objects.map((o) => [o.id, o]));
    for (const obj of state.objects) {
      const saved = map.get(obj.id);
      if (saved) {
        obj.x = saved.x;
        obj.y = saved.y;
        if (saved.rotation !== undefined) obj.rotation = saved.rotation;
      }
    }
  }
}

function stopAnimPlayback(emit = true) {
  if (animTimer) {
    clearTimeout(animTimer);
    animTimer = null;
  }
  const state = getState();
  if (state.animation) {
    state.animation.playing = false;
  }
  if (emit) {
    io.emit('anim:updated', { animation: state.animation, tweenMs: 0 });
  }
}

function emitAnimFrameStep(state, index, tweenMs) {
  const frame = state.animation.frames[index];
  if (!frame) return;
  state.animation.activeFrameIndex = index;
  applySnapshotToState(state, frame);
  io.emit('anim:frameJump', {
    index,
    frame,
    tweenMs,
    animation: state.animation,
    teams: state.teams,
    ball: state.ball,
    objects: state.objects,
  });
}

function scheduleNextAnimFrame() {
  const state = getState();
  const anim = state.animation;
  if (!anim || !anim.playing || anim.frames.length < 2) {
    stopAnimPlayback(true);
    return;
  }

  const currentIdx = anim.activeFrameIndex;
  let nextIdx = currentIdx + 1;
  if (nextIdx >= anim.frames.length) {
    if (anim.loop) {
      nextIdx = 0;
    } else {
      stopAnimPlayback(true);
      persistNow();
      return;
    }
  }

  const currentFrame = anim.frames[currentIdx];
  const baseDur = Number(currentFrame?.durationMs) || Number(anim.transitionMs) || 1100;
  const speed = Math.max(0.25, Number(anim.speed) || 1);
  const tweenMs = Math.max(220, Math.round(baseDur / speed));

  emitAnimFrameStep(state, nextIdx, tweenMs);

  animTimer = setTimeout(() => {
    animTimer = null;
    scheduleNextAnimFrame();
  }, tweenMs + 140);
}

// ---------- REST API ----------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, clients: io.engine.clientsCount, uptime: process.uptime(), db: getDbStats() });
});

app.get('/api/network', (_req, res) => {
  const ips = getLocalIPs();
  const primaryIp = ips[0]?.address || 'localhost';
  res.json({
    port: PORT,
    httpsPort: HTTPS_PORT,
    httpsEnabled,
    ips,
    primaryIp,
    controlUrl: httpsEnabled
      ? `https://${primaryIp}:${HTTPS_PORT}/control`
      : `http://${primaryIp}:${PORT}/control`,
    controlHttpUrl: `http://${primaryIp}:${PORT}/control`,
    vmixUrl: `http://localhost:${PORT}/vmix`,
    caCertUrl: httpsEnabled ? `http://${primaryIp}:${PORT}/ca.crt` : null,
  });
});

// Downloadable Root CA certificate so iPad / Android trust HTTPS with zero warnings
app.get('/ca.crt', (_req, res) => {
  if (!fs.existsSync(CA_CERT_PATH)) {
    return res.status(404).send('Certificado CA ainda não gerado.');
  }
  res.setHeader('Content-Type', 'application/x-x509-ca-cert');
  res.setHeader('Content-Disposition', 'attachment; filename="TacticalBoard-CA.crt"');
  res.sendFile(CA_CERT_PATH);
});

// Direct download endpoint for the compiled Android Tablet APK
app.get('/download/apk', (_req, res) => {
  const apkPath = path.resolve(__dirname, '../TacticalBoard-Broadcast-Tablet.apk');
  if (!fs.existsSync(apkPath)) {
    return res.status(404).send('APK ainda não encontrado.');
  }
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Content-Disposition', 'attachment; filename="TacticalBoard-Broadcast-Tablet.apk"');
  res.sendFile(apkPath);
});

app.get('/api/state', (_req, res) => {
  res.json(getState());
});

// Arena Media (Jumbotrons & LED Ad Boards) REST API
const ALLOWED_MEDIA_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.mp4', '.webm', '.mov']);
const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov']);

function listArenaMediaFiles() {
  if (!fs.existsSync(ARENA_MEDIA_DIR)) return [];
  return fs
    .readdirSync(ARENA_MEDIA_DIR)
    .filter((name) => ALLOWED_MEDIA_EXTS.has(path.extname(name).toLowerCase()))
    .map((name) => {
      const full = path.join(ARENA_MEDIA_DIR, name);
      const st = fs.statSync(full);
      const ext = path.extname(name).toLowerCase();
      return {
        filename: name,
        url: `/uploads/arena/${encodeURIComponent(name)}`,
        kind: VIDEO_EXTS.has(ext) ? 'video' : 'image',
        size: st.size,
        mtime: st.mtimeMs,
      };
    })
    .sort((a, b) => b.mtime - a.mtime);
}

app.get('/api/arena-media', (_req, res) => {
  res.json({
    config: getState().arenaMedia,
    files: listArenaMediaFiles(),
  });
});

app.put('/api/arena-media/state', (req, res) => {
  const state = getState();
  state.arenaMedia = mergeArenaMedia(state.arenaMedia, req.body || {});
  io.emit('arenaMedia:updated', state.arenaMedia);
  persistNow();
  res.json({ ok: true, config: state.arenaMedia });
});

app.post('/api/arena-media/upload', (req, res) => {
  const rawName = decodeURIComponent(String(req.headers['x-file-name'] || 'media.png'));
  const ext = path.extname(rawName).toLowerCase();
  if (!ALLOWED_MEDIA_EXTS.has(ext)) {
    return res.status(400).json({ error: `Formato não suportado (${ext || 'desconhecido'}). Use PNG, JPG, WEBP, GIF, MP4, WEBM ou MOV.` });
  }
  const base = path
    .basename(rawName, ext)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'midia';
  const filename = `${Date.now()}-${base}${ext}`;
  const outPath = path.join(ARENA_MEDIA_DIR, filename);

  const MAX_BYTES = 200 * 1024 * 1024; // 200 MB
  let bytes = 0;
  let aborted = false;
  const ws = fs.createWriteStream(outPath);

  req.on('data', (chunk) => {
    bytes += chunk.length;
    if (bytes > MAX_BYTES && !aborted) {
      aborted = true;
      ws.destroy();
      fs.rmSync(outPath, { force: true });
      res.status(413).json({ error: 'Arquivo muito grande (limite 200 MB).' });
      req.destroy();
    }
  });
  req.on('error', () => {
    if (!aborted) {
      aborted = true;
      ws.destroy();
      fs.rmSync(outPath, { force: true });
      if (!res.headersSent) res.status(500).json({ error: 'Erro no upload.' });
    }
  });
  ws.on('finish', () => {
    if (aborted) return;
    const item = {
      filename,
      url: `/uploads/arena/${encodeURIComponent(filename)}`,
      kind: VIDEO_EXTS.has(ext) ? 'video' : 'image',
      size: bytes,
      mtime: Date.now(),
    };
    res.json({ ok: true, file: item, files: listArenaMediaFiles() });
  });
  req.pipe(ws);
});

app.delete('/api/arena-media/:filename', (req, res) => {
  const safe = path.basename(decodeURIComponent(req.params.filename || ''));
  const target = path.join(ARENA_MEDIA_DIR, safe);
  if (!safe || !fs.existsSync(target)) {
    return res.status(404).json({ error: 'Arquivo não encontrado.' });
  }
  fs.rmSync(target, { force: true });
  res.json({ ok: true, files: listArenaMediaFiles() });
});

// SQLite Clubs Library CRUD API
app.get('/api/db/stats', (_req, res) => {
  res.json(getDbStats());
});

app.get('/api/clubs', (_req, res) => {
  res.json(listClubs());
});

app.get('/api/clubs/:id', (req, res) => {
  const club = getClubById(req.params.id);
  if (!club) return res.status(404).json({ error: 'Time não encontrado' });
  res.json(club);
});

// Saved Keyframe Plays CRUD API
app.get('/api/plays', (_req, res) => {
  res.json(listSavedPlays());
});

app.post('/api/plays', (req, res) => {
  const list = createSavedPlay(req.body || {});
  getState().savedPlays = list;
  io.emit('plays:updated', list);
  res.status(201).json(list);
});

app.delete('/api/plays/:id', (req, res) => {
  const list = deleteSavedPlay(req.params.id);
  getState().savedPlays = list;
  io.emit('plays:updated', list);
  res.json(list);
});

// Auto-parse pasted lineup text & look up real player positions online
app.post('/api/players/import-parse', async (req, res) => {
  try {
    const { text, teamName } = req.body || {};
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'Cole a lista de jogadores (número e nome).' });
    }
    const players = await parseAndEnrichLineup(text, teamName || '');
    res.json({ players });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Erro ao buscar posições' });
  }
});

app.post('/api/clubs', (req, res) => {
  try {
    const club = createClub(req.body || {});
    broadcastClubs();
    res.status(201).json(club);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/clubs/:id', (req, res) => {
  try {
    const updated = updateClub(req.params.id, req.body || {});
    if (!updated) return res.status(404).json({ error: 'Time não encontrado' });
    broadcastClubs();
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/clubs/:id', (req, res) => {
  const ok = deleteClub(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Time não encontrado' });
  broadcastClubs();
  res.json({ ok: true });
});

app.post('/api/clubs/:id/duplicate', (req, res) => {
  const copy = duplicateClub(req.params.id);
  if (!copy) return res.status(404).json({ error: 'Time não encontrado' });
  broadcastClubs();
  res.status(201).json(copy);
});

app.post('/api/clubs/:id/players', (req, res) => {
  const club = addClubPlayer(req.params.id, req.body || {});
  if (!club) return res.status(404).json({ error: 'Time não encontrado' });
  broadcastClubs();
  res.status(201).json(club);
});

app.put('/api/clubs/:id/players/:playerId', (req, res) => {
  const club = updateClubPlayer(req.params.id, req.params.playerId, req.body || {});
  if (!club) return res.status(404).json({ error: 'Jogador não encontrado' });
  broadcastClubs();
  res.json(club);
});

app.delete('/api/clubs/:id/players/:playerId', (req, res) => {
  const club = deleteClubPlayer(req.params.id, req.params.playerId);
  if (!club) return res.status(404).json({ error: 'Time não encontrado' });
  broadcastClubs();
  res.json(club);
});

// Serve built React frontend (from embedded SEA assets when running as .exe, else from client/dist)
const embeddedAssets = globalThis.__TB_EMBEDDED_ASSETS__ || null;
if (embeddedAssets) {
  app.use((req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io') || req.path.startsWith('/uploads') || req.path === '/ca.crt' || req.path === '/download/apk') {
      return next();
    }
    const cleanPath = req.path === '/' ? '/index.html' : req.path;
    const asset = embeddedAssets.get(cleanPath) || embeddedAssets.get('/index.html');
    if (!asset) return next();
    res.setHeader('Content-Type', asset.mime);
    res.send(asset.data);
  });
} else {
  const clientDistPath = path.resolve(__dirname, '../client/dist');
  if (fs.existsSync(clientDistPath)) {
    app.use(express.static(clientDistPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io') || req.path.startsWith('/uploads')) {
        return next();
      }
      res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  }
}

function clampCoord(v, min = 0.01, max = 0.99) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0.5;
  return Math.max(min, Math.min(max, Number(n.toFixed(4))));
}

function broadcastClientStats() {
  io.emit('clients:count', { count: io.engine.clientsCount });
}

io.on('connection', (socket) => {
  socket.emit('state:sync', getState());
  socket.emit('clubs:updated', listClubs());
  socket.emit('plays:updated', listSavedPlays());
  broadcastClientStats();

  socket.on('state:request', () => {
    socket.emit('state:sync', getState());
    socket.emit('clubs:updated', listClubs());
    socket.emit('plays:updated', listSavedPlays());
  });

  // ---------- Field Objects / Training Equipment ----------
  socket.on('object:add', (obj) => {
    const state = getState();
    if (!obj || !obj.type) return;
    const item = {
      id: `obj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: String(obj.type),
      x: clampCoord(obj.x ?? 0.5, 0.03, 0.97),
      y: clampCoord(obj.y ?? 0.5, 0.04, 0.96),
      rotation: Number(obj.rotation) || 0,
      label: obj.label ? String(obj.label).slice(0, 28) : undefined,
      color: obj.color || undefined,
    };
    state.objects.push(item);
    io.emit('objects:updated', state.objects);
    persistNow();
  });

  socket.on('object:move', ({ id, x, y }) => {
    const state = getState();
    const obj = state.objects.find((o) => o.id === id);
    if (!obj) return;
    obj.x = clampCoord(x, 0.02, 0.98);
    obj.y = clampCoord(y, 0.03, 0.97);
    socket.broadcast.emit('object:moved', { id, x: obj.x, y: obj.y });
    schedulePersist(400);
  });

  socket.on('object:move:end', ({ id, x, y }) => {
    const state = getState();
    const obj = state.objects.find((o) => o.id === id);
    if (!obj) return;
    obj.x = clampCoord(x, 0.02, 0.98);
    obj.y = clampCoord(y, 0.03, 0.97);
    socket.broadcast.emit('object:moved', { id, x: obj.x, y: obj.y });
    persistNow();
  });

  socket.on('object:update', ({ id, patch }) => {
    const state = getState();
    const obj = state.objects.find((o) => o.id === id);
    if (!obj || !patch) return;
    if (patch.rotation !== undefined) obj.rotation = Number(patch.rotation) % 360;
    if (patch.label !== undefined) obj.label = String(patch.label).slice(0, 28);
    if (patch.color !== undefined) obj.color = patch.color;
    io.emit('objects:updated', state.objects);
    persistNow();
  });

  socket.on('object:remove', ({ id }) => {
    const state = getState();
    state.objects = state.objects.filter((o) => o.id !== id);
    io.emit('objects:updated', state.objects);
    persistNow();
  });

  socket.on('object:clear', () => {
    const state = getState();
    state.objects = [];
    io.emit('objects:updated', state.objects);
    persistNow();
  });

  // ---------- Keyframe Frame-by-Frame Animation Studio ----------
  socket.on('anim:captureFrame', ({ note } = {}) => {
    stopAnimPlayback(false);
    const state = getState();
    const snap = captureSnapshotFromState(state);
    if (note) snap.note = String(note).slice(0, 40);
    state.animation.frames.push(snap);
    state.animation.activeFrameIndex = state.animation.frames.length - 1;
    io.emit('anim:updated', { animation: state.animation, tweenMs: 0 });
    persistNow();
  });

  socket.on('anim:overwriteFrame', ({ index } = {}) => {
    stopAnimPlayback(false);
    const state = getState();
    const idx = index !== undefined ? index : state.animation.activeFrameIndex;
    if (!state.animation.frames[idx]) return;
    const prev = state.animation.frames[idx];
    const snap = captureSnapshotFromState(state);
    snap.id = prev.id;
    snap.durationMs = prev.durationMs || state.animation.transitionMs;
    snap.note = prev.note || '';
    state.animation.frames[idx] = snap;
    io.emit('anim:updated', { animation: state.animation, tweenMs: 0 });
    persistNow();
  });

  socket.on('anim:duplicateFrame', ({ index }) => {
    stopAnimPlayback(false);
    const state = getState();
    const src = state.animation.frames[index];
    if (!src) return;
    const copy = JSON.parse(JSON.stringify(src));
    copy.id = `kf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    state.animation.frames.splice(index + 1, 0, copy);
    state.animation.activeFrameIndex = index + 1;
    io.emit('anim:updated', { animation: state.animation, tweenMs: 0 });
    persistNow();
  });

  socket.on('anim:deleteFrame', ({ index }) => {
    stopAnimPlayback(false);
    const state = getState();
    if (!state.animation.frames[index]) return;
    state.animation.frames.splice(index, 1);
    if (state.animation.activeFrameIndex >= state.animation.frames.length) {
      state.animation.activeFrameIndex = Math.max(0, state.animation.frames.length - 1);
    }
    io.emit('anim:updated', { animation: state.animation, tweenMs: 0 });
    persistNow();
  });

  socket.on('anim:updateFrameMeta', ({ index, patch }) => {
    const state = getState();
    const f = state.animation.frames[index];
    if (!f || !patch) return;
    if (patch.durationMs !== undefined) f.durationMs = Math.max(300, Math.min(5000, Number(patch.durationMs) || 1100));
    if (patch.note !== undefined) f.note = String(patch.note).slice(0, 40);
    io.emit('anim:updated', { animation: state.animation, tweenMs: 0 });
    persistNow();
  });

  socket.on('anim:selectFrame', ({ index, instant = false }) => {
    stopAnimPlayback(false);
    const state = getState();
    if (!state.animation.frames[index]) return;
    const dur = instant ? 0 : Math.max(250, Math.round((state.animation.transitionMs || 1100) / (state.animation.speed || 1)));
    emitAnimFrameStep(state, index, dur);
    persistNow();
  });

  socket.on('anim:setConfig', (patch) => {
    const state = getState();
    if (!patch) return;
    if (patch.loop !== undefined) state.animation.loop = Boolean(patch.loop);
    if (patch.speed !== undefined) state.animation.speed = Number(patch.speed) || 1;
    if (patch.transitionMs !== undefined) {
      state.animation.transitionMs = Math.max(300, Math.min(4000, Number(patch.transitionMs) || 1100));
    }
    io.emit('anim:updated', { animation: state.animation, tweenMs: 0 });
    persistNow();
  });

  socket.on('anim:play', () => {
    const state = getState();
    const anim = state.animation;
    if (!anim || anim.frames.length < 2) return;
    stopAnimPlayback(false);
    // Start from frame 0 if currently at the last frame
    if (anim.activeFrameIndex >= anim.frames.length - 1) {
      emitAnimFrameStep(state, 0, 260);
    }
    anim.playing = true;
    io.emit('anim:updated', { animation: anim, tweenMs: 0 });
    animTimer = setTimeout(() => {
      animTimer = null;
      scheduleNextAnimFrame();
    }, 280);
  });

  socket.on('anim:pause', () => {
    stopAnimPlayback(true);
    persistNow();
  });

  socket.on('anim:stop', () => {
    stopAnimPlayback(false);
    const state = getState();
    if (state.animation.frames.length > 0) {
      emitAnimFrameStep(state, 0, 350);
    } else {
      io.emit('anim:updated', { animation: state.animation, tweenMs: 0 });
    }
    persistNow();
  });

  socket.on('anim:clearFrames', () => {
    stopAnimPlayback(false);
    const state = getState();
    state.animation.frames = [];
    state.animation.activeFrameIndex = 0;
    io.emit('anim:updated', { animation: state.animation, tweenMs: 0 });
    persistNow();
  });

  // Save/load complete keyframe animation plays in SQLite
  socket.on('play:save', ({ name }) => {
    const state = getState();
    if (!name || state.animation.frames.length === 0) return;
    const list = createSavedPlay({
      name,
      frames: state.animation.frames,
      transitionMs: state.animation.transitionMs,
    });
    state.savedPlays = list;
    io.emit('plays:updated', list);
  });

  socket.on('play:load', ({ id }) => {
    stopAnimPlayback(false);
    const state = getState();
    const found = listSavedPlays().find((p) => p.id === id);
    if (!found || !found.frames?.length) return;
    state.animation.frames = JSON.parse(JSON.stringify(found.frames));
    state.animation.transitionMs = found.transitionMs || 1100;
    state.animation.activeFrameIndex = 0;
    emitAnimFrameStep(state, 0, 480);
    persistNow();
  });

  socket.on('play:delete', ({ id }) => {
    const list = deleteSavedPlay(id);
    getState().savedPlays = list;
    io.emit('plays:updated', list);
  });

  // Load a club from SQLite directly onto Team A or Team B on the pitch
  socket.on('club:loadToPitch', ({ clubId, teamId }) => {
    if (!['A', 'B'].includes(teamId)) return;
    stopAnimPlayback(false);
    const club = getClubById(clubId);
    if (!club) return;
    const state = getState();
    const baseSide = teamId === 'A' ? 'left' : 'right';
    const side = state.sidesInverted ? (baseSide === 'left' ? 'right' : 'left') : baseSide;

    const mapped = mapClubToPitchTeam(club, teamId, side);
    state.teams[teamId] = mapped;

    io.emit('formation:applied', {
      teamId,
      formation: mapped.formation,
      players: mapped.players,
      ball: state.ball,
    });
    io.emit('team:updated', { teamId, team: mapped });
    persistNow();
  });

  // Save current live Team A or Team B (colors, logo, name, full squad) into SQLite
  socket.on('club:saveFromPitch', ({ teamId, asNew = false, nameOverride }) => {
    const state = getState();
    const liveTeam = state.teams[teamId];
    if (!liveTeam) return;

    const mappedPlayers = liveTeam.players.map((p) => ({
      number: p.number,
      name: p.name,
      role: p.role,
      isStarter: Boolean(p.onPitch),
    }));

    let savedClub;
    if (!asNew && liveTeam.clubId && getClubById(liveTeam.clubId)) {
      savedClub = updateClub(liveTeam.clubId, {
        name: nameOverride || liveTeam.name,
        abbr: liveTeam.abbr,
        primaryColor: liveTeam.primaryColor,
        secondaryColor: liveTeam.secondaryColor,
        numberColor: liveTeam.numberColor,
        crest: liveTeam.crest,
        spriteKey: liveTeam.spriteKey || 'crb',
        defaultFormation: liveTeam.formation,
        players: mappedPlayers,
      });
    } else {
      savedClub = createClub({
        name: nameOverride || liveTeam.name,
        abbr: liveTeam.abbr,
        primaryColor: liveTeam.primaryColor,
        secondaryColor: liveTeam.secondaryColor,
        numberColor: liveTeam.numberColor,
        crest: liveTeam.crest,
        spriteKey: liveTeam.spriteKey || 'crb',
        defaultFormation: liveTeam.formation,
        players: mappedPlayers,
      });
      liveTeam.clubId = savedClub.id;
    }

    if (savedClub?.crest) {
      liveTeam.crest = savedClub.crest;
    }
    io.emit('team:updated', { teamId, team: liveTeam });
    broadcastClubs();
    persistNow();
    socket.emit('club:saved', { teamId, club: savedClub, isNew: asNew });
  });

  // Live player drag
  socket.on('player:move', ({ teamId, playerId, x, y }) => {
    const state = getState();
    const team = state.teams[teamId];
    if (!team) return;
    const player = team.players.find((p) => p.id === playerId);
    if (!player) return;

    player.x = clampCoord(x);
    player.y = clampCoord(y);
    socket.broadcast.emit('player:moved', { teamId, playerId, x: player.x, y: player.y });
    schedulePersist(400);
  });

  socket.on('player:move:end', ({ teamId, playerId, x, y }) => {
    const state = getState();
    const team = state.teams[teamId];
    if (!team) return;
    const player = team.players.find((p) => p.id === playerId);
    if (!player) return;

    player.x = clampCoord(x);
    player.y = clampCoord(y);
    socket.broadcast.emit('player:moved', { teamId, playerId, x: player.x, y: player.y });
    persistNow();
  });

  // Live ball drag
  socket.on('ball:move', ({ x, y }) => {
    const state = getState();
    state.ball = { x: clampCoord(x), y: clampCoord(y) };
    socket.broadcast.emit('ball:moved', state.ball);
    schedulePersist(400);
  });

  socket.on('ball:move:end', ({ x, y }) => {
    const state = getState();
    state.ball = { x: clampCoord(x), y: clampCoord(y) };
    socket.broadcast.emit('ball:moved', state.ball);
    persistNow();
  });

  // Apply formation preset or custom formation
  socket.on('formation:apply', ({ teamId, formationId, formationName, positions, ball }) => {
    const state = getState();
    const team = state.teams[teamId];
    if (!team || !Array.isArray(positions)) return;

    team.formation = formationName || formationId || team.formation;
    const onPitchPlayers = team.players.filter((p) => p.onPitch);
    positions.forEach((pos, idx) => {
      const player = onPitchPlayers[idx];
      if (!player) return;
      player.x = clampCoord(pos.x, 0.005, 0.995);
      player.y = clampCoord(pos.y, 0.005, 0.995);
      player.bench = Boolean(pos.bench);
      if (pos.role) player.role = pos.role;
    });

    if (ball && Number.isFinite(ball.x) && Number.isFinite(ball.y)) {
      state.ball = { x: clampCoord(ball.x), y: clampCoord(ball.y) };
    }

    io.emit('formation:applied', {
      teamId,
      formation: team.formation,
      players: team.players,
      ball: state.ball,
    });
    persistNow();
  });

  // Invert side
  socket.on('field:invert', () => {
    const state = getState();
    state.sidesInverted = !state.sidesInverted;

    for (const teamId of ['A', 'B']) {
      state.teams[teamId].players.forEach((p) => {
        if (p.onPitch) {
          p.x = clampCoord(1 - p.x, 0.005, 0.995);
        }
      });
    }
    state.ball = { x: clampCoord(1 - state.ball.x, 0.005, 0.995), y: state.ball.y };

    io.emit('field:inverted', {
      sidesInverted: state.sidesInverted,
      teams: state.teams,
      ball: state.ball,
    });
    persistNow();
  });

  // Custom formations CRUD (persisted in SQLite)
  socket.on('formation:saveCustom', ({ name, teamId, includeBall, positions: customPositions, ball: customBall }) => {
    const state = getState();
    if (!name || typeof name !== 'string') return;
    const team = state.teams[teamId] || state.teams.A;
    const onPitch = team.players.filter((p) => p.onPitch);

    const positions = Array.isArray(customPositions) && customPositions.length > 0
      ? customPositions.map((p) => ({
          x: clampCoord(p.x, 0.005, 0.995),
          y: clampCoord(p.y, 0.005, 0.995),
          bench: Boolean(p.bench),
          role: p.role || 'MEI',
        }))
      : onPitch.map((p) => ({
          x: p.x,
          y: p.y,
          bench: Boolean(p.bench),
          role: p.role,
        }));

    const newFormation = {
      id: `custom-${Date.now()}`,
      name: name.trim().slice(0, 40),
      team: teamId,
      createdAt: Date.now(),
      positions,
      ...(customBall ? { ball: customBall } : includeBall ? { ball: { ...state.ball } } : {}),
    };

    const updated = addCustomFormationToState(newFormation);
    io.emit('customFormations:updated', updated);
    persistNow();
  });

  socket.on('formation:deleteCustom', ({ id }) => {
    const updated = deleteCustomFormationFromState(id);
    io.emit('customFormations:updated', updated);
    persistNow();
  });

  // Update team branding on pitch (saves uploaded crest to /uploads/ automatically)
  socket.on('team:update', ({ teamId, patch }) => {
    const state = getState();
    const team = state.teams[teamId];
    if (!team || !patch) return;

    const allowed = ['name', 'abbr', 'primaryColor', 'secondaryColor', 'numberColor', 'spriteKey'];
    for (const key of allowed) {
      if (key in patch) team[key] = patch[key];
    }
    if ('crest' in patch) {
      team.crest = patch.crest ? persistCrestImage(team.clubId || `team-${teamId}`, patch.crest) : null;
    }
    if (typeof team.abbr === 'string') {
      team.abbr = team.abbr.toUpperCase().slice(0, 3);
    }

    io.emit('team:updated', { teamId, team });
    persistNow();
  });

  // Update single player on pitch
  socket.on('player:update', ({ teamId, playerId, patch }) => {
    const state = getState();
    const team = state.teams[teamId];
    if (!team || !patch) return;
    const player = team.players.find((p) => p.id === playerId);
    if (!player) return;

    if (patch.name !== undefined) player.name = String(patch.name).slice(0, 32);
    if (patch.number !== undefined) player.number = Number(patch.number) || 0;
    if (patch.role !== undefined) player.role = String(patch.role).toUpperCase().slice(0, 4);

    io.emit('team:updated', { teamId, team });
    persistNow();
  });

  // Add reserve player on pitch
  socket.on('player:add', ({ teamId, number, name, role }) => {
    const state = getState();
    const team = state.teams[teamId];
    if (!team) return;

    team.players.push({
      id: `${teamId.toLowerCase()}-${Date.now()}`,
      number: Number(number) || 99,
      name: String(name || 'Novo Jogador').slice(0, 32),
      role: String(role || 'MEI').toUpperCase().slice(0, 4),
      onPitch: false,
      bench: false,
    });
    io.emit('team:updated', { teamId, team });
    persistNow();
  });

  socket.on('player:remove', ({ teamId, playerId }) => {
    const state = getState();
    const team = state.teams[teamId];
    if (!team) return;
    const target = team.players.find((p) => p.id === playerId);
    if (!target || target.onPitch) return;

    team.players = team.players.filter((p) => p.id !== playerId);
    io.emit('team:updated', { teamId, team });
    persistNow();
  });

  // Bulk import starters or reserves onto live pitch team (keeps formation positions!)
  socket.on('team:bulkImportPlayers', ({ teamId, target = 'starters', mode = 'replace', players = [] }) => {
    const state = getState();
    const team = state.teams[teamId];
    if (!team || !Array.isArray(players) || players.length === 0) return;

    const now = Date.now();
    if (target === 'starters') {
      const existingStarters = team.players.filter((p) => p.onPitch);
      const existingSubs = team.players.filter((p) => !p.onPitch);

      if (mode === 'replace') {
        // Reuse existing exact formation coordinates so team keeps its shape!
        const newStarters = players.slice(0, 11).map((p, idx) => {
          const slot = existingStarters[idx] || { x: 0.5, y: 0.5, bench: false };
          return {
            id: `${teamId.toLowerCase()}-imp-${now}-${idx}`,
            number: Number(p.number) || idx + 1,
            name: String(p.name || 'Jogador').slice(0, 36),
            role: String(p.role || 'MEI').toUpperCase().slice(0, 4),
            x: slot.x ?? 0.5,
            y: slot.y ?? 0.5,
            onPitch: true,
            bench: Boolean(slot.bench),
          };
        });
        // Any remaining pasted players past 11 go smoothly into reserves!
        const overflow = players.slice(11).map((p, idx) => ({
          id: `${teamId.toLowerCase()}-imp-ov-${now}-${idx}`,
          number: Number(p.number) || 12 + idx,
          name: String(p.name || 'Reserva').slice(0, 36),
          role: String(p.role || 'MEI').toUpperCase().slice(0, 4),
          onPitch: false,
          bench: false,
        }));
        team.players = overflow.length > 0
          ? [...newStarters, ...overflow]
          : [...newStarters, ...existingSubs];
      } else {
        // Append into open starter slots first, rest to reserves
        const slotsLeft = Math.max(0, 11 - existingStarters.length);
        const toAddStarters = players.slice(0, slotsLeft).map((p, idx) => ({
          id: `${teamId.toLowerCase()}-imp-${now}-${idx}`,
          number: Number(p.number) || idx + 1,
          name: String(p.name || 'Jogador').slice(0, 36),
          role: String(p.role || 'MEI').toUpperCase().slice(0, 4),
          x: teamId === 'A' ? 0.3 : 0.7,
          y: 0.25 + idx * 0.08,
          onPitch: true,
          bench: false,
        }));
        const toAddSubs = players.slice(slotsLeft).map((p, idx) => ({
          id: `${teamId.toLowerCase()}-imp-s-${now}-${idx}`,
          number: Number(p.number) || 12 + idx,
          name: String(p.name || 'Reserva').slice(0, 36),
          role: String(p.role || 'MEI').toUpperCase().slice(0, 4),
          onPitch: false,
          bench: false,
        }));
        team.players = [...existingStarters, ...toAddStarters, ...existingSubs, ...toAddSubs];
      }
    } else {
      // Target = reserves
      const existingStarters = team.players.filter((p) => p.onPitch);
      const existingSubs = mode === 'replace' ? [] : team.players.filter((p) => !p.onPitch);
      const newSubs = players.map((p, idx) => ({
        id: `${teamId.toLowerCase()}-imp-r-${now}-${idx}`,
        number: Number(p.number) || 12 + idx,
        name: String(p.name || 'Reserva').slice(0, 36),
        role: String(p.role || 'MEI').toUpperCase().slice(0, 4),
        onPitch: false,
        bench: false,
      }));
      team.players = [...existingStarters, ...existingSubs, ...newSubs];
    }

    io.emit('team:updated', { teamId, team });
    persistNow();
  });

  socket.on('player:substitute', ({ teamId, outPlayerId, inPlayerId }) => {
    const state = getState();
    const team = state.teams[teamId];
    if (!team) return;
    const outPlayer = team.players.find((p) => p.id === outPlayerId);
    const inPlayer = team.players.find((p) => p.id === inPlayerId);
    if (!outPlayer || !inPlayer || outPlayer.id === inPlayer.id) return;

    const prevX = outPlayer.x;
    const prevY = outPlayer.y;
    const prevBench = outPlayer.bench;

    if (outPlayer.onPitch && !inPlayer.onPitch) {
      inPlayer.onPitch = true;
      inPlayer.x = prevX;
      inPlayer.y = prevY;
      inPlayer.bench = prevBench;
      outPlayer.onPitch = false;
      outPlayer.bench = false;
    } else if (outPlayer.onPitch && inPlayer.onPitch) {
      outPlayer.x = inPlayer.x;
      outPlayer.y = inPlayer.y;
      inPlayer.x = prevX;
      inPlayer.y = prevY;
    }

    io.emit('team:updated', { teamId, team, substituteHighlight: inPlayer.id });
    persistNow();
  });

  // Visibility & display toggles
  socket.on('visibility:update', (patch) => {
    const state = getState();
    state.visibility = { ...state.visibility, ...patch };
    io.emit('visibility:updated', state.visibility);
    persistNow();
  });

  socket.on('background:update', ({ mode }) => {
    if (!['2d', '3d', 'alpha'].includes(mode)) return;
    const state = getState();
    state.backgroundMode = mode;
    io.emit('background:updated', { mode });
    persistNow();
  });

  socket.on('vmixMode:update', ({ mode }) => {
    if (!['stadium3d', 'parallax2d'].includes(mode)) return;
    const state = getState();
    state.vmixMode = mode;
    io.emit('vmixMode:updated', { mode });
    persistNow();
  });

  socket.on('camera:update', ({ preset }) => {
    if (!['broadcast', 'tactical', 'behindA', 'behindB', 'corner'].includes(preset)) return;
    const state = getState();
    state.cameraPreset = preset;
    state.cameraPose = null;
    io.emit('camera:updated', { preset, pose: null });
    persistNow();
  });

  socket.on('camera:pose', (pose) => {
    if (
      !pose ||
      !Array.isArray(pose.pos) ||
      pose.pos.length !== 3 ||
      !Array.isArray(pose.look) ||
      pose.look.length !== 3
    ) {
      return;
    }
    const cleanPose = {
      pos: pose.pos.map((n) => Number(n) || 0),
      look: pose.look.map((n) => Number(n) || 0),
    };
    const state = getState();
    state.cameraPose = cleanPose;
    socket.broadcast.emit('camera:poseUpdated', { pose: cleanPose });
  });

  socket.on('arenaMedia:update', (patch) => {
    const state = getState();
    state.arenaMedia = mergeArenaMedia(state.arenaMedia, patch || {});
    io.emit('arenaMedia:updated', state.arenaMedia);
    persistNow();
  });

  // Telestrator events
  socket.on('draw:live', (stroke) => {
    socket.broadcast.emit('draw:live', stroke);
  });

  socket.on('draw:add', (stroke) => {
    const state = getState();
    if (!stroke || !stroke.id) return;
    state.drawings.push(stroke);
    state.redoStack = [];
    io.emit('draw:added', stroke);
    schedulePersist(500);
  });

  socket.on('draw:erase', ({ id }) => {
    const state = getState();
    const before = state.drawings.length;
    state.drawings = state.drawings.filter((d) => d.id !== id);
    if (state.drawings.length !== before) {
      io.emit('draw:sync', { drawings: state.drawings });
      schedulePersist(400);
    }
  });

  socket.on('draw:undo', () => {
    const state = getState();
    if (state.drawings.length === 0) return;
    const removed = state.drawings.pop();
    state.redoStack.push(removed);
    io.emit('draw:sync', { drawings: state.drawings });
    schedulePersist(400);
  });

  socket.on('draw:redo', () => {
    const state = getState();
    if (state.redoStack.length === 0) return;
    const restored = state.redoStack.pop();
    state.drawings.push(restored);
    io.emit('draw:sync', { drawings: state.drawings });
    schedulePersist(400);
  });

  socket.on('draw:clear', () => {
    const state = getState();
    state.drawings = [];
    state.redoStack = [];
    io.emit('draw:cleared', { fadeMs: 450 });
    persistNow();
  });

  // Reset entire tactical board
  socket.on('state:reset', () => {
    stopAnimPlayback(false);
    const fresh = resetState();
    io.emit('state:sync', fresh);
  });

  socket.on('disconnect', () => {
    broadcastClientStats();
  });
});

function getTailscaleDnsName() {
  const candidates = ['C:\\Program Files\\Tailscale\\tailscale.exe', 'tailscale'];
  for (const bin of candidates) {
    try {
      const out = execFileSync(bin, ['status', '--json'], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] });
      const data = JSON.parse(out);
      const dns = data?.Self?.DNSName;
      if (dns) return dns.replace(/\.$/, '');
    } catch {
      // ignore if tailscale not available
    }
  }
  return null;
}

const tailscaleDnsName = getTailscaleDnsName();

// Generate/load HTTPS cert with all current local IPv4 addresses + Tailscale MagicDNS (SAN)
const detectedIps = getLocalIPs().map((item) => item.address);
const detectedDns = [os.hostname().toLowerCase(), tailscaleDnsName].filter(Boolean);
try {
  const creds = ensureHttpsCredentials(detectedIps, detectedDns);
  if (creds) {
    httpsServer = https.createServer({ key: creds.key, cert: creds.cert }, app);
    io.attach(httpsServer);
    httpsEnabled = true;
  }
} catch (err) {
  console.error('[HTTPS] Erro ao configurar certificado SSL:', err.message);
}

httpServer.listen(PORT, HOST, () => {
  const ips = getLocalIPs();
  const dbStats = getDbStats();
  console.log('\n==========================================================');
  console.log('  TACTICALBOARD BROADCAST — SERVIDOR ONLINE');
  console.log('==========================================================');
  console.log(`  Banco SQLite:    ${dbStats.clubsCount} times / ${dbStats.playersCount} jogadores`);
  console.log(`  vMix (HTTP):     http://localhost:${PORT}/vmix`);
  console.log(`  Control (HTTP):  http://localhost:${PORT}/control`);
  if (httpsEnabled) {
    console.log(`  Control (HTTPS): https://localhost:${HTTPS_PORT}/control`);
    if (tailscaleDnsName) {
      console.log(`  Tailscale HTTPS: https://${tailscaleDnsName}:${HTTPS_PORT}/control`);
    }
  }
  if (ips.length > 0) {
    ips.forEach((ip) => {
      if (httpsEnabled) {
        console.log(`  Tablet HTTPS (${ip.interface}): https://${ip.address}:${HTTPS_PORT}/control`);
      } else {
        console.log(`  Tablet HTTP (${ip.interface}):  http://${ip.address}:${PORT}/control`);
      }
    });
    if (httpsEnabled) {
      console.log(`  Certificado CA (iPad/Android): http://${ips[0].address}:${PORT}/ca.crt`);
    }
  }
  console.log('==========================================================\n');
});

if (httpsServer) {
  httpsServer.listen(HTTPS_PORT, HOST);
}
