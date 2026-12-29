import { getBmwCar } from './cars';
import { drawRetroBmwSprite, drawRetroCoin, drawRoadProp } from './sprites';
import { findSegmentAtZ } from './tracks';
import { CoinItem, RacerState, TrackDefinition } from './types';

// Internal crisp 16-bit raster resolution scaled up via CSS pixelated rendering
export const RETRO_WIDTH = 640;
export const RETRO_HEIGHT = 360;

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

const MAX_PARTICLES = 96;

export interface RenderFrameState {
  track: TrackDefinition;
  racers: RacerState[];
  coins?: CoinItem[];
  focusRacerId: string;
  timeSec: number;
  countdownSec: number; // > 0 during countdown
  isDemoMode: boolean;
  screenShake: number;
  localSpeedRatio: number;
  isLocalBoosting: boolean;
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  x4: number,
  y4: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

export class RetroRoadRenderer {
  private particles: Particle[] = [];
  private particleCursor = 0;
  private skyOffset = 0;
  private lastCameraZ = 0;

  constructor() {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        life: 0,
        maxLife: 1,
        color: '#fff',
      });
    }
  }

  public emitParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    color: string
  ) {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.life = 0;
    p.maxLife = maxLife;
    p.color = color;
  }

  public updateParticles(dt: number, localRacer: RacerState | undefined) {
    const safeDt = Math.min(dt, 0.05);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += safeDt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
    }

    if (!localRacer) return;
    const baseCx = RETRO_WIDTH * 0.5;
    const baseY = RETRO_HEIGHT - 24;

    if (localRacer.isDrifting) {
      const side = Math.random() > 0.5 ? -28 : 28;
      this.emitParticle(
        baseCx + side + localRacer.driftFactor * 8,
        baseY - 4,
        -localRacer.driftFactor * 55 + (Math.random() - 0.5) * 40,
        -18 - Math.random() * 28,
        5 + Math.random() * 6,
        0.38,
        Math.random() > 0.4 ? '#e8ecef' : '#bfc7d1'
      );
    }

    if (localRacer.isOffRoad && localRacer.speed > 20) {
      const side = Math.random() > 0.5 ? -26 : 26;
      this.emitParticle(
        baseCx + side,
        baseY - 2,
        (Math.random() - 0.5) * 75,
        -30 - Math.random() * 45,
        3 + Math.random() * 3,
        0.28,
        Math.random() > 0.5 ? '#5c4b34' : '#3a6b35'
      );
    }

    if (localRacer.bumpTimer > 0.4) {
      this.emitParticle(
        baseCx + (Math.random() - 0.5) * 60,
        baseY - 22,
        (Math.random() - 0.5) * 180,
        -50 - Math.random() * 70,
        2 + Math.random() * 2,
        0.22,
        Math.random() > 0.5 ? '#fff08a' : '#ff8c2b'
      );
    }
  }

  public render(ctx: CanvasRenderingContext2D, state: RenderFrameState) {
    const { track, racers, focusRacerId, timeSec, countdownSec, screenShake, isLocalBoosting } =
      state;
    const focusRacer = racers.find((r) => r.id === focusRacerId) ?? racers[0];
    if (!focusRacer) return;

    const palette = track.palette;
    const W = RETRO_WIDTH;
    const H = RETRO_HEIGHT;
    const horizonH = Math.round(H * 0.47);

    ctx.imageSmoothingEnabled = false;

    const shakeX = screenShake > 0 ? Math.round((Math.random() - 0.5) * screenShake * 8) : 0;
    const shakeY = screenShake > 0 ? Math.round((Math.random() - 0.5) * screenShake * 5) : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // Track camera curve parallax
    const cameraOffsetZ = 8.5;
    const cameraZ = focusRacer.z - cameraOffsetZ;
    const wrappedCameraZ = ((cameraZ % track.totalLength) + track.totalLength) % track.totalLength;
    const baseSegment = findSegmentAtZ(track, wrappedCameraZ);

    const deltaZ = focusRacer.z - this.lastCameraZ;
    this.lastCameraZ = focusRacer.z;
    const clampedDz = deltaZ < -track.totalLength * 0.5 ? 0 : Math.max(-10, Math.min(20, deltaZ));
    this.skyOffset += baseSegment.curve * clampedDz * 0.55;

    // 1. Crisp Sky Gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonH + 16);
    skyGrad.addColorStop(0, palette.skyTop);
    skyGrad.addColorStop(0.56, palette.skyMid);
    skyGrad.addColorStop(1, palette.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-12, -12, W + 24, H + 24);

    // Stars on Autobahn midnight track
    if (track.id === 'autobahn') {
      ctx.fillStyle = '#e8edf7';
      for (let i = 0; i < 36; i++) {
        const sx = ((i * 97 + Math.round(-this.skyOffset * 0.25)) % W + W) % W;
        const sy = (i * 53) % (horizonH - 36);
        const tw = Math.floor(timeSec * 2 + i) % 5 === 0 ? 2 : 1;
        ctx.fillRect(sx, sy, tw, tw);
      }
    }

    // Crisp retro clouds drifting slowly across horizon
    this.drawClouds(ctx, W, horizonH, this.skyOffset * 0.22 + timeSec * 4, track.id);

    // Sun / Moon disc with tightly clipped sunset scanline cuts
    const sunX =
      ((Math.round(W * 0.72 - this.skyOffset * 0.35)) % (W + 120) + (W + 120)) % (W + 120) - 60;
    const sunY = Math.round(horizonH * 0.58);
    ctx.fillStyle = palette.sunGlow;
    ctx.globalAlpha = 0.26;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.beginPath();
    ctx.arc(sunX, sunY, 32, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = palette.sunColor;
    ctx.fillRect(sunX - 34, sunY - 34, 68, 68);
    if (track.id === 'black-forest') {
      ctx.fillStyle = palette.skyMid;
      for (let y = sunY + 4; y < sunY + 32; y += 6) {
        const sliceH = Math.max(1, Math.floor((y - sunY) / 7));
        ctx.fillRect(sunX - 34, y, 68, sliceH);
      }
    }
    ctx.restore();

    // Layered Parallax Mountains
    this.drawMountainBand(ctx, W, horizonH + 8, this.skyOffset * 0.42, 42, 0.011, palette.mountainFar);
    this.drawMountainBand(ctx, W, horizonH + 14, this.skyOffset * 0.85, 22, 0.019, palette.mountainNear);

    // Base ground fill below horizon prevents any sub-pixel sky peeks
    ctx.fillStyle = palette.grassDark;
    ctx.fillRect(-12, horizonH, W + 24, H - horizonH + 20);

    // Group remote racers and collectible coins by segment index for painter's-algorithm sorting
    const racersBySeg = new Map<number, RacerState[]>();
    for (const r of racers) {
      if (r.id === focusRacer.id) continue;
      const rSeg = findSegmentAtZ(track, r.z);
      let list = racersBySeg.get(rSeg.index);
      if (!list) {
        list = [];
        racersBySeg.set(rSeg.index, list);
      }
      list.push(r);
    }

    const coinsBySeg = new Map<number, CoinItem[]>();
    if (state.coins) {
      for (const coin of state.coins) {
        if (!coin.active) continue;
        const cSeg = findSegmentAtZ(track, coin.z);
        let list = coinsBySeg.get(cSeg.index);
        if (!list) {
          list = [];
          coinsBySeg.set(cSeg.index, list);
        }
        list.push(coin);
      }
    }

    // 2. Classic OutRun / Top Gear Pseudo-3D Projected Road
    // Proper degree-based FOV gives bold scale for roadside pines, gantries & BMW rivals!
    const fovDeg = isLocalBoosting ? 108 : 96;
    const cameraDepth = 1 / Math.tan(((fovDeg * 0.5) * Math.PI) / 180); // ~0.90 normal, ~0.73 boost
    const cameraHeight = 4.95; // slightly higher view frames the wider 2-lane highway cleanly
    const drawDistance = 96;
    const segLen = track.segmentLength;
    const baseIdx = baseSegment.index;
    const playerPercent = (wrappedCameraZ % segLen) / segLen;
    const playerY =
      baseSegment.p1.y + (baseSegment.p2.y - baseSegment.p1.y) * playerPercent;
    const roadHalfWorld = 2.75; // wider 2-lane highway for generous overtaking & safer cornering

    let maxY = H;
    let dx = -(baseSegment.curve * playerPercent);
    let xAcc = 0;

    interface ProjectedSeg {
      segIdx: number;
      screenX: number;
      screenY: number;
      screenW: number;
      scale: number;
      clipY: number;
      hasOverlay: boolean;
    }
    const projectedList: ProjectedSeg[] = [];

    for (let n = 0; n < drawDistance; n++) {
      const segIdx = (baseIdx + n) % track.segments.length;
      const seg = track.segments[segIdx];

      const z1 = n * segLen - playerPercent * segLen;
      const z2 = (n + 1) * segLen - playerPercent * segLen;

      if (z1 <= 0.6 || z2 <= 0.6) {
        xAcc += dx;
        dx += seg.curve;
        continue;
      }

      const relX1 = -focusRacer.x * roadHalfWorld - xAcc * 0.14;
      const relX2 = -focusRacer.x * roadHalfWorld - (xAcc + dx) * 0.14;

      const relY1 = seg.p1.y * 0.18 - playerY * 0.18 - cameraHeight;
      const relY2 = seg.p2.y * 0.18 - playerY * 0.18 - cameraHeight;

      const scale1 = cameraDepth / z1;
      const scale2 = cameraDepth / z2;

      const sx1 = W * 0.5 + scale1 * relX1 * (W * 0.5) * 1.15;
      const sy1 = horizonH - scale1 * relY1 * (H * 0.5) * 1.0;
      const sw1 = scale1 * roadHalfWorld * (W * 0.5) * 1.15;

      const sx2 = W * 0.5 + scale2 * relX2 * (W * 0.5) * 1.15;
      const sy2 = horizonH - scale2 * relY2 * (H * 0.5) * 1.0;
      const sw2 = scale2 * roadHalfWorld * (W * 0.5) * 1.15;

      xAcc += dx;
      dx += seg.curve;

      const hasOverlay =
        seg.props.length > 0 || racersBySeg.has(segIdx) || coinsBySeg.has(segIdx) || segIdx === 1;
      if (hasOverlay) {
        projectedList.push({
          segIdx,
          screenX: sx1,
          screenY: sy1,
          screenW: sw1,
          scale: scale1 * 18.0, // normalized so distant props & cars scale identically to hero player car!
          clipY: maxY,
          hasOverlay: true,
        });
      }

      if (sy2 >= sy1 || sy2 >= maxY) continue;

      // Integer-snapped vertical bounds eliminate 100% of green sub-pixel slits!
      const yTop = Math.floor(sy2);
      const yBot = Math.min(H, Math.ceil(sy1) + 1);
      if (yBot <= yTop) continue;

      const isLight = seg.colorScheme === 'light';
      const grassCol = isLight ? palette.grassLight : palette.grassDark;
      const rumbleCol = isLight ? palette.rumbleLight : palette.rumbleDark;
      const roadCol = isLight ? palette.roadLight : palette.roadDark;
      const laneCol = isLight ? palette.laneLight : palette.laneDark;

      // Full-width grass band
      ctx.fillStyle = grassCol;
      ctx.fillRect(-12, yTop, W + 24, yBot - yTop);

      // Rumble strips (classic red/white or blue/white Bavarian apex curbs)
      const r1 = Math.max(2, sw1 / 6.2);
      const r2 = Math.max(1, sw2 / 6.2);
      drawPolygon(
        ctx,
        sx1 - sw1 - r1,
        yBot,
        sx1 - sw1 + 1,
        yBot,
        sx2 - sw2 + 1,
        yTop,
        sx2 - sw2 - r2,
        yTop,
        rumbleCol
      );
      drawPolygon(
        ctx,
        sx1 + sw1 - 1,
        yBot,
        sx1 + sw1 + r1,
        yBot,
        sx2 + sw2 + r2,
        yTop,
        sx2 + sw2 - 1,
        yTop,
        rumbleCol
      );

      // Solid asphalt surface
      drawPolygon(ctx, sx1 - sw1, yBot, sx1 + sw1, yBot, sx2 + sw2, yTop, sx2 - sw2, yTop, roadCol);

      // Crisp outer white shoulder edge lines
      const edgeW1 = Math.max(1, sw1 * 0.028);
      const edgeW2 = Math.max(0.8, sw2 * 0.028);
      drawPolygon(
        ctx,
        sx1 - sw1,
        yBot,
        sx1 - sw1 + edgeW1,
        yBot,
        sx2 - sw2 + edgeW2,
        yTop,
        sx2 - sw2,
        yTop,
        '#e8eaed'
      );
      drawPolygon(
        ctx,
        sx1 + sw1 - edgeW1,
        yBot,
        sx1 + sw1,
        yBot,
        sx2 + sw2,
        yTop,
        sx2 + sw2 - edgeW2,
        yTop,
        '#e8eaed'
      );

      // Checkered start/finish line on segment 0..1
      if (seg.isStartFinish && seg.index <= 1) {
        const tiles = 12;
        for (let t = 0; t < tiles; t++) {
          const f1 = -1 + (t / tiles) * 2;
          const f2 = -1 + ((t + 1) / tiles) * 2;
          const col = (t + seg.index) % 2 === 0 ? '#f4f1ea' : '#111419';
          drawPolygon(
            ctx,
            sx1 + sw1 * f1,
            yBot,
            sx1 + sw1 * f2,
            yBot,
            sx2 + sw2 * f2,
            yTop,
            sx2 + sw2 * f1,
            yTop,
            col
          );
        }
      } else if (isLight) {
        // Bold dashed center divider separating the 2 lanes
        const lw1 = Math.max(1.5, sw1 * 0.03);
        const lw2 = Math.max(1.0, sw2 * 0.03);
        drawPolygon(ctx, sx1 - lw1, yBot, sx1 + lw1, yBot, sx2 + lw2, yTop, sx2 - lw2, yTop, laneCol);
      }

      maxY = yTop;
    }

    // 3. Draw Roadside Props, Start/Finish Gantry & Opponent BMWs Back-to-Front
    // Only clip segments that actually hold overlays (huge FPS boost!)
    for (let i = projectedList.length - 1; i >= 0; i--) {
      const p = projectedList[i];
      if (p.clipY <= 0 || p.scale < 0.03) continue;
      const seg = track.segments[p.segIdx];

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, Math.max(0, Math.ceil(p.clipY) + 2));
      ctx.clip();

      if (seg.index === 1 && p.scale > 0.06 && p.scale < 5.0) {
        this.drawStartGantry(ctx, p.screenX, p.screenY, p.screenW, p.scale, countdownSec);
      }

      const propScale = p.scale * 0.72;
      for (const prop of seg.props) {
        const pxX = p.screenX + p.screenW * prop.offset;
        drawRoadProp(ctx, prop.type, pxX, p.screenY, propScale, palette.ambientGlow);
      }

      const segCoins = coinsBySeg.get(seg.index);
      if (segCoins) {
        for (const coin of segCoins) {
          const cx = p.screenX + p.screenW * coin.x;
          drawRetroCoin(ctx, cx, p.screenY, p.scale * 0.85, timeSec);
        }
      }

      const segRacers = racersBySeg.get(seg.index);
      if (segRacers) {
        for (const rival of segRacers) {
          const rx = p.screenX + p.screenW * rival.x;
          const rScale = Math.min(1.65, p.scale * 0.92);
          drawRetroBmwSprite(ctx, rx, p.screenY, {
            spec: getBmwCar(rival.carId),
            steer: rival.steerVisual,
            drift: rival.driftFactor,
            braking: rival.isBraking,
            boosting: rival.isBoosting,
            offRoad: rival.isOffRoad,
            bumpFlash: rival.bumpTimer,
            bounceY: Math.sin(timeSec * 16 + rival.z) * (rival.speed > 10 ? 0.9 : 0),
            timeSec,
            scale: rScale,
            label: rival.name,
            isLocal: false,
            isCop: Boolean(rival.isCop),
          });
        }
      }

      ctx.restore();
    }

    // 4. Particles (tire smoke, dirt spray, sparks)
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
      ctx.globalAlpha = alpha * 0.85;
      ctx.fillStyle = pt.color;
      ctx.fillRect(
        Math.round(pt.x - pt.size * 0.5),
        Math.round(pt.y - pt.size * 0.5),
        Math.round(pt.size),
        Math.round(pt.size)
      );
    }
    ctx.globalAlpha = 1;

    // 5. Local Player BMW in foreground
    const localBounce =
      (focusRacer.isOffRoad ? Math.sin(timeSec * 45) * 3.0 : Math.sin(timeSec * 18) * 0.65) *
      Math.min(1, focusRacer.speed / 60);
    drawRetroBmwSprite(ctx, W * 0.5, H - 16, {
      spec: getBmwCar(focusRacer.carId),
      steer: focusRacer.steerVisual,
      drift: focusRacer.driftFactor,
      braking: focusRacer.isBraking,
      boosting: focusRacer.isBoosting,
      offRoad: focusRacer.isOffRoad,
      bumpFlash: focusRacer.bumpTimer,
      bounceY: localBounce,
      timeSec,
      scale: 1.28,
      isLocal: true,
      isCop: Boolean(focusRacer.isCop),
    });

    // 6. Nitro radial speed lines
    if (isLocalBoosting) {
      ctx.strokeStyle = 'rgba(220, 240, 255, 0.45)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + Math.sin(timeSec * 12 + i) * 0.08;
        const inner = 155 + ((timeSec * 420 + i * 37) % 85);
        const outer = inner + 55;
        ctx.beginPath();
        ctx.moveTo(W * 0.5 + Math.cos(ang) * inner, H * 0.5 + Math.sin(ang) * inner * 0.62);
        ctx.lineTo(W * 0.5 + Math.cos(ang) * outer, H * 0.5 + Math.sin(ang) * outer * 0.62);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawClouds(
    ctx: CanvasRenderingContext2D,
    w: number,
    horizonH: number,
    offset: number,
    trackId: TrackDefinition['id']
  ) {
    const cloudColor =
      trackId === 'autobahn'
        ? 'rgba(55, 76, 118, 0.35)'
        : trackId === 'nurburg'
        ? 'rgba(228, 236, 242, 0.52)'
        : 'rgba(242, 168, 120, 0.28)';
    ctx.fillStyle = cloudColor;
    for (let i = 0; i < 5; i++) {
      const cx = (((i * 165 - offset) % (w + 180)) + (w + 180)) % (w + 180) - 90;
      const cy = 26 + (i % 3) * 26;
      const cw = 68 + (i % 2) * 28;
      ctx.fillRect(Math.round(cx), cy, cw, 8);
      ctx.fillRect(Math.round(cx + 12), cy - 6, cw - 24, 6);
    }
    void horizonH;
  }

  private drawStartGantry(
    ctx: CanvasRenderingContext2D,
    cx: number,
    y: number,
    roadHalfW: number,
    scale: number,
    countdownSec: number
  ) {
    const postOffset = roadHalfW * 1.16;
    const gantryH = Math.max(12, 112 * scale);
    const postW = Math.max(2, 10 * scale);

    ctx.fillStyle = '#1f2633';
    ctx.fillRect(cx - postOffset - postW, y - gantryH, postW, gantryH);
    ctx.fillRect(cx + postOffset, y - gantryH, postW, gantryH);

    const bannerH = Math.max(4, 24 * scale);
    const totalW = (postOffset + postW) * 2;
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(cx - postOffset - postW, y - gantryH, totalW, bannerH);

    // Bavarian M-stripe header across gantry
    const stripeH = Math.max(1, bannerH * 0.26);
    ctx.fillStyle = '#0093d0';
    ctx.fillRect(cx - postOffset - postW, y - gantryH, totalW / 3, stripeH);
    ctx.fillStyle = '#1d3c8c';
    ctx.fillRect(cx - postOffset - postW + totalW / 3, y - gantryH, totalW / 3, stripeH);
    ctx.fillStyle = '#d9252a';
    ctx.fillRect(cx - postOffset - postW + (totalW * 2) / 3, y - gantryH, totalW / 3, stripeH);

    // Starting lights (3-2-1-GO)
    if (scale > 0.2) {
      const spacing = Math.max(5, 20 * scale);
      const r = Math.max(2, 4.8 * scale);
      for (let i = 0; i < 3; i++) {
        const lx = cx + (i - 1) * spacing;
        const ly = y - gantryH + bannerH * 0.62;
        ctx.fillStyle =
          countdownSec > 0
            ? 3 - i <= countdownSec
              ? '#ff2a2a'
              : '#3b1518'
            : '#22e56b';
        ctx.beginPath();
        ctx.arc(lx, ly, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawMountainBand(
    ctx: CanvasRenderingContext2D,
    w: number,
    baseY: number,
    offset: number,
    amp: number,
    freq: number,
    color: string
  ) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-12, baseY + 25);
    const step = 8;
    for (let x = -12; x <= w + 18; x += step) {
      const wx = x + offset;
      const h =
        Math.abs(Math.sin(wx * freq) * amp) +
        Math.abs(Math.sin(wx * freq * 2.1 + 1.3) * amp * 0.38);
      ctx.lineTo(x, Math.round(baseY - h));
    }
    ctx.lineTo(w + 24, baseY + 25);
    ctx.closePath();
    ctx.fill();
  }
}
