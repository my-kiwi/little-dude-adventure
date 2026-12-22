export type GamePhase = 'TITLE' | 'PLAYING' | 'PAUSED';

export type CollectibleKind = 'berry' | 'acorn' | 'flower' | 'pebble' | 'ribbon';

export type KiteStyle = 'flame' | 'swallow' | 'pennant';

export type SurfaceType = 'grass' | 'dirt' | 'wood' | 'stone' | 'water';

export type TimeOfDay = 'morning' | 'golden' | 'dusk';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Collectible {
  id: string;
  kind: CollectibleKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  bobPhase: number;
  collected: boolean;
  spawnedFromProp?: boolean;
  variant: number;
}

export type PropKind =
  | 'oak'
  | 'pine'
  | 'birch'
  | 'bush'
  | 'rock'
  | 'campfire'
  | 'lantern'
  | 'weathervane'
  | 'bell'
  | 'crate'
  | 'signpost'
  | 'mushroom'
  | 'skipspot'
  | 'fence'
  | 'stump'
  | 'bench'
  | 'well';

export interface WorldProp {
  id: string;
  kind: PropKind;
  x: number;
  y: number;
  radius: number; // collision radius (0 = non-solid)
  interactRadius: number;
  active: boolean; // lantern lit, campfire stoked, crate opened, bush shaken
  cooldown: number;
  shakeTimer: number;
  variant: number;
  label?: string;
  note?: string;
  hasBerry?: boolean;
}

export interface GrassTuft {
  x: number;
  y: number;
  height: number;
  color: string;
  phase: number;
  bend: number;
  flowerColor?: string;
}

export interface TrailMark {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  dirX: number;
  dirY: number;
  kind: 'footstep' | 'ripple' | 'ring';
  radius: number;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  gravity: number;
  kind: 'leaf' | 'spark' | 'smoke' | 'petal' | 'dust' | 'confetti' | 'ripple' | 'heart' | 'water' | 'firefly';
}

export interface Critter {
  id: string;
  kind: 'bunny' | 'butterfly' | 'bird';
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeY: number;
  vx: number;
  vy: number;
  vz: number;
  state: 'idle' | 'hop' | 'flee' | 'flutter';
  timer: number;
  facing: number;
  color: string;
  phase: number;
}

export interface CloudShadow {
  x: number;
  y: number;
  rx: number;
  ry: number;
  speedMul: number;
  alpha: number;
}

export interface Player {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facingX: number;
  facingY: number;
  walkPhase: number;
  blinkTimer: number;
  interactTimer: number;
  celebrateTimer: number;
  stepTimer: number;
  dashCooldown: number;
  crouching: boolean;
  scarf: Vec2[];
  kite: {
    active: boolean;
    style: KiteStyle;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    tail: Vec2[];
    reelAmount: number; // 0 = retracted, 1 = fully flying
    tilt: number;
  };
  targetWalk: Vec2 | null;
  targetInteractId: string | null;
  warmthTimer: number;
  bounceLock: number;
}

export interface CollectionCounts {
  berry: number;
  acorn: number;
  flower: number;
  pebble: number;
  ribbon: number;
}

export interface CollectionTotals {
  berry: number;
  acorn: number;
  flower: number;
  pebble: number;
  ribbon: number;
  lanterns: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  counts: CollectionCounts;
  totals: CollectionTotals;
  lanternsLit: number;
  campfireLit: boolean;
  kiteActive: boolean;
  kiteStyle: KiteStyle;
  unlockedKites: KiteStyle[];
  windAngle: number;
  windStrength: number;
  timeOfDay: TimeOfDay;
  muted: boolean;
  nearbyPrompt: string | null;
  toast: { id: number; text: string; accent: string } | null;
  allCollected: boolean;
  stepsTaken: number;
  isTouchDevice: boolean;
}

export interface SaveData {
  collectedIds: string[];
  activePropIds: string[];
  unlockedKites: KiteStyle[];
  kiteStyle: KiteStyle;
  kiteActive: boolean;
  timeOfDay: TimeOfDay;
  muted: boolean;
  stepsTaken: number;
  playerX: number;
  playerY: number;
}
