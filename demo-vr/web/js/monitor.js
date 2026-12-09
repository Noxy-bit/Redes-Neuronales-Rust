// Monitor / TV · Demo Red Neuronal en Rust (Proyecto #35)
// Cinematic full-bleed 3D stage + floating glass HUD. Every pixel of state
// comes from real Rust snapshots over WebSocket; the browser never synthesizes
// predictions. 100% offline: Three.js is vendored locally.

import * as THREE from 'three';
import {
  EXPERIMENTS,
  LABELS,
  MISSION_TOTAL,
  NetworkClient,
  SOURCE_META,
  clamp,
  missionInfo,
  nearestPrototype,
} from './protocol.js';
import { GridController } from './grid-controller.js';
import { NetworkScene } from './network-scene.js';
import { DemoAudio } from './audio.js';
import { Minigame, GAME_ROUNDS } from './minigame.js';
import { PALETTE, CSS_COLORS } from './theme.js';

const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------------------
// DOM references
// ---------------------------------------------------------------------------

const stageEl = $('stage');
const canvas = $('scene');
const hudPanel = $('hud-panel');
const drawSlot = document.querySelector('.draw-slot');
const drawCard = $('draw-card');
const xrayCard = $('xray-card');
const xrayTitle = $('xray-title');
const xrayGridEl = $('xray-grid');
const xrayEq = $('xray-eq');
const xrayTop = $('xray-top');
const xrayState = $('xray-state');
const xrayToggle = $('xray-toggle');
const xrayClose = $('xray-close');

const gridEl = $('grid');
const vowelRow = $('vowel-row');
const noiseBtn = $('noise-btn');
const clearBtn = $('clear-btn');
const noiseBadge = $('noise-badge');

const probList = $('prob-list');
const winnerPill = $('winner-pill');
const accuracyChip = $('accuracy-chip');
const alphaChip = $('alpha-chip');
const trainChip = $('train-chip');

const inferUs = $('infer-us');
const sourceChip = $('source-chip');
const connChip = $('conn-chip');
const connText = $('conn-text');

const narrator = $('narrator');
const eventText = $('event-text');
const faultChip = $('fault-chip');
const missionDots = $('mission-dots');
const missionText = $('mission-text');

const labToggle = $('lab-toggle');
const labDrawer = $('lab-drawer');
const labClose = $('lab-close');
const labScrim = $('lab-scrim');
const expList = $('exp-list');
const mseChart = $('mse-chart');
const mseCurrent = $('mse-current');
const epochCurrent = $('epoch-current');
const accCurrent = $('acc-current');
const healBtn = $('heal-btn');
const lesionNote = $('lesion-note');
const phaseGrid = $('phase-grid');
const demoBtn = $('demo-btn');
const resetBtn = $('reset-btn');
const infoTopology = $('info-topology');
const infoAlpha = $('info-alpha');
const infoWeights = $('info-weights');
const infoSeq = $('info-seq');
const toastEl = $('toast');

const soundToggle = $('sound-toggle');
const gameToggle = $('game-toggle');
const gameCard = $('game-card');
const gameStars = $('game-stars');
const gameRoundTitle = $('game-round-title');
const gameInstruction = $('game-instruction');
const gameMetric = $('game-metric');
const gameEndActions = $('game-end-actions');
const gameCloseBtn = $('game-close');
const gameReplayBtn = $('game-replay');
const gameFreeBtn = $('game-free');

// ---------------------------------------------------------------------------
// Renderer + scene
// ---------------------------------------------------------------------------

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setClearColor(PALETTE.bg, 1);

const scene3d = new THREE.Scene();
scene3d.fog = new THREE.Fog(PALETTE.bg, 28, 56);

const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 140);

const network = new NetworkScene({
  mode: 'monitor',
  scene: scene3d,
  camera,
  renderer,
  onAction: handleSceneAction,
  onHoverChange: handleHoverChange,
});

const audio = new DemoAudio();
document.addEventListener('pointerdown', () => audio.ensure(), { once: true, capture: true });

