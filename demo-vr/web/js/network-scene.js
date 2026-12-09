// Shared Three.js scene for monitor.html (TV) and vr.html (Meta Quest 3).
// Everything is driven by real Rust snapshots; no client-side network synthesis.
// Visual system: glass & glow, cyan = forward, orange = backprop, red = lesion,
// purple = output layer.

import * as THREE from 'three';
import { LABELS, clamp, pixelsFromSnapshot } from './protocol.js';
import { PALETTE } from './theme.js';

const LAYOUTS = {
  monitor: {
    input: { x: -6.1, y: 0, z: 0.9, step: 0.46, size: 0.19 },
    hidden: { x: 0, y: 0, z: 0, step: 0.52, radius: 0.17 },
    output: { x: 6.1, y: 0, z: -0.9, step: 1.03, radius: 0.28 },
    bars: { w: 0.24, d: 0.14, maxH: 1.5, gap: 0.13 },
    pulseSize: 0.085,
    outputLabelOffset: 0.68,
    outputLabelScale: 0.66,
    titleScale: [1.7, 0.42],
    xray: { cell: 0.085, gap: 0.013, lift: 0.62, labelScale: 1.55 },
    hud: false,
  },
  vr: {
    input: { x: -1.0, y: 1.4, z: -1.7, step: 0.115, size: 0.09 },
    hidden: { x: 0, y: 1.4, z: -1.8, step: 0.105, radius: 0.05 },
    output: { x: 1.02, y: 1.4, z: -1.9, step: 0.185, radius: 0.082 },
    bars: { w: 0.05, d: 0.038, maxH: 0.26, gap: 0.028 },
    pulseSize: 0.021,
    outputLabelOffset: 0.185,
    outputLabelScale: 0.165,
    titleScale: [0.3, 0.075],
    xray: { cell: 0.0132, gap: 0.0022, lift: 0.135, labelScale: 0.34 },
    hud: true,
  },
};

