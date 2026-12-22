import { useEffect, useRef } from 'react';
import { CharacterConfig } from '../types';
import { drawCharacter } from '../canvas/drawHelpers';

interface CharacterThumbnailProps {
  character: CharacterConfig;
  bgColor: string;
  outlineColor: string;
  selected?: boolean;
}

export function CharacterThumbnail({
  character,
  bgColor,
  outlineColor,
  selected = false,
}: CharacterThumbnailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Soft circular background
    ctx.fillStyle = bgColor;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * 0.45, 0, Math.PI * 2);
    ctx.fill();

    drawCharacter(
      ctx,
      w / 2,
      h * 0.9,
      54,
      character,
      selected ? 'wave' : 'idle',
      selected ? 0.5 : 0,
      outlineColor,
      2.6
    );
  }, [character, bgColor, outlineColor, selected]);

  return (
    <canvas
      ref={canvasRef}
      width={108}
      height={108}
      className="h-14 w-14 shrink-0"
      aria-hidden="true"
    />
  );
}
