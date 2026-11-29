// RuntuhWorks — rendering.
// One job: draw the world on the canvas — sky, ground, static segments,
// bodies, ropes/springs, particles, and the in-canvas HUD (score, challenge,
// banners). The DOM toolbar lives in tools.js; this file never touches it.

import { GROUND_Y, WORLD_H, WORLD_W } from './world.js';

/** A short-lived visual effect: debris dots, impact stars, shock rings. */
export class Effect {
  constructor(kind, x, y, opts = {}) {
    this.kind = kind;
    this.x = x;
    this.y = y;
    this.life = opts.life ?? 0.6;
    this.maxLife = this.life;
    this.vx = opts.vx ?? 0;
    this.vy = opts.vy ?? 0;
    this.size = opts.size ?? 4;
    this.color = opts.color ?? '#ffd166';
  }

  step(dt) {
    this.life -= dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vy += 500 * dt;
  }

  get alive() {
    return this.life > 0;
  }

  get alpha() {
    return Math.max(0, this.life / this.maxLife);
  }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.effects = [];
    this.shake = 0;
    this.flash = 0;
  }

  addEffect(effect) {
    this.effects.push(effect);
  }

  burst(x, y, color, count = 14, speed = 220) {
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const s = speed * (0.4 + Math.random() * 0.8);
      this.addEffect(new Effect('dot', x, y, {
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 120,
        size: 2 + Math.random() * 4,
        color,
        life: 0.5 + Math.random() * 0.5,
      }));
    }
  }

  ring(x, y, color = '#ff9f1c') {
    this.addEffect(new Effect('ring', x, y, { size: 8, color, life: 0.45 }));
  }

  resize(cssW, cssH, dpr) {
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.cssW = cssW;
    this.cssH = cssH;
  }

  /** Scale so the 1280x480 world fits the canvas, letterboxed. */
  viewTransform() {
    const s = Math.min(this.cssW / WORLD_W, this.cssH / WORLD_H);
    const ox = (this.cssW - WORLD_W * s) / 2;
    const oy = (this.cssH - WORLD_H * s) / 2;
    return { s, ox, oy };
  }

  toWorld(px, py) {
    const { s, ox, oy } = this.viewTransform();
    return { x: (px - ox) / s, y: (py - oy) / s };
  }

  draw(game) {
    const ctx = this.ctx;
    const { s, ox, oy } = this.viewTransform();
    ctx.save();
    if (this.shake > 0) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      this.shake *= 0.86;
      if (this.shake < 0.5) this.shake = 0;
    }
    this.drawSky(ctx);
    ctx.translate(ox, oy);
    ctx.scale(s, s);
    this.drawBackdrop(ctx, game.time);
    this.drawGoals(ctx, game.level);
    this.drawSegments(ctx, game.level);
    this.drawBodies(ctx, game);
    this.drawGrab(ctx, game);
    this.drawEffects(ctx);
    ctx.restore();
    this.drawHud(ctx, game);
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255, 240, 200, ${this.flash * 0.5})`;
      ctx.fillRect(0, 0, this.cssW, this.cssH);
      this.flash *= 0.8;
      if (this.flash < 0.02) this.flash = 0;
    }
  }

  drawSky(ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, this.cssH);
    g.addColorStop(0, '#7ec8e3');
    g.addColorStop(0.55, '#bfe6f2');
    g.addColorStop(1, '#ffe8b3');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.cssW, this.cssH);
    // Sun.
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(this.cssW - 130, 62, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 209, 102, 0.35)';
    ctx.beginPath();
    ctx.arc(this.cssW - 130, 62, 46, 0, Math.PI * 2);
    ctx.fill();
  }

  drawBackdrop(ctx, time) {
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const clouds = [
      [120, 66, 70], [420, 44, 90], [760, 80, 60], [1080, 52, 80],
    ];
    for (const [x, y, w] of clouds) {
      const cx = ((x + time * 6) % (WORLD_W + 240)) - 120;
      ctx.beginPath();
      ctx.ellipse(cx, y, w, 16, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + w * 0.5, y + 6, w * 0.6, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant hills.
    ctx.fillStyle = '#8fbf7f';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.quadraticCurveTo(220, GROUND_Y - 130, 480, GROUND_Y);
    ctx.quadraticCurveTo(760, GROUND_Y - 110, 1040, GROUND_Y);
    ctx.quadraticCurveTo(1180, GROUND_Y - 70, WORLD_W, GROUND_Y - 40);
    ctx.lineTo(WORLD_W, GROUND_Y);
    ctx.closePath();
    ctx.fill();
    // Far trees.
    ctx.fillStyle = '#5d8a4a';
    for (const [x, h] of [[90, 34], [150, 26], [700, 30], [860, 24], [1180, 30]]) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y - h);
      ctx.lineTo(x - 12, GROUND_Y);
      ctx.lineTo(x + 12, GROUND_Y);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawGoals(ctx, level) {
    for (const goal of level.goals) {
      const pulse = goal.lit ? 0.55 + 0.25 * Math.sin(Date.now() / 180) : 0.22;
      ctx.fillStyle = goal.lit ? `rgba(76, 201, 107, ${pulse})` : `rgba(76, 201, 107, ${pulse})`;
      ctx.fillRect(goal.x, goal.y, goal.w, goal.h);
      ctx.strokeStyle = '#2f9e44';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(goal.x, goal.y, goal.w, goal.h);
      ctx.setLineDash([]);
      // Checkered flag on a pole.
      const fx = goal.x + goal.w / 2;
      ctx.strokeStyle = '#343a40';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(fx, goal.y);
      ctx.lineTo(fx, goal.y - 34);
      ctx.stroke();
      for (let r = 0; r < 2; r += 1) {
        for (let c = 0; c < 4; c += 1) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#212529' : '#ffffff';
          ctx.fillRect(fx + c * 8, goal.y - 34 + r * 8, 8, 8);
        }
      }
      ctx.fillStyle = '#1b4332';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(goal.label, fx, goal.y + goal.h + 20);
    }
  }

  drawSegments(ctx, level) {
    for (const seg of level.segments) {
      const isPitWall = seg.y2 === WORLD_H && seg.y1 === GROUND_Y;
      ctx.strokeStyle = isPitWall ? '#7d5a2e' : '#6b4f2a';
      ctx.lineWidth = isPitWall ? 6 : 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();
    }
    // Ground fill: grass strip over dirt.
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(0, GROUND_Y, 520, WORLD_H - GROUND_Y);
    ctx.fillRect(760, GROUND_Y, WORLD_W - 760, WORLD_H - GROUND_Y);
    ctx.fillStyle = '#69b578';
    ctx.fillRect(0, GROUND_Y - 4, 520, 10);
    ctx.fillRect(760, GROUND_Y - 4, WORLD_W - 760, 10);
    // Dirt speckles.
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    for (let x = 20; x < WORLD_W; x += 46) {
      if (x > 520 && x < 760) continue;
      ctx.fillRect(x, GROUND_Y + 14, 10, 4);
      ctx.fillRect(x + 18, GROUND_Y + 28, 8, 4);
    }
    // Pit darkness.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(520, GROUND_Y, 240, WORLD_H - GROUND_Y);
    ctx.fillStyle = '#e9c46a';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('JURANG', 640, GROUND_Y + 24);
  }

  drawBodies(ctx, game) {
    for (const body of game.bodies) {
      if (body.dead) continue;
      switch (body.kind) {
        case 'box':
        case 'crate':
          this.drawQuad(ctx, body);
          break;
        case 'plank':
          this.drawPlank(ctx, body);
          break;
        case 'ball':
        case 'bomb':
          this.drawBall(ctx, body);
          break;
        case 'wheel':
          this.drawWheel(ctx, body);
          break;
        case 'cart':
          this.drawCart(ctx, body);
          break;
        case 'wrecker':
          this.drawWrecker(ctx, body);
          break;
        default:
          this.drawBall(ctx, body);
      }
    }
    // Springs and ropes drawn on top so they read clearly.
    for (const c of game.sim.constraints) {
      if (c.type === 'rope') {
        ctx.strokeStyle = '#8d6b3d';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(c.a.x, c.a.y);
        ctx.lineTo(c.b.x, c.b.y);
        ctx.stroke();
      } else if (c.type === 'spring') {
        this.drawSpring(ctx, c.a, c.b);
      }
    }
  }

  drawQuad(ctx, body) {
    const pts = body.particles;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = body.color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(60, 30, 5, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (body.kind === 'crate') {
      // Cross brace + nails.
      ctx.strokeStyle = 'rgba(60, 30, 5, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.moveTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[3].x, pts[3].y);
      ctx.stroke();
    }
    // Centre dot shows the mass.
    const c = body.centre();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(c.x, c.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  drawPlank(ctx, body) {
    const a = body.particles[0];
    const b = body.particles[body.particles.length - 1];
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(ang);
    ctx.fillStyle = body.color;
    ctx.fillRect(0, -7, len, 14);
    ctx.strokeStyle = 'rgba(90, 50, 10, 0.6)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, -7, len, 14);
    // Wood grain.
    ctx.strokeStyle = 'rgba(120, 70, 20, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(6, -2);
    ctx.lineTo(len - 6, -2);
    ctx.moveTo(6, 3);
    ctx.lineTo(len - 6, 3);
    ctx.stroke();
    ctx.restore();
  }

  drawBall(ctx, body) {
    const p = body.particles[0];
    const r = body.radius ?? p.radius;
    const g = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.35, r * 0.15, p.x, p.y, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.25, body.color);
    g.addColorStop(1, '#3a1c0d');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (body.kind === 'bomb') {
      // Fuse spark.
      ctx.strokeStyle = '#6c757d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - r);
      ctx.quadraticCurveTo(p.x + 6, p.y - r - 10, p.x + 12, p.y - r - 8);
      ctx.stroke();
      ctx.fillStyle = '#ffd60a';
      ctx.beginPath();
      ctx.arc(p.x + 12, p.y - r - 8, 4 + Math.random() * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('💣', p.x, p.y + 5);
    }
  }

  drawWheel(ctx, body) {
    const hub = body.particles[0];
    const r = body.radius ?? 20;
    ctx.fillStyle = '#212529';
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = body.color;
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, r - 5, 0, Math.PI * 2);
    ctx.fill();
    // Spokes.
    ctx.strokeStyle = '#e9ecef';
    ctx.lineWidth = 3;
    for (let i = 1; i < body.particles.length; i += 1) {
      const p = body.particles[i];
      ctx.beginPath();
      ctx.moveTo(hub.x, hub.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    ctx.fillStyle = '#adb5bd';
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  drawCart(ctx, body) {
    for (const w of body.wheels) this.drawWheel(ctx, w);
    this.drawPlank(ctx, body.chassis);
    // A little flag on the chassis so the cart reads as a vehicle.
    const c = body.chassis.centre();
    ctx.strokeStyle = '#343a40';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - 7);
    ctx.lineTo(c.x, c.y - 26);
    ctx.stroke();
    ctx.fillStyle = '#e4572e';
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - 26);
    ctx.lineTo(c.x + 16, c.y - 21);
    ctx.lineTo(c.x, c.y - 16);
    ctx.closePath();
    ctx.fill();
  }

  drawWrecker(ctx, body) {
    const ball = body.ball;
    const r = body.radius ?? 24;
    ctx.strokeStyle = '#5a4632';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(body.anchor.x, body.anchor.y);
    ctx.lineTo(ball.x, ball.y);
    ctx.stroke();
    // Crane anchor.
    ctx.fillStyle = '#495057';
    ctx.fillRect(body.anchor.x - 26, body.anchor.y - 6, 52, 8);
    const g = ctx.createRadialGradient(ball.x - 8, ball.y - 8, 4, ball.x, ball.y, r);
    g.addColorStop(0, '#adb5bd');
    g.addColorStop(1, '#343a40');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#212529';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Studs.
    ctx.fillStyle = '#868e96';
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(ball.x + Math.cos(a) * (r - 5), ball.y + Math.sin(a) * (r - 5), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawSpring(ctx, a, b) {
    const coils = 7;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    ctx.strokeStyle = '#e63946';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    for (let i = 1; i < coils; i += 1) {
      const t = i / coils;
      const off = i % 2 === 0 ? 7 : -7;
      ctx.lineTo(a.x + dx * t + nx * off, a.y + dy * t + ny * off);
    }
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  drawGrab(ctx, game) {
    const grab = game.grab;
    if (!grab || !grab.particle) return;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(grab.x, grab.y);
    ctx.lineTo(grab.particle.x, grab.particle.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(grab.x, grab.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  drawEffects(ctx) {
    for (const e of this.effects) {
      if (!e.alive) continue;
      ctx.globalAlpha = e.alpha;
      if (e.kind === 'ring') {
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size + (1 - e.alpha) * 90, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = e.color;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    this.effects = this.effects.filter((e) => e.alive);
  }

  /** In-canvas HUD: title, score, challenge line, banners. Drawn after restore, in CSS pixels. */
  drawHud(ctx, game) {
    const score = game.score;
    ctx.textAlign = 'left';
    // Title block (below the DOM toolbar).
    ctx.fillStyle = 'rgba(20, 30, 40, 0.55)';
    ctx.beginPath();
    ctx.roundRect(12, 64, 300, 64, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('RUNTUH WORKS', 24, 88);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#ffe8b3';
    ctx.fillText(`${score.challenge.name}  •  Target ${score.challenge.target || '—'}`, 24, 110);
    // Score pill, top right.
    const label = `SKOR ${score.score}`;
    ctx.font = 'bold 20px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 32;
    ctx.fillStyle = score.won ? '#2f9e44' : 'rgba(20, 30, 40, 0.65)';
    ctx.beginPath();
    ctx.roundRect(this.cssW - w - 12, 64, w, 40, 20);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(label, this.cssW - w / 2 - 12, 91);
    // Message / banner.
    if (score.messageTimer > 0 && score.message) {
      ctx.globalAlpha = Math.min(1, score.messageTimer);
      ctx.font = 'bold 17px system-ui, sans-serif';
      const mw = ctx.measureText(score.message).width + 36;
      ctx.fillStyle = score.won ? '#2f9e44' : 'rgba(33, 37, 41, 0.8)';
      ctx.beginPath();
      ctx.roundRect((this.cssW - mw) / 2, this.cssH - 52, mw, 36, 18);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText(score.message, this.cssW / 2, this.cssH - 29);
      ctx.globalAlpha = 1;
    }
    // Hint line at the bottom.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Seret untuk memegang • Klik toolbar atau tekan 1–9 untuk alat • Spasi jeda • R reset • G gravitasi', 12, this.cssH - 12);
  }
}
