// Stylized Meta Quest 3 Touch Plus controllers drawn with Three.js primitives,
// plus a pulsing neon ring that points at the exact button of the current
// mission step. Fully offline: no XRControllerModelFactory GLB profile fetch.

import * as THREE from 'three';

const HAND_DEFAULT = ['left', 'right'];

const COLORS = {
  body: 0x0d1530,
  bodyEdge: 0x1c2a55,
  cyan: 0x00d4ff,
  purple: 0xa855f7,
  orange: 0xf97316,
  white: 0xffffff,
};

function makeLabelTexture(text, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 96);
  ctx.fillStyle = 'rgba(7, 11, 30, 0.88)';
  ctx.beginPath();
  const r = 26;
  ctx.moveTo(8 + r, 12);
  ctx.arcTo(248, 12, 248, 84, r);
  ctx.arcTo(248, 84, 8, 84, r);
  ctx.arcTo(8, 84, 8, 12, r);
  ctx.arcTo(8, 12, 248, 12, r);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = '800 46px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 51);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeLabel(text, color, width = 0.062) {
  const material = new THREE.SpriteMaterial({
    map: makeLabelTexture(text, color),
    transparent: true,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(width, width * (96 / 256), 1);
  sprite.renderOrder = 40;
  return sprite;
}

function addRing(parent, { radius = 0.012, tube = 0.0026, position, rotation, color }) {
  const mesh = new THREE.Mesh(
    new THREE.TorusGeometry(radius, tube, 8, 28),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
    }),
  );
  mesh.position.copy(position);
  if (rotation) mesh.rotation.set(rotation.x || 0, rotation.y || 0, rotation.z || 0);
  mesh.renderOrder = 30;
  parent.add(mesh);
  return mesh;
}

export class ControllerGuide {
  constructor({ renderer, scene }) {
    this.renderer = renderer;
    this.scene = scene;
    this.entries = [];
    this.highlights = [];
    this.time = 0;
  }

