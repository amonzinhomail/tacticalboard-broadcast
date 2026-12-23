import * as THREE from 'three';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

export function createPitchTexture() {
  const W = 2048;
  const H = 1360;
  // Margin around FIFA lines matching PITCH_RECT inside full playable apron
  const mx = 140;
  const my = 110;
  const pw = W - mx * 2;
  const ph = H - my * 2;

  const { canvas, ctx } = makeCanvas(W, H);

  // Outer run-off dark turf
  ctx.fillStyle = '#0f3f21';
  ctx.fillRect(0, 0, W, H);

  // Subtle perimeter mowing band
  ctx.fillStyle = '#15502b';
  ctx.fillRect(mx - 42, my - 38, pw + 84, ph + 76);

  // Alternating vibrant stadium mowing stripes (18 stripes)
  const stripes = 18;
  const sw = pw / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1f7a3e' : '#1b6c36';
    ctx.fillRect(mx + i * sw, my, sw + 1, ph);
  }

  // Cross subtle light bands for broadcast sheen
  const hStripes = 6;
  const sh = ph / hStripes;
  for (let j = 0; j < hStripes; j++) {
    if (j % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.028)';
      ctx.fillRect(mx, my + j * sh, pw, sh);
    }
  }

  // Subtle grass grain noise
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let n = 0; n < 4500; n++) {
    const gx = Math.random() * W;
    const gy = Math.random() * H;
    ctx.fillRect(gx, gy, 2, 2);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.04)';
  for (let n = 0; n < 4500; n++) {
    const gx = Math.random() * W;
    const gy = Math.random() * H;
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Center stadium vignette / spotlight glow
  const grad = ctx.createRadialGradient(W / 2, H / 2, 160, W / 2, H / 2, W * 0.56);
  grad.addColorStop(0, 'rgba(180, 255, 190, 0.08)');
  grad.addColorStop(0.65, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.3)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Crisp FIFA white lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.lineWidth = 7;

  // Touchline & goal line
  ctx.strokeRect(mx, my, pw, ph);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(W / 2, my);
  ctx.lineTo(W / 2, my + ph);
  ctx.stroke();

  // Center circle & spot (9.15m / 105m)
  const pxPerMeter = pw / 105;
  const centerR = 9.15 * pxPerMeter;
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, centerR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 9, 0, Math.PI * 2);
  ctx.fill();

  // Penalty & 6-yard boxes (exact FIFA meters)
  const penW = 16.5 * pxPerMeter;
  const penH = 40.32 * (ph / 68);
  const sixW = 5.5 * pxPerMeter;
  const sixH = 18.32 * (ph / 68);
  const penSpotDist = 11 * pxPerMeter;

  // Left
  ctx.strokeRect(mx, H / 2 - penH / 2, penW, penH);
  ctx.strokeRect(mx, H / 2 - sixH / 2, sixW, sixH);
  ctx.beginPath();
  ctx.arc(mx + penSpotDist, H / 2, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(mx + penSpotDist, H / 2, centerR, -0.64, 0.64);
  ctx.stroke();

  // Right
  ctx.strokeRect(mx + pw - penW, H / 2 - penH / 2, penW, penH);
  ctx.strokeRect(mx + pw - sixW, H / 2 - sixH / 2, sixW, sixH);
  ctx.beginPath();
  ctx.arc(mx + pw - penSpotDist, H / 2, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(mx + pw - penSpotDist, H / 2, centerR, Math.PI - 0.64, Math.PI + 0.64);
  ctx.stroke();

  // Corner arcs
  const cr = 1.8 * pxPerMeter;
  ctx.beginPath();
  ctx.arc(mx, my, cr, 0, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(mx + pw, my, cr, Math.PI / 2, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(mx, my + ph, cr, -Math.PI / 2, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(mx + pw, my + ph, cr, Math.PI, Math.PI * 1.5);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { texture: tex, width: W, height: H, mx, my, pw, ph };
}

export function createNetTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.lineWidth = 3;
  const step = 16;
  for (let i = -128; i <= 256; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, 128);
    ctx.lineTo(i + 128, 0);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAdBoardTexture(cfg = {}) {
  const W = 1024;
  const H = 96;
  const bgColor = cfg.bgColor || '#071426';
  const accentColor = cfg.accentColor || '#10b981';
  const textColor = cfg.textColor || '#f8fafc';
  const rawText = (cfg.text || 'TACTICALBOARD • BROADCAST LIVE • ANÁLISE TÁTICA •').trim();
  const repeat = Math.max(1, Math.min(6, Number(cfg.repeat) || 3));

  const { canvas, ctx } = makeCanvas(W, H);
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, W, H);

  // Subtle horizontal gradient sheen
  const sheen = ctx.createLinearGradient(0, 0, W, 0);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.08)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);

  // Top & bottom glowing LED rails
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, W, 7);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, H - 7, W, 7);

  ctx.font = '900 32px "Segoe UI", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const parts = rawText.split('•').map((s) => s.trim()).filter(Boolean);
  const segments = [];
  parts.forEach((p) => {
    segments.push({ text: p, color: textColor });
    segments.push({ text: '•', color: '#facc15' });
  });
  if (segments.length === 0) {
    segments.push({ text: 'TACTICALBOARD', color: textColor });
  }

  // Dynamically scale down font if text is very long so it never clips across tile seam
  let fontSize = 32;
  const gap = 24;
  let totalW = 0;
  for (; fontSize >= 18; fontSize -= 2) {
    ctx.font = `900 ${fontSize}px "Segoe UI", system-ui, sans-serif`;
    totalW = segments.reduce((sum, s) => sum + ctx.measureText(s.text).width + gap, 0);
    if (totalW <= W - 16) break;
  }

  let x = (W - totalW) / 2 + gap / 2;
  segments.forEach((seg) => {
    ctx.fillStyle = seg.color;
    ctx.fillText(seg.text, x, H / 2 + 2);
    x += ctx.measureText(seg.text).width + gap;
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeat, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createJumbotronTexture(cfg = {}) {
  const W = 512;
  const H = 256;
  const bgColor = cfg.bgColor || '#091a36';
  const accentColor = cfg.accentColor || '#38bdf8';
  const textColor = cfg.textColor || '#ffffff';
  const badge = (cfg.badge ?? '● AO VIVO').trim();
  const title = (cfg.title ?? 'TACTICALBOARD').trim();
  const subtitle = (cfg.subtitle ?? 'BROADCAST STUDIO 3D').trim();

  const { canvas, ctx } = makeCanvas(W, H);
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, bgColor);
  bg.addColorStop(1, '#061529');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  ctx.fillStyle = '#10b981';
  ctx.fillRect(16, 16, W - 32, 8);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(16, H - 24, W - 32, 8);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (badge) {
    ctx.fillStyle = '#facc15';
    ctx.font = '900 28px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(badge, W / 2, 74, W - 56);
  }
  if (title) {
    ctx.fillStyle = textColor;
    ctx.font = '900 46px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(title, W / 2, 134, W - 48);
  }
  if (subtitle) {
    ctx.fillStyle = '#34d399';
    ctx.font = '800 24px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(subtitle, W / 2, 186, W - 56);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCrowdTexture(accentColors = ['#dc2626', '#0284c7', '#f8fafc', '#facc15', '#10b981']) {
  const W = 512;
  const H = 256;
  const { canvas, ctx } = makeCanvas(W, H);

  // Concrete dark stadium tier base
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, W, H);

  const rows = 14;
  const rowH = H / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    // Row step shadow
    ctx.fillStyle = r % 2 === 0 ? '#111c33' : '#0c1528';
    ctx.fillRect(0, y, W, rowH);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, y, W, 3);

    // Individual seats + spectators
    for (let x = 2; x < W - 2; x += 6) {
      // Concrete vertical aisle stairways
      const inAisle = (x % 128) < 12;
      if (inAisle) {
        ctx.fillStyle = '#334155';
        ctx.fillRect(x, y + 3, 5, rowH - 4);
        continue;
      }
      const rnd = Math.random();
      if (rnd < 0.72) {
        // Seated fan (jersey dot + head)
        const c = accentColors[Math.floor(Math.random() * accentColors.length)];
        ctx.globalAlpha = 0.35 + Math.random() * 0.45;
        ctx.fillStyle = c;
        ctx.fillRect(x, y + rowH * 0.42, 4, rowH * 0.5);
        ctx.fillStyle = '#d6b49d';
        ctx.fillRect(x + 1, y + rowH * 0.2, 2.5, rowH * 0.22);
        ctx.globalAlpha = 1;
      } else {
        // Empty dark seat
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(x, y + rowH * 0.45, 4, rowH * 0.42);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBallTexture() {
  const { canvas, ctx } = makeCanvas(256, 128);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#0f172a';
  const spots = [
    [32, 32], [96, 32], [160, 32], [224, 32],
    [64, 88], [128, 88], [192, 88], [0, 88], [256, 88],
  ];
  spots.forEach(([x, y]) => {
    ctx.beginPath();
    ctx.arc(x, y, 15, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 64);
  ctx.lineTo(256, 64);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyDomeTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#040914');
  g.addColorStop(0.32, '#09152c');
  g.addColorStop(0.55, '#132a4e');
  g.addColorStop(0.7, '#1b3d69');
  g.addColorStop(1, '#070f1d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle stars high in zenith
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  for (let i = 0; i < 120; i++) {
    ctx.fillRect(Math.random() * 512, Math.random() * 190, 1.4, 1.4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createShadowDiscTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  g.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

export function createGlowTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 124);
  g.addColorStop(0, 'rgba(255, 250, 220, 0.95)');
  g.addColorStop(0.25, 'rgba(220, 240, 255, 0.45)');
  g.addColorStop(0.6, 'rgba(130, 190, 255, 0.1)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

function getShortName(fullName = '') {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return parts[0] || '';
  return parts[0].length >= 4 ? parts[0] : `${parts[0]} ${parts[1][0]}.`;
}

export function createNameplateTexture({
  number,
  name,
  accentColor = '#dc2626',
  accentTextColor = '#ffffff',
  showNumber = true,
  showName = true,
}) {
  const short = getShortName(name).toUpperCase();
  const textNum = showNumber ? String(number ?? '') : '';
  const textName = showName ? short : '';

  const H = 64;
  const padX = 14;
  const { canvas: tmp, ctx: tctx } = makeCanvas(16, 16);
  tctx.font = '800 32px "Segoe UI", system-ui, sans-serif';
  const numW = textNum ? Math.max(46, Math.ceil(tctx.measureText(textNum).width) + 22) : 0;
  tctx.font = '700 28px "Segoe UI", system-ui, sans-serif';
  const nameW = textName ? Math.ceil(tctx.measureText(textName).width) + padX * 2 : 0;
  const W = Math.max(54, numW + nameW);

  const { canvas, ctx } = makeCanvas(W, H);
  // Outer rounded dark broadcast pill
  const r = 10;
  ctx.beginPath();
  ctx.roundRect(2, 2, W - 4, H - 4, r);
  ctx.fillStyle = 'rgba(6, 10, 18, 0.92)';
  ctx.fill();
  ctx.save();
  ctx.clip();

  if (textNum) {
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, 0, numW, H);
    ctx.fillStyle = accentTextColor;
    ctx.font = '900 32px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(textNum, numW / 2, H / 2 + 2);
  }
  if (textName) {
    ctx.fillStyle = '#f1f5f9';
    ctx.font = '700 27px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(textName, numW + nameW / 2, H / 2 + 2);
  }
  ctx.restore();

  ctx.beginPath();
  ctx.roundRect(2, 2, W - 4, H - 4, r);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { texture: tex, aspect: W / H };
}

export function createButtonTopTexture({
  number,
  primaryColor = '#dc2626',
  secondaryColor = '#ffffff',
  numberColor = '#ffffff',
  showNumber = true,
}) {
  const S = 256;
  const { canvas, ctx } = makeCanvas(S, S);
  // Painted disc fill
  const g = ctx.createRadialGradient(S * 0.36, S * 0.32, 16, S * 0.5, S * 0.5, S * 0.52);
  g.addColorStop(0, '#ffffff44');
  g.addColorStop(0.35, primaryColor);
  g.addColorStop(1, primaryColor);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S / 2 - 4, 0, Math.PI * 2);
  ctx.fill();

  // Inner subtle ring
  ctx.strokeStyle = secondaryColor;
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S / 2 - 14, 0, Math.PI * 2);
  ctx.stroke();

  if (showNumber) {
    ctx.fillStyle = numberColor;
    ctx.font = '900 116px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(number ?? ''), S / 2, S / 2 + 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTextTagTexture(label = '', color = '#facc15') {
  const text = String(label).toUpperCase().slice(0, 28);
  const { canvas: tmp, ctx: tctx } = makeCanvas(16, 16);
  tctx.font = '900 42px "Segoe UI", system-ui, sans-serif';
  const tw = Math.max(120, Math.ceil(tctx.measureText(text).width) + 46);
  const th = 78;
  const { canvas, ctx } = makeCanvas(tw, th);
  ctx.beginPath();
  ctx.roundRect(3, 3, tw - 6, th - 6, 14);
  ctx.fillStyle = 'rgba(7, 11, 20, 0.9)';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = '900 42px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, tw / 2, th / 2 + 3);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { texture: tex, aspect: tw / th };
}

export function createJerseyTexture({
  number = '',
  primaryColor = '#dc2626',
  secondaryColor = '#ffffff',
  numberColor = '#ffffff',
  showNumber = true,
}) {
  const S = 256;
  const { canvas, ctx } = makeCanvas(S, S);
  ctx.fillStyle = primaryColor;
  ctx.fillRect(0, 0, S, S);

  // Subtle vertical jersey sheen stripes
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let x = 24; x < S; x += 48) {
    ctx.fillRect(x, 0, 20, S);
  }

  // Collar & hem accent trim
  ctx.fillStyle = secondaryColor;
  ctx.fillRect(0, 0, S, 20);
  ctx.fillRect(0, S - 18, S, 18);

  if (showNumber && number !== '') {
    ctx.fillStyle = numberColor;
    ctx.font = '900 124px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 10;
    ctx.strokeText(String(number), S / 2, S / 2 + 10);
    ctx.fillText(String(number), S / 2, S / 2 + 10);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
