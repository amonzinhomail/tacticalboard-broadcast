import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST_CLIENT = path.join(ROOT, 'client', 'dist');
const BUILD_DIR = path.join(ROOT, 'build-exe');
const OUT_EXE = path.join(ROOT, 'TacticalBoardBroadcast.exe');

function collectAssets(dir, prefix = '') {
  const out = {};
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const key = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      Object.assign(out, collectAssets(full, key));
    } else {
      out[key] = full;
    }
  }
  return out;
}

console.log('1/5 Compilando frontend React (client/dist)...');
execSync('npm run build', { cwd: ROOT, stdio: 'inherit' });

fs.rmSync(BUILD_DIR, { recursive: true, force: true });
fs.mkdirSync(BUILD_DIR, { recursive: true });

console.log('2/5 Empacotando servidor + dependências com esbuild (CJS)...');
const assets = collectAssets(DIST_CLIENT);
const assetKeys = Object.keys(assets);
const esbuildBin = path.join(ROOT, 'client', 'node_modules', '.bin', 'esbuild.cmd');
const bundlePath = path.join(BUILD_DIR, 'server.cjs');
const bannerFile = path.join(BUILD_DIR, 'banner.js');
fs.writeFileSync(
  bannerFile,
  `const __tbImportMetaUrl = require('node:url').pathToFileURL(__filename).href;\nglobalThis.__TB_ASSET_KEYS__ = ${JSON.stringify(assetKeys)};\n`,
  'utf-8'
);

// Build wrapper entry so no JSON quotes ever touch cmd.exe argv!
const wrapEntry = path.join(BUILD_DIR, 'wrap-entry.js');
fs.writeFileSync(
  wrapEntry,
  `globalThis.__TB_ASSET_KEYS__ = ${JSON.stringify(assetKeys)};\nrequire(${JSON.stringify(path.join(ROOT, 'scripts', 'sea-entry.js'))});\n`,
  'utf-8'
);

execFileSync(
  'cmd.exe',
  [
    '/c',
    esbuildBin,
    wrapEntry,
    '--bundle',
    '--platform=node',
    '--target=node22',
    '--format=cjs',
    `--outfile=${bundlePath}`,
    '--external:node:sqlite',
    '--external:node:sea',
    '--external:bufferutil',
    '--external:utf-8-validate',
    '--banner:js=const __tbImportMetaUrl = require("node:url").pathToFileURL(__filename).href;',
    '--define:import.meta.url=__tbImportMetaUrl',
  ],
  { cwd: ROOT, stdio: 'inherit' }
);

console.log('3/5 Embutindo todos os arquivos do site (HTML/JS/CSS/Sprites) no sea-config.json...');
const seaConfigPath = path.join(BUILD_DIR, 'sea-config.json');
const blobPath = path.join(BUILD_DIR, 'sea-prep.blob');
fs.writeFileSync(
  seaConfigPath,
  JSON.stringify(
    {
      main: bundlePath,
      output: blobPath,
      disableExperimentalSEAWarning: true,
      useSnapshot: false,
      useCodeCache: false,
      assets,
    },
    null,
    2
  ),
  'utf-8'
);

console.log(`   → ${Object.keys(assets).length} arquivos frontend embutidos!`);

console.log('4/5 Gerando blob SEA com Node 22...');
execFileSync(process.execPath, ['--experimental-sea-config', seaConfigPath], {
  cwd: ROOT,
  stdio: 'inherit',
});

console.log('5/5 Criando TacticalBoardBroadcast.exe...');
fs.copyFileSync(process.execPath, OUT_EXE);

// Inject SEA blob using postject
execFileSync(
  'cmd.exe',
  [
    '/c',
    'npx',
    '--yes',
    'postject',
    OUT_EXE,
    'NODE_SEA_BLOB',
    blobPath,
    '--sentinel-fuse',
    'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2',
  ],
  { cwd: ROOT, stdio: 'inherit' }
);

const stat = fs.statSync(OUT_EXE);
console.log(`\n✅ EXECUTÁVEL PRONTO: ${OUT_EXE} (${(stat.size / 1024 / 1024).toFixed(1)} MB)`);
