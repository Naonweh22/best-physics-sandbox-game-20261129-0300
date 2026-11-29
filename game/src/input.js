// RuntuhWorks — mouse and keyboard input.
// One job: turn pointer and key events into game actions — grab and drag bodies
// with a spring, click tools, spawn at the cursor, pin, delete, and shortcuts.
// Tool definitions and spawning live in tools.js; this file only routes input.

import { WORLD_H, WORLD_W } from './world.js';

export class Input {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.pointer = { x: 0, y: 0, down: false };
    this.grabSpring = null;
    this.springAnchor = null;
    this.panStart = null;
    this.bind();
  }

  bind() {
    const canvas = this.canvas;
    canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    canvas.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('blur', () => this.releaseGrab());
  }

  canvasPos(e) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  onDown(e) {
    this.game.sounds.ensure();
    const pos = this.canvasPos(e);
    this.pointer = { x: pos.x, y: pos.y, down: true };
    const world = this.game.renderer.toWorld(pos.x, pos.y);
    if (world.y < 0 || world.y > WORLD_H || world.x < 0 || world.x > WORLD_W) return;
    const tool = this.game.tools.current;
    if (tool.id === 'grab') {
      this.startGrab(world);
    } else if (tool.id === 'delete') {
      this.game.tools.deleteAt(world.x, world.y);
    } else if (tool.id === 'pin') {
      this.game.tools.pinAt(world.x, world.y);
    } else if (tool.id === 'spring') {
      this.springAt(world);
    } else {
      this.game.tools.spawnAt(tool.id, world.x, world.y);
    }
  }

  onMove(e) {
    const pos = this.canvasPos(e);
    this.pointer.x = pos.x;
    this.pointer.y = pos.y;
    if (!this.pointer.down) return;
    const world = this.game.renderer.toWorld(pos.x, pos.y);
    if (this.game.tools.current.id === 'grab' && this.grabSpring) {
      this.grabSpring.target = world;
    }
  }

  onUp() {
    this.pointer.down = false;
    this.releaseGrab();
    this.springAnchor = null;
  }

  /** Grab the nearest particle and hold it to the cursor with a spring. */
  startGrab(world) {
    const p = this.game.nearestParticle(world.x, world.y, 42);
    if (!p) return;
    this.grabSpring = { particle: p, target: { x: world.x, y: world.y } };
    this.game.grab = this.grabSpring;
    this.game.sounds.click();
  }

  releaseGrab() {
    if (this.grabSpring) {
      this.grabSpring = null;
      this.game.grab = null;
    }
  }

  /** Spring tool: first click picks a particle, second click links it with a spring. */
  springAt(world) {
    const p = this.game.nearestParticle(world.x, world.y, 42);
    if (!p) return;
    if (!this.springAnchor) {
      this.springAnchor = p;
      this.game.sounds.click();
      return;
    }
    if (this.springAnchor !== p) {
      this.game.tools.makeSpringBetween(this.springAnchor, p);
      this.game.sounds.spring();
    }
    this.springAnchor = null;
  }

  onKey(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const key = e.key.toLowerCase();
    const tools = this.game.tools;
    if (key >= '1' && key <= '9') {
      const tool = tools.list[Number(key) - 1];
      if (tool) {
        tools.select(tool.id);
        e.preventDefault();
      }
      return;
    }
    switch (key) {
      case ' ':
        this.game.paused = !this.game.paused;
        e.preventDefault();
        break;
      case 'r':
        this.game.resetChallenge();
        break;
      case 'g':
        this.game.toggleGravity();
        break;
      case 'c':
        this.game.clearBodies();
        break;
      case 'm':
        this.game.sounds.toggleMute();
        break;
      case 'delete':
      case 'backspace':
        tools.select('delete');
        break;
      default:
        break;
    }
  }
}
