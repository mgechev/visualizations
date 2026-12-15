import { MODEL_VARIANTS, VARIANT_ORDER } from './modelData.js';
import { CONCEPTS, CONCEPT_ORDER, renderConceptPills } from './concepts.js';

const PARAM_GROUPS = [
  { name: 'Backbone Attention (Q/K/V/O)', paramsM: 1132.6, pct: 47.8, color: '#7a85ff', note: '20 layers (10 Enc + 10 Dec) × 24 heads × 128-d · quantized 4–8 bit' },
  { name: 'Backbone FFN (W_up / W_down)', paramsM: 1007.0, pct: 42.5, color: '#939cff', note: '20 layers × 3072 ↔ 8192 MLP · largest RAM consumer per frame' },
  { name: 'Token & Style Embeddings', paramsM: 92.4, pct: 3.9, color: '#c084fc', note: 'MusicCoCa style table + 8 audio + role + CFG embedders' },
  { name: 'Depthformer (6L · runs 8–12×!)', paramsM: 91.3, pct: 3.9, color: '#f87171', note: 'Only 3.9% of weights, but looped 8–12×/frame → ~1.10 GB read in 8-bit!' },
  { name: 'SpectroStream Audio Codec', paramsM: 35.7, pct: 1.5, color: '#34d399', note: 'STFT + 7× Causal 2D ResNet Enc/Dec · ALWAYS FP32 (never bitcrushed)' },
];

const APPLE_SILICON_PRESETS = [
  { label: 'M1 / M2 (100 GB/s)', bw: 100 },
  { label: 'M1 Pro / M3 Pro (200 GB/s)', bw: 200 },
  { label: 'M4 Pro (273 GB/s)', bw: 273 },
  { label: 'M1 / M2 / M3 Max (400 GB/s)', bw: 400 },
  { label: 'M4 Max (546 GB/s)', bw: 546 },
];

/**
 * Computes realistic frame latency at arbitrary Apple Silicon memory bandwidth (GB/s),
 * calibrated directly to verified M1 Pro (200 GB/s) measurements:
 *   fixedComputeMs (SpectroStream FP32 CNN + MusicCoCa + kernel launch overhead)
 *   + memoryBoundMs scaled inversely by (200 / bandwidthGbPerSec).
 */
function simulateVariantMs(variant, bandwidthGbPerSec) {
  const fixedNonMemoryMs = variant.stageMs['ss-encoder'] + variant.stageMs.musiccoca + variant.stageMs['ss-decoder'] + 5.2;
  const memBoundAt200 = Math.max(4, variant.medianMs - fixedNonMemoryMs);
  return fixedNonMemoryMs + memBoundAt200 * (200 / bandwidthGbPerSec);
}

/**
 * Interactive "How MRT3 Works" Intuition & Mental Models Lab.
 * Covers the 4 core concepts that make the entire 2.36B streaming architecture click:
 *  1. Not an RNN — Animated 50-Frame Rolling KV Ring Buffer (2.0 s/layer → ~20 s receptive field)
 *  2. 2.36B Parameter Map + Live Apple Silicon Memory-Bandwidth Roofline Simulator
 *  3. Two Nested Loops (25 Hz Temporal × 8–12× Depthformer) + Live CFG Steering Explorer
 *  4. Why 4-bit/8-bit Weights ≠ 4-bit/8-bit Audio (Quantization vs FP32 Audio Pipeline)
 */
