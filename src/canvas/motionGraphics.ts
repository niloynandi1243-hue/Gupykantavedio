/**
 * Studio Motion Graphics Engine (inspired by Remotion motion design craft rules)
 * - No linear interpolation: damped spring() & clamped easing curves everywhere
 * - Entrances animate 2–3 properties together (opacity + translate + scale)
 * - Staggered offsets (3–6 frames @ 30fps)
 * - Exits exist and are faster than entrances (~10 frames vs ~20 frames)
 * - 5-layer stack: background mesh -> assets -> graphics/type -> color grade -> grain + vignette
 * - Idle elements breathe with gentle sine micro-motion
 * - All timings derived from FPS
 */

export const MOTION_FPS = 30;

export type SpringPreset = {
  stiffness: number;
  damping: number;
  mass: number;
};

export const MOTION_THEME = {
  fps: MOTION_FPS,
  frames: {
    enter: 20, // ~0.67s
    fastEnter: 12, // ~0.40s (for crisp subtitles / pills)
    exit: 10, // ~0.33s (faster than entrance)
    stagger: 4, // 4 frames (~0.13s) between staggered elements
    staggerTight: 3, // 3 frames (~0.10s) for words
    hold: 16,
    transition: 16, // ~0.53s
  },
  springs: {
    snappy: { stiffness: 260, damping: 22, mass: 0.9 } as SpringPreset,
    smooth: { stiffness: 170, damping: 24, mass: 1.0 } as SpringPreset,
    bouncy: { stiffness: 280, damping: 16, mass: 0.85 } as SpringPreset,
    gentle: { stiffness: 120, damping: 22, mass: 1.1 } as SpringPreset,
  },
  grain: {
    tileSize: 160,
    alpha: 0.042,
    fpsJitter: 12, // Shifts grain position at 12fps for organic film texture
  },
  vignette: {
    innerRadiusRatio: 0.36,
    outerRadiusRatio: 0.78,
    alphaCalm: 0.24,
    alphaDramatic: 0.44,
  },
  kenBurns: {
    startScale: 1.0,
    endScale: 1.08,
    panXRatio: 0.025,
    panYRatio: 0.018,
  },
  colors: {
    gradeWarmHi: 'rgba(254, 243, 199, 0.08)',
    gradeCoolLo: 'rgba(15, 23, 42, 0.14)',
    gradeSadCool: 'rgba(30, 58, 138, 0.18)',
    gradeLoveRose: 'rgba(244, 63, 94, 0.10)',
    gradeHappyGold: 'rgba(251, 191, 36, 0.09)',
    gradeSciTeal: 'rgba(14, 165, 233, 0.08)',
  },
} as const;

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeInCubic(t: number): number {
  const x = clamp01(t);
  return x * x * x;
}

export function easeOutExpo(t: number): number {
  const x = clamp01(t);
  return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

export function easeInOutQuart(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
}

/**
 * Clamped eased interpolation (never linear unless caller explicitly passes one).
 */
export function interpolateClamped(
  value: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number,
  easing: (t: number) => number = easeOutCubic
): number {
  if (inMax === inMin) return outMax;
  const raw = (value - inMin) / (inMax - inMin);
  const eased = easing(clamp01(raw));
  return outMin + (outMax - outMin) * eased;
}

/**
 * Analytical damped harmonic spring returning 0 -> 1 with realistic subtle overshoot.
 */
export function springProgress(
  elapsedSec: number,
  preset: SpringPreset = MOTION_THEME.springs.snappy,
  delaySec = 0
): number {
  const t = elapsedSec - delaySec;
  if (t <= 0) return 0;
  const { stiffness: k, damping: c, mass: m } = preset;
  const w0 = Math.sqrt(k / m);
  const zeta = c / (2 * Math.sqrt(k * m));

  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const env = Math.exp(-zeta * w0 * t);
    const val = 1 - env * (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t));
    return Math.max(0, Math.min(1.18, val));
  }
  const env = Math.exp(-w0 * t);
  return Math.max(0, Math.min(1, 1 - env * (1 + w0 * t)));
}

