// server.ts
import http from "http";
import path from "path";
import express from "express";
import { WebSocketServer, WebSocket } from "ws";
import { fileURLToPath } from "url";
import crypto from "crypto";
import { createServer as createViteServer } from "vite";

// src/game/cars.ts
var BMW_CARS = [
  {
    id: "e30-m3",
    name: "BMW E30 M3",
    shortName: "E30 M3",
    year: 1988,
    chassis: "E30 Sport Evo",
    engine: "2.5L S14 I4",
    primaryColor: "#f2f0ea",
    secondaryColor: "#d0cdc4",
    accentColor: "#d9252a",
    stripeStyle: "m-classic",
    wingStyle: "tall-box",
    exhaustCount: 2,
    maxSpeed: 122,
    accel: 68,
    handling: 3.05,
    grip: 1,
    nitroPower: 1.24,
    stats: { speed: 8, accel: 8, handling: 9, drift: 9 }
  },
  {
    id: "e36-m3",
    name: "BMW E36 M3",
    shortName: "E36 M3",
    year: 1995,
    chassis: "E36 GT Coupe",
    engine: "3.2L S50 I6",
    primaryColor: "#f2c12e",
    secondaryColor: "#c99918",
    accentColor: "#1d222b",
    stripeStyle: "m-clean",
    wingStyle: "lip-sport",
    exhaustCount: 2,
    maxSpeed: 126,
    accel: 72,
    handling: 3.15,
    grip: 1.04,
    nitroPower: 1.23,
    stats: { speed: 8, accel: 9, handling: 10, drift: 8 }
  },
  {
    id: "e46-gtr",
    name: "BMW M3 GTR",
    shortName: "E46 GTR",
    year: 2001,
    chassis: "E46 Strassenversion",
    engine: "4.0L P60 V8",
    primaryColor: "#d8dee6",
    secondaryColor: "#98a6b8",
    accentColor: "#1d4ea6",
    stripeStyle: "gtr-side",
    wingStyle: "gt-carbon",
    exhaustCount: 4,
    maxSpeed: 134,
    accel: 70,
    handling: 2.95,
    grip: 1.08,
    nitroPower: 1.26,
    stats: { speed: 10, accel: 9, handling: 9, drift: 8 }
  },
  {
    id: "m1-e26",
    name: "BMW M1 E26",
    shortName: "M1 E26",
    year: 1979,
    chassis: "E26 Procar",
    engine: "3.5L M88 I6",
    primaryColor: "#d93829",
    secondaryColor: "#9e2115",
    accentColor: "#f4f1ea",
    stripeStyle: "m1-wedge",
    wingStyle: "louver",
    exhaustCount: 2,
    maxSpeed: 132,
    accel: 74,
    handling: 2.9,
    grip: 0.96,
    nitroPower: 1.25,
    stats: { speed: 9, accel: 10, handling: 8, drift: 10 }
  },
  {
    id: "e39-m5",
    name: "BMW E39 M5",
    shortName: "E39 M5",
    year: 2e3,
    chassis: "E39 Autobahn",
    engine: "4.9L S62 V8",
    primaryColor: "#255299",
    secondaryColor: "#173669",
    accentColor: "#d8dee6",
    stripeStyle: "m5-exec",
    wingStyle: "subtle",
    exhaustCount: 4,
    maxSpeed: 131,
    accel: 66,
    handling: 2.75,
    grip: 1.02,
    nitroPower: 1.3,
    stats: { speed: 9, accel: 8, handling: 7, drift: 8 }
  },
  {
    id: "e92-gts",
    name: "BMW M3 GTS",
    shortName: "E92 GTS",
    year: 2010,
    chassis: "E92 Track Edition",
    engine: "4.4L S65 V8",
    primaryColor: "#f26a1b",
    secondaryColor: "#b8480a",
    accentColor: "#161a20",
    stripeStyle: "gts-roof",
    wingStyle: "gts-wing",
    exhaustCount: 4,
    maxSpeed: 133,
    accel: 73,
    handling: 3.05,
    grip: 1.06,
    nitroPower: 1.24,
    stats: { speed: 10, accel: 9, handling: 9, drift: 9 }
  },
  {
    id: "e31-850",
    name: "BMW 850CSi E31",
    shortName: "850CSi",
    year: 1993,
    chassis: "E31 V12 Coupe",
    engine: "5.6L S70 V12",
    primaryColor: "#8e2438",
    secondaryColor: "#611624",
    accentColor: "#e8e4dc",
    stripeStyle: "e31-gt",
    wingStyle: "subtle",
    exhaustCount: 4,
    maxSpeed: 133,
    accel: 69,
    handling: 2.85,
    grip: 1.03,
    nitroPower: 1.29,
    stats: { speed: 10, accel: 8, handling: 8, drift: 8 }
  },
  {
    id: "f80-m3",
    name: "BMW M3 CS F80",
    shortName: "F80 CS",
    year: 2018,
    chassis: "F80 Competition",
    engine: "3.0L S55 TT-I6",
    primaryColor: "#1f4f9e",
    secondaryColor: "#14366e",
    accentColor: "#14171c",
    stripeStyle: "f80-cs",
    wingStyle: "lip-sport",
    exhaustCount: 4,
    maxSpeed: 135,
    accel: 76,
    handling: 3.12,
    grip: 1.09,
    nitroPower: 1.25,
    stats: { speed: 10, accel: 10, handling: 9, drift: 8 }
  },
  {
    id: "g82-csl",
    name: "BMW M4 CSL G82",
    shortName: "M4 CSL",
    year: 2023,
    chassis: "G82 Lightweight",
    engine: "3.0L S58 TT-I6",
    primaryColor: "#a8b0b8",
    secondaryColor: "#767f89",
    accentColor: "#d9252a",
    stripeStyle: "csl-red",
    wingStyle: "ducktail",
    exhaustCount: 4,
    maxSpeed: 138,
    accel: 78,
    handling: 3.2,
    grip: 1.12,
    nitroPower: 1.28,
    stats: { speed: 10, accel: 10, handling: 10, drift: 9 }
  }
];
var BMW_CAR_MAP = BMW_CARS.reduce(
  (acc, car) => {
    acc[car.id] = car;
    return acc;
  },
  {}
);
var AI_DRIVER_NAMES = [
  "K. LUDWIG",
  "J. CECOTTO",
  "R. RAVAGLIA",
  "H. STUCK",
  "J. WINKELHOCK",
  "S. SOPER"
];
function getBmwCar(id) {
  return BMW_CAR_MAP[id] || BMW_CARS[0];
}

// src/game/types.ts
var COUNTRY_ROADS = [
  {
    id: "india",
    label: "INDIA",
    shortLabel: "IND",
    roadName: "NH-48 Golden Express",
    flagColors: ["#ff9933", "#f8fafc", "#138808"],
    accent: "#ff9933"
  },
  {
    id: "japan",
    label: "JAPAN",
    shortLabel: "JPN",
    roadName: "Shuto Expressway",
    flagColors: ["#f8fafc", "#dc2626", "#f8fafc"],
    accent: "#fb7185"
  },
  {
    id: "usa",
    label: "USA",
    shortLabel: "USA",
    roadName: "Route 66 Canyon",
    flagColors: ["#1d4ed8", "#f8fafc", "#dc2626"],
    accent: "#60a5fa"
  },
  {
    id: "china",
    label: "CHINA",
    shortLabel: "CHN",
    roadName: "Dragon Ring Highway",
    flagColors: ["#dc2626", "#facc15", "#dc2626"],
    accent: "#f59e0b"
  }
];

