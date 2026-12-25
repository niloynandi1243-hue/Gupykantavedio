import {
  CharacterConfig,
  CompareData,
  PostSettings,
  QuizData,
  StoryLine,
  ThemeConfig,
} from '../types';
import { CHARACTER_MAP } from '../data/themes';
import { drawScene, SCENE_META_MAP } from './scenes';
import {
  drawCharacter,
  drawCloud,
  drawCoCharacterCameo,
  drawHeart,
  drawSpeakingIndicatorBadge,
  drawSpeechBubble,
  drawStar,
  drawSunWithRays,
  fillSky,
  getOutlineWidth,
  getScale,
} from './drawHelpers';
import { sampleSpeechLevel } from '../utils/storyParser';
import {
  MOTION_THEME,
  clamp01,
  computeEnterExitMotion,
  drawAnimatedBgMesh,
  drawCinematicColorGrade,
  drawFilmGrainAndVignette,
  easeInOutQuart,
  easeOutCubic,
  interpolateClamped,
  springProgress,
  staggerDelaySec,
} from './motionGraphics';

export const INTRO_DURATION = 3.0;
export const QUIZ_DURATION = 4.2;
export const OUTRO_DURATION = 3.5;

export interface RenderFrameOptions {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  currentTime: number; // Position in FULL video timeline (including intro/quiz/outro)
  storyDuration: number;
  lines: StoryLine[];
  theme: ThemeConfig;
  defaultCharacter: CharacterConfig;
  postSettings: PostSettings;
  speechEnvelope?: number[];
  customImages?: Record<string, HTMLImageElement | null>;
}

export function getTimelineOffsets(
  postSettings: PostSettings,
  storyDuration: number
): { introDur: number; quizDur: number; outroDur: number; totalDuration: number } {
  const introDur = postSettings.showIntro && postSettings.title.trim() ? INTRO_DURATION : 0;
  const quizDur =
    postSettings.showQuiz &&
    postSettings.quiz?.question?.trim() &&
    Array.isArray(postSettings.quiz.options) &&
    postSettings.quiz.options.filter(Boolean).length >= 2 &&
    storyDuration > 0
      ? QUIZ_DURATION
      : 0;
  const outroDur = postSettings.showOutro && storyDuration > 0 ? OUTRO_DURATION : 0;
  return {
    introDur,
    quizDur,
    outroDur,
    totalDuration: introDur + Math.max(0, storyDuration) + quizDur + outroDur,
  };
}

let offscreenCanvas: HTMLCanvasElement | null = null;
let offscreenCtx: CanvasRenderingContext2D | null = null;

function getOffscreen(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') return null;
  if (!offscreenCanvas) {
    offscreenCanvas = document.createElement('canvas');
    offscreenCtx = offscreenCanvas.getContext('2d');
  }
  if (!offscreenCtx) return null;
  if (offscreenCanvas.width !== w || offscreenCanvas.height !== h) {
    offscreenCanvas.width = w;
    offscreenCanvas.height = h;
  }
  return { canvas: offscreenCanvas, ctx: offscreenCtx };
}

function breakLongToken(
  ctx: CanvasRenderingContext2D,
  token: string,
  maxWidth: number
): string[] {
  if (ctx.measureText(token).width <= maxWidth) return [token];
  const chars = Array.from(token);
  const parts: string[] = [];
  let buf = '';
  for (const ch of chars) {
    const next = buf + ch;
    if (buf && ctx.measureText(next).width > maxWidth) {
      parts.push(buf);
      buf = ch;
    } else {
      buf = next;
    }
  }
  if (buf) parts.push(buf);
  return parts;
}

function wrapTextSafely(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  if (ctx.measureText(cleaned).width <= maxWidth) return [cleaned];

  const rawWords = cleaned.split(/\s+/).filter(Boolean);
  const words = rawWords.flatMap((w) => breakLongToken(ctx, w, maxWidth));

  if (maxLines >= 2 && words.length >= 2) {
    let bestIdx = -1;
    let bestDiff = Infinity;
    for (let i = 1; i < words.length; i++) {
      const l1 = words.slice(0, i).join(' ');
      const l2 = words.slice(i).join(' ');
      const w1 = ctx.measureText(l1).width;
      const w2 = ctx.measureText(l2).width;
      if (w1 <= maxWidth && w2 <= maxWidth) {
        const diff = Math.abs(w1 - w2);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestIdx = i;
        }
      }
    }
    if (bestIdx !== -1) {
      return [
        words.slice(0, bestIdx).join(' '),
        words.slice(bestIdx).join(' '),
      ];
    }
  }

  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && ctx.measureText(candidate).width > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);

  if (lines.length <= maxLines) return lines;

  const kept = lines.slice(0, maxLines);
  const lastWords = kept[maxLines - 1].split(/\s+/).filter(Boolean);
  while (lastWords.length > 1 && ctx.measureText(`${lastWords.join(' ')}…`).width > maxWidth) {
    lastWords.pop();
  }
  kept[maxLines - 1] = `${lastWords.join(' ')}…`;
  return kept;
}

const EMOTION_ACCENT_COLOR: Record<string, string> = {
  calm: 'rgba(255, 255, 255, 0.22)',
  happy: 'rgba(253, 224, 71, 0.72)',
  sad: 'rgba(125, 211, 252, 0.65)',
  regret: 'rgba(196, 181, 253, 0.65)',
  excited: 'rgba(251, 146, 60, 0.85)',
  love: 'rgba(251, 113, 133, 0.78)',
  suspense: 'rgba(248, 113, 113, 0.6)',
  inspire: 'rgba(52, 211, 153, 0.75)',
};

function drawKaraokeSubtitle(
  ctx: CanvasRenderingContext2D,
  text: string,
  progress: number,
  w: number,
  h: number,
  theme: ThemeConfig,
  lineElapsed = 0.5,
  emotion?: string,
  lineDur = 4.0,
  useMotion = true
) {
  if (!text.trim()) return;

  const isPortrait = h > w;
  const maxBoxW = isPortrait ? w * 0.88 : w * 0.84;
  const padX = isPortrait ? 24 : 34;
  const padY = isPortrait ? 16 : 18;
  const innerMaxW = maxBoxW - padX * 2;
  let fontSize = isPortrait ? 34 : 38;
  const minFontSize = isPortrait ? 21 : 23;

  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  let wrappedLines: string[] = [];

  while (fontSize >= minFontSize) {
    ctx.font = `700 ${fontSize}px "Noto Sans Bengali", sans-serif`;
    const attempt = wrapTextSafely(ctx, text, innerMaxW, 2);
    const fitsAll =
      attempt.length <= 2 &&
      !attempt[attempt.length - 1]?.endsWith('…') &&
      attempt.every((l) => ctx.measureText(l).width <= innerMaxW);
    wrappedLines = attempt;
    if (fitsAll) break;
    fontSize -= 2;
  }

  if (wrappedLines.some((l) => l.endsWith('…') || ctx.measureText(l).width > innerMaxW)) {
    ctx.font = `700 ${minFontSize}px "Noto Sans Bengali", sans-serif`;
    fontSize = minFontSize;
    wrappedLines = wrapTextSafely(ctx, text, innerMaxW, 3);
  }

  const lineHeight = fontSize * 1.44;
  const lineWidths = wrappedLines.map((l) => ctx.measureText(l).width);
  const contentW = Math.min(innerMaxW, Math.max(...lineWidths, 80));
  const boxW = contentW + padX * 2;
  const boxH = wrappedLines.length * lineHeight + padY * 2;
  const boxX = (w - boxW) * 0.5;

  const bottomMargin = isPortrait ? h * 0.165 : h * 0.055;
  const boxY = Math.max(h * 0.08, h - bottomMargin - boxH);
  const radius = Math.min(24, boxH * 0.3);

  // Spring multi-property entrance (opacity + translateY + scale) & faster ~10-frame exit
  const motion = useMotion
    ? computeEnterExitMotion(lineElapsed, lineDur, {
        enterFrames: MOTION_THEME.frames.fastEnter,
        exitFrames: MOTION_THEME.frames.exit,
        slidePx: 18,
        startScale: 0.92,
        springPreset: MOTION_THEME.springs.snappy,
        enableBreathe: true,
      })
    : (() => {
        const enterP = clamp01(lineElapsed / 0.24);
        const easeOut = easeOutCubic(enterP);
        return {
          opacity: Math.max(0.25, easeOut),
          scale: 0.94 + 0.06 * easeOut,
          offsetY: (1 - easeOut) * 14,
          exitFactor: 0,
          breatheY: 0,
          breatheScale: 1,
        };
      })();

  ctx.translate(w * 0.5, boxY + boxH * 0.5 + motion.offsetY);
  ctx.scale(motion.scale, motion.scale);
  ctx.translate(-w * 0.5, -(boxY + boxH * 0.5));
  ctx.globalAlpha = motion.opacity;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.strokeStyle = EMOTION_ACCENT_COLOR[emotion ?? 'calm'] ?? 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = Math.max(2.2, w * 0.0026);
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, radius);
  ctx.fill();
  ctx.stroke();

  const totalTextWidth = lineWidths.reduce((a, b) => a + b, 0) || 1;
  const clampedProgress = Math.max(0, Math.min(1, progress));
  const filledDistance = clampedProgress * totalTextWidth;

  let cumulativeW = 0;
  wrappedLines.forEach((line, idx) => {
    const lw = lineWidths[idx];
    const startX = w * 0.5 - lw * 0.5;
    const centerY = boxY + padY + lineHeight * (idx + 0.5);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.fillText(line, startX, centerY);

    const lineFillW = Math.max(0, Math.min(lw, filledDistance - cumulativeW));
    if (lineFillW > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(
        startX - 2,
        centerY - lineHeight * 0.55,
        lineFillW + 4,
        lineHeight * 1.1
      );
      ctx.clip();
      ctx.fillStyle = theme.subtitleFill;
      ctx.fillText(line, startX, centerY);
      ctx.restore();
    }

    cumulativeW += lw;
  });

  ctx.restore();
}

