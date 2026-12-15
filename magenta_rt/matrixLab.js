import { LAYER_BLUEPRINTS, computeMatrixBytes, formatBytes } from './modelData.js';
import { renderConceptPills } from './concepts.js';

/**
 * Deterministic pseudo-random generator seeded by matrix/layer/group coordinates
 * so inspecting the same weight block always shows stable, realistic Gaussian weights.
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function sampleGaussian(rng, std = 0.045) {
  const u1 = Math.max(1e-6, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2) * std;
}

/**
 * Generates a realistic 64-weight MLX affine-quantized group (group_size = 64).
 */
function buildQuantizedGroup(seedKey, bits) {
  const rng = mulberry32(hashString(seedKey));
  const raw = [];
  // Occasional realistic heavy-tail channel outlier (common in Transformer FFN/QKV)
  const outlierIdx = Math.floor(rng() * 64);
  for (let i = 0; i < 64; i++) {
    let w = sampleGaussian(rng, 0.042);
    if (i === outlierIdx) w *= 2.4;
    raw.push(w);
  }
  const minW = Math.min(...raw);
  const maxW = Math.max(...raw);
  const levels = (1 << bits) - 1;
  const scale = (maxW - minW) / Math.max(1, levels);
  const bias = minW;

  let sumAbsErr = 0;
  let maxErr = 0;
  const items = raw.map((w, idx) => {
    const q = scale > 0 ? Math.max(0, Math.min(levels, Math.round((w - bias) / scale))) : 0;
    const deq = bias + q * scale;
    const err = Math.abs(w - deq);
    sumAbsErr += err;
    if (err > maxErr) maxErr = err;
    return { idx, w, q, deq, err };
  });

  return {
    bits,
    levels: levels + 1,
    scale,
    bias,
    minW,
    maxW,
    mae: sumAbsErr / 64,
    maxErr,
    items,
  };
}

const HEAD_ROLES = [
  'Downbeat & Kick Lock',
  'Chord Root Tracker',
  '3rd/7th Voicing Sense',
  'Guitar Transient Edge',
  'Bass Pocket Groove',
  'Hi-Hat Subdivision',
  'Strum Velocity / Dynamics',
  'Phrase Cadence (1–2 s)',
  'Style Prompt Anchor',
  'Harmonic Tension Detector',
  'Offbeat Syncopation',
  'Snare Backbeat Lock',
  'Upper Overtone Blend',
  'Stereo Width Balance',
  'Guitar Bend / Vibrato',
  'Silence / Rest Gate',
  'Bar Boundary Predictor',
  'Turnaround Anticipator',
  'Role Separation Filter',
  'Micro-Timing Swing',
  'Sub-Bass Phase Align',
  'Keys Comping Density',
  'Drum Fill Trigger',
  'Attention Sink Stabilizer',
];

const DEPTH_HEAD_ROLES = [
  'Coarse Pitch Anchor (q0)',
  'Chord & Snare Match (q1)',
  'Rhythmic Pocket Coupling',
  'Instrument Body Resonance',
  'Transient Attack Alignment',
  'Stereo Image Coherence',
  'Upper Harmonic Continuity',
  'Fine Air / Residual Balance',
];

function divergingColor(val, maxAbs = 0.12) {
  const norm = Math.max(-1, Math.min(1, val / maxAbs));
  if (norm < 0) {
    const t = -norm;
    const r = Math.round(22 + (52 - 22) * t);
    const g = Math.round(22 + (211 - 22) * t);
    const b = Math.round(26 + (153 - 26) * t);
    return `rgb(${r},${g},${b})`;
  }
  const t = norm;
  const r = Math.round(22 + (122 - 22) * t);
  const g = Math.round(22 + (133 - 22) * t);
  const b = Math.round(26 + (255 - 26) * t);
  return `rgb(${r},${g},${b})`;
}

function heatColor(weight) {
  const t = Math.max(0, Math.min(1, weight));
  if (t < 0.35) {
    const u = t / 0.35;
    return `rgb(${Math.round(17 + u * 26)}, ${Math.round(17 + u * 30)}, ${Math.round(20 + u * 66)})`;
  }
  if (t < 0.72) {
    const u = (t - 0.35) / 0.37;
    return `rgb(${Math.round(43 + u * 90)}, ${Math.round(47 + u * 96)}, ${Math.round(86 + u * 169)})`;
  }
  const u = (t - 0.72) / 0.28;
  return `rgb(${Math.round(133 + u * 118)}, ${Math.round(143 + u * 48)}, ${Math.round(255 - u * 219)})`;
}

/**
 * Interactive Layer X-Ray & Weight/Attention Matrix Explorer.
 */
