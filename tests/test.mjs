// Lumen Drift logic tests (Node 22, standard library only). Run from the entry root:
//   node --test tests/test.mjs
// The world is pure logic — no canvas, no browser — so every rule can be driven step by
// step with a fixed seed and checked exactly.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, EVENT_HIT, EVENT_KILL, EVENT_OVER, EVENT_SHARD, EVENT_WAVE, KIND_BULWARK, KIND_ROCK, KIND_SEEKER } from '../game/src/world.js';
import { createRandom } from '../game/src/random.js';
import { FIELD, STEP } from '../game/src/config.js';
import { stageShot } from '../game/src/shots.js';

const IDLE = { tx: 0, ty: 0, fire: false, aimX: FIELD.width / 2, aimY: 0 };

function freshWorld(seed = 11) {
  return createWorld(createRandom(seed));
}

function runSteps(world, count, input = IDLE) {
  let events = 0;
  for (let i = 0; i < count; i += 1) events |= world.step(STEP, input, false);
  return events;
}

/** Aim straight at the nearest active enemy and hold fire — the test driver's pilot. */
function aimAtNearest(world) {
  const s = world.state;
  let best = null;
  let bestDist = Infinity;
  for (const e of s.enemies) {
    if (!e.active) continue;
    const d = (e.x - s.player.x) ** 2 + (e.y - s.player.y) ** 2;
    if (d < bestDist) { bestDist = d; best = e; }
  }
  if (best === null) return { tx: 0, ty: 0, fire: false, aimX: s.player.x, aimY: s.player.y - 100 };
  return { tx: 0, ty: 0, fire: true, aimX: best.x, aimY: best.y };
}

test('a fresh world starts at score 0 with 3 lives, waiting for wave 1', () => {
  const world = freshWorld();
  assert.equal(world.state.score, 0);
  assert.equal(world.state.lives, 3);
  assert.equal(world.state.wave, 0);
  assert.equal(world.state.waveState, 'breather');
  assert.equal(world.state.combo, 0);
});

test('thrust moves the skiff and drag brings it back to a stop', () => {
  const world = freshWorld();
  const { x, y } = world.state.player;
  runSteps(world, 30, { tx: 1, ty: 0, fire: false, aimX: 900, aimY: 360 });
  assert.ok(world.state.player.x > x, 'thrust right should move the skiff right');
  assert.equal(world.state.player.y, y);
  runSteps(world, 600, IDLE);
  assert.ok(Math.hypot(world.state.player.vx, world.state.player.vy) < 1, 'drag should stop the skiff');
});

test('the skiff cannot leave the field', () => {
  const world = freshWorld();
  runSteps(world, 600, { tx: -1, ty: -1, fire: false, aimX: 0, aimY: 0 });
  const p = world.state.player;
  assert.ok(p.x >= 16 && p.x <= FIELD.width - 16);
  assert.ok(p.y >= 16 && p.y <= FIELD.height - 16);
});

test('firing looses a bullet toward the aim that flies straight', () => {
  const world = freshWorld();
  world.step(STEP, { tx: 0, ty: 0, fire: true, aimX: FIELD.width, aimY: FIELD.height / 2 }, false);
  const bullet = world.state.bullets.find((b) => b.active);
  assert.ok(bullet, 'a bullet should exist after firing');
  assert.ok(bullet.vx > 500, 'the bullet should fly right, toward the aim');
  assert.ok(Math.abs(bullet.vy) < 1);
});

test('a bullet that hits a rock scores, kills it and drops shards', () => {
  const world = freshWorld();
  world.startWave(1);
  // Park one rock dead ahead of the skiff, standing still.
  const rock = world.state.enemies.find((e) => !e.active);
  rock.active = true;
  rock.kind = KIND_ROCK;
  rock.x = world.state.player.x + 200;
  rock.y = world.state.player.y;
  rock.vx = 0;
  rock.vy = 0;
  rock.hp = 1;
  rock.radius = 26;
  const before = world.state.score;
  let events = 0;
  for (let i = 0; i < 120 && !(events & EVENT_KILL); i += 1) {
    events |= world.step(STEP, { tx: 0, ty: 0, fire: true, aimX: rock.x, aimY: rock.y }, false);
  }
  assert.ok(events & EVENT_KILL, 'the rock should die to fire');
  assert.equal(world.state.score, before + 50);
  assert.equal(world.state.kills, 1);
  assert.ok(world.state.shards.some((s) => s.active), 'the kill should drop lumen shards');
});

