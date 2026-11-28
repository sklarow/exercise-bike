/**
 * Neon pseudo-3D road for the Ride view, in the spirit of Top Gear (SNES).
 *
 * The road scrolls with speed and bends left/right with gentle hills. There is
 * no rotation — the camera stays pointed down the road. The projection follows
 * the classic outrun-style segment renderer: each segment stores its curve and
 * elevation, and the camera walks the track by `position`.
 */

export interface TunnelHandle {
  setMotion(speedKmh: number, cadenceRpm: number): void;
  start(): void;
  stop(): void;
  destroy(): void;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Projected {
  x: number;
  y: number;
  w: number;
  scale: number;
}

interface SegmentPoint {
  world: Vec3;
  camera: Vec3;
  screen: Projected;
}

interface Segment {
  index: number;
  curve: number;
  band: boolean;
  p1: SegmentPoint;
  p2: SegmentPoint;
}

interface Star {
  x: number;
  y: number;
  size: number;
  phase: number;
  speed: number;
}

// Tuning knobs — the motion feel lives here.
const SEGMENT_LENGTH = 200;
const RUMBLE_LENGTH = 3;
const ROAD_WIDTH = 1600;
const CAMERA_HEIGHT = 1050;
const CAMERA_DEPTH = 1 / Math.tan(((100 / 2) * Math.PI) / 180);
const DRAW_DISTANCE = 140;
const TRACK_SEGMENTS = 1800;
const SPEED_UNITS_PER_KMH = 32;
const SMOOTHING_TAU = 0.4;
const HORIZON_RATIO = 0.45;

const COLORS = {
  skyTop: '#03040a',
  skyMid: '#0a1024',
  skyHorizon: '#16224a',
  groundA: '#04060c',
  groundB: '#0a0f1c',
  roadA: '#141d33',
  roadB: '#111a2c',
  edgeLeft: '#3fdcff',
  edgeRight: '#ff4fd8',
  postLeft: '#3fdcff',
  postRight: '#ff4fd8',
  haze: '10, 16, 36',
};

function createSegment(index: number, curve: number, y1: number, y2: number): Segment {
  return {
    index,
    curve,
    band: Math.floor(index / RUMBLE_LENGTH) % 2 === 0,
    p1: {
      world: { x: 0, y: y1, z: index * SEGMENT_LENGTH },
      camera: { x: 0, y: 0, z: 0 },
      screen: { x: 0, y: 0, w: 0, scale: 0 },
    },
    p2: {
      world: { x: 0, y: y2, z: (index + 1) * SEGMENT_LENGTH },
      camera: { x: 0, y: 0, z: 0 },
      screen: { x: 0, y: 0, w: 0, scale: 0 },
    },
  };
}

function buildTrack(): Segment[] {
  const curves = new Array<number>(TRACK_SEGMENTS);
  let curve = 0;
  let target = 0;
  let remaining = 0;

  for (let i = 0; i < TRACK_SEGMENTS; i += 1) {
    if (i > TRACK_SEGMENTS - 240) {
      target = 0;
    } else if (remaining <= 0) {
      const roll = Math.random();
      if (roll < 0.38) {
        target = 0;
        remaining = 180 + Math.floor(Math.random() * 220);
      } else if (roll < 0.69) {
        target = 1.8 + Math.random() * 2.4;
        remaining = 150 + Math.floor(Math.random() * 180);
      } else {
        target = -(1.8 + Math.random() * 2.4);
        remaining = 150 + Math.floor(Math.random() * 180);
      }
    } else {
      remaining -= 1;
    }

    curve += (target - curve) * 0.02;
    curves[i] = curve;
  }

  // Start straight and ease the final section back to zero so the track loops
  // without a visible seam.
  for (let i = 0; i < 50; i += 1) curves[i] *= i / 50;
  for (let i = TRACK_SEGMENTS - 240; i < TRACK_SEGMENTS; i += 1) {
    const t = (i - (TRACK_SEGMENTS - 240)) / 240;
    curves[i] *= 1 - t * 0.98;
  }

  const elevation = (i: number): number =>
    700 * Math.sin((i / TRACK_SEGMENTS) * Math.PI * 2 * 3) +
    350 * Math.sin((i / TRACK_SEGMENTS) * Math.PI * 2 * 7);

  return Array.from({ length: TRACK_SEGMENTS }, (_, i) =>
    createSegment(i, curves[i], elevation(i), elevation(i + 1)),
  );
}

export function createTunnel(canvas: HTMLCanvasElement): TunnelHandle {
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('Canvas 2D is not available.');
  const ctx = context;

  const segments = buildTrack();
  const trackLength = segments.length * SEGMENT_LENGTH;
  const playerZ = CAMERA_HEIGHT * CAMERA_DEPTH;

  const stars: Star[] = Array.from({ length: 80 }, () => ({
    x: Math.random(),
    y: Math.random() * 0.85,
    size: Math.random() < 0.15 ? 2 : 1,
    phase: Math.random() * Math.PI * 2,
    speed: 0.5 + Math.random() * 1.5,
  }));

  let targetSpeed = 0;
  let targetCadence = 0;
  let displaySpeed = 0;
  let displayCadence = 0;
  let position = 0;
  let pedalPhase = 0;
  let pulse = 1;
  let sceneTime = 0;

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

  function polygon(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number,
    x4: number,
    y4: number,
    color: string,
  ): void {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.lineTo(x4, y4);
    ctx.closePath();
    ctx.fill();
  }

  function project(
    point: SegmentPoint,
    cameraX: number,
    cameraY: number,
    cameraZ: number,
    horizonY: number,
  ): void {
    point.camera.x = point.world.x - cameraX;
    point.camera.y = point.world.y - cameraY;
    point.camera.z = point.world.z - cameraZ;
    point.screen.scale = CAMERA_DEPTH / Math.max(1, point.camera.z);
    point.screen.x = Math.round(width / 2 + point.screen.scale * point.camera.x * (width / 2));
    point.screen.y = Math.round(horizonY - point.screen.scale * point.camera.y * (height / 2));
    point.screen.w = Math.round(point.screen.scale * ROAD_WIDTH * (width / 2));
  }

  function findSegment(z: number): Segment {
    const index = Math.floor(z / SEGMENT_LENGTH) % segments.length;
    return segments[(index + segments.length) % segments.length];
  }

  function drawSky(horizonY: number): void {
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
    sky.addColorStop(0, COLORS.skyTop);
    sky.addColorStop(0.68, COLORS.skyMid);
    sky.addColorStop(1, COLORS.skyHorizon);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, horizonY);

    ctx.fillStyle = 'rgba(205, 235, 255, 0.85)';
    for (const star of stars) {
      const twinkle = reduced ? 0.5 : 0.55 + 0.45 * Math.sin(sceneTime * star.speed + star.phase);
      ctx.globalAlpha = twinkle;
      ctx.fillRect(star.x * width, star.y * horizonY, star.size, star.size);
    }
    ctx.globalAlpha = 1;

    const glowRadius = Math.min(width, height) * 0.22;
    const glow = ctx.createRadialGradient(
      width / 2,
      horizonY,
      0,
      width / 2,
      horizonY,
      glowRadius,
    );
    glow.addColorStop(0, 'rgba(90, 190, 255, 0.35)');
    glow.addColorStop(0.5, 'rgba(90, 120, 255, 0.12)');
    glow.addColorStop(1, 'rgba(20, 30, 80, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(width / 2 - glowRadius, horizonY - glowRadius, glowRadius * 2, glowRadius * 2);

    const horizon = ctx.createLinearGradient(0, horizonY - 50, 0, horizonY + 20);
    horizon.addColorStop(0, 'rgba(70, 170, 255, 0)');
    horizon.addColorStop(0.7, 'rgba(70, 170, 255, 0.28)');
    horizon.addColorStop(1, 'rgba(70, 170, 255, 0)');
    ctx.fillStyle = horizon;
    ctx.fillRect(0, horizonY - 50, width, 70);
  }

  function drawPost(x: number, y: number, heightPx: number, color: string): void {
    if (heightPx < 8) return;
    const topY = y - heightPx;

    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.18 + 0.12 * pulse;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, topY);
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, topY);
    ctx.stroke();

