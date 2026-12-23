// Pixel-art chibi player sprites generated with Nano Banana
// inspired by Campeonato Alagoano kit colorways.

export const SPRITE_OPTIONS = [
  { key: 'crb', label: 'Alvirrubro (CRB)', src: '/sprites/crb.png', colors: 'Vermelho e Branco' },
  { key: 'csa', label: 'Azulino (CSA)', src: '/sprites/csa.png', colors: 'Azul e Branco' },
  { key: 'asa', label: 'Alvinegro (ASA)', src: '/sprites/asa.png', colors: 'Preto e Branco' },
  { key: 'cse', label: 'Tricolor (CSE)', src: '/sprites/cse.png', colors: 'Verde, Vermelho e Branco' },
  { key: 'murici', label: 'Alviverde (Murici)', src: '/sprites/murici.png', colors: 'Verde e Branco' },
  { key: 'coruripe', label: 'Verdão (Coruripe)', src: '/sprites/coruripe.png', colors: 'Verde e Amarelo' },
];

export const GK_SPRITE = '/sprites/gk.png';
export const GK_SPRITE_SHEET = '/sprites/sheets/gk.png';

export function resolveSpriteKeyFromTeam(team) {
  if (team?.spriteKey && SPRITE_OPTIONS.some((s) => s.key === team.spriteKey)) {
    return team.spriteKey;
  }
  const color = (team?.primaryColor || '').toLowerCase();
  const sec = (team?.secondaryColor || '').toLowerCase();
  if (color === '#111827' || color === '#0f172a' || color === '#000000') return 'asa';
  if (color.includes('dc26') || color.includes('d91e') || color.includes('ef44') || color.includes('b91c')) return 'crb';
  if (color.includes('0284') || color.includes('1d4e') || color.includes('1e40') || color.includes('0ea5')) return 'csa';
  if (color.includes('1580') || color.includes('16a3') || color.includes('22c5')) {
    if (sec.includes('facc') || sec.includes('eab3') || sec.includes('f59e')) return 'coruripe';
    if (sec.includes('dc26') || sec.includes('ef44')) return 'cse';
    return 'murici';
  }
  if (color.includes('facc') || color.includes('f59e')) return 'coruripe';
  return 'crb';
}

export function getPlayerSpriteSrc(player, team) {
  if ((player?.role || '').toUpperCase() === 'GOL') {
    return GK_SPRITE;
  }
  const key = resolveSpriteKeyFromTeam(team);
  return `/sprites/${key}.png`;
}

// 4-cols x 5-rows animated sprite sheet (down, up, left, right, special[idle,celeb0,celeb1,fall])
export function getPlayerSpriteSheetSrc(player, team) {
  if ((player?.role || '').toUpperCase() === 'GOL') {
    return GK_SPRITE_SHEET;
  }
  const key = resolveSpriteKeyFromTeam(team);
  return `/sprites/sheets/${key}.png`;
}
