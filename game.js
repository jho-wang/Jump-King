const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const W = 960;
const H = 640;
canvas.width = W;
canvas.height = H;

// ── Physics constants ──
const GRAVITY = 0.46;
const MAX_CHARGE = 70;
const CHARGE_RATE = 2.0;
const OVERCHARGE_TIME = 180;
const JUMP_POWER = 0.26;
const AIR_CONTROL = 0.42;
const MAX_H_SPEED = 8;
const DASH_WINDOW = 220;
const DASH_DURATION = 12;
const DASH_SPEED = 13;
const FRICTION = 0.82;
const GROUND_FRICTION = 0.75;
const FALL_DEATH_VELOCITY = 14;
const METER_SCALE = 8;

// ── Input ──
const keys = {};
const lastTapTime = { left: 0, right: 0 };
window.addEventListener('keydown', e => {
  if (e.repeat) return;
  keys[e.code] = true;
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') handleDashTap(-1);
  if (e.code === 'KeyD' || e.code === 'ArrowRight') handleDashTap(1);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
window.addEventListener('keyup', e => { delete keys[e.code]; keys[e.code + '_up'] = true; });

function keyDown(code) { return keys[code]; }
function keyPressed(code) {
  if (keys[code + '_up']) { delete keys[code + '_up']; return true; }
  return false;
}

function handleDashTap(direction) {
  const now = performance.now();
  const key = direction < 0 ? 'left' : 'right';
  if (now - lastTapTime[key] <= DASH_WINDOW) {
    startDash(direction);
    lastTapTime[key] = 0;
  } else {
    lastTapTime[key] = now;
  }
}

function startDash(direction) {
  player.dashTime = DASH_DURATION;
  player.dashDir = direction;
  player.vx = direction * DASH_SPEED;
  player.facing = direction;
}

// ── Level generation ──
function generateLevel() {
  const platforms = [];
  const items = [];
  const worldH = 5200;

  // Ground
  platforms.push({ x: 200, y: worldH - 40, w: 560, h: 40, type: 'ground' });

  // Indestructible starter platforms
  platforms.push({ x: 180, y: worldH - 230, w: 170, h: 18, type: 'solid' });
  platforms.push({ x: 610, y: worldH - 380, w: 160, h: 18, type: 'solid' });

  // Rainbow apple
  items.push({ x: 245, y: worldH - 270, w: 22, h: 22, type: 'apple', collected: false });

  // Procedural platforms going up (gaps tuned for max jump ~200px)
  const sections = [
    { count: 7, yStart: worldH - 160, yStep: 122, xRange: [40, 840], wRange: [200, 300] },
    { count: 8, yStart: worldH - 920, yStep: 114, xRange: [30, 860], wRange: [140, 220] },
    { count: 10, yStart: worldH - 1860, yStep: 106, xRange: [20, 880], wRange: [100, 170] },
    { count: 11, yStart: worldH - 3020, yStep: 100, xRange: [20, 900], wRange: [90, 150] },
    { count: 8, yStart: worldH - 4380, yStep: 96, xRange: [30, 860], wRange: [100, 170] },
  ];

  let seed = 42;
  function rand() { seed = (seed * 16807 + 0) % 2147483647; return (seed - 1) / 2147483646; }

  const laneCount = 6;
  const lanePadding = 40;
  const laneWidth = (W - lanePadding * 2) / laneCount;

  for (let secIndex = 0; secIndex < sections.length; secIndex++) {
    const sec = sections[secIndex];
    let y = sec.yStart;
    for (let i = 0; i < sec.count; i++) {
      const w = sec.wRange[0] + rand() * (sec.wRange[1] - sec.wRange[0]);
      const laneIndex = (secIndex + i) % laneCount;
      const laneX = lanePadding + laneIndex * laneWidth;
      const maxOffset = Math.max(0, laneWidth - w);
      const x = laneX + rand() * maxOffset;
      platforms.push({ x, y, w, h: 20, type: 'stone' });
      y -= sec.yStep + rand() * 12;
    }
  }

  // Extra ledges and hazards placed through the climb
  platforms.push({ x: 140, y: worldH - 1020, w: 150, h: 18, type: 'stone' });
  platforms.push({ x: 640, y: worldH - 1220, w: 140, h: 18, type: 'stone' });
  platforms.push({ x: 280, y: worldH - 1940, w: 170, h: 18, type: 'stone' });
  platforms.push({ x: 560, y: worldH - 2260, w: 150, h: 18, type: 'stone' });
  platforms.push({ x: 120, y: worldH - 3620, w: 180, h: 18, type: 'stone' });
  platforms.push({ x: 690, y: worldH - 4040, w: 140, h: 18, type: 'stone' });

  // Intermittent indestructible anchors
  platforms.push({ x: 80, y: worldH - 1420, w: 140, h: 18, type: 'solid' });
  platforms.push({ x: 200, y: worldH - 2980, w: 160, h: 18, type: 'solid' });


  platforms.push({ x: 300, y: worldH - 980, w: 72, h: 18, type: 'spike' });
  platforms.push({ x: 560, y: worldH - 1720, w: 72, h: 18, type: 'spike' });
  platforms.push({ x: 170, y: worldH - 2560, w: 72, h: 18, type: 'spike' });
  platforms.push({ x: 640, y: worldH - 3400, w: 72, h: 18, type: 'spike' });
  platforms.push({ x: 430, y: worldH - 4240, w: 72, h: 18, type: 'spike' });

  // Side walls (partial)
  platforms.push({ x: -20, y: worldH - 800, w: 20, h: 800, type: 'wall' });
  platforms.push({ x: W, y: worldH - 600, w: 20, h: 600, type: 'wall' });

  // Throne platform at top
  platforms.push({ x: 350, y: 80, w: 260, h: 30, type: 'throne' });

  // Decorative ledges
  platforms.push({ x: 90, y: 200, w: 100, h: 15, type: 'stone' });
  platforms.push({ x: 430, y: 200, w: 100, h: 15, type: 'stone' });
  platforms.push({ x: 770, y: 200, w: 100, h: 15, type: 'stone' });

  return { platforms, items, worldH };
}

let level = generateLevel();

// ── Player ──
const player = {
  x: 480,
  y: level.worldH - 120,
  w: 28,
  h: 36,
  vx: 0,
  vy: 0,
  onGround: false,
  charge: 0,
  overchargeTime: 0,
  breakPlatforms: false,
  invincibleTime: 0,
  dashTime: 0,
  dashDir: 0,
  charging: false,
  facing: 1,
  fallStartY: 0,
  wasOnGround: true,
  dead: false,
  won: false,
  animFrame: 0,
};

let camera = { y: level.worldH - H };
let bestHeight = parseInt(localStorage.getItem('jumpKingBest') || '0');
let shakeTimer = 0;
let particles = [];

function resetGame() {
  level = generateLevel();
  player.x = 480;
  player.y = level.worldH - 120;
  player.vx = 0;
  player.vy = 0;
  player.onGround = false;
  player.charge = 0;
  player.overchargeTime = 0;
  player.breakPlatforms = false;
  player.invincibleTime = 0;
  player.dashTime = 0;
  player.dashDir = 0;
  player.charging = false;
  player.dead = false;
  player.won = false;
  player.fallStartY = player.y;
  camera.y = level.worldH - H;
  particles = [];
  document.getElementById('overlay').classList.add('hidden');
  document.getElementById('win-overlay').classList.add('hidden');
}

// ── Collision ──
function aabb(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function resolveCollisions() {
  player.onGround = false;
  const prevVy = player.vy;

  if (player.invincibleTime > 0) {
    player.invincibleTime--;
  }

  if (player.dashTime > 0) {
    player.dashTime--;
  }

  player.vy += GRAVITY;
  player.y += player.vy;

  for (let i = level.items.length - 1; i >= 0; i--) {
    const item = level.items[i];
    if (!item.collected && aabb(player, item)) {
      item.collected = true;
      level.items.splice(i, 1);
      player.invincibleTime = 300;
      spawnParticles(item.x + item.w / 2, item.y + item.h / 2, '#6fb6ff', 24);
    }
  }

  for (let i = 0; i < level.platforms.length; i++) {
    const p = level.platforms[i];
    if (aabb(player, p)) {
      if (p.type === 'spike' && player.invincibleTime <= 0) {
        killPlayer();
        return;
      }

      if (!player.onGround && player.breakPlatforms && p.type === 'stone') {
        level.platforms.splice(i, 1);
        spawnParticles(p.x + p.w / 2, p.y + p.h / 2, '#6fb6ff', 18);
        return;
      }

      if (prevVy >= 0 && player.y + player.h - player.vy <= p.y + 5) {
        player.y = p.y - player.h;
        player.vy = 0;
        player.onGround = true;

        if (p.type === 'throne' && !player.won) {
          player.won = true;
          document.getElementById('win-overlay').classList.remove('hidden');
          spawnParticles(player.x + player.w / 2, player.y, '#f0c040', 30);
        }
      } else if (prevVy < 0 && player.y - player.vy >= p.y + p.h - 5) {
        player.y = p.y + p.h;
        player.vy = 0;
      } else if (player.vx > 0) {
        player.x = p.x - player.w;
        player.vx = 0;
      } else if (player.vx < 0) {
        player.x = p.x + p.w;
        player.vx = 0;
      }
    }
  }

  // World bounds
  if (player.x < 0) { player.x = 0; player.vx = 0; }
  if (player.x + player.w > W) { player.x = W - player.w; player.vx = 0; }

  // Fall death
  if (player.onGround) {
    if (!player.wasOnGround) {
      player.fallStartY = player.y;
      player.breakPlatforms = false;
    }
    player.wasOnGround = true;
  } else {
    if (player.wasOnGround) {
      player.fallStartY = player.y;
    }
    player.wasOnGround = false;
  }

  const fallDist = player.y - player.fallStartY;
  if (!player.onGround && player.vy > FALL_DEATH_VELOCITY && fallDist > 200) {
    if (player.invincibleTime <= 0) {
      killPlayer();
    }
  }

  // Fall off bottom of world
  if (player.y > level.worldH + 100) {
    if (player.invincibleTime <= 0) {
      killPlayer();
    }
  }
}

function killPlayer() {
  if (player.dead) return;
  player.dead = true;
  shakeTimer = 20;
  spawnParticles(player.x + player.w / 2, player.y + player.h / 2, '#ff4444', 20);
  document.getElementById('overlay').classList.remove('hidden');
  document.getElementById('overlay-title').textContent = '추락!';
  document.getElementById('overlay-msg').textContent = `최고 기록: ${Math.floor((level.worldH - player.fallStartY) / METER_SCALE)}m`;
}

// ── Particles ──
function spawnParticles(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 6,
      vy: (Math.random() - 0.5) * 6 - 2,
      life: 30 + Math.random() * 20,
      color,
      size: 2 + Math.random() * 3,
    });
  }
}

function updateParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.15;
    p.life--;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

// ── Update ──
function update() {
  if (player.dead || player.won) return;

  // Horizontal input
  let hInput = 0;
  if (keyDown('KeyA') || keyDown('ArrowLeft')) hInput = -1;
  if (keyDown('KeyD') || keyDown('ArrowRight')) hInput = 1;

  if (hInput !== 0) player.facing = hInput;

  if (player.dashTime > 0) {
    player.vx = player.dashDir * DASH_SPEED;
  } else if (player.onGround) {
    player.vx += hInput * 0.8;
    player.vx *= GROUND_FRICTION;
    if (Math.abs(player.vx) < 0.1) player.vx = 0;
  } else {
    player.vx += hInput * AIR_CONTROL;
    player.vx *= FRICTION;
  }

  player.vx = Math.max(-MAX_H_SPEED, Math.min(MAX_H_SPEED, player.vx));
  if (player.dashTime > 0) {
    player.vx = player.dashDir * DASH_SPEED;
  }
  player.x += player.vx;

  // Jump charging
  const jumpKey = keyDown('Space') || keyDown('ArrowUp');

  if (player.onGround && jumpKey) {
    player.charging = true;
    if (player.charge < MAX_CHARGE) {
      player.charge = Math.min(MAX_CHARGE, player.charge + CHARGE_RATE);
    } else {
      player.overchargeTime = Math.min(OVERCHARGE_TIME, player.overchargeTime + 1);
    }
  }

  if (player.charging && !jumpKey) {
    // Release jump
    const overchargeRatio = player.overchargeTime / OVERCHARGE_TIME;
    const powerBoost = 1 + overchargeRatio * 0.75;
    const power = player.charge * JUMP_POWER * powerBoost;
    const isOvercharged = player.overchargeTime >= OVERCHARGE_TIME;
    player.vy = -power;
    player.vx += player.facing * power * 0.42;
    player.charge = 0;
    player.overchargeTime = 0;
    player.charging = false;
    player.onGround = false;
    player.breakPlatforms = isOvercharged;
    spawnParticles(player.x + player.w / 2, player.y + player.h, '#ccc', 8);
  }

  if (!jumpKey && !player.onGround) {
    player.charging = false;
    player.charge = 0;
    player.overchargeTime = 0;
  }

  resolveCollisions();

  // Camera
  const targetCamY = player.y - H * 0.65;
  camera.y += (targetCamY - camera.y) * 0.08;
  camera.y = Math.max(0, Math.min(camera.y, level.worldH - H));

  // Stats
  const height = Math.max(0, Math.floor((level.worldH - player.y) / METER_SCALE));
  if (height > bestHeight) {
    bestHeight = height;
    localStorage.setItem('jumpKingBest', bestHeight);
  }
  document.getElementById('height-display').textContent = `높이: ${height}m`;
  document.getElementById('best-display').textContent = `최고: ${bestHeight}m`;

  player.animFrame++;
  updateParticles();

  if (keyPressed('KeyR')) resetGame();
}

