import { nearestPrototype, pixelsFromSnapshot } from './protocol.js';

/**
 * Owns the local 5×5 draft, preset/noise behaviour and optimistic UI updates.
 * Every commit sends an `infer` command; snapshots keep both clients in sync.
 */
export class GridController {
  constructor({ client, onChange }) {
    this.client = client;
    this.onChange = onChange;
    this.pixels = new Array(25).fill(0);
    this.lastVocal = null;
    this.noise = 0;
    this.dirty = false;
  }

  sync(snapshot) {
    // While the user is drawing, keep the local draft; the server snapshot
    // that answers `infer` arrives after `commit()` clears `dirty`.
    if (this.dirty) return;

    this.pixels = pixelsFromSnapshot(snapshot.pixels);

    if (snapshot.noise_bits > 0) {
      const near = nearestPrototype(this.pixels);
      this.lastVocal = near.index;
      this.noise = snapshot.noise_bits;
    } else {
      const near = nearestPrototype(this.pixels);
      if (near.distance === 0) {
        this.lastVocal = near.index;
        this.noise = 0;
      } else {
        this.lastVocal = null;
        this.noise = 0;
      }
    }

    this.onChange?.(this.pixels.slice());
  }

  setPixel(index, value) {
    if (index < 0 || index >= 25) return;
    this.pixels[index] = value ? 1 : 0;
    this.dirty = true;
    this.lastVocal = null;
    this.noise = 0;
    this.onChange?.(this.pixels.slice());
  }

  toggle(index) {
    this.setPixel(index, !this.pixels[index]);
  }

  commit() {
    this.dirty = false;
    return this.client.send({ type: 'infer', pixels: this.pixels.slice() });
  }

  preset(vocal) {
    this.lastVocal = vocal;
    this.noise = 0;
    this.dirty = false;
    return this.client.send({
      type: 'preset',
      vocal,
      noise_bits: 0,
      auto_step: false,
    });
  }

  /** +N noise: preset-based when possible, random flips for free drawing. */
  noiseBits(amount) {
    if (this.lastVocal !== null) {
      this.noise = Math.min(25, this.noise + amount);
      return this.client.send({
        type: 'preset',
        vocal: this.lastVocal,
        noise_bits: this.noise,
        auto_step: false,
      });
    }

    const next = this.pixels.slice();
    const indexes = Array.from({ length: 25 }, (_, i) => i);
    for (let i = indexes.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [indexes[i], indexes[j]] = [indexes[j], indexes[i]];
    }
    const flips = Math.min(amount, 25);
    for (let k = 0; k < flips; k += 1) {
      const i = indexes[k];
      next[i] = next[i] ? 0 : 1;
    }
    this.pixels = next;
    this.dirty = true;
    this.lastVocal = null;
    this.noise = 0;
    this.onChange?.(next.slice());
    return this.commit();
  }

  clear() {
    this.pixels = new Array(25).fill(0);
    this.dirty = true;
    this.lastVocal = null;
    this.noise = 0;
    this.onChange?.(this.pixels.slice());
    return this.commit();
  }
}