// Camera framing: keep the network centered in the stage area that the right
// panel does not cover, no matter the viewport (1920×1080 or 1366×768).
const FRAME = { fov: 45, dist: 14.0, baseY: 1.05, lookY: 0.32, x: 0 };
// World bounds of the monitor network (input cubes to output bars), used to
// frame it inside the stage area the floating panel leaves free.
const CONTENT = { halfWidth: 7.35, centerX: -0.28, margin: 26 };

function frameCamera() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  if (!width || !height) return;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();

  const panelRect = hudPanel.getBoundingClientRect();
  const occluded = Math.max(0, width - panelRect.left + 8);
  const usable = Math.max(320, width - occluded);
  const tan = Math.tan(THREE.MathUtils.degToRad(FRAME.fov / 2));

  // Grow the distance only when the usable stage would clip the network.
  const usableHalf = Math.max(160, usable / 2 - CONTENT.margin);
  const needed =
    (CONTENT.halfWidth * width) / (usableHalf * 2 * tan * camera.aspect);
  const dist = Math.max(FRAME.dist, needed);

  const visibleWidth = 2 * tan * dist * camera.aspect;
  const shift = CONTENT.centerX + ((width - usable) / 2 / width) * visibleWidth;

  FRAME.x = shift;
  camera.position.set(shift, FRAME.baseY, dist);
  camera.lookAt(shift, FRAME.lookY, 0);
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  if (!width || !height) return;
  renderer.setSize(width, height, false);
  frameCamera();
}

resize();
window.addEventListener('resize', resize);
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => frameCamera()).observe(hudPanel);
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

const state = {
  latest: null,
  inspected: null,
  sentInspect: null,
  hoverIndex: null,
  hoverPending: false,
  lastSource: null,
  lastStep: 0,
  lastTickAt: 0,
  lastChartKey: '',
};

let labOpen = false;

// ---------------------------------------------------------------------------
// Network client + grid
// ---------------------------------------------------------------------------

const client = new NetworkClient({
  source: 'monitor',
  onSnapshot: onSnapshot,
  onStatus: setConnection,
  onError: (message) => showToast(message),
});

const grid = new GridController({
  client,
  onChange: (pixels) => {
    paintCells(pixels);
    updateVowelHighlight();
  },
});

// ---------------------------------------------------------------------------
// 🎮 Minijuego: Desafío al Cerebro Rust (espejo sincronizado con Quest 3)
// ---------------------------------------------------------------------------

function renderGame(gameState) {
  const active = !!(gameState && gameState.active);
  gameCard.hidden = !active;
  gameToggle.classList.toggle('playing', active);
  if (!active) return;
  const total = gameState.total || 3;
  gameStars.textContent = '★'.repeat(gameState.stars) + '☆'.repeat(total - gameState.stars);
  gameRoundTitle.textContent = gameState.title;
  gameInstruction.textContent = gameState.instruction;
  gameMetric.textContent = gameState.metric || '';
  gameEndActions.hidden = !gameState.finished;
}

const game = new Minigame({
  send: (command) => client.send(command),
  audio,
  onUpdate: renderGame,
  onRoundDone: (index) => {
    audio.ensure();
    audio.roundWin();
    network.celebrate('#FFD24A');
    const round = GAME_ROUNDS[index];
    showToast(`★ ${round?.title ?? 'Ronda'} superada`);
  },
  onFinish: () => {
    audio.ensure();
    audio.missionDone();
    network.celebrate(CSS_COLORS.cyan);
  },
});

gameToggle.addEventListener('click', () => {
  audio.ensure();
  audio.buttonPress();
  game.toggle();
  showToast(game.active ? '🎮 Desafío al Cerebro Rust · Ronda 1: engaña a la IA' : '🖐 Modo Libre');
});
gameCloseBtn.addEventListener('click', () => game.exit());
gameReplayBtn.addEventListener('click', () => {
  audio.ensure();
  audio.buttonPress();
  game.restart();
});
gameFreeBtn.addEventListener('click', () => {
  audio.ensure();
  audio.click();
  game.exit();
  showToast('🖐 Modo Libre · explora la red a tu ritmo');
});

