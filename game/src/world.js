// RuntuhWorks — world building and game rules.
// One job: turn spawn requests into verlet bodies, own the static level
// (ground, ramps, platforms, goal zones), and score the three challenges.
// Physics stepping lives in physics.js; drawing lives in render.js.

import { Constraint, Particle, Segment } from './physics.js';

/** World size in pixels; the page scales the canvas to the window. */
export const WORLD_W = 1280;
export const WORLD_H = 480;
export const GROUND_Y = 436;

/** Deterministic RNG (mulberry32) so demo scenes always build the same way. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A body: a named group of particles + constraints, drawn as one thing. */
export class Body {
  constructor(kind, particles, constraints, extra = {}) {
    this.kind = kind;
    this.particles = particles;
    this.constraints = constraints;
    this.dead = false;
    Object.assign(this, extra);
  }

  centre() {
    let x = 0;
    let y = 0;
    for (const p of this.particles) {
      x += p.x;
      y += p.y;
    }
    return { x: x / this.particles.length, y: y / this.particles.length };
  }

  /** Angle of the body's first edge, for drawing planks and boxes rotated. */
  angle() {
    if (this.particles.length < 2) return 0;
    const a = this.particles[0];
    const b = this.particles[1];
    return Math.atan2(b.y - a.y, b.x - a.x);
  }
}

function link(sim, a, b, type = 'rod', stiffness = 1) {
  const c = new Constraint(a, b, Math.hypot(b.x - a.x, b.y - a.y), type, stiffness);
  sim.addConstraint(c);
  return c;
}

function dot(sim, x, y, r, invMass = 1) {
  const p = new Particle(x, y, r, invMass);
  sim.addParticle(p);
  return p;
}

/**
 * A rigid square: four corner particles joined by edges, plus a centre
 * particle spoked to all four corners. The centre particle is the point:
 * with only the two diagonals, the solver's sequential passes push the two
 * bottom corners in opposite directions at different times and the ground
 * friction locks the imbalance in, so a box resting on flat ground creeps
 * sideways. With a centre particle the horizontal pushes meet in one shared
 * particle and cancel there, and the box stays put. Particles [0..3] stay the
 * corners, so drawing and angles are unchanged.
 */
export function makeBox(sim, cx, cy, size, opts = {}) {
  const h = size / 2;
  const r = opts.radius ?? 5;
  const m = opts.invMass ?? 1;
  const pts = [
    dot(sim, cx - h, cy - h, r, m),
    dot(sim, cx + h, cy - h, r, m),
    dot(sim, cx + h, cy + h, r, m),
    dot(sim, cx - h, cy + h, r, m),
    dot(sim, cx, cy, r, m),
  ];
  const cons = [];
  for (let i = 0; i < 4; i += 1) cons.push(link(sim, pts[i], pts[(i + 1) % 4]));
  for (let i = 0; i < 4; i += 1) cons.push(link(sim, pts[4], pts[i]));
  return new Body('box', pts, cons, { size, color: opts.color ?? '#c98a3d' });
}

/** A wooden crate: a box with a heavier feel and a cross drawn on it. */
export function makeCrate(sim, cx, cy, size = 44) {
  const body = makeBox(sim, cx, cy, size, { color: '#b97a2e', invMass: 0.8 });
  body.kind = 'crate';
  return body;
}

/**
 * A plank: three particles (ends + middle) joined by two rigid rods. The middle
 * particle matters: a ball rolling over a plank rests on its particles, and
 * with only two end particles 48 px apart a 32 px ball would fall through.
 */
export function makePlank(sim, x1, y1, x2, y2) {
  const a = dot(sim, x1, y1, 6, 1);
  const mid = dot(sim, (x1 + x2) / 2, (y1 + y2) / 2, 6, 1);
  const b = dot(sim, x2, y2, 6, 1);
  const cons = [link(sim, a, mid), link(sim, mid, b)];
  return new Body('plank', [a, mid, b], cons, { color: '#d9a45b' });
}

/** A bouncy ball: one heavy particle with a big radius. */
export function makeBall(sim, cx, cy, radius = 16, opts = {}) {
  const p = dot(sim, cx, cy, radius, opts.invMass ?? 0.7);
  return new Body('ball', [p], [], { radius, color: opts.color ?? '#e4572e' });
}

