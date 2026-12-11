import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MODEL_VARIANTS, STAGES } from './modelData.js';

/**
 * Interactive 3D WebGL scene for Magenta RealTime 3 (MRT3).
 * Supports individual layer & RVQ codebook clicking, double-click drill-down,
 * 5-variant quantization physics, explode view, and live 40 ms signal animation.
 */
export function createMrt3Scene({ canvasHost, labelsLayer, onSelect, onDrill }) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x070a12, 0.012);

  const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 220);
  camera.position.set(3.2, 14.2, 42.5);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  canvasHost.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.target.set(3.2, 1.8, 0);
  controls.minDistance = 7;
  controls.maxDistance = 64;
  controls.maxPolarAngle = Math.PI * 0.49;

  // Lighting
  scene.add(new THREE.AmbientLight(0x94a3b8, 0.72));
  const keyLight = new THREE.DirectionalLight(0xe0f2fe, 1.48);
  keyLight.position.set(14, 28, 22);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0xa78bfa, 0.92);
  rimLight.position.set(-20, 14, -18);
  scene.add(rimLight);
  const bottomLight = new THREE.PointLight(0x38bdf8, 1.1, 48);
  bottomLight.position.set(0, -3, 6);
  scene.add(bottomLight);

  const grid = new THREE.GridHelper(68, 34, 0x1e293b, 0x0f172a);
  grid.position.y = -2.3;
  scene.add(grid);

  // Scene registries
  const clickableMeshes = [];
  const labelAnchors = [];
  const backboneMaterials = [];
  const depthMaterials = [];
  const explodeItems = [];
  const depthStepOrbs = [];
  const layerMeshesByKey = new Map(); // e.g. "encoder:4" -> { slab, edgeMat }
  const stageHighlightGroups = new Map();

  let selectedKey = null;
  let activeVariant = MODEL_VARIANTS.q8_cb8;
  let playing = true;
  let flowSpeed = 1.0;
  let showLabels = true;
  let cameraGoal = null;
  let hoveredMesh = null;

  function registerClickable(mesh, meta) {
    mesh.userData = { ...mesh.userData, ...meta };
    clickableMeshes.push(mesh);
  }

  function addLabel(stageId, title, sub, worldPos) {
    const el = document.createElement('div');
    el.className = 'node-label';
    el.innerHTML = `${title}<small>${sub}</small>`;
    labelsLayer.appendChild(el);
    labelAnchors.push({ stageId, el, pos: worldPos.clone(), basePos: worldPos.clone() });
  }

  function makeGlassBox(w, h, d, color, opacity = 0.78, domain = null) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshPhysicalMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.18,
      roughness: 0.26,
      metalness: 0.16,
      transparent: true,
      opacity,
      transmission: 0.1,
    });
    const edgeMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.68 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat));
    if (domain === 'backbone') backboneMaterials.push({ mat, edgeMat, baseColor: new THREE.Color(color) });
    if (domain === 'depth') depthMaterials.push({ mat, edgeMat, baseColor: new THREE.Color(color) });
    return { mesh, mat, edgeMat };
  }

  // --- STAGE 1: SpectroStream Audio Encoder ---
  const ssEncGroup = new THREE.Group();
  ssEncGroup.position.set(-16.2, 1.5, 0);
  scene.add(ssEncGroup);
  stageHighlightGroups.set('ss-encoder', ssEncGroup);

  const inWaveBars = [];
  for (let i = 0; i < 14; i++) {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 1.0, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.72 }),
    );
    bar.position.set(-5.2 + i * 0.22, 0, 0);
    registerClickable(bar, { stageId: 'ss-encoder' });
    ssEncGroup.add(bar);
    inWaveBars.push(bar);
  }

  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const { mesh } = makeGlassBox(0.34 + t * 0.12, 3.4 - t * 1.6, 2.6 - t * 1.0, 0x0ea5e9, 0.74, null);
    mesh.position.set(-1.6 + i * 0.56, 0, 0);
    registerClickable(mesh, { stageId: 'ss-encoder' });
    ssEncGroup.add(mesh);
    explodeItems.push({ obj: mesh, basePos: mesh.position.clone(), delta: new THREE.Vector3((i - 3) * 0.25, 0, 0) });
  }

  for (let q = 0; q < 8; q++) {
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 0.85 }),
    );
    orb.position.set(2.8, (q - 3.5) * 0.46, 0);
    registerClickable(orb, { stageId: 'ss-encoder', codebookIdx: q });
    ssEncGroup.add(orb);
  }
  addLabel('ss-encoder', 'SpectroStream Encoder', 'STFT + 7× ResNet → 8 RVQ · FP32', new THREE.Vector3(-16.2, 4.3, 0));

  // --- STAGE 2: MusicCoCa + Role + CFG ---
  const condGroup = new THREE.Group();
  condGroup.position.set(-11.5, 6.2, -3.2);
  scene.add(condGroup);
  stageHighlightGroups.set('musiccoca', condGroup);

  const { mesh: cocaBox } = makeGlassBox(3.4, 1.35, 2.2, 0xc084fc, 0.76, null);
  registerClickable(cocaBox, { stageId: 'musiccoca', layerIdx: 0 });
  condGroup.add(cocaBox);

  for (let i = 0; i < 12; i++) {
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 12, 12),
      new THREE.MeshStandardMaterial({
        color: i < 6 ? 0xe879f9 : 0x64748b,
        emissive: i < 6 ? 0xc084fc : 0x334155,
        emissiveIntensity: i < 6 ? 0.82 : 0.2,
      }),
    );
    orb.position.set(-1.35 + i * 0.245, -1.05, 0.45);
    registerClickable(orb, { stageId: 'musiccoca', layerIdx: 0 });
    condGroup.add(orb);
  }
  for (let i = 0; i < 4; i++) {
    const cube = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.26, 0.26),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.72 }),
    );
    cube.position.set(-0.6 + i * 0.42, -1.05, -0.45);
    registerClickable(cube, { stageId: 'musiccoca', layerIdx: 0 });
    condGroup.add(cube);
  }
  addLabel('musiccoca', 'MusicCoCa + Role + CFG', '12 Style + 8 Audio + Role + 3 CFG → 3072d', new THREE.Vector3(-11.5, 7.7, -3.2));

  // --- STAGE 3: 10-Layer Streaming Encoder (each layer individually pickable!) ---
  const encGroup = new THREE.Group();
  encGroup.position.set(-5.6, 0.0, 0);
  scene.add(encGroup);
  stageHighlightGroups.set('encoder', encGroup);

  for (let l = 0; l < 10; l++) {
    const y = -1.1 + l * 0.76;
    const pivot = new THREE.Group();
    pivot.position.set(0, y, 0);

    const { mesh: slab, mat, edgeMat } = makeGlassBox(4.4, 0.46, 3.6, 0x6366f1, 0.74, 'backbone');
    registerClickable(slab, { stageId: 'encoder', layerIdx: l });
    pivot.add(slab);
    layerMeshesByKey.set(`encoder:${l}`, { slab, mat, edgeMat, baseEdgeColor: 0x6366f1 });

    const headBar = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.12, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x818cf8, emissive: 0x6366f1, emissiveIntensity: 0.9 }),
    );
    headBar.position.set(0, 0.14, 1.82);
    registerClickable(headBar, { stageId: 'encoder', layerIdx: l });
    pivot.add(headBar);

    const { mesh: kvBar } = makeGlassBox(4.0, 0.22, 0.72, 0x10b981, 0.65, null);
    kvBar.position.set(0, 0, -2.35);
    registerClickable(kvBar, { stageId: 'encoder', layerIdx: l });
    pivot.add(kvBar);

    encGroup.add(pivot);
    explodeItems.push({ obj: pivot, basePos: pivot.position.clone(), delta: new THREE.Vector3(0, (l - 4.5) * 0.5, 0) });
  }
  addLabel('encoder', 'Streaming Encoder (10L)', 'Click any L0–L9 to inspect matrices', new THREE.Vector3(-5.6, 6.95, 0));

  // --- STAGE 5: 10-Layer Temporal Decoder (each layer individually pickable!) ---
  const decGroup = new THREE.Group();
  decGroup.position.set(5.4, 0.0, 0);
  scene.add(decGroup);
  stageHighlightGroups.set('temporal-decoder', decGroup);

  for (let l = 0; l < 10; l++) {
    const y = -1.1 + l * 0.76;
    const pivot = new THREE.Group();
    pivot.position.set(0, y, 0);

    const { mesh: slab, mat, edgeMat } = makeGlassBox(4.8, 0.46, 3.8, 0x8b5cf6, 0.74, 'backbone');
    registerClickable(slab, { stageId: 'temporal-decoder', layerIdx: l });
    pivot.add(slab);
    layerMeshesByKey.set(`temporal-decoder:${l}`, { slab, mat, edgeMat, baseEdgeColor: 0x8b5cf6 });

    const xAttnStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.24, 3.2),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.9 }),
    );
    xAttnStrip.position.set(-2.45, 0, 0);
    registerClickable(xAttnStrip, { stageId: 'cross-attn', layerIdx: l });
    pivot.add(xAttnStrip);

    const { mesh: kvBar } = makeGlassBox(4.2, 0.22, 0.72, 0x34d399, 0.62, null);
    kvBar.position.set(0, 0, -2.45);
    registerClickable(kvBar, { stageId: 'temporal-decoder', layerIdx: l });
    pivot.add(kvBar);

    decGroup.add(pivot);
    explodeItems.push({ obj: pivot, basePos: pivot.position.clone(), delta: new THREE.Vector3(0, (l - 4.5) * 0.5, 0) });
  }
  addLabel('temporal-decoder', 'Temporal Decoder (10L)', 'Self-Attn (DAD 0.9) + Cross-Attn + FFN', new THREE.Vector3(5.4, 6.95, 0));

  // --- STAGE 4: Cross-Attention Bridges ---
  const crossGroup = new THREE.Group();
  scene.add(crossGroup);
  stageHighlightGroups.set('cross-attn', crossGroup);

  const crossCurves = [];
  const encOutPos = new THREE.Vector3(-3.3, 5.75, -0.4);
  for (let l = 0; l < 10; l++) {
    const targetPos = new THREE.Vector3(2.9, -1.1 + l * 0.76, 0);
    const mid = new THREE.Vector3(-0.2, (encOutPos.y + targetPos.y) * 0.5 + 0.35, -0.8 + (l / 9) * 1.2);
    const curve = new THREE.QuadraticBezierCurve3(encOutPos, mid, targetPos);
    crossCurves.push(curve);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 24, 0.045, 8, false),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.55,
      }),
    );
    registerClickable(tube, { stageId: 'cross-attn', layerIdx: l });
    crossGroup.add(tube);
  }
  addLabel('cross-attn', 'Streaming Cross-Attention', 'Encoder KV[50] → All 10 Decoder Layers', new THREE.Vector3(-0.1, 4.95, 0));

  // --- STAGE 6: 6-Layer Depthformer + 12 Clickable RVQ Codebook Orbs ---
  const depthGroup = new THREE.Group();
  depthGroup.position.set(12.8, 0.8, 0);
  scene.add(depthGroup);
  stageHighlightGroups.set('depthformer', depthGroup);

  const { mesh: adapter } = makeGlassBox(0.55, 1.5, 1.8, 0xf43f5e, 0.72, 'depth');
  adapter.position.set(-2.35, 2.2, 0);
  registerClickable(adapter, { stageId: 'depthformer', layerIdx: 0 });
  depthGroup.add(adapter);

  for (let l = 0; l < 6; l++) {
    const { mesh: slab, mat, edgeMat } = makeGlassBox(2.8, 0.42, 2.4, 0xf43f5e, 0.74, 'depth');
    slab.position.set(0, -0.4 + l * 0.68, 0);
    registerClickable(slab, { stageId: 'depthformer', layerIdx: l });
    depthGroup.add(slab);
    layerMeshesByKey.set(`depthformer:${l}`, { slab, mat, edgeMat, baseEdgeColor: 0xf43f5e });
    explodeItems.push({ obj: slab, basePos: slab.position.clone(), delta: new THREE.Vector3(0, (l - 2.5) * 0.44, 0) });
  }

  for (let q = 0; q < 12; q++) {
    const baseHue = 0.95 - q * 0.038;
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color().setHSL(baseHue, 0.9, 0.62),
      emissive: new THREE.Color().setHSL(baseHue, 0.9, 0.45),
      emissiveIntensity: 0.5,
      transparent: true,
      opacity: 1.0,
    });
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 16), mat);
    const angle = (q / 12) * Math.PI * 1.5 - Math.PI * 0.75;
    orb.position.set(2.3 + Math.cos(angle) * 0.35, 3.2 - q * 0.36, Math.sin(angle) * 0.95);
    registerClickable(orb, { stageId: 'depthformer', codebookIdx: q });
    depthGroup.add(orb);
    depthStepOrbs.push({ orb, mat, basePos: orb.position.clone(), baseHue });
  }
  addLabel('depthformer', 'Depthformer (6L × 8–12 RVQ)', 'Click any orb q0–q11 for Codebook Lab', new THREE.Vector3(12.8, 5.75, 0));

  // --- STAGE 7: SpectroStream Decoder + Output Waveform ---
  const ssDecGroup = new THREE.Group();
  ssDecGroup.position.set(18.8, 1.5, 0);
  scene.add(ssDecGroup);
  stageHighlightGroups.set('ss-decoder', ssDecGroup);

  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const { mesh } = makeGlassBox(0.46 - t * 0.12, 1.8 + t * 1.6, 1.6 + t * 1.0, 0x10b981, 0.74, null);
    mesh.position.set(-1.6 + i * 0.56, 0, 0);
    registerClickable(mesh, { stageId: 'ss-decoder' });
    ssDecGroup.add(mesh);
    explodeItems.push({ obj: mesh, basePos: mesh.position.clone(), delta: new THREE.Vector3((i - 3) * 0.25, 0, 0) });
  }

  const outWaveBars = [];
  for (let i = 0; i < 14; i++) {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 1.0, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.75 }),
    );
    bar.position.set(2.7 + i * 0.22, 0, 0);
    registerClickable(bar, { stageId: 'ss-decoder' });
    ssDecGroup.add(bar);
    outWaveBars.push(bar);
  }
  addLabel('ss-decoder', 'SpectroStream Decoder', 'RVQ Sum + 7× Transposed ResNet + iSTFT', new THREE.Vector3(18.8, 4.3, 0));

  // --- Glowing Signal Pathways & Autoregressive Feedback Loop ---
  const flowDefs = [
    {
      stageId: 'ss-encoder',
      curve: new THREE.CatmullRomCurve3([new THREE.Vector3(-13.4, 1.5, 0), new THREE.Vector3(-10.5, 0.8, 0), new THREE.Vector3(-7.9, -1.1, 0)]),
      color: 0x38bdf8,
      speed: 0.75,
      count: 4,
    },
    {
      stageId: 'musiccoca',
      curve: new THREE.CatmullRomCurve3([new THREE.Vector3(-11.5, 5.1, -3.2), new THREE.Vector3(-9.6, 2.6, -1.8), new THREE.Vector3(-7.9, -1.0, -0.6)]),
      color: 0xc084fc,
      speed: 0.65,
      count: 3,
    },
    {
      stageId: 'encoder',
      curve: new THREE.LineCurve3(new THREE.Vector3(-5.6, -1.2, 1.9), new THREE.Vector3(-5.6, 5.9, 1.9)),
      color: 0x818cf8,
      speed: 0.9,
      count: 3,
    },
    {
      stageId: 'temporal-decoder',
      curve: new THREE.LineCurve3(new THREE.Vector3(5.4, -1.2, 2.0), new THREE.Vector3(5.4, 5.9, 2.0)),
      color: 0xa78bfa,
      speed: 0.9,
      count: 3,
    },
    {
      stageId: 'depthformer',
      curve: new THREE.CatmullRomCurve3([new THREE.Vector3(7.9, 5.75, 0), new THREE.Vector3(9.6, 4.4, 0), new THREE.Vector3(10.5, 3.0, 0), new THREE.Vector3(11.3, 0.4, 0)]),
      color: 0xfb7185,
      speed: 0.85,
      count: 3,
    },
    {
      stageId: 'ss-decoder',
      curve: new THREE.CatmullRomCurve3([new THREE.Vector3(15.2, 1.8, 0), new THREE.Vector3(16.3, 1.6, 0), new THREE.Vector3(17.1, 1.5, 0)]),
      color: 0x34d399,
      speed: 0.9,
      count: 3,
    },
    {
      stageId: 'ss-decoder',
      curve: new THREE.CatmullRomCurve3([
        new THREE.Vector3(15.0, 0.2, 0.8),
        new THREE.Vector3(14.0, -2.05, 3.6),
        new THREE.Vector3(9.2, -2.1, 4.4),
        new THREE.Vector3(4.2, -1.9, 3.1),
        new THREE.Vector3(5.4, -1.35, 1.6),
      ]),
      color: 0xfb7185,
      speed: 0.55,
      count: 5,
      thick: 0.08,
    },
  ];

  const animatedPulses = [];
  for (const def of flowDefs) {
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(def.curve, 36, def.thick ?? 0.055, 8, false),
      new THREE.MeshStandardMaterial({
        color: def.color,
        emissive: def.color,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.45,
      }),
    );
    scene.add(tube);

    for (let i = 0; i < def.count; i++) {
      const pulse = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 12, 12),
        new THREE.MeshBasicMaterial({ color: def.color }),
      );
      scene.add(pulse);
      animatedPulses.push({ mesh: pulse, curve: def.curve, offset: i / def.count, speed: def.speed, stageId: def.stageId });
    }
  }

  for (let i = 0; i < crossCurves.length; i += 2) {
    const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
    scene.add(pulse);
    animatedPulses.push({ mesh: pulse, curve: crossCurves[i], offset: i / crossCurves.length, speed: 0.8, stageId: 'cross-attn' });
  }

  // --- Raycasting (click to select, double-click to drill into Layer X-Ray / Codebook Lab) ---
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDownPos = { x: 0, y: 0 };

  function pickAt(clientX, clientY) {
    pointer.x = (clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(clickableMeshes, false);
    return hits.length > 0 ? hits[0].object : null;
  }

  renderer.domElement.addEventListener('pointerdown', (e) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
    cameraGoal = null;
  });

  renderer.domElement.addEventListener('pointermove', (e) => {
    const hit = pickAt(e.clientX, e.clientY);
    if (hit !== hoveredMesh) {
      hoveredMesh = hit;
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    }
  });

  renderer.domElement.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 6) return;
    const hit = pickAt(e.clientX, e.clientY);
    if (hit && hit.userData.stageId) {
      onSelect(hit.userData, true);
    }
  });

  renderer.domElement.addEventListener('dblclick', (e) => {
    const hit = pickAt(e.clientX, e.clientY);
    if (hit && hit.userData.stageId) {
      onDrill(hit.userData);
    }
  });

  // --- Public API ---
  function applyVariant(variant) {
    activeVariant = variant;

    // Tint backbone vs depthformer to visually reflect quantization precision (e.g. Mixed 8/5-bit!)
    const bitsToTint = (bits, baseColor) => {
      const c = baseColor.clone();
      if (bits === 4) c.lerp(new THREE.Color(0x10b981), 0.25);
      else if (bits === 5) c.lerp(new THREE.Color(0x38bdf8), 0.22);
      else if (bits === 6) c.lerp(new THREE.Color(0xa78bfa), 0.14);
      else if (bits === 8) c.lerp(new THREE.Color(0xfbbf24), 0.14);
      return c;
    };

    for (const item of backboneMaterials) {
      item.mat.color.copy(bitsToTint(variant.backboneBits, item.baseColor));
      item.mat.opacity = 0.62 + (variant.backboneBits / 8) * 0.18;
    }
    for (const item of depthMaterials) {
      item.mat.color.copy(bitsToTint(variant.depthBits, item.baseColor));
      item.mat.opacity = 0.66 + (variant.depthBits / 8) * 0.16;
    }

    // Visually dim & detach skipped RVQ codebook orbs (q8..q11 when activeCodebooks === 8!)
    for (let q = 0; q < depthStepOrbs.length; q++) {
      const active = q < variant.activeCodebooks;
      const item = depthStepOrbs[q];
      item.mat.opacity = active ? 1.0 : 0.18;
      item.mat.color.setHSL(item.baseHue, active ? 0.9 : 0.1, active ? 0.62 : 0.35);
      item.orb.position.copy(item.basePos);
      if (!active) item.orb.position.x += 0.55;
    }
  }

  function highlightSelection(stageId, layerIdx = null) {
    // Reset previous highlighted layer slab
    if (selectedKey && layerMeshesByKey.has(selectedKey)) {
      const prev = layerMeshesByKey.get(selectedKey);
      prev.edgeMat.color.set(prev.baseEdgeColor ?? 0x818cf8);
      prev.edgeMat.opacity = 0.68;
      prev.mat.emissiveIntensity = 0.18;
    }
    selectedKey = null;
    if (layerIdx !== null && layerMeshesByKey.has(`${stageId}:${layerIdx}`)) {
      selectedKey = `${stageId}:${layerIdx}`;
      const cur = layerMeshesByKey.get(selectedKey);
      cur.edgeMat.color.set(0x38bdf8);
      cur.edgeMat.opacity = 1.0;
      cur.mat.emissiveIntensity = 0.52;
    }

    for (const a of labelAnchors) {
      a.el.classList.toggle('selected', a.stageId === stageId);
    }
  }

  function flyToStage(stageId, layerIdx = null) {
    const stage = STAGES.find((s) => s.id === stageId);
    if (!stage) return;
    const pos = new THREE.Vector3(...stage.cam.pos);
    const target = new THREE.Vector3(...stage.cam.target);
    if (layerIdx !== null && (stageId === 'encoder' || stageId === 'temporal-decoder')) {
      const y = -1.1 + layerIdx * 0.76;
      target.y = y;
      pos.y = y + 2.1;
      pos.z = 11.5;
    } else if (layerIdx !== null && stageId === 'depthformer') {
      const y = 0.4 + layerIdx * 0.68;
      target.y = y;
      pos.y = y + 1.8;
      pos.z = 10.5;
    }
    cameraGoal = { pos, target };
  }

  function setExplode(amount) {
    for (const item of explodeItems) {
      item.obj.position.copy(item.basePos).addScaledVector(item.delta, amount);
    }
    for (const a of labelAnchors) {
      if (a.stageId === 'encoder' || a.stageId === 'temporal-decoder') a.pos.y = a.basePos.y + amount * 2.3;
      else if (a.stageId === 'depthformer') a.pos.y = a.basePos.y + amount * 1.15;
    }
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Render loop
  const clock = new THREE.Clock();
  let simTime = 0;
  const projVec = new THREE.Vector3();

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    if (playing) {
      const speedMul = 40.0 / activeVariant.medianMs;
      simTime += dt * flowSpeed * speedMul;
    }

    for (let i = 0; i < inWaveBars.length; i++) {
      inWaveBars[i].scale.y = 0.35 + 1.45 * Math.abs(Math.sin(simTime * 5.2 + i * 0.45) * Math.cos(simTime * 2.1 + i * 0.2));
    }
    for (let i = 0; i < outWaveBars.length; i++) {
      outWaveBars[i].scale.y = 0.4 + 1.55 * Math.abs(Math.sin(simTime * 4.4 - i * 0.42) * Math.sin(simTime * 1.7 + i * 0.3));
    }

    for (const p of animatedPulses) {
      const u = (simTime * p.speed * 0.45 + p.offset) % 1;
      p.curve.getPointAt(u, p.mesh.position);
    }

    // Depthformer autoregressive micro-step cascade (only active codebooks!)
    const activeCount = activeVariant.activeCodebooks;
    const activeDepthStep = Math.floor((simTime * 10.5) % activeCount);
    for (let q = 0; q < depthStepOrbs.length; q++) {
      const item = depthStepOrbs[q];
      if (q >= activeCount) {
        item.orb.scale.setScalar(0.65);
        item.mat.emissiveIntensity = 0.05;
      } else {
        const isCurrent = q === activeDepthStep;
        item.orb.scale.setScalar(isCurrent ? 1.55 : 0.96);
        item.mat.emissiveIntensity = isCurrent ? 2.0 : 0.4;
      }
    }

    if (cameraGoal) {
      camera.position.lerp(cameraGoal.pos, 0.08);
      controls.target.lerp(cameraGoal.target, 0.08);
      if (camera.position.distanceTo(cameraGoal.pos) < 0.08 && controls.target.distanceTo(cameraGoal.target) < 0.08) {
        cameraGoal = null;
      }
    }

    controls.update();
    renderer.render(scene, camera);

    if (showLabels) {
      for (const a of labelAnchors) {
        projVec.copy(a.pos).project(camera);
        const visible = projVec.z < 1 && projVec.x >= -1.08 && projVec.x <= 1.08 && projVec.y >= -1.08 && projVec.y <= 1.08;
        a.el.style.opacity = visible ? '1' : '0';
        if (visible) {
          a.el.style.left = `${(projVec.x * 0.5 + 0.5) * window.innerWidth}px`;
          a.el.style.top = `${(-projVec.y * 0.5 + 0.5) * window.innerHeight}px`;
        }
      }
    }
  }

  applyVariant(activeVariant);
  animate();

  return {
    applyVariant,
    highlightSelection,
    flyToStage,
    setExplode,
    setPlaying: (v) => { playing = v; },
    setFlowSpeed: (v) => { flowSpeed = v; },
    setShowLabels: (v) => {
      showLabels = v;
      labelsLayer.style.display = v ? 'block' : 'none';
    },
  };
}
