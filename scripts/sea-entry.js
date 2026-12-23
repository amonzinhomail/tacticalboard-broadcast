// Single Executable Application (SEA) entry wrapper for TacticalBoard Broadcast.
// Bundles the entire React frontend (client/dist + sprites) right inside the .exe
// and persists tacticalboard.db, uploads/, and certs/ next to the executable.

import path from 'node:path';
import { exec } from 'node:child_process';
import sea from 'node:sea';

const EXE_DIR = path.dirname(process.execPath);
process.env.TB_DATA_DIR = path.join(EXE_DIR, 'data');

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

if (sea.isSea()) {
  const keys = Array.isArray(globalThis.__TB_ASSET_KEYS__)
    ? globalThis.__TB_ASSET_KEYS__
    : typeof sea.getAssetKeys === 'function'
    ? sea.getAssetKeys()
    : [];
  const map = new Map();
  for (const key of keys) {
    const ext = path.extname(key).toLowerCase();
    const mime = MIME_MAP[ext] || 'application/octet-stream';
    const raw = Buffer.from(sea.getRawAsset(key));
    map.set(key.startsWith('/') ? key : `/${key}`, { mime, data: raw });
  }
  globalThis.__TB_EMBEDDED_ASSETS__ = map;
}

require('../server/index.js');

// Auto-open the launcher page in the default Windows browser for desktop UX
if (process.platform === 'win32' && !process.env.TB_NO_OPEN) {
  setTimeout(() => {
    const port = Number(process.env.PORT) || 3000;
    exec(`start "" "http://localhost:${port}"`);
  }, 900);
}
