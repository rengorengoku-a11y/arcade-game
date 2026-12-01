# Lumen Drift

An original arcade game for make.fun's **Make the best arcade game** bounty
(`best-arcade-game-20261201-2000`, $100, 50 paid, free entry).

Pilot a light-skiff through an asteroid reef. Blast drift-rocks, seekers, weavers
and bulwarks, grab the lumen shards they drop, and chain pickups into a combo
multiplier that pays more the hotter it runs. Waves escalate — every third wave
brings a bulwark — and kills sometimes drop a shield, rapid fire, or an extra life.

## How to play

- **Move:** WASD or arrow keys (thrust with drift physics)
- **Aim:** mouse
- **Fire:** click or hold Space
- **Pause:** P or Esc · **Mute:** M
- **Start / restart:** Space, Enter, or click

The HUD keeps the **score at the top centre**, **lives in the top-left corner**,
and the **wave number at the top right**; the combo multiplier and its timer sit
under the score. The game-over panel shows the final score, the best score, kills
and the wave reached, and restarts instantly.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

The game is plain static files under `game/` — no build step, no network request,
no library. Sound is synthesized in code with WebAudio (no sound files).

## Layout

- `main.ts` — the entrypoint: copies `game/` + `screenshots/` to `/output` and
  writes `dossier.json` with the vendored make.fun library
- `game/index.html` + `game/src/` — the game itself, split by job:
  `config.js` (tuning), `random.js` (seeded RNG), `audio.js` (synth blips),
  `input.js` (keyboard + mouse), `world.js` (rules, waves, collisions),
  `render.js` (canvas drawing + HUD), `shots.js` (screenshot scenes),
  `main.js` (boot + fixed-step loop)
- `screenshots/` — 4 PNGs, 1280x720: title, mid-wave play, late-wave play,
  game over with final score
- `tests/test.mjs` — 18 logic tests (`node --test tests/test.mjs`)
- `tools/render-shots.mjs` — renders the screenshots with the game's own draw
  code in Node (see the note below)
- `shots.json` — the `?shot=` scenes behind each screenshot
- `vendor/makefun-game.ts` — the kit's library, unchanged

## Screenshots — an honest note

No desktop browser is available in this environment (the bundled Chromium
refuses to start headless here), so the screenshots are **Node renders of the
game's own code, not desktop Chrome captures**: `tools/render-shots.mjs` loads
the real `world.js`, `render.js` and `shots.js`, stages each scene with the
game's own autopilot (`?shot=` scenes, seed 7), and paints the canvas calls
with a small software rasterizer (text uses a 5x7 bitmap font instead of the
system font). The frames are what a real game looks like — same seeded
simulation the browser plays — only the pixels are painted by the tool instead
of a browser's canvas. Nothing is edited, composited or borrowed.

## Hand in

```sh
node --test tests/test.mjs
node tools/render-shots.mjs
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
