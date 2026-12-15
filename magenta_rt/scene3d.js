import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MODEL_VARIANTS, STAGES, LAYER_BLUEPRINTS } from './modelData.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Generates deterministic mock matrices & activations for the 3D zoomed-in MatMul view,
 * quantized live to the active variant's bit width (4 / 5 / 6 / 8-bit).
 */
function buildMicroMatMulData(stageId, layerIdx, bits) {
  const rng = mulberry32(hashStr(`${stageId}:${layerIdx}:micro`));
  const rows = 5;
  const cols = 6;
  const levels = (1 << bits) - 1;
  const minW = -0.095;
  const maxW = 0.095;
  const scale = (maxW - minW) / Math.max(1, levels);

  const x = Array.from({ length: cols }, () => Number(((rng() * 2 - 1) * 0.92).toFixed(2)));
  const W = [];
  const y = [];

  for (let r = 0; r < rows; r++) {
    const row = [];
    let acc = 0;
    for (let c = 0; c < cols; c++) {
      const raw = (rng() * 2 - 1) * 0.09;
      const q = Math.max(0, Math.min(levels, Math.round((raw - minW) / scale)));
      const deq = minW + q * scale;
      row.push({ raw, q, deq });
      acc += x[c] * deq;
    }
    W.push(row);
    y.push(acc);
  }
  return { rows, cols, bits, levels: levels + 1, scale, minW, x, W, y };
}

/**
 * Draws a crisp 2D weight heatmap + optional micro numbers onto a canvas for 3D matrix blocks.
 */
function paintSmallMatrixTexture(canvas, label, shapeStr, seedKey, showNumbers, activeRow, bits) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  // Studio Precision obsidian card surface
  ctx.fillStyle = '#111114';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(122, 133, 255, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, W - 4, H - 4);

  // Header strip
  ctx.fillStyle = '#16161a';
  ctx.fillRect(4, 4, W - 8, 44);
  ctx.fillStyle = '#f4f4f5';
  ctx.font = '700 21px Inter, -apple-system, sans-serif';
  ctx.fillText(label, 14, 32);
  ctx.fillStyle = '#939cff';
  ctx.font = '600 15px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(shapeStr, W - 14, 31);
  ctx.textAlign = 'left';

  const rng = mulberry32(hashStr(seedKey));
  const cols = showNumbers ? 4 : 10;
  const rows = showNumbers ? 4 : 7;
  const padX = 12;
  const padY = 56;
  const cellW = (W - padX * 2) / cols;
  const cellH = (H - padY - 12) / rows;
  const levels = (1 << bits) - 1;

  for (let r = 0; r < rows; r++) {
    const isHit = r === activeRow % rows;
    for (let c = 0; c < cols; c++) {
      const val = (rng() * 2 - 1) * 0.095;
      const t = Math.min(1, Math.abs(val) / 0.095);
      const fill =
        val >= 0
          ? `rgba(122, 133, 255, ${(0.18 + t * 0.65).toFixed(2)})`
          : `rgba(52, 211, 153, ${(0.14 + t * 0.55).toFixed(2)})`;
      const x = padX + c * cellW;
      const y = padY + r * cellH;
      ctx.fillStyle = fill;
      ctx.fillRect(x + 2, y + 2, cellW - 4, cellH - 4);

      if (isHit) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x + 2, y + 2, cellW - 4, cellH - 4);
      }

      if (showNumbers) {
        const q = Math.max(0, Math.min(levels, Math.round(((val + 0.095) / 0.19) * levels)));
        ctx.fillStyle = '#f4f4f5';
        ctx.font = '700 15px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText(`${val >= 0 ? '+' : ''}${val.toFixed(2)}`, x + 7, y + cellH * 0.48);
        ctx.fillStyle = '#a1a1aa';
        ctx.font = '600 12px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText(`q=${q}`, x + 7, y + cellH * 0.8);
      }
    }
  }
}

/**
 * Draws the ultra-crisp 3D Live Multiplication Board (y = x · W^T) shown when zoomed right into a layer!
 */
