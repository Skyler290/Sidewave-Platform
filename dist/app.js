const canvas = document.querySelector('#race');
const ctx = canvas.getContext('2d');
const garage = document.querySelector('#garage');
const result = document.querySelector('#result');
const runHud = document.querySelector('#run-hud');
const touchControls = document.querySelector('#touch-controls');
const pauseScreen = document.querySelector('#pause-screen');
const gameStatus = document.querySelector('#game-status');
const cars = {
  gt: { name: 'STREET GT', speed: 1, handling: 1 },
  rally: { name: 'RALLY', speed: .92, handling: 1.25 },
  sport: { name: 'SPORT', speed: 1.13, handling: .88 }
};

const state = {
  mode: 'garage',
  car: localStorage.getItem('neonrun-car') || 'gt',
  color: localStorage.getItem('neonrun-color') || '#ff4f68',
  distance: 0,
  coins: 0,
  score: 0,
  best: Number(localStorage.getItem('neonrun-best')) || 0,
  assist: localStorage.getItem('neonrun-assist') === 'true',
  playerX: 0,
  steering: 0,
  obstacles: [],
  spawnIn: 0,
  elapsed: 0,
  lastMilestone: 0,
  lastFrame: 0,
  roadOffset: 0,
  keys: new Set()
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const random = (min, max) => Math.random() * (max - min) + min;
const announce = message => { gameStatus.textContent = message; };

function resize() {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(canvas.clientWidth * ratio);
  canvas.height = Math.round(canvas.clientHeight * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function roadMetrics(y) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const horizon = height * .26;
  const depth = clamp((y - horizon) / (height - horizon), 0, 1);
  const halfRoad = width * (.09 + depth * .35);
  const bend = Math.sin(state.distance * .001 + depth * 1.3) * width * .045 * depth;
  return { center: width / 2 + bend, halfRoad, depth, horizon };
}

function roundedRect(x, y, width, height, radius) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
}

function drawRoad() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const { horizon } = roadMetrics(height);
  const ground = ctx.createLinearGradient(0, horizon, 0, height);
  ground.addColorStop(0, '#425c42');
  ground.addColorStop(1, '#182b24');
  ctx.fillStyle = ground;
  ctx.fillRect(0, horizon, width, height - horizon);

  const sky = ctx.createLinearGradient(0, 0, 0, horizon + 40);
  sky.addColorStop(0, '#162d45');
  sky.addColorStop(.58, '#ad6370');
  sky.addColorStop(1, '#f2a462');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizon + 40);

  const sunX = width * .73;
  const sunY = horizon * .72;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, width * .15);
  sunGlow.addColorStop(0, '#ffd88c88');
  sunGlow.addColorStop(1, '#ffd88c00');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(sunX - width * .16, sunY - width * .16, width * .32, width * .32);
  ctx.fillStyle = '#ffdaa0';
  ctx.beginPath();
  ctx.arc(sunX, sunY, Math.max(12, width * .027), 0, Math.PI * 2);
  ctx.fill();

  const farCenter = roadMetrics(horizon).center;
  ctx.fillStyle = '#29364a';
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  ctx.lineTo(width * .12, horizon * .62);
  ctx.lineTo(width * .29, horizon);
  ctx.lineTo(width * .47, horizon * .55);
  ctx.lineTo(width * .7, horizon);
  ctx.lineTo(width * .86, horizon * .66);
  ctx.lineTo(width, horizon);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#38453e';
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  ctx.lineTo(width * .19, horizon * .72);
  ctx.lineTo(width * .38, horizon);
  ctx.lineTo(width * .59, horizon * .72);
  ctx.lineTo(width * .82, horizon);
  ctx.lineTo(width, horizon * .7);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();

  const roadTop = roadMetrics(horizon);
  const roadBottom = roadMetrics(height);
  ctx.fillStyle = '#333b45';
  ctx.beginPath();
  ctx.moveTo(roadTop.center - roadTop.halfRoad, horizon);
  ctx.lineTo(roadTop.center + roadTop.halfRoad, horizon);
  ctx.lineTo(roadBottom.center + roadBottom.halfRoad, height);
  ctx.lineTo(roadBottom.center - roadBottom.halfRoad, height);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f6d79c';
  ctx.lineWidth = Math.max(2, width * .004);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(roadTop.center + roadTop.halfRoad * side, horizon);
    ctx.lineTo(roadBottom.center + roadBottom.halfRoad * side, height);
    ctx.stroke();
  }

  const stripeStep = 82;
  const offset = state.roadOffset % stripeStep;
  for (let y = horizon + offset; y < height; y += stripeStep) {
    const m = roadMetrics(y);
    const dashH = 8 + m.depth * 28;
    for (const lane of [-1 / 3, 1 / 3]) {
      ctx.fillStyle = '#f4f1d9cc';
      ctx.fillRect(m.center + lane * m.halfRoad, y, 2 + m.depth * 3, dashH);
    }
    const markerWidth = 2 + m.depth * 9;
    ctx.fillStyle = '#dfd6a5';
    ctx.fillRect(m.center - m.halfRoad - markerWidth * 2.4, y, markerWidth, dashH * .45);
    ctx.fillRect(m.center + m.halfRoad + markerWidth * 1.4, y, markerWidth, dashH * .45);
  }

  drawTrees(horizon, height);
}

