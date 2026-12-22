import type { Collectible, Critter, KiteStyle, Player, WorldProp } from './types';

// Crisp integer pixel rectangle helper
function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

// Stepped pixel line (gives authentic isometric pixel-art kite string!)
export function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  dashed = false,
): void {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  let step = 0;

  ctx.fillStyle = color;
  while (true) {
    if (!dashed || step % 2 === 0) {
      ctx.fillRect(ix0, iy0, 1, 1);
    }
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
    step++;
    if (step > 400) break;
  }
}

export function drawShadowEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  alpha = 0.24,
): void {
  ctx.fillStyle = `rgba(18, 40, 22, ${alpha})`;
  const rxi = Math.round(rx);
  const ryi = Math.round(ry);
  for (let dy = -ryi; dy <= ryi; dy++) {
    const t = dy / (ryi || 1);
    const hw = Math.round(rxi * Math.sqrt(Math.max(0, 1 - t * t)));
    if (hw > 0) {
      ctx.fillRect(Math.round(cx - hw), Math.round(cy + dy), hw * 2, 1);
    }
  }
}

// ---------- THE LITTLE DUDE (Inspired by reference ice explorers!) ----------
export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  p: Player,
  time: number,
): void {
  const x = Math.round(p.x);
  const y = Math.round(p.y);
  const z = Math.round(p.z);
  const moving = Math.hypot(p.vx, p.vy) > 6;
  const flip = p.facingX < -0.15 ? -1 : 1;
  const facingBack = p.facingY < -0.55;
  const bob = moving ? Math.round(Math.abs(Math.sin(p.walkPhase)) * 1.6) : Math.round(Math.sin(time * 2.8) * 0.45);
  const crouch = p.crouching || p.interactTimer > 0.05 ? 2 : 0;
  const step = moving ? Math.sin(p.walkPhase) : 0;
  const celebrate = p.celebrateTimer > 0;
  const blink = p.blinkTimer < 0.12 && !facingBack;

  // Crisp grounded oblique shadow (shrinks slightly when jumping!)
  const sScale = Math.max(0.55, 1 - z * 0.025);
  drawShadowEllipse(ctx, x + 2, y + 1, 6 * sScale, 3 * sScale, 0.28);

  const by = y - z + crouch - bob;

  // Trailing fluttering golden scarf tail (behind body)
  for (let i = p.scarf.length - 1; i >= 1; i--) {
    const seg = p.scarf[i];
    const sz = i === p.scarf.length - 1 ? 2 : 3;
    px(ctx, seg.x - 1, seg.y - 1, sz, 2, i % 2 === 0 ? '#f5cf6b' : '#e09a2b');
  }

  ctx.save();
  ctx.translate(x, by);
  ctx.scale(flip, 1);

  // Backpack (behind coat when facing right/front)
  if (!facingBack) {
    px(ctx, -6, -10, 3, 5, '#8a562d');
    px(ctx, -6, -10, 3, 1, '#a96d3c');
    px(ctx, -5, -8, 1, 1, '#e6b85c'); // tiny brass buckle
  }

  // Boots / legs
  const leftFootY = step > 0.25 ? -3 : -2;
  const rightFootY = step < -0.25 ? -3 : -2;
  px(ctx, -3, leftFootY, 3, 2, '#2a2422');
  px(ctx, 1, rightFootY, 3, 2, '#2a2422');
  // Boot toes highlight
  px(ctx, -2, leftFootY, 2, 1, '#433834');
  px(ctx, 2, rightFootY, 2, 1, '#433834');

  // Cozy charcoal-slate hooded explorer coat
  const coatDark = '#33404c';
  const coatMid = '#485866';
  const coatLight = '#627484';
  const coatTrim = '#d9cfb8';

  px(ctx, -4, -10, 8, 7, coatDark);
  px(ctx, -3, -9, 6, 5, coatMid);
  px(ctx, -2, -9, 2, 5, coatLight); // sunlit left edge
  // Warm fur/cream bottom hem (echoes the trim on the little dudes!)
  px(ctx, -4, -4, 8, 1, coatTrim);

  // Arms
  if (celebrate) {
    // Both arms raised joyfully!
    px(ctx, -6, -13, 2, 4, coatMid);
    px(ctx, 4, -13, 2, 4, coatMid);
    px(ctx, -6, -14, 2, 1, '#f0d2b6');
    px(ctx, 4, -14, 2, 1, '#f0d2b6');
  } else if (p.crouching || p.interactTimer > 0) {
    // Reaching out/down to inspect or gather
    px(ctx, 3, -7, 3, 2, coatMid);
    px(ctx, 5, -7, 2, 2, '#f0d2b6');
  } else if (p.kite.active && p.kite.reelAmount > 0.15) {
    // Holding kite string up forward!
    px(ctx, -5, -8, 2, 4, coatDark);
    px(ctx, 3, -10, 3, 2, coatMid);
    px(ctx, 5, -11, 2, 2, '#f0d2b6');
  } else {
    const armSwing = Math.round(step * 1.4);
    px(ctx, -5, -8 + armSwing, 2, 4, coatDark);
    px(ctx, 3, -8 - armSwing, 2, 4, coatMid);
    px(ctx, -5, -5 + armSwing, 2, 1, '#d8b292');
    px(ctx, 3, -5 - armSwing, 2, 1, '#f0d2b6');
  }

  // Golden-amber knit scarf wrapped snugly around neck
  px(ctx, -4, -11, 8, 2, '#e09a2b');
  px(ctx, -3, -11, 6, 1, '#f7d674');
  px(ctx, 1, -9, 2, 2, '#f0b844'); // knot flap

  // Head
  px(ctx, -3, -16, 7, 5, facingBack ? '#485866' : '#f2d4b8');
  if (!facingBack) {
    // Subtle cheek blush
    px(ctx, -2, -13, 1, 1, '#e6a595');
    px(ctx, 3, -13, 1, 1, '#e6a595');
    // Expressive dark dot eyes (with cute blink)
    if (blink) {
      px(ctx, -1, -13, 1, 1, '#8c6e58');
      px(ctx, 2, -13, 1, 1, '#8c6e58');
    } else {
      px(ctx, -1, -14, 1, 2, '#231f1e');
      px(ctx, 2, -14, 1, 2, '#231f1e');
    }
  }

  // Cozy knit beanie / hood with warm rust-orange pom & rim (distinct silhouette!)
  px(ctx, -4, -18, 9, 3, '#3c4854');
  px(ctx, -3, -19, 7, 2, '#51606e');
  px(ctx, -2, -19, 3, 1, '#6d7f8f'); // crown highlight
  px(ctx, -4, -16, 9, 1, '#d47442'); // warm terracotta beanie band
  px(ctx, -1, -20, 2, 1, '#f5cf6b'); // tiny golden pom-pom!

  // Backpack visible on back when facing north
  if (facingBack) {
    px(ctx, -3, -10, 6, 6, '#7a4a26');
    px(ctx, -3, -10, 6, 2, '#9e6537');
    px(ctx, -1, -7, 2, 1, '#f2c85b');
  }

  ctx.restore();
}

