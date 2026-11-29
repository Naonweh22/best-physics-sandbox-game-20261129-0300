// RuntuhWorks — build and spawn tools.
// One job: own the toolbar (a DOM bar above the canvas) and what each tool does
// when the player clicks the world: spawn bodies, delete them, pin them, or link
// them with a spring. Physics bodies are built in world.js.

import {
  GROUND_Y,
  makeBall,
  makeBomb,
  makeBox,
  makeCrate,
  makePlank,
  makeSpring,
  makeWheel,
  makeWreckingBall,
} from './world.js';

/** The toolbar's tools, in order (keys 1–9 match this order). */
export const TOOL_DEFS = [
  { id: 'grab', name: 'Pegang', icon: '✋', hint: 'Seret benda' },
  { id: 'box', name: 'Balok', icon: '▣', hint: 'Balok kayu' },
  { id: 'crate', name: 'Peti', icon: '▤', hint: 'Peti berat' },
  { id: 'ball', name: 'Bola', icon: '●', hint: 'Bola pantul' },
  { id: 'plank', name: 'Papan', icon: '▬', hint: 'Papan panjang' },
  { id: 'wheel', name: 'Roda', icon: '◉', hint: 'Roda berputar' },
  { id: 'spring', name: 'Pegas', icon: '∿', hint: 'Klik 2 benda' },
  { id: 'bomb', name: 'Bom', icon: '💣', hint: 'Klik untuk meledak' },
  { id: 'wrecker', name: 'Bola Besi', icon: '⛓', hint: 'Bola penghancur' },
  { id: 'pin', name: 'Paku', icon: '📌', hint: 'Kunci di tempat' },
  { id: 'delete', name: 'Hapus', icon: '✕', hint: 'Hapus benda' },
];

export class Tools {
  constructor(game) {
    this.game = game;
    this.list = TOOL_DEFS;
    this.current = TOOL_DEFS[0];
    this.buildToolbar();
  }

  buildToolbar() {
    const bar = document.getElementById('toolbar');
    bar.innerHTML = '';
    for (const def of this.list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tool';
      btn.dataset.tool = def.id;
      btn.title = `${def.name} — ${def.hint}`;
      btn.innerHTML = `<span class="tool-icon">${def.icon}</span><span class="tool-name">${def.name}</span>`;
      btn.addEventListener('click', () => {
        this.game.sounds.ensure();
        this.select(def.id);
      });
      bar.appendChild(btn);
    }
    // Right side: challenge picker + actions.
    const side = document.createElement('div');
    side.className = 'toolbar-side';
    side.innerHTML = `
      <select id="challenge" aria-label="Tantangan">
        <option value="tower">🏰 Runtuhkan Menara</option>
        <option value="cart">🚗 Luncurkan Kereta</option>
        <option value="bridge">🌉 Jembatan Beban</option>
        <option value="free">🧱 Bangun Bebas</option>
      </select>
      <button type="button" id="btn-clear" title="Hapus semua benda (C)">🧹 Bersihkan</button>
      <button type="button" id="btn-pause" title="Jeda / lanjut (Spasi)">⏸ Jeda</button>
      <button type="button" id="btn-gravity" title="Balik gravitasi (G)">⬇ Gravitasi</button>
    `;
    bar.appendChild(side);
    document.getElementById('challenge').addEventListener('change', (e) => {
      this.game.setChallenge(e.target.value);
    });
    document.getElementById('btn-clear').addEventListener('click', () => this.game.clearBodies());
    document.getElementById('btn-pause').addEventListener('click', () => {
      this.game.paused = !this.game.paused;
      document.getElementById('btn-pause').textContent = this.game.paused ? '▶ Lanjut' : '⏸ Jeda';
    });
    document.getElementById('btn-gravity').addEventListener('click', () => this.game.toggleGravity());
    this.markSelected();
  }

  select(id) {
    const def = this.list.find((t) => t.id === id);
    if (!def) return;
    this.current = def;
    this.game.sounds.click();
    this.markSelected();
  }

  markSelected() {
    for (const btn of document.querySelectorAll('#toolbar .tool')) {
      btn.classList.toggle('active', btn.dataset.tool === this.current.id);
    }
  }

  /** Spawn the current tool's body at (x, y), clamped inside the world. */
  spawnAt(id, x, y) {
    const game = this.game;
    const cx = Math.max(40, Math.min(1240, x));
    const cy = Math.max(70, Math.min(GROUND_Y - 30, y));
    let body = null;
    switch (id) {
      case 'box':
        body = makeBox(game.sim, cx, cy, 40);
        break;
      case 'crate':
        body = makeCrate(game.sim, cx, cy, 46);
        break;
      case 'ball':
        body = makeBall(game.sim, cx, cy, 16 + Math.random() * 8);
        break;
      case 'plank':
        body = makePlank(game.sim, cx - 55, cy, cx + 55, cy);
        break;
      case 'wheel':
        body = makeWheel(game.sim, cx, cy, 22);
        break;
      case 'bomb':
        body = makeBomb(game.sim, cx, cy);
        break;
      case 'wrecker':
        body = makeWreckingBall(game.sim, cx, 64, Math.max(90, cy - 64));
        break;
      default:
        return;
    }
    game.addBody(body);
    game.sounds.spawn();
    game.renderer.burst(cx, cy, '#ffd166', 8, 120);
  }

  /** Delete the body owning the nearest particle to (x, y). */
  deleteAt(x, y) {
    const body = this.game.nearestBody(x, y, 46);
    if (!body) return;
    this.game.removeBody(body);
    this.game.sounds.click();
  }

  /** Pin the nearest particle in place (weld it to the world). */
  pinAt(x, y) {
    const p = this.game.nearestParticle(x, y, 42);
    if (!p) return;
    p.invMass = 0;
    this.game.sounds.click();
    this.game.renderer.burst(p.x, p.y, '#adb5bd', 6, 80);
  }

  makeSpringBetween(a, b) {
    const c = makeSpring(this.game.sim, a, b);
    this.game.springs.push(c);
  }
}
