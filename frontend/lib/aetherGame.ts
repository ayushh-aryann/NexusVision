/**
 * Aether Touch — pure game state & update functions.
 *
 * Ported from the standalone TouchDesigns/Aether Touch reference and
 * stripped to a framework-free TypeScript module so the GameCanvas can
 * drive everything from a single requestAnimationFrame loop without
 * triggering React re-renders.
 *
 * The module owns no DOM, no React, no audio context — just the data
 * model (aliens, particles, rings, trails, stars) plus tick functions.
 * Rendering, input, sound and HUD live in the React layer.
 */

export const TWO_PI = Math.PI * 2;

export const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const rand = (min: number, max: number) => min + Math.random() * (max - min);
export const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

// ─── Alien archetypes ───────────────────────────────────────────────

export interface AlienArchetype {
  size: number;
  hp: number;
  speed: number;
  score: number;
  hue: number;
}

export const ALIEN_TYPES: Record<string, AlienArchetype> = {
  scout:   { size: 34, hp: 1, speed: 74,  score: 90,  hue: 104 },
  razor:   { size: 28, hp: 1, speed: 116, score: 120, hue: 17  },
  cruiser: { size: 46, hp: 2, speed: 58,  score: 190, hue: 188 },
};

export type AlienTypeName = keyof typeof ALIEN_TYPES;

// ─── Entity types ───────────────────────────────────────────────────

export interface Alien {
  id: number;
  typeName: AlienTypeName;
  x: number;
  y: number;
  baseX: number;
  size: number;
  hitRadius: number;
  hp: number;
  maxHp: number;
  speed: number;
  score: number;
  hue: number;
  spin: number;
  phase: number;
  wobble: number;
  lastHitAt: number;
  dead: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hue: number;
  size: number;
  life: number;
  decay: number;
  drag: number;
}

export interface Ring {
  x: number;
  y: number;
  hue: number;
  force: number;
  radius: number;
  life: number;
}

export interface Trail {
  id: string;
  x: number;
  y: number;
  hue: number;
  life: number;
  width: number;
}

export interface Star {
  x: number;
  y: number;
  z: number;
  hue: number;
  twinkle: number;
}

export interface Aim {
  id: string;
  x: number;
  y: number;
  hue: number;
  radius: number;
  source: 'hand' | 'pointer';
  /** Set to true when the player is actively "shooting" (pinch_close or
   *  pointer-down).  Boosts hit radius. */
  firing: boolean;
}

// ─── Top-level game state ───────────────────────────────────────────

export interface GameState {
  w: number;
  h: number;

  running: boolean;
  gameOver: boolean;

  score: number;
  highScore: number;
  wave: number;
  lives: number;
  combo: number;
  comboExpiresAt: number;

  spawnTimer: number;
  lastWaveAt: number;

  aliens: Alien[];
  particles: Particle[];
  rings: Ring[];
  trails: Trail[];
  stars: Star[];

  screenShake: number;
  flash: number;

  /** Last tick's set of aim points (for rendering reticles). */
  aims: Aim[];

  /** Set by the React layer — incremented when a smart-bomb (swipe) fires. */
  smartBombPending: number;

  /** Game events drained by React for HUD/animations/sound hooks. */
  events: GameEvent[];

  /** Monotonic alien ID counter. */
  _nextAlienId: number;
}

export type GameEvent =
  | { type: 'kill'; x: number; y: number; hue: number; alienType: AlienTypeName; combo: number; score: number }
  | { type: 'damage'; x: number; y: number }
  | { type: 'wave'; wave: number }
  | { type: 'shoot'; x: number; y: number; hue: number }
  | { type: 'gameover'; score: number }
  | { type: 'smartbomb'; killed: number };

// ─── Construction ───────────────────────────────────────────────────

export function makeInitialState(w = 1, h = 1): GameState {
  return {
    w,
    h,
    running: false,
    gameOver: false,
    score: 0,
    highScore: 0,
    wave: 1,
    lives: 3,
    combo: 0,
    comboExpiresAt: 0,
    spawnTimer: 800,
    lastWaveAt: performance.now(),
    aliens: [],
    particles: [],
    rings: [],
    trails: [],
    stars: makeStars(w, h),
    screenShake: 0,
    flash: 0,
    aims: [],
    smartBombPending: 0,
    events: [],
    _nextAlienId: 1,
  };
}

export function makeStars(w: number, h: number): Star[] {
  const count = Math.floor(clamp((w * h) / 9200, 90, 210));
  return Array.from({ length: count }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    z: rand(0.3, 1.8),
    hue: [42, 112, 176, 12][Math.floor(Math.random() * 4)],
    twinkle: Math.random() * TWO_PI,
  }));
}

export function resetGame(s: GameState, now: number): void {
  s.running = true;
  s.gameOver = false;
  s.score = 0;
  s.wave = 1;
  s.lives = 3;
  s.combo = 0;
  s.comboExpiresAt = 0;
  s.spawnTimer = 620;
  s.lastWaveAt = now;
  s.aliens.length = 0;
  s.particles.length = 0;
  s.rings.length = 0;
  s.trails.length = 0;
  s.flash = 0.18;
  s.smartBombPending = 0;
  s.events.length = 0;
  s._nextAlienId = 1;
  createRing(s, s.w * 0.5, s.h * 0.55, 172, 1.2);
  s.events.push({ type: 'wave', wave: 1 });
}

