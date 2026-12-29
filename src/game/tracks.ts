import {
  COUNTRY_ROADS,
  CountryRoadId,
  PlayMode,
  PropType,
  RoadProp,
  TrackDefinition,
  TrackId,
  TrackPalette,
  TrackSegment,
  TrafficMode,
} from './types';

export const SEGMENT_LENGTH = 4.0; // world units per road segment
export const ROAD_WIDTH = 2000; // projected road half-width scale unit
export const DRAG_MIN_DISTANCE = 400;
export const DRAG_MAX_DISTANCE = 1500;
export const DRAG_FINISH_DISTANCE = 400; // default quarter-mile sprint distance

export function sanitizeDragDistance(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return DRAG_FINISH_DISTANCE;
  const clamped = Math.max(DRAG_MIN_DISTANCE, Math.min(DRAG_MAX_DISTANCE, num));
  return Math.round(clamped / 50) * 50;
}

export function sanitizeCountryRoad(raw: unknown): CountryRoadId {
  if (raw === 'india' || raw === 'japan' || raw === 'usa' || raw === 'china') {
    return raw;
  }
  return 'india';
}

export function sanitizeTrafficMode(raw: unknown): TrafficMode {
  return raw === 'traffic' ? 'traffic' : 'race';
}

export function getCountryMeta(country: CountryRoadId) {
  return COUNTRY_ROADS.find((c) => c.id === country) ?? COUNTRY_ROADS[0];
}

interface SectionSpec {
  enter: number;
  hold: number;
  leave: number;
  curve: number;
  hill: number; // height delta over the section
}

function easeIn(a: number, b: number, t: number): number {
  return a + (b - a) * (t * t);
}

function easeInOut(a: number, b: number, t: number): number {
  return a + (b - a) * ((-Math.cos(t * Math.PI) / 2) + 0.5);
}