export function getPlayerHandWorld(p: Player): { x: number; y: number } {
  const flip = p.facingX < -0.15 ? -1 : 1;
  const bob = Math.hypot(p.vx, p.vy) > 6 ? Math.round(Math.abs(Math.sin(p.walkPhase)) * 1.6) : 0;
  return {
    x: p.x + flip * 6,
    y: p.y - p.z - 11 - bob,
  };
}

// ---------- COLORFUL PIXEL KITES (3 Styles!) ----------
const KITE_PALETTES: Record<KiteStyle, { main: string; sub: string; trim: string; tail: string[] }> = {
  flame: {
    main: '#e85a3c',
    sub: '#fff0d6',
    trim: '#3a4a5a',
    tail: ['#e85a3c', '#f5c556', '#fff0d6', '#4aa8a8'],
  },
  swallow: {
    main: '#3b8ec4',
    sub: '#e8f5ff',
    trim: '#28455c',
    tail: ['#3b8ec4', '#85d1f2', '#fff5d6', '#3b8ec4'],
  },
  pennant: {
    main: '#e8a838',
    sub: '#fff8e0',
    trim: '#8a4c28',
    tail: ['#e8a838', '#e86f51', '#7ab859', '#fff8e0'],
  },
};

export function drawKiteAndString(
  ctx: CanvasRenderingContext2D,
  p: Player,
  time: number,
): void {
  if (!p.kite.active && p.kite.reelAmount <= 0.04) return;
  const hand = getPlayerHandWorld(p);
  const kx = Math.round(p.kite.x);
  const ky = Math.round(p.kite.y - p.kite.z);
  const pal = KITE_PALETTES[p.kite.style];

  // Ground shadow directly under the kite
  drawShadowEllipse(ctx, p.kite.x + 8, p.kite.y + 4, 5 * p.kite.reelAmount, 2.5 * p.kite.reelAmount, 0.14);

  // Subtle curved catenary pixel string (dashed crisp pixels like the screenshot!)
  const sag = 8 + Math.sin(time * 2.5) * 2;
  const midX = (hand.x + kx) * 0.5;
  const midY = (hand.y + ky) * 0.5 + sag * p.kite.reelAmount;
  drawPixelLine(ctx, hand.x, hand.y, midX, midY, 'rgba(248, 250, 245, 0.78)', true);
  drawPixelLine(ctx, midX, midY, kx, ky + 1, 'rgba(248, 250, 245, 0.85)', true);

  // Fluttering segmented ribbon tail
  const tail = p.kite.tail;
  for (let i = 1; i < tail.length; i++) {
    const a = tail[i - 1];
    const b = tail[i];
    drawPixelLine(ctx, a.x, a.y, b.x, b.y, pal.tail[i % pal.tail.length], false);
    if (i % 2 === 0) {
      px(ctx, b.x - 1, b.y, 2, 1, pal.tail[(i + 1) % pal.tail.length]);
    }
  }

  // Kite diamond / swallow / pennant body
  ctx.save();
  ctx.translate(kx, ky);
  ctx.rotate(p.kite.tilt);
  const sc = 0.35 + 0.65 * p.kite.reelAmount;
  ctx.scale(sc, sc);

  if (p.kite.style === 'swallow') {
    // Winged swallowtail kite
    px(ctx, -6, -2, 12, 3, pal.main);
    px(ctx, -4, -4, 8, 2, pal.sub);
    px(ctx, -2, -5, 4, 2, pal.main);
    px(ctx, -5, 1, 3, 3, pal.sub);
    px(ctx, 2, 1, 3, 3, pal.sub);
    px(ctx, -1, -4, 2, 6, pal.trim);
    px(ctx, -6, -1, 12, 1, pal.trim);
  } else if (p.kite.style === 'pennant') {
    // Long geometric pennant kite
    px(ctx, -6, -4, 12, 3, pal.main);
    px(ctx, -5, -1, 10, 2, pal.sub);
    px(ctx, -3, 1, 6, 2, pal.main);
    px(ctx, -1, 3, 2, 2, pal.sub);
    px(ctx, -1, -5, 2, 9, pal.trim);
    px(ctx, -6, -3, 12, 1, pal.trim);
  } else {
    // Classic diamond delta kite (matches reference orange/cream/red kite!)
    px(ctx, -1, -6, 2, 2, pal.main);
    px(ctx, -3, -4, 6, 2, pal.main);
    px(ctx, -5, -2, 10, 3, pal.sub);
    px(ctx, -3, 1, 6, 2, pal.main);
    px(ctx, -1, 3, 2, 2, pal.sub);
    // Crisp cross spars
    px(ctx, 0, -6, 1, 10, pal.trim);
    px(ctx, -5, -1, 10, 1, pal.trim);
    // Bright top-left highlight pixel
    px(ctx, -2, -3, 2, 2, pal.sub);
    px(ctx, 1, -3, 2, 2, '#f5c556');
  }

  ctx.restore();
}