// ─── Spawning ───────────────────────────────────────────────────────

function chooseAlienType(s: GameState): AlienTypeName {
  const roll = Math.random();
  const cruiserChance = clamp(0.08 + s.wave * 0.018, 0.08, 0.28);
  const razorChance = clamp(0.18 + s.wave * 0.018, 0.18, 0.38);
  if (roll < cruiserChance) return 'cruiser';
  if (roll < cruiserChance + razorChance) return 'razor';
  return 'scout';
}

function spawnAlien(s: GameState): void {
  const typeName = chooseAlienType(s);
  const t = ALIEN_TYPES[typeName];
  const size = t.size * rand(0.92, 1.12);
  const difficulty = 1 + s.wave * 0.055 + Math.min(s.score / 12000, 0.45);
  const x = rand(size + 18, Math.max(size + 18, s.w - size - 18));

  s.aliens.push({
    id: s._nextAlienId++,
    typeName,
    x,
    y: -size * 1.4,
    baseX: x,
    size,
    hitRadius: size * 0.78,
    hp: t.hp,
    maxHp: t.hp,
    speed: t.speed * difficulty * rand(0.88, 1.15),
    score: t.score,
    hue: t.hue + rand(-10, 12),
    spin: rand(-0.22, 0.22),
    phase: Math.random() * TWO_PI,
    wobble: rand(18, 58),
    lastHitAt: 0,
    dead: false,
  });
}

// ─── Effects ────────────────────────────────────────────────────────

export function createRing(s: GameState, x: number, y: number, hue = 172, force = 1): void {
  s.rings.push({ x, y, hue, force, radius: 10, life: 1 });
}

export function createSparks(
  s: GameState, x: number, y: number, hue = 172, count = 18, force = 1,
): void {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * TWO_PI;
    const speed = rand(1.4, 6.8) * force;
    s.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      hue: hue + rand(-24, 34),
      size: rand(1.2, 4.8) * force,
      life: 1,
      decay: rand(0.012, 0.026),
      drag: rand(0.974, 0.99),
    });
  }
}

export function createExplosion(
  s: GameState, x: number, y: number, hue = 172, force = 1.2,
): void {
  createRing(s, x, y, hue, force);
  createSparks(s, x, y, hue, Math.floor(36 * force), force);
  s.flash = Math.max(s.flash, 0.12 * force);
}

// ─── Hit resolution ─────────────────────────────────────────────────

function damageAlien(s: GameState, alien: Alien, aim: Aim, now: number): void {
  alien.hp -= aim.firing ? 2 : 1;
  alien.lastHitAt = now;
  s.screenShake = Math.max(s.screenShake, 4.8);
  s.score += 12;
  createSparks(s, aim.x, aim.y, alien.hue, 12, 0.8);
  s.events.push({ type: 'shoot', x: aim.x, y: aim.y, hue: alien.hue });

  if (alien.hp <= 0) {
    alien.dead = true;
    s.combo = now < s.comboExpiresAt ? s.combo + 1 : 1;
    s.comboExpiresAt = now + 1800;
    const multiplier = 1 + Math.min(s.combo, 10) * 0.08;
    const earned = Math.round(alien.score * multiplier);
    s.score += earned;
    s.screenShake = Math.max(s.screenShake, 9);
    createExplosion(s, alien.x, alien.y, alien.hue, alien.typeName === 'cruiser' ? 1.6 : 1.15);
    s.events.push({
      type: 'kill',
      x: alien.x,
      y: alien.y,
      hue: alien.hue,
      alienType: alien.typeName,
      combo: s.combo,
      score: earned,
    });
  }
}

function smartBomb(s: GameState, now: number): void {
  const killed = s.aliens.filter((a) => !a.dead).length;
  if (killed === 0) return;
  for (const a of s.aliens) {
    if (a.dead) continue;
    a.dead = true;
    s.score += Math.round(a.score * 0.5); // half points for bomb kills
    createExplosion(s, a.x, a.y, a.hue, 1.4);
  }
  s.combo = Math.min(s.combo + killed, 25);
  s.comboExpiresAt = now + 2400;
  s.flash = 0.4;
  s.screenShake = Math.max(s.screenShake, 18);
  s.events.push({ type: 'smartbomb', killed });
}

// ─── Tick ───────────────────────────────────────────────────────────

export interface TickInput {
  /** Active aim points this frame (typically 0 or 1 for one tracked hand). */
  aims: Aim[];
}