function paintLiveMatMulBoard(canvas, meta, data, activeRow, activeCol) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  // Obsidian carbon card matching guitarist.tools dark mode
  ctx.fillStyle = 'rgba(13, 13, 16, 0.96)';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(122, 133, 255, 0.65)';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, W - 4, H - 4);

  // Top specular highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fillRect(4, 4, W - 8, 2);

  // Title header
  ctx.fillStyle = '#7a85ff';
  ctx.font = '700 16px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`MICRO ZOOM · ${meta.stageTitle.toUpperCase()} L${meta.layerIdx} · ${meta.matrixName} ${meta.matrixShape}`, 24, 34);

  ctx.fillStyle = '#34d399';
  ctx.textAlign = 'right';
  ctx.fillText(`${data.bits}-bit (${data.levels} levels · group=64)`, W - 24, 34);
  ctx.textAlign = 'left';

  // Section labels & spacing (zero overlap!)
  const xLeft = 24;
  const wLeft = 176;
  const yLeft = 874;
  const xRowY = 64;
  const gridTop = 112;
  const cellW = 108;
  const cellH = 62;

  ctx.fillStyle = '#a1a1aa';
  ctx.font = '600 13px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('Active Multiply', xLeft, 58);
  ctx.fillText('Input Vector xᵀ · Weight Matrix Wᵀ (dequant ŵ & packed int q)', wLeft, 58);
  ctx.fillText('Output y', yLeft, 58);

  // Draw Input Vector x pills cleanly above the matrix columns
  for (let c = 0; c < data.cols; c++) {
    const bx = wLeft + c * cellW;
    const isHit = c === activeCol;
    ctx.fillStyle = isHit ? 'rgba(251, 191, 36, 0.24)' : '#16161a';
    ctx.fillRect(bx + 2, xRowY, cellW - 6, 36);
    ctx.strokeStyle = isHit ? '#fbbf24' : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = isHit ? 2.5 : 1;
    ctx.strokeRect(bx + 2, xRowY, cellW - 6, 36);

    ctx.fillStyle = isHit ? '#fde68a' : '#e4e4e7';
    ctx.font = '700 16px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(`x${c}: ${data.x[c] >= 0 ? '+' : ''}${data.x[c].toFixed(2)}`, bx + 10, xRowY + 24);
  }

  // Left vertical summary of x (with multiplication dot symbol)
  ctx.fillStyle = '#16161a';
  ctx.fillRect(xLeft, gridTop, 128, data.rows * cellH - 4);
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(xLeft, gridTop, 128, data.rows * cellH - 4);
  ctx.fillStyle = '#a1a1aa';
  ctx.font = '600 14px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('Active Term', xLeft + 14, gridTop + 34);
  const xv = data.x[activeCol];
  const wCell = data.W[activeRow][activeCol];
  const prod = xv * wCell.deq;
  ctx.fillStyle = '#fbbf24';
  ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`x[${activeCol}]`, xLeft + 14, gridTop + 72);
  ctx.fillStyle = '#f4f4f5';
  ctx.fillText(`${xv >= 0 ? '+' : ''}${xv.toFixed(2)}`, xLeft + 14, gridTop + 98);
  ctx.fillStyle = '#7a85ff';
  ctx.fillText(`× ŵ[${activeRow},${activeCol}]`, xLeft + 14, gridTop + 140);
  ctx.fillStyle = '#f4f4f5';
  ctx.fillText(`${wCell.deq >= 0 ? '+' : ''}${wCell.deq.toFixed(3)}`, xLeft + 14, gridTop + 166);
  ctx.fillStyle = '#34d399';
  ctx.fillText('= product', xLeft + 14, gridTop + 210);
  ctx.fillStyle = '#6ee7b7';
  ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`${prod >= 0 ? '+' : ''}${prod.toFixed(4)}`, xLeft + 14, gridTop + 240);

  // Multiply symbol
  ctx.fillStyle = '#7a85ff';
  ctx.font = '700 28px Inter, sans-serif';
  ctx.fillText('·', wLeft - 19, gridTop + activeRow * cellH + 38);

  // Weight Matrix W grid with real individual numbers + quantized integer q!
  for (let r = 0; r < data.rows; r++) {
    const isActiveRow = r === activeRow;
    for (let c = 0; c < data.cols; c++) {
      const cell = data.W[r][c];
      const cx = wLeft + c * cellW;
      const cy = gridTop + r * cellH;
      const isHitCell = isActiveRow && c === activeCol;
      const intensity = Math.min(1, Math.abs(cell.deq) / 0.095);

      if (isHitCell) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.28)';
      } else if (isActiveRow) {
        ctx.fillStyle = cell.deq >= 0 ? 'rgba(122, 133, 255, 0.26)' : 'rgba(52, 211, 153, 0.22)';
      } else {
        ctx.fillStyle =
          cell.deq >= 0
            ? `rgba(122, 133, 255, ${(0.07 + intensity * 0.16).toFixed(2)})`
            : `rgba(52, 211, 153, ${(0.06 + intensity * 0.14).toFixed(2)})`;
      }
      ctx.fillRect(cx + 2, cy + 2, cellW - 6, cellH - 6);

      ctx.strokeStyle = isHitCell
        ? '#fbbf24'
        : isActiveRow
          ? 'rgba(147, 156, 255, 0.72)'
          : 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = isHitCell ? 3 : isActiveRow ? 1.8 : 1;
      ctx.strokeRect(cx + 2, cy + 2, cellW - 6, cellH - 6);

      // Weight float number
      ctx.fillStyle = isActiveRow ? '#ffffff' : '#d4d4d8';
      ctx.font = '700 17px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(`${cell.deq >= 0 ? '+' : ''}${cell.deq.toFixed(3)}`, cx + 10, cy + 27);

      // Packed quantized integer
      ctx.fillStyle = isHitCell ? '#fde68a' : '#34d399';
      ctx.font = '600 13px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(`q=${cell.q}`, cx + 10, cy + 48);
    }

    // Equals arrow into Output y
    const oy = gridTop + r * cellH;
    if (isActiveRow) {
      ctx.fillStyle = '#34d399';
      ctx.font = '700 22px Inter, sans-serif';
      ctx.fillText('=', yLeft - 30, oy + 36);
    }

    // Output Vector y[r] cell
    const computed = r <= activeRow;
    let partial = 0;
    if (r < activeRow) {
      partial = data.y[r];
    } else if (r === activeRow) {
      for (let k = 0; k <= activeCol; k++) partial += data.x[k] * data.W[r][k].deq;
    }

    ctx.fillStyle = isActiveRow
      ? 'rgba(52, 211, 153, 0.22)'
      : computed
        ? '#16161a'
        : 'rgba(17, 17, 20, 0.7)';
    ctx.fillRect(yLeft, oy + 2, 126, cellH - 6);
    ctx.strokeStyle = isActiveRow ? '#34d399' : 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = isActiveRow ? 2.5 : 1;
    ctx.strokeRect(yLeft, oy + 2, 126, cellH - 6);

    ctx.fillStyle = isActiveRow ? '#6ee7b7' : computed ? '#f4f4f5' : '#52525b';
    ctx.font = '700 17px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(
      computed ? `${partial >= 0 ? '+' : ''}${partial.toFixed(3)}` : '···',
      yLeft + 14,
      oy + 30,
    );
    ctx.fillStyle = '#8c8c9c';
    ctx.font = '600 12px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(`y[${r}]`, yLeft + 14, oy + 49);
  }

  // Bottom live running dot-product equation bar
  const eqY = gridTop + data.rows * cellH + 14;
  ctx.fillStyle = '#09090b';
  ctx.fillRect(24, eqY, W - 48, 56);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(24, eqY, W - 48, 56);

  let terms = [];
  let runningSum = 0;
  for (let k = 0; k <= Math.min(3, activeCol); k++) {
    const xvK = data.x[k];
    const wK = data.W[activeRow][k].deq;
    runningSum += xvK * wK;
    terms.push(`(${xvK >= 0 ? '+' : ''}${xvK.toFixed(2)}×${wK >= 0 ? '+' : ''}${wK.toFixed(2)})`);
  }
  for (let k = 4; k <= activeCol; k++) {
    runningSum += data.x[k] * data.W[activeRow][k].deq;
  }
  const suffix = activeCol > 3 ? ` + … (${activeCol + 1}/${data.cols})` : '';
  ctx.fillStyle = '#fde68a';
  ctx.font = '600 16px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`y[${activeRow}] = ${terms.join(' + ')}${suffix}  =  ${runningSum >= 0 ? '+' : ''}${runningSum.toFixed(4)}`, 40, eqY + 34);
}

/**
 * Interactive 3D WebGL scene for Magenta RealTime 3 (MRT3) styled in guitarist.tools
 * Studio Precision dark carbon palette, with 3-tier Semantic Zoom LOD:
 *   Macro (>17)  -> 3D Glass Architecture
 *   Mid   (10-17)-> Opened Layer revealing 3D Weight Matrices (W_Q, W_K/V, Attn, FFN W_up/W_down) + MatMul beams
 *   Micro (<10)  -> Razor-sharp Live Numbers & y = x · W^T Multiplication right in 3D space!
 */
