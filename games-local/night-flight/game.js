'use strict';

const canvas = document.querySelector('#canvas');
const stage = document.querySelector('#stage');
const ctx = canvas.getContext('2d');
const scoreText = document.querySelector('#score');
const bestText = document.querySelector('#best');
const overlay = document.querySelector('#overlay');
const overline = document.querySelector('#overline');
const title = document.querySelector('#game-title');
const message = document.querySelector('#message');
const launch = document.querySelector('#launch');
const pause = document.querySelector('#pause');
const sound = document.querySelector('#sound');
const announcement = document.querySelector('#announcement');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const HEIGHT = 640;
const FLOOR = 615;
const STEP = 1 / 120;
const GATE_WIDTH = 48;
const PLAYER_RADIUS = 10;
const BEST_KEY = 'andreos-night-flight-best';

let width = 480;
let playerX = 119;
let y = 305;
let fall = 0;
let mode = 'ready';
let score = 0;
let best = readBest();
let distance = 0;
let gates = [];
let particles = [];
let lastTime = 0;
let accumulator = 0;
let restartAt = 0;
let audio;
let muted = true;
let isNewBest = false;

function readBest() {
  try {
    const saved = Number(localStorage.getItem(BEST_KEY));
    return Number.isSafeInteger(saved) && saved >= 0 ? saved : 0;
  } catch { return 0; }
}

function syncScore() {
  scoreText.textContent = score;
  bestText.textContent = best;
}

function tone(frequency, end, seconds, type = 'sine', volume = .10) {
  if (muted || !audio || audio.state !== 'running') return;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  const now = audio.currentTime;
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, now);
  oscillator.frequency.exponentialRampToValueAtTime(end, now + seconds);
  gain.gain.setValueAtTime(.001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + .012);
  gain.gain.exponentialRampToValueAtTime(.001, now + seconds);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(now);
  oscillator.stop(now + seconds);
}

function setMode(next) {
  mode = next;
  stage.dataset.state = next;
  overlay.hidden = next === 'playing';
  pause.disabled = next === 'ready' || next === 'finished';
  const pauseLabel = next === 'paused' ? 'Продолжить полёт' : 'Пауза';
  pause.setAttribute('aria-label', pauseLabel);
  pause.title = pauseLabel;
  pause.textContent = next === 'paused' ? '▷' : 'Ⅱ';

  if (next === 'paused') {
    overline.textContent = 'Ночной рейс';
    title.textContent = 'Пауза';
    message.textContent = 'Продолжи полёт, когда будешь готов.';
    launch.textContent = 'Продолжить';
  } else if (next === 'finished') {
    overline.textContent = isNewBest ? 'Новый рекорд' : 'Ночной рейс';
    title.textContent = 'Рейс окончен';
    message.textContent = `Счёт ${score} · Рекорд ${best}`;
    launch.textContent = 'Ещё раз';
    announcement.textContent = `${title.textContent}. ${message.textContent}`;
  }
  if (next === 'playing') stage.focus({ preventScroll: true });
  else if (next !== 'ready') launch.focus({ preventScroll: true });
}

function makeGate(x, center) {
  const gap = Math.max(145, 189 - score * 2);
  return { x, center, gap, passed: false };
}

function start() {
  score = 0;
  distance = 0;
  y = 310;
  fall = 0;
  isNewBest = false;
  gates = [makeGate(Math.max(playerX + 255, width - 22), 312)];
  particles = [];
  accumulator = 0;
  announcement.textContent = '';
  syncScore();
  setMode('playing');
  flap();
}

function flap() {
  fall = -315;
  if (!reducedMotion.matches) {
    particles.push({ x: playerX - 17, y: y + 6, life: .4 });
    if (particles.length > 15) particles.shift();
  }
  tone(260, 530, .13, 'sine', .075);
}

function act() {
  if (mode === 'playing') flap();
  else if (mode === 'paused') setMode('playing');
  else if (performance.now() >= restartAt) start();
}

function finish() {
  restartAt = performance.now() + 320;
  tone(172, 76, .32, 'triangle', .14);
  setMode('finished');
}