// ── Render ──
function drawBackground(camY) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  const t = Math.min(1, camY / (level.worldH - H));
  const r1 = Math.floor(10 + t * 30);
  const g1 = Math.floor(10 + t * 20);
  const b1 = Math.floor(30 + t * 60);
  const r2 = Math.floor(20 + t * 60);
  const g2 = Math.floor(15 + t * 40);
  const b2 = Math.floor(50 + t * 80);
  grad.addColorStop(0, `rgb(${r2},${g2},${b2})`);
  grad.addColorStop(1, `rgb(${r1},${g1},${b1})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Stars (upper area)
  if (camY < level.worldH - H * 2) {
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    for (let i = 0; i < 40; i++) {
      const sx = (i * 137 + 50) % W;
      const sy = ((i * 97 + camY * 0.1) % (H * 2)) - H * 0.5;
      ctx.fillRect(sx, sy, 2, 2);
    }
  }

  // Distant mountains parallax
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  for (let i = 0; i < 5; i++) {
    const mx = i * 220 - (camY * 0.05) % 220;
    ctx.beginPath();
    ctx.moveTo(mx, H);
    ctx.lineTo(mx + 110, H - 120 - i * 20);
    ctx.lineTo(mx + 220, H);
    ctx.fill();
  }
}

function drawPlatform(p, camY) {
  const sy = p.y - camY;
  if (sy < -50 || sy > H + 50) return;

  const colors = {
    ground: ['#3a5a2a', '#2a4a1a', '#4a6a3a'],
    stone: ['#5a5a6a', '#4a4a5a', '#6a6a7a'],
    solid: ['#4b4f63', '#34384a', '#6e7590'],
    wall: ['#3a3a4a', '#2a2a3a', '#4a4a5a'],
    spike: ['#7a1f1f', '#551111', '#aa3333'],
    throne: ['#8a7020', '#6a5010', '#b09030'],
  };
  const c = colors[p.type] || colors.stone;

  // Platform body
  ctx.fillStyle = c[0];
  ctx.fillRect(p.x, sy, p.w, p.h);

  // Top highlight
  ctx.fillStyle = c[2];
  ctx.fillRect(p.x, sy, p.w, 4);

  // Bottom shadow
  ctx.fillStyle = c[1];
  ctx.fillRect(p.x, sy + p.h - 3, p.w, 3);

  if (p.type === 'spike') {
    ctx.fillStyle = c[2];
    const spikeCount = Math.max(3, Math.floor(p.w / 18));
    const spikeW = p.w / spikeCount;
    for (let i = 0; i < spikeCount; i++) {
      const x = p.x + i * spikeW;
      ctx.beginPath();
      ctx.moveTo(x, sy + p.h);
      ctx.lineTo(x + spikeW / 2, sy);
      ctx.lineTo(x + spikeW, sy + p.h);
      ctx.fill();
    }
    return;
  }

  // Grass on ground
  if (p.type === 'ground') {
    ctx.fillStyle = '#5a8a3a';
    for (let gx = p.x; gx < p.x + p.w; gx += 12) {
      ctx.fillRect(gx, sy - 4, 3, 6);
      ctx.fillRect(gx + 5, sy - 6, 2, 8);
    }
  }

  // Throne decoration
  if (p.type === 'throne') {
    ctx.fillStyle = '#f0c040';
    ctx.font = 'bold 20px serif';
    ctx.textAlign = 'center';
    ctx.fillText('👑', p.x + p.w / 2, sy - 10);

    ctx.fillStyle = '#8a7020';
    ctx.fillRect(p.x + p.w / 2 - 20, sy - 50, 40, 40);
    ctx.fillStyle = '#f0c040';
    ctx.fillRect(p.x + p.w / 2 - 15, sy - 45, 30, 5);
    ctx.fillRect(p.x + p.w / 2 - 15, sy - 35, 30, 5);
    ctx.fillRect(p.x + p.w / 2 - 15, sy - 25, 30, 5);
  }
}

function drawItem(item, camY) {
  const sy = item.y - camY;
  if (sy < -50 || sy > H + 50 || item.collected) return;

  const pulse = 0.8 + Math.sin(player.animFrame * 0.18) * 0.12;
  const glow = ctx.createRadialGradient(item.x + item.w / 2, sy + item.h / 2, 2, item.x + item.w / 2, sy + item.h / 2, 26);
  glow.addColorStop(0, 'rgba(255,255,255,0.95)');
  glow.addColorStop(0.18, 'rgba(255, 255, 255, 0.7)');
  glow.addColorStop(0.35, 'rgba(255, 0, 200, 0.45)');
  glow.addColorStop(0.52, 'rgba(0, 190, 255, 0.4)');
  glow.addColorStop(0.7, 'rgba(90, 255, 120, 0.35)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');

  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(item.x + item.w / 2, sy + item.h / 2, 22 * pulse, 0, Math.PI * 2);
  ctx.fill();

  const cx = item.x + item.w / 2;
  const cy = sy + item.h / 2;
  const colors = ['#ff4d4d', '#ffb84d', '#ffee4d', '#64e36b', '#4db6ff', '#b84dff'];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.sin(player.animFrame * 0.08) * 0.2);

  for (let i = 0; i < colors.length; i++) {
    ctx.fillStyle = colors[i];
    ctx.beginPath();
    ctx.arc(0, 0, 9 - i * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#4b2f12';
  ctx.fillRect(-1, -12, 2, 5);
  ctx.fillStyle = '#6bd66b';
  ctx.beginPath();
  ctx.ellipse(3, -12, 5, 2, -0.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawPlayer(camY) {
  const sx = player.x;
  const sy = player.y - camY;
  const squash = player.charging ? 1 + player.charge / MAX_CHARGE * 0.3 : 1;
  const stretch = player.charging ? 1 - player.charge / MAX_CHARGE * 0.15 : 1;

  ctx.save();
  ctx.translate(sx + player.w / 2, sy + player.h);
  ctx.scale(1 / squash, squash * stretch);
  ctx.translate(-(sx + player.w / 2), -(sy + player.h));

  // Body
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(sx + 4, sy + 10, player.w - 8, player.h - 14);

  // Head
  ctx.fillStyle = '#e8c4a0';
  ctx.fillRect(sx + 6, sy, player.w - 12, 14);

  // Eyes
  ctx.fillStyle = '#222';
  const eyeOff = player.facing * 2;
  ctx.fillRect(sx + 10 + eyeOff, sy + 4, 3, 3);
  ctx.fillRect(sx + 17 + eyeOff, sy + 4, 3, 3);

  // Crown
  ctx.fillStyle = '#f0c040';
  ctx.fillRect(sx + 8, sy - 4, 4, 6);
  ctx.fillRect(sx + 13, sy - 6, 4, 8);
  ctx.fillRect(sx + 18, sy - 4, 4, 6);

  // Legs
  ctx.fillStyle = '#2c3e50';
  const legAnim = player.onGround && Math.abs(player.vx) > 0.5
    ? Math.sin(player.animFrame * 0.3) * 3 : 0;
  ctx.fillRect(sx + 6, sy + player.h - 8, 6, 8 + legAnim);
  ctx.fillRect(sx + 16, sy + player.h - 8, 6, 8 - legAnim);

  // Charge indicator
  if (player.charging) {
    const ratio = player.charge / MAX_CHARGE;
    ctx.fillStyle = `rgba(240, 192, 64, ${0.3 + ratio * 0.5})`;
    ctx.fillRect(sx - 4, sy - 8, (player.w + 8) * ratio, 4);
  }

  ctx.restore();
}

function drawParticles(camY) {
  for (const p of particles) {
    ctx.globalAlpha = p.life / 50;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - camY - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function drawChargeBar() {
  if (!player.charging) return;
  const chargeRatio = player.charge / MAX_CHARGE;
  const overchargeRatio = player.overchargeTime / OVERCHARGE_TIME;
  const barW = 120;
  const barH = 8;
  const bx = W / 2 - barW / 2;
  const by = H - 30;

  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(bx - 2, by - 2, barW + 4, barH + 4);

  ctx.fillStyle = 'rgba(240, 192, 64, 0.9)';
  ctx.fillRect(bx, by, barW * chargeRatio, barH);

  if (player.charge >= MAX_CHARGE) {
    const blueWidth = barW * overchargeRatio;
    ctx.fillStyle = `rgba(80, 160, 255, ${0.35 + overchargeRatio * 0.65})`;
    ctx.fillRect(bx, by, blueWidth, barH);
    ctx.fillStyle = '#bfe0ff';
    ctx.fillRect(bx, by - 1, Math.max(0, blueWidth), 1);
  }

  ctx.fillStyle = '#aaa';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('점프 파워', W / 2, by - 4);
}

function drawInvincibleIndicator() {
  if (player.invincibleTime <= 0) return;
  const ratio = player.invincibleTime / 300;
  const width = 150;
  const x = W / 2 - width / 2;
  const y = 22;

  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(x - 2, y - 2, width + 4, 18);
  ctx.fillStyle = `rgba(90, 190, 255, ${0.55 + ratio * 0.45})`;
  ctx.fillRect(x, y, width * ratio, 14);
  ctx.strokeStyle = '#dff5ff';
  ctx.strokeRect(x, y, width, 14);

  ctx.fillStyle = '#dff5ff';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('무적', W / 2, y + 11);
}

function render() {
  let shakeX = 0, shakeY = 0;
  if (shakeTimer > 0) {
    shakeX = (Math.random() - 0.5) * 8;
    shakeY = (Math.random() - 0.5) * 8;
    shakeTimer--;
  }

  ctx.save();
  ctx.translate(shakeX, shakeY);

  drawBackground(camera.y);

  for (const p of level.platforms) {
    drawPlatform(p, camera.y);
  }

  for (const item of level.items) {
    drawItem(item, camera.y);
  }

  if (!player.dead) drawPlayer(camera.y);
  drawParticles(camera.y);
  drawChargeBar();
  drawInvincibleIndicator();

  ctx.restore();
}

// ── Game loop ──
function loop() {
  update();
  render();
  requestAnimationFrame(loop);
}

document.getElementById('retry-btn').addEventListener('click', resetGame);
document.getElementById('win-retry-btn').addEventListener('click', resetGame);

loop();