/**
 * Viral Facebook Reels / YouTube Shorts style word-by-word pop-up subtitle.
 * Scales & glows the exact currently spoken word inside a vibrant pill highlight!
 */
function drawViralPopSubtitle(
  ctx: CanvasRenderingContext2D,
  text: string,
  progress: number,
  w: number,
  h: number,
  theme: ThemeConfig,
  lineElapsed: number,
  emotion?: string,
  lineDur = 4.0,
  useMotion = true
) {
  const cleaned = text.trim();
  if (!cleaned) return;
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return;

  const isPortrait = h > w;
  const s = getScale(w, h);
  const clampedP = Math.max(0, Math.min(0.9999, progress));
  const activeWordIdx = Math.min(words.length - 1, Math.floor(clampedP * words.length));

  // Show a crisp chunk of 3–4 words centered around the active word so text is HUGE & super readable on phones!
  const chunkSize = isPortrait ? 3 : 5;
  const chunkStart = Math.floor(activeWordIdx / chunkSize) * chunkSize;
  const visibleWords = words.slice(chunkStart, chunkStart + chunkSize);
  const localActive = activeWordIdx - chunkStart;

  const baseFont = Math.round((isPortrait ? 44 : 50) * Math.max(0.84, s));
  const maxRowW = isPortrait ? w * 0.88 : w * 0.84;

  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  let fontSize = baseFont;
  const gap = 16 * s;
  let widths: number[] = [];
  let totalW = 0;

  while (fontSize >= 26) {
    ctx.font = `800 ${fontSize}px "Noto Sans Bengali", sans-serif`;
    widths = visibleWords.map((word) => ctx.measureText(word).width);
    totalW = widths.reduce((a, b) => a + b, 0) + Math.max(0, visibleWords.length - 1) * gap;
    if (totalW <= maxRowW) break;
    fontSize -= 2;
  }

  const bottomMargin = isPortrait ? h * 0.19 : h * 0.09;
  const centerY = Math.max(h * 0.12, h - bottomMargin - fontSize * 0.6);

  // Subtle dark rounded backing capsule
  const padX = 28 * s;
  const padY = 18 * s;
  const boxW = Math.min(w * 0.92, totalW + padX * 2);
  const boxH = fontSize * 1.45 + padY * 1.4;
  const motion = useMotion
    ? computeEnterExitMotion(lineElapsed, lineDur, {
        enterFrames: MOTION_THEME.frames.fastEnter,
        exitFrames: MOTION_THEME.frames.exit,
        slidePx: 16,
        startScale: 0.9,
        springPreset: MOTION_THEME.springs.bouncy,
        enableBreathe: false,
      })
    : (() => {
        const enterP = clamp01(lineElapsed / 0.18);
        const ease = easeOutCubic(enterP);
        return {
          opacity: 1,
          scale: 0.92 + 0.08 * ease,
          offsetY: 0,
          exitFactor: 0,
          breatheY: 0,
          breatheScale: 1,
        };
      })();

  ctx.globalAlpha = motion.opacity;
  ctx.translate(w * 0.5, centerY + motion.offsetY);
  ctx.scale(motion.scale, motion.scale);
  ctx.translate(-w * 0.5, -centerY);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.strokeStyle = EMOTION_ACCENT_COLOR[emotion ?? 'calm'] ?? 'rgba(255,255,255,0.28)';
  ctx.lineWidth = Math.max(2.5, 3 * s);
  ctx.beginPath();
  ctx.roundRect((w - boxW) * 0.5, centerY - boxH * 0.5, boxW, boxH, 24 * s);
  ctx.fill();
  ctx.stroke();

  let cursorX = w * 0.5 - totalW * 0.5;
  visibleWords.forEach((word, i) => {
    const ww = widths[i];
    const wordCx = cursorX + ww * 0.5;
    const isAct = i === localActive;
    const wordSpring = useMotion
      ? springProgress(lineElapsed, MOTION_THEME.springs.snappy, staggerDelaySec(i, MOTION_THEME.frames.staggerTight))
      : 1;
    const wordPopY = useMotion ? (1 - wordSpring) * 10 * s : 0;

    ctx.save();
    ctx.translate(wordCx, centerY + wordPopY);
    if (useMotion) ctx.globalAlpha = Math.max(0.15, Math.min(1, wordSpring));
    if (isAct) {
      const actScale = useMotion ? 1.1 + 0.06 * Math.sin(clamp01((lineElapsed * 12) % Math.PI)) * 0.2 : 1.13;
      ctx.scale(actScale, actScale);
      ctx.fillStyle = theme.subtitleFill;
      ctx.beginPath();
      ctx.roundRect(-ww * 0.5 - 10 * s, -fontSize * 0.68, ww + 20 * s, fontSize * 1.36, 12 * s);
      ctx.fill();
      ctx.font = `800 ${fontSize}px "Noto Sans Bengali", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(word, 0, 2 * s);
    } else {
      ctx.font = `800 ${fontSize}px "Noto Sans Bengali", sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4 * s;
      ctx.lineJoin = 'round';
      ctx.strokeText(word, 0, 2 * s);
      ctx.fillStyle = i < localActive ? '#fef08a' : '#ffffff';
      ctx.fillText(word, 0, 2 * s);
    }
    ctx.restore();

    cursorX += ww + gap;
  });

  ctx.restore();
}

