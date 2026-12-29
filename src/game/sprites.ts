import { BmwCarSpec, PropType } from './types';

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export interface DrawCarOptions {
  spec: BmwCarSpec;
  steer: number; // -1 left .. 1 right
  drift: number; // -1 .. 1
  braking: boolean;
  boosting: boolean;
  offRoad: boolean;
  bumpFlash: number; // 0 .. 1
  bounceY: number;
  timeSec: number;
  scale: number; // 1 = ~80px wide hero player car
  label?: string;
  isLocal?: boolean;
  isCop?: boolean;
}

/**
 * Draws a crisp retro 16-bit rear-view BMW sprite at (cx, bottomY).
 * Every model has bespoke silhouette details (wing, louvers, M-stripes, exhausts, lights).
 */
export function drawRetroBmwSprite(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bottomY: number,
  opts: DrawCarOptions
) {
  const { spec, steer, drift, braking, boosting, bumpFlash, bounceY, timeSec, scale } = opts;
  if (scale < 0.08) return;

  ctx.save();
  ctx.translate(Math.round(cx), Math.round(bottomY + bounceY * scale));

  // Subtle drift roll/skew feel
  const bodyShift = Math.round((steer * 3.5 + drift * 6.5) * scale);
  const tilt = (steer * 0.03 + drift * 0.08);
  if (Math.abs(tilt) > 0.005) {
    ctx.rotate(tilt);
  }
  ctx.scale(scale, scale);

  // Ground contact shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(-46, -5, 92, 9);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.fillRect(-50, -3, 100, 6);

  const p = spec.primaryColor;
  const s = spec.secondaryColor;
  const a = spec.accentColor;

  // Rear tires (wide Motorsport slicks)
  const tireOffset = Math.round(steer * 2);
  px(ctx, -40 + tireOffset, -16, 15, 16, '#14171c');
  px(ctx, 25 + tireOffset, -16, 15, 16, '#14171c');
  // Subtle tire tread glint
  const treadFlicker = Math.floor(timeSec * 24) % 2 === 0;
  px(ctx, -38 + tireOffset, treadFlicker ? -12 : -8, 11, 2, '#2a303a');
  px(ctx, 27 + tireOffset, treadFlicker ? -8 : -12, 11, 2, '#2a303a');

  // Lower rear diffuser / bumper apron
  px(ctx, -39, -15, 78, 10, '#181d26');
  px(ctx, -34, -13, 68, 8, '#232a36');

  // Exhaust pipes (dual or quad Motorsport tips)
  const pipeFlicker = Math.floor(timeSec * 30) % 2 === 0;
  if (spec.exhaustCount === 4) {
    // Classic M3 GTR / M5 / E92 GTS quad tips
    const xs = [-17, -11, 6, 12];
    for (const ex of xs) {
      px(ctx, ex, -9, 5, 4, '#9aa5b5');
      px(ctx, ex + 1, -8, 3, 2, '#0b0d12');
    }
    if (boosting) {
      for (const ex of xs) {
        const len = pipeFlicker ? 11 : 7;
        px(ctx, ex - 1, -6, 7, len, '#18a4ff');
        px(ctx, ex + 1, -5, 3, len - 2, '#fff5b8');
      }
    }
  } else {
    const xs = [-24, 16];
    for (const ex of xs) {
      px(ctx, ex, -9, 7, 4, '#9aa5b5');
      px(ctx, ex + 1, -8, 5, 2, '#0b0d12');
    }
    if (boosting) {
      for (const ex of xs) {
        const len = pipeFlicker ? 13 : 8;
        px(ctx, ex - 1, -6, 9, len, '#ff731d');
        px(ctx, ex + 1, -6, 5, len - 2, '#ffe88a');
        px(ctx, ex + 2, -6, 3, Math.max(2, len - 5), '#ffffff');
      }
    }
  }

  // Main rear body & box-flared fenders
  px(ctx, -41, -24, 82, 12, '#0c0f14'); // dark crisp outline
  px(ctx, -40, -23, 80, 11, s);
  px(ctx, -38, -32, 76, 19, '#0c0f14');
  px(ctx, -37, -31, 74, 17, p);

  // Subtle top highlight along rear deck edge
  px(ctx, -35, -31, 70, 3, '#ffffff');
  ctx.globalAlpha = 0.25;
  px(ctx, -35, -31, 70, 3, '#ffffff');
  ctx.globalAlpha = 1;

  // Bumper seam shadow
  px(ctx, -39, -18, 78, 2, 'rgba(0,0,0,0.35)');

  // Side perspective shift hints when steering
  if (Math.abs(steer) > 0.2) {
    if (steer > 0) {
      px(ctx, -43, -29, 5, 16, s);
      px(ctx, -42, -39, 4, 11, '#252d3a');
    } else {
      px(ctx, 38, -29, 5, 16, s);
      px(ctx, 38, -39, 4, 11, '#252d3a');
    }
  }

  // Signature BMW Motorsport liveries
  if (spec.stripeStyle === 'm-classic') {
    // E30 M3 diagonal-feel Motorsport tricolor stripes across trunk corner
    px(ctx, -20, -29, 4, 12, '#0093d0');
    px(ctx, -16, -29, 4, 12, '#1d3c8c');
    px(ctx, -12, -29, 4, 12, '#d9252a');
    // Subtle bumper stripe
    px(ctx, -37, -19, 74, 2, '#d9252a');
  } else if (spec.stripeStyle === 'gtr-side') {
    // E46 M3 GTR iconic blue & silver racing livery
    px(ctx, -37, -23, 18, 8, '#1d4ea6');
    px(ctx, 19, -23, 18, 8, '#1d4ea6');
    px(ctx, -37, -30, 10, 7, '#0093d0');
    px(ctx, 27, -30, 10, 7, '#0093d0');
  } else if (spec.stripeStyle === 'm1-wedge') {
    // Classic M1 rear louvers & white accent band
    px(ctx, -36, -23, 72, 2, '#f4f1ea');
    px(ctx, -34, -27, 68, 2, '#14171c');
  } else if (spec.stripeStyle === 'gts-roof') {
    // M3 GTS black center racing accent
    px(ctx, -37, -30, 74, 2, a);
    px(ctx, -14, -29, 28, 3, '#14171c');
  } else if (spec.stripeStyle === 'm-clean') {
    px(ctx, -37, -22, 74, 2, '#1d222b');
    px(ctx, -18, -28, 3, 7, '#0093d0');
    px(ctx, -15, -28, 3, 7, '#1d3c8c');
    px(ctx, -12, -28, 3, 7, '#d9252a');
  } else if (spec.stripeStyle === 'e31-gt') {
    // Sleek 90s V12 GT rear black garnish & subtle chrome beltline
    px(ctx, -37, -26, 74, 3, '#171a20');
    px(ctx, -37, -21, 74, 2, '#c8d0da');
  } else if (spec.stripeStyle === 'f80-cs') {
    // Modern M3 CS black diffuser accent & subtle M tricolor corner badge
    px(ctx, -36, -18, 72, 3, '#12151a');
    px(ctx, 18, -29, 3, 6, '#0093d0');
    px(ctx, 21, -29, 3, 6, '#1d3c8c');
    px(ctx, 24, -29, 3, 6, '#d9252a');
  } else if (spec.stripeStyle === 'csl-red') {
    // M4 CSL signature red racing pinstripes & exposed carbon trunk band
    px(ctx, -37, -30, 74, 3, '#1a1e24');
    px(ctx, -37, -27, 74, 1, '#d9252a');
    px(ctx, -36, -17, 72, 2, '#d9252a');
  }

  // Cabin / greenhouse shifted slightly with steering for 3D parallax feel
  const cabX = bodyShift * 0.45;
  px(ctx, -30 + cabX, -45, 60, 15, '#0c0f14');
  px(ctx, -29 + cabX, -44, 58, 14, spec.stripeStyle === 'gts-roof' ? '#171b22' : p);

  // Rear window glass (retro angled shading)
  px(ctx, -24 + cabX, -41, 48, 9, '#1b2b42');
  px(ctx, -21 + cabX, -40, 16, 3, '#3c5d85');
  px(ctx, -20 + cabX, -35, 39, 2, '#111b2a');
  // Subtle interior roll cage hint on GTR/GTS/E30
  if (spec.id === 'e46-gtr' || spec.id === 'e92-gts' || spec.id === 'e30-m3') {
    px(ctx, -22 + cabX, -40, 2, 8, spec.id === 'e92-gts' ? '#f26a1b' : '#b8c4d4');
    px(ctx, 20 + cabX, -40, 2, 8, spec.id === 'e92-gts' ? '#f26a1b' : '#b8c4d4');
  }

  // Iconic M1 rear louvers
  if (spec.wingStyle === 'louver') {
    for (let ly = -41; ly <= -33; ly += 2) {
      px(ctx, -24 + cabX, ly, 48, 1, '#14171c');
    }
  }

  // Flashing retro German POLIZEI roof lightbar when driving as a Cop
  if (opts.isCop) {
    const flashBlue = Math.floor(timeSec * 10) % 2 === 0;
    px(ctx, -21 + cabX, -51, 42, 6, '#141820');
    px(ctx, -20 + cabX, -50, 17, 4, flashBlue ? '#00a8ff' : '#0f3f70');
    px(ctx, -3 + cabX, -50, 6, 4, '#f4f1ea');
    px(ctx, 3 + cabX, -50, 17, 4, flashBlue ? '#701218' : '#ff2a2a');
    if (flashBlue) {
      ctx.fillStyle = 'rgba(0, 168, 255, 0.35)';
      ctx.fillRect(-30 + cabX, -56, 30, 14);
    } else {
      ctx.fillStyle = 'rgba(255, 42, 42, 0.35)';
      ctx.fillRect(0 + cabX, -56, 30, 14);
    }
    // Polizei stripe along rear deck
    px(ctx, -36, -21, 72, 2, '#0093d0');
  }

  // Rear side mirrors
  px(ctx, -36 + cabX * 0.7, -34, 6, 4, '#0c0f14');
  px(ctx, -35 + cabX * 0.7, -33, 4, 2, p);
  px(ctx, 30 + cabX * 0.7, -34, 6, 4, '#0c0f14');
  px(ctx, 31 + cabX * 0.7, -33, 4, 2, p);

  // Iconic Rear Wing / Spoiler variants
  if (spec.wingStyle === 'tall-box') {
    // E30 M3 Sport Evo iconic tall rear wing
    px(ctx, -34, -36, 4, 6, '#14171c');
    px(ctx, 30, -36, 4, 6, '#14171c');
    px(ctx, -38, -39, 76, 4, '#0c0f14');
    px(ctx, -37, -38, 74, 2, p);
    px(ctx, -37, -37, 74, 1, '#d9252a');
  } else if (spec.wingStyle === 'gt-carbon' || spec.wingStyle === 'gts-wing') {
    // Tall touring-car GT wing
    px(ctx, -26, -40, 4, 10, '#161a21');
    px(ctx, 22, -40, 4, 10, '#161a21');
    px(ctx, -40, -44, 80, 5, '#0b0e13');
    px(ctx, -39, -43, 78, 2, '#2d3748');
    px(ctx, -41, -46, 4, 9, spec.wingStyle === 'gts-wing' ? '#f26a1b' : '#1d4ea6');
    px(ctx, 37, -46, 4, 9, spec.wingStyle === 'gts-wing' ? '#f26a1b' : '#1d4ea6');
  } else if (spec.wingStyle === 'lip-sport') {
    px(ctx, -35, -34, 70, 4, '#0c0f14');
    px(ctx, -34, -33, 68, 2, spec.id === 'f80-m3' ? '#1a1e24' : p);
  } else if (spec.wingStyle === 'ducktail') {
    // Signature M4 CSL integrated upturned ducktail spoiler with red edge
    px(ctx, -38, -36, 76, 6, '#0c0f14');
    px(ctx, -37, -35, 74, 4, p);
    px(ctx, -37, -35, 74, 1, '#d9252a');
    px(ctx, -22, -37, 44, 2, '#1a1e24');
  } else if (spec.wingStyle === 'subtle') {
    px(ctx, -33, -32, 66, 2, s);
  }

  // Classic wide BMW L-shaped / block / laser taillights
  const tailColor = braking ? '#ff2a2a' : '#a8181c';
  const tailCore = braking ? '#ff9f9f' : '#e02f35';
  if (spec.id === 'g82-csl') {
    // Bright crisp laser-style twin-slat red taillights
    px(ctx, -36, -26, 17, 5, '#111419');
    px(ctx, -35, -25, 15, 1, '#ff4d4d');
    px(ctx, -35, -23, 15, 1, braking ? '#ffaaaa' : '#e02f35');
    px(ctx, 19, -26, 17, 5, '#111419');
    px(ctx, 20, -25, 15, 1, '#ff4d4d');
    px(ctx, 20, -23, 15, 1, braking ? '#ffaaaa' : '#e02f35');
  } else {
    px(ctx, -35, -26, 15, 6, '#14171c');
    px(ctx, -34, -25, 13, 4, tailColor);
    px(ctx, -33, -24, 6, 2, tailCore);
    px(ctx, -25, -23, 3, 2, '#f5d287'); // reverse/amber corner

    px(ctx, 20, -26, 15, 6, '#14171c');
    px(ctx, 21, -25, 13, 4, tailColor);
    px(ctx, 27, -24, 6, 2, tailCore);
    px(ctx, 22, -23, 3, 2, '#f5d287');
  }

  // Brake light glow halo
  if (braking) {
    ctx.fillStyle = 'rgba(255, 35, 35, 0.35)';
    ctx.fillRect(-38, -28, 21, 10);
    ctx.fillRect(17, -28, 21, 10);
  }

  // Center License Plate ("M · GP 92")
  px(ctx, -10, -25, 20, 6, '#f2f0ea');
  px(ctx, -10, -25, 3, 6, '#1d4ea6'); // EU Euroband
  px(ctx, -6, -23, 14, 2, '#1f242d');

  // Bavarian quartered round emblem silhouette (blue/white) centered on trunk
  px(ctx, -3, -30, 6, 4, '#14171c');
  px(ctx, -2, -29, 2, 1, '#0093d0');
  px(ctx, 0, -29, 2, 1, '#f4f1ea');
  px(ctx, -2, -28, 2, 1, '#f4f1ea');
  px(ctx, 0, -28, 2, 1, '#0093d0');

  // Hit / collision white flash overlay
  if (bumpFlash > 0.1) {
    ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.6, bumpFlash * 0.6)})`;
    ctx.fillRect(-40, -45, 80, 42);
  }

  ctx.restore();

  // Floating nameplate above rival cars
  if (opts.label && scale > 0.2 && scale < 0.92 && !opts.isLocal) {
    ctx.save();
    ctx.font = 'bold 9px "Silkscreen", monospace';
    ctx.textAlign = 'center';
    const labelY = Math.round(bottomY - 56 * scale - 4);
    const labelText = opts.label;
    const tw = ctx.measureText(labelText).width;
    ctx.fillStyle = opts.isCop ? 'rgba(13, 45, 92, 0.9)' : 'rgba(10, 14, 20, 0.78)';
    ctx.fillRect(Math.round(cx - tw / 2 - 4), labelY - 9, Math.round(tw + 8), 11);
    ctx.fillStyle = opts.isCop ? '#59c9f7' : '#f4f1ea';
    ctx.fillText(labelText, Math.round(cx), labelY);
    ctx.restore();
  }
}

/**
 * Draws a spinning retro gold collectible coin scaled with road perspective.
 */
export function drawRetroCoin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  timeSec: number
) {
  if (scale < 0.08 || scale > 3.2) return;
  const spin = Math.abs(Math.cos(timeSec * 5 + x * 0.05));
  const w = Math.max(4, Math.round(24 * spin * scale));
  const h = Math.max(6, Math.round(26 * scale));
  const bob = Math.sin(timeSec * 6 + y * 0.04) * 5 * scale;
  const drawY = Math.round(y - 20 * scale - bob);

  ctx.save();
  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(Math.round(x - 10 * scale), Math.round(y - 3 * scale), Math.round(20 * scale), Math.max(2, Math.round(4 * scale)));

  // Outer gold rim
  ctx.fillStyle = '#1f1606';
  ctx.fillRect(Math.round(x - w * 0.5 - 1), drawY - h - 1, w + 2, h + 2);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(Math.round(x - w * 0.5), drawY - h, w, h);
  ctx.fillStyle = '#ffe27a';
  if (w > 5) {
    ctx.fillRect(Math.round(x - w * 0.3), drawY - h + Math.max(1, Math.round(3 * scale)), Math.max(2, Math.round(w * 0.6)), Math.max(2, h - Math.round(6 * scale)));
  }
  ctx.restore();
}

/**
 * Draws crisp retro roadside props scaled with perspective.
 */
export function drawRoadProp(
  ctx: CanvasRenderingContext2D,
  type: PropType,
  x: number,
  y: number,
  scale: number,
  ambientGlow: boolean
) {
  if (scale < 0.04 || scale > 6.5) return;

  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(scale, scale);

  switch (type) {
    case 'pine': {
      // Trunk
      px(ctx, -6, -24, 12, 24, '#473020');
      // Layered retro pixel pine boughs
      px(ctx, -40, -46, 80, 26, '#14331d');
      px(ctx, -36, -56, 72, 18, '#1e4d2c');
      px(ctx, -30, -82, 60, 28, '#14331d');
      px(ctx, -26, -92, 52, 18, '#235933');
      px(ctx, -18, -118, 36, 28, '#1a4226');
      px(ctx, -12, -132, 24, 18, '#2d6b3f');
      px(ctx, -6, -142, 12, 12, '#3d824f');
      break;
    }

    case 'lamp': {
      px(ctx, -4, -120, 8, 120, '#3e4756');
      const armDir = x < 320 ? 1 : -1;
      px(ctx, armDir > 0 ? 0 : -34, -120, 34, 6, '#505b6e');
      const lampX = armDir > 0 ? 22 : -36;
      px(ctx, lampX, -116, 16, 8, '#ffd470');
      if (ambientGlow) {
        ctx.fillStyle = 'rgba(255, 200, 90, 0.22)';
        ctx.beginPath();
        ctx.arc(lampX + 8, -112, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 195, 80, 0.1)';
        ctx.beginPath();
        ctx.moveTo(lampX + 8, -108);
        ctx.lineTo(lampX - 36, 0);
        ctx.lineTo(lampX + 52, 0);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }

    case 'billboard-bavaria':
    case 'billboard-mpower':
    case 'billboard-turbo': {
      px(ctx, -44, -84, 8, 84, '#2d3542');
      px(ctx, 36, -84, 8, 84, '#2d3542');
      px(ctx, -56, -110, 112, 48, '#0d1117');
      px(ctx, -52, -106, 104, 40, type === 'billboard-bavaria' ? '#f4f1ea' : '#151c27');
      // M-stripe accent bar along bottom of board
      px(ctx, -52, -74, 34, 8, '#0093d0');
      px(ctx, -18, -74, 36, 8, '#1d3c8c');
      px(ctx, 18, -74, 34, 8, '#d9252a');

      ctx.font = 'bold 14px "Silkscreen", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = type === 'billboard-bavaria' ? '#101824' : '#f4f1ea';
      const txt =
        type === 'billboard-bavaria'
          ? 'BAYERN'
          : type === 'billboard-mpower'
          ? 'M-POWER'
          : 'TURBO 92';
      ctx.fillText(txt, 0, -84);
      break;
    }

    case 'marker-100':
    case 'marker-50': {
      px(ctx, -4, -36, 8, 36, '#394252');
      px(ctx, -16, -64, 32, 32, '#f4f1ea');
      px(ctx, -14, -62, 28, 28, '#d9252a');
      px(ctx, -11, -59, 22, 22, '#f4f1ea');
      ctx.font = 'bold 11px "Silkscreen", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#11161e';
      ctx.fillText(type === 'marker-100' ? '100' : '50', 0, -44);
      break;
    }

    case 'sign-arrow-l':
    case 'sign-arrow-r': {
      px(ctx, -3, -34, 6, 34, '#363d49');
      px(ctx, -20, -60, 40, 28, '#14171c');
      px(ctx, -18, -58, 36, 24, '#f5c518');
      ctx.fillStyle = '#14171c';
      const dir = type === 'sign-arrow-r' ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(-10 * dir, -54);
      ctx.lineTo(10 * dir, -46);
      ctx.lineTo(-10 * dir, -38);
      ctx.lineTo(-4 * dir, -46);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'tire-stack': {
      px(ctx, -20, -14, 40, 14, '#181c22');
      px(ctx, -18, -26, 36, 12, '#d9252a');
      px(ctx, -20, -38, 40, 12, '#181c22');
      px(ctx, -16, -48, 32, 10, '#f4f1ea');
      break;
    }

    case 'grandstand': {
      px(ctx, -84, -82, 168, 82, '#222a36');
      px(ctx, -86, -92, 172, 12, '#d9252a');
      px(ctx, -86, -82, 172, 5, '#0093d0');
      // Pixel crowd rows
      for (let row = 0; row < 4; row++) {
        const ry = -20 - row * 14;
        px(ctx, -78, ry, 156, 8, '#161b24');
        for (let cx = -72; cx <= 68; cx += 12) {
          const colors = ['#f4f1ea', '#0093d0', '#d9252a', '#f2c12e', '#6f879e'];
          px(ctx, cx, ry - 4, 6, 5, colors[(Math.abs(cx + row * 7)) % colors.length]);
        }
      }
      break;
    }

    case 'gantry-highway': {
      // Straddles entire road at x = 0
      px(ctx, -210, -145, 14, 145, '#3b4454');
      px(ctx, 196, -145, 14, 145, '#3b4454');
      px(ctx, -212, -150, 424, 14, '#2a3342');
      px(ctx, -110, -158, 220, 34, '#0d4e96');
      px(ctx, -106, -154, 212, 26, '#1565bd');
      ctx.strokeStyle = '#f4f1ea';
      ctx.lineWidth = 2;
      ctx.strokeRect(-106, -154, 212, 26);
      ctx.font = 'bold 12px "Silkscreen", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f4f1ea';
      ctx.fillText('MUNCHEN  A8', 0, -137);
      break;
    }
  }

  ctx.restore();
}

/**
 * Draws a large front-3/4 or rear hero preview BMW inside the Garage canvas.
 */
export function drawGarageHeroPreview(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  spec: BmwCarSpec,
  timeSec: number
) {
  ctx.clearRect(0, 0, width, height);

  // Retro dark checkered showroom floor
  const horizonY = Math.round(height * 0.56);
  const bg = ctx.createLinearGradient(0, 0, 0, horizonY);
  bg.addColorStop(0, '#0a0f18');
  bg.addColorStop(1, '#1a2538');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, horizonY);

  // M-tricolor showroom wall bands
  ctx.fillStyle = '#0093d0';
  ctx.fillRect(0, horizonY - 26, width, 6);
  ctx.fillStyle = '#1d3c8c';
  ctx.fillRect(0, horizonY - 20, width, 6);
  ctx.fillStyle = '#d9252a';
  ctx.fillRect(0, horizonY - 14, width, 6);

  // Perspective grid floor
  ctx.fillStyle = '#121822';
  ctx.fillRect(0, horizonY, width, height - horizonY);
  ctx.strokeStyle = '#243044';
  ctx.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const y = horizonY + Math.pow(t, 1.8) * (height - horizonY);
    ctx.beginPath();
    ctx.moveTo(0, Math.round(y));
    ctx.lineTo(width, Math.round(y));
    ctx.stroke();
  }
  const cx = width * 0.5;
  for (let i = -5; i <= 5; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * 24, horizonY);
    ctx.lineTo(cx + i * 110, height);
    ctx.stroke();
  }

  // Spotlight glow on turntable
  ctx.fillStyle = 'rgba(244, 241, 234, 0.08)';
  ctx.beginPath();
  ctx.ellipse(cx, horizonY + 56, 130, 26, 0, 0, Math.PI * 2);
  ctx.fill();

  // Gentle sway demo motion
  const steer = Math.sin(timeSec * 1.4) * 0.55;
  const bounce = Math.sin(timeSec * 5) * 0.5;

  drawRetroBmwSprite(ctx, cx, horizonY + 62, {
    spec,
    steer,
    drift: 0,
    braking: Math.sin(timeSec * 2.2) > 0.55,
    boosting: Math.sin(timeSec * 1.1) > 0.72,
    offRoad: false,
    bumpFlash: 0,
    bounceY: bounce,
    timeSec,
    scale: 2.35,
  });
}
