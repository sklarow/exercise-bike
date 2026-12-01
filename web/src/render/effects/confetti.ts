/**
 * Lightweight canvas confetti for the program-complete screen. No dependency:
 * two side bursts plus a short rain, with the piece count scaled by the score.
 * Reduced-motion users get a static burst instead of animation.
 */
import { CONFETTI_CONFIG } from '../../config/render.config';
import { getThemeTokens } from '../../theme/bridge';
import { fitCanvasToDisplay } from './canvas-surface';
import { prefersReducedMotion } from './motion-preference';
import { createRafLoop } from './raf-loop';

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
  spin: number;
  sway: number;
  color: string;
  shape: number;
  alpha: number;
}

function makePiece(
  width: number,
  height: number,
  index: number,
  count: number,
  colors: readonly string[],
): ConfettiPiece {
  const cannon = index < count * CONFETTI_CONFIG.cannonFraction;
  const left = index % 2 === 0;
  const angle = (Math.random() - 0.5) * Math.PI * 2;

  return {
    x: cannon
      ? width *
        (left ? CONFETTI_CONFIG.cannonXRatio : 1 - CONFETTI_CONFIG.cannonXRatio)
      : Math.random() * width,
    y: cannon
      ? height * CONFETTI_CONFIG.cannonYRatio
      : -height *
        (CONFETTI_CONFIG.rainYMin + Math.random() * CONFETTI_CONFIG.rainYSpread),
    vx: cannon
      ? (left ? 1 : -1) *
        (CONFETTI_CONFIG.cannonVxMin +
          Math.random() * CONFETTI_CONFIG.cannonVxSpread)
      : (Math.random() - 0.5) * CONFETTI_CONFIG.rainVxSpread,
    vy: cannon
      ? -(CONFETTI_CONFIG.cannonVyMin +
          Math.random() * CONFETTI_CONFIG.cannonVySpread)
      : CONFETTI_CONFIG.rainVyMin +
        Math.random() * CONFETTI_CONFIG.rainVySpread,
    size: CONFETTI_CONFIG.sizeMin + Math.random() * CONFETTI_CONFIG.sizeSpread,
    angle,
    spin: (Math.random() - 0.5) * CONFETTI_CONFIG.spinSpread,
    sway: Math.random() * Math.PI * 2,
    color: colors[index % colors.length],
    shape: index % 3,
    alpha:
      CONFETTI_CONFIG.alphaMin + Math.random() * CONFETTI_CONFIG.alphaSpread,
  };
}

function drawPiece(context: CanvasRenderingContext2D, piece: ConfettiPiece): void {
  context.save();
  context.translate(piece.x, piece.y);
  context.rotate(piece.angle);
  context.globalAlpha = piece.alpha;
  context.fillStyle = piece.color;

  if (piece.shape === 0) {
    context.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
  } else if (piece.shape === 1) {
    context.beginPath();
    context.ellipse(0, 0, piece.size / 2, piece.size / 4, 0, 0, Math.PI * 2);
    context.fill();
  } else {
    context.beginPath();
    context.moveTo(-piece.size / 2, -piece.size / 4);
    context.lineTo(piece.size / 2, -piece.size / 4);
    context.lineTo(0, piece.size / 2);
    context.closePath();
    context.fill();
  }

  context.restore();
}

/** Start confetti on an already-visible canvas; the returned function stops it. */
export function startConfetti(canvas: HTMLCanvasElement, score: number): () => void {
  const surface = fitCanvasToDisplay(canvas, CONFETTI_CONFIG.pixelRatioCap);
  if (!surface) return () => undefined;
  const { context, width, height } = surface;

  const intensity = Math.max(
    0,
    Math.min(CONFETTI_CONFIG.scoreMax, score),
  );
  const count = Math.round(
    CONFETTI_CONFIG.baseCount + intensity * CONFETTI_CONFIG.countPerScore,
  );
  const colors = getThemeTokens().confetti;
  const pieces = Array.from({ length: count }, (_, index) =>
    makePiece(width, height, index, count, colors),
  );

  const clear = (): void => {
    context.clearRect(0, 0, width, height);
  };

  if (prefersReducedMotion()) {
    for (const piece of pieces) {
      piece.x = Math.random() * width;
      piece.y = Math.random() * height * CONFETTI_CONFIG.staticYRatio;
      drawPiece(context, piece);
    }
    return clear;
  }

  let started = 0;
  let previous = 0;

  const loop = createRafLoop((now) => {
    if (started === 0) {
      started = now;
      previous = now;
    }
    const dt = Math.min(
      CONFETTI_CONFIG.maxDeltaSeconds,
      (now - previous) / 1000,
    );
    const elapsed = (now - started) / 1000;
    previous = now;

    clear();
    let visible = 0;
    for (const piece of pieces) {
      piece.vy += CONFETTI_CONFIG.gravity * dt;
      piece.x +=
        (piece.vx +
          Math.sin(elapsed * CONFETTI_CONFIG.swaySpeed + piece.sway) *
            CONFETTI_CONFIG.swayAmplitude) *
        dt;
      piece.y += piece.vy * dt;
      piece.angle += piece.spin * dt;
      if (
        piece.y < height + CONFETTI_CONFIG.visibleMarginY &&
        piece.x > -CONFETTI_CONFIG.visibleMarginX &&
        piece.x < width + CONFETTI_CONFIG.visibleMarginX
      ) {
        visible += 1;
        drawPiece(context, piece);
      }
    }

    return visible > 0 && elapsed < CONFETTI_CONFIG.durationSeconds;
  });

  loop.start();

  return () => {
    loop.stop();
    clear();
  };
}
