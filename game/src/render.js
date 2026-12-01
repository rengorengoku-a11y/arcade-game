// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the
// backdrop colour. Everything is flat canvas shapes — dart skiffs, faceted rocks,
// diamonds and glow dots — plus canvas text for the HUD and the panels. Text that
// holds a number is rebuilt only when the number changes, so a frame allocates nothing.

import { FIELD, FONT, LIVES, PALETTE } from './config.js';
import { KIND_BULWARK, KIND_ROCK, KIND_SEEKER, KIND_WEAVER } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The panel's width; its height grows with its lines: room for the title, the lines and the prompt. */
const PANEL = { width: 660, top: 150, line: 34, bottom: 76 };
const SHIP_ICON = 14;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const waveLabel = cachedLabel('WAVE ');
  const comboLabel = cachedLabel('COMBO x');
  const finalLabel = cachedLabel('FINAL SCORE ');
  const bestLabel = cachedLabel('BEST ');
  const rapidLabel = cachedLabel('RAPID ');
  const killsLabel = cachedLabel('KILLS ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function polygon(points) {
    context.beginPath();
    context.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) context.lineTo(points[i][0], points[i][1]);
    context.closePath();
    context.fill();
  }

  /** A dart: nose, two swept wings and a notch, pointing along +x before rotation. */
  function drawShip(x, y, angle, size, color, core) {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.fillStyle = color;
    polygon([[size, 0], [-size * 0.7, size * 0.75], [-size * 0.35, 0], [-size * 0.7, -size * 0.75]]);
    context.fillStyle = core;
    context.beginPath();
    context.arc(size * 0.25, 0, size * 0.22, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawRock(enemy) {
    const points = [];
    const verts = 7;
    for (let i = 0; i < verts; i += 1) {
      const a = enemy.angle + (i / verts) * Math.PI * 2;
      const r = enemy.radius * (0.78 + 0.22 * Math.sin(i * 2.7 + enemy.sway));
      points.push([enemy.x + Math.cos(a) * r, enemy.y + Math.sin(a) * r]);
    }
    context.fillStyle = PALETTE.rock;
    polygon(points);
    context.fillStyle = PALETTE.rockDark;
    context.beginPath();
    context.arc(enemy.x - enemy.radius * 0.2, enemy.y - enemy.radius * 0.15, enemy.radius * 0.3, 0, Math.PI * 2);
    context.fill();
  }

  function drawSeeker(enemy) {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.rotate(Math.atan2(enemy.vy, enemy.vx));
    context.fillStyle = PALETTE.seeker;
    polygon([[enemy.radius, 0], [0, enemy.radius * 0.8], [-enemy.radius, 0], [0, -enemy.radius * 0.8]]);
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(enemy.radius * 0.3, 0, 4, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawWeaver(enemy) {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.rotate(enemy.angle * 2);
    context.fillStyle = PALETTE.weaver;
    polygon([[enemy.radius, 0], [-enemy.radius * 0.8, enemy.radius * 0.7], [-enemy.radius * 0.4, 0], [-enemy.radius * 0.8, -enemy.radius * 0.7]]);
    context.restore();
  }

  function drawBulwark(enemy) {
    const points = [];
    for (let i = 0; i < 6; i += 1) {
      const a = enemy.angle * 0.4 + (i / 6) * Math.PI * 2;
      points.push([enemy.x + Math.cos(a) * enemy.radius, enemy.y + Math.sin(a) * enemy.radius]);
    }
    context.fillStyle = PALETTE.bulwark;
    polygon(points);
    context.fillStyle = '#7a2e00';
    context.beginPath();
    context.arc(enemy.x, enemy.y, enemy.radius * 0.45, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#ffd166';
    context.beginPath();
    context.arc(enemy.x, enemy.y, enemy.radius * 0.2, 0, Math.PI * 2);
    context.fill();
    const hpWidth = enemy.radius * 1.6;
    context.fillStyle = '#3a2a1a';
    context.fillRect(enemy.x - hpWidth / 2, enemy.y - enemy.radius - 14, hpWidth, 6);
    context.fillStyle = PALETTE.bulwark;
    context.fillRect(enemy.x - hpWidth / 2, enemy.y - enemy.radius - 14, hpWidth * Math.max(0, enemy.hp / 6), 6);
  }

  function drawField(state) {
    context.fillStyle = PALETTE.space;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.globalAlpha = 0.5;
    context.fillStyle = PALETTE.nebulaA;
    context.beginPath();
    context.arc(260, 180, 220, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.nebulaB;
    context.beginPath();
    context.arc(1020, 520, 260, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    for (let i = 0; i < state.stars.length; i += 1) {
      const star = state.stars[i];
      const twinkle = 0.55 + 0.45 * Math.sin(state.elapsed * 2 + star.phase);
      context.globalAlpha = twinkle;
      context.fillStyle = '#cdd7ff';
      context.fillRect(star.x, star.y, star.size, star.size);
    }
    context.globalAlpha = 1;

    for (let i = 0; i < state.shards.length; i += 1) {
      const shard = state.shards[i];
      if (!shard.active) continue;
      const pulse = 1 + 0.25 * Math.sin(state.elapsed * 6 + shard.x);
      const r = 9 * pulse;
      context.save();
      context.translate(shard.x, shard.y);
      context.rotate(state.elapsed * 2 + shard.y);
      context.fillStyle = PALETTE.shard;
      polygon([[r, 0], [0, r * 0.6], [-r, 0], [0, -r * 0.6]]);
      context.restore();
    }

    for (let i = 0; i < state.powerups.length; i += 1) {
      const p = state.powerups[i];
      if (!p.active) continue;
      const color = p.kind === 'shield' ? PALETTE.shield : p.kind === 'rapid' ? PALETTE.rapid : PALETTE.heart;
      context.globalAlpha = 0.35;
      context.fillStyle = color;
      context.beginPath();
      context.arc(p.x, p.y, 20, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 1;
      context.fillStyle = color;
      context.beginPath();
      context.arc(p.x, p.y, 13, 0, Math.PI * 2);
      context.fill();
      text(p.kind === 'life' ? '+' : p.kind === 'shield' ? 'S' : 'R', p.x, p.y + 6, 16, '#0b1026', 'center');
    }

    for (let i = 0; i < state.enemies.length; i += 1) {
      const enemy = state.enemies[i];
      if (!enemy.active) continue;
      if (enemy.kind === KIND_ROCK) drawRock(enemy);
      else if (enemy.kind === KIND_SEEKER) drawSeeker(enemy);
      else if (enemy.kind === KIND_WEAVER) drawWeaver(enemy);
      else if (enemy.kind === KIND_BULWARK) drawBulwark(enemy);
    }

    for (let i = 0; i < state.bullets.length; i += 1) {
      const b = state.bullets[i];
      if (!b.active) continue;
      context.globalAlpha = 0.4;
      context.fillStyle = PALETTE.bullet;
      context.beginPath();
      context.arc(b.x, b.y, 8, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 1;
      context.beginPath();
      context.arc(b.x, b.y, 4, 0, Math.PI * 2);
      context.fill();
    }

    const player = state.player;
    if (player.thrusting) {
      const back = player.angle + Math.PI;
      const flicker = 14 + 6 * Math.sin(state.elapsed * 40);
      context.save();
      context.translate(player.x, player.y);
      context.rotate(player.angle);
      context.fillStyle = '#ff9e5e';
      polygon([[-14, 6], [-14 - flicker, 0], [-14, -6]]);
      context.restore();
    }
    // Blink while invulnerable after a hit: hidden on every other tenth of a second.
    if (player.invulnerable === 0 || Math.floor(player.invulnerable * 10) % 2 === 1) {
      drawShip(player.x, player.y, player.angle, 20, PALETTE.player, PALETTE.playerCore);
    }
    if (player.shield) {
      context.globalAlpha = 0.55 + 0.2 * Math.sin(state.elapsed * 5);
      context.fillStyle = PALETTE.shield;
      context.beginPath();
      context.arc(player.x, player.y, 30, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 1;
      context.fillStyle = PALETTE.shield;
      context.beginPath();
      context.arc(player.x, player.y, 26, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.space;
      context.beginPath();
      context.arc(player.x, player.y, 24, 0, Math.PI * 2);
      context.fill();
      drawShip(player.x, player.y, player.angle, 20, PALETTE.player, PALETTE.playerCore);
    }

    for (let i = 0; i < state.particles.length; i += 1) {
      const p = state.particles[i];
      if (!p.active) continue;
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    context.globalAlpha = 1;

    for (let i = 0; i < state.floaters.length; i += 1) {
      const f = state.floaters[i];
      if (!f.active) continue;
      context.globalAlpha = Math.max(0, Math.min(1, f.life));
      text(f.text, f.x, f.y, 18, f.color, 'center');
    }
    context.globalAlpha = 1;
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    text(scoreLabel(state.score), FIELD.width / 2, 16, 32, PALETTE.text, 'center');
    text(waveLabel(Math.max(1, state.wave)), FIELD.width - 24, 18, 28, PALETTE.text, 'right');
    text('LIVES', 24, 18, 28, PALETTE.text, 'left');
    for (let life = 0; life < LIVES; life += 1) {
      const x = 172 + life * (SHIP_ICON + 10);
      if (life < state.lives) drawShip(x, 34, 0, SHIP_ICON, PALETTE.player, PALETTE.playerCore);
      else {
        context.globalAlpha = 0.25;
        drawShip(x, 34, 0, SHIP_ICON, PALETTE.muted, PALETTE.muted);
        context.globalAlpha = 1;
      }
    }
    if (state.combo > 1) {
      text(comboLabel(state.combo), FIELD.width / 2, 56, 24, PALETTE.gold, 'center');
      context.fillStyle = '#3a2a1a';
      context.fillRect(FIELD.width / 2 - 60, 86, 120, 6);
      context.fillStyle = PALETTE.gold;
      context.fillRect(FIELD.width / 2 - 60, 86, 120 * Math.max(0, state.comboTime / 3), 6);
    }
    context.textBaseline = 'alphabetic';
    let hintY = FIELD.height - 18;
    if (playerShield(state)) {
      text('SHIELD', 24, hintY, 18, PALETTE.shield, 'left');
      hintY -= 24;
    }
    if (state.player.rapidTime > 0) {
      text(rapidLabel(Math.ceil(state.player.rapidTime)) + 's', 24, hintY, 18, PALETTE.rapid, 'left');
      hintY -= 24;
    }
    text('M mute', FIELD.width - 24, FIELD.height - 18, 16, PALETTE.muted, 'right');
  }

  function playerShield(state) {
    return state.player.shield;
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(x, y, PANEL.width, 4);
    context.fillRect(x, y + height - 4, PANEL.width, 4);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 48, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 24, PALETTE.gold, 'center');
  }

  const TITLE_LINES = [
    'Pilot the skiff. Blast the reef. Grab the lumen.',
    'Move with WASD or arrows. Aim with the mouse.',
    'Click or hold Space to fire. Chain shards for a combo.',
    'Survive the waves - every third wave brings a bulwark.',
    '',
  ];
  const PAUSED_LINES = ['The reef will wait for you.'];
  const OVER_LINES = ['', '', ''];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    // Screen shake: a deterministic wobble from the elapsed time, so screenshots repeat.
    const shakeX = state.shake > 0 ? Math.sin(state.elapsed * 47) * state.shake : 0;
    const shakeY = state.shake > 0 ? Math.cos(state.elapsed * 39) * state.shake : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[4] = bestLabel(best);
      drawPanel('LUMEN DRIFT', TITLE_LINES, 'Press Space or click to start');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = bestLabel(best);
      OVER_LINES[2] = `${killsLabel(state.kills)}  |  WAVE ${Math.max(1, state.wave)}`;
      drawPanel('GAME OVER', OVER_LINES, 'Press Space or click to fly again');
    }
    if (state.flash > 0) {
      context.globalAlpha = Math.min(0.5, state.flash);
      context.fillStyle = '#ff5d73';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      context.globalAlpha = 1;
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
