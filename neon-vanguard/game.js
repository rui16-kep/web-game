'use strict';
/* =========================================================
   NEON VANGUARD — 2D 횡스크롤 액션 (오리지널 캐릭터)
   NOVA : 버스터 건너 (차지샷)
   RAIZ : 플라즈마 세이버 (3단 콤보 / 차지 베기)
   ========================================================= */

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const VW = 960, VH = 544, T = 32;
const GRAV = 0.55, MAXFALL = 10;

/* ---------------- 입력 ---------------- */
const keys = {}, pressed = {}, released = {};
const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  KeyX: 'jump', Space: 'jump', KeyJ: 'jump',
  KeyC: 'attack', KeyK: 'attack',
  KeyZ: 'dash', KeyL: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash',
  Enter: 'start', Escape: 'pause', KeyP: 'pause',
};
addEventListener('keydown', e => {
  const k = KEYMAP[e.code]; if (!k) return;
  e.preventDefault();
  if (!keys[k]) pressed[k] = true;
  keys[k] = true;
  initAudio();
});
addEventListener('keyup', e => {
  const k = KEYMAP[e.code]; if (!k) return;
  e.preventDefault();
  keys[k] = false; released[k] = true;
});
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
function clearInput() { for (const k in pressed) delete pressed[k]; for (const k in released) delete released[k]; }

/* ---------------- 사운드 (WebAudio 합성) ---------------- */
let actx = null;
function initAudio() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } }
  else if (actx.state === 'suspended') actx.resume();
}
function tone(freq, dur, type = 'square', vol = 0.06, slide = 0, delay = 0) {
  if (!actx) return;
  const t = actx.currentTime + delay;
  const o = actx.createOscillator(), gn = actx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  gn.gain.setValueAtTime(vol, t);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(gn).connect(actx.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.15) {
  if (!actx) return;
  const len = Math.floor(actx.sampleRate * dur);
  const buf = actx.createBuffer(1, len, actx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = actx.createBufferSource(), gn = actx.createGain();
  s.buffer = buf; gn.gain.value = vol;
  s.connect(gn).connect(actx.destination); s.start();
}
const SFX = {
  shot: () => tone(900, 0.07, 'square', 0.04, -500),
  shot1: () => tone(600, 0.15, 'square', 0.06, -300),
  shot2: () => { tone(300, 0.3, 'sawtooth', 0.08, -200); noise(0.15, 0.06); },
  charge: () => tone(500, 0.12, 'triangle', 0.05, 500),
  slash: () => tone(380, 0.09, 'sawtooth', 0.04, 700),
  giga: () => { tone(200, 0.3, 'sawtooth', 0.08, 900); noise(0.2, 0.05); },
  jump: () => tone(350, 0.08, 'square', 0.025, 250),
  dash: () => tone(180, 0.12, 'triangle', 0.06, 260),
  land: () => tone(120, 0.05, 'triangle', 0.04, -40),
  hit: () => tone(220, 0.06, 'square', 0.05, -120),
  hurt: () => { tone(160, 0.25, 'sawtooth', 0.08, -100); },
  boom: () => { noise(0.35, 0.18); tone(90, 0.3, 'sawtooth', 0.06, -50); },
  pickup: () => { tone(660, 0.08, 'square', 0.04); tone(990, 0.1, 'square', 0.04, 0, 0.07); },
  select: () => tone(720, 0.06, 'square', 0.04),
  confirm: () => { tone(520, 0.08, 'square', 0.05); tone(780, 0.12, 'square', 0.05, 0, 0.08); },
  alarm: () => { for (let i = 0; i < 4; i++) tone(i % 2 ? 440 : 330, 0.18, 'square', 0.05, 0, i * 0.2); },
  checkpoint: () => { tone(523, 0.08, 'triangle', 0.06); tone(659, 0.08, 'triangle', 0.06, 0, 0.08); tone(784, 0.14, 'triangle', 0.06, 0, 0.16); },
};

/* ---------------- 유틸 ---------------- */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------------- 캐릭터 정의 ---------------- */
const CHARS = {
  nova: {
    name: 'NOVA', role: '버스터 건너', color: '#22c1b0',
    run: 2.7, dash: 5.8, jump: -10.8,
    desc: ['원거리 버스터 연사 (최대 3발)', 'X 길게 → 2단계 차지샷', '풀차지는 적을 관통'],
  },
  raiz: {
    name: 'RAIZ', role: '플라즈마 세이버', color: '#8a5cd6',
    run: 2.9, dash: 6.1, jump: -11,
    desc: ['지상 3단 콤보 베기', '공중 회전 베기', 'X 길게 → 차지 베기 + 충격파'],
  },
};
const SLASH = {
  1: { dur: 15, dmg: 2, reach: 46, up: 14, a0: -2.1, a1: 0.7, r: 32 },
  2: { dur: 15, dmg: 2, reach: 46, up: 10, a0: 0.9, a1: -1.7, r: 32 },
  3: { dur: 22, dmg: 3, reach: 56, up: 24, a0: -2.7, a1: 1.2, r: 42 },
  air: { dur: 18, dmg: 2, a0: -1.6, a1: -1.6 + Math.PI * 2, r: 34, spin: true },
  giga: { dur: 24, dmg: 5, reach: 66, up: 32, a0: -2.7, a1: 1.3, r: 52 },
};

/* ---------------- 스테이지 ---------------- */
const LW = 230, LH = 17, ARENA_X = 200;
const CHECKPOINTS = [62, 143, 194];
let tiles = [], spawns = [];

function buildLevel() {
  tiles = [];
  for (let y = 0; y < LH; y++) tiles.push(new Array(LW).fill(0));
  spawns = [];
  const rect = (x1, y1, x2, y2, v = 1) => {
    for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++)
      if (x >= 0 && x < LW && y >= 0 && y < LH) tiles[y][x] = v;
  };
  const S = (type, tx, ty) => spawns.push({ type, tx, ty });

  rect(0, 14, LW - 1, 16);          // 바닥
  rect(0, 0, 0, 13);                // 왼쪽 벽
  rect(LW - 1, 0, LW - 1, 13);      // 오른쪽 벽

  // 1구역: 도입부
  rect(12, 11, 15, 11); rect(19, 9, 22, 9);
  S('walker', 14, 13); S('walker', 25, 13); S('health', 20, 8);
  // 구덩이 1
  rect(28, 14, 31, 16, 0); rect(29, 12, 30, 12);
  S('flyer', 30, 7);
  // 언덕
  rect(35, 12, 39, 13); rect(40, 10, 44, 13); rect(45, 12, 47, 13);
  S('turret', 42, 9); S('walker', 50, 13);
  // 가시 계곡
  rect(52, 13, 57, 13, 2); rect(54, 11, 55, 11);
  S('flyer', 58, 7);
  // 벽차기 구간
  rect(65, 11, 65, 11);
  rect(68, 8, 84, 13);
  S('turret', 76, 7); S('walker', 81, 7);
  rect(85, 14, 90, 16, 0); rect(87, 11, 88, 11);
  S('health', 87, 10); S('flyer', 89, 6);
  // 낮은 천장 통로
  rect(92, 0, 110, 8);
  S('walker', 96, 13); S('walker', 102, 13); S('turret', 108, 13); S('flyer', 104, 11);
  // 계단 + 큰 낭떠러지
  rect(114, 12, 116, 13); rect(117, 10, 119, 13); rect(120, 8, 122, 13);
  rect(123, 14, 140, 16, 0);
  rect(126, 10, 128, 10); rect(131, 10, 133, 10); rect(136, 11, 138, 11);
  S('health', 132, 9); S('flyer', 130, 6); S('flyer', 137, 7);
  // 3구역: 포대 + 가시
  rect(148, 11, 150, 13); S('turret', 149, 10);
  rect(153, 13, 158, 13, 2); rect(155, 11, 156, 11); S('health', 155, 10);
  rect(161, 12, 165, 13); rect(166, 10, 170, 13);
  S('turret', 163, 11); S('walker', 168, 9);
  rect(171, 13, 175, 13, 2); rect(173, 11, 173, 11);
  S('walker', 180, 13); S('flyer', 184, 8); S('walker', 188, 13); S('health', 191, 13);
  // 보스
  S('boss', 222, 13);
}
function tileAt(tx, ty) { if (tx < 0 || tx >= LW || ty < 0 || ty >= LH) return 0; return tiles[ty][tx]; }
function solidAt(px, py) {
  const tx = Math.floor(px / T), ty = Math.floor(py / T);
  if (tx < 0 || tx >= LW) return true;
  if (ty < 0 || ty >= LH) return false;
  return tiles[ty][tx] > 0;
}
function boxSolid(x, y, w, h) {
  const x1 = Math.floor(x / T), x2 = Math.floor((x + w - 0.01) / T);
  const y1 = Math.floor(y / T), y2 = Math.floor((y + h - 0.01) / T);
  for (let ty = y1; ty <= y2; ty++) for (let tx = x1; tx <= x2; tx++) {
    if (tx < 0 || tx >= LW) return true;
    if (ty >= 0 && ty < LH && tiles[ty][tx] > 0) return true;
  }
  return false;
}
function moveEntity(e) {
  e.hitWall = 0;
  e.x += e.vx;
  if (boxSolid(e.x, e.y, e.w, e.h)) {
    if (e.vx > 0) { e.x = Math.floor((e.x + e.w) / T) * T - e.w - 0.01; e.hitWall = 1; }
    else if (e.vx < 0) { e.x = (Math.floor(e.x / T) + 1) * T; e.hitWall = -1; }
    e.vx = 0;
  }
  e.y += e.vy; e.onGround = false;
  if (boxSolid(e.x, e.y, e.w, e.h)) {
    if (e.vy > 0) { e.y = Math.floor((e.y + e.h) / T) * T - e.h - 0.01; e.onGround = true; }
    else if (e.vy < 0) { e.y = (Math.floor(e.y / T) + 1) * T; }
    e.vy = 0;
  }
}
function touchingWall(p) {
  if (boxSolid(p.x + p.w, p.y + 4, 2, p.h - 10)) return 1;
  if (boxSolid(p.x - 2, p.y + 4, 2, p.h - 10)) return -1;
  return 0;
}

/* ---------------- 게임 상태 ---------------- */
const g = {
  state: 'title', sel: 0, t: 0, char: 'nova', lives: 3,
  p: null, enemies: [], pickups: [], bullets: [], ebullets: [], parts: [], after: [],
  cam: { x: 0 }, shake: 0, checkpointX: 3 * T, arenaLocked: false, boss: null,
  cutscene: 0, bossBar: 0, readyT: 0, msg: null, time: 0, clearT: 0, paused: false,
};

function makePlayer() {
  return {
    x: g.checkpointX, y: 14 * T - 32 - 0.01, w: 18, h: 32, vx: 0, vy: 0,
    face: 1, onGround: true, hp: 28, maxHp: 28, inv: 0, hurtT: 0,
    dashT: 0, airDashing: false, canAirDash: true, dashJump: false, kickT: 0,
    sliding: false, wallDir: 0, charge: 0, shootT: 0,
    attackT: 0, slash: null, combo: 0, comboT: 0, atkDir: 1, hitSet: null,
    pose: 'idle', anim: 0, dead: false, deadT: 0,
  };
}
function makeEnemy(s) {
  let e;
  switch (s.type) {
    case 'walker': e = { w: 26, h: 24, hp: 3, contact: 3, dir: -1 }; break;
    case 'flyer': e = { w: 26, h: 20, hp: 2, contact: 3 }; break;
    case 'turret': e = { w: 28, h: 24, hp: 4, contact: 3, t: Math.floor(rand(0, 80)) }; break;
    case 'boss': e = { w: 46, h: 58, hp: 36, contact: 4, state: 'wait', face: -1 }; break;
  }
  e.type = s.type;
  e.x = s.tx * T + (T - e.w) / 2;
  e.y = (s.ty + 1) * T - e.h - 0.01;
  e.vx = 0; e.vy = 0; e.flash = 0; e.maxHp = e.hp; e.alive = true;
  e.t = e.t || 0; e.by = e.y; e.ox = e.x; e.aim = Math.PI;
  return e;
}
function resetLevel() {
  buildLevel();
  g.enemies = spawns.filter(s => s.type !== 'health').map(makeEnemy);
  g.boss = g.enemies.find(e => e.type === 'boss');
  g.pickups = spawns.filter(s => s.type === 'health').map(s => ({
    x: s.tx * T + 7, y: (s.ty + 1) * T - 16, w: 18, h: 16, vx: 0, vy: 0, big: true, life: -1,
  }));
  g.bullets = []; g.ebullets = []; g.parts = []; g.after = [];
  g.arenaLocked = false; g.cutscene = 0; g.bossBar = 0; g.clearT = 0;
  g.p = makePlayer();
  g.readyT = 80;
  g.cam.x = clamp(g.p.x - VW / 2 + 60, 0, LW * T - VW);
}
function startGame(key) {
  g.char = key; g.lives = 3; g.checkpointX = 3 * T; g.time = 0;
  resetLevel();
  g.state = 'play'; g.paused = false;
}

/* ---------------- 이펙트 ---------------- */
function spark(x, y, n, color, spd = 3, life = 20, size = 3, grav = 0) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = Math.random() * spd;
    g.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, color, size, grav });
  }
}
function ring(x, y, r, color, life = 20) { g.parts.push({ ring: true, x, y, r, life, max: life, color }); }
function explode(x, y, big = false) {
  spark(x, y, big ? 40 : 16, '#ffb347', big ? 6 : 4, big ? 40 : 26, big ? 5 : 3);
  spark(x, y, big ? 20 : 8, '#ffffff', big ? 4 : 2, 20, 2);
  ring(x, y, big ? 70 : 30, '#ffd27a', big ? 30 : 18);
  SFX.boom();
  g.shake = Math.max(g.shake, big ? 14 : 5);
}
function showMsg(text, t = 120) { g.msg = { text, t }; }

