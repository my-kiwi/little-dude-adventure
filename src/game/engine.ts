import { sound } from './sound';
import {
  drawCollectible,
  drawCritter,
  drawKiteAndString,
  drawPlayer,
  drawProp,
  drawWorldPrompt,
  getPlayerHandWorld,
} from './sprites';
import type {
  CloudShadow,
  Collectible,
  CollectionCounts,
  CollectionTotals,
  Critter,
  GamePhase,
  GrassTuft,
  HudSnapshot,
  KiteStyle,
  Particle,
  Player,
  SaveData,
  TimeOfDay,
  TrailMark,
  Vec2,
  WorldProp,
} from './types';
import {
  BRIDGE_RECT,
  generateWorld,
  getStreamCenterX,
  getStreamHalfWidth,
  getSurfaceAt,
  isInWater,
  isOnBridge,
  isOnDirtPath,
  isOnSteppingStone,
  LILY_PADS,
  STEPPING_STONES,
  WORLD_H,
  WORLD_W,
} from './worldGen';

const SAVE_KEY = 'windmeadow_save_v1';
const KITE_ORDER: KiteStyle[] = ['flame', 'swallow', 'pennant'];

export class WindmeadowEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private buffer: HTMLCanvasElement;
  private bctx: CanvasRenderingContext2D;
  private terrainCanvas: HTMLCanvasElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private rafId = 0;
  private lastTime = 0;
  private time = 0;
  private hudSyncTimer = 0;

  private pixelScale = 3;
  private viewW = 360;
  private viewH = 240;
  private camX = 0;
  private camY = 0;

  private phase: GamePhase = 'TITLE';
  private props: WorldProp[] = [];
  private collectibles: Collectible[] = [];
  private grass: GrassTuft[] = [];
  private critters: Critter[] = [];
  private clouds: CloudShadow[] = [];
  private trails: TrailMark[] = [];
  private particles: Particle[] = [];
  private ambientMotes: Array<{ x: number; y: number; z: number; speed: number; phase: number; size: number }> = [];
  private totals: CollectionTotals = { berry: 8, acorn: 8, flower: 8, pebble: 6, ribbon: 3, lanterns: 4 };

  private player!: Player;
  private windAngle = -0.32;
  private targetWindAngle = -0.32;
  private windStrength = 0.72;
  private timeOfDay: TimeOfDay = 'morning';
  private unlockedKites: KiteStyle[] = ['flame'];
  private stepsTaken = 0;
  private birdTimer = 4;
  private bellWaveTimer = 0;
  private bellWaveOrigin = { x: 275, y: 120 };
  private stoneSkips: Array<{ x: number; y: number; vx: number; vy: number; z: number; vz: number; bounces: number; maxBounces: number }> = [];

  private toast: { id: number; text: string; accent: string; timer: number } | null = null;
  private toastCounter = 0;

  private keys = new Set<string>();
  private pointerDown = false;
  private isTouchDevice = false;
  private nearbyProp: WorldProp | null = null;
  private clickMarker: { x: number; y: number; timer: number } | null = null;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;

    this.buffer = document.createElement('canvas');
    const bctx = this.buffer.getContext('2d', { alpha: false });
    if (!bctx) throw new Error('Buffer context unavailable');
    this.bctx = bctx;

    this.terrainCanvas = document.createElement('canvas');
    this.terrainCanvas.width = WORLD_W;
    this.terrainCanvas.height = WORLD_H;

    this.onHudUpdate = onHudUpdate;
    this.isTouchDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);

    this.buildTerrainCache();
    this.initWorld(true);
    this.initAmbientMotes();
    this.handleResize();
    this.bindEvents();
    this.pushHud();
  }

  public start(): void {
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
  }

  // ---- Public UI Actions ----
  public beginPlay(): void {
    sound.unlock();
    this.phase = 'PLAYING';
    sound.playWindChime();
    this.showToast('Use WASD or click anywhere to wander', '#f5cf6b');
    this.pushHud();
  }

  public togglePause(): void {
    if (this.phase === 'TITLE') return;
    this.phase = this.phase === 'PAUSED' ? 'PLAYING' : 'PAUSED';
    this.keys.clear();
    this.pointerDown = false;
    this.pushHud();
  }

  public toggleMute(): void {
    sound.unlock();
    sound.setMuted(!sound.isMuted());
    this.saveProgress();
    this.pushHud();
  }

  public toggleKite(): void {
    sound.unlock();
    this.player.kite.active = !this.player.kite.active;
    sound.playKiteToggle(this.player.kite.active);
    this.saveProgress();
    this.pushHud();
  }

  public cycleKiteStyle(): void {
    sound.unlock();
    if (this.unlockedKites.length <= 1) {
      this.showToast('Find fluttering wind ribbons to unlock kite styles', '#8fd6ff');
      return;
    }
    const idx = this.unlockedKites.indexOf(this.player.kite.style);
    const next = this.unlockedKites[(idx + 1) % this.unlockedKites.length];
    this.player.kite.style = next;
    this.player.kite.active = true;
    const names: Record<KiteStyle, string> = {
      flame: 'Flame Delta',
      swallow: 'Meadow Swallow',
      pennant: 'Sun Pennant',
    };
    this.showToast(`Kite: ${names[next]}`, '#f5cf6b');
    sound.playKiteToggle(true);
    this.saveProgress();
    this.pushHud();
  }

  public cycleTimeOfDay(): void {
    sound.unlock();
    const order: TimeOfDay[] = ['morning', 'golden', 'dusk'];
    const next = order[(order.indexOf(this.timeOfDay) + 1) % order.length];
    this.timeOfDay = next;
    const labels: Record<TimeOfDay, string> = {
      morning: 'Morning Sun',
      golden: 'Golden Hour',
      dusk: 'Firefly Dusk',
    };
    this.showToast(labels[next], next === 'dusk' ? '#ffd978' : '#a8e070');
    this.saveProgress();
    this.pushHud();
  }

  public triggerInteract(): void {
    if (this.phase !== 'PLAYING') return;
    sound.unlock();
    if (this.nearbyProp) {
      this.interactWithProp(this.nearbyProp);
    } else {
      // Friendly little hop & kite tug when nothing is adjacent
      this.triggerHop();
    }
  }

  public triggerHop(): void {
    if (this.phase !== 'PLAYING') return;
    sound.unlock();
    if (this.player.z <= 0.1 && this.player.bounceLock <= 0) {
      this.player.vz = 92;
      sound.playHop();
      if (this.player.kite.active) {
        this.player.kite.vz += 26;
      }
      this.spawnDustBurst(this.player.x, this.player.y, 4, '#d9e8c8');
    }
  }

  public resetProgress(): void {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // ignore storage errors
    }
    sound.unlock();
    this.timeOfDay = 'morning';
    this.unlockedKites = ['flame'];
    this.stepsTaken = 0;
    this.trails = [];
    this.particles = [];
    this.stoneSkips = [];
    this.initWorld(false);
    this.showToast('A fresh breeze sweeps across Windmeadow', '#a8e070');
    this.pushHud();
  }

  // ---- Setup & Terrain Caching ----
  private initWorld(loadSave: boolean): void {
    const world = generateWorld();
    this.props = world.props;
    this.collectibles = world.collectibles;
    this.grass = world.grass;
    this.critters = world.critters;
    this.clouds = world.clouds;
    this.totals = world.totals;

    let spawnX = world.spawn.x;
    let spawnY = world.spawn.y;
    let savedKiteActive = true;
    let savedKiteStyle: KiteStyle = 'flame';

    if (loadSave) {
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (raw) {
          const data = JSON.parse(raw) as Partial<SaveData>;
          const collectedSet = new Set(Array.isArray(data.collectedIds) ? data.collectedIds : []);
          if (collectedSet.size > 0) {
            for (const c of this.collectibles) {
              if (collectedSet.has(c.id)) c.collected = true;
            }
          }
          if (Array.isArray(data.activePropIds)) {
            const activeSet = new Set(data.activePropIds);
            for (const pr of this.props) {
              if (activeSet.has(pr.id)) {
                pr.active = true;
                if (pr.kind === 'bush' && pr.hasBerry) {
                  pr.hasBerry = false;
                  pr.label = 'Rustle bush';
                  const droppedId = `berry-${pr.id}`;
                  if (!collectedSet.has(droppedId)) {
                    this.collectibles.push({
                      id: droppedId,
                      kind: 'berry',
                      x: pr.x,
                      y: pr.y + 14,
                      z: 0,
                      vx: 0,
                      vy: 0,
                      vz: 0,
                      bobPhase: 0.4,
                      collected: false,
                      spawnedFromProp: true,
                      variant: 0,
                    });
                  }
                }
                if (pr.kind === 'crate') pr.label = undefined;
                if (pr.kind === 'lantern') pr.label = undefined;
                if (pr.kind === 'campfire') pr.label = 'Warm hands';
              }
            }
          }
          if (Array.isArray(data.unlockedKites) && data.unlockedKites.length > 0) {
            this.unlockedKites = data.unlockedKites.filter((k): k is KiteStyle => KITE_ORDER.includes(k));
          }
          if (data.kiteStyle && this.unlockedKites.includes(data.kiteStyle)) {
            savedKiteStyle = data.kiteStyle;
          }
          if (typeof data.kiteActive === 'boolean') savedKiteActive = data.kiteActive;
          if (data.timeOfDay === 'morning' || data.timeOfDay === 'golden' || data.timeOfDay === 'dusk') {
            this.timeOfDay = data.timeOfDay;
          }
          if (typeof data.muted === 'boolean') sound.setMuted(data.muted);
          if (typeof data.stepsTaken === 'number') this.stepsTaken = data.stepsTaken;
          if (typeof data.playerX === 'number' && typeof data.playerY === 'number') {
            if (!isInWater(data.playerX, data.playerY)) {
              spawnX = Math.max(48, Math.min(WORLD_W - 48, data.playerX));
              spawnY = Math.max(56, Math.min(WORLD_H - 48, data.playerY));
            }
          }
        }
      } catch {
        // Ignore corrupt save
      }
    }

    const scarf: Vec2[] = Array.from({ length: 5 }, (_, i) => ({ x: spawnX - i * 2, y: spawnY - 11 }));
    const kiteX = spawnX + 36;
    const kiteY = spawnY - 14;
    const tail: Vec2[] = Array.from({ length: 8 }, (_, i) => ({ x: kiteX + i * 2.5, y: kiteY - 32 + i * 1.5 }));

    this.player = {
      x: spawnX,
      y: spawnY,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facingX: 1,
      facingY: 0,
      walkPhase: 0,
      blinkTimer: 2.5,
      interactTimer: 0,
      celebrateTimer: 0,
      stepTimer: 0,
      dashCooldown: 0,
      crouching: false,
      scarf,
      kite: {
        active: savedKiteActive,
        style: savedKiteStyle,
        x: kiteX,
        y: kiteY,
        z: 34,
        vx: 0,
        vy: 0,
        vz: 0,
        tail,
        reelAmount: savedKiteActive ? 1 : 0,
        tilt: 0.25,
      },
      targetWalk: null,
      targetInteractId: null,
      warmthTimer: 0,
      bounceLock: 0,
    };

    this.camX = spawnX - this.viewW / 2;
    this.camY = spawnY - this.viewH / 2;
    this.clampCamera();
  }

  private initAmbientMotes(): void {
    this.ambientMotes = Array.from({ length: 34 }, () => ({
      x: Math.random() * WORLD_W,
      y: Math.random() * WORLD_H,
      z: 10 + Math.random() * 44,
      speed: 0.6 + Math.random() * 0.9,
      phase: Math.random() * Math.PI * 2,
      size: Math.random() < 0.35 ? 2 : 1,
    }));
  }

  private buildTerrainCache(): void {
    const tctx = this.terrainCanvas.getContext('2d');
    if (!tctx) return;

    // Base rich emerald meadow
    tctx.fillStyle = '#539649';
    tctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Paint subtle layered green elevation bands (pixel-art organic hills!)
    const hillPatches = [
      { x: 185, y: 170, rx: 145, ry: 95, c: '#5ea34f' },
      { x: 635, y: 155, rx: 155, ry: 95, c: '#65ad52' },
      { x: 195, y: 425, rx: 130, ry: 85, c: '#5da24d' },
      { x: 625, y: 430, rx: 140, ry: 95, c: '#4d8d44' },
      { x: 275, y: 120, rx: 68, ry: 44, c: '#70b557' },
      { x: 625, y: 136, rx: 74, ry: 48, c: '#76bd5b' },
      { x: 350, y: 298, rx: 58, ry: 40, c: '#62a950' },
      { x: 545, y: 285, rx: 64, ry: 42, c: '#68b053' },
      // Soft shady border woods
      { x: 40, y: 80, rx: 95, ry: 120, c: '#3f7c3c' },
      { x: 40, y: 510, rx: 110, ry: 110, c: '#3f7c3c' },
      { x: 800, y: 100, rx: 105, ry: 130, c: '#3e793b' },
      { x: 800, y: 500, rx: 110, ry: 115, c: '#3e793b' },
    ];
    for (const h of hillPatches) {
      tctx.fillStyle = h.c;
      for (let py = -h.ry; py <= h.ry; py += 2) {
        const t = py / h.ry;
        const hw = Math.round(h.rx * Math.sqrt(Math.max(0, 1 - t * t)) / 2) * 2;
        if (hw > 0) tctx.fillRect(Math.round(h.x - hw), Math.round(h.y + py), hw * 2, 2);
      }
    }

    // Fine 2x2 pixel meadow stippling & clover texture + dirt footpaths
    let s = 1337;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };

    for (let y = 0; y < WORLD_H; y += 2) {
      const scx = getStreamCenterX(y);
      const shw = getStreamHalfWidth(y);

      for (let x = 0; x < WORLD_W; x += 2) {
        const dx = Math.abs(x - scx);
        // Water & bank sculpting
        if (dx < shw - 3) {
          const depth = 1 - dx / shw;
          tctx.fillStyle = depth > 0.55 ? '#2d7a94' : '#3d96ad';
          tctx.fillRect(x, y, 2, 2);
          continue;
        }
        if (dx < shw + 1) {
          tctx.fillStyle = '#5bb0bd'; // shallow water edge
          tctx.fillRect(x, y, 2, 2);
          continue;
        }
        if (dx < shw + 5) {
          tctx.fillStyle = rand() < 0.3 ? '#9f996e' : '#c9b885'; // soft sandy pebble bank
          tctx.fillRect(x, y, 2, 2);
          continue;
        }
        if (dx < shw + 9) {
          tctx.fillStyle = '#3f7d3d'; // lush damp bank edge
          tctx.fillRect(x, y, 2, 2);
          continue;
        }

        // Dirt footpath
        if (isOnDirtPath(x, y)) {
          const r = rand();
          tctx.fillStyle = r < 0.16 ? '#a88f64' : r < 0.32 ? '#cbb284' : '#be9f71';
          tctx.fillRect(x, y, 2, 2);
          continue;
        }

        // Crisp meadow dither noise
        const r = rand();
        if (r < 0.06) {
          tctx.fillStyle = '#478440';
          tctx.fillRect(x, y, 2, 2);
        } else if (r < 0.105) {
          tctx.fillStyle = '#7ac25d';
          tctx.fillRect(x, y, 2, 2);
        }
      }
    }

    // Soft stone ring around bell arch & weathervane plaza
    const drawPlaza = (cx: number, cy: number, r: number) => {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const sx = Math.round(cx + Math.cos(a) * r);
        const sy = Math.round(cy + Math.sin(a) * r * 0.72);
        tctx.fillStyle = '#8b9691';
        tctx.fillRect(sx - 3, sy - 2, 6, 4);
        tctx.fillStyle = '#aeb8b2';
        tctx.fillRect(sx - 2, sy - 2, 4, 2);
      }
    };
    drawPlaza(275, 125, 22);
    drawPlaza(625, 140, 20);

    // Stepping stones across northern bend
    for (const st of STEPPING_STONES) {
      tctx.fillStyle = '#256075';
      tctx.fillRect(Math.round(st.x - st.r + 1), Math.round(st.y - st.r * 0.6 + 2), st.r * 2 - 2, Math.round(st.r * 1.2));
      tctx.fillStyle = '#7b898a';
      tctx.fillRect(Math.round(st.x - st.r), Math.round(st.y - st.r * 0.6), st.r * 2, Math.round(st.r * 1.2));
      tctx.fillStyle = '#a9b8b5';
      tctx.fillRect(Math.round(st.x - st.r + 2), Math.round(st.y - st.r * 0.6 + 1), st.r * 2 - 4, Math.round(st.r * 0.65));
    }

    // Charming wooden plank bridge across center brook
    const bx = BRIDGE_RECT.x;
    const by = BRIDGE_RECT.y;
    const bw = BRIDGE_RECT.w;
    const bh = BRIDGE_RECT.h;
    // Shadow cast onto water beneath bridge
    tctx.fillStyle = 'rgba(18, 48, 58, 0.45)';
    tctx.fillRect(bx + 2, by + bh, bw - 4, 8);
    // Side beams
    tctx.fillStyle = '#5c3c22';
    tctx.fillRect(bx, by, bw, bh);
    // Individual horizontal oak planks
    for (let px = bx + 2; px < bx + bw - 2; px += 6) {
      tctx.fillStyle = (px / 6) % 2 === 0 ? '#9c6e44' : '#8f633c';
      tctx.fillRect(px, by + 3, 5, bh - 6);
      tctx.fillStyle = '#ba8857';
      tctx.fillRect(px, by + 3, 5, 2);
      tctx.fillStyle = '#472c18'; // nail dots
      tctx.fillRect(px + 2, by + 6, 1, 1);
      tctx.fillRect(px + 2, by + bh - 7, 1, 1);
    }
    // Bridge railings (top & bottom posts + rail)
    tctx.fillStyle = '#6b472b';
    tctx.fillRect(bx - 1, by - 3, bw + 2, 4);
    tctx.fillRect(bx - 1, by + bh - 2, bw + 2, 4);
    tctx.fillStyle = '#9e7047';
    tctx.fillRect(bx - 1, by - 3, bw + 2, 1);
    tctx.fillRect(bx - 1, by + bh - 2, bw + 2, 1);
    for (let postX = bx; postX <= bx + bw - 4; postX += 16) {
      tctx.fillStyle = '#52341f';
      tctx.fillRect(postX, by - 6, 4, 8);
      tctx.fillRect(postX, by + bh - 5, 4, 8);
      tctx.fillStyle = '#8a5d3a';
      tctx.fillRect(postX, by - 6, 3, 2);
      tctx.fillRect(postX, by + bh - 5, 3, 2);
    }
  }

  // ---- Input Binding ----
  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
  }

  private handleResize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width || window.innerWidth));
    const h = Math.max(240, Math.floor(rect.height || window.innerHeight));
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);

    // Choose crisp integer-feel pixel scale so scene stays lush on mobile & 1440px desktop
    const targetScale = w < 640 ? 2.5 : w < 1100 ? 3 : 3.5;
    this.pixelScale = targetScale;
    this.viewW = Math.ceil(w / this.pixelScale);
    this.viewH = Math.ceil(h / this.pixelScale);
    this.buffer.width = this.viewW;
    this.buffer.height = this.viewH;
    this.bctx.imageSmoothingEnabled = false;
    this.ctx.imageSmoothingEnabled = false;
    this.clampCamera();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
      e.preventDefault();
    }
    if (this.phase === 'TITLE' && (k === 'enter' || k === ' ')) {
      this.beginPlay();
      return;
    }
    if (k === 'escape' || k === 'p') {
      this.togglePause();
      return;
    }
    if (k === 'm') {
      this.toggleMute();
      return;
    }
    if (this.phase !== 'PLAYING') return;
    sound.unlock();
    this.keys.add(k);

    if (k === 'e' || k === 'enter') {
      this.triggerInteract();
    } else if (k === ' ') {
      this.triggerHop();
    } else if (k === 'k') {
      this.toggleKite();
    } else if (k === 'c') {
      this.cycleKiteStyle();
    } else if (k === 't') {
      this.cycleTimeOfDay();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key.toLowerCase());
  };

  private screenToWorld(clientX: number, clientY: number): Vec2 {
    const rect = this.canvas.getBoundingClientRect();
    const sx = (clientX - rect.left) / (rect.width || 1);
    const sy = (clientY - rect.top) / (rect.height || 1);
    return {
      x: this.camX + sx * this.viewW,
      y: this.camY + sy * this.viewH,
    };
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'PLAYING') return;
    sound.unlock();
    this.pointerDown = true;
    const worldPt = this.screenToWorld(e.clientX, e.clientY);

    // Did player click directly on an interactive prop?
    let clickedProp: WorldProp | null = null;
    let bestD = 26;
    for (const pr of this.props) {
      if (pr.interactRadius <= 0 || !pr.label) continue;
      const d = Math.hypot(worldPt.x - pr.x, worldPt.y - (pr.y - 8));
      if (d < bestD) {
        bestD = d;
        clickedProp = pr;
      }
    }

    if (clickedProp) {
      const distPlayer = Math.hypot(this.player.x - clickedProp.x, this.player.y - clickedProp.y);
      if (distPlayer <= clickedProp.interactRadius + 6) {
        this.interactWithProp(clickedProp);
        this.player.targetWalk = null;
        this.player.targetInteractId = null;
      } else {
        this.player.targetWalk = { x: clickedProp.x, y: clickedProp.y + 8 };
        this.player.targetInteractId = clickedProp.id;
        this.clickMarker = { x: clickedProp.x, y: clickedProp.y + 4, timer: 0.65 };
      }
    } else {
      this.player.targetWalk = worldPt;
      this.player.targetInteractId = null;
      this.clickMarker = { x: worldPt.x, y: worldPt.y, timer: 0.6 };
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.pointerDown && this.phase === 'PLAYING') {
      this.player.targetWalk = this.screenToWorld(e.clientX, e.clientY);
      this.player.targetInteractId = null;
    }
  };

  private handlePointerUp = (): void => {
    this.pointerDown = false;
  };

  // ---- Main Simulation Tick ----
  private update(dt: number): void {
    this.time += dt;

    // Gentle breeze gusts
    const angleDiff = ((this.targetWindAngle - this.windAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.windAngle += angleDiff * Math.min(1, dt * 1.4);
    this.windStrength = 0.58 + Math.sin(this.time * 0.45) * 0.22 + Math.sin(this.time * 1.15) * 0.12;
    sound.updateWind(this.windStrength);

    // Occasional distant meadow bird chirp
    this.birdTimer -= dt;
    if (this.birdTimer <= 0 && this.phase === 'PLAYING') {
      sound.playBirdChirp();
      this.birdTimer = 6 + Math.random() * 9;
    }

    if (this.toast) {
      this.toast.timer -= dt;
      if (this.toast.timer <= 0) {
        this.toast = null;
        this.pushHud();
      }
    }

    if (this.bellWaveTimer > 0) {
      this.bellWaveTimer = Math.max(0, this.bellWaveTimer - dt);
    }

    if (this.clickMarker) {
      this.clickMarker.timer -= dt;
      if (this.clickMarker.timer <= 0) this.clickMarker = null;
    }

    if (this.phase !== 'PAUSED') {
      this.updatePlayer(dt);
      this.updateKite(dt);
      this.updateScarf(dt);
      this.updateCollectibles(dt);
      this.updateProps(dt);
      this.updateCritters(dt);
      this.updateParticles(dt);
      this.updateStoneSkips(dt);
      this.updateTrails(dt);
      this.updateAmbientMotes(dt);
      this.updateClouds(dt);
    }

    this.updateCamera(dt);

    this.hudSyncTimer -= dt;
    if (this.hudSyncTimer <= 0) {
      this.hudSyncTimer = 0.18;
      this.pushHud();
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    p.blinkTimer -= dt;
    if (p.blinkTimer <= 0) p.blinkTimer = 2.6 + Math.random() * 3.2;
    if (p.interactTimer > 0) p.interactTimer = Math.max(0, p.interactTimer - dt);
    if (p.celebrateTimer > 0) p.celebrateTimer = Math.max(0, p.celebrateTimer - dt);
    if (p.bounceLock > 0) p.bounceLock = Math.max(0, p.bounceLock - dt);
    if (p.warmthTimer > 0) p.warmthTimer = Math.max(0, p.warmthTimer - dt);

    let ix = 0;
    let iy = 0;
    let sprinting = false;

    if (this.phase === 'PLAYING') {
      if (this.keys.has('w') || this.keys.has('arrowup')) iy -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) iy += 1;
      if (this.keys.has('a') || this.keys.has('arrowleft')) ix -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) ix += 1;
      sprinting = this.keys.has('shift');

      if (ix !== 0 || iy !== 0) {
        p.targetWalk = null;
        p.targetInteractId = null;
        this.clickMarker = null;
      } else if (p.targetWalk) {
        const dx = p.targetWalk.x - p.x;
        const dy = p.targetWalk.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 5) {
          ix = dx / dist;
          iy = dy / dist;
          sprinting = dist > 72;
        } else {
          p.targetWalk = null;
          if (p.targetInteractId) {
            const prop = this.props.find((pr) => pr.id === p.targetInteractId);
            p.targetInteractId = null;
            if (prop) this.interactWithProp(prop);
          }
        }
      }

      // Auto-trigger clicked prop as soon as within interact radius
      if (p.targetInteractId) {
        const target = this.props.find((pr) => pr.id === p.targetInteractId);
        if (target && Math.hypot(target.x - p.x, target.y - p.y) <= target.interactRadius) {
          p.targetWalk = null;
          p.targetInteractId = null;
          this.interactWithProp(target);
        }
      }
    }

    const mag = Math.hypot(ix, iy);
    if (mag > 0) {
      ix /= mag;
      iy /= mag;
      p.facingX = p.facingX * 0.65 + ix * 0.35;
      p.facingY = p.facingY * 0.65 + iy * 0.35;
    }

    const speed = sprinting ? 96 : 64;
    const accel = mag > 0 ? 11 : 10;
    p.vx += (ix * speed - p.vx) * Math.min(1, dt * accel);
    p.vy += (iy * speed - p.vy) * Math.min(1, dt * accel);

    const prevX = p.x;
    const prevY = p.y;
    const nx = Math.max(30, Math.min(WORLD_W - 30, p.x + p.vx * dt));
    const ny = Math.max(44, Math.min(WORLD_H - 26, p.y + p.vy * dt));

    // Smooth water edge collision (slide nicely along banks while bridge & stepping stones remain walkable!)
    const canWalk = (tx: number, ty: number) => {
      if (p.z > 8) return true; // can hop over shallow edge
      if (isOnBridge(tx, ty) || isOnSteppingStone(tx, ty)) return true;
      return !isInWater(tx, ty);
    };

    if (canWalk(nx, p.y)) p.x = nx;
    if (canWalk(p.x, ny)) p.y = ny;

    // Resolve soft circle collisions with solid props
    for (const pr of this.props) {
      if (pr.radius <= 0) continue;
      if (pr.kind === 'mushroom' && p.z < 5) {
        const dMush = Math.hypot(p.x - pr.x, p.y - pr.y);
        if (dMush < 13 && p.bounceLock <= 0) {
          this.bounceOnMushroom(pr);
          continue;
        }
      }
      const dx = p.x - pr.x;
      const dy = p.y - pr.y;
      const minD = pr.radius + 5;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.001 && dist < minD) {
        const push = (minD - dist) * 0.85;
        p.x += (dx / dist) * push;
        p.y += (dy / dist) * push;
      }
    }

    // Vertical hop gravity
    if (p.z > 0 || p.vz > 0) {
      p.z += p.vz * dt;
      p.vz -= 290 * dt;
      if (p.z <= 0) {
        p.z = 0;
        p.vz = 0;
        this.spawnDustBurst(p.x, p.y, 4, '#d9e8c8');
        sound.playFootstep(getSurfaceAt(p.x, p.y));
      }
    }

    // Footstep animation, soft grass-flatten trails, & surface-matched audio
    const moved = Math.hypot(p.x - prevX, p.y - prevY);
    if (moved > 0.25 && p.z < 1) {
      p.walkPhase += moved * 0.34;
      p.stepTimer -= dt;
      if (p.stepTimer <= 0) {
        p.stepTimer = sprinting ? 0.22 : 0.3;
        const surf = getSurfaceAt(p.x, p.y);
        if (this.phase === 'PLAYING') {
          sound.playFootstep(surf);
        }
        this.stepsTaken++;
        this.trails.push({
          x: p.x + (Math.random() - 0.5) * 3,
          y: p.y + 1,
          age: 0,
          maxAge: surf === 'grass' ? 9 : 4.5,
          dirX: p.facingX,
          dirY: p.facingY,
          kind: 'footstep',
          radius: 1.5,
        });
        if (this.trails.length > 140) this.trails.shift();
      }
    }

    // Rustle grass tufts as the little dude brushes past them
    for (const g of this.grass) {
      const dx = g.x - p.x;
      const dy = g.y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 144) {
        g.bend += (dx >= 0 ? 1 : -1) * dt * 28;
      }
      g.bend *= Math.pow(0.06, dt);
    }

    // Find nearest interactive prop
    let nearest: WorldProp | null = null;
    let best = Infinity;
    for (const pr of this.props) {
      if (pr.interactRadius <= 0 || !pr.label) continue;
      if (pr.kind === 'lantern' && pr.active) continue;
      if (pr.kind === 'crate' && pr.active) continue;
      const d = Math.hypot(pr.x - p.x, pr.y - p.y);
      if (d <= pr.interactRadius && d < best) {
        best = d;
        nearest = pr;
      }
    }
    this.nearbyProp = nearest;
  }

  private updateScarf(dt: number): void {
    const p = this.player;
    const anchorX = p.x + (p.facingX < -0.15 ? 2 : -2);
    const anchorY = p.y - p.z - 10;
    p.scarf[0].x = anchorX;
    p.scarf[0].y = anchorY;

    const wx = Math.cos(this.windAngle) * (14 + this.windStrength * 16);
    const wy = Math.sin(this.windAngle) * (6 + this.windStrength * 8);

    for (let i = 1; i < p.scarf.length; i++) {
      const prev = p.scarf[i - 1];
      const cur = p.scarf[i];
      cur.x += (wx + Math.sin(this.time * 8 + i * 1.1) * 10) * dt;
      cur.y += (wy + Math.cos(this.time * 6 + i * 0.9) * 6) * dt;
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const maxLen = 2.6;
      if (dist > maxLen) {
        cur.x = prev.x + (dx / dist) * maxLen;
        cur.y = prev.y + (dy / dist) * maxLen;
      }
    }
  }

  private updateKite(dt: number): void {
    const p = this.player;
    const k = p.kite;
    const targetReel = k.active ? 1 : 0;
    k.reelAmount += (targetReel - k.reelAmount) * Math.min(1, dt * 3.8);

    const hand = getPlayerHandWorld(p);
    const speed = Math.hypot(p.vx, p.vy);
    const liftBoost = Math.min(20, speed * 0.22 + p.z * 0.45);
    const targetZ = (28 + liftBoost + Math.sin(this.time * 1.9) * 4.5) * k.reelAmount;

    // Kite rides downwind nicely away from the explorer
    const distOut = (34 + this.windStrength * 18 + speed * 0.14) * k.reelAmount;
    const tx = hand.x + Math.cos(this.windAngle) * distOut + Math.sin(this.time * 1.5) * 6 * k.reelAmount;
    const ty = hand.y + Math.sin(this.windAngle) * distOut * 0.52 - 4 * k.reelAmount;

    k.vx += (tx - k.x) * 4.2 * dt;
    k.vy += (ty - k.y) * 4.2 * dt;
    k.vz += (targetZ - k.z) * 4.8 * dt;
    k.vx *= Math.pow(0.08, dt);
    k.vy *= Math.pow(0.08, dt);
    k.vz *= Math.pow(0.1, dt);

    k.x += k.vx * dt;
    k.y += k.vy * dt;
    k.z = Math.max(2, k.z + k.vz * dt);

    const desiredTilt = Math.atan2(k.y - k.z - hand.y, k.x - hand.x) * 0.25 + Math.sin(this.time * 2.4) * 0.14;
    k.tilt += (desiredTilt - k.tilt) * Math.min(1, dt * 6);

    // Update fluttering ribbon tail
    k.tail[0].x = k.x;
    k.tail[0].y = k.y - k.z + 4 * k.reelAmount;
    const wx = Math.cos(this.windAngle) * (20 + this.windStrength * 22);
    const wy = Math.sin(this.windAngle) * (10 + this.windStrength * 12) + 8;

    for (let i = 1; i < k.tail.length; i++) {
      const prev = k.tail[i - 1];
      const cur = k.tail[i];
      cur.x += (wx + Math.sin(this.time * 9 + i * 0.9) * 18) * dt;
      cur.y += (wy + Math.cos(this.time * 7.5 + i * 1.1) * 12) * dt;
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const segLen = 2.8 * (0.4 + 0.6 * k.reelAmount);
      if (dist > segLen) {
        cur.x = prev.x + (dx / dist) * segLen;
        cur.y = prev.y + (dy / dist) * segLen;
      }
    }
  }

  private updateCollectibles(dt: number): void {
    const p = this.player;
    for (const c of this.collectibles) {
      if (c.collected) continue;
      // Pop-out arc physics for items dropped from bushes/crates
      if (c.z > 0 || c.vz !== 0 || Math.abs(c.vx) > 0.2 || Math.abs(c.vy) > 0.2) {
        c.x = Math.max(36, Math.min(WORLD_W - 36, c.x + c.vx * dt));
        c.y = Math.max(50, Math.min(WORLD_H - 36, c.y + c.vy * dt));
        c.z += c.vz * dt;
        c.vz -= 260 * dt;
        c.vx *= Math.pow(0.18, dt);
        c.vy *= Math.pow(0.18, dt);
        if (c.z <= 0) {
          c.z = 0;
          if (Math.abs(c.vz) > 25) {
            c.vz = -c.vz * 0.35;
          } else {
            c.vz = 0;
            c.vx = 0;
            c.vy = 0;
          }
        }
      }

      if (this.phase !== 'PLAYING') continue;
      const dist = Math.hypot(c.x - p.x, c.y - p.y);
      if (dist < 14 && p.z < 14) {
        c.collected = true;
        p.celebrateTimer = c.kind === 'ribbon' ? 1.1 : 0.32;
        sound.playCollect(c.kind);
        this.spawnCollectBurst(c.x, c.y, c.kind);

        if (c.kind === 'ribbon') {
          const styleToUnlock = KITE_ORDER[c.variant % KITE_ORDER.length];
          if (!this.unlockedKites.includes(styleToUnlock)) {
            this.unlockedKites.push(styleToUnlock);
            this.player.kite.style = styleToUnlock;
            this.player.kite.active = true;
          }
          const labels: Record<KiteStyle, string> = {
            flame: 'Flame Delta',
            swallow: 'Meadow Swallow',
            pennant: 'Sun Pennant',
          };
          this.showToast(`Wind Ribbon found — ${labels[styleToUnlock]} kite unlocked`, '#ffd978');
        } else {
          const names = { berry: 'Dewberry', acorn: 'Sun Acorn', flower: 'Wildflower', pebble: 'River Pebble' };
          this.showToast(`Gathered ${names[c.kind]}`, c.kind === 'berry' ? '#ff8ba3' : c.kind === 'acorn' ? '#f0be59' : c.kind === 'pebble' ? '#9ee0e8' : '#ffe680');
        }

        if (this.isAllCollected()) {
          sound.playWindChime();
          this.spawnFireflyShower(28);
          this.showToast('You gathered every keepsake in Windmeadow!', '#ffe078');
        }

        this.saveProgress();
        this.pushHud();
      }
    }
  }

  private interactWithProp(prop: WorldProp): void {
    const p = this.player;
    p.interactTimer = 0.35;
    p.facingX = prop.x >= p.x ? 1 : -1;
    prop.shakeTimer = 0.55;

    switch (prop.kind) {
      case 'bush': {
        sound.playRustle();
        this.spawnLeafBurst(prop.x, prop.y - 6, 9);
        if (prop.hasBerry && !prop.active) {
          prop.hasBerry = false;
          prop.active = true;
          prop.label = 'Rustle bush';
          // Pop out a juicy dewberry!
          const ang = Math.atan2(p.y - prop.y, p.x - prop.x) + (Math.random() - 0.5) * 0.5;
          this.collectibles.push({
            id: `berry-${prop.id}`,
            kind: 'berry',
            x: prop.x,
            y: prop.y - 4,
            z: 8,
            vx: Math.cos(ang) * 42,
            vy: Math.sin(ang) * 32,
            vz: 95,
            bobPhase: Math.random() * Math.PI * 2,
            collected: false,
            spawnedFromProp: true,
            variant: 0,
          });
          this.saveProgress();
        }
        break;
      }

      case 'campfire': {
        if (!prop.active) {
          prop.active = true;
          prop.label = 'Warm hands';
          sound.playFireIgnite();
          this.spawnSparkBurst(prop.x, prop.y - 6, 16);
          this.showToast('The campfire crackles warmly', '#ffb35c');
          this.saveProgress();
        } else {
          p.warmthTimer = 2.0;
          sound.playFireIgnite();
          this.spawnSparkBurst(prop.x, prop.y - 6, 12);
          this.spawnHeart(p.x, p.y - 20);
          this.showToast('Cozy and warm', '#ffd27d');
        }
        break;
      }

      case 'lantern': {
        if (!prop.active) {
          prop.active = true;
          prop.label = undefined;
          sound.playFireIgnite();
          this.spawnSparkBurst(prop.x, prop.y - 12, 14);
          const litCount = this.props.filter((pr) => pr.kind === 'lantern' && pr.active).length;
          if (litCount >= this.totals.lanterns) {
            sound.playWindChime();
            this.spawnFireflyShower(36);
            this.showToast('All 4 stone lanterns lit — fireflies awaken!', '#ffe078');
          } else {
            this.showToast(`Lantern lit (${litCount} of ${this.totals.lanterns})`, '#ffd978');
          }
          this.saveProgress();
        }
        break;
      }

      case 'weathervane': {
        this.targetWindAngle += Math.PI / 3;
        this.windStrength = 0.92;
        sound.playWindChime();
        this.spawnLeafBurst(prop.x, prop.y - 24, 10);
        const dirs = ['East', 'Southeast', 'Southwest', 'West', 'Northwest', 'Northeast'];
        const norm = (((this.targetWindAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
        const idx = Math.round((norm / (Math.PI * 2)) * 6) % 6;
        this.showToast(`Breeze shifts ${dirs[idx]}`, '#9ee0ff');
        break;
      }

      case 'bell': {
        sound.playBell();
        this.bellWaveTimer = 1.4;
        this.bellWaveOrigin = { x: prop.x, y: prop.y - 18 };
        this.spawnSparkBurst(prop.x, prop.y - 20, 12);
        // Make nearby butterflies scatter & critters perk up
        for (const c of this.critters) {
          if (c.kind === 'butterfly') c.vx += Math.cos(Math.random() * 6.28) * 28;
        }
        this.showToast('A clear chime echoes across the valley', '#ffe699');
        break;
      }

      case 'crate': {
        if (!prop.active) {
          prop.active = true;
          prop.label = undefined;
          sound.playRustle();
          sound.playCollect('berry');
          this.spawnCollectBurst(prop.x, prop.y - 6, 'acorn');
          this.showToast('You popped open a wooden crate', '#e6b873');
          this.saveProgress();
        }
        break;
      }

      case 'signpost': {
        sound.playRustle();
        if (prop.note) {
          this.showToast(prop.note, '#f5e6c4');
        }
        break;
      }

      case 'skipspot': {
        sound.playSkip(0);
        const dirX = prop.variant === 0 ? 1 : -1;
        this.stoneSkips.push({
          x: prop.x + dirX * 6,
          y: prop.y,
          vx: dirX * 72,
          vy: (Math.random() - 0.5) * 14,
          z: 8,
          vz: 48,
          bounces: 0,
          maxBounces: 3 + Math.floor(Math.random() * 2),
        });
        break;
      }

      case 'mushroom': {
        this.bounceOnMushroom(prop);
        break;
      }

      case 'bench': {
        sound.playWindChime();
        this.spawnHeart(p.x, p.y - 20);
        this.showToast(prop.variant === 0 ? 'Listening to the quiet pines' : 'Watching the pond shimmer', '#d8f0c8');
        break;
      }

      case 'well': {
        sound.playSkip(1);
        this.spawnSparkBurst(prop.x, prop.y - 12, 10);
        this.trails.push({
          x: prop.x,
          y: prop.y - 8,
          age: 0,
          maxAge: 1.5,
          dirX: 1,
          dirY: 0,
          kind: 'ring',
          radius: 4,
        });
        this.showToast('Your wish drifts down to the water', '#9ee0e8');
        break;
      }
    }

    this.pushHud();
  }

  private bounceOnMushroom(prop: WorldProp): void {
    const p = this.player;
    prop.shakeTimer = 0.6;
    p.vz = 158;
    p.z = 2;
    p.bounceLock = 0.45;
    if (p.kite.active) {
      p.kite.vz += 55;
    }
    sound.playBounce();
    this.spawnDustBurst(prop.x, prop.y - 6, 8, '#fff0d6');
  }

  private updateProps(dt: number): void {
    for (const pr of this.props) {
      if (pr.shakeTimer > 0) pr.shakeTimer = Math.max(0, pr.shakeTimer - dt);
      if (pr.kind === 'campfire' && pr.active && Math.random() < dt * 7) {
        this.particles.push({
          x: pr.x + (Math.random() - 0.5) * 6,
          y: pr.y - 7,
          z: 4,
          vx: Math.cos(this.windAngle) * (8 + this.windStrength * 14),
          vy: Math.sin(this.windAngle) * 5 - 10,
          vz: 16 + Math.random() * 14,
          life: 0,
          maxLife: 1.1 + Math.random() * 0.6,
          color: Math.random() < 0.35 ? '#ffb84d' : 'rgba(235, 232, 224, 0.55)',
          size: Math.random() < 0.35 ? 1 : 2,
          gravity: -6,
          kind: 'smoke',
        });
      }
      if (pr.kind === 'lantern' && pr.active && Math.random() < dt * 2.2) {
        this.particles.push({
          x: pr.x + (Math.random() - 0.5) * 14,
          y: pr.y - 10 + (Math.random() - 0.5) * 10,
          z: 4 + Math.random() * 8,
          vx: (Math.random() - 0.5) * 8,
          vy: -4 - Math.random() * 6,
          vz: 4,
          life: 0,
          maxLife: 1.8 + Math.random() * 1.2,
          color: '#ffe678',
          size: 1,
          gravity: 0,
          kind: 'firefly',
        });
      }
    }
  }

  private updateCritters(dt: number): void {
    const p = this.player;
    for (const c of this.critters) {
      c.phase += dt;
      if (c.kind === 'butterfly') {
        const dx = c.x - p.x;
        const dy = c.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d < 34 && d > 0.1) {
          c.vx += (dx / d) * 32 * dt;
          c.vy += (dy / d) * 24 * dt;
        } else {
          c.vx += ((c.homeX - c.x) * 0.4 + Math.cos(this.windAngle) * 10 + Math.sin(this.time * 2 + c.phase) * 16) * dt;
          c.vy += ((c.homeY - c.y) * 0.4 + Math.cos(this.time * 1.7 + c.phase) * 12) * dt;
        }
        c.vx *= Math.pow(0.28, dt);
        c.vy *= Math.pow(0.28, dt);
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.z = 11 + Math.sin(this.time * 4 + c.phase) * 4;
        continue;
      }

      if (c.kind === 'bird') {
        const distP = Math.hypot(c.x - p.x, c.y - p.y);
        if (c.state !== 'flee' && distP < 42) {
          c.state = 'flee';
          c.vx = (c.x >= p.x ? 1 : -1) * 58;
          c.vy = -38;
          c.vz = 50;
          c.timer = 2.6;
          sound.playBirdChirp();
        } else if (c.state === 'flee') {
          c.x += c.vx * dt;
          c.y += c.vy * dt;
          c.z += c.vz * dt;
          c.vz -= 22 * dt;
          c.facing = c.vx >= 0 ? 1 : -1;
          c.timer -= dt;
          if (c.timer <= 0 && distP > 85) {
            c.x = c.homeX;
            c.y = c.homeY;
            c.z = 6;
            c.vx = 0;
            c.vy = 0;
            c.vz = 0;
            c.state = 'idle';
          }
        }
        continue;
      }

      // Cute hopping bunny
      const distP = Math.hypot(c.x - p.x, c.y - p.y);
      c.timer -= dt;
      if (distP < 38 && c.state !== 'flee') {
        c.state = 'flee';
        const ang = Math.atan2(c.y - p.y, c.x - p.x);
        c.vx = Math.cos(ang) * 46;
        c.vy = Math.sin(ang) * 32;
        c.vz = 58;
        c.facing = c.vx >= 0 ? 1 : -1;
        c.timer = 0.7;
      } else if (c.timer <= 0 && c.z <= 0) {
        c.state = 'hop';
        const ang = Math.atan2(c.homeY - c.y, c.homeX - c.x) + (Math.random() - 0.5) * 1.4;
        const speed = 18 + Math.random() * 14;
        c.vx = Math.cos(ang) * speed;
        c.vy = Math.sin(ang) * speed;
        c.vz = 42;
        c.facing = c.vx >= 0 ? 1 : -1;
        c.timer = 1.6 + Math.random() * 2.4;
      }

      if (c.z > 0 || c.vz > 0) {
        const nx = c.x + c.vx * dt;
        const ny = c.y + c.vy * dt;
        if (!isInWater(nx, ny)) {
          c.x = Math.max(40, Math.min(WORLD_W - 40, nx));
          c.y = Math.max(60, Math.min(WORLD_H - 40, ny));
        }
        c.z += c.vz * dt;
        c.vz -= 185 * dt;
        if (c.z <= 0) {
          c.z = 0;
          c.vz = 0;
          c.vx = 0;
          c.vy = 0;
          c.state = 'idle';
        }
      }
    }
  }

  private updateStoneSkips(dt: number): void {
    for (let i = this.stoneSkips.length - 1; i >= 0; i--) {
      const s = this.stoneSkips[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vz -= 220 * dt;
      if (s.z <= 0) {
        s.z = 0;
        s.bounces++;
        this.trails.push({
          x: s.x,
          y: s.y,
          age: 0,
          maxAge: 1.4,
          dirX: 1,
          dirY: 0,
          kind: 'ripple',
          radius: 3,
        });
        sound.playSkip(s.bounces);
        if (s.bounces >= s.maxBounces) {
          this.stoneSkips.splice(i, 1);
        } else {
          s.vz = 36 - s.bounces * 6;
          s.vx *= 0.82;
        }
      }
    }
  }

  private updateTrails(dt: number): void {
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const tr = this.trails[i];
      tr.age += dt;
      if (tr.kind === 'ripple' || tr.kind === 'ring') {
        tr.radius += dt * (tr.kind === 'ring' ? 18 : 11);
      }
      if (tr.age >= tr.maxAge) {
        this.trails.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      pt.vz -= pt.gravity * dt;
      if (pt.z < 0 && pt.gravity > 0) {
        pt.z = 0;
        pt.vx *= 0.5;
        pt.vy *= 0.5;
      }
    }
  }

  private updateAmbientMotes(dt: number): void {
    const wx = Math.cos(this.windAngle) * (16 + this.windStrength * 22);
    const wy = Math.sin(this.windAngle) * (7 + this.windStrength * 10);
    for (const m of this.ambientMotes) {
      m.x += wx * m.speed * dt + Math.sin(this.time * 1.4 + m.phase) * 4 * dt;
      m.y += wy * m.speed * dt + Math.cos(this.time * 1.1 + m.phase) * 3 * dt;
      if (m.x < -10) m.x = WORLD_W + 10;
      if (m.x > WORLD_W + 10) m.x = -10;
      if (m.y < -10) m.y = WORLD_H + 10;
      if (m.y > WORLD_H + 10) m.y = -10;
    }
  }

  private updateClouds(dt: number): void {
    for (const cl of this.clouds) {
      cl.x += (10 + this.windStrength * 8) * cl.speedMul * dt;
      if (cl.x - cl.rx > WORLD_W + 40) cl.x = -cl.rx - 40;
    }
  }

  private updateCamera(dt: number): void {
    const leadX = this.player.vx * 0.18;
    const leadY = this.player.vy * 0.16 - 8;
    const targetX = this.player.x + leadX - this.viewW / 2;
    const targetY = this.player.y + leadY - this.viewH / 2;
    this.camX += (targetX - this.camX) * Math.min(1, dt * 4.8);
    this.camY += (targetY - this.camY) * Math.min(1, dt * 4.8);
    this.clampCamera();
  }

  private clampCamera(): void {
    if (this.viewW >= WORLD_W) {
      this.camX = (WORLD_W - this.viewW) / 2;
    } else {
      this.camX = Math.max(0, Math.min(WORLD_W - this.viewW, this.camX));
    }
    if (this.viewH >= WORLD_H) {
      this.camY = (WORLD_H - this.viewH) / 2;
    } else {
      this.camY = Math.max(0, Math.min(WORLD_H - this.viewH, this.camY));
    }
  }

  // ---- Particle Bursts ----
  private spawnDustBurst(x: number, y: number, count: number, color: string): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 12 + Math.random() * 18;
      this.particles.push({
        x, y, z: 1,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.6,
        vz: 18 + Math.random() * 18,
        life: 0, maxLife: 0.35 + Math.random() * 0.25,
        color, size: 1, gravity: 75, kind: 'dust',
      });
    }
  }

  private spawnLeafBurst(x: number, y: number, count: number): void {
    const cols = ['#5cb04b', '#87d45f', '#3d8038', '#ffe066'];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 16 + Math.random() * 28;
      this.particles.push({
        x, y, z: 8,
        vx: Math.cos(a) * spd + Math.cos(this.windAngle) * 14,
        vy: Math.sin(a) * spd * 0.6,
        vz: 38 + Math.random() * 30,
        life: 0, maxLife: 0.7 + Math.random() * 0.5,
        color: cols[i % cols.length], size: 2, gravity: 65, kind: 'leaf',
      });
    }
  }

  private spawnSparkBurst(x: number, y: number, count: number): void {
    const cols = ['#ffd452', '#ff8c42', '#fff3b8'];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 14 + Math.random() * 24;
      this.particles.push({
        x, y, z: 4,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.6,
        vz: 34 + Math.random() * 36,
        life: 0, maxLife: 0.45 + Math.random() * 0.4,
        color: cols[i % cols.length], size: 1, gravity: 50, kind: 'spark',
      });
    }
  }

  private spawnCollectBurst(x: number, y: number, kind: Collectible['kind']): void {
    const palettes = {
      berry: ['#ff5978', '#ffc4d1', '#69c255'],
      acorn: ['#e39e44', '#ffd978', '#8a5d36'],
      flower: ['#ffe066', '#9fd6ff', '#ff9ebb'],
      pebble: ['#9ad4dc', '#e6fcff', '#5c8f99'],
      ribbon: ['#ffd452', '#e85a3c', '#85d1f2', '#fff8e0'],
    };
    const cols = palettes[kind];
    const count = kind === 'ribbon' ? 22 : 11;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 18 + Math.random() * 34;
      this.particles.push({
        x, y, z: 5,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.65,
        vz: 42 + Math.random() * 38,
        life: 0, maxLife: 0.55 + Math.random() * 0.35,
        color: cols[i % cols.length], size: kind === 'ribbon' ? 2 : 1, gravity: 80, kind: 'confetti',
      });
    }
  }

  private spawnFireflyShower(count: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: this.player.x + (Math.random() - 0.5) * 140,
        y: this.player.y + (Math.random() - 0.5) * 90,
        z: 4 + Math.random() * 14,
        vx: (Math.random() - 0.5) * 16,
        vy: (Math.random() - 0.5) * 12,
        vz: 14 + Math.random() * 18,
        life: 0,
        maxLife: 2.8 + Math.random() * 1.8,
        color: '#ffe878',
        size: 1,
        gravity: -4,
        kind: 'firefly',
      });
    }
  }

  private spawnHeart(x: number, y: number): void {
    this.particles.push({
      x, y, z: 2,
      vx: 0, vy: -8, vz: 20,
      life: 0, maxLife: 1.0,
      color: '#ff7b9c', size: 2, gravity: -4, kind: 'heart',
    });
  }

  // ---- Crisp Pixel-Art Rendering ----
  private render(): void {
    const b = this.bctx;
    const cx = Math.round(this.camX);
    const cy = Math.round(this.camY);

    b.fillStyle = '#336634';
    b.fillRect(0, 0, this.viewW, this.viewH);

    b.save();
    b.translate(-cx, -cy);

    // 1. Cached lush green terrain, winding brook, paths, bridge
    b.drawImage(this.terrainCanvas, 0, 0);

    // 2. Animated water shimmer lines & lily pads
    this.renderWaterDetails(b, cx, cy);

    // 3. Soft footprint trails & water ripples
    for (const tr of this.trails) {
      const alpha = Math.max(0, 1 - tr.age / tr.maxAge);
      if (tr.kind === 'footstep') {
        b.fillStyle = `rgba(38, 72, 34, ${alpha * 0.36})`;
        b.fillRect(Math.round(tr.x - 1), Math.round(tr.y), 2, 1);
        b.fillRect(Math.round(tr.x + 1), Math.round(tr.y + 1), 1, 1);
      } else {
        b.strokeStyle = `rgba(225, 250, 255, ${alpha * 0.72})`;
        b.lineWidth = 1;
        b.beginPath();
        b.ellipse(Math.round(tr.x), Math.round(tr.y), tr.radius, tr.radius * 0.55, 0, 0, Math.PI * 2);
        b.stroke();
      }
    }

    // 4. Subtle click-to-walk destination ring
    if (this.clickMarker) {
      const a = Math.max(0, this.clickMarker.timer / 0.65);
      const r = 3 + (1 - a) * 6;
      b.strokeStyle = `rgba(255, 245, 195, ${a * 0.8})`;
      b.lineWidth = 1;
      b.beginPath();
      b.ellipse(Math.round(this.clickMarker.x), Math.round(this.clickMarker.y), r, r * 0.55, 0, 0, Math.PI * 2);
      b.stroke();
    }

    // 5. Bell echo sound-wave ring
    if (this.bellWaveTimer > 0) {
      const prog = 1 - this.bellWaveTimer / 1.4;
      const r = 10 + prog * 150;
      b.strokeStyle = `rgba(255, 238, 168, ${(1 - prog) * 0.55})`;
      b.lineWidth = 1;
      b.beginPath();
      b.ellipse(this.bellWaveOrigin.x, this.bellWaveOrigin.y + 16, r, r * 0.65, 0, 0, Math.PI * 2);
      b.stroke();
    }

    // 6. Swaying grass tufts & tiny meadow blossoms
    const windCos = Math.cos(this.windAngle);
    for (const g of this.grass) {
      if (g.x < cx - 8 || g.x > cx + this.viewW + 8 || g.y < cy - 8 || g.y > cy + this.viewH + 8) continue;
      const sway = Math.round(
        Math.sin(this.time * 2.4 + g.phase + g.x * 0.04) * (1.2 + this.windStrength * 1.1) * windCos +
          g.bend,
      );
      b.fillStyle = g.color;
      b.fillRect(g.x, g.y - 2, 1, 2);
      b.fillRect(g.x + sway, g.y - g.height, 1, g.height - 1);
      if (g.flowerColor) {
        b.fillStyle = g.flowerColor;
        b.fillRect(g.x + sway, g.y - g.height - 1, 2, 2);
      }
    }

    // 7. Depth-sorted world drawables (props, collectibles, critters, little dude!)
    const drawList: Array<{ y: number; draw: () => void }> = [];
    for (const pr of this.props) {
      if (pr.x < cx - 40 || pr.x > cx + this.viewW + 40 || pr.y < cy - 60 || pr.y > cy + this.viewH + 60) continue;
      const isNear = this.nearbyProp?.id === pr.id && this.phase === 'PLAYING';
      drawList.push({
        y: pr.y,
        draw: () => drawProp(b, pr, this.time, this.windAngle, this.windStrength, isNear),
      });
    }
    for (const c of this.collectibles) {
      if (c.collected) continue;
      drawList.push({
        y: c.y,
        draw: () => drawCollectible(b, c, this.time),
      });
    }
    for (const cr of this.critters) {
      drawList.push({
        y: cr.y + (cr.kind === 'butterfly' ? 8 : 0),
        draw: () => drawCritter(b, cr, this.time),
      });
    }
    drawList.push({
      y: this.player.y,
      draw: () => drawPlayer(b, this.player, this.time),
    });

    drawList.sort((a, bItem) => a.y - bItem.y);
    for (const item of drawList) item.draw();

    // 8. Flying skipped stones
    for (const s of this.stoneSkips) {
      b.fillStyle = '#d4f2f7';
      b.fillRect(Math.round(s.x - 1), Math.round(s.y - s.z - 1), 3, 2);
    }

    // 9. Kite & dotted pixel string rendered high above the canopy!
    drawKiteAndString(b, this.player, this.time);

    // 10. Active burst particles
    for (const pt of this.particles) {
      const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
      b.globalAlpha = pt.kind === 'firefly' ? 0.5 + 0.5 * Math.sin(this.time * 12 + pt.x) : alpha;
      b.fillStyle = pt.color;
      b.fillRect(Math.round(pt.x), Math.round(pt.y - pt.z), pt.size, pt.size);
    }
    b.globalAlpha = 1;

    // 11. Floating dandelion fluff / pollen motes (or fireflies at dusk!)
    const allLanternsLit = this.props.filter((pr) => pr.kind === 'lantern' && pr.active).length >= this.totals.lanterns;
    for (const m of this.ambientMotes) {
      if (m.x < cx - 6 || m.x > cx + this.viewW + 6 || m.y < cy - 6 || m.y > cy + this.viewH + 6) continue;
      if (this.timeOfDay === 'dusk' || (allLanternsLit && Math.sin(m.phase) > 0.25)) {
        const glow = 0.4 + 0.6 * Math.sin(this.time * 4 + m.phase);
        b.fillStyle = `rgba(255, 232, 110, ${glow})`;
        b.fillRect(Math.round(m.x), Math.round(m.y - m.z), m.size, m.size);
      } else {
        b.fillStyle = 'rgba(255, 252, 235, 0.72)';
        b.fillRect(Math.round(m.x), Math.round(m.y - m.z), m.size, m.size);
      }
    }

    // 12. Drifting soft cloud shadows across the meadow
    for (const cl of this.clouds) {
      b.fillStyle = `rgba(18, 46, 26, ${cl.alpha})`;
      b.beginPath();
      b.ellipse(Math.round(cl.x), Math.round(cl.y), cl.rx, cl.ry, -0.15, 0, Math.PI * 2);
      b.fill();
    }

    // 13. In-world crisp interaction prompt above nearby prop
    if (this.nearbyProp && this.nearbyProp.label && this.phase === 'PLAYING') {
      const prefix = this.isTouchDevice ? 'Tap' : 'E';
      drawWorldPrompt(b, this.nearbyProp.x, this.nearbyProp.y, `${prefix} · ${this.nearbyProp.label}`, this.time);
    }

    b.restore();

    // 14. Time-of-day atmospheric color grading & soft diagonal sunlight shafts
    if (this.timeOfDay === 'golden') {
      b.fillStyle = 'rgba(255, 178, 72, 0.14)';
      b.fillRect(0, 0, this.viewW, this.viewH);
    } else if (this.timeOfDay === 'dusk') {
      b.fillStyle = 'rgba(20, 38, 68, 0.34)';
      b.fillRect(0, 0, this.viewW, this.viewH);
    }

    if (this.timeOfDay !== 'dusk') {
      b.save();
      b.fillStyle = this.timeOfDay === 'golden' ? 'rgba(255, 224, 150, 0.085)' : 'rgba(255, 250, 210, 0.055)';
      for (let i = 0; i < 3; i++) {
        const sx = ((i * 150 + this.time * 4) % (this.viewW + 180)) - 90;
        b.beginPath();
        b.moveTo(sx, 0);
        b.lineTo(sx + 48, 0);
        b.lineTo(sx - 44, this.viewH);
        b.lineTo(sx - 92, this.viewH);
        b.closePath();
        b.fill();
      }
      b.restore();
    }

    // Subtle soft edge vignette to frame the lush meadow warmly
    const grad = b.createRadialGradient(
      this.viewW * 0.5, this.viewH * 0.5, this.viewH * 0.35,
      this.viewW * 0.5, this.viewH * 0.5, Math.max(this.viewW, this.viewH) * 0.72,
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, this.timeOfDay === 'dusk' ? 'rgba(8, 16, 28, 0.42)' : 'rgba(18, 42, 22, 0.24)');
    b.fillStyle = grad;
    b.fillRect(0, 0, this.viewW, this.viewH);

    // Upscale low-res pixel buffer sharply onto display canvas!
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.drawImage(this.buffer, 0, 0, this.canvas.width, this.canvas.height);
  }

  private renderWaterDetails(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
    const startY = Math.max(0, Math.floor(cy / 8) * 8);
    const endY = Math.min(WORLD_H, cy + this.viewH + 12);
    for (let y = startY; y < endY; y += 8) {
      const scx = getStreamCenterX(y);
      const shw = getStreamHalfWidth(y);
      if (scx + shw < cx || scx - shw > cx + this.viewW) continue;
      const offset = Math.sin(this.time * 2.2 + y * 0.14) * (shw * 0.32);
      const rx1 = Math.round(scx + offset - 3);
      if (!isOnBridge(rx1, y) && !isOnBridge(rx1 + 6, y)) {
        ctx.fillStyle = 'rgba(218, 248, 255, 0.45)';
        ctx.fillRect(rx1, y, 6, 1);
      }
      if ((y / 8) % 2 === 0) {
        const rx2 = Math.round(scx - offset * 0.7 - 2);
        if (!isOnBridge(rx2, y + 4) && !isOnBridge(rx2 + 4, y + 4)) {
          ctx.fillStyle = 'rgba(165, 232, 245, 0.32)';
          ctx.fillRect(rx2, y + 4, 4, 1);
        }
      }
    }

    // Floating lily pads with occasional pink lotus pixel
    for (const lp of LILY_PADS) {
      const bob = Math.sin(this.time * 2.1 + lp.x * 0.1) * 0.6;
      const lx = Math.round(lp.x);
      const ly = Math.round(lp.y + bob);
      ctx.fillStyle = '#2d7a42';
      ctx.fillRect(lx - lp.r, ly - 3, lp.r * 2, 6);
      ctx.fillStyle = '#4da653';
      ctx.fillRect(lx - lp.r + 1, ly - 2, lp.r * 2 - 2, 4);
      ctx.fillStyle = '#2d7a94'; // notch
      ctx.fillRect(lx + 1, ly - 1, lp.r - 1, 1);
      if (lp.flower) {
        ctx.fillStyle = '#ffb3c6';
        ctx.fillRect(lx - 2, ly - 3, 3, 2);
        ctx.fillStyle = '#fff3b8';
        ctx.fillRect(lx - 1, ly - 3, 1, 1);
      }
    }
  }

  // ---- Helpers & Persistence ----
  private getCounts(): CollectionCounts {
    const counts: CollectionCounts = { berry: 0, acorn: 0, flower: 0, pebble: 0, ribbon: 0 };
    for (const c of this.collectibles) {
      if (c.collected) counts[c.kind]++;
    }
    return counts;
  }

  private isAllCollected(): boolean {
    const counts = this.getCounts();
    return (
      counts.berry >= this.totals.berry &&
      counts.acorn >= this.totals.acorn &&
      counts.flower >= this.totals.flower &&
      counts.pebble >= this.totals.pebble &&
      counts.ribbon >= this.totals.ribbon
    );
  }

  private showToast(text: string, accent: string): void {
    this.toastCounter++;
    this.toast = { id: this.toastCounter, text, accent, timer: 3.1 };
    this.pushHud();
  }

  private saveProgress(): void {
    try {
      const data: SaveData = {
        collectedIds: this.collectibles.filter((c) => c.collected).map((c) => c.id),
        activePropIds: this.props.filter((pr) => pr.active).map((pr) => pr.id),
        unlockedKites: this.unlockedKites,
        kiteStyle: this.player.kite.style,
        kiteActive: this.player.kite.active,
        timeOfDay: this.timeOfDay,
        muted: sound.isMuted(),
        stepsTaken: this.stepsTaken,
        playerX: Math.round(this.player.x),
        playerY: Math.round(this.player.y),
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      // ignore storage quota errors
    }
  }

  private pushHud(): void {
    this.onHudUpdate({
      phase: this.phase,
      counts: this.getCounts(),
      totals: this.totals,
      lanternsLit: this.props.filter((pr) => pr.kind === 'lantern' && pr.active).length,
      campfireLit: !!this.props.find((pr) => pr.kind === 'campfire')?.active,
      kiteActive: this.player.kite.active,
      kiteStyle: this.player.kite.style,
      unlockedKites: [...this.unlockedKites],
      windAngle: this.windAngle,
      windStrength: this.windStrength,
      timeOfDay: this.timeOfDay,
      muted: sound.isMuted(),
      nearbyPrompt: this.nearbyProp?.label ?? null,
      toast: this.toast ? { id: this.toast.id, text: this.toast.text, accent: this.toast.accent } : null,
      allCollected: this.isAllCollected(),
      stepsTaken: this.stepsTaken,
      isTouchDevice: this.isTouchDevice,
    });
  }
}