// src/game/tracks.ts
var SEGMENT_LENGTH = 4;
var ROAD_WIDTH = 2e3;
var DRAG_MIN_DISTANCE = 400;
var DRAG_MAX_DISTANCE = 1500;
var DRAG_FINISH_DISTANCE = 400;
function sanitizeDragDistance(raw) {
  const num = Number(raw);
  if (!Number.isFinite(num)) return DRAG_FINISH_DISTANCE;
  const clamped = Math.max(DRAG_MIN_DISTANCE, Math.min(DRAG_MAX_DISTANCE, num));
  return Math.round(clamped / 50) * 50;
}
function sanitizeCountryRoad(raw) {
  if (raw === "india" || raw === "japan" || raw === "usa" || raw === "china") {
    return raw;
  }
  return "india";
}
function sanitizeTrafficMode(raw) {
  return raw === "traffic" ? "traffic" : "race";
}
function getCountryMeta(country) {
  return COUNTRY_ROADS.find((c) => c.id === country) ?? COUNTRY_ROADS[0];
}
function easeIn(a, b, t) {
  return a + (b - a) * (t * t);
}
function easeInOut(a, b, t) {
  return a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);
}
function buildSegmentsFromSections(sections, trackId) {
  const segments = [];
  let currentY = 0;
  const pushSegment = (curve, nextY) => {
    const idx = segments.length;
    const z = idx * SEGMENT_LENGTH;
    const isStartFinish = idx < 3;
    const colorScheme = Math.floor(idx / 3) % 2 === 0 ? "light" : "dark";
    const props = decorateSegment(idx, curve, trackId);
    segments.push({
      index: idx,
      p1: { z, y: currentY },
      p2: { z: z + SEGMENT_LENGTH, y: nextY },
      curve,
      isStartFinish,
      props,
      colorScheme
    });
    currentY = nextY;
  };
  for (const s of sections) {
    const total = s.enter + s.hold + s.leave;
    const startY = currentY;
    const targetY = startY + s.hill;
    for (let i = 0; i < s.enter; i++) {
      const t = i / Math.max(1, s.enter);
      const frac = i / Math.max(1, total);
      pushSegment(easeIn(0, s.curve, t), easeInOut(startY, targetY, frac));
    }
    for (let i = 0; i < s.hold; i++) {
      const frac = (s.enter + i) / Math.max(1, total);
      pushSegment(s.curve, easeInOut(startY, targetY, frac));
    }
    for (let i = 0; i < s.leave; i++) {
      const t = i / Math.max(1, s.leave);
      const frac = (s.enter + s.hold + i) / Math.max(1, total);
      pushSegment(easeInOut(s.curve, 0, t), easeInOut(startY, targetY, frac));
    }
  }
  const closeCount = Math.min(48, Math.floor(segments.length * 0.08));
  const lastY = segments[segments.length - 1].p2.y;
  for (let i = 0; i < closeCount; i++) {
    const idx = segments.length - closeCount + i;
    const t = i / Math.max(1, closeCount);
    const blend = 1 - easeInOut(0, 1, t);
    const nextT = (i + 1) / Math.max(1, closeCount);
    const nextBlend = 1 - easeInOut(0, 1, nextT);
    const seg = segments[idx];
    const baseRatio = seg.p1.y - lastY;
    seg.p1.y = lastY * blend + baseRatio * (1 - t);
    seg.p2.y = lastY * nextBlend + (seg.p2.y - lastY) * (1 - nextT);
  }
  if (segments.length > 0) {
    segments[segments.length - 1].p2.y = 0;
  }
  return segments;
}
function decorateSegment(idx, curve, trackId) {
  const props = [];
  if (idx === 0 || idx === 1) {
    return props;
  }
  if (idx < 28 && idx % 6 === 2) {
    props.push({ type: "grandstand", offset: -2.4 });
    if (trackId !== "autobahn") {
      props.push({ type: "grandstand", offset: 2.4 });
    }
  }
  if (Math.abs(curve) > 3.2 && idx % 5 === 0) {
    const signType = curve > 0 ? "sign-arrow-r" : "sign-arrow-l";
    props.push({ type: signType, offset: curve > 0 ? -1.42 : 1.42 });
  }
  if (Math.abs(curve) < 0.8 && idx % 90 === 45) {
    props.push({ type: "marker-100", offset: 1.55 });
  } else if (Math.abs(curve) < 0.8 && idx % 90 === 57) {
    props.push({ type: "marker-50", offset: 1.55 });
  }
  if (trackId === "autobahn") {
    if (idx % 10 === 0) {
      props.push({ type: "lamp", offset: -1.4 });
      props.push({ type: "lamp", offset: 1.4 });
    }
    if (idx % 85 === 15) {
      props.push({ type: "gantry-highway", offset: 0 });
    }
    if (idx % 34 === 9) {
      const bType = idx / 34 % 3 === 0 ? "billboard-bavaria" : idx / 34 % 3 === 1 ? "billboard-turbo" : "billboard-mpower";
      props.push({ type: bType, offset: idx % 68 === 9 ? 2.15 : -2.15 });
    }
    return props;
  }
  if (trackId === "nurburg") {
    if (idx % 8 === 0) {
      props.push({ type: "tire-stack", offset: -1.5 });
      props.push({ type: "tire-stack", offset: 1.5 });
    }
    if (idx % 11 === 3) {
      props.push({ type: "pine", offset: -2.4 - idx % 3 * 0.5 });
      props.push({ type: "pine", offset: 2.3 + (idx + 1) % 3 * 0.45 });
    }
    if (idx % 48 === 20) {
      const bType = idx % 96 === 20 ? "billboard-mpower" : "billboard-bavaria";
      props.push({ type: bType, offset: -2.1 });
    }
    return props;
  }
  if (idx % 4 === 0) {
    const jitter = idx * 17 % 10 / 10;
    props.push({ type: "pine", offset: -1.75 - jitter * 1.4 });
    props.push({ type: "pine", offset: 1.75 + idx * 13 % 10 / 10 * 1.4 });
  }
  if (idx % 42 === 12) {
    const bType = idx % 126 === 12 ? "billboard-bavaria" : idx % 84 === 12 ? "billboard-mpower" : "billboard-turbo";
    props.push({ type: bType, offset: idx % 84 === 12 ? 2 : -2 });
  }
  return props;
}
function buildMinimapPoints(segments) {
  const step = Math.max(1, Math.floor(segments.length / 80));
  const raw = [];
  let angle = -Math.PI / 2;
  let x = 0;
  let y = 0;
  for (let i = 0; i < segments.length; i += step) {
    raw.push({ x, y });
    const seg = segments[i];
    angle += seg.curve * 0.032;
    x += Math.cos(angle) * 4.5;
    y += Math.sin(angle) * 4.5;
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of raw) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const span = Math.max(1, maxX - minX, maxY - minY);
  const pad = 12;
  const size = 100 - pad * 2;
  const offsetX = (size - (maxX - minX) / span * size) / 2 + pad;
  const offsetY = (size - (maxY - minY) / span * size) / 2 + pad;
  return raw.map((p) => ({
    x: Number(((p.x - minX) / span * size + offsetX).toFixed(1)),
    y: Number(((p.y - minY) / span * size + offsetY).toFixed(1))
  }));
}
function createBlackForest() {
  const sections = [
    { enter: 0, hold: 36, leave: 0, curve: 0, hill: 0 },
    { enter: 16, hold: 32, leave: 16, curve: 2.8, hill: 14 },
    { enter: 10, hold: 20, leave: 10, curve: 0, hill: -10 },
    { enter: 18, hold: 36, leave: 18, curve: -3.6, hill: 18 },
    { enter: 12, hold: 26, leave: 12, curve: 1.8, hill: -14 },
    { enter: 16, hold: 40, leave: 16, curve: 4.2, hill: 8 },
    { enter: 14, hold: 28, leave: 14, curve: -2.4, hill: -16 },
    { enter: 10, hold: 24, leave: 10, curve: 0, hill: 22 },
    { enter: 16, hold: 32, leave: 16, curve: -4, hill: -20 },
    { enter: 14, hold: 26, leave: 14, curve: 2.5, hill: 8 },
    { enter: 0, hold: 38, leave: 0, curve: 0, hill: -10 }
  ];
  const segments = buildSegmentsFromSections(sections, "black-forest");
  return {
    id: "black-forest",
    name: "Black Forest",
    subtitle: "Alpine Dusk Highway",
    difficulty: "Classic",
    defaultLaps: 2,
    segmentLength: SEGMENT_LENGTH,
    roadWidth: ROAD_WIDTH,
    totalLength: segments.length * SEGMENT_LENGTH,
    palette: {
      skyTop: "#1d2d50",
      skyMid: "#7d3a55",
      skyBottom: "#f29f4b",
      sunColor: "#ffd97d",
      sunGlow: "#f27835",
      mountainFar: "#3d3350",
      mountainNear: "#212b38",
      fog: "#9a5850",
      roadLight: "#49505c",
      roadDark: "#414752",
      grassLight: "#285735",
      grassDark: "#20472b",
      rumbleLight: "#e9e6df",
      rumbleDark: "#d9252a",
      laneLight: "#f4f1ea",
      laneDark: "#414752",
      ambientGlow: false
    },
    segments,
    minimapPoints: buildMinimapPoints(segments)
  };
}
function createAutobahn() {
  const sections = [
    { enter: 0, hold: 56, leave: 0, curve: 0, hill: 0 },
    { enter: 18, hold: 34, leave: 18, curve: 1.9, hill: 18 },
    { enter: 0, hold: 48, leave: 0, curve: 0, hill: -18 },
    { enter: 18, hold: 40, leave: 18, curve: -2.6, hill: 12 },
    { enter: 12, hold: 26, leave: 12, curve: 1.4, hill: -8 },
    { enter: 0, hold: 62, leave: 0, curve: 0, hill: 16 },
    { enter: 20, hold: 38, leave: 20, curve: 3.1, hill: -20 },
    { enter: 16, hold: 34, leave: 16, curve: -2.1, hill: 6 },
    { enter: 0, hold: 50, leave: 0, curve: 0, hill: -6 }
  ];
  const segments = buildSegmentsFromSections(sections, "autobahn");
  return {
    id: "autobahn",
    name: "Autobahn A8",
    subtitle: "Midnight Express",
    difficulty: "Fast",
    defaultLaps: 2,
    segmentLength: SEGMENT_LENGTH,
    roadWidth: ROAD_WIDTH,
    totalLength: segments.length * SEGMENT_LENGTH,
    palette: {
      skyTop: "#080e1c",
      skyMid: "#122242",
      skyBottom: "#2b4066",
      sunColor: "#e8edf7",
      sunGlow: "#6c8ab8",
      mountainFar: "#10182b",
      mountainNear: "#0b101d",
      fog: "#1b2944",
      roadLight: "#333b4a",
      roadDark: "#2b3240",
      grassLight: "#172330",
      grassDark: "#121b26",
      rumbleLight: "#e8edf7",
      rumbleDark: "#0093d0",
      laneLight: "#f5be41",
      laneDark: "#2b3240",
      ambientGlow: true
    },
    segments,
    minimapPoints: buildMinimapPoints(segments)
  };
}
function createNurburg() {
  const sections = [
    { enter: 0, hold: 30, leave: 0, curve: 0, hill: 0 },
    { enter: 12, hold: 26, leave: 12, curve: 4.1, hill: 10 },
    { enter: 10, hold: 24, leave: 10, curve: -4.4, hill: -12 },
    { enter: 12, hold: 32, leave: 12, curve: 3.4, hill: 22 },
    { enter: 10, hold: 20, leave: 10, curve: -3.2, hill: -18 },
    { enter: 14, hold: 36, leave: 14, curve: 4.8, hill: 16 },
    { enter: 8, hold: 16, leave: 8, curve: 0, hill: -10 },
    { enter: 12, hold: 34, leave: 12, curve: -4.6, hill: 14 },
    { enter: 12, hold: 26, leave: 12, curve: 3.6, hill: -22 },
    { enter: 10, hold: 28, leave: 10, curve: -2.9, hill: 6 },
    { enter: 0, hold: 34, leave: 0, curve: 0, hill: -6 }
  ];
  const segments = buildSegmentsFromSections(sections, "nurburg");
  return {
    id: "nurburg",
    name: "Eifel Circuit",
    subtitle: "Green Hell Sprint",
    difficulty: "Technical",
    defaultLaps: 2,
    segmentLength: SEGMENT_LENGTH,
    roadWidth: ROAD_WIDTH,
    totalLength: segments.length * SEGMENT_LENGTH,
    palette: {
      skyTop: "#3e536b",
      skyMid: "#6f879e",
      skyBottom: "#b9cad6",
      sunColor: "#f6f8fa",
      sunGlow: "#d7e2ea",
      mountainFar: "#4c5f6e",
      mountainNear: "#2f4538",
      fog: "#8fa2b0",
      roadLight: "#4e545c",
      roadDark: "#444952",
      grassLight: "#2f6338",
      grassDark: "#26522e",
      rumbleLight: "#f4f1ea",
      rumbleDark: "#d9252a",
      laneLight: "#f4f1ea",
      laneDark: "#444952",
      ambientGlow: false
    },
    segments,
    minimapPoints: buildMinimapPoints(segments)
  };
}
var TRACKS = [
  createBlackForest(),
  createAutobahn(),
  createNurburg()
];
var TRACK_MAP = TRACKS.reduce(
  (acc, track) => {
    acc[track.id] = track;
    return acc;
  },
  {}
);
function createDragStrip(distanceM = DRAG_FINISH_DISTANCE) {
  const cleanDist = sanitizeDragDistance(distanceM);
  const startZ = 14;
  const finishIdx = Math.round((startZ + cleanDist) / SEGMENT_LENGTH);
  const halfIdx = Math.round((startZ + cleanDist * 0.5) / SEGMENT_LENGTH);
  const totalSegs = Math.max(260, finishIdx + 120);
  const segments = [];
  for (let idx = 0; idx < totalSegs; idx++) {
    const z = idx * SEGMENT_LENGTH;
    const isStartFinish = idx < 3 || idx >= finishIdx - 1 && idx <= finishIdx + 1;
    const colorScheme = Math.floor(idx / 3) % 2 === 0 ? "light" : "dark";
    const props = [];
    if (idx >= 2) {
      if (idx % 10 === 4 && idx < finishIdx + 24) {
        props.push({ type: "grandstand", offset: -2.4 });
        props.push({ type: "grandstand", offset: 2.4 });
      }
      if (idx === halfIdx || idx === finishIdx) {
        props.push({ type: "gantry-highway", offset: 0 });
      }
      if (idx % 8 === 0) {
        props.push({ type: "lamp", offset: -1.35 });
        props.push({ type: "lamp", offset: 1.35 });
      }
      if (idx === finishIdx - 25) {
        props.push({ type: "marker-100", offset: -1.5 });
        props.push({ type: "marker-100", offset: 1.5 });
      } else if (idx === finishIdx - 12) {
        props.push({ type: "marker-50", offset: -1.5 });
        props.push({ type: "marker-50", offset: 1.5 });
      }
      if (idx % 22 === 12) {
        const bType = idx % 66 === 12 ? "billboard-mpower" : idx % 44 === 12 ? "billboard-turbo" : "billboard-bavaria";
        props.push({ type: bType, offset: idx % 44 === 12 ? 2.1 : -2.1 });
      }
    }
    segments.push({
      index: idx,
      p1: { z, y: 0 },
      p2: { z: z + SEGMENT_LENGTH, y: 0 },
      curve: 0,
      isStartFinish,
      props,
      colorScheme
    });
  }
  return {
    id: "autobahn",
    name: "Munich Drag Strip",
    subtitle: `${cleanDist}m Straight Sprint`,
    difficulty: "Drag",
    defaultLaps: 1,
    segmentLength: SEGMENT_LENGTH,
    roadWidth: ROAD_WIDTH,
    totalLength: segments.length * SEGMENT_LENGTH,
    dragDistanceM: cleanDist,
    palette: {
      skyTop: "#161b33",
      skyMid: "#592e4b",
      skyBottom: "#f29248",
      sunColor: "#ffe082",
      sunGlow: "#f97316",
      mountainFar: "#2e2540",
      mountainNear: "#1b202e",
      fog: "#78484c",
      roadLight: "#3d434e",
      roadDark: "#363b45",
      grassLight: "#244d31",
      grassDark: "#1c3e27",
      rumbleLight: "#f4f1ea",
      rumbleDark: "#f97316",
      laneLight: "#f4f1ea",
      laneDark: "#363b45",
      ambientGlow: true
    },
    segments,
    minimapPoints: [
      { x: 50, y: 88 },
      { x: 50, y: 12 }
    ]
  };
}
var DRAG_STRIP_CACHE = /* @__PURE__ */ new Map();
function getDragStripTrack(distanceM = DRAG_FINISH_DISTANCE) {
  const clean = sanitizeDragDistance(distanceM);
  let cached = DRAG_STRIP_CACHE.get(clean);
  if (!cached) {
    cached = createDragStrip(clean);
    DRAG_STRIP_CACHE.set(clean, cached);
  }
  return cached;
}
var COUNTRY_ROAD_THEMES = {
  india: {
    name: "India",
    // Golden-hour NH-48 highway: warm saffron/terracotta horizon, dusty golden grass, vibrant tricolor curbs
    palette: {
      skyTop: "#244f88",
      skyMid: "#d98a4e",
      skyBottom: "#ffd285",
      sunColor: "#fff1b8",
      sunGlow: "#ff9933",
      mountainFar: "#8e5e4f",
      mountainNear: "#5e4c36",
      fog: "#d9a473",
      roadLight: "#524e4c",
      roadDark: "#474341",
      grassLight: "#9d7b40",
      grassDark: "#7b5f2e",
      rumbleLight: "#f8fafc",
      rumbleDark: "#ff9933",
      laneLight: "#f8fafc",
      laneDark: "#474341",
      ambientGlow: false
    },
    natureProp: "palm",
    fogDensity: 38e-4
  },
  japan: {
    name: "Japan",
    // Iconic Tokyo Shuto Expressway neon cherry-blossom twilight with crisp wet asphalt sheen
    palette: {
      skyTop: "#11162f",
      skyMid: "#4c2254",
      skyBottom: "#f287b7",
      sunColor: "#ffe8f3",
      sunGlow: "#fb7185",
      mountainFar: "#272047",
      mountainNear: "#191833",
      fog: "#5e3866",
      roadLight: "#33384a",
      roadDark: "#2a2e3e",
      grassLight: "#283d39",
      grassDark: "#1c2b29",
      rumbleLight: "#f8fafc",
      rumbleDark: "#e11d48",
      laneLight: "#e2e8f0",
      laneDark: "#2a2e3e",
      ambientGlow: true
    },
    natureProp: "tree-sakura",
    extraProp: "lamp",
    fogDensity: 4e-3
  },
  usa: {
    name: "USA",
    // Bright Route 66 Red-Rock Canyon highway with crisp blue sky and bold yellow center markings
    palette: {
      skyTop: "#1b5da3",
      skyMid: "#5a99cf",
      skyBottom: "#f0d7b4",
      sunColor: "#fff9e0",
      sunGlow: "#fbbf24",
      mountainFar: "#9c5238",
      mountainNear: "#7a3e2a",
      fog: "#c9a684",
      roadLight: "#4b5059",
      roadDark: "#41464f",
      grassLight: "#c4814b",
      grassDark: "#a06438",
      rumbleLight: "#f4f1ea",
      rumbleDark: "#dc2626",
      laneLight: "#facc15",
      laneDark: "#41464f",
      ambientGlow: false
    },
    natureProp: "cactus",
    fogDensity: 32e-4
  },
  china: {
    name: "China",
    // Imperial crimson & gold dusk ring highway with glowing lantern arches & jade hills
    palette: {
      skyTop: "#240b12",
      skyMid: "#7d1e24",
      skyBottom: "#f59e0b",
      sunColor: "#ffe9a8",
      sunGlow: "#f97316",
      mountainFar: "#401d22",
      mountainNear: "#261a1c",
      fog: "#6e2c26",
      roadLight: "#3c3638",
      roadDark: "#332e30",
      grassLight: "#2c4a35",
      grassDark: "#1f3626",
      rumbleLight: "#facc15",
      rumbleDark: "#dc2626",
      laneLight: "#fde68a",
      laneDark: "#332e30",
      ambientGlow: true
    },
    natureProp: "pine",
    extraProp: "lantern-arch",
    fogDensity: 4e-3
  }
};
var COUNTRY_TRACK_CACHE = /* @__PURE__ */ new Map();
function applyCountryTheme(baseTrack, country) {
  const cleanCountry = sanitizeCountryRoad(country);
  const key = `${baseTrack.id}:${baseTrack.difficulty}:${baseTrack.dragDistanceM ?? 0}:${cleanCountry}`;
  const cached = COUNTRY_TRACK_CACHE.get(key);
  if (cached) return cached;
  const theme = COUNTRY_ROAD_THEMES[cleanCountry];
  const meta = getCountryMeta(cleanCountry);
  const segments = baseTrack.segments.map((seg) => {
    const newProps = [];
    for (const prop of seg.props) {
      if (prop.type === "pine") {
        newProps.push({ type: theme.natureProp, offset: prop.offset });
      } else {
        newProps.push(prop);
      }
    }
    if (seg.index >= 4) {
      if (cleanCountry === "india" && seg.index % 9 === 3) {
        if (!newProps.some((p) => p.type === "palm")) {
          newProps.push({ type: "palm", offset: -2.05 });
          newProps.push({ type: "palm", offset: 2.05 });
        }
      } else if (cleanCountry === "japan" && seg.index % 8 === 3) {
        if (!newProps.some((p) => p.type === "tree-sakura")) {
          newProps.push({ type: "tree-sakura", offset: -2.08 });
          newProps.push({ type: "tree-sakura", offset: 2.08 });
        }
      } else if (cleanCountry === "usa" && seg.index % 10 === 4) {
        if (!newProps.some((p) => p.type === "cactus")) {
          newProps.push({ type: "cactus", offset: seg.index % 20 === 4 ? -2 : 2 });
          if (seg.index % 20 === 14) {
            newProps.push({ type: "cactus", offset: -2.2 });
          }
        }
      } else if (cleanCountry === "china" && seg.index % 32 === 14) {
        if (!newProps.some((p) => p.type === "lantern-arch")) {
          newProps.push({ type: "lantern-arch", offset: 0 });
        }
      }
    }
    return {
      ...seg,
      props: newProps
    };
  });
  const themed = {
    ...baseTrack,
    country: cleanCountry,
    subtitle: baseTrack.difficulty === "Drag" ? `${meta.label} \xB7 ${baseTrack.dragDistanceM ?? DRAG_FINISH_DISTANCE}m Straight Sprint` : `${meta.roadName} \xB7 ${baseTrack.subtitle}`,
    palette: theme.palette,
    segments
  };
  COUNTRY_TRACK_CACHE.set(key, themed);
  return themed;
}
function getTrack(id) {
  return TRACK_MAP[id] || TRACKS[0];
}
function getTrackForMode(id, playMode, dragDistanceM = DRAG_FINISH_DISTANCE, country) {
  const base = playMode === "drag" ? getDragStripTrack(dragDistanceM) : getTrack(id);
  return country ? applyCountryTheme(base, country) : base;
}
function findSegmentAtZ(track, z) {
  const len = track.totalLength;
  const wrapped = (z % len + len) % len;
  const idx = Math.floor(wrapped / track.segmentLength) % track.segments.length;
  return track.segments[idx];
}