function drawTrees(horizon, height) {
  const width = canvas.clientWidth;
  for (let index = 0; index < 14; index++) {
    const phase = ((index * 117 + state.roadOffset * .55) % (height - horizon));
    const y = horizon + phase;
    const metrics = roadMetrics(y);
    const scale = .12 + metrics.depth * .72;
    for (const side of [-1, 1]) {
      const x = metrics.center + side * (metrics.halfRoad + width * (.04 + scale * .09));
      ctx.fillStyle = '#182d28';
      ctx.beginPath();
      ctx.moveTo(x, y - 28 * scale);
      ctx.lineTo(x - 15 * scale, y + 3 * scale);
      ctx.lineTo(x + 15 * scale, y + 3 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#263d32';
      ctx.beginPath();
      ctx.moveTo(x, y - 17 * scale);
      ctx.lineTo(x - 20 * scale, y + 15 * scale);
      ctx.lineTo(x + 20 * scale, y + 15 * scale);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawPlayer() {
  const height = canvas.clientHeight;
  const y = height * (state.mode === 'garage' ? .44 : .82);
  const metrics = roadMetrics(y);
  const x = metrics.center + state.playerX * metrics.halfRoad * .66;
  const scale = clamp(canvas.clientWidth / 390, .75, 1.22) * (state.mode === 'garage' ? 1.12 : 1);
  drawCar(x, y, scale, state.color, state.car, true);
}

function drawCar(x, y, scale, color, model, player = false) {
  const w = 43 * scale;
  const h = 70 * scale;
  ctx.save();
  ctx.translate(x, y);
  if (!player) ctx.rotate(Math.PI);
  ctx.shadowColor = player ? color + '88' : '#0008';
  ctx.shadowBlur = player ? 20 * scale : 8 * scale;
  ctx.fillStyle = '#14191f';
  roundedRect(-w * .56, -h * .33, w * 1.12, h * .7, 7 * scale);
  ctx.fill();
  ctx.fillStyle = color;
  roundedRect(-w * .48, -h * .5, w * .96, h, model === 'sport' ? 13 * scale : 9 * scale);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#b5e3e5';
  ctx.beginPath();
  ctx.moveTo(-w * .31, -h * .25);
  ctx.lineTo(-w * .23, -h * .4);
  ctx.quadraticCurveTo(0, -h * .46, w * .23, -h * .4);
  ctx.lineTo(w * .31, -h * .25);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#253943';
  roundedRect(-w * .31, -h * .08, w * .62, h * .22, 3 * scale);
  ctx.fill();
  ctx.fillStyle = '#ffe8a0';
  roundedRect(-w * .38, -h * .46, w * .22, h * .07, 2 * scale);
  ctx.fill();
  roundedRect(w * .16, -h * .46, w * .22, h * .07, 2 * scale);
  ctx.fill();
  ctx.fillStyle = '#fa4352';
  roundedRect(-w * .38, h * .35, w * .22, h * .08, 2 * scale);
  ctx.fill();
  roundedRect(w * .16, h * .35, w * .22, h * .08, 2 * scale);
  ctx.fill();
  if (model === 'sport') {
    ctx.fillStyle = '#1c2028';
    ctx.fillRect(-w * .57, h * .29, w * 1.14, 3 * scale);
    ctx.fillRect(-w * .43, -h * .51, w * .86, 3 * scale);
  }
  if (model === 'rally') {
    ctx.fillStyle = '#f8d45b';
    ctx.fillRect(-w * .08, -h * .48, w * .16, h * .94);
    ctx.fillStyle = '#23262a';
    ctx.fillRect(-w * .59, h * .28, w * 1.18, 3 * scale);
  }
  ctx.restore();
}

function drawObstacle(item) {
  const metrics = roadMetrics(item.y);
  const x = metrics.center + item.lane * metrics.halfRoad * .66;
  const scale = .35 + metrics.depth * .82;
  if (item.type === 'coin') {
    const radius = 8 * scale;
    ctx.fillStyle = '#ffcf57';
    ctx.shadowColor = '#ffc846';
    ctx.shadowBlur = 13 * scale;
    ctx.beginPath();
    ctx.ellipse(x, item.y, radius, radius * 1.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#fff1ab';
    ctx.lineWidth = 2 * scale;
    ctx.stroke();
    return;
  }
  if (item.type === 'cone') {
    ctx.fillStyle = '#ff8b45';
    ctx.beginPath();
    ctx.moveTo(x, item.y - 20 * scale);
    ctx.lineTo(x - 12 * scale, item.y + 10 * scale);
    ctx.lineTo(x + 12 * scale, item.y + 10 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff0d4';
    ctx.fillRect(x - 7 * scale, item.y, 14 * scale, 4 * scale);
    return;
  }
  drawCar(x, item.y, scale, item.color, 'traffic');
}

function draw() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  ctx.clearRect(0, 0, width, height);
  drawRoad();
  for (const obstacle of state.obstacles) drawObstacle(obstacle);
  if (state.mode !== 'crashed') drawPlayer();
  if (state.mode === 'garage') {
    const shade = ctx.createLinearGradient(0, 0, 0, height);
    shade.addColorStop(0, '#101812aa');
    shade.addColorStop(.36, '#10181222');
    shade.addColorStop(1, '#10181299');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, width, height);
  }
}

function updateHud() {
  document.querySelector('#distance').textContent = Math.floor(state.distance);
  document.querySelector('#score').textContent = state.score.toLocaleString();
  document.querySelector('#coins').textContent = state.coins;
  document.querySelector('#best').textContent = state.best.toLocaleString();
}

function setCar(car) {
  if (!Object.hasOwn(cars, car)) return;
  state.car = car;
  localStorage.setItem('neonrun-car', car);
  document.querySelector('#car-name').textContent = cars[car].name;
  document.querySelectorAll('.car-choice').forEach(button => {
    const selected = button.dataset.car === car;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  draw();
}

function setColor(color) {
  state.color = color;
  localStorage.setItem('neonrun-color', color);
  document.documentElement.style.setProperty('--car-color', color);
  document.querySelectorAll('.paint').forEach(button => {
    const selected = button.dataset.color === color;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  draw();
}

function start() {
  state.mode = 'racing';
  state.distance = 0;
  state.coins = 0;
  state.score = 0;
  state.playerX = 0;
  state.obstacles = [];
  state.spawnIn = 600;
  state.elapsed = 0;
  state.lastMilestone = 0;
  state.lastFrame = performance.now();
  garage.hidden = true;
  result.hidden = true;
  pauseScreen.hidden = true;
  runHud.hidden = false;
  touchControls.hidden = false;
  document.querySelector('#pause').hidden = false;
  document.querySelector('#pause').setAttribute('aria-label', 'Pause racing');
  updateHud();
  announce(state.assist
    ? 'Accessible race started. Use left and right arrow keys, A and D, or the on-screen steering buttons. Lane callouts will announce upcoming traffic.'
    : 'Race started. Use left and right arrow keys, A and D, or the on-screen steering buttons to dodge traffic and cones. Collect coins.');
  document.querySelector('[data-steer="-1"]').focus();
  requestAnimationFrame(loop);
}

function endRun() {
  state.mode = 'crashed';
  const newBest = state.score > state.best;
  state.best = Math.max(state.best, state.score);
  localStorage.setItem('neonrun-best', String(state.best));
  updateHud();
  document.querySelector('#final-distance').textContent = Math.floor(state.distance);
  document.querySelector('#final-score').textContent = state.score.toLocaleString();
  document.querySelector('#final-coins').textContent = state.coins;
  document.querySelector('#result-kicker').textContent = newBest ? 'NEW PERSONAL BEST' : 'RUN OVER';
  document.querySelector('#result-title').textContent = state.distance > 800 ? 'Legendary drive!' : 'One more run?';
  document.querySelector('#pause').hidden = true;
  touchControls.hidden = true;
  result.hidden = false;
  announce(`Race over. You drove ${Math.floor(state.distance)} meters, scored ${state.score}, and collected ${state.coins} coins.`);
  document.querySelector('#again').focus();
}

function spawnObstacle() {
  const roll = Math.random();
  const type = roll < .2 ? 'coin' : roll < .4 ? 'cone' : 'car';
  const lane = Math.floor(Math.random() * 3) - 1;
  state.obstacles.push({
    type,
    lane,
    y: roadMetrics(canvas.clientHeight * .26).horizon + 6,
    color: ['#f3a83b', '#56a5d6', '#9c79d0', '#e7e5df'][Math.floor(Math.random() * 4)]
  });
  if (state.assist) {
    const laneName = ['left', 'center', 'right'][lane + 1];
    announce(type === 'coin'
      ? `Coin ahead in the ${laneName} lane. Steer into it to collect.`
      : `Obstacle ahead in the ${laneName} lane. Steer to another lane.`);
  }
}

function loop(now) {
  if (state.mode !== 'racing') return;
  const delta = Math.min((now - state.lastFrame) / 1000, .04);
  state.lastFrame = now;
  state.elapsed += delta;
  const setup = cars[state.car];
  const speed = (335 * setup.speed + Math.min(state.distance * .24, 190)) * (state.assist ? .68 : 1);
  const steerKeys = Number(state.keys.has('ArrowRight') || state.keys.has('d') || state.keys.has('D'))
    - Number(state.keys.has('ArrowLeft') || state.keys.has('a') || state.keys.has('A'));
  state.steering = steerKeys;
  state.playerX = clamp(state.playerX + steerKeys * delta * 1.55 * setup.handling, -0.91, 0.91);
  state.distance += speed * delta * .045;
  state.score = Math.floor(state.distance) + state.coins * 50;
  state.roadOffset += speed * delta;
  state.spawnIn -= delta * 1000;
  if (state.spawnIn <= 0) {
    spawnObstacle();
    state.spawnIn = state.assist
      ? random(2050, 2450)
      : Math.max(610, 1160 - state.distance * .45) + random(-160, 190);
  }
  const playerY = canvas.clientHeight * .82;
  const playerLanePosition = state.playerX;
  for (const item of state.obstacles) item.y += speed * delta;
  for (const item of state.obstacles) {
    if (item.hit || Math.abs(item.y - playerY) > 24) continue;
    if (Math.abs(item.lane - playerLanePosition) < (item.type === 'coin' ? .24 : .22)) {
      item.hit = true;
      if (item.type === 'coin') {
        state.coins += 1;
        announce(`Coin collected. ${state.coins} ${state.coins === 1 ? 'coin' : 'coins'} so far.`);
      }
      else {
        draw();
        endRun();
        return;
      }
    }
  }
  state.obstacles = state.obstacles.filter(item => item.y < canvas.clientHeight + 40 && !item.hit);
  const milestone = Math.floor(state.distance / 100);
  if (milestone > state.lastMilestone) {
    state.lastMilestone = milestone;
    announce(`${milestone * 100} meters. Score ${state.score}. ${state.coins} coins collected.`);
  }
  draw();
  updateHud();
  requestAnimationFrame(loop);
}

function pause() {
  if (state.mode === 'racing') {
    state.mode = 'paused';
    pauseScreen.hidden = false;
    touchControls.hidden = true;
    document.querySelector('#pause').textContent = '▶';
    document.querySelector('#pause').setAttribute('aria-label', 'Resume racing');
    announce(`Race paused at ${Math.floor(state.distance)} meters.`);
    document.querySelector('#resume').focus();
  } else if (state.mode === 'paused') {
    state.mode = 'racing';
    pauseScreen.hidden = true;
    touchControls.hidden = false;
    document.querySelector('#pause').textContent = 'Ⅱ';
    document.querySelector('#pause').setAttribute('aria-label', 'Pause racing');
    announce('Race resumed.');
    document.querySelector('#pause').focus();
    state.lastFrame = performance.now();
    requestAnimationFrame(loop);
  }
}

document.querySelectorAll('.car-choice').forEach(button => {
  button.addEventListener('click', () => setCar(button.dataset.car));
});
document.querySelectorAll('.paint').forEach(button => {
  button.addEventListener('click', () => setColor(button.dataset.color));
});
document.querySelector('#start').addEventListener('click', start);
document.querySelector('#again').addEventListener('click', start);
document.querySelector('#pause').addEventListener('click', pause);
document.querySelector('#resume').addEventListener('click', pause);
document.querySelector('#assist-mode').addEventListener('change', event => {
  state.assist = event.target.checked;
  localStorage.setItem('neonrun-assist', String(state.assist));
  announce(state.assist
    ? 'Accessible race mode is on. Traffic moves more slowly, and upcoming lanes are announced during the race.'
    : 'Accessible race mode is off.');
});
document.querySelector('#garage-button').addEventListener('click', () => {
  state.mode = 'garage';
  result.hidden = true;
  garage.hidden = false;
  runHud.hidden = true;
  document.querySelector('#start').focus();
  announce('Garage. Choose a car and paint, then start racing.');
  draw();
});
window.addEventListener('resize', () => { resize(); draw(); });
window.addEventListener('keydown', event => {
  if (['ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
  state.keys.add(event.key);
  if (event.key === 'Escape' && ['racing', 'paused'].includes(state.mode)) pause();
  if (event.key === ' ' && state.mode === 'garage') start();
  if (event.key === ' ' && state.mode === 'crashed') start();
});
window.addEventListener('keyup', event => state.keys.delete(event.key));
window.addEventListener('blur', () => state.keys.clear());
document.querySelectorAll('[data-steer]').forEach(button => {
  const steering = Number(button.dataset.steer);
  const press = event => {
    event.preventDefault();
    state.keys.add(steering < 0 ? 'ArrowLeft' : 'ArrowRight');
  };
  const release = () => state.keys.delete(steering < 0 ? 'ArrowLeft' : 'ArrowRight');
  button.addEventListener('pointerdown', press);
  button.addEventListener('pointerup', release);
  button.addEventListener('pointerleave', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('click', () => {
    const currentLane = Math.round(state.playerX / .66);
    state.playerX = clamp(currentLane + steering, -1, 1) * .66;
  });
});

document.querySelector('#assist-mode').checked = state.assist;
setCar(state.car);
setColor(state.color);
document.querySelector('#best').textContent = state.best.toLocaleString();
resize();
draw();