/* ---------------- 플레이어 ---------------- */
function hurtPlayer(d) {
  const p = g.p;
  if (p.inv > 0 || p.dead) return;
  p.hp -= d;
  SFX.hurt(); g.shake = Math.max(g.shake, 6);
  spark(p.x + p.w / 2, p.y + p.h / 2, 10, '#ffffff', 3, 16);
  if (p.hp <= 0) { killPlayer(); return; }
  p.inv = 80; p.hurtT = 18;
  p.vx = -p.face * 1.6; p.vy = -3;
  p.dashT = 0; p.airDashing = false; p.attackT = 0; p.charge = 0;
}
function killPlayer() {
  const p = g.p;
  if (p.dead) return;
  p.hp = 0; p.dead = true; p.deadT = 0;
  const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
  const col = CHARS[g.char].color;
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2;
    g.parts.push({ orb: true, x: cx, y: cy, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, life: 90, max: 90, color: col, size: 7, grav: 0 });
    g.parts.push({ orb: true, x: cx, y: cy, vx: Math.cos(a) * 1.5, vy: Math.sin(a) * 1.5, life: 90, max: 90, color: '#ffffff', size: 5, grav: 0 });
  }
  SFX.boom(); g.shake = 10;
}
function respawn() {
  g.lives--;
  if (g.lives < 0) { g.state = 'gameover'; g.t = 0; return; }
  resetLevel();
}