soundToggle.addEventListener('click', () => {
  audio.ensure();
  const muted = audio.toggleMute();
  soundToggle.textContent = muted ? '🔇 Silencio' : '🔊 Sonido';
  soundToggle.setAttribute('aria-pressed', muted ? 'false' : 'true');
});

// ---------------------------------------------------------------------------
// Build dynamic UI
// ---------------------------------------------------------------------------

const gridCells = [];
for (let i = 0; i < 25; i += 1) {
  const cell = document.createElement('button');
  cell.type = 'button';
  cell.className = 'grid-cell';
  cell.dataset.index = String(i);
  cell.setAttribute('aria-label', `Píxel fila ${Math.floor(i / 5) + 1}, columna ${(i % 5) + 1}`);
  cell.addEventListener('click', () => {
    audio.ensure();
    grid.toggle(i);
    grid.commit();
    if (grid.pixels[i]) audio.pixelOn();
    else audio.pixelOff();
  });
  gridCells.push(cell);
  gridEl.appendChild(cell);
}

const xrayCells = [];
for (let i = 0; i < 25; i += 1) {
  const cell = document.createElement('span');
  cell.className = 'xray-cell';
  xrayCells.push(cell);
  xrayGridEl.appendChild(cell);
}

const probRows = LABELS.map((label) => {
  const row = document.createElement('div');
  row.className = 'prob-row';
  const letter = document.createElement('span');
  letter.className = 'prob-letter';
  letter.textContent = label;
  const track = document.createElement('span');
  track.className = 'bar-track';
  const fill = document.createElement('span');
  fill.className = 'bar-fill';
  track.appendChild(fill);
  const pct = document.createElement('span');
  pct.className = 'prob-pct';
  pct.textContent = '—';
  row.append(letter, track, pct);
  probList.appendChild(row);
  return { row, fill, pct };
});

for (let i = 0; i < MISSION_TOTAL; i += 1) {
  const dot = document.createElement('span');
  dot.className = 'mission-dot';
  dot.textContent = String(i + 1);
  missionDots.appendChild(dot);
}
setMissionStep(1);

EXPERIMENTS.forEach((def) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'exp-btn';
  btn.dataset.preset = def.preset;
  const copy = document.createElement('span');
  const label = document.createElement('span');
  label.className = 'exp-label';
  label.textContent = def.label;
  const desc = document.createElement('span');
  desc.className = 'exp-desc';
  desc.textContent = def.desc;
  copy.append(label, desc);
  const alpha = document.createElement('span');
  alpha.className = 'exp-alpha';
  alpha.textContent = def.caption;
  btn.append(copy, alpha);
  btn.addEventListener('click', () => {
    audio.ensure();
    client.send({ type: 'learning_experiment', preset: def.preset });
    audio.experiment();
    audio.trainSweep();
    showToast(`${def.label} · ${def.desc}`);
  });
  expList.appendChild(btn);
});

// ---------------------------------------------------------------------------
// Snapshot application
// ---------------------------------------------------------------------------

function onSnapshot(snapshot) {
  const previous = state.latest;
  state.latest = snapshot;

  grid.sync(snapshot);
  network.update(snapshot);
  if (grid.dirty) network.setInputPreview(grid.pixels);

  syncInspectedFromSnapshot(snapshot);
  renderTopbar(snapshot);
  renderPrediction(snapshot);
  renderNarrator(snapshot, previous);
  setMissionStep(snapshot.mission_step);
  renderDrawer(snapshot);
  drawChart(snapshot);
  applyFeedback(snapshot, previous);

  paintCells(grid.pixels);
  updateVowelHighlight();
  updateNoiseBadge(snapshot);
  game.mirrorBanner(snapshot.last_event_banner);
  game.handleSnapshot(snapshot);
}

