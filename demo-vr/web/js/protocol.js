// Shared protocol helpers for monitor.html and vr.html.
// Mirrors demo-vr/CONTRACT.md (snapshot v1 + mission/vr_event extensions).

export const LABELS = ['A', 'E', 'I', 'O', 'U'];

export const PHASES = ['input', 'forward', 'loss_backprop', 'prediction'];

export const PHASE_LABELS = {
  input: '1. Matriz 5×5',
  forward: '2. Forward (W·x+b)',
  loss_backprop: '3. Error y Backprop (δ)',
  prediction: '4. Predicción',
};

export const SOURCE_META = {
  terminal: { label: '💻 Terminal', className: 'src-terminal' },
  monitor: { label: '🖥️ Monitor', className: 'src-monitor' },
  vr: { label: '🥽 Quest 3', className: 'src-vr' },
};

// Guided mission mirrored from the Rust server (contract 3.6 / snapshot fields).
// `vr` carries the exact script for the Meta Quest 3 HUD; `monitor` adapts the
// same four beats to mouse/keyboard so the TV never says "gatillo".
export const MISSION_STEPS = [
  {
    step: 1,
    short: 'Deforma',
    title: 'Deforma una vocal',
    vr: 'Deforma una vocal tocando un cubo 5×5 con el gatillo',
    monitor: 'Deforma una vocal tocando un cubo del 5×5',
    hint: 'Toca cubos 5×5 o cambia de vocal.',
  },
  {
    step: 2,
    short: 'Rayos X',
    title: 'Cirugía neuronal',
    vr: 'Haz Rayos X y apaga una neurona oculta (Cirugía Neuronal) para probar tolerancia a fallos',
    monitor: 'Haz Rayos X sobre una neurona oculta y apágala (Cirugía Neuronal) para probar la tolerancia a fallos',
    hint: 'Hover sobre una neurona oculta y luego apágala.',
  },
  {
    step: 3,
    short: 'Aprende',
    title: 'Mírala aprender',
    vr: 'Agarra el cerebro con el botón lateral o aprieta A para verlo aprender desde cero con ondas Backprop',
    monitor: 'Aprieta ▶ Demo Automática o entrena en vivo para verla aprender con ondas Backprop',
    hint: 'Borra la memoria y entrena en vivo desde cero.',
  },
  {
    step: 4,
    short: 'Desafío',
    title: 'Reta a la red',
    vr: 'Reta a la red con ruido (X) o prueba α Caótico desde el panel flotante minimalista',
    monitor: 'Reta a la red con +Ruido o con α Caótico desde ⚙ Laboratorio',
    hint: 'Inyecta ruido extremo y observa el MSE.',
  },
];

export const MISSION_TOTAL = MISSION_STEPS.length;

export function missionInfo(step, mode = 'monitor') {
  const index = Math.min(MISSION_TOTAL, Math.max(1, Number(step) || 1)) - 1;
  const info = MISSION_STEPS[index];
  return {
    ...info,
    instruction: mode === 'vr' ? info.vr : info.monitor,
  };
}

// Learning-rate experiments exposed by the ⚙ Laboratorio drawer.
export const EXPERIMENTS = [
  {
    preset: 'slow',
    label: '🐢 α Lento',
    alpha: 0.05,
    caption: 'α = 0.05',
    desc: 'Aprendizaje lento y estable',
  },
  {
    preset: 'optimal',
    label: '🎯 α Óptimo',
    alpha: 0.5,
    caption: 'α = 0.50',
    desc: 'Convergencia limpia y rápida',
  },
  {
    preset: 'chaotic',
    label: '🌪️ α Caótico',
    alpha: 3.5,
    caption: 'α = 3.50',
    desc: 'Oscilación / inestabilidad',
  },
];

