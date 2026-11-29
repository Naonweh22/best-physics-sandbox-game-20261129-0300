# RuntuhWorks — Sandbox Fisika 2D

![RuntuhWorks](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)
![Rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Naonweh22/best-physics-sandbox-game-20261129-0300/rank.svg)
![Reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Naonweh22/best-physics-sandbox-game-20261129-0300/reward.svg)

Entry untuk [best-physics-sandbox-game-20261129-0300](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300) di make.fun.

## Gamenya

**RuntuhWorks** adalah sandbox fisika 2D yang berjalan penuh offline di desktop
browser. Mesin verlet-nya sendiri (partikel + constraint jarak) mensimulasikan
balok, peti, papan, roda, bola, pegas, dan bom — semuanya bisa digabung,
diruntuhkan, dan dibangun ulang.

Bangun apa saja dari toolbar, lalu uji: gantung bola penghancur dari derek dan
ayunkan ke menara peti, luncurkan kereta beroda dari tanjakan melewati jurang,
atau bentangkan jembatan papan dan gelindingkan bola ke zona gol.

## Tantangan

- **🏰 Runtuhkan Menara** — jatuhkan menara peti dengan bola penghancur atau bom.
  Setiap peti yang jatuh = 100 poin.
- **🚗 Luncurkan Kereta** — bangun kereta beroda, luncurkan dari tanjakan, dan
  mendarat di zona gol di seberang jurang (500 poin).
- **🌉 Jembatan Beban** — sambung jurang dengan papan, gelindingkan bola ke zona
  gol tanpa jembatan runtuh (500 poin).
- **🧱 Bangun Bebas** — sandbox bebas tanpa target.

## Kontrol

- **Mouse**: seret untuk memegang benda, klik toolbar (atau tekan `1`–`9`) untuk
  memilih alat — Pegang, Balok, Peti, Bola, Papan, Roda, Pegas (klik dua benda),
  Bom, Bola Besi, Paku (mengunci benda di tempat), Hapus.
- **Spasi**: jeda / lanjut. **R**: ulang tantangan. **G**: balik gravitasi.
  **C**: bersihkan semua benda. **M**: bisu.

## Cara main

Buka `game/index.html` lewat server statis apa pun (mis. `node serve.ts`, lalu
http://localhost:8080). Tidak ada permintaan jaringan: semua skrip, suara
(WebAudio yang disintesis), dan gambar adalah file lokal.

## Struktur kode

- `game/src/physics.js` — mesin verlet: partikel, constraint, tabrakan.
- `game/src/world.js` — pembangun badan, level, dan aturan tantangan/skor.
- `game/src/render.js` — gambar canvas: langit, tanah, badan, efek, HUD.
- `game/src/input.js` — mouse, keyboard, dan pegangan pegas.
- `game/src/tools.js` — toolbar dan aksi tiap alat.
- `game/src/audio.js` — suara yang disintesis WebAudio (tanpa file audio).
- `game/src/scenes.js` — adegan demo deterministik untuk screenshot
  (`?scene=tower|cart|bridge|free`).
- `game/src/main.js` — bootstrap dan loop game.
- `main.ts` — menyerahkan game + screenshot ke `/output` beserta dossier.
- `vendor/makefun-game.ts` — pustaka make.fun dari kit (tidak diubah).

## Lisensi

MIT — lihat `LICENSE`.
