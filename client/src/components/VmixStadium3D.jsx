import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import Hls from 'hls.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { getPlayerSpriteSheetSrc } from '../lib/sprites.js';
import { STAGE_WIDTH, STAGE_HEIGHT, PITCH_RECT } from '../lib/pitchCoords.js';
import { traceSmoothPath, getCurvedArrowControlPoint } from '../lib/smooth.js';
import {
  createPitchTexture,
  createNetTexture,
  createAdBoardTexture,
  createJumbotronTexture,
  createCrowdTexture,
  createBallTexture,
  createSkyDomeTexture,
  createShadowDiscTexture,
  createGlowTexture,
  createNameplateTexture,
  createButtonTopTexture,
  createTextTagTexture,
  createJerseyTexture,
} from '../lib/stadiumTextures.js';

// World dimensions (meters-like scale matching FIFA 105x68)
const PITCH_W = 105;
const PITCH_H = 68;
const STAGE_TEX_W = 2048;
const STAGE_TEX_H = 1152;

// Exact mapping from normalized stage coords (0..1) -> Three.js world (X, Z)
function stageToWorld(nx, ny) {
  const sx = nx * STAGE_WIDTH;
  const sy = ny * STAGE_HEIGHT;
  const px = (sx - PITCH_RECT.x) / PITCH_RECT.w;
  const py = (sy - PITCH_RECT.y) / PITCH_RECT.h;
  return {
    x: (px - 0.5) * PITCH_W,
    z: (py - 0.5) * PITCH_H,
  };
}

// Dimensions of the full STAGE plane projected onto the ground (for exact Telestrator alignment!)
const STAGE_WORLD_W = (STAGE_WIDTH / PITCH_RECT.w) * PITCH_W;
const STAGE_WORLD_H = (STAGE_HEIGHT / PITCH_RECT.h) * PITCH_H;

const CAMERA_PRESETS = {
  broadcast: { pos: [0, 44, 80], look: [0, 1.5, -5], fov: 40 },
  tactical: { pos: [0, 86, 36], look: [0, 0, 1], fov: 42 },
  behindA: { pos: [-61, 19, 0], look: [16, 0, 0], fov: 54 },
  behindB: { pos: [61, 19, 0], look: [-16, 0, 0], fov: 54 },
  corner: { pos: [-66, 36, 66], look: [0, 1, -2], fov: 43 },
};

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function drawArrowhead(ctx, tipX, tipY, angle, size, color) {
  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-size * 1.15, -size * 0.62);
  ctx.lineTo(-size * 0.82, 0);
  ctx.lineTo(-size * 1.15, size * 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function renderStrokeOnCanvas(ctx, stroke) {
  if (!stroke) return;
  const color = stroke.color || '#facc15';
  const scaleX = STAGE_TEX_W / STAGE_WIDTH;
  const baseWidth = (stroke.width || 6) * 1.25 * scaleX;
  const toX = (nx) => nx * STAGE_TEX_W;
  const toY = (ny) => ny * STAGE_TEX_H;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = baseWidth;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
  ctx.shadowBlur = 12;

  if (stroke.type === 'pen') {
    const pts = (stroke.points || []).map((p) => ({ x: toX(p.x), y: toY(p.y) }));
    traceSmoothPath(ctx, pts);
  } else if (stroke.type === 'arrow' && stroke.start && stroke.end) {
    const sx = toX(stroke.start.x);
    const sy = toY(stroke.start.y);
    const ex = toX(stroke.end.x);
    const ey = toY(stroke.end.y);
    const angle = Math.atan2(ey - sy, ex - sx);
    const headSize = Math.max(22, baseWidth * 3.4);
    if (Math.hypot(ex - sx, ey - sy) > 10) {
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex - Math.cos(angle) * headSize * 0.65, ey - Math.sin(angle) * headSize * 0.65);
      ctx.stroke();
      drawArrowhead(ctx, ex, ey, angle, headSize, color);
    }
  } else if (stroke.type === 'curvedArrow' && stroke.start && stroke.end) {
    const start = { x: toX(stroke.start.x), y: toY(stroke.start.y) };
    const end = { x: toX(stroke.end.x), y: toY(stroke.end.y) };
    if (Math.hypot(end.x - start.x, end.y - start.y) > 12) {
      const cp = getCurvedArrowControlPoint(start, end, stroke.bend ?? 0.26);
      const endAngle = Math.atan2(end.y - cp.y, end.x - cp.x);
      const headSize = Math.max(22, baseWidth * 3.4);
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.quadraticCurveTo(
        cp.x,
        cp.y,
        end.x - Math.cos(endAngle) * headSize * 0.65,
        end.y - Math.sin(endAngle) * headSize * 0.65
      );
      ctx.stroke();
      drawArrowhead(ctx, end.x, end.y, endAngle, headSize, color);
    }
  } else if (stroke.type === 'dashed' && stroke.start && stroke.end) {
    const sx = toX(stroke.start.x);
    const sy = toY(stroke.start.y);
    const ex = toX(stroke.end.x);
    const ey = toY(stroke.end.y);
    const angle = Math.atan2(ey - sy, ex - sx);
    if (Math.hypot(ex - sx, ey - sy) > 10) {
      ctx.setLineDash([20, 15]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.setLineDash([]);
      drawArrowhead(ctx, ex, ey, angle, Math.max(18, baseWidth * 2.8), color);
    }
  } else if (stroke.type === 'circle' && stroke.start && stroke.end) {
    const cx = toX(stroke.start.x);
    const cy = toY(stroke.start.y);
    const rx = Math.max(24, Math.abs(toX(stroke.end.x) - cx));
    const ry = Math.max(24, Math.abs(toY(stroke.end.y) - cy));
    const r = Math.hypot(toX(stroke.end.x) - cx, toY(stroke.end.y) - cy);
    const useEllipse = Math.abs(rx - ry) > 18 && !stroke.perfectCircle;
    const radX = useEllipse ? rx : Math.max(28, r);
    const radY = useEllipse ? ry : Math.max(28, r);
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.ellipse(cx, cy, radX, radY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.ellipse(cx, cy, radX, radY, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (stroke.type === 'polygon' && Array.isArray(stroke.points) && stroke.points.length > 0) {
    const pts = stroke.points.map((p) => ({ x: toX(p.x), y: toY(p.y) }));
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.28;
    ctx.fill();
    ctx.restore();
    ctx.lineWidth = Math.max(3, baseWidth * 0.72);
    ctx.stroke();
  }
  ctx.restore();
}

function buildGoalMesh(side, netTex) {
  const group = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0.35 });
  const netMat = new THREE.MeshBasicMaterial({
    map: netTex,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    opacity: 0.85,
  });

  const goalW = 7.32;
  const goalH = 2.6; // slightly raised for bold broadcast readability
  const depth = 2.5;
  const r = 0.14;
  const dir = side === 'left' ? -1 : 1;

  // Front posts
  const postGeo = new THREE.CylinderGeometry(r, r, goalH, 12);
  const p1 = new THREE.Mesh(postGeo, postMat);
  p1.position.set(0, goalH / 2, -goalW / 2);
  p1.castShadow = true;
  const p2 = p1.clone();
  p2.position.z = goalW / 2;

  // Crossbar
  const barGeo = new THREE.CylinderGeometry(r, r, goalW + r * 2, 12);
  const bar = new THREE.Mesh(barGeo, postMat);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(0, goalH, 0);
  bar.castShadow = true;

  // Rear frame supports
  const supportGeo = new THREE.CylinderGeometry(0.08, 0.08, goalH, 8);
  const s1 = new THREE.Mesh(supportGeo, postMat);
  s1.position.set(dir * depth, goalH / 2, -goalW / 2);
  const s2 = s1.clone();
  s2.position.z = goalW / 2;

  const sideBarGeo = new THREE.CylinderGeometry(0.08, 0.08, depth, 8);
  const sbTopL = new THREE.Mesh(sideBarGeo, postMat);
  sbTopL.rotation.z = Math.PI / 2;
  sbTopL.position.set((dir * depth) / 2, goalH, -goalW / 2);
  const sbTopR = sbTopL.clone();
  sbTopR.position.z = goalW / 2;
  const sbBotL = sbTopL.clone();
  sbBotL.position.y = 0.08;
  const sbBotR = sbBotL.clone();
  sbBotR.position.z = goalW / 2;

  const rearBar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, goalW, 8), postMat);
  rearBar.rotation.x = Math.PI / 2;
  rearBar.position.set(dir * depth, goalH, 0);
  const rearBot = rearBar.clone();
  rearBot.position.y = 0.08;

  // Nets (back, top, left, right)
  const backNet = new THREE.Mesh(new THREE.PlaneGeometry(goalW, goalH), netMat);
  backNet.rotation.y = Math.PI / 2;
  backNet.position.set(dir * depth, goalH / 2, 0);

  const topNet = new THREE.Mesh(new THREE.PlaneGeometry(depth, goalW), netMat);
  topNet.rotation.x = -Math.PI / 2;
  topNet.position.set((dir * depth) / 2, goalH, 0);

  const sideNetL = new THREE.Mesh(new THREE.PlaneGeometry(depth, goalH), netMat);
  sideNetL.position.set((dir * depth) / 2, goalH / 2, -goalW / 2);
  const sideNetR = sideNetL.clone();
  sideNetR.position.z = goalW / 2;

  group.add(p1, p2, bar, s1, s2, sbTopL, sbTopR, sbBotL, sbBotR, rearBar, rearBot, backNet, topNet, sideNetL, sideNetR);
  group.position.x = side === 'left' ? -PITCH_W / 2 : PITCH_W / 2;
  return group;
}

