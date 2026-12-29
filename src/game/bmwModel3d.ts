import * as THREE from 'three';
import { BmwCarSpec } from './types';
import { createNameTagSprite } from './textures3d';

export interface Bmw3DHandle {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  wheels: THREE.Object3D[];
  frontWheelPivots: THREE.Object3D[];
  tailLightMat: THREE.MeshStandardMaterial;
  headLightMat: THREE.MeshStandardMaterial;
  flameMeshes: THREE.Mesh[];
  copBar?: {
    group: THREE.Group;
    redMat: THREE.MeshStandardMaterial;
    blueMat: THREE.MeshStandardMaterial;
    light?: THREE.PointLight;
  };
  nameTag?: THREE.Sprite;
  shadowPlane: THREE.Mesh;
  shadowMat: THREE.MeshBasicMaterial;
  carId: BmwCarSpec['id'];
  isCop: boolean;
  label: string;
  dispose: () => void;
}

// Shared wheel & geometry helpers so all 9 BMWs share memory cleanly
let sharedWheelTireGeo: THREE.CylinderGeometry | null = null;
let sharedWheelRimGeo: THREE.CylinderGeometry | null = null;
let sharedSpokeGeo: THREE.BoxGeometry | null = null;
let sharedCaliperGeo: THREE.BoxGeometry | null = null;
let sharedShadowGeo: THREE.PlaneGeometry | null = null;
let sharedRoundelTex: THREE.CanvasTexture | null = null;
let sharedTireMat: THREE.MeshStandardMaterial | null = null;
let sharedRimMat: THREE.MeshStandardMaterial | null = null;
let sharedChromeMat: THREE.MeshStandardMaterial | null = null;
let sharedCarbonMat: THREE.MeshStandardMaterial | null = null;
let sharedGlassMat: THREE.MeshPhysicalMaterial | null = null;

function buildRoundelTexture(): THREE.CanvasTexture {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, s, s);
  ctx.beginPath();
  ctx.arc(32, 32, 30, 0, Math.PI * 2);
  ctx.fillStyle = '#0d1117';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#e6ecf2';
  ctx.stroke();

  // Classic blue/white quadrants
  ctx.beginPath();
  ctx.moveTo(32, 32);
  ctx.arc(32, 32, 20, -Math.PI, -Math.PI * 0.5);
  ctx.fillStyle = '#0093d0';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(32, 32);
  ctx.arc(32, 32, 20, 0, Math.PI * 0.5);
  ctx.fillStyle = '#0093d0';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(32, 32);
  ctx.arc(32, 32, 20, -Math.PI * 0.5, 0);
  ctx.fillStyle = '#f4f1ea';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(32, 32);
  ctx.arc(32, 32, 20, Math.PI * 0.5, Math.PI);
  ctx.fillStyle = '#f4f1ea';
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function ensureSharedCarAssets() {
  if (sharedWheelTireGeo) return;
  sharedWheelTireGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.3, 20);
  sharedWheelTireGeo.rotateZ(Math.PI * 0.5);

  sharedWheelRimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.315, 16);
  sharedWheelRimGeo.rotateZ(Math.PI * 0.5);

  sharedSpokeGeo = new THREE.BoxGeometry(0.33, 0.042, 0.43);
  sharedCaliperGeo = new THREE.BoxGeometry(0.14, 0.14, 0.11);
  sharedShadowGeo = new THREE.PlaneGeometry(3.05, 5.5);
  sharedShadowGeo.rotateX(-Math.PI * 0.5);
  sharedRoundelTex = buildRoundelTexture();

  sharedTireMat = new THREE.MeshStandardMaterial({
    color: 0x15181c,
    roughness: 0.9,
    metalness: 0.05,
  });

  sharedRimMat = new THREE.MeshStandardMaterial({
    color: 0xdce4ec,
    roughness: 0.15,
    metalness: 0.95,
    envMapIntensity: 1.4,
  });

  sharedChromeMat = new THREE.MeshStandardMaterial({
    color: 0xf4f7fa,
    roughness: 0.08,
    metalness: 0.98,
    envMapIntensity: 1.6,
  });

  sharedCarbonMat = new THREE.MeshStandardMaterial({
    color: 0x191d24,
    roughness: 0.34,
    metalness: 0.45,
  });

  sharedGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1320,
    roughness: 0.04,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    ior: 1.54,
    reflectivity: 1.0,
    envMapIntensity: 1.85,
  });
}