// ---------- PROPS (Trees, Bushes, Campfire, Lanterns, Bridge, etc.) ----------
export function drawProp(
  ctx: CanvasRenderingContext2D,
  prop: WorldProp,
  time: number,
  windAngle: number,
  windStrength: number,
  isNearby: boolean,
): void {
  const sway =
    prop.shakeTimer > 0
      ? Math.sin(time * 48) * 2.2 * prop.shakeTimer
      : Math.sin(time * 1.6 + prop.x * 0.05) * (0.6 + windStrength * 0.9) * Math.cos(windAngle);
  const x = Math.round(prop.x);
  const y = Math.round(prop.y);

  switch (prop.kind) {
    case 'oak':
      drawOakTree(ctx, x, y, sway, prop.variant);
      break;
    case 'pine':
      drawPineTree(ctx, x, y, sway, prop.variant);
      break;
    case 'birch':
      drawBirchTree(ctx, x, y, sway, prop.variant);
      break;
    case 'bush':
      drawBush(ctx, x, y, sway, !!prop.hasBerry, prop.variant, isNearby);
      break;
    case 'rock':
      drawRock(ctx, x, y, prop.variant);
      break;
    case 'campfire':
      drawCampfire(ctx, x, y, prop.active, time);
      break;
    case 'lantern':
      drawLantern(ctx, x, y, prop.active, time, isNearby);
      break;
    case 'weathervane':
      drawWeathervane(ctx, x, y, windAngle, windStrength, time, prop.shakeTimer);
      break;
    case 'bell':
      drawBellArch(ctx, x, y, prop.shakeTimer, time);
      break;
    case 'crate':
      drawCrate(ctx, x, y, prop.active, prop.shakeTimer);
      break;
    case 'signpost':
      drawSignpost(ctx, x, y, prop.variant);
      break;
    case 'mushroom':
      drawMushroom(ctx, x, y, prop.shakeTimer, prop.variant);
      break;
    case 'skipspot':
      drawSkipSpot(ctx, x, y, time, isNearby);
      break;
    case 'fence':
      drawFence(ctx, x, y, prop.variant);
      break;
    case 'stump':
      drawStump(ctx, x, y, prop.variant);
      break;
    case 'bench':
      drawBench(ctx, x, y, prop.variant);
      break;
    case 'well':
      drawWell(ctx, x, y, prop.shakeTimer);
      break;
  }
}

function drawOakTree(ctx: CanvasRenderingContext2D, x: number, y: number, sway: number, variant: number): void {
  drawShadowEllipse(ctx, x + 5, y + 2, 22, 10, 0.22);
  // Trunk
  px(ctx, x - 4, y - 16, 8, 17, '#5c3c24');
  px(ctx, x - 3, y - 15, 3, 15, '#785032');
  px(ctx, x - 5, y - 2, 2, 3, '#4b301c');
  px(ctx, x + 3, y - 2, 2, 3, '#4b301c');

  const sx = Math.round(sway);
  const dark = variant === 1 ? '#295d31' : '#265630';
  const mid = variant === 1 ? '#3c803b' : '#387a38';
  const light = variant === 1 ? '#61a847' : '#58a346';
  const hi = variant === 1 ? '#92cf5e' : '#85c956';

  // Layered chunky pixel canopy
  px(ctx, x - 20 + sx, y - 34, 40, 14, dark);
  px(ctx, x - 16 + sx, y - 44, 32, 12, dark);
  px(ctx, x - 10 + sx, y - 49, 20, 7, mid);

  px(ctx, x - 18 + sx, y - 36, 36, 12, mid);
  px(ctx, x - 14 + sx, y - 45, 27, 10, mid);

  px(ctx, x - 15 + sx, y - 41, 24, 9, light);
  px(ctx, x - 10 + sx, y - 47, 16, 6, light);
  px(ctx, x - 12 + sx, y - 44, 9, 4, hi);
  px(ctx, x - 4 + sx, y - 48, 6, 3, hi);
  px(ctx, x + 6 + sx, y - 38, 6, 4, light);
}