function buildStadiumEnvironment(scene, texBundle) {
  const { netTex, adTex, jumboTex, crowdTex, skyTex, glowTex } = texBundle;

  // 1. Night Broadcast Sky Dome
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(280, 32, 20),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
  );
  scene.add(sky);

  // 2. Surrounding Stadium Concrete Apron Base
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 190),
    new THREE.MeshStandardMaterial({ color: 0x0b1623, roughness: 0.92, metalness: 0.1 })
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.18;
  apron.receiveShadow = true;
  scene.add(apron);

  // Subtle dark track framing the turf
  const track = new THREE.Mesh(
    new THREE.BoxGeometry(126, 0.2, 86),
    new THREE.MeshStandardMaterial({ color: 0x102820, roughness: 0.85, metalness: 0.08 })
  );
  track.position.y = -0.11;
  track.receiveShadow = true;
  scene.add(track);

  // 3. LED Perimeter Advertising Boards around the pitch
  const boardH = 1.65;
  const boardMat = new THREE.MeshStandardMaterial({
    map: adTex,
    emissive: 0x103025,
    emissiveMap: adTex,
    emissiveIntensity: 0.85,
    roughness: 0.35,
  });
  const backMat = new THREE.MeshStandardMaterial({ color: 0x0a0f18, roughness: 0.7 });
  const boardMats = [backMat, backMat, backMat, backMat, boardMat, boardMat];

  const longBoardGeo = new THREE.BoxGeometry(PITCH_W + 9, boardH, 0.5);
  const bNorth = new THREE.Mesh(longBoardGeo, boardMats);
  bNorth.position.set(0, boardH / 2, -(PITCH_H / 2 + 5.2));
  const bSouth = bNorth.clone();
  bSouth.position.z = PITCH_H / 2 + 5.2;

  const shortBoardGeo = new THREE.BoxGeometry(0.5, boardH, PITCH_H + 10.4);
  const bWest = new THREE.Mesh(shortBoardGeo, boardMats);
  bWest.position.set(-(PITCH_W / 2 + 4.8), boardH / 2, 0);
  const bEast = bWest.clone();
  bEast.position.x = PITCH_W / 2 + 4.8;
  scene.add(bNorth, bSouth, bWest, bEast);

  // 4. Goals + nets
  scene.add(buildGoalMesh('left', netTex));
  scene.add(buildGoalMesh('right', netTex));

  // 5. Four Corner Flags (saved so we can sway them gently)
  const flags = [];
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xef4444, side: THREE.DoubleSide, roughness: 0.6 });
  [
    [-PITCH_W / 2, -PITCH_H / 2],
    [PITCH_W / 2, -PITCH_H / 2],
    [-PITCH_W / 2, PITCH_H / 2],
    [PITCH_W / 2, PITCH_H / 2],
  ].forEach(([fx, fz]) => {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.9, 6), poleMat);
    pole.position.y = 0.95;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.55), flagMat);
    cloth.position.set(0.42, 1.62, 0);
    g.add(pole, cloth);
    g.position.set(fx, 0, fz);
    scene.add(g);
    flags.push(cloth);
  });

  // 6. Team Dugouts / Bancos de Reservas along far touchline (-Z)
  const benchGlassMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    transparent: true,
    opacity: 0.68,
    roughness: 0.15,
    metalness: 0.6,
  });
  [-16, 16].forEach((bx, idx) => {
    const dg = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.BoxGeometry(14, 2.3, 2.8), benchGlassMat);
    shell.position.y = 1.15;
    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(13.2, 0.55, 0.9),
      new THREE.MeshStandardMaterial({ color: idx === 0 ? 0xdc2626 : 0x0284c7, roughness: 0.45 })
    );
    seat.position.set(0, 0.55, -0.5);
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(14.4, 0.25, 3.2),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 })
    );
    roof.position.y = 2.35;
    dg.add(shell, seat, roof);
    dg.position.set(bx, 0, -(PITCH_H / 2 + 7.2));
    scene.add(dg);
  });

  // 7. 360° Multi-Tier Stadium Stands (Lower + Upper + Glowing Ribbon + Canopy Roof)
  const standMat = new THREE.MeshStandardMaterial({
    map: crowdTex,
    roughness: 0.92,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.15 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.7, side: THREE.DoubleSide });
  const ribbonMat = new THREE.MeshBasicMaterial({ color: 0x0ea5e9 });

  const makeStandSide = (length, distFromCenter, rotY) => {
    const group = new THREE.Group();

    // Lower sloped bowl tier
    const lowerSlope = new THREE.Mesh(new THREE.PlaneGeometry(length, 18), standMat);
    lowerSlope.rotation.x = -Math.PI / 2 + 0.55;
    lowerSlope.position.set(0, 5.1, -9.2);
    group.add(lowerSlope);

    // Mid LED ribbon fascia
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(length, 0.9, 0.8), ribbonMat);
    fascia.position.set(0, 9.8, -17.2);
    group.add(fascia);

    // Upper sloped bowl tier
    const upperSlope = new THREE.Mesh(new THREE.PlaneGeometry(length + 8, 17), standMat);
    upperSlope.rotation.x = -Math.PI / 2 + 0.68;
    upperSlope.position.set(0, 15.8, -24.5);
    group.add(upperSlope);

    // Outer stadium structural back wall
    const wall = new THREE.Mesh(new THREE.BoxGeometry(length + 10, 23, 2.2), concreteMat);
    wall.position.set(0, 11.5, -31.8);
    group.add(wall);

    // Overhanging broadcast roof canopy
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(length + 14, 24), roofMat);
    roof.rotation.x = Math.PI / 2 + 0.08;
    roof.position.set(0, 23.2, -21);
    group.add(roof);

    // Warm LED roof strip facing the pitch
    const ledStrip = new THREE.Mesh(
      new THREE.BoxGeometry(length + 6, 0.45, 0.55),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0 })
    );
    ledStrip.position.set(0, 22.1, -9.4);
    group.add(ledStrip);

    // Position the side facing inward
    group.rotation.y = rotY;
    group.position.set(
      Math.sin(rotY) * -distFromCenter,
      0,
      Math.cos(rotY) * -distFromCenter
    );
    return group;
  };

  // Far side (-Z), Left (-X), Right (+X), and a lower near side (+Z) so cameras never clip the stands!
  scene.add(makeStandSide(132, PITCH_H / 2 + 9.2, 0));
  scene.add(makeStandSide(98, PITCH_W / 2 + 9.2, Math.PI / 2));
  scene.add(makeStandSide(98, PITCH_W / 2 + 9.2, -Math.PI / 2));

  // Corner filler stands + glowing Stadium Jumbotron screens (left & right independent materials!)
  const cornerMat = new THREE.MeshStandardMaterial({ color: 0x0f1a30, roughness: 0.9 });
  const jumboLeftMat = new THREE.MeshBasicMaterial({ map: jumboTex });
  const jumboRightMat = new THREE.MeshBasicMaterial({ map: jumboTex });
  const jumboFrameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.7 });
  [
    [-64, -46, Math.PI / 4, jumboLeftMat],
    [64, -46, -Math.PI / 4, jumboRightMat],
  ].forEach(([cx, cz, ry, mat]) => {
    const cg = new THREE.Group();
    // Angled corner bowl wall & lower tier seating
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(38, 24, 2.5), cornerMat);
    backWall.position.set(0, 12, -10);
    const lowerCorner = new THREE.Mesh(new THREE.PlaneGeometry(34, 14), standMat);
    lowerCorner.rotation.x = -Math.PI / 2 + 0.58;
    lowerCorner.position.set(0, 4.2, -3.5);
    // Mid ribbon bar
    const cRibbon = new THREE.Mesh(new THREE.BoxGeometry(36, 0.9, 0.8), ribbonMat);
    cRibbon.position.set(0, 8.8, -8.5);
    // Big glowing Jumbotron / Telão screen in the upper corner
    const jFrame = new THREE.Mesh(new THREE.BoxGeometry(22, 11.2, 1.1), jumboFrameMat);
    jFrame.position.set(0, 16.5, -8.2);
    const jScreen = new THREE.Mesh(new THREE.PlaneGeometry(20.6, 10), mat);
    jScreen.position.set(0, 16.5, -7.6);
    // Roof corner lid
    const cRoof = new THREE.Mesh(new THREE.PlaneGeometry(38, 18), roofMat);
    cRoof.rotation.x = Math.PI / 2 + 0.08;
    cRoof.position.set(0, 23.6, -4);

    cg.add(backWall, lowerCorner, cRibbon, jFrame, jScreen, cRoof);
    cg.position.set(cx, 0, cz);
    cg.rotation.y = ry;
    scene.add(cg);
  });

  // Low front-side perimeter stands only behind camera (kept low for unobstructed Broadcast TV angle)
  const nearLowWall = new THREE.Mesh(new THREE.BoxGeometry(132, 3.2, 1.8), concreteMat);
  nearLowWall.position.set(0, 1.6, PITCH_H / 2 + 10.2);
  scene.add(nearLowWall);

  // 8. Four Dramatic Stadium Floodlight Towers
  const towerSteel = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.75 });
  const lampPanelMat = new THREE.MeshBasicMaterial({ color: 0xfffce8 });
  [
    [-77, -56],
    [77, -56],
    [-68, 46],
    [68, 46],
  ].forEach(([tx, tz]) => {
    const tg = new THREE.Group();
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.35, 38, 8), towerSteel);
    mast.position.y = 19;
    const head = new THREE.Mesh(new THREE.BoxGeometry(11, 4.4, 1.6), towerSteel);
    head.position.set(0, 39, 0);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.6), lampPanelMat);
    panel.position.set(0, 39, 0.9);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    glow.position.set(0, 39, 1.5);
    glow.scale.set(28, 20, 1);

    tg.add(mast, head, panel, glow);
    tg.position.set(tx, 0, tz);
    tg.lookAt(0, 6, 0);
    scene.add(tg);
  });

  return { flags, jumboLeftMat, jumboRightMat, adBoardMat: boardMat };
}

