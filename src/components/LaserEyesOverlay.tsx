import { useEffect, useRef, useState } from 'react';
import type { Color, HelperPersona, Square } from '../game/types';
import { CURSED_BOT_META } from '../utils/laserTarget';
import { playLaserChargeSound, playLaserFireSound, playLaserSpareSound } from '../utils/sound';

export interface ActiveLaserEvent {
  id: number;
  persona: Exclude<HelperPersona, 'stockfish'>;
  targetSquare: Square | null;
  targetColor: Color;
  previewOnly?: boolean;
  sparedKing?: boolean;
  isHeal?: boolean;
}

interface LaserEyesOverlayProps {
  event: ActiveLaserEvent | null;
  soundEnabled: boolean;
  onImpact: (event: ActiveLaserEvent) => void;
  onComplete: (event: ActiveLaserEvent) => void;
}

type LaserPhase = 'charge' | 'fire' | 'fade';

interface Point {
  x: number;
  y: number;
}

interface LiveCoords {
  leftEye: Point;
  rightEye: Point;
  avatarCenter: Point;
  avatarRect: DOMRect | null;
  target: Point | null;
  targetRadius: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  trail: Point[];
  gravity: number;
  drag: number;
}

interface Debris {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

interface SmokePuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  alpha: number;
}

interface ChargeParticle {
  angle: number;
  dist: number;
  maxDist: number;
  speed: number;
  eyeIdx: 0 | 1;
  size: number;
  color: string;
}

interface PulsePacket {
  t: number;
  speed: number;
  eyeIdx: 0 | 1;
  size: number;
}

interface Shockwave {
  radius: number;
  maxRadius: number;
  lineWidth: number;
  alpha: number;
  color: string;
  delay: number;
  age: number;
}

function measureLiveCoords(event: ActiveLaserEvent): LiveCoords {
  const meta = CURSED_BOT_META[event.persona];
  const avatarEl = document.querySelector<HTMLElement>('[data-laser-avatar="true"]');

  let avatarRect: DOMRect | null = null;
  let leftEye: Point = { x: 48, y: window.innerHeight - 64 };
  let rightEye: Point = { x: 60, y: window.innerHeight - 64 };
  let avatarCenter: Point = { x: 54, y: window.innerHeight - 64 };

  if (avatarEl) {
    avatarRect = avatarEl.getBoundingClientRect();
    leftEye = {
      x: avatarRect.left + avatarRect.width * meta.eyes.left.x,
      y: avatarRect.top + avatarRect.height * meta.eyes.left.y,
    };
    rightEye = {
      x: avatarRect.left + avatarRect.width * meta.eyes.right.x,
      y: avatarRect.top + avatarRect.height * meta.eyes.right.y,
    };
    avatarCenter = {
      x: avatarRect.left + avatarRect.width / 2,
      y: avatarRect.top + avatarRect.height / 2,
    };
  }

  let target: Point | null = null;
  let targetRadius = 32;
  if (event.targetSquare) {
    const sqEl = document.querySelector<HTMLElement>(`[data-square="${event.targetSquare}"]`);
    if (sqEl) {
      const sqRect = sqEl.getBoundingClientRect();
      target = {
        x: sqRect.left + sqRect.width / 2,
        y: sqRect.top + sqRect.height / 2,
      };
      targetRadius = Math.max(20, sqRect.width * 0.5);
    }
  }

  return { leftEye, rightEye, avatarCenter, avatarRect, target, targetRadius };
}

function drawLightningPath(
  ctx: CanvasRenderingContext2D,
  from: Point,
  to: Point,
  segments: number,
  jitter: number,
  color: string,
  width: number,
  alpha = 1
) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  for (let i = 1; i < segments; i += 1) {
    const t = i / segments;
    const envelope = Math.sin(t * Math.PI);
    const offset = (Math.random() * 2 - 1) * jitter * envelope;
    ctx.lineTo(from.x + dx * t + nx * offset, from.y + dy * t + ny * offset);
  }
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.restore();
}

function drawHelixRibbon(
  ctx: CanvasRenderingContext2D,
  from: Point,
  to: Point,
  timeSec: number,
  phaseOffset: number,
  amplitude: number,
  freq: number,
  color: string,
  width: number,
  alpha: number
) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const steps = Math.max(24, Math.min(72, Math.floor(len / 10)));

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const env = Math.min(1, t * 4) * Math.min(1, (1 - t) * 4 + 0.25);
    const wave = Math.sin(t * len * freq - timeSec * 24 + phaseOffset) * amplitude * env;
    const px = from.x + dx * t + nx * wave;
    const py = from.y + dy * t + ny * wave;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
}