function buildSegmentsFromSections(
  sections: SectionSpec[],
  trackId: TrackId
): TrackSegment[] {
  const segments: TrackSegment[] = [];
  let currentY = 0;

  const pushSegment = (curve: number, nextY: number) => {
    const idx = segments.length;
    const z = idx * SEGMENT_LENGTH;
    const isStartFinish = idx < 3;
    const colorScheme: 'light' | 'dark' = Math.floor(idx / 3) % 2 === 0 ? 'light' : 'dark';
    const props = decorateSegment(idx, curve, trackId);

    segments.push({
      index: idx,
      p1: { z, y: currentY },
      p2: { z: z + SEGMENT_LENGTH, y: nextY },
      curve,
      isStartFinish,
      props,
      colorScheme,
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

  // Smoothly return y to 0 over the final 40 segments so the loop closes seamlessly
  const closeCount = Math.min(48, Math.floor(segments.length * 0.08));
  const lastY = segments[segments.length - 1].p2.y;
  for (let i = 0; i < closeCount; i++) {
    const idx = segments.length - closeCount + i;
    const t = i / Math.max(1, closeCount);
    const blend = 1 - easeInOut(0, 1, t);
    const nextT = (i + 1) / Math.max(1, closeCount);
    const nextBlend = 1 - easeInOut(0, 1, nextT);
    const seg = segments[idx];
    const baseRatio = (seg.p1.y - lastY);
    seg.p1.y = lastY * blend + baseRatio * (1 - t);
    seg.p2.y = lastY * nextBlend + (seg.p2.y - lastY) * (1 - nextT);
  }
  if (segments.length > 0) {
    segments[segments.length - 1].p2.y = 0;
  }

  return segments;
}

function decorateSegment(idx: number, curve: number, trackId: TrackId): RoadProp[] {
  const props: RoadProp[] = [];

  if (idx === 0 || idx === 1) {
    return props;
  }

  // Start/finish grandstands
  if (idx < 28 && idx % 6 === 2) {
    props.push({ type: 'grandstand', offset: -2.4 });
    if (trackId !== 'autobahn') {
      props.push({ type: 'grandstand', offset: 2.4 });
    }
  }

  // Sharp corner apex arrow signs
  if (Math.abs(curve) > 3.2 && idx % 5 === 0) {
    const signType: PropType = curve > 0 ? 'sign-arrow-r' : 'sign-arrow-l';
    props.push({ type: signType, offset: curve > 0 ? -1.42 : 1.42 });
  }

  // Distance marker boards occasionally on straights
  if (Math.abs(curve) < 0.8 && idx % 90 === 45) {
    props.push({ type: 'marker-100', offset: 1.55 });
  } else if (Math.abs(curve) < 0.8 && idx % 90 === 57) {
    props.push({ type: 'marker-50', offset: 1.55 });
  }

  if (trackId === 'autobahn') {
    if (idx % 10 === 0) {
      props.push({ type: 'lamp', offset: -1.4 });
      props.push({ type: 'lamp', offset: 1.4 });
    }
    if (idx % 85 === 15) {
      props.push({ type: 'gantry-highway', offset: 0 });
    }
    if (idx % 34 === 9) {
      const bType: PropType =
        (idx / 34) % 3 === 0
          ? 'billboard-bavaria'
          : (idx / 34) % 3 === 1
          ? 'billboard-turbo'
          : 'billboard-mpower';
      props.push({ type: bType, offset: idx % 68 === 9 ? 2.15 : -2.15 });
    }
    return props;
  }

  if (trackId === 'nurburg') {
    if (idx % 8 === 0) {
      props.push({ type: 'tire-stack', offset: -1.5 });
      props.push({ type: 'tire-stack', offset: 1.5 });
    }
    if (idx % 11 === 3) {
      props.push({ type: 'pine', offset: -2.4 - (idx % 3) * 0.5 });
      props.push({ type: 'pine', offset: 2.3 + ((idx + 1) % 3) * 0.45 });
    }
    if (idx % 48 === 20) {
      const bType: PropType = idx % 96 === 20 ? 'billboard-mpower' : 'billboard-bavaria';
      props.push({ type: bType, offset: -2.1 });
    }
    return props;
  }

  // Black Forest Alpine Dusk
  if (idx % 4 === 0) {
    const jitter = ((idx * 17) % 10) / 10;
    props.push({ type: 'pine', offset: -1.75 - jitter * 1.4 });
    props.push({ type: 'pine', offset: 1.75 + ((idx * 13) % 10) / 10 * 1.4 });
  }
  if (idx % 42 === 12) {
    const bType: PropType =
      idx % 126 === 12
        ? 'billboard-bavaria'
        : idx % 84 === 12
        ? 'billboard-mpower'
        : 'billboard-turbo';
    props.push({ type: bType, offset: idx % 84 === 12 ? 2.0 : -2.0 });
  }
  return props;
}

function buildMinimapPoints(segments: TrackSegment[]): Array<{ x: number; y: number }> {
  const step = Math.max(1, Math.floor(segments.length / 80));
  const raw: Array<{ x: number; y: number }> = [];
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
    x: Number((((p.x - minX) / span) * size + offsetX).toFixed(1)),
    y: Number((((p.y - minY) / span) * size + offsetY).toFixed(1)),
  }));
}

