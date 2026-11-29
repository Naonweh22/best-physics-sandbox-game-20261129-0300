// RuntuhWorks — verlet physics engine.
// One job: move particles, solve distance constraints, and resolve collisions
// against static segments, the world bounds, and other particles. No DOM here,
// no game rules here: bodies are built in world.js, drawn in render.js.

/** A point mass: current and previous position, radius, and inverse mass (0 = pinned/static). */
export class Particle {
  constructor(x, y, radius, invMass = 1) {
    this.x = x;
    this.y = y;
    this.px = x;
    this.py = y;
    this.radius = radius;
    this.invMass = invMass;
    this.dead = false;
  }

  /** Kick the particle by a velocity (used by explosions, spawns, and the grab spring). */
  kick(vx, vy) {
    this.px -= vx;
    this.py -= vy;
  }

  speed() {
    const dx = this.x - this.px;
    const dy = this.y - this.py;
    return Math.sqrt(dx * dx + dy * dy);
  }
}

/**
 * A distance constraint between two particles.
 * type 'rod'   : keeps the distance (rigid beam, plank, box edge).
 * type 'spring': elastic, pulls toward the rest length with a soft factor.
 * type 'rope'  : only stops the pair getting farther apart than rest length.
 */
export class Constraint {
  constructor(a, b, rest, type = 'rod', stiffness = 1) {
    this.a = a;
    this.b = b;
    this.rest = rest;
    this.type = type;
    this.stiffness = stiffness;
    this.broken = false;
    /** Rods snap when stretched far past rest length (breakable structures). */
    this.breakAt = type === 'rod' ? rest * 1.9 : Infinity;
  }

  solve() {
    if (this.broken || this.a.dead || this.b.dead) return;
    const dx = this.b.x - this.a.x;
    const dy = this.b.y - this.a.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist === 0) return;
    if (this.type === 'rope' && dist <= this.rest) return;
    if (this.type === 'rod' && dist > this.breakAt) {
      this.broken = true;
      return;
    }
    const diff = (dist - this.rest) / dist;
    const wa = this.a.invMass;
    const wb = this.b.invMass;
    const sum = wa + wb;
    if (sum === 0) return;
    // Springs are soft: only a fraction of the correction per iteration.
    const k = this.type === 'spring' ? this.stiffness * 0.25 : this.stiffness;
    const push = diff * k;
    this.a.x += (dx * push * wa) / sum;
    this.a.y += (dy * push * wa) / sum;
    this.b.x -= (dx * push * wb) / sum;
    this.b.y -= (dy * push * wb) / sum;
  }
}

/** A static line segment the particles collide with (ground, ramps, walls, platforms). */
export class Segment {
  constructor(x1, y1, x2, y2, friction = 0.35) {
    this.x1 = x1;
    this.y1 = y1;
    this.x2 = x2;
    this.y2 = y2;
    this.friction = friction;
  }
}