function drawLensFlare(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  intensity: number,
  isHeal = false
) {
  if (intensity <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Core radial bloom
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  if (isHeal) {
    g.addColorStop(0, `rgba(255,255,255,${intensity})`);
    g.addColorStop(0.24, `rgba(254,240,138,${intensity * 0.95})`);
    g.addColorStop(0.55, `rgba(74,222,128,${intensity * 0.75})`);
    g.addColorStop(1, 'rgba(74,222,128,0)');
  } else {
    g.addColorStop(0, `rgba(255,255,255,${intensity})`);
    g.addColorStop(0.22, `rgba(255,235,150,${intensity * 0.9})`);
    g.addColorStop(0.48, `rgba(255,55,35,${intensity * 0.72})`);
    g.addColorStop(1, 'rgba(255,0,0,0)');
  }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();

  // Horizontal & vertical anamorphic streak
  const streakLen = radius * 2.2;
  const sg = ctx.createLinearGradient(x - streakLen, y, x + streakLen, y);
  if (isHeal) {
    sg.addColorStop(0, 'rgba(74,222,128,0)');
    sg.addColorStop(0.38, `rgba(250,204,21,${intensity * 0.55})`);
    sg.addColorStop(0.5, `rgba(255,255,255,${intensity * 0.95})`);
    sg.addColorStop(0.62, `rgba(250,204,21,${intensity * 0.55})`);
    sg.addColorStop(1, 'rgba(74,222,128,0)');
  } else {
    sg.addColorStop(0, 'rgba(255,30,30,0)');
    sg.addColorStop(0.38, `rgba(255,70,40,${intensity * 0.55})`);
    sg.addColorStop(0.5, `rgba(255,255,255,${intensity * 0.95})`);
    sg.addColorStop(0.62, `rgba(255,70,40,${intensity * 0.55})`);
    sg.addColorStop(1, 'rgba(255,30,30,0)');
  }
  ctx.fillStyle = sg;
  ctx.fillRect(x - streakLen, y - Math.max(1.2, radius * 0.08), streakLen * 2, Math.max(2.4, radius * 0.16));

  // Cross diagonal star spikes
  ctx.strokeStyle = isHeal ? `rgba(254,240,138,${intensity * 0.55})` : `rgba(255,240,200,${intensity * 0.5})`;
  ctx.lineWidth = 1.4;
  const d = radius * 1.15;
  ctx.beginPath();
  ctx.moveTo(x - d * 0.7, y - d * 0.7);
  ctx.lineTo(x + d * 0.7, y + d * 0.7);
  ctx.moveTo(x + d * 0.7, y - d * 0.7);
  ctx.lineTo(x - d * 0.7, y + d * 0.7);
  ctx.stroke();

  ctx.restore();
}

const CHARGE_MS = 820;
const FIRE_END_MS = 1720;
const TOTAL_MS = 2620;

export function LaserEyesOverlay({
  event,
  soundEnabled,
  onImpact,
  onComplete,
}: LaserEyesOverlayProps) {
  const [phase, setPhase] = useState<LaserPhase>('charge');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onImpactRef = useRef(onImpact);
  const onCompleteRef = useRef(onComplete);
  onImpactRef.current = onImpact;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!event) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;

    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      if (!canvas) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
    };
    resize();
    window.addEventListener('resize', resize);

    const isHeal = Boolean(event.isHeal);
    setPhase('charge');
    playLaserChargeSound(soundEnabled, isHeal);

    const sparks: Spark[] = [];
    const debris: Debris[] = [];
    const smoke: SmokePuff[] = [];
    const shockwaves: Shockwave[] = [];
    const chargeParticles: ChargeParticle[] = Array.from({ length: 34 }, (_, i) => ({
      angle: Math.random() * Math.PI * 2,
      dist: 18 + Math.random() * 58,
      maxDist: 38 + Math.random() * 48,
      speed: 55 + Math.random() * 90,
      eyeIdx: (i % 2) as 0 | 1,
      size: 1.4 + Math.random() * 2.4,
      color: isHeal
        ? i % 3 === 0
          ? '#ffffff'
          : i % 2 === 0
            ? '#facc15'
            : '#4ade80'
        : i % 3 === 0
          ? '#fff6b3'
          : i % 2 === 0
            ? '#ff3333'
            : '#ff8c2a',
    }));
    const packets: PulsePacket[] = Array.from({ length: 10 }, (_, i) => ({
      t: i / 10,
      speed: 2.2 + Math.random() * 1.1,
      eyeIdx: (i % 2) as 0 | 1,
      size: 4 + Math.random() * 4,
    }));

    let impacted = false;
    let enteredFade = false;
    let rafId = 0;
    let lastTs = performance.now();
    const startTs = lastTs;
    let screenFlash = 0;
    let fireballAge = -1;

    const spawnExplosion = (tx: number, ty: number, targetR: number) => {
      screenFlash = isHeal ? 0.95 : 0.85;
      fireballAge = 0;

      // 4 staggered expanding shockwave rings
      if (isHeal) {
        shockwaves.push(
          { radius: 8, maxRadius: targetR * 4.6, lineWidth: 8, alpha: 0.95, color: '#ffffff', delay: 0, age: 0 },
          { radius: 6, maxRadius: targetR * 3.8, lineWidth: 13, alpha: 0.9, color: '#facc15', delay: 0.04, age: 0 },
          { radius: 10, maxRadius: targetR * 5.2, lineWidth: 6, alpha: 0.8, color: '#4ade80', delay: 0.08, age: 0 },
          { radius: 4, maxRadius: targetR * 2.8, lineWidth: 6, alpha: 0.85, color: '#fef08a', delay: 0.14, age: 0 }
        );
      } else {
        shockwaves.push(
          { radius: 8, maxRadius: targetR * 4.4, lineWidth: 9, alpha: 0.95, color: '#ffffff', delay: 0, age: 0 },
          { radius: 6, maxRadius: targetR * 3.5, lineWidth: 14, alpha: 0.88, color: '#ffae42', delay: 0.04, age: 0 },
          { radius: 10, maxRadius: targetR * 5.1, lineWidth: 5, alpha: 0.72, color: '#ff2e2e', delay: 0.09, age: 0 },
          { radius: 4, maxRadius: targetR * 2.7, lineWidth: 6, alpha: 0.8, color: '#fef08a', delay: 0.16, age: 0 }
        );
      }

      // 85 glowing spark embers with velocity trails
      const sparkPalette = isHeal
        ? ['#ffffff', '#fef08a', '#facc15', '#bbf7d0', '#4ade80']
        : ['#ffffff', '#fef08a', '#fb923c', '#ff3b30', '#ff1744'];
      for (let i = 0; i < 85; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = isHeal ? 80 + Math.random() * 340 : 110 + Math.pow(Math.random(), 0.7) * 560;
        sparks.push({
          x: tx + (Math.random() - 0.5) * 12,
          y: ty + (Math.random() - 0.5) * 12,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (isHeal ? 110 : 40),
          life: 0,
          maxLife: isHeal ? 0.65 + Math.random() * 0.95 : 0.45 + Math.random() * 0.95,
          size: 1.6 + Math.random() * 3.6,
          color: sparkPalette[i % sparkPalette.length],
          trail: [],
          gravity: isHeal ? -150 - Math.random() * 120 : 220 + Math.random() * 240,
          drag: 0.955 + Math.random() * 0.025,
        });
      }

      // 22 angular debris / crystal shards tumbling outward
      const debrisPalette = isHeal
        ? ['#ffffff', '#fef08a', '#86efac', '#4ade80']
        : ['#ff6b35', '#2b1212', '#4a1717'];
      for (let i = 0; i < 22; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 90 + Math.random() * 340;
        debris.push({
          x: tx,
          y: ty,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (isHeal ? 120 : 90),
          angle: Math.random() * Math.PI * 2,
          vAngle: (Math.random() - 0.5) * 14,
          size: 4 + Math.random() * 7,
          life: 0,
          maxLife: 0.7 + Math.random() * 0.8,
          color: debrisPalette[i % debrisPalette.length],
        });
      }

      // 20 billowing smoke / divine aura plumes
      for (let i = 0; i < 20; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 22 + Math.random() * 95;
        smoke.push({
          x: tx + (Math.random() - 0.5) * 20,
          y: ty + (Math.random() - 0.5) * 20,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (35 + Math.random() * 55),
          radius: 10 + Math.random() * 14,
          maxRadius: 48 + Math.random() * 58,
          life: 0,
          maxLife: 0.9 + Math.random() * 1.0,
          alpha: isHeal ? 0.28 + Math.random() * 0.22 : 0.34 + Math.random() * 0.28,
        });
      }
    };

    const tick = (now: number) => {
      const elapsedMs = now - startTs;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const timeSec = elapsedMs / 1000;

      if (!impacted && elapsedMs >= CHARGE_MS) {
        impacted = true;
        setPhase('fire');
        const live = measureLiveCoords(event);
        if (event.targetSquare && !event.sparedKing) {
          playLaserFireSound(soundEnabled, event.persona, isHeal);
          if (live.target) {
            spawnExplosion(live.target.x, live.target.y, live.targetRadius);
          }
          // Brief board recoil without changing avatar size
          const boardEl = document.querySelector<HTMLElement>('[data-board-shell="true"]');
          if (boardEl) {
            boardEl.classList.remove('anim-laser-board-shake');
            void boardEl.offsetWidth;
            boardEl.classList.add('anim-laser-board-shake');
          }
          onImpactRef.current(event);
        } else {
          playLaserSpareSound(soundEnabled);
        }
      }

      if (!enteredFade && elapsedMs >= FIRE_END_MS) {
        enteredFade = true;
        setPhase('fade');
      }

      if (ctx && canvas) {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

        const live = measureLiveCoords(event);
        const eyes: [Point, Point] = [live.leftEye, live.rightEye];
        const chargeProgress = Math.min(1, elapsedMs / CHARGE_MS);
        const fireProgress =
          elapsedMs < CHARGE_MS
            ? 0
            : Math.min(1, (elapsedMs - CHARGE_MS) / (FIRE_END_MS - CHARGE_MS));
        const fadeProgress =
          elapsedMs < FIRE_END_MS ? 0 : Math.min(1, (elapsedMs - FIRE_END_MS) / (TOTAL_MS - FIRE_END_MS));
        const isCharging = elapsedMs < CHARGE_MS;
        const isFiring = elapsedMs >= CHARGE_MS && elapsedMs < FIRE_END_MS;
        const hasValidTarget = live.target !== null && !event.sparedKing;

        // Subtle crimson or celestial golden-emerald atmosphere vignette
        const vigAlpha = isCharging
          ? 0.22 + chargeProgress * 0.32
          : isFiring
            ? 0.56 - fireProgress * 0.14
            : Math.max(0, 0.42 * (1 - fadeProgress));
        if (vigAlpha > 0.01) {
          const vg = ctx.createRadialGradient(
            window.innerWidth * 0.5,
            window.innerHeight * 0.5,
            Math.min(window.innerWidth, window.innerHeight) * 0.26,
            window.innerWidth * 0.5,
            window.innerHeight * 0.5,
            Math.max(window.innerWidth, window.innerHeight) * 0.72
          );
          if (isHeal) {
            vg.addColorStop(0, 'rgba(255,255,255,0)');
            vg.addColorStop(0.65, `rgba(74,222,128,${vigAlpha * 0.35})`);
            vg.addColorStop(1, `rgba(234,179,8,${vigAlpha * 0.55})`);
          } else {
            vg.addColorStop(0, 'rgba(200,0,0,0)');
            vg.addColorStop(0.7, `rgba(170,12,12,${vigAlpha * 0.55})`);
            vg.addColorStop(1, `rgba(60,0,0,${vigAlpha})`);
          }
          ctx.fillStyle = vg;
          ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
        }

        // Screen flash on detonation
        if (screenFlash > 0.01) {
          ctx.fillStyle = isHeal
            ? `rgba(254, 240, 138, ${screenFlash * 0.46})`
            : `rgba(255, 225, 195, ${screenFlash * 0.42})`;
          ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
          screenFlash *= Math.pow(0.015, dt);
        }

        // CHARGE PHASE FX: imploding particles, crackling eye bridge, tracking sightlines & spinning lock-on reticle
        if (isCharging) {
          // Thin laser sightlines snapping onto target square
          if (hasValidTarget && live.target) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            for (const eye of eyes) {
              ctx.strokeStyle = isHeal
                ? `rgba(250, 204, 21, ${0.28 + chargeProgress * 0.68})`
                : `rgba(255, 45, 45, ${0.18 + chargeProgress * 0.62})`;
              ctx.lineWidth = 1 + chargeProgress * 2.2;
              ctx.setLineDash([8, 6]);
              ctx.lineDashOffset = -timeSec * 140;
              ctx.beginPath();
              ctx.moveTo(eye.x, eye.y);
              ctx.lineTo(live.target.x, live.target.y);
              ctx.stroke();
            }
            ctx.setLineDash([]);
            ctx.restore();

            // Counter-rotating tactical target reticle or divine crown sunburst
            const tx = live.target.x;
            const ty = live.target.y;
            const lockScale = 1.65 - chargeProgress * 0.72;
            const r = live.targetRadius * lockScale;

            ctx.save();
            ctx.translate(tx, ty);

            // Pulsing warning/blessing fill on square
            const fillG = ctx.createRadialGradient(0, 0, 2, 0, 0, live.targetRadius * 1.15);
            if (isHeal) {
              fillG.addColorStop(0, `rgba(250, 204, 21, ${0.25 + chargeProgress * 0.4})`);
              fillG.addColorStop(1, 'rgba(74, 222, 128, 0)');
            } else {
              fillG.addColorStop(0, `rgba(255, 60, 40, ${0.18 + chargeProgress * 0.34})`);
              fillG.addColorStop(1, 'rgba(255, 0, 0, 0)');
            }
            ctx.fillStyle = fillG;
            ctx.beginPath();
            ctx.arc(0, 0, live.targetRadius * 1.15, 0, Math.PI * 2);
            ctx.fill();

            // Outer rotating ring
            ctx.save();
            ctx.rotate(timeSec * (isHeal ? 3.6 : 5.2));
            ctx.strokeStyle = isHeal
              ? `rgba(250, 204, 21, ${0.45 + chargeProgress * 0.55})`
              : `rgba(255, 65, 55, ${0.45 + chargeProgress * 0.55})`;
            ctx.lineWidth = 2.6;
            ctx.setLineDash(isHeal ? [8, 6] : [12, 8]);
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();

            // Inner counter-rotating ring
            ctx.save();
            ctx.rotate(-timeSec * (isHeal ? 4.8 : 7.5));
            ctx.strokeStyle = isHeal
              ? `rgba(74, 222, 128, ${0.4 + chargeProgress * 0.6})`
              : `rgba(255, 225, 130, ${0.35 + chargeProgress * 0.65})`;
            ctx.lineWidth = 1.8;
            ctx.setLineDash([6, 10]);
            ctx.beginPath();
            ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();

            // Four snapping corner ticks or 8 celestial sunburst rays
            ctx.strokeStyle = isHeal ? '#fef08a' : '#ff3b30';
            ctx.lineWidth = 2.4;
            const tickOut = r + 10;
            const tickIn = Math.max(8, r * 0.48);
            const numTicks = isHeal ? 8 : 4;
            for (let i = 0; i < numTicks; i += 1) {
              const a = (i * Math.PI * 2) / numTicks;
              ctx.beginPath();
              ctx.moveTo(Math.cos(a) * tickIn, Math.sin(a) * tickIn);
              ctx.lineTo(Math.cos(a) * tickOut, Math.sin(a) * tickOut);
              ctx.stroke();
            }
            ctx.restore();
          }

          // Imploding charge rings around the SAME-SIZE 40x40 avatar
          if (live.avatarRect) {
            const ringR = Math.max(12, 58 * (1 - Math.pow(chargeProgress, 0.75)) + 20);
            ctx.save();
            ctx.strokeStyle = isHeal
              ? `rgba(250, 204, 21, ${0.35 + chargeProgress * 0.65})`
              : `rgba(255, 45, 45, ${0.3 + chargeProgress * 0.65})`;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(live.avatarCenter.x, live.avatarCenter.y, ringR, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // Converging plasma sparks pulled into BOTH eyes
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          for (const cp of chargeParticles) {
            const targetEye = eyes[cp.eyeIdx];
            cp.angle += (3.8 + chargeProgress * 6) * dt;
            cp.dist -= cp.speed * (0.65 + chargeProgress * 1.4) * dt;
            if (cp.dist <= 2) {
              cp.dist = cp.maxDist * (0.7 + Math.random() * 0.3);
              cp.angle = Math.random() * Math.PI * 2;
            }
            const px = targetEye.x + Math.cos(cp.angle) * cp.dist;
            const py = targetEye.y + Math.sin(cp.angle) * cp.dist;
            const tailX = targetEye.x + Math.cos(cp.angle - 0.25) * (cp.dist + 8);
            const tailY = targetEye.y + Math.sin(cp.angle - 0.25) * (cp.dist + 8);
            ctx.strokeStyle = cp.color;
            ctx.lineWidth = cp.size;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(tailX, tailY);
            ctx.lineTo(px, py);
            ctx.stroke();
          }
          ctx.restore();

          // Crackling electric bridge jumping between the two eyes
          if (chargeProgress > 0.25) {
            drawLightningPath(ctx, eyes[0], eyes[1], 7, 5 + chargeProgress * 7, isHeal ? '#4ade80' : '#ff3333', 2.4, 0.9);
            drawLightningPath(ctx, eyes[0], eyes[1], 7, 3 + chargeProgress * 4, isHeal ? '#ffffff' : '#fff8cc', 1.1, 0.95);
          }

          // Growing lens flares on BOTH eyes of the 40x40 avatar
          const eyeRadius = 7 + chargeProgress * 19;
          drawLensFlare(ctx, eyes[0].x, eyes[0].y, eyeRadius, 0.55 + chargeProgress * 0.45, isHeal);
          drawLensFlare(ctx, eyes[1].x, eyes[1].y, eyeRadius, 0.55 + chargeProgress * 0.45, isHeal);
        }

        // FIRE & FADE PHASES: twin plasma beams + orbiting helix + lightning + massive explosion
        if ((isFiring || elapsedMs >= FIRE_END_MS) && hasValidTarget && live.target) {
          const beamAlpha = isFiring ? 1 : Math.max(0, 1 - fadeProgress * 1.45);
          const jitterPulse = 0.85 + Math.sin(timeSec * 85) * 0.15;

          if (beamAlpha > 0.02) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';

            for (let eyeIdx = 0; eyeIdx < 2; eyeIdx += 1) {
              const from = eyes[eyeIdx];
              const to = live.target;

              // 1. Massive outer corona (crimson scorch vs celestial emerald heal)
              ctx.strokeStyle = isHeal
                ? `rgba(74, 222, 128, ${0.46 * beamAlpha})`
                : `rgba(239, 30, 30, ${0.42 * beamAlpha})`;
              ctx.lineWidth = 34 * jitterPulse * beamAlpha;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(from.x, from.y);
              ctx.lineTo(to.x, to.y);
              ctx.stroke();

              // 2. Plasma sheath (fiery orange vs radiant gold)
              ctx.strokeStyle = isHeal
                ? `rgba(250, 204, 21, ${0.88 * beamAlpha})`
                : `rgba(255, 78, 32, ${0.88 * beamAlpha})`;
              ctx.lineWidth = 17 * jitterPulse * beamAlpha;
              ctx.beginPath();
              ctx.moveTo(from.x, from.y);
              ctx.lineTo(to.x, to.y);
              ctx.stroke();

              // 3. Shimmering core
              ctx.strokeStyle = isHeal
                ? `rgba(254, 240, 138, ${0.96 * beamAlpha})`
                : `rgba(255, 224, 112, ${0.95 * beamAlpha})`;
              ctx.lineWidth = 8.5 * jitterPulse * beamAlpha;
              ctx.beginPath();
              ctx.moveTo(from.x, from.y);
              ctx.lineTo(to.x, to.y);
              ctx.stroke();

              // 4. Blinding white-hot center laser
              ctx.strokeStyle = `rgba(255, 255, 255, ${beamAlpha})`;
              ctx.lineWidth = 4 * beamAlpha;
              ctx.beginPath();
              ctx.moveTo(from.x, from.y);
              ctx.lineTo(to.x, to.y);
              ctx.stroke();

              // 5. Twin orbiting helical plasma ribbons wrapping the beam
              drawHelixRibbon(
                ctx,
                from,
                to,
                timeSec,
                eyeIdx * Math.PI,
                14 * beamAlpha,
                0.045,
                isHeal ? '#4ade80' : '#ff2b2b',
                3.2 * beamAlpha,
                0.85 * beamAlpha
              );
              drawHelixRibbon(
                ctx,
                from,
                to,
                timeSec,
                eyeIdx * Math.PI + Math.PI,
                11 * beamAlpha,
                0.055,
                isHeal ? '#fef08a' : '#fff099',
                1.8 * beamAlpha,
                0.9 * beamAlpha
              );

              // 6. Crackling jagged plasma arcs whipping around the beam
              drawLightningPath(
                ctx,
                from,
                to,
                16,
                22 * beamAlpha,
                isHeal ? '#22c55e' : '#ff453a',
                2.8,
                0.9 * beamAlpha
              );
              drawLightningPath(
                ctx,
                from,
                to,
                14,
                13 * beamAlpha,
                isHeal ? '#fef08a' : '#fff9db',
                1.5,
                beamAlpha
              );
            }

            // 7. High-energy pulse packets rocketing from eyes -> target
            for (const p of packets) {
              p.t += p.speed * dt;
              if (p.t > 1) p.t -= 1;
              const from = eyes[p.eyeIdx];
              const px = from.x + (live.target.x - from.x) * p.t;
              const py = from.y + (live.target.y - from.y) * p.t;
              const pg = ctx.createRadialGradient(px, py, 0, px, py, p.size * 3.2);
              if (isHeal) {
                pg.addColorStop(0, `rgba(255,255,255,${beamAlpha})`);
                pg.addColorStop(0.4, `rgba(187,247,208,${0.85 * beamAlpha})`);
                pg.addColorStop(1, 'rgba(250,204,21,0)');
              } else {
                pg.addColorStop(0, `rgba(255,255,255,${beamAlpha})`);
                pg.addColorStop(0.4, `rgba(255,220,90,${0.85 * beamAlpha})`);
                pg.addColorStop(1, 'rgba(255,40,20,0)');
              }
              ctx.fillStyle = pg;
              ctx.beginPath();
              ctx.arc(px, py, p.size * 3.2, 0, Math.PI * 2);
              ctx.fill();
            }

            ctx.restore();

            // Intense sustained flares on the 40x40 eyes
            drawLensFlare(ctx, eyes[0].x, eyes[0].y, 26 * jitterPulse, beamAlpha, isHeal);
            drawLensFlare(ctx, eyes[1].x, eyes[1].y, 26 * jitterPulse, beamAlpha, isHeal);

            // Sustained scorching plasma splash right at the impact point
            if (isFiring) {
              drawLensFlare(ctx, live.target.x, live.target.y, live.targetRadius * 1.9 * jitterPulse, 0.95, isHeal);
            }
          }
        }

        // Billowing smoke plumes (scorch ash vs radiant celestial mist)
        for (let i = smoke.length - 1; i >= 0; i -= 1) {
          const sm = smoke[i];
          sm.life += dt;
          if (sm.life >= sm.maxLife) {
            smoke.splice(i, 1);
            continue;
          }
          const k = sm.life / sm.maxLife;
          sm.x += sm.vx * dt;
          sm.y += sm.vy * dt;
          sm.vx *= Math.pow(0.25, dt);
          sm.vy *= Math.pow(0.4, dt);
          const r = sm.radius + (sm.maxRadius - sm.radius) * Math.pow(k, 0.65);
          const a = sm.alpha * (1 - k);

          const sg = ctx.createRadialGradient(sm.x, sm.y, r * 0.1, sm.x, sm.y, r);
          if (isHeal) {
            sg.addColorStop(0, `rgba(254,240,138,${a * 0.4})`);
            sg.addColorStop(0.55, `rgba(187,247,208,${a * 0.25})`);
            sg.addColorStop(1, 'rgba(74,222,128,0)');
          } else {
            sg.addColorStop(0, `rgba(38,16,12,${a})`);
            sg.addColorStop(0.55, `rgba(60,24,18,${a * 0.65})`);
            sg.addColorStop(1, 'rgba(20,10,10,0)');
          }
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(sm.x, sm.y, r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Expanding core nova fireball (rendered brightly on top of smoke)
        if (fireballAge >= 0 && live.target) {
          fireballAge += dt;
          const fbDur = 0.72;
          if (fireballAge < fbDur) {
            const k = fireballAge / fbDur;
            const ease = 1 - Math.pow(1 - k, 3);
            const r = live.targetRadius * (0.55 + ease * 2.55);
            const alpha = Math.pow(1 - k, 1.35);

            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const fg = ctx.createRadialGradient(
              live.target.x,
              live.target.y,
              0,
              live.target.x,
              live.target.y,
              r
            );
            if (isHeal) {
              fg.addColorStop(0, `rgba(255,255,255,${alpha})`);
              fg.addColorStop(0.24, `rgba(254,240,138,${alpha * 0.95})`);
              fg.addColorStop(0.52, `rgba(74,222,128,${alpha * 0.85})`);
              fg.addColorStop(0.8, `rgba(234,179,8,${alpha * 0.6})`);
              fg.addColorStop(1, 'rgba(34,197,94,0)');
            } else {
              fg.addColorStop(0, `rgba(255,255,255,${alpha})`);
              fg.addColorStop(0.24, `rgba(255,244,150,${alpha * 0.95})`);
              fg.addColorStop(0.48, `rgba(255,105,25,${alpha * 0.88})`);
              fg.addColorStop(0.75, `rgba(200,15,15,${alpha * 0.6})`);
              fg.addColorStop(1, 'rgba(80,0,0,0)');
            }
            ctx.fillStyle = fg;
            ctx.beginPath();
            ctx.arc(live.target.x, live.target.y, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }

        // Staggered shockwave rings
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
          const sw = shockwaves[i];
          sw.age += dt;
          if (sw.age < sw.delay) continue;
          const activeT = (sw.age - sw.delay) / 0.56;
          if (activeT >= 1) {
            shockwaves.splice(i, 1);
            continue;
          }
          if (!live.target) continue;
          const ease = 1 - Math.pow(1 - activeT, 3);
          const r = sw.radius + (sw.maxRadius - sw.radius) * ease;
          const a = sw.alpha * (1 - activeT);
          ctx.strokeStyle = sw.color;
          ctx.globalAlpha = a;
          ctx.lineWidth = Math.max(1, sw.lineWidth * (1 - activeT * 0.78));
          ctx.beginPath();
          ctx.arc(live.target.x, live.target.y, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();

        // Angular tumbling debris shards
        for (let i = debris.length - 1; i >= 0; i -= 1) {
          const db = debris[i];
          db.life += dt;
          if (db.life >= db.maxLife) {
            debris.splice(i, 1);
            continue;
          }
          const k = db.life / db.maxLife;
          db.vy += 480 * dt;
          db.x += db.vx * dt;
          db.y += db.vy * dt;
          db.angle += db.vAngle * dt;

          ctx.save();
          ctx.translate(db.x, db.y);
          ctx.rotate(db.angle);
          ctx.globalAlpha = 1 - Math.pow(k, 1.5);
          ctx.fillStyle = db.color;
          ctx.beginPath();
          ctx.moveTo(-db.size, -db.size * 0.45);
          ctx.lineTo(db.size * 0.9, -db.size * 0.15);
          ctx.lineTo(db.size * 0.35, db.size * 0.7);
          ctx.lineTo(-db.size * 0.65, db.size * 0.5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // High-velocity glowing spark embers with velocity trails
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = sparks.length - 1; i >= 0; i -= 1) {
          const sp = sparks[i];
          sp.life += dt;
          if (sp.life >= sp.maxLife) {
            sparks.splice(i, 1);
            continue;
          }
          const k = sp.life / sp.maxLife;
          sp.trail.push({ x: sp.x, y: sp.y });
          if (sp.trail.length > 5) sp.trail.shift();

          sp.vy += sp.gravity * dt;
          const damp = Math.pow(sp.drag, dt * 60);
          sp.vx *= damp;
          sp.vy *= damp;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;

          const a = Math.max(0, 1 - Math.pow(k, 1.25));
          if (sp.trail.length >= 2) {
            ctx.strokeStyle = sp.color;
            ctx.globalAlpha = a * 0.72;
            ctx.lineWidth = Math.max(1, sp.size * (1 - k * 0.4));
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(sp.trail[0].x, sp.trail[0].y);
            for (let j = 1; j < sp.trail.length; j += 1) {
              ctx.lineTo(sp.trail[j].x, sp.trail[j].y);
            }
            ctx.lineTo(sp.x, sp.y);
            ctx.stroke();
          }

          ctx.globalAlpha = a;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, Math.max(0.8, sp.size * (1 - k * 0.5) * 0.65), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Ambient eye flare during early fade when no beam exists (e.g. spared King)
        if (event.sparedKing && !isCharging) {
          const a = Math.max(0, 1 - Math.max(0, elapsedMs - CHARGE_MS) / 900);
          drawLensFlare(ctx, eyes[0].x, eyes[0].y, 16, a * 0.8, isHeal);
          drawLensFlare(ctx, eyes[1].x, eyes[1].y, 16, a * 0.8, isHeal);
        }

        ctx.restore();
      }

      if (elapsedMs >= TOTAL_MS) {
        onCompleteRef.current(event);
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [event?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!event) return null;

  return (
    <div
      aria-live="assertive"
      data-laser-phase={phase}
      data-laser-persona={event.persona}
      data-laser-target={event.targetSquare ?? 'spared'}
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}
