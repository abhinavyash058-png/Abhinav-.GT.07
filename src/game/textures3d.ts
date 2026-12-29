import * as THREE from 'three';
import { CountryRoadId, TrackDefinition, TrackId } from './types';

export interface TrackTextureSet {
  envMap: THREE.Texture;
  skyMap: THREE.CanvasTexture;
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughnessMap: THREE.CanvasTexture;
  asphaltBumpMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  grassRoughnessMap: THREE.CanvasTexture;
  rumbleMap: THREE.CanvasTexture;
  checkerMap: THREE.CanvasTexture;
  dispose: () => void;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function configureColorTexture(
  tex: THREE.CanvasTexture,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1
) {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function configureDataTexture(
  tex: THREE.CanvasTexture,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1
) {
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a true floating-point equirectangular HDRI environment texture
 * tailored to each circuit's sky, sun/moon disc, softbox cloud bands, and ground bounce.
 */
function buildProceduralHdriEnv(
  renderer: THREE.WebGLRenderer,
  track: TrackDefinition
): THREE.Texture {
  const width = 256;
  const height = 128;
  const data = new Float32Array(width * height * 4);

  const skyTop = hexToRgb(track.palette.skyTop).map((v) => Math.pow(v / 255, 2.2));
  const skyMid = hexToRgb(track.palette.skyMid).map((v) => Math.pow(v / 255, 2.2));
  const skyBot = hexToRgb(track.palette.skyBottom).map((v) => Math.pow(v / 255, 2.2));
  const sunRgb = hexToRgb(track.palette.sunColor).map((v) => Math.pow(v / 255, 2.2));
  const grassRgb = hexToRgb(track.palette.grassDark).map((v) => Math.pow(v / 255, 2.2));

  // Sun direction aligns with forward-right sky for cinematic clearcoat specular streaks
  const isNightExpress = track.country === 'japan' || track.country === 'china' || (!track.country && track.id === 'autobahn');
  const sunDir =
    track.country === 'usa'
      ? new THREE.Vector3(-0.32, 0.62, -0.71).normalize()
      : track.country === 'india'
      ? new THREE.Vector3(0.48, 0.34, -0.81).normalize()
      : isNightExpress
      ? new THREE.Vector3(0.45, 0.28, -0.84).normalize()
      : track.id === 'nurburg'
      ? new THREE.Vector3(-0.35, 0.58, -0.73).normalize()
      : new THREE.Vector3(0.52, 0.24, -0.82).normalize();

  const sunIntensity =
    track.country === 'usa' ? 7.0 : track.country === 'india' ? 7.8 : isNightExpress ? 4.8 : track.id === 'nurburg' ? 5.5 : 8.5;
  const skyBoost =
    track.country === 'usa' ? 1.65 : track.country === 'india' ? 1.48 : isNightExpress ? 0.85 : track.id === 'nurburg' ? 1.55 : 1.35;

  const dir = new THREE.Vector3();

  for (let y = 0; y < height; y++) {
    const v = 1 - y / (height - 1); // 1 top (zenith), 0 bottom (nadir)
    const theta = (1 - v) * Math.PI; // 0 zenith .. PI nadir
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);

    for (let x = 0; x < width; x++) {
      const u = x / width;
      const phi = u * Math.PI * 2;
      dir.set(sinTheta * Math.cos(phi), cosTheta, sinTheta * Math.sin(phi));

      let r = 0;
      let g = 0;
      let b = 0;

      if (cosTheta >= 0) {
        const elev = Math.pow(cosTheta, 0.72);
        if (elev < 0.4) {
          const t = elev / 0.4;
          r = lerp(skyBot[0], skyMid[0], t);
          g = lerp(skyBot[1], skyMid[1], t);
          b = lerp(skyBot[2], skyMid[2], t);
        } else {
          const t = (elev - 0.4) / 0.6;
          r = lerp(skyMid[0], skyTop[0], t);
          g = lerp(skyMid[1], skyTop[1], t);
          b = lerp(skyMid[2], skyTop[2], t);
        }

        r *= skyBoost;
        g *= skyBoost;
        b *= skyBoost;

        // Soft studio-like overhead cloud reflection bands for sleek automotive highlights
        const band1 = Math.exp(-Math.pow((cosTheta - 0.58) / 0.14, 2)) * (0.55 + 0.45 * Math.sin(phi * 3.0 + 0.8));
        const band2 = Math.exp(-Math.pow((cosTheta - 0.22) / 0.09, 2)) * (0.4 + 0.6 * Math.cos(phi * 5.0 - 0.4));
        const cloudBoost = (band1 * 0.65 + band2 * 0.45) * (track.id === 'autobahn' ? 0.35 : 0.9);
        r += skyBot[0] * cloudBoost + 0.22 * cloudBoost;
        g += skyBot[1] * cloudBoost + 0.24 * cloudBoost;
        b += skyBot[2] * cloudBoost + 0.28 * cloudBoost;

        // HDR Sun / Moon specular disc + atmospheric bloom halo
        const dot = Math.max(0, dir.dot(sunDir));
        const halo = Math.pow(dot, 22) * (sunIntensity * 0.28);
        const core = Math.pow(dot, 360) * sunIntensity;
        r += sunRgb[0] * (halo + core);
        g += sunRgb[1] * (halo + core);
        b += sunRgb[2] * (halo + core);

        // Warm sodium / neon horizon strip reflections for expressway dusk/night
        if (isNightExpress) {
          const lamps = Math.pow(Math.max(0, Math.sin(phi * 8.0)), 8) * Math.exp(-Math.pow((cosTheta - 0.12) / 0.08, 2));
          if (track.country === 'japan') {
            r += 1.9 * lamps;
            g += 0.55 * lamps;
            b += 1.35 * lamps;
          } else if (track.country === 'china') {
            r += 2.1 * lamps;
            g += 1.15 * lamps;
            b += 0.3 * lamps;
          } else {
            r += 1.9 * lamps;
            g += 1.25 * lamps;
            b += 0.45 * lamps;
          }
        }
      } else {
        // Ground bounce hemisphere
        const gFrac = Math.min(1, -cosTheta * 1.4);
        const bounce = track.id === 'autobahn' ? 0.25 : 0.55;
        r = lerp(skyBot[0] * 0.45, grassRgb[0] * bounce + 0.05, gFrac);
        g = lerp(skyBot[1] * 0.45, grassRgb[1] * bounce + 0.06, gFrac);
        b = lerp(skyBot[2] * 0.45, grassRgb[2] * bounce + 0.05, gFrac);
      }

      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 1;
    }
  }

  const hdrTex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  hdrTex.mapping = THREE.EquirectangularReflectionMapping;
  hdrTex.colorSpace = THREE.LinearSRGBColorSpace;
  hdrTex.magFilter = THREE.LinearFilter;
  hdrTex.minFilter = THREE.LinearFilter;
  hdrTex.needsUpdate = true;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envTarget = pmrem.fromEquirectangular(hdrTex);
  hdrTex.dispose();
  pmrem.dispose();
  return envTarget.texture;
}

function buildSkyDomeTexture(track: TrackDefinition): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, track.palette.skyTop);
  grad.addColorStop(0.36, track.palette.skyMid);
  grad.addColorStop(0.51, track.palette.skyBottom);
  grad.addColorStop(0.58, track.palette.fog);
  grad.addColorStop(1, track.palette.grassDark);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  // Soft wispy clouds
  ctx.save();
  const cloudAlpha = track.id === 'autobahn' ? 0.14 : track.id === 'nurburg' ? 0.32 : 0.24;
  ctx.fillStyle = track.id === 'black-forest' ? '#ffd7b0' : '#dce6f2';
  ctx.globalAlpha = cloudAlpha;
  for (let i = 0; i < 24; i++) {
    const cx = (i * 83) % c.width;
    const cy = 48 + (i * 37) % 66;
    const rw = 36 + (i % 4) * 18;
    const rh = 4 + (i % 3) * 3;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (track.country === 'japan' || (!track.country && track.id === 'autobahn')) {
    ctx.fillStyle = '#e8edf7';
    for (let i = 0; i < 120; i++) {
      const sx = (i * 137) % c.width;
      const sy = (i * 61) % 108;
      ctx.globalAlpha = 0.38 + ((i * 19) % 6) * 0.1;
      ctx.fillRect(sx, sy, i % 7 === 0 ? 2 : 1, i % 7 === 0 ? 2 : 1);
    }
    ctx.globalAlpha = 1;
  }

  // Sun / Moon glow painted smoothly on the far horizon side
  const sunX = c.width * 0.75;
  const sunY = c.height * 0.39;
  const glow = ctx.createRadialGradient(sunX, sunY, 3, sunX, sunY, 54);
  glow.addColorStop(0, track.palette.sunColor);
  glow.addColorStop(0.24, track.palette.sunGlow);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 54, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}

function buildAsphaltMaps(track: TrackDefinition, maxAniso: number) {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  // Base tarmac color
  cctx.fillStyle = track.palette.roadLight;
  cctx.fillRect(0, 0, size, size);

  // Base roughness (matte asphalt ~215/255 = 0.84)
  rctx.fillStyle = 'rgb(216,216,216)';
  rctx.fillRect(0, 0, size, size);

  bctx.fillStyle = 'rgb(128,128,128)';
  bctx.fillRect(0, 0, size, size);

  // Fine mineral aggregate speckle (seeded deterministically)
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1 + rand() * 2.2;
    const bright = rand() > 0.5;
    cctx.fillStyle = bright ? 'rgba(255,255,255,0.065)' : 'rgba(0,0,0,0.095)';
    cctx.fillRect(x, y, w, w);

    const bv = Math.floor(95 + rand() * 68);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, w, w);
  }

  // Polished tire-wear tracks in both lanes (slightly darker albedo, noticeably glossier roughness!)
  const wheelLines = [0.22, 0.34, 0.66, 0.78];
  for (const frac of wheelLines) {
    const wx = size * frac;
    const gradC = cctx.createLinearGradient(wx - 22, 0, wx + 22, 0);
    gradC.addColorStop(0, 'rgba(10,12,16,0)');
    gradC.addColorStop(0.5, 'rgba(10,12,16,0.22)');
    gradC.addColorStop(1, 'rgba(10,12,16,0)');
    cctx.fillStyle = gradC;
    cctx.fillRect(wx - 22, 0, 44, size);

    const gradR = rctx.createLinearGradient(wx - 22, 0, wx + 22, 0);
    const shininess = track.id === 'autobahn' ? 115 : 148;
    gradR.addColorStop(0, 'rgba(216,216,216,0)');
    gradR.addColorStop(0.5, `rgb(${shininess},${shininess},${shininess})`);
    gradR.addColorStop(1, 'rgba(216,216,216,0)');
    rctx.fillStyle = gradR;
    rctx.fillRect(wx - 22, 0, 44, size);
  }

  // Outer white shoulder lines
  cctx.fillStyle = '#eceef0';
  cctx.fillRect(8, 0, 14, size);
  cctx.fillRect(size - 22, 0, 14, size);

  // Subtle painted-line roughness
  rctx.fillStyle = 'rgb(175,175,175)';
  rctx.fillRect(8, 0, 14, size);
  rctx.fillRect(size - 22, 0, 14, size);

  // Bold dashed or Route-66 double yellow center line separating the 2 wide lanes
  cctx.fillStyle = track.palette.laneLight;
  if (track.country === 'usa') {
    cctx.fillRect(size * 0.5 - 12, 0, 8, size);
    cctx.fillRect(size * 0.5 + 4, 24, 8, 200);
    cctx.fillRect(size * 0.5 + 4, 280, 8, 200);
  } else {
    cctx.fillRect(size * 0.5 - 7, 36, 14, 184);
    cctx.fillRect(size * 0.5 - 7, 292, 14, 184);
  }
  rctx.fillStyle = 'rgb(168,168,168)';
  rctx.fillRect(size * 0.5 - 7, 36, 14, 184);
  rctx.fillRect(size * 0.5 - 7, 292, 14, 184);

  return {
    asphaltMap: configureColorTexture(new THREE.CanvasTexture(colorCanvas), maxAniso, 1, 1),
    asphaltRoughnessMap: configureDataTexture(new THREE.CanvasTexture(roughCanvas), maxAniso, 1, 1),
    asphaltBumpMap: configureDataTexture(new THREE.CanvasTexture(bumpCanvas), maxAniso, 1, 1),
  };
}

