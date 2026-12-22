import type {
  CloudShadow,
  Collectible,
  CollectionTotals,
  Critter,
  GrassTuft,
  SurfaceType,
  WorldProp,
} from './types';

export const WORLD_W = 840;
export const WORLD_H = 600;

// Winding brook center X as a smooth curve from top edge to bottom edge
export function getStreamCenterX(y: number): number {
  return 416 + Math.sin(y * 0.011 + 0.5) * 58 + Math.cos(y * 0.0055) * 28;
}

export const BRIDGE_RECT = {
  x: Math.round(getStreamCenterX(298) - 42),
  y: 274,
  w: 84,
  h: 48,
};

export function getStreamHalfWidth(y: number): number {
  // Wider pond basin in the lower-middle section
  const pondDist = Math.abs(y - 425);
  const pondBoost = pondDist < 85 ? Math.cos((pondDist / 85) * (Math.PI / 2)) * 42 : 0;
  return 24 + Math.sin(y * 0.02 + 1.2) * 4 + pondBoost;
}

// Stepping stone centers across the northern bend
export const STEPPING_STONES = [
  { x: getStreamCenterX(158) - 18, y: 158, r: 9 },
  { x: getStreamCenterX(161) - 1, y: 161, r: 8 },
  { x: getStreamCenterX(157) + 17, y: 157, r: 9 },
];

export const LILY_PADS = [
  { x: getStreamCenterX(410) - 24, y: 405, r: 6, flower: true },
  { x: getStreamCenterX(430) + 22, y: 428, r: 7, flower: false },
  { x: getStreamCenterX(450) - 10, y: 452, r: 5, flower: false },
  { x: getStreamCenterX(392) + 18, y: 392, r: 5, flower: true },
  { x: getStreamCenterX(225) - 6, y: 225, r: 5, flower: false },
  { x: getStreamCenterX(525) + 8, y: 525, r: 6, flower: true },
];

// Simple deterministic PRNG for rich consistent meadow placement
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function isOnBridge(x: number, y: number): boolean {
  return (
    x >= BRIDGE_RECT.x &&
    x <= BRIDGE_RECT.x + BRIDGE_RECT.w &&
    y >= BRIDGE_RECT.y &&
    y <= BRIDGE_RECT.y + BRIDGE_RECT.h
  );
}

export function isOnSteppingStone(x: number, y: number): boolean {
  for (const st of STEPPING_STONES) {
    const dx = x - st.x;
    const dy = y - st.y;
    if (dx * dx + dy * dy <= (st.r + 3) * (st.r + 3)) return true;
  }
  return false;
}

export function isInWater(x: number, y: number): boolean {
  if (isOnBridge(x, y) || isOnSteppingStone(x, y)) return false;
  const cx = getStreamCenterX(y);
  const hw = getStreamHalfWidth(y);
  return Math.abs(x - cx) < hw;
}

export function isNearWaterEdge(x: number, y: number, pad = 9): boolean {
  const cx = getStreamCenterX(y);
  const hw = getStreamHalfWidth(y);
  const d = Math.abs(x - cx);
  return d >= hw - 2 && d <= hw + pad;
}

// Soft winding dirt path distance helper
function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export const PATH_SEGMENTS: Array<[number, number, number, number]> = [
  // West meadow -> bridge
  [140, 290, 215, 315],
  [215, 315, 300, 300],
  [300, 300, BRIDGE_RECT.x + 2, 298],
  // Bridge -> east clearing
  [BRIDGE_RECT.x + BRIDGE_RECT.w - 2, 298, 540, 282],
  [540, 282, 640, 250],
  [640, 250, 725, 295],
  // Branch down to pond overlook
  [540, 282, 555, 395],
  [555, 395, 515, 455],
  // Branch north to bell arch & weathervane
  [215, 315, 200, 195],
  [200, 195, 275, 130],
  // Branch north on east to stone lanterns & lookout
  [640, 250, 625, 145],
  // Campfire clearing connector
  [215, 315, 215, 415],
];