// 5×5 vowel prototypes (row-major), identical to `exp3_vocales::PATRONES`.
export const PROTOTYPES = [
  // A
  [0, 1, 1, 1, 0, 1, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 1, 0, 0, 0, 1],
  // E
  [1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0, 1, 0, 0, 0, 0, 1, 1, 1, 1, 1],
  // I
  [1, 1, 1, 1, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 1, 1, 1, 1],
  // O
  [0, 1, 1, 1, 0, 1, 0, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 1, 1, 0],
  // U
  [1, 0, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 1, 1, 0],
];

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function argmax(values) {
  let best = 0;
  let bestValue = -Infinity;
  for (let i = 0; i < values.length; i += 1) {
    if (values[i] > bestValue) {
      bestValue = values[i];
      best = i;
    }
  }
  return best;
}

/** Convert server pixels (0/1 or floats) to crisp UI bits. */
export function pixelsFromSnapshot(pixels) {
  const out = new Array(25).fill(0);
  if (!Array.isArray(pixels)) return out;
  for (let i = 0; i < 25; i += 1) {
    out[i] = Number(pixels[i] ?? 0) >= 0.5 ? 1 : 0;
  }
  return out;
}

/** Hamming distance to the closest prototype. */
export function nearestPrototype(pixels) {
  let bestIndex = 0;
  let bestDistance = Infinity;
  for (let p = 0; p < PROTOTYPES.length; p += 1) {
    let distance = 0;
    for (let i = 0; i < 25; i += 1) {
      const bit = Number(pixels[i] ?? 0) >= 0.5 ? 1 : 0;
      if (bit !== PROTOTYPES[p][i]) distance += 1;
    }
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = p;
    }
  }
  return { index: bestIndex, distance: bestDistance };
}

export function wsUrl() {
  if (typeof window === 'undefined') return 'ws://localhost:8080/ws';
  if (window.location.protocol === 'file:') return 'ws://localhost:8080/ws';
  const scheme = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${scheme}//${window.location.host}/ws`;
}

/**
 * WebSocket client with automatic reconnect. The server pushes a full
 * snapshot immediately on connect, so no request is needed after reconnect.
 */
export class NetworkClient {
  constructor({ source, onSnapshot, onStatus, onError }) {
    this.source = source;
    this.onSnapshot = onSnapshot;
    this.onStatus = onStatus;
    this.onError = onError;
    this.socket = null;
    this.retry = 0;
    this.reconnectTimer = 0;
    this.closedByUser = false;
  }

  connect() {
    if (this.closedByUser) return;
    if (
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN ||
        this.socket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this.onStatus?.('connecting');
    let socket;
    try {
      socket = new WebSocket(wsUrl());
    } catch {
      this.onStatus?.('closed');
      this.scheduleReconnect();
      return;
    }
    this.socket = socket;

    socket.addEventListener('open', () => {
      this.retry = 0;
      this.onStatus?.('open');
    });

    socket.addEventListener('message', (event) => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        this.onError?.('El servidor envió un JSON inválido.');
        return;
      }
      if (message && message.type === 'snapshot') {
        this.onSnapshot?.(message);
      } else if (message && message.type === 'error') {
        this.onError?.(message.error || 'Error del servidor.');
      }
    });

    socket.addEventListener('close', () => {
      this.onStatus?.('closed');
      this.scheduleReconnect();
    });

    socket.addEventListener('error', () => {
      // `close` follows and owns the reconnect. Keep this listener silent so
      // the page does not duplicate connection toasts.
    });
  }

  scheduleReconnect() {
    if (this.closedByUser) return;
    window.clearTimeout(this.reconnectTimer);
    const delay = Math.min(5000, 600 * 1.7 ** this.retry);
    this.retry += 1;
    this.reconnectTimer = window.setTimeout(() => this.connect(), delay);
  }

  send(command) {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return false;
    }
    this.socket.send(JSON.stringify({ ...command, source: this.source }));
    return true;
  }

  close() {
    this.closedByUser = true;
    window.clearTimeout(this.reconnectTimer);
    this.socket?.close();
  }
}