export function createIntuitionLab({ container, onSelectVariant, onOpenMatrices, onOpenCodebooks }) {
  const state = {
    variant: MODEL_VARIANTS.q8_cb8,
    bandwidthGb: 200,
    kvTick: 14,
    kvPlaying: true,
    kvTimer: null,
    styleCfg: 4.5,
    audioCfg: 3.0,
    role: 'bass+drums',
  };

  function stopAnimation() {
    if (state.kvTimer) {
      clearInterval(state.kvTimer);
      state.kvTimer = null;
    }
  }

  function startKvLoop() {
    stopAnimation();
    if (!state.kvPlaying) return;
    state.kvTimer = setInterval(() => {
      state.kvTick += 1;
      const canvas = container.querySelector('#kv-ring-canvas');
      if (canvas) drawKvRingCanvas(canvas, state.kvTick, state.variant.activeCodebooks);
    }, 340);
  }

  function setState(patch) {
    Object.assign(state, patch);
    render();
  }

  function drawKvRingCanvas(canvas, tick, activeCb) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // Background matched to guitarist.tools Studio sunken surface
    ctx.fillStyle = document.documentElement.dataset.theme === 'light' ? '#efeff2' : '#1a2024';
    ctx.fillRect(0, 0, W, H);

    // Top half: RNN (1 compressed hidden state) vs MRT3 Transformer (50 exact KV frames)
    ctx.fillStyle = '#8c8c9c';
    ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('OLD RNN: 1 single hidden state vector h_t (overwrites old chords every 40 ms)', 14, 22);

    // Draw RNN fading chain
    for (let i = 0; i < 16; i++) {
      const age = 15 - i;
      const fade = Math.pow(0.76, age);
      const x = 14 + i * 38;
      ctx.fillStyle = `rgba(248, 113, 113, ${(0.08 + fade * 0.65).toFixed(2)})`;
      ctx.fillRect(x, 30, 26, 20);
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.strokeRect(x, 30, 26, 20);
      if (i < 15) {
        ctx.fillStyle = '#52525b';
        ctx.fillText('→', x + 28, 44);
      }
    }
    ctx.fillStyle = '#f87171';
    ctx.fillText('h_t (bottlenecked)', 632, 44);

    // Divider
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(14, 64);
    ctx.lineTo(W - 14, 64);
    ctx.stroke();

    // MRT3 50-Frame Rolling KV Cache Ring Buffer
    ctx.fillStyle = '#939cff';
    ctx.fillText(`MRT3 STREAMING TRANSFORMER: 50-Frame Rolling KV Ring Buffer (Frame #${tick} · 2.00 s exact memory / layer)`, 14, 84);

    const slots = 50;
    const padX = 14;
    const slotW = (W - padX * 2) / slots;
    const writeHead = tick % slots;

    for (let s = 0; s < slots; s++) {
      const x = padX + s * slotW;
      // Age of this slot in the ring buffer (0 = brand new write head, 49 = oldest about to expire)
      const age = (writeHead - s + slots) % slots;
      const isWriteHead = age === 0;
      const isBeat = ((tick - age) % 12) === 0;
      const dadWeight = Math.pow(0.9, age * 0.45);

      ctx.fillStyle = isWriteHead
        ? '#34d399'
        : isBeat
          ? `rgba(251, 191, 36, ${(0.22 + dadWeight * 0.72).toFixed(2)})`
          : `rgba(122, 133, 255, ${(0.12 + dadWeight * 0.58).toFixed(2)})`;

      ctx.fillRect(x + 1, 96, Math.max(4, slotW - 2), 44);

      if (isWriteHead) {
        ctx.strokeStyle = '#6ee7b7';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, 96, Math.max(4, slotW - 2), 44);
      }

      // Draw Attention arcs from Query (current frame) back to past beat anchors in the ring!
      if (!isWriteHead && isBeat && age < 40) {
        const fromX = padX + writeHead * slotW + slotW / 2;
        const toX = x + slotW / 2;
        ctx.strokeStyle = `rgba(251, 191, 36, ${(0.18 + dadWeight * 0.55).toFixed(2)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(fromX, 142);
        ctx.quadraticCurveTo((fromX + toX) / 2, 178 + Math.min(26, age * 0.5), toX, 142);
        ctx.stroke();
      }
    }

    // Labels beneath ring buffer (right-aligned so nothing ever clips!)
    ctx.fillStyle = '#34d399';
    ctx.fillText(`▲ Write Head (slot ${writeHead}) — overwrites t-50 every 40 ms`, 14, 198);
    ctx.fillStyle = '#fbbf24';
    ctx.textAlign = 'right';
    ctx.fillText('Gold = past downbeats queried directly in O(1)', W - 14, 198);
    ctx.textAlign = 'left';

    // Bottom: Nested Depthformer Inner Loop indicator
    ctx.fillStyle = document.documentElement.dataset.theme === 'light' ? '#ffffff' : '#2a3136';
    ctx.fillRect(14, 212, W - 28, 42);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.strokeRect(14, 212, W - 28, 42);

    ctx.fillStyle = '#f4f4f5';
    ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(`Inside Frame #${tick} (40 ms):`, 24, 237);

    const activeStep = tick % activeCb;
    for (let q = 0; q < 12; q++) {
      const bx = 212 + q * 48;
      const enabled = q < activeCb;
      const isCur = q === activeStep;
      ctx.fillStyle = !enabled
        ? 'rgba(38, 38, 44, 0.45)'
        : isCur
          ? '#f87171'
          : 'rgba(122, 133, 255, 0.32)';
      ctx.fillRect(bx, 221, 40, 24);
      ctx.strokeStyle = isCur ? '#fca5a5' : enabled ? 'rgba(122,133,255,0.5)' : 'rgba(255,255,255,0.08)';
      ctx.lineWidth = isCur ? 1.8 : 1;
      ctx.strokeRect(bx, 221, 40, 24);
      ctx.fillStyle = !enabled ? '#52525b' : '#f4f4f5';
      ctx.fillText(`q${q}`, bx + 11, 237);
    }
  }

  function render() {
    const v = state.variant || MODEL_VARIANTS.q8_cb8;
    const totalShare = state.styleCfg + state.audioCfg + 2.0;
    const stylePct = Math.round((state.styleCfg / totalShare) * 100);
    const guitarPct = Math.round((state.audioCfg / totalShare) * 100);
    const bandPriorPct = Math.max(0, 100 - stylePct - guitarPct);

    const paramSegmentsHtml = PARAM_GROUPS.map(
      (g) => `<div class="param-seg" style="width:${g.pct}%;background:${g.color}" title="${g.name}: ${g.paramsM}M (${g.pct}%)"></div>`,
    ).join('');

    const paramLegendHtml = PARAM_GROUPS.map(
      (g) => `
        <div class="param-row">
          <div class="param-left">
            <span class="swatch" style="background:${g.color}"></span>
            <strong>${g.name}</strong>
          </div>
          <div class="param-mid">${g.note}</div>
          <div class="param-val">${g.paramsM.toFixed(1)}M <span>(${g.pct}%)</span></div>
        </div>
      `,
    ).join('');

    const simRowsHtml = VARIANT_ORDER.map((id) => {
      const mv = MODEL_VARIANTS[id];
      const simMs = simulateVariantMs(mv, state.bandwidthGb);
      const ok = simMs <= 40.0;
      const barPct = Math.min(100, (simMs / 65) * 100);
      const isSelected = mv.id === v.id;
      return `
        <button class="roof-row ${isSelected ? 'selected' : ''}" data-pick-variant="${mv.id}" type="button">
          <div class="roof-name">
            <span>${mv.shortLabel}</span>
            <small>${(mv.bytesPerFrameMb / 1000).toFixed(2)} GB/frame · ${mv.backboneBits}/${mv.depthBits}-bit · ${mv.activeCodebooks} cb</small>
          </div>
          <div class="roof-bar-wrap">
            <div class="roof-bar ${ok ? 'ok' : 'warn'}" style="width:${barPct}%"></div>
            <div class="roof-deadline" style="left:${(40 / 65) * 100}%"></div>
          </div>
          <div class="roof-ms ${ok ? 'ok' : 'warn'}">${simMs.toFixed(1)} ms ${ok ? '✓' : '⚠'}</div>
        </button>
      `;
    }).join('');

    const hwButtonsHtml = APPLE_SILICON_PRESETS.map(
      (p) => `<button class="btn-chip ${state.bandwidthGb === p.bw ? 'active' : ''}" data-bw="${p.bw}" type="button">${p.label}</button>`,
    ).join('');

    container.innerHTML = `
      <div class="intuition-shell">
        <header class="intuition-hero">
          <div>
            <div class="lab-kicker">MENTAL MODELS · COMPLETE ARCHITECTURE GUIDE</div>
            <h1 class="intuition-title">How Magenta RealTime 3 Generates Live Music Every 40 ms</h1>
            <p class="intuition-sub">
              Four core ideas explain the entire 2.36-billion-parameter model: why it isn’t an RNN, why real-time speed is governed by memory bandwidth, how Classifier-Free Guidance blends your guitar with text prompts, and why 4-bit/8-bit weights still produce crisp 48 kHz stereo audio.
            </p>
          </div>
          <div class="intuition-hero-actions">
            <button class="btn-primary-drill" id="btn-int-matrices" type="button">Inspect Weight Matrices →</button>
            <button class="btn-secondary-drill" id="btn-int-codebooks" type="button">Open 12 RVQ Codebooks →</button>
          </div>
        </header>

        <div class="intuition-grid">
          <!-- CARD 1: Not an RNN — Rolling 50-Frame KV Cache + Nested Loop -->
          <section class="panel-card intuition-card span-2">
            <div class="panel-head">
              <div>
                <div class="lab-kicker">1 · HOW MEMORY &amp; TIME WORK (NOT AN RNN)</div>
                <h3>50-Frame Rolling KV Ring Buffer × Two Nested Autoregressive Loops</h3>
              </div>
              <button class="btn-chip ${state.kvPlaying ? 'active' : ''}" id="btn-kv-toggle" type="button">
                ${state.kvPlaying ? '⏸ Pause 40 ms Clock' : '▶ Play 40 ms Clock'}
              </button>
            </div>
            <p class="lab-desc">
              Instead of squashing past music into a single RNN hidden state, every layer keeps the exact <strong>Key &amp; Value vectors of the last 50 frames (2.0 s)</strong> in a fixed-size ring buffer. Stacking 10 layers lets information hop across ~20 seconds in <strong>O(1) constant time per frame</strong>. Inside each 40 ms outer tick, the 6-layer Depthformer runs an inner loop across <strong>${v.activeCodebooks} active RVQ codebooks</strong>.
            </p>
            <div class="canvas-wrap">
              <canvas id="kv-ring-canvas" width="840" height="264"></canvas>
            </div>
            <div class="concept-pill-bar">${renderConceptPills(['self-attention', 'kv-cache', 'rope', 'depthformer'])}</div>
          </section>

          <!-- CARD 2: Parameter Budget + Apple Silicon Memory Bandwidth Roofline Simulator -->
          <section class="panel-card intuition-card span-2">
            <div class="panel-head">
              <div>
                <div class="lab-kicker">2 · WHY 8-BIT STUDIO DROPS FRAMES ON M1 PRO (ROOFLINE BOTTLENECK)</div>
                <h3>2.36B Parameter Map &amp; Apple Silicon Memory-Bandwidth Simulator</h3>
              </div>
              <span class="mono-pill">${state.bandwidthGb} GB/s Unified Memory</span>
            </div>
            <p class="lab-desc">
              Generating 1 live frame (batch size = 1) reads almost the entire model from RAM once — and reads the Depthformer <strong>8–12×</strong>! That makes MRT3 <strong>memory-bandwidth bound</strong>: time ≈ <code>bytes_read / GB_per_sec</code>. Pick a Mac below (or drag the slider) to see which of the 5 variants clears the red <strong>40 ms real-time deadline</strong> (click any row to switch the active variant across the whole app):
            </p>

            <div class="param-bar">${paramSegmentsHtml}</div>
            <div class="param-list">${paramLegendHtml}</div>

            <div class="hw-picker-row">
              ${hwButtonsHtml}
              <label class="hw-slider-inline">
                <span>Custom GB/s:</span>
                <input id="hw-bw-slider" type="range" min="100" max="600" step="10" value="${state.bandwidthGb}" />
              </label>
            </div>
            <div class="roof-list">${simRowsHtml}</div>
            <div class="concept-pill-bar">${renderConceptPills(['quantization', 'depthformer'])}</div>
          </section>

          <!-- CARD 3: Classifier-Free Guidance (CFG) Interactive Steering -->
          <section class="panel-card intuition-card">
            <div class="panel-head">
              <div>
                <div class="lab-kicker">3 · HOW THE BAND LISTENS &amp; OBEYS PROMPTS</div>
                <h3>Classifier-Free Guidance (CFG) Steering</h3>
              </div>
            </div>
            <p class="lab-desc">
              MRT3 encodes your text style (MusicCoCa), live guitar tokens, and Role token together, then pushes logits away from the unconditioned distribution:
            </p>
            <div class="eq-bar"><code>logits = logits_uncond + w_style·Δstyle + w_audio·Δguitar</code></div>

            <div class="cfg-controls">
              <label class="cfg-row">
                <span>Style Prompt Weight (<code>w_style</code>)</span>
                <strong>${state.styleCfg.toFixed(1)}</strong>
                <input id="cfg-style-slider" type="range" min="0" max="8" step="0.5" value="${state.styleCfg}" />
              </label>
              <label class="cfg-row">
                <span>Guitar Listening Weight (<code>w_audio</code>)</span>
                <strong>${state.audioCfg.toFixed(1)}</strong>
                <input id="cfg-audio-slider" type="range" min="0" max="8" step="0.5" value="${state.audioCfg}" />
              </label>
              <div class="cfg-role-pills">
                ${['bass+drums', 'drums', 'bass', 'keys', 'full-band']
                  .map((r) => `<button class="btn-chip ${state.role === r ? 'active' : ''}" data-role="${r}" type="button">${r}</button>`)
                  .join('')}
              </div>
            </div>

            <div class="cfg-mix-meter">
              <div class="cfg-mix-bar">
                <div style="width:${stylePct}%;background:#c084fc" title="Style Prompt">Style ${stylePct}%</div>
                <div style="width:${guitarPct}%;background:#38bdf8" title="Live Guitar">Guitar ${guitarPct}%</div>
                <div style="width:${bandPriorPct}%;background:#34d399" title="Band Groove">Prior ${bandPriorPct}%</div>
              </div>
              <div class="cfg-readout">
                Active Role Token: <strong>${state.role}</strong> ·
                ${
                  state.audioCfg < 1.5
                    ? 'Band mostly jams freely in the prompt genre (loose guitar lock).'
                    : state.styleCfg < 1.5
                      ? 'Band shadows your exact guitar riffs closely with minimal genre coloring.'
                      : 'Balanced pocket: follows your chord changes & timing while staying locked to the text prompt!'
                }
              </div>
            </div>
            <div class="concept-pill-bar">${renderConceptPills(['musiccoca', 'cfg', 'cross-attention', 'dad'])}</div>
          </section>

          <!-- CARD 4: Weight Precision vs Audio Precision -->
          <section class="panel-card intuition-card">
            <div class="panel-head">
              <div>
                <div class="lab-kicker">4 · COMMON MYTH DEBUNKED</div>
                <h3>Why 4-bit / 8-bit Weights ≠ 4-bit / 8-bit Audio</h3>
              </div>
            </div>
            <p class="lab-desc">
              Quantization only compresses the <strong>neural network’s stored weights in RAM</strong> — NOT the music signal! Every weight is unpacked to 16-bit floating point inside the GPU before multiplying, and audio synthesis always runs in full <strong>32-bit float (FP32)</strong>:
            </p>
            <div class="myth-chain">
              <div class="myth-step">
                <span class="myth-badge indigo">${v.backboneBits}-bit / ${v.depthBits}-bit</span>
                <div>
                  <strong>Weights in Unified RAM</strong>
                  <small>Stored as ${1 << v.backboneBits}-level ints per group of 64 to cut memory traffic by ${(16 / v.backboneBits).toFixed(1)}×.</small>
                </div>
              </div>
              <div class="myth-arrow">↓ Metal GPU dequantizes on the fly: ŵ = b + q · s</div>
              <div class="myth-step">
                <span class="myth-badge amber">BF16 / FP16</span>
                <div>
                  <strong>Matrix Multiplications &amp; Activations</strong>
                  <small>All dot products, RoPE attention, and 12,294-token logits compute in floating point.</small>
                </div>
              </div>
              <div class="myth-arrow">↓ Depthformer samples ${v.activeCodebooks} discrete RVQ token IDs (0..1023)</div>
              <div class="myth-step">
                <span class="myth-badge emerald">FP32 → 48 kHz 16-bit PCM</span>
                <div>
                  <strong>SpectroStream Audio Decoder</strong>
                  <small>Sums ${v.activeCodebooks}× 256-d float vectors → 7× 2D ResNet → Causal iSTFT → crystal-clear stereo audio!</small>
                </div>
              </div>
            </div>
            <div class="concept-pill-bar">${renderConceptPills(['quantization', 'rvq', 'sampling'])}</div>
          </section>

          <!-- CARD 5: Complete Concept & Canonical Research Papers Library -->
          <section class="panel-card intuition-card span-2">
            <div class="panel-head">
              <div>
                <div class="lab-kicker">5 · INTERACTIVE CONCEPT VISUALIZER &amp; FOUNDATIONAL PAPERS</div>
                <h3>Transformer, Audio Codec &amp; Quantization Concepts (Click Any Card for Interactive Visual Diagram)</h3>
              </div>
              <span class="mono-subtle">15 Interactive Diagrams · arXiv &amp; DeepMind Links</span>
            </div>
            <div class="papers-library-grid">
              ${CONCEPT_ORDER.map((id) => {
                const c = CONCEPTS[id];
                const paperLinks = c.papers
                  .map(
                    (p) =>
                      `<a class="paper-link-chip" href="${p.url}" target="_blank" rel="noopener noreferrer">↗ ${p.title}</a>`,
                  )
                  .join('');
                return `
                  <article class="concept-lib-card">
                    <div class="clc-top">
                      <span class="clc-cat">${c.category}</span>
                      <button class="btn-chip accent" data-concept="${c.id}" type="button">✦ Visualize →</button>
                    </div>
                    <h4>${c.title}</h4>
                    <p>${c.intuition}</p>
                    <div class="clc-eq"><code>${c.equation}</code></div>
                    <div class="clc-papers">${paperLinks}</div>
                  </article>
                `;
              }).join('')}
            </div>
          </section>
        </div>
      </div>
    `;

    drawKvRingCanvas(container.querySelector('#kv-ring-canvas'), state.kvTick, v.activeCodebooks);
    startKvLoop();

    container.querySelector('#btn-kv-toggle').addEventListener('click', () => {
      state.kvPlaying = !state.kvPlaying;
      render();
    });

    container.querySelectorAll('[data-bw]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.bandwidthGb = Number(btn.dataset.bw);
        render();
      });
    });

    container.querySelector('#hw-bw-slider').addEventListener('input', (e) => {
      state.bandwidthGb = Number(e.target.value);
      render();
    });

    container.querySelectorAll('[data-pick-variant]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (onSelectVariant) onSelectVariant(btn.dataset.pickVariant);
      });
    });

    container.querySelector('#cfg-style-slider').addEventListener('input', (e) => {
      state.styleCfg = Number(e.target.value);
      render();
    });

    container.querySelector('#cfg-audio-slider').addEventListener('input', (e) => {
      state.audioCfg = Number(e.target.value);
      render();
    });

    container.querySelectorAll('[data-role]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.role = btn.dataset.role;
        render();
      });
    });

    container.querySelector('#btn-int-matrices').addEventListener('click', () => {
      if (onOpenMatrices) onOpenMatrices();
    });
    container.querySelector('#btn-int-codebooks').addEventListener('click', () => {
      if (onOpenCodebooks) onOpenCodebooks();
    });
  }

  return {
    setState,
    render,
    stopAnimation,
  };
}