function renderTopbar(snapshot) {
  inferUs.textContent = snapshot.infer_us != null ? String(snapshot.infer_us) : '—';

  const source = snapshot.source || state.lastSource || 'monitor';
  const meta = SOURCE_META[source] || SOURCE_META.monitor;
  if (source !== state.lastSource) {
    sourceChip.className = `hud-chip source-chip ${meta.className}`;
    sourceChip.textContent = meta.label;
    sourceChip.classList.remove('flash');
    void sourceChip.offsetWidth;
    sourceChip.classList.add('flash');
    state.lastSource = source;
  }

  alphaChip.textContent = `α ${(Number(snapshot.alpha) || 0).toFixed(2)}`;
  trainChip.hidden = !snapshot.is_training;
}

function renderPrediction(snapshot) {
  const activations = snapshot.activations?.[2] || [];
  const prediction = snapshot.prediction || {};
  let best = 0;
  let bestValue = -Infinity;

  probRows.forEach((row, index) => {
    const p = clamp(Number(activations[index] ?? 0), 0, 1);
    if (p > bestValue) {
      bestValue = p;
      best = index;
    }
    row.fill.style.width = `${(p * 100).toFixed(1)}%`;
    row.pct.textContent = `${Math.round(p * 100)}%`;
  });

  const winner =
    Number.isInteger(prediction.class_index) && prediction.class_index != null
      ? prediction.class_index
      : best;
  probRows.forEach((row, index) => row.row.classList.toggle('winner', index === winner));

  const confidence = Number.isFinite(prediction.confidence)
    ? prediction.confidence
    : Math.max(0, bestValue);
  winnerPill.textContent = `${LABELS[winner]} ${(confidence * 100).toFixed(1)}%`;
  winnerPill.classList.remove('empty');

  const accuracy = Number(snapshot.accuracy);
  accuracyChip.textContent = `Exactitud ${Number.isFinite(accuracy) ? Math.round(accuracy * 100) : 0}%`;
}

function renderNarrator(snapshot, previous) {
  const text =
    snapshot.last_event_banner ||
    snapshot.mission_hint ||
    'La red 25 → 10 → 5 infiere en Rust puro, sin frameworks de IA.';
  if (eventText.textContent !== text) {
    eventText.textContent = text;
    if (previous) {
      narrator.classList.remove('flash');
      void narrator.offsetWidth;
      narrator.classList.add('flash');
    }
  }

  const lesioned = Array.isArray(snapshot.lesioned_hidden) ? snapshot.lesioned_hidden.length : 0;
  const fullNote = snapshot.fault_tolerance_note || '';
  const severe = fullNote.includes('Daño crítico');
  // The chip stays scannable from the back of the room; the server note is
  // kept as its tooltip and the detailed event line lives in the narrator.
  const note =
    lesioned > 0
      ? severe
        ? `⚠️ Daño crítico · ${lesioned}/10`
        : `🛡️ Tolerante · ${lesioned}/10`
      : '🧠 Red intacta';
  faultChip.hidden = !note;
  faultChip.textContent = note;
  faultChip.title = fullNote || note;
  faultChip.classList.toggle('hot', lesioned > 0);
}

function setMissionStep(rawStep) {
  const step = clamp(Number(rawStep) || 1, 1, MISSION_TOTAL);
  if (step === state.lastStep) return;
  state.lastStep = step;
  const dots = missionDots.children;
  for (let i = 0; i < dots.length; i += 1) {
    dots[i].classList.toggle('done', i < step - 1);
    dots[i].classList.toggle('active', i === step - 1);
  }
  const info = missionInfo(step, 'monitor');
  missionText.textContent = `${step}/${MISSION_TOTAL} · ${info.instruction}`;
}