function drawPineTree(ctx: CanvasRenderingContext2D, x: number, y: number, sway: number, variant: number): void {
  drawShadowEllipse(ctx, x + 4, y + 2, 15, 7, 0.22);
  px(ctx, x - 3, y - 10, 6, 11, '#52341f');
  px(ctx, x - 2, y - 10, 2, 10, '#6c462b');

  const d = variant === 1 ? '#1e4b34' : '#1f4f32';
  const m = variant === 1 ? '#2d6c47' : '#2e7243';
  const l = variant === 1 ? '#4a965a' : '#4a9c55';
  const s1 = Math.round(sway * 0.6);
  const s2 = Math.round(sway);
  const s3 = Math.round(sway * 1.3);

  // Bottom tier
  px(ctx, x - 15 + s1, y - 15, 30, 8, d);
  px(ctx, x - 13 + s1, y - 18, 26, 6, m);
  px(ctx, x - 11 + s1, y - 17, 12, 3, l);
  // Middle tier
  px(ctx, x - 12 + s2, y - 27, 24, 9, d);
  px(ctx, x - 10 + s2, y - 30, 20, 7, m);
  px(ctx, x - 8 + s2, y - 29, 9, 4, l);
  // Top tier
  px(ctx, x - 8 + s3, y - 37, 16, 8, d);
  px(ctx, x - 6 + s3, y - 41, 12, 6, m);
  px(ctx, x - 3 + s3, y - 46, 6, 6, l);
  px(ctx, x - 1 + s3, y - 49, 2, 3, '#7ac96b');
}

function drawBirchTree(ctx: CanvasRenderingContext2D, x: number, y: number, sway: number, variant: number): void {
  drawShadowEllipse(ctx, x + 4, y + 2, 15, 7, 0.2);
  // White birch trunk with dark bark stripes
  px(ctx, x - 2, y - 22, 5, 23, '#e8e2d5');
  px(ctx, x + 1, y - 22, 2, 23, '#cbc3b2');
  px(ctx, x - 2, y - 6, 2, 1, '#4a453e');
  px(ctx, x, y - 12, 2, 1, '#4a453e');
  px(ctx, x - 2, y - 17, 2, 1, '#4a453e');

  const sx = Math.round(sway * 1.1);
  const dark = variant === 0 ? '#4e8a38' : '#7b9935';
  const mid = variant === 0 ? '#6db047' : '#a8bd42';
  const hi = variant === 0 ? '#a8db63' : '#dce067';

  px(ctx, x - 12 + sx, y - 34, 24, 13, dark);
  px(ctx, x - 10 + sx, y - 40, 20, 8, dark);
  px(ctx, x - 10 + sx, y - 37, 19, 10, mid);
  px(ctx, x - 7 + sx, y - 41, 12, 6, mid);
  px(ctx, x - 7 + sx, y - 39, 9, 4, hi);
  px(ctx, x + 2 + sx, y - 34, 5, 3, hi);
}

function drawBush(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sway: number,
  hasBerry: boolean,
  variant: number,
  isNearby: boolean,
): void {
  drawShadowEllipse(ctx, x + 1, y + 2, 12, 5, 0.22);
  const sx = Math.round(sway * 0.5);
  const d = variant === 1 ? '#296134' : '#265c2e';
  const m = variant === 1 ? '#3d8a43' : '#3a843d';
  const l = variant === 1 ? '#64b851' : '#5cae4b';

  px(ctx, x - 11 + sx, y - 8, 22, 9, d);
  px(ctx, x - 9 + sx, y - 12, 18, 6, d);
  px(ctx, x - 9 + sx, y - 10, 17, 7, m);
  px(ctx, x - 6 + sx, y - 13, 12, 4, l);
  px(ctx, x - 8 + sx, y - 9, 7, 3, l);

  if (hasBerry) {
    const bcol = isNearby ? '#ff5978' : '#e03b5d';
    px(ctx, x - 6 + sx, y - 7, 2, 2, bcol);
    px(ctx, x - 5 + sx, y - 7, 1, 1, '#ffc2cf');
    px(ctx, x + 1 + sx, y - 9, 2, 2, bcol);
    px(ctx, x + 2 + sx, y - 9, 1, 1, '#ffc2cf');
    px(ctx, x + 5 + sx, y - 5, 2, 2, bcol);
    px(ctx, x - 1 + sx, y - 4, 2, 2, bcol);
  }
}

function drawRock(ctx: CanvasRenderingContext2D, x: number, y: number, variant: number): void {
  drawShadowEllipse(ctx, x + 2, y + 1, 10, 4, 0.22);
  if (variant === 0) {
    px(ctx, x - 9, y - 5, 18, 6, '#5c6666');
    px(ctx, x - 7, y - 9, 14, 5, '#7c8785');
    px(ctx, x - 5, y - 10, 8, 3, '#a4b0ab');
    // Moss cap
    px(ctx, x - 6, y - 9, 5, 2, '#5a9c46');
    px(ctx, x - 4, y - 10, 3, 1, '#84c95b');
  } else if (variant === 1) {
    px(ctx, x - 7, y - 4, 14, 5, '#596163');
    px(ctx, x - 5, y - 7, 10, 4, '#7d8887');
    px(ctx, x - 4, y - 8, 6, 2, '#a7b2ae');
  } else {
    px(ctx, x - 10, y - 4, 12, 5, '#5a6363');
    px(ctx, x - 8, y - 7, 8, 4, '#7e8988');
    px(ctx, x + 1, y - 3, 8, 4, '#646e6e');
    px(ctx, x + 2, y - 5, 5, 2, '#8e9996');
    px(ctx, x - 7, y - 7, 4, 2, '#68ab4f');
  }
}