export function tick(s: GameState, dt: number, now: number, input: TickInput): void {
  s.aims = input.aims;

  // Smart-bomb queued by gesture layer (e.g. swipe_delete)
  if (s.smartBombPending > 0) {
    smartBomb(s, now);
    s.smartBombPending = 0;
  }

  // Wave progression
  if (s.running && !s.gameOver && now - s.lastWaveAt > 17500) {
    s.wave += 1;
    s.lastWaveAt = now;
    s.spawnTimer = Math.min(s.spawnTimer, 260);
    createRing(s, s.w * 0.5, s.h * 0.18, 42, 1.15);
    s.events.push({ type: 'wave', wave: s.wave });
  }

  // Spawn timer
  if (s.running && !s.gameOver) {
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      spawnAlien(s);
      if (s.wave > 4 && Math.random() < 0.16) spawnAlien(s);
      const interval = clamp(1050 - s.wave * 62 - s.score * 0.012, 360, 1050);
      s.spawnTimer = interval * rand(0.72, 1.18);
    }
  }

  // Aliens
  for (const alien of s.aliens) {
    alien.phase += dt * 0.0018;
    alien.y += alien.speed * dt * 0.001;
    alien.x = alien.baseX + Math.sin(alien.phase) * alien.wobble;
    alien.spin += Math.sin(alien.phase * 0.7) * 0.00018 * dt;

    if (s.running && !s.gameOver) {
      for (const aim of input.aims) {
        if (alien.dead || now - alien.lastHitAt < 140) continue;
        // Firing extends the hit radius — gives a satisfying snap.
        const aimRadius = aim.radius * (aim.firing ? 1.6 : 1.0);
        const hitRange = alien.hitRadius + aimRadius;
        if (distance(alien, aim) < hitRange) {
          damageAlien(s, alien, aim, now);
        }
      }
    }

    if (
      !alien.dead &&
      alien.y > s.h + alien.size * 1.1 &&
      s.running &&
      !s.gameOver
    ) {
      alien.dead = true;
      s.lives -= 1;
      s.combo = 0;
      s.comboExpiresAt = 0;
      s.screenShake = Math.max(s.screenShake, 15);
      const ax = clamp(alien.x, 20, s.w - 20);
      createExplosion(s, ax, s.h - 22, 15, 1.25);
      s.events.push({ type: 'damage', x: ax, y: s.h - 22 });
      if (s.lives <= 0) {
        s.running = false;
        s.gameOver = true;
        s.flash = 0.42;
        s.screenShake = Math.max(s.screenShake, 20);
        if (s.score > s.highScore) s.highScore = s.score;
        s.events.push({ type: 'gameover', score: s.score });
      }
    }
  }
  s.aliens = s.aliens.filter((a) => !a.dead && a.y < s.h + a.size * 1.5);

  // Particles
  for (const p of s.particles) {
    p.vx *= p.drag;
    p.vy *= p.drag;
    p.vy += 0.006 * dt;
    p.x += p.vx * dt * 0.058;
    p.y += p.vy * dt * 0.058;
    p.life -= p.decay * dt * 0.06;
    p.size *= 0.996;
  }
  s.particles = s.particles.filter(
    (p) =>
      p.life > 0 &&
      p.x > -100 &&
      p.x < s.w + 100 &&
      p.y > -100 &&
      p.y < s.h + 120,
  );

  // Rings
  for (const r of s.rings) {
    r.radius += dt * 0.18 * r.force;
    r.life -= dt * 0.00115;
  }
  s.rings = s.rings.filter((r) => r.life > 0);

  // Trails
  for (const aim of input.aims) {
    s.trails.push({
      id: aim.id,
      x: aim.x,
      y: aim.y,
      hue: aim.hue,
      life: 1,
      width: aim.source === 'hand' ? 3.4 : 2.7,
    });
  }
  for (const t of s.trails) t.life -= dt * 0.0011;
  s.trails = s.trails.filter((t) => t.life > 0).slice(-160);

  // Stars (parallax scroll)
  for (const star of s.stars) {
    star.y += star.z * dt * 0.012 * (s.running ? 1.2 : 0.5);
    star.twinkle += dt * 0.0012;
    if (star.y > s.h + 6) {
      star.y = -6;
      star.x = Math.random() * s.w;
    }
  }

  // Decay shake / flash
  s.screenShake = Math.max(0, s.screenShake - dt * 0.055);
  s.flash = Math.max(0, s.flash - dt * 0.0019);
}

export function resize(s: GameState, w: number, h: number): void {
  s.w = w;
  s.h = h;
  s.stars = makeStars(w, h);
}

// ─── Aim conversion from gesture system ─────────────────────────────

export interface FingertipInput {
  x: number;          // 0..1 normalised
  y: number;          // 0..1 normalised
  /** Active gesture name from the backend. */
  gesture: string;
  confidence: number;
}

/**
 * Convert a tracked-hand fingertip into a game-space aim point.
 * Returns null when the hand isn't reliably present.
 */
export function makeAimFromHand(
  hand: FingertipInput | null,
  w: number,
  h: number,
  mirror: boolean,
): Aim | null {
  if (!hand) return null;
  if (hand.confidence < 0.3) return null;

  const nx = mirror ? 1 - hand.x : hand.x;
  return {
    id: 'hand-0',
    x: clamp(nx * w, 0, w),
    y: clamp(hand.y * h, 0, h),
    hue: 172,
    radius: 22,
    source: 'hand',
    // pinch_close = active fire — boosts hit radius and damage
    firing: hand.gesture === 'pinch_close',
  };
}