/**
 * Returns frame-based staggered delay in seconds.
 */
export function staggerDelaySec(
  index: number,
  offsetFrames: number = MOTION_THEME.frames.stagger
): number {
  return (index * offsetFrames) / MOTION_THEME.fps;
}

/**
 * Computes combined 2–3 property motion state (opacity, scale, translateY, breathe)
 * with spring entrance AND faster ~10-frame exit!
 */
export interface MotionTransformState {
  opacity: number;
  scale: number;
  offsetY: number;
  exitFactor: number; // 0 = fully visible, 1 = exited
  breatheY: number;
  breatheScale: number;
}

export function computeEnterExitMotion(
  elapsedSec: number,
  durationSec: number,
  opts?: {
    delayFrames?: number;
    enterFrames?: number;
    exitFrames?: number;
    slidePx?: number;
    startScale?: number;
    springPreset?: SpringPreset;
    enableBreathe?: boolean;
  }
): MotionTransformState {
  const fps = MOTION_THEME.fps;
  const delaySec = (opts?.delayFrames ?? 0) / fps;
  const exitDurSec = (opts?.exitFrames ?? MOTION_THEME.frames.exit) / fps;
  const slidePx = opts?.slidePx ?? 24;
  const startScale = opts?.startScale ?? 0.9;
  const preset = opts?.springPreset ?? MOTION_THEME.springs.snappy;

  const enterDurSec = (opts?.enterFrames ?? MOTION_THEME.frames.enter) / fps;
  const rawEnter = springProgress(elapsedSec, preset, delaySec);
  const clampedOpacityEnter = clamp01((elapsedSec - delaySec) / Math.max(0.08, enterDurSec * 0.55));
  const opacityEnter = easeOutCubic(clampedOpacityEnter);

  // Exit strictly in the final ~10 frames (faster than entrance!)
  const remaining = Math.max(0, durationSec - elapsedSec);
  const exitFactor =
    durationSec > exitDurSec * 1.6 && remaining < exitDurSec
      ? easeInCubic(1 - remaining / exitDurSec)
      : 0;

  const opacity = Math.max(0, Math.min(1, opacityEnter * (1 - exitFactor)));
  const scale = (startScale + (1 - startScale) * rawEnter) * (1 - exitFactor * 0.06);
  const offsetY = (1 - rawEnter) * slidePx - exitFactor * (slidePx * 0.65);

  // Gentle sine breathing for elements staying on screen >1.6s
  const idleActive = opts?.enableBreathe !== false && elapsedSec > 1.2 && exitFactor < 0.05;
  const breatheY = idleActive ? Math.sin((elapsedSec - 1.2) * 2.1) * 2.8 : 0;
  const breatheScale = idleActive ? 1 + Math.sin((elapsedSec - 1.2) * 1.6) * 0.008 : 1;

  return {
    opacity,
    scale: scale * breatheScale,
    offsetY: offsetY + breatheY,
    exitFactor,
    breatheY,
    breatheScale,
  };
}

/**
 * Ambient animated gradient mesh backdrop (Layer 1 — never a flat solid background).
 */
export function drawAnimatedBgMesh(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  baseTop: string,
  baseBottom: string,
  glowA: string,
  glowB: string
): void {
  ctx.save();
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0, baseTop);
  baseGrad.addColorStop(1, baseBottom);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  const cx1 = w * (0.28 + Math.sin(t * 0.55) * 0.14);
  const cy1 = h * (0.26 + Math.cos(t * 0.42) * 0.1);
  const r1 = Math.max(w, h) * 0.56;
  const g1 = ctx.createRadialGradient(cx1, cy1, 0, cx1, cy1, r1);
  g1.addColorStop(0, glowA);
  g1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, w, h);

  const cx2 = w * (0.76 + Math.cos(t * 0.48) * 0.13);
  const cy2 = h * (0.68 + Math.sin(t * 0.37) * 0.1);
  const r2 = Math.max(w, h) * 0.52;
  const g2 = ctx.createRadialGradient(cx2, cy2, 0, cx2, cy2, r2);
  g2.addColorStop(0, glowB);
  g2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/**
 * Deterministic cached film-grain tile (built once — zero per-frame pixel loop overhead!).
 */