/**
 * A wheel: a hub particle, eight rim particles, spokes, and rim rods.
 * Rolls when pushed; attach a plank across two wheels and it becomes a cart.
 */
export function makeWheel(sim, cx, cy, radius = 22) {
  const hub = dot(sim, cx, cy, 6, 0.9);
  const rim = [];
  const cons = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const p = dot(sim, cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, 5, 0.9);
    rim.push(p);
    cons.push(link(sim, hub, p, 'rod', 0.9));
  }
  for (let i = 0; i < 8; i += 1) cons.push(link(sim, rim[i], rim[(i + 1) % 8], 'rod', 0.9));
  return new Body('wheel', [hub, ...rim], cons, { radius, color: '#3d5a80' });
}

/** A cart: two wheels joined by a plank chassis. */
export function makeCart(sim, cx, cy) {
  const left = makeWheel(sim, cx - 34, cy, 20);
  const right = makeWheel(sim, cx + 34, cy, 20);
  const chassis = makePlank(sim, cx - 34, cy - 26, cx + 34, cy - 26);
  const cons = [
    link(sim, left.particles[0], chassis.particles[0], 'spring', 0.7),
    link(sim, right.particles[0], chassis.particles[chassis.particles.length - 1], 'spring', 0.7),
  ];
  const body = new Body('cart', [...left.particles, ...right.particles, ...chassis.particles], [...left.constraints, ...right.constraints, ...chassis.constraints, ...cons], {
    wheels: [left, right],
    chassis,
    color: '#e07a2f',
  });
  return body;
}

/** A bomb: a heavy ball that detonates on a hard impact or when clicked. */
export function makeBomb(sim, cx, cy) {
  const p = dot(sim, cx, cy, 14, 0.8);
  const body = new Body('bomb', [p], [], { radius: 14, color: '#22223b', fuse: 0 });
  body.armed = true;
  return body;
}

/** A wrecking ball: a heavy ball on a rope from a fixed crane anchor. */
export function makeWreckingBall(sim, ax, ay, length = 170) {
  const anchor = new Particle(ax, ay, 4, 0);
  sim.addParticle(anchor);
  const ball = dot(sim, ax + length * 0.7, ay + length * 0.7, 24, 0.45);
  const rope = link(sim, anchor, ball, 'rope');
  const body = new Body('wrecker', [anchor, ball], [rope], { anchor, ball, radius: 24, color: '#4a4e69' });
  return body;
}

/** A static pin: welds a particle to the world (used by the pin tool). */
export function makePin(sim, p) {
  p.invMass = 0;
  return p;
}

/** A spring link between two free particles (the spring tool's job). */
export function makeSpring(sim, a, b) {
  return link(sim, a, b, 'spring', 0.55);
}

// ---------------------------------------------------------------------------
// The level: static ground, ramps, platforms, and the three goal zones.
// ---------------------------------------------------------------------------

export class Level {
  constructor(sim) {
    this.sim = sim;
    this.segments = [];
    this.goals = [];
    this.buildGround();
  }

  addSegment(x1, y1, x2, y2, friction = 0.4) {
    const s = new Segment(x1, y1, x2, y2, friction);
    this.sim.addSegment(s);
    this.segments.push(s);
    return s;
  }

  buildGround() {
    // Flat ground with a pit in the middle (the cart challenge's gap).
    this.addSegment(0, GROUND_Y, 520, GROUND_Y, 0.5);
    this.addSegment(760, GROUND_Y, WORLD_W, GROUND_Y, 0.5);
    // Pit walls.
    this.addSegment(520, GROUND_Y, 520, WORLD_H, 0.5);
    this.addSegment(760, GROUND_Y, 760, WORLD_H, 0.5);
    this.addSegment(520, WORLD_H, 760, WORLD_H, 0.5);
    // A launch ramp on the left and a landing ramp on the right.
    this.addSegment(180, GROUND_Y, 340, GROUND_Y - 86, 0.15);
    this.addSegment(940, GROUND_Y, 1080, GROUND_Y - 60, 0.15);
    // A high platform on the right for the bridge challenge's far side.
    this.addSegment(1120, GROUND_Y - 120, WORLD_W, GROUND_Y - 120, 0.5);
  }