test('a rock that reaches the skiff costs a life and grants a breather', () => {
  const world = freshWorld();
  const rock = world.state.enemies.find((e) => !e.active);
  rock.active = true;
  rock.kind = KIND_ROCK;
  rock.x = world.state.player.x + 10;
  rock.y = world.state.player.y;
  rock.vx = 0;
  rock.vy = 0;
  rock.hp = 1;
  rock.radius = 26;
  const events = world.step(STEP, IDLE, false);
  assert.ok(events & EVENT_HIT, 'the collision should be a hit');
  assert.equal(world.state.lives, 2);
  assert.ok(world.state.player.invulnerable > 0, 'the skiff should be invulnerable after a hit');
  assert.equal(world.state.combo, 0, 'a hit should break the combo');
});

test('a shield absorbs a hit and is spent, costing no life', () => {
  const world = freshWorld();
  world.state.player.shield = true;
  const rock = world.state.enemies.find((e) => !e.active);
  rock.active = true;
  rock.kind = KIND_ROCK;
  rock.x = world.state.player.x + 10;
  rock.y = world.state.player.y;
  rock.vx = 0;
  rock.vy = 0;
  rock.hp = 1;
  rock.radius = 26;
  world.step(STEP, IDLE, false);
  assert.equal(world.state.lives, 3);
  assert.equal(world.state.player.shield, false);
});

test('the last life ends the game', () => {
  const world = freshWorld();
  world.state.lives = 1;
  const rock = world.state.enemies.find((e) => !e.active);
  rock.active = true;
  rock.kind = KIND_ROCK;
  rock.x = world.state.player.x + 10;
  rock.y = world.state.player.y;
  rock.vx = 0;
  rock.vy = 0;
  rock.hp = 1;
  rock.radius = 26;
  const events = world.step(STEP, IDLE, false);
  assert.ok(events & EVENT_OVER, 'losing the last life should end the game');
  assert.equal(world.state.lives, 0);
});

test('grabbing shards builds the combo and pays the multiplier', () => {
  const world = freshWorld();
  const s = world.state;
  for (let n = 0; n < 3; n += 1) {
    const shard = s.shards.find((x) => !x.active);
    shard.active = true;
    shard.x = s.player.x + 5;
    shard.y = s.player.y;
    shard.vx = 0;
    shard.vy = 0;
    shard.life = 9;
    const events = world.step(STEP, IDLE, false);
    assert.ok(events & EVENT_SHARD, `shard ${n + 1} should be collected`);
  }
  assert.equal(s.combo, 3);
  assert.equal(s.score, 10 + 20 + 30, 'shards should pay 10, then 20, then 30 as the combo grows');
});

test('the combo cools off when no shard is grabbed in time', () => {
  const world = freshWorld();
  world.state.combo = 4;
  world.state.comboTime = 3;
  runSteps(world, Math.ceil(3.5 / STEP), IDLE);
  assert.equal(world.state.combo, 0);
});

test('a heart power-up grants a life, capped at five', () => {
  const world = freshWorld();
  world.state.lives = 4;
  const p = world.state.powerups.find((x) => !x.active);
  p.active = true;
  p.kind = 'life';
  p.x = world.state.player.x;
  p.y = world.state.player.y;
  p.vx = 0;
  p.vy = 0;
  p.life = 10;
  world.step(STEP, IDLE, false);
  assert.equal(world.state.lives, 5);
  world.state.lives = 5;
  const p2 = world.state.powerups.find((x) => !x.active);
  p2.active = true;
  p2.kind = 'life';
  p2.x = world.state.player.x;
  p2.y = world.state.player.y;
  p2.vx = 0;
  p2.vy = 0;
  p2.life = 10;
  world.step(STEP, IDLE, false);
  assert.equal(world.state.lives, 5, 'lives should never pass the cap');
});

test('rapid fire shortens the time between shots', () => {
  const world = freshWorld();
  world.state.player.rapidTime = 8;
  world.step(STEP, { tx: 0, ty: 0, fire: true, aimX: 900, aimY: 360 }, false);
  assert.ok(Math.abs(world.state.player.fireTimer - 0.07) < 0.02, 'rapid cooldown should be about 0.07s');
});

