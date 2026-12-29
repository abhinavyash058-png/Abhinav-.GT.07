import * as THREE from 'three';
import { TrafficCarState } from './types';

export interface Traffic3DHandle {
  id: string;
  kind: TrafficCarState['kind'];
  color: string;
  group: THREE.Group;
  bodyPivot: THREE.Group;
  wheels: THREE.Mesh[];
  shadowPlane: THREE.Mesh;
  shadowMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

const SHARED_WHEEL_GEO = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 10);
SHARED_WHEEL_GEO.rotateZ(Math.PI * 0.5);
const SHARED_RIM_GEO = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 8);
SHARED_RIM_GEO.rotateZ(Math.PI * 0.5);
const SHARED_WHEEL_MAT = new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.92, metalness: 0.05 });
const SHARED_RIM_MAT = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.32, metalness: 0.85 });
const SHARED_GLASS_MAT = new THREE.MeshPhysicalMaterial({
  color: 0x142030,
  roughness: 0.08,
  metalness: 0.12,
  clearcoat: 1.0,
});
const SHARED_HEAD_MAT = new THREE.MeshStandardMaterial({
  color: 0xfff7dc,
  emissive: new THREE.Color(0xffe09c),
  emissiveIntensity: 1.8,
  roughness: 0.18,
});
const SHARED_TAIL_MAT = new THREE.MeshStandardMaterial({
  color: 0xd9252a,
  emissive: new THREE.Color(0xff2a2a),
  emissiveIntensity: 1.6,
  roughness: 0.2,
});
const SHARED_SHADOW_GEO = new THREE.PlaneGeometry(3.2, 5.4);
SHARED_SHADOW_GEO.rotateX(-Math.PI * 0.5);