function createBlackForest(): TrackDefinition {
  const sections: SectionSpec[] = [
    { enter: 0, hold: 36, leave: 0, curve: 0, hill: 0 },
    { enter: 16, hold: 32, leave: 16, curve: 2.8, hill: 14 },
    { enter: 10, hold: 20, leave: 10, curve: 0, hill: -10 },
    { enter: 18, hold: 36, leave: 18, curve: -3.6, hill: 18 },
    { enter: 12, hold: 26, leave: 12, curve: 1.8, hill: -14 },
    { enter: 16, hold: 40, leave: 16, curve: 4.2, hill: 8 },
    { enter: 14, hold: 28, leave: 14, curve: -2.4, hill: -16 },
    { enter: 10, hold: 24, leave: 10, curve: 0, hill: 22 },
    { enter: 16, hold: 32, leave: 16, curve: -4.0, hill: -20 },
    { enter: 14, hold: 26, leave: 14, curve: 2.5, hill: 8 },
    { enter: 0, hold: 38, leave: 0, curve: 0, hill: -10 },
  ];
  const segments = buildSegmentsFromSections(sections, 'black-forest');
  return {
    id: 'black-forest',
    name: 'Black Forest',
    subtitle: 'Alpine Dusk Highway',
    difficulty: 'Classic',
    defaultLaps: 2,
    segmentLength: SEGMENT_LENGTH,
    roadWidth: ROAD_WIDTH,
    totalLength: segments.length * SEGMENT_LENGTH,
    palette: {
      skyTop: '#1d2d50',
      skyMid: '#7d3a55',
      skyBottom: '#f29f4b',
      sunColor: '#ffd97d',
      sunGlow: '#f27835',
      mountainFar: '#3d3350',
      mountainNear: '#212b38',
      fog: '#9a5850',
      roadLight: '#49505c',
      roadDark: '#414752',
      grassLight: '#285735',
      grassDark: '#20472b',
      rumbleLight: '#e9e6df',
      rumbleDark: '#d9252a',
      laneLight: '#f4f1ea',
      laneDark: '#414752',
      ambientGlow: false,
    },
    segments,
    minimapPoints: buildMinimapPoints(segments),
  };
}

function createAutobahn(): TrackDefinition {
  const sections: SectionSpec[] = [
    { enter: 0, hold: 56, leave: 0, curve: 0, hill: 0 },
    { enter: 18, hold: 34, leave: 18, curve: 1.9, hill: 18 },
    { enter: 0, hold: 48, leave: 0, curve: 0, hill: -18 },
    { enter: 18, hold: 40, leave: 18, curve: -2.6, hill: 12 },
    { enter: 12, hold: 26, leave: 12, curve: 1.4, hill: -8 },
    { enter: 0, hold: 62, leave: 0, curve: 0, hill: 16 },
    { enter: 20, hold: 38, leave: 20, curve: 3.1, hill: -20 },
    { enter: 16, hold: 34, leave: 16, curve: -2.1, hill: 6 },
    { enter: 0, hold: 50, leave: 0, curve: 0, hill: -6 },
  ];
  const segments = buildSegmentsFromSections(sections, 'autobahn');
  return {
    id: 'autobahn',
    name: 'Autobahn A8',
    subtitle: 'Midnight Express',
    difficulty: 'Fast',
    defaultLaps: 2,
    segmentLength: SEGMENT_LENGTH,
    roadWidth: ROAD_WIDTH,
    totalLength: segments.length * SEGMENT_LENGTH,
    palette: {
      skyTop: '#080e1c',
      skyMid: '#122242',
      skyBottom: '#2b4066',
      sunColor: '#e8edf7',
      sunGlow: '#6c8ab8',
      mountainFar: '#10182b',
      mountainNear: '#0b101d',
      fog: '#1b2944',
      roadLight: '#333b4a',
      roadDark: '#2b3240',
      grassLight: '#172330',
      grassDark: '#121b26',
      rumbleLight: '#e8edf7',
      rumbleDark: '#0093d0',
      laneLight: '#f5be41',
      laneDark: '#2b3240',
      ambientGlow: true,
    },
    segments,
    minimapPoints: buildMinimapPoints(segments),
  };
}

function createNurburg(): TrackDefinition {
  const sections: SectionSpec[] = [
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
    { enter: 0, hold: 34, leave: 0, curve: 0, hill: -6 },
  ];
  const segments = buildSegmentsFromSections(sections, 'nurburg');
  return {
    id: 'nurburg',
    name: 'Eifel Circuit',
    subtitle: 'Green Hell Sprint',
    difficulty: 'Technical',
    defaultLaps: 2,
    segmentLength: SEGMENT_LENGTH,
    roadWidth: ROAD_WIDTH,
    totalLength: segments.length * SEGMENT_LENGTH,
    palette: {
      skyTop: '#3e536b',
      skyMid: '#6f879e',
      skyBottom: '#b9cad6',
      sunColor: '#f6f8fa',
      sunGlow: '#d7e2ea',
      mountainFar: '#4c5f6e',
      mountainNear: '#2f4538',
      fog: '#8fa2b0',
      roadLight: '#4e545c',
      roadDark: '#444952',
      grassLight: '#2f6338',
      grassDark: '#26522e',
      rumbleLight: '#f4f1ea',
      rumbleDark: '#d9252a',
      laneLight: '#f4f1ea',
      laneDark: '#444952',
      ambientGlow: false,
    },
    segments,
    minimapPoints: buildMinimapPoints(segments),
  };
}