function createEquipmentMesh(obj, shadowTex) {
  const group = new THREE.Group();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3, 3),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.65 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.05;

  switch (obj.type) {
    case 'cone': {
      shadow.scale.set(0.95, 0.95, 1);
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 0.2, 1.7),
        new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.5 })
      );
      base.position.y = 0.1;
      const body = new THREE.Mesh(
        new THREE.ConeGeometry(0.75, 1.9, 14),
        new THREE.MeshStandardMaterial({ color: obj.color || 0xf97316, roughness: 0.4 })
      );
      body.position.y = 1.05;
      body.castShadow = true;
      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.55, 0.35, 14),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
      );
      stripe.position.y = 1.0;
      group.add(shadow, base, body, stripe);
      break;
    }
    case 'disc': {
      shadow.scale.set(0.85, 0.85, 1);
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 1.05, 0.35, 16),
        new THREE.MeshStandardMaterial({ color: obj.color || 0xfacc15, roughness: 0.4 })
      );
      disc.position.y = 0.18;
      disc.castShadow = true;
      group.add(shadow, disc);
      break;
    }
    case 'miniGoal': {
      const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
      const barTop = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.2, 0.2), m);
      barTop.position.set(0, 1.9, 0);
      const postL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.9, 0.2), m);
      postL.position.set(-2.7, 0.95, 0);
      const postR = postL.clone();
      postR.position.x = 2.7;
      const meshBack = new THREE.Mesh(
        new THREE.BoxGeometry(5.5, 1.85, 1.4),
        new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.45 })
      );
      meshBack.position.set(0, 0.92, -0.7);
      group.add(barTop, postL, postR, meshBack);
      break;
    }
    case 'dummy': {
      shadow.scale.set(1.1, 1.1, 1);
      const mat = new THREE.MeshStandardMaterial({ color: obj.color || 0xeab308, roughness: 0.45 });
      const torso = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.7, 0.4), mat);
      torso.position.y = 1.6;
      torso.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.52, 12, 10), mat);
      head.position.y = 3.45;
      group.add(shadow, torso, head);
      break;
    }
    case 'ladder': {
      const railMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
      const rungMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.08, 0.14), railMat);
      r1.position.set(0, 0.08, -0.9);
      const r2 = r1.clone();
      r2.position.z = 0.9;
      group.add(r1, r2);
      for (let i = -3; i <= 3; i++) {
        const rung = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 1.8), rungMat);
        rung.position.set(i * 1.1, 0.1, 0);
        group.add(rung);
      }
      break;
    }
    case 'hoop': {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.5, 0.12, 8, 24),
        new THREE.MeshStandardMaterial({ color: obj.color || 0x22d3ee, roughness: 0.35 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.12;
      group.add(ring);
      break;
    }
    case 'flag': {
      const p = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 3.6, 8),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
      );
      p.position.y = 1.8;
      const fl = new THREE.Mesh(
        new THREE.PlaneGeometry(1.4, 0.9),
        new THREE.MeshStandardMaterial({ color: obj.color || 0xef4444, side: THREE.DoubleSide })
      );
      fl.position.set(0.7, 3.1, 0);
      group.add(shadow, p, fl);
      break;
    }
    case 'ball': {
      const b = new THREE.Mesh(
        new THREE.SphereGeometry(0.68, 16, 12),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })
      );
      b.position.y = 0.68;
      b.castShadow = true;
      shadow.scale.set(0.7, 0.7, 1);
      group.add(shadow, b);
      break;
    }
    case 'referee': {
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(1.15, 1.25, 0.65, 20),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.3 })
      );
      body.position.y = 0.34;
      body.castShadow = true;
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(1.2, 0.1, 8, 24),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 })
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.65;
      const { texture, aspect } = createTextTagTexture('ARB', '#facc15');
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
      tag.position.set(0, 2.2, 0);
      tag.scale.set(1.2 * aspect, 1.2, 1);
      group.add(shadow, body, rim, tag);
      break;
    }
    case 'text': {
      const { texture, aspect } = createTextTagTexture(obj.label || '', obj.color || '#facc15');
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
      sp.position.set(0, 3.2, 0);
      sp.scale.set(2.3 * aspect, 2.3, 1);
      sp.renderOrder = 30;
      group.add(sp);
      break;
    }
    default:
      break;
  }
  return group;
}