function updatePlayer() {
  const p = g.p, C = CHARS[g.char];
  if (p.dead) { p.deadT++; if (p.deadT > 110) respawn(); return; }
  p.anim++;
  if (p.inv > 0) p.inv--;
  if (p.hurtT > 0) p.hurtT--;
  if (p.shootT > 0) p.shootT--;
  if (p.comboT > 0) p.comboT--;
  const ctrl = p.hurtT <= 0 && g.cutscene <= 0 && g.readyT <= 0 && g.clearT <= 0;
  const dir = ctrl ? (keys.right ? 1 : 0) - (keys.left ? 1 : 0) : 0;
  const wallDir = p.onGround ? 0 : touchingWall(p);
  p.wallDir = wallDir;
  const wasAir = !p.onGround, prevVy = p.vy;

  if (ctrl) {
    // 대시
    if (pressed.dash && p.dashT <= 0) {
      if (p.onGround) { p.dashT = 26; p.airDashing = false; SFX.dash(); spark(p.x + p.w / 2 - p.face * 10, p.y + p.h, 6, '#c9d3ee', 1.5, 14, 2); }
      else if (p.canAirDash && !wallDir) { p.dashT = 18; p.airDashing = true; p.canAirDash = false; p.vy = 0; SFX.dash(); }
    }
    if (p.dashT > 0) {
      if ((dir !== 0 && dir === -p.face) || !keys.dash) { p.dashT = 0; }
      else {
        p.dashT--; p.vx = p.face * C.dash;
        if (p.airDashing) p.vy = 0;
        if (p.anim % 3 === 0) g.after.push({ x: p.x, y: p.y, face: p.face, pose: 'dash', life: 14, anim: p.anim });
      }
      if (p.dashT <= 0) p.airDashing = false;
      if (!p.onGround && !p.airDashing && p.dashT > 0) { p.dashJump = true; p.dashT = 0; }
    }
    if (p.dashT <= 0) {
      const spd = p.dashJump ? C.dash : C.run;
      if (p.kickT > 0) p.kickT--;
      else { p.vx = dir * spd; if (dir && p.attackT <= 0) p.face = dir; }
    }
    // 점프 / 벽차기
    if (pressed.jump) {
      if (p.onGround) {
        p.dashJump = p.dashT > 0 || (keys.dash && p.dashT > 0);
        p.vy = C.jump; p.onGround = false; p.dashT = 0; p.airDashing = false;
        SFX.jump();
      } else if (wallDir) {
        p.vy = C.jump * 0.92; p.vx = -wallDir * 4; p.kickT = 8; p.face = -wallDir;
        p.dashJump = !!keys.dash; if (p.dashJump) p.vx = -wallDir * C.dash;
        p.dashT = 0; p.airDashing = false;
        spark(p.x + (wallDir > 0 ? p.w : 0), p.y + p.h / 2, 6, '#ffffff', 2, 12, 2);
        SFX.jump();
      }
    }
    if (released.jump && p.vy < 0) p.vy *= 0.35;
  } else if (p.hurtT <= 0) {
    p.vx = 0;
  }

  // 지상 공격 중 RAIZ 정지
  if (g.char === 'raiz' && p.attackT > 0 && p.onGround && p.dashT <= 0) p.vx = 0;

  // 중력
  if (!(p.airDashing && p.dashT > 0)) p.vy = Math.min(p.vy + GRAV, MAXFALL);

  // 벽 슬라이드
  p.sliding = false;
  if (!p.onGround && p.vy > 0 && wallDir && dir === wallDir) {
    p.vy = Math.min(p.vy, 1.6); p.sliding = true; p.dashJump = false;
    if (p.anim % 6 === 0) spark(p.x + (wallDir > 0 ? p.w : 0), p.y + p.h - 4, 1, '#c9d3ee', 0.8, 12, 2);
  }

  moveEntity(p);

  if (p.onGround) {
    p.canAirDash = true; p.dashJump = false; p.kickT = 0;
    if (wasAir && prevVy > 4) { SFX.land(); spark(p.x + p.w / 2, p.y + p.h, 5, '#8892b0', 1.2, 12, 2); }
  }

  // 공격
  if (ctrl) { if (g.char === 'nova') novaAttack(p); else raizAttack(p); }
  else if (g.char === 'raiz' && p.attackT > 0) raizAttack(p, true);
  if (!ctrl) p.charge = Math.max(0, p.charge - 2);

  // 가시
  if (p.inv <= 0) {
    const x1 = Math.floor((p.x - 1) / T), x2 = Math.floor((p.x + p.w + 1) / T);
    const y1 = Math.floor((p.y) / T), y2 = Math.floor((p.y + p.h + 1) / T);
    let spike = false;
    for (let ty = y1; ty <= y2; ty++) for (let tx = x1; tx <= x2; tx++) if (tileAt(tx, ty) === 2) spike = true;
    if (spike) hurtPlayer(10);
  }
  // 추락
  if (p.y > LH * T + 40) killPlayer();

  // 체크포인트
  for (const cp of CHECKPOINTS) {
    if (p.x > cp * T && g.checkpointX < cp * T) {
      g.checkpointX = cp * T; SFX.checkpoint(); showMsg('CHECKPOINT', 90);
      ring(cp * T + 16, 13 * T, 40, '#3de1ff', 24);
    }
  }

  // 포즈
  if (p.hurtT > 0) p.pose = 'hurt';
  else if (p.dashT > 0) p.pose = 'dash';
  else if (p.sliding) p.pose = 'slide';
  else if (!p.onGround) p.pose = p.vy < 0 ? 'jump' : 'fall';
  else if (Math.abs(p.vx) > 0.1) p.pose = 'run';
  else p.pose = 'idle';
}

function attackDir(p) { return p.sliding ? -p.wallDir : p.face; }

function novaAttack(p) {
  const fire = lvl => {
    const d = attackDir(p);
    const spec = [
      { r: 5, spd: 9, dmg: 1, pierce: false },
      { r: 9, spd: 8.5, dmg: 2, pierce: false },
      { r: 15, spd: 9, dmg: 4, pierce: true },
    ][lvl];
    g.bullets.push({
      x: p.x + p.w / 2 + d * 18, y: p.y + 13, vx: d * spec.spd, vy: 0, r: spec.r, dmg: spec.dmg,
      pierce: spec.pierce, lvl, kind: 'buster', life: 90, hit: new Set(),
    });
    p.shootT = 14;
    [SFX.shot, SFX.shot1, SFX.shot2][lvl]();
    if (lvl === 2) g.shake = Math.max(g.shake, 3);
  };
  if (pressed.attack) {
    const small = g.bullets.filter(b => b.kind === 'buster' && b.lvl === 0).length;
    if (small < 3) fire(0);
    p.charge = 0;
  }
  if (keys.attack) {
    p.charge++;
    if (p.charge === 30 || p.charge === 75) SFX.charge();
  }
  if (released.attack) {
    if (p.charge >= 75) fire(2); else if (p.charge >= 30) fire(1);
    p.charge = 0;
  }
}

function startSlash(p, kind) {
  p.slash = SLASH[kind]; p.slashKind = kind;
  p.attackT = p.slash.dur; p.atkDir = attackDir(p);
  p.hitSet = new Set();
  if (kind === 'giga') {
    SFX.giga(); g.shake = Math.max(g.shake, 4);
    g.bullets.push({
      x: p.x + p.w / 2 + p.atkDir * 30, y: p.y + 10, vx: p.atkDir * 7, vy: 0, r: 18, dmg: 3,
      pierce: true, kind: 'wave', life: 55, hit: new Set(), dir: p.atkDir,
    });
  } else SFX.slash();
}
function slashBox(p) {
  const S = p.slash;
  if (S.spin) return { x: p.x - 26, y: p.y - 18, w: p.w + 52, h: p.h + 30 };
  const cx = p.x + p.w / 2;
  return { x: p.atkDir > 0 ? cx : cx - S.reach, y: p.y - S.up, w: S.reach, h: p.h + S.up + 6 };
}
function raizAttack(p, onlyUpdate = false) {
  if (p.attackT > 0) {
    p.attackT--;
    const el = p.slash.dur - p.attackT;
    if (el >= 2 && el <= p.slash.dur - 4) {
      const box = slashBox(p);
      for (const e of g.enemies) {
        if (!e.alive || p.hitSet.has(e) || !canDamage(e)) continue;
        if (overlap(box, e)) {
          p.hitSet.add(e);
          damageEnemy(e, p.slash.dmg, e.x + e.w / 2, e.y + e.h / 2);
        }
      }
      // 세이버로 적 탄 상쇄
      for (const b of g.ebullets) if (!b.dead && !b.wave && overlap(box, { x: b.x - b.r, y: b.y - b.r, w: b.r * 2, h: b.r * 2 })) {
        b.dead = true; spark(b.x, b.y, 6, '#7dff6a', 2, 12, 2);
      }
    }
    if (p.attackT <= 0) { p.comboT = 16; if (!p.onGround) p.comboT = 0; }
    if (p.onGround && p.slashKind === 'air') p.attackT = 0;
  }
  if (onlyUpdate) return;
  if (pressed.attack) {
    if (p.attackT <= 0 || (p.attackT < 5 && p.onGround && p.slashKind !== 3 && p.slashKind !== 'air')) {
      if (!p.onGround) startSlash(p, 'air');
      else {
        const next = (p.comboT > 0 || p.attackT > 0) && typeof p.slashKind === 'number' ? p.slashKind % 3 + 1 : 1;
        startSlash(p, next);
      }
      p.combo++;
    }
    p.charge = 0;
  }
  if (keys.attack) {
    p.charge++;
    if (p.charge === 30 || p.charge === 70) SFX.charge();
  }
  if (released.attack) {
    if (p.charge >= 70) startSlash(p, 'giga');
    p.charge = 0;
  }
}

/* ---------------- 적 ---------------- */
function canDamage(e) {
  if (e.type !== 'boss') return true;
  return e.state !== 'wait' && e.state !== 'intro' && e.state !== 'dying';
}
function damageEnemy(e, d, hx, hy) {
  e.hp -= d; e.flash = 6;
  SFX.hit();
  spark(hx, hy, 6, '#ffffff', 2.5, 12, 2);
  if (e.hp <= 0) {
    if (e.type === 'boss') { e.state = 'dying'; e.t = 0; e.hp = 0; return; }
    e.alive = false;
    explode(e.x + e.w / 2, e.y + e.h / 2);
    if (Math.random() < 0.25) g.pickups.push({ x: e.x + e.w / 2 - 6, y: e.y, w: 12, h: 12, vx: 0, vy: -3, big: false, life: 420 });
  }
}
function enemyShoot(x, y, ang, spd, dmg = 2, r = 6, color = '#ff4f6d') {
  g.ebullets.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r, dmg, color, life: 240 });
}

