import { pitchToStage } from './pitchCoords.js';

// Formation presets defined for a team attacking LEFT -> RIGHT inside its own half
// (px in [0..0.5], py in [0..1]). When applied to a team on the right side,
// coordinates are mirrored automatically around px = 0.5 (x -> 1 - x).
// Each preset maps slots 0..10 (slot 0 = Goalkeeper).
export const FORMATION_PRESETS = [
  {
    id: '4-3-3',
    name: '4-3-3',
    category: '11',
    description: 'Linha de 4, meio em triângulo e trio de ataque',
    slots: [
      { role: 'GOL', px: 0.055, py: 0.5 },
      { role: 'LD', px: 0.19, py: 0.85 },
      { role: 'ZAG', px: 0.155, py: 0.62 },
      { role: 'ZAG', px: 0.155, py: 0.38 },
      { role: 'LE', px: 0.19, py: 0.15 },
      { role: 'VOL', px: 0.27, py: 0.5 },
      { role: 'MC', px: 0.335, py: 0.72 },
      { role: 'MC', px: 0.335, py: 0.28 },
      { role: 'PD', px: 0.43, py: 0.82 },
      { role: 'CA', px: 0.455, py: 0.5 },
      { role: 'PE', px: 0.43, py: 0.18 },
    ],
  },
  {
    id: '4-4-2-line',
    name: '4-4-2 Linha',
    category: '11',
    description: 'Duas linhas compactas de 4 e dupla de ataque',
    slots: [
      { role: 'GOL', px: 0.055, py: 0.5 },
      { role: 'LD', px: 0.185, py: 0.85 },
      { role: 'ZAG', px: 0.16, py: 0.62 },
      { role: 'ZAG', px: 0.16, py: 0.38 },
      { role: 'LE', px: 0.185, py: 0.15 },
      { role: 'MD', px: 0.33, py: 0.84 },
      { role: 'VOL', px: 0.315, py: 0.61 },
      { role: 'VOL', px: 0.315, py: 0.39 },
      { role: 'ME', px: 0.33, py: 0.16 },
      { role: 'ATA', px: 0.445, py: 0.61 },
      { role: 'ATA', px: 0.445, py: 0.39 },
    ],
  },
  {
    id: '4-4-2-diamond',
    name: '4-4-2 Losango',
    category: '11',
    description: 'Meio em losango com volante, meias e meia-atacante',
    slots: [
      { role: 'GOL', px: 0.055, py: 0.5 },
      { role: 'LD', px: 0.195, py: 0.86 },
      { role: 'ZAG', px: 0.16, py: 0.62 },
      { role: 'ZAG', px: 0.16, py: 0.38 },
      { role: 'LE', px: 0.195, py: 0.14 },
      { role: 'VOL', px: 0.255, py: 0.5 },
      { role: 'MC', px: 0.325, py: 0.72 },
      { role: 'MC', px: 0.325, py: 0.28 },
      { role: 'MEI', px: 0.38, py: 0.5 },
      { role: 'ATA', px: 0.45, py: 0.62 },
      { role: 'ATA', px: 0.45, py: 0.38 },
    ],
  },
  {
    id: '4-2-3-1',
    name: '4-2-3-1',
    category: '11',
    description: 'Dupla de volantes e trio de criação atrás do 9',
    slots: [
      { role: 'GOL', px: 0.055, py: 0.5 },
      { role: 'LD', px: 0.185, py: 0.85 },
      { role: 'ZAG', px: 0.155, py: 0.62 },
      { role: 'ZAG', px: 0.155, py: 0.38 },
      { role: 'LE', px: 0.185, py: 0.15 },
      { role: 'VOL', px: 0.275, py: 0.62 },
      { role: 'VOL', px: 0.275, py: 0.38 },
      { role: 'PD', px: 0.375, py: 0.82 },
      { role: 'MEI', px: 0.375, py: 0.5 },
      { role: 'PE', px: 0.375, py: 0.18 },
      { role: 'CA', px: 0.455, py: 0.5 },
    ],
  },
  {
    id: '3-5-2',
    name: '3-5-2',
    category: '11',
    description: 'Trio de zaga com alas abertos e dupla ofensiva',
    slots: [
      { role: 'GOL', px: 0.055, py: 0.5 },
      { role: 'ZAG', px: 0.16, py: 0.72 },
      { role: 'ZAG', px: 0.145, py: 0.5 },
      { role: 'ZAG', px: 0.16, py: 0.28 },
      { role: 'ALA', px: 0.315, py: 0.9 },
      { role: 'VOL', px: 0.275, py: 0.62 },
      { role: 'VOL', px: 0.275, py: 0.38 },
      { role: 'ALA', px: 0.315, py: 0.1 },
      { role: 'MEI', px: 0.365, py: 0.5 },
      { role: 'ATA', px: 0.45, py: 0.62 },
      { role: 'ATA', px: 0.45, py: 0.38 },
    ],
  },
  {
    id: '3-4-2-1',
    name: '3-4-2-1',
    category: '11',
    description: 'Zaga com 3, alas altos e dois meias interiores',
    slots: [
      { role: 'GOL', px: 0.055, py: 0.5 },
      { role: 'ZAG', px: 0.16, py: 0.72 },
      { role: 'ZAG', px: 0.145, py: 0.5 },
      { role: 'ZAG', px: 0.16, py: 0.28 },
      { role: 'ALA', px: 0.31, py: 0.89 },
      { role: 'VOL', px: 0.29, py: 0.62 },
      { role: 'VOL', px: 0.29, py: 0.38 },
      { role: 'ALA', px: 0.31, py: 0.11 },
      { role: 'MEI', px: 0.39, py: 0.66 },
      { role: 'MEI', px: 0.39, py: 0.34 },
      { role: 'CA', px: 0.46, py: 0.5 },
    ],
  },
  {
    id: '3-4-3',
    name: '3-4-3',
    category: '11',
    description: 'Pressão alta com 3 zagueiros e tridente ofensivo',
    slots: [
      { role: 'GOL', px: 0.055, py: 0.5 },
      { role: 'ZAG', px: 0.16, py: 0.72 },
      { role: 'ZAG', px: 0.145, py: 0.5 },
      { role: 'ZAG', px: 0.16, py: 0.28 },
      { role: 'ALA', px: 0.3, py: 0.89 },
      { role: 'VOL', px: 0.29, py: 0.62 },
      { role: 'VOL', px: 0.29, py: 0.38 },
      { role: 'ALA', px: 0.3, py: 0.11 },
      { role: 'PD', px: 0.43, py: 0.8 },
      { role: 'CA', px: 0.455, py: 0.5 },
      { role: 'PE', px: 0.43, py: 0.2 },
    ],
  },
  {
    id: '5-3-2',
    name: '5-3-2',
    category: '11',
    description: 'Bloco baixo sólido com linha de 5 e transição rápida',
    slots: [
      { role: 'GOL', px: 0.055, py: 0.5 },
      { role: 'LD', px: 0.215, py: 0.89 },
      { role: 'ZAG', px: 0.16, py: 0.71 },
      { role: 'ZAG', px: 0.145, py: 0.5 },
      { role: 'ZAG', px: 0.16, py: 0.29 },
      { role: 'LE', px: 0.215, py: 0.11 },
      { role: 'MC', px: 0.32, py: 0.7 },
      { role: 'VOL', px: 0.29, py: 0.5 },
      { role: 'MC', px: 0.32, py: 0.3 },
      { role: 'ATA', px: 0.445, py: 0.61 },
      { role: 'ATA', px: 0.445, py: 0.39 },
    ],
  },
  {
    id: '1-2-4-fut7',
    name: '1-2-4 (Fut7)',
    category: '7',
    description: 'Sistema ofensivo de Futebol 7 (goleiro + 6 de linha)',
    slots: [
      { role: 'GOL', px: 0.055, py: 0.5 },
      { role: 'FIX', px: 0.18, py: 0.5 },
      { role: 'ALA', px: 0.285, py: 0.78 },
      { role: 'ALA', px: 0.285, py: 0.22 },
      { role: 'MEI', px: 0.395, py: 0.84 },
      { role: 'PIV', px: 0.44, py: 0.6 },
      { role: 'PIV', px: 0.44, py: 0.4 },
      // Extra 4 positioned neatly outside bottom touchline (off-field bench)
      { role: 'SUB', px: 0.18, py: 1.055, bench: true },
      { role: 'SUB', px: 0.26, py: 1.055, bench: true },
      { role: 'SUB', px: 0.34, py: 1.055, bench: true },
      { role: 'SUB', px: 0.42, py: 1.055, bench: true },
    ],
  },
];