function drawKeyTermBadge(
  ctx: CanvasRenderingContext2D,
  term: string,
  w: number,
  h: number,
  lineElapsed: number,
  theme: ThemeConfig,
  stepLabel?: string,
  lineDur = 4.0,
  useMotion = true
) {
  const cleanedTerm = term.trim();
  const cleanedStep = (stepLabel ?? '').trim();
  if (!cleanedTerm && !cleanedStep) return;
  const s = getScale(w, h);
  const fontSize = Math.max(17, Math.round(22 * s));

  ctx.save();
  let cursorX = 22 * s;
  const by = 22 * s;
  const bh = 44 * s;

  if (cleanedStep) {
    const mStep = useMotion
      ? computeEnterExitMotion(lineElapsed, lineDur, {
          delayFrames: 0,
          enterFrames: MOTION_THEME.frames.fastEnter,
          exitFrames: MOTION_THEME.frames.exit,
          slidePx: 14,
          startScale: 0.85,
          springPreset: MOTION_THEME.springs.bouncy,
        })
      : { opacity: easeOutCubic(lineElapsed / 0.28), scale: 1, offsetY: 0, exitFactor: 0, breatheY: 0, breatheScale: 1 };
    ctx.font = `800 ${Math.max(15, Math.round(20 * s))}px "Noto Sans Bengali", sans-serif`;
    const sw = ctx.measureText(cleanedStep).width;
    const sbw = Math.min(w * 0.34, sw + 30 * s);
    ctx.save();
    ctx.globalAlpha = mStep.opacity;
    ctx.translate(cursorX + sbw * 0.5, by + bh * 0.5 + mStep.offsetY);
    ctx.scale(mStep.scale, mStep.scale);
    ctx.fillStyle = '#ea580c';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = Math.max(2.2, 2.6 * s);
    ctx.beginPath();
    ctx.roundRect(-sbw * 0.5, -bh * 0.5, sbw, bh, 14 * s);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cleanedStep, 0, bh * 0.02, sbw - 14 * s);
    ctx.restore();
    cursorX += sbw + 10 * s;
  }

  if (cleanedTerm) {
    const mTerm = useMotion
      ? computeEnterExitMotion(lineElapsed, lineDur, {
          delayFrames: cleanedStep ? MOTION_THEME.frames.stagger : 0,
          enterFrames: MOTION_THEME.frames.fastEnter,
          exitFrames: MOTION_THEME.frames.exit,
          slidePx: 14,
          startScale: 0.88,
          springPreset: MOTION_THEME.springs.snappy,
        })
      : { opacity: easeOutCubic(lineElapsed / 0.28), scale: 1, offsetY: 0, exitFactor: 0, breatheY: 0, breatheScale: 1 };
    ctx.font = `800 ${fontSize}px "Noto Sans Bengali", sans-serif`;
    const tw = ctx.measureText(cleanedTerm).width;
    const maxW = Math.max(120 * s, w * 0.68 - cursorX);
    const bw = Math.min(maxW, tw + 40 * s);

    ctx.save();
    ctx.globalAlpha = mTerm.opacity;
    ctx.translate(cursorX + bw * 0.5, by + bh * 0.5 + mTerm.offsetY);
    ctx.scale(mTerm.scale, mTerm.scale);
    ctx.fillStyle = '#0f766e';
    ctx.strokeStyle = theme.subtitleFill;
    ctx.lineWidth = Math.max(2.4, 2.8 * s);
    ctx.beginPath();
    ctx.roundRect(-bw * 0.5, -bh * 0.5, bw, bh, 14 * s);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cleanedTerm, 0, bh * 0.02, bw - 18 * s);
    ctx.restore();
  }
  ctx.restore();
}