function drawCampfire(ctx: CanvasRenderingContext2D, x: number, y: number, lit: boolean, time: number): void {
  drawShadowEllipse(ctx, x, y + 2, 13, 6, 0.26);
  // Circle of stones
  const stones = [[-9, 0], [-6, -4], [0, -5], [6, -4], [9, 0], [5, 4], [-5, 4], [0, 5]];
  for (const [ox, oy] of stones) {
    px(ctx, x + ox - 2, y + oy - 2, 4, 3, '#5d6664');
    px(ctx, x + ox - 1, y + oy - 2, 2, 1, '#8d9692');
  }
  // Crossed logs
  px(ctx, x - 6, y - 2, 12, 3, '#6b4226');
  px(ctx, x - 4, y - 4, 8, 3, '#52311b');
  px(ctx, x - 5, y - 2, 10, 1, '#8a5735');

  if (lit) {
    const f = Math.sin(time * 12) * 1.5;
    const g = Math.cos(time * 16) * 1;
    // Warm glow halo under flames
    ctx.fillStyle = 'rgba(255, 175, 65, 0.22)';
    ctx.beginPath();
    ctx.arc(x, y - 3, 18 + f, 0, Math.PI * 2);
    ctx.fill();
    // Outer orange flame
    px(ctx, x - 4, y - 8, 8, 6, '#e8682c');
    px(ctx, x - 3, y - 11 + g, 6, 4, '#f59b32');
    px(ctx, x - 1, y - 14 - f * 0.6, 3, 4, '#ffd452');
    // White-hot core
    px(ctx, x - 2, y - 7, 4, 3, '#fff3b8');
  }
}

function drawLantern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  lit: boolean,
  time: number,
  isNearby: boolean,
): void {
  drawShadowEllipse(ctx, x + 2, y + 2, 8, 4, 0.24);
  // Mossy stone pedestal
  px(ctx, x - 5, y - 2, 10, 4, '#69726f');
  px(ctx, x - 3, y - 9, 6, 8, '#7b8580');
  px(ctx, x - 2, y - 9, 2, 7, '#99a39d');
  // Window chamber
  px(ctx, x - 4, y - 14, 8, 6, '#56605d');
  if (lit) {
    const pulse = Math.sin(time * 7 + x) * 2;
    ctx.fillStyle = 'rgba(255, 200, 90, 0.24)';
    ctx.beginPath();
    ctx.arc(x, y - 11, 16 + pulse * 0.6, 0, Math.PI * 2);
    ctx.fill();
    px(ctx, x - 2, y - 13, 4, 4, '#ffd452');
    px(ctx, x - 1, y - 12, 2, 2, '#fff8cf');
  } else {
    px(ctx, x - 2, y - 13, 4, 4, isNearby ? '#8a9188' : '#3d4542');
  }
  // Curved pagoda stone cap
  px(ctx, x - 6, y - 16, 12, 3, '#69726f');
  px(ctx, x - 4, y - 18, 8, 2, '#8b9690');
  px(ctx, x - 2, y - 19, 4, 1, '#a9b3ac');
  px(ctx, x - 1, y - 20, 2, 1, '#68ad52'); // little moss tuft
}

function drawWeathervane(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  windAngle: number,
  windStrength: number,
  time: number,
  shake: number,
): void {
  drawShadowEllipse(ctx, x + 3, y + 2, 8, 4, 0.22);
  // Stone plinth
  px(ctx, x - 5, y - 3, 10, 5, '#7c8582');
  px(ctx, x - 4, y - 4, 8, 2, '#a3aca7');
  // Tall wooden/iron mast
  px(ctx, x - 1, y - 30, 2, 27, '#4d4138');
  px(ctx, x, y - 30, 1, 26, '#756455');
  // Cross arms
  px(ctx, x - 5, y - 22, 10, 1, '#b88c48');
  px(ctx, x - 1, y - 25, 2, 6, '#b88c48');

  // Rotating copper arrow pointing into wind direction
  const wob = shake > 0 ? Math.sin(time * 36) * 0.45 * shake : Math.sin(time * 2.5) * 0.08 * windStrength;
  const ang = windAngle + wob;
  const tx = Math.cos(ang) * 9;
  const ty = Math.sin(ang) * 5;
  drawPixelLine(ctx, x - tx * 0.7, y - 31 - ty * 0.7, x + tx, y - 31 + ty, '#e8b354');
  // Arrowhead
  px(ctx, x + tx - 1, y - 32 + ty, 3, 3, '#ffd978');
  // Tail fin
  px(ctx, x - tx * 0.8 - 1, y - 33 - ty * 0.8, 3, 3, '#cf6f3c');
  // Tiny wind pennant below arrow
  const px1 = x + Math.cos(ang) * 7;
  const py1 = y - 27 + Math.sin(ang) * 3 + Math.sin(time * 8) * 1;
  drawPixelLine(ctx, x, y - 27, px1, py1, '#e85a3c');
}