export function buildTraffic3D(
  car: TrafficCarState,
  shadowTex: THREE.CanvasTexture,
  isSoftwareGl: boolean
): Traffic3DHandle {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: car.color,
    metalness: 0.42,
    roughness: 0.34,
    clearcoat: 0.72,
    clearcoatRoughness: 0.2,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: car.accentColor,
    metalness: 0.35,
    roughness: 0.48,
  });
  mats.push(bodyMat, accentMat);

  const isTruck = car.kind === 'truck';
  const isVan = car.kind === 'van' || car.kind === 'kei';
  const isTaxi = car.kind === 'taxi';

  const bodyW = isTruck ? 2.25 : car.kind === 'kei' ? 1.88 : 2.02;
  const bodyL = isTruck ? 5.2 : isVan ? 4.25 : 4.35;
  const baseH = isTruck ? 0.78 : isVan ? 0.86 : 0.66;

  // 1. Main lower hull
  const hullGeo = new THREE.BoxGeometry(bodyW, baseH, bodyL);
  geos.push(hullGeo);
  const hull = new THREE.Mesh(hullGeo, bodyMat);
  hull.position.y = 0.38 + baseH * 0.5;
  hull.castShadow = !isSoftwareGl;
  hull.receiveShadow = true;
  bodyPivot.add(hull);

  // 2. Upper cabin or truck cargo box
  if (isTruck) {
    const cabGeo = new THREE.BoxGeometry(bodyW - 0.12, 1.15, 1.55);
    const cargoGeo = new THREE.BoxGeometry(bodyW + 0.04, 1.85, 3.45);
    geos.push(cabGeo, cargoGeo);
    const cab = new THREE.Mesh(cabGeo, bodyMat);
    cab.position.set(0, 1.65, -1.65);
    cab.castShadow = !isSoftwareGl;
    const cargo = new THREE.Mesh(cargoGeo, accentMat);
    cargo.position.set(0, 2.02, 0.82);
    cargo.castShadow = !isSoftwareGl;
    cargo.receiveShadow = true;
    bodyPivot.add(cab, cargo);
  } else if (isVan) {
    const upperGeo = new THREE.BoxGeometry(bodyW - 0.1, 0.96, bodyL - 0.35);
    geos.push(upperGeo);
    const upper = new THREE.Mesh(upperGeo, bodyMat);
    upper.position.set(0, 1.64, 0.05);
    upper.castShadow = !isSoftwareGl;
    bodyPivot.add(upper);

    const stripeGeo = new THREE.BoxGeometry(bodyW + 0.03, 0.22, bodyL - 0.1);
    geos.push(stripeGeo);
    const stripe = new THREE.Mesh(stripeGeo, accentMat);
    stripe.position.set(0, 0.92, 0);
    bodyPivot.add(stripe);
  } else {
    const cabinGeo = new THREE.BoxGeometry(bodyW - 0.24, 0.62, 2.15);
    geos.push(cabinGeo);
    const cabin = new THREE.Mesh(cabinGeo, isTaxi ? bodyMat : bodyMat);
    cabin.position.set(0, 1.32, 0.12);
    cabin.castShadow = !isSoftwareGl;
    bodyPivot.add(cabin);

    if (isTaxi) {
      // Classic glowing roof taxi sign
      const signGeo = new THREE.BoxGeometry(0.68, 0.2, 0.26);
      geos.push(signGeo);
      const signMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: new THREE.Color(0xfacc15),
        emissiveIntensity: 1.5,
        roughness: 0.25,
      });
      mats.push(signMat);
      const sign = new THREE.Mesh(signGeo, signMat);
      sign.position.set(0, 1.72, 0.05);
      bodyPivot.add(sign);
    }

    // Accent bumper trim strip
    const trimGeo = new THREE.BoxGeometry(bodyW + 0.02, 0.14, bodyL + 0.02);
    geos.push(trimGeo);
    const trim = new THREE.Mesh(trimGeo, accentMat);
    trim.position.set(0, 0.48, 0);
    bodyPivot.add(trim);
  }

  // 3. Windshield & rear glass band
  const glassW = bodyW - (isTruck ? 0.28 : 0.22);
  const glassGeo = new THREE.BoxGeometry(glassW, 0.44, 0.08);
  geos.push(glassGeo);
  const frontGlass = new THREE.Mesh(glassGeo, SHARED_GLASS_MAT);
  frontGlass.position.set(0, isTruck ? 1.82 : isVan ? 1.66 : 1.34, isTruck ? -2.42 : -1.04);
  const rearGlass = new THREE.Mesh(glassGeo, SHARED_GLASS_MAT);
  rearGlass.position.set(0, isVan ? 1.66 : 1.34, isTruck ? -0.9 : isVan ? bodyL * 0.5 - 0.14 : 1.18);
  bodyPivot.add(frontGlass);
  if (!isTruck) bodyPivot.add(rearGlass);

  // 4. Headlights & brake taillights
  const lampGeo = new THREE.BoxGeometry(0.42, 0.18, 0.08);
  geos.push(lampGeo);
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(lampGeo, SHARED_HEAD_MAT);
    hl.position.set(sx * (bodyW * 0.34), 0.72, -bodyL * 0.5 - 0.01);
    const tl = new THREE.Mesh(lampGeo, SHARED_TAIL_MAT);
    tl.position.set(sx * (bodyW * 0.34), 0.74, bodyL * 0.5 + 0.01);
    bodyPivot.add(hl, tl);
  }

  // 5. Four spinning wheels grounded at y = 0
  const wheels: THREE.Mesh[] = [];
  const wheelZ = bodyL * 0.32;
  const wheelX = bodyW * 0.48;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const tire = new THREE.Mesh(SHARED_WHEEL_GEO, SHARED_WHEEL_MAT);
      const rim = new THREE.Mesh(SHARED_RIM_GEO, SHARED_RIM_MAT);
      tire.add(rim);
      tire.position.set(sx * wheelX, 0.36, sz * wheelZ);
      tire.castShadow = !isSoftwareGl;
      bodyPivot.add(tire);
      wheels.push(tire);
    }
  }

  // 6. Contact shadow disc anchored on asphalt
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  mats.push(shadowMat);
  const shadowPlane = new THREE.Mesh(SHARED_SHADOW_GEO, shadowMat);
  shadowPlane.position.y = 0.04;
  group.add(shadowPlane);

  return {
    id: car.id,
    kind: car.kind,
    color: car.color,
    group,
    bodyPivot,
    wheels,
    shadowPlane,
    shadowMat,
    dispose: () => {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