  /** A glowing goal zone: a rectangle that scores when a body enters it. */
  addGoal(id, x, y, w, h, label) {
    const goal = { id, x, y, w, h, label, lit: false };
    this.goals.push(goal);
    return goal;
  }

  goalHit(goal, body) {
    const c = body.centre();
    return c.x > goal.x && c.x < goal.x + goal.w && c.y > goal.y && c.y < goal.y + goal.h;
  }
}

// ---------------------------------------------------------------------------
// Challenges and scoring.
// ---------------------------------------------------------------------------

export const CHALLENGES = [
  {
    id: 'tower',
    name: 'Runtuhkan Menara',
    hint: 'Jatuhkan menara peti dengan bola penghancur atau bom. Setiap peti yang jatuh = 100 poin.',
    target: 800,
  },
  {
    id: 'cart',
    name: 'Luncurkan Kereta',
    hint: 'Bangun kereta beroda, luncurkan dari tanjakan, dan mendarat di zona gol di seberang jurang.',
    target: 500,
  },
  {
    id: 'bridge',
    name: 'Jembatan Beban',
    hint: 'Sambung jurang dengan papan. Gelindingkan bola ke zona gol tanpa jembatan runtuh.',
    target: 500,
  },
  {
    id: 'free',
    name: 'Bangun Bebas',
    hint: 'Sandbox bebas: bangun apa saja, hancurkan sesukamu. Tidak ada target — murni berkreasi.',
    target: 0,
  },
];

/** Tracks score, challenge progress, and win banners for one session. */
export class ScoreKeeper {
  constructor() {
    this.score = 0;
    this.challengeId = 'tower';
    this.message = '';
    this.messageTimer = 0;
    this.won = false;
    this.towerFallen = new Set();
    this.cartScored = false;
    this.bridgeScored = false;
  }

  get challenge() {
    return CHALLENGES.find((c) => c.id === this.challengeId) ?? CHALLENGES[3];
  }

  setChallenge(id) {
    this.challengeId = id;
    this.won = false;
    this.towerFallen.clear();
    this.cartScored = false;
    this.bridgeScored = false;
    this.message = `${this.challenge.name}: ${this.challenge.hint}`;
    this.messageTimer = 6;
  }

  add(points, text) {
    this.score += points;
    if (text) {
      this.message = text;
      this.messageTimer = 2.5;
    }
  }

  /** Tower: a crate counts as fallen once it drops well below its start height. */
  checkTower(bodies, startHeights) {
    let gained = 0;
    for (const body of bodies) {
      if (body.kind !== 'crate' || this.towerFallen.has(body)) continue;
      const start = startHeights.get(body);
      if (start === undefined) continue;
      const c = body.centre();
      // Generous thresholds: a settling tower shifts a little on its own, and
      // that must not score. A real knockdown throws crates far further.
      if (c.y > start.y + 100 || Math.abs(c.x - start.x) > 150) {
        this.towerFallen.add(body);
        gained += 1;
      }
    }
    if (gained > 0) {
      this.add(gained * 100, `Peti jatuh +${gained * 100}`);
      if (this.towerFallen.size >= 6 && !this.won) {
        this.won = true;
        this.add(300, 'MENARA RUNTUH! +300');
      }
    }
  }

  checkCartGoal(cart, goal, level) {
    if (this.cartScored || !cart) return;
    if (level.goalHit(goal, cart)) {
      this.cartScored = true;
      this.won = true;
      this.add(500, 'KERETA MENDARAT DI GOL! +500');
    }
  }

  checkBridgeGoal(ball, goal, level) {
    if (this.bridgeScored || !ball) return;
    if (level.goalHit(goal, ball)) {
      this.bridgeScored = true;
      this.won = true;
      this.add(500, 'BOLA SAMPAI DI GOL! +500');
    }
  }

  tick(dt) {
    if (this.messageTimer > 0) this.messageTimer -= dt;
  }
}