function updateEnemies() {
  const p = g.p;
  const pcx = p.x + p.w / 2, pcy = p.y + p.h / 2;
  for (const e of g.enemies) {
    if (!e.alive) continue;
    if (e.flash > 0) e.flash--;
    const ecx = e.x + e.w / 2, ecy = e.y + e.h / 2;
    const near = e.x > g.cam.x - 120 && e.x < g.cam.x + VW + 120;
    if (!near && e.type !== 'boss') continue;
    e.t++;
    if (e.type === 'walker') {
      e.vy = Math.min(e.vy + GRAV, MAXFALL);
      e.vx = e.dir * 0.9;
      moveEntity(e);
      if (e.hitWall) e.dir *= -1;
      else if (e.onGround) {
        const fx = e.dir > 0 ? e.x + e.w + 2 : e.x - 2;
        if (!solidAt(fx, e.y + e.h + 4) || tileAt(Math.floor(fx / T), Math.floor((e.y + e.h + 4) / T)) === 2) e.dir *= -1;
      }
      if (e.y > LH * T) e.alive = false;
    } else if (e.type === 'flyer') {
      const dx = pcx - ecx, dy = (pcy - 30) - ecy;
      if (Math.abs(dx) < 340 && !p.dead) {
        e.vx = clamp(e.vx + Math.sign(dx) * 0.06, -1.7, 1.7);
        e.vy = clamp(e.vy + Math.sign(dy + Math.sin(e.t * 0.06) * 50) * 0.05, -1.3, 1.3);
      } else { e.vx *= 0.95; e.vy = Math.sin(e.t * 0.05) * 0.6; }
      e.x += e.vx; e.y += e.vy;
      e.y = clamp(e.y, 10, 13 * T);
    } else if (e.type === 'turret') {
      e.vy = Math.min(e.vy + GRAV, MAXFALL); moveEntity(e);
      const target = Math.atan2(pcy - (e.y + 6), pcx - ecx);
      let da = target - e.aim; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
      e.aim += clamp(da, -0.05, 0.05);
      if (e.aim > 0 && e.aim < Math.PI) e.aim = e.aim < Math.PI / 2 ? 0 : Math.PI; // 아래로는 못 쏨
      if (e.t % 110 === 0 && Math.abs(pcx - ecx) < 440 && !p.dead) {
        enemyShoot(ecx + Math.cos(e.aim) * 16, e.y + 6 + Math.sin(e.aim) * 16, e.aim, 3.6);
        spark(ecx + Math.cos(e.aim) * 16, e.y + 6 + Math.sin(e.aim) * 16, 4, '#ff9aa9', 1.5, 10, 2);
      }
    } else if (e.type === 'boss') {
      updateBoss(e);
    }
    if (e.alive && !p.dead && p.inv <= 0 && overlap(p, e) && e.state !== 'dying' && e.state !== 'wait') hurtPlayer(e.contact);
  }
}

function setBoss(b, state, t) { b.state = state; b.t = t; }
function updateBoss(b) {
  const p = g.p;
  b.vy = Math.min(b.vy + GRAV, MAXFALL);
  if (b.state === 'wait') { moveEntity(b); return; }
  const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
  const rage = b.hp <= b.maxHp / 2;
  switch (b.state) {
    case 'intro':
      b.t++; b.vx = 0; g.bossBar = Math.min(1, b.t / 80);
      if (b.t === 20) { b.vy = -8; }
      if (b.t > 110) setBoss(b, 'idle', 40);
      break;
    case 'idle':
      b.vx = 0; b.face = dx > 0 ? 1 : -1;
      if (--b.t <= 0) {
        const r = Math.random();
        setBoss(b, r < 0.36 ? 'jump' : r < 0.7 ? 'shoot' : 'dash', 0);
      }
      break;
    case 'jump':
      if (b.t === 0) { b.vy = -12.5; b.vx = clamp(dx / 46, -5.5, 5.5); if (b.vx) b.face = Math.sign(b.vx); }
      b.t++;
      if (b.t > 5 && b.onGround) {
        const gy = b.y + b.h - 11;
        g.ebullets.push({ x: b.x, y: gy, vx: -4.5, vy: 0, r: 10, dmg: 3, color: '#ff8a2a', life: 260, wave: true });
        g.ebullets.push({ x: b.x + b.w, y: gy, vx: 4.5, vy: 0, r: 10, dmg: 3, color: '#ff8a2a', life: 260, wave: true });
        g.shake = 8; SFX.boom();
        setBoss(b, 'idle', rage ? 24 : 46);
      }
      break;
    case 'shoot':
      b.vx = 0; b.face = dx > 0 ? 1 : -1; b.t++;
      if (b.t % 22 === 10 && b.t < 70) {
        const sx = b.x + b.w / 2 + b.face * 26, sy = b.y + 20;
        const a = Math.atan2((p.y + p.h / 2) - sy, (p.x + p.w / 2) - sx);
        const n = rage ? 2 : 1;
        for (let k = -n; k <= n; k++) enemyShoot(sx, sy, a + k * 0.24, 4.2, 3, 7, '#ff5a3c');
        SFX.shot1();
      }
      if (b.t >= 80) setBoss(b, 'idle', rage ? 20 : 40);
      break;
    case 'dash':
      b.t++;
      if (b.t < 36) { b.vx = 0; if (b.t % 4 === 0) spark(b.x + b.w / 2 - b.face * 20, b.y + b.h, 2, '#ff8a2a', 1.5, 10, 2); }
      else {
        b.vx = b.face * (rage ? 9 : 7.5);
        if (b.t % 2 === 0) spark(b.x + b.w / 2 - b.face * 20, b.y + b.h - 4, 2, '#ffd27a', 1.5, 12, 2);
      }
      break;
    case 'dying':
      b.vx = 0; b.t++;
      if (b.t % 8 === 0) explode(b.x + rand(0, b.w), b.y + rand(0, b.h));
      if (b.t === 140) {
        explode(b.x + b.w / 2, b.y + b.h / 2, true);
        b.alive = false; g.clearT = 1; g.ebullets = [];
        showMsg('MISSION COMPLETE', 999);
      }
      break;
  }
  moveEntity(b);
  if (b.state === 'dash' && b.t >= 36 && (b.hitWall || b.t > 160)) {
    g.shake = 10; SFX.boom(); setBoss(b, 'idle', rage ? 30 : 50);
  }
}

/* ---------------- 탄환 / 아이템 / 파티클 ---------------- */
function updateBullets() {
  for (const b of g.bullets) {
    b.x += b.vx; b.y += b.vy; b.life--;
    if (b.kind === 'buster' && b.lvl === 2 && g.t % 2 === 0) spark(b.x - b.vx, b.y, 1, '#7ff5ea', 1, 12, 3);
    if (b.kind === 'wave' && g.t % 2 === 0) spark(b.x, b.y + rand(-14, 14), 1, '#7dff6a', 1, 12, 2);
    if (b.life <= 0 || b.x < g.cam.x - 40 || b.x > g.cam.x + VW + 40) { b.dead = true; continue; }
    if (solidAt(b.x, b.y)) {
      b.dead = true; spark(b.x, b.y, 5, '#ffe9a6', 2, 10, 2); continue;
    }
    const box = { x: b.x - b.r, y: b.y - b.r, w: b.r * 2, h: b.r * 2 };
    for (const e of g.enemies) {
      if (!e.alive || b.hit.has(e) || !overlap(box, e)) continue;
      if (!canDamage(e)) { if (!b.pierce) { b.dead = true; spark(b.x, b.y, 4, '#aaaaaa', 2, 10, 2); } continue; }
      b.hit.add(e);
      damageEnemy(e, b.dmg, b.x, b.y);
      if (!b.pierce) { b.dead = true; break; }
    }
  }
  g.bullets = g.bullets.filter(b => !b.dead);

  const p = g.p;
  for (const b of g.ebullets) {
    b.x += b.vx; b.y += b.vy; b.life--;
    if (b.wave && g.t % 3 === 0) spark(b.x, b.y + 6, 1, '#ff8a2a', 1, 10, 2);
    if (b.life <= 0 || solidAt(b.x, b.y) || b.y > LH * T) { b.dead = true; continue; }
    if (!p.dead && p.inv <= 0 && overlap(p, { x: b.x - b.r + 2, y: b.y - b.r + 2, w: b.r * 2 - 4, h: b.r * 2 - 4 })) {
      hurtPlayer(b.dmg); b.dead = true;
    }
  }
  g.ebullets = g.ebullets.filter(b => !b.dead);
}
function updatePickups() {
  const p = g.p;
  for (const it of g.pickups) {
    it.vy = Math.min(it.vy + GRAV * 0.6, 6); moveEntity(it);
    if (it.life > 0) { it.life--; if (it.life === 0) it.dead = true; }
    if (it.y > LH * T) it.dead = true;
    if (!p.dead && !it.dead && overlap(p, it)) {
      it.dead = true;
      p.hp = Math.min(p.maxHp, p.hp + (it.big ? 12 : 5));
      SFX.pickup(); spark(it.x + it.w / 2, it.y + it.h / 2, 10, '#ffe36a', 2, 18, 2);
    }
  }
  g.pickups = g.pickups.filter(i => !i.dead);
}
function updateParticles() {
  for (const q of g.parts) {
    q.life--;
    if (!q.ring) { q.x += q.vx; q.y += q.vy; q.vy += q.grav; q.vx *= 0.96; q.vy *= 0.96; }
  }
  g.parts = g.parts.filter(q => q.life > 0);
  for (const a of g.after) a.life--;
  g.after = g.after.filter(a => a.life > 0);
}

