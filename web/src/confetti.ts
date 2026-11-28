/**
 * Lightweight canvas confetti for the program-complete screen. No dependency:
 * two side bursts plus a short rain, with the piece count scaled by the score.
 * Reduced-motion users get a static burst instead of animation.
 */

const COLORS = ['#c084fc', '#e9d5ff', '#3fdcff', '#ffd27a', '#8bd5a3', '#ff4fd8', '#ffffff'];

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

function makePiece(width: number, height: number, index: number, count: number): ConfettiPiece {
  const cannon = index < count * 0.45;
  const left = index % 2 === 0;
  const angle = (Math.random() - 0.5) * Math.PI * 2;

  return {
    x: cannon ? width * (left ? 0.16 : 0.84) : Math.random() * width,
    y: cannon ? height * 0.88 : -height * (0.1 + Math.random() * 0.4),
    vx: cannon
      ? (left ? 1 : -1) * (150 + Math.random() * 300)
      : (Math.random() - 0.5) * 90,
    vy: cannon ? -(420 + Math.random() * 460) : 30 + Math.random() * 80,
    size: 6 + Math.random() * 8,
    angle,
    spin: (Math.random() - 0.5) * 13,
    sway: Math.random() * Math.PI * 2,
    color: COLORS[index % COLORS.length],
    shape: index % 3,
    alpha: 0.75 + Math.random() * 0.25,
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
  const context = canvas.getContext('2d');
  if (!context) return () => undefined;

  const width = canvas.clientWidth || window.innerWidth;
  const height = canvas.clientHeight || window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  context.setTransform(dpr, 0, 0, dpr, 0, 0);

  const intensity = Math.max(0, Math.min(100, score));
  const count = Math.round(65 + intensity * 1.35);
  const pieces = Array.from({ length: count }, (_, index) =>
    makePiece(width, height, index, count),
  );

  const clear = (): void => {
    context.clearRect(0, 0, width, height);
  };

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (const piece of pieces) {
      piece.x = Math.random() * width;
      piece.y = Math.random() * height * 0.85;
      drawPiece(context, piece);
    }
    return clear;
  }

  let frame = 0;
  let started = 0;
  let previous = 0;

  const tick = (now: number): void => {
    if (started === 0) {
      started = now;
      previous = now;
    }
    const dt = Math.min(0.04, (now - previous) / 1000);
    const elapsed = (now - started) / 1000;
    previous = now;

    clear();
    let visible = 0;
    for (const piece of pieces) {
      piece.vy += 420 * dt;
      piece.x += (piece.vx + Math.sin(elapsed * 2.4 + piece.sway) * 36) * dt;
      piece.y += piece.vy * dt;
      piece.angle += piece.spin * dt;
      if (piece.y < height + 60 && piece.x > -120 && piece.x < width + 120) {
        visible += 1;
        drawPiece(context, piece);
      }
    }

    if (visible > 0 && elapsed < 8) {
      frame = requestAnimationFrame(tick);
    } else {
      frame = 0;
      clear();
    }
  };

  frame = requestAnimationFrame(tick);

  return () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    clear();
  };
}
