// RuntuhWorks — deterministic demo scenes.
// One job: build the four screenshot scenes (?scene=tower|cart|bridge|free) and
// step the simulation a fixed number of steps, so every screenshot is a real
// render of the game's own code and the same scene always gives the same frame.
// Nothing here uses Math.random: scenes use a seeded RNG and fixed step counts.

import { Constraint } from './physics.js';
import { GROUND_Y, WORLD_W, makeBall, makeBox, makeCart, makeCrate, makePlank, makeWheel, makeWreckingBall, mulberry32 } from './world.js';

const STEP = 1 / 60;

/** Step the game forward `steps` fixed steps without playing sounds. */
function runSteps(game, steps) {
  const count = game.stepOverride > 0 ? game.stepOverride : steps;
  for (let i = 0; i < count; i += 1) game.stepSim(STEP);
}

/** A tower of crates on flat ground, centred at (cx, GROUND_Y). */
function buildTower(game, cx, rng) {
  const startHeights = game.towerStartHeights;
  // A centred stepped pyramid: each row is centred on the tower's axis, so
  // the mass stays balanced over the base and the stack does not lean. The
  // half-offset rows mean an upper crate's corners land between the crates
  // below; with substepped physics they settle into the gaps instead of
  // tunnelling through, and the tightened tower scoring (y +100 / x +150)
  // does not count that settling as a fall.
  const rows = [4, 3, 2];
  // Spacing 56 (crate 44 + corner particles radius 5 each side): any closer
  // and neighbouring crates' corner particles overlap at spawn and the tower
  // blows itself apart in the first step. Rows sit 48 apart for the same reason.
  const spacing = 56;
  const rowStep = 48;
  let y = GROUND_Y - 23;
  for (const count of rows) {
    const startX = cx - ((count - 1) * spacing) / 2;
    for (let i = 0; i < count; i += 1) {
      const x = startX + i * spacing + (rng() - 0.5) * 2;
      const crate = makeCrate(game.sim, x, y, 44);
      game.addBody(crate);
      startHeights.set(crate, { x, y });
    }
    y -= rowStep;
  }
  return { topY: y };
}

/** Tower scene: a wrecking ball swings into the crate tower; the bomb on top pops. */
export function sceneTower(game) {
  game.score.setChallenge('tower');
  const rng = mulberry32(20261129);
  // The tower stands on the right bank (solid ground); the pit is 520–760.
  buildTower(game, 950, rng);
  // Scattered spare parts on the left, so the scene reads as a build site.
  game.addBody(makeBox(game.sim, 180, GROUND_Y - 20, 40));
  game.addBody(makeCrate(game.sim, 240, GROUND_Y - 23, 44));
  game.addBody(makePlank(game.sim, 120, GROUND_Y - 80, 260, GROUND_Y - 60));
  game.addBody(makeWheel(game.sim, 330, GROUND_Y - 22, 22));
  // The wrecking ball: anchored above the tower, pulled back, released to smash it.
  const wrecker = makeWreckingBall(game.sim, 950, 70, 300);
  game.addBody(wrecker);
  wrecker.ball.x = 730;
  wrecker.ball.y = 190;
  wrecker.ball.px = 730;
  wrecker.ball.py = 190;
  // Kick it toward the tower: the pendulum alone only leans the ball against
  // the tower's left face, and the settled tower is too solid to fall from a
  // gentle push. The kick slams it in. (6 was far too much — the ball flew
  // clean over the tower; 2.5 lands the hit.)
  wrecker.ball.kick(2.5, 0);
  // A bomb perched on the tower's left shoulder: it falls and pops mid-collapse.
  const bomb = game.addBody(makeBall(game.sim, 890, 210, 14, { color: '#22223b' }));
  bomb.kind = 'bomb';
  // Let the ball swing in and the tower settle, then pop the bomb inside the
  // tower: the settled tower is too solid for the ball alone to knock down,
  // but the explosion scatters it. (Stepped directly, not via runSteps, so a
  // ?steps= override still splits the scene 40/60 around the detonation.)
  const total = game.stepOverride > 0 ? game.stepOverride : 150;
  const before = Math.floor(total * 0.4);
  for (let i = 0; i < before; i += 1) game.stepSim(STEP);
  game.detonateBomb(bomb);
  for (let i = before; i < total; i += 1) game.stepSim(STEP);
}

/** Cart scene: a cart launches off the ramp and flies over the pit. */
export function sceneCart(game) {
  game.score.setChallenge('cart');
  game.level.addGoal('cart-goal', 900, GROUND_Y - 110, 220, 110, 'GOL');
  const cart = makeCart(game.sim, 300, GROUND_Y - 130);
  game.addBody(cart);
  game.cartBody = cart;
  // Launch it: a strong kick up the ramp.
  for (const p of cart.particles) p.kick(3.1, -1.9);
  // Spare parts and a plank bridge-in-progress on the right bank.
  game.addBody(makeBox(game.sim, 880, GROUND_Y - 20, 40));
  game.addBody(makeCrate(game.sim, 940, GROUND_Y - 23, 44));
  game.addBody(makePlank(game.sim, 830, GROUND_Y - 70, 960, GROUND_Y - 90));
  game.addBody(makeWheel(game.sim, 1080, GROUND_Y - 22, 22));
  game.addBody(makeBall(game.sim, 1150, GROUND_Y - 16, 16, { color: '#2a9d8f' }));
  runSteps(game, 32);
}

