// RuntuhWorks — game bootstrap and loop.
// One job: own the Game object (simulation, level, bodies, score, renderer,
// tools, input, sounds), run the fixed-step loop, and stage ?scene= demo scenes
// for screenshots. Physics is physics.js, bodies are world.js, drawing is
// render.js, input is input.js, tools are tools.js, sound is audio.js.

import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import { stageScene } from './scenes.js';
import { Tools } from './tools.js';
import { PhysicsWorld } from './physics.js';
import {
  CHALLENGES,
  GROUND_Y,
  Level,
  ScoreKeeper,
  WORLD_H,
  WORLD_W,
  makeBall,
  makeBox,
  makeCart,
  makeCrate,
  makePlank,
  makeWheel,
  makeWreckingBall,
} from './world.js';

const STEP = 1 / 60;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.sounds = new SoundBank();
    this.score = new ScoreKeeper();
    this.bodies = [];
    this.springs = [];
    this.grab = null;
    this.paused = false;
    this.time = 0;
    this.shotMode = false;
    this.cartBody = null;
    this.bridgeBall = null;
    this.bridgeGoal = null;
    this.towerStartHeights = new Map();
    this.resetWorld();
    this.tools = new Tools(this);
    this.input = new Input(canvas, this);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resetWorld() {
    this.sim = new PhysicsWorld(WORLD_W, WORLD_H);
    this.level = new Level(this.sim);
    this.bodies = [];
    this.springs = [];
    this.grab = null;
    this.cartBody = null;
    this.bridgeBall = null;
    this.bridgeGoal = null;
    this.towerStartHeights = new Map();
  }

  resize() {
    // Size the backing store from the canvas's own CSS box (not the window:
    // the toolbar takes the top strip, so the window is taller than the canvas).
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.resize(w, h, dpr);
    // Resizing a canvas clears it; in shot mode redraw the staged frame.
    if (this.shotMode) this.renderer.draw(this);
  }

  addBody(body) {
    this.bodies.push(body);
    return body;
  }

  removeBody(body) {
    body.dead = true;
    for (const p of body.particles) p.dead = true;
    for (const c of body.constraints) c.broken = true;
    this.bodies = this.bodies.filter((b) => b !== body);
    this.renderer.burst(body.centre().x, body.centre().y, '#adb5bd', 10, 140);
  }

  nearestParticle(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const body of this.bodies) {
      for (const p of body.particles) {
        if (p.dead) continue;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
    }
    return best;
  }

  nearestBody(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const body of this.bodies) {
      const c = body.centre();
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < bestD) {
        bestD = d;
        best = body;
      }
    }
    return best;
  }

  /** The opening scene: the tower challenge, built and waiting to be smashed. */
  buildOpeningScene() {
    this.resetWorld();
    this.score.setChallenge('tower');
    // A crate tower, a wrecker hanging beside it, spare parts.
    // The tower stands on the right bank (solid ground); the pit is 520–760.
    // Centred stepped pyramid: each row is centred on the tower's axis (950),
    // so the mass stays balanced over the base and the stack does not lean.
    // Spacing 56 (crate 44 + corner particles radius 5 each side): any closer
    // and neighbouring crates' corner particles overlap at spawn and the tower
    // blows itself apart in the first step. Rows sit 48 apart for the same reason.
    const rows = [4, 3, 2];
    let y = GROUND_Y - 23;
    for (const count of rows) {
      const startX = 950 - ((count - 1) * 56) / 2;
      for (let i = 0; i < count; i += 1) {
        const x = startX + i * 56;
        const crate = makeCrate(this.sim, x, y, 44);
        this.addBody(crate);
        this.towerStartHeights.set(crate, { x, y });
      }
      y -= 48;
    }
    // The wrecker hangs over the pit, clear of the tower: at rest its ball must
    // not sit inside the tower, or the tower would collapse before the player
    // touches anything.
    const wrecker = makeWreckingBall(this.sim, 700, 70, 300);
    this.addBody(wrecker);
    // Hang the ball straight down from its anchor at rest (its built position
    // is diagonal and would start inside the tower).
    wrecker.ball.x = 700;
    wrecker.ball.y = 367;
    wrecker.ball.px = 700;
    wrecker.ball.py = 367;
    this.addBody(makeBox(this.sim, 180, GROUND_Y - 20, 40));
    this.addBody(makeCrate(this.sim, 240, GROUND_Y - 23, 44));
    this.addBody(makeWheel(this.sim, 330, GROUND_Y - 22, 22));
    this.addBody(makePlank(this.sim, 120, GROUND_Y - 80, 260, GROUND_Y - 60));
  }

  setChallenge(id) {
    const challenge = CHALLENGES.find((c) => c.id === id) ?? CHALLENGES[3];
    this.score.setChallenge(challenge.id);
    const picker = document.getElementById('challenge');
    if (picker) picker.value = challenge.id;
    // Each challenge opens with a fitting starter scene.
    this.resetWorld();
    if (challenge.id === 'tower') this.buildOpeningScene();
    else if (challenge.id === 'cart') this.buildCartScene();
    else if (challenge.id === 'bridge') this.buildBridgeScene();
    else this.buildFreeScene();
    this.score.setChallenge(challenge.id);
  }

  buildCartScene() {
    this.level.addGoal('cart-goal', 900, GROUND_Y - 110, 220, 110, 'GOL');
    this.cartBody = this.addBody(makeCart(this.sim, 300, GROUND_Y - 130));
    this.addBody(makeBox(this.sim, 880, GROUND_Y - 20, 40));
    this.addBody(makeCrate(this.sim, 940, GROUND_Y - 23, 44));
    this.addBody(makePlank(this.sim, 830, GROUND_Y - 70, 960, GROUND_Y - 90));
  }

  buildBridgeScene() {
    const goal = this.level.addGoal('bridge-goal', 820, GROUND_Y - 110, 180, 110, 'GOL');
    this.bridgeGoal = goal;
    // A ready-made starter bridge of three planks; the player extends it.
    const p1 = makePlank(this.sim, 520, GROUND_Y - 4, 572, GROUND_Y - 4);
    const p2 = makePlank(this.sim, 572, GROUND_Y - 4, 624, GROUND_Y - 4);
    const p3 = makePlank(this.sim, 624, GROUND_Y - 4, 676, GROUND_Y - 4);
    p1.particles[0].invMass = 0;
    this.addBody(p1);
    this.addBody(p2);
    this.addBody(p3);
    this.addBody(makeBall(this.sim, 300, GROUND_Y - 120, 16, { color: '#e4572e' }));
    this.bridgeBall = this.bodies[this.bodies.length - 1];
    this.addBody(makeCrate(this.sim, 180, GROUND_Y - 23, 44));
    this.addBody(makeBox(this.sim, 240, GROUND_Y - 20, 40));
  }

  buildFreeScene() {
    this.addBody(makeBox(this.sim, 200, GROUND_Y - 20, 40));
    this.addBody(makeCrate(this.sim, 280, GROUND_Y - 23, 44));
    this.addBody(makeBall(this.sim, 400, GROUND_Y - 16, 16));
    this.addBody(makeWheel(this.sim, 500, GROUND_Y - 22, 22));
    this.addBody(makePlank(this.sim, 600, GROUND_Y - 60, 740, GROUND_Y - 80));
    this.addBody(makeWreckingBall(this.sim, 900, 70, 260));
  }

  resetChallenge() {
    this.setChallenge(this.score.challengeId);
  }

  clearBodies() {
    const keep = this.bodies.filter((b) => b.kind === 'wrecker');
    for (const body of this.bodies) {
      if (body.kind === 'wrecker') continue;
      body.dead = true;
      for (const p of body.particles) p.dead = true;
      for (const c of body.constraints) c.broken = true;
    }
    this.bodies = keep;
    this.towerStartHeights.clear();
    this.sounds.click();
  }

  toggleGravity() {
    this.sim.gravity = -this.sim.gravity;
    const btn = document.getElementById('btn-gravity');
    if (btn) btn.textContent = this.sim.gravity > 0 ? '⬇ Gravitasi' : '⬆ Gravitasi';
    this.score.add(0, this.sim.gravity > 0 ? 'Gravitasi normal' : 'Gravitasi terbalik!');
  }

  /** Detonate a bomb body: explosion kick, effects, sound, and removal. */
  detonateBomb(body) {
    const c = body.centre();
    this.sim.explode(c.x, c.y, 190, 16);
    this.renderer.ring(c.x, c.y, '#ff9f1c');
    this.renderer.burst(c.x, c.y, '#ff6b35', 26, 380);
    this.renderer.burst(c.x, c.y, '#ffd166', 18, 260);
    this.renderer.shake = 12;
    this.renderer.flash = 1;
    this.sounds.explosion();
    this.removeBody(body);
  }

  /** One fixed simulation step: physics, grab spring, bombs, scoring, sounds. */
  stepSim(dt) {
    // Grab spring: pull the held particle toward the cursor.
    if (this.grab && this.grab.particle && !this.grab.particle.dead) {
      const p = this.grab.particle;
      const k = p.invMass === 0 ? 0 : 0.3;
      p.x += (this.grab.target.x - p.x) * k;
      p.y += (this.grab.target.y - p.y) * k;
    }
    const before = new Map();
    for (const body of this.bodies) {
      if (body.kind === 'bomb') {
        const p = body.particles[0];
        before.set(body, p.speed());
      }
    }
    this.sim.step(dt);
    // Bombs detonate on a hard impact (fast particle touching something solid).
    for (const [body, speedBefore] of before) {
      if (body.dead) continue;
      const p = body.particles[0];
      if (speedBefore < 9 || p.speed() > 3) continue;
      // Speed collapsed suddenly: it hit something.
      const nearGround = p.y + p.radius >= GROUND_Y - 4;
      const nearBody = this.bodies.some(
        (other) => other !== body && other.particles.some((q) => !q.dead && Math.hypot(q.x - p.x, q.y - p.y) < q.radius + p.radius + 6),
      );
      if (nearGround || nearBody) this.detonateBomb(body);
    }
    // Impact thuds: heavy particles landing fast.
    for (const body of this.bodies) {
      for (const p of body.particles) {
        if (p.dead || p.invMass === 0) continue;
        const v = p.speed();
        if (v > 10 && p.y + p.radius >= GROUND_Y - 2) this.sounds.thud(v / 22);
      }
    }
    // Challenge scoring.
    if (this.score.challengeId === 'tower') {
      this.score.checkTower(this.bodies, this.towerStartHeights);
    } else if (this.score.challengeId === 'cart' && this.cartBody) {
      const goal = this.level.goals.find((g) => g.id === 'cart-goal');
      if (goal) {
        this.score.checkCartGoal(this.cartBody, goal, this.level);
        goal.lit = this.score.cartScored;
      }
    } else if (this.score.challengeId === 'bridge' && this.bridgeBall) {
      const goal = this.level.goals.find((g) => g.id === 'bridge-goal');
      if (goal) {
        this.score.checkBridgeGoal(this.bridgeBall, goal, this.level);
        goal.lit = this.score.bridgeScored;
      }
    }
    if (this.score.won) this.sounds.win();
    this.score.tick(dt);
    this.time += dt;
  }

  /** Start the loop, or stage a deterministic scene when ?scene= is given. */
  start() {
    const params = new URLSearchParams(window.location.search);
    const scene = params.get('scene');
    if (scene) {
      stageScene(scene, this);
      // Keep redrawing the staged frame: a late resize clears the canvas,
      // and headless screenshots may land after one.
      const redraw = () => {
        this.renderer.draw(this);
        requestAnimationFrame(redraw);
      };
      requestAnimationFrame(redraw);
      return;
    }
    this.buildOpeningScene();
    let last = performance.now();
    let acc = 0;
    const frame = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!this.paused) {
        acc += dt;
        let n = 0;
        while (acc >= STEP && n < 5) {
          this.stepSim(STEP);
          acc -= STEP;
          n += 1;
        }
        if (n === 5) acc = 0;
      }
      this.renderer.draw(this);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
}

const canvas = document.getElementById('game');
const game = new Game(canvas);
game.start();