export const TRACKS: TrackDefinition[] = [
  createBlackForest(),
  createAutobahn(),
  createNurburg(),
];

export const TRACK_MAP: Record<TrackId, TrackDefinition> = TRACKS.reduce(
  (acc, track) => {
    acc[track.id] = track;
    return acc;
  },
  {} as Record<TrackId, TrackDefinition>
);

function createDragStrip(distanceM = DRAG_FINISH_DISTANCE): TrackDefinition {
  const cleanDist = sanitizeDragDistance(distanceM);
  const startZ = 14;
  const finishIdx = Math.round((startZ + cleanDist) / SEGMENT_LENGTH);
  const halfIdx = Math.round((startZ + cleanDist * 0.5) / SEGMENT_LENGTH);
  // Generous deceleration run-out after the finish line so the track never visibly loops
  const totalSegs = Math.max(260, finishIdx + 120);
  const segments: TrackSegment[] = [];

  for (let idx = 0; idx < totalSegs; idx++) {
    const z = idx * SEGMENT_LENGTH;
    const isStartFinish = idx < 3 || (idx >= finishIdx - 1 && idx <= finishIdx + 1);
    const colorScheme: 'light' | 'dark' = Math.floor(idx / 3) % 2 === 0 ? 'light' : 'dark';
    const props: RoadProp[] = [];

    if (idx >= 2) {
      // Packed festival grandstands flanking the sprint all the way past the finish line
      if (idx % 10 === 4 && idx < finishIdx + 24) {
        props.push({ type: 'grandstand', offset: -2.4 });
        props.push({ type: 'grandstand', offset: 2.4 });
      }
      // Overhead highway gantries at halfway and exact finish line
      if (idx === halfIdx || idx === finishIdx) {
        props.push({ type: 'gantry-highway', offset: 0 });
      }
      // Floodlights lining both sides for dramatic twilight visibility
      if (idx % 8 === 0) {
        props.push({ type: 'lamp', offset: -1.35 });
        props.push({ type: 'lamp', offset: 1.35 });
      }
      // Distance marker boards approaching the finish line (100m & 50m remaining)
      if (idx === finishIdx - 25) {
        props.push({ type: 'marker-100', offset: -1.5 });
        props.push({ type: 'marker-100', offset: 1.5 });
      } else if (idx === finishIdx - 12) {
        props.push({ type: 'marker-50', offset: -1.5 });
        props.push({ type: 'marker-50', offset: 1.5 });
      }
      // Sponsor billboards along the strip and run-out
      if (idx % 22 === 12) {
        const bType: PropType =
          idx % 66 === 12
            ? 'billboard-mpower'
            : idx % 44 === 12
            ? 'billboard-turbo'
            : 'billboard-bavaria';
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
      colorScheme,
    });
  }

  return {
    id: 'autobahn',
    name: 'Munich Drag Strip',
    subtitle: `${cleanDist}m Straight Sprint`,
    difficulty: 'Drag',
    defaultLaps: 1,
    segmentLength: SEGMENT_LENGTH,
    roadWidth: ROAD_WIDTH,
    totalLength: segments.length * SEGMENT_LENGTH,
    dragDistanceM: cleanDist,
    palette: {
      skyTop: '#161b33',
      skyMid: '#592e4b',
      skyBottom: '#f29248',
      sunColor: '#ffe082',
      sunGlow: '#f97316',
      mountainFar: '#2e2540',
      mountainNear: '#1b202e',
      fog: '#78484c',
      roadLight: '#3d434e',
      roadDark: '#363b45',
      grassLight: '#244d31',
      grassDark: '#1c3e27',
      rumbleLight: '#f4f1ea',
      rumbleDark: '#f97316',
      laneLight: '#f4f1ea',
      laneDark: '#363b45',
      ambientGlow: true,
    },
    segments,
    minimapPoints: [
      { x: 50, y: 88 },
      { x: 50, y: 12 },
    ],
  };
}