// src/game/physics.ts
var MAX_OFFROAD_X = 2.15;
var ROAD_EDGE_X = 1;
var CAR_COLLISION_X = 0.28;
var CAR_COLLISION_Z = 4.9;
var NITRO_DRAIN_PER_SEC = 34;
var NITRO_MIN_TO_ACTIVATE = 14;
var DRIFT_CHARGE_PER_SEC = 26;
var PASSIVE_NITRO_PER_SEC = 2.5;
function createEmptyInput() {
  return {
    throttle: false,
    brake: false,
    steer: 0,
    drift: false,
    nitro: false
  };
}
function sanitizeInput(raw) {
  const steer = Number(raw?.steer ?? 0);
  return {
    throttle: Boolean(raw?.throttle),
    brake: Boolean(raw?.brake),
    steer: Number.isFinite(steer) ? Math.max(-1, Math.min(1, steer)) : 0,
    drift: Boolean(raw?.drift),
    nitro: Boolean(raw?.nitro)
  };
}
function createGridRacers(humanPlayers, track, fillWithAi, totalGridSize = 6, playMode = "race") {
  const racers = [];
  const usedNames = new Set(humanPlayers.map((p) => p.name));
  const combined = humanPlayers.map((p) => ({
    id: p.id,
    name: p.name,
    carId: p.carId,
    isAi: false,
    isHost: p.isHost,
    isCop: playMode === "cops" && p.role === "cop"
  }));
  const humanHasCop = combined.some((p) => p.isCop);
  if (fillWithAi) {
    let aiIdx = 0;
    let copsSpawned = humanHasCop ? 1 : 0;
    while (combined.length < totalGridSize) {
      const shouldBeCop = playMode === "cops" && !humanHasCop && copsSpawned < 2;
      const candidateName = shouldBeCop ? `POLIZEI ${copsSpawned + 1}` : AI_DRIVER_NAMES[aiIdx % AI_DRIVER_NAMES.length];
      if (shouldBeCop) copsSpawned++;
      const name = usedNames.has(candidateName) ? `M-PILOT ${aiIdx + 1}` : candidateName;
      usedNames.add(name);
      const car = shouldBeCop ? BMW_CARS[copsSpawned % 2 === 0 ? 4 : 2] : BMW_CARS[(aiIdx + 1) % BMW_CARS.length];
      const skill = shouldBeCop ? 0.98 : 0.85 + aiIdx % 4 * 0.048;
      combined.push({
        id: `ai-${aiIdx + 1}`,
        name,
        carId: car.id,
        isAi: true,
        isCop: shouldBeCop,
        aiSkill: skill
      });
      aiIdx++;
    }
  }
  const gridCount = combined.length;
  for (let i = 0; i < gridCount; i++) {
    const slot = combined[i];
    let col = i % 2 === 0 ? -0.46 : 0.46;
    const row = Math.floor(i / 2);
    let startZ = (gridCount - i) * 7.5 + 14;
    if (playMode === "drag") {
      startZ = 14;
      if (gridCount === 1) {
        col = 0;
      } else if (gridCount === 2) {
        col = i === 0 ? -0.42 : 0.42;
      } else {
        const span = 1.48;
        col = -span * 0.5 + span / (gridCount - 1) * i;
      }
    } else if (gridCount > 1 && humanPlayers.length === 1 && !slot.isAi) {
      startZ = 14;
    } else {
      startZ = 14 + Math.max(0, 3 - row) * 10;
      if (i % 2 === 1) startZ -= 4;
    }
    racers.push({
      id: slot.id,
      name: slot.name,
      carId: slot.carId,
      isAi: slot.isAi,
      isHost: slot.isHost,
      isCop: Boolean(slot.isCop),
      score: 0,
      busts: 0,
      ready: true,
      x: col,
      z: startZ % track.totalLength,
      speed: 0,
      lap: 1,
      totalProgress: playMode === "drag" ? 0 : startZ,
      steerVisual: 0,
      driftFactor: 0,
      isDrifting: false,
      driftChargeAccum: 0,
      nitro: playMode === "drag" ? 100 : 55,
      isBoosting: false,
      isOffRoad: false,
      isBraking: false,
      bumpTimer: 0,
      hitCooldown: 0,
      lastLapStartMs: 0,
      bestLapMs: null,
      finished: false,
      finishTimeMs: null,
      crashed: false,
      crashReason: null,
      aiTargetLane: col,
      aiLaneTimer: 1.5 + i * 0.4,
      aiSkill: slot.aiSkill ?? 0.92,
      lastInputSeq: 0
    });
  }
  return racers;
}
function generateTrackCoins(track) {
  const coins = [];
  const spacing = 48;
  let id = 1;
  for (let z = 65; z < track.totalLength - 40; z += spacing) {
    const cluster = Math.floor(z / (spacing * 3)) % 2;
    const x = cluster === 0 ? -0.46 : 0.46;
    coins.push({
      id: id++,
      x,
      z,
      active: true,
      respawnTimer: 0
    });
  }
  return coins;
}
function checkCoinPickups(racers, coins, track, dt) {
  const pickups = [];
  const halfLen = track.totalLength * 0.5;
  for (const coin of coins) {
    if (!coin.active) {
      coin.respawnTimer -= dt;
      if (coin.respawnTimer <= 0) {
        coin.active = true;
        coin.respawnTimer = 0;
      }
      continue;
    }
    for (const r of racers) {
      if (r.finished || r.crashed) continue;
      let dz = coin.z - r.z;
      if (dz > halfLen) dz -= track.totalLength;
      if (dz < -halfLen) dz += track.totalLength;
      if (Math.abs(dz) < 3.8 && Math.abs(coin.x - r.x) < 0.28) {
        coin.active = false;
        coin.respawnTimer = 8;
        r.score = (r.score ?? 0) + 100;
        r.nitro = Math.min(100, r.nitro + 8);
        pickups.push({ racerId: r.id, coinId: coin.id });
        break;
      }
    }
  }
  return pickups;
}
function stepRacerPhysics(racer, input, track, dt, raceTimeMs, totalLaps, allowMovement, finishDistance) {
  const safeDt = Math.max(0, Math.min(dt, 0.05));
  const car = getBmwCar(racer.carId);
  racer.bumpTimer = Math.max(0, racer.bumpTimer - safeDt * 3.5);
  racer.hitCooldown = Math.max(0, racer.hitCooldown - safeDt);
  if (!allowMovement) {
    racer.steerVisual += (input.steer - racer.steerVisual) * Math.min(1, safeDt * 10);
    racer.isBraking = input.brake;
    racer.isBoosting = false;
    racer.isDrifting = false;
    return { crossedLap: false, justFinished: false, offRoadImpact: false, crashedOffRoad: false };
  }
  if (racer.crashed) {
    racer.speed = Math.max(0, racer.speed - 140 * safeDt);
    racer.isBraking = true;
    racer.isBoosting = false;
    racer.isDrifting = false;
    racer.isOffRoad = true;
    return { crossedLap: false, justFinished: false, offRoadImpact: false, crashedOffRoad: false };
  }
  if ((racer.knockdownTimer ?? 0) > 0) {
    const dir = racer.knockdownDir || 1;
    racer.knockdownTimer = Math.max(0, (racer.knockdownTimer ?? 0) - safeDt);
    racer.isBoosting = false;
    racer.isDrifting = false;
    racer.isBraking = true;
    const vy = (racer.knockdownVy ?? 0) - 29 * safeDt;
    let ny = (racer.knockdownY ?? 0) + vy * safeDt;
    let nextVy = vy;
    if (ny <= 0) {
      ny = 0;
      if (Math.abs(vy) > 4.2) {
        nextVy = Math.abs(vy) * 0.42;
      } else {
        nextVy = 0;
      }
    }
    racer.knockdownY = ny;
    racer.knockdownVy = nextVy;
    racer.knockdownRoll = (racer.knockdownRoll ?? 0) + dir * 10.2 * safeDt;
    racer.knockdownPitch = (racer.knockdownPitch ?? 0) + 5.6 * safeDt;
    racer.knockdownYaw = (racer.knockdownYaw ?? 0) + dir * 6.4 * safeDt;
    racer.x = Math.max(
      -MAX_OFFROAD_X * 0.92,
      Math.min(MAX_OFFROAD_X * 0.92, racer.x + dir * 0.62 * safeDt)
    );
    racer.speed = Math.max(12, racer.speed - 42 * safeDt);
    const kdz = racer.speed * safeDt;
    racer.z = (racer.z + kdz) % track.totalLength;
    racer.totalProgress += kdz;
    if (racer.knockdownTimer <= 0) {
      racer.knockdownY = 0;
      racer.knockdownVy = 0;
      racer.knockdownRoll = 0;
      racer.knockdownPitch = 0;
      racer.knockdownYaw = 0;
      racer.hitCooldown = 1.25;
      racer.x = Math.max(-0.82, Math.min(0.82, racer.x));
    }
    return { crossedLap: false, justFinished: false, offRoadImpact: false, crashedOffRoad: false };
  }
  const effectiveInput = racer.finished ? { throttle: false, brake: true, steer: 0, drift: false, nitro: false } : input;
  const prevZ = racer.z;
  const seg = findSegmentAtZ(track, racer.z);
  const wasOffRoad = racer.isOffRoad;
  racer.isOffRoad = Math.abs(racer.x) > ROAD_EDGE_X;
  const wantsNitro = effectiveInput.nitro && effectiveInput.throttle && !racer.finished;
  const canContinueNitro = racer.isBoosting ? racer.nitro > 1 : racer.nitro >= NITRO_MIN_TO_ACTIVATE;
  racer.isBoosting = wantsNitro && canContinueNitro;
  if (racer.isBoosting) {
    racer.nitro = Math.max(0, racer.nitro - NITRO_DRAIN_PER_SEC * safeDt);
  } else if (!racer.finished) {
    racer.nitro = Math.min(100, racer.nitro + PASSIVE_NITRO_PER_SEC * safeDt);
  }
  const speedCap = car.maxSpeed * (racer.isBoosting ? car.nitroPower : 1) * (racer.isOffRoad ? 0.95 : 1);
  if (effectiveInput.throttle) {
    const accelFactor = racer.isBoosting ? 1.55 : 1;
    const hillEffect = -(seg.p2.y - seg.p1.y) * 18;
    const powerCurve = Math.max(0.28, 1 - racer.speed / Math.max(1, speedCap) * 0.62);
    racer.speed += (car.accel * accelFactor * powerCurve + hillEffect * 0.35) * safeDt;
  } else if (effectiveInput.brake) {
    racer.speed -= car.accel * 1.45 * safeDt;
  } else {
    racer.speed -= (18 + racer.speed * 0.32) * safeDt;
  }
  if (racer.isOffRoad && racer.speed > speedCap) {
    racer.speed -= 28 * safeDt;
  }
  racer.speed = Math.max(0, Math.min(speedCap * 1.08, racer.speed));
  racer.isBraking = effectiveInput.brake && racer.speed > 4;
  const speedRatio = racer.speed / Math.max(1, car.maxSpeed);
  const canDrift = effectiveInput.drift && Math.abs(effectiveInput.steer) > 0.15 && racer.speed > 34 && !racer.isOffRoad && !racer.finished;
  racer.isDrifting = canDrift;
  const targetDrift = canDrift ? effectiveInput.steer : 0;
  racer.driftFactor += (targetDrift - racer.driftFactor) * Math.min(1, safeDt * 7.5);
  if (canDrift) {
    racer.nitro = Math.min(100, racer.nitro + DRIFT_CHARGE_PER_SEC * safeDt);
    racer.driftChargeAccum += safeDt * 120 * speedRatio;
    racer.speed = Math.max(24, racer.speed - 6.5 * safeDt);
  } else {
    racer.driftChargeAccum = 0;
  }
  const steerAgility = car.handling * 0.84 * (canDrift ? 1.32 : 1) * (0.32 + Math.min(1, speedRatio) * 0.78);
  racer.x += effectiveInput.steer * steerAgility * safeDt;
  const curvePull = seg.curve * speedRatio * speedRatio * (0.48 / car.grip) * (canDrift ? 0.68 : 1);
  racer.x -= curvePull * safeDt;
  if (racer.isAi) {
    racer.x = Math.max(-0.92, Math.min(0.92, racer.x));
  } else {
    racer.x = Math.max(-MAX_OFFROAD_X, Math.min(MAX_OFFROAD_X, racer.x));
  }
  racer.steerVisual += (effectiveInput.steer - racer.steerVisual) * Math.min(1, safeDt * 12);
  const crashedOffRoad = false;
  const dz = racer.speed * safeDt;
  racer.z += dz;
  racer.totalProgress += dz;
  let crossedLap = false;
  let justFinished = false;
  if (finishDistance !== void 0 && finishDistance > 0) {
    if (!racer.finished && !racer.crashed && racer.totalProgress >= finishDistance) {
      racer.finished = true;
      racer.finishTimeMs = Math.round(raceTimeMs);
      racer.bestLapMs = Math.round(raceTimeMs);
      crossedLap = true;
      justFinished = true;
    }
  } else if (racer.z >= track.totalLength) {
    racer.z -= track.totalLength;
    if (prevZ > track.totalLength * 0.5 && !racer.finished && !racer.crashed) {
      const lapDuration = Math.max(0, raceTimeMs - racer.lastLapStartMs);
      if (lapDuration > 4e3) {
        if (racer.bestLapMs === null || lapDuration < racer.bestLapMs) {
          racer.bestLapMs = Math.round(lapDuration);
        }
      }
      racer.lastLapStartMs = raceTimeMs;
      crossedLap = true;
      if (racer.lap >= totalLaps) {
        racer.finished = true;
        racer.finishTimeMs = Math.round(raceTimeMs);
        justFinished = true;
      } else {
        racer.lap += 1;
      }
    }
  }
  return {
    crossedLap,
    justFinished,
    offRoadImpact: !wasOffRoad && racer.isOffRoad && racer.speed > 35,
    crashedOffRoad
  };
}
function computeAiInput(racer, allRacers, track, dt) {
  if (racer.finished) {
    return { throttle: false, brake: true, steer: 0, drift: false, nitro: false };
  }
  if (track.difficulty === "Drag") {
    const laneDiff = (racer.aiTargetLane ?? 0.42) - racer.x;
    return {
      throttle: true,
      brake: false,
      steer: Math.max(-0.5, Math.min(0.5, laneDiff * 2.2)),
      drift: false,
      nitro: racer.nitro > 18 && racer.speed > 18
    };
  }
  const seg = findSegmentAtZ(track, racer.z);
  const aheadSeg = findSegmentAtZ(track, racer.z + 40);
  racer.aiLaneTimer = (racer.aiLaneTimer ?? 1) - dt;
  if (racer.aiLaneTimer <= 0) {
    racer.aiLaneTimer = 1.6 + Math.abs(Math.sin(racer.z * 0.03 + racer.x * 5)) * 2.4;
    if (Math.abs(aheadSeg.curve) > 1.8) {
      racer.aiTargetLane = aheadSeg.curve > 0 ? 0.46 : -0.46;
    } else {
      racer.aiTargetLane = Math.sin(racer.totalProgress * 0.015 + (racer.aiSkill ?? 0.9) * 12) >= 0 ? 0.46 : -0.46;
    }
  }
  let targetX = racer.aiTargetLane ?? 0.46;
  if (racer.isCop) {
    let bestTarget = null;
    let bestDist = Infinity;
    for (const other of allRacers) {
      if (other.id === racer.id || other.isCop || other.finished) continue;
      const dist = Math.abs(other.z - racer.z);
      if (dist < 110 && dist < bestDist) {
        bestDist = dist;
        bestTarget = other;
      }
    }
    if (bestTarget) {
      targetX = bestTarget.x;
    }
  } else {
    for (const other of allRacers) {
      if (other.id === racer.id) continue;
      let dz = other.z - racer.z;
      if (dz < -track.totalLength * 0.5) dz += track.totalLength;
      if (dz > 0 && dz < 26 && Math.abs(other.x - racer.x) < 0.45) {
        targetX = other.x > 0 ? -0.46 : 0.46;
        break;
      }
    }
  }
  targetX = Math.max(-0.68, Math.min(0.68, targetX));
  const diff = targetX - racer.x;
  const curveComp = seg.curve * 0.085;
  const steer = Math.max(-1, Math.min(1, diff * 2.6 + curveComp));
  const skill = racer.aiSkill ?? 0.9;
  const car = getBmwCar(racer.carId);
  const targetSpeed = car.maxSpeed * skill * (Math.abs(aheadSeg.curve) > 3.6 ? 0.88 : 1);
  const throttle = racer.speed < targetSpeed;
  const shouldNitro = Math.abs(seg.curve) < 1.2 && Math.abs(aheadSeg.curve) < 1.2 && racer.nitro > 68 && racer.speed > car.maxSpeed * 0.65;
  return {
    throttle,
    brake: false,
    steer,
    drift: Math.abs(aheadSeg.curve) > 3.5 && Math.abs(steer) > 0.55,
    nitro: shouldNitro
  };
}
function resolveCarCollisions(racers, track) {
  const hits = [];
  const halfLen = track.totalLength * 0.5;
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i];
      const b = racers[j];
      if ((a.knockdownTimer ?? 0) > 0 || (b.knockdownTimer ?? 0) > 0) continue;
      let dz = b.z - a.z;
      if (dz > halfLen) dz -= track.totalLength;
      if (dz < -halfLen) dz += track.totalLength;
      const dx = b.x - a.x;
      if (Math.abs(dz) < CAR_COLLISION_Z && Math.abs(dx) < CAR_COLLISION_X) {
        const xPenFrac = (CAR_COLLISION_X - Math.abs(dx)) / CAR_COLLISION_X;
        const zPenFrac = (CAR_COLLISION_Z - Math.abs(dz)) / CAR_COLLISION_Z;
        const speedDiff = Math.abs(a.speed - b.speed);
        const intensity = Math.min(1, Math.max(0.25, speedDiff / 40));
        if (zPenFrac < xPenFrac && Math.abs(dz) > 0.2) {
          const zDir = Math.sign(dz);
          const pushZ = (CAR_COLLISION_Z - Math.abs(dz)) * 0.52;
          const wrapLen = track.totalLength;
          a.z = ((a.z - zDir * pushZ) % wrapLen + wrapLen) % wrapLen;
          b.z = ((b.z + zDir * pushZ) % wrapLen + wrapLen) % wrapLen;
          const leader = zDir > 0 ? b : a;
          const trailer = zDir > 0 ? a : b;
          if (trailer.speed > leader.speed) {
            const swap = (trailer.speed - leader.speed) * 0.42;
            trailer.speed -= swap * 1.1;
            leader.speed += swap * 0.6;
          }
        } else {
          const pushDir = dx === 0 ? i % 2 === 0 ? 1 : -1 : Math.sign(dx);
          const overlap = (CAR_COLLISION_X - Math.abs(dx)) * 0.52;
          a.x = Math.max(-MAX_OFFROAD_X, Math.min(MAX_OFFROAD_X, a.x - pushDir * overlap));
          b.x = Math.max(-MAX_OFFROAD_X, Math.min(MAX_OFFROAD_X, b.x + pushDir * overlap));
        }
        if (a.hitCooldown <= 0 || b.hitCooldown <= 0) {
          let bustById;
          let takedownById;
          let victimId;
          let impactDir = dx === 0 ? i % 2 === 0 ? 1 : -1 : Math.sign(dx);
          if (a.isCop && !b.isCop) {
            a.score = (a.score ?? 0) + 500;
            a.busts = (a.busts ?? 0) + 1;
            bustById = a.id;
          } else if (b.isCop && !a.isCop) {
            b.score = (b.score ?? 0) + 500;
            b.busts = (b.busts ?? 0) + 1;
            bustById = b.id;
          }
          const isHardImpact = a.isBoosting || b.isBoosting || a.isCop !== b.isCop || speedDiff >= 16 || a.speed > 70 && b.speed > 70 && xPenFrac > 0.14;
          if (isHardImpact && !a.finished && !b.finished) {
            let attacker;
            let victim;
            if (a.isCop && !b.isCop) {
              attacker = a;
              victim = b;
            } else if (b.isCop && !a.isCop) {
              attacker = b;
              victim = a;
            } else if (a.isBoosting !== b.isBoosting) {
              attacker = a.isBoosting ? a : b;
              victim = a.isBoosting ? b : a;
            } else if (!a.isAi && b.isAi) {
              attacker = a;
              victim = b;
            } else if (!b.isAi && a.isAi) {
              attacker = b;
              victim = a;
            } else if (a.speed >= b.speed) {
              attacker = a;
              victim = b;
            } else {
              attacker = b;
              victim = a;
            }
            if (victim.hitCooldown <= 0) {
              impactDir = victim.x >= attacker.x ? 1 : -1;
              if (victim.x === attacker.x) impactDir = i % 2 === 0 ? 1 : -1;
              victim.knockdownTimer = victim.isAi ? 1.85 : 1.15;
              victim.knockdownDir = impactDir;
              victim.knockdownY = 0.25;
              victim.knockdownVy = victim.isAi ? 14.8 : 11.2;
              victim.knockdownPitch = 0;
              victim.knockdownRoll = 0;
              victim.knockdownYaw = 0;
              victim.isBoosting = false;
              victim.isDrifting = false;
              attacker.nitro = Math.min(100, attacker.nitro + 25);
              if (!bustById) {
                attacker.score = (attacker.score ?? 0) + 500;
              }
              takedownById = attacker.id;
              victimId = victim.id;
            }
          }
          a.bumpTimer = Math.max(a.bumpTimer, takedownById ? 1 : intensity);
          b.bumpTimer = Math.max(b.bumpTimer, takedownById ? 1 : intensity);
          a.hitCooldown = takedownById ? 0.9 : 0.55;
          b.hitCooldown = takedownById ? 0.9 : 0.55;
          hits.push({ a: a.id, b: b.id, intensity, bustById, takedownById, victimId, impactDir });
        }
      }
    }
  }
  return hits;
}
function computeStandings(racers) {
  const sorted = [...racers].sort((a, b) => {
    if (Boolean(a.crashed) !== Boolean(b.crashed)) {
      return a.crashed ? 1 : -1;
    }
    if (a.finished && b.finished) {
      return (a.finishTimeMs ?? 0) - (b.finishTimeMs ?? 0);
    }
    if (a.finished !== b.finished) {
      return a.finished ? -1 : 1;
    }
    return b.totalProgress - a.totalProgress;
  });
  const leader = sorted[0];
  return sorted.map((r, idx) => {
    let gapMs = 0;
    if (idx > 0 && leader) {
      if (r.finished && leader.finished) {
        gapMs = Math.max(0, (r.finishTimeMs ?? 0) - (leader.finishTimeMs ?? 0));
      } else {
        const distGap = Math.max(0, leader.totalProgress - r.totalProgress);
        gapMs = Math.round(distGap / Math.max(60, leader.speed || 90) * 1e3);
      }
    }
    return {
      id: r.id,
      name: r.name,
      carId: r.carId,
      isAi: r.isAi,
      position: idx + 1,
      lap: r.lap,
      totalProgress: Math.round(r.totalProgress * 10) / 10,
      finished: r.finished,
      finishTimeMs: r.finishTimeMs,
      bestLapMs: r.bestLapMs,
      gapMs,
      crashed: r.crashed,
      crashReason: r.crashReason ?? null,
      isCop: Boolean(r.isCop),
      score: r.score ?? 0,
      busts: r.busts ?? 0
    };
  });
}

