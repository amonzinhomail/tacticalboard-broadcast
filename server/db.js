import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_ROOT = process.env.TB_DATA_DIR || __dirname;
export const DB_PATH = path.join(DATA_ROOT, 'tacticalboard.db');
export const UPLOADS_DIR = path.join(DATA_ROOT, 'uploads');

if (!fs.existsSync(DATA_ROOT)) {
  fs.mkdirSync(DATA_ROOT, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

// Initialize SQLite Schema
db.exec(`
  CREATE TABLE IF NOT EXISTS clubs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    abbr TEXT NOT NULL,
    primary_color TEXT NOT NULL DEFAULT '#dc2626',
    secondary_color TEXT NOT NULL DEFAULT '#ffffff',
    number_color TEXT NOT NULL DEFAULT '#ffffff',
    crest_path TEXT,
    sprite_key TEXT NOT NULL DEFAULT 'crb',
    default_formation TEXT NOT NULL DEFAULT '4-3-3',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS club_players (
    id TEXT PRIMARY KEY,
    club_id TEXT NOT NULL,
    number INTEGER NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'MEI',
    is_starter INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS custom_formations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    team_side TEXT,
    positions_json TEXT NOT NULL,
    ball_json TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_state (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS saved_plays (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    frames_json TEXT NOT NULL,
    transition_ms INTEGER NOT NULL DEFAULT 1100,
    created_at INTEGER NOT NULL
  );
`);

// Save base64 data URL image into server/uploads/ and return public /uploads/... path
export function persistCrestImage(clubId, crestInput) {
  if (!crestInput) return null;
  // Already stored as local /uploads path
  if (typeof crestInput === 'string' && crestInput.startsWith('/uploads/')) {
    return crestInput;
  }
  if (typeof crestInput !== 'string' || !crestInput.startsWith('data:image/')) {
    return null;
  }
  const match = crestInput.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) return null;

  let ext = match[1].toLowerCase();
  if (ext === 'jpeg') ext = 'jpg';
  if (ext.includes('svg')) ext = 'svg';
  if (!['png', 'jpg', 'webp', 'gif', 'svg'].includes(ext)) ext = 'png';

  const safeId = String(clubId || 'club').replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `${safeId}-${Date.now()}.${ext}`;
  const fullPath = path.join(UPLOADS_DIR, filename);
  const buffer = Buffer.from(match[2], 'base64');
  fs.writeFileSync(fullPath, buffer);
  return `/uploads/${filename}`;
}

export function deleteCrestFileIfUnused(crestPath) {
  if (!crestPath || !crestPath.startsWith('/uploads/')) return;
  // Check if any club or live team still references it
  const count = db.prepare('SELECT COUNT(*) as cnt FROM clubs WHERE crest_path = ?').get(crestPath)?.cnt || 0;
  if (count > 0) return;
  const filename = path.basename(crestPath);
  const fullPath = path.join(UPLOADS_DIR, filename);
  try {
    if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
  } catch {
    // ignore cleanup error
  }
}

function hydrateClub(row) {
  if (!row) return null;
  const players = db
    .prepare(
      `SELECT id, club_id, number, name, role, is_starter, sort_order
       FROM club_players
       WHERE club_id = ?
       ORDER BY is_starter DESC, sort_order ASC, number ASC`
    )
    .all(row.id)
    .map((p) => ({
      id: p.id,
      number: p.number,
      name: p.name,
      role: p.role,
      isStarter: Boolean(p.is_starter),
      sortOrder: p.sort_order,
    }));

  return {
    id: row.id,
    name: row.name,
    abbr: row.abbr,
    primaryColor: row.primary_color,
    secondaryColor: row.secondary_color,
    numberColor: row.number_color,
    crest: row.crest_path || null,
    spriteKey: row.sprite_key || 'crb',
    defaultFormation: row.default_formation || '4-3-3',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    players,
  };
}

export function listClubs() {
  const rows = db.prepare('SELECT * FROM clubs ORDER BY updated_at DESC, name ASC').all();
  return rows.map(hydrateClub);
}

export function getClubById(id) {
  const row = db.prepare('SELECT * FROM clubs WHERE id = ?').get(id);
  return hydrateClub(row);
}

export function createClub({
  id,
  name,
  abbr,
  primaryColor = '#dc2626',
  secondaryColor = '#ffffff',
  numberColor = '#ffffff',
  crest = null,
  spriteKey = 'crb',
  defaultFormation = '4-3-3',
  players = [],
}) {
  const now = Date.now();
  const clubId = id || `club-${now}-${Math.random().toString(36).slice(2, 6)}`;
  const crestPath = persistCrestImage(clubId, crest);
  const safeAbbr = String(abbr || name || 'TIM')
    .trim()
    .toUpperCase()
    .slice(0, 3);

  db.prepare(
    `INSERT INTO clubs (id, name, abbr, primary_color, secondary_color, number_color, crest_path, sprite_key, default_formation, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    clubId,
    String(name || 'Novo Time').trim().slice(0, 40),
    safeAbbr,
    primaryColor,
    secondaryColor,
    numberColor,
    crestPath,
    spriteKey || 'crb',
    defaultFormation || '4-3-3',
    now,
    now
  );

  if (Array.isArray(players) && players.length > 0) {
    const insertPlayer = db.prepare(
      `INSERT INTO club_players (id, club_id, number, name, role, is_starter, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    players.forEach((p, idx) => {
      const pid = p.id || `${clubId}-p-${idx + 1}`;
      insertPlayer.run(
        `${clubId}-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        clubId,
        Number(p.number) || idx + 1,
        String(p.name || `Jogador ${idx + 1}`).trim().slice(0, 36),
        String(p.role || 'MEI').toUpperCase().slice(0, 4),
        p.isStarter !== undefined ? (p.isStarter ? 1 : 0) : p.onPitch !== undefined ? (p.onPitch ? 1 : 0) : idx < 11 ? 1 : 0,
        idx
      );
      void pid;
    });
  }

  return getClubById(clubId);
}

export function updateClub(clubId, patch) {
  const existing = db.prepare('SELECT * FROM clubs WHERE id = ?').get(clubId);
  if (!existing) return null;

  const now = Date.now();
  let nextCrest = existing.crest_path;
  if ('crest' in patch) {
    const saved = persistCrestImage(clubId, patch.crest);
    const oldCrest = existing.crest_path;
    nextCrest = saved;
    if (oldCrest && oldCrest !== nextCrest) {
      // Delay cleanup slightly after update
      setTimeout(() => deleteCrestFileIfUnused(oldCrest), 50);
    }
  }

  const nextName =
    patch.name !== undefined ? String(patch.name).trim().slice(0, 40) || existing.name : existing.name;
  const nextAbbr =
    patch.abbr !== undefined
      ? String(patch.abbr).trim().toUpperCase().slice(0, 3) || existing.abbr
      : existing.abbr;

  db.prepare(
    `UPDATE clubs
     SET name = ?, abbr = ?, primary_color = ?, secondary_color = ?, number_color = ?,
         crest_path = ?, sprite_key = ?, default_formation = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    nextName,
    nextAbbr,
    patch.primaryColor ?? existing.primary_color,
    patch.secondaryColor ?? existing.secondary_color,
    patch.numberColor ?? existing.number_color,
    nextCrest,
    patch.spriteKey ?? existing.sprite_key ?? 'crb',
    patch.defaultFormation ?? existing.default_formation,
    now,
    clubId
  );

  // Replace entire squad if provided
  if (Array.isArray(patch.players)) {
    db.prepare('DELETE FROM club_players WHERE club_id = ?').run(clubId);
    const insertPlayer = db.prepare(
      `INSERT INTO club_players (id, club_id, number, name, role, is_starter, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    patch.players.forEach((p, idx) => {
      insertPlayer.run(
        `${clubId}-p-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        clubId,
        Number(p.number) || idx + 1,
        String(p.name || 'Jogador').trim().slice(0, 36),
        String(p.role || 'MEI').toUpperCase().slice(0, 4),
        p.isStarter !== undefined ? (p.isStarter ? 1 : 0) : p.onPitch ? 1 : 0,
        idx
      );
    });
  }

  return getClubById(clubId);
}

export function deleteClub(clubId) {
  const existing = db.prepare('SELECT * FROM clubs WHERE id = ?').get(clubId);
  if (!existing) return false;
  db.prepare('DELETE FROM clubs WHERE id = ?').run(clubId);
  if (existing.crest_path) {
    deleteCrestFileIfUnused(existing.crest_path);
  }
  return true;
}

export function duplicateClub(clubId) {
  const original = getClubById(clubId);
  if (!original) return null;

  // If original has a file crest, copy it so deleting one doesn't affect the other
  let crestCopy = original.crest;
  if (original.crest && original.crest.startsWith('/uploads/')) {
    const src = path.join(UPLOADS_DIR, path.basename(original.crest));
    if (fs.existsSync(src)) {
      const ext = path.extname(src) || '.png';
      const newFilename = `club-dup-${Date.now()}${ext}`;
      fs.copyFileSync(src, path.join(UPLOADS_DIR, newFilename));
      crestCopy = `/uploads/${newFilename}`;
    }
  }

  return createClub({
    name: `${original.name} (Cópia)`,
    abbr: original.abbr,
    primaryColor: original.primaryColor,
    secondaryColor: original.secondaryColor,
    numberColor: original.numberColor,
    crest: crestCopy,
    spriteKey: original.spriteKey || 'crb',
    defaultFormation: original.defaultFormation,
    players: original.players.map((p) => ({
      number: p.number,
      name: p.name,
      role: p.role,
      isStarter: p.isStarter,
    })),
  });
}

// Club player direct CRUD
export function addClubPlayer(clubId, { number, name, role, isStarter = false }) {
  const club = db.prepare('SELECT id FROM clubs WHERE id = ?').get(clubId);
  if (!club) return null;
  const maxOrder =
    db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM club_players WHERE club_id = ?').get(clubId)?.m || 0;
  const pid = `${clubId}-p-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  db.prepare(
    `INSERT INTO club_players (id, club_id, number, name, role, is_starter, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    pid,
    clubId,
    Number(number) || 99,
    String(name || 'Novo Jogador').trim().slice(0, 36),
    String(role || 'MEI').toUpperCase().slice(0, 4),
    isStarter ? 1 : 0,
    maxOrder + 1
  );
  db.prepare('UPDATE clubs SET updated_at = ? WHERE id = ?').run(Date.now(), clubId);
  return getClubById(clubId);
}

export function updateClubPlayer(clubId, playerId, patch) {
  const p = db.prepare('SELECT * FROM club_players WHERE id = ? AND club_id = ?').get(playerId, clubId);
  if (!p) return null;
  db.prepare(
    `UPDATE club_players SET number = ?, name = ?, role = ?, is_starter = ? WHERE id = ? AND club_id = ?`
  ).run(
    patch.number !== undefined ? Number(patch.number) || 0 : p.number,
    patch.name !== undefined ? String(patch.name).trim().slice(0, 36) : p.name,
    patch.role !== undefined ? String(patch.role).toUpperCase().slice(0, 4) : p.role,
    patch.isStarter !== undefined ? (patch.isStarter ? 1 : 0) : p.is_starter,
    playerId,
    clubId
  );
  db.prepare('UPDATE clubs SET updated_at = ? WHERE id = ?').run(Date.now(), clubId);
  return getClubById(clubId);
}

export function deleteClubPlayer(clubId, playerId) {
  db.prepare('DELETE FROM club_players WHERE id = ? AND club_id = ?').run(playerId, clubId);
  db.prepare('UPDATE clubs SET updated_at = ? WHERE id = ?').run(Date.now(), clubId);
  return getClubById(clubId);
}

// Custom Formations in SQLite
export function listCustomFormations() {
  return db
    .prepare('SELECT * FROM custom_formations ORDER BY created_at DESC')
    .all()
    .map((r) => ({
      id: r.id,
      name: r.name,
      team: r.team_side,
      positions: JSON.parse(r.positions_json),
      ball: r.ball_json ? JSON.parse(r.ball_json) : undefined,
      createdAt: r.created_at,
    }));
}

export function saveCustomFormation(formation) {
  db.prepare(
    `INSERT OR REPLACE INTO custom_formations (id, name, team_side, positions_json, ball_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    formation.id,
    formation.name,
    formation.team || 'A',
    JSON.stringify(formation.positions || []),
    formation.ball ? JSON.stringify(formation.ball) : null,
    formation.createdAt || Date.now()
  );
  return listCustomFormations();
}

export function removeCustomFormation(id) {
  db.prepare('DELETE FROM custom_formations WHERE id = ?').run(id);
  return listCustomFormations();
}

// App live state persistence in SQLite
export function loadLiveStateFromDb() {
  const row = db.prepare("SELECT value_json FROM app_state WHERE key = 'live_game_state'").get();
  if (!row) return null;
  try {
    return JSON.parse(row.value_json);
  } catch {
    return null;
  }
}

export function saveLiveStateToDb(state) {
  const now = Date.now();
  db.prepare(
    `INSERT INTO app_state (key, value_json, updated_at) VALUES ('live_game_state', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
  ).run(JSON.stringify(state), now);
}

// Saved Keyframe Animations (Plays) in SQLite
export function listSavedPlays() {
  return db
    .prepare('SELECT * FROM saved_plays ORDER BY created_at DESC')
    .all()
    .map((r) => ({
      id: r.id,
      name: r.name,
      frames: JSON.parse(r.frames_json),
      transitionMs: r.transition_ms || 1100,
      createdAt: r.created_at,
    }));
}

export function createSavedPlay({ id, name, frames = [], transitionMs = 1100 }) {
  const playId = id || `play-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  db.prepare(
    `INSERT OR REPLACE INTO saved_plays (id, name, frames_json, transition_ms, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(
    playId,
    String(name || 'Jogada').trim().slice(0, 50),
    JSON.stringify(frames),
    Number(transitionMs) || 1100,
    Date.now()
  );
  return listSavedPlays();
}

export function deleteSavedPlay(id) {
  db.prepare('DELETE FROM saved_plays WHERE id = ?').run(id);
  return listSavedPlays();
}

// Ensure sprite_key column exists right after table creation
{
  const cols = db.prepare('PRAGMA table_info(clubs)').all();
  if (!cols.some((c) => c.name === 'sprite_key')) {
    db.exec("ALTER TABLE clubs ADD COLUMN sprite_key TEXT NOT NULL DEFAULT 'crb';");
  }
}

// Seed Campeonato Alagoano Série A clubs with official kit colors and pixel-art sprites
export function seedClubsIfEmpty() {
  const existingIds = db.prepare('SELECT id FROM clubs').all().map((r) => r.id);
  const oldMockIds = ['club-rubro', 'club-celeste', 'club-alviverde', 'club-aurinegro'];
  const onlyOldMocks =
    existingIds.length > 0 && existingIds.every((id) => oldMockIds.includes(id));

  if (existingIds.length > 0 && !onlyOldMocks) return;

  if (onlyOldMocks) {
    for (const id of oldMockIds) {
      db.prepare('DELETE FROM clubs WHERE id = ?').run(id);
    }
    db.prepare("DELETE FROM app_state WHERE key = 'live_game_state'").run();
  }

  const baseSquad = (gk, ld, z1, z2, le, v1, v2, m1, pd, ca, pe, subs) => [
    { number: 1, name: gk, role: 'GOL', isStarter: true },
    { number: 2, name: ld, role: 'LD', isStarter: true },
    { number: 3, name: z1, role: 'ZAG', isStarter: true },
    { number: 4, name: z2, role: 'ZAG', isStarter: true },
    { number: 6, name: le, role: 'LE', isStarter: true },
    { number: 5, name: v1, role: 'VOL', isStarter: true },
    { number: 8, name: v2, role: 'MC', isStarter: true },
    { number: 10, name: m1, role: 'MEI', isStarter: true },
    { number: 7, name: pd, role: 'PD', isStarter: true },
    { number: 9, name: ca, role: 'CA', isStarter: true },
    { number: 11, name: pe, role: 'PE', isStarter: true },
    ...subs.map((s) => ({ ...s, isStarter: false })),
  ];

  const defaultSubs = [
    { number: 12, name: 'Goleiro Res.', role: 'GOL' },
    { number: 13, name: 'Zagueiro Res.', role: 'ZAG' },
    { number: 14, name: 'Lateral Res.', role: 'LD' },
    { number: 15, name: 'Volante Res.', role: 'VOL' },
    { number: 16, name: 'Meia Res.', role: 'MEI' },
    { number: 19, name: 'Atacante Res.', role: 'CA' },
    { number: 20, name: 'Ponta Res.', role: 'PE' },
  ];

  const seedData = [
    {
      id: 'club-crb',
      name: 'CRB',
      abbr: 'CRB',
      primaryColor: '#d91e2b',
      secondaryColor: '#ffffff',
      numberColor: '#ffffff',
      spriteKey: 'crb',
      defaultFormation: '4-3-3',
      players: baseSquad(
        'Matheus Albino', 'Hereda', 'Saimon', 'Fábio Alemão', 'Willian Formiga',
        'Falcão', 'Rômulo', 'Gegê', 'Mike', 'Anselmo Ramon', 'Léo Pereira',
        defaultSubs
      ),
    },
    {
      id: 'club-csa',
      name: 'CSA',
      abbr: 'CSA',
      primaryColor: '#1d4ed8',
      secondaryColor: '#ffffff',
      numberColor: '#ffffff',
      spriteKey: 'csa',
      defaultFormation: '4-2-3-1',
      players: baseSquad(
        'Georgemy', 'Cedric', 'Wanderson', 'Betão', 'Roberto',
        'Camacho', 'Nicola', 'Brayann', 'Cachoeira', 'Tiago Marques', 'Guilherme',
        defaultSubs
      ),
    },
    {
      id: 'club-asa',
      name: 'ASA',
      abbr: 'ASA',
      primaryColor: '#111827',
      secondaryColor: '#ffffff',
      numberColor: '#ffffff',
      spriteKey: 'asa',
      defaultFormation: '4-4-2 Linha',
      players: baseSquad(
        'Matheus Vinícius', 'Paulinho', 'Cristian', 'Zulu', 'Charles',
        'Fabrício', 'Tibiri', 'Sammuel', 'Keliton', 'Júnior Viçosa', 'Thiago Alagoano',
        defaultSubs
      ),
    },
    {
      id: 'club-cse',
      name: 'CSE',
      abbr: 'CSE',
      primaryColor: '#15803d',
      secondaryColor: '#dc2626',
      numberColor: '#ffffff',
      spriteKey: 'cse',
      defaultFormation: '4-3-3',
      players: baseSquad(
        'Flávio Henrique', 'Felipe', 'Hector', 'Kelvin', 'Filipe Ramon',
        'Luan', 'Douglas', 'Júnior', 'Geovânio', 'Ibson Melo', 'Jackson',
        defaultSubs
      ),
    },
    {
      id: 'club-murici',
      name: 'Murici',
      abbr: 'MUR',
      primaryColor: '#15803d',
      secondaryColor: '#ffffff',
      numberColor: '#ffffff',
      spriteKey: 'murici',
      defaultFormation: '3-5-2',
      players: baseSquad(
        'Gustavo', 'Alex', 'Mayron', 'Gabriel', 'Léo',
        'Tauã', 'Sávio', 'Dinda', 'Edinho', 'Ciel', 'Mizael',
        defaultSubs
      ),
    },
    {
      id: 'club-coruripe',
      name: 'Coruripe',
      abbr: 'COR',
      primaryColor: '#15803d',
      secondaryColor: '#facc15',
      numberColor: '#ffffff',
      spriteKey: 'coruripe',
      defaultFormation: '4-4-2 Losango',
      players: baseSquad(
        'Marcos', 'João Vitor', 'Breno', 'Ruan', 'Bruno',
        'Felipe', 'Janderson', 'Lucas', 'Caio', 'André', 'Vitor',
        defaultSubs
      ),
    },
    {
      id: 'club-penedense',
      name: 'Penedense',
      abbr: 'PEN',
      primaryColor: '#0284c7',
      secondaryColor: '#ffffff',
      numberColor: '#ffffff',
      spriteKey: 'csa',
      defaultFormation: '4-3-3',
      players: baseSquad(
        'Alexandre', 'Tchô', 'Matheus', 'Karioka', 'Drey',
        'Sorin', 'Léo', 'Val', 'Pitta', 'Romarinho', 'Thiaguinho',
        defaultSubs
      ),
    },
    {
      id: 'club-cruzeiro-al',
      name: 'Cruzeiro-AL',
      abbr: 'CRU',
      primaryColor: '#1e40af',
      secondaryColor: '#ffffff',
      numberColor: '#ffffff',
      spriteKey: 'csa',
      defaultFormation: '4-2-3-1',
      players: baseSquad(
        'Diogo', 'Jhon', 'Wesley', 'Anderson', 'Lucas',
        'Jeferson', 'Rian', 'Ewerton', 'Daniel', 'Pedro', 'Davi',
        defaultSubs
      ),
    },
  ];

  for (const club of seedData) {
    createClub(club);
  }
}

export function getDbStats() {
  const clubsCount = db.prepare('SELECT COUNT(*) as cnt FROM clubs').get()?.cnt || 0;
  const playersCount = db.prepare('SELECT COUNT(*) as cnt FROM club_players').get()?.cnt || 0;
  return {
    dbPath: DB_PATH,
    clubsCount,
    playersCount,
  };
}

seedClubsIfEmpty();