function createLowerHullShape(spec: BmwCarSpec): THREE.Shape {
  const s = new THREE.Shape();
  const isExotic = spec.bodyStyle === 'supercar' || spec.bodyStyle === 'hypercar';
  const isHyper = spec.bodyStyle === 'hypercar';
  const frontY = isHyper ? 0.42 : isExotic ? 0.48 : spec.id === 'm1-e26' ? 0.54 : spec.id === 'e31-850' ? 0.68 : 0.78;
  const rearY = isHyper ? 0.72 : isExotic ? 0.76 : spec.id === 'm1-e26' ? 0.76 : 0.84;
  s.moveTo(isExotic ? -2.26 : -2.14, 0.2);
  s.lineTo(isExotic ? 2.24 : 2.14, 0.2);
  s.lineTo(isExotic ? 2.34 : 2.22, 0.36);
  s.lineTo(isExotic ? 2.16 : 2.1, frontY);
  s.lineTo(isExotic ? -1.85 : -1.95, rearY);
  s.lineTo(isExotic ? -2.28 : -2.22, isExotic ? 0.72 : 0.76);
  s.lineTo(isExotic ? -2.3 : -2.22, 0.38);
  s.closePath();
  return s;
}

function createCabinProfile(spec: BmwCarSpec): THREE.Shape {
  const s = new THREE.Shape();
  const isExotic = spec.bodyStyle === 'supercar' || spec.bodyStyle === 'hypercar';
  const isHyper = spec.bodyStyle === 'hypercar';
  const roofH = isHyper ? 1.07 : isExotic ? 1.11 : spec.id === 'm1-e26' ? 1.12 : spec.id === 'e39-m5' ? 1.38 : 1.3;
  const beltY = isExotic ? 0.62 : spec.id === 'm1-e26' ? 0.66 : 0.8;
  if (isExotic) {
    s.moveTo(-1.45, beltY);
    s.lineTo(1.22, beltY);
    s.lineTo(0.28, roofH);
    s.lineTo(-0.78, roofH);
    s.closePath();
  } else {
    s.moveTo(-1.68, beltY);
    s.lineTo(1.12, beltY);
    s.lineTo(0.42, roofH);
    s.lineTo(-0.98, roofH);
    s.closePath();
  }
  return s;
}