// src/game/traffic.ts
var TRAFFIC_LANES = [-0.64, -0.22, 0.22, 0.64];
var TRAFFIC_COLLISION_X = 0.27;
var TRAFFIC_COLLISION_Z = 4.7;
var MAX_OFFROAD_X2 = 2.15;
var COUNTRY_TRAFFIC_PALETTES = {
  india: [
    { kind: "taxi", color: "#facc15", accentColor: "#171717", speedMin: 34, speedMax: 46 },
    { kind: "van", color: "#15803d", accentColor: "#facc15", speedMin: 28, speedMax: 38 },
    { kind: "sedan", color: "#f8fafc", accentColor: "#ff9933", speedMin: 38, speedMax: 52 },
    { kind: "truck", color: "#0284c7", accentColor: "#f59e0b", speedMin: 26, speedMax: 34 }
  ],
  japan: [
    { kind: "kei", color: "#f8fafc", accentColor: "#cbd5e1", speedMin: 38, speedMax: 50 },
    { kind: "taxi", color: "#22c55e", accentColor: "#fde047", speedMin: 40, speedMax: 54 },
    { kind: "sedan", color: "#94a3b8", accentColor: "#38bdf8", speedMin: 46, speedMax: 60 },
    { kind: "van", color: "#1e293b", accentColor: "#fb7185", speedMin: 36, speedMax: 48 }
  ],
  usa: [
    { kind: "taxi", color: "#facc15", accentColor: "#111827", speedMin: 42, speedMax: 56 },
    { kind: "truck", color: "#b91c1c", accentColor: "#e2e8f0", speedMin: 32, speedMax: 42 },
    { kind: "sedan", color: "#2563eb", accentColor: "#f8fafc", speedMin: 46, speedMax: 62 },
    { kind: "van", color: "#cbd5e1", accentColor: "#dc2626", speedMin: 38, speedMax: 50 }
  ],
  china: [
    { kind: "taxi", color: "#0ea5e9", accentColor: "#facc15", speedMin: 38, speedMax: 52 },
    { kind: "van", color: "#e2e8f0", accentColor: "#dc2626", speedMin: 34, speedMax: 46 },
    { kind: "sedan", color: "#1f2937", accentColor: "#f59e0b", speedMin: 42, speedMax: 58 },
    { kind: "truck", color: "#dc2626", accentColor: "#facc15", speedMin: 28, speedMax: 38 }
  ]
};
function generateTrafficCars(track, country = "india", count) {
  const isDrag = track.difficulty === "Drag";
  const targetCount = count ?? (isDrag ? Math.max(8, Math.round((track.dragDistanceM ?? 400) / 85)) : 14);
  const styles = COUNTRY_TRAFFIC_PALETTES[country] ?? COUNTRY_TRAFFIC_PALETTES.india;
  const cars = [];
  const startOffset = isDrag ? 88 : 74;
  const usableLen = Math.max(240, track.totalLength - startOffset - 50);
  const spacing = usableLen / Math.max(1, targetCount);
  for (let i = 0; i < targetCount; i++) {
    const laneIdx = (i * 3 + i % 2) % TRAFFIC_LANES.length;
    const laneX = TRAFFIC_LANES[laneIdx];
    const style = styles[i % styles.length];
    const jitter = i * 29 % 17 - 8;
    const z = Math.min(track.totalLength - 35, startOffset + i * spacing + jitter);
    const speedFrac = i * 19 % 10 / 9;
    const speed = Number(
      (style.speedMin + (style.speedMax - style.speedMin) * speedFrac).toFixed(1)
    );
    cars.push({
      id: `traffic-${i + 1}`,
      kind: style.kind,
      lane: laneIdx,
      x: laneX,
      z: Math.max(startOffset, z),
      speed,
      color: style.color,
      accentColor: style.accentColor,
      knockdownTimer: 0,
      knockdownDir: 1,
      knockdownY: 0,
      knockdownVy: 0,
      knockdownPitch: 0,
      knockdownRoll: 0,
      knockdownYaw: 0,
      hitCooldown: 0
    });
  }
  return cars;
}
function stepTrafficCars(traffic, track, dt) {
  const safeDt = Math.max(0, Math.min(dt, 0.05));
  const wrapLen = track.totalLength;
  const isDrag = track.difficulty === "Drag";
  for (const car of traffic) {
    car.hitCooldown = Math.max(0, (car.hitCooldown ?? 0) - safeDt);
    if ((car.knockdownTimer ?? 0) > 0) {
      const dir = car.knockdownDir || 1;
      car.knockdownTimer = Math.max(0, (car.knockdownTimer ?? 0) - safeDt);
      const vy = (car.knockdownVy ?? 0) - 29 * safeDt;
      let ny = (car.knockdownY ?? 0) + vy * safeDt;
      let nextVy = vy;
      if (ny <= 0) {
        ny = 0;
        nextVy = Math.abs(vy) > 4 ? Math.abs(vy) * 0.42 : 0;
      }
      car.knockdownY = ny;
      car.knockdownVy = nextVy;
      car.knockdownRoll = (car.knockdownRoll ?? 0) + dir * 10.5 * safeDt;
      car.knockdownPitch = (car.knockdownPitch ?? 0) + 5.8 * safeDt;
      car.knockdownYaw = (car.knockdownYaw ?? 0) + dir * 6.2 * safeDt;
      car.x = Math.max(-MAX_OFFROAD_X2, Math.min(MAX_OFFROAD_X2, car.x + dir * 0.72 * safeDt));
      car.z = (car.z + Math.max(10, car.speed * 0.4) * safeDt) % wrapLen;
      if (car.knockdownTimer <= 0) {
        car.knockdownY = 0;
        car.knockdownVy = 0;
        car.knockdownPitch = 0;
        car.knockdownRoll = 0;
        car.knockdownYaw = 0;
        car.x = TRAFFIC_LANES[car.lane % TRAFFIC_LANES.length];
        car.hitCooldown = 1;
      }
      continue;
    }
    car.z += car.speed * safeDt;
    if (car.z >= wrapLen) {
      car.z = isDrag ? wrapLen - 12 : car.z - wrapLen;
    }
  }
}
function resolveTrafficCollisions(racers, traffic, track) {
  const events = [];
  const halfLen = track.totalLength * 0.5;
  for (const r of racers) {
    if (r.finished || r.crashed || (r.knockdownTimer ?? 0) > 0) continue;
    for (const tc of traffic) {
      if ((tc.knockdownTimer ?? 0) > 0 || (tc.hitCooldown ?? 0) > 0) continue;
      let dz = tc.z - r.z;
      if (dz > halfLen) dz -= track.totalLength;
      if (dz < -halfLen) dz += track.totalLength;
      const dx = tc.x - r.x;
      if (Math.abs(dz) < TRAFFIC_COLLISION_Z && Math.abs(dx) < TRAFFIC_COLLISION_X) {
        const speedDiff = Math.abs(r.speed - tc.speed);
        const intensity = Math.min(1, Math.max(0.35, speedDiff / 45));
        const impactDir = tc.x >= r.x ? 1 : -1;
        const launchTraffic = r.isBoosting || speedDiff >= 18 || r.speed > 62;
        if (launchTraffic) {
          tc.knockdownTimer = 1.7;
          tc.knockdownDir = impactDir;
          tc.knockdownY = 0.28;
          tc.knockdownVy = 13.8;
          tc.knockdownPitch = 0;
          tc.knockdownRoll = 0;
          tc.knockdownYaw = 0;
          tc.hitCooldown = 1.2;
          r.speed = Math.max(24, r.speed * (r.isBoosting ? 0.94 : 0.84));
          r.bumpTimer = Math.max(r.bumpTimer, 0.85);
          r.score = (r.score ?? 0) + 250;
          if (!r.isAi) {
            r.nitro = Math.min(100, r.nitro + 12);
          }
        } else {
          const pushDir = dx === 0 ? 1 : Math.sign(dx);
          const overlap = (TRAFFIC_COLLISION_X - Math.abs(dx)) * 0.55;
          r.x = Math.max(-MAX_OFFROAD_X2, Math.min(MAX_OFFROAD_X2, r.x - pushDir * overlap));
          r.speed = Math.max(18, r.speed * 0.9);
          r.bumpTimer = Math.max(r.bumpTimer, 0.45);
          tc.hitCooldown = 0.5;
        }
        events.push({
          racerId: r.id,
          trafficId: tc.id,
          intensity,
          knockdown: launchTraffic,
          impactDir
        });
      }
    }
  }
  return events;
}