/* ---------------- 메인 업데이트 ---------------- */
function update() {
  g.t++;
  if (g.state === 'title') {
    if (pressed.start || pressed.attack || pressed.jump) { SFX.confirm(); g.state = 'select'; }
    return;
  }
  if (g.state === 'select') {
    if (pressed.left || pressed.right) { g.sel = 1 - g.sel; SFX.select(); }
    if (pressed.start || pressed.attack || pressed.jump) { SFX.confirm(); startGame(g.sel === 0 ? 'nova' : 'raiz'); }
    return;
  }
  if (g.state === 'gameover' || g.state === 'clear') {
    if ((pressed.start || pressed.attack) && g.t > 40) { SFX.confirm(); g.state = 'select'; }
    return;
  }
  // play
  if (pressed.pause) { g.paused = !g.paused; SFX.select(); }
  if (g.paused) return;
  g.time++;
  if (g.readyT > 0) g.readyT--;
  if (g.cutscene > 0) g.cutscene--;
  if (g.msg && --g.msg.t <= 0) g.msg = null;

  updatePlayer();
  updateEnemies();
  updateBullets();
  updatePickups();
  updateParticles();

  // 보스 아레나 진입
  const p = g.p;
  if (!g.arenaLocked && !p.dead && p.x > (ARENA_X + 2) * T) {
    g.arenaLocked = true;
    for (let y = 0; y <= 13; y++) tiles[y][ARENA_X] = 3;
    g.boss.state = 'intro'; g.boss.t = 0;
    g.cutscene = 115; SFX.alarm(); showMsg('WARNING', 110);
  }
  if (g.clearT > 0) {
    g.clearT++;
    if (g.clearT > 200) { g.state = 'clear'; g.t = 0; }
  }

  // 카메라
  let tx;
  if (g.arenaLocked) tx = ARENA_X * T;
  else tx = p.x + p.w / 2 - VW / 2 + p.face * 70;
  tx = clamp(tx, 0, LW * T - VW);
  g.cam.x += (tx - g.cam.x) * (g.arenaLocked ? 0.08 : 0.12);
  if (g.shake > 0) g.shake *= 0.86; if (g.shake < 0.3) g.shake = 0;
}

/* =========================================================
   렌더링
   ========================================================= */
let FLASH = false;
const fc = c => FLASH ? '#ffffff' : c;
function R(x, y, w, h, c) { ctx.fillStyle = fc(c); ctx.fillRect(x, y, w, h); }
function circ(x, y, r, c) { ctx.fillStyle = fc(c); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }

/* ---- 배경 ---- */
const BG = (() => {
  const rnd = mulberry(7);
  const stars = Array.from({ length: 120 }, () => ({ x: rnd() * 1600, y: rnd() * 300, s: rnd() < 0.15 ? 2 : 1, p: rnd() * 6 }));
  const far = [], near = [];
  let x = 0; while (x < 1600) { const w = 40 + rnd() * 70; far.push({ x, w, h: 90 + rnd() * 160 }); x += w + rnd() * 10; }
  x = 0; while (x < 1600) { const w = 50 + rnd() * 90; near.push({ x, w, h: 60 + rnd() * 120, win: rnd() }); x += w + 6 + rnd() * 30; }
  return { stars, far, near };
})();
function drawBackground(camx, t) {
  const grd = ctx.createLinearGradient(0, 0, 0, VH);
  grd.addColorStop(0, '#0a0b1e'); grd.addColorStop(0.55, '#1b1340'); grd.addColorStop(1, '#3a1d4f');
  ctx.fillStyle = grd; ctx.fillRect(0, 0, VW, VH);
  // 별
  for (const s of BG.stars) {
    const x = ((s.x - camx * 0.05) % 1600 + 1600) % 1600;
    if (x > VW) continue;
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 0.03 + s.p);
    ctx.fillStyle = '#cfe8ff'; ctx.fillRect(x, s.y, s.s, s.s);
  }
  ctx.globalAlpha = 1;
  // 달
  ctx.fillStyle = 'rgba(255,120,200,0.12)'; ctx.beginPath(); ctx.arc(760 - camx * 0.02, 120, 70, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff9bd2'; ctx.beginPath(); ctx.arc(760 - camx * 0.02, 120, 46, 0, Math.PI * 2); ctx.fill();
  // 먼 빌딩
  ctx.fillStyle = '#1a1838';
  for (const b of BG.far) {
    const x = ((b.x - camx * 0.2) % 1600 + 1600) % 1600 - 100;
    ctx.fillRect(x, VH - 90 - b.h, b.w, b.h + 90);
  }
  // 가까운 빌딩
  for (const b of BG.near) {
    const x = ((b.x - camx * 0.45) % 1600 + 1600) % 1600 - 150;
    if (x > VW || x + b.w < 0) continue;
    const y = VH - 70 - b.h;
    ctx.fillStyle = '#121029'; ctx.fillRect(x, y, b.w, b.h + 70);
    ctx.fillStyle = b.win > 0.5 ? 'rgba(61,225,255,0.35)' : 'rgba(255,120,200,0.3)';
    for (let wy = y + 10; wy < VH - 80; wy += 14)
      for (let wx = x + 6; wx < x + b.w - 8; wx += 12)
        if (((wx * 7 + wy * 13) | 0) % 5 === 0) ctx.fillRect(wx, wy, 5, 6);
  }
}

/* ---- 타일 ---- */
function drawTiles(camx) {
  const x0 = Math.max(0, Math.floor(camx / T)), x1 = Math.min(LW - 1, x0 + Math.ceil(VW / T) + 1);
  for (let ty = 0; ty < LH; ty++) for (let tx = x0; tx <= x1; tx++) {
    const v = tiles[ty][tx]; if (!v) continue;
    const x = Math.round(tx * T - camx), y = ty * T;
    if (v === 1) {
      ctx.fillStyle = '#1d2340'; ctx.fillRect(x, y, T, T);
      ctx.fillStyle = '#2a3258'; ctx.fillRect(x + 2, y + 2, T - 4, T - 4);
      ctx.fillStyle = '#20274a'; ctx.fillRect(x + 4, y + 15, T - 8, 2); ctx.fillRect(x + 15, y + 4, 2, T - 8);
      ctx.fillStyle = '#39457a'; ctx.fillRect(x + 4, y + 4, 3, 3); ctx.fillRect(x + T - 7, y + T - 7, 3, 3);
      if (!tileAt(tx, ty - 1) && ty > 0) {
        ctx.fillStyle = '#3de1ff'; ctx.fillRect(x, y, T, 3);
        ctx.fillStyle = 'rgba(61,225,255,0.25)'; ctx.fillRect(x, y + 3, T, 3);
      }
    } else if (v === 2) {
      ctx.fillStyle = '#1d2340'; ctx.fillRect(x, y + T - 6, T, 6);
      for (let i = 0; i < 2; i++) {
        const sx = x + i * 16;
        ctx.fillStyle = '#8b93ad'; ctx.beginPath(); ctx.moveTo(sx, y + T - 6); ctx.lineTo(sx + 8, y + 4); ctx.lineTo(sx + 16, y + T - 6); ctx.fill();
        ctx.fillStyle = '#c8cee0'; ctx.beginPath(); ctx.moveTo(sx + 8, y + 4); ctx.lineTo(sx + 16, y + T - 6); ctx.lineTo(sx + 11, y + T - 6); ctx.fill();
        ctx.fillStyle = '#ff4f6d'; ctx.fillRect(sx + 7, y + 4, 2, 4);
      }
    } else if (v === 3) {
      ctx.fillStyle = '#2a0f1f'; ctx.fillRect(x + 6, y, T - 12, T);
      ctx.fillStyle = (Math.floor(g.t / 6) + ty) % 2 ? '#ff4f6d' : '#b02a48';
      ctx.fillRect(x + 8, y + 6, T - 16, 4); ctx.fillRect(x + 8, y + 20, T - 16, 4);
    }
  }
  // 체크포인트 비콘
  for (const cp of CHECKPOINTS) {
    const x = cp * T - camx + 12, y = 14 * T;
    if (x < -40 || x > VW + 40) continue;
    const on = g.checkpointX >= cp * T;
    R(x, y - 40, 6, 40, '#4a557f');
    circ(x + 3, y - 44, 6, on ? '#3de1ff' : '#5a6488');
    if (on) { ctx.globalAlpha = 0.3 + 0.2 * Math.sin(g.t * 0.1); circ(x + 3, y - 44, 12, '#3de1ff'); ctx.globalAlpha = 1; }
  }
}