export function isOnDirtPath(x: number, y: number): boolean {
  for (const [x1, y1, x2, y2] of PATH_SEGMENTS) {
    if (distToSegment(x, y, x1, y1, x2, y2) < 13) return true;
  }
  // Campfire clearing
  if (Math.hypot(x - 215, y - 425) < 34) return true;
  // Bell arch plaza
  if (Math.hypot(x - 275, y - 125) < 26) return true;
  // Weathervane hilltop circle
  if (Math.hypot(x - 625, y - 140) < 28) return true;
  return false;
}

export function getSurfaceAt(x: number, y: number): SurfaceType {
  if (isOnBridge(x, y)) return 'wood';
  if (isOnSteppingStone(x, y)) return 'stone';
  if (isInWater(x, y)) return 'water';
  if (isOnDirtPath(x, y)) return 'dirt';
  return 'grass';
}

export interface GeneratedWorld {
  props: WorldProp[];
  collectibles: Collectible[];
  grass: GrassTuft[];
  critters: Critter[];
  clouds: CloudShadow[];
  totals: CollectionTotals;
  spawn: { x: number; y: number };
}

export function generateWorld(): GeneratedWorld {
  const rng = makeRng(20261222);
  const props: WorldProp[] = [];
  const collectibles: Collectible[] = [];
  const grass: GrassTuft[] = [];
  const critters: Critter[] = [];

  const pushProp = (p: WorldProp) => props.push(p);

  // ---- Landmarks & Interactive Props ----
  // Cozy campfire clearing (southwest)
  pushProp({
    id: 'campfire-main',
    kind: 'campfire',
    x: 215,
    y: 425,
    radius: 10,
    interactRadius: 34,
    active: false,
    cooldown: 0,
    shakeTimer: 0,
    variant: 0,
    label: 'Light campfire',
  });

  // Wooden bench beside campfire
  pushProp({
    id: 'bench-camp',
    kind: 'bench',
    x: 175,
    y: 428,
    radius: 9,
    interactRadius: 26,
    active: false,
    cooldown: 0,
    shakeTimer: 0,
    variant: 0,
    label: 'Take a breath',
  });

  // Bench overlooking the pond
  pushProp({
    id: 'bench-pond',
    kind: 'bench',
    x: 565,
    y: 400,
    radius: 9,
    interactRadius: 26,
    active: false,
    cooldown: 0,
    shakeTimer: 0,
    variant: 1,
    label: 'Watch the ripples',
  });

  // Bell arch on northwest terrace
  pushProp({
    id: 'bell-arch',
    kind: 'bell',
    x: 275,
    y: 120,
    radius: 12,
    interactRadius: 36,
    active: false,
    cooldown: 0,
    shakeTimer: 0,
    variant: 0,
    label: 'Ring bell',
  });

  // Copper weathervane on northeast hill (shifts wind direction!)
  pushProp({
    id: 'weathervane-hill',
    kind: 'weathervane',
    x: 625,
    y: 136,
    radius: 7,
    interactRadius: 34,
    active: false,
    cooldown: 0,
    shakeTimer: 0,
    variant: 0,
    label: 'Shift wind',
  });

  // 4 mossy stone lanterns across the 4 quadrants
  const lanternPositions: Array<{ id: string; x: number; y: number; label: string }> = [
    { id: 'lantern-west', x: 145, y: 272, label: 'Light lantern' },
    { id: 'lantern-north', x: 325, y: 142, label: 'Light lantern' },
    { id: 'lantern-east', x: 705, y: 278, label: 'Light lantern' },
    { id: 'lantern-south', x: 525, y: 472, label: 'Light lantern' },
  ];
  lanternPositions.forEach((l, i) =>
    pushProp({
      id: l.id,
      kind: 'lantern',
      x: l.x,
      y: l.y,
      radius: 7,
      interactRadius: 30,
      active: false,
      cooldown: 0,
      shakeTimer: 0,
      variant: i % 2,
      label: l.label,
    }),
  );

  // Old wishing well in east meadow
  pushProp({
    id: 'well-east',
    kind: 'well',
    x: 660,
    y: 356,
    radius: 13,
    interactRadius: 34,
    active: false,
    cooldown: 0,
    shakeTimer: 0,
    variant: 0,
    label: 'Toss a wish',
  });

  // Signposts with tiny cozy notes
  pushProp({
    id: 'sign-bridge',
    kind: 'signpost',
    x: BRIDGE_RECT.x - 20,
    y: 274,
    radius: 5,
    interactRadius: 28,
    active: false,
    cooldown: 0,
    shakeTimer: 0,
    variant: 0,
    label: 'Read sign',
    note: 'Bridge Crossing — Bell north, pond south.',
  });
  pushProp({
    id: 'sign-east',
    kind: 'signpost',
    x: 528,
    y: 256,
    radius: 5,
    interactRadius: 28,
    active: false,
    cooldown: 0,
    shakeTimer: 0,
    variant: 1,
    label: 'Read sign',
    note: 'Spin the weathervane to steer the breeze.',
  });

  // Stone-skipping spots by the pond
  pushProp({
    id: 'skip-west',
    kind: 'skipspot',
    x: getStreamCenterX(422) - getStreamHalfWidth(422) - 8,
    y: 422,
    radius: 0,
    interactRadius: 26,
    active: false,
    cooldown: 0,
    shakeTimer: 0,
    variant: 0,
    label: 'Skip stone',
  });
  pushProp({
    id: 'skip-east',
    kind: 'skipspot',
    x: getStreamCenterX(442) + getStreamHalfWidth(442) + 8,
    y: 442,
    radius: 0,
    interactRadius: 26,
    active: false,
    cooldown: 0,
    shakeTimer: 0,
    variant: 1,
    label: 'Skip stone',
  });

  // Hidden wooden crates that pop open collectibles
  const cratePositions = [
    { id: 'crate-nw', x: 108, y: 150 },
    { id: 'crate-se', x: 738, y: 465 },
  ];
  cratePositions.forEach((c, i) =>
    pushProp({
      id: c.id,
      kind: 'crate',
      x: c.x,
      y: c.y,
      radius: 9,
      interactRadius: 28,
      active: false,
      cooldown: 0,
      shakeTimer: 0,
      variant: i,
      label: 'Open crate',
    }),
  );

  // Bouncy red-spotted mushrooms
  const mushrooms = [
    { x: 122, y: 365 },
    { x: 318, y: 492 },
    { x: 590, y: 205 },
    { x: 742, y: 162 },
    { x: 642, y: 500 },
  ];
  mushrooms.forEach((m, i) =>
    pushProp({
      id: `mushroom-${i}`,
      kind: 'mushroom',
      x: m.x,
      y: m.y,
      radius: 5,
      interactRadius: 24,
      active: false,
      cooldown: 0,
      shakeTimer: 0,
      variant: i % 2,
      label: 'Bounce',
    }),
  );

  // Decorative wooden fence segments framing the crossroads
  const fences = [
    { x: BRIDGE_RECT.x - 46, y: 326, v: 0 },
    { x: BRIDGE_RECT.x - 24, y: 326, v: 0 },
    { x: BRIDGE_RECT.x + BRIDGE_RECT.w + 22, y: 324, v: 0 },
    { x: BRIDGE_RECT.x + BRIDGE_RECT.w + 44, y: 324, v: 0 },
    { x: 245, y: 152, v: 1 },
    { x: 305, y: 152, v: 1 },
  ];
  fences.forEach((f, i) =>
    pushProp({
      id: `fence-${i}`,
      kind: 'fence',
      x: f.x,
      y: f.y,
      radius: 7,
      interactRadius: 0,
      active: false,
      cooldown: 0,
      shakeTimer: 0,
      variant: f.v,
    }),
  );

  // Hollow stumps
  const stumps = [
    { x: 168, y: 124 },
    { x: 540, y: 112 },
    { x: 245, y: 515 },
    { x: 760, y: 375 },
  ];
  stumps.forEach((s, i) =>
    pushProp({
      id: `stump-${i}`,
      kind: 'stump',
      x: s.x,
      y: s.y,
      radius: 8,
      interactRadius: 0,
      active: false,
      cooldown: 0,
      shakeTimer: 0,
      variant: i % 2,
    }),
  );

  // Berry bushes (shake them to drop dewberries!)
  const bushPositions = [
    { x: 150, y: 215, hasBerry: true },
    { x: 292, y: 235, hasBerry: true },
    { x: 120, y: 455, hasBerry: true },
    { x: 515, y: 185, hasBerry: true },
    { x: 720, y: 222, hasBerry: true },
    { x: 695, y: 425, hasBerry: true },
    { x: 580, y: 525, hasBerry: false },
    { x: 240, y: 210, hasBerry: false },
    { x: 465, y: 215, hasBerry: false },
    { x: 685, y: 128, hasBerry: false },
    { x: 195, y: 518, hasBerry: false },
  ];
  bushPositions.forEach((b, i) =>
    pushProp({
      id: `bush-${i}`,
      kind: 'bush',
      x: b.x,
      y: b.y,
      radius: 10,
      interactRadius: 28,
      active: false,
      cooldown: 0,
      shakeTimer: 0,
      variant: i % 3,
      hasBerry: b.hasBerry,
      label: b.hasBerry ? 'Shake bush' : 'Rustle bush',
    }),
  );

  // Mossy rocks scattered tastefully
  const rocks = [
    { x: 92, y: 292, v: 0 },
    { x: 256, y: 382, v: 1 },
    { x: 365, y: 472, v: 2 },
    { x: 492, y: 140, v: 0 },
    { x: 775, y: 245, v: 1 },
    { x: 615, y: 452, v: 2 },
    { x: 356, y: 188, v: 1 },
    { x: 142, y: 530, v: 0 },
    { x: 745, y: 525, v: 2 },
  ];
  rocks.forEach((r, i) =>
    pushProp({
      id: `rock-${i}`,
      kind: 'rock',
      x: r.x,
      y: r.y,
      radius: 9,
      interactRadius: 0,
      active: false,
      cooldown: 0,
      shakeTimer: 0,
      variant: r.v,
    }),
  );

  // Lush pixel trees framing the valley perimeter & cozy groves
  const trees: Array<{ x: number; y: number; kind: 'oak' | 'pine' | 'birch' }> = [
    // Perimeter & northwest grove
    { x: 56, y: 82, kind: 'pine' },
    { x: 112, y: 74, kind: 'oak' },
    { x: 182, y: 66, kind: 'pine' },
    { x: 248, y: 58, kind: 'birch' },
    { x: 332, y: 68, kind: 'oak' },
    { x: 68, y: 175, kind: 'oak' },
    { x: 58, y: 262, kind: 'birch' },
    { x: 64, y: 358, kind: 'pine' },
    { x: 68, y: 452, kind: 'oak' },
    { x: 88, y: 540, kind: 'pine' },
    // Northeast grove
    { x: 510, y: 64, kind: 'pine' },
    { x: 582, y: 58, kind: 'oak' },
    { x: 668, y: 66, kind: 'birch' },
    { x: 746, y: 74, kind: 'pine' },
    { x: 792, y: 132, kind: 'oak' },
    { x: 786, y: 215, kind: 'pine' },
    { x: 788, y: 325, kind: 'birch' },
    { x: 794, y: 428, kind: 'oak' },
    { x: 778, y: 538, kind: 'pine' },
    // South border groves
    { x: 175, y: 562, kind: 'oak' },
    { x: 288, y: 558, kind: 'birch' },
    { x: 552, y: 560, kind: 'oak' },
    { x: 678, y: 554, kind: 'pine' },
    // Mid-meadow shade trees (wide spacing so sightlines stay airy!)
    { x: 162, y: 332, kind: 'birch' },
    { x: 288, y: 382, kind: 'oak' },
    { x: 572, y: 318, kind: 'birch' },
    { x: 682, y: 214, kind: 'oak' },
    { x: 315, y: 196, kind: 'pine' },
    { x: 505, y: 235, kind: 'oak' },
  ];
  trees.forEach((t, i) =>
    pushProp({
      id: `tree-${i}`,
      kind: t.kind,
      x: t.x,
      y: t.y,
      radius: t.kind === 'pine' ? 8 : 10,
      interactRadius: 0,
      active: false,
      cooldown: 0,
      shakeTimer: 0,
      variant: i % 3,
    }),
  );

  // ---- Collectibles ----
  let cid = 0;
  const addItem = (kind: Collectible['kind'], x: number, y: number, idOverride?: string, variant = 0) => {
    collectibles.push({
      id: idOverride ?? `${kind}-${cid++}`,
      kind,
      x,
      y,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      bobPhase: rng() * Math.PI * 2,
      collected: false,
      variant,
    });
  };

  // 8 Sun Acorns nestled near trees
  const acornSpots = [
    [130, 108], [302, 198], [268, 398], [186, 355],
    [522, 250], [662, 224], [702, 108], [588, 336],
  ];
  acornSpots.forEach(([x, y], i) => addItem('acorn', x, y, `acorn-${i}`, i % 2));

  // 8 Wildflowers in sunny grass clearings
  const flowerSpots = [
    [226, 260], [312, 344], [218, 480], [108, 222],
    [594, 270], [728, 352], [612, 422], [492, 356],
  ];
  flowerSpots.forEach(([x, y], i) => addItem('flower', x, y, `flower-${i}`, i % 3));

  // 6 River Pebbles along the brook banks
  const pebbleSpots = [
    [getStreamCenterX(118) - getStreamHalfWidth(118) - 10, 118],
    [getStreamCenterX(198) + getStreamHalfWidth(198) + 9, 198],
    [getStreamCenterX(352) - getStreamHalfWidth(352) - 11, 352],
    [getStreamCenterX(398) + getStreamHalfWidth(398) + 12, 398],
    [getStreamCenterX(478) - getStreamHalfWidth(478) - 10, 478],
    [getStreamCenterX(512) + getStreamHalfWidth(512) + 10, 512],
  ];
  pebbleSpots.forEach(([x, y], i) => addItem('pebble', x, y, `pebble-${i}`, i % 3));

  // 2 Loose Dewberries near sunny paths (plus 6 from shaking berry bushes = 8 total!)
  addItem('berry', 174, 240, 'berry-ground-0', 0);
  addItem('berry', 536, 200, 'berry-ground-1', 1);

  // 3 Rare Wind Ribbons tucked at scenic spots (unlock new kite designs!)
  addItem('ribbon', 275, 92, 'ribbon-north', 0); // Behind bell arch
  addItem('ribbon', 648, 122, 'ribbon-hill', 1); // Beside weathervane
  addItem('ribbon', 340, 520, 'ribbon-south', 2); // Southern meadow nook

  // ---- Dense Swaying Meadow Grass Tufts & Tiny Wildflowers ----
  const grassColors = ['#3c7a38', '#488d42', '#5aa14a', '#6eb455'];
  const petalColors = ['#fff5d6', '#ffe066', '#9fd6ff', '#ffb3c6', '#ffffff'];
  for (let i = 0; i < 340; i++) {
    const x = 36 + rng() * (WORLD_W - 72);
    const y = 36 + rng() * (WORLD_H - 72);
    if (isInWater(x, y) || isOnBridge(x, y) || isOnDirtPath(x, y)) continue;
    const nearStream = isNearWaterEdge(x, y, 12);
    grass.push({
      x: Math.round(x),
      y: Math.round(y),
      height: nearStream ? 5 + Math.floor(rng() * 3) : 3 + Math.floor(rng() * 3),
      color: grassColors[Math.floor(rng() * grassColors.length)],
      phase: rng() * Math.PI * 2,
      bend: 0,
      flowerColor: rng() < 0.22 ? petalColors[Math.floor(rng() * petalColors.length)] : undefined,
    });
  }

  // ---- Shy Meadow Critters ----
  const bunnyHomes = [
    [138, 392],
    [590, 355],
    [332, 438],
  ];
  bunnyHomes.forEach(([x, y], i) => {
    critters.push({
      id: `bunny-${i}`,
      kind: 'bunny',
      x,
      y,
      z: 0,
      homeX: x,
      homeY: y,
      vx: 0,
      vy: 0,
      vz: 0,
      state: 'idle',
      timer: 1 + rng() * 2,
      facing: rng() > 0.5 ? 1 : -1,
      color: i === 1 ? '#e8dfd1' : '#f5f0e6',
      phase: rng() * Math.PI * 2,
    });
  });

  const birdHomes = [
    [BRIDGE_RECT.x - 46, 324],
    [BRIDGE_RECT.x + BRIDGE_RECT.w + 44, 322],
    [245, 150],
  ];
  birdHomes.forEach(([x, y], i) => {
    critters.push({
      id: `bird-${i}`,
      kind: 'bird',
      x,
      y,
      z: 6,
      homeX: x,
      homeY: y,
      vx: 0,
      vy: 0,
      vz: 0,
      state: 'idle',
      timer: 1.5 + rng() * 2.5,
      facing: rng() > 0.5 ? 1 : -1,
      color: i === 1 ? '#e88b5a' : '#65a8de',
      phase: rng() * Math.PI * 2,
    });
  });

  const bflyColors = ['#ffe066', '#9fd6ff', '#ff9ebb', '#fff5d6'];
  for (let i = 0; i < 8; i++) {
    const x = 110 + rng() * (WORLD_W - 220);
    const y = 100 + rng() * (WORLD_H - 200);
    critters.push({
      id: `bfly-${i}`,
      kind: 'butterfly',
      x,
      y,
      z: 8 + rng() * 10,
      homeX: x,
      homeY: y,
      vx: 0,
      vy: 0,
      vz: 0,
      state: 'flutter',
      timer: rng() * 2,
      facing: 1,
      color: bflyColors[i % bflyColors.length],
      phase: rng() * Math.PI * 2,
    });
  }

  // Soft drifting cloud shadows for atmospheric depth
  const clouds: CloudShadow[] = [
    { x: 180, y: 160, rx: 95, ry: 48, speedMul: 0.75, alpha: 0.085 },
    { x: 560, y: 290, rx: 120, ry: 55, speedMul: 0.6, alpha: 0.075 },
    { x: 340, y: 480, rx: 105, ry: 44, speedMul: 0.9, alpha: 0.07 },
    { x: 740, y: 110, rx: 88, ry: 42, speedMul: 0.7, alpha: 0.065 },
  ];

  const totals: CollectionTotals = {
    berry: 8, // 2 on ground + 6 from bushes
    acorn: acornSpots.length,
    flower: flowerSpots.length,
    pebble: pebbleSpots.length,
    ribbon: 3,
    lanterns: lanternPositions.length,
  };

  return {
    props,
    collectibles,
    grass,
    critters,
    clouds,
    totals,
    spawn: { x: BRIDGE_RECT.x - 10, y: 298 }, // Right beside the wooden bridge!
  };
}
