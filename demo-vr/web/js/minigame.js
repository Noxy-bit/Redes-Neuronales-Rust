// 🎮 Desafío al Cerebro Rust — minijuego de 3 rondas para el jurado.
// 100% offline y sincronizado con el motor real: todo el progreso se deriva
// de los snapshots que el servidor Rust transmite por WebSocket, por lo que
// monitor.html (TV) y vr.html (Quest 3) avanzan al unísono. El cliente que
// inicia la partida envía los comandos; los demás clientes se activan en
// modo espejo al leer `minigame: start` en `last_event_banner`.

import { LABELS } from './protocol.js';

export const GAME_ROUNDS = [
  {
    key: 'fool',
    icon: '🃏',
    title: 'Ronda 1 · Engaña a la IA',
    instruction: 'Toca los cubos 5×5 para deformar la vocal hasta que la confianza baje del 70 %',
    short: 'Deforma la vocal tocando cubos 5×5 · meta: confianza < 70 %',
  },
  {
    key: 'surgeon',
    icon: '🧠',
    title: 'Ronda 2 · Cirujano Neuronal',
    instruction: 'Apaga neuronas ocultas tocándolas en 3D · ¿cuántas apagas antes de que la red se confunda?',
    short: 'Apaga neuronas ocultas una a una hasta confundir a la red',
  },
  {
    key: 'rescue',
    icon: '🚑',
    title: 'Ronda 3 · Entrena y Rescata',
    instruction: 'La red quedó reiniciada · presiona ENTRENAR y mírala recuperarse al 100 %',
    short: 'Presiona ENTRENAR y observa las ondas luminosas de Backprop',
  },
];

const CONFUSION_CONFIDENCE = 0.5;
const FOOL_TARGET = 0.7;
const MAX_LESIONS_ROUND2 = 6;

export class Minigame {
  constructor({ send, audio, onUpdate, onRoundDone, onFinish }) {
    this.send = send;
    this.audio = audio;
    this.onUpdate = onUpdate;
    this.onRoundDone = onRoundDone;
    this.onFinish = onFinish;

    this.active = false;
    this.mirror = false;
    this.round = 0;
    this.stars = 0;
    this.finished = false;
    this.metric = '';
    this.startClass = 0;
    this.startVowel = 0;
    this.lesionedPeak = 0;
    this.survivorNote = '';
    this.sawTraining = false;
    this.ready = false;
    this._emitted = '';
  }

  toggle() {
    if (this.active) this.exit();
    else this.start();
  }

  start({ mirror = false } = {}) {
    this.active = true;
    this.mirror = mirror;
    this.round = 0;
    this.stars = 0;
    this.finished = false;
    this.startVowel = Math.floor(Math.random() * LABELS.length);
    this.startClass = this.startVowel;
    if (!mirror) {
      this.send({ type: 'vr_event', action: 'minigame', detail: 'start' });
    }
    this._enterRound(0);
    this._emit();
  }

  exit({ mirror = false } = {}) {
    if (!this.active) return;
    this.active = false;
    this.finished = false;
    if (!mirror && !this.mirror) {
      this.send({ type: 'vr_event', action: 'minigame', detail: 'exit' });
    }
    this.mirror = false;
    this._emit();
  }

  restart() {
    if (!this.active) return;
    this.round = 0;
    this.stars = 0;
    this.finished = false;
    this.startVowel = Math.floor(Math.random() * LABELS.length);
    this.startClass = this.startVowel;
    this._enterRound(0);
    this._emit();
  }

  /** Other clients activate/deactivate in mirror mode from the TV banner. */
  mirrorBanner(banner) {
    if (typeof banner !== 'string' || !banner.includes('minigame:')) return;
    if (banner.includes('minigame: start') && !this.active) {
      this.start({ mirror: true });
    } else if (banner.includes('minigame: exit') && this.active && this.mirror) {
      this.exit({ mirror: true });
    }
  }

  _enterRound(index) {
    this.round = index;
    this.sawTraining = false;
    this.ready = false;
    this.lesionedPeak = 0;
    this.survivorNote = '';
    if (this.mirror) return;

    if (index === 0 || index === 1) {
      // Clean, confident vowel so the jury starts from a correct prediction.
      this.send({ type: 'preset', vocal: this.startVowel, noise_bits: 0, auto_step: false });
    } else if (index === 2) {
      // Damaged/blank memory: the jury must rescue it with ENTRENAR.
      this.send({ type: 'clear_lesions' });
      this.send({ type: 'reset', hidden: 10, seed: 42 });
    }
  }