function drawBellArch(ctx: CanvasRenderingContext2D, x: number, y: number, shake: number, time: number): void {
  drawShadowEllipse(ctx, x + 3, y + 3, 18, 6, 0.22);
  // Twin stone bases
  px(ctx, x - 15, y - 4, 6, 6, '#6e7874');
  px(ctx, x + 9, y - 4, 6, 6, '#6e7874');
  // Tall weathered wooden posts
  px(ctx, x - 14, y - 28, 4, 25, '#6b472b');
  px(ctx, x + 10, y - 28, 4, 25, '#6b472b');
  px(ctx, x - 13, y - 28, 2, 24, '#8a5d3a');
  px(ctx, x + 11, y - 28, 2, 24, '#8a5d3a');
  // Curved crossbeam roof
  px(ctx, x - 18, y - 30, 36, 4, '#543822');
  px(ctx, x - 16, y - 33, 32, 3, '#4c6e58'); // mossy shingle roof
  px(ctx, x - 12, y - 35, 24, 2, '#648e6e');
  px(ctx, x - 15, y - 33, 6, 2, '#7ab855');

  // Swinging golden meadow bell
  const swing = shake > 0 ? Math.sin(time * 28) * 3.5 * shake : Math.sin(time * 1.4) * 0.4;
  const bx = Math.round(x + swing);
  px(ctx, x - 1, y - 27, 2, 4, '#443529');
  px(ctx, bx - 4, y - 23, 8, 6, '#d99e32');
  px(ctx, bx - 5, y - 18, 10, 2, '#b87d20');
  px(ctx, bx - 2, y - 23, 2, 5, '#fce086');
  px(ctx, bx - 1, y - 16, 2, 2, '#5c4128'); // clapper
}

function drawCrate(ctx: CanvasRenderingContext2D, x: number, y: number, opened: boolean, shake: number): void {
  const sx = shake > 0 ? Math.round(Math.sin(shake * 40) * 1.5) : 0;
  drawShadowEllipse(ctx, x + 2, y + 2, 9, 4, 0.24);
  px(ctx, x - 7 + sx, y - 10, 14, 11, '#7a4f2c');
  px(ctx, x - 6 + sx, y - 9, 12, 9, '#9e6b3e');
  // Planks
  px(ctx, x - 6 + sx, y - 6, 12, 1, '#6b4425');
  px(ctx, x - 6 + sx, y - 3, 12, 1, '#6b4425');
  // Brass corner straps
  px(ctx, x - 7 + sx, y - 10, 2, 11, '#54351d');
  px(ctx, x + 5 + sx, y - 10, 2, 11, '#54351d');
  if (opened) {
    px(ctx, x - 6 + sx, y - 9, 12, 4, '#2d1c10'); // dark open interior
  } else {
    px(ctx, x - 7 + sx, y - 11, 14, 2, '#b8824e'); // closed lid
    px(ctx, x - 1 + sx, y - 8, 2, 2, '#f5d061'); // golden latch
  }
}

function drawSignpost(ctx: CanvasRenderingContext2D, x: number, y: number, variant: number): void {
  drawShadowEllipse(ctx, x + 2, y + 1, 5, 2, 0.22);
  px(ctx, x - 1, y - 14, 3, 15, '#664328');
  px(ctx, x - 1, y - 14, 1, 14, '#875b39');
  // Wooden arrow board
  const dir = variant === 0 ? 1 : -1;
  px(ctx, x - 7, y - 13, 14, 6, '#96683f');
  px(ctx, x - 6, y - 12, 12, 4, '#b88554');
  px(ctx, dir > 0 ? x + 6 : x - 8, y - 12, 2, 4, '#96683f');
  // Tiny carved lines
  px(ctx, x - 4, y - 11, 7, 1, '#593b21');
  px(ctx, x - 3, y - 9, 5, 1, '#593b21');
}

function drawMushroom(ctx: CanvasRenderingContext2D, x: number, y: number, shake: number, variant: number): void {
  drawShadowEllipse(ctx, x + 1, y + 1, 7, 3, 0.22);
  const squish = shake > 0 ? Math.round(Math.sin(shake * 24) * 2) : 0;
  // Cream stem
  px(ctx, x - 2, y - 5 + squish, 4, 6 - squish, '#efe5d1');
  px(ctx, x + 1, y - 5 + squish, 1, 6 - squish, '#d1c2a9');
  // Plump bouncy toadstool cap
  const capMain = variant === 0 ? '#d9483b' : '#e05a3f';
  px(ctx, x - 7, y - 8 + squish, 14, 4, capMain);
  px(ctx, x - 5, y - 11 + squish, 10, 4, capMain);
  px(ctx, x - 3, y - 12 + squish, 6, 1, '#f27966');
  // White spots
  px(ctx, x - 4, y - 8 + squish, 2, 2, '#fff5e0');
  px(ctx, x + 2, y - 9 + squish, 2, 2, '#fff5e0');
  px(ctx, x - 1, y - 11 + squish, 2, 1, '#fff5e0');
}