export function computeFormationPositions(presetId, side = 'left') {
  const preset = FORMATION_PRESETS.find((f) => f.id === presetId) || FORMATION_PRESETS[0];
  return preset.slots.map((slot) => {
    const px = side === 'right' ? 1 - slot.px : slot.px;
    const py = slot.py;
    const { x, y } = pitchToStage(px, py);
    return {
      x: Number(x.toFixed(4)),
      y: Number(y.toFixed(4)),
      bench: Boolean(slot.bench),
      role: slot.role,
    };
  });
}

// Parse custom formation formulas like "4-1-4-1", "4 2 2 2", "3-6-1", "1-3-2"
export function parseFormationPattern(raw = '') {
  const parts = String(raw)
    .trim()
    .split(/[\s\-/,+]+/)
    .map((p) => Number(p))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 8);
  const totalOutfield = parts.reduce((sum, n) => sum + n, 0);
  if (parts.length === 0 || parts.length > 6 || totalOutfield < 1 || totalOutfield > 10) {
    return { valid: false, lines: parts, totalOutfield };
  }
  return { valid: true, lines: parts, totalOutfield };
}

function inferRoleForLine(lineIdx, lineCount, playerIdx, count) {
  if (lineIdx === 0) {
    if (count >= 4) {
      if (playerIdx === 0) return 'LD';
      if (playerIdx === count - 1) return 'LE';
    }
    return 'ZAG';
  }
  if (lineIdx === lineCount - 1) {
    if (count === 1) return 'CA';
    if (count >= 3 && playerIdx === 0) return 'PD';
    if (count >= 3 && playerIdx === count - 1) return 'PE';
    return 'ATA';
  }
  if (lineIdx === 1 && lineCount >= 3) {
    if (count >= 4 && playerIdx === 0) return 'MD';
    if (count >= 4 && playerIdx === count - 1) return 'ME';
    return 'VOL';
  }
  return count >= 3 && (playerIdx === 0 || playerIdx === count - 1) ? 'MEI' : 'MC';
}

