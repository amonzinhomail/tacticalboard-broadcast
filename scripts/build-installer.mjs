import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const EXE_PATH = path.join(ROOT, 'TacticalBoardBroadcast.exe');
const ISS_PATH = path.join(ROOT, 'installer', 'TacticalBoardBroadcast.iss');
const OUT_DIR = path.join(ROOT, 'dist-installer');

function findIscc() {
  const candidates = [
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Inno Setup 6', 'ISCC.exe'),
    'C:\\Program Files (x86)\\Inno Setup 6\\ISCC.exe',
    'C:\\Program Files\\Inno Setup 6\\ISCC.exe',
  ];
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  try {
    const out = execSync('where ISCC.exe', { encoding: 'utf-8' }).trim().split(/\r?\n/)[0];
    if (out && fs.existsSync(out)) return out;
  } catch {
    // ignore
  }
  return null;
}

if (!fs.existsSync(EXE_PATH)) {
  console.log('TacticalBoardBroadcast.exe não encontrado — compilando primeiro...');
  execSync('npm run build:exe', { cwd: ROOT, stdio: 'inherit' });
}

const iscc = findIscc();
if (!iscc) {
  console.error('❌ Inno Setup 6 (ISCC.exe) não encontrado.');
  console.error('   Instale com: winget install JRSoftware.InnoSetup');
  process.exit(1);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
console.log(`Compilando instalador com ${iscc}...`);
execFileSync(iscc, [ISS_PATH], { cwd: ROOT, stdio: 'inherit' });

const files = fs.readdirSync(OUT_DIR).filter((f) => f.endsWith('.exe'));
for (const f of files) {
  const sizeMb = (fs.statSync(path.join(OUT_DIR, f)).size / 1024 / 1024).toFixed(1);
  console.log(`\n✅ INSTALADOR PRONTO: ${path.join(OUT_DIR, f)} (${sizeMb} MB)`);
}