function renderDrawer(snapshot) {
  expList.querySelectorAll('.exp-btn').forEach((btn) => {
    const def = EXPERIMENTS.find((item) => item.preset === btn.dataset.preset);
    const active =
      def && snapshot.alpha != null && Math.abs(Number(snapshot.alpha) - def.alpha) < 0.011;
    btn.classList.toggle('active', !!active);
  });

  phaseGrid.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.phase === snapshot.step_phase);
  });

  const lesioned = Array.isArray(snapshot.lesioned_hidden) ? snapshot.lesioned_hidden : [];
  lesionNote.textContent =
    lesioned.length > 0
      ? `${lesioned.length}/10 neuronas apagadas · tolerancia a fallos en vivo`
      : '0/10 neuronas apagadas · red intacta';
  lesionNote.style.color = lesioned.length > 0 ? '#fca5a5' : '';

  demoBtn.classList.toggle('running', !!snapshot.is_auto_demo);
  demoBtn.textContent = snapshot.is_auto_demo ? '● Demo Automática en curso' : '▶ Demo Automática';

  const topology = Array.isArray(snapshot.topology) ? snapshot.topology.join(' → ') : '25 → 10 → 5';
  infoTopology.textContent = topology;
  infoAlpha.textContent = (Number(snapshot.alpha) || 0).toFixed(2);
  infoWeights.textContent = String(snapshot.weights_version ?? '—');
  infoSeq.textContent = String(snapshot.seq ?? '—');

  const mse = Number(snapshot.mse);
  mseCurrent.textContent = Number.isFinite(mse) ? formatMse(mse) : '—';
  epochCurrent.textContent = snapshot.epoch != null ? String(snapshot.epoch) : '—';
  const accuracy = Number(snapshot.accuracy);
  accCurrent.textContent = Number.isFinite(accuracy) ? `${(accuracy * 100).toFixed(1)}%` : '—';
}

function formatMse(value) {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0.000000';
  if (value < 0.001) return value.toExponential(2);
  return value.toFixed(5);
}

function applyFeedback(snapshot, previous) {
  if (!previous) return;
  if (!audio.available) return;

  if (snapshot.is_training) {
    const now = performance.now();
    if (now - state.lastTickAt > 180) {
      state.lastTickAt = now;
      const mse = Number(snapshot.mse);
      if (Number.isFinite(mse)) audio.trainTick(clamp(1 - mse, 0, 1));
    }
  }

  if (previous.is_training && !snapshot.is_training) {
    const accuracy = Number(snapshot.accuracy);
    const mse = Number(snapshot.mse);
    if (accuracy >= 0.99 && mse < 0.01) {
      audio.success();
      network.celebrate(CSS_COLORS.cyan);
      showToast('✅ Entrenamiento completado: la red domina las 5 vocales.');
    }
  }

  const before = Array.isArray(previous.lesioned_hidden) ? previous.lesioned_hidden.length : 0;
  const after = Array.isArray(snapshot.lesioned_hidden) ? snapshot.lesioned_hidden.length : 0;
  if (after > before) audio.lesion();
  if (after < before) audio.heal();
}

// ---------------------------------------------------------------------------
// X-ray card
// ---------------------------------------------------------------------------

function applyInspected(index, { send = false } = {}) {
  const next = Number.isInteger(index) && index >= 0 && index < 10 ? index : null;
  state.inspected = next;
  network.setInspected(next);
  drawSlot.classList.toggle('xray-open', next != null);
  xrayCard.setAttribute('aria-hidden', next == null ? 'true' : 'false');
  drawCard.setAttribute('aria-hidden', next != null ? 'true' : 'false');

  if (next != null) {
    renderXray();
    if (send && state.sentInspect !== next) {
      state.sentInspect = next;
      client.send({ type: 'inspect_neuron', layer: 1, index: next });
    }
    return;
  }

  if (send && state.sentInspect !== null) {
    state.sentInspect = null;
    client.send({ type: 'inspect_neuron', layer: 1, index: null });
  }
}

function syncInspectedFromSnapshot(snapshot) {
  const serverIndex = Number.isInteger(snapshot.inspected_hidden)
    ? snapshot.inspected_hidden
    : null;
  if (state.hoverPending) return;
  if (serverIndex === state.inspected) {
    if (serverIndex === null) state.sentInspect = null;
    else renderXray();
    return;
  }
  state.sentInspect = serverIndex;
  applyInspected(serverIndex);
}