export function buildBmw3D(
  spec: BmwCarSpec,
  contactShadowTex: THREE.Texture,
  options: { isCop: boolean; label: string; isLocal: boolean; isSoftwareGl: boolean }
): Bmw3DHandle {
  ensureSharedCarAssets();

  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];

  // Primary glossy clearcoat PBR automotive paint
  const isExotic = spec.bodyStyle === 'supercar' || spec.bodyStyle === 'hypercar';
  const isHyper = spec.bodyStyle === 'hypercar';
  const isFerrari = spec.brand === 'ferrari';
  const isLambo = spec.brand === 'lamborghini';
  const paintColor = options.isCop ? '#f4f7fb' : spec.primaryColor;
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paintColor),
    metalness: options.isCop ? 0.35 : isExotic ? 0.72 : spec.id === 'e46-gtr' || spec.id === 'g82-csl' ? 0.78 : 0.54,
    roughness: options.isCop ? 0.18 : isExotic ? 0.15 : 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.035,
    envMapIntensity: isExotic ? 1.75 : 1.55,
  });
  ownedMaterials.push(paintMat);

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(options.isCop ? '#1847a3' : spec.accentColor),
    metalness: 0.52,
    roughness: 0.24,
    clearcoat: 0.9,
    clearcoatRoughness: 0.06,
  });
  ownedMaterials.push(accentMat);

  const caliperMat = new THREE.MeshStandardMaterial({
    color: options.isCop ? 0x1d6ff2 : 0xd9252a,
    roughness: 0.28,
    metalness: 0.55,
  });
  ownedMaterials.push(caliperMat);

  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xd91c1c,
    emissive: new THREE.Color(0xff1e1e),
    emissiveIntensity: 1.8,
    roughness: 0.18,
    metalness: 0.15,
  });
  ownedMaterials.push(tailLightMat);

  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: new THREE.Color(0xff8c00),
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });
  ownedMaterials.push(amberMat);

  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xfffbe8,
    emissive: new THREE.Color(0xfff1c2),
    emissiveIntensity: 2.1,
    roughness: 0.1,
  });
  ownedMaterials.push(headLightMat);

  const roundelMat = new THREE.MeshStandardMaterial({
    map: sharedRoundelTex!,
    transparent: true,
    roughness: 0.2,
    metalness: 0.4,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  ownedMaterials.push(roundelMat);

  // Soft radial contact shadow directly beneath every BMW for rock-solid grounding
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  ownedMaterials.push(shadowMat);
  const shadowPlane = new THREE.Mesh(sharedShadowGeo!, shadowMat);
  shadowPlane.position.y = 0.045;
  group.add(shadowPlane);

  // 1. Lower Sculpted Chassis Hull (beveled ExtrudeGeometry) aligned with -Z forward
  const lowerHull = createLowerHullShape(spec);
  const hullGeo = new THREE.ExtrudeGeometry(lowerHull, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  hullGeo.translate(0, 0, -0.86);
  hullGeo.rotateY(Math.PI * 0.5);
  ownedGeometries.push(hullGeo);
  const hullMesh = new THREE.Mesh(hullGeo, paintMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  bodyPivot.add(hullMesh);

  // 2. Dark lower aero skirts tucked inside wheel track so tires never clip the body
  const sillGeo = new THREE.BoxGeometry(1.78, 0.18, 4.18);
  ownedGeometries.push(sillGeo);
  const sillMesh = new THREE.Mesh(sillGeo, sharedCarbonMat!);
  sillMesh.position.set(0, 0.25, 0);
  sillMesh.castShadow = true;
  bodyPivot.add(sillMesh);

  // Rear & front upper shoulder flares clearing the rolling tires cleanly
  const flareGeo = new THREE.BoxGeometry(2.02, 0.22, 1.38);
  ownedGeometries.push(flareGeo);
  const rearFlare = new THREE.Mesh(flareGeo, paintMat);
  rearFlare.position.set(0, 0.68, 1.32);
  rearFlare.castShadow = true;
  bodyPivot.add(rearFlare);

  const frontFlare = new THREE.Mesh(flareGeo, paintMat);
  frontFlare.position.set(0, 0.64, -1.36);
  frontFlare.scale.set(0.97, 0.92, 0.9);
  frontFlare.castShadow = true;
  bodyPivot.add(frontFlare);

  // 3. Tapered Upper Cabin Greenhouse — GLASS wraps outside cleanly so rear window gleams!
  const cabinShape = createCabinProfile(spec);
  const glassCoreGeo = new THREE.ExtrudeGeometry(cabinShape, {
    depth: 1.56,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  glassCoreGeo.translate(0, 0, -0.78);
  glassCoreGeo.rotateY(Math.PI * 0.5);
  ownedGeometries.push(glassCoreGeo);
  const glassMesh = new THREE.Mesh(glassCoreGeo, sharedGlassMat!);
  glassMesh.castShadow = true;
  bodyPivot.add(glassMesh);

  // Solid painted (or carbon on GTS/CSL/hypercars) roof cap & slim A/C pillars framing the rear glass
  const roofH = isHyper ? 1.07 : isExotic ? 1.11 : spec.id === 'm1-e26' ? 1.12 : spec.id === 'e39-m5' ? 1.38 : 1.3;
  const roofGeo = new THREE.BoxGeometry(isExotic ? 1.44 : 1.52, 0.075, isExotic ? 1.16 : 1.46);
  ownedGeometries.push(roofGeo);
  const roofMesh = new THREE.Mesh(
    roofGeo,
    spec.id === 'e92-gts' || spec.id === 'g82-csl' || isHyper || spec.id === 'ferrari-laferrari'
      ? sharedCarbonMat!
      : paintMat
  );
  roofMesh.position.set(0, roofH + 0.02, isExotic ? 0.14 : 0.28);
  roofMesh.castShadow = true;
  bodyPivot.add(roofMesh);

  // Exotic side air intake scoops & rear V12 glass louver deck
  if (isExotic) {
    const scoopGeo = new THREE.BoxGeometry(0.18, 0.34, 0.92);
    ownedGeometries.push(scoopGeo);
    for (const sx of [-0.95, 0.95]) {
      const scoop = new THREE.Mesh(scoopGeo, sharedCarbonMat!);
      scoop.position.set(sx, 0.5, 0.45);
      bodyPivot.add(scoop);
    }
    const louverGeo = new THREE.BoxGeometry(1.18, 0.03, 0.14);
    ownedGeometries.push(louverGeo);
    for (let li = 0; li < 4; li++) {
      const slat = new THREE.Mesh(louverGeo, sharedCarbonMat!);
      slat.position.set(0, (isHyper ? 0.78 : 0.82), 1.08 + li * 0.21);
      slat.rotation.x = 0.08;
      bodyPivot.add(slat);
    }
    // Front carbon aero splitter
    const splitterGeo = new THREE.BoxGeometry(1.94, 0.06, 0.38);
    ownedGeometries.push(splitterGeo);
    const splitter = new THREE.Mesh(splitterGeo, sharedCarbonMat!);
    splitter.position.set(0, 0.2, -2.26);
    bodyPivot.add(splitter);
  }

  // Thin crisp rear C-pillars & front A-pillars angled flush along the reflective glass edges
  const pillarGeo = new THREE.BoxGeometry(0.11, isExotic ? 0.48 : 0.54, 0.12);
  ownedGeometries.push(pillarGeo);
  for (const px of [isExotic ? -0.7 : -0.74, isExotic ? 0.7 : 0.74]) {
    const cPillar = new THREE.Mesh(pillarGeo, isExotic ? sharedCarbonMat! : paintMat);
    cPillar.position.set(px, roofH - 0.21, isExotic ? 1.02 : 1.24);
    cPillar.rotation.x = isExotic ? -1.12 : -0.94;
    bodyPivot.add(cPillar);

    const aPillar = new THREE.Mesh(pillarGeo, paintMat);
    aPillar.position.set(px, roofH - 0.22, isExotic ? -0.66 : -0.7);
    aPillar.rotation.x = isExotic ? 1.04 : 0.88;
    bodyPivot.add(aPillar);
  }

  const rearDeckY = isHyper ? 0.72 : isExotic ? 0.76 : spec.id === 'm1-e26' ? 0.76 : 0.84;

  // 4. Side Beltline Accent Stripes & Brand Striping
  const beltGeo = new THREE.BoxGeometry(1.96, 0.085, 3.6);
  ownedGeometries.push(beltGeo);
  const belt = new THREE.Mesh(beltGeo, accentMat);
  belt.position.set(0, isExotic ? 0.5 : 0.62, 0.04);
  bodyPivot.add(belt);

  if (options.isCop) {
    ['#1847a3', '#f4f7fb', '#1847a3'].forEach((col, i) => {
      const sm = new THREE.MeshStandardMaterial({ color: col, roughness: 0.22, metalness: 0.35 });
      ownedMaterials.push(sm);
      const sg = new THREE.BoxGeometry(0.44, 0.032, 0.62);
      ownedGeometries.push(sg);
      const strip = new THREE.Mesh(sg, sm);
      strip.position.set(-0.44 + i * 0.44, rearDeckY + 0.065, 1.86);
      bodyPivot.add(strip);
    });
  } else if (isFerrari && spec.stripeStyle === 'italian-stripe') {
    ['#009246', '#f8fafc', '#ce2b37'].forEach((col, i) => {
      const sm = new THREE.MeshStandardMaterial({ color: col, roughness: 0.18, metalness: 0.3 });
      ownedMaterials.push(sm);
      const sg = new THREE.BoxGeometry(0.16, 0.03, 1.45);
      ownedGeometries.push(sg);
      const strip = new THREE.Mesh(sg, sm);
      strip.position.set(-0.16 + i * 0.16, isHyper ? 0.56 : 0.6, -1.45);
      strip.rotation.x = 0.14;
      bodyPivot.add(strip);
    });
  } else if (isLambo && (spec.stripeStyle === 'aero-trim' || spec.stripeStyle === 'carbon-blade')) {
    const sm = new THREE.MeshStandardMaterial({ color: spec.accentColor, roughness: 0.2, metalness: 0.4 });
    ownedMaterials.push(sm);
    const sg = new THREE.BoxGeometry(1.94, 0.045, 0.14);
    ownedGeometries.push(sg);
    const rearTrim = new THREE.Mesh(sg, sm);
    rearTrim.position.set(0, rearDeckY + 0.06, 2.24);
    bodyPivot.add(rearTrim);
  } else if (!isExotic) {
    ['#0093d0', '#1d3c8c', '#d9252a'].forEach((col, i) => {
      const sm = new THREE.MeshStandardMaterial({ color: col, roughness: 0.22, metalness: 0.35 });
      ownedMaterials.push(sm);
      const sg = new THREE.BoxGeometry(0.14, 0.032, 0.62);
      ownedGeometries.push(sg);
      const strip = new THREE.Mesh(sg, sm);
      strip.position.set(-0.36 + i * 0.14, rearDeckY + 0.065, 1.86);
      strip.rotation.x = 0.03;
      bodyPivot.add(strip);
    });
  }

  // 5. Rear Fascia: Brand-Specific Taillights (BMW Bars / Ferrari Quad Round / Lambo Y-Bar)
  const fasciaZ = isExotic ? 2.3 : 2.275;
  const fasciaGeo = new THREE.BoxGeometry(1.92, 0.24, 0.1);
  ownedGeometries.push(fasciaGeo);
  const fascia = new THREE.Mesh(fasciaGeo, sharedCarbonMat!);
  fascia.position.set(0, isExotic ? 0.58 : 0.66, fasciaZ);
  bodyPivot.add(fascia);

  if (isFerrari) {
    const ringGeo = new THREE.CylinderGeometry(0.082, 0.082, 0.07, 16);
    ringGeo.rotateX(Math.PI * 0.5);
    ownedGeometries.push(ringGeo);
    for (const rx of [-0.74, -0.5, 0.5, 0.74]) {
      const ring = new THREE.Mesh(ringGeo, tailLightMat);
      ring.position.set(rx, 0.59, fasciaZ + 0.035);
      bodyPivot.add(ring);
    }
    const shieldGeo = new THREE.BoxGeometry(0.14, 0.14, 0.04);
    const shieldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2, metalness: 0.3 });
    ownedGeometries.push(shieldGeo);
    ownedMaterials.push(shieldMat);
    const badge = new THREE.Mesh(shieldGeo, shieldMat);
    badge.position.set(0, 0.6, fasciaZ + 0.055);
    bodyPivot.add(badge);
  } else if (isLambo) {
    const barGeo = new THREE.BoxGeometry(0.56, 0.06, 0.07);
    const yLegGeo = new THREE.BoxGeometry(0.16, 0.045, 0.07);
    ownedGeometries.push(barGeo, yLegGeo);
    for (const side of [-1, 1]) {
      const bar = new THREE.Mesh(barGeo, tailLightMat);
      bar.position.set(side * 0.62, 0.59, fasciaZ + 0.038);
      const yTop = new THREE.Mesh(yLegGeo, tailLightMat);
      yTop.position.set(side * 0.34, 0.635, fasciaZ + 0.038);
      yTop.rotation.z = side * 0.55;
      const yBot = new THREE.Mesh(yLegGeo, tailLightMat);
      yBot.position.set(side * 0.34, 0.545, fasciaZ + 0.038);
      yBot.rotation.z = -side * 0.55;
      bodyPivot.add(bar, yTop, yBot);
    }
    const bullGeo = new THREE.BoxGeometry(0.14, 0.12, 0.04);
    const bullMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2, metalness: 0.7 });
    ownedGeometries.push(bullGeo);
    ownedMaterials.push(bullMat);
    const badge = new THREE.Mesh(bullGeo, bullMat);
    badge.position.set(0, 0.6, fasciaZ + 0.055);
    bodyPivot.add(badge);
  } else {
    const tlGeo = new THREE.BoxGeometry(0.46, 0.13, 0.06);
    const amGeo = new THREE.BoxGeometry(0.16, 0.13, 0.06);
    ownedGeometries.push(tlGeo, amGeo);
    for (const side of [-1, 1]) {
      const tl = new THREE.Mesh(tlGeo, tailLightMat);
      tl.position.set(side * 0.56, 0.66, 2.31);
      const am = new THREE.Mesh(amGeo, amberMat);
      am.position.set(side * 0.85, 0.66, 2.305);
      bodyPivot.add(tl, am);
    }
    const badgeGeo = new THREE.CircleGeometry(0.095, 20);
    ownedGeometries.push(badgeGeo);
    const badge = new THREE.Mesh(badgeGeo, roundelMat);
    badge.position.set(0, 0.69, 2.338);
    bodyPivot.add(badge);
  }

  // Rear license plate
  const plateGeo = new THREE.BoxGeometry(0.5, 0.14, 0.05);
  ownedGeometries.push(plateGeo);
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.5 });
  ownedMaterials.push(plateMat);
  const plate = new THREE.Mesh(plateGeo, plateMat);
  plate.position.set(0, 0.46, 2.31);
  bodyPivot.add(plate);

  // Rear lower diffuser & quad/dual chrome exhaust pipes
  const diffGeo = new THREE.BoxGeometry(1.78, 0.22, 0.24);
  ownedGeometries.push(diffGeo);
  const diffMesh = new THREE.Mesh(diffGeo, sharedCarbonMat!);
  diffMesh.position.set(0, 0.28, 2.255);
  bodyPivot.add(diffMesh);

  const exhaustOffsets =
    spec.exhaustCount === 4 ? [-0.62, -0.45, 0.45, 0.62] : [-0.52, -0.34];
  const exGeo = new THREE.CylinderGeometry(0.058, 0.058, 0.28, 12);
  exGeo.rotateX(Math.PI * 0.5);
  ownedGeometries.push(exGeo);
  for (const ex of exhaustOffsets) {
    const tip = new THREE.Mesh(exGeo, sharedChromeMat!);
    tip.position.set(ex, 0.27, 2.36);
    bodyPivot.add(tip);
  }

  // Nitro flame cones emerging from exhausts on boost
  const flameMeshes: THREE.Mesh[] = [];
  const flameGeo = new THREE.ConeGeometry(0.11, 0.85, 8);
  flameGeo.rotateX(Math.PI * 0.5);
  ownedGeometries.push(flameGeo);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x3cc8ff,
    transparent: true,
    opacity: 0.92,
  });
  ownedMaterials.push(flameMat);
  for (const ex of spec.exhaustCount === 4 ? [-0.53, 0.53] : [-0.43]) {
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(ex, 0.27, 2.79);
    flame.visible = false;
    bodyPivot.add(flame);
    flameMeshes.push(flame);
  }

  // 6. Front Twin Kidney Grille & Dual Round Angel-Eye Headlights
  const kidneyGeo = new THREE.BoxGeometry(0.24, 0.18, 0.08);
  ownedGeometries.push(kidneyGeo);
  for (const kx of [-0.16, 0.16]) {
    const frame = new THREE.Mesh(kidneyGeo, sharedChromeMat!);
    frame.position.set(kx, 0.5, -2.29);
    bodyPivot.add(frame);
  }
  const hlGeo = new THREE.BoxGeometry(0.38, 0.12, 0.08);
  ownedGeometries.push(hlGeo);
  for (const hx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(hlGeo, headLightMat);
    hl.position.set(hx, 0.54, -2.29);
    bodyPivot.add(hl);
  }

  // 7. Model-Specific Rear Wing / Ducktail / Lip
  if (spec.wingStyle === 'tall-box' || spec.wingStyle === 'gt-carbon' || spec.wingStyle === 'gts-wing') {
    const strutGeo = new THREE.BoxGeometry(0.08, 0.3, 0.2);
    const bladeGeo = new THREE.BoxGeometry(
      spec.wingStyle === 'gt-carbon' ? 2.02 : 1.88,
      0.06,
      spec.wingStyle === 'gt-carbon' ? 0.34 : 0.26
    );
    const endplateGeo = new THREE.BoxGeometry(0.05, 0.2, 0.38);
    ownedGeometries.push(strutGeo, bladeGeo, endplateGeo);
    const wingMat = spec.wingStyle === 'tall-box' ? paintMat : sharedCarbonMat!;
    for (const sx of [-0.64, 0.64]) {
      const strut = new THREE.Mesh(strutGeo, wingMat);
      strut.position.set(sx, rearDeckY + 0.19, 2.02);
      strut.castShadow = true;
      bodyPivot.add(strut);
    }
    const blade = new THREE.Mesh(bladeGeo, wingMat);
    blade.position.set(0, rearDeckY + 0.34, 2.06);
    blade.castShadow = true;
    bodyPivot.add(blade);
    const halfBlade = spec.wingStyle === 'gt-carbon' ? 1.0 : 0.93;
    for (const ex of [-halfBlade, halfBlade]) {
      const ep = new THREE.Mesh(endplateGeo, accentMat);
      ep.position.set(ex, rearDeckY + 0.34, 2.06);
      bodyPivot.add(ep);
    }
  } else if (spec.wingStyle === 'lip-sport' || spec.wingStyle === 'ducktail') {
    const lipGeo = new THREE.BoxGeometry(1.82, 0.1, 0.22);
    ownedGeometries.push(lipGeo);
    const lip = new THREE.Mesh(lipGeo, spec.wingStyle === 'ducktail' ? paintMat : sharedCarbonMat!);
    lip.position.set(0, rearDeckY + 0.09, 2.2);
    lip.rotation.x = -0.35;
    bodyPivot.add(lip);
  }

  // 8. Side Mirrors
  const mirGeo = new THREE.BoxGeometry(0.24, 0.11, 0.16);
  ownedGeometries.push(mirGeo);
  for (const mx of [-1.04, 1.04]) {
    const mir = new THREE.Mesh(mirGeo, paintMat);
    mir.position.set(mx, 0.94, -0.58);
    bodyPivot.add(mir);
  }

  // 9. Four Spinning Multi-Spoke Alloy Wheels with Brake Calipers
  const wheels: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Object3D[] = [];
  const wheelCoords: Array<[number, number, number, boolean]> = [
    [-0.99, 0.36, -1.38, true],
    [0.99, 0.36, -1.38, true],
    [-1.02, 0.36, 1.32, false],
    [1.02, 0.36, 1.32, false],
  ];
  for (const [wx, wy, wz, isFront] of wheelCoords) {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wx, wy, wz);
    group.add(steerPivot);
    if (isFront) frontWheelPivots.push(steerPivot);

    const spinGroup = new THREE.Group();
    steerPivot.add(spinGroup);
    wheels.push(spinGroup);

    const tire = new THREE.Mesh(sharedWheelTireGeo!, sharedTireMat!);
    tire.castShadow = true;
    spinGroup.add(tire);

    const rim = new THREE.Mesh(sharedWheelRimGeo!, sharedRimMat!);
    spinGroup.add(rim);

    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(sharedSpokeGeo!, sharedChromeMat!);
      spoke.rotation.x = (s * Math.PI) / 3;
      spinGroup.add(spoke);
    }

    const cal = new THREE.Mesh(sharedCaliperGeo!, caliperMat);
    cal.position.set(wx < 0 ? 0.08 : -0.08, 0.06, 0.08);
    steerPivot.add(cal);
  }

  // 10. Optional POLIZEI Roof Lightbar with Flashing Red/Blue Glow
  let copBar: Bmw3DHandle['copBar'];
  if (options.isCop) {
    const barGroup = new THREE.Group();
    barGroup.position.set(0, roofH + 0.14, 0.24);

    const mountGeo = new THREE.BoxGeometry(1.22, 0.09, 0.22);
    const lensGeo = new THREE.BoxGeometry(0.44, 0.15, 0.25);
    ownedGeometries.push(mountGeo, lensGeo);

    const mount = new THREE.Mesh(mountGeo, sharedCarbonMat!);
    barGroup.add(mount);

    const redMat = new THREE.MeshStandardMaterial({
      color: 0xff2233,
      emissive: new THREE.Color(0xff1e2d),
      emissiveIntensity: 3.4,
      roughness: 0.15,
    });
    const blueMat = new THREE.MeshStandardMaterial({
      color: 0x2288ff,
      emissive: new THREE.Color(0x1f7aff),
      emissiveIntensity: 0.4,
      roughness: 0.15,
    });
    ownedMaterials.push(redMat, blueMat);

    const redLens = new THREE.Mesh(lensGeo, redMat);
    redLens.position.set(-0.35, 0.04, 0);
    const blueLens = new THREE.Mesh(lensGeo, blueMat);
    blueLens.position.set(0.35, 0.04, 0);
    barGroup.add(redLens, blueLens);

    let light: THREE.PointLight | undefined;
    if (!options.isSoftwareGl) {
      light = new THREE.PointLight(0x2a7fff, 14, 18, 2);
      light.position.set(0, 0.55, 0);
      barGroup.add(light);
    }

    bodyPivot.add(barGroup);
    copBar = { group: barGroup, redMat, blueMat, light };
  }

  // 11. Floating crisp compact name sprite for rival / online multiplayer cars
  let nameTag: THREE.Sprite | undefined;
  if (!options.isLocal && options.label) {
    nameTag = createNameTagSprite(options.label, options.isCop);
    nameTag.scale.set(1.75, 0.39, 1);
    nameTag.position.set(0, 2.02, 0);
    group.add(nameTag);
  }

  return {
    group,
    bodyPivot,
    wheels,
    frontWheelPivots,
    tailLightMat,
    headLightMat,
    flameMeshes,
    copBar,
    nameTag,
    shadowPlane,
    shadowMat,
    carId: spec.id,
    isCop: options.isCop,
    label: options.label,
    dispose: () => {
      for (const g of ownedGeometries) g.dispose();
      for (const m of ownedMaterials) m.dispose();
      if (nameTag) {
        (nameTag.material as THREE.SpriteMaterial).map?.dispose();
        nameTag.material.dispose();
      }
    },
  };
}