function buildPlayerFigurine3D({ player, team, showNumber, isGK }) {
  const root = new THREE.Group();
  const primary = isGK ? '#f97316' : team.primaryColor || '#dc2626';
  const secondary = isGK ? '#111827' : team.secondaryColor || '#ffffff';
  const numberColor = isGK ? '#ffffff' : team.numberColor || '#ffffff';

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe8b996, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1f1612, roughness: 0.85 });
  const shortMat = new THREE.MeshStandardMaterial({ color: secondary, roughness: 0.65 });
  const sockMat = new THREE.MeshStandardMaterial({ color: primary, roughness: 0.7 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.35 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: primary, roughness: 0.55 });
  const handMat = new THREE.MeshStandardMaterial({ color: isGK ? 0xf8fafc : 0xe8b996, roughness: 0.5 });

  const jerseyTex = createJerseyTexture({
    number: player.number,
    primaryColor: primary,
    secondaryColor: secondary,
    numberColor,
    showNumber,
  });
  const torsoFrontMat = new THREE.MeshStandardMaterial({ map: jerseyTex, roughness: 0.55 });
  torsoFrontMat.userData.ownedMap = true;
  const torsoSideMat = new THREE.MeshStandardMaterial({ color: primary, roughness: 0.55 });

  // Torso (jersey with team colors + number on chest & back)
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 1.85, 0.78),
    [torsoSideMat, torsoSideMat, torsoSideMat, torsoSideMat, torsoFrontMat, torsoFrontMat]
  );
  torso.position.y = 3.05;
  torso.castShadow = true;

  // Shorts
  const shorts = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.85, 0.74), shortMat);
  shorts.position.y = 1.85;
  shorts.castShadow = true;

  // Head + Hair cap
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 14), skinMat);
  head.position.y = 4.6;
  head.castShadow = true;
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.59, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hair.position.set(0, 4.66, -0.04);

  // Pivoted Legs (for running swing!)
  const makeLeg = (xOffset) => {
    const leg = new THREE.Group();
    leg.position.set(xOffset, 1.55, 0);
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 1.28, 10), sockMat);
    calf.position.y = -0.68;
    calf.castShadow = true;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.72), bootMat);
    boot.position.set(0, -1.38, 0.14);
    boot.castShadow = true;
    leg.add(calf, boot);
    return leg;
  };
  const legL = makeLeg(-0.36);
  const legR = makeLeg(0.36);

  // Pivoted Arms (for running swing!)
  const makeArm = (xOffset) => {
    const arm = new THREE.Group();
    arm.position.set(xOffset, 3.8, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.65, 10), sleeveMat);
    sleeve.position.y = -0.25;
    sleeve.castShadow = true;
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.82, 10), skinMat);
    forearm.position.y = -0.9;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(isGK ? 0.22 : 0.16, 10, 8), handMat);
    hand.position.y = -1.32;
    arm.add(sleeve, forearm, hand);
    return arm;
  };
  const armL = makeArm(-0.96);
  const armR = makeArm(0.96);

  root.add(torso, shorts, head, hair, legL, legR, armL, armR);
  return { root, legL, legR, armL, armR };
}

