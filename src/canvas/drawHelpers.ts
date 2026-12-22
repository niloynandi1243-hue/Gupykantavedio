import { CharacterConfig, ThemeConfig } from '../types';

export type CharacterPose =
  | 'idle'
  | 'walk'
  | 'wave'
  | 'cheer'
  | 'sad'
  | 'sit'
  | 'read'
  | 'hold';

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
 * Draws one of the 3 customizable cartoon characters with thick outlines and expressive poses.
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
  talkAmount = 0
) {
  const walkCycle = pose === 'walk' ? Math.sin(t * 7.5) : 0;
  const bob =
    pose === 'walk'
      ? Math.abs(Math.sin(t * 7.5)) * size * 0.08
      : pose === 'cheer'
      ? Math.abs(Math.sin(t * 6)) * size * 0.14
      : pose === 'sad'
      ? size * 0.05
      : Math.sin(t * 2.4) * size * 0.025;

  const outfitColor = overrideOutfit || character.outfit;

  ctx.save();
  ctx.translate(x, y - bob);
  if (flip) ctx.scale(-1, 1);

  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(0, bob, size * 0.4, size * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();

  const legY = pose === 'sit' ? -size * 0.3 : -size * 0.46;
  const torsoTop = legY - size * 0.54;
  const headCenterY = torsoTop - size * 0.33;

  // Legs
  if (pose === 'sit') {
    ctx.fillStyle = character.pants;
    ctx.beginPath();
    ctx.roundRect(-size * 0.24, legY, size * 0.56, size * 0.18, size * 0.08);
    ctx.fill();
    ctx.stroke();
  } else {
    const legSpread = walkCycle * 0.38;
    // Left leg
    ctx.save();
    ctx.translate(-size * 0.13, legY);
    ctx.rotate(legSpread);
    ctx.fillStyle = character.pants;
    ctx.beginPath();
    ctx.roundRect(-size * 0.1, 0, size * 0.2, size * 0.46, size * 0.08);
    ctx.fill();
    ctx.stroke();
    // Shoe
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.ellipse(size * 0.04, size * 0.44, size * 0.14, size * 0.075, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Right leg
    ctx.save();
    ctx.translate(size * 0.13, legY);
    ctx.rotate(-legSpread);
    ctx.fillStyle = character.pants;
    ctx.beginPath();
    ctx.roundRect(-size * 0.1, 0, size * 0.2, size * 0.46, size * 0.08);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.ellipse(size * 0.04, size * 0.44, size * 0.14, size * 0.075, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Scarf / Orna behind torso for Mina
  if (character.hasScarf) {
    ctx.fillStyle = character.accent;
    ctx.beginPath();
    ctx.moveTo(-size * 0.26, torsoTop + size * 0.08);
    ctx.quadraticCurveTo(
      -size * 0.56 - Math.sin(t * 4) * size * 0.08,
      torsoTop + size * 0.35,
      -size * 0.45 + Math.sin(t * 3.5) * size * 0.08,
      torsoTop + size * 0.68
    );
    ctx.lineTo(-size * 0.18, torsoTop + size * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Torso (tunic / panjabi / kamiz)
  ctx.fillStyle = outfitColor;
  ctx.beginPath();
  if (character.hasScarf || character.isElder) {
    ctx.moveTo(-size * 0.26, torsoTop);
    ctx.lineTo(size * 0.26, torsoTop);
    ctx.lineTo(size * 0.34, legY + size * 0.08);
    ctx.lineTo(-size * 0.34, legY + size * 0.08);
    ctx.closePath();
  } else {
    ctx.roundRect(-size * 0.27, torsoTop, size * 0.54, size * 0.56, size * 0.14);
  }
  ctx.fill();
  ctx.stroke();

  // Collar detail
  ctx.fillStyle = character.accent;
  ctx.beginPath();
  ctx.moveTo(-size * 0.1, torsoTop);
  ctx.lineTo(0, torsoTop + size * 0.16);
  ctx.lineTo(size * 0.1, torsoTop);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Arms
  const leftArmAngle =
    pose === 'cheer'
      ? 2.4 + Math.sin(t * 8) * 0.16
      : pose === 'hold'
      ? 1.05
      : pose === 'read'
      ? 0.6
      : pose === 'sad'
      ? 0.15
      : -walkCycle * 0.45 + 0.22;

  const rightArmAngle =
    pose === 'cheer'
      ? -2.4 - Math.sin(t * 8) * 0.16
      : pose === 'wave'
      ? -2.2 + Math.sin(t * 7) * 0.35
      : pose === 'hold'
      ? -1.05
      : pose === 'read'
      ? -0.6
      : pose === 'sad'
      ? -0.15
      : walkCycle * 0.45 - 0.22;

  // Left arm
  ctx.save();
  ctx.translate(-size * 0.26, torsoTop + size * 0.12);
  ctx.rotate(leftArmAngle);
  ctx.fillStyle = outfitColor;
  ctx.beginPath();
  ctx.roundRect(-size * 0.08, 0, size * 0.16, size * 0.38, size * 0.08);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = character.skin;
  ctx.beginPath();
  ctx.arc(0, size * 0.4, size * 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Right arm
  ctx.save();
  ctx.translate(size * 0.26, torsoTop + size * 0.12);
  ctx.rotate(rightArmAngle);
  ctx.fillStyle = outfitColor;
  ctx.beginPath();
  ctx.roundRect(-size * 0.08, 0, size * 0.16, size * 0.38, size * 0.08);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = character.skin;
  ctx.beginPath();
  ctx.arc(0, size * 0.4, size * 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Head
  const headTilt = pose === 'sad' ? 0.14 : Math.sin(t * 1.8) * 0.04;
  ctx.save();
  ctx.translate(0, headCenterY);
  ctx.rotate(headTilt);

  // Back hair bun for Mina
  if (character.hasScarf) {
    ctx.fillStyle = character.hair;
    ctx.beginPath();
    ctx.arc(-size * 0.28, size * 0.04, size * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Head circle
  ctx.fillStyle = character.skin;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Hair cap
  ctx.fillStyle = character.hair;
  ctx.beginPath();
  if (character.isElder) {
    ctx.arc(0, -size * 0.05, size * 0.3, Math.PI * 0.92, Math.PI * 2.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // White topi / skullcap for Dadu
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(0, -size * 0.12, size * 0.26, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (character.hasScarf) {
    ctx.arc(0, -size * 0.05, size * 0.31, Math.PI * 0.85, Math.PI * 2.15);
    ctx.quadraticCurveTo(size * 0.1, -size * 0.12, 0, -size * 0.06);
    ctx.quadraticCurveTo(-size * 0.16, -size * 0.1, -size * 0.3, size * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Small red bindi / tip
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.arc(0, -size * 0.02, size * 0.032, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.arc(0, -size * 0.05, size * 0.31, Math.PI * 0.9, Math.PI * 2.1);
    ctx.lineTo(size * 0.18, -size * 0.12);
    ctx.lineTo(0, -size * 0.06);
    ctx.lineTo(-size * 0.18, -size * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Cheeks
  ctx.fillStyle = 'rgba(244, 114, 182, 0.32)';
  ctx.beginPath();
  ctx.ellipse(-size * 0.16, size * 0.09, size * 0.06, size * 0.035, 0, 0, Math.PI * 2);
  ctx.ellipse(size * 0.16, size * 0.09, size * 0.06, size * 0.035, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes (blink periodically)
  const isBlinking = Math.sin(t * 1.1) > 0.97;
  ctx.fillStyle = outline;
  if (isBlinking || pose === 'sad') {
    ctx.beginPath();
    ctx.moveTo(-size * 0.15, size * 0.02);
    ctx.lineTo(-size * 0.07, size * 0.04);
    ctx.moveTo(size * 0.07, size * 0.04);
    ctx.lineTo(size * 0.15, size * 0.02);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(-size * 0.1, size * 0.02, size * 0.038, 0, Math.PI * 2);
    ctx.arc(size * 0.1, size * 0.02, size * 0.038, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glasses for Dadu
  if (character.hasGlasses) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = lw * 0.7;
    ctx.beginPath();
    ctx.arc(-size * 0.1, size * 0.02, size * 0.085, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(size * 0.1, size * 0.02, size * 0.085, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-size * 0.015, size * 0.02);
    ctx.lineTo(size * 0.015, size * 0.02);
    ctx.stroke();
  }

  // Mustache for Dadu
  if (character.hasMustache) {
    ctx.fillStyle = '#e5e7eb';
    ctx.strokeStyle = outline;
    ctx.lineWidth = lw * 0.55;
    ctx.beginPath();
    ctx.ellipse(-size * 0.06, size * 0.11, size * 0.08, size * 0.035, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(size * 0.06, size * 0.11, size * 0.08, size * 0.035, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Mouth with expressive voice-reactive lip-sync
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw * 0.75;
  const openAmt = Math.max(0, Math.min(1, talkAmount)) * Math.abs(Math.sin(t * 14));
  if (openAmt > 0.22 && pose !== 'sad') {
    ctx.fillStyle = '#be123c';
    ctx.beginPath();
    ctx.ellipse(0, size * 0.155, size * 0.075, size * (0.028 + openAmt * 0.055), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    if (pose === 'sad') {
      ctx.arc(0, size * 0.21, size * 0.08, Math.PI * 1.15, Math.PI * 1.85);
    } else if (pose === 'cheer') {
      ctx.fillStyle = '#be123c';
      ctx.arc(0, size * 0.13, size * 0.09, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.arc(0, size * 0.12, size * 0.08, Math.PI * 0.15, Math.PI * 0.85);
    }
    ctx.stroke();
  }

  // Sad tear drops
  if (pose === 'sad') {
    const tearY = ((t * 40) % 24) / 24;
    ctx.fillStyle = '#60a5fa';
    ctx.beginPath();
    ctx.arc(-size * 0.11, size * 0.07 + tearY * size * 0.16, size * 0.025, 0, Math.PI * 2);
    ctx.arc(size * 0.11, size * 0.07 + ((tearY + 0.5) % 1) * size * 0.16, size * 0.025, 0, Math.PI * 2);
    ctx.fill();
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