const DRAG_STRIP_CACHE = new Map<number, TrackDefinition>();

export function getDragStripTrack(distanceM = DRAG_FINISH_DISTANCE): TrackDefinition {
  const clean = sanitizeDragDistance(distanceM);
  let cached = DRAG_STRIP_CACHE.get(clean);
  if (!cached) {
    cached = createDragStrip(clean);
    DRAG_STRIP_CACHE.set(clean, cached);
  }
  return cached;
}

export const COUNTRY_ROAD_THEMES: Record<
  CountryRoadId,
  {
    name: string;
    palette: TrackPalette;
    natureProp: PropType;
    extraProp?: PropType;
    fogDensity: number;
  }
> = {
  india: {
    name: 'India',
    // Golden-hour NH-48 highway: warm saffron/terracotta horizon, dusty golden grass, vibrant tricolor curbs
    palette: {
      skyTop: '#244f88',
      skyMid: '#d98a4e',
      skyBottom: '#ffd285',
      sunColor: '#fff1b8',
      sunGlow: '#ff9933',
      mountainFar: '#8e5e4f',
      mountainNear: '#5e4c36',
      fog: '#d9a473',
      roadLight: '#524e4c',
      roadDark: '#474341',
      grassLight: '#9d7b40',
      grassDark: '#7b5f2e',
      rumbleLight: '#f8fafc',
      rumbleDark: '#ff9933',
      laneLight: '#f8fafc',
      laneDark: '#474341',
      ambientGlow: false,
    },
    natureProp: 'palm',
    fogDensity: 0.0038,
  },
  japan: {
    name: 'Japan',
    // Iconic Tokyo Shuto Expressway neon cherry-blossom twilight with crisp wet asphalt sheen
    palette: {
      skyTop: '#11162f',
      skyMid: '#4c2254',
      skyBottom: '#f287b7',
      sunColor: '#ffe8f3',
      sunGlow: '#fb7185',
      mountainFar: '#272047',
      mountainNear: '#191833',
      fog: '#5e3866',
      roadLight: '#33384a',
      roadDark: '#2a2e3e',
      grassLight: '#283d39',
      grassDark: '#1c2b29',
      rumbleLight: '#f8fafc',
      rumbleDark: '#e11d48',
      laneLight: '#e2e8f0',
      laneDark: '#2a2e3e',
      ambientGlow: true,
    },
    natureProp: 'tree-sakura',
    extraProp: 'lamp',
    fogDensity: 0.004,
  },
  usa: {
    name: 'USA',
    // Bright Route 66 Red-Rock Canyon highway with crisp blue sky and bold yellow center markings
    palette: {
      skyTop: '#1b5da3',
      skyMid: '#5a99cf',
      skyBottom: '#f0d7b4',
      sunColor: '#fff9e0',
      sunGlow: '#fbbf24',
      mountainFar: '#9c5238',
      mountainNear: '#7a3e2a',
      fog: '#c9a684',
      roadLight: '#4b5059',
      roadDark: '#41464f',
      grassLight: '#c4814b',
      grassDark: '#a06438',
      rumbleLight: '#f4f1ea',
      rumbleDark: '#dc2626',
      laneLight: '#facc15',
      laneDark: '#41464f',
      ambientGlow: false,
    },
    natureProp: 'cactus',
    fogDensity: 0.0032,
  },
  china: {
    name: 'China',
    // Imperial crimson & gold dusk ring highway with glowing lantern arches & jade hills
    palette: {
      skyTop: '#240b12',
      skyMid: '#7d1e24',
      skyBottom: '#f59e0b',
      sunColor: '#ffe9a8',
      sunGlow: '#f97316',
      mountainFar: '#401d22',
      mountainNear: '#261a1c',
      fog: '#6e2c26',
      roadLight: '#3c3638',
      roadDark: '#332e30',
      grassLight: '#2c4a35',
      grassDark: '#1f3626',
      rumbleLight: '#facc15',
      rumbleDark: '#dc2626',
      laneLight: '#fde68a',
      laneDark: '#332e30',
      ambientGlow: true,
    },
    natureProp: 'pine',
    extraProp: 'lantern-arch',
    fogDensity: 0.004,
  },
};