export function createMrt3Scene({ canvasHost, labelsLayer, onSelect, onDrill, onZoomChange }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x22282c);
  scene.fog = new THREE.FogExp2(0x22282c, 0.0085);

  const isPortrait = () => window.innerWidth / Math.max(1, window.innerHeight) < 0.85;

  const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.08, 220);
  if (isPortrait()) {
    camera.position.set(0.5, 16.5, 62);
  } else {
    camera.position.set(3.2, 14.2, 42.5);
  }

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.domElement.style.touchAction = 'none';
  canvasHost.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.target.set(isPortrait() ? 0.5 : 3.2, 1.8, 0);
  controls.minDistance = 2.4;
  controls.maxDistance = 82;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.zoomSpeed = 1.15;

  // Calibrated architectural studio lighting (Brendan Bycroft / Dieter Rams aesthetic)
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.92);
  scene.add(ambientLight);
  const keyLight = new THREE.DirectionalLight(0xfffdf8, 1.15);
  keyLight.position.set(16, 30, 22);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0xcbd5e1, 0.65);
  rimLight.position.set(-20, 14, -18);
  scene.add(rimLight);
  const bottomLight = new THREE.PointLight(0x94a3b8, 0.35, 52);
  bottomLight.position.set(0, -3, 6);
  scene.add(bottomLight);

  let grid = new THREE.GridHelper(68, 34, 0x3c454a, 0x2a3136);
  grid.position.y = -2.3;
  scene.add(grid);

  const clickableMeshes = [];
  const labelAnchors = [];
  const backboneMaterials = [];
  const depthMaterials = [];
  const explodeItems = [];
  const depthStepOrbs = [];
  const layerRecords = []; // Every individually inspectable layer slab for 3D Zoom LOD
  const layerMeshesByKey = new Map();

  let selectedKey = null;
  let activeVariant = MODEL_VARIANTS.q8_cb8;
  let playing = true;
  let flowSpeed = 1.0;
  let showLabels = true;
  let cameraGoal = null;
  let hoveredMesh = null;
  let currentExplode = 0;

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

  function makeGlassBox(w, h, d, color, opacity = 0.86, domain = null) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.05,
      roughness: 0.52,
      metalness: 0.08,
      transparent: true,
      opacity,
    });
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x27272a, transparent: true, opacity: 0.32 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat));
    if (domain === 'backbone') backboneMaterials.push({ mat, edgeMat, baseColor: new THREE.Color(color), baseOpacity: opacity });
    if (domain === 'depth') depthMaterials.push({ mat, edgeMat, baseColor: new THREE.Color(color), baseOpacity: opacity });
    return { mesh, mat, edgeMat };
  }

  // --- STAGE 1: SpectroStream Audio Encoder ---
  const ssEncGroup = new THREE.Group();
  ssEncGroup.position.set(-16.2, 1.5, 0);
  scene.add(ssEncGroup);

  // --- STAGE 0: Live Guitar Input Sound Wave (clickable!) ---
  const inWaveBars = [];
  for (let i = 0; i < 14; i++) {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 1.0, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65 }),
    );
    bar.position.set(-5.2 + i * 0.22, 0, 0);
    registerClickable(bar, { stageId: 'input-wave' });
    ssEncGroup.add(bar);
    inWaveBars.push(bar);
  }
  const inWaveHitBox = new THREE.Mesh(
    new THREE.BoxGeometry(3.3, 2.7, 1.3),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  inWaveHitBox.position.set(-3.75, 0, 0);
  registerClickable(inWaveHitBox, { stageId: 'input-wave' });
  ssEncGroup.add(inWaveHitBox);
  addLabel('input-wave', 'Live Guitar Wave', '[1, 1920, 2] f32 · Click to inspect', new THREE.Vector3(-20.0, 3.35, 0));

  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const { mesh } = makeGlassBox(0.34 + t * 0.12, 3.4 - t * 1.6, 2.6 - t * 1.0, 0x38bdf8, 0.72, null);
    mesh.position.set(-1.6 + i * 0.56, 0, 0);
    registerClickable(mesh, { stageId: 'ss-encoder' });
    ssEncGroup.add(mesh);
    explodeItems.push({ obj: mesh, basePos: mesh.position.clone(), delta: new THREE.Vector3((i - 3) * 0.25, 0, 0) });
  }

  for (let q = 0; q < 8; q++) {
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 0.75 }),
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

  const { mesh: cocaBox } = makeGlassBox(3.4, 1.35, 2.2, 0xc084fc, 0.74, null);
  registerClickable(cocaBox, { stageId: 'musiccoca', layerIdx: 0 });
  condGroup.add(cocaBox);

  for (let i = 0; i < 12; i++) {
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 12, 12),
      new THREE.MeshStandardMaterial({
        color: i < 6 ? 0xc084fc : 0x52525b,
        emissive: i < 6 ? 0x9333ea : 0x27272a,
        emissiveIntensity: i < 6 ? 0.72 : 0.15,
      }),
    );
    orb.position.set(-1.35 + i * 0.245, -1.05, 0.45);
    registerClickable(orb, { stageId: 'musiccoca', layerIdx: 0 });
    condGroup.add(orb);
  }
  for (let i = 0; i < 4; i++) {
    const cube = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.26, 0.26),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.65 }),
    );
    cube.position.set(-0.6 + i * 0.42, -1.05, -0.45);
    registerClickable(cube, { stageId: 'musiccoca', layerIdx: 0 });
    condGroup.add(cube);
  }
  addLabel('musiccoca', 'MusicCoCa + Role + CFG', '12 Style + 8 Audio + Role + 3 CFG → 3072d', new THREE.Vector3(-11.5, 7.7, -3.2));

  // --- STAGE 3: 10-Layer Streaming Encoder ---
  const encGroup = new THREE.Group();
  encGroup.position.set(-5.6, 0.0, 0);
  scene.add(encGroup);

  for (let l = 0; l < 10; l++) {
    const y = -1.1 + l * 0.76;
    const pivot = new THREE.Group();
    pivot.position.set(0, y, 0);

    const { mesh: slab, mat, edgeMat } = makeGlassBox(4.4, 0.46, 3.6, 0x5e6ad2, 0.74, 'backbone');
    registerClickable(slab, { stageId: 'encoder', layerIdx: l });
    pivot.add(slab);

    const headBar = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.11, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x939cff, emissive: 0x5e6ad2, emissiveIntensity: 0.85 }),
    );
    headBar.position.set(0, 0.14, 1.82);
    registerClickable(headBar, { stageId: 'encoder', layerIdx: l });
    pivot.add(headBar);

    const { mesh: kvBar } = makeGlassBox(4.0, 0.22, 0.72, 0x10b981, 0.62, null);
    kvBar.position.set(0, 0, -2.35);
    registerClickable(kvBar, { stageId: 'encoder', layerIdx: l });
    pivot.add(kvBar);

    encGroup.add(pivot);
    const rec = {
      key: `encoder:${l}`,
      stageId: 'encoder',
      layerIdx: l,
      parentGroup: encGroup,
      pivot,
      slab,
      headBar,
      kvBar,
      mat,
      edgeMat,
      baseEdgeColor: 0x5e6ad2,
      baseY: y,
      explodeDeltaY: (l - 4.5) * 0.5,
      width: 4.4,
      depth: 3.6,
    };
    layerMeshesByKey.set(rec.key, rec);
    layerRecords.push(rec);
  }
  addLabel('encoder', 'Streaming Encoder (10L)', 'Zoom in close to see live matrices & numbers', new THREE.Vector3(-5.6, 6.95, 0));

  // --- STAGE 5: 10-Layer Temporal Decoder ---
  const decGroup = new THREE.Group();
  decGroup.position.set(5.4, 0.0, 0);
  scene.add(decGroup);

  for (let l = 0; l < 10; l++) {
    const y = -1.1 + l * 0.76;
    const pivot = new THREE.Group();
    pivot.position.set(0, y, 0);

    const { mesh: slab, mat, edgeMat } = makeGlassBox(4.8, 0.46, 3.8, 0x7a85ff, 0.74, 'backbone');
    registerClickable(slab, { stageId: 'temporal-decoder', layerIdx: l });
    pivot.add(slab);

    const xAttnStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.24, 3.2),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.82 }),
    );
    xAttnStrip.position.set(-2.45, 0, 0);
    registerClickable(xAttnStrip, { stageId: 'cross-attn', layerIdx: l });
    pivot.add(xAttnStrip);

    const { mesh: kvBar } = makeGlassBox(4.2, 0.22, 0.72, 0x34d399, 0.6, null);
    kvBar.position.set(0, 0, -2.45);
    registerClickable(kvBar, { stageId: 'temporal-decoder', layerIdx: l });
    pivot.add(kvBar);

    decGroup.add(pivot);
    const rec = {
      key: `temporal-decoder:${l}`,
      stageId: 'temporal-decoder',
      layerIdx: l,
      parentGroup: decGroup,
      pivot,
      slab,
      headBar: xAttnStrip,
      kvBar,
      mat,
      edgeMat,
      baseEdgeColor: 0x7a85ff,
      baseY: y,
      explodeDeltaY: (l - 4.5) * 0.5,
      width: 4.8,
      depth: 3.8,
    };
    layerMeshesByKey.set(rec.key, rec);
    layerRecords.push(rec);
  }
  addLabel('temporal-decoder', 'Temporal Decoder (10L)', 'Zoom in for Self-Attn (DAD 0.9) + FFN matrices', new THREE.Vector3(5.4, 6.95, 0));

  // --- STAGE 4: Cross-Attention Bridges ---
  const crossGroup = new THREE.Group();
  scene.add(crossGroup);

  const crossCurves = [];
  const encOutPos = new THREE.Vector3(-3.3, 5.75, -0.4);
  for (let l = 0; l < 10; l++) {
    const targetPos = new THREE.Vector3(2.9, -1.1 + l * 0.76, 0);
    const mid = new THREE.Vector3(-0.2, (encOutPos.y + targetPos.y) * 0.5 + 0.35, -0.8 + (l / 9) * 1.2);
    const curve = new THREE.QuadraticBezierCurve3(encOutPos, mid, targetPos);
    crossCurves.push(curve);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 24, 0.042, 8, false),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xd97706,
        emissiveIntensity: 0.58,
        transparent: true,
        opacity: 0.52,
      }),
    );
    registerClickable(tube, { stageId: 'cross-attn', layerIdx: l });
    crossGroup.add(tube);
  }
  addLabel('cross-attn', 'Streaming Cross-Attention', 'Encoder KV[50] → All 10 Decoder Layers', new THREE.Vector3(-0.1, 4.95, 0));

  // --- STAGE 6: 6-Layer Depthformer + 12 RVQ Orbs ---
  const depthGroup = new THREE.Group();
  depthGroup.position.set(12.8, 0.8, 0);
  scene.add(depthGroup);

  const { mesh: adapter } = makeGlassBox(0.55, 1.5, 1.8, 0xf87171, 0.72, 'depth');
  adapter.position.set(-2.35, 2.2, 0);
  registerClickable(adapter, { stageId: 'depthformer', layerIdx: 0 });
  depthGroup.add(adapter);

  for (let l = 0; l < 6; l++) {
    const y = -0.4 + l * 0.68;
    const pivot = new THREE.Group();
    pivot.position.set(0, y, 0);

    const { mesh: slab, mat, edgeMat } = makeGlassBox(2.8, 0.42, 2.4, 0xf87171, 0.74, 'depth');
    registerClickable(slab, { stageId: 'depthformer', layerIdx: l });
    pivot.add(slab);
    depthGroup.add(pivot);

    const rec = {
      key: `depthformer:${l}`,
      stageId: 'depthformer',
      layerIdx: l,
      parentGroup: depthGroup,
      pivot,
      slab,
      mat,
      edgeMat,
      baseEdgeColor: 0xf87171,
      baseY: y,
      explodeDeltaY: (l - 2.5) * 0.44,
      width: 2.8,
      depth: 2.4,
    };
    layerMeshesByKey.set(rec.key, rec);
    layerRecords.push(rec);
  }

  for (let q = 0; q < 12; q++) {
    const baseHue = 0.96 - q * 0.036;
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color().setHSL(baseHue, 0.82, 0.64),
      emissive: new THREE.Color().setHSL(baseHue, 0.82, 0.45),
      emissiveIntensity: 0.48,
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
  addLabel('depthformer', 'Depthformer (6L × 8–12 RVQ)', 'Click any orb q0–q11 or zoom in for matrices', new THREE.Vector3(12.8, 5.75, 0));

  // --- STAGE 7: SpectroStream Decoder ---
  const ssDecGroup = new THREE.Group();
  ssDecGroup.position.set(18.8, 1.5, 0);
  scene.add(ssDecGroup);

  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const { mesh } = makeGlassBox(0.46 - t * 0.12, 1.8 + t * 1.6, 1.6 + t * 1.0, 0x10b981, 0.72, null);
    mesh.position.set(-1.6 + i * 0.56, 0, 0);
    registerClickable(mesh, { stageId: 'ss-decoder' });
    ssDecGroup.add(mesh);
    explodeItems.push({ obj: mesh, basePos: mesh.position.clone(), delta: new THREE.Vector3((i - 3) * 0.25, 0, 0) });
  }

  const outWaveBars = [];
  for (let i = 0; i < 14; i++) {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 1.0, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.7 }),
    );
    bar.position.set(2.7 + i * 0.22, 0, 0);
    registerClickable(bar, { stageId: 'output-wave' });
    ssDecGroup.add(bar);
    outWaveBars.push(bar);
  }
  const outWaveHitBox = new THREE.Mesh(
    new THREE.BoxGeometry(3.3, 2.7, 1.3),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  outWaveHitBox.position.set(4.15, 0, 0);
  registerClickable(outWaveHitBox, { stageId: 'output-wave' });
  ssDecGroup.add(outWaveHitBox);
  addLabel('ss-decoder', 'SpectroStream Decoder', 'RVQ Sum + 7× Transposed ResNet + iSTFT', new THREE.Vector3(18.8, 4.3, 0));
  addLabel('output-wave', 'AI Band Stereo Wave', '[1, 2, 1920] i16 · Click to inspect', new THREE.Vector3(23.0, 3.35, 0));

  // --- Glowing Signal Pathways ---
  const flowDefs = [
    {
      curve: new THREE.CatmullRomCurve3([new THREE.Vector3(-13.4, 1.5, 0), new THREE.Vector3(-10.5, 0.8, 0), new THREE.Vector3(-7.9, -1.1, 0)]),
      color: 0x38bdf8,
      speed: 0.75,
      count: 4,
    },
    {
      curve: new THREE.CatmullRomCurve3([new THREE.Vector3(-11.5, 5.1, -3.2), new THREE.Vector3(-9.6, 2.6, -1.8), new THREE.Vector3(-7.9, -1.0, -0.6)]),
      color: 0xc084fc,
      speed: 0.65,
      count: 3,
    },
    {
      curve: new THREE.LineCurve3(new THREE.Vector3(-5.6, -1.2, 1.9), new THREE.Vector3(-5.6, 5.9, 1.9)),
      color: 0x7a85ff,
      speed: 0.9,
      count: 3,
      stackSpine: true,
    },
    {
      curve: new THREE.LineCurve3(new THREE.Vector3(5.4, -1.2, 2.0), new THREE.Vector3(5.4, 5.9, 2.0)),
      color: 0x939cff,
      speed: 0.9,
      count: 3,
      stackSpine: true,
    },
    {
      curve: new THREE.CatmullRomCurve3([new THREE.Vector3(7.9, 5.75, 0), new THREE.Vector3(9.6, 4.4, 0), new THREE.Vector3(10.5, 3.0, 0), new THREE.Vector3(11.3, 0.4, 0)]),
      color: 0xf87171,
      speed: 0.85,
      count: 3,
    },
    {
      curve: new THREE.CatmullRomCurve3([new THREE.Vector3(15.2, 1.8, 0), new THREE.Vector3(16.3, 1.6, 0), new THREE.Vector3(17.1, 1.5, 0)]),
      color: 0x34d399,
      speed: 0.9,
      count: 3,
    },
    {
      curve: new THREE.CatmullRomCurve3([
        new THREE.Vector3(15.0, 0.2, 0.8),
        new THREE.Vector3(14.0, -2.05, 3.6),
        new THREE.Vector3(9.2, -2.1, 4.4),
        new THREE.Vector3(4.2, -1.9, 3.1),
        new THREE.Vector3(5.4, -1.35, 1.6),
      ]),
      color: 0xf87171,
      speed: 0.55,
      count: 5,
      thick: 0.075,
    },
  ];

  const animatedPulses = [];
  const stackSpineObjects = [];
  for (const def of flowDefs) {
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(def.curve, 36, def.thick ?? 0.05, 8, false),
      new THREE.MeshStandardMaterial({
        color: def.color,
        emissive: def.color,
        emissiveIntensity: 0.4,
        transparent: true,
        opacity: 0.42,
      }),
    );
    scene.add(tube);
    if (def.stackSpine) stackSpineObjects.push(tube);
    for (let i = 0; i < def.count; i++) {
      const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 12), new THREE.MeshBasicMaterial({ color: def.color }));
      scene.add(pulse);
      if (def.stackSpine) stackSpineObjects.push(pulse);
      animatedPulses.push({ mesh: pulse, curve: def.curve, offset: i / def.count, speed: def.speed });
    }
  }
  for (let i = 0; i < crossCurves.length; i += 2) {
    const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
    scene.add(pulse);
    animatedPulses.push({ mesh: pulse, curve: crossCurves[i], offset: i / crossCurves.length, speed: 0.8 });
  }

  // =========================================================================
  // 3D SEMANTIC ZOOM LOD RIG: Internal Matrices + Live Numbers & Multiplication
  // =========================================================================
  const microRig = new THREE.Group();
  microRig.visible = false;
  scene.add(microRig);

  // Mid-Zoom 3D Matrix Blocks arranged inside the opened layer slab (x -> W_Q -> W_KV -> Attn -> FFN W_up -> W_down -> y)
  const midMatricesGroup = new THREE.Group();
  microRig.add(midMatricesGroup);

  const MATRIX_SLOT_DEFS = [
    { x: -1.68, w: 0.74, h: 0.88, d: 0.14, fallbackLabel: 'W_Q', fallbackShape: '3072×3072' },
    { x: -0.84, w: 0.74, h: 0.88, d: 0.14, fallbackLabel: 'W_K/V', fallbackShape: '2×3072²' },
    { x: 0.0, w: 0.74, h: 0.88, d: 0.14, fallbackLabel: 'Attn', fallbackShape: '24h×50f' },
    { x: 0.88, w: 0.84, h: 0.96, d: 0.16, fallbackLabel: 'FFN W_up', fallbackShape: '8192×3072' },
    { x: 1.76, w: 0.74, h: 0.88, d: 0.14, fallbackLabel: 'W_down', fallbackShape: '3072×8192' },
  ];

  const midMatrixTiles = MATRIX_SLOT_DEFS.map((slot) => {
    const canvas = document.createElement('canvas');
    canvas.width = 360;
    canvas.height = 420;
    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    tex.colorSpace = THREE.SRGBColorSpace;

    const sideMat = new THREE.MeshStandardMaterial({
      color: 0x16161a,
      emissive: 0x5e6ad2,
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0,
    });
    const faceMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0,
    });
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(slot.w, slot.h, slot.d),
      [sideMat, sideMat, sideMat, sideMat, faceMat, faceMat],
    );
    mesh.position.set(slot.x, 0.08, 1.72);
    midMatricesGroup.add(mesh);
    return { mesh, canvas, tex, faceMat, sideMat, slot };
  });

  // Glowing 3D Vector Bars (Input x on left, Output y on right) + Multiplication Beams
  const vecXMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.9, transparent: true, opacity: 0 });
  const vecYMat = new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.9, transparent: true, opacity: 0 });
  const vecXBar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.96, 0.16), vecXMat);
  vecXBar.position.set(-2.26, 0.08, 1.72);
  midMatricesGroup.add(vecXBar);

  const vecYBar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.96, 0.16), vecYMat);
  vecYBar.position.set(2.3, 0.08, 1.72);
  midMatricesGroup.add(vecYBar);

  // Glowing multiplication sweep pulse travelling through the 5 3D matrices (x -> W -> y)
  const mulBeamGeo = new THREE.CylinderGeometry(0.022, 0.022, 4.56, 8);
  mulBeamGeo.rotateZ(Math.PI / 2);
  const mulBeamMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0 });
  const mulBeam = new THREE.Mesh(mulBeamGeo, mulBeamMat);
  mulBeam.position.set(0.02, 0.08, 1.88);
  midMatricesGroup.add(mulBeam);

  const mulDotMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0 });
  const mulDot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), mulDotMat);
  mulDot.position.set(0, 0.08, 1.92);
  midMatricesGroup.add(mulDot);

  // Micro-Zoom Ultra-Crisp 3D Live Numbers & MatMul Plane (y = x · W^T)
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 1024;
  boardCanvas.height = 516;
  const boardTex = new THREE.CanvasTexture(boardCanvas);
  boardTex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  boardTex.colorSpace = THREE.SRGBColorSpace;
  boardTex.minFilter = THREE.LinearFilter;
  boardTex.magFilter = THREE.LinearFilter;

  const boardMat = new THREE.MeshBasicMaterial({
    map: boardTex,
    transparent: true,
    opacity: 0,
    depthTest: false,
    side: THREE.DoubleSide,
  });
  const boardPlane = new THREE.Mesh(new THREE.PlaneGeometry(3.25, 1.64), boardMat);
  boardPlane.renderOrder = 25;
  boardPlane.position.set(0, 0.12, 2.08);
  microRig.add(boardPlane);

  // Micro state cache so we only repaint canvases when needed (~4-5 Hz)
  let focusedLayerKey = null;
  let focusedStageId = 'encoder';
  let activeMicroMatrixIdx = 3; // Default to FFN W_up (largest matrix!)
  let microData = null;
  let lastPaintTime = -1;
  let lastPaintBits = -1;
  let lastPaintMatrixIdx = -1;
  let lastPaintShowNums = null;
  let lastZoomTier = 'macro';
  let matmulStep = 0;

  function getLayerMatrixLabels(stageId) {
    if (stageId === 'temporal-decoder') {
      return [
        ['Self QKV', '3×3072²'],
        ['DAD α=0.9', '24h×50f'],
        ['Cross-Attn', '24h→Enc'],
        ['FFN W_up', '8192×3072'],
        ['W_down', '3072×8192'],
      ];
    }
    if (stageId === 'depthformer') {
      return [
        ['Adapt', '1024×3072'],
        ['W_Q/K/V', '3×1024²'],
        ['CB Attn', '8h×12cb'],
        ['FFN W_up', '4096×1024'],
        ['to_logits', '12294×1024'],
      ];
    }
    return [
      ['W_Q', '3072×3072'],
      ['W_K/V', '2×3072²'],
      ['RoPE Attn', '24h×50f'],
      ['FFN W_up', '8192×3072'],
      ['W_down', '3072×8192'],
    ];
  }

  function updateMicroTextures(rec, showSmallNums, activeRow, activeCol) {
    const bp = LAYER_BLUEPRINTS[rec.stageId] || LAYER_BLUEPRINTS.encoder;
    const bits = bp.precisionDomain === 'depth' ? activeVariant.depthBits : activeVariant.backboneBits;
    const labels = getLayerMatrixLabels(rec.stageId);
    const clampedMatIdx = Math.max(0, Math.min(labels.length - 1, activeMicroMatrixIdx));
    const [matName, matShape] = labels[clampedMatIdx];

    if (!microData || focusedLayerKey !== rec.key || lastPaintBits !== bits || lastPaintMatrixIdx !== clampedMatIdx) {
      microData = buildMicroMatMulData(`${rec.stageId}:m${clampedMatIdx}`, rec.layerIdx, bits);
      focusedLayerKey = rec.key;
      focusedStageId = rec.stageId;
      lastPaintBits = bits;
      lastPaintMatrixIdx = clampedMatIdx;
    }

    for (let i = 0; i < midMatrixTiles.length; i++) {
      const tile = midMatrixTiles[i];
      const [lbl, shp] = labels[i];
      paintSmallMatrixTexture(
        tile.canvas,
        lbl,
        shp,
        `${rec.key}:m${i}`,
        showSmallNums,
        activeRow,
        bits,
      );
      tile.tex.needsUpdate = true;
    }

    const stageTitle =
      rec.stageId === 'depthformer'
        ? 'Depthformer'
        : rec.stageId === 'temporal-decoder'
          ? 'Temporal Decoder'
          : 'Streaming Encoder';

    paintLiveMatMulBoard(
      boardCanvas,
      { stageTitle, layerIdx: rec.layerIdx, matrixName: matName, matrixShape: `[${matShape}]` },
      microData,
      activeRow,
      activeCol,
    );
    boardTex.needsUpdate = true;
  }

  // --- Raycasting ---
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
    lastPaintBits = -1; // force repaint of micro matrix numbers with new quantization bits

    const bitsToTint = (bits, baseColor) => {
      const c = baseColor.clone();
      if (bits === 4) c.lerp(new THREE.Color(0x10b981), 0.22);
      else if (bits === 5) c.lerp(new THREE.Color(0x38bdf8), 0.18);
      else if (bits === 6) c.lerp(new THREE.Color(0x939cff), 0.14);
      else if (bits === 8) c.lerp(new THREE.Color(0xfbbf24), 0.12);
      return c;
    };

    for (const item of backboneMaterials) {
      item.mat.color.copy(bitsToTint(variant.backboneBits, item.baseColor));
      item.baseOpacity = 0.62 + (variant.backboneBits / 8) * 0.16;
    }
    for (const item of depthMaterials) {
      item.mat.color.copy(bitsToTint(variant.depthBits, item.baseColor));
      item.baseOpacity = 0.66 + (variant.depthBits / 8) * 0.14;
    }

    for (let q = 0; q < depthStepOrbs.length; q++) {
      const active = q < variant.activeCodebooks;
      const item = depthStepOrbs[q];
      item.mat.opacity = active ? 1.0 : 0.16;
      item.mat.color.setHSL(item.baseHue, active ? 0.82 : 0.08, active ? 0.64 : 0.3);
      item.orb.position.copy(item.basePos);
      if (!active) item.orb.position.x += 0.55;
    }
  }

  function highlightSelection(stageId, layerIdx = null) {
    if (selectedKey && layerMeshesByKey.has(selectedKey)) {
      const prev = layerMeshesByKey.get(selectedKey);
      prev.edgeMat.color.set(prev.baseEdgeColor ?? 0x7a85ff);
      prev.edgeMat.opacity = 0.65;
      prev.mat.emissiveIntensity = 0.14;
    }
    selectedKey = null;
    if (layerIdx !== null && layerMeshesByKey.has(`${stageId}:${layerIdx}`)) {
      selectedKey = `${stageId}:${layerIdx}`;
      const cur = layerMeshesByKey.get(selectedKey);
      cur.edgeMat.color.set(0x939cff);
      cur.edgeMat.opacity = 1.0;
      cur.mat.emissiveIntensity = 0.44;
    }
    for (const bar of inWaveBars) {
      bar.material.emissiveIntensity = stageId === 'input-wave' ? 1.7 : 0.65;
    }
    for (const bar of outWaveBars) {
      bar.material.emissiveIntensity = stageId === 'output-wave' ? 1.7 : 0.7;
    }
    cocaBox.material.emissiveIntensity = stageId === 'musiccoca' ? 0.52 : 0.14;
    for (const a of labelAnchors) {
      a.el.classList.toggle('selected', a.stageId === stageId);
    }
  }

  function flyToStage(stageId, layerIdx = null) {
    const stage = STAGES.find((s) => s.id === stageId);
    if (!stage) return;
    const pos = new THREE.Vector3(...stage.cam.pos);
    const target = new THREE.Vector3(...stage.cam.target);
    if (isPortrait() && stageId === 'overview') {
      pos.set(0.5, 16.5, 62);
      target.set(0.5, 1.8, 0);
    } else if (isPortrait()) {
      pos.z *= 1.38;
    }
    if (layerIdx !== null && (stageId === 'encoder' || stageId === 'temporal-decoder')) {
      const y = -1.1 + layerIdx * 0.76 + (layerIdx - 4.5) * 0.5 * currentExplode;
      target.y = y;
      pos.y = y + 1.6;
      pos.z = isPortrait() ? 15.2 : 11.2;
    } else if (layerIdx !== null && stageId === 'depthformer') {
      const y = 0.4 + layerIdx * 0.68 + (layerIdx - 2.5) * 0.44 * currentExplode;
      target.y = y;
      pos.y = y + 1.4;
      pos.z = isPortrait() ? 13.8 : 10.0;
    }
    cameraGoal = { pos, target };
  }

  /**
   * Smoothly zooms straight into the 3D Micro Numbers & Live Multiplication view of a layer!
   */
  function zoomIntoNumbers(stageId = 'encoder', layerIdx = 4) {
    const validStage =
      stageId === 'encoder' || stageId === 'temporal-decoder' || stageId === 'depthformer'
        ? stageId
        : 'encoder';
    const maxL = validStage === 'depthformer' ? 5 : 9;
    const clampedIdx = Math.max(0, Math.min(maxL, layerIdx ?? 4));
    const rec = layerMeshesByKey.get(`${validStage}:${clampedIdx}`);
    if (!rec) return;

    highlightSelection(validStage, clampedIdx);
    const worldPos = new THREE.Vector3();
    rec.pivot.getWorldPosition(worldPos);
    const portraitZ = isPortrait() ? 11.5 : 6.15;
    cameraGoal = {
      pos: new THREE.Vector3(worldPos.x, worldPos.y + 0.15, worldPos.z + portraitZ),
      target: new THREE.Vector3(worldPos.x, worldPos.y + 0.12, worldPos.z + 1.65),
    };
  }

  function setExplode(amount) {
    currentExplode = amount;
    for (const item of explodeItems) {
      item.obj.position.copy(item.basePos).addScaledVector(item.delta, amount);
    }
    for (const a of labelAnchors) {
      if (a.stageId === 'encoder' || a.stageId === 'temporal-decoder') a.pos.y = a.basePos.y + amount * 2.3;
      else if (a.stageId === 'depthformer') a.pos.y = a.basePos.y + amount * 1.15;
    }
  }

  function handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener('resize', handleResize);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', handleResize);
  }

  // Render loop
  const clock = new THREE.Clock();
  let simTime = 0;
  const projVec = new THREE.Vector3();
  const tmpWorld = new THREE.Vector3();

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

    const activeCount = activeVariant.activeCodebooks;
    const activeDepthStep = Math.floor((simTime * 10.5) % activeCount);
    for (let q = 0; q < depthStepOrbs.length; q++) {
      const item = depthStepOrbs[q];
      if (q >= activeCount) {
        item.orb.scale.setScalar(0.65);
        item.mat.emissiveIntensity = 0.05;
      } else {
        const isCurrent = q === activeDepthStep;
        item.orb.scale.setScalar(isCurrent ? 1.52 : 0.95);
        item.mat.emissiveIntensity = isCurrent ? 1.9 : 0.38;
      }
    }

    if (cameraGoal) {
      const alpha = 1 - Math.exp(-6.5 * dt);
      camera.position.lerp(cameraGoal.pos, alpha);
      controls.target.lerp(cameraGoal.target, alpha);
      if (camera.position.distanceTo(cameraGoal.pos) < 0.05 && controls.target.distanceTo(cameraGoal.target) < 0.05) {
        camera.position.copy(cameraGoal.pos);
        controls.target.copy(cameraGoal.target);
        cameraGoal = null;
      }
    }

    controls.update();

    // --- 3D Semantic Zoom LOD: find nearest Transformer layer to camera ---
    let closestRec = null;
    let closestDist = Infinity;
    for (const rec of layerRecords) {
      rec.pivot.position.y = rec.baseY + rec.explodeDeltaY * currentExplode;
      rec.pivot.getWorldPosition(tmpWorld);
      const d = camera.position.distanceTo(tmpWorld);
      const score = rec.key === selectedKey ? d * 0.85 : d;
      if (score < closestDist) {
        closestDist = score;
        closestRec = rec;
      }
    }

    let actualDist = Infinity;
    if (closestRec) {
      closestRec.pivot.getWorldPosition(tmpWorld);
      actualDist = camera.position.distanceTo(tmpWorld);
    }

    const portraitPad = isPortrait() ? 5.4 : 0;
    const matrixReveal = THREE.MathUtils.clamp((16.0 + portraitPad - actualDist) / 5.0, 0, 1);
    const numberReveal = THREE.MathUtils.clamp((9.8 + portraitPad - actualDist) / 2.6, 0, 1);

    const showSpines = matrixReveal < 0.25;
    for (const obj of stackSpineObjects) obj.visible = showSpines;

    // Apply cutaway opacity & neighbor parting to open up the focused layer cleanly!
    for (const rec of layerRecords) {
      const isFocus = closestRec && rec.key === closestRec.key && matrixReveal > 0.02;
      if (isFocus) {
        rec.mat.opacity = THREE.MathUtils.lerp(0.74, 0.06, matrixReveal);
        rec.edgeMat.opacity = THREE.MathUtils.lerp(0.75, 0.25, matrixReveal);
        if (rec.headBar) rec.headBar.visible = matrixReveal < 0.25;
        if (rec.kvBar) rec.kvBar.visible = numberReveal < 0.25;
      } else {
        if (rec.headBar) rec.headBar.visible = true;
        if (rec.kvBar) rec.kvBar.visible = true;
        if (closestRec && rec.stageId === closestRec.stageId && matrixReveal > 0.02) {
          const diff = rec.layerIdx - closestRec.layerIdx;
          const sign = diff > 0 ? 1 : -1;
          rec.pivot.position.y += sign * 1.25 * matrixReveal;
          rec.mat.opacity = THREE.MathUtils.lerp(0.74, 0.22, numberReveal);
        } else {
          rec.mat.opacity = 0.74;
        }
      }
    }

    if (closestRec && matrixReveal > 0.02) {
      microRig.visible = true;
      closestRec.pivot.getWorldPosition(tmpWorld);
      microRig.position.copy(tmpWorld);
      const scaleFactor = closestRec.stageId === 'depthformer' ? 0.66 : 1.0;
      microRig.scale.setScalar(scaleFactor);

      // Update Mid-Zoom 3D Matrix Tiles & Glowing MatMul Beam (cleanly fades out before Micro board)
      const midAlpha = matrixReveal * Math.max(0, 1 - numberReveal * 1.45);
      midMatricesGroup.visible = midAlpha > 0.02;
      for (const tile of midMatrixTiles) {
        tile.faceMat.opacity = midAlpha;
        tile.sideMat.opacity = midAlpha * 0.9;
      }
      vecXMat.opacity = midAlpha;
      vecYMat.opacity = midAlpha;
      mulBeamMat.opacity = midAlpha * 0.82;
      mulDotMat.opacity = midAlpha;

      const sweepT = (simTime * 0.85) % 1;
      const beamY = 0.08 + (0.5 - ((Math.floor(simTime * 2.2) % 5) / 4)) * 0.62;
      mulBeam.position.y = beamY;
      mulDot.position.set(-2.22 + sweepT * 4.48, beamY, 1.92);

      // Update Micro-Zoom Live Numbers & Multiplication Board
      boardPlane.visible = numberReveal > 0.02;
      boardMat.opacity = numberReveal;
      boardPlane.quaternion.copy(camera.quaternion);

      const showSmallNums = actualDist < 12.2;
      const nowSec = clock.elapsedTime;
      if (
        nowSec - lastPaintTime > 0.26 ||
        focusedLayerKey !== closestRec.key ||
        lastPaintShowNums !== showSmallNums ||
        lastPaintBits === -1
      ) {
        lastPaintTime = nowSec;
        lastPaintShowNums = showSmallNums;
        if (playing) matmulStep += 1;
        const activeRow = Math.floor(matmulStep / 6) % 5;
        const activeCol = matmulStep % 6;
        updateMicroTextures(closestRec, showSmallNums, activeRow, activeCol);
      }
    } else {
      microRig.visible = false;
    }

    // Notify HUD of semantic zoom tier transitions
    const nextTier = numberReveal > 0.45 ? 'micro' : matrixReveal > 0.35 ? 'mid' : 'macro';
    if (
      onZoomChange &&
      (nextTier !== lastZoomTier ||
        (nextTier !== 'macro' && closestRec && focusedLayerKey !== closestRec.key) ||
        (nextTier === 'micro' && lastPaintMatrixIdx !== activeMicroMatrixIdx))
    ) {
      lastZoomTier = nextTier;
      const stageId = closestRec ? closestRec.stageId : focusedStageId;
      const label = closestRec
        ? `${stageId === 'encoder' ? 'Encoder' : stageId === 'temporal-decoder' ? 'Temporal Dec' : 'Depthformer'} L${closestRec.layerIdx}`
        : 'Overview';
      onZoomChange({
        tier: nextTier,
        dist: actualDist,
        layerLabel: label,
        matrixChoices: getLayerMatrixLabels(stageId),
        activeMatrixIdx: activeMicroMatrixIdx,
      });
    }

    renderer.render(scene, camera);

    // Fade 3D stage labels out cleanly when zoomed into micro numbers so nothing obscures the digits
    if (showLabels) {
      const labelFade = 1 - numberReveal;
      for (const a of labelAnchors) {
        projVec.copy(a.pos).project(camera);
        const visible = labelFade > 0.08 && projVec.z < 1 && projVec.x >= -1.08 && projVec.x <= 1.08 && projVec.y >= -1.08 && projVec.y <= 1.08;
        a.el.style.opacity = visible ? String(labelFade.toFixed(2)) : '0';
        if (visible) {
          a.el.style.left = `${(projVec.x * 0.5 + 0.5) * window.innerWidth}px`;
          a.el.style.top = `${(-projVec.y * 0.5 + 0.5) * window.innerHeight}px`;
        }
      }
    }
  }

  function setTheme(theme) {
    const isLight = theme === 'light';
    const bgHex = isLight ? 0xfafafa : 0x22282c;
    scene.background.setHex(bgHex);
    scene.fog.color.setHex(bgHex);
    scene.fog.density = isLight ? 0.0062 : 0.0085;
    ambientLight.intensity = isLight ? 0.94 : 0.78;
    keyLight.intensity = isLight ? 1.15 : 1.22;

    scene.remove(grid);
    grid = new THREE.GridHelper(
      68,
      34,
      isLight ? 0xd4d4d8 : 0x3c454a,
      isLight ? 0xe4e4e7 : 0x2a3136,
    );
    grid.position.y = -2.3;
    scene.add(grid);
  }

  applyVariant(activeVariant);
  animate();

  return {
    applyVariant,
    setTheme,
    highlightSelection,
    flyToStage,
    zoomIntoNumbers,
    setMicroMatrix: (idx) => {
      activeMicroMatrixIdx = Math.max(0, Math.min(4, idx));
      lastPaintMatrixIdx = -1;
      lastPaintTime = -1;
    },
    setExplode,
    setPlaying: (v) => { playing = v; },
    setFlowSpeed: (v) => { flowSpeed = v; },
    setShowLabels: (v) => {
      showLabels = v;
      labelsLayer.style.display = v ? 'block' : 'none';
    },
  };
}