function step() {
  const speed = 170 + Math.min(score, 32) * 2.1;
  distance += speed * STEP;
  fall += 930 * STEP;
  y += fall * STEP;

  for (const particle of particles) {
    particle.x -= speed * STEP;
    particle.life -= STEP;
  }
  particles = particles.filter(particle => particle.life > 0);

  if (y < PLAYER_RADIUS || y + PLAYER_RADIUS >= FLOOR) {
    y = Math.max(PLAYER_RADIUS, Math.min(y, FLOOR - PLAYER_RADIUS));
    finish();
    return;
  }

  for (const gate of gates) {
    gate.x -= speed * STEP;
    const insideX = playerX + PLAYER_RADIUS > gate.x && playerX - PLAYER_RADIUS < gate.x + GATE_WIDTH;
    const touchesWall = y - PLAYER_RADIUS < gate.center - gate.gap / 2 || y + PLAYER_RADIUS > gate.center + gate.gap / 2;
    if (insideX && touchesWall) { finish(); return; }
    if (!gate.passed && gate.x + GATE_WIDTH < playerX - PLAYER_RADIUS) {
      gate.passed = true;
      score++;
      if (score > best) {
        best = score;
        isNewBest = true;
        try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* Storage may be disabled. */ }
      }
      syncScore();
      tone(630, 1040, .18, 'triangle', .11);
    }
  }
  const last = gates.at(-1);
  const spacing = 250 + Math.min(score, 32) * 1.1;
  if (last.x < width + 18 - spacing) {
    const center = Math.max(160, Math.min(465, last.center + (Math.random() - .5) * 180));
    gates.push(makeGate(last.x + spacing, center));
  }
  if (gates[0].x + GATE_WIDTH < -20) gates.shift();
}

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const random = seededRandom(1973);
const stars = Array.from({ length: 160 }, () => ({ x: random() * 1200, y: random() * 490, size: .5 + random() * 1.6, glow: .15 + random() * .75 }));
const buildings = Array.from({ length: 3 }, (_, layer) => {
  let x = 0;
  return Array.from({ length: 35 }, () => {
    const w = 21 + random() * (38 + layer * 6);
    const h = 23 + random() * (70 + layer * 34);
    const cells = Array.from({ length: Math.floor((w - 6) / 8) * Math.floor((h - 12) / 11) }, () => random());
    const block = { x, w, h, cells, antenna: random() > .84 };
    x += w + 4 + random() * 13;
    return block;
  });
});

function cityLayer(index, shift) {
  const blocks = buildings[index];
  const end = blocks.at(-1);
  const span = end.x + end.w + 13;
  const base = HEIGHT - [35, 10, 0][index];
  for (const b of blocks) {
    let x = ((b.x - shift) % span + span) % span;
    if (x > span - b.w - 4) x -= span;
    if (x > width || x + b.w < 0) continue;
    const roof = base - b.h;
    ctx.fillStyle = ['#334664', '#202f4c', '#111c31'][index];
    ctx.fillRect(x, roof, b.w, b.h);
    ctx.fillStyle = ['#50617c', '#394b68', '#314362'][index];
    ctx.fillRect(x, roof, b.w, 1);
    if (b.antenna) {
      ctx.fillRect(x + b.w * .72, roof - 14, 1.5, 14);
      ctx.fillStyle = '#d1946b';
      ctx.fillRect(x + b.w * .72 - 1, roof - 15, 3, 2);
    }
    const columns = Math.floor((b.w - 6) / 8);
    for (const [i, light] of b.cells.entries()) {
      if (light < .64) continue;
      ctx.fillStyle = light > .91 ? (index === 2 ? '#ba925e' : '#b1a589') : ['#6b7f9b', '#576e91', '#405f85'][index];
      ctx.fillRect(x + 4 + (i % columns) * 8, roof + 7 + Math.floor(i / columns) * 11, 2.6, 3.3);
    }
  }
}

function sky(shift) {
  const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  gradient.addColorStop(0, '#101a31');
  gradient.addColorStop(.60, '#253757');
  gradient.addColorStop(.87, '#725d68');
  gradient.addColorStop(1, '#273046');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, HEIGHT);

  for (const star of stars) {
    const x = ((star.x - shift * .06) % 1200 + 1200) % 1200;
    if (x > width) continue;
    ctx.fillStyle = `rgba(211,224,245,${star.glow})`;
    ctx.fillRect(x, star.y, star.size, star.size);
  }
  const moonX = width * .78;
  const halo = ctx.createRadialGradient(moonX, 105, 0, moonX, 105, 69);
  halo.addColorStop(0, '#ffda9f67');
  halo.addColorStop(1, '#ffda9f00');
  ctx.fillStyle = halo;
  ctx.fillRect(moonX - 70, 35, 140, 140);
  ctx.fillStyle = '#eacda0';
  ctx.beginPath();
  ctx.arc(moonX, 105, 23, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d8b88f66';
  ctx.beginPath();
  ctx.ellipse(moonX + 7, 99, 6, 3, .4, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 3; i++) cityLayer(i, shift * [.18, .33, .55][i]);
  ctx.fillStyle = '#0c182a';
  ctx.fillRect(0, FLOOR, width, HEIGHT - FLOOR);
  ctx.fillStyle = '#47516b';
  ctx.fillRect(0, FLOOR, width, 1);
  ctx.fillStyle = '#f4be696e';
  for (let x = -(((shift * .7) % 66) + 66) % 66; x < width; x += 66) ctx.fillRect(x, FLOOR + 10, 17, 1.5);
}

