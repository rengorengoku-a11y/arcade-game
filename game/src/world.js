// Lumen Drift's rules and state, with no drawing and no browser in it: the skiff, its
// bullets, four enemy kinds, lumen shards, power-ups, particles and waves. step()
// advances one fixed step and returns what happened as bit flags, so the caller can
// react (and play sounds) without the world knowing about screens or sound. The pools
// are allocated once, at boot; nothing here allocates while the game runs.

import {
  BULWARK, COMBO, FIELD, LIVES, MAX_LIVES, PLAYER, POOL, POWERUP, ROCK, SEEKER,
  SHARD, STARS, WAVE, WEAVER,
} from './config.js';

export const KIND_ROCK = 0;
export const KIND_SEEKER = 1;
export const KIND_WEAVER = 2;
export const KIND_BULWARK = 3;

export const EVENT_HIT = 1;
export const EVENT_KILL = 2;
export const EVENT_SHARD = 4;
export const EVENT_WAVE = 8;
export const EVENT_OVER = 16;
export const EVENT_POWER = 32;

function distanceSquared(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function circleHit(a, radiusA, b, radiusB) {
  const reach = radiusA + radiusB;
  return distanceSquared(a, b) < reach * reach;
}

const KIND_STATS = [ROCK, SEEKER, WEAVER, BULWARK];

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 0, angle: -Math.PI / 2,
    radius: PLAYER.radius, invulnerable: 0, shield: false, rapidTime: 0, fireTimer: 0,
    thrusting: false,
  };
  const bullets = [];
  for (let i = 0; i < POOL.bullets; i += 1) bullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  const enemies = [];
  for (let i = 0; i < POOL.enemies; i += 1) {
    enemies.push({ active: false, kind: KIND_ROCK, x: 0, y: 0, vx: 0, vy: 0, hp: 1, radius: 20, angle: 0, spin: 0, t: 0, sway: 0 });
  }
  const shards = [];
  for (let i = 0; i < POOL.shards; i += 1) shards.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  const powerups = [];
  for (let i = 0; i < POOL.powerups; i += 1) powerups.push({ active: false, kind: 'shield', x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  const particles = [];
  for (let i = 0; i < POOL.particles; i += 1) particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#ffffff' });
  const floaters = [];
  for (let i = 0; i < POOL.floaters; i += 1) floaters.push({ active: false, x: 0, y: 0, text: '', life: 0, color: '#ffffff' });
  const stars = [];
  for (let i = 0; i < STARS; i += 1) {
    stars.push({ x: random() * FIELD.width, y: random() * FIELD.height, size: 1 + random() * 2, phase: random() * Math.PI * 2 });
  }
  const spawnQueue = [];
  const state = {
    player, bullets, enemies, shards, powerups, particles, floaters, stars,
    score: 0, lives: LIVES, wave: 0, combo: 0, comboTime: 0, kills: 0,
    waveState: 'breather', breatherTimer: 1.0, spawnTimer: 0, shake: 0, flash: 0,
    elapsed: 0, ambientTimer: 0,
  };

  function free(pool) {
    for (let i = 0; i < pool.length; i += 1) if (!pool[i].active) return pool[i];
    return null;
  }

  function burst(x, y, color, count, speed, life, size) {
    for (let i = 0; i < count; i += 1) {
      const p = free(particles);
      if (p === null) return;
      const angle = random() * Math.PI * 2;
      const power = (0.3 + random() * 0.7) * speed;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * power;
      p.vy = Math.sin(angle) * power;
      p.life = life * (0.6 + random() * 0.4);
      p.maxLife = p.life;
      p.size = size * (0.6 + random() * 0.8);
      p.color = color;
    }
  }

  function floater(x, y, text, color) {
    const f = free(floaters);
    if (f === null) return;
    f.active = true;
    f.x = x;
    f.y = y;
    f.text = text;
    f.life = 1.1;
    f.color = color;
  }

  /** The combo multiplier: the chain's length, at least 1, never above the cap. */
  function multiplier() {
    return Math.max(1, Math.min(COMBO.max, state.combo));
  }

  function dropShards(x, y, count) {
    for (let i = 0; i < count; i += 1) {
      const s = free(shards);
      if (s === null) return;
      const angle = random() * Math.PI * 2;
      const speed = 40 + random() * 90;
      s.active = true;
      s.x = x;
      s.y = y;
      s.vx = Math.cos(angle) * speed;
      s.vy = Math.sin(angle) * speed;
      s.life = SHARD.life;
    }
  }

  function dropPowerup(x, y) {
    if (random() > POWERUP.dropChance) return;
    const p = free(powerups);
    if (p === null) return;
    const roll = random();
    p.kind = roll < 0.4 ? 'shield' : roll < 0.8 ? 'rapid' : 'life';
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = (random() - 0.5) * 40;
    p.vy = (random() - 0.5) * 40;
    p.life = POWERUP.life;
  }

  function killEnemy(enemy) {
    enemy.active = false;
    const stats = KIND_STATS[enemy.kind];
    state.score += stats.points;
    state.kills += 1;
    const colors = ['#8d7d6b', '#ff5d73', '#c77dff', '#ff9e5e'];
    burst(enemy.x, enemy.y, colors[enemy.kind], enemy.kind === KIND_BULWARK ? 26 : 12, 260, 0.6, 3);
    floater(enemy.x, enemy.y, `+${stats.points}`, '#eef1f5');
    dropShards(enemy.x, enemy.y, stats.shards);
    dropPowerup(enemy.x, enemy.y);
  }

  /** Where a wave's enemies enter: just outside a random edge, aimed at the field. */
  function spawnEdge() {
    const edge = Math.floor(random() * 4);
    const m = 40;
    if (edge === 0) return { x: random() * FIELD.width, y: -m, tx: FIELD.width / 2, ty: FIELD.height / 2 };
    if (edge === 1) return { x: FIELD.width + m, y: random() * FIELD.height, tx: FIELD.width / 2, ty: FIELD.height / 2 };
    if (edge === 2) return { x: random() * FIELD.width, y: FIELD.height + m, tx: FIELD.width / 2, ty: FIELD.height / 2 };
    return { x: -m, y: random() * FIELD.height, tx: FIELD.width / 2, ty: FIELD.height / 2 };
  }

  function spawnEnemy(kind) {
    const e = free(enemies);
    if (e === null) return;
    const stats = KIND_STATS[kind];
    const at = spawnEdge();
    const angle = Math.atan2(at.ty - at.y, at.tx - at.x);
    const speed = stats.speed + random() * (kind === KIND_ROCK ? ROCK.speedJitter : 30);
    e.active = true;
    e.kind = kind;
    e.x = at.x;
    e.y = at.y;
    e.vx = Math.cos(angle) * speed;
    e.vy = Math.sin(angle) * speed;
    e.hp = stats.hp;
    e.radius = stats.radius;
    e.angle = random() * Math.PI * 2;
    e.spin = (random() - 0.5) * 3;
    e.t = 0;
    e.sway = random() * Math.PI * 2;
  }

  /** The wave's roster, shuffled: rocks always, seekers from wave 2, weavers from 3. */
  function startWave(number) {
    state.wave = number;
    state.waveState = 'fighting';
    state.spawnTimer = 0.4;
    spawnQueue.length = 0;
    const total = Math.min(POOL.enemies, WAVE.baseEnemies + WAVE.perWave * (number - 1));
    for (let i = 0; i < total; i += 1) {
      if (number >= 3 && i % 5 === 4) spawnQueue.push(KIND_WEAVER);
      else if (number >= 2 && i % 3 === 2) spawnQueue.push(KIND_SEEKER);
      else spawnQueue.push(KIND_ROCK);
    }
    if (number % 3 === 0) spawnQueue.push(KIND_BULWARK);
    for (let i = spawnQueue.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      const tmp = spawnQueue[i];
      spawnQueue[i] = spawnQueue[j];
      spawnQueue[j] = tmp;
    }
  }

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.vx = 0;
    player.vy = 0;
    player.angle = -Math.PI / 2;
    player.invulnerable = 0;
    player.shield = false;
    player.rapidTime = 0;
    player.fireTimer = 0;
    player.thrusting = false;
    for (const pool of [bullets, enemies, shards, powerups, particles, floaters]) {
      for (const item of pool) item.active = false;
    }
    state.score = 0;
    state.lives = LIVES;
    state.wave = 0;
    state.combo = 0;
    state.comboTime = 0;
    state.kills = 0;
    state.waveState = 'breather';
    state.breatherTimer = 1.0;
    state.spawnTimer = 0;
    state.shake = 0;
    state.flash = 0;
    state.elapsed = 0;
    state.ambientTimer = 0;
  }

  function hitPlayer(enemy) {
    if (player.shield) {
      player.shield = false;
      enemy.active = false;
      burst(enemy.x, enemy.y, '#4fc3f7', 14, 300, 0.5, 3);
      floater(player.x, player.y - 30, 'SHIELD!', '#4fc3f7');
      return EVENT_KILL;
    }
    enemy.active = false;
    state.lives -= 1;
    state.combo = 0;
    state.comboTime = 0;
    player.invulnerable = PLAYER.invulnerable;
    player.vx = 0;
    player.vy = 0;
    state.shake = 16;
    state.flash = 0.55;
    burst(player.x, player.y, '#7df9ff', 24, 320, 0.7, 3);
    if (state.lives <= 0) return EVENT_HIT | EVENT_OVER;
    return EVENT_HIT;
  }

  function applyPowerup(kind) {
    if (kind === 'shield') {
      player.shield = true;
      floater(player.x, player.y - 30, 'SHIELD UP', '#4fc3f7');
    } else if (kind === 'rapid') {
      player.rapidTime = 8;
      floater(player.x, player.y - 30, 'RAPID FIRE', '#ffd166');
    } else if (kind === 'life') {
      if (state.lives < MAX_LIVES) {
        state.lives += 1;
        floater(player.x, player.y - 30, '+1 LIFE', '#ff6b9d');
      } else {
        state.score += 500;
        floater(player.x, player.y - 30, '+500', '#ff6b9d');
      }
    }
  }

  function stepAmbient(dt) {
    state.ambientTimer -= dt;
    if (state.ambientTimer <= 0) {
      state.ambientTimer = 1.1;
      let count = 0;
      for (const e of enemies) if (e.active) count += 1;
      if (count < 8) spawnEnemy(random() < 0.7 ? KIND_ROCK : KIND_WEAVER);
    }
    for (const e of enemies) {
      if (!e.active) continue;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.angle += e.spin * dt;
      if (e.x < -80 || e.x > FIELD.width + 80 || e.y < -80 || e.y > FIELD.height + 80) e.active = false;
    }
  }

  /**
   * One fixed step. `input` is { tx, ty, fire, aimX, aimY }: thrust, trigger, aim in
   * field coordinates. With `harmless` set (the title screen's backdrop) rocks drift
   * but nothing touches the player and nothing scores.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 1.4);
    if (state.comboTime > 0) {
      state.comboTime -= dt;
      if (state.comboTime <= 0) state.combo = 0;
    }
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.rapidTime > 0) player.rapidTime = Math.max(0, player.rapidTime - dt);

    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 2.2 * dt;
      p.vy *= 1 - 2.2 * dt;
    }
    for (const f of floaters) {
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) f.active = false;
      else f.y -= 34 * dt;
    }

    if (harmless) {
      stepAmbient(dt);
      return events;
    }

    // --- the skiff: thrust, drag, clamp, aim, fire ---
    const tx = input.tx || 0;
    const ty = input.ty || 0;
    player.thrusting = tx !== 0 || ty !== 0;
    if (player.thrusting) {
      const len = Math.hypot(tx, ty) || 1;
      player.vx += (tx / len) * PLAYER.thrust * dt;
      player.vy += (ty / len) * PLAYER.thrust * dt;
    }
    const drag = Math.max(0, 1 - PLAYER.drag * dt);
    player.vx *= drag;
    player.vy *= drag;
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > PLAYER.maxSpeed) {
      player.vx = (player.vx / speed) * PLAYER.maxSpeed;
      player.vy = (player.vy / speed) * PLAYER.maxSpeed;
    }
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    if (player.x < PLAYER.radius) { player.x = PLAYER.radius; player.vx = Math.abs(player.vx) * 0.4; }
    if (player.x > FIELD.width - PLAYER.radius) { player.x = FIELD.width - PLAYER.radius; player.vx = -Math.abs(player.vx) * 0.4; }
    if (player.y < PLAYER.radius) { player.y = PLAYER.radius; player.vy = Math.abs(player.vy) * 0.4; }
    if (player.y > FIELD.height - PLAYER.radius) { player.y = FIELD.height - PLAYER.radius; player.vy = -Math.abs(player.vy) * 0.4; }
    player.angle = Math.atan2(input.aimY - player.y, input.aimX - player.x);

    if (player.thrusting && random() < 0.5) {
      const back = player.angle + Math.PI;
      burst(
        player.x + Math.cos(back) * 18, player.y + Math.sin(back) * 18,
        '#59ffc8', 1, 60, 0.35, 2,
      );
    }

    player.fireTimer -= dt;
    if (input.fire && player.fireTimer <= 0) {
      const b = free(bullets);
      if (b !== null) {
        const nose = player.radius + 6;
        b.active = true;
        b.x = player.x + Math.cos(player.angle) * nose;
        b.y = player.y + Math.sin(player.angle) * nose;
        b.vx = Math.cos(player.angle) * PLAYER.bulletSpeed + player.vx * 0.4;
        b.vy = Math.sin(player.angle) * PLAYER.bulletSpeed + player.vy * 0.4;
        b.life = 1.1;
      }
      player.fireTimer = player.rapidTime > 0 ? PLAYER.rapidCooldown : PLAYER.fireCooldown;
    }

    // --- waves: breather, then a trickle of enemies, then the clear bonus ---
    if (state.waveState === 'breather') {
      state.breatherTimer -= dt;
      if (state.breatherTimer <= 0) startWave(state.wave + 1);
    } else if (state.waveState === 'fighting') {
      if (spawnQueue.length > 0) {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
          spawnEnemy(spawnQueue.pop());
          const interval = Math.max(WAVE.minSpawnInterval, WAVE.spawnInterval - state.wave * 0.05);
          state.spawnTimer = interval;
        }
      } else {
        let anyLeft = false;
        for (const e of enemies) if (e.active) { anyLeft = true; break; }
        if (!anyLeft) {
          const bonus = WAVE.clearBonus * state.wave;
          state.score += bonus;
          floater(FIELD.width / 2, FIELD.height / 2 - 60, `WAVE ${state.wave} CLEAR  +${bonus}`, '#ffd166');
          state.waveState = 'breather';
          state.breatherTimer = WAVE.breather;
          events |= EVENT_WAVE;
        }
      }
    }

    // --- bullets ---
    for (const b of bullets) {
      if (!b.active) continue;
      b.life -= dt;
      if (b.life <= 0) { b.active = false; continue; }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) { b.active = false; continue; }
      for (const e of enemies) {
        if (!e.active) continue;
        if (!circleHit(b, 4, e, e.radius)) continue;
        b.active = false;
        e.hp -= 1;
        burst(b.x, b.y, '#ffe066', 3, 140, 0.25, 2);
        if (e.hp <= 0) {
          killEnemy(e);
          events |= EVENT_KILL;
        }
        break;
      }
    }

    // --- enemies: steer by kind, then drift ---
    for (const e of enemies) {
      if (!e.active) continue;
      e.t += dt;
      e.angle += e.spin * dt;
      if (e.kind === KIND_SEEKER) {
        const want = Math.atan2(player.y - e.y, player.x - e.x);
        const have = Math.atan2(e.vy, e.vx);
        let turn = want - have;
        while (turn > Math.PI) turn -= Math.PI * 2;
        while (turn < -Math.PI) turn += Math.PI * 2;
        const maxTurn = SEEKER.turn * dt;
        turn = Math.max(-maxTurn, Math.min(maxTurn, turn));
        const heading = have + turn;
        const spd = Math.min(SEEKER.speed + state.wave * 6, Math.hypot(e.vx, e.vy) + SEEKER.accel * dt);
        e.vx = Math.cos(heading) * spd;
        e.vy = Math.sin(heading) * spd;
      } else if (e.kind === KIND_WEAVER) {
        const heading = Math.atan2(e.vy, e.vx);
        const perp = heading + Math.PI / 2;
        const sway = Math.sin(e.t * WEAVER.swayRate + e.sway) * WEAVER.sway;
        e.vx += Math.cos(perp) * sway * dt * 2;
        e.vy += Math.sin(perp) * sway * dt * 2;
      } else if (e.kind === KIND_BULWARK) {
        const want = Math.atan2(player.y - e.y, player.x - e.x);
        e.vx += Math.cos(want) * 30 * dt;
        e.vy += Math.sin(want) * 30 * dt;
      }
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.kind === KIND_ROCK || e.kind === KIND_WEAVER) {
        if (e.x < -90 || e.x > FIELD.width + 90 || e.y < -90 || e.y > FIELD.height + 90) e.active = false;
      } else if (e.x < -70 || e.x > FIELD.width + 70 || e.y < -70 || e.y > FIELD.height + 70) {
        // Seekers and bulwarks that slip out are pulled back in, not lost.
        e.x = Math.max(10, Math.min(FIELD.width - 10, e.x));
        e.y = Math.max(10, Math.min(FIELD.height - 10, e.y));
        e.vx *= -0.5;
        e.vy *= -0.5;
      }
      if (player.invulnerable === 0 && circleHit(e, e.radius, player, player.radius)) {
        events |= hitPlayer(e);
        if (events & EVENT_OVER) break;
      }
    }

    // --- shards: drift, fade, magnet in close, collect ---
    for (const s of shards) {
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) { s.active = false; continue; }
      const dx = player.x - s.x;
      const dy = player.y - s.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 120 && dist > 1) {
        s.vx += (dx / dist) * 500 * dt;
        s.vy += (dy / dist) * 500 * dt;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (dist < SHARD.collectRadius) {
        s.active = false;
        state.combo = Math.min(COMBO.max, state.combo + 1);
        state.comboTime = COMBO.window;
        const gained = SHARD.value * multiplier();
        state.score += gained;
        floater(s.x, s.y, `+${gained}`, '#59ffc8');
        burst(s.x, s.y, '#59ffc8', 4, 120, 0.3, 2);
        events |= EVENT_SHARD;
      }
    }

    // --- power-ups: drift, fade, collect ---
    for (const p of powerups) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (circleHit(p, POWERUP.radius, player, player.radius + 6)) {
        p.active = false;
        applyPowerup(p.kind);
        events |= EVENT_POWER;
      }
    }

    return events;
  }

  /** Stage a later wave for a screenshot: clear the field, set the score and combo. */
  function stageWave(wave, score, combo) {
    for (const pool of [bullets, enemies, shards, powerups]) {
      for (const item of pool) item.active = false;
    }
    state.score = score;
    state.combo = combo;
    state.comboTime = COMBO.window;
    state.wave = wave - 1;
    state.waveState = 'breather';
    state.breatherTimer = 0.01;
  }

  reset();
  return { state, reset, step, startWave, stageWave, multiplier, queueLength() { return spawnQueue.length; } };
}
