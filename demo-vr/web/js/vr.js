// Meta Quest 3 · WebXR sobre Three.js r170 vendored (100 % offline).
//
// Entry: two installation buttons — MODO HOLOGRAMA (immersive-ar, automatic
// fallback to immersive-vr) and MODO ESPACIO 3D (immersive-vr). Inside the
// headset every control lives in the 3D scene: laser + impact reticle, trigger
// toggles cubes / lesioned neurons, hover dwell opens the Rayos X hologram,
// grip grabs/rotates the whole brain, A/B/X/Y drive train, reset, noise and
// vowel cycling. On a desktop browser the same page runs a mouse + keyboard
// test mode: hover a hidden neuron for X-ray, click to toggle its lesion,
// A/E/I/O/U presets, N noise, T train, R reset/heal.

import * as THREE from 'three';
import {
  CSS_COLORS,
  PALETTE,
} from './theme.js';
import {
  EXPERIMENTS,
  LABELS,
  MISSION_TOTAL,
  NetworkClient,
  clamp,
  missionInfo,
  nearestPrototype,
} from './protocol.js';
import { GridController } from './grid-controller.js';
import { NetworkScene } from './network-scene.js';
import { ControllerGuide } from './controller-guide.js';
import { DemoAudio } from './audio.js';
import { Minigame, GAME_ROUNDS } from './minigame.js';

const $ = (id) => document.getElementById(id);

const PRESET_KEYS = { a: 0, e: 1, i: 2, o: 3, u: 4 };
const FOG = new THREE.Fog(PALETTE.bg, 8, 30);

// ---------------------------------------------------------------------------
// DOM references
// ---------------------------------------------------------------------------

const stageEl = $('stage');
const canvas = $('scene');
const landingEl = $('vr-landing');
const noteEl = $('xr-note');
const deskHud = $('desk-hud');
const deskStep = $('desk-step');
const deskDots = $('desk-dots');
const deskText = $('desk-text');
const deskKeys = $('desk-keys');
const toastEl = $('vr-toast');
const deskGameBtn = $('desk-game');
const deskSoundBtn = $('desk-sound');
const gameCard = $('game-card');
const gameStars = $('game-stars');
const gameRoundTitle = $('game-round-title');
const gameInstruction = $('game-instruction');
const gameMetric = $('game-metric');
const gameEndActions = $('game-end-actions');
const gameCloseBtn = $('game-close');
const gameReplayBtn = $('game-replay');
const gameFreeBtn = $('game-free');

if (deskDots) {
  for (let i = 0; i < MISSION_TOTAL; i += 1) {
    const dot = document.createElement('span');
    dot.className = 'desk-dot';
    deskDots.appendChild(dot);
  }
}

const enterArBtn = $('enter-ar');
const enterVrBtn = $('enter-vr');
const desktopBtn = $('desktop-mode');
const deskExitBtn = $('desk-exit');

// ---------------------------------------------------------------------------
// Renderer, scene and camera
// ---------------------------------------------------------------------------

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.setClearColor(PALETTE.bg, 1);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');

const scene = new THREE.Scene();
scene.background = new THREE.Color(PALETTE.bg);
scene.fog = FOG;

const camera = new THREE.PerspectiveCamera(
  58,
  Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
  0.05,
  80,
);
camera.position.set(0, 1.38, 0.85);
camera.lookAt(0, 1.34, -1.7);

// ---------------------------------------------------------------------------
// Scene, audio, protocol, controllers
// ---------------------------------------------------------------------------

const network = new NetworkScene({
  mode: 'vr',
  scene,
  camera,
  renderer,
  onAction: handleSceneAction,
  onHoverChange: handleHoverChange,
});

const interactives = network.getInteractives();
const audio = new DemoAudio();
const guide = new ControllerGuide({ renderer, scene });