function drawMoodGrade(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  emotion: string | undefined,
  isScience: boolean
) {
  ctx.save();
  if (emotion === 'sad' || emotion === 'regret') {
    ctx.fillStyle = 'rgba(30, 58, 138, 0.14)';
    ctx.fillRect(0, 0, w, h);
  } else if (emotion === 'suspense') {
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.45, Math.min(w, h) * 0.22, w * 0.5, h * 0.5, Math.max(w, h) * 0.68);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(15, 23, 42, 0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  } else if (emotion === 'love') {
    ctx.fillStyle = 'rgba(244, 63, 94, 0.08)';
    ctx.fillRect(0, 0, w, h);
  } else if (emotion === 'happy' || emotion === 'excited') {
    ctx.fillStyle = 'rgba(251, 191, 36, 0.06)';
    ctx.fillRect(0, 0, w, h);
  } else if (isScience) {
    ctx.fillStyle = 'rgba(14, 165, 233, 0.05)';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

function drawTopProgressBar(
  ctx: CanvasRenderingContext2D,
  progress: number,
  w: number,
  h: number,
  theme: ThemeConfig
) {
  const barH = Math.max(6, Math.round(h * 0.011));
  const p = Math.max(0, Math.min(1, progress));

  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.fillRect(0, 0, w, barH);

  ctx.fillStyle = theme.progressBar;
  ctx.fillRect(0, 0, w * p, barH);

  if (p > 0.005) {
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.7;
    ctx.fillRect(Math.max(0, w * p - 6), 0, 6, barH);
  }
  ctx.restore();
}

function drawWatermark(
  ctx: CanvasRenderingContext2D,
  channelName: string,
  w: number,
  h: number
) {
  const cleaned = channelName.trim();
  if (!cleaned) return;
  const s = getScale(w, h);
  const fontSize = Math.max(16, Math.round(22 * s));
  ctx.save();
  ctx.font = `700 ${fontSize}px "Noto Sans Bengali", sans-serif`;
  const tw = ctx.measureText(cleaned).width;
  const padX = 16 * s;
  const bh = 38 * s;
  const bw = tw + padX * 2;
  const bx = w - bw - 22 * s;
  const by = 22 * s;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = Math.max(1.5, 2 * s);
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, bh * 0.5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cleaned, bx + bw * 0.5, by + bh * 0.52);
  ctx.restore();
}

/**
 * Animated Intro Title Card
 */
function drawIntroCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  title: string,
  hookText: string,
  channelName: string,
  theme: ThemeConfig,
  character: CharacterConfig,
  useMotion = true
) {
  const s = getScale(w, h);
  const lw = getOutlineWidth(w, h);
  const o = theme.outline;
  const isPortrait = h > w;

  if (useMotion) {
    drawAnimatedBgMesh(
      ctx,
      w,
      h,
      t,
      theme.skyTop,
      theme.skyBottom,
      'rgba(253, 224, 71, 0.24)',
      'rgba(56, 189, 248, 0.18)'
    );
  } else {
    fillSky(ctx, w, h, theme.skyTop, theme.skyBottom);
  }
  drawSunWithRays(ctx, w * 0.5, h * 0.34, 92 * s, t, theme.sun, o, lw, 14);
  drawCloud(ctx, w * 0.16 + Math.sin(t) * 18 * s, h * 0.2, 52 * s, '#fff', o, lw);
  drawCloud(ctx, w * 0.84 - Math.sin(t * 0.9) * 18 * s, h * 0.22, 48 * s, '#fff', o, lw);

  for (let i = 0; i < 10; i++) {
    const ang = (i * Math.PI * 2) / 10 + t * 0.35;
    drawStar(
      ctx,
      w * 0.5 + Math.cos(ang) * (isPortrait ? 240 : 380) * s,
      h * 0.38 + Math.sin(ang) * (isPortrait ? 190 : 180) * s,
      (8 + (i % 3) * 5) * s,
      '#fde047',
      t
    );
  }

  const hasHook = Boolean(hookText.trim());
  const headline = hasHook ? hookText.trim() : title.trim();
  const cardMotion = useMotion
    ? computeEnterExitMotion(t, INTRO_DURATION, {
        delayFrames: 2,
        enterFrames: MOTION_THEME.frames.enter,
        exitFrames: MOTION_THEME.frames.exit,
        slidePx: 28,
        startScale: 0.82,
        springPreset: MOTION_THEME.springs.bouncy,
      })
    : (() => {
        const pop = Math.min(1, t / 0.38);
        const ease = easeOutCubic(pop);
        return { opacity: ease, scale: 0.84 + 0.16 * ease, offsetY: 0, exitFactor: 0, breatheY: 0, breatheScale: 1 };
      })();

  ctx.save();
  ctx.translate(w * 0.5, h * (isPortrait ? 0.38 : 0.4) + cardMotion.offsetY);
  ctx.scale(cardMotion.scale, cardMotion.scale);
  ctx.globalAlpha = cardMotion.opacity;

  const fontSize = Math.round((isPortrait ? 52 : 62) * Math.max(0.84, s));
  ctx.font = `800 ${fontSize}px "Noto Sans Bengali", sans-serif`;
  const lines = wrapTextSafely(ctx, headline, w * 0.82, 2);
  const lineH = fontSize * 1.32;
  const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width), 240 * s);
  const boxW = Math.min(w * 0.9, maxW + 76 * s);
  const boxH = lines.length * lineH + 62 * s;

  ctx.fillStyle = hasHook ? 'rgba(15, 23, 42, 0.92)' : 'rgba(15, 23, 42, 0.86)';
  ctx.strokeStyle = hasHook ? '#fb923c' : theme.sun;
  ctx.lineWidth = lw * 1.7;
  ctx.beginPath();
  ctx.roundRect(-boxW * 0.5, -boxH * 0.5, boxW, boxH, 32 * s);
  ctx.fill();
  ctx.stroke();

  if (hasHook) {
    // High-contrast Reels hook ribbon above card!
    const tagFont = Math.round(22 * s);
    ctx.font = `800 ${tagFont}px "Noto Sans Bengali", sans-serif`;
    const tagTxt = title.trim() || 'জানেন কি?';
    const tw = Math.min(boxW * 0.85, ctx.measureText(tagTxt).width + 38 * s);
    const th = 40 * s;
    ctx.fillStyle = '#e11d48';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.roundRect(-tw * 0.5, -boxH * 0.5 - th * 0.55, tw, th, 20 * s);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagTxt, 0, -boxH * 0.5 - th * 0.05, tw - 18 * s);
  }

  ctx.font = `800 ${fontSize}px "Noto Sans Bengali", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme.subtitleFill;
  lines.forEach((line, idx) => {
    const y = (idx - (lines.length - 1) * 0.5) * lineH;
    ctx.fillText(line, 0, y);
  });

  if (channelName.trim()) {
    ctx.font = `700 ${Math.round(24 * s)}px "Noto Sans Bengali", sans-serif`;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(`— ${channelName.trim()} —`, 0, boxH * 0.5 + 34 * s);
  }
  ctx.restore();

  drawCharacter(
    ctx,
    w * 0.5,
    h * (isPortrait ? 0.84 : 0.89),
    (isPortrait ? 138 : 124) * s,
    character,
    hasHook ? 'point' : 'wave',
    t,
    o,
    lw,
    false,
    undefined,
    0.4,
    hasHook ? 'excited' : 'happy'
  );
}

/**
 * Animated Outro CTA Card
 */
function drawOutroCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  outroText: string,
  channelName: string,
  theme: ThemeConfig,
  useMotion = true
) {
  const s = getScale(w, h);
  const lw = getOutlineWidth(w, h);
  const o = theme.outline;
  const isPortrait = h > w;

  if (useMotion) {
    drawAnimatedBgMesh(
      ctx,
      w,
      h,
      t,
      '#1e1b4b',
      '#831843',
      'rgba(244, 114, 182, 0.24)',
      'rgba(129, 140, 248, 0.22)'
    );
  } else {
    fillSky(ctx, w, h, '#1e1b4b', '#831843');
  }

  for (let i = 0; i < 12; i++) {
    const hx = ((i * 97 * s + w * 0.08) % (w * 0.9)) + w * 0.05;
    const hy = h - ((t * (45 + (i % 4) * 16) + i * 95) % (h + 60));
    drawHeart(ctx, hx, hy, (14 + (i % 3) * 6) * s, i % 2 === 0 ? '#fb7185' : '#fde047', o, lw * 0.6);
  }

  const cardMotion = useMotion
    ? computeEnterExitMotion(t, OUTRO_DURATION, {
        delayFrames: 0,
        enterFrames: MOTION_THEME.frames.enter,
        exitFrames: MOTION_THEME.frames.exit,
        slidePx: 26,
        startScale: 0.85,
        springPreset: MOTION_THEME.springs.bouncy,
      })
    : (() => {
        const pop = Math.min(1, t / 0.45);
        const ease = easeOutCubic(pop);
        return { opacity: 1, scale: 0.88 + 0.12 * ease, offsetY: 0, exitFactor: 0, breatheY: 0, breatheScale: 1 };
      })();

  ctx.save();
  ctx.globalAlpha = cardMotion.opacity;
  ctx.translate(w * 0.5, h * (isPortrait ? 0.34 : 0.36) + cardMotion.offsetY);
  ctx.scale(cardMotion.scale, cardMotion.scale);

  const fontSize = Math.round((isPortrait ? 40 : 46) * Math.max(0.85, s));
  ctx.font = `800 ${fontSize}px "Noto Sans Bengali", sans-serif`;
  const lines = wrapTextSafely(
    ctx,
    outroText.trim() || 'ভালো লাগলে লাইক, শেয়ার ও ফলো করুন!',
    w * 0.78,
    2
  );
  const lineH = fontSize * 1.38;
  const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width), 240 * s);
  const boxW = Math.min(w * 0.88, maxW + 68 * s);
  const boxH = lines.length * lineH + 64 * s;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.strokeStyle = o;
  ctx.lineWidth = lw * 1.4;
  ctx.beginPath();
  ctx.roundRect(-boxW * 0.5, -boxH * 0.5, boxW, boxH, 32 * s);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0f172a';
  lines.forEach((line, idx) => {
    const y = (idx - (lines.length - 1) * 0.5) * lineH;
    ctx.fillText(line, 0, y);
  });

  if (channelName.trim()) {
    ctx.font = `700 ${Math.round(24 * s)}px "Noto Sans Bengali", sans-serif`;
    ctx.fillStyle = '#fde047';
    ctx.fillText(channelName.trim(), 0, boxH * 0.5 + 36 * s);
  }
  ctx.restore();

  // All 3 cartoon friends cheering together with staggered spring entrances!
  const baseY = h * (isPortrait ? 0.84 : 0.88);
  const cs = (isPortrait ? 104 : 112) * s;
  const offM = useMotion ? (1 - springProgress(t, MOTION_THEME.springs.bouncy, staggerDelaySec(0, 5))) * 56 * s : 0;
  const offR = useMotion ? (1 - springProgress(t, MOTION_THEME.springs.bouncy, staggerDelaySec(1, 5))) * 56 * s : 0;
  const offD = useMotion ? (1 - springProgress(t, MOTION_THEME.springs.bouncy, staggerDelaySec(2, 5))) * 56 * s : 0;
  drawCharacter(ctx, w * 0.3, baseY + offM, cs, CHARACTER_MAP.mina, 'cheer', t + 0.3, o, lw);
  drawCharacter(ctx, w * 0.5, baseY + 6 * s + offR, cs * 1.08, CHARACTER_MAP.rafi, 'cheer', t, o, lw);
  drawCharacter(ctx, w * 0.7, baseY + offD, cs, CHARACTER_MAP.dadu, 'cheer', t + 0.6, o, lw);
}

/**
 * Animated Comparison / Before–After Split-Screen Overlay Card
 */
function drawCompareOverlay(
  ctx: CanvasRenderingContext2D,
  compare: CompareData,
  w: number,
  h: number,
  lineElapsed: number,
  lineDur = 4.0,
  useMotion = true
) {
  const s = getScale(w, h);
  const isPortrait = h > w;
  const gap = 16 * s;
  const totalW = isPortrait ? w * 0.9 : w * 0.66;
  const cardW = (totalW - gap) * 0.5;
  const cardH = (isPortrait ? 132 : 122) * s;
  const startX = (w - totalW) * 0.5;
  const cardY = isPortrait ? h * 0.24 : h * 0.16;

  ctx.save();

  const drawSide = (
    x: number,
    title: string,
    body: string,
    bg: string,
    border: string,
    badge: string,
    slideDir: number,
    staggerIdx: number
  ) => {
    const m = useMotion
      ? computeEnterExitMotion(lineElapsed, lineDur, {
          delayFrames: staggerIdx * MOTION_THEME.frames.stagger,
          enterFrames: MOTION_THEME.frames.enter,
          exitFrames: MOTION_THEME.frames.exit,
          slidePx: 22,
          startScale: 0.9,
          springPreset: MOTION_THEME.springs.snappy,
        })
      : { opacity: easeOutCubic(lineElapsed / 0.35), scale: 1, offsetY: 0, exitFactor: 0, breatheY: 0, breatheScale: 1 };
    const sx = x + slideDir * (1 - clamp01(m.opacity)) * 56 * s;
    ctx.save();
    ctx.globalAlpha = m.opacity;
    ctx.translate(sx + cardW * 0.5, cardY + cardH * 0.5 + m.offsetY);
    ctx.scale(m.scale, m.scale);
    ctx.translate(-(sx + cardW * 0.5), -(cardY + cardH * 0.5));
    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = Math.max(2.5, 3.2 * s);
    ctx.beginPath();
    ctx.roundRect(sx, cardY, cardW, cardH, 20 * s);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = border;
    ctx.beginPath();
    ctx.roundRect(sx + 12 * s, cardY + 12 * s, cardW - 24 * s, 32 * s, 10 * s);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.max(14, Math.round(18 * s))}px "Noto Sans Bengali", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${badge} ${title}`, sx + cardW * 0.5, cardY + 29 * s, cardW - 32 * s);

    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 ${Math.max(14, Math.round(19 * s))}px "Noto Sans Bengali", sans-serif`;
    const bodyLines = wrapTextSafely(ctx, body, cardW - 28 * s, 2);
    const lh = Math.max(20, 26 * s);
    bodyLines.forEach((ln, idx) => {
      const ly = cardY + 78 * s + (idx - (bodyLines.length - 1) * 0.5) * lh;
      ctx.fillText(ln, sx + cardW * 0.5, ly, cardW - 24 * s);
    });
    ctx.restore();
  };

  drawSide(
    startX,
    compare.leftTitle || 'আগে / ছাড়া',
    compare.leftText,
    'rgba(127, 29, 29, 0.9)',
    '#f43f5e',
    '✕',
    -1,
    0
  );
  drawSide(
    startX + cardW + gap,
    compare.rightTitle || 'পরে / সমাধান',
    compare.rightText,
    'rgba(6, 78, 59, 0.92)',
    '#10b981',
    '✓',
    1,
    1
  );

  // Center VS pill with bouncy staggered spring entrance
  const vsM = useMotion
    ? computeEnterExitMotion(lineElapsed, lineDur, {
        delayFrames: 2 * MOTION_THEME.frames.stagger,
        enterFrames: MOTION_THEME.frames.fastEnter,
        exitFrames: MOTION_THEME.frames.exit,
        slidePx: 0,
        startScale: 0.4,
        springPreset: MOTION_THEME.springs.bouncy,
      })
    : { opacity: 1, scale: 1, offsetY: 0, exitFactor: 0, breatheY: 0, breatheScale: 1 };
  const vx = startX + cardW + gap * 0.5;
  const vy = cardY + cardH * 0.5;
  ctx.save();
  ctx.globalAlpha = vsM.opacity;
  ctx.translate(vx, vy + vsM.offsetY);
  ctx.scale(vsM.scale, vsM.scale);
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(2, 2.5 * s);
  ctx.beginPath();
  ctx.arc(0, 0, 20 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.font = `900 ${Math.max(12, Math.round(15 * s))}px "Noto Sans Bengali", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VS', 0, 1);
  ctx.restore();

  ctx.restore();
}