export function createMatrixLab({ container, onBreadcrumbChange, onOpenFlow, onOpenCodebooks }) {
  const state = {
    blueprintId: 'encoder',
    layerIdx: 0,
    blockId: 'enc_ffn_up',
    variant: null,
    selectedTile: { row: 10, groupCol: 5 },
    selectedHead: 1,
    dadEnabled: true,
    matmulPlaying: false,
    matmulRow: 0,
    matmulTimer: null,
  };

  function getActiveBits(blueprint, block) {
    if (!block.quantized) return 16;
    if (!state.variant) return 8;
    return blueprint.precisionDomain === 'depth'
      ? state.variant.depthBits
      : state.variant.backboneBits;
  }

  function getRunsPerFrame(blueprint) {
    if (blueprint.id !== 'depthformer') return 1;
    return state.variant ? state.variant.activeCodebooks : 12;
  }

  function stopAnimation() {
    state.matmulPlaying = false;
    if (state.matmulTimer) {
      clearInterval(state.matmulTimer);
      state.matmulTimer = null;
    }
  }

  function setState(patch) {
    const prevBlueprint = state.blueprintId;
    Object.assign(state, patch);
    const bp = LAYER_BLUEPRINTS[state.blueprintId] || LAYER_BLUEPRINTS.encoder;
    state.blueprintId = bp.id;
    state.layerIdx = Math.max(0, Math.min(bp.layerCount - 1, state.layerIdx ?? 0));
    if (prevBlueprint !== state.blueprintId || !bp.blocks.some((b) => b.id === state.blockId)) {
      const firstMatrix = bp.blocks.find((b) => b.kind === 'matrix') || bp.blocks[0];
      state.blockId = patch.blockId && bp.blocks.some((b) => b.id === patch.blockId)
        ? patch.blockId
        : firstMatrix.id;
      state.selectedHead = 0;
    }
    if (onBreadcrumbChange) {
      const blk = bp.blocks.find((b) => b.id === state.blockId);
      onBreadcrumbChange({
        blueprintId: bp.id,
        blueprintTitle: bp.title,
        layerIdx: bp.layerCount > 1 ? state.layerIdx : null,
        blockName: blk ? blk.name : '',
      });
    }
    render();
  }

  function computeAttentionMatrix(attnMode, layerIdx, activeCodebooks, dadEnabled) {
    const isDepth = attnMode === 'depth-cb';
    const heads = isDepth ? 8 : 24;
    const cols = isDepth ? 12 : 51; // col 0 = Sink (for temporal), cols 1..50 = frames t-49..t
    const grid = [];
    const rng = mulberry32(hashString(`${attnMode}:${layerIdx}`));

    for (let h = 0; h < heads; h++) {
      const row = new Float32Array(cols);
      let sum = 0;
      if (isDepth) {
        // Depthformer attends across coarse -> fine codebooks
        for (let c = 0; c < cols; c++) {
          if (c >= activeCodebooks) {
            row[c] = 0;
            continue;
          }
          const coarseBias = Math.exp(-c * (0.28 + (h % 4) * 0.1));
          const focus = Math.exp(-Math.pow(c - (h % Math.min(activeCodebooks, 8)), 2) / 3.5);
          const v = 0.08 + coarseBias * 0.9 + focus * 0.8 + rng() * 0.18;
          row[c] = v;
          sum += v;
        }
      } else {
        // Col 0 is the learned Attention Sink; cols 1..50 are frames t-49 .. t (present)
        const sinkStrength = h === 23 ? 2.4 : 0.25 + (h % 5) * 0.12;
        row[0] = sinkStrength;
        sum += sinkStrength;

        // Beat grid spacing: e.g. every 12 frames (~480 ms ≈ 125 BPM quarter note)
        const beatPeriod = 12;
        const headRecency = 0.03 + (h % 6) * 0.035;
        for (let c = 1; c < cols; c++) {
          const age = cols - 1 - c; // 0 = current frame, 49 = 1.96s ago
          let v = 0.03 + Math.exp(-age * headRecency) * 0.65;
          // Beat/harmonic peaks
          if (h % 3 === 0 && age % beatPeriod === 0) v += 0.95 * Math.exp(-age * 0.025);
          if (attnMode === 'cross-attn' && (age === 1 || age === 2 || age === 13 || age === 25)) {
            v += 0.85;
          }
          if (h % 4 === 1 && age < 6) v += 0.75;
          v += rng() * 0.12;

          // Apply real MRT3 Distance-Aware Dropout (alpha = 0.9) on Temporal Decoder Self-Attn!
          if (attnMode === 'decoder-self-dad' && dadEnabled) {
            v *= Math.pow(0.9, age * 0.55);
          }
          row[c] = v;
          sum += v;
        }
      }

      if (sum > 0) {
        for (let c = 0; c < cols; c++) row[c] /= sum;
      }
      grid.push(row);
    }
    return { heads, cols, isDepth, grid };
  }

  function renderMatrixView(rightHost, bp, block) {
    const bits = getActiveBits(bp, block);
    const runs = getRunsPerFrame(bp);
    const bf16Bytes = block.params * 2;
    const quantBytes = computeMatrixBytes(block.rows, block.cols, bits, 64);
    const frameReadBytes = quantBytes * runs;
    const compression = (bf16Bytes / quantBytes).toFixed(2);
    const effBits = (bits + 32 / 64).toFixed(1);

    const tileRows = 28;
    const tileCols = 56;
    const rowStride = Math.max(1, Math.floor(block.rows / tileRows));
    const colGroupStride = Math.max(1, Math.floor(block.cols / 64 / tileCols));
    const realRow = Math.min(block.rows - 1, state.selectedTile.row * rowStride);
    const realColStart = Math.min(Math.max(0, block.cols - 64), state.selectedTile.groupCol * colGroupStride * 64);

    const groupKey = `${bp.id}:${state.layerIdx}:${block.id}:r${realRow}:c${realColStart}`;
    const groupData = buildQuantizedGroup(groupKey, bits);

    rightHost.innerHTML = `
      <div class="lab-header-row">
        <div>
          <div class="lab-kicker">${bp.title.toUpperCase()} ${bp.layerCount > 1 ? `· LAYER L${state.layerIdx}` : ''} · QUANTIZED WEIGHT MATRIX</div>
          <h2 class="lab-title">${block.name} <span class="mono-pill">${block.shape}</span></h2>
        </div>
        <div class="lab-actions-inline">
          <button class="btn-chip ${state.matmulPlaying ? 'active' : ''}" id="btn-matmul-anim" type="button">
            ${state.matmulPlaying ? '⏸ Pause MatMul' : '▶ Animate y = x · Wᵀ'}
          </button>
          ${bp.id === 'depthformer' ? '<button class="btn-chip accent" id="btn-jump-cb" type="button">Open RVQ Codebooks →</button>' : ''}
        </div>
      </div>

      <div class="why-card">
        <div class="why-title">What am I looking at &amp; why do ML engineers use this?</div>
        <p class="why-body">
          Every stage in the <strong>Flow</strong> diagram multiplies your vector <code>x</code> by a giant learned table of numbers (<strong>weights W</strong>).
          The <strong>heatmap</strong> reveals weight patterns and outliers; the <strong>staircase chart</strong> shows how much precision is kept when shrinking 16-bit weights down to 8-bit or 4-bit so each frame finishes under 40 ms.
        </p>
      </div>
      <p class="lab-desc">${block.role}</p>
      <div class="concept-pill-bar" style="margin-bottom:10px;">${renderConceptPills(
        bp.id === 'depthformer'
          ? ['depthformer', 'quantization', 'sampling']
          : bp.id === 'musiccoca'
            ? ['musiccoca', 'cfg', 'quantization']
            : ['self-attention', 'quantization', 'rmsnorm'],
      )}</div>
      <div class="eq-bar"><code>${block.equation}</code></div>

      <div class="metric-strip">
        <div class="metric-box">
          <span class="m-label">Parameters</span>
          <span class="m-val">${(block.params / 1e6).toFixed(2)}M</span>
        </div>
        <div class="metric-box">
          <span class="m-label">Precision (group=64)</span>
          <span class="m-val">${bits}-bit <small>(${effBits}b eff.)</small></span>
        </div>
        <div class="metric-box">
          <span class="m-label">BF16 → Quantized</span>
          <span class="m-val">${formatBytes(bf16Bytes)} → <strong>${formatBytes(quantBytes)}</strong></span>
        </div>
        <div class="metric-box ${runs > 1 ? 'warn-tint' : ''}">
          <span class="m-label">M1 Read / 40 ms Frame</span>
          <span class="m-val">${formatBytes(frameReadBytes)} <small>(${runs}× · ${compression}× smaller)</small></span>
        </div>
      </div>

      <div class="matrix-split">
        <div class="panel-card">
          <div class="panel-head">
            <span>2D Weight Matrix Heatmap <small>(click any cell to inspect its 64-weight MLX group)</small></span>
            <span class="mono-subtle">Row ${realRow} · Cols ${realColStart}–${realColStart + 63}</span>
          </div>
          <div class="canvas-wrap">
            <canvas id="matrix-heatmap-canvas" width="560" height="260"></canvas>
          </div>
          <div class="legend-row">
            <span><i class="swatch" style="background:#34d399"></i> Negative weight (-0.12)</span>
            <span><i class="swatch" style="background:#16161a"></i> ~0.00</span>
            <span><i class="swatch" style="background:#7a85ff"></i> Positive weight (+0.12)</span>
            <span class="right-note">Each tile = 64-weight group (1 FP16 scale + 1 FP16 bias)</span>
          </div>
        </div>

        <div class="panel-card">
          <div class="panel-head">
            <span>Quantization Staircase (${bits}-bit = ${groupData.levels} levels)</span>
            <span class="mono-subtle">MAE: ${groupData.mae.toFixed(5)}</span>
          </div>
          <div class="canvas-wrap">
            <canvas id="quant-staircase-canvas" width="340" height="260"></canvas>
          </div>
          <div class="legend-row">
            <span><i class="swatch" style="background:#34d399"></i> Active ${bits}-bit</span>
            <span><i class="swatch" style="background:#fb7185"></i> 4-bit (16 lvls)</span>
            <span><i class="swatch" style="background:#64748b"></i> Ideal BF16</span>
          </div>
        </div>
      </div>

      <div class="panel-card" style="margin-top:12px;">
        <div class="panel-head">
          <span>Inside Selected Group of 64 Weights <small>(Row ${realRow}, Cols ${realColStart}..${realColStart + 63})</small></span>
          <span class="mono-subtle">scale s = ${groupData.scale.toExponential(2)} · bias b = ${groupData.bias.toFixed(4)} · max |w − ŵ| = ${groupData.maxErr.toFixed(5)}</span>
        </div>
        <div class="quant-formula-note">
          MLX packs 64 consecutive weights into <strong>${bits}-bit unsigned ints (0..${groupData.levels - 1})</strong> and dequantizes on the fly inside the Metal GPU kernel via <code>ŵ = b + q · s</code> before computing the dot product in FP16/BF16.
        </div>
        <div class="group64-grid" id="group64-grid"></div>
      </div>
    `;

    // Populate first 32 weights of the 64-weight group with crisp BF16 -> int -> ŵ cards
    const gridEl = rightHost.querySelector('#group64-grid');
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 32; i++) {
      const it = groupData.items[i];
      const cell = document.createElement('div');
      cell.className = 'w-cell';
      cell.style.borderColor = divergingColor(it.w, 0.11);
      cell.title = `Weight #${i}: BF16=${it.w.toFixed(5)} | q=${it.q} | Dequant=${it.deq.toFixed(5)} | Error=${it.err.toFixed(5)}`;
      cell.innerHTML = `
        <div class="w-top"><span class="w-idx">#${i}</span><span class="w-q">q=${it.q}</span></div>
        <div class="w-bf16">${it.w >= 0 ? '+' : ''}${it.w.toFixed(3)}</div>
        <div class="w-err">Δ${it.err.toFixed(4)}</div>
      `;
      frag.appendChild(cell);
    }
    gridEl.appendChild(frag);

    // Draw 2D matrix heatmap
    const heatCanvas = rightHost.querySelector('#matrix-heatmap-canvas');
    const drawHeatmap = () => {
      const ctx = heatCanvas.getContext('2d');
      const W = heatCanvas.width;
      const H = heatCanvas.height;
      ctx.clearRect(0, 0, W, H);

      const padL = 38;
      const padT = 26;
      const padR = 54;
      const padB = 14;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;
      const cw = plotW / tileCols;
      const ch = plotH / tileRows;

      // Input activation strip x along top (when animating matmul)
      const xRng = mulberry32(hashString(`${bp.id}:act:${state.layerIdx}`));
      for (let c = 0; c < tileCols; c++) {
        const xv = sampleGaussian(xRng, 0.08);
        ctx.fillStyle = state.matmulPlaying ? divergingColor(xv, 0.12) : 'rgba(148,163,184,0.18)';
        ctx.fillRect(padL + c * cw, 6, Math.max(1, cw - 0.6), 12);
      }
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText('xᵀ', 14, 15);

      const rng = mulberry32(hashString(`${bp.id}:${state.layerIdx}:${block.id}:map`));
      for (let r = 0; r < tileRows; r++) {
        const isAnimRow = state.matmulPlaying && r === state.matmulRow % tileRows;
        let rowDot = 0;
        for (let c = 0; c < tileCols; c++) {
          const w = sampleGaussian(rng, 0.055) + (r % 7 === c % 7 ? 0.035 : 0);
          rowDot += w;
          ctx.fillStyle = divergingColor(w, 0.12);
          ctx.fillRect(padL + c * cw, padT + r * ch, Math.max(1, cw - 0.5), Math.max(1, ch - 0.5));
        }

        if (isAnimRow) {
          ctx.fillStyle = 'rgba(251, 191, 36, 0.26)';
          ctx.fillRect(padL, padT + r * ch, plotW, ch);
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(padL, padT + r * ch, plotW, ch);
        }

        // Output vector y column on right
        const activeOut = !state.matmulPlaying || r <= state.matmulRow % tileRows;
        ctx.fillStyle = activeOut ? divergingColor(rowDot * 0.22, 0.14) : 'rgba(30,41,59,0.5)';
        ctx.fillRect(padL + plotW + 10, padT + r * ch, 16, Math.max(1, ch - 0.8));
      }

      ctx.fillStyle = '#94a3b8';
      ctx.fillText('y', padL + plotW + 15, 15);
      ctx.fillText('0', 8, padT + 9);
      ctx.fillText(`${Math.round(block.rows / 2)}`, 4, padT + plotH / 2 + 3);
      ctx.fillText(`${block.rows}`, 4, padT + plotH - 2);

      // Selected group crosshair
      const sx = padL + state.selectedTile.groupCol * cw;
      const sy = padT + state.selectedTile.row * ch;
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.strokeRect(sx - 1, sy - 1, cw + 2, ch + 2);
    };
    drawHeatmap();

    heatCanvas.addEventListener('click', (e) => {
      const rect = heatCanvas.getBoundingClientRect();
      const scaleX = heatCanvas.width / rect.width;
      const scaleY = heatCanvas.height / rect.height;
      const x = (e.clientX - rect.left) * scaleX;
      const y = (e.clientY - rect.top) * scaleY;
      const padL = 38;
      const padT = 26;
      const plotW = heatCanvas.width - padL - 54;
      const plotH = heatCanvas.height - padT - 14;
      if (x >= padL && x <= padL + plotW && y >= padT && y <= padT + plotH) {
        state.selectedTile = {
          groupCol: Math.max(0, Math.min(tileCols - 1, Math.floor(((x - padL) / plotW) * tileCols))),
          row: Math.max(0, Math.min(tileRows - 1, Math.floor(((y - padT) / plotH) * tileRows))),
        };
        render();
      }
    });

    // Draw Quantization Staircase comparison (4-bit vs active bits vs BF16 diagonal)
    const stairCanvas = rightHost.querySelector('#quant-staircase-canvas');
    const sctx = stairCanvas.getContext('2d');
    const SW = stairCanvas.width;
    const SH = stairCanvas.height;
    const p = 32;
    sctx.clearRect(0, 0, SW, SH);

    // Subtle grid
    sctx.strokeStyle = 'rgba(148,163,184,0.14)';
    sctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const gx = p + ((SW - p * 1.5) * i) / 4;
      const gy = p + ((SH - p * 1.7) * i) / 4;
      sctx.beginPath(); sctx.moveTo(gx, p * 0.6); sctx.lineTo(gx, SH - p); sctx.stroke();
      sctx.beginPath(); sctx.moveTo(p, gy); sctx.lineTo(SW - p * 0.5, gy); sctx.stroke();
    }

    const xToPx = (t) => p + t * (SW - p * 1.5);
    const yToPx = (t) => SH - p - t * (SH - p * 1.6);

    // Ideal BF16 diagonal
    sctx.strokeStyle = 'rgba(148,163,184,0.5)';
    sctx.setLineDash([4, 4]);
    sctx.beginPath();
    sctx.moveTo(xToPx(0), yToPx(0));
    sctx.lineTo(xToPx(1), yToPx(1));
    sctx.stroke();
    sctx.setLineDash([]);

    const drawStaircase = (b, color, width) => {
      const lvls = (1 << b) - 1;
      sctx.strokeStyle = color;
      sctx.lineWidth = width;
      sctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const t = i / 180;
        const qt = Math.round(t * lvls) / lvls;
        const px = xToPx(t);
        const py = yToPx(qt);
        if (i === 0) sctx.moveTo(px, py);
        else sctx.lineTo(px, py);
      }
      sctx.stroke();
    };

    if (bits !== 4) drawStaircase(4, 'rgba(251,113,133,0.68)', 1.6);
    drawStaircase(bits, '#34d399', 2.2);

    // Plot the 64 actual weights as glowing dots
    sctx.fillStyle = '#38bdf8';
    const span = Math.max(1e-6, groupData.maxW - groupData.minW);
    for (const it of groupData.items) {
      const tx = (it.w - groupData.minW) / span;
      const ty = (it.deq - groupData.minW) / span;
      sctx.beginPath();
      sctx.arc(xToPx(tx), yToPx(ty), 2.1, 0, Math.PI * 2);
      sctx.fill();
    }

    sctx.fillStyle = '#94a3b8';
    sctx.font = '10px ui-monospace, SFMono-Regular, monospace';
    sctx.fillText('True BF16 Weight (min → max)', p + 32, SH - 10);
    sctx.save();
    sctx.translate(12, SH / 2 + 34);
    sctx.rotate(-Math.PI / 2);
    sctx.fillText('Dequantized ŵ', 0, 0);
    sctx.restore();

    // Wire MatMul animation toggle
    const animBtn = rightHost.querySelector('#btn-matmul-anim');
    animBtn.addEventListener('click', () => {
      if (state.matmulPlaying) {
        stopAnimation();
        render();
      } else {
        state.matmulPlaying = true;
        animBtn.textContent = '⏸ Pause MatMul';
        animBtn.classList.add('active');
        state.matmulTimer = setInterval(() => {
          state.matmulRow = (state.matmulRow + 1) % tileRows;
          drawHeatmap();
        }, 110);
      }
    });

    const jumpBtn = rightHost.querySelector('#btn-jump-cb');
    if (jumpBtn && onOpenCodebooks) {
      jumpBtn.addEventListener('click', () => onOpenCodebooks(0));
    }
  }

  function renderAttentionView(rightHost, bp, block) {
    const activeCodebooks = state.variant ? state.variant.activeCodebooks : 12;
    const attn = computeAttentionMatrix(block.attnMode, state.layerIdx, activeCodebooks, state.dadEnabled);
    state.selectedHead = Math.max(0, Math.min(attn.heads - 1, state.selectedHead));
    const headRole = attn.isDepth
      ? DEPTH_HEAD_ROLES[state.selectedHead % DEPTH_HEAD_ROLES.length]
      : HEAD_ROLES[state.selectedHead % HEAD_ROLES.length];

    const isDadMode = block.attnMode === 'decoder-self-dad';

    rightHost.innerHTML = `
      <div class="lab-header-row">
        <div>
          <div class="lab-kicker">${bp.title.toUpperCase()} · LAYER L${state.layerIdx} · ATTENTION & KV CACHE MAP</div>
          <h2 class="lab-title">${block.name} <span class="mono-pill">${block.shape}</span></h2>
        </div>
        <div class="lab-actions-inline">
          ${
            isDadMode
              ? `<button class="btn-chip ${state.dadEnabled ? 'active' : ''}" id="btn-dad-toggle" type="button">
                  DAD α=0.9: ${state.dadEnabled ? 'ON (Live Responsive)' : 'OFF (Self-Looping)'}
                </button>`
              : ''
          }
          ${attn.isDepth ? '<button class="btn-chip accent" id="btn-jump-cb" type="button">Open RVQ Codebooks →</button>' : ''}
        </div>
      </div>

      <div class="why-card">
        <div class="why-title">What am I looking at &amp; why do ML engineers use this?</div>
        <p class="why-body">
          <strong>Attention heatmaps</strong> are one of the most standard debugging tools in machine learning. Each row is one of <strong>${attn.heads} attention heads</strong>; bright cells show which past slices (up to 2 seconds back) it is listening to — letting engineers check whether the band locks onto your beats and chords instead of ignoring you or looping.
        </p>
      </div>
      <p class="lab-desc">${block.role}</p>
      <div class="concept-pill-bar" style="margin-bottom:10px;">${renderConceptPills(
        block.attnMode === 'decoder-self-dad'
          ? ['self-attention', 'dad', 'kv-cache', 'rope']
          : block.attnMode === 'cross-attn'
            ? ['cross-attention', 'kv-cache', 'self-attention']
            : block.attnMode === 'depth-cb'
              ? ['depthformer', 'self-attention', 'rvq']
              : ['self-attention', 'rope', 'kv-cache'],
      )}</div>
      <div class="eq-bar"><code>${block.equation}</code></div>

      <div class="metric-strip">
        <div class="metric-box">
          <span class="m-label">Attention Heads</span>
          <span class="m-val">${attn.heads} × 128-d</span>
        </div>
        <div class="metric-box">
          <span class="m-label">KV Cache Window</span>
          <span class="m-val">${attn.isDepth ? `${activeCodebooks} / 12 codebooks` : '50 frames (2.0 s) + Sink'}</span>
        </div>
        <div class="metric-box">
          <span class="m-label">Selected Head</span>
          <span class="m-val">H${state.selectedHead} · ${headRole}</span>
        </div>
        <div class="metric-box">
          <span class="m-label">Positional Encoding</span>
          <span class="m-val">${attn.isDepth ? 'Learned Codebook Pos' : 'RoPE + Sink Scalar'}</span>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-head">
          <span>${attn.isDepth ? '8 Heads × 12 RVQ Codebooks Attention Map' : '24 Heads × 50-Frame Rolling KV Cache (click any head row)'}</span>
          <span class="mono-subtle">${attn.isDepth ? 'q0 (coarse) → q11 (fine)' : 'Sink | t-49 (-1.96s) → t (now)'}</span>
        </div>
        <div class="canvas-wrap">
          <canvas id="attn-heatmap-canvas" width="880" height="280"></canvas>
        </div>
      </div>

      <div class="panel-card" style="margin-top:12px;">
        <div class="panel-head">
          <span>Head H${state.selectedHead} Profile — <strong>${headRole}</strong></span>
          <span class="mono-subtle">Softmax sum = 1.000</span>
        </div>
        <div class="canvas-wrap">
          <canvas id="attn-profile-canvas" width="880" height="145"></canvas>
        </div>
      </div>
    `;

    const heatCanvas = rightHost.querySelector('#attn-heatmap-canvas');
    const ctx = heatCanvas.getContext('2d');
    const W = heatCanvas.width;
    const H = heatCanvas.height;
    const padL = 44;
    const padT = 22;
    const padR = 16;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const cw = plotW / attn.cols;
    const ch = plotH / attn.heads;

    ctx.clearRect(0, 0, W, H);
    let maxVal = 0.001;
    for (const r of attn.grid) {
      for (let c = 0; c < r.length; c++) if (r[c] > maxVal) maxVal = r[c];
    }

    for (let h = 0; h < attn.heads; h++) {
      for (let c = 0; c < attn.cols; c++) {
        const skipped = attn.isDepth && c >= activeCodebooks;
        ctx.fillStyle = skipped ? 'rgba(30,41,59,0.45)' : heatColor(attn.grid[h][c] / maxVal);
        ctx.fillRect(padL + c * cw, padT + h * ch, Math.max(1, cw - 0.8), Math.max(1, ch - 0.8));
      }
      if (h === state.selectedHead) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.strokeRect(padL - 1, padT + h * ch, plotW + 2, ch);
      }
      if (attn.isDepth || h % 2 === 0) {
        ctx.fillStyle = h === state.selectedHead ? '#38bdf8' : '#94a3b8';
        ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(`H${h}`, 10, padT + h * ch + ch * 0.72);
      }
    }

    // X-axis labels
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
    if (attn.isDepth) {
      for (let c = 0; c < 12; c++) {
        ctx.fillStyle = c < activeCodebooks ? '#cbd5e1' : '#475569';
        ctx.fillText(`q${c}`, padL + c * cw + cw * 0.35, H - 8);
      }
    } else {
      ctx.fillText('Sink', padL - 2, H - 8);
      ctx.fillText('-1.96s (t-49)', padL + cw * 2, H - 8);
      ctx.fillText('-1.00s (t-25)', padL + cw * 24, H - 8);
      ctx.fillText('-0.48s (t-12)', padL + cw * 37, H - 8);
      ctx.fillText('NOW (t)', padL + plotW - 42, H - 8);
    }

    heatCanvas.addEventListener('click', (e) => {
      const rect = heatCanvas.getBoundingClientRect();
      const y = (e.clientY - rect.top) * (heatCanvas.height / rect.height);
      if (y >= padT && y <= padT + plotH) {
        state.selectedHead = Math.max(0, Math.min(attn.heads - 1, Math.floor(((y - padT) / plotH) * attn.heads)));
        render();
      }
    });

    // Draw 1D head profile bar chart
    const profCanvas = rightHost.querySelector('#attn-profile-canvas');
    const pctx = profCanvas.getContext('2d');
    const PW = profCanvas.width;
    const PH = profCanvas.height;
    const row = attn.grid[state.selectedHead];
    const rowMax = Math.max(0.05, ...row);

    pctx.clearRect(0, 0, PW, PH);
    const barPlotW = PW - padL - padR;
    const barPlotH = PH - 34;
    const bw = barPlotW / attn.cols;

    for (let c = 0; c < attn.cols; c++) {
      const h = (row[c] / rowMax) * barPlotH;
      const x = padL + c * bw;
      const y = PH - 22 - h;
      const isSink = !attn.isDepth && c === 0;
      const skipped = attn.isDepth && c >= activeCodebooks;
      pctx.fillStyle = skipped
        ? 'rgba(71,85,105,0.3)'
        : isSink
          ? '#fbbf24'
          : '#38bdf8';
      pctx.fillRect(x + 1, y, Math.max(2, bw - 2), h);
    }

    // Overlay DAD α=0.9 decay envelope if enabled
    if (isDadMode && state.dadEnabled) {
      pctx.strokeStyle = '#fb7185';
      pctx.lineWidth = 2;
      pctx.beginPath();
      for (let c = 1; c < attn.cols; c++) {
        const age = attn.cols - 1 - c;
        const decay = Math.pow(0.9, age * 0.55);
        const x = padL + (c + 0.5) * bw;
        const y = PH - 22 - decay * barPlotH;
        if (c === 1) pctx.moveTo(x, y);
        else pctx.lineTo(x, y);
      }
      pctx.stroke();
      pctx.fillStyle = '#fb7185';
      pctx.font = '10px ui-monospace, SFMono-Regular, monospace';
      pctx.fillText('DAD decay curve (α=0.9)', padL + 22, 16);
    }

    const dadBtn = rightHost.querySelector('#btn-dad-toggle');
    if (dadBtn) {
      dadBtn.addEventListener('click', () => {
        state.dadEnabled = !state.dadEnabled;
        render();
      });
    }
    const jumpBtn = rightHost.querySelector('#btn-jump-cb');
    if (jumpBtn && onOpenCodebooks) {
      jumpBtn.addEventListener('click', () => onOpenCodebooks(0));
    }
  }

  function renderNormView(rightHost, bp, block) {
    rightHost.innerHTML = `
      <div class="lab-header-row">
        <div>
          <div class="lab-kicker">${bp.title.toUpperCase()} · LAYER L${state.layerIdx} · NORMALIZATION</div>
          <h2 class="lab-title">${block.name} <span class="mono-pill">${block.shape}</span></h2>
        </div>
      </div>
      <div class="why-card">
        <div class="why-title">What am I looking at &amp; why do ML engineers use this?</div>
        <p class="why-body">
          Before each layer multiplies your vector, <strong>RMSNorm</strong> rescales overly loud or tiny numbers back into a healthy range so activations don’t explode or vanish across 10 stacked layers.
        </p>
      </div>
      <p class="lab-desc">${block.role}</p>
      <div class="concept-pill-bar" style="margin-bottom:10px;">${renderConceptPills(['rmsnorm', 'self-attention'])}</div>
      <div class="eq-bar"><code>${block.equation}</code></div>
      <div class="panel-card">
        <div class="panel-head">
          <span>3,072-d Hidden State Before vs After RMSNorm</span>
          <span class="mono-subtle">FP32 / BF16 · 3,072 scale params γ (6.1 KB)</span>
        </div>
        <div class="canvas-wrap">
          <canvas id="norm-canvas" width="840" height="220"></canvas>
        </div>
      </div>
    `;
    const canvas = rightHost.querySelector('#norm-canvas');
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const rng = mulberry32(hashString(`norm:${bp.id}:${state.layerIdx}`));
    const vals = Array.from({ length: 96 }, () => sampleGaussian(rng, 1.8));
    const rms = Math.sqrt(vals.reduce((s, v) => s + v * v, 0) / vals.length);

    ctx.clearRect(0, 0, W, H);
    const mid = H / 2;
    ctx.strokeStyle = 'rgba(148,163,184,0.22)';
    ctx.beginPath(); ctx.moveTo(20, mid); ctx.lineTo(W - 20, mid); ctx.stroke();

    const bw = (W - 40) / vals.length;
    vals.forEach((v, i) => {
      const x = 20 + i * bw;
      const rawH = Math.max(-85, Math.min(85, v * 16));
      const normH = Math.max(-85, Math.min(85, (v / rms) * 28));
      ctx.fillStyle = 'rgba(244,114,182,0.45)';
      ctx.fillRect(x, mid - Math.max(0, rawH), bw * 0.44, Math.abs(rawH));
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(x + bw * 0.45, mid - Math.max(0, normH), bw * 0.44, Math.abs(normH));
    });
    ctx.fillStyle = '#f472b6';
    ctx.font = '11px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(`Raw activation x (RMS = ${rms.toFixed(2)})`, 24, 18);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('Normalized x / RMS · γ (unit scale)', 290, 18);
  }

  function render() {
    stopAnimation();
    const bp = LAYER_BLUEPRINTS[state.blueprintId] || LAYER_BLUEPRINTS.encoder;
    const block = bp.blocks.find((b) => b.id === state.blockId) || bp.blocks[0];
    const runs = getRunsPerFrame(bp);

    let layerTotalBytes = 0;
    for (const b of bp.blocks) {
      if (b.kind === 'matrix') {
        layerTotalBytes += computeMatrixBytes(b.rows, b.cols, getActiveBits(bp, b), 64) * runs;
      }
    }

    const moduleButtons = Object.values(LAYER_BLUEPRINTS)
      .map(
        (m) => `
          <button class="mod-pill ${m.id === bp.id ? 'active' : ''}" data-bp="${m.id}" type="button">
            <span class="dot" style="background:${m.color}"></span>
            ${m.id === 'encoder' ? 'Encoder (10L)' : m.id === 'temporal-decoder' ? 'Temporal Dec (10L)' : m.id === 'depthformer' ? 'Depthformer (6L)' : 'Embedder'}
          </button>
        `,
      )
      .join('');

    const layerPills =
      bp.layerCount > 1
        ? `<div class="layer-strip">
            <span class="strip-label">Layer:</span>
            ${Array.from({ length: bp.layerCount }, (_, idx) => `<button class="l-pill ${idx === state.layerIdx ? 'active' : ''}" data-layer="${idx}" type="button">L${idx}</button>`).join('')}
          </div>`
        : '';

    const blockFlowHtml = bp.blocks
      .map((b, idx) => {
        const isActive = b.id === block.id;
        const bits = getActiveBits(bp, b);
        const bytes = b.kind === 'matrix' ? computeMatrixBytes(b.rows, b.cols, bits, 64) * runs : 0;
        const tag =
          b.kind === 'matrix'
            ? `${bits}-bit · ${formatBytes(bytes)}/frame`
            : b.kind === 'attention'
              ? 'KV Cache Attention'
              : 'FP32/BF16';
        return `
          ${idx > 0 ? '<div class="flow-arrow">↓</div>' : ''}
          <button class="block-node kind-${b.kind} ${isActive ? 'active' : ''}" data-block="${b.id}" type="button">
            <div class="bn-top">
              <span class="bn-name">${b.name}</span>
              <span class="bn-shape">${b.shape}</span>
            </div>
            <div class="bn-meta">
              <span>${b.params > 0 ? `${(b.params / 1e6).toFixed(1)}M params` : 'Dynamic Compute'}</span>
              <span class="bn-tag">${tag}</span>
            </div>
          </button>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="xray-layout">
        <aside class="xray-sidebar">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
            <span class="lab-kicker" style="margin:0;">INSIDE A LAYER</span>
            <button class="btn-chip" id="btn-xray-back-flow" type="button">← Back to Flow</button>
          </div>
          <div class="mod-pills">${moduleButtons}</div>
          ${layerPills}
          <div class="xray-summary">
            <p>${bp.summary}</p>
            <div class="xray-totals">
              <span>This layer / frame: <strong>${formatBytes(layerTotalBytes)}</strong></span>
              <span>All ${bp.layerCount}L: <strong>${formatBytes(layerTotalBytes * bp.layerCount)}</strong></span>
            </div>
          </div>
          <div class="block-flow-list">${blockFlowHtml}</div>
        </aside>
        <section class="xray-main" id="xray-main-host"></section>
      </div>
    `;

    const backFlowBtn = container.querySelector('#btn-xray-back-flow');
    if (backFlowBtn && onOpenFlow) {
      backFlowBtn.addEventListener('click', () => onOpenFlow());
    }
    container.querySelectorAll('[data-bp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setState({ blueprintId: btn.dataset.bp, layerIdx: 0 });
      });
    });
    container.querySelectorAll('[data-layer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setState({ layerIdx: Number(btn.dataset.layer) });
      });
    });
    container.querySelectorAll('[data-block]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setState({ blockId: btn.dataset.block });
      });
    });

    const rightHost = container.querySelector('#xray-main-host');
    if (block.kind === 'matrix') renderMatrixView(rightHost, bp, block);
    else if (block.kind === 'attention') renderAttentionView(rightHost, bp, block);
    else renderNormView(rightHost, bp, block);
  }

  return {
    setState,
    render,
    stopAnimation,
  };
}