function gateSegment(x, edge, upper) {
  const top = upper ? 0 : edge;
  const bottom = upper ? edge : FLOOR;
  const fill = ctx.createLinearGradient(x, 0, x + GATE_WIDTH, 0);
  fill.addColorStop(0, '#132b40');
  fill.addColorStop(.52, '#254459');
  fill.addColorStop(1, '#162c42');
  ctx.fillStyle = fill;
  ctx.fillRect(x, top, GATE_WIDTH, bottom - top);
  ctx.fillStyle = '#567e9a';
  ctx.fillRect(x, top, 1, bottom - top);
  ctx.fillStyle = '#0b2236';
  ctx.fillRect(x + GATE_WIDTH - 2, top, 2, bottom - top);
  for (let stripe = top + 25; stripe < bottom - 16; stripe += 34) {
    ctx.fillStyle = '#47728a';
    ctx.fillRect(x + 9, stripe, 30, 2);
    ctx.fillStyle = '#79b1bf';
    ctx.fillRect(x + 10, stripe + 5, 3, 2);
  }
  ctx.fillStyle = '#8acbd5';
  ctx.fillRect(x, edge - (upper ? 4 : 0), GATE_WIDTH, 4);
  ctx.fillStyle = '#ffe0a6';
  ctx.fillRect(x + 5, edge - (upper ? 8 : -6), 8, 3);
}

function plane(x, py, rotation) {
  ctx.save();
  ctx.translate(x, py);
  ctx.rotate(rotation);
  ctx.shadowColor = '#ffcb70a0';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#fff1c3';
  ctx.beginPath();
  ctx.moveTo(-21, -10);
  ctx.lineTo(23, 0);
  ctx.lineTo(-14, 12);
  ctx.lineTo(-7, 3);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#e6ad69';
  ctx.beginPath();
  ctx.moveTo(-7, 3);
  ctx.lineTo(23, 0);
  ctx.lineTo(-14, 12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#dbc18e';
  ctx.beginPath();
  ctx.moveTo(-7, 3);
  ctx.lineTo(11, 0);
  ctx.stroke();
  ctx.restore();
}

function draw(time) {
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / HEIGHT, 0, 0);
  sky(distance);

  if (mode === 'ready') {
    const bob = reducedMotion.matches ? 0 : Math.sin(time / 800) * 6;
    const px = width * .18;
    const py = 123 + bob;
    ctx.setLineDash([7, 10]);
    ctx.strokeStyle = '#f2cc857f';
    ctx.beginPath();
    ctx.moveTo(0, py + 36);
    ctx.quadraticCurveTo(px * .56, py + 33, px - 15, py + 6);
    ctx.stroke();
    ctx.setLineDash([]);
    plane(px, py, -.27);
    return;
  }

  for (const gate of gates) {
    gateSegment(gate.x, gate.center - gate.gap / 2, true);
    gateSegment(gate.x, gate.center + gate.gap / 2, false);
  }
  for (const particle of particles) {
    ctx.fillStyle = `rgba(255,209,136,${particle.life * 1.6})`;
    ctx.fillRect(particle.x, particle.y, 7, 1.5);
  }
  plane(playerX, y, Math.max(-.41, Math.min(.62, fall / 720)));
}

function frame(time) {
  const elapsed = Math.min((time - (lastTime || time)) / 1000, .045);
  lastTime = time;
  if (mode === 'playing') {
    accumulator += elapsed;
    while (accumulator >= STEP && mode === 'playing') {
      step();
      accumulator -= STEP;
    }
  }
  draw(time);
  requestAnimationFrame(frame);
}

function resize() {
  const { clientWidth, clientHeight } = stage;
  if (!clientHeight) return;
  width = clientWidth / clientHeight * HEIGHT;
  const nextPlayerX = Math.min(140, width * .26);
  for (const gate of gates) gate.x += nextPlayerX - playerX;
  playerX = nextPlayerX;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(clientWidth * ratio);
  canvas.height = Math.round(clientHeight * ratio);
}

stage.tabIndex = -1;
stage.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0 || event.target.closest('button')) return;
  if (mode !== 'paused') act();
});
launch.addEventListener('click', act);
pause.addEventListener('click', () => {
  if (mode === 'playing') setMode('paused');
  else if (mode === 'paused') setMode('playing');
});
document.addEventListener('keydown', event => {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.code === 'Escape' && (mode === 'playing' || mode === 'paused')) {
    event.preventDefault();
    setMode(mode === 'playing' ? 'paused' : 'playing');
  } else if (['Space', 'ArrowUp'].includes(event.code) && !(event.code === 'Space' && event.target.closest('button'))) {
    event.preventDefault();
    act();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'playing') setMode('paused');
});
sound.addEventListener('click', async () => {
  if (muted) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      audio ||= new Audio();
      await audio.resume();
    } catch { return; }
  }
  muted = !muted;
  sound.setAttribute('aria-pressed', String(!muted));
  sound.setAttribute('aria-label', muted ? 'Звук выключен' : 'Звук включён');
  sound.title = muted ? 'Включить звук' : 'Выключить звук';
  if (!muted) tone(440, 660, .14);
});

new ResizeObserver(resize).observe(stage);
syncScore();
setMode('ready');
resize();
requestAnimationFrame(frame);