/** Bridge scene: planks span the pit, a ball rolls across toward the goal. */
export function sceneBridge(game) {
  game.score.setChallenge('bridge');
  const goal = game.level.addGoal('bridge-goal', 820, GROUND_Y - 110, 180, 110, 'GOL');
  game.bridgeGoal = goal;
  // The player's bridge: five planks chained across the pit, pinned at both ends
  // and in the middle. The planks meet end to end with no overlap: any slack
  // would sag the chain into a valley the ball cannot climb out of. The deck
  // slopes gently down toward the goal so the ball keeps rolling.
  for (let i = 0; i < 5; i += 1) {
    const x1 = 520 + i * 48;
    const y = GROUND_Y - 10 + i * 3;
    const plank = makePlank(game.sim, x1, y, x1 + 48, y);
    game.addBody(plank);
    // The demo bridge is pinned at every joint: a chain of planks sags into a
    // valley under the ball's weight and traps it, so the shot pins each plank
    // the way a player would pin a finished bridge.
    plank.particles[0].invMass = 0;
    if (i === 4) plank.particles[plank.particles.length - 1].invMass = 0;
  }
  // Link neighbouring planks with short rods so the bridge holds together.
  // The links are given a generous break distance: a demo bridge should sag
  // under load, not snap the moment the ball rolls onto it.
  const planks = game.bodies.filter((b) => b.kind === 'plank');
  for (let i = 0; i < planks.length - 1; i += 1) {
    const a = planks[i].particles[planks[i].particles.length - 1];
    const b = planks[i + 1].particles[0];
    const link = new Constraint(a, b, Math.hypot(b.x - a.x, b.y - a.y), 'rod', 1);
    link.breakAt = 60;
    game.sim.addConstraint(link);
  }
  // A ball rolls in from the left ramp toward the goal.
  const ball = makeBall(game.sim, 300, GROUND_Y - 120, 16, { color: '#e4572e' });
  game.addBody(ball);
  game.bridgeBall = ball;
  for (const p of ball.particles) p.kick(11, -2);
  // Construction extras on both banks.
  game.addBody(makeCrate(game.sim, 180, GROUND_Y - 23, 44));
  game.addBody(makeBox(game.sim, 240, GROUND_Y - 20, 40));
  game.addBody(makeWheel(game.sim, 900, GROUND_Y - 22, 22));
  game.addBody(makePlank(game.sim, 1000, GROUND_Y - 60, 1130, GROUND_Y - 80));
  runSteps(game, 100);
}

/** Free-build scene: a busy yard of parts mid-tumble. */
export function sceneFree(game) {
  game.score.setChallenge('free');
  const rng = mulberry32(777);
  buildTower(game, 950, rng);
  game.addBody(makeCart(game.sim, 300, GROUND_Y - 110));
  game.addBody(makeWreckingBall(game.sim, 620, 70, 260));
  const spots = [
    [140, 300], [220, 380], [420, 200], [520, 340], [760, 160], [1120, 300],
  ];
  for (const [x, y] of spots) {
    const pick = Math.floor(rng() * 4);
    if (pick === 0) game.addBody(makeBox(game.sim, x, y, 40));
    else if (pick === 1) game.addBody(makeBall(game.sim, x, y, 15 + rng() * 8));
    else if (pick === 2) game.addBody(makeWheel(game.sim, x, y, 20));
    else game.addBody(makePlank(game.sim, x - 50, y, x + 50, y + (rng() - 0.5) * 30));
  }
  runSteps(game, 90);
}

/** Build the named scene (tower, cart, bridge, free; anything else is tower). */
export function stageScene(name, game) {
  game.resetWorld();
  game.shotMode = true;
  game.time = 12.5;
  // ?steps=N overrides the scene's fixed step count (tuning aid for shots).
  const params = new URLSearchParams(window.location.search);
  const override = Number(params.get('steps'));
  game.stepOverride = Number.isFinite(override) && override > 0 ? override : 0;
  if (name === 'cart') sceneCart(game);
  else if (name === 'bridge') sceneBridge(game);
  else if (name === 'free') sceneFree(game);
  else sceneTower(game);
  // Keep the toolbar's challenge picker in sync with the staged scene.
  const picker = document.getElementById('challenge');
  if (picker) picker.value = game.score.challengeId;
  // No hint banner in the shot: it would cover the action for seconds.
  game.score.message = '';
  game.score.messageTimer = 0;
  game.renderer.draw(game);
}