  add(index) {
    const controller = this.renderer.xr.getController(index);
    const grip = this.renderer.xr.getControllerGrip(index);

    const entry = {
      index,
      controller,
      grip,
      hand: HAND_DEFAULT[index] || 'right',
      inputSource: null,
      gamepad: null,
      triggerValue: 0,
      squeezeValue: 0,
      prev: Object.create(null),
      rings: [],
      labels: [],
      parts: {},
    };

    const model = new THREE.Group();
    grip.add(model);
    entry.model = model;

    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: COLORS.body,
      roughness: 0.34,
      metalness: 0.62,
      emissive: 0x071530,
      emissiveIntensity: 0.55,
    });
    const edgeMaterial = new THREE.MeshStandardMaterial({
      color: COLORS.bodyEdge,
      roughness: 0.4,
      metalness: 0.5,
      emissive: 0x0a1a44,
      emissiveIntensity: 0.7,
    });

    // Handle + tracking head.
    const handle = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.019, 0.062, 6, 14),
      bodyMaterial,
    );
    handle.rotation.x = Math.PI / 2;
    handle.position.set(0, -0.004, 0.012);
    model.add(handle);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.014, 0.058), edgeMaterial);
    head.position.set(0, 0.016, -0.038);
    model.add(head);

    const face = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.004, 0.05), bodyMaterial);
    face.position.set(0, 0.024, -0.04);
    model.add(face);

    // Thumbstick.
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0085, 0.0095, 0.008, 18),
      new THREE.MeshStandardMaterial({
        color: 0x1b2648,
        roughness: 0.5,
        metalness: 0.35,
        emissive: 0x00d4ff,
        emissiveIntensity: 0.12,
      }),
    );
    stick.position.set(0, 0.03, -0.016);
    model.add(stick);

    // Trigger (index finger).
    const trigger = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.011, 0.024),
      new THREE.MeshStandardMaterial({
        color: 0x12213f,
        roughness: 0.45,
        metalness: 0.4,
        emissive: COLORS.cyan,
        emissiveIntensity: 0.35,
      }),
    );
    trigger.position.set(0, -0.013, -0.075);
    model.add(trigger);
    entry.parts.trigger = trigger;
    entry.triggerBase = trigger.position.clone();

    // Squeeze (grip) button on the handle side.
    const squeeze = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.03, 0.042),
      new THREE.MeshStandardMaterial({
        color: 0x17224a,
        roughness: 0.5,
        metalness: 0.35,
        emissive: COLORS.orange,
        emissiveIntensity: 0.3,
      }),
    );
    squeeze.position.set(0.024, -0.004, -0.026);
    model.add(squeeze);
    entry.parts.squeeze = squeeze;
    entry.squeezeBase = squeeze.position.clone();

    // Primary/secondary face buttons (A/B right, X/Y left).
    const buttonPositions = [
      { key: 'primary', x: -0.0085, z: -0.052, color: COLORS.cyan },
      { key: 'secondary', x: 0.0085, z: -0.03, color: COLORS.purple },
    ];
    for (const def of buttonPositions) {
      const button = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0072, 0.0078, 0.005, 18),
        new THREE.MeshStandardMaterial({
          color: 0x101a38,
          roughness: 0.4,
          metalness: 0.4,
          emissive: def.color,
          emissiveIntensity: 0.35,
        }),
      );
      button.position.set(def.x, 0.028, def.z);
      model.add(button);
      entry.parts[def.key] = button;
    }

    // Neon guides: trigger, grip, primary, secondary.
    const rings = [
      {
        button: 'trigger',
        color: COLORS.cyan,
        radius: 0.017,
        position: new THREE.Vector3(0, -0.013, -0.089),
      },
      {
        button: 'grip',
        color: COLORS.orange,
        radius: 0.019,
        position: new THREE.Vector3(0.03, -0.004, -0.03),
        rotation: { y: Math.PI / 2 },
      },
      {
        button: 'primary',
        color: COLORS.cyan,
        radius: 0.011,
        position: new THREE.Vector3(-0.0085, 0.034, -0.052),
        rotation: { x: Math.PI / 2 },
      },
      {
        button: 'secondary',
        color: COLORS.purple,
        radius: 0.011,
        position: new THREE.Vector3(0.0085, 0.034, -0.03),
        rotation: { x: Math.PI / 2 },
      },
    ];
    for (const def of rings) {
      const ring = addRing(model, {
        radius: def.radius,
        tube: 0.0026,
        position: def.position,
        rotation: def.rotation,
        color: def.color,
      });
      ring.userData.button = def.button;
      ring.userData.baseOpacity = 0;
      entry.rings.push(ring);
    }

    // Labels: trigger/grip always listed, face buttons flip with handedness.
    const triggerLabel = makeLabel('GATILLO', '#00D4FF', 0.085);
    triggerLabel.material.opacity = 0.42;
    triggerLabel.position.set(0, -0.052, -0.085);
    model.add(triggerLabel);
    const gripLabel = makeLabel('GRIP', '#F97316', 0.06);
    gripLabel.material.opacity = 0.42;
    gripLabel.position.set(0.058, -0.004, -0.028);
    model.add(gripLabel);

    const primaryLabel = makeLabel('A', '#00D4FF', 0.034);
    primaryLabel.material.opacity = 0.28;
    primaryLabel.position.set(-0.0085, 0.058, -0.052);
    model.add(primaryLabel);
    const secondaryLabel = makeLabel('B', '#A855F7', 0.034);
    secondaryLabel.material.opacity = 0.28;
    secondaryLabel.position.set(0.0085, 0.058, -0.03);
    model.add(secondaryLabel);

    entry.labels.push(
      { sprite: triggerLabel, hand: 'both', button: 'trigger' },
      { sprite: gripLabel, hand: 'both', button: 'grip' },
      { sprite: primaryLabel, hand: 'right', button: 'primary' },
      { sprite: secondaryLabel, hand: 'right', button: 'secondary' },
    );

    controller.addEventListener('connected', (event) => {
      const data = event.data;
      entry.inputSource = data;
      entry.gamepad = data?.gamepad || null;
      entry.hand = data?.handedness === 'right' || data?.handedness === 'left'
        ? data.handedness
        : HAND_DEFAULT[index] || 'right';
      entry.prev = Object.create(null);
      this.refreshLabels(entry);
    });

    controller.addEventListener('disconnected', () => {
      entry.inputSource = null;
      entry.gamepad = null;
      entry.prev = Object.create(null);
    });

    this.scene.add(controller);
    this.scene.add(grip);
    this.refreshLabels(entry);
    this.entries.push(entry);
    return entry;
  }

  refreshLabels(entry) {
    const isRight = entry.hand === 'right';
    for (const label of entry.labels) {
      if (label.button === 'primary' || label.button === 'secondary') {
        label.hand = entry.hand;
        const text = label.button === 'primary' ? (isRight ? 'A' : 'X') : isRight ? 'B' : 'Y';
        const color = label.button === 'primary' ? '#00D4FF' : '#A855F7';
        label.sprite.material.map?.dispose();
        label.sprite.material.map = makeLabelTexture(text, color);
        label.sprite.material.needsUpdate = true;
      }
    }
  }

  setHighlights(highlights) {
    this.highlights = Array.isArray(highlights) ? highlights.filter(Boolean) : [];
  }

  matches(entry, button) {
    for (const highlight of this.highlights) {
      if (highlight.hand !== 'both' && highlight.hand !== entry.hand) continue;
      if (highlight.button === button) return true;
      if (button === 'primary') {
        if (entry.hand === 'right' && highlight.button === 'A') return true;
        if (entry.hand === 'left' && highlight.button === 'X') return true;
      }
      if (button === 'secondary') {
        if (entry.hand === 'right' && highlight.button === 'B') return true;
        if (entry.hand === 'left' && highlight.button === 'Y') return true;
      }
    }
    return false;
  }

  animate(dt) {
    this.time += dt;
    const pulse = 0.55 + 0.45 * Math.sin(this.time * 6.2);

    for (const entry of this.entries) {
      const trigger = entry.parts.trigger;
      if (trigger) {
        trigger.position.z =
          entry.triggerBase.z + Math.min(1, entry.triggerValue) * 0.007;
        trigger.material.emissiveIntensity = 0.35 + entry.triggerValue * 1.6;
      }
      const squeeze = entry.parts.squeeze;
      if (squeeze) {
        const sign = entry.hand === 'left' ? -1 : 1;
        squeeze.position.x =
          entry.squeezeBase.x + Math.min(1, entry.squeezeValue) * 0.003 * sign;
        squeeze.material.emissiveIntensity = 0.3 + entry.squeezeValue * 1.8;
      }

      for (const ring of entry.rings) {
        const active = this.matches(entry, ring.userData.button);
        const target = active ? pulse : 0;
        ring.material.opacity += (target - ring.material.opacity) * Math.min(1, dt * 14);
        const scale = active ? 1 + 0.16 * (pulse - 0.5) : 1;
        ring.scale.setScalar(scale);
      }

      for (const label of entry.labels) {
        const isFace = label.button === 'primary' || label.button === 'secondary';
        const active = this.matches(entry, label.button);
        const handMismatch = isFace && label.hand !== entry.hand;
        const target = active && !handMismatch ? 1 : isFace ? 0.28 : 0.42;
        label.sprite.material.opacity +=
          (target - label.sprite.material.opacity) * Math.min(1, dt * 10);
      }
    }
  }

  pulseHand(hand, intensity = 0.4, duration = 24) {
    for (const entry of this.entries) {
      if (hand !== 'both' && entry.hand !== hand) continue;
      const gamepad = entry.inputSource?.gamepad || entry.gamepad;
      const actuators = gamepad?.hapticActuators;
      if (!actuators) continue;
      const list = Array.isArray(actuators) ? actuators : [actuators];
      for (const actuator of list) {
        if (!actuator || typeof actuator.pulse !== 'function') continue;
        try {
          actuator.pulse(intensity, duration);
        } catch {
          /* Some runtimes reject overlapping pulses; ignore. */
        }
      }
    }
  }

  getEntry(hand) {
    return this.entries.find((entry) => entry.hand === hand) || null;
  }

  readEdges(entry) {
    const buttons = entry.gamepad?.buttons || [];
    const edges = Object.create(null);
    const slots = [
      ['trigger', 0],
      ['grip', 1],
      ['stick', 3],
      ['primary', 4],
      ['secondary', 5],
    ];
    for (const [name, index] of slots) {
      const pressed = !!buttons[index]?.pressed;
      const was = !!entry.prev[name];
      if (pressed && !was) edges[`${name}Down`] = true;
      if (!pressed && was) edges[`${name}Up`] = true;
      entry.prev[name] = pressed;
    }
    entry.triggerValue = Number(buttons[0]?.value || 0);
    entry.squeezeValue = Number(buttons[1]?.value || 0);
    entry.stick = {
      x: Number(entry.gamepad?.axes?.[2] || 0),
      y: Number(entry.gamepad?.axes?.[3] || 0),
    };
    return edges;
  }
}
