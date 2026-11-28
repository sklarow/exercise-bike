/**
 * Beat-Saber-ish neon tunnel, drawn with Canvas 2D.
 *
 * Speed drives how fast rings and particles travel toward the viewer; cadence
 * drives the core pulse and a slow rotation. Targets are smoothed so the 1 Hz
 * bike packets don't make the motion jumpy.
 */

export interface TunnelHandle {
  setMotion(speedKmh: number, cadenceRpm: number): void;
  start(): void;
  stop(): void;
  destroy(): void;
}

interface Particle {
  angle: number;
  depth: number;
  speed: number;
  accent: boolean;
}

// Motion tuning lives here so the feel is easy to iterate on.
const RING_COUNT = 24;
const PARTICLE_COUNT = 56;
const SIDES = 6;
const IDLE_TRAVEL = 0.03;
const SPEED_TRAVEL = 0.11;
const ROTATION_BASE = 0.05;
const ROTATION_CADENCE = 0.002;
const SMOOTHING_TAU = 0.35;

export function createTunnel(canvas: HTMLCanvasElement): TunnelHandle {
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('Canvas 2D is not available.');
  const ctx = context;

  let targetSpeed = 0;
  let targetCadence = 0;
  let displaySpeed = 0;
  let displayCadence = 0;
  let phase = 0;
  let rotation = 0;
  let pedalPhase = 0;
  let running = false;
  let raf = 0;
  let lastFrame = 0;
  let width = 0;
  let height = 0;
  let dpr = 1;

  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = reduceQuery.matches;
  const onReduceChange = (event: MediaQueryListEvent): void => {
    reduced = event.matches;
  };
  reduceQuery.addEventListener('change', onReduceChange);

  const particles: Particle[] = Array.from({ length: PARTICLE_COUNT }, () => ({
    angle: Math.random() * Math.PI * 2,
    depth: Math.random(),
    speed: 0.5 + Math.random() * 0.7,
    accent: Math.random() < 0.15,
  }));

  function resize(): void {
    const nextWidth = canvas.clientWidth;
    const nextHeight = canvas.clientHeight;
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
    if (nextWidth === width && nextHeight === height && nextDpr === dpr) return;

    width = nextWidth;
    height = nextHeight;
    dpr = nextDpr;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function strokeRing(cx: number, cy: number, radius: number, angle: number): void {
    ctx.beginPath();
    for (let i = 0; i < SIDES; i += 1) {
      const a = angle + (i * Math.PI * 2) / SIDES;
      const x = cx + Math.cos(a) * radius;
      const y = cy + Math.sin(a) * radius * 0.86;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }

  function update(dt: number): void {
    const motionScale = reduced ? 0.12 : 1;

    displaySpeed += (targetSpeed - displaySpeed) * (1 - Math.exp(-dt / SMOOTHING_TAU));
    displayCadence += (targetCadence - displayCadence) * (1 - Math.exp(-dt / SMOOTHING_TAU));

    const travel = (IDLE_TRAVEL + Math.max(0, displaySpeed) * SPEED_TRAVEL) * motionScale;
    phase = (phase + travel * dt) % 1;
    rotation += dt * (ROTATION_BASE + Math.max(0, displayCadence) * ROTATION_CADENCE) * motionScale;
    pedalPhase = (pedalPhase + (Math.max(0, displayCadence) / 60) * dt) % 1;

    for (const particle of particles) {
      particle.depth -= (0.06 + Math.max(0, displaySpeed) * 0.012) * particle.speed * motionScale * dt;
      if (particle.depth < 0) {
        particle.depth += 1;
        particle.angle = Math.random() * Math.PI * 2;
        particle.accent = Math.random() < 0.15;
      }
    }
  }

  function draw(): void {
    resize();
    if (width === 0 || height === 0) return;

    const cx = width / 2;
    const cy = height / 2;
    const maxR = Math.hypot(width, height) * 0.62;

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, width, height);

    const background = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxR);
    background.addColorStop(0, 'rgba(26, 52, 104, 0.55)');
    background.addColorStop(0.45, 'rgba(10, 20, 46, 0.5)');
    background.addColorStop(1, 'rgba(3, 5, 12, 0)');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);

    const pulse = 0.5 + 0.5 * Math.cos(pedalPhase * Math.PI * 2);
    const pulseAmount = reduced ? 0.08 : 0.25;
    const coreRadius =
      Math.max(18, Math.min(width, height) * 0.05) * (0.9 + pulse * pulseAmount);
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreRadius * 2.6);
    core.addColorStop(0, `rgba(170, 245, 255, ${0.5 + pulse * pulseAmount})`);
    core.addColorStop(0.35, 'rgba(60, 170, 255, 0.28)');
    core.addColorStop(1, 'rgba(10, 40, 90, 0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, coreRadius * 2.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalCompositeOperation = 'lighter';

    ctx.strokeStyle = 'rgba(90, 200, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 8; i += 1) {
      const angle = rotation + (i * Math.PI * 2) / 8;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(angle) * maxR, cy + Math.sin(angle) * maxR);
      ctx.stroke();
    }

    for (let i = 0; i < RING_COUNT; i += 1) {
      const t = (i / RING_COUNT + phase) % 1;
      const radius = maxR * Math.pow(t, 1.75);
      if (radius < 3) continue;

      const centerFade = Math.min(1, t / 0.06);
      const edgeFade = Math.min(1, (1 - t) / 0.12);
      const alpha = 0.9 * centerFade * edgeFade;
      if (alpha <= 0.01) continue;

      const accent = i % 5 === 0;
      const hue = accent ? 318 : 192;
      const lightness = accent ? 64 : 66;
      const ringRotation = rotation + t * 0.35;

      ctx.strokeStyle = `hsla(${hue}, 100%, ${lightness}%, ${alpha * 0.16})`;
      ctx.lineWidth = 5 + 8 * t;
      strokeRing(cx, cy, radius, ringRotation);

      ctx.strokeStyle = `hsla(${hue}, 100%, ${lightness}%, ${alpha})`;
      ctx.lineWidth = 1 + 1.8 * t;
      strokeRing(cx, cy, radius, ringRotation);
    }

    for (const particle of particles) {
      const radius = maxR * Math.pow(1 - particle.depth, 1.9);
      if (radius < 2) continue;

      const depthFade = Math.min(1, (1 - particle.depth) / 0.2) * Math.min(1, particle.depth / 0.1);
      const alpha = 0.55 * depthFade;
      if (alpha <= 0.01) continue;

      const x = cx + Math.cos(particle.angle) * radius;
      const y = cy + Math.sin(particle.angle) * radius * 0.86;
      const hue = particle.accent ? 318 : 190;
      const size = 1 + 2.6 * (1 - particle.depth);

      ctx.fillStyle = `hsla(${hue}, 100%, 72%, ${alpha * 0.22})`;
      ctx.beginPath();
      ctx.arc(x, y, size * 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `hsla(${hue}, 100%, 82%, ${alpha})`;
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = 'source-over';
    const vignette = ctx.createRadialGradient(
      cx,
      cy,
      Math.min(width, height) * 0.25,
      cx,
      cy,
      maxR * 1.1,
    );
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.6)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
  }

  function frame(now: number): void {
    if (!running) return;
    const delta = lastFrame === 0 ? 1 / 60 : (now - lastFrame) / 1000;
    lastFrame = now;
    update(Math.min(0.05, delta));
    draw();
    raf = requestAnimationFrame(frame);
  }

  return {
    setMotion(speedKmh, cadenceRpm) {
      targetSpeed = Math.max(0, Number.isFinite(speedKmh) ? speedKmh : 0);
      targetCadence = Math.max(0, Number.isFinite(cadenceRpm) ? cadenceRpm : 0);
    },
    start() {
      if (running) return;
      running = true;
      lastFrame = 0;
      raf = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    },
    destroy() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      reduceQuery.removeEventListener('change', onReduceChange);
    },
  };
}