/* ---- 캐릭터: NOVA (오리지널 건너) ---- */
function legPair(o, C1, C2, D) {
  const pose = o.pose, t = o.t;
  const leg = (x, lift) => { R(x - 3, -13 - lift, 6, 8, C2); R(x - 4, -6 - lift, 9, 6, C1); R(x - 4, -1 - lift, 9, 1, D); };
  if (pose === 'run') { const s = Math.sin(t * 0.35); leg(-2 - s * 5, Math.max(0, -s) * 3); leg(2 + s * 5, Math.max(0, s) * 3); }
  else if (pose === 'jump') { leg(-4, 0); leg(4, 6); }
  else if (pose === 'fall') { leg(-5, 2); leg(4, 3); }
  else if (pose === 'dash') { leg(-10, 0); leg(7, 2); }
  else if (pose === 'slide') { leg(-1, 4); leg(4, 1); }
  else if (pose === 'hurt') { leg(-6, 1); leg(5, 3); }
  else { leg(-4, 0); leg(4, 0); }
}
function drawNova(o) {
  ctx.save();
  ctx.translate(Math.round(o.cx), Math.round(o.by));
  ctx.scale(o.face * (o.scale || 1), o.scale || 1);
  if (o.pose === 'hurt') ctx.rotate(-0.15);
  const C1 = '#22c1b0', C2 = '#0e7a7a', W = '#eef7fa', OR = '#ff8a2a', D = '#13202e', G = '#8f9bb0';
  const lean = o.pose === 'dash' ? 4 : 0;
  const bob = o.pose === 'idle' && Math.floor(o.t / 30) % 2 ? 1 : 0;
  // 뒷팔
  R(-10 + lean, -24 + bob, 4, 9, C2);
  legPair(o, C1, C2, D);
  ctx.translate(lean, bob);
  // 몸통
  R(-8, -25, 16, 12, C1);
  R(-6, -23, 12, 7, W);
  circ(0, -19.5, 2.6, OR);
  R(-8, -14, 16, 2, D);
  // 머리 (헬멧 + 바이저)
  R(-7, -37, 14, 12, C1);
  R(-6, -38, 11, 2, C1);
  R(-3, -41, 5, 4, OR);           // 지느러미
  R(-1, -33, 9, 5, D);            // 바이저
  R(2, -32, 5, 2, '#6ff9ff');     // 눈빛
  circ(-4, -30, 2.4, OR);         // 귀 센서
  // 팔 / 암캐논
  if (o.shoot || o.charge > 20) {
    R(2, -23, 12, 7, G); R(13, -24, 4, 9, C2); R(4, -22, 6, 5, C1);
    if (o.charge > 20) { ctx.globalAlpha = 0.6 + 0.4 * Math.sin(o.t); circ(18, -19.5, o.charge >= 75 ? 6 : 3.5, o.charge >= 75 ? '#ffe36a' : '#6ff9ff'); ctx.globalAlpha = 1; }
  } else if (o.pose === 'slide') {
    R(4, -25, 5, 10, C1);
  } else {
    R(3, -24, 5, 10, C1); R(3, -15, 5, 3, G);
  }
  ctx.restore();
}

/* ---- 캐릭터: RAIZ (오리지널 세이버) ---- */
function drawRaiz(o) {
  ctx.save();
  ctx.translate(Math.round(o.cx), Math.round(o.by));
  ctx.scale(o.face * (o.scale || 1), o.scale || 1);
  if (o.pose === 'hurt') ctx.rotate(-0.15);
  const C1 = '#7a4fc9', C2 = '#3a2468', W = '#ebe4f7', LM = '#7dff6a', D = '#170f2a', G = '#9a8fb5';
  const lean = o.pose === 'dash' ? 4 : 0;
  const bob = o.pose === 'idle' && Math.floor(o.t / 30) % 2 ? 1 : 0;
  // 스카프 (휘날림)
  const sp = o.pose === 'run' || o.pose === 'dash' ? 1.6 : o.pose === 'idle' ? 0.6 : 1.2;
  ctx.strokeStyle = fc('#2fd38a'); ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (let k = 0; k < 2; k++) {
    ctx.beginPath(); ctx.moveTo(-3 + lean, -28 + bob + k * 2);
    for (let i = 1; i <= 4; i++) ctx.lineTo(-3 + lean - i * 6 * sp, -28 + bob + k * 3 + Math.sin(o.t * 0.25 + i + k) * 2.5 * sp + i * (sp < 1 ? 3 : 0.8));
    ctx.stroke();
  }
  // 등 뒤 손잡이
  const slashing = o.attackT > 0;
  if (!slashing) { R(-10 + lean, -34 + bob, 3, 12, G); R(-11 + lean, -24 + bob, 5, 2, D); }
  // 뒷팔
  R(-10 + lean, -24 + bob, 4, 9, C2);
  legPair(o, C1, C2, D);
  ctx.translate(lean, bob);
  // 몸통
  R(-8, -25, 16, 12, C1);
  R(-5, -23, 10, 6, C2);
  R(-2, -22, 4, 4, LM);
  R(-8, -14, 16, 2, D);
  // 머리
  R(-7, -37, 14, 12, C2);
  R(-6, -37, 12, 3, C1);
  ctx.fillStyle = fc(C1); ctx.beginPath(); ctx.moveTo(-6, -36); ctx.lineTo(-16, -42); ctx.lineTo(-4, -33); ctx.fill(); // 뒤로 뻗은 뿔
  R(0, -33, 8, 6, W);             // 얼굴
  R(4, -32, 3, 2, LM);            // 눈
  R(-1, -34, 9, 2, C1);           // 이마 밴드
  // 앞팔
  if (!slashing) {
    R(3, -24, 5, 10, C1); R(3, -15, 5, 3, G);
    if (o.charge > 20) { ctx.globalAlpha = 0.5 + 0.5 * Math.sin(o.t * 0.8); circ(6, -14, o.charge >= 70 ? 5 : 3, LM); ctx.globalAlpha = 1; }
  }
  ctx.restore();
  // 베기 궤적 (반전 없이 별도 그리기)
  if (slashing && o.slash) drawSlash(o);
}
function drawSlash(o) {
  const S = o.slash;
  const prog = 1 - o.attackT / S.dur;
  const e = Math.min(1, prog * 1.6);
  const px = o.cx, py = o.by - 18;
  const d = o.atkDir;
  const a0 = S.a0, cur = a0 + (S.a1 - a0) * e;
  const toWorld = a => d > 0 ? a : Math.PI - a;
  const A0 = toWorld(a0), AC = toWorld(cur);
  const ccw = (S.a1 < a0) !== (d < 0);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.shadowColor = '#7dff6a'; ctx.shadowBlur = 14;
  ctx.globalAlpha = Math.max(0, 1 - Math.max(0, prog - 0.6) * 2.5);
  ctx.strokeStyle = 'rgba(125,255,106,0.45)'; ctx.lineWidth = S === SLASH.giga ? 18 : 10;
  ctx.beginPath(); ctx.arc(px, py, S.r - 4, A0, AC, ccw); ctx.stroke();
  ctx.strokeStyle = '#dcffd4'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(px, py, S.r + 1, A0, AC, ccw); ctx.stroke();
  // 칼날
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#7dff6a'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(px + Math.cos(AC) * 8, py + Math.sin(AC) * 8); ctx.lineTo(px + Math.cos(AC) * (S.r + 2), py + Math.sin(AC) * (S.r + 2)); ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.restore();
}

function drawCharacter(key, o) { if (key === 'nova') drawNova(o); else drawRaiz(o); }

