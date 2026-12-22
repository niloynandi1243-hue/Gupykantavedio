import { AspectRatio, CharacterConfig, PostSettings, StoryLine, ThemeConfig } from '../types';
import { drawScene } from '../canvas/scenes';
import { drawCharacter, getOutlineWidth, getScale } from '../canvas/drawHelpers';
import { getTimelineOffsets } from '../canvas/frameRenderer';

function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, '0');
}

function pad3(n: number): string {
  return String(Math.floor(n)).padStart(3, '0');
}

function formatSrtTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)},${pad3(ms === 1000 ? 999 : ms)}`;
}

/**
 * Generates and downloads a valid UTF-8 .srt subtitle file matching the video timeline.
 */
export function downloadSrtFile(
  lines: StoryLine[],
  storyDuration: number,
  postSettings: PostSettings
) {
  if (lines.length === 0) return;
  const { introDur } = getTimelineOffsets(postSettings, storyDuration);

  const srtContent = lines
    .map((line, idx) => {
      const start = formatSrtTime(introDur + line.start);
      const end = formatSrtTime(introDur + line.end);
      return `${idx + 1}\n${start} --> ${end}\n${line.text}\n`;
    })
    .join('\n');

  const blob = new Blob([`\uFEFF${srtContent}`], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'golpo-subtitles.srt';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generates a vibrant, post-ready PNG thumbnail matching the chosen aspect ratio.
 */
export async function downloadThumbnailPng(options: {
  aspectRatio: AspectRatio;
  title: string;
  lines: StoryLine[];
  theme: ThemeConfig;
  character: CharacterConfig;
  channelName: string;
}) {
  const { aspectRatio, title, lines, theme, character, channelName } = options;
  const w = aspectRatio === '16:9' ? 1280 : 720;
  const h = aspectRatio === '16:9' ? 720 : 1280;
  const isPortrait = h > w;
  const s = getScale(w, h);
  const lw = getOutlineWidth(w, h);

  try {
    await document.fonts?.ready;
  } catch {
    // Non-fatal
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const heroScene = lines[0]?.sceneId ?? 'sunrise';
  drawScene(ctx, heroScene, w, h, 1.2, theme, character, 0.5);

  // Subtle dark gradient for crisp headline contrast
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.55)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.12)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.72)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Featured character pop on right/bottom
  drawCharacter(
    ctx,
    isPortrait ? w * 0.5 : w * 0.8,
    isPortrait ? h * 0.86 : h * 0.92,
    (isPortrait ? 190 : 210) * s,
    character,
    'cheer',
    0.4,
    theme.outline,
    lw * 1.2
  );

  // Big vibrant Bengali headline
  const displayTitle = title.trim() || lines[0]?.text.slice(0, 38) || 'বাংলা কার্টুন গল্প';
  const fontSize = Math.round((isPortrait ? 62 : 76) * Math.max(0.85, s));
  ctx.font = `800 ${fontSize}px "Noto Sans Bengali", sans-serif`;
  ctx.textAlign = isPortrait ? 'center' : 'left';
  ctx.textBaseline = 'middle';

  const maxW = isPortrait ? w * 0.86 : w * 0.6;
  const words = displayTitle.split(/\s+/).filter(Boolean);
  const titleLines: string[] = [];
  let cur = '';
  for (const word of words) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && ctx.measureText(next).width > maxW) {
      titleLines.push(cur);
      cur = word;
    } else {
      cur = next;
    }
  }
  if (cur) titleLines.push(cur);
  const shown = titleLines.slice(0, 3);

  const tx = isPortrait ? w * 0.5 : w * 0.08;
  const startY = isPortrait ? h * 0.28 : h * 0.38;
  const lineH = fontSize * 1.3;

  shown.forEach((line, idx) => {
    const y = startY + (idx - (shown.length - 1) * 0.5) * lineH;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(8, 14 * s);
    ctx.lineJoin = 'round';
    ctx.strokeText(line, tx, y);
    ctx.fillStyle = theme.subtitleFill;
    ctx.fillText(line, tx, y);
  });

  // Channel badge
  if (channelName.trim()) {
    const badgeFont = Math.round(26 * s);
    ctx.font = `700 ${badgeFont}px "Noto Sans Bengali", sans-serif`;
    const bw = ctx.measureText(channelName.trim()).width + 44 * s;
    const bh = 48 * s;
    const bx = isPortrait ? (w - bw) * 0.5 : w * 0.08;
    const by = isPortrait ? h * 0.08 : h * 0.1;
    ctx.fillStyle = theme.uiPrimary;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, bh * 0.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(channelName.trim(), bx + bw * 0.5, by + bh * 0.52);
  }

  // Trigger download
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `golpo-thumbnail-${aspectRatio === '16:9' ? '16x9' : '9x16'}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
