import { useEffect, useRef, useState } from 'react';
import type { PlayerScore } from './types';

const SLICE_COLORS = [
  '#e4002b',
  '#0077c0',
  '#00a854',
  '#ff7700',
  '#6b2d9e',
  '#c800c8',
  '#00d4ff',
  '#fcbf00',
];

interface PlayerWheelProps {
  players: PlayerScore[];
  disabled?: boolean;
  onResult: (player: PlayerScore) => void;
}

export function PlayerWheel({ players, disabled, onResult }: PlayerWheelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const angleRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const [spinning, setSpinning] = useState(false);

  const drawWheel = (rotation: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const center = size / 2;
    const radius = center - 10;

    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;

    const count = Math.max(players.length, 1);
    const sliceAngle = (Math.PI * 2) / count;

    for (let i = 0; i < count; i++) {
      const start = rotation + i * sliceAngle;
      const end = start + sliceAngle;

      ctx.beginPath();
      ctx.moveTo(center, center);
      ctx.arc(center, center, radius, start, end);
      ctx.closePath();
      ctx.fillStyle = SLICE_COLORS[i % SLICE_COLORS.length];
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#0f0f0f';
      ctx.stroke();

      // Label
      const label = players[i]?.name ?? 'Add players';
      ctx.save();
      ctx.translate(center, center);
      ctx.rotate(start + sliceAngle / 2);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fcfcfc';
      ctx.font = 'bold 14px "VT323", monospace';
      ctx.strokeStyle = '#0f0f0f';
      ctx.lineWidth = 3;
      const truncated = label.length > 10 ? `${label.slice(0, 9)}…` : label;
      ctx.strokeText(truncated.toUpperCase(), radius - 14, 5);
      ctx.fillText(truncated.toUpperCase(), radius - 14, 5);
      ctx.restore();
    }

    // Center hub
    ctx.beginPath();
    ctx.arc(center, center, 16, 0, Math.PI * 2);
    ctx.fillStyle = '#1a1a2e';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#fcfcfc';
    ctx.stroke();
  };

  useEffect(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      setSpinning(false);
    }
    drawWheel(angleRef.current);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [players]);

  const handleSpin = () => {
    if (spinning || disabled || players.length < 2) return;

    const targetIndex = Math.floor(Math.random() * players.length);
    const sliceAngle = (Math.PI * 2) / players.length;

    // Pointer is at top (-Math.PI / 2). Land randomly inside targetIndex's slice.
    const offsetInSlice = (0.2 + Math.random() * 0.6) * sliceAngle;
    const targetMod =
      ((-Math.PI / 2 - (targetIndex * sliceAngle + offsetInSlice)) % (Math.PI * 2) +
        Math.PI * 2) %
      (Math.PI * 2);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      angleRef.current = targetMod;
      drawWheel(targetMod);
      onResult(players[targetIndex]);
      return;
    }

    setSpinning(true);
    const startAngle = angleRef.current;
    const currentMod = ((startAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const deltaMod = (targetMod - currentMod + Math.PI * 2) % (Math.PI * 2);
    const extraSpins = (4 + Math.floor(Math.random() * 3)) * Math.PI * 2;
    const totalDelta = extraSpins + deltaMod;
    const duration = 2600;
    const startTime = performance.now();

    const tick = (now: number) => {
      const t = Math.min((now - startTime) / duration, 1);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startAngle + totalDelta * eased;
      angleRef.current = current;
      drawWheel(current);

      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        setSpinning(false);
        onResult(players[targetIndex]);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative flex flex-col items-center">
        {/* Top pointer */}
        <div
          className="w-0 h-0 mb-[-8px] z-10"
          style={{
            borderLeft: '14px solid transparent',
            borderRight: '14px solid transparent',
            borderTop: '22px solid var(--pixel-yellow)',
            filter: 'drop-shadow(0 4px 0 #0f0f0f)',
          }}
          aria-hidden="true"
        />
        <canvas
          ref={canvasRef}
          width={260}
          height={260}
          className="pixelated rounded-full border-4 border-[var(--pixel-gray-dark)] shadow-[8px_8px_0_0_var(--pixel-black)]"
        />
      </div>

      <button
        type="button"
        onClick={handleSpin}
        disabled={spinning || disabled || players.length < 2}
        className="pixel-btn pixel-btn--warning text-xs sm:text-sm px-6 py-4"
      >
        {spinning ? 'Spinning...' : 'Spin'}
      </button>
    </div>
  );
}