function playerDrawObj(p, camx) {
  return {
    cx: p.x + p.w / 2 - camx, by: p.y + p.h + 1,
    face: p.sliding ? -p.wallDir : p.face, pose: p.pose, t: p.anim,
    shoot: p.shootT > 0, charge: p.charge, attackT: p.attackT, slash: p.slash, atkDir: p.atkDir,
  };
}
function drawPlayer(camx) {
  const p = g.p;
  if (p.dead) return;
  // 잔상
  for (const a of g.after) {
    ctx.globalAlpha = a.life / 14 * 0.45;
    drawCharacter(g.char, { cx: a.x + p.w / 2 - camx, by: a.y + p.h + 1, face: a.face, pose: a.pose, t: a.anim, charge: 0 });
  }
  ctx.globalAlpha = 1;
  if (g.readyT > 30) return;
  if (p.inv > 0 && p.hurtT <= 0 && Math.floor(p.inv / 3) % 2) return;
  const o = playerDrawObj(p, camx);
  // 차지 오라
  if (p.charge > 25) {
    const full = p.charge >= (g.char === 'nova' ? 75 : 70);
    const col = full ? (Math.floor(g.t / 3) % 2 ? '#ffe36a' : '#ff8a2a') : (g.char === 'nova' ? '#6ff9ff' : '#7dff6a');
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = col; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(o.cx, o.by - 18, 18 + Math.sin(g.t * 0.5) * 3, 24 + Math.cos(g.t * 0.5) * 3, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
    if (g.t % 3 === 0) spark(p.x + p.w / 2 + rand(-18, 18), p.y + p.h / 2 + rand(-20, 20), 1, col, 0.5, 10, 2);
  }
  FLASH = p.hurtT > 0 && Math.floor(p.hurtT / 2) % 2 === 0;
  drawCharacter(g.char, o);
  FLASH = false;
}

/* ---- 적 그리기 ---- */
function drawEnemies(camx) {
  for (const e of g.enemies) {
    if (!e.alive) continue;
    const x = Math.round(e.x - camx), y = Math.round(e.y);
    if (x < -80 || x > VW + 80) continue;
    FLASH = e.flash > 0 && e.flash % 2 === 0;
    if (e.type === 'walker') {
      const w = Math.sin(e.t * 0.3) * 2;
      R(x + 3, y + 18, 7, 6, '#2b2f45'); R(x + 16, y + 18, 7, 6, '#2b2f45');
      circ(x + 6.5, y + 21 + w * 0.3, 3, '#5a6080'); circ(x + 19.5, y + 21 - w * 0.3, 3, '#5a6080');
      R(x, y + 6, 26, 14, '#5b6c9a'); R(x + 2, y + 8, 22, 4, '#7f92c4');
      R(e.dir > 0 ? x + 12 : x + 3, y + 13, 11, 3, '#ff3b5c');
      ctx.fillStyle = fc('#c8cee0');
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x + 3 + i * 8, y + 6); ctx.lineTo(x + 7 + i * 8, y); ctx.lineTo(x + 11 + i * 8, y + 6); ctx.fill(); }
    } else if (e.type === 'flyer') {
      const cx = x + 13, cy = y + 10;
      ctx.strokeStyle = fc('#c8cee0'); ctx.lineWidth = 2;
      const rw = Math.abs(Math.sin(e.t * 0.6)) * 14 + 2;
      ctx.beginPath(); ctx.moveTo(cx - rw, cy - 12); ctx.lineTo(cx + rw, cy - 12); ctx.stroke();
      R(cx - 1, cy - 12, 2, 5, '#8b93ad');
      ctx.fillStyle = fc('#6a3fa8'); ctx.beginPath(); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx + 13, cy); ctx.lineTo(cx, cy + 10); ctx.lineTo(cx - 13, cy); ctx.fill();
      ctx.fillStyle = fc('#9b6be0'); ctx.beginPath(); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx + 13, cy); ctx.lineTo(cx, cy); ctx.fill();
      circ(cx, cy, 3.5 + Math.sin(e.t * 0.2), '#ff6ac1');
    } else if (e.type === 'turret') {
      R(x, y + 14, 28, 10, '#2b2f45'); R(x + 2, y + 16, 24, 3, '#4a5070');
      const bx = x + 14, by = y + 8;
      ctx.strokeStyle = fc('#8b93ad'); ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(e.aim) * 17, by + Math.sin(e.aim) * 17); ctx.stroke();
      ctx.fillStyle = fc('#a0465e'); ctx.beginPath(); ctx.arc(bx, by + 6, 11, Math.PI, 0); ctx.fill();
      circ(bx, by + 2, 3, (e.t % 110) > 90 ? '#ffffff' : '#ff4f6d');
    } else if (e.type === 'boss') {
      drawBoss(e, x, y);
    }
    FLASH = false;
  }
}
function drawBoss(b, x, y) {
  if (b.state === 'wait' && !g.arenaLocked) { /* 대기 중에도 보이게 */ }
  ctx.save();
  ctx.translate(x + b.w / 2, y + b.h);
  ctx.scale(b.face, 1);
  const shake = b.state === 'dash' && b.t < 36 ? rand(-1, 1) : 0;
  ctx.translate(shake, 0);
  const A = '#3b4058', B = '#5d6585', O = '#ff8a2a', D = '#171a28';
  // 다리
  R(-18, -16, 12, 16, A); R(6, -16, 12, 16, A);
  R(-20, -4, 16, 4, D); R(4, -4, 16, 4, D);
  // 몸통
  R(-22, -46, 44, 32, B);
  R(-18, -42, 36, 10, A);
  R(-6, -30, 12, 10, D); circ(0, -25, 4, b.state === 'dash' && b.t < 36 && b.t % 6 < 3 ? '#ffffff' : O);
  // 어깨
  R(-30, -50, 14, 16, O); R(16, -50, 14, 16, O);
  R(-28, -48, 10, 3, '#ffb36a'); R(18, -48, 10, 3, '#ffb36a');
  // 머리
  R(-10, -60, 20, 14, A);
  R(-2, -56, 14, 5, D);
  R(2 + (b.t % 40 < 20 ? 0 : 2), -55, 7, 3, '#ff3b5c');
  // 팔 캐논
  R(18, -34, 18, 9, A); R(34, -36, 5, 13, D);
  if (b.state === 'shoot' && b.t % 22 > 4 && b.t % 22 < 12) circ(40, -30, 6, '#ffd27a');
  ctx.restore();
}

/* ---- 탄 / 아이템 / 파티클 ---- */
function drawBullets(camx) {
  for (const b of g.bullets) {
    const x = b.x - camx, y = b.y;
    if (b.kind === 'buster') {
      if (b.lvl === 0) { circ(x, y, 5, '#ffe9a6'); circ(x, y, 3, '#ffffff'); }
      else if (b.lvl === 1) { ctx.globalAlpha = 0.5; circ(x, y, 11, '#6ff9ff'); ctx.globalAlpha = 1; circ(x, y, 7, '#bffcff'); circ(x, y, 4, '#fff'); }
      else {
        ctx.globalAlpha = 0.35; circ(x, y, 22, '#22c1b0'); ctx.globalAlpha = 0.7;
        ctx.fillStyle = '#7ff5ea'; ctx.beginPath(); ctx.ellipse(x - Math.sign(b.vx) * 6, y, 20, 13, 0, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1; circ(x, y, 9, '#ffffff');
      }
    } else if (b.kind === 'wave') {
      ctx.save(); ctx.translate(x, y); ctx.scale(b.dir, 1);
      ctx.shadowColor = '#7dff6a'; ctx.shadowBlur = 16;
      ctx.strokeStyle = '#7dff6a'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(-10, 0, 22, -1.1, 1.1); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
    }
  }
  for (const b of g.ebullets) {
    const x = b.x - camx;
    if (b.wave) {
      ctx.fillStyle = b.color; ctx.beginPath(); ctx.moveTo(x - 10, b.y + 10); ctx.lineTo(x, b.y - 14 + Math.sin(g.t) * 3); ctx.lineTo(x + 10, b.y + 10); ctx.fill();
      ctx.fillStyle = '#ffe36a'; ctx.beginPath(); ctx.moveTo(x - 5, b.y + 10); ctx.lineTo(x, b.y - 4); ctx.lineTo(x + 5, b.y + 10); ctx.fill();
    } else {
      ctx.globalAlpha = 0.4; circ(x, b.y, b.r + 3, b.color); ctx.globalAlpha = 1;
      circ(x, b.y, b.r, b.color); circ(x, b.y, b.r * 0.45, '#ffffff');
    }
  }
}
function drawPickups(camx) {
  for (const it of g.pickups) {
    if (it.life > 0 && it.life < 120 && Math.floor(it.life / 4) % 2) continue;
    const x = Math.round(it.x - camx), y = Math.round(it.y);
    R(x, y + 2, it.w, it.h - 2, '#b8891e');
    R(x + 2, y, it.w - 4, it.h - 2, '#ffe36a');
    R(x + it.w / 2 - 1, y + 3, 2, it.h - 8, '#ff4f6d'); R(x + it.w / 2 - 4, y + it.h / 2 - 2, 8, 2, '#ff4f6d');
  }
}
function drawParticles(camx) {
  for (const q of g.parts) {
    const a = q.life / q.max;
    ctx.globalAlpha = Math.min(1, a * 1.5);
    if (q.ring) {
      ctx.strokeStyle = q.color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(q.x - camx, q.y, q.r * (1 - a) + 2, 0, Math.PI * 2); ctx.stroke();
    } else if (q.orb) {
      circ(q.x - camx, q.y, q.size * (0.6 + 0.4 * Math.sin(q.life * 0.4)), q.color);
    } else {
      ctx.fillStyle = q.color; ctx.fillRect(q.x - camx - q.size / 2, q.y - q.size / 2, q.size, q.size);
    }
  }
  ctx.globalAlpha = 1;
}

/* ---- HUD ---- */
function drawBar(x, y, val, max, color, label) {
  const segH = 4, h = max * segH + 8;
  R(x - 2, y - 2, 22, h + 4, '#05060c');
  R(x, y, 18, h, '#1d2340');
  for (let i = 0; i < max; i++) {
    const sy = y + h - 6 - i * segH;
    R(x + 4, sy, 10, 2, i < val ? color : '#2c3350');
  }
  R(x - 2, y + h + 4, 22, 18, '#05060c');
  ctx.fillStyle = color; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
  ctx.fillText(label, x + 9, y + h + 17);
}
function drawHUD() {
  const p = g.p;
  drawBar(20, 20, Math.max(0, p.hp), p.maxHp, '#ffe36a', CHARS[g.char].name[0]);
  ctx.textAlign = 'left'; ctx.font = 'bold 14px monospace';
  ctx.fillStyle = '#c9d3ee'; ctx.fillText(`${CHARS[g.char].name}  x${Math.max(0, g.lives)}`, 50, 34);
  const sec = Math.floor(g.time / 60);
  ctx.fillStyle = '#7f8bb0'; ctx.fillText(`TIME ${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`, 50, 54);
  if (g.arenaLocked && g.boss) {
    const shown = Math.round(g.boss.maxHp * g.bossBar * (g.boss.state === 'intro' ? 1 : 0) + (g.boss.state !== 'intro' ? g.boss.hp : 0));
    drawBar(VW - 40, 20, shown, g.boss.maxHp, '#ff5a3c', 'B');
  }
}

function centerText(text, y, size, color, glow) {
  ctx.textAlign = 'center';
  ctx.font = `900 ${size}px "Malgun Gothic", system-ui, sans-serif`;
  if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 18; }
  ctx.fillStyle = color; ctx.fillText(text, VW / 2, y);
  ctx.shadowBlur = 0;
}