const COUNTRY_TRACK_CACHE = new Map<string, TrackDefinition>();

export function applyCountryTheme(
  baseTrack: TrackDefinition,
  country: CountryRoadId
): TrackDefinition {
  const cleanCountry = sanitizeCountryRoad(country);
  const key = `${baseTrack.id}:${baseTrack.difficulty}:${baseTrack.dragDistanceM ?? 0}:${cleanCountry}`;
  const cached = COUNTRY_TRACK_CACHE.get(key);
  if (cached) return cached;

  const theme = COUNTRY_ROAD_THEMES[cleanCountry];
  const meta = getCountryMeta(cleanCountry);

  const segments: TrackSegment[] = baseTrack.segments.map((seg) => {
    const newProps: RoadProp[] = [];
    for (const prop of seg.props) {
      if (prop.type === 'pine') {
        newProps.push({ type: theme.natureProp, offset: prop.offset });
      } else {
        newProps.push(prop);
      }
    }

    // Add iconic country flavor props along roads without cluttering start/finish
    if (seg.index >= 4) {
      if (cleanCountry === 'india' && seg.index % 9 === 3) {
        if (!newProps.some((p) => p.type === 'palm')) {
          newProps.push({ type: 'palm', offset: -2.05 });
          newProps.push({ type: 'palm', offset: 2.05 });
        }
      } else if (cleanCountry === 'japan' && seg.index % 8 === 3) {
        if (!newProps.some((p) => p.type === 'tree-sakura')) {
          newProps.push({ type: 'tree-sakura', offset: -2.08 });
          newProps.push({ type: 'tree-sakura', offset: 2.08 });
        }
      } else if (cleanCountry === 'usa' && seg.index % 10 === 4) {
        if (!newProps.some((p) => p.type === 'cactus')) {
          newProps.push({ type: 'cactus', offset: seg.index % 20 === 4 ? -2.0 : 2.0 });
          if (seg.index % 20 === 14) {
            newProps.push({ type: 'cactus', offset: -2.2 });
          }
        }
      } else if (cleanCountry === 'china' && seg.index % 32 === 14) {
        if (!newProps.some((p) => p.type === 'lantern-arch')) {
          newProps.push({ type: 'lantern-arch', offset: 0 });
        }
      }
    }

    return {
      ...seg,
      props: newProps,
    };
  });

  const themed: TrackDefinition = {
    ...baseTrack,
    country: cleanCountry,
    subtitle:
      baseTrack.difficulty === 'Drag'
        ? `${meta.label} · ${baseTrack.dragDistanceM ?? DRAG_FINISH_DISTANCE}m Straight Sprint`
        : `${meta.roadName} · ${baseTrack.subtitle}`,
    palette: theme.palette,
    segments,
  };

  COUNTRY_TRACK_CACHE.set(key, themed);
  return themed;
}

export function getTrack(id: TrackId): TrackDefinition {
  return TRACK_MAP[id] || TRACKS[0];
}

export function getTrackForMode(
  id: TrackId,
  playMode: PlayMode,
  dragDistanceM = DRAG_FINISH_DISTANCE,
  country?: CountryRoadId
): TrackDefinition {
  const base = playMode === 'drag' ? getDragStripTrack(dragDistanceM) : getTrack(id);
  return country ? applyCountryTheme(base, country) : base;
}

export function findSegmentAtZ(track: TrackDefinition, z: number): TrackSegment {
  const len = track.totalLength;
  const wrapped = ((z % len) + len) % len;
  const idx = Math.floor(wrapped / track.segmentLength) % track.segments.length;
  return track.segments[idx];
}