function renderXray() {
  const index = state.inspected;
  if (index == null) return;
  const snapshot = state.latest;
  const list = Array.isArray(snapshot?.hidden_inspect) ? snapshot.hidden_inspect : [];
  const info = list.find((item) => item.index === index) || list[index] || null;

  const lesioned =
    !!info?.lesioned ||
    (Array.isArray(snapshot?.lesioned_hidden) && snapshot.lesioned_hidden.includes(index));

  xrayTitle.textContent = lesioned ? `⚡ Rayos X · h${index} · APAGADA` : `⚡ Rayos X · h${index}`;
  xrayCard.dataset.lesioned = lesioned ? 'true' : 'false';

  const field = Array.isArray(info?.receptive_field) ? info.receptive_field : [];
  for (let i = 0; i < 25; i += 1) {
    const weight = clamp(Number(field[i] ?? 0), -1, 1);
    const magnitude = Math.abs(weight);
    const cell = xrayCells[i];
    if (magnitude < 0.04) {
      cell.className = 'xray-cell';
      cell.style.removeProperty('--w');
    } else {
      cell.className = `xray-cell ${weight >= 0 ? 'positive' : 'negative'}`;
      cell.style.setProperty('--w', String(0.16 + 0.8 * magnitude));
    }
  }

  const z = Number(info?.z_val ?? 0);
  const activation = Number(info?.activation ?? 0);
  xrayEq.textContent = `h${index} · z=${z >= 0 ? '+' : ''}${z.toFixed(2)} → σ(z)=${activation.toFixed(2)}`;
  xrayTop.textContent = `Impulsa: ${info?.top_vowel ?? '—'}`;
  xrayState.textContent = lesioned ? 'Apagada' : 'Activa';
  xrayState.dataset.lesioned = lesioned ? 'true' : 'false';
  xrayToggle.textContent = lesioned ? '♻ Revivir Neurona' : '⚡ Apagar Neurona';
  xrayToggle.classList.toggle('revive', lesioned);
  xrayToggle.dataset.index = String(index);
}

// ---------------------------------------------------------------------------
// Pointer interaction (hover X-ray + click lesion / pixel toggle)
// ---------------------------------------------------------------------------

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let hoverTimer = 0;

function pick(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  pointer.set(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1,
  );
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(network.getInteractives(), false);
  return hits[0] || null;
}

function clearHoverTimer() {
  if (hoverTimer) window.clearTimeout(hoverTimer);
  hoverTimer = 0;
  state.hoverPending = false;
}

function onPointerMove(event) {
  const hit = pick(event.clientX, event.clientY);
  const object = hit?.object ?? null;
  const instanceId = Number.isInteger(hit?.instanceId) ? hit.instanceId : null;
  network.setHover(object, instanceId);

  const hidden =
    object === network.hiddenMesh && instanceId != null && instanceId < 10 ? instanceId : null;

  stageEl.classList.toggle('pickable', !!hit);
  if (hidden === state.hoverIndex) return;

  state.hoverIndex = hidden;
  clearHoverTimer();
  if (hidden == null) return;

  state.hoverPending = true;
  hoverTimer = window.setTimeout(() => {
    hoverTimer = 0;
    state.hoverPending = false;
    applyInspected(hidden, { send: true });
  }, 140);
}

function onPointerLeave() {
  network.setHover(null, null);
  stageEl.classList.remove('pickable');
  state.hoverIndex = null;
  clearHoverTimer();
}

function onPointerDown(event) {
  if (event.button !== 0) return;
  audio.ensure();
  const hit = pick(event.clientX, event.clientY);
  if (!hit) return;
  network.trigger(hit);
}

canvas.addEventListener('pointermove', onPointerMove);
canvas.addEventListener('pointerleave', onPointerLeave);
canvas.addEventListener('pointerdown', onPointerDown);

function handleSceneAction(action) {
  if (!action) return;

  if (action.kind === 'togglePixel') {
    grid.toggle(action.index);
    grid.commit();
    audio.ensure();
    if (grid.pixels[action.index]) audio.pixelOn();
    else audio.pixelOff();
    return;
  }

  if (action.kind === 'hiddenNeuron') {
    applyInspected(action.index, { send: true });
    client.send({ type: 'toggle_lesion', layer: 1, index: action.index });
    const lesionedBefore =
      Array.isArray(state.latest?.lesioned_hidden) &&
      state.latest.lesioned_hidden.includes(action.index);
    if (lesionedBefore) audio.heal();
    else audio.lesion();
    return;
  }
}