  _advance() {
    this.stars = Math.min(3, this.round + 1);
    const round = GAME_ROUNDS[this.round];
    this.onRoundDone?.(this.round, round);
    if (!this.mirror) {
      this.send({ type: 'vr_event', action: 'minigame', detail: `r${this.round + 1}_done` });
    }
    if (this.round >= GAME_ROUNDS.length - 1) {
      this.finished = true;
      this.onFinish?.();
    } else {
      this._enterRound(this.round + 1);
    }
    this._emit(true);
  }

  handleSnapshot(snapshot) {
    if (!this.active || this.finished) return;
    const prediction = snapshot.prediction || {};
    const confidence = Number(prediction.confidence);
    const classIndex = Number.isInteger(prediction.class_index) ? prediction.class_index : null;
    const lesioned = Array.isArray(snapshot.lesioned_hidden) ? snapshot.lesioned_hidden.length : 0;
    const accuracy = Number(snapshot.accuracy);

    const roundKey = GAME_ROUNDS[this.round].key;
    // Guarda de "red lista": las rondas fool/surgeon solo se evalúan una vez
    // que un snapshot confirma que el preset llegó al motor (clase correcta y
    // confianza alta). Sin esto, snapshots anteriores al preset podrían
    // completar la ronda instantáneamente. Es determinista: todos los clientes
    // ven los mismos snapshots y arman la ronda al unísono.
    if ((roundKey === 'fool' || roundKey === 'surgeon') && !this.ready) {
      if (classIndex === this.startClass && Number.isFinite(confidence) && confidence >= FOOL_TARGET) {
        this.ready = true;
      } else {
        this.metric = 'Preparando la vocal de partida…';
        this._emit();
        return;
      }
    }

    switch (roundKey) {
      case 'fool': {
        const pct = Number.isFinite(confidence) ? Math.round(confidence * 100) : 0;
        this.metric = `Confianza actual: ${pct} % · meta < 70 %`;
        const fooled =
          Number.isFinite(confidence) &&
          (confidence < FOOL_TARGET || (classIndex != null && classIndex !== this.startClass));
        if (fooled) {
          this.metric = `¡IA engañada! confianza ${pct} %`;
          this._advance();
        }
        break;
      }
      case 'surgeon': {
        this.lesionedPeak = Math.max(this.lesionedPeak, lesioned);
        const confused =
          classIndex != null &&
          (classIndex !== this.startClass ||
            (Number.isFinite(confidence) && confidence < CONFUSION_CONFIDENCE));
        this.metric = `Neuronas apagadas: ${lesioned}/10 · la red sigue viva`;
        if (confused || lesioned >= MAX_LESIONS_ROUND2) {
          const survivors = 10 - lesioned;
          this.survivorNote = confused
            ? `La red se confundió con ${lesioned} apagadas · sobrevivieron ${survivors}`
            : `¡Supertolerante! resistió ${lesioned} neuronas apagadas sin confundirse`;
          this.metric = this.survivorNote;
          this._advance();
        }
        break;
      }
      case 'rescue': {
        if (snapshot.is_training) {
          this.sawTraining = true;
          const acc = Number.isFinite(accuracy) ? Math.round(accuracy * 100) : 0;
          this.metric = `Entrenando en vivo… precisión ${acc} %`;
        } else if (this.sawTraining) {
          const acc = Number.isFinite(accuracy) ? Math.round(accuracy * 100) : 0;
          if (accuracy >= 0.99) {
            this.metric = `¡Rescatada! precisión ${acc} % tras el entrenamiento`;
            this._advance();
          } else {
            this.metric = `Precisión ${acc} % · presiona ENTRENAR otra vez para llegar al 100 %`;
            this.sawTraining = false;
          }
        } else {
          this.metric = 'Memoria borrada · pulsa ENTRENAR para rescatarla';
        }
        break;
      }
      default:
        break;
    }
    this._emit();
  }

  state() {
    const round = GAME_ROUNDS[Math.min(this.round, GAME_ROUNDS.length - 1)];
    return {
      active: this.active,
      finished: this.finished,
      round: this.round,
      total: GAME_ROUNDS.length,
      stars: this.stars,
      icon: round.icon,
      title: this.finished ? '🏆 ¡Desafío completado!' : round.title,
      instruction: this.finished
        ? 'El cerebro Rust fue engañado, operado y rescatado en vivo'
        : round.instruction,
      short: round.short,
      metric: this.metric,
    };
  }

  _emit(force = false) {
    const s = this.state();
    const key = `${s.active}|${s.round}|${s.stars}|${s.finished}|${s.metric}`;
    if (!force && key === this._emitted) return;
    this._emitted = key;
    this.onUpdate?.(s);
  }
}
