// The screenshot scenes behind ?shot=start|play|wave|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (thrust toward the nearest shard, away from the nearest threat, aim at the nearest
// enemy and hold fire), so the frame is what a short game really looks like and the
// same seed always gives the same frame. The end scene's pilot is careless — it never
// fires and drifts toward the reef — so it is caught out, as a hurried player is.

import { FIELD, STEP } from './config.js';
import { EVENT_OVER, KIND_BULWARK } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 24;
const WAVE_SECONDS = 22;
const END_LIMIT_SECONDS = 300;
const SAMPLE = 1 / 30;

/** Nearest active enemy to the player, or null when the field is empty. */
function nearestEnemy(state) {
  let best = null;
  let bestDist = Infinity;
  for (let i = 0; i < state.enemies.length; i += 1) {
    const e = state.enemies[i];
    if (!e.active) continue;
    const d = (e.x - state.player.x) ** 2 + (e.y - state.player.y) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = e;
    }
  }
  return best;
}

/** Nearest active shard, or null. */
function nearestShard(state) {
  let best = null;
  let bestDist = Infinity;
  for (let i = 0; i < state.shards.length; i += 1) {
    const s = state.shards[i];
    if (!s.active) continue;
    const d = (s.x - state.player.x) ** 2 + (s.y - state.player.y) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

/**
 * The skilled pilot's input for one step: chase shards, keep clear of close enemies
 * (a bulwark counts double), and fire at the nearest enemy.
 */
function autopilot(state) {
  const player = state.player;
  let mx = 0;
  let my = 0;
  const shard = nearestShard(state);
  if (shard !== null) {
    mx += (shard.x - player.x) / 200;
    my += (shard.y - player.y) / 200;
  }
  for (let i = 0; i < state.enemies.length; i += 1) {
    const e = state.enemies[i];
    if (!e.active) continue;
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    const danger = e.kind === KIND_BULWARK ? 320 : 190;
    if (dist < danger) {
      const push = (danger - dist) / danger * 1.6;
      mx += (dx / dist) * push;
      my += (dy / dist) * push;
    }
  }
  if (player.x < 90) mx += 1;
  if (player.x > FIELD.width - 90) mx -= 1;
  if (player.y < 90) my += 1;
  if (player.y > FIELD.height - 90) my -= 1;
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }
  const enemy = nearestEnemy(state);
  const aimX = enemy === null ? player.x : enemy.x;
  const aimY = enemy === null ? player.y - 100 : enemy.y;
  return { tx: mx, ty: my, fire: enemy !== null, aimX, aimY };
}

/** The careless pilot: no fire, and it drifts straight at the nearest enemy. */
function carelessPilot(state) {
  const player = state.player;
  const enemy = nearestEnemy(state);
  if (enemy === null) return { tx: 0, ty: 0, fire: false, aimX: player.x, aimY: player.y - 100 };
  const dx = enemy.x - player.x;
  const dy = enemy.y - player.y;
  const len = Math.hypot(dx, dy) || 1;
  return { tx: dx / len, ty: dy / len, fire: false, aimX: enemy.x, aimY: enemy.y };
}

/** How many enemies are on the field right now. */
function activeEnemies(state) {
  let count = 0;
  for (let i = 0; i < state.enemies.length; i += 1) if (state.enemies[i].active) count += 1;
  return count;
}

/**
 * Replay the world from a reset (plus `setup`, when given) for `steps` steps under
 * `pilot`. The world is seeded, so the replay reproduces the first pass exactly.
 */
function replayTo(world, setup, pilot, steps) {
  world.reset();
  if (setup) setup(world);
  for (let i = 0; i < steps; i += 1) {
    if (world.step(STEP, pilot(world.state), false) & EVENT_OVER) break;
  }
}

/**
 * The step count, within `maxSeconds`, at which the field holds the most enemies
 * (past `minSeconds`, so the game has started): the busiest frame is the one worth
 * showing, not the breather after a wave is cleared.
 */
function busiestStep(world, setup, pilot, maxSeconds, minSeconds) {
  world.reset();
  if (setup) setup(world);
  let bestStep = 0;
  let bestCount = -1;
  for (let i = 0; i < maxSeconds / STEP; i += 1) {
    if (world.step(STEP, pilot(world.state), false) & EVENT_OVER) break;
    if (world.state.elapsed > minSeconds) {
      const count = activeEnemies(world.state);
      if (count > bestCount) {
        bestCount = count;
        bestStep = i + 1;
      }
    }
  }
  return bestStep;
}

/**
 * Set `world` to the named scene (start, play, wave or end; any other name is start)
 * and return the screen to draw over it and the best score to show. The play and wave
 * scenes replay to the busiest frame they find, so the shot shows a fight, not a breather.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'wave' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, { tx: 0, ty: 0, fire: false, aimX: 640, aimY: 200 }, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'wave') {
    const setup = (w) => w.stageWave(4, 2450, 5);
    const steps = busiestStep(world, setup, autopilot, WAVE_SECONDS, 4);
    replayTo(world, setup, autopilot, steps);
    return { screen: SCREEN_PLAY, best: 2450 };
  }
  if (name === 'end') {
    // First play well, so the game over shows a real final score; then go careless
    // and let the reef catch the skiff.
    for (let i = 0; i < 18 / STEP; i += 1) {
      if (world.step(STEP, autopilot(world.state), false) & EVENT_OVER) break;
    }
    for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
      if (world.step(STEP, carelessPilot(world.state), false) & EVENT_OVER) break;
    }
    // Let the hit flash fade and the shake settle before the frame is taken.
    for (let i = 0; i < 40; i += 1) world.step(STEP, { tx: 0, ty: 0, fire: false, aimX: 640, aimY: 200 }, true);
    const over = world.state.lives <= 0;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  const steps = busiestStep(world, null, autopilot, PLAY_SECONDS, 5);
  replayTo(world, null, autopilot, steps);
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