function buildGrassMaps(track: TrackDefinition, maxAniso: number) {
  const size = 256;
  const cc = document.createElement('canvas');
  cc.width = size;
  cc.height = size;
  const cctx = cc.getContext('2d')!;

  const rc = document.createElement('canvas');
  rc.width = size;
  rc.height = size;
  const rctx = rc.getContext('2d')!;

  cctx.fillStyle = track.palette.grassDark;
  cctx.fillRect(0, 0, size, size);
  rctx.fillStyle = 'rgb(236,236,236)';
  rctx.fillRect(0, 0, size, size);

  let seed = 881;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 2200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 2 + rand() * 5;
    cctx.fillStyle = rand() > 0.45 ? track.palette.grassLight : 'rgba(0,0,0,0.12)';
    cctx.fillRect(x, y, w, w * 0.7);
  }

  return {
    grassMap: configureColorTexture(new THREE.CanvasTexture(cc), maxAniso, 1, 1),
    grassRoughnessMap: configureDataTexture(new THREE.CanvasTexture(rc), maxAniso, 1, 1),
  };
}

function buildRumbleTexture(track: TrackDefinition, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = track.palette.rumbleLight;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = track.palette.rumbleDark;
  ctx.fillRect(0, 64, 64, 64);
  return configureColorTexture(new THREE.CanvasTexture(c), maxAniso, 1, 1);
}

function buildCheckerTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const cols = 16;
  const rows = 4;
  const cw = c.width / cols;
  const ch = c.height / rows;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#f4f1ea' : '#10141a';
      ctx.fillRect(x * cw, y * ch, cw, ch);
    }
  }
  return configureColorTexture(new THREE.CanvasTexture(c), maxAniso, 1, 1);
}

export function createTrackTextures(
  renderer: THREE.WebGLRenderer,
  track: TrackDefinition
): TrackTextureSet {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const envMap = buildProceduralHdriEnv(renderer, track);
  const skyMap = buildSkyDomeTexture(track);
  const { asphaltMap, asphaltRoughnessMap, asphaltBumpMap } = buildAsphaltMaps(track, maxAniso);
  const { grassMap, grassRoughnessMap } = buildGrassMaps(track, maxAniso);
  const rumbleMap = buildRumbleTexture(track, maxAniso);
  const checkerMap = buildCheckerTexture(maxAniso);

  return {
    envMap,
    skyMap,
    asphaltMap,
    asphaltRoughnessMap,
    asphaltBumpMap,
    grassMap,
    grassRoughnessMap,
    rumbleMap,
    checkerMap,
    dispose: () => {
      envMap.dispose();
      skyMap.dispose();
      asphaltMap.dispose();
      asphaltRoughnessMap.dispose();
      asphaltBumpMap.dispose();
      grassMap.dispose();
      grassRoughnessMap.dispose();
      rumbleMap.dispose();
      checkerMap.dispose();
    },
  };
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.08,
    size * 0.5,
    size * 0.5,
    size * 0.48
  );
  grad.addColorStop(0, 'rgba(0,0,0,0.82)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.45)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createBillboardTexture(
  label: string,
  maxAniso: number,
  country?: CountryRoadId
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle =
    country === 'china' ? '#2c0a0e' : country === 'japan' ? '#171029' : country === 'usa' ? '#112238' : '#0d131c';
  ctx.fillRect(0, 0, c.width, c.height);

  // Country tricolor header stripes across top
  const stripeColors =
    country === 'india'
      ? ['#ff9933', '#f8fafc', '#138808']
      : country === 'japan'
      ? ['#f8fafc', '#dc2626', '#f8fafc']
      : country === 'usa'
      ? ['#1d4ed8', '#f8fafc', '#dc2626']
      : country === 'china'
      ? ['#dc2626', '#facc15', '#dc2626']
      : ['#0093d0', '#1d3c8c', '#d9252a'];

  ctx.fillStyle = stripeColors[0];
  ctx.fillRect(0, 0, c.width / 3, 24);
  ctx.fillStyle = stripeColors[1];
  ctx.fillRect(c.width / 3, 0, c.width / 3, 24);
  ctx.fillStyle = stripeColors[2];
  ctx.fillRect((c.width * 2) / 3, 0, c.width / 3, 24);

  ctx.strokeStyle = country === 'china' ? '#facc15' : '#f4f1ea';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 30, c.width - 20, c.height - 40);

  ctx.fillStyle =
    country === 'china'
      ? '#fde047'
      : country === 'japan'
      ? '#fda4af'
      : label === 'TURBO'
      ? '#f59e0b'
      : label === 'M POWER'
      ? '#59c9f7'
      : '#f4f1ea';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, c.width * 0.5, c.height * 0.58);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function createSignTexture(
  text: string,
  bg: string,
  fg: string,
  maxAniso: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
  ctx.fillStyle = fg;
  ctx.font = 'bold 74px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width * 0.5, c.height * 0.54);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function createNameTagSprite(name: string, isCop: boolean): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 56;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = isCop ? 'rgba(20, 52, 118, 0.92)' : 'rgba(11, 16, 24, 0.85)';
  ctx.fillRect(8, 8, c.width - 16, c.height - 16);
  ctx.strokeStyle = isCop ? '#60a5fa' : '#f59e0b';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, c.width - 16, c.height - 16);

  ctx.fillStyle = '#f4f1ea';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isCop ? `★ ${name}` : name, c.width * 0.5, c.height * 0.52);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.35, 0.52, 1);
  sprite.position.set(0, 2.25, 0);
  sprite.renderOrder = 20;
  return sprite;
}

export function getTrackEnvKey(id: TrackId): string {
  return id;
}