/* ---- 화면별 렌더 ---- */
function renderPlay() {
  const sx = g.shake ? rand(-g.shake, g.shake) : 0, sy = g.shake ? rand(-g.shake, g.shake) : 0;
  const camx = g.cam.x;
  drawBackground(camx, g.t);
  ctx.save(); ctx.translate(sx, sy);
  drawTiles(camx);
  drawPickups(camx);
  drawEnemies(camx);
  drawPlayer(camx);
  drawBullets(camx);
  drawParticles(camx);
  ctx.restore();
  drawHUD();

  if (g.readyT > 0 && Math.floor(g.readyT / 8) % 2 === 0) centerText('READY', VH / 2, 48, '#3de1ff', '#3de1ff');
  if (g.msg) {
    const warn = g.msg.text === 'WARNING';
    if (!warn || Math.floor(g.msg.t / 10) % 2 === 0) {
      if (warn) { ctx.fillStyle = 'rgba(255,40,80,0.18)'; ctx.fillRect(0, VH / 2 - 50, VW, 80); }
      centerText(g.msg.text, VH / 2, warn ? 56 : 36, warn ? '#ff4f6d' : '#ffe36a', warn ? '#ff4f6d' : '#ffb347');
    }
  }
  if (g.paused) {
    ctx.fillStyle = 'rgba(5,6,12,0.65)'; ctx.fillRect(0, 0, VW, VH);
    centerText('PAUSE', VH / 2, 48, '#ffffff', '#3de1ff');
    centerText('P / Esc 로 계속', VH / 2 + 40, 16, '#7f8bb0');
  }
}

function renderTitle() {
  drawBackground(g.t * 1.5, g.t);
  ctx.fillStyle = 'rgba(5,6,12,0.35)'; ctx.fillRect(0, 0, VW, VH);
  centerText('NEON VANGUARD', 190, 72, '#ffffff', '#3de1ff');
  centerText('네 온   뱅 가 드', 232, 22, '#ff9bd2');
  drawNova({ cx: VW / 2 - 70, by: 360, face: 1, pose: 'idle', t: g.t, scale: 3, charge: 0 });
  drawRaiz({ cx: VW / 2 + 70, by: 360, face: -1, pose: 'idle', t: g.t, scale: 3, charge: 0 });
  if (Math.floor(g.t / 30) % 2 === 0) centerText('PRESS ENTER', 440, 26, '#ffe36a');
  centerText('이동 ←/→  ·  점프 X/Space  ·  공격 C (홀드: 차지)  ·  대시 Z/Shift', 500, 15, '#7f8bb0');
}

function renderSelect() {
  drawBackground(g.t * 0.8, g.t);
  ctx.fillStyle = 'rgba(5,6,12,0.55)'; ctx.fillRect(0, 0, VW, VH);
  centerText('캐릭터 선택', 70, 34, '#ffffff', '#3de1ff');
  const keysArr = ['nova', 'raiz'];
  keysArr.forEach((k, i) => {
    const C = CHARS[k];
    const x = i === 0 ? 150 : 510, y = 110, w = 300, h = 350;
    const sel = g.sel === i;
    ctx.fillStyle = sel ? 'rgba(30,40,80,0.9)' : 'rgba(15,18,35,0.8)';
    ctx.fillRect(x, y, w, h);
    ctx.lineWidth = sel ? 3 : 1;
    ctx.strokeStyle = sel ? C.color : '#2c3350';
    if (sel) { ctx.shadowColor = C.color; ctx.shadowBlur = 20; }
    ctx.strokeRect(x, y, w, h); ctx.shadowBlur = 0;
    // 미리보기
    const pose = sel ? (Math.floor(g.t / 90) % 2 ? 'run' : 'idle') : 'idle';
    const prev = { cx: x + w / 2, by: y + 170, face: 1, pose, t: g.t, scale: 3.2, charge: sel ? 40 : 0, shoot: sel && k === 'nova' && g.t % 60 < 15 };
    if (k === 'raiz' && sel && g.t % 80 < 15) { prev.attackT = SLASH[1].dur - (g.t % 80); prev.slash = SLASH[1]; prev.atkDir = 1; }
    FLASH = false;
    if (!sel) ctx.globalAlpha = 0.55;
    drawCharacter(k, prev);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.font = '900 30px monospace'; ctx.fillStyle = sel ? '#ffffff' : '#7f8bb0';
    ctx.fillText(C.name, x + w / 2, y + 215);
    ctx.font = 'bold 15px "Malgun Gothic", sans-serif'; ctx.fillStyle = C.color;
    ctx.fillText(C.role, x + w / 2, y + 240);
    ctx.font = '14px "Malgun Gothic", sans-serif'; ctx.fillStyle = '#c9d3ee';
    C.desc.forEach((d, j) => ctx.fillText('· ' + d, x + w / 2, y + 275 + j * 22));
  });
  if (Math.floor(g.t / 25) % 2 === 0) centerText('◀ ▶ 선택   ·   ENTER 결정', 500, 18, '#ffe36a');
}

function renderEnd(win) {
  drawBackground(g.t, g.t);
  ctx.fillStyle = 'rgba(5,6,12,0.6)'; ctx.fillRect(0, 0, VW, VH);
  if (win) {
    centerText('MISSION COMPLETE', 200, 56, '#ffe36a', '#ffb347');
    const sec = Math.floor(g.time / 60);
    centerText(`${CHARS[g.char].name} 클리어  ·  TIME ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`, 260, 20, '#c9d3ee');
    drawCharacter(g.char, { cx: VW / 2, by: 400, face: 1, pose: 'idle', t: g.t, scale: 3, charge: 0 });
  } else {
    centerText('GAME OVER', 230, 64, '#ff4f6d', '#ff4f6d');
  }
  if (g.t > 40 && Math.floor(g.t / 30) % 2 === 0) centerText('ENTER 로 캐릭터 선택', 470, 20, '#7f8bb0');
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, VW, VH);
  if (g.state === 'title') renderTitle();
  else if (g.state === 'select') renderSelect();
  else if (g.state === 'play') renderPlay();
  else if (g.state === 'gameover') renderEnd(false);
  else if (g.state === 'clear') renderEnd(true);
}

/* ---------------- 루프 ---------------- */
let last = performance.now(), acc = 0;
const STEP = 1000 / 60;
function frame(now) {
  acc += Math.min(100, now - last); last = now;
  while (acc >= STEP) { update(); clearInput(); acc -= STEP; }
  render();
  requestAnimationFrame(frame);
}
buildLevel();
requestAnimationFrame(frame);