// server.ts
var __dirname = path.dirname(fileURLToPath(import.meta.url));
var PORT = Number(process.env.PORT || 3e3);
var isProduction = process.env.NODE_ENV === "production";
var ROOM_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
var MAX_PLAYERS_PER_ROOM = 6;
var TICK_MS = 50;
var COUNTDOWN_DURATION_MS = 3200;
var rooms = /* @__PURE__ */ new Map();
var clients = /* @__PURE__ */ new Map();
function generateRoomCode() {
  let code = "";
  for (let attempt = 0; attempt < 20; attempt++) {
    code = "";
    for (let i = 0; i < 4; i++) {
      code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(2).toString("hex").toUpperCase();
}
function sanitizeDriverName(raw) {
  if (typeof raw !== "string") return "BMW DRIVER";
  const trimmed = raw.replace(/[^\w\s.\-]/g, "").trim().toUpperCase().slice(0, 14);
  return trimmed || "BMW DRIVER";
}
function sanitizeCarId(raw) {
  if (typeof raw === "string" && raw in BMW_CAR_MAP) {
    return raw;
  }
  return "e30-m3";
}
function sanitizeTrackId(raw) {
  if (typeof raw === "string" && raw in TRACK_MAP) {
    return raw;
  }
  return "black-forest";
}
function sanitizePlayMode(raw) {
  return raw === "cops" ? "cops" : raw === "drag" ? "drag" : "race";
}
function sanitizeRole(raw) {
  return raw === "cop" ? "cop" : "racer";
}
function send(ws, msg) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}
function buildPublicRoomsList() {
  return Array.from(rooms.values()).map((r) => {
    const host = r.players.get(r.hostId);
    return {
      code: r.code,
      hostName: host?.name || "HOST",
      trackId: r.trackId,
      laps: r.laps,
      playMode: r.playMode,
      dragDistance: r.dragDistance,
      country: r.country,
      trafficMode: r.trafficMode,
      playerCount: r.players.size,
      maxPlayers: MAX_PLAYERS_PER_ROOM,
      phase: r.phase
    };
  }).sort((a, b) => {
    if (a.phase === "lobby" && b.phase !== "lobby") return -1;
    if (b.phase === "lobby" && a.phase !== "lobby") return 1;
    return b.playerCount - a.playerCount;
  });
}
function broadcastRoomsList() {
  const encoded = JSON.stringify({
    type: "rooms:list",
    rooms: buildPublicRoomsList()
  });
  for (const client of clients.values()) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(encoded);
    }
  }
}
function buildRoomSnapshot(room) {
  return {
    code: room.code,
    phase: room.phase,
    trackId: room.trackId,
    laps: room.laps,
    playMode: room.playMode,
    dragDistance: room.dragDistance,
    country: room.country,
    trafficMode: room.trafficMode,
    fillWithAi: room.fillWithAi,
    hostId: room.hostId,
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      carId: p.carId,
      isHost: p.id === room.hostId,
      ready: p.id === room.hostId ? true : p.ready,
      role: p.role
    })),
    countdownSec: Math.ceil(Math.max(0, room.countdownRemainingMs) / 1e3),
    raceTimeMs: Math.round(room.raceTimeMs)
  };
}
function serializeRacer(r) {
  return {
    id: r.id,
    name: r.name,
    carId: r.carId,
    isAi: r.isAi,
    x: Number(r.x.toFixed(4)),
    z: Number(r.z.toFixed(3)),
    speed: Number(r.speed.toFixed(3)),
    lap: r.lap,
    totalProgress: Number(r.totalProgress.toFixed(3)),
    steerVisual: Number(r.steerVisual.toFixed(3)),
    driftFactor: Number(r.driftFactor.toFixed(3)),
    isDrifting: r.isDrifting,
    nitro: Number(r.nitro.toFixed(1)),
    isBoosting: r.isBoosting,
    isBraking: r.isBraking,
    isOffRoad: r.isOffRoad,
    bumpTimer: Number(r.bumpTimer.toFixed(2)),
    finished: r.finished,
    finishTimeMs: r.finishTimeMs,
    bestLapMs: r.bestLapMs,
    crashed: Boolean(r.crashed),
    crashReason: r.crashReason ?? null,
    isCop: Boolean(r.isCop),
    score: r.score ?? 0,
    busts: r.busts ?? 0,
    knockdownTimer: Number((r.knockdownTimer ?? 0).toFixed(2)),
    knockdownDir: r.knockdownDir ?? 1,
    knockdownY: Number((r.knockdownY ?? 0).toFixed(2)),
    knockdownPitch: Number((r.knockdownPitch ?? 0).toFixed(2)),
    knockdownRoll: Number((r.knockdownRoll ?? 0).toFixed(2)),
    knockdownYaw: Number((r.knockdownYaw ?? 0).toFixed(2)),
    lastInputSeq: r.lastInputSeq
  };
}
function broadcastRoom(room, msg) {
  const encoded = JSON.stringify(msg);
  for (const player of room.players.values()) {
    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(encoded);
    }
  }
}
function broadcastPresence() {
  const encoded = JSON.stringify({
    type: "presence:update",
    onlinePlayers: clients.size,
    activeRooms: rooms.size
  });
  for (const client of clients.values()) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(encoded);
    }
  }
}
function stopRoomLoop(room) {
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }
}
function startRoomRace(room) {
  stopRoomLoop(room);
  const humanList = Array.from(room.players.values()).map((p) => ({
    id: p.id,
    name: p.name,
    carId: p.carId,
    isHost: p.id === room.hostId,
    role: p.role
  }));
  const track = getTrackForMode(room.trackId, room.playMode, room.dragDistance, room.country);
  const targetGrid = room.playMode === "drag" && room.players.size <= 1 ? 2 : MAX_PLAYERS_PER_ROOM;
  room.racers = createGridRacers(
    humanList,
    track,
    room.fillWithAi,
    targetGrid,
    room.playMode
  );
  room.coins = room.playMode === "cops" ? generateTrackCoins(track) : [];
  room.traffic = room.trafficMode === "traffic" ? generateTrafficCars(track, room.country) : [];
  room.phase = "countdown";
  room.countdownRemainingMs = COUNTDOWN_DURATION_MS;
  room.raceTimeMs = 0;
  room.lastTickAt = Date.now();
  for (const player of room.players.values()) {
    player.input = createEmptyInput();
    player.lastInputSeq = 0;
  }
  broadcastRoom(room, {
    type: "race:start",
    room: buildRoomSnapshot(room),
    racers: room.racers.map(serializeRacer),
    coins: room.coins,
    traffic: room.trafficMode === "traffic" ? room.traffic : void 0,
    serverTime: Date.now()
  });
  broadcastRoomsList();
  room.tickTimer = setInterval(() => tickRoom(room), TICK_MS);
}
function tickRoom(room) {
  if (room.players.size === 0) {
    stopRoomLoop(room);
    rooms.delete(room.code);
    broadcastPresence();
    broadcastRoomsList();
    return;
  }
  const now = Date.now();
  const rawDt = (now - room.lastTickAt) / 1e3;
  room.lastTickAt = now;
  const clampedDt = Math.max(5e-3, Math.min(rawDt, 0.08));
  const track = getTrackForMode(room.trackId, room.playMode, room.dragDistance, room.country);
  const finishDist = room.playMode === "drag" ? room.dragDistance || DRAG_FINISH_DISTANCE : void 0;
  if (room.phase === "countdown") {
    room.countdownRemainingMs = Math.max(0, room.countdownRemainingMs - clampedDt * 1e3);
    for (const racer of room.racers) {
      if (!racer.isAi) {
        const player = room.players.get(racer.id);
        const inp = player ? player.input : createEmptyInput();
        racer.lastInputSeq = player?.lastInputSeq ?? racer.lastInputSeq;
        stepRacerPhysics(racer, inp, track, clampedDt, 0, room.laps, false, finishDist);
      }
    }
    if (room.countdownRemainingMs <= 0) {
      room.phase = "racing";
      room.raceTimeMs = 0;
    }
  } else if (room.phase === "racing") {
    const subSteps = 3;
    const subDt = clampedDt / subSteps;
    for (let s = 0; s < subSteps; s++) {
      room.raceTimeMs += subDt * 1e3;
      for (const racer of room.racers) {
        if (racer.isAi) {
          const aiInput = computeAiInput(racer, room.racers, track, subDt);
          stepRacerPhysics(racer, aiInput, track, subDt, room.raceTimeMs, room.laps, true, finishDist);
        } else {
          const player = room.players.get(racer.id);
          if (player) {
            racer.lastInputSeq = player.lastInputSeq;
            stepRacerPhysics(racer, player.input, track, subDt, room.raceTimeMs, room.laps, true, finishDist);
          } else {
            const aiInput = computeAiInput(racer, room.racers, track, subDt);
            stepRacerPhysics(racer, aiInput, track, subDt, room.raceTimeMs, room.laps, true, finishDist);
          }
        }
      }
      resolveCarCollisions(room.racers, track);
      if (room.trafficMode === "traffic" && room.traffic.length > 0) {
        stepTrafficCars(room.traffic, track, subDt);
        resolveTrafficCollisions(room.racers, room.traffic, track);
      }
      if (room.playMode === "cops" && room.coins.length > 0) {
        checkCoinPickups(room.racers, room.coins, track, subDt);
      }
    }
    const humanRacers = room.racers.filter((r) => !r.isAi);
    const allHumansDone = humanRacers.length > 0 && humanRacers.every((r) => r.finished || r.crashed);
    if (allHumansDone || room.raceTimeMs > 6e5) {
      room.phase = "finished";
      stopRoomLoop(room);
      broadcastRoom(room, {
        type: "race:finished",
        room: buildRoomSnapshot(room),
        standings: computeStandings(room.racers)
      });
      broadcastRoomsList();
      return;
    }
  }
  broadcastRoom(room, {
    type: "state:sync",
    phase: room.phase,
    countdownSec: Math.ceil(Math.max(0, room.countdownRemainingMs) / 1e3),
    raceTimeMs: Math.round(room.raceTimeMs),
    racers: room.racers.map(serializeRacer),
    coins: room.playMode === "cops" ? room.coins : void 0,
    traffic: room.trafficMode === "traffic" ? room.traffic : void 0,
    serverTime: now
  });
}
function removePlayerFromRoom(player) {
  if (!player.roomCode) return;
  const room = rooms.get(player.roomCode);
  player.roomCode = null;
  if (!room) return;
  room.players.delete(player.id);
  if (room.players.size === 0) {
    stopRoomLoop(room);
    rooms.delete(room.code);
    broadcastPresence();
    broadcastRoomsList();
    return;
  }
  if (room.hostId === player.id) {
    const nextHost = room.players.values().next().value;
    if (nextHost) {
      room.hostId = nextHost.id;
      nextHost.ready = true;
    }
  }
  const racer = room.racers.find((r) => r.id === player.id);
  if (racer && room.phase === "racing") {
    racer.isAi = true;
    racer.aiSkill = 0.88;
  }
  broadcastRoom(room, { type: "room:updated", room: buildRoomSnapshot(room) });
  broadcastRoomsList();
}
function handleMessage(player, raw) {
  let msg;
  try {
    msg = JSON.parse(raw);
  } catch {
    send(player.ws, { type: "error", message: "Invalid message format." });
    return;
  }
  switch (msg.type) {
    case "room:create": {
      removePlayerFromRoom(player);
      player.name = sanitizeDriverName(msg.name);
      player.carId = sanitizeCarId(msg.carId);
      player.role = sanitizeRole(msg.role);
      player.ready = true;
      const code = generateRoomCode();
      const room = {
        code,
        hostId: player.id,
        phase: "lobby",
        trackId: sanitizeTrackId(msg.trackId),
        laps: Math.max(1, Math.min(3, Number(msg.laps || 2))),
        playMode: sanitizePlayMode(msg.playMode),
        dragDistance: sanitizeDragDistance(msg.dragDistance),
        country: sanitizeCountryRoad(msg.country),
        trafficMode: sanitizeTrafficMode(msg.trafficMode),
        fillWithAi: true,
        players: /* @__PURE__ */ new Map([[player.id, player]]),
        racers: [],
        coins: [],
        traffic: [],
        countdownRemainingMs: 0,
        raceTimeMs: 0,
        lastTickAt: Date.now(),
        tickTimer: null
      };
      rooms.set(code, room);
      player.roomCode = code;
      broadcastPresence();
      broadcastRoomsList();
      send(player.ws, {
        type: "room:joined",
        room: buildRoomSnapshot(room),
        youId: player.id
      });
      break;
    }
    case "room:join": {
      const code = String(msg.code || "").trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        send(player.ws, { type: "error", message: `Room ${code || "?"} not found.` });
        return;
      }
      if (room.players.size >= MAX_PLAYERS_PER_ROOM && !room.players.has(player.id)) {
        send(player.ws, { type: "error", message: "Room is full (max 6 BMW drivers)." });
        return;
      }
      if (room.phase === "racing" || room.phase === "countdown") {
        send(player.ws, { type: "error", message: "Race already in progress. Try after finish." });
        return;
      }
      if (player.roomCode !== code) {
        removePlayerFromRoom(player);
      }
      player.name = sanitizeDriverName(msg.name);
      player.carId = sanitizeCarId(msg.carId);
      if (msg.role !== void 0) player.role = sanitizeRole(msg.role);
      player.ready = false;
      player.roomCode = code;
      room.players.set(player.id, player);
      send(player.ws, {
        type: "room:joined",
        room: buildRoomSnapshot(room),
        youId: player.id
      });
      broadcastRoom(room, { type: "room:updated", room: buildRoomSnapshot(room) });
      broadcastRoomsList();
      break;
    }
    case "room:leave": {
      removePlayerFromRoom(player);
      break;
    }
    case "room:update_profile": {
      if (msg.name !== void 0) player.name = sanitizeDriverName(msg.name);
      if (msg.carId !== void 0) player.carId = sanitizeCarId(msg.carId);
      if (msg.role !== void 0) player.role = sanitizeRole(msg.role);
      if (player.roomCode) {
        const room = rooms.get(player.roomCode);
        if (room) {
          broadcastRoom(room, { type: "room:updated", room: buildRoomSnapshot(room) });
        }
      }
      break;
    }
    case "room:update_settings": {
      if (!player.roomCode) return;
      const room = rooms.get(player.roomCode);
      if (!room || room.hostId !== player.id || room.phase !== "lobby") return;
      if (msg.trackId !== void 0) room.trackId = sanitizeTrackId(msg.trackId);
      if (msg.laps !== void 0) room.laps = Math.max(1, Math.min(3, Math.round(msg.laps)));
      if (msg.fillWithAi !== void 0) room.fillWithAi = Boolean(msg.fillWithAi);
      if (msg.playMode !== void 0) room.playMode = sanitizePlayMode(msg.playMode);
      if (msg.dragDistance !== void 0) room.dragDistance = sanitizeDragDistance(msg.dragDistance);
      if (msg.country !== void 0) room.country = sanitizeCountryRoad(msg.country);
      if (msg.trafficMode !== void 0) room.trafficMode = sanitizeTrafficMode(msg.trafficMode);
      broadcastRoom(room, { type: "room:updated", room: buildRoomSnapshot(room) });
      broadcastRoomsList();
      break;
    }
    case "room:set_ready": {
      if (!player.roomCode) return;
      const room = rooms.get(player.roomCode);
      if (!room || room.phase !== "lobby") return;
      player.ready = Boolean(msg.ready);
      broadcastRoom(room, { type: "room:updated", room: buildRoomSnapshot(room) });
      break;
    }
    case "room:start": {
      if (!player.roomCode) return;
      const room = rooms.get(player.roomCode);
      if (!room || room.hostId !== player.id) return;
      if (room.phase !== "lobby" && room.phase !== "finished") return;
      for (const p of room.players.values()) {
        p.carId = getBmwCar(p.carId).id;
      }
      startRoomRace(room);
      break;
    }
    case "room:rematch": {
      if (!player.roomCode) return;
      const room = rooms.get(player.roomCode);
      if (!room || room.hostId !== player.id) return;
      stopRoomLoop(room);
      room.phase = "lobby";
      room.racers = [];
      room.coins = [];
      room.traffic = [];
      room.raceTimeMs = 0;
      room.countdownRemainingMs = 0;
      for (const p of room.players.values()) {
        p.ready = p.id === room.hostId;
        p.input = createEmptyInput();
      }
      broadcastRoom(room, { type: "room:updated", room: buildRoomSnapshot(room) });
      broadcastRoomsList();
      break;
    }
    case "input:send": {
      if (!player.roomCode) return;
      player.input = sanitizeInput(msg.input);
      player.lastInputSeq = Number(msg.seq) || 0;
      break;
    }
  }
}
async function boot() {
  const app = express();
  app.use(express.json());
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, rooms: rooms.size, players: clients.size });
  });
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: "/ws" });
  wss.on("connection", (ws) => {
    const clientId = crypto.randomUUID().slice(0, 8);
    const player = {
      id: clientId,
      ws,
      name: "BMW DRIVER",
      carId: "e30-m3",
      role: "racer",
      ready: false,
      input: createEmptyInput(),
      lastInputSeq: 0,
      roomCode: null
    };
    clients.set(clientId, player);
    send(ws, { type: "welcome", clientId });
    send(ws, { type: "rooms:list", rooms: buildPublicRoomsList() });
    broadcastPresence();
    ws.on("message", (data) => {
      handleMessage(player, data.toString());
    });
    ws.on("close", () => {
      removePlayerFromRoom(player);
      clients.delete(clientId);
      broadcastPresence();
    });
    ws.on("error", () => {
      removePlayerFromRoom(player);
      clients.delete(clientId);
      broadcastPresence();
    });
  });
  if (isProduction) {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  }
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Bayern GP '92 server listening on http://localhost:${PORT}`);
  });
}
boot().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