test('clearing a wave pays the bonus and starts the next wave after a breather', () => {
  const world = freshWorld();
  world.startWave(1);
  assert.ok(world.queueLength() > 0, 'wave 1 should have a roster to spawn');
  // Let the whole roster spawn (short steps, so nothing drifts off yet).
  for (let i = 0; i < 300; i += 1) world.step(STEP, IDLE, false);
  assert.equal(world.queueLength(), 0, 'the roster should be fully spawned');
  assert.ok(world.state.enemies.some((e) => e.active), 'the wave should still be on the field');
  for (const e of world.state.enemies) e.active = false;
  const before = world.state.score;
  const events = world.step(STEP, IDLE, false);
  assert.ok(events & EVENT_WAVE, 'clearing the field should end the wave');
  assert.equal(world.state.score, before + 100, 'wave 1 should pay a 100-point clear bonus');
  assert.equal(world.state.waveState, 'breather');
  runSteps(world, Math.ceil(3.2 / STEP), IDLE);
  assert.equal(world.state.wave, 2, 'the breather should lead into wave 2');
});

test('wave 3 brings a bulwark', () => {
  const world = freshWorld();
  world.startWave(3);
  let sawBulwark = false;
  for (let i = 0; i < 60; i += 1) {
    world.step(0.2, IDLE, false);
    if (world.state.enemies.some((e) => e.active && e.kind === KIND_BULWARK)) sawBulwark = true;
  }
  assert.equal(world.queueLength(), 0, 'wave 3 should be fully spawned');
  assert.ok(sawBulwark, 'a bulwark should join the field');
});

test('wave 2 introduces seekers', () => {
  const world = freshWorld();
  world.startWave(2);
  let sawSeeker = false;
  for (let i = 0; i < 60; i += 1) {
    world.step(0.2, IDLE, false);
    if (world.state.enemies.some((e) => e.active && e.kind === KIND_SEEKER)) sawSeeker = true;
  }
  assert.ok(sawSeeker, 'wave 2 should include seekers');
});

test('the same seed and the same inputs give the same game', () => {
  const run = (seed) => {
    const world = freshWorld(seed);
    for (let i = 0; i < 600; i += 1) world.step(STEP, aimAtNearest(world), false);
    const s = world.state;
    return [s.score, s.kills, s.lives, s.wave];
  };
  assert.deepEqual(run(42), run(42), 'identical runs should match exactly');
  const drift = (seed) => {
    const world = freshWorld(seed);
    for (let i = 0; i < 300; i += 1) world.step(STEP, IDLE, true);
    return world.state.enemies.filter((e) => e.active).map((e) => [Math.round(e.x), Math.round(e.y), e.kind]);
  };
  assert.deepEqual(drift(42), drift(42), 'identical backdrops should match exactly');
  assert.notDeepEqual(drift(42), drift(43), 'a different seed should give a different game');
});

test('harmless mode drifts rocks but never scores or hurts', () => {
  // step() with harmless=true is what the title screen uses:
  const w2 = freshWorld();
  for (let i = 0; i < 600; i += 1) w2.step(STEP, IDLE, true);
  assert.equal(w2.state.score, 0);
  assert.equal(w2.state.lives, 3);
  assert.ok(w2.state.enemies.some((e) => e.active), 'the backdrop should have drifting rocks');
});

test('the staged scenes show the right screens', () => {
  const title = freshWorld();
  const start = stageShot('start', title);
  assert.equal(start.screen, 'title');
  assert.ok(title.state.enemies.some((e) => e.active), 'the title backdrop should be alive');

  const play = freshWorld();
  const mid = stageShot('play', play);
  assert.equal(mid.screen, 'play');
  assert.ok(play.state.score > 0 || play.state.kills > 0, 'the play scene should have scored');

  const wave = freshWorld();
  const late = stageShot('wave', wave);
  assert.equal(late.screen, 'play');
  assert.ok(wave.state.wave >= 4, 'the wave scene should be on wave 4');
  assert.ok(wave.state.enemies.some((e) => e.active), 'the wave scene should be busy');

  const end = freshWorld();
  const over = stageShot('end', end);
  assert.equal(over.screen, 'over');
  assert.equal(end.state.lives, 0);
  assert.ok(end.state.score >= 0);
});