/** The simulation world: gravity, stepping, constraint solving, collisions. */
export class PhysicsWorld {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.gravity = 1400; // px / s^2
    this.particles = [];
    this.constraints = [];
    this.segments = [];
    this.airDrag = 0.999;
    this.iterations = 6;
  }

  addParticle(p) {
    this.particles.push(p);
    return p;
  }

  addConstraint(c) {
    this.constraints.push(c);
    return c;
  }

  addSegment(s) {
    this.segments.push(s);
    return s;
  }

  /**
   * One fixed step of dt seconds. Deterministic: same inputs, same outputs.
   * The frame is split into four substeps: a particle falling from the top of
   * the screen reaches ~1100 px/s, i.e. ~18 px per 1/60 s frame, but a
   * collision only fires within a particle's radius (~5 px) of a surface.
   * Without substeps a fast particle jumps clean over the collision zone in
   * one frame and tunnels through the floor (or through the box below it),
   * which is why stacks sank, drifted, and ended up resting on the world
   * bounds instead of the ground. Four substeps keep the per-substep travel
   * under the collision radius.
   */
  step(dt) {
    const substeps = 4;
    const sdt = dt / substeps;
    for (let s = 0; s < substeps; s += 1) {
      const g = this.gravity * sdt * sdt;
      for (const p of this.particles) {
        if (p.dead || p.invMass === 0) continue;
        const vx = (p.x - p.px) * this.airDrag;
        const vy = (p.y - p.py) * this.airDrag;
        p.px = p.x;
        p.py = p.y;
        p.x += vx;
        p.y += vy + g;
      }
      for (let i = 0; i < this.iterations; i += 1) {
        for (const c of this.constraints) c.solve();
        // Friction damps velocity only once per substep: damping it every
        // iteration would eat ~60% of a rolling ball's speed in one step.
        this.collideSegments(i === 0);
        this.collideParticles();
        this.collideBounds();
      }
    }
    // Prune broken constraints and dead particles once per step.
    if (this.constraints.some((c) => c.broken)) {
      this.constraints = this.constraints.filter((c) => !c.broken);
    }
  }

  /** Push particles out of static segments, with a little tangential friction. */
  collideSegments(dampVelocity) {
    for (const p of this.particles) {
      if (p.dead || p.invMass === 0) continue;
      for (const s of this.segments) {
        const dx = s.x2 - s.x1;
        const dy = s.y2 - s.y1;
        const len2 = dx * dx + dy * dy;
        let t = len2 === 0 ? 0 : ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = s.x1 + dx * t;
        const cy = s.y1 + dy * t;
        let ox = p.x - cx;
        let oy = p.y - cy;
        let d = Math.sqrt(ox * ox + oy * oy);
        if (d >= p.radius) continue;
        if (d === 0) {
          ox = 0;
          oy = -1;
          d = 1;
        }
        const push = (p.radius - d) / d;
        p.x += ox * push;
        p.y += oy * push;
        // Move the previous position by the same push: in verlet integration
        // the velocity is (current - previous), so pushing only the current
        // position would invent upward velocity and pump energy into the stack.
        p.px += ox * push;
        p.py += oy * push;
        if (!dampVelocity) continue;
        // Friction: damp the tangential velocity along the segment.
        const nx = ox / (d + 1e-9);
        const ny = oy / (d + 1e-9);
        const vx = p.x - p.px;
        const vy = p.y - p.py;
        const vn = vx * nx + vy * ny;
        const tx = vx - vn * nx;
        const ty = vy - vn * ny;
        p.px = p.x - tx * (1 - s.friction * 0.12) - vn * nx * 0.2;
        p.py = p.y - ty * (1 - s.friction * 0.12) - vn * ny * 0.2;
      }
    }
  }

  /** Circle-vs-circle between particles (cheap O(n^2); scenes stay small). */
  collideParticles() {
    const list = this.particles;
    for (let i = 0; i < list.length; i += 1) {
      const a = list[i];
      if (a.dead || a.invMass === 0) continue;
      for (let j = i + 1; j < list.length; j += 1) {
        const b = list[j];
        if (b.dead || b.invMass === 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.radius + b.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const overlap = min - d;
        const nx = dx / d;
        const ny = dy / d;
        const wa = a.invMass;
        const wb = b.invMass;
        const sum = wa + wb;
        // Separate by the full overlap, split by inverse mass. Move the
        // previous positions by the same push, so the separation does not
        // invent velocity (see collideSegments).
        a.x -= nx * overlap * (wa / sum);
        a.y -= ny * overlap * (wa / sum);
        a.px -= nx * overlap * (wa / sum);
        a.py -= ny * overlap * (wa / sum);
        b.x += nx * overlap * (wb / sum);
        b.y += ny * overlap * (wb / sum);
        b.px += nx * overlap * (wb / sum);
        b.py += ny * overlap * (wb / sum);
        // Friction: damp the relative tangential velocity so stacks of boxes
        // hold together instead of sliding off each other's corners. Applied
        // per iteration with a small factor, so it stays a gentle brake.
        const rvx = (a.x - a.px) - (b.x - b.px);
        const rvy = (a.y - a.py) - (b.y - b.py);
        const rvn = rvx * nx + rvy * ny;
        const tx = rvx - rvn * nx;
        const ty = rvy - rvn * ny;
        const f = 0.3;
        a.px += tx * f * (wa / sum);
        a.py += ty * f * (wa / sum);
        b.px -= tx * f * (wb / sum);
        b.py -= ty * f * (wb / sum);
      }
    }
  }

  /** Keep particles inside the world rectangle (floor, ceiling, side walls). */
  collideBounds() {
    for (const p of this.particles) {
      if (p.dead || p.invMass === 0) continue;
      const r = p.radius;
      // Bounce with 30% restitution: the new velocity is -0.3 * old, so the
      // new previous position is x + 0.3 * (x - px).
      if (p.x < r) {
        p.x = r;
        p.px = p.x + (p.x - p.px) * 0.3;
      } else if (p.x > this.width - r) {
        p.x = this.width - r;
        p.px = p.x + (p.x - p.px) * 0.3;
      }
      if (p.y < r) {
        p.y = r;
        p.py = p.y + (p.y - p.py) * 0.3;
      } else if (p.y > this.height - r) {
        p.y = this.height - r;
        p.py = p.y + (p.y - p.py) * 0.3;
      }
    }
  }

  /** Radial explosion: kick every particle near (x, y) away from the centre. */
  explode(x, y, radius, power) {
    for (const p of this.particles) {
      if (p.dead || p.invMass === 0) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > radius) continue;
      const fall = 1 - d / radius;
      const nx = d === 0 ? 0 : dx / d;
      const ny = d === 0 ? -1 : dy / d;
      const kick = power * fall;
      p.kick(nx * kick, ny * kick - kick * 0.35);
    }
  }
}