function decorateController(entry) {
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -1),
    ]),
    new THREE.LineBasicMaterial({
      color: PALETTE.cyan,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  line.name = 'laser';
  line.scale.z = 2.2;
  line.renderOrder = 48;
  line.frustumCulled = false;
  line.visible = false;
  entry.controller.add(line);

  const reticle = new THREE.Mesh(
    new THREE.RingGeometry(0.0062, 0.0098, 28),
    new THREE.MeshBasicMaterial({
      color: PALETTE.cyan,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  reticle.renderOrder = 49;
  reticle.frustumCulled = false;
  reticle.visible = false;
  scene.add(reticle);

  entry.laser = line;
  entry.reticle = reticle;
}

decorateController(guide.add(0));
decorateController(guide.add(1));

const client = new NetworkClient({
  source: 'vr',
  onSnapshot: handleSnapshot,
  onStatus: setConnectionStatus,
  onError: (message) => {
    console.warn('[demo-vr]', message);
    if (state.xrMode) network.toast(`⚠ ${message}`, CSS_COLORS.orange, 3);
    else showToast(message, true);
  },
});

const grid = new GridController({ client });

// ---------------------------------------------------------------------------
// 🎮 Minijuego: Desafío al Cerebro Rust (sincronizado con el motor real)
// ---------------------------------------------------------------------------

function renderGame(gameState) {
  network.setGameHud(gameState);
  if (!gameCard) return;
  const active = !!(gameState && gameState.active);
  gameCard.hidden = !active;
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
    ensureAudio();
    audio.roundWin();
    network.celebrate('#FFD24A');
    const round = GAME_ROUNDS[index];
    network.toast(`★ ${round?.title ?? 'Ronda'} superada`, CSS_COLORS.green, 2.6);
    if (state.xrMode) guide.pulseHand('both', 0.5, 70);
  },
  onFinish: () => {
    ensureAudio();
    audio.missionDone();
    network.celebrate(CSS_COLORS.cyan);
    network.toast('🏆 ¡Desafío completado! 3/3 estrellas', CSS_COLORS.cyan, 4);
  },
});

function toggleSound() {
  ensureAudio();
  const muted = audio.toggleMute();
  if (deskSoundBtn) {
    deskSoundBtn.textContent = muted ? '🔇 Silencio' : '🔊 Sonido';
    deskSoundBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
  }
  if (state.xrMode) {
    network.toast(muted ? '🔇 Sonido silenciado' : '🔊 Sonido activo', CSS_COLORS.cyan, 1.6);
  } else {
    showToast(muted ? '🔇 Sonido silenciado' : '🔊 Sonido activo');
  }
}

function navStep(dir) {
  ensureAudio();
  const step = clamp(displayStep() + dir, 1, MISSION_TOTAL);
  state.localStep = step;
  state.pushedStep = step;
  client.send({ type: 'mission_step', step });
  audio.buttonPress();
  updateMission(true);
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

const state = {
  latest: null,
  offline: false,
  starting: false,
  desktop: false,
  xrMode: null,
  serverStep: 1,
  localStep: 1,
  pushedStep: 0,
  complete: false,
  missionKey: '',
  inspected: null,
  sentInspect: null,
  hoverPending: false,
  activeGrab: null,
  grabTrained: false,
  wasTraining: false,
  lastTickAt: 0,
};

let xrHoverHidden = -1;
let xrHoverAt = 0;
let desktopHoverHidden = -1;
let hoverTimer = 0;

// ---------------------------------------------------------------------------
// Small UI helpers
// ---------------------------------------------------------------------------

let toastTimer = 0;

function showToast(text, warn = false, duration = 3200) {
  toastEl.textContent = text;
  toastEl.classList.toggle('warn', !!warn);
  toastEl.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), duration);
}

function ensureAudio() {
  audio.ensure();
}

function hideLanding() {
  // The entry buttons keep focus after the click; a focused button swallows
  // every keydown, so release it before desktop/XR controls take over.
  if (landingEl.contains(document.activeElement)) document.activeElement.blur();
  landingEl.classList.add('hidden');
  landingEl.setAttribute('aria-hidden', 'true');
}

function showLanding() {
  landingEl.classList.remove('hidden');
  landingEl.setAttribute('aria-hidden', 'false');
}

function setConnectionStatus(status) {
  if (status === 'open') {
    const wasOffline = state.offline;
    state.offline = false;
    if (wasOffline) {
      if (state.xrMode) network.toast('✅ Motor Rust reconectado', CSS_COLORS.green, 2.2);
      else showToast('✅ Motor Rust conectado');
    }
    return;
  }
  if (status === 'closed' && !state.offline) {
    state.offline = true;
    if (state.xrMode) network.toast('⚠ Sin conexión · reconectando…', CSS_COLORS.orange, 3);
    else showToast('Sin conexión con el motor Rust · reintentando…', true);
  }
}

// ---------------------------------------------------------------------------
// Mission (server owns mission_step; VR mirrors the exact four-step script)
// ---------------------------------------------------------------------------

function displayStep() {
  return clamp(Math.max(state.serverStep, state.localStep), 1, MISSION_TOTAL);
}

function missionInstruction(step) {
  if (state.complete) {
    return '✓ Misión completada · la red resistió la cirugía y aprendió en vivo';
  }
  return missionInfo(step, 'vr').instruction;
}

function missionHighlights(step) {
  if (state.complete) return [];
  switch (step) {
    case 1:
      return [
        { hand: 'both', button: 'trigger' },
        { hand: 'left', button: 'Y' },
      ];
    case 2:
      return [{ hand: 'both', button: 'trigger' }];
    case 3:
      return [
        { hand: 'both', button: 'grip' },
        { hand: 'right', button: 'A' },
      ];
    case 4:
      return [{ hand: 'left', button: 'X' }];
    default:
      return [];
  }
}

function updateMission(force = false) {
  const step = displayStep();
  const key = `${step}:${state.complete}`;
  if (!force && key === state.missionKey) return;
  state.missionKey = key;

  const instruction = missionInstruction(step);
  const info = missionInfo(step, 'vr');
  network.setMission({
    step,
    total: MISSION_TOTAL,
    instruction,
    hint: info.hint,
    complete: state.complete,
  });
  guide.setHighlights(missionHighlights(step));

  if (state.desktop) {
    deskStep.textContent = state.complete ? '✓' : `${step}/${MISSION_TOTAL}`;
    deskStep.classList.toggle('complete', state.complete);
    deskText.textContent = instruction;
    if (deskDots) {
      Array.from(deskDots.children).forEach((dot, idx) => {
        dot.classList.toggle('done', state.complete || idx < step - 1);
        dot.classList.toggle('active', !state.complete && idx === step - 1);
      });
    }
  }
}

function pushMissionStep() {
  const step = Math.min(MISSION_TOTAL, Math.max(state.serverStep, state.localStep));
  if (step <= state.serverStep || step <= state.pushedStep) return;
  state.pushedStep = step;
  client.send({ type: 'mission_step', step });
}

function noteMission(kind) {
  const before = state.localStep;
  if (kind === 'pixel' || kind === 'vowel' || kind === 'noise') {
    state.localStep = Math.max(state.localStep, 2);
  } else if (kind === 'lesion') {
    state.localStep = Math.max(state.localStep, 3);
  } else if (kind === 'train' || kind === 'grab') {
    state.localStep = Math.max(state.localStep, 4);
  }

  if ((kind === 'noise' || kind === 'chaotic') && state.localStep >= 4 && !state.complete) {
    completeMission();
  }
  if (state.localStep > before) pushMissionStep();
  updateMission();
}

function completeMission() {
  state.complete = true;
  network.celebrate(CSS_COLORS.green);
  network.toast(
    '✓ Misión completada · cirugía superada y aprendizaje en vivo',
    CSS_COLORS.green,
    5,
  );
  ensureAudio();
  audio.missionDone();
  guide.pulseHand('both', 0.65, 90);
  updateMission(true);
}

function resetMissionForSession() {
  state.localStep = 1;
  state.pushedStep = 0;
  state.complete = false;
  state.missionKey = '';
  state.grabTrained = false;
  updateMission(true);
}

// ---------------------------------------------------------------------------
// Snapshot handling
// ---------------------------------------------------------------------------

function handleSnapshot(snapshot) {
  state.latest = snapshot;
  state.serverStep = clamp(Number(snapshot.mission_step) || 1, 1, MISSION_TOTAL);

  grid.sync(snapshot);
  network.update(snapshot);
  if (grid.dirty) network.setInputPreview(grid.pixels);

  syncInspectedFromSnapshot(snapshot);
  updateMission();
  applyTrainingFeedback(snapshot);
  game.mirrorBanner(snapshot.last_event_banner);
  game.handleSnapshot(snapshot);
}

function applyTrainingFeedback(snapshot) {
  const now = performance.now();
  if (snapshot.is_training && audio.available && now - state.lastTickAt > 220) {
    state.lastTickAt = now;
    const mse = Number(snapshot.mse);
    if (Number.isFinite(mse)) audio.trainTick(clamp(1 - mse, 0, 1));
  }

  const wasTraining = state.wasTraining;
  state.wasTraining = !!snapshot.is_training;
  if (wasTraining && !snapshot.is_training) {
    const accuracy = Number(snapshot.accuracy);
    if (Number.isFinite(accuracy) && accuracy >= 0.99) {
      audio.success();
      network.celebrate(CSS_COLORS.cyan);
      network.toast(
        `✅ Entrenamiento completo · precisión ${(accuracy * 100).toFixed(0)} %`,
        CSS_COLORS.cyan,
        3,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// X-ray inspection (shared with the TV through inspect_neuron)
// ---------------------------------------------------------------------------

function applyInspected(index, { send = false } = {}) {
  const next = Number.isInteger(index) && index >= 0 && index < 10 ? index : null;
  if (next !== state.inspected) {
    state.inspected = next;
    network.setInspected(next);
  }
  if (send && next !== state.sentInspect) {
    state.sentInspect = next;
    client.send({ type: 'inspect_neuron', layer: 1, index: next });
  }
}

function syncInspectedFromSnapshot(snapshot) {
  const serverIndex = Number.isInteger(snapshot.inspected_hidden)
    ? snapshot.inspected_hidden
    : null;
  if (state.hoverPending) return;
  if (serverIndex === state.inspected) {
    if (serverIndex === null) state.sentInspect = null;
    return;
  }
  state.sentInspect = serverIndex;
  applyInspected(serverIndex);
}

function handleHoverChange(payload) {
  if (!payload || !audio.available) return;
  if (payload.kind === 'hidden') audio.xray();
  else if (payload.kind === 'pixel') audio.hover();
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

function handleSceneAction(action) {
  if (!action) return;

  switch (action.kind) {
    case 'togglePixel': {
      ensureAudio();
      noteMission('pixel');
      grid.toggle(action.index);
      grid.commit();
      network.setInputPreview(grid.pixels);
      if (grid.pixels[action.index]) audio.pixelOn();
      else audio.pixelOff();
      network.emitterWave(action.index);
      const row = Math.floor(action.index / 5) + 1;
      const col = (action.index % 5) + 1;
      client.send({
        type: 'vr_event',
        action: 'pixel_toggle',
        detail: `fila ${row}, col ${col}`,
      });
      guide.pulseHand(state.xrMode ? 'both' : 'right', 0.35, 30);
      break;
    }

    case 'hiddenNeuron': {
      ensureAudio();
      noteMission('lesion');
      applyInspected(action.index, { send: true });
      const lesionedBefore =
        Array.isArray(state.latest?.lesioned_hidden) &&
        state.latest.lesioned_hidden.includes(action.index);
      client.send({ type: 'toggle_lesion', layer: 1, index: action.index });
      if (lesionedBefore) {
        audio.heal();
        network.toast(`♻ h${action.index} revivida · red recuperando capacidad`, CSS_COLORS.green, 2);
      } else {
        audio.lesion();
        network.toast(
          `⚡ h${action.index} apagada · tolerancia a fallos`,
          CSS_COLORS.red,
          2.2,
        );
      }
      guide.pulseHand('both', 0.55, 60);
      break;
    }

    case 'experiment': {
      ensureAudio();
      if (action.preset === 'chaotic') noteMission('chaotic');
      const def = EXPERIMENTS.find((item) => item.preset === action.preset);
      client.send({ type: 'learning_experiment', preset: action.preset });
      audio.experiment();
      network.toast(
        `🔬 ${def?.label ?? action.preset} · ${def?.desc ?? 'experimento de aprendizaje'}`,
        CSS_COLORS.purple,
        2.4,
      );
      break;
    }

    case 'vowel': {
      ensureAudio();
      noteMission('vowel');
      grid.preset(action.index);
      audio.touchTap();
      network.toast(`🔤 Vocal ${LABELS[action.index]}`, CSS_COLORS.cyan, 1.6);
      break;
    }

    case 'noise': {
      doNoise();
      break;
    }

    case 'train': {
      doTrain();
      break;
    }

    case 'heal': {
      doResetOrHeal();
      break;
    }

    case 'reset': {
      ensureAudio();
      client.send({
        type: 'reset',
        hidden: state.latest?.hidden ?? 10,
        seed: state.latest?.seed ?? 42,
      });
      audio.reset();
      network.toast('↺ Red reiniciada desde cero (seed 42)', CSS_COLORS.cyan, 2);
      break;
    }

    case 'nav': {
      navStep(action.dir === -1 ? -1 : 1);
      break;
    }

    case 'minigame': {
      ensureAudio();
      audio.buttonPress();
      game.toggle();
      if (game.active) {
        network.toast('🎮 Desafío al Cerebro Rust · Ronda 1: engaña a la IA', '#FFD24A', 3);
      } else {
        network.toast('🖐 Modo Libre · explora la red a tu ritmo', CSS_COLORS.cyan, 2);
      }
      break;
    }

    case 'sound': {
      toggleSound();
      break;
    }

    default:
      break;
  }
}

// ---------------------------------------------------------------------------
// Training / reset / noise / vowels
// ---------------------------------------------------------------------------

function doTrain({ quiet = false } = {}) {
  ensureAudio();
  noteMission('train');
  if (!quiet) audio.trainSweep();

  const alpha = clamp(Number(state.latest?.alpha ?? 0.5), 0.05, 10);
  client.send({
    type: 'train_start',
    alpha,
    epochs: 150,
    hidden: 10,
    seed: 42,
    delay_ms: 35,
    reset_first: true,
  });
  client.send({ type: 'vr_event', action: 'trigger_train', detail: 'desde cero' });

  if (!quiet) {
    audio.click();
    network.toast(
      '🧠 Entrenando desde cero · mira las ondas Backprop',
      CSS_COLORS.orange,
      2.4,
    );
  }
  if (state.xrMode) guide.pulseHand('right', 0.55, 55);
}

function doResetOrHeal() {
  ensureAudio();
  const lesioned = Array.isArray(state.latest?.lesioned_hidden)
    ? state.latest.lesioned_hidden.length
    : 0;

  if (lesioned > 0) {
    client.send({ type: 'clear_lesions' });
    audio.heal();
    network.toast(
      `🩺 Red sanada · ${lesioned} neurona${lesioned === 1 ? '' : 's'} revivida${lesioned === 1 ? '' : 's'}`,
      CSS_COLORS.green,
      2.2,
    );
    if (state.xrMode) guide.pulseHand('right', 0.5, 50);
    return;
  }

  client.send({
    type: 'reset',
    hidden: state.latest?.hidden ?? 10,
    seed: state.latest?.seed ?? 42,
  });
  audio.reset();
  network.toast('♻ Memoria borrada · red reiniciada desde cero', CSS_COLORS.cyan, 2.2);
  if (state.xrMode) guide.pulseHand('right', 0.4, 40);
}

function doNoise() {
  ensureAudio();
  grid.noiseBits(2);
  audio.noise();
  client.send({ type: 'vr_event', action: 'add_noise', detail: '+2 bits' });
  network.toast('🌪️ Ruido +2 · retando a la red', CSS_COLORS.orange, 2);
  guide.pulseHand(state.xrMode ? 'left' : 'right', 0.45, 40);
  noteMission('noise');
}

function cycleVowel() {
  ensureAudio();
  const near = nearestPrototype(grid.pixels);
  const next = (near.index + 1) % LABELS.length;
  noteMission('vowel');
  grid.preset(next);
  audio.click();
  network.toast(`🔤 Vocal ${LABELS[next]}`, CSS_COLORS.cyan, 1.6);
}

// ---------------------------------------------------------------------------
// Hologram grab (squeeze / grip)
// ---------------------------------------------------------------------------

function beginGrab(entry) {
  if (state.activeGrab) return;
  if (!network.startGrab(entry.controller)) return;

  state.activeGrab = entry;
  ensureAudio();
  audio.grab();
  noteMission('grab');
  client.send({
    type: 'vr_event',
    action: 'grab_network',
    detail: 'rotación 6DoF con el grip',
  });
  network.toast('🖐 Red en la mano · gira y acerca el holograma', CSS_COLORS.orange, 2);
  guide.pulseHand(entry.hand, 0.5, 50);

  // The mission script says grabbing the brain is the alternative way to see it
  // learn from scratch, so the first grab of a session starts a fresh training.
  if (!state.grabTrained) {
    state.grabTrained = true;
    doTrain({ quiet: true });
  }
}

function endGrabFor(entry) {
  if (state.activeGrab !== entry) return;
  network.endGrab();
  state.activeGrab = null;
  ensureAudio();
  audio.release();
}

// ---------------------------------------------------------------------------
// XR controllers: lasers, reticles, hover dwell and button edges
// ---------------------------------------------------------------------------

const raycaster = new THREE.Raycaster();
const tempMatrix = new THREE.Matrix4();
const xrQuat = new THREE.Quaternion();

function controllerGamepad(entry) {
  return entry.inputSource?.gamepad || entry.gamepad || null;
}

function updateXR(dt) {
  const now = performance.now();
  let best = null;

  for (const entry of guide.entries) {
    const gamepad = controllerGamepad(entry);
    const laser = entry.laser;
    const reticle = entry.reticle;

    if (!entry.inputSource || !gamepad) {
      if (laser) laser.visible = false;
      if (reticle) reticle.visible = false;
      continue;
    }

    const edges = guide.readEdges(entry);

    entry.controller.updateWorldMatrix(true, false);
    tempMatrix.identity().extractRotation(entry.controller.matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(entry.controller.matrixWorld);
    raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);
    const hits = raycaster.intersectObjects(interactives, false);
    const hit = hits[0] || null;

    laser.visible = true;
    const targetLength = hit ? Math.max(0.02, hit.distance) : 2.4;
    laser.scale.z += (targetLength - laser.scale.z) * Math.min(1, dt * 22);
    laser.material.opacity = hit ? 1 : 0.35;
    laser.material.color.setHex(hit ? 0xffffff : PALETTE.cyan);

    reticle.visible = !!hit;
    if (hit) {
      reticle.position.copy(hit.point);
      renderer.xr.getCamera().getWorldQuaternion(xrQuat);
      reticle.quaternion.copy(xrQuat);
      const lesioned =
        hit.object === network.hiddenMesh &&
        Number.isInteger(hit.instanceId) &&
        Array.isArray(state.latest?.lesioned_hidden) &&
        state.latest.lesioned_hidden.includes(hit.instanceId);
      reticle.material.color.setHex(lesioned ? PALETTE.red : PALETTE.cyan);
    }

    if (hit && (!best || hit.distance < best.distance)) best = hit;

    if (edges.triggerDown) {
      ensureAudio();
      if (hit && hit.object?.userData?.action) audio.buttonPress();
      else audio.laser();
      guide.pulseHand(entry.hand, 0.45, 26);
      if (hit) network.trigger(hit);
    }

    if (edges.primaryDown) {
      if (entry.hand === 'right') doTrain();
      else doNoise();
    }

    if (edges.secondaryDown) {
      if (entry.hand === 'right') doResetOrHeal();
      else cycleVowel();
    }

    if (edges.gripDown) beginGrab(entry);
    if (edges.gripUp) endGrabFor(entry);
  }

  if (state.activeGrab) {
    network.updateGrab();
    network.setHover(null, null);
    state.hoverPending = false;
    xrHoverHidden = -1;
    return;
  }

  updateXRHover(best, now);
}

function updateXRHover(hit, now) {
  const object = hit?.object ?? null;
  const instanceId = Number.isInteger(hit?.instanceId) ? hit.instanceId : null;
  network.setHover(object, instanceId);

  const hidden =
    object === network.hiddenMesh && instanceId != null && instanceId < 10
      ? instanceId
      : null;

  if (hidden !== xrHoverHidden) {
    xrHoverHidden = hidden;
    xrHoverAt = now;
    state.hoverPending = false;
    if (hidden != null && hidden !== state.inspected) {
      state.hoverPending = true;
    }
  }

  if (state.hoverPending && hidden != null && now - xrHoverAt >= 250) {
    state.hoverPending = false;
    applyInspected(hidden, { send: true });
    guide.pulseHand('both', 0.18, 16);
  }
}

// ---------------------------------------------------------------------------
// Desktop test mode: pointer + keyboard
// ---------------------------------------------------------------------------

const pointer = new THREE.Vector2();
let pointerInside = false;

function pickFromEvent(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  pointer.set(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1,
  );
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(interactives, false);
  return hits[0] || null;
}

function clearDesktopHoverTimer() {
  if (hoverTimer) window.clearTimeout(hoverTimer);
  hoverTimer = 0;
  state.hoverPending = false;
}

canvas.addEventListener('pointermove', (event) => {
  if (renderer.xr.isPresenting || !state.desktop) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  pointer.set(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1,
  );
  pointerInside = true;
});

canvas.addEventListener('pointerleave', () => {
  pointerInside = false;
  desktopHoverHidden = -1;
  clearDesktopHoverTimer();
  network.setHover(null, null);
  stageEl.classList.remove('pickable');
});

canvas.addEventListener('pointerdown', (event) => {
  if (renderer.xr.isPresenting || event.button !== 0 || !state.desktop) return;
  ensureAudio();
  const hit = pickFromEvent(event.clientX, event.clientY);
  if (hit) network.trigger(hit);
});

function updateDesktopHover() {
  if (renderer.xr.isPresenting || !state.desktop || !pointerInside) return;

  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(interactives, false);
  const hit = hits[0] || null;
  const object = hit?.object ?? null;
  const instanceId = Number.isInteger(hit?.instanceId) ? hit.instanceId : null;
  network.setHover(object, instanceId);
  stageEl.classList.toggle('pickable', !!hit);

  const hidden =
    object === network.hiddenMesh && instanceId != null && instanceId < 10
      ? instanceId
      : null;
  if (hidden === desktopHoverHidden) return;

  desktopHoverHidden = hidden;
  clearDesktopHoverTimer();
  if (hidden == null) return;

  state.hoverPending = true;
  hoverTimer = window.setTimeout(() => {
    hoverTimer = 0;
    state.hoverPending = false;
    applyInspected(hidden, { send: true });
  }, 160);
}

window.addEventListener('keydown', (event) => {
  if (event.target instanceof HTMLButtonElement) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (!state.desktop || renderer.xr.isPresenting) return;

  ensureAudio();
  const key = event.key.toLowerCase();

  const preset = PRESET_KEYS[key];
  if (preset != null) {
    noteMission('vowel');
    grid.preset(preset);
    audio.click();
    return;
  }

  if (key === 'n') doNoise();
  else if (key === 't') doTrain();
  else if (key === 'r') doResetOrHeal();
  else if (key === 'g') game.toggle();
});

// ---------------------------------------------------------------------------
// Entry: desktop mode + WebXR sessions
// ---------------------------------------------------------------------------

function enterDesktop() {
  ensureAudio();
  state.desktop = true;
  network.setHudVisible(false);
  hideLanding();
  deskHud.hidden = false;
  if (deskKeys) deskKeys.hidden = false;
  state.missionKey = '';
  updateMission(true);
  resize();
  showToast('🖥️ Modo prueba · hover = Rayos X · click = cirugía neuronal');
}

function exitDesktop() {
  state.desktop = false;
  deskHud.hidden = true;
  if (deskKeys) deskKeys.hidden = true;
  pointerInside = false;
  desktopHoverHidden = -1;
  clearDesktopHoverTimer();
  network.setHudVisible(true);
  network.setHover(null, null);
  stageEl.classList.remove('pickable');
  showLanding();
}

function xrSessionInit() {
  return {
    optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking', 'layers'],
  };
}

async function requestXRSession(mode) {
  if (!navigator.xr) return null;
  const supported = await navigator.xr.isSessionSupported(mode).catch(() => false);
  if (!supported) return null;
  return navigator.xr.requestSession(mode, xrSessionInit()).catch((error) => {
    console.warn('[demo-vr] requestSession', mode, error);
    return null;
  });
}

async function startEntry(kind) {
  if (state.starting) return;
  ensureAudio();

  if (!navigator.xr || !window.isSecureContext) {
    showToast(
      'WebXR no disponible aquí · abre la página con HTTPS o localhost, o usa 🖥️ Probar en escritorio',
      true,
    );
    return;
  }

  state.starting = true;
  try {
    let session = null;
    let mode = kind === 'ar' ? 'immersive-ar' : 'immersive-vr';

    session = await requestXRSession(mode);

    if (!session && kind === 'ar') {
      // Automatic fallback: mixed reality unavailable -> immersive VR.
      mode = 'immersive-vr';
      session = await requestXRSession(mode);
      if (session) {
        showToast('Realidad mixta no disponible · entrando en MODO ESPACIO 3D');
      }
    }

    if (!session) {
      showToast(
        'No se pudo iniciar WebXR · revisa el visor o usa 🖥️ Probar en escritorio',
        true,
      );
      return;
    }

    await startXRSession(session, mode);
  } finally {
    state.starting = false;
  }
}

async function startXRSession(session, mode) {
  const ar = mode === 'immersive-ar';
  renderer.xr.setReferenceSpaceType('local-floor');

  try {
    await renderer.xr.setSession(session);
  } catch (error) {
    console.warn('[demo-vr] setSession', error);
    showToast('No se pudo iniciar la sesión XR en este visor', true);
    return;
  }

  state.xrMode = ar ? 'ar' : 'vr';
  state.desktop = false;
  deskHud.hidden = true;
  network.setHudVisible(true);
  hideLanding();
  document.body.classList.add('in-xr');
  document.body.classList.toggle('ar-mode', ar);

  if (ar) {
    scene.background = null;
    scene.fog = null;
    renderer.setClearColor(0x000000, 0);
    network.setPassthrough(true);
  } else {
    scene.background = new THREE.Color(PALETTE.bg);
    scene.fog = FOG;
    renderer.setClearColor(PALETTE.bg, 1);
    network.setPassthrough(false);
  }

  network.resetPose();
  resetMissionForSession();

  for (const entry of guide.entries) {
    if (entry.laser) entry.laser.visible = false;
    if (entry.reticle) entry.reticle.visible = false;
  }

  network.toast(
    ar
      ? '🥽 MODO HOLOGRAMA · passthrough activo · gatillo para tocar'
      : '🌌 MODO ESPACIO 3D · grip para agarrar · gatillo para tocar',
    CSS_COLORS.cyan,
    3.2,
  );
}

renderer.xr.addEventListener('sessionend', () => {
  const wasInspecting = state.inspected != null;

  state.xrMode = null;
  state.desktop = false;
  state.activeGrab = null;
  state.hoverPending = false;
  state.wasTraining = false;
  state.grabTrained = false;
  xrHoverHidden = -1;
  xrHoverAt = 0;
  network.endGrab();

  document.body.classList.remove('in-xr');
  document.body.classList.remove('ar-mode');

  network.setPassthrough(false);
  network.resetPose();
  scene.background = new THREE.Color(PALETTE.bg);
  scene.fog = FOG;
  renderer.setClearColor(PALETTE.bg, 1);

  for (const entry of guide.entries) {
    if (entry.laser) entry.laser.visible = false;
    if (entry.reticle) entry.reticle.visible = false;
  }

  if (wasInspecting) applyInspected(null, { send: true });

  deskHud.hidden = true;
  if (deskKeys) deskKeys.hidden = true;
  showLanding();
  resize();
});

// ---------------------------------------------------------------------------
// Resize + WebXR capability note
// ---------------------------------------------------------------------------

function resize() {
  if (renderer.xr.isPresenting) return;
  const width = window.innerWidth;
  const height = window.innerHeight;
  if (!width || !height) return;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

window.addEventListener('resize', resize);

async function detectXR() {
  if (!navigator.xr || !window.isSecureContext) {
    noteEl.textContent =
      'WebXR no disponible en este navegador · usa 🖥️ Probar en escritorio';
    noteEl.classList.add('warn');
    return;
  }

  let ar = false;
  let vr = false;
  try {
    ar = await navigator.xr.isSessionSupported('immersive-ar');
  } catch {
    ar = false;
  }
  try {
    vr = await navigator.xr.isSessionSupported('immersive-vr');
  } catch {
    vr = false;
  }

  if (ar && vr) {
    noteEl.textContent = 'Meta Quest 3 · WebXR · 100 % offline';
    noteEl.classList.remove('warn');
  } else if (vr) {
    noteEl.textContent = 'Realidad mixta no disponible · MODO ESPACIO 3D listo';
    noteEl.classList.add('warn');
  } else if (ar) {
    noteEl.textContent = 'MODO HOLOGRAMA listo · espacio 3D no disponible';
    noteEl.classList.add('warn');
  } else {
    noteEl.textContent =
      'WebXR no disponible en este navegador · usa 🖥️ Probar en escritorio';
    noteEl.classList.add('warn');
  }
}

// ---------------------------------------------------------------------------
// Entry button wiring + animation loop
// ---------------------------------------------------------------------------

enterArBtn.addEventListener('click', () => startEntry('ar'));
enterVrBtn.addEventListener('click', () => startEntry('vr'));
desktopBtn.addEventListener('click', enterDesktop);
deskExitBtn.addEventListener('click', exitDesktop);

deskGameBtn?.addEventListener('click', () => {
  ensureAudio();
  audio.buttonPress();
  game.toggle();
});
deskSoundBtn?.addEventListener('click', toggleSound);
gameCloseBtn?.addEventListener('click', () => game.exit());
gameReplayBtn?.addEventListener('click', () => {
  ensureAudio();
  audio.buttonPress();
  game.restart();
});
gameFreeBtn?.addEventListener('click', () => {
  ensureAudio();
  audio.click();
  game.exit();
  showToast('🖐 Modo Libre · explora la red a tu ritmo');
});

const clock = new THREE.Clock();

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);

  if (renderer.xr.isPresenting) updateXR(dt);
  else updateDesktopHover();

  network.animate(dt);
  guide.animate(dt);

  if (state.activeGrab) network.updateGrab();

  renderer.render(scene, camera);
});

resize();
updateMission(true);
detectXR();
client.connect();