/**
 * Animated Step Flow-Chart Overlay lighting up each step in sequence!
 */
function drawFlowChartOverlay(
  ctx: CanvasRenderingContext2D,
  steps: string[],
  w: number,
  h: number,
  lineProgress: number,
  lineElapsed = 0.5,
  lineDur = 4.0,
  useMotion = true
) {
  const cleanSteps = steps.map((st) => st.trim()).filter(Boolean).slice(0, 4);
  if (cleanSteps.length < 2) return;
  const s = getScale(w, h);
  const isPortrait = h > w;
  const activeStep = Math.min(cleanSteps.length - 1, Math.floor(lineProgress * cleanSteps.length));

  const maxTotalW = isPortrait ? w * 0.92 : w * 0.78;
  const arrowW = 28 * s;
  const pillW = (maxTotalW - arrowW * (cleanSteps.length - 1)) / cleanSteps.length;
  const pillH = 48 * s;
  const startX = (w - maxTotalW) * 0.5;
  const barY = isPortrait ? h * 0.25 : h * 0.14;

  ctx.save();
  cleanSteps.forEach((step, idx) => {
    const px = startX + idx * (pillW + arrowW);
    const isLit = idx <= activeStep;
    const isCurrent = idx === activeStep;
    const m = useMotion
      ? computeEnterExitMotion(lineElapsed, lineDur, {
          delayFrames: idx * MOTION_THEME.frames.stagger,
          enterFrames: MOTION_THEME.frames.fastEnter,
          exitFrames: MOTION_THEME.frames.exit,
          slidePx: 18,
          startScale: 0.84,
          springPreset: MOTION_THEME.springs.snappy,
        })
      : { opacity: 1, scale: 1, offsetY: 0, exitFactor: 0, breatheY: 0, breatheScale: 1 };

    ctx.save();
    ctx.globalAlpha = m.opacity;
    ctx.translate(px + pillW * 0.5, barY + pillH * 0.5 + m.offsetY);
    const currentBoost = isCurrent && useMotion ? 1.05 : 1.0;
    ctx.scale(m.scale * currentBoost, m.scale * currentBoost);

    ctx.fillStyle = isCurrent
      ? '#f59e0b'
      : isLit
      ? '#0f766e'
      : 'rgba(15, 23, 42, 0.76)';
    ctx.strokeStyle = isCurrent ? '#fef08a' : isLit ? '#5eead4' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = Math.max(2, (isCurrent ? 3 : 2) * s);
    ctx.beginPath();
    ctx.roundRect(-pillW * 0.5, -pillH * 0.5, pillW, pillH, 14 * s);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isCurrent ? '#0f172a' : '#ffffff';
    ctx.font = `800 ${Math.max(13, Math.round(17 * s))}px "Noto Sans Bengali", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(step, 0, pillH * 0.02, pillW - 14 * s);
    ctx.restore();

    if (idx < cleanSteps.length - 1) {
      const ax = px + pillW + arrowW * 0.5;
      const ay = barY + pillH * 0.5;
      ctx.save();
      ctx.globalAlpha = m.opacity;
      ctx.fillStyle = idx < activeStep ? '#fde047' : 'rgba(255,255,255,0.6)';
      ctx.font = `900 ${Math.max(15, Math.round(22 * s))}px sans-serif`;
      ctx.fillText('→', ax, ay + 1);
      ctx.restore();
    }
  });
  ctx.restore();
}

/**
 * Framed Picture-in-Picture real photo overlay (user's own farm/cow/lab image!).
 */
function drawCustomPhotoCard(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  lineElapsed: number,
  lineProgress: number,
  hasCameo: boolean,
  lineDur = 4.0,
  useMotion = true
) {
  if (!img.complete || img.naturalWidth === 0) return;
  const s = getScale(w, h);
  const isPortrait = h > w;
  const m = useMotion
    ? computeEnterExitMotion(lineElapsed, lineDur, {
        enterFrames: MOTION_THEME.frames.enter,
        exitFrames: MOTION_THEME.frames.exit,
        slidePx: 26,
        startScale: 0.88,
        springPreset: MOTION_THEME.springs.smooth,
      })
    : (() => {
        const enter = clamp01(lineElapsed / 0.32);
        const ease = easeOutCubic(enter);
        return { opacity: ease, scale: 1, offsetY: (1 - ease) * -28 * s, exitFactor: 0, breatheY: 0, breatheScale: 1 };
      })();

  const boxW = isPortrait ? w * 0.62 : w * 0.34;
  const boxH = boxW * 0.68;
  const boxX = isPortrait ? (w - boxW) * 0.5 : hasCameo ? w * 0.08 : w * 0.58;
  const boxY = isPortrait ? h * 0.21 : h * 0.17;

  ctx.save();
  ctx.globalAlpha = m.opacity;
  ctx.translate(boxX + boxW * 0.5, boxY + boxH * 0.5 + m.offsetY);
  ctx.scale(m.scale, m.scale);
  ctx.translate(-(boxX + boxW * 0.5), -(boxY + boxH * 0.5));

  // Soft shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.beginPath();
  ctx.roundRect(boxX + 6 * s, boxY + 8 * s, boxW, boxH, 20 * s);
  ctx.fill();

  // Clip & draw image with true eased Ken Burns (scale 1.0 -> 1.08 + gentle pan!)
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, 18 * s);
  ctx.clip();

  const imgRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = boxW / boxH;
  let dw = boxW;
  let dh = boxH;
  if (imgRatio > boxRatio) {
    dh = boxH;
    dw = boxH * imgRatio;
  } else {
    dw = boxW;
    dh = boxW / imgRatio;
  }
  const zoom = interpolateClamped(
    lineProgress,
    0,
    1,
    MOTION_THEME.kenBurns.startScale,
    MOTION_THEME.kenBurns.endScale,
    easeInOutQuart
  );
  const panX = useMotion
    ? interpolateClamped(lineProgress, 0, 1, -boxW * MOTION_THEME.kenBurns.panXRatio, boxW * MOTION_THEME.kenBurns.panXRatio, easeInOutQuart)
    : 0;
  const panY = useMotion
    ? interpolateClamped(lineProgress, 0, 1, -boxH * MOTION_THEME.kenBurns.panYRatio, boxH * MOTION_THEME.kenBurns.panYRatio, easeInOutQuart)
    : 0;
  dw *= zoom;
  dh *= zoom;
  ctx.drawImage(img, boxX + (boxW - dw) * 0.5 + panX, boxY + (boxH - dh) * 0.5 + panY, dw, dh);
  ctx.restore();

  // Crisp white border frame
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(3, 5 * s);
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, 18 * s);
  ctx.stroke();

  // Small top pill label
  ctx.fillStyle = '#0f766e';
  ctx.beginPath();
  ctx.roundRect(boxX + 12 * s, boxY + 12 * s, 96 * s, 26 * s, 13 * s);
  ctx.fill();
  ctx.fillStyle = '#fef08a';
  ctx.font = `800 ${Math.max(11, Math.round(14 * s))}px "Noto Sans Bengali", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('বাস্তব চিত্র', boxX + 60 * s, boxY + 26 * s);

  ctx.restore();
}

/**
 * Interactive 1-Question Quiz End-Card (boosts Facebook/YouTube comments & retention!).
 */
function drawQuizCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  quiz: QuizData,
  theme: ThemeConfig,
  useMotion = true
) {
  const s = getScale(w, h);
  const lw = getOutlineWidth(w, h);
  const isPortrait = h > w;
  const reveal = t >= 2.55;
  const countdownP = Math.max(0, Math.min(1, t / 2.55));

  if (useMotion) {
    drawAnimatedBgMesh(
      ctx,
      w,
      h,
      t,
      '#0f172a',
      '#0f766e',
      'rgba(250, 204, 21, 0.18)',
      'rgba(45, 212, 191, 0.22)'
    );
  } else {
    fillSky(ctx, w, h, '#0f172a', '#0f766e');
  }

  for (let i = 0; i < 8; i++) {
    drawStar(
      ctx,
      ((i * 137 + 40) % Math.max(100, w - 40)) + 20,
      ((i * 89 + 30) % Math.max(100, h - 80)) + 30,
      (7 + (i % 3) * 4) * s,
      reveal ? '#4ade80' : '#fde047',
      t * 1.1 + i
    );
  }

  // Top quiz badge
  const pillW = 240 * s;
  const pillH = 44 * s;
  ctx.fillStyle = '#f59e0b';
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.roundRect((w - pillW) * 0.5, h * 0.1, pillW, pillH, 22 * s);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = `900 ${Math.round(24 * s)}px "Noto Sans Bengali", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(reveal ? 'সঠিক উত্তর!' : 'কুইজ চ্যালেঞ্জ!', w * 0.5, h * 0.1 + pillH * 0.52);

  // Question box
  const qSize = Math.round((isPortrait ? 34 : 38) * Math.max(0.84, s));
  ctx.font = `800 ${qSize}px "Noto Sans Bengali", sans-serif`;
  const qLines = wrapTextSafely(ctx, quiz.question, w * 0.84, 2);
  const qY = h * (isPortrait ? 0.28 : 0.28);
  ctx.fillStyle = '#ffffff';
  qLines.forEach((ln, i) => {
    ctx.fillText(ln, w * 0.5, qY + (i - (qLines.length - 1) * 0.5) * qSize * 1.35);
  });

  // Answer options
  const opts = quiz.options.filter(Boolean).slice(0, 3);
  const letters = ['ক', 'খ', 'গ'];
  const optW = Math.min(w * 0.84, 680 * s);
  const optH = (isPortrait ? 66 : 62) * s;
  const optGap = 16 * s;
  const firstY = h * (isPortrait ? 0.43 : 0.44);

  opts.forEach((opt, i) => {
    const oy = firstY + i * (optH + optGap);
    const ox = (w - optW) * 0.5;
    const isCorrect = i === quiz.correctIndex;
    const mOpt = useMotion
      ? computeEnterExitMotion(t, QUIZ_DURATION, {
          delayFrames: (i + 1) * MOTION_THEME.frames.stagger,
          enterFrames: MOTION_THEME.frames.fastEnter,
          exitFrames: MOTION_THEME.frames.exit,
          slidePx: 22,
          startScale: 0.9,
          springPreset: MOTION_THEME.springs.snappy,
          enableBreathe: false,
        })
      : { opacity: 1, scale: 1, offsetY: 0, exitFactor: 0, breatheY: 0, breatheScale: 1 };

    ctx.save();
    ctx.globalAlpha = mOpt.opacity;
    ctx.translate(ox + optW * 0.5, oy + optH * 0.5 + mOpt.offsetY);
    const revealPop = reveal && isCorrect && useMotion ? 1.04 : 1.0;
    ctx.scale(mOpt.scale * revealPop, mOpt.scale * revealPop);
    ctx.translate(-(ox + optW * 0.5), -(oy + optH * 0.5));

    ctx.fillStyle = reveal
      ? isCorrect
        ? '#16a34a'
        : 'rgba(15, 23, 42, 0.55)'
      : 'rgba(255, 255, 255, 0.94)';
    ctx.strokeStyle = reveal
      ? isCorrect
        ? '#fde047'
        : 'rgba(255,255,255,0.2)'
      : theme.outline;
    ctx.lineWidth = Math.max(2.5, (reveal && isCorrect ? 4 : 2.5) * s);
    ctx.beginPath();
    ctx.roundRect(ox, oy, optW, optH, 18 * s);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = reveal ? (isCorrect ? '#ffffff' : 'rgba(255,255,255,0.55)') : '#0f172a';
    ctx.font = `800 ${Math.round((isPortrait ? 24 : 26) * s)}px "Noto Sans Bengali", sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(
      `${letters[i] ?? i + 1})  ${opt}`,
      ox + 26 * s,
      oy + optH * 0.52,
      optW - 76 * s
    );

    if (reveal && isCorrect) {
      ctx.fillStyle = '#fde047';
      ctx.textAlign = 'right';
      ctx.fillText('✓', ox + optW - 22 * s, oy + optH * 0.52);
    }
    ctx.restore();
  });

  // Countdown bar at bottom
  const barW = Math.min(w * 0.72, 540 * s);
  const barH = 12 * s;
  const barX = (w - barW) * 0.5;
  const barY = h * 0.84;
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 6 * s);
  ctx.fill();

  ctx.fillStyle = reveal ? '#4ade80' : '#facc15';
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW * (reveal ? 1 : 1 - countdownP), barH, 6 * s);
  ctx.fill();

  ctx.fillStyle = '#e2e8f0';
  ctx.font = `700 ${Math.round(20 * s)}px "Noto Sans Bengali", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('কমেন্টে আপনার উত্তর লিখুন!', w * 0.5, h * 0.91);
}

type TransitionStyle = 'crossfade' | 'zoom_through' | 'slide_left' | 'warm_flash';
const TRANSITIONS: TransitionStyle[] = ['crossfade', 'zoom_through', 'slide_left', 'warm_flash'];

function drawAtmosphereParticles(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  emotion: string | undefined
) {
  const mode = emotion ?? 'calm';
  const count = mode === 'excited' || mode === 'happy' ? 14 : mode === 'love' ? 10 : 9;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const seed = i * 97.31 + 13.7;
    const speed = mode === 'excited' ? 0.14 : mode === 'sad' || mode === 'regret' ? 0.05 : 0.08;
    const px = ((Math.sin(seed * 1.1) * 0.5 + 0.5) * w + Math.sin(t * 0.65 + seed) * 26 + w) % w;
    const pyRaw = ((Math.cos(seed * 0.8) * 0.5 + 0.5) * h - (t * speed * h * (0.65 + (i % 4) * 0.15))) % h;
    const py = mode === 'sad' || mode === 'regret' ? (h - ((pyRaw + h) % h)) : (pyRaw + h) % h;
    const alpha = 0.22 + 0.16 * Math.sin(t * 2.2 + seed);

    if (mode === 'love') {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(t * 0.9 + seed);
      ctx.fillStyle = `rgba(251, 113, 133, ${alpha + 0.14})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 7, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (mode === 'excited' || mode === 'happy') {
      ctx.fillStyle =
        i % 2 === 0
          ? `rgba(253, 224, 71, ${alpha + 0.2})`
          : `rgba(251, 146, 60, ${alpha + 0.15})`;
      const r = 3 + (i % 3) * 1.8;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (mode === 'sad' || mode === 'regret' || mode === 'suspense') {
      ctx.fillStyle = `rgba(186, 230, 253, ${alpha * 0.65})`;
      ctx.beginPath();
      ctx.ellipse(px, py, 24, 1.8, -0.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(254, 243, 199, ${alpha})`;
      const r = 2.4 + (i % 3) * 1.3;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function getEmotionCamera(
  emotion: string | undefined,
  lineIdx: number,
  lineProgress: number,
  t: number,
  w: number,
  h: number
): { zoom: number; panX: number; panY: number; rot: number } {
  const dir = lineIdx % 2 === 0 ? 1 : -1;
  switch (emotion) {
    case 'excited':
    case 'happy':
      return {
        zoom: 1.03 + lineProgress * 0.06 + Math.sin(t * 5.2) * 0.008,
        panX: dir * (lineProgress - 0.5) * w * 0.025,
        panY: Math.sin(t * 3.8) * h * 0.005,
        rot: Math.sin(t * 2.1) * 0.006,
      };
    case 'sad':
    case 'regret':
      return {
        zoom: 1.085 - lineProgress * 0.055,
        panX: dir * (lineProgress - 0.5) * w * 0.012,
        panY: lineProgress * h * 0.012,
        rot: 0,
      };
    case 'suspense':
      return {
        zoom: 1.02 + lineProgress * 0.085,
        panX: Math.sin(t * 11.5) * w * 0.0028,
        panY: Math.cos(t * 9.2) * h * 0.0022,
        rot: Math.sin(t * 4.5) * 0.004,
      };
    case 'inspire':
      return {
        zoom: 1.01 + lineProgress * 0.075,
        panX: dir * (0.5 - lineProgress) * w * 0.018,
        panY: (0.5 - lineProgress) * h * 0.014,
        rot: 0,
      };
    case 'love':
      return {
        zoom: 1.02 + Math.sin(lineProgress * Math.PI) * 0.045,
        panX: Math.sin(t * 1.1) * w * 0.012,
        panY: Math.cos(t * 0.9) * h * 0.008,
        rot: 0,
      };
    default:
      return {
        zoom: 1.01 + lineProgress * 0.06,
        panX: dir * (lineProgress - 0.5) * w * 0.022,
        panY: (lineIdx % 3 === 0 ? -1 : 1) * (lineProgress - 0.5) * h * 0.01,
        rot: 0,
      };
  }
}

/**
 * Renders the complete video frame at timestamp `currentTime` in the full timeline.
 */
export function renderVideoFrame(opts: RenderFrameOptions): number {
  const {
    ctx,
    w,
    h,
    currentTime,
    storyDuration,
    lines,
    theme,
    defaultCharacter,
    postSettings,
    speechEnvelope,
    customImages,
  } = opts;

  const { introDur, quizDur, totalDuration } = getTimelineOffsets(postSettings, storyDuration);
  const safeTotal = Math.max(0.1, totalDuration);
  const t = Math.max(0, Math.min(safeTotal, currentTime));

  if (lines.length === 0) {
    drawScene(ctx, 'sunrise', w, h, t, theme, defaultCharacter, 0);
    return -1;
  }

  const useMotion = postSettings.motionGraphics !== false;

  // 1) INTRO TITLE / 3-SECOND VIRAL HOOK CARD
  if (introDur > 0 && t < introDur) {
    drawIntroCard(
      ctx,
      w,
      h,
      t,
      postSettings.title,
      postSettings.hookText || '',
      postSettings.channelName,
      theme,
      defaultCharacter,
      useMotion
    );
    if (useMotion) {
      drawFilmGrainAndVignette(ctx, w, h, t, false);
    }
    drawTopProgressBar(ctx, t / safeTotal, w, h, theme);
    return -1;
  }

  // 2) QUIZ CARD (before Outro)
  const storyTime = t - introDur;
  if (storyTime >= storyDuration && quizDur > 0 && storyTime < storyDuration + quizDur && postSettings.quiz) {
    drawQuizCard(ctx, w, h, storyTime - storyDuration, postSettings.quiz, theme, useMotion);
    if (useMotion) {
      drawFilmGrainAndVignette(ctx, w, h, t, false);
    }
    drawTopProgressBar(ctx, t / safeTotal, w, h, theme);
    return lines.length - 1;
  }

  // 3) OUTRO CTA CARD
  if (storyTime >= storyDuration + quizDur && postSettings.showOutro) {
    drawOutroCard(
      ctx,
      w,
      h,
      storyTime - storyDuration - quizDur,
      postSettings.outroText,
      postSettings.channelName,
      theme,
      useMotion
    );
    if (useMotion) {
      drawFilmGrainAndVignette(ctx, w, h, t, false);
    }
    drawTopProgressBar(ctx, t / safeTotal, w, h, theme);
    return lines.length - 1;
  }

  // 4) STORY SCENE
  const clampedStoryT = Math.max(0, Math.min(storyDuration, storyTime));
  let activeIdx = lines.findIndex((l) => clampedStoryT >= l.start && clampedStoryT < l.end);
  if (activeIdx === -1) {
    activeIdx = clampedStoryT >= lines[lines.length - 1].end ? lines.length - 1 : 0;
  }

  const activeLine = lines[activeIdx];
  const activeChar = CHARACTER_MAP[activeLine.characterId] ?? defaultCharacter;
  const lineElapsed = clampedStoryT - activeLine.start;
  const lineDur = Math.max(0.1, activeLine.end - activeLine.start);
  const lineProgress = Math.max(0, Math.min(1, lineElapsed / lineDur));

  // Real voice-reactive lip-sync (or lively cadence when silent/dialogue)
  const talkAmount =
    speechEnvelope && speechEnvelope.length > 0
      ? sampleSpeechLevel(speechEnvelope, clampedStoryT)
      : activeLine.hasDialogue
      ? 0.65
      : 0.35;

  // STRICT Turn-Taking Lip-Sync:
  // If a specific co-character is the speaker, ONLY they talk & act — main character listens quietly!
  const isCoSpeaking = Boolean(
    activeLine.coCharacterId &&
      activeLine.speaker &&
      activeLine.speaker === activeLine.coCharacterId
  );
  const mainTalk = isCoSpeaking
    ? 0
    : activeLine.speaker && activeLine.speaker !== 'narrator'
    ? Math.max(0.42, talkAmount)
    : talkAmount;

  // Emotion-driven cinematic camera choreography + dynamic shot framing (wide / medium / closeup)
  const cam = getEmotionCamera(activeLine.emotion, activeIdx, lineProgress, t, w, h);
  const shotZoom = activeLine.shot === 'closeup' ? 0.085 : activeLine.shot === 'wide' ? -0.01 : 0.02;
  const transDur = useMotion ? MOTION_THEME.frames.transition / MOTION_THEME.fps : 0.55;
  const isTransitioning = activeIdx > 0 && lineElapsed < transDur;
  const transP = isTransitioning ? clamp01(lineElapsed / transDur) : 1;
  const smoothP = useMotion ? easeInOutQuart(transP) : transP * transP * (3 - 2 * transP);
  const transStyle = TRANSITIONS[activeIdx % TRANSITIONS.length];

  const entryZoomBoost =
    isTransitioning && transStyle === 'zoom_through' ? (1 - smoothP) * 0.1 : 0;
  const entrySlideX =
    isTransitioning && transStyle === 'slide_left' ? (1 - smoothP) * w * 0.28 : 0;

  ctx.save();
  ctx.translate(w * 0.5 + cam.panX + entrySlideX, h * 0.5 + cam.panY);
  if (cam.rot) ctx.rotate(cam.rot);
  const activeScale = Math.max(1.0, cam.zoom + shotZoom + entryZoomBoost);
  ctx.scale(activeScale, activeScale);
  ctx.translate(-w * 0.5, -h * 0.5);
  drawScene(
    ctx,
    activeLine.sceneId,
    w,
    h,
    t,
    theme,
    activeChar,
    mainTalk,
    activeLine.emotion,
    activeLine.keyTerm,
    isCoSpeaking ? 'none' : activeLine.action
  );
  ctx.restore();

  // Dynamic rotating scene transitions (crossfade / zoom_through / slide_left / warm_flash)
  if (isTransitioning) {
    const prevLine = lines[activeIdx - 1];
    const prevChar = CHARACTER_MAP[prevLine.characterId] ?? defaultCharacter;
    const smoothAlpha = 1 - smoothP;
    const buffer = getOffscreen(w, h);
    if (buffer && smoothAlpha > 0.01) {
      const prevCam = getEmotionCamera(prevLine.emotion, activeIdx - 1, 1, t, w, h);
      const prevTalk = talkAmount * smoothAlpha * 0.45;

      buffer.ctx.clearRect(0, 0, w, h);
      buffer.ctx.save();
      buffer.ctx.translate(w * 0.5 + prevCam.panX, h * 0.5 + prevCam.panY);
      if (prevCam.rot) buffer.ctx.rotate(prevCam.rot);
      buffer.ctx.scale(prevCam.zoom, prevCam.zoom);
      buffer.ctx.translate(-w * 0.5, -h * 0.5);
      drawScene(
        buffer.ctx,
        prevLine.sceneId,
        w,
        h,
        t,
        theme,
        prevChar,
        prevTalk,
        prevLine.emotion,
        prevLine.keyTerm,
        prevLine.action
      );
      buffer.ctx.restore();

      ctx.save();
      if (transStyle === 'slide_left') {
        ctx.globalAlpha = Math.min(1, smoothAlpha * 1.15);
        ctx.drawImage(buffer.canvas, -smoothP * w * 0.35, 0, w, h);
      } else if (transStyle === 'zoom_through') {
        const outScale = 1 + smoothP * 0.16;
        ctx.globalAlpha = smoothAlpha;
        ctx.translate(w * 0.5, h * 0.5);
        ctx.scale(outScale, outScale);
        ctx.drawImage(buffer.canvas, -w * 0.5, -h * 0.5, w, h);
      } else {
        ctx.globalAlpha = smoothAlpha;
        ctx.drawImage(buffer.canvas, 0, 0, w, h);
      }
      ctx.restore();
    }

    if (transStyle === 'warm_flash') {
      const flash = Math.sin(transP * Math.PI) * 0.24;
      ctx.save();
      ctx.fillStyle = `rgba(255, 248, 220, ${flash})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  // Subtle cinematic color mood grading
  const isSciScene =
    activeLine.sceneId === 'vet_clinic' ||
    activeLine.sceneId === 'microscope_cell' ||
    activeLine.sceneId === 'bacteria_virus' ||
    activeLine.sceneId === 'vaccine_immune' ||
    activeLine.sceneId === 'animal_anatomy' ||
    activeLine.sceneId === 'dna_genetics' ||
    activeLine.sceneId === 'science_lab' ||
    activeLine.sceneId === 'diagram_board';
  if (useMotion) {
    drawCinematicColorGrade(ctx, w, h, activeLine.emotion, isSciScene);
  } else {
    drawMoodGrade(ctx, w, h, activeLine.emotion, isSciScene);
  }

  // Mood-matched atmospheric particle overlay for lively, dynamic cinema feel
  drawAtmosphereParticles(ctx, w, h, t, activeLine.emotion);

  // Guarantee EVERY line visibly shows its speaking/acting character on stage!
  // Scenic backdrops (river, sunrise, night_sky, mountain, city, ocean, etc.) have hasCharacter: false,
  // so previously NO character appeared to act out the sentence!
  const sceneHasChar = Boolean(SCENE_META_MAP[activeLine.sceneId]?.hasCharacter);
  const cameoSide: 'left' | 'right' = activeLine.sceneId === 'diagram_board' ? 'left' : 'right';
  const hasCameo = Boolean(activeLine.coCharacterId && CHARACTER_MAP[activeLine.coCharacterId]);
  const showMainOnStage = !sceneHasChar;
  const mainStageSide: 'left' | 'right' = hasCameo && cameoSide === 'left' ? 'right' : 'left';
  const isMainSpeakingNow = !isCoSpeaking && (
    Boolean(activeLine.speaker && activeLine.speaker !== 'narrator') || mainTalk > 0.14
  );

  if (showMainOnStage) {
    drawCoCharacterCameo(
      ctx,
      w,
      h,
      t,
      lineElapsed,
      activeChar,
      activeLine.action === 'teach' || activeLine.action === 'explain' || activeChar.isVet
        ? 'explain'
        : activeLine.action === 'think'
        ? 'ask'
        : 'listen',
      theme.outline,
      getOutlineWidth(w, h),
      mainTalk,
      activeLine.emotion,
      mainStageSide,
      isMainSpeakingNow,
      isCoSpeaking ? 'none' : activeLine.action
    );
  }

  // Auto-added helper/companion character stepping in to explain, ask, or react!
  if (hasCameo && activeLine.coCharacterId) {
    const coChar = CHARACTER_MAP[activeLine.coCharacterId];
    const coRole =
      activeLine.coCharacterRole ?? (activeLine.coCharacterId === 'vet' ? 'explain' : 'listen');
    drawCoCharacterCameo(
      ctx,
      w,
      h,
      t,
      lineElapsed,
      coChar,
      coRole,
      theme.outline,
      getOutlineWidth(w, h),
      talkAmount,
      activeLine.emotion,
      cameoSide,
      isCoSpeaking,
      isCoSpeaking ? activeLine.action : undefined
    );
  }

  // Optional user-uploaded real photo (cow/calf/poultry/lab slide) framed as PiP card!
  const customImg = customImages?.[activeLine.overrideKey];
  if (customImg) {
    drawCustomPhotoCard(ctx, customImg, w, h, lineElapsed, lineProgress, hasCameo || showMainOnStage, lineDur, useMotion);
  }

  // Animated Comparison / Before–After Split-Screen Card
  if (activeLine.compare && (activeLine.compare.leftText || activeLine.compare.rightText)) {
    drawCompareOverlay(ctx, activeLine.compare, w, h, lineElapsed, lineDur, useMotion);
  } else if (activeLine.flowSteps && activeLine.flowSteps.length >= 2) {
    // Animated Step Flow-Chart lighting up sequentially!
    drawFlowChartOverlay(ctx, activeLine.flowSteps, w, h, lineProgress, lineElapsed, lineDur, useMotion);
  }

  // Floating science / DVM keyTerm explainer callout badge & step marker
  const hasTopLeftBadge = Boolean(activeLine.keyTerm || activeLine.stepLabel);
  if (hasTopLeftBadge) {
    drawKeyTermBadge(
      ctx,
      activeLine.keyTerm || '',
      w,
      h,
      lineElapsed,
      theme,
      activeLine.stepLabel,
      lineDur,
      useMotion
    );
  }

  // Live Active-Speaker Nameplate Badge ("ডাঃ কান্ত বলছেন") when a character speaks!
  if (activeLine.speaker && activeLine.speaker !== 'narrator') {
    const spChar = CHARACTER_MAP[activeLine.speaker];
    if (spChar) {
      drawSpeakingIndicatorBadge(ctx, spChar.name, w, h, t, hasTopLeftBadge);
    }
  }

  // Cute cartoon speech bubble aimed strictly at whichever character is speaking!
  if (activeLine.hasDialogue && activeLine.dialogueText && !activeLine.compare) {
    drawSpeechBubble(
      ctx,
      activeLine.dialogueText,
      w,
      h,
      t,
      theme.outline,
      getOutlineWidth(w, h),
      isCoSpeaking ? cameoSide : showMainOnStage ? mainStageSide : 'center'
    );
  }

  // Subtle bottom vignette for subtitle legibility
  const botGrad = ctx.createLinearGradient(0, h * 0.72, 0, h);
  botGrad.addColorStop(0, 'rgba(0,0,0,0)');
  botGrad.addColorStop(1, 'rgba(15,23,42,0.42)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, h * 0.72, w, h * 0.28);

  // Viral Pop-Up Word Subtitles OR Classic Karaoke Bar
  if (postSettings.subtitleStyle === 'viral_pop') {
    drawViralPopSubtitle(
      ctx,
      activeLine.text,
      lineProgress,
      w,
      h,
      theme,
      lineElapsed,
      activeLine.emotion,
      lineDur,
      useMotion
    );
  } else {
    drawKaraokeSubtitle(
      ctx,
      activeLine.text,
      lineProgress,
      w,
      h,
      theme,
      lineElapsed,
      activeLine.emotion,
      lineDur,
      useMotion
    );
  }

  // Layer 5 — Cached subtle Film Grain + Radial Vignette on top of scene & graphics
  if (useMotion) {
    drawFilmGrainAndVignette(ctx, w, h, t, activeLine.emotion === 'suspense');
  }

  // Optional channel/page watermark
  if (postSettings.channelName.trim()) {
    drawWatermark(ctx, postSettings.channelName, w, h);
  }

  // Top progress bar
  drawTopProgressBar(ctx, t / safeTotal, w, h, theme);

  return activeIdx;
}
