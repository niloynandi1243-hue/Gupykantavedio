import { CharacterConfig, ThemeConfig } from '../types';

export type CharacterPose =
  | 'idle'
  | 'walk'
  | 'wave'
  | 'cheer'
  | 'sad'
  | 'sit'
  | 'read'
  | 'hold'
  | 'point'
  | 'think'
  | 'present'
  | 'heart';

export function getScale(w: number, h: number): number {
  return Math.min(w, h) / 720;
}

export function getOutlineWidth(w: number, h: number, mult = 1): number {
  return Math.max(2, getScale(w, h) * 3.5 * mult);
}

export function fillSky(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  topColor: string,
  bottomColor: string
) {
  const grad = ctx.createLinearGradient(0, 0, 0, h * 0.85);
  grad.addColorStop(0, topColor);
  grad.addColorStop(1, bottomColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

export function drawSunWithRays(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  t: number,
  color: string,
  outline: string,
  lw: number,
  rayCount = 12,
  rayColor?: string
) {
  ctx.save();
  ctx.translate(cx, cy);

  // Soft outer glow halo
  ctx.fillStyle = rayColor || 'rgba(255, 232, 130, 0.25)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.9 + Math.sin(t * 2) * r * 0.12, 0, Math.PI * 2);
  ctx.fill();

  // Rotating rays
  ctx.save();
  ctx.rotate(t * 0.28);
  ctx.fillStyle = color;
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw * 0.85;
  ctx.lineJoin = 'round';
  for (let i = 0; i < rayCount; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / rayCount);
    const len = r * (i % 2 === 0 ? 1.72 : 1.48) + Math.sin(t * 3 + i) * r * 0.08;
    ctx.beginPath();
    ctx.moveTo(-r * 0.17, -r * 0.95);
    ctx.lineTo(0, -len);
    ctx.lineTo(r * 0.17, -r * 0.95);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // Core disk
  ctx.fillStyle = color;
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cute face highlight
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.28, -r * 0.28, r * 0.22, r * 0.12, -0.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawCrescentMoon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  skyColor: string,
  outline: string,
  lw: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(255,244,179,0.18)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.55, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = color;
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cutout using sky color
  ctx.fillStyle = skyColor;
  ctx.beginPath();
  ctx.arc(r * 0.34, -r * 0.18, r * 0.82, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  rotation = 0
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const mid = angle + Math.PI / 4;
    if (i === 0) ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
    else ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    ctx.lineTo(Math.cos(mid) * r * 0.3, Math.sin(mid) * r * 0.3);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawCloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  outline: string,
  lw: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.moveTo(-size * 0.85, size * 0.25);
  ctx.arc(-size * 0.55, 0, size * 0.38, Math.PI * 0.65, Math.PI * 1.48);
  ctx.arc(-size * 0.08, -size * 0.22, size * 0.48, Math.PI * 1.02, Math.PI * 1.9);
  ctx.arc(size * 0.45, -size * 0.04, size * 0.38, Math.PI * 1.25, Math.PI * 0.12);
  ctx.arc(size * 0.62, size * 0.12, size * 0.26, -Math.PI * 0.4, Math.PI * 0.52);
  ctx.lineTo(-size * 0.65, size * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle flat shadow strip inside bottom
  ctx.restore();
}

export function drawBird(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  t: number,
  phase: number,
  color: string,
  lw: number
) {
  const flap = Math.sin(t * 7 + phase) * size * 0.45;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw * 0.9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-size, flap);
  ctx.quadraticCurveTo(-size * 0.45, -size * 0.45 + flap * 0.3, 0, 0);
  ctx.quadraticCurveTo(size * 0.45, -size * 0.45 + flap * 0.3, size, flap);
  ctx.stroke();
  ctx.restore();
}

export function drawHills(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseY: number,
  amp: number,
  freq: number,
  phase: number,
  color: string,
  outline: string,
  lw: number
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(-10, h + 10);
  const step = 18;
  for (let x = -10; x <= w + 20; x += step) {
    const y =
      baseY +
      Math.sin(x * freq + phase) * amp +
      Math.cos(x * freq * 0.45 + phase * 1.3) * amp * 0.45;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w + 20, h + 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  sway: number,
  foliageColor: string,
  foliageHighlight: string,
  trunkColor: string,
  outline: string,
  lw: number
) {
  ctx.save();
  ctx.translate(x, y);

  // Trunk
  ctx.fillStyle = trunkColor;
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-size * 0.16, 0);
  ctx.lineTo(-size * 0.1, -size * 0.9);
  ctx.lineTo(size * 0.1, -size * 0.9);
  ctx.lineTo(size * 0.18, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Foliage sways gently
  ctx.translate(0, -size * 0.85);
  ctx.rotate(sway);

  ctx.fillStyle = foliageColor;
  ctx.beginPath();
  ctx.arc(0, -size * 0.45, size * 0.56, 0, Math.PI * 2);
  ctx.arc(-size * 0.42, -size * 0.18, size * 0.38, 0, Math.PI * 2);
  ctx.arc(size * 0.42, -size * 0.18, size * 0.38, 0, Math.PI * 2);
  ctx.fill();

  // Outline ring approximation around canopy
  ctx.beginPath();
  ctx.arc(-size * 0.42, -size * 0.18, size * 0.38, Math.PI * 0.55, Math.PI * 1.48);
  ctx.arc(0, -size * 0.45, size * 0.56, Math.PI * 0.95, Math.PI * 2.05);
  ctx.arc(size * 0.42, -size * 0.18, size * 0.38, -Math.PI * 0.48, Math.PI * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Highlight puff
  ctx.fillStyle = foliageHighlight;
  ctx.beginPath();
  ctx.arc(-size * 0.18, -size * 0.55, size * 0.22, 0, Math.PI * 2);
  ctx.arc(size * 0.16, -size * 0.42, size * 0.16, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawPalmTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  curveDir: number,
  t: number,
  outline: string,
  lw: number
) {
  const sway = Math.sin(t * 1.6 + x * 0.01) * 0.08;
  ctx.save();
  ctx.translate(x, y);

  const topX = curveDir * size * 0.35 + sway * size * 0.6;
  const topY = -size * 1.65;

  // Curved trunk
  ctx.strokeStyle = outline;
  ctx.lineWidth = size * 0.22 + lw * 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(curveDir * size * 0.08, -size * 0.85, topX, topY);
  ctx.stroke();

  ctx.strokeStyle = '#9c6644';
  ctx.lineWidth = size * 0.18;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(curveDir * size * 0.08, -size * 0.85, topX, topY);
  ctx.stroke();

  // Palm fronds
  ctx.translate(topX, topY);
  ctx.rotate(sway);
  const angles = [-2.6, -2.0, -1.1, -0.35, 0.25, 0.7];
  angles.forEach((ang, idx) => {
    ctx.save();
    ctx.rotate(ang + Math.sin(t * 2 + idx) * 0.05);
    ctx.fillStyle = idx % 2 === 0 ? '#2f9e44' : '#40c057';
    ctx.strokeStyle = outline;
    ctx.lineWidth = lw * 0.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(size * 0.45, -size * 0.25, size * 0.82, size * 0.18);
    ctx.quadraticCurveTo(size * 0.42, 0.02, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });

  // Coconuts
  ctx.fillStyle = '#6f4518';
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw * 0.7;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.arc(i * size * 0.09, size * 0.08, size * 0.085, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

export function drawVillageHut(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  theme: ThemeConfig,
  lw: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = theme.outline;
  ctx.lineWidth = lw;

  // Mud wall base
  ctx.fillStyle = '#f3d5a5';
  ctx.beginPath();
  ctx.rect(-size * 0.9, -size * 0.78, size * 1.8, size * 0.78);
  ctx.fill();
  ctx.stroke();

  // Slightly darker plinth
  ctx.fillStyle = '#b08968';
  ctx.beginPath();
  ctx.rect(-size * 0.98, -size * 0.14, size * 1.96, size * 0.14);
  ctx.fill();
  ctx.stroke();

  // Door
  ctx.fillStyle = '#6f4518';
  ctx.beginPath();
  ctx.roundRect(-size * 0.2, -size * 0.56, size * 0.4, size * 0.42, [size * 0.06, size * 0.06, 0, 0]);
  ctx.fill();
  ctx.stroke();

  // Warm window
  ctx.fillStyle = '#ffe066';
  ctx.beginPath();
  ctx.rect(size * 0.36, -size * 0.52, size * 0.32, size * 0.26);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(size * 0.52, -size * 0.52);
  ctx.lineTo(size * 0.52, -size * 0.26);
  ctx.moveTo(size * 0.36, -size * 0.39);
  ctx.lineTo(size * 0.68, -size * 0.39);
  ctx.stroke();

  // Round side window
  ctx.beginPath();
  ctx.rect(-size * 0.68, -size * 0.52, size * 0.32, size * 0.26);
  ctx.fill();
  ctx.stroke();

  // Iconic curved Bangla Chala thatched roof
  ctx.fillStyle = '#e09f3e';
  ctx.beginPath();
  ctx.moveTo(-size * 1.18, -size * 0.72);
  ctx.quadraticCurveTo(0, -size * 1.65, size * 1.18, -size * 0.72);
  ctx.quadraticCurveTo(0, -size * 0.88, -size * 1.18, -size * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Roof ridge texture lines
  ctx.strokeStyle = '#9e621c';
  ctx.lineWidth = lw * 0.6;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(i * size * 0.25, -size * 0.8);
    ctx.lineTo(i * size * 0.14, -size * 1.12 + Math.abs(i) * size * 0.04);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawBoat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rockAngle: number,
  sailColor: string,
  outline: string,
  lw: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rockAngle);
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';

  // Mast
  ctx.beginPath();
  ctx.moveTo(-size * 0.05, -size * 0.1);
  ctx.lineTo(-size * 0.05, -size * 1.25);
  ctx.stroke();

  // Curved sail
  ctx.fillStyle = sailColor;
  ctx.beginPath();
  ctx.moveTo(-size * 0.05, -size * 1.2);
  ctx.quadraticCurveTo(size * 0.68, -size * 0.78, size * 0.02, -size * 0.25);
  ctx.lineTo(-size * 0.05, -size * 0.25);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Striped accent on sail
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(-size * 0.04, -size * 0.82);
  ctx.quadraticCurveTo(size * 0.36, -size * 0.74, -size * 0.02, -size * 0.6);
  ctx.closePath();
  ctx.fill();

  // Boat hull
  ctx.fillStyle = '#7f4f24';
  ctx.beginPath();
  ctx.moveTo(-size * 0.95, -size * 0.22);
  ctx.quadraticCurveTo(0, size * 0.02, size * 0.98, -size * 0.25);
  ctx.quadraticCurveTo(size * 0.62, size * 0.34, -size * 0.62, size * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Small bamboo canopy
  ctx.fillStyle = '#dda15e';
  ctx.beginPath();
  ctx.arc(-size * 0.36, -size * 0.12, size * 0.24, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export function drawFlower(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  sway: number,
  petalColor: string,
  centerColor: string,
  outline: string,
  lw: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(sway);

  // Stem
  ctx.strokeStyle = '#2b8a3e';
  ctx.lineWidth = lw * 0.9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -size * 1.4);
  ctx.stroke();

  // Leaves
  ctx.fillStyle = '#40c057';
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw * 0.65;
  ctx.beginPath();
  ctx.ellipse(-size * 0.28, -size * 0.55, size * 0.28, size * 0.12, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(size * 0.28, -size * 0.42, size * 0.28, size * 0.12, 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Petals
  ctx.translate(0, -size * 1.4);
  ctx.fillStyle = petalColor;
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw * 0.6;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * size * 0.34, Math.sin(a) * size * 0.34, size * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Center
  ctx.fillStyle = centerColor;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export function drawHeart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  outline: string,
  lw: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, size * 0.45);
  ctx.bezierCurveTo(-size * 0.9, -size * 0.15, -size * 0.55, -size * 0.95, 0, -size * 0.32);
  ctx.bezierCurveTo(size * 0.55, -size * 0.95, size * 0.9, -size * 0.15, 0, size * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws an expressive, polished cartoon character with thick outlines, soft shading,
 * sparkling eyes, emotion-driven eyebrows/tears/sparkles, dynamic arm gestures,
 * and DVM lab coat + stethoscope support.
 * (x, y) is the ground anchor point between the character's feet.
 */
export function drawCharacter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  character: CharacterConfig,
  pose: CharacterPose,
  t: number,
  outline: string,
  lw: number,
  flip = false,
  overrideOutfit?: string,
  talkAmount = 0,
  emotion?: string
) {
  const emo = emotion ?? (pose === 'sad' ? 'sad' : pose === 'cheer' ? 'happy' : 'calm');
  const walkCycle = pose === 'walk' ? Math.sin(t * 7.5) : 0;
  const isExcited = emo === 'excited' || emo === 'happy' || pose === 'cheer';
  const isSad = emo === 'sad' || emo === 'regret' || pose === 'sad';
  const isTense = emo === 'suspense';
  const isLoving = emo === 'love';

  const bob =
    pose === 'walk'
      ? Math.abs(Math.sin(t * 7.5)) * size * 0.085
      : pose === 'cheer' || emo === 'excited'
      ? Math.abs(Math.sin(t * 6.5)) * size * 0.14
      : isSad
      ? size * 0.055 + Math.sin(t * 1.4) * size * 0.012
      : Math.sin(t * 2.5) * size * 0.028;

  const outfitColor = overrideOutfit || character.outfit;

  ctx.save();
  ctx.translate(x, y - bob);
  if (flip) ctx.scale(-1, 1);

  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft layered ground shadow
  ctx.fillStyle = 'rgba(15,23,42,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, bob, size * 0.44, size * 0.105, 0, 0, Math.PI * 2);
  ctx.fill();

  const legY = pose === 'sit' ? -size * 0.3 : -size * 0.46;
  const torsoTop = legY - size * 0.56;
  const headCenterY = torsoTop - size * 0.35;

  // Breathing squash/stretch on torso
  const breath = 1 + Math.sin(t * 3.1) * 0.018;

  // Legs
  if (pose === 'sit') {
    ctx.fillStyle = character.pants;
    ctx.beginPath();
    ctx.roundRect(-size * 0.24, legY, size * 0.56, size * 0.18, size * 0.08);
    ctx.fill();
    ctx.stroke();
  } else {
    const legSpread = walkCycle * 0.38;
    const drawLeg = (lx: number, rot: number) => {
      ctx.save();
      ctx.translate(lx, legY);
      ctx.rotate(rot);
      ctx.fillStyle = character.pants;
      ctx.beginPath();
      ctx.roundRect(-size * 0.1, 0, size * 0.2, size * 0.46, size * 0.08);
      ctx.fill();
      ctx.stroke();
      // Cute shaded sneaker
      ctx.fillStyle = character.isVet ? '#0f766e' : '#1e293b';
      ctx.beginPath();
      ctx.ellipse(size * 0.045, size * 0.44, size * 0.15, size * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Shoe sole highlight
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(size * 0.05, size * 0.475, size * 0.11, size * 0.024, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    drawLeg(-size * 0.135, legSpread);
    drawLeg(size * 0.135, -legSpread);
  }

  // Flowing Scarf / Orna behind torso for Mina
  if (character.hasScarf) {
    ctx.fillStyle = character.accent;
    ctx.beginPath();
    ctx.moveTo(-size * 0.24, torsoTop + size * 0.06);
    ctx.quadraticCurveTo(
      -size * 0.6 - Math.sin(t * 4.2) * size * 0.1,
      torsoTop + size * 0.36,
      -size * 0.48 + Math.sin(t * 3.5) * size * 0.09,
      torsoTop + size * 0.72
    );
    ctx.lineTo(-size * 0.18, torsoTop + size * 0.56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Torso (with subtle 2-tone cel shading)
  ctx.save();
  ctx.translate(0, legY);
  ctx.scale(1 / Math.sqrt(breath), breath);
  ctx.translate(0, -legY);

  ctx.fillStyle = outfitColor;
  ctx.beginPath();
  if (character.hasScarf || character.isElder || character.isVet) {
    ctx.moveTo(-size * 0.27, torsoTop);
    ctx.lineTo(size * 0.27, torsoTop);
    ctx.lineTo(size * 0.36, legY + size * 0.1);
    ctx.lineTo(-size * 0.36, legY + size * 0.1);
    ctx.closePath();
  } else {
    ctx.roundRect(-size * 0.28, torsoTop, size * 0.56, size * 0.58, size * 0.15);
  }
  ctx.fill();
  ctx.stroke();

  // Cel-shade highlight strip along left edge of outfit
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(-size * 0.22, torsoTop + size * 0.06, size * 0.12, size * 0.44, size * 0.06);
  ctx.fill();
  ctx.restore();

  // Inner teal scrubs & lapels for DVM Doctor (ডাঃ কান্ত)
  if (character.isVet) {
    // Teal shirt V-neck
    ctx.fillStyle = '#0d9488';
    ctx.beginPath();
    ctx.moveTo(-size * 0.12, torsoTop);
    ctx.lineTo(size * 0.12, torsoTop);
    ctx.lineTo(0, torsoTop + size * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Coat seam & pocket
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = lw * 0.6;
    ctx.beginPath();
    ctx.moveTo(0, torsoTop + size * 0.32);
    ctx.lineTo(0, legY + size * 0.08);
    ctx.stroke();

    ctx.fillStyle = '#f1f5f9';
    ctx.strokeStyle = outline;
    ctx.lineWidth = lw * 0.5;
    ctx.beginPath();
    ctx.roundRect(size * 0.08, torsoTop + size * 0.24, size * 0.15, size * 0.12, 3);
    ctx.fill();
    ctx.stroke();

    // Pocket pen
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = lw * 0.7;
    ctx.beginPath();
    ctx.moveTo(size * 0.14, torsoTop + size * 0.19);
    ctx.lineTo(size * 0.14, torsoTop + size * 0.26);
    ctx.stroke();

    // Cute silver stethoscope around neck!
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = lw * 0.85;
    ctx.beginPath();
    ctx.moveTo(-size * 0.14, torsoTop + size * 0.02);
    ctx.quadraticCurveTo(-size * 0.2, torsoTop + size * 0.28, -size * 0.06, torsoTop + size * 0.36);
    ctx.moveTo(size * 0.14, torsoTop + size * 0.02);
    ctx.quadraticCurveTo(size * 0.2, torsoTop + size * 0.26, size * 0.04, torsoTop + size * 0.36);
    ctx.stroke();
    // Chest piece
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = outline;
    ctx.lineWidth = lw * 0.65;
    ctx.beginPath();
    ctx.arc(-size * 0.06, torsoTop + size * 0.38, size * 0.065, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0d9488';
    ctx.beginPath();
    ctx.arc(-size * 0.06, torsoTop + size * 0.38, size * 0.028, 0, Math.PI * 2);
    ctx.fill();

    // Small GAU green ribbon badge
    ctx.fillStyle = '#15803d';
    ctx.fillRect(-size * 0.22, torsoTop + size * 0.22, size * 0.12, size * 0.06);
  } else {
    // Collar detail
    ctx.fillStyle = character.accent;
    ctx.beginPath();
    ctx.moveTo(-size * 0.11, torsoTop);
    ctx.lineTo(0, torsoTop + size * 0.17);
    ctx.lineTo(size * 0.11, torsoTop);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle outfit emblem / stripe for visual charm
    ctx.fillStyle = character.outfitAlt;
    ctx.beginPath();
    ctx.arc(size * 0.12, torsoTop + size * 0.24, size * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Dynamic Arms & Gestures
  const leftArmAngle =
    pose === 'cheer'
      ? 2.45 + Math.sin(t * 8.5) * 0.18
      : pose === 'point'
      ? 0.35 + Math.sin(t * 3) * 0.06
      : pose === 'present'
      ? 1.55 + Math.sin(t * 3.5) * 0.12
      : pose === 'think'
      ? 0.95
      : pose === 'heart'
      ? 0.92
      : pose === 'hold'
      ? 1.05
      : pose === 'read'
      ? 0.62
      : isSad
      ? 0.14
      : -walkCycle * 0.45 + 0.24;

  const rightArmAngle =
    pose === 'cheer'
      ? -2.45 - Math.sin(t * 8.5) * 0.18
      : pose === 'wave'
      ? -2.25 + Math.sin(t * 7.5) * 0.36
      : pose === 'point'
      ? -1.85 + Math.sin(t * 5) * 0.14
      : pose === 'present'
      ? -1.55 - Math.sin(t * 3.5) * 0.12
      : pose === 'think'
      ? -2.15 + Math.sin(t * 2) * 0.08
      : pose === 'heart'
      ? -0.92
      : pose === 'hold'
      ? -1.05
      : pose === 'read'
      ? -0.62
      : isSad
      ? -0.14
      : walkCycle * 0.45 - 0.24;

  const drawArm = (ax: number, angle: number, isPointer = false) => {
    ctx.save();
    ctx.translate(ax, torsoTop + size * 0.12);
    ctx.rotate(angle);
    ctx.fillStyle = outfitColor;
    ctx.beginPath();
    ctx.roundRect(-size * 0.085, 0, size * 0.17, size * 0.39, size * 0.085);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = character.skin;
    ctx.beginPath();
    ctx.arc(0, size * 0.41, size * 0.085, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (isPointer) {
      ctx.beginPath();
      ctx.roundRect(-size * 0.025, size * 0.42, size * 0.05, size * 0.12, size * 0.025);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  };

  drawArm(-size * 0.27, leftArmAngle, false);
  drawArm(size * 0.27, rightArmAngle, pose === 'point');

  // Head
  const headTilt = isSad
    ? 0.16
    : pose === 'think'
    ? -0.1
    : isExcited
    ? Math.sin(t * 5) * 0.06
    : Math.sin(t * 1.9) * 0.04;

  ctx.save();
  ctx.translate(0, headCenterY);
  ctx.rotate(headTilt);

  // Cute ears
  ctx.fillStyle = character.skin;
  ctx.beginPath();
  ctx.arc(-size * 0.3, size * 0.02, size * 0.075, 0, Math.PI * 2);
  ctx.arc(size * 0.3, size * 0.02, size * 0.075, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Back hair bun for Mina
  if (character.hasScarf) {
    ctx.fillStyle = character.hair;
    ctx.beginPath();
    ctx.arc(-size * 0.28, size * 0.06, size * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Hair ribbon
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(-size * 0.21, -size * 0.02, size * 0.045, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Head circle with gentle warm cheek gradient
  ctx.fillStyle = character.skin;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Soft chin shadow rim
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.31, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(180, 83, 9, 0.08)';
  ctx.beginPath();
  ctx.arc(size * 0.06, size * 0.12, size * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Hair cap with glossy highlight band
  ctx.fillStyle = character.hair;
  ctx.beginPath();
  if (character.isElder) {
    ctx.arc(0, -size * 0.05, size * 0.32, Math.PI * 0.92, Math.PI * 2.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // White topi / skullcap for Dadu
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(0, -size * 0.13, size * 0.27, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (character.hasScarf) {
    ctx.arc(0, -size * 0.05, size * 0.33, Math.PI * 0.85, Math.PI * 2.15);
    ctx.quadraticCurveTo(size * 0.1, -size * 0.12, 0, -size * 0.06);
    ctx.quadraticCurveTo(-size * 0.16, -size * 0.11, -size * 0.32, size * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Small red bindi / tip
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.arc(0, -size * 0.03, size * 0.034, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.arc(0, -size * 0.06, size * 0.33, Math.PI * 0.88, Math.PI * 2.12);
    ctx.lineTo(size * 0.2, -size * 0.11);
    ctx.lineTo(size * 0.04, -size * 0.05);
    ctx.lineTo(-size * 0.08, -size * 0.13);
    ctx.lineTo(-size * 0.22, -size * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Glossy hair highlight arc
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = lw * 0.7;
    ctx.beginPath();
    ctx.arc(0, -size * 0.08, size * 0.24, Math.PI * 1.2, Math.PI * 1.55);
    ctx.stroke();
    ctx.strokeStyle = outline;
    ctx.lineWidth = lw;
  }

  // Cheeks (extra rosy on happy/love)
  ctx.fillStyle = isLoving ? 'rgba(244, 63, 94, 0.45)' : 'rgba(244, 114, 182, 0.32)';
  ctx.beginPath();
  ctx.ellipse(-size * 0.17, size * 0.1, size * 0.068, size * 0.038, 0, 0, Math.PI * 2);
  ctx.ellipse(size * 0.17, size * 0.1, size * 0.068, size * 0.038, 0, 0, Math.PI * 2);
  ctx.fill();

  // Expressive Eyebrows!
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw * 0.65;
  ctx.beginPath();
  if (isSad) {
    // Tilted worried brows
    ctx.moveTo(-size * 0.17, -size * 0.04);
    ctx.lineTo(-size * 0.06, -size * 0.085);
    ctx.moveTo(size * 0.06, -size * 0.085);
    ctx.lineTo(size * 0.17, -size * 0.04);
  } else if (isTense) {
    // Raised surprised brows
    ctx.moveTo(-size * 0.17, -size * 0.09);
    ctx.lineTo(-size * 0.06, -size * 0.11);
    ctx.moveTo(size * 0.06, -size * 0.11);
    ctx.lineTo(size * 0.17, -size * 0.09);
  } else if (emo === 'inspire') {
    // Determined heroic brows
    ctx.moveTo(-size * 0.17, -size * 0.085);
    ctx.lineTo(-size * 0.06, -size * 0.055);
    ctx.moveTo(size * 0.06, -size * 0.055);
    ctx.lineTo(size * 0.17, -size * 0.085);
  } else {
    ctx.moveTo(-size * 0.16, -size * 0.075);
    ctx.quadraticCurveTo(-size * 0.11, -size * 0.1, -size * 0.06, -size * 0.075);
    ctx.moveTo(size * 0.06, -size * 0.075);
    ctx.quadraticCurveTo(size * 0.11, -size * 0.1, size * 0.16, -size * 0.075);
  }
  ctx.stroke();

  // Big Sparkling Eyes (blink periodically, emotion-reactive)
  const isBlinking = Math.sin(t * 1.15) > 0.972;
  if (isBlinking) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = lw * 0.8;
    ctx.beginPath();
    ctx.moveTo(-size * 0.16, size * 0.02);
    ctx.lineTo(-size * 0.06, size * 0.02);
    ctx.moveTo(size * 0.06, size * 0.02);
    ctx.lineTo(size * 0.16, size * 0.02);
    ctx.stroke();
  } else if (isSad) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = lw * 0.85;
    ctx.beginPath();
    ctx.arc(-size * 0.11, size * 0.05, size * 0.055, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(size * 0.11, size * 0.05, size * 0.055, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (isLoving) {
    drawHeart(ctx, -size * 0.11, size * 0.02, size * 0.065, '#f43f5e', outline, lw * 0.35);
    drawHeart(ctx, size * 0.11, size * 0.02, size * 0.065, '#f43f5e', outline, lw * 0.35);
  } else {
    const er = isTense ? size * 0.068 : size * 0.058;
    // White sclera
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = outline;
    ctx.lineWidth = lw * 0.55;
    ctx.beginPath();
    ctx.arc(-size * 0.11, size * 0.015, er, 0, Math.PI * 2);
    ctx.arc(size * 0.11, size * 0.015, er, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rich dark iris
    ctx.fillStyle = '#0f172a';
    const ir = er * (isTense ? 0.52 : 0.72);
    ctx.beginPath();
    ctx.arc(-size * 0.105, size * 0.02, ir, 0, Math.PI * 2);
    ctx.arc(size * 0.115, size * 0.02, ir, 0, Math.PI * 2);
    ctx.fill();

    // Catchlight sparkles!
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-size * 0.125, -size * 0.005, er * 0.3, 0, Math.PI * 2);
    ctx.arc(size * 0.095, -size * 0.005, er * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glasses for Dadu & Dr. Kanto (Vet)
  if (character.hasGlasses) {
    ctx.strokeStyle = character.isVet ? '#0f766e' : outline;
    ctx.lineWidth = lw * 0.75;
    ctx.beginPath();
    ctx.roundRect(-size * 0.21, -size * 0.06, size * 0.19, size * 0.15, size * 0.04);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(size * 0.02, -size * 0.06, size * 0.19, size * 0.15, size * 0.04);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-size * 0.02, size * 0.015);
    ctx.lineTo(size * 0.02, size * 0.015);
    ctx.stroke();
  }

  // Mustache for Dadu
  if (character.hasMustache) {
    ctx.fillStyle = '#e5e7eb';
    ctx.strokeStyle = outline;
    ctx.lineWidth = lw * 0.55;
    ctx.beginPath();
    ctx.ellipse(-size * 0.065, size * 0.125, size * 0.085, size * 0.036, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(size * 0.065, size * 0.125, size * 0.085, size * 0.036, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Mouth with expressive voice-reactive lip-sync
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw * 0.75;
  const openAmt = Math.max(0, Math.min(1, talkAmount)) * Math.abs(Math.sin(t * 14));
  if (openAmt > 0.2 && !isSad) {
    ctx.fillStyle = '#be123c';
    ctx.beginPath();
    ctx.ellipse(0, size * 0.165, size * 0.082, size * (0.03 + openAmt * 0.058), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Little tongue hint
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.ellipse(0, size * 0.19, size * 0.045, size * 0.018, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    if (isSad) {
      ctx.arc(0, size * 0.22, size * 0.08, Math.PI * 1.15, Math.PI * 1.85);
    } else if (pose === 'cheer' || emo === 'excited') {
      ctx.fillStyle = '#be123c';
      ctx.arc(0, size * 0.135, size * 0.095, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
    } else if (isTense) {
      ctx.ellipse(0, size * 0.17, size * 0.042, size * 0.05, 0, 0, Math.PI * 2);
    } else {
      ctx.arc(0, size * 0.13, size * 0.082, Math.PI * 0.15, Math.PI * 0.85);
    }
    ctx.stroke();
  }

  // Animated falling tear drops for sad / regret emotions
  if (isSad) {
    const tearY = ((t * 36) % 24) / 24;
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(-size * 0.12, size * 0.08 + tearY * size * 0.18, size * 0.028, 0, Math.PI * 2);
    ctx.arc(size * 0.12, size * 0.08 + ((tearY + 0.5) % 1) * size * 0.18, size * 0.028, 0, Math.PI * 2);
    ctx.fill();
  }

  // Suspense sweat drop
  if (isTense) {
    ctx.fillStyle = '#7dd3fc';
    ctx.strokeStyle = outline;
    ctx.lineWidth = lw * 0.4;
    const swy = Math.sin(t * 4) * size * 0.02;
    ctx.beginPath();
    ctx.moveTo(size * 0.24, -size * 0.14 + swy);
    ctx.quadraticCurveTo(size * 0.29, -size * 0.04 + swy, size * 0.24, -size * 0.02 + swy);
    ctx.quadraticCurveTo(size * 0.19, -size * 0.04 + swy, size * 0.24, -size * 0.14 + swy);
    ctx.fill();
    ctx.stroke();
  }

  // Little joy sparkles around head when excited!
  if (emo === 'excited') {
    drawStar(ctx, -size * 0.36, -size * 0.22, size * 0.065 * (0.8 + 0.2 * Math.sin(t * 8)), '#facc15', t);
    drawStar(ctx, size * 0.38, -size * 0.16, size * 0.055 * (0.8 + 0.2 * Math.cos(t * 8)), '#fb923c', -t);
  }

  ctx.restore(); // head
  ctx.restore(); // character
}

/**
 * Draws a cute cartoon speech bubble for quoted story dialogues.
 */
export function drawSpeechBubble(
  ctx: CanvasRenderingContext2D,
  text: string,
  w: number,
  h: number,
  t: number,
  outline: string,
  lw: number
) {
  const cleaned = text.trim();
  if (!cleaned) return;
  const isPortrait = h > w;
  const s = getScale(w, h);
  const floatY = Math.sin(t * 2.5) * 4 * s;
  const fontSize = Math.round((isPortrait ? 24 : 26) * Math.max(0.85, s));

  ctx.save();
  ctx.font = `700 ${fontSize}px "Noto Sans Bengali", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxTextW = isPortrait ? w * 0.68 : w * 0.42;
  let display = cleaned;
  while (display.length > 10 && ctx.measureText(display).width > maxTextW) {
    display = display.slice(0, -2).trimEnd() + '…';
  }

  const textW = ctx.measureText(display).width;
  const bw = Math.min(w * 0.8, textW + 44 * s);
  const bh = 62 * s;
  const bx = isPortrait ? (w - bw) * 0.5 : Math.min(w - bw - 36 * s, w * 0.54);
  const by = (isPortrait ? h * 0.14 : h * 0.14) + floatY;

  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 24 * s);
  ctx.fill();
  ctx.stroke();

  // Tail pointing downward toward character
  const tailX = bx + bw * 0.3;
  ctx.beginPath();
  ctx.moveTo(tailX - 10 * s, by + bh - 2);
  ctx.lineTo(tailX - 18 * s, by + bh + 22 * s);
  ctx.lineTo(tailX + 12 * s, by + bh - 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cover top seam inside tail
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(tailX - 12 * s, by + bh - 6 * s, 26 * s, 8 * s);

  ctx.fillStyle = outline;
  ctx.fillText(display, bx + bw * 0.5, by + bh * 0.5);
  ctx.restore();
}