function handleHoverChange(payload) {
  if (!payload) return;
  if (!audio.available) return;
  if (payload.kind === 'hidden') audio.xray();
  else if (payload.kind === 'pixel') audio.hover();
}

// ---------------------------------------------------------------------------
// Grid / vowels / noise
// ---------------------------------------------------------------------------

function paintCells(pixels) {
  for (let i = 0; i < gridCells.length; i += 1) {
    gridCells[i].classList.toggle('on', !!pixels[i]);
  }
}

function updateVowelHighlight() {
  const near = nearestPrototype(grid.pixels);
  vowelRow.querySelectorAll('.vowel-btn').forEach((btn, index) => {
    btn.classList.toggle('active', near.distance === 0 && near.index === index);
  });
}

function updateNoiseBadge(snapshot) {
  const noise = Math.max(
    Number(grid.dirty ? grid.noise : 0),
    Number(snapshot?.noise_bits) || 0,
  );
  noiseBadge.textContent = noise > 0 ? `Ruido +${noise}` : 'Sin ruido';
  noiseBadge.classList.toggle('noisy', noise > 0);
}

vowelRow.addEventListener('click', (event) => {
  const btn = event.target.closest('.vowel-btn');
  if (!btn) return;
  audio.ensure();
  grid.preset(Number(btn.dataset.vocal));
  audio.click();
});

noiseBtn.addEventListener('click', () => {
  audio.ensure();
  grid.noiseBits(3);
  audio.noise();
});

clearBtn.addEventListener('click', () => {
  audio.ensure();
  grid.clear();
  audio.click();
});

// ---------------------------------------------------------------------------
// X-ray card buttons
// ---------------------------------------------------------------------------

xrayClose.addEventListener('click', () => {
  audio.ensure();
  applyInspected(null, { send: true });
  audio.click();
});

xrayToggle.addEventListener('click', () => {
  const index = state.inspected;
  if (index == null) return;
  audio.ensure();
  client.send({ type: 'toggle_lesion', layer: 1, index });
});

// ---------------------------------------------------------------------------
// Drawer + lab controls
// ---------------------------------------------------------------------------

function setLab(open) {
  labOpen = open;
  labDrawer.classList.toggle('open', open);
  labDrawer.setAttribute('aria-hidden', open ? 'false' : 'true');
  labToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  document.body.classList.toggle('lab-open', open);

  if (open) {
    labScrim.hidden = false;
    requestAnimationFrame(() => labScrim.classList.add('visible'));
    state.lastChartKey = '';
    if (state.latest) drawChart(state.latest);
  } else {
    labScrim.classList.remove('visible');
    window.setTimeout(() => {
      if (!labOpen) labScrim.hidden = true;
    }, 280);
  }
}

labToggle.addEventListener('click', () => {
  audio.ensure();
  setLab(!labOpen);
});
labClose.addEventListener('click', () => setLab(false));
labScrim.addEventListener('click', () => setLab(false));

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && labOpen) setLab(false);
});

healBtn.addEventListener('click', () => {
  audio.ensure();
  client.send({ type: 'clear_lesions' });
  audio.heal();
});

phaseGrid.addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-phase]');
  if (!btn) return;
  audio.ensure();
  client.send({ type: 'step_phase', phase: btn.dataset.phase });
  audio.phase();
});

demoBtn.addEventListener('click', () => {
  audio.ensure();
  client.send({ type: 'demo_script' });
  audio.click();
});

resetBtn.addEventListener('click', () => {
  audio.ensure();
  const hidden = state.latest?.hidden ?? 10;
  const seed = state.latest?.seed ?? 42;
  client.send({ type: 'reset', hidden, seed });
  audio.reset();
});

// ---------------------------------------------------------------------------
// MSE chart
// ---------------------------------------------------------------------------