function drawSkipSpot(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, isNearby: boolean): void {
  // Small flat pile of skipping stones by the shore
  px(ctx, x - 4, y - 1, 5, 2, '#7d8a8a');
  px(ctx, x + 1, y, 4, 2, '#99a8a6');
  px(ctx, x - 2, y - 3, 4, 2, '#b6c7c4');
  if (isNearby) {
    const r = 4 + Math.sin(time * 5) * 1.5;
    ctx.strokeStyle = 'rgba(220, 245, 255, 0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y - 1, r, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawFence(ctx: CanvasRenderingContext2D, x: number, y: number, variant: number): void {
  drawShadowEllipse(ctx, x + 1, y + 1, 11, 2.5, 0.16);
  const w = variant === 1 ? 18 : 22;
  px(ctx, x - w / 2, y - 10, 3, 11, '#6b472b');
  px(ctx, x + w / 2 - 3, y - 10, 3, 11, '#6b472b');
  px(ctx, x - w / 2, y - 8, w, 2, '#8f633d');
  px(ctx, x - w / 2, y - 4, w, 2, '#7d5433');
  px(ctx, x - w / 2, y - 8, w, 1, '#a9794f');
}

function drawStump(ctx: CanvasRenderingContext2D, x: number, y: number, variant: number): void {
  drawShadowEllipse(ctx, x + 1, y + 2, 9, 4, 0.22);
  px(ctx, x - 6, y - 6, 12, 7, '#6b4426');
  px(ctx, x - 5, y - 6, 4, 7, '#875732');
  px(ctx, x - 6, y - 8, 12, 3, '#c7a477');
  px(ctx, x - 4, y - 7, 8, 1, '#9c784d');
  if (variant === 0) {
    px(ctx, x + 4, y - 2, 2, 2, '#5ca84b');
    px(ctx, x + 5, y - 4, 2, 2, '#d9483b'); // tiny shelf mushroom
  }
}

function drawBench(ctx: CanvasRenderingContext2D, x: number, y: number, variant: number): void {
  drawShadowEllipse(ctx, x + 1, y + 2, 11, 4, 0.22);
  px(ctx, x - 9, y - 3, 2, 4, '#4f331d');
  px(ctx, x + 7, y - 3, 2, 4, '#4f331d');
  px(ctx, x - 10, y - 6, 20, 4, '#8f6038');
  px(ctx, x - 10, y - 6, 20, 1, '#b57e4f');
  if (variant === 1) {
    px(ctx, x - 8, y - 10, 16, 2, '#7d5230');
    px(ctx, x - 8, y - 10, 16, 1, '#a36f45');
  }
}

function drawWell(ctx: CanvasRenderingContext2D, x: number, y: number, shake: number): void {
  drawShadowEllipse(ctx, x + 3, y + 3, 15, 7, 0.24);
  // Circular mossy stone wall
  px(ctx, x - 11, y - 7, 22, 9, '#697370');
  px(ctx, x - 10, y - 10, 20, 4, '#8e9994');
  px(ctx, x - 8, y - 9, 16, 3, '#27596e'); // deep shimmering well water
  px(ctx, x - 4, y - 8, 5, 1, '#6ec5db');
  // Timber posts & shingled roof
  px(ctx, x - 11, y - 24, 3, 16, '#694326');
  px(ctx, x + 8, y - 24, 3, 16, '#694326');
  px(ctx, x - 14, y - 26, 28, 3, '#54361f');
  px(ctx, x - 12, y - 29, 24, 3, '#4f7a58');
  px(ctx, x - 9, y - 31, 18, 2, '#699968');
  // Little bucket dangling on rope
  const by = y - 17 + (shake > 0 ? Math.round(Math.sin(shake * 20) * 3) : 0);
  px(ctx, x, y - 24, 1, by - (y - 24), '#c9b48c');
  px(ctx, x - 2, by, 5, 4, '#8a5d36');
  px(ctx, x - 1, by, 3, 1, '#b88352');
}

// ---------- COLLECTIBLES ----------
export function drawCollectible(
  ctx: CanvasRenderingContext2D,
  c: Collectible,
  time: number,
): void {
  if (c.collected) return;
  const x = Math.round(c.x);
  const bob = Math.sin(time * 3.4 + c.bobPhase) * 1.4;
  const y = Math.round(c.y - c.z + bob);

  drawShadowEllipse(ctx, x, c.y + 1, 4, 2, 0.22);

  // Subtle sparkle twinkle on collectibles so they catch the explorer's eye
  const twinkle = Math.sin(time * 5 + c.bobPhase * 2) > 0.72;

  switch (c.kind) {
    case 'berry':
      px(ctx, x - 3, y - 4, 6, 4, '#b8254a');
      px(ctx, x - 2, y - 5, 4, 4, '#eb466d');
      px(ctx, x - 2, y - 4, 1, 1, '#ffc4d1');
      px(ctx, x + 1, y - 3, 1, 1, '#ff99b0');
      px(ctx, x - 1, y - 6, 3, 2, '#53a644');
      break;
    case 'acorn':
      px(ctx, x - 2, y - 4, 5, 4, '#b8762d');
      px(ctx, x - 1, y - 4, 2, 3, '#e39e44');
      px(ctx, x - 3, y - 6, 7, 3, '#5c3c22');
      px(ctx, x - 2, y - 7, 5, 1, '#7a5230');
      px(ctx, x, y - 8, 1, 1, '#5c3c22');
      break;
    case 'flower': {
      const petals = ['#ffe066', '#8cc8ff', '#ff9ebb'][c.variant % 3];
      px(ctx, x, y - 4, 1, 4, '#3d8f3b');
      px(ctx, x - 2, y - 2, 2, 1, '#54ad49');
      px(ctx, x - 3, y - 6, 7, 3, petals);
      px(ctx, x - 1, y - 8, 3, 7, petals);
      px(ctx, x - 1, y - 6, 3, 3, '#f59f29');
      px(ctx, x, y - 5, 1, 1, '#fff6c2');
      break;
    }
    case 'pebble':
      px(ctx, x - 3, y - 3, 7, 3, '#5c8f99');
      px(ctx, x - 2, y - 4, 5, 3, '#9ad4dc');
      px(ctx, x - 1, y - 4, 2, 1, '#e6fcff');
      break;
    case 'ribbon': {
      const wave = Math.sin(time * 6 + c.bobPhase) * 1.5;
      // Glowing halo behind rare wind ribbons
      ctx.fillStyle = 'rgba(255, 232, 140, 0.28)';
      ctx.beginPath();
      ctx.arc(x, y - 6, 9, 0, Math.PI * 2);
      ctx.fill();
      const colors = ['#e85a3c', '#3b8ec4', '#e8a838'];
      const col = colors[c.variant % 3];
      px(ctx, x - 1, y - 9, 2, 10, '#fff4cf'); // little bamboo stake
      px(ctx, x + 1, y - 9, 4, 2, col);
      px(ctx, x + 3, y - 8 + Math.round(wave), 4, 2, '#fff5d6');
      px(ctx, x + 6, y - 7 - Math.round(wave * 0.7), 3, 2, col);
      break;
    }
  }

  if (twinkle) {
    px(ctx, x + 3, y - 8, 1, 3, '#fff9db');
    px(ctx, x + 2, y - 7, 3, 1, '#fff9db');
  }
}

// ---------- CRITTERS (Bunnies, Perched Birds, Butterflies) ----------
export function drawCritter(ctx: CanvasRenderingContext2D, c: Critter, time: number): void {
  const x = Math.round(c.x);
  const y = Math.round(c.y);
  const z = Math.round(c.z);

  if (c.kind === 'butterfly') {
    const flap = Math.sin(time * 22 + c.phase) > 0;
    drawShadowEllipse(ctx, x, y + 1, 2, 1, 0.14);
    px(ctx, x, y - z, 1, 1, '#33302b');
    if (flap) {
      px(ctx, x - 2, y - z - 1, 2, 2, c.color);
      px(ctx, x + 1, y - z - 1, 2, 2, c.color);
    } else {
      px(ctx, x - 1, y - z - 2, 2, 2, c.color);
    }
    return;
  }

  if (c.kind === 'bird') {
    drawShadowEllipse(ctx, x, y + 1, 2.5, 1.5, 0.16);
    const by = y - z;
    ctx.save();
    ctx.translate(x, by);
    ctx.scale(c.facing, 1);
    if (c.state === 'flee') {
      const flap = Math.sin(time * 24) > 0;
      px(ctx, -2, -2, 5, 3, c.color);
      px(ctx, -1, flap ? -5 : 1, 3, 3, '#fff8e6');
      px(ctx, 3, -1, 1, 1, '#f2b84b');
    } else {
      px(ctx, -2, -3, 5, 3, c.color);
      px(ctx, -1, -2, 3, 2, '#f5ebd6');
      px(ctx, 2, -2, 1, 1, '#1e1c1a');
      px(ctx, 3, -2, 1, 1, '#f2b84b'); // tiny beak
      px(ctx, -4, -3, 2, 1, c.color);
    }
    ctx.restore();
    return;
  }

  // Cute meadow bunny
  drawShadowEllipse(ctx, x, y + 1, 4, 2, 0.2);
  const by = y - z;
  ctx.save();
  ctx.translate(x, by);
  ctx.scale(c.facing, 1);
  px(ctx, -3, -4, 6, 4, c.color);
  px(ctx, -4, -2, 2, 2, '#ffffff'); // cotton tail
  px(ctx, 1, -6, 3, 3, c.color); // head
  px(ctx, 1, -9, 1, 3, c.color); // ears
  px(ctx, 3, -9, 1, 3, '#e8c8c0');
  px(ctx, 3, -5, 1, 1, '#292422'); // eye
  ctx.restore();
}

// ---------- IN-WORLD CRISP INTERACTION KEYCAP ----------
export function drawWorldPrompt(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  time: number,
): void {
  const py = Math.round(y - 26 + Math.sin(time * 5) * 1.4);
  const pxPos = Math.round(x);
  ctx.font = 'bold 6px "Plus Jakarta Sans", monospace';
  const tw = Math.ceil(ctx.measureText(label).width);
  const boxW = Math.max(11, tw + 8);
  const bx = Math.round(pxPos - boxW / 2);

  // Subtle dark slate pill-free pixel plaque
  px(ctx, bx, py - 8, boxW, 9, 'rgba(24, 36, 28, 0.86)');
  px(ctx, bx + 1, py - 9, boxW - 2, 1, 'rgba(250, 238, 195, 0.9)');
  px(ctx, bx + 1, py + 1, boxW - 2, 1, 'rgba(24, 36, 28, 0.65)');
  // Pointer triangle pixel
  px(ctx, pxPos - 1, py + 2, 2, 1, 'rgba(24, 36, 28, 0.86)');

  ctx.fillStyle = '#fff5cf';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, pxPos, py - 3.2);
}