const EXPERIMENT_DEFS = [
  { preset: 'slow', alpha: 0.05, label: '🐢 LENTO', color: '#00D4FF' },
  { preset: 'optimal', alpha: 0.5, label: '🎯 ÓPTIMO', color: '#A855F7' },
  { preset: 'chaotic', alpha: 3.5, label: '🌪️ CAÓTICO', color: '#F97316' },
];

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export class NetworkScene {
  constructor({ mode = 'monitor', scene, camera, renderer, onAction, onHoverChange }) {
    this.mode = mode;
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.onAction = onAction;
    this.onHoverChange = onHoverChange;
    this.layout = LAYOUTS[mode];

    this.time = 0;
    this.snapshot = null;
    this.weights = null;
    this._pixels = new Array(25).fill(0);
    this._lesioned = new Set();
    this._lastPhase = null;
    this._lastSeq = null;
    this._lastTrainingPulseAt = -1;
    this._winnerIndex = null;
    this._hoverKey = null;
    this._grabbed = null;
    this._queuedWaves = [];
    this._flowClock = 0;
    this._flowDir = false;
    this._idlePulseAt = 0;
    this.celebrations = [];

    this.mission = {
      step: 1,
      total: 4,
      instruction: '',
      hint: '',
      complete: false,
    };
    this._toast = { text: '', color: '#00D4FF', until: 0 };

    this.hoveredPixel = -1;
    this.hoveredHidden = -1;
    this.hoveredButton = null;

    this.inputPos = [];
    this.hiddenPos = [];
    this.outputPos = [];
    this._outputScale = new Array(5).fill(1);

    this.pulses = [];
    this.pulseCursor = 0;
    this.interactives = [];
    this.buttons = [];
    this.connectionMeta = [];

    this._inspected = null;
    this._xrayDirty = true;
    this._xrayLastPaint = -1;

    this._dummy = new THREE.Object3D();
    this._tmpVec = new THREE.Vector3();
    this._tmpVec2 = new THREE.Vector3();
    this._q1 = new THREE.Quaternion();
    this._q2 = new THREE.Quaternion();
    this._cyan = new THREE.Color(PALETTE.cyan);
    this._indigo = new THREE.Color(PALETTE.indigo);
    this._purple = new THREE.Color(PALETTE.purple);
    this._orange = new THREE.Color(PALETTE.orange);
    this._red = new THREE.Color(PALETTE.red);
    this._white = new THREE.Color(PALETTE.white);
    this._dark = new THREE.Color(PALETTE.dark);

    this._build();
  }

  // ---------------------------------------------------------------------
  // Build
  // ---------------------------------------------------------------------

  _build() {
    this.group = new THREE.Group();
    this.scene.add(this.group);

    // Everything that moves with the hologram (network, labels, pulses) lives
    // in this subgroup; the HUD and the alpha panel stay fixed.
    this.hologram = new THREE.Group();
    this.group.add(this.hologram);

    this._buildLights();
    this._buildPositions();
    this._buildEnvironment();
    this._buildInputs();
    this._buildHidden();
    this._buildOutputs();
    this._buildConnections();
    this._buildPulses();
    this._buildLabels();
    this._buildXray();
    if (this.mode === 'vr') {
      this._buildAlphaPanel();
      this._buildHud();
      this._buildHintCard();
    }
  }

  _buildLights() {
    const hemi = new THREE.HemisphereLight(0x9fb4ff, 0x070b1e, 1.25);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 1.35);
    key.position.set(4, 7, 9);
    this.scene.add(key);
    const rim = new THREE.PointLight(PALETTE.purple, 16, 20, 2);
    rim.position.set(0, 2.2, -4);
    this.scene.add(rim);
    const cyanRim = new THREE.PointLight(PALETTE.cyan, 9, 16, 2);
    cyanRim.position.set(-5.5, 1.4, -3);
    this.scene.add(cyanRim);
    // Warm amber fill: obsidian-space mood instead of flat blue.
    const amber = new THREE.PointLight(0xf5a524, 7, 18, 2);
    amber.position.set(4.5, 0.6, -2.2);
    this.scene.add(amber);
  }

  _buildPositions() {
    const { input, hidden, output } = this.layout;

    for (let row = 0; row < 5; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        this.inputPos.push(
          new THREE.Vector3(
            input.x + (col - 2) * input.step,
            input.y + (2 - row) * input.step,
            input.z,
          ),
        );
      }
    }

    for (let i = 0; i < 10; i += 1) {
      this.hiddenPos.push(
        new THREE.Vector3(hidden.x, hidden.y + (4.5 - i) * hidden.step, hidden.z),
      );
    }

    for (let i = 0; i < 5; i += 1) {
      this.outputPos.push(
        new THREE.Vector3(output.x, output.y + (2 - i) * output.step, output.z),
      );
    }
  }

  _buildEnvironment() {
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 256;
    glowCanvas.height = 256;
    const ctx = glowCanvas.getContext('2d');
    const gradient = ctx.createRadialGradient(128, 128, 10, 128, 128, 128);
    gradient.addColorStop(0, 'rgba(0, 212, 255, 0.30)');
    gradient.addColorStop(0.45, 'rgba(99, 102, 241, 0.13)');
    gradient.addColorStop(1, 'rgba(7, 11, 30, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
    const glowTexture = new THREE.CanvasTexture(glowCanvas);
    glowTexture.colorSpace = THREE.SRGBColorSpace;
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        opacity: this.mode === 'vr' ? 0.5 : 0.65,
      }),
    );
    if (this.mode === 'vr') {
      glow.position.set(0, 1.55, -2.6);
      glow.scale.set(4.2, 4.2, 1);
    } else {
      glow.position.set(0, 0, -3.5);
      glow.scale.set(19, 19, 1);
    }
    this.group.add(glow);
    this.envGlow = glow;

    // --- Deep-obsidian space dust: multicolored amber/cyan/violet motes ---
    const vr = this.mode === 'vr';
    const count = vr ? 320 : 260;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const starTints = [
      new THREE.Color(0x9fd8ff), // icy cyan
      new THREE.Color(0xffd9a0), // warm amber
      new THREE.Color(0xc9a7ff), // soft violet
      new THREE.Color(0xffffff),
    ];
    const tintWeights = [0.42, 0.22, 0.2, 0.16];
    for (let i = 0; i < count; i += 1) {
      if (vr) {
        // Shell around the visitor so depth cues surround the hologram.
        const radius = 3.2 + Math.random() * 9;
        const theta = Math.random() * Math.PI * 2;
        const y = Math.random() * 7 - 1.4;
        positions[i * 3] = Math.cos(theta) * radius;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = Math.sin(theta) * radius - 1.6;
      } else {
        positions[i * 3] = (Math.random() - 0.5) * 32;
        positions[i * 3 + 1] = Math.random() * 11 - 4.5;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 15 - 2.5;
      }
      let pick = Math.random();
      let tint = starTints[3];
      for (let t = 0; t < tintWeights.length; t += 1) {
        if (pick < tintWeights[t]) {
          tint = starTints[t];
          break;
        }
        pick -= tintWeights[t];
      }
      const dimmer = 0.35 + Math.random() * 0.65;
      colors[i * 3] = tint.r * dimmer;
      colors[i * 3 + 1] = tint.g * dimmer;
      colors[i * 3 + 2] = tint.b * dimmer;
    }
    const starsGeo = new THREE.BufferGeometry();
    starsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starsGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.envStars = new THREE.Points(
      starsGeo,
      new THREE.PointsMaterial({
        size: vr ? 0.022 : 0.055,
        vertexColors: true,
        transparent: true,
        opacity: vr ? 0.5 : 0.34,
        depthWrite: false,
        toneMapped: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.group.add(this.envStars);

    // --- Soft nebulae: amber / violet / cyan depth behind the network ---
    this.nebulae = [];
    const nebulaDefs = vr
      ? [
          { color1: 'rgba(245, 165, 36, 0.20)', color2: 'rgba(245, 165, 36, 0)', pos: [3.4, 2.6, -6.5], scale: 7.5 },
          { color1: 'rgba(168, 85, 247, 0.22)', color2: 'rgba(168, 85, 247, 0)', pos: [-3.8, 1.2, -7.5], scale: 8.5 },
          { color1: 'rgba(0, 212, 255, 0.16)', color2: 'rgba(0, 212, 255, 0)', pos: [0.4, 4.4, -9], scale: 10 },
        ]
      : [
          { color1: 'rgba(245, 165, 36, 0.16)', color2: 'rgba(245, 165, 36, 0)', pos: [10.5, 4.4, -9], scale: 15 },
          { color1: 'rgba(168, 85, 247, 0.18)', color2: 'rgba(168, 85, 247, 0)', pos: [-11, 1.6, -10], scale: 17 },
          { color1: 'rgba(0, 212, 255, 0.12)', color2: 'rgba(0, 212, 255, 0)', pos: [0, 6.5, -12], scale: 20 },
        ];
    for (const def of nebulaDefs) {
      const nebCanvas = document.createElement('canvas');
      nebCanvas.width = 128;
      nebCanvas.height = 128;
      const nctx = nebCanvas.getContext('2d');
      const nebGradient = nctx.createRadialGradient(64, 64, 4, 64, 64, 64);
      nebGradient.addColorStop(0, def.color1);
      nebGradient.addColorStop(1, def.color2);
      nctx.fillStyle = nebGradient;
      nctx.fillRect(0, 0, 128, 128);
      const nebTexture = new THREE.CanvasTexture(nebCanvas);
      nebTexture.colorSpace = THREE.SRGBColorSpace;
      const nebula = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: nebTexture,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
          opacity: 0.9,
        }),
      );
      nebula.position.set(def.pos[0], def.pos[1], def.pos[2]);
      nebula.scale.set(def.scale, def.scale, 1);
      nebula.userData.baseOpacity = 0.9;
      nebula.userData.phase = Math.random() * Math.PI * 2;
      this.group.add(nebula);
      this.nebulae.push(nebula);
    }

    if (this.mode === 'monitor') {
      const grid = new THREE.GridHelper(36, 36, 0x1e2a55, 0x101a38);
      grid.position.y = -3.7;
      grid.material.transparent = true;
      grid.material.opacity = 0.24;
      grid.material.depthWrite = false;
      this.group.add(grid);
    } else {
      this._buildFloor();
    }
  }

  _buildFloor() {
    this.floorGroup = new THREE.Group();
    this.group.add(this.floorGroup);

    const radials = [];
    const spokes = 16;
    const inner = 0.34;
    const outer = 3.4;
    for (let i = 0; i < spokes; i += 1) {
      const angle = (i / spokes) * Math.PI * 2;
      radials.push(
        Math.cos(angle) * inner,
        0,
        Math.sin(angle) * inner,
        Math.cos(angle) * outer,
        0,
        Math.sin(angle) * outer,
      );
    }
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(radials, 3));
    const gridMat = new THREE.LineBasicMaterial({
      color: PALETTE.cyan,
      transparent: true,
      opacity: 0.13,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const grid = new THREE.LineSegments(gridGeo, gridMat);
    grid.position.set(0, 0.005, -1.55);
    this.floorGroup.add(grid);

    for (const [index, radius] of [0.55, 1.05, 1.7, 2.5, 3.4].entries()) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(radius - 0.006, radius + 0.006, 128),
        new THREE.MeshBasicMaterial({
          color: index % 2 === 0 ? PALETTE.cyan : PALETTE.indigo,
          transparent: true,
          opacity: 0.16 - index * 0.02,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.006 + index * 0.0005, -1.55);
      this.floorGroup.add(ring);
    }

    const core = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 64),
      new THREE.MeshBasicMaterial({
        color: 0x061024,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    core.rotation.x = -Math.PI / 2;
    core.position.set(0, 0.004, -1.55);
    this.floorGroup.add(core);

    // Holographic scanner arc sweeping the platform (rotates in animate()).
    this.scannerRing = new THREE.Mesh(
      new THREE.RingGeometry(2.02, 2.09, 96, 1, 0, Math.PI * 0.42),
      new THREE.MeshBasicMaterial({
        color: 0xf5a524,
        transparent: true,
        opacity: 0.3,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.scannerRing.rotation.x = -Math.PI / 2;
    this.scannerRing.position.set(0, 0.008, -1.55);
    this.floorGroup.add(this.scannerRing);
  }

  _buildInputs() {
    const { input } = this.layout;
    const geometry = new THREE.BoxGeometry(input.size, input.size, input.size);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.32,
      metalness: 0.2,
      emissive: 0x001522,
      emissiveIntensity: 0.9,
    });
    const mesh = new THREE.InstancedMesh(geometry, material, 25);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.userData.kind = 'pixel';
    for (let i = 0; i < 25; i += 1) {
      this._dummy.position.copy(this.inputPos[i]);
      this._dummy.rotation.set(0, 0, 0);
      this._dummy.scale.setScalar(1);
      this._dummy.updateMatrix();
      mesh.setMatrixAt(i, this._dummy.matrix);
      mesh.setColorAt(i, this._dark);
    }
    mesh.instanceColor.needsUpdate = true;
    this.inputMesh = mesh;
    this.hologram.add(mesh);
    this.interactives.push(mesh);
  }

  _buildHidden() {
    const { hidden } = this.layout;
    const geometry = new THREE.SphereGeometry(hidden.radius, 18, 12);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.2,
      emissive: 0x140a2e,
      emissiveIntensity: 0.9,
    });
    const mesh = new THREE.InstancedMesh(geometry, material, 10);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.userData.kind = 'hidden';
    for (let i = 0; i < 10; i += 1) {
      this._dummy.position.copy(this.hiddenPos[i]);
      this._dummy.scale.setScalar(1);
      this._dummy.updateMatrix();
      mesh.setMatrixAt(i, this._dummy.matrix);
      mesh.setColorAt(i, this._indigo);
    }
    mesh.instanceColor.needsUpdate = true;
    this.hiddenMesh = mesh;
    this.hologram.add(mesh);
    this.interactives.push(mesh);

    // Broken neon rings, one per hidden neuron, only visible when lesioned.
    this.lesionRings = [];
    const ringGeo = new THREE.TorusGeometry(
      hidden.radius * 1.5,
      hidden.radius * 0.085,
      8,
      42,
      Math.PI * 1.45,
    );
    for (let i = 0; i < 10; i += 1) {
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: PALETTE.red,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      ring.position.copy(this.hiddenPos[i]);
      ring.visible = false;
      ring.renderOrder = 4;
      this.hologram.add(ring);
      this.lesionRings.push(ring);
    }
  }

  _buildOutputs() {
    const { output, bars } = this.layout;
    const geometry = new THREE.SphereGeometry(output.radius, 20, 14);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.25,
      metalness: 0.22,
      emissive: 0x1a0a2c,
      emissiveIntensity: 0.95,
    });
    const mesh = new THREE.InstancedMesh(geometry, material, 5);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    for (let i = 0; i < 5; i += 1) {
      this._dummy.position.copy(this.outputPos[i]);
      this._dummy.scale.setScalar(1);
      this._dummy.updateMatrix();
      mesh.setMatrixAt(i, this._dummy.matrix);
      mesh.setColorAt(i, this._purple);
    }
    mesh.instanceColor.needsUpdate = true;
    this.outputMesh = mesh;
    this.hologram.add(mesh);

    const barGeo = new THREE.BoxGeometry(1, 1, 1);
    const barMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
      toneMapped: false,
      depthWrite: false,
    });
    const barMesh = new THREE.InstancedMesh(barGeo, barMat, 5);
    barMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    barMesh.frustumCulled = false;
    this.barMesh = barMesh;
    this.hologram.add(barMesh);

    const backMat = new THREE.MeshBasicMaterial({
      color: 0x1e2a55,
      transparent: true,
      opacity: 0.36,
      toneMapped: false,
      depthWrite: false,
    });
    const backMesh = new THREE.InstancedMesh(barGeo, backMat, 5);
    backMesh.frustumCulled = false;
    for (let i = 0; i < 5; i += 1) {
      this._dummy.position.set(
        output.x,
        output.y + (2 - i) * output.step + output.radius + bars.gap + bars.maxH / 2,
        output.z,
      );
      this._dummy.scale.set(bars.w, bars.maxH, bars.d);
      this._dummy.updateMatrix();
      backMesh.setMatrixAt(i, this._dummy.matrix);
    }
    this.hologram.add(backMesh);
    this.barBackMesh = backMesh;

    // Winner crown (a soft halo around the winning output neuron).
    this.winnerCrown = new THREE.Mesh(
      new THREE.TorusGeometry(output.radius * 1.32, output.radius * 0.045, 8, 56),
      new THREE.MeshBasicMaterial({
        color: PALETTE.white,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.winnerCrown.visible = false;
    this.hologram.add(this.winnerCrown);

    this._updateOutputBars(new Array(5).fill(0), null);
  }

  _buildConnections() {
    const positions = [];
    const colors = [];
    this.connectionMeta = [];

    for (let to = 0; to < 10; to += 1) {
      for (let from = 0; from < 25; from += 1) {
        const a = this.inputPos[from];
        const b = this.hiddenPos[to];
        positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
        colors.push(0.02, 0.05, 0.09, 0.02, 0.05, 0.09);
        this.connectionMeta.push({ layer: 0, from, to, fromPos: a, toPos: b });
      }
    }
    for (let to = 0; to < 5; to += 1) {
      for (let from = 0; from < 10; from += 1) {
        const a = this.hiddenPos[from];
        const b = this.outputPos[to];
        positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
        colors.push(0.02, 0.05, 0.09, 0.02, 0.05, 0.09);
        this.connectionMeta.push({ layer: 1, from, to, fromPos: a, toPos: b });
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const material = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.connectionGeometry = geometry;
    this.connectionMaterial = material;
    this.connectionLines = new THREE.LineSegments(geometry, material);
    this.connectionLines.frustumCulled = false;
    this.hologram.add(this.connectionLines);
  }

  _buildPulses() {
    const geometry = new THREE.SphereGeometry(1, 8, 6);
    const material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const poolSize = 160;
    const mesh = new THREE.InstancedMesh(geometry, material, poolSize);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < poolSize; i += 1) {
      mesh.setMatrixAt(i, zero);
      mesh.setColorAt(i, this._cyan);
    }
    mesh.instanceColor.needsUpdate = true;
    this.pulseMesh = mesh;
    this.hologram.add(mesh);

    for (let i = 0; i < poolSize; i += 1) {
      this.pulses.push({
        active: false,
        from: new THREE.Vector3(),
        to: new THREE.Vector3(),
        t: 0,
        speed: 1.6,
        size: this.layout.pulseSize,
        color: new THREE.Color(),
      });
    }
  }

  _buildLabels() {
    const { input, hidden, output } = this.layout;
    const titleYInput = input.y + 2 * input.step + input.size / 2 + (this.mode === 'vr' ? 0.15 : 0.42);
    const titleYHidden =
      hidden.y + 4.5 * hidden.step + hidden.radius + (this.mode === 'vr' ? 0.12 : 0.42);
    const titleYOutput =
      output.y - 2 * output.step - output.radius - (this.mode === 'vr' ? 0.13 : 0.48);

    this._makeLabel('ENTRADA 5×5', new THREE.Vector3(input.x, titleYInput, input.z), {
      scale: this.layout.titleScale[0],
      fontSize: 60,
      color: '#8FA2CC',
    });
    this._makeLabel('OCULTA 10', new THREE.Vector3(hidden.x, titleYHidden, hidden.z), {
      scale: this.layout.titleScale[0],
      fontSize: 60,
      color: '#8FA2CC',
    });
    this._makeLabel('SALIDA 5', new THREE.Vector3(output.x, titleYOutput, output.z), {
      scale: this.layout.titleScale[0],
      fontSize: 60,
      color: '#8FA2CC',
    });

    for (let i = 0; i < 5; i += 1) {
      const pos = this.outputPos[i].clone();
      pos.x += this.layout.outputLabelOffset;
      this._makeLabel(LABELS[i], pos, {
        scale: this.layout.outputLabelScale,
        fontSize: 96,
        color: '#A855F7',
      });
    }
  }

  // ---------------------------------------------------------------------
  // X-ray hologram (mini 5×5 weights + equation)
  // ---------------------------------------------------------------------

  _buildXray() {
    const { xray } = this.layout;
    this.xrayGroup = new THREE.Group();
    this.xrayGroup.visible = false;
    this.hologram.add(this.xrayGroup);

    const cells = 25;
    const cellSize = xray.cell;
    const geometry = new THREE.BoxGeometry(cellSize, cellSize, cellSize * 0.42);
    const material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.InstancedMesh(geometry, material, cells);
    mesh.renderOrder = 32;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    for (let i = 0; i < cells; i += 1) {
      const row = Math.floor(i / 5);
      const col = i % 5;
      this._dummy.position.set(
        (col - 2) * (xray.cell + xray.gap),
        (2 - row) * (xray.cell + xray.gap),
        0.012,
      );
      this._dummy.rotation.set(0, 0, 0);
      this._dummy.scale.setScalar(1);
      this._dummy.updateMatrix();
      mesh.setMatrixAt(i, this._dummy.matrix);
      mesh.setColorAt(i, this._indigo);
    }
    mesh.instanceColor.needsUpdate = true;
    this.xrayMesh = mesh;
    this.xrayGroup.add(mesh);

    // Soft backing plate so the mini grid stays readable over the network.
    const backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(
        5 * xray.cell + 4 * xray.gap + xray.cell * 0.7,
        5 * xray.cell + 4 * xray.gap + xray.cell * 0.7,
      ),
      new THREE.MeshBasicMaterial({
        color: 0x070b1e,
        transparent: true,
        opacity: 0.72,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    backdrop.position.set(0, 0, -0.004);
    backdrop.renderOrder = 31;
    this.xrayGroup.add(backdrop);

    const labelWidth = xray.labelScale;
    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 640;
    labelCanvas.height = 168;
    this.xrayCanvas = labelCanvas;
    this.xrayCtx = labelCanvas.getContext('2d');
    const texture = new THREE.CanvasTexture(labelCanvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    this.xrayTexture = texture;
    this.xrayLabel = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
      }),
    );
    this.xrayLabel.scale.set(labelWidth, labelWidth * (168 / 640), 1);
    this.xrayLabel.position.set(
      0,
      (5 * xray.cell + 4 * xray.gap) / 2 + labelWidth * 0.16,
      0.01,
    );
    this.xrayLabel.renderOrder = 33;
    this.xrayGroup.add(this.xrayLabel);

    // Leader line from the neuron to the card.
    const leaderGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    this.xrayLeader = new THREE.Line(
      leaderGeo,
      new THREE.LineBasicMaterial({
        color: PALETTE.cyan,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.xrayLeader.frustumCulled = false;
    this.xrayGroup.add(this.xrayLeader);

    // Selection halo around the inspected neuron.
    this.xrayHalo = new THREE.Mesh(
      new THREE.TorusGeometry(this.layout.hidden.radius * 1.75, this.layout.hidden.radius * 0.1, 8, 48),
      new THREE.MeshBasicMaterial({
        color: PALETTE.cyan,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.xrayHalo.visible = false;
    this.hologram.add(this.xrayHalo);

    this._paintXray(null);
  }

  setInspected(index) {
    const next = Number.isInteger(index) && index >= 0 && index < 10 ? index : null;
    if (next === this._inspected) return;
    this._inspected = next;
    this._xrayDirty = true;
    this._xrayLastPaint = -1;
    this.xrayGroup.visible = next !== null;
    this.xrayHalo.visible = next !== null;
    if (next !== null) {
      this.xrayGroup.scale.setScalar(this.mode === 'vr' ? 0.72 : 0.86);
      this._placeXray(next);
      this._refreshXray(true);
    }
  }

  getInspected() {
    return this._inspected;
  }

  _placeXray(index) {
    const { xray } = this.layout;
    const base = this.hiddenPos[index];
    if (!base) return;
    const isVr = this.mode === 'vr';
    const xShift = index <= 1 ? (isVr ? 0.24 : 1.38) : 0;
    const yShift = index <= 1 ? (isVr ? -0.02 : -0.1) : xray.lift;
    const zShift = isVr ? 0.14 : 0.42;
    this.xrayGroup.position.set(base.x + xShift, base.y + yShift, base.z + zShift);
    this.xrayHalo.position.copy(base);
    const leader = this.xrayLeader.geometry.getAttribute('position');
    leader.setXYZ(0, base.x, base.y + this.layout.hidden.radius, base.z);
    leader.setXYZ(
      1,
      base.x + xShift,
      base.y + yShift - (5 * xray.cell) / 2 - 0.01,
      base.z + zShift,
    );
    leader.needsUpdate = true;
  }

  _refreshXray(forcePaint = false) {
    if (!this.snapshot || this._inspected == null) return;
    const list = this.snapshot.hidden_inspect || [];
    const info = list.find((item) => item.index === this._inspected) || list[this._inspected];
    const field = Array.isArray(info?.receptive_field) ? info.receptive_field : [];
    const color = new THREE.Color();
    for (let i = 0; i < 25; i += 1) {
      const w = clamp(Number(field[i] ?? 0), -1, 1);
      const magnitude = Math.abs(w);
      if (magnitude < 0.02) {
        color.setHex(0x141c3a);
      } else if (w >= 0) {
        color.copy(this._cyan).multiplyScalar(0.16 + 0.84 * magnitude);
      } else {
        color.copy(this._orange).multiplyScalar(0.16 + 0.84 * magnitude);
      }
      this.xrayMesh.setColorAt(i, color);
    }
    this.xrayMesh.instanceColor.needsUpdate = true;

    const now = this.time;
    if (forcePaint || this._xrayDirty || now - this._xrayLastPaint > 0.22) {
      this._xrayLastPaint = now;
      this._xrayDirty = false;
      this._paintXray(info);
    }
  }

  _paintXray(info) {
    if (!this.xrayCtx) return;
    const ctx = this.xrayCtx;
    const w = this.xrayCanvas.width;
    const h = this.xrayCanvas.height;
    ctx.clearRect(0, 0, w, h);

    this._roundRect(ctx, 4, 4, w - 8, h - 8, 22);
    ctx.fillStyle = 'rgba(7, 11, 30, 0.86)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = info?.lesioned ? 'rgba(239, 68, 68, 0.9)' : 'rgba(0, 212, 255, 0.7)';
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const index = info?.index ?? this._inspected ?? 0;
    ctx.font = `800 26px ${FONT}`;
    ctx.fillStyle = info?.lesioned ? '#FCA5A5' : '#00D4FF';
    ctx.fillText(info?.lesioned ? `RAYOS X · h${index} · APAGADA` : `RAYOS X · h${index}`, 20, 27);

    const z = Number(info?.z_val ?? 0);
    const a = Number(info?.activation ?? 0);
    const top = info?.top_vowel ?? '—';
    ctx.font = `800 38px ${FONT}`;
    ctx.fillStyle = '#FFFFFF';
    const eq = `z=${z >= 0 ? '+' : ''}${z.toFixed(2)} → σ(z)=${a.toFixed(2)}`;
    ctx.fillText(eq, 20, 76);

    ctx.font = `700 30px ${FONT}`;
    ctx.fillStyle = '#F97316';
    ctx.fillText(`Impulsa: ${top}`, 20, 126);

    this.xrayTexture.needsUpdate = true;
  }

  // ---------------------------------------------------------------------
  // VR alpha experiment panel
  // ---------------------------------------------------------------------

  // Floating ergonomic control panel at waist height: big physical 3D buttons
  // that sink and glow when touched with the index fingertip, a pinch or the
  // controller trigger. Rows: vowels · actions · α experiments · navigation.
  _buildAlphaPanel() {
    this.alphaPanel = new THREE.Group();
    this.alphaPanel.position.set(0, 0.86, -1.42);
    this.alphaPanel.rotation.x = -0.38;
    this.group.add(this.alphaPanel);

    const PANEL_W = 0.94;
    const PANEL_H = 0.5;
    const backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(PANEL_W, PANEL_H),
      new THREE.MeshBasicMaterial({
        map: this._makeGlassTexture(1024, 520, 'CONTROL · RED NEURONAL RN'),
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    backdrop.position.z = -0.01;
    this.alphaPanel.add(backdrop);

    this.alphaButtons = [];

    const makeButton = ({ x, y, w, h, label, color, action, fontSize = 40 }) => {
      const button = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, 0.018),
        new THREE.MeshStandardMaterial({
          color: 0x101a38,
          roughness: 0.38,
          metalness: 0.24,
          emissive: new THREE.Color(color),
          emissiveIntensity: 0.08,
        }),
      );
      button.position.set(x, y, 0);
      button.userData.action = action;
      button.userData.label = label;
      button.userData.baseColor = new THREE.Color(0x101a38);
      button.userData.baseZ = 0;

      const labelMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w * 0.94, h * 0.72),
        new THREE.MeshBasicMaterial({
          map: this._makeTextTexture(label, {
            fontSize,
            color,
            width: 512,
            height: 128,
            padding: 8,
          }),
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      labelMesh.position.z = 0.011;
      labelMesh.raycast = () => {};
      button.add(labelMesh);

      this.alphaPanel.add(button);
      this.alphaButtons.push(button);
      this.buttons.push(button);
      this.interactives.push(button);
      return button;
    };

    // Row 1 · vowels A E I O U.
    const vowels = ['A', 'E', 'I', 'O', 'U'];
    vowels.forEach((vowel, i) => {
      makeButton({
        x: (i - 2) * 0.158,
        y: 0.148,
        w: 0.142,
        h: 0.082,
        label: vowel,
        color: '#00D4FF',
        action: { kind: 'vowel', index: i },
        fontSize: 52,
      });
    });

    // Row 2 · core actions.
    makeButton({
      x: -0.243, y: 0.04, w: 0.21, h: 0.082, label: '🧠 ENTRENAR', color: '#F97316',
      action: { kind: 'train' },
    });
    makeButton({
      x: 0, y: 0.04, w: 0.21, h: 0.082, label: '🩺 SANAR', color: '#22C55E',
      action: { kind: 'heal' },
    });
    makeButton({
      x: 0.243, y: 0.04, w: 0.21, h: 0.082, label: '🌪️ +RUIDO', color: '#FFD9A0',
      action: { kind: 'noise' },
    });

    // Row 3 · learning-rate experiments.
    EXPERIMENT_DEFS.forEach((def, index) => {
      makeButton({
        x: (index - 1) * 0.243,
        y: -0.068,
        w: 0.21,
        h: 0.078,
        label: def.label,
        color: def.color,
        action: { kind: 'experiment', preset: def.preset },
      });
    });

    // Row 4 · nerve-proof navigation in plain Spanish.
    makeButton({
      x: -0.335, y: -0.176, w: 0.19, h: 0.082, label: '◀ ATRÁS', color: '#9FD8FF',
      action: { kind: 'nav', dir: -1 },
    });
    makeButton({
      x: -0.1, y: -0.176, w: 0.26, h: 0.082, label: '🎮 MINIJUEGO', color: '#FFD24A',
      action: { kind: 'minigame' }, fontSize: 38,
    });
    makeButton({
      x: 0.135, y: -0.176, w: 0.21, h: 0.082, label: 'SIGUIENTE ▶', color: '#9FD8FF',
      action: { kind: 'nav', dir: 1 },
    });
    makeButton({
      x: 0.335, y: -0.176, w: 0.085, h: 0.082, label: '🔊', color: '#C9A7FF',
      action: { kind: 'sound' }, fontSize: 46,
    });
    makeButton({
      x: 0.435, y: -0.176, w: 0.085, h: 0.082, label: '↺', color: '#FF8A8A',
      action: { kind: 'reset' }, fontSize: 46,
    });
  }

  // "👉 Qué hacer ahora" card: one short sentence per step, below the panel.
  _buildHintCard() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 96;
    this.hintCanvas = canvas;
    this.hintCtx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    this.hintTexture = texture;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.98, 0.092),
      new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    mesh.position.set(0, 0.52, -1.46);
    mesh.rotation.x = -0.3;
    this.hintMesh = mesh;
    this.group.add(mesh);
    this._drawHint(true);
  }

  _drawHint(force = false) {
    if (!this.hintCtx) return;
    if (!force && this.time - (this._lastHintAt || 0) < 0.25) return;
    this._lastHintAt = this.time;

    const ctx = this.hintCtx;
    const w = this.hintCanvas.width;
    const h = this.hintCanvas.height;
    ctx.clearRect(0, 0, w, h);

    this._roundRect(ctx, 4, 4, w - 8, h - 8, 22);
    ctx.fillStyle = 'rgba(10, 16, 40, 0.72)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(245, 165, 36, 0.4)';
    ctx.stroke();

    const game = this.gameHud;
    const text =
      game?.active && !game.finished
        ? `👉 ${game.short}`
        : game?.finished
          ? '🏆 Desafío superado · sigue explorando en Modo Libre'
          : `👉 ${this.mission.hint || this.mission.instruction || 'Explora la red con los dedos o el gatillo'}`;

    let size = 30;
    ctx.font = `700 ${size}px ${FONT}`;
    while (ctx.measureText(text).width > w - 90 && size > 15) {
      size -= 1;
      ctx.font = `700 ${size}px ${FONT}`;
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFE9C4';
    ctx.fillText(text, w / 2, h / 2 + 2);

    this.hintTexture.needsUpdate = true;
  }

  _makeGlassTexture(width, height, title) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    this._roundRect(ctx, 2, 2, width - 4, height - 4, 30);
    ctx.fillStyle = 'rgba(7, 11, 30, 0.78)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(99, 102, 241, 0.55)';
    ctx.stroke();
    ctx.fillStyle = 'rgba(143, 162, 204, 0.9)';
    ctx.font = `800 24px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, width / 2, 30);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  // ---------------------------------------------------------------------
  // 3D HUD (VR) — one-line guided mission
  // ---------------------------------------------------------------------

  _buildHud() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 120;
    this.hudCanvas = canvas;
    this.hudCtx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    this.hudTexture = texture;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.62, 0.19),
      new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    mesh.position.set(0, 2.06, -1.92);
    this.hudMesh = mesh;
    this.group.add(mesh);
    this._drawHud(true);
  }

  toast(text, color = '#00D4FF', duration = 1.5) {
    this._toast = { text: String(text), color, until: this.time + duration };
    this._drawHud(true);
  }

  setMission(mission) {
    const next = { ...this.mission, ...mission };
    if (
      next.step === this.mission.step &&
      next.instruction === this.mission.instruction &&
      next.hint === this.mission.hint &&
      next.complete === this.mission.complete
    ) {
      return;
    }
    this.mission = next;
    this._drawHud(true);
    this._drawHint(true);
  }

  // Minigame HUD: while 🎮 is active the mission line yields to the round
  // title, live metric and star progress (mirror of the TV overlay).
  setGameHud(gameState) {
    const prev = this.gameHud;
    this.gameHud = gameState && gameState.active ? gameState : null;
    if (prev !== this.gameHud) {
      this._drawHud(true);
      this._drawHint(true);
    }
  }

  // The in-world HUD is for the headset; the desktop test mode already renders
  // the same mission in the DOM HUD, so it can hide this mesh to avoid a
  // doubled mission card on screen.
  setHudVisible(visible) {
    if (this.hudMesh) this.hudMesh.visible = !!visible;
  }

  _drawHud(force = false) {
    if (!this.hudCtx) return;
    if (!force && this.time - (this._lastHudAt || 0) < 0.14) return;
    this._lastHudAt = this.time;

    const ctx = this.hudCtx;
    const w = this.hudCanvas.width;
    const h = this.hudCanvas.height;
    ctx.clearRect(0, 0, w, h);

    this._roundRect(ctx, 4, 4, w - 8, h - 8, 26);
    ctx.fillStyle = 'rgba(7, 11, 30, 0.74)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0, 212, 255, 0.34)';
    ctx.stroke();

    const mission = this.mission;
    const game = this.gameHud;
    const gameActive = !!(game && game.active);
    const complete = gameActive ? !!game.finished : !!mission.complete;
    const total = gameActive ? game.total || 3 : Math.max(1, mission.total || 4);
    const step = gameActive ? Math.min(total, (game.round ?? 0) + 1) : Math.min(total, Math.max(1, mission.step || 1));

    // Step badge.
    const badgeText = gameActive ? '🎮' : complete ? '✓' : `${step}/${total}`;
    ctx.font = `800 26px ${FONT}`;
    const badgeW = complete ? 44 : 58;
    this._roundRect(ctx, 18, 30, badgeW, 44, 12);
    ctx.fillStyle = complete ? 'rgba(34, 197, 94, 0.9)' : 'rgba(99, 102, 241, 0.85)';
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, 18 + badgeW / 2, 53);

    // Progress on the right: mission dots, or golden stars during 🎮.
    const dotsRight = w - 26;
    for (let i = 0; i < total; i += 1) {
      const x = dotsRight - (total - 1 - i) * (gameActive ? 34 : 22);
      if (gameActive) {
        ctx.font = '800 26px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = i < (game.stars || 0) ? '#FFD24A' : 'rgba(143, 162, 204, 0.55)';
        ctx.fillText(i < (game.stars || 0) ? '★' : '☆', x, 54);
      } else {
        const done = complete || i < step - 1;
        const active = !complete && i === step - 1;
        ctx.beginPath();
        ctx.arc(x, 52, 5, 0, Math.PI * 2);
        if (done) {
          ctx.fillStyle = '#00D4FF';
          ctx.fill();
        } else if (active) {
          ctx.fillStyle = '#A855F7';
          ctx.globalAlpha = 0.6 + 0.4 * Math.sin(this.time * 5);
          ctx.fill();
          ctx.globalAlpha = 1;
        } else {
          ctx.strokeStyle = 'rgba(143, 162, 204, 0.5)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
    }

    // Single objective line (toast temporarily replaces it).
    const textLeft = 18 + badgeW + 16;
    const textRight = dotsRight - total * (gameActive ? 34 : 22) - 14;
    const maxWidth = textRight - textLeft;
    const toastActive = this._toast.until > this.time;
    const text = toastActive
      ? this._toast.text
      : gameActive
        ? game.finished
          ? '🏆 ¡Desafío completado! · sigue explorando en Modo Libre'
          : `${game.title} · ${game.metric || ''}`
        : mission.instruction || mission.hint || 'Explora la red 25 → 10 → 5.';

    let size = 21;
    ctx.font = `700 ${size}px ${FONT}`;
    while (ctx.measureText(text).width > maxWidth && size > 13) {
      size -= 1;
      ctx.font = `700 ${size}px ${FONT}`;
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = toastActive ? this._toast.color : '#FFFFFF';
    ctx.fillText(text, textLeft, 54);

    this.hudTexture.needsUpdate = true;
  }

  // ---------------------------------------------------------------------
  // Snapshot updates
  // ---------------------------------------------------------------------

  update(snapshot) {
    this.snapshot = snapshot;
    if (snapshot.weights) this.weights = snapshot.weights;

    const acts = snapshot.activations || [[], [], []];
    this._pixels = pixelsFromSnapshot(snapshot.pixels);
    this._lesioned = new Set(Array.isArray(snapshot.lesioned_hidden) ? snapshot.lesioned_hidden : []);

    this._updateInput(this._pixels);
    this._updateHidden(acts[1] || []);
    this._updateOutput(acts[2] || [], snapshot.prediction);
    this._updateBars(acts[2] || [], snapshot.prediction);
    this._updateConnections(snapshot);
    this._spawnForPhase(snapshot);
    if (this.mode === 'vr') {
      this._drawHud(false);
    }
    if (this._inspected != null) this._refreshXray(false);
  }

  setInputPreview(pixels) {
    this._pixels = pixels.slice();
    this._updateInput(this._pixels);
  }

  _updateInput(pixels) {
    const color = new THREE.Color();
    for (let i = 0; i < 25; i += 1) {
      const value = clamp(Number(pixels[i] ?? 0), 0, 1);
      if (i === this.hoveredPixel) {
        color.copy(this._white);
      } else if (value > 0.02) {
        color.copy(this._cyan).multiplyScalar(0.55 + 0.45 * value);
      } else {
        color.copy(this._dark);
      }
      this.inputMesh.setColorAt(i, color);
    }
    this.inputMesh.instanceColor.needsUpdate = true;
  }

  _updateHidden(activations) {
    const color = new THREE.Color();
    for (let i = 0; i < 10; i += 1) {
      const a = clamp(Number(activations[i] ?? 0), 0, 1);
      const lesioned = this._lesioned.has(i);
      if (lesioned) {
        color.copy(this._red).multiplyScalar(0.22 + 0.12 * Math.sin(this.time * 3 + i));
      } else if (i === this.hoveredHidden) {
        color.copy(this._cyan);
      } else {
        color.copy(this._indigo).multiplyScalar(0.18 + 0.82 * a);
      }
      this.hiddenMesh.setColorAt(i, color);
      const scale = lesioned ? 0.8 : 0.78 + 0.5 * a + (i === this.hoveredHidden ? 0.16 : 0);
      this._dummy.position.copy(this.hiddenPos[i]);
      this._dummy.scale.setScalar(scale);
      this._dummy.updateMatrix();
      this.hiddenMesh.setMatrixAt(i, this._dummy.matrix);
      if (this.lesionRings[i]) this.lesionRings[i].visible = lesioned;
    }
    this.hiddenMesh.instanceColor.needsUpdate = true;
    this.hiddenMesh.instanceMatrix.needsUpdate = true;
  }

  _updateOutput(activations, prediction) {
    const color = new THREE.Color();
    const winner = prediction?.class_index ?? null;
    this._winnerIndex = winner;
    for (let i = 0; i < 5; i += 1) {
      const p = clamp(Number(activations[i] ?? 0), 0, 1);
      const isWinner = winner === i;
      color.copy(this._purple).multiplyScalar(0.22 + 0.78 * p);
      if (isWinner) color.lerp(this._white, 0.35);
      this.outputMesh.setColorAt(i, color);
      const scale = (0.88 + 0.35 * p) * (isWinner ? 1.1 : 1);
      this._outputScale[i] = scale;
      this._dummy.position.copy(this.outputPos[i]);
      this._dummy.scale.setScalar(scale);
      this._dummy.updateMatrix();
      this.outputMesh.setMatrixAt(i, this._dummy.matrix);
    }
    this.outputMesh.instanceColor.needsUpdate = true;
    this.outputMesh.instanceMatrix.needsUpdate = true;

    if (winner != null && this.outputPos[winner]) {
      this.winnerCrown.position.copy(this.outputPos[winner]);
      this.winnerCrown.visible = true;
    } else {
      this.winnerCrown.visible = false;
    }
  }

  _updateBars(activations, prediction) {
    const { output, bars } = this.layout;
    const winner = prediction?.class_index ?? null;
    const color = new THREE.Color();
    for (let i = 0; i < 5; i += 1) {
      const p = clamp(Number(activations[i] ?? 0), 0, 1);
      const h = Math.max(0.001, bars.maxH * p);
      this._dummy.position.set(
        output.x,
        output.y + (2 - i) * output.step + output.radius + bars.gap + h / 2,
        output.z,
      );
      this._dummy.scale.set(bars.w, h, bars.d);
      this._dummy.updateMatrix();
      this.barMesh.setMatrixAt(i, this._dummy.matrix);
      color.copy(this._purple).multiplyScalar(0.28 + 0.72 * p);
      if (winner === i) color.lerp(this._white, 0.4);
      this.barMesh.setColorAt(i, color);
    }
    this.barMesh.instanceMatrix.needsUpdate = true;
    this.barMesh.instanceColor.needsUpdate = true;
  }

  _updateOutputBars(activations, prediction) {
    this._updateBars(activations, prediction);
  }

  _contribution(meta) {
    let weight = 0;
    if (this.weights?.layers?.[meta.layer]) {
      const layer = this.weights.layers[meta.layer];
      weight = Number(layer.weights?.[meta.to]?.[meta.from] ?? 0);
    } else {
      const top = (this.snapshot?.top_connections || []).find(
        (c) => c.from_layer === meta.layer && c.from_idx === meta.from && c.to_idx === meta.to,
      );
      weight = Number(top?.weight ?? 0);
    }
    const activation = Number(this.snapshot?.activations?.[meta.layer]?.[meta.from] ?? 0);
    return weight * activation;
  }

  _updateConnections(snapshot) {
    const topSet = new Set();
    for (const c of snapshot.top_connections || []) {
      topSet.add(`${c.from_layer}:${c.from_idx}:${c.to_idx}`);
    }

    let maxAbs = 1e-9;
    const contributions = new Float32Array(this.connectionMeta.length);
    for (let i = 0; i < this.connectionMeta.length; i += 1) {
      const value = this._contribution(this.connectionMeta[i]);
      contributions[i] = value;
      maxAbs = Math.max(maxAbs, Math.abs(value));
    }

    const colorAttr = this.connectionGeometry.getAttribute('color');
    const color = new THREE.Color();
    for (let i = 0; i < this.connectionMeta.length; i += 1) {
      const meta = this.connectionMeta[i];
      const important = topSet.has(`${meta.layer}:${meta.from}:${meta.to}`);
      const magnitude = Math.min(1, Math.abs(contributions[i]) / maxAbs);
      const base = contributions[i] >= 0 ? this._cyan : this._orange;
      const brightness = important ? 1 : 0.05 + 0.95 * magnitude ** 0.55;
      color.copy(base).multiplyScalar(brightness);
      colorAttr.setXYZ(i * 2, color.r, color.g, color.b);
      colorAttr.setXYZ(i * 2 + 1, color.r, color.g, color.b);
    }
    colorAttr.needsUpdate = true;
  }

  // ---------------------------------------------------------------------
  // Pulses
  // ---------------------------------------------------------------------

  _positionForConnection(connection) {
    if (connection.from_layer === 0) {
      return [this.inputPos[connection.from_idx], this.hiddenPos[connection.to_idx]];
    }
    return [this.hiddenPos[connection.from_idx], this.outputPos[connection.to_idx]];
  }

  _spawnPulse(from, to, color, size, speedScale = 1) {
    const index = this.pulseCursor;
    this.pulseCursor = (this.pulseCursor + 1) % this.pulses.length;
    const pulse = this.pulses[index];
    pulse.active = true;
    pulse.from.copy(from);
    pulse.to.copy(to);
    pulse.t = 0;
    pulse.speed = (1.45 + Math.random() * 0.55) * speedScale;
    pulse.size = size;
    pulse.color.copy(color);
    this.pulseMesh.setColorAt(index, color);
    this.pulseMesh.instanceColor.needsUpdate = true;
  }

  _spawnForPhase(snapshot) {
    const phase = snapshot.step_phase;
    const changed = phase !== this._lastPhase;
    const seqChanged = this._lastSeq != null && snapshot.seq !== this._lastSeq;
    const now = this.time;

    if (changed && phase === 'forward') {
      this._spawnAlongTop(snapshot, false, 24);
    }
    if (changed && phase === 'loss_backprop') {
      this._spawnAlongTop(snapshot, true, 24);
    }
    if (changed && phase === 'prediction') {
      this._spawnWinnerBurst(snapshot.prediction);
    } else if (seqChanged && !snapshot.is_training && phase === 'prediction') {
      this._spawnAlongTop(snapshot, false, 14);
    }
    if (snapshot.is_training && now - this._lastTrainingPulseAt > 0.11) {
      this._lastTrainingPulseAt = now;
      this._flowDir = !this._flowDir;
      this._spawnAlongTop(snapshot, this._flowDir, 7);
    }

    this._lastPhase = phase;
    this._lastSeq = snapshot.seq;
  }

  _spawnAlongTop(snapshot, backwards, limit = 14) {
    const connections = snapshot.top_connections || [];
    const count = Math.min(limit, connections.length);
    for (let i = 0; i < count; i += 1) {
      const connection = connections[i];
      const [a, b] = this._positionForConnection(connection);
      const color = backwards ? this._orange : this._cyan;
      if (backwards) {
        this._spawnPulse(b, a, color, this.layout.pulseSize);
      } else {
        this._spawnPulse(a, b, color, this.layout.pulseSize);
      }
    }
  }

  /** Luminous wave from a touched pixel, through the hidden layer, to the vowels. */
  emitterWave(pixelIndex) {
    const from = this.inputPos[pixelIndex];
    if (!from) return;
    for (let i = 0; i < 10; i += 1) {
      this._spawnPulse(from, this.hiddenPos[i], this._cyan, this.layout.pulseSize * 0.92, 1.9);
    }
    this._queuedWaves.push({ at: this.time + 0.17, pixelIndex });
  }

  _spawnQueuedWaves() {
    for (let i = this._queuedWaves.length - 1; i >= 0; i -= 1) {
      if (this._queuedWaves[i].at > this.time) continue;
      this._queuedWaves.splice(i, 1);
      for (let h = 0; h < 5; h += 1) {
        const start = this.hiddenPos[IntegerRandom(10)];
        const target = this.outputPos[h];
        if (start && target) this._spawnPulse(start, target, this._cyan, this.layout.pulseSize * 0.8, 1.4);
      }
    }
  }

  _spawnWinnerBurst(prediction) {
    const winner = prediction?.class_index;
    if (winner == null || !this.outputPos[winner]) return;
    const center = this.outputPos[winner];
    for (let i = 0; i < 18; i += 1) {
      const target = center.clone().add(
        new THREE.Vector3(
          (Math.random() - 0.5) * (this.mode === 'vr' ? 0.45 : 1.4),
          Math.random() * (this.mode === 'vr' ? 0.35 : 1.1),
          (Math.random() - 0.5) * (this.mode === 'vr' ? 0.25 : 0.8),
        ),
      );
      this._spawnPulse(
        center,
        target,
        i % 3 === 0 ? this._white : this._purple,
        this.layout.pulseSize * (0.7 + Math.random() * 0.5),
      );
    }
  }

  animate(dt) {
    const step = Math.min(dt, 0.05);
    this.time += step;

    let pulsesChanged = false;
    for (let i = 0; i < this.pulses.length; i += 1) {
      const pulse = this.pulses[i];
      if (!pulse.active) continue;
      pulse.t += step * pulse.speed;
      if (pulse.t >= 1) {
        pulse.active = false;
        this._dummy.position.set(0, 0, 0);
        this._dummy.scale.setScalar(0);
        this._dummy.updateMatrix();
        this.pulseMesh.setMatrixAt(i, this._dummy.matrix);
      } else {
        this._tmpVec.lerpVectors(pulse.from, pulse.to, pulse.t);
        const s = pulse.size * (0.7 + 0.6 * Math.sin(pulse.t * Math.PI));
        this._dummy.position.copy(this._tmpVec);
        this._dummy.scale.setScalar(s);
        this._dummy.updateMatrix();
        this.pulseMesh.setMatrixAt(i, this._dummy.matrix);
      }
      pulsesChanged = true;
    }
    if (pulsesChanged) this.pulseMesh.instanceMatrix.needsUpdate = true;

    this._spawnQueuedWaves();

    // Ambient space life: drifting star dust, breathing nebulae, scanner sweep.
    if (this.envStars?.visible) this.envStars.rotation.y += step * 0.006;
    if (this.nebulae) {
      for (const nebula of this.nebulae) {
        if (!nebula.visible) continue;
        nebula.material.opacity =
          nebula.userData.baseOpacity * (0.82 + 0.18 * Math.sin(this.time * 0.5 + nebula.userData.phase));
      }
    }
    if (this.scannerRing?.visible) {
      this.scannerRing.rotation.z += step * 0.45;
      this.scannerRing.material.opacity = 0.22 + 0.12 * Math.sin(this.time * 1.4);
    }

    // Lesion sparks: red pulses escaping the silenced neurons.
    if (this._lesioned.size > 0 && Math.floor(this.time * 4) !== this._lastLesionTick) {
      this._lastLesionTick = Math.floor(this.time * 4);
      let budget = 3;
      for (const index of this._lesioned) {
        if (budget-- <= 0) break;
        const base = this.hiddenPos[index];
        if (!base) continue;
        const target = base.clone().add(
          new THREE.Vector3(
            (Math.random() - 0.5) * 0.34,
            (Math.random() - 0.5) * 0.34,
            (Math.random() - 0.5) * 0.22,
          ),
        );
        this._spawnPulse(base, target, this._red, this.layout.pulseSize * 0.8, 1.7);
      }
    }

    // Idle life: a slow cyan pulse wandering forward.
    if (!this.snapshot?.is_training && this.time - this._idlePulseAt > 1.1) {
      this._idlePulseAt = this.time;
      const conns = this.snapshot?.top_connections || [];
      if (conns.length) {
        const c = conns[Math.floor(Math.random() * Math.min(12, conns.length))];
        const [a, b] = this._positionForConnection(c);
        this._spawnPulse(a, b, this._cyan, this.layout.pulseSize * 0.7, 1.1);
      }
    }

    for (const ring of this.lesionRings) {
      if (!ring.visible) continue;
      ring.rotation.z += step * 1.1;
      ring.material.opacity = 0.55 + 0.4 * Math.sin(this.time * 3.2 + ring.position.y * 8);
    }

    for (let i = this.celebrations.length - 1; i >= 0; i -= 1) {
      const celebration = this.celebrations[i];
      celebration.t += step;
      const k = celebration.t / celebration.life;
      if (k >= 1) {
        this.hologram.remove(celebration.mesh);
        celebration.mesh.geometry.dispose();
        celebration.mesh.material.dispose();
        this.celebrations.splice(i, 1);
        continue;
      }
      celebration.mesh.scale.setScalar(1 + k * (this.mode === 'vr' ? 2.4 : 2.0));
      celebration.mesh.material.opacity = 0.95 * (1 - k);
    }

    if (this._winnerIndex != null) {
      const node = this.outputPos[this._winnerIndex];
      if (node) {
        const base = this._outputScale[this._winnerIndex] || 1;
        const scale = base * (1 + 0.055 * Math.sin(this.time * 6));
        this._dummy.position.copy(node);
        this._dummy.scale.setScalar(scale);
        this._dummy.updateMatrix();
        this.outputMesh.setMatrixAt(this._winnerIndex, this._dummy.matrix);
        this.outputMesh.instanceMatrix.needsUpdate = true;

        this.winnerCrown.position.copy(node);
        this.winnerCrown.scale.setScalar(1 + 0.08 * Math.sin(this.time * 4));
        this.winnerCrown.material.opacity = 0.55 + 0.35 * Math.sin(this.time * 4);
        this.camera.getWorldQuaternion(this._q1);
        this.hologram.getWorldQuaternion(this._q2).invert();
        this.winnerCrown.quaternion.copy(this._q2).multiply(this._q1);
      }
    }

    if (this.xrayGroup?.visible) {
      const targetScale = this.mode === 'vr' ? 1 : 1;
      const current = this.xrayGroup.scale.x;
      const next = current + (targetScale - current) * Math.min(1, step * 10);
      this.xrayGroup.scale.setScalar(next);
      this.camera.getWorldQuaternion(this._q1);
      this.hologram.getWorldQuaternion(this._q2).invert();
      this.xrayGroup.quaternion.copy(this._q2).multiply(this._q1);
      this.xrayHalo.quaternion.copy(this.xrayGroup.quaternion);
      this.xrayHalo.rotation.z += step;
      this.xrayHalo.material.opacity = (this.snapshot?.hidden_inspect?.[this._inspected]?.lesioned ? 0.9 : 0.55) + 0.3 * Math.sin(this.time * 4);
      this._refreshXray(false);
    }

    if (this.mode === 'vr' && this._drawHud && this.time - (this._lastHudAt || 0) > 0.2) {
      this._drawHud(false);
    }
  }

  // ---------------------------------------------------------------------
  // Interaction
  // ---------------------------------------------------------------------

  getInteractives() {
    return this.interactives;
  }

  setHover(object, instanceId) {
    let pixel = -1;
    let hidden = -1;
    let button = null;
    if (object === this.inputMesh && Number.isInteger(instanceId)) {
      pixel = instanceId;
    } else if (object === this.hiddenMesh && Number.isInteger(instanceId)) {
      hidden = instanceId;
    } else if (object?.userData?.action) {
      button = object;
    }

    const inputChanged = pixel !== this.hoveredPixel;
    const hiddenChanged = hidden !== this.hoveredHidden;

    if (inputChanged) {
      this.hoveredPixel = pixel;
      this._updateInput(this._pixels);
    }
    if (hiddenChanged) {
      this.hoveredHidden = hidden;
      this._updateHidden(this.snapshot?.activations?.[1] || []);
    }

    if (button !== this.hoveredButton) {
      if (this.hoveredButton) {
        this._paintButton(this.hoveredButton, false);
      }
      this.hoveredButton = button;
      if (button) {
        this._paintButton(button, true);
      }
    }

    const nextKey = button
      ? `b:${button.userData.label}`
      : hidden >= 0
        ? `h:${hidden}`
        : pixel >= 0
          ? `p:${pixel}`
          : null;
    if (nextKey !== this._hoverKey) {
      const previous = this._hoverKey;
      this._hoverKey = nextKey;
      const payload = button
        ? { kind: 'button', button, object }
        : hidden >= 0
          ? { kind: 'hidden', hidden, object }
          : pixel >= 0
            ? { kind: 'pixel', pixel, object }
            : null;
      this.onHoverChange?.(payload, previous);
    }
  }

  _paintButton(button, hovered) {
    const base = button.userData.baseColor || new THREE.Color(0x101a38);
    const preset = button.userData.action?.preset;
    const def = EXPERIMENT_DEFS.find((item) => item.preset === preset);
    const active =
      def && this.snapshot?.alpha != null && Math.abs(Number(this.snapshot.alpha) - def.alpha) < 0.01;
    button.material.color.copy(base).lerp(new THREE.Color(0x1b2a5a), hovered ? 1 : 0);
    button.material.emissiveIntensity = active ? 0.7 : hovered ? 0.35 : 0.08;
    button.scale.setScalar(hovered ? 1.05 : 1);
  }

  trigger(hit) {
    if (!hit) return;
    if (hit.object === this.inputMesh && Number.isInteger(hit.instanceId)) {
      this._flashPixel(hit.instanceId);
      this.onAction?.({ kind: 'togglePixel', index: hit.instanceId });
      return;
    }
    if (hit.object === this.hiddenMesh && Number.isInteger(hit.instanceId)) {
      this.onAction?.({ kind: 'hiddenNeuron', index: hit.instanceId });
      return;
    }
    const action = hit.object?.userData?.action;
    if (!action) return;
    this._flashButton(hit.object);
    this.onAction?.(action);
  }

  _flashPixel(index) {
    this._dummy.position.copy(this.inputPos[index]);
    this._dummy.scale.setScalar(1.28);
    this._dummy.updateMatrix();
    this.inputMesh.setMatrixAt(index, this._dummy.matrix);
    this.inputMesh.instanceMatrix.needsUpdate = true;
    window.setTimeout(() => {
      this._dummy.position.copy(this.inputPos[index]);
      this._dummy.scale.setScalar(1);
      this._dummy.updateMatrix();
      this.inputMesh.setMatrixAt(index, this._dummy.matrix);
      this.inputMesh.instanceMatrix.needsUpdate = true;
    }, 120);
  }

  // Physical press: the button sinks into the panel, flashes bright, then
  // springs back — readable feedback for fingertips, pinch and trigger.
  _flashButton(button) {
    const baseZ = button.userData.baseZ ?? 0;
    button.position.z = baseZ - 0.009;
    button.scale.setScalar(0.93);
    button.material.emissiveIntensity = 0.85;
    window.setTimeout(() => {
      button.position.z = baseZ;
      button.scale.setScalar(this.hoveredButton === button ? 1.05 : 1);
      button.material.emissiveIntensity = this.hoveredButton === button ? 0.35 : 0.08;
    }, 130);
  }

  // ---------------------------------------------------------------------
  // Hologram grab (VR squeeze)
  // ---------------------------------------------------------------------

  startGrab(controller) {
    if (!controller || this._grabbed) return false;
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    controller.getWorldPosition(position);
    controller.getWorldQuaternion(quaternion);
    const pivot = new THREE.Vector3(0, 1.4, -1.8);
    const startCenter = pivot.clone().applyQuaternion(this.hologram.quaternion).add(this.hologram.position);
    this._grabbed = {
      controller,
      pivot,
      startPosition: position.clone(),
      startCenter,
      startQuaternion: quaternion.clone(),
      startHologramQuaternion: this.hologram.quaternion.clone(),
    };
    return true;
  }

  updateGrab() {
    if (!this._grabbed) return;
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    this._grabbed.controller.getWorldPosition(position);
    this._grabbed.controller.getWorldQuaternion(quaternion);

    const delta = position.clone().sub(this._grabbed.startPosition).multiplyScalar(1.35);
    const targetCenter = this._grabbed.startCenter.clone().add(delta);
    targetCenter.x = clamp(targetCenter.x, -0.9, 0.9);
    targetCenter.y = clamp(targetCenter.y, 0.85, 2.05);
    targetCenter.z = clamp(targetCenter.z, -2.6, -0.7);

    const relative = quaternion.multiply(this._grabbed.startQuaternion.clone().invert());
    const nextQuat = relative.multiply(this._grabbed.startHologramQuaternion);
    this.hologram.quaternion.copy(nextQuat);

    const rotatedPivot = this._grabbed.pivot.clone().applyQuaternion(nextQuat);
    this.hologram.position.copy(targetCenter.sub(rotatedPivot));
  }

  endGrab() {
    this._grabbed = null;
  }

  isGrabbing() {
    return !!this._grabbed;
  }

  resetPose() {
    this.hologram.position.set(0, 0, 0);
    this.hologram.quaternion.identity();
  }

  /** Realidad mixta: fondo transparente — oculta plataforma, polvo estelar y nebulosas. */
  setPassthrough(on) {
    this.passthrough = !!on;
    if (this.floorGroup) this.floorGroup.visible = !this.passthrough;
    if (this.envGlow) this.envGlow.material.opacity = this.passthrough ? 0.2 : 0.5;
    if (this.envStars) this.envStars.visible = !this.passthrough;
    if (this.nebulae) {
      for (const nebula of this.nebulae) nebula.visible = !this.passthrough;
    }
  }

  celebrate(colorHex = '#00D4FF') {
    const center = this.hiddenPos[5]?.clone() ?? new THREE.Vector3();
    const color = new THREE.Color(colorHex);
    const spread = this.mode === 'vr' ? 0.95 : 2.8;
    for (let i = 0; i < 34; i += 1) {
      const target = center.clone().add(
        new THREE.Vector3(
          (Math.random() - 0.5) * spread,
          (Math.random() - 0.5) * spread,
          (Math.random() - 0.5) * spread * 0.6,
        ),
      );
      this._spawnPulse(
        center,
        target,
        i % 3 === 0 ? this._white : color,
        this.layout.pulseSize * (1 + Math.random() * 0.8),
      );
    }

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(
        this.mode === 'vr' ? 0.34 : 1.35,
        this.mode === 'vr' ? 0.008 : 0.03,
        8,
        64,
      ),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    ring.position.copy(center);
    ring.rotation.x = Math.PI / 2;
    this.hologram.add(ring);
    this.celebrations.push({ mesh: ring, t: 0, life: 0.85 });
  }

  // ---------------------------------------------------------------------
  // Canvas helpers
  // ---------------------------------------------------------------------

  _makeLabel(text, position, { scale, fontSize, color }) {
    const texture = this._makeTextTexture(text, {
      fontSize,
      color,
      width: 512,
      height: 128,
      padding: 10,
    });
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        toneMapped: false,
      }),
    );
    sprite.position.copy(position);
    sprite.scale.set(scale, scale * (128 / 512), 1);
    sprite.renderOrder = 20;
    this.hologram.add(sprite);
    return sprite;
  }

  _makeTextTexture(text, { fontSize = 64, color = '#ffffff', width = 512, height = 128, padding = 10 } = {}) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, width, height);

    let size = fontSize;
    ctx.font = `800 ${size}px ${FONT}`;
    while (ctx.measureText(text).width > width - padding * 2 && size > 12) {
      size -= 2;
      ctx.font = `800 ${size}px ${FONT}`;
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = color;
    ctx.fillText(text, width / 2, height / 2 + 2);
    ctx.shadowBlur = 0;

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = Math.min(4, this.renderer?.capabilities?.getMaxAnisotropy?.() || 1);
    return texture;
  }

  _roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }
}

function IntegerRandom(max) {
  return Math.floor(Math.random() * max);
}

export { LAYOUTS };