    // Glowing cap so each pole reads as a light, not a line.
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(x, topY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(x, topY, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }

  function renderSegment(segment: Segment): void {
    const { p1, p2 } = segment;
    const x1 = p1.screen.x;
    const y1 = p1.screen.y;
    const w1 = p1.screen.w;
    const x2 = p2.screen.x;
    const y2 = p2.screen.y;
    const w2 = p2.screen.w;
    if (w1 <= 0 && w2 <= 0) return;

    const r1 = Math.max(1, w1 * 0.014);
    const r2 = Math.max(1, w2 * 0.014);

    ctx.fillStyle = segment.band ? COLORS.groundA : COLORS.groundB;
    ctx.fillRect(0, y2, width, Math.max(0, y1 - y2));

    polygon(
      x1 - w1,
      y1,
      x1 + w1,
      y1,
      x2 + w2,
      y2,
      x2 - w2,
      y2,
      segment.band ? COLORS.roadA : COLORS.roadB,
    );

    // Two edge lines define the road; the poles carry the neon.
    polygon(
      x1 - w1 - r1,
      y1,
      x1 - w1,
      y1,
      x2 - w2,
      y2,
      x2 - w2 - r2,
      y2,
      COLORS.edgeLeft,
    );
    polygon(
      x1 + w1,
      y1,
      x1 + w1 + r1,
      y1,
      x2 + w2 + r2,
      y2,
      x2 + w2,
      y2,
      COLORS.edgeRight,
    );

    if (segment.index % 6 === 0) {
      drawPost(x1 - w1 - r1 * 2.5, y1, w1 * 0.45, COLORS.postLeft);
      drawPost(x1 + w1 + r1 * 2.5, y1, w1 * 0.45, COLORS.postRight);
    }
  }

  function renderRoad(horizonY: number): void {
    const baseSegment = findSegment(position);
    const basePercent = (position % SEGMENT_LENGTH) / SEGMENT_LENGTH;
    const playerSegment = findSegment(position + playerZ);
    const playerPercent = ((position + playerZ) % SEGMENT_LENGTH) / SEGMENT_LENGTH;
    const playerY =
      playerSegment.p1.world.y +
      (playerSegment.p2.world.y - playerSegment.p1.world.y) * playerPercent;

    let maxY = height;
    let x = 0;
    let dx = -(baseSegment.curve * basePercent);

    for (let n = 0; n < DRAW_DISTANCE; n += 1) {
      const segment = segments[(baseSegment.index + n) % segments.length];
      const looped = segment.index < baseSegment.index;
      const cameraZ = position - (looped ? trackLength : 0);

      project(segment.p1, -x, playerY + CAMERA_HEIGHT, cameraZ, horizonY);
      project(segment.p2, -x - dx, playerY + CAMERA_HEIGHT, cameraZ, horizonY);

      x += dx;
      dx += segment.curve;

      if (
        segment.p1.camera.z <= CAMERA_DEPTH ||
        segment.p2.screen.y >= segment.p1.screen.y ||
        segment.p2.screen.y >= maxY
      ) {
        continue;
      }

      renderSegment(segment);
      maxY = segment.p2.screen.y;
    }
  }

  function drawHaze(horizonY: number): void {
    const haze = ctx.createLinearGradient(
      0,
      horizonY - height * 0.02,
      0,
      horizonY + height * 0.24,
    );
    haze.addColorStop(0, `rgba(${COLORS.haze}, 0.92)`);
    haze.addColorStop(0.55, `rgba(${COLORS.haze}, 0.45)`);
    haze.addColorStop(1, `rgba(${COLORS.haze}, 0)`);
    ctx.fillStyle = haze;
    ctx.fillRect(0, horizonY - height * 0.02, width, height * 0.26);
  }

  function drawVignette(): void {
    const vignette = ctx.createRadialGradient(
      width / 2,
      height * 0.55,
      Math.min(width, height) * 0.3,
      width / 2,
      height * 0.55,
      Math.hypot(width, height) * 0.65,
    );
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.6)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
  }

  function update(dt: number): void {
    const motionScale = reduced ? 0.15 : 1;

    displaySpeed += (targetSpeed - displaySpeed) * (1 - Math.exp(-dt / SMOOTHING_TAU));
    displayCadence += (targetCadence - displayCadence) * (1 - Math.exp(-dt / SMOOTHING_TAU));

    position =
      (position + Math.max(0, displaySpeed) * SPEED_UNITS_PER_KMH * motionScale * dt) % trackLength;
    pedalPhase = (pedalPhase + (Math.max(0, displayCadence) / 60) * dt) % 1;
    pulse = 0.7 + 0.3 * Math.cos(pedalPhase * Math.PI * 2);
    sceneTime += dt;
  }

  function draw(): void {
    resize();
    if (width === 0 || height === 0) return;

    const horizonY = Math.round(height * HORIZON_RATIO);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = COLORS.skyTop;
    ctx.fillRect(0, 0, width, height);

    drawSky(horizonY);
    renderRoad(horizonY);
    drawHaze(horizonY);
    drawVignette();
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