let grainPatternCanvas: HTMLCanvasElement | null = null;

function getGrainTile(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (grainPatternCanvas) return grainPatternCanvas;
  const size = MOTION_THEME.grain.tileSize;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const gctx = canvas.getContext('2d');
  if (!gctx) return null;

  const img = gctx.createImageData(size, size);
  const data = img.data;
  // Deterministic PRNG (xorshift32) for clean organic monochrome grain
  let seed = 0x5f3759df;
  for (let i = 0; i < data.length; i += 4) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    const v = ((seed >>> 0) & 255);
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }
  gctx.putImageData(img, 0, 0);
  grainPatternCanvas = canvas;
  return canvas;
}

/**
 * Layer 5 — Subtle animated film grain + radial cinematic vignette on top of every frame.
 */
export function drawFilmGrainAndVignette(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  dramatic = false
): void {
  // Subtle organic grain jittered at 12fps
  const tile = getGrainTile();
  if (tile) {
    const jitterTick = Math.floor(t * MOTION_THEME.grain.fpsJitter);
    const ox = ((jitterTick * 37) % tile.width);
    const oy = ((jitterTick * 53) % tile.height);
    const pattern = ctx.createPattern(tile, 'repeat');
    if (pattern) {
      ctx.save();
      ctx.globalAlpha = MOTION_THEME.grain.alpha;
      ctx.translate(-ox, -oy);
      ctx.fillStyle = pattern;
      ctx.fillRect(ox, oy, w, h);
      ctx.restore();
    }
  }

  // Cinematic vignette framing
  ctx.save();
  const maxDim = Math.max(w, h);
  const vigAlpha = dramatic
    ? MOTION_THEME.vignette.alphaDramatic
    : MOTION_THEME.vignette.alphaCalm;
  const vig = ctx.createRadialGradient(
    w * 0.5,
    h * 0.48,
    maxDim * MOTION_THEME.vignette.innerRadiusRatio,
    w * 0.5,
    h * 0.5,
    maxDim * MOTION_THEME.vignette.outerRadiusRatio
  );
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, `rgba(9, 13, 24, ${vigAlpha})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/**
 * Layer 4 — Unified cinematic color grade tuned to emotion & scene mood.
 */
export function drawCinematicColorGrade(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  emotion: string | undefined,
  isScience: boolean
): void {
  ctx.save();
  // Gentle warm-highlight / cool-shadow split tone for cinema richness
  const split = ctx.createLinearGradient(0, 0, 0, h);
  split.addColorStop(0, MOTION_THEME.colors.gradeWarmHi);
  split.addColorStop(0.55, 'rgba(0,0,0,0)');
  split.addColorStop(1, MOTION_THEME.colors.gradeCoolLo);
  ctx.fillStyle = split;
  ctx.fillRect(0, 0, w, h);

  if (emotion === 'sad' || emotion === 'regret') {
    ctx.fillStyle = MOTION_THEME.colors.gradeSadCool;
    ctx.fillRect(0, 0, w, h);
  } else if (emotion === 'love') {
    ctx.fillStyle = MOTION_THEME.colors.gradeLoveRose;
    ctx.fillRect(0, 0, w, h);
  } else if (emotion === 'happy' || emotion === 'excited') {
    ctx.fillStyle = MOTION_THEME.colors.gradeHappyGold;
    ctx.fillRect(0, 0, w, h);
  } else if (isScience) {
    ctx.fillStyle = MOTION_THEME.colors.gradeSciTeal;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}