export default function VmixStadium3D({
  gameState,
  liveStroke = null,
  drawingsFading = false,
  tweenSignal = null,
  substituteHighlightId = null,
  enableOrbitControls = false,
  onCameraPoseChange,
  remoteCameraSeq = 0,
}) {
  const containerRef = useRef(null);
  const stateRef = useRef(gameState);
  const liveStrokeRef = useRef(liveStroke);
  const fadingRef = useRef(drawingsFading);
  const highlightRef = useRef(substituteHighlightId);
  const tweenSignalRef = useRef(tweenSignal);
  const onPoseRef = useRef(onCameraPoseChange);
  const remoteSeqRef = useRef(remoteCameraSeq);

  stateRef.current = gameState;
  liveStrokeRef.current = liveStroke;
  fadingRef.current = drawingsFading;
  highlightRef.current = substituteHighlightId;
  tweenSignalRef.current = tweenSignal;
  onPoseRef.current = onCameraPoseChange;
  remoteSeqRef.current = remoteCameraSeq;

  // Imperative bridge refs to trigger redraws cleanly from React prop updates
  const drawingDirtyRef = useRef(true);
  const lastDrawKeyRef = useRef('');

  useEffect(() => {
    drawingDirtyRef.current = true;
  }, [gameState?.drawings, liveStroke, drawingsFading]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Scene & Fog
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060e1e);
    scene.fog = new THREE.FogExp2(0x081326, 0.0038);

    // Camera
    const camera = new THREE.PerspectiveCamera(
      40,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.5,
      500
    );
    const initCam = CAMERA_PRESETS.broadcast;
    camera.position.set(...initCam.pos);
    camera.lookAt(...initCam.look);

    // Renderer (GPU accelerated WebGL — crisp in vMix CEF)
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.appendChild(renderer.domElement);

    // Stadium Broadcast Lighting
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e3a28, 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.85);
    keyLight.position.set(42, 72, 48);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 220;
    const sc = 76;
    keyLight.shadow.camera.left = -sc;
    keyLight.shadow.camera.right = sc;
    keyLight.shadow.camera.top = sc;
    keyLight.shadow.camera.bottom = -sc;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.72);
    fillLight.position.set(-55, 48, -38);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xfef08a, 0.4);
    rimLight.position.set(0, 38, -70);
    scene.add(rimLight);

    // Procedural textures
    const pitchMeta = createPitchTexture();
    const netTex = createNetTexture();
    const adTex = createAdBoardTexture();
    const jumboTex = createJumbotronTexture();
    const crowdTex = createCrowdTexture();
    const skyTex = createSkyDomeTexture();
    const shadowTex = createShadowDiscTexture();
    const glowTex = createGlowTexture();
    const ballTex = createBallTexture();

    // Exact pitch plane sized so FIFA white lines match PITCH_W x PITCH_H
    const pitchFullW = (pitchMeta.width / pitchMeta.pw) * PITCH_W;
    const pitchFullH = (pitchMeta.height / pitchMeta.ph) * PITCH_H;
    const pitchMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(pitchFullW, pitchFullH),
      new THREE.MeshStandardMaterial({
        map: pitchMeta.texture,
        roughness: 0.78,
        metalness: 0.04,
      })
    );
    pitchMesh.rotation.x = -Math.PI / 2;
    pitchMesh.position.y = 0;
    pitchMesh.receiveShadow = true;
    scene.add(pitchMesh);

    // Surrounding 3D Stadium bowl, stands, LED boards, floodlights, dugouts, goals & corner flags
    const { flags, jumboLeftMat, jumboRightMat, adBoardMat } = buildStadiumEnvironment(scene, {
      netTex,
      adTex,
      jumboTex,
      crowdTex,
      skyTex,
      glowTex,
    });

    // Dynamic Arena Media Controllers (Image / Video MP4 / Live HLS .m3u8 / Capture Card)
    const mediaSlots = {};
    let disposed = false;

    function cleanupSlot(slotName) {
      const slot = mediaSlots[slotName];
      if (!slot) return;
      if (slot.hls) {
        try { slot.hls.destroy(); } catch { /* ignore */ }
      }
      if (slot.stream) {
        slot.stream.getTracks().forEach((t) => t.stop());
      }
      if (slot.video) {
        slot.video.pause();
        slot.video.srcObject = null;
        slot.video.removeAttribute('src');
        slot.video.load();
      }
      if (slot.ownedTex) {
        slot.ownedTex.dispose();
      }
      delete mediaSlots[slotName];
    }

    function applyTextureToSurface(surface, tex, isAdBoard = false, repeat = 3) {
      if (isAdBoard) {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.repeat.set(Math.max(1, Math.min(6, Number(repeat) || 3)), 1);
        adBoardMat.map = tex;
        adBoardMat.emissiveMap = tex;
        adBoardMat.emissive = new THREE.Color(0xd8d8d8);
        adBoardMat.emissiveIntensity = 0.65;
        adBoardMat.needsUpdate = true;
      } else {
        surface.map = tex;
        surface.needsUpdate = true;
      }
    }

    function updateMediaSlot(slotName, surface, cfg, fallbackFactory, isAdBoard = false) {
      const mode = cfg?.mode || 'default';
      const url = (cfg?.url || '').trim();
      const deviceId = cfg?.deviceId || '';
      const repeat = isAdBoard ? Number(cfg?.repeat) || 3 : 1;
      const sig = JSON.stringify({
        mode,
        url,
        deviceId,
        badge: cfg?.badge,
        title: cfg?.title,
        subtitle: cfg?.subtitle,
        text: cfg?.text,
        bgColor: cfg?.bgColor,
        accentColor: cfg?.accentColor,
        textColor: cfg?.textColor,
        repeat,
      });

      const current = mediaSlots[slotName];
      if (current && current.sig === sig) {
        return;
      }
      cleanupSlot(slotName);

      const entry = { sig, ownedTex: null, video: null, hls: null, stream: null, repeat };
      mediaSlots[slotName] = entry;

      if (mode === 'image' && url) {
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin('anonymous');
        loader.load(
          url,
          (tex) => {
            if (disposed || mediaSlots[slotName] !== entry) {
              tex.dispose();
              return;
            }
            tex.colorSpace = THREE.SRGBColorSpace;
            entry.ownedTex = tex;
            applyTextureToSurface(surface, tex, isAdBoard, repeat);
          },
          undefined,
          () => {
            const fb = fallbackFactory();
            entry.ownedTex = fb;
            applyTextureToSurface(surface, fb, isAdBoard, repeat);
          }
        );
        return;
      }

      if ((mode === 'video' || mode === 'hls') && url) {
        const video = document.createElement('video');
        video.crossOrigin = 'anonymous';
        video.muted = true;
        video.loop = true;
        video.autoplay = true;
        video.playsInline = true;
        entry.video = video;

        if (mode === 'hls' && Hls.isSupported()) {
          const hls = new Hls({ enableWorker: true, lowLatencyMode: true });
          hls.loadSource(url);
          hls.attachMedia(video);
          hls.on(Hls.Events.MANIFEST_PARSED, () => video.play().catch(() => {}));
          entry.hls = hls;
        } else {
          video.src = url;
          video.play().catch(() => {});
        }

        const vTex = new THREE.VideoTexture(video);
        vTex.colorSpace = THREE.SRGBColorSpace;
        vTex.minFilter = THREE.LinearFilter;
        vTex.magFilter = THREE.LinearFilter;
        entry.ownedTex = vTex;
        applyTextureToSurface(surface, vTex, isAdBoard, repeat);
        return;
      }

      if (mode === 'camera' && navigator.mediaDevices?.getUserMedia) {
        const constraints = {
          video: deviceId ? { deviceId: { exact: deviceId } } : true,
          audio: false,
        };
        navigator.mediaDevices
          .getUserMedia(constraints)
          .then((stream) => {
            if (disposed || mediaSlots[slotName] !== entry) {
              stream.getTracks().forEach((t) => t.stop());
              return;
            }
            const video = document.createElement('video');
            video.muted = true;
            video.autoplay = true;
            video.playsInline = true;
            video.srcObject = stream;
            video.play().catch(() => {});
            entry.stream = stream;
            entry.video = video;

            const vTex = new THREE.VideoTexture(video);
            vTex.colorSpace = THREE.SRGBColorSpace;
            vTex.minFilter = THREE.LinearFilter;
            vTex.magFilter = THREE.LinearFilter;
            entry.ownedTex = vTex;
            applyTextureToSurface(surface, vTex, isAdBoard, repeat);
          })
          .catch(() => {
            const fb = fallbackFactory();
            entry.ownedTex = fb;
            applyTextureToSurface(surface, fb, isAdBoard, repeat);
          });
        return;
      }

      // Default procedural broadcast text texture with custom colors/text
      const tex = fallbackFactory();
      entry.ownedTex = tex;
      applyTextureToSurface(surface, tex, isAdBoard, repeat);
    }

    // Ground Telestrator Drawing Overlay Canvas (aligned 1:1 with STAGE coords!)
    const drawCanvas = document.createElement('canvas');
    drawCanvas.width = STAGE_TEX_W;
    drawCanvas.height = STAGE_TEX_H;
    const drawCtx = drawCanvas.getContext('2d');
    const drawTex = new THREE.CanvasTexture(drawCanvas);
    drawTex.colorSpace = THREE.SRGBColorSpace;
    drawTex.anisotropy = 4;
    const drawMat = new THREE.MeshBasicMaterial({
      map: drawTex,
      transparent: true,
      depthWrite: false,
      opacity: 1,
    });
    const drawPlane = new THREE.Mesh(new THREE.PlaneGeometry(STAGE_WORLD_W, STAGE_WORLD_H), drawMat);
    drawPlane.rotation.x = -Math.PI / 2;
    drawPlane.position.y = 0.14;
    drawPlane.renderOrder = 2;
    scene.add(drawPlane);

    // 3D Soccer Ball
    const ballGroup = new THREE.Group();
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 24, 18),
      new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.3, metalness: 0.05 })
    );
    ballMesh.position.y = 0.95;
    ballMesh.castShadow = true;
    const ballShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 2.8),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.8 })
    );
    ballShadow.rotation.x = -Math.PI / 2;
    ballShadow.position.y = 0.06;
    ballGroup.add(ballMesh, ballShadow);
    scene.add(ballGroup);

    // Texture loader cache for 4-dir pixel-art sprite sheets
    const spriteSheetCache = new Map();
    const texLoader = new THREE.TextureLoader();
    function getSpriteSheetTexture(src) {
      if (spriteSheetCache.has(src)) return spriteSheetCache.get(src);
      const tex = texLoader.load(src);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.repeat.set(1 / 4, 1 / 5);
      tex.offset.set(0, 0); // row 4 (PARADO) = Three.js v=0 (bottom row!)
      spriteSheetCache.set(src, tex);
      return tex;
    }

    // Dynamic entity pools
    const playerNodes = new Map(); // key "A:id" -> { group, shadow, ring, nameplate, sprite, puck, ...meta }
    const objectNodes = new Map(); // obj.id -> { group, sig }
    const displayPos = new Map();
    const targetPos = new Map();
    let activeTween = null;
    let lastTweenId = 0;

    // Camera damping target + optional OrbitControls (for interactive 3D Real preview on /control)
    const camPosCur = new THREE.Vector3(...initCam.pos);
    const camLookCur = new THREE.Vector3(...initCam.look);
    let camFovCur = initCam.fov;
    let lastPresetKey = '';
    let lastRemoteSeq = remoteSeqRef.current;
    let userOrbiting = false;
    let lastPoseEmit = 0;

    let controls = null;
    if (enableOrbitControls) {
      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.maxPolarAngle = Math.PI * 0.47;
      controls.minPolarAngle = 0.12;
      controls.minDistance = 24;
      controls.maxDistance = 155;
      controls.target.set(...initCam.look);
      controls.update();

      controls.addEventListener('start', () => {
        userOrbiting = true;
      });
      controls.addEventListener('change', () => {
        if (!userOrbiting) return;
        const nowTs = performance.now();
        if (nowTs - lastPoseEmit > 45) {
          lastPoseEmit = nowTs;
          onPoseRef.current?.({
            pos: [
              Number(camera.position.x.toFixed(2)),
              Number(camera.position.y.toFixed(2)),
              Number(camera.position.z.toFixed(2)),
            ],
            look: [
              Number(controls.target.x.toFixed(2)),
              Number(controls.target.y.toFixed(2)),
              Number(controls.target.z.toFixed(2)),
            ],
          });
        }
      });
    }

    // Smooth WASD / Arrow keys / Q-E (height) / Shift (fast) free-fly camera controls
    const pressedKeys = new Set();
    const moveForwardVec = new THREE.Vector3();
    const moveRightVec = new THREE.Vector3();
    const worldUpVec = new THREE.Vector3(0, 1, 0);

    const onKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      if (
        k === 'w' || k === 'a' || k === 's' || k === 'd' ||
        k === 'q' || k === 'e' || k === 'shift' ||
        k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright'
      ) {
        pressedKeys.add(k);
        if (k.startsWith('arrow')) e.preventDefault();
      }
    };
    const onKeyUp = (e) => {
      pressedKeys.delete(e.key.toLowerCase());
    };
    const onWindowBlur = () => pressedKeys.clear();

    if (enableOrbitControls) {
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onWindowBlur);
    }

    function disposeNode(node) {
      scene.remove(node.group);
      node.group.traverse((child) => {
        if (child.material) {
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((m) => {
            if (m.map && m.userData?.ownedMap) m.map.dispose();
            m.dispose();
          });
        }
        if (child.geometry) child.geometry.dispose();
      });
    }

    function createOrUpdatePlayer(key, player, team, vis) {
      const tokenStyle = ['sprite', 'circle', '3d'].includes(vis.tokenStyle) ? vis.tokenStyle : 'sprite';
      const showName = vis.showNames !== false;
      const showNumber = vis.showNumbers !== false;
      const isGK = (player.role || '').toUpperCase() === 'GOL';
      const spriteSrc = getPlayerSpriteSheetSrc(player, team);
      const sig = `${tokenStyle}|${showName}|${showNumber}|${player.number}|${player.name}|${team.primaryColor}|${team.secondaryColor}|${team.numberColor}|${spriteSrc}|${isGK}`;

      const existing = playerNodes.get(key);
      if (existing && existing.sig === sig) {
        return existing;
      }
      if (existing) {
        disposeNode(existing);
        playerNodes.delete(key);
      }

      const group = new THREE.Group();

      // Ground contact shadow
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(tokenStyle === 'sprite' ? 4.4 : 4.2, tokenStyle === 'sprite' ? 2.8 : 4.2),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.78 })
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.05;
      group.add(shadow);

      // Highlight pulsing ring (for substitutions)
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.9, 2.55, 28),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.09;
      group.add(ring);

      let spriteMesh = null;
      let spriteTexClone = null;
      let puckMesh = null;
      let figurine = null;
      let labelY = 5.9;

      if (tokenStyle === 'sprite') {
        const baseTex = getSpriteSheetTexture(spriteSrc);
        spriteTexClone = baseTex.clone();
        spriteTexClone.needsUpdate = true;
        spriteTexClone.magFilter = THREE.NearestFilter;
        spriteTexClone.minFilter = THREE.NearestFilter;
        spriteTexClone.colorSpace = THREE.SRGBColorSpace;
        spriteTexClone.repeat.set(1 / 4, 1 / 5);
        spriteTexClone.offset.set(0, 0);

        const sMat = new THREE.SpriteMaterial({ map: spriteTexClone, transparent: true });
        sMat.userData.ownedMap = true;
        spriteMesh = new THREE.Sprite(sMat);
        spriteMesh.center.set(0.5, 0.05); // anchored right at the cleats!
        spriteMesh.scale.set(5.4, 5.4, 1);
        spriteMesh.position.y = 0.02;
        spriteMesh.renderOrder = 10;
        group.add(spriteMesh);
        labelY = 6.2;
      } else if (tokenStyle === '3d') {
        // Real 3D articulated football player figurine!
        figurine = buildPlayerFigurine3D({ player, team, showNumber, isGK });
        figurine.root.rotation.y = team.id === 'A' ? Math.PI / 2 : -Math.PI / 2;
        group.add(figurine.root);
        labelY = 6.1;
      } else {
        // Sleek 3D Broadcast Button / Puck
        const sideMat = new THREE.MeshStandardMaterial({
          color: team.secondaryColor || '#ffffff',
          roughness: 0.25,
          metalness: 0.55,
        });
        const topTex = createButtonTopTexture({
          number: player.number,
          primaryColor: team.primaryColor || '#dc2626',
          secondaryColor: team.secondaryColor || '#ffffff',
          numberColor: team.numberColor || '#ffffff',
          showNumber,
        });
        const topMat = new THREE.MeshStandardMaterial({
          map: topTex,
          roughness: 0.3,
          metalness: 0.15,
        });
        topMat.userData.ownedMap = true;

        const puck = new THREE.Mesh(
          new THREE.CylinderGeometry(1.85, 2.02, 0.72, 28),
          [sideMat, topMat, sideMat]
        );
        puck.position.y = 0.38;
        puck.castShadow = true;
        puck.receiveShadow = true;
        group.add(puck);
        puckMesh = puck;
        labelY = 2.65;
      }

      // Unified Broadcast Pill ABOVE Head: [ # | NAME ]
      let nameplate = null;
      if (showName || showNumber) {
        const accentColor =
          isGK && tokenStyle !== 'circle' ? '#f97316' : team.primaryColor || '#dc2626';
        const accentTextColor =
          isGK && tokenStyle !== 'circle' ? '#ffffff' : team.numberColor || '#ffffff';
        const { texture, aspect } = createNameplateTexture({
          number: player.number,
          name: player.name,
          accentColor,
          accentTextColor,
          showNumber,
          showName,
        });
        const nMat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
        nMat.userData.ownedMap = true;
        nameplate = new THREE.Sprite(nMat);
        const h = 1.65;
        nameplate.scale.set(h * aspect, h, 1);
        nameplate.position.y = labelY;
        nameplate.renderOrder = 25;
        group.add(nameplate);
      }

      scene.add(group);
      const node = {
        group,
        shadow,
        ring,
        spriteMesh,
        spriteTexClone,
        puckMesh,
        figurine,
        nameplate,
        playerId: player.id,
        tokenStyle,
        sig,
        lastRow: 0,
      };
      playerNodes.set(key, node);
      return node;
    }

    function syncDrawingsCanvas() {
      const gs = stateRef.current;
      const drawings = gs?.drawings || [];
      const live = liveStrokeRef.current;
      const drawKey = `${drawings.length}:${drawings.map((d) => d.id).join(',')}:${live ? `${live.type}-${live.points?.length || 0}-${live.end?.x || 0}` : ''}`;

      drawMat.opacity = fadingRef.current ? 0.08 : 1;

      if (!drawingDirtyRef.current && drawKey === lastDrawKeyRef.current) return;
      drawingDirtyRef.current = false;
      lastDrawKeyRef.current = drawKey;

      drawCtx.clearRect(0, 0, STAGE_TEX_W, STAGE_TEX_H);
      for (const s of drawings) renderStrokeOnCanvas(drawCtx, s);
      if (live) renderStrokeOnCanvas(drawCtx, live);
      drawTex.needsUpdate = true;
    }

    // ResizeObserver for exact responsive 16:9 / full-window WebGL rendering
    const onResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    // Main 60fps animation loop
    let rafId;
    let lastTime = performance.now();

    const animate = (now) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(50, now - lastTime);
      lastTime = now;
      const lerpFactor = 1 - Math.pow(0.0018, dt / 16.666);

      // Sync custom arena media (Jumbotrons & LED commercial boards) + live scroll speed
      const gsMedia = stateRef.current?.arenaMedia;
      if (gsMedia) {
        const leftCfg = gsMedia.jumbotronLeft || { mode: 'default' };
        const rightCfg =
          !gsMedia.jumbotronRight || gsMedia.jumbotronRight.mode === 'same'
            ? leftCfg
            : gsMedia.jumbotronRight;
        const adCfg = gsMedia.adBoards || { mode: 'default', scrollSpeed: 1, repeat: 3 };

        updateMediaSlot('left', jumboLeftMat, leftCfg, () => createJumbotronTexture(leftCfg), false);
        // Mirror left texture directly if mode === 'same' and left already has a live Video/Image texture!
        if (!gsMedia.jumbotronRight || gsMedia.jumbotronRight.mode === 'same') {
          if (mediaSlots.right) cleanupSlot('right');
          if (jumboRightMat.map !== jumboLeftMat.map) {
            jumboRightMat.map = jumboLeftMat.map;
            jumboRightMat.needsUpdate = true;
          }
        } else {
          updateMediaSlot('right', jumboRightMat, rightCfg, () => createJumbotronTexture(rightCfg), false);
        }
        updateMediaSlot('ads', adBoardMat, adCfg, () => createAdBoardTexture(adCfg), true);

        const speed = Number(adCfg.scrollSpeed ?? 1);
        if (adBoardMat.map && speed > 0) {
          adBoardMat.map.offset.x = (now * 0.000035 * speed) % 1;
        }
      } else {
        adTex.offset.x = (now * 0.000035) % 1;
      }
      for (let i = 0; i < flags.length; i++) {
        flags[i].rotation.y = Math.sin(now * 0.004 + i) * 0.25;
      }

      const gs = stateRef.current;
      if (gs) {
        const vis = gs.visibility || {};

        // Smooth Camera Preset / Free-Orbit Pose damping (bidirectional sync!)
        const activePreset = gs.cameraPreset || 'broadcast';
        const customPose = gs.cameraPose;
        const presetKey = customPose ? 'pose' : activePreset;
        if (remoteSeqRef.current !== lastRemoteSeq) {
          lastRemoteSeq = remoteSeqRef.current;
          userOrbiting = false; // remote preset or remote orbit takes over cleanly
        }
        if (presetKey !== lastPresetKey && !customPose) {
          userOrbiting = false;
        }
        lastPresetKey = presetKey;

        // WASD / Arrow / Q-E free-fly camera movement (relative to current camera facing!)
        if (enableOrbitControls && controls && pressedKeys.size > 0) {
          const fast = pressedKeys.has('shift') ? 2.2 : 1;
          const step = (46 * fast * dt) / 1000;
          let fwd = 0;
          let right = 0;
          let up = 0;
          if (pressedKeys.has('w') || pressedKeys.has('arrowup')) fwd += 1;
          if (pressedKeys.has('s') || pressedKeys.has('arrowdown')) fwd -= 1;
          if (pressedKeys.has('d') || pressedKeys.has('arrowright')) right += 1;
          if (pressedKeys.has('a') || pressedKeys.has('arrowleft')) right -= 1;
          if (pressedKeys.has('e')) up += 1;
          if (pressedKeys.has('q')) up -= 1;

          if (fwd !== 0 || right !== 0 || up !== 0) {
            userOrbiting = true;
            camera.getWorldDirection(moveForwardVec);
            moveForwardVec.y = 0;
            if (moveForwardVec.lengthSq() > 1e-6) moveForwardVec.normalize();
            moveRightVec.crossVectors(moveForwardVec, worldUpVec).normalize();

            const dx = (moveForwardVec.x * fwd + moveRightVec.x * right) * step;
            const dz = (moveForwardVec.z * fwd + moveRightVec.z * right) * step;
            const dy = up * step * 0.78;

            camera.position.x = Math.max(-135, Math.min(135, camera.position.x + dx));
            camera.position.z = Math.max(-115, Math.min(115, camera.position.z + dz));
            camera.position.y = Math.max(4, Math.min(130, camera.position.y + dy));
            controls.target.x = Math.max(-90, Math.min(90, controls.target.x + dx));
            controls.target.z = Math.max(-70, Math.min(70, controls.target.z + dz));
            controls.target.y = Math.max(0, Math.min(45, controls.target.y + dy * 0.5));
            controls.update();

            if (now - lastPoseEmit > 45) {
              lastPoseEmit = now;
              onPoseRef.current?.({
                pos: [
                  Number(camera.position.x.toFixed(2)),
                  Number(camera.position.y.toFixed(2)),
                  Number(camera.position.z.toFixed(2)),
                ],
                look: [
                  Number(controls.target.x.toFixed(2)),
                  Number(controls.target.y.toFixed(2)),
                  Number(controls.target.z.toFixed(2)),
                ],
              });
            }
          }
        }

        const camLerp = 1 - Math.pow(0.02, dt / 1000);
        if (enableOrbitControls && userOrbiting && controls) {
          controls.update();
          camPosCur.copy(camera.position);
          camLookCur.copy(controls.target);
        } else {
          const targetCamPos = customPose ? customPose.pos : (CAMERA_PRESETS[activePreset] || CAMERA_PRESETS.broadcast).pos;
          const targetCamLook = customPose ? customPose.look : (CAMERA_PRESETS[activePreset] || CAMERA_PRESETS.broadcast).look;
          const targetFov = customPose ? 42 : (CAMERA_PRESETS[activePreset] || CAMERA_PRESETS.broadcast).fov;

          camPosCur.x += (targetCamPos[0] - camPosCur.x) * camLerp;
          camPosCur.y += (targetCamPos[1] - camPosCur.y) * camLerp;
          camPosCur.z += (targetCamPos[2] - camPosCur.z) * camLerp;
          camLookCur.x += (targetCamLook[0] - camLookCur.x) * camLerp;
          camLookCur.y += (targetCamLook[1] - camLookCur.y) * camLerp;
          camLookCur.z += (targetCamLook[2] - camLookCur.z) * camLerp;
          camFovCur += (targetFov - camFovCur) * camLerp;
          camera.position.copy(camPosCur);
          if (controls) {
            controls.target.copy(camLookCur);
            controls.update();
          } else {
            camera.lookAt(camLookCur);
          }
          if (Math.abs(camera.fov - camFovCur) > 0.05) {
            camera.fov = camFovCur;
            camera.updateProjectionMatrix();
          }
        }

        // Check new keyframe / formation tween signal
        const sig = tweenSignalRef.current;
        if (sig && sig.id && sig.id !== lastTweenId) {
          lastTweenId = sig.id;
          const starts = new Map();
          for (const [k, v] of displayPos.entries()) starts.set(k, { ...v });
          activeTween = { startTime: now, duration: Math.max(120, sig.durationMs || 800), starts };
        }
        let tweenT = null;
        if (activeTween) {
          const raw = (now - activeTween.startTime) / activeTween.duration;
          if (raw >= 1) {
            tweenT = 1;
            activeTween = null;
          } else {
            tweenT = easeInOutCubic(raw);
          }
        }

        // Sync active players
        const aliveKeys = new Set();
        const teams = gs.teams || {};
        for (const teamId of ['A', 'B']) {
          const show = teamId === 'A' ? vis.showTeamA !== false : vis.showTeamB !== false;
          if (!show) continue;
          const team = teams[teamId];
          if (!team) continue;
          for (const p of team.players || []) {
            if (!p.onPitch) continue;
            const key = `${teamId}:${p.id}`;
            aliveKeys.add(key);

            const node = createOrUpdatePlayer(key, p, team, vis);
            const tgt = stageToWorld(p.x ?? 0.5, p.y ?? 0.5);
            if (!displayPos.has(key)) displayPos.set(key, { ...tgt });
            targetPos.set(key, tgt);

            const cur = displayPos.get(key);
            let nx, nz;
            if (activeTween && activeTween.starts.has(key) && tweenT !== null) {
              const s = activeTween.starts.get(key);
              nx = s.x + (tgt.x - s.x) * tweenT;
              nz = s.z + (tgt.z - s.z) * tweenT;
            } else {
              nx = cur.x + (tgt.x - cur.x) * Math.max(0.18, Math.min(0.6, lerpFactor));
              nz = cur.z + (tgt.z - cur.z) * Math.max(0.18, Math.min(0.6, lerpFactor));
            }
            const dx = nx - cur.x;
            const dz = nz - cur.z;
            cur.x = nx;
            cur.z = nz;
            node.group.position.set(nx, 0, nz);

            // Keep 3D button top jersey number facing the active camera!
            if (node.puckMesh) {
              node.puckMesh.rotation.y = Math.atan2(camPosCur.x - nx, camPosCur.z - nz) - Math.PI / 2;
            }

            // Animate 3D Real player figurine (running swing + facing direction!)
            if (node.figurine) {
              const spd = Math.hypot(dx, dz);
              if (spd > 0.015) {
                const targetYaw = Math.atan2(dx, dz);
                let diff = targetYaw - node.figurine.root.rotation.y;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;
                node.figurine.root.rotation.y += diff * 0.25;
                const phase = now * 0.014 + key.charCodeAt(key.length - 1);
                const swing = Math.sin(phase) * 0.72;
                node.figurine.legL.rotation.x = swing;
                node.figurine.legR.rotation.x = -swing;
                node.figurine.armL.rotation.x = -swing * 0.85;
                node.figurine.armR.rotation.x = swing * 0.85;
                node.figurine.root.position.y = Math.abs(Math.sin(phase)) * 0.22;
              } else {
                const idle = Math.sin(now * 0.003 + key.charCodeAt(key.length - 1)) * 0.04;
                node.figurine.legL.rotation.x *= 0.82;
                node.figurine.legR.rotation.x *= 0.82;
                node.figurine.armL.rotation.x *= 0.82;
                node.figurine.armR.rotation.x *= 0.82;
                node.figurine.root.position.y = Math.max(0, idle);
              }
            }

            // 4-directional walking sprite animation
            if (node.spriteTexClone) {
              const speed = Math.hypot(dx, dz);
              if (speed > 0.015) {
                // Sheet rows (0=down/south, 1=up/north, 2=left/west, 3=right/east, 4=idle)
                let row = node.lastRow ?? 0;
                if (Math.abs(dx) >= Math.abs(dz) * 0.85) row = dx >= 0 ? 3 : 2;
                else row = dz >= 0 ? 0 : 1;
                node.lastRow = row;
                const col = Math.floor(now / 100 + key.charCodeAt(key.length - 1)) % 4;
                // Three.js UV origin is bottom-left!
                node.spriteTexClone.offset.set(col / 4, (4 - row) / 5);
              } else {
                node.spriteTexClone.offset.set(0, 0); // row 4 = idle
              }
            }

            // Substitute golden highlight ring pulse
            if (highlightRef.current && highlightRef.current === p.id) {
              const pulse = 0.55 + 0.45 * Math.sin(now * 0.014);
              node.ring.material.opacity = pulse;
              const s = 1 + pulse * 0.35;
              node.ring.scale.set(s, s, 1);
            } else {
              node.ring.material.opacity = 0;
            }
          }
        }
        // Remove hidden/substituted players
        for (const [key, node] of playerNodes.entries()) {
          if (!aliveKeys.has(key)) {
            disposeNode(node);
            playerNodes.delete(key);
            displayPos.delete(key);
          }
        }

        // Sync 3D Ball
        ballGroup.visible = vis.showBall !== false;
        const btgt = stageToWorld(gs.ball?.x ?? 0.5, gs.ball?.y ?? 0.5);
        if (!displayPos.has('BALL')) displayPos.set('BALL', { ...btgt });
        const bcur = displayPos.get('BALL');
        let bx, bz;
        if (activeTween && activeTween.starts.has('BALL') && tweenT !== null) {
          const s = activeTween.starts.get('BALL');
          bx = s.x + (btgt.x - s.x) * tweenT;
          bz = s.z + (btgt.z - s.z) * tweenT;
        } else {
          bx = bcur.x + (btgt.x - bcur.x) * Math.max(0.22, Math.min(0.65, lerpFactor));
          bz = bcur.z + (btgt.z - bcur.z) * Math.max(0.22, Math.min(0.65, lerpFactor));
        }
        const bdx = bx - bcur.x;
        const bdz = bz - bcur.z;
        bcur.x = bx;
        bcur.z = bz;
        ballGroup.position.set(bx, 0, bz);
        ballMesh.rotation.z -= bdx * 0.9;
        ballMesh.rotation.x += bdz * 0.9;

        // Sync Field Equipment / Objects
        const objs = gs.objects || [];
        const aliveObjs = new Set();
        for (const obj of objs) {
          aliveObjs.add(obj.id);
          const osig = `${obj.type}|${obj.color || ''}|${obj.label || ''}`;
          let onode = objectNodes.get(obj.id);
          if (!onode || onode.sig !== osig) {
            if (onode) {
              disposeNode(onode);
              objectNodes.delete(obj.id);
            }
            const g = createEquipmentMesh(obj, shadowTex);
            scene.add(g);
            onode = { group: g, sig: osig };
            objectNodes.set(obj.id, onode);
          }
          const otgt = stageToWorld(obj.x ?? 0.5, obj.y ?? 0.5);
          const ok = `OBJ:${obj.id}`;
          if (!displayPos.has(ok)) displayPos.set(ok, { ...otgt });
          const oc = displayPos.get(ok);
          oc.x += (otgt.x - oc.x) * Math.max(0.22, Math.min(0.65, lerpFactor));
          oc.z += (otgt.z - oc.z) * Math.max(0.22, Math.min(0.65, lerpFactor));
          onode.group.position.set(oc.x, 0, oc.z);
          onode.group.rotation.y = -((obj.rotation || 0) * Math.PI) / 180;
        }
        for (const [id, onode] of objectNodes.entries()) {
          if (!aliveObjs.has(id)) {
            disposeNode(onode);
            objectNodes.delete(id);
            displayPos.delete(`OBJ:${id}`);
          }
        }

        // Sync Telestrator overlay texture
        syncDrawingsCanvas();
      }

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cleanupSlot('left');
      cleanupSlot('right');
      cleanupSlot('ads');
      cancelAnimationFrame(rafId);
      ro.disconnect();
      if (enableOrbitControls) {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onWindowBlur);
      }
      if (controls) controls.dispose();
      spriteSheetCache.forEach((t) => t.dispose());
      [pitchMeta.texture, netTex, adTex, jumboTex, crowdTex, skyTex, shadowTex, glowTex, ballTex, drawTex].forEach((t) =>
        t.dispose()
      );
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [enableOrbitControls]);

  const vis = gameState?.visibility || {};
  const teams = gameState?.teams || {};

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div ref={containerRef} className="w-full h-full" />

      {/* Optional Clean Broadcast Scorebug */}
      {vis.showScorebug && teams.A && teams.B && (
        <div
          className="absolute top-6 left-1/2 -translate-x-1/2 flex items-center rounded-lg overflow-hidden shadow-2xl pointer-events-none"
          style={{ border: '1px solid rgba(255,255,255,0.22)' }}
        >
          <div className="flex items-center gap-2.5 px-4 py-1.5" style={{ background: teams.A.primaryColor || '#dc2626' }}>
            {teams.A.crest && (
              <img src={teams.A.crest} alt="" className="w-6 h-6 rounded-full object-cover bg-white" />
            )}
            <span className="font-display font-extrabold text-lg tracking-wider text-white">{teams.A.abbr}</span>
          </div>
          <div className="bg-slate-950/95 px-3 py-1.5 text-xs font-black tracking-widest text-amber-400">VS</div>
          <div className="flex items-center gap-2.5 px-4 py-1.5" style={{ background: teams.B.primaryColor || '#0284c7' }}>
            <span className="font-display font-extrabold text-lg tracking-wider text-white">{teams.B.abbr}</span>
            {teams.B.crest && (
              <img src={teams.B.crest} alt="" className="w-6 h-6 rounded-full object-cover bg-white" />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