function drawChart(snapshot) {
  const history = Array.isArray(snapshot.mse_history) ? snapshot.mse_history : [];
  const last = history[history.length - 1] ?? '';
  const key = `${history.length}:${last}:${snapshot.is_training ? 1 : 0}`;
  if (key === state.lastChartKey) return;
  state.lastChartKey = key;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.round(mseChart.clientWidth * dpr));
  const height = Math.max(1, Math.round(mseChart.clientHeight * dpr));
  if (mseChart.width !== width || mseChart.height !== height) {
    mseChart.width = width;
    mseChart.height = height;
  }
  const ctx = mseChart.getContext('2d');
  ctx.clearRect(0, 0, width, height);

  const padX = 14 * dpr;
  const padY = 12 * dpr;

  ctx.strokeStyle = 'rgba(92, 120, 200, 0.2)';
  ctx.lineWidth = dpr;
  for (let i = 0; i <= 3; i += 1) {
    const y = padY + ((height - padY * 2) * i) / 3;
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(width - padX, y);
    ctx.stroke();
  }

  if (history.length < 2) {
    ctx.fillStyle = 'rgba(143, 162, 204, 0.75)';
    ctx.font = `600 ${12 * dpr}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('Sin datos de entrenamiento todavía', width / 2, height / 2);
    return;
  }

  let min = Infinity;
  let max = -Infinity;
  for (const value of history) {
    const v = Number(value);
    if (!Number.isFinite(v)) continue;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return;
  const span = Math.max(1e-9, max - min);

  const xAt = (i) => padX + (i / (history.length - 1)) * (width - padX * 2);
  const yAt = (v) => padY + (1 - (v - min) / span) * (height - padY * 2);

  const gradient = ctx.createLinearGradient(0, padY, 0, height - padY);
  gradient.addColorStop(0, 'rgba(0, 212, 255, 0.34)');
  gradient.addColorStop(1, 'rgba(0, 212, 255, 0.02)');

  ctx.beginPath();
  ctx.moveTo(xAt(0), yAt(Number(history[0])));
  for (let i = 1; i < history.length; i += 1) {
    ctx.lineTo(xAt(i), yAt(Number(history[i])));
  }
  ctx.lineTo(xAt(history.length - 1), height - padY);
  ctx.lineTo(xAt(0), height - padY);
  ctx.closePath();
  ctx.fillStyle = gradient;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(xAt(0), yAt(Number(history[0])));
  for (let i = 1; i < history.length; i += 1) {
    ctx.lineTo(xAt(i), yAt(Number(history[i])));
  }
  ctx.strokeStyle = '#00D4FF';
  ctx.lineWidth = 2 * dpr;
  ctx.lineJoin = 'round';
  ctx.stroke();

  const lastValue = Number(history[history.length - 1]);
  ctx.beginPath();
  ctx.arc(xAt(history.length - 1), yAt(lastValue), 3.2 * dpr, 0, Math.PI * 2);
  ctx.fillStyle = '#A855F7';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.lineWidth = dpr;
  ctx.stroke();

  ctx.fillStyle = 'rgba(223, 243, 255, 0.85)';
  ctx.font = `700 ${10.5 * dpr}px "JetBrains Mono", Consolas, monospace`;
  ctx.textAlign = 'right';
  ctx.fillText(formatMse(lastValue), width - padX, padY + 10 * dpr);
}

// ---------------------------------------------------------------------------
// Status + toast
// ---------------------------------------------------------------------------

function setConnection(status) {
  connChip.dataset.state = status;
  connText.textContent =
    status === 'open' ? 'En línea' : status === 'connecting' ? 'Conectando' : 'Sin enlace';
}

let toastTimer = 0;
function showToast(message) {
  if (!message) return;
  toastEl.textContent = message;
  toastEl.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 3400);
}

// ---------------------------------------------------------------------------
// Animation loop (breathing camera)
// ---------------------------------------------------------------------------

const clock = new THREE.Clock();
let camTime = 0;

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  camTime += dt;

  network.animate(dt);

  camera.position.x = FRAME.x + Math.sin(camTime * 0.27) * 0.05;
  camera.position.y = FRAME.baseY + Math.sin(camTime * 0.42) * 0.07;
  camera.lookAt(FRAME.x + Math.sin(camTime * 0.19) * 0.04, FRAME.lookY, 0);

  renderer.render(scene3d, camera);
});

client.connect();