export function computeCustomPatternPositions(pattern, side = 'left', style = 'balanced') {
  const parsed = parseFormationPattern(pattern);
  if (!parsed.valid) return null;

  const { lines } = parsed;
  const slots = [{ role: 'GOL', px: 0.055, py: 0.5, bench: false }];

  // Depth range per tactical mentality (in own half 0..0.5, attacking left->right)
  const depthMap = {
    defensive: { minX: 0.145, maxX: 0.39 },
    balanced: { minX: 0.16, maxX: 0.45 },
    offensive: { minX: 0.21, maxX: 0.49 },
  };
  const { minX, maxX } = depthMap[style] || depthMap.balanced;
  const lineCount = lines.length;

  lines.forEach((count, lIdx) => {
    const t = lineCount === 1 ? 0.5 : lIdx / (lineCount - 1);
    const basePx = minX + (maxX - minX) * t;
    const isFullbackLine = lIdx === 0 && count >= 4;
    const isWingerLine = lIdx === lineCount - 1 && count >= 3;

    // Wide spread adapts cleanly to number of players in the line
    const spread =
      count === 1 ? 0 : count === 2 ? 0.28 : count === 3 ? 0.5 : count === 4 ? 0.72 : 0.8;

    for (let i = 0; i < count; i++) {
      const py = count === 1 ? 0.5 : 0.5 + spread * (0.5 - i / (count - 1));
      // Slight natural wing push for fullbacks & wingers
      let px = basePx;
      if (isFullbackLine && (i === 0 || i === count - 1)) px += 0.03;
      if (isWingerLine && (i === 0 || i === count - 1)) px -= 0.025;
      slots.push({
        role: inferRoleForLine(lIdx, lineCount, i, count),
        px: Math.min(0.495, Math.max(0.11, px)),
        py: Math.min(0.92, Math.max(0.08, py)),
        bench: false,
      });
    }
  });

  // Place extra players (e.g. Futebol 7) neatly off-field below touchline
  let benchIdx = 0;
  while (slots.length < 11) {
    slots.push({
      role: 'SUB',
      px: 0.16 + benchIdx * 0.075,
      py: 1.055,
      bench: true,
    });
    benchIdx++;
  }

  return slots.map((slot) => {
    const px = side === 'right' ? 1 - slot.px : slot.px;
    const { x, y } = pitchToStage(px, slot.py);
    return {
      x: Number(x.toFixed(4)),
      y: Number(y.toFixed(4)),
      bench: Boolean(slot.bench),
      role: slot.role,
    };
  });
}

// Mirror saved stage positions horizontally around center line (x = 0.5)
export function mirrorStagePositions(positions = []) {
  return positions.map((p) => ({
    ...p,
    x: Number((1 - p.x).toFixed(4)),
  }));
}
