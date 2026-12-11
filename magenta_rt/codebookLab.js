import { RVQ_CODEBOOKS } from './modelData.js';
import { renderConceptPills } from './concepts.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Computes soft-capped logits (30 * tanh(x/30)) and Top-K=30 Softmax probabilities
 * for a given RVQ codebook index and sampling temperature.
 */
function sampleTopKDistribution(cbIdx, temperature) {
  const rng = mulberry32(9001 + cbIdx * 317);
  const cb = RVQ_CODEBOOKS[cbIdx];
  const rawLogits = [];
  // Later (finer) codebooks have flatter entropy than coarse pitch codebook q0
  const sharpness = Math.max(0.55, 1.25 - cbIdx * 0.055);
  for (let i = 0; i < 30; i++) {
    const tokenId = i === 0 ? cb.token : Math.floor(rng() * 1024);
    const raw = (16 - Math.pow(i, 0.55) * 1.45 * sharpness) + (rng() - 0.5) * 0.9;
    const capped = 30 * Math.tanh(raw / 30);
    rawLogits.push({ rank: i, tokenId, logit: capped });
  }
  rawLogits.sort((a, b) => b.logit - a.logit);
  // Ensure the canonical codebook token stays visible at rank 0
  rawLogits[0].tokenId = cb.token;

  const maxL = rawLogits[0].logit;
  const exps = rawLogits.map((r) => Math.exp((r.logit - maxL) / Math.max(0.2, temperature)));
  const sum = exps.reduce((a, b) => a + b, 0);
  return rawLogits.map((r, i) => ({ ...r, prob: exps[i] / sum }));
}

/**
 * Interactive Web Audio blues-groove demo whose lowpass cutoff, harmonic overtones,
 * and stereo air respond LIVE as the user drags the 1..12 RVQ Codebooks slider.
 */
function createCodebookAudioDemo() {
  let ctx = null;
  let masterGain = null;
  let toneFilter = null;
  let airShelf = null;
  let timer = null;
  let step = 0;
  let activeCb = 8;
  let playing = false;

  // A minor blues groove (Hz): bass + warm chord voicings
  const bassNotes = [110.0, 110.0, 130.81, 146.83, 146.83, 130.81, 164.81, 146.83];
  const chordSets = [
    [220.0, 261.63, 329.63, 392.0], // Am7
    [220.0, 261.63, 329.63, 392.0],
    [293.66, 349.23, 440.0, 523.25], // Dm7
    [293.66, 349.23, 440.0, 523.25],
    [220.0, 261.63, 329.63, 392.0], // Am7
    [329.63, 415.3, 493.88, 587.33], // E7
    [293.66, 349.23, 440.0, 523.25], // Dm7
    [220.0, 261.63, 329.63, 392.0], // Am7
  ];

  function applyFilterParams() {
    if (!ctx || !toneFilter || !airShelf) return;
    // Map 1..12 codebooks to realistic SpectroStream bandwidth & sheen
    const cutoffs = [380, 750, 1350, 2200, 3400, 5200, 7600, 10800, 13500, 16000, 18500, 21000];
    const cutoff = cutoffs[Math.max(0, Math.min(11, activeCb - 1))];
    const now = ctx.currentTime;
    toneFilter.frequency.setTargetAtTime(cutoff, now, 0.04);
    airShelf.gain.setTargetAtTime(activeCb >= 9 ? (activeCb - 8) * 1.4 : -4, now, 0.04);
  }

  function triggerStep() {
    if (!ctx || !playing) return;
    const now = ctx.currentTime;
    const idx = step % bassNotes.length;

    // 1. Warm Bass pluck (present from q0+)
    const bassOsc = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bassOsc.type = activeCb >= 3 ? 'triangle' : 'sine';
    bassOsc.frequency.setValueAtTime(bassNotes[idx], now);
    bassGain.gain.setValueAtTime(0.001, now);
    bassGain.gain.linearRampToValueAtTime(0.28, now + 0.015);
    bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    bassOsc.connect(bassGain).connect(toneFilter);
    bassOsc.start(now);
    bassOsc.stop(now + 0.36);

    // 2. Rhodes-like Electric Piano chords (enter progressively q1..q6)
    if (step % 2 === 0 && activeCb >= 2) {
      const chord = chordSets[idx];
      const maxVoices = Math.min(chord.length, activeCb >= 4 ? 4 : 2);
      for (let v = 0; v < maxVoices; v++) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = activeCb >= 5 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(chord[v], now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.055, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
        osc.connect(g).connect(toneFilter);
        osc.start(now);
        osc.stop(now + 0.68);
      }
    }

    // 3. Soft Kick on 0, 4 (present from q0+)
    if (step % 4 === 0) {
      const kOsc = ctx.createOscillator();
      const kGain = ctx.createGain();
      kOsc.type = 'sine';
      kOsc.frequency.setValueAtTime(118, now);
      kOsc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      kGain.gain.setValueAtTime(0.32, now);
      kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      kOsc.connect(kGain).connect(toneFilter);
      kOsc.start(now);
      kOsc.stop(now + 0.16);
    }

    // 4. Brushed Hi-Hat / Cymbal Air (clarity scales strongly q5..q12)
    if (activeCb >= 4) {
      const bufSize = Math.floor(ctx.sampleRate * 0.065);
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.35));
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = activeCb >= 9 ? 6500 : 3800;
      const ng = ctx.createGain();
      const hatVol = Math.min(0.11, 0.025 + (activeCb - 3) * 0.009);
      ng.gain.setValueAtTime(hatVol, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      noise.connect(hp).connect(ng).connect(toneFilter);
      noise.start(now);
    }

    step += 1;
  }

  function start(cbCount) {
    activeCb = cbCount;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      ctx = new AudioCtx();
      toneFilter = ctx.createBiquadFilter();
      toneFilter.type = 'lowpass';
      toneFilter.Q.value = 0.7;

      airShelf = ctx.createBiquadFilter();
      airShelf.type = 'highshelf';
      airShelf.frequency.value = 9000;

      masterGain = ctx.createGain();
      masterGain.gain.value = 0.55;

      toneFilter.connect(airShelf).connect(masterGain).connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    playing = true;
    applyFilterParams();
    triggerStep();
    timer = setInterval(triggerStep, 390);
    return true;
  }

  function stop() {
    playing = false;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  function setCodebooks(cbCount) {
    activeCb = cbCount;
    applyFilterParams();
  }

  return {
    start,
    stop,
    setCodebooks,
    isPlaying: () => playing,
  };
}

/**
 * Interactive 12-Codebook RVQ & SpectroStream Lab.
 */
export function createCodebookLab({ container, onOpenDepthformer }) {
  const audioDemo = createCodebookAudioDemo();

  const state = {
    selectedCb: 0,
    activeCodebooks: 8,
    temperature: 1.05,
    variant: null,
  };

  function setState(patch) {
    Object.assign(state, patch);
    if (patch.variant && patch.activeCodebooks === undefined) {
      state.activeCodebooks = patch.variant.activeCodebooks;
    }
    audioDemo.setCodebooks(state.activeCodebooks);
    render();
  }

  function estimateLatencyMs() {
    const v = state.variant;
    if (!v) return 29.3 + state.activeCodebooks * 1.15;
    // Scale the Depthformer cost linearly by active codebooks relative to the variant's baseline
    const baseWithoutDepth = v.medianMs - v.stageMs.depthformer;
    const perCb = v.stageMs.depthformer / v.activeCodebooks;
    return baseWithoutDepth + perCb * state.activeCodebooks;
  }

  function drawTopKCanvas(canvas, dist) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    const padL = 36;
    const padR = 14;
    const padT = 18;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxP = Math.max(0.12, dist[0].prob);
    const bw = plotW / dist.length;

    for (let i = 0; i < dist.length; i++) {
      const d = dist[i];
      const h = (d.prob / maxP) * plotH;
      const x = padL + i * bw;
      const y = H - padB - h;
      ctx.fillStyle = i === 0 ? '#34d399' : i < 5 ? '#7a85ff' : 'rgba(147, 156, 255, 0.48)';
      ctx.fillRect(x + 1.5, y, Math.max(3, bw - 3), h);

      if (i === 0 || i === 1 || i === 4 || i === 9 || i === 19 || i === 29) {
        ctx.fillStyle = i === 0 ? '#34d399' : '#94a3b8';
        ctx.font = '9px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(`#${d.tokenId}`, x, H - 8);
      }
    }

    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(`${(maxP * 100).toFixed(0)}%`, 4, padT + 8);
    ctx.fillText('0%', 12, H - padB);
    ctx.fillStyle = '#34d399';
    ctx.fillText(`Sampled token #${dist[0].tokenId} (${(dist[0].prob * 100).toFixed(1)}%)`, padL + 4, 12);
  }

  function drawAudioReconstructionCanvas(canvas, activeCb) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    const waveH = 104;
    const specTop = 122;
    const specH = H - specTop - 22;

    // 1. Progressive Waveform Reconstruction (40 ms frame = 1,920 samples)
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(`Reconstructed 40 ms Waveform (sum of q0..q${activeCb - 1})`, 10, 14);

    // Reference full 12-cb ghost waveform
    const sampleAt = (t, maxCb) => {
      let y = 0;
      const harmonics = [
        [2.0, 0.45, 0.0],   // q0 bass/kick fundamental
        [4.0, 0.28, 0.7],   // q1 chord root / snare body
        [6.0, 0.19, 1.4],   // q2 rhythmic voicing
        [9.0, 0.14, 0.4],   // q3 body
        [13.0, 0.11, 2.1],  // q4 attack
        [18.0, 0.08, 1.1],  // q5 stereo
        [24.0, 0.065, 0.3], // q6 harmonics
        [31.0, 0.05, 1.9],  // q7 polish (8-cb cutoff)
        [42.0, 0.032, 0.5], // q8 air 1
        [55.0, 0.024, 1.7], // q9 air 2
        [70.0, 0.017, 0.9], // q10 shimmer
        [88.0, 0.012, 2.5], // q11 residual
      ];
      for (let k = 0; k < maxCb; k++) {
        const [f, a, ph] = harmonics[k];
        y += a * Math.sin(t * Math.PI * 2 * f + ph) * (0.7 + 0.3 * Math.cos(t * Math.PI * 2));
      }
      return y;
    };

    const midY = 64;
    // Target 12-cb ghost wave
    ctx.strokeStyle = 'rgba(148,163,184,0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let x = 0; x < W - 20; x++) {
      const t = x / (W - 20);
      const py = midY - sampleAt(t, 12) * 34;
      if (x === 0) ctx.moveTo(10 + x, py);
      else ctx.lineTo(10 + x, py);
    }
    ctx.stroke();

    // Active codebook wave
    ctx.strokeStyle = activeCb <= 8 ? '#7a85ff' : '#34d399';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    for (let x = 0; x < W - 20; x++) {
      const t = x / (W - 20);
      const py = midY - sampleAt(t, activeCb) * 34;
      if (x === 0) ctx.moveTo(10 + x, py);
      else ctx.lineTo(10 + x, py);
    }
    ctx.stroke();

    // 2. 480-bin STFT Spectrogram Frequency Bands (0 Hz → 24 kHz)
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('480-bin STFT Spectrogram Energy (40 Hz → 22 kHz)', 10, specTop - 6);

    const cols = 48;
    const rows = 12; // bottom = low freq (q0), top = ultra-high air (q11)
    const cw = (W - 20) / cols;
    const rh = specH / rows;
    const rng = mulberry32(4242);

    for (let r = 0; r < rows; r++) {
      const cbBand = rows - 1 - r; // 0 at bottom, 11 at top
      const isActiveBand = cbBand < activeCb;
      for (let c = 0; c < cols; c++) {
        const beat = Math.exp(-Math.pow((c % 12) - 2, 2) / 5);
        const energy = (0.3 + 0.65 * beat) * Math.exp(-cbBand * 0.1) * (0.65 + rng() * 0.45);
        if (!isActiveBand) {
          ctx.fillStyle = 'rgba(38, 38, 44, 0.32)';
        } else {
          const alpha = Math.min(1, 0.25 + energy * 0.9);
          ctx.fillStyle = cbBand < 8
            ? `rgba(122, 133, 255, ${alpha.toFixed(2)})`
            : `rgba(52, 211, 153, ${alpha.toFixed(2)})`;
        }
        ctx.fillRect(10 + c * cw, specTop + r * rh, Math.max(2, cw - 1.5), Math.max(2, rh - 1.5));
      }
    }

    // Highlight the 8-cb cutoff line on spectrogram
    const cutoffY = specTop + (rows - 8) * rh;
    ctx.strokeStyle = '#fbbf24';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(10, cutoffY);
    ctx.lineTo(W - 10, cutoffY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#fbbf24';
    ctx.fillText('8-cb Cutoff (~11 kHz · 8-bit Compact)', W - 235, cutoffY - 4);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('40 Hz (Bass/Kick · q0)', 10, H - 6);
    ctx.fillText('22 kHz (Air · q11)', W - 115, H - 6);
  }

  function render() {
    const cb = RVQ_CODEBOOKS[state.selectedCb] || RVQ_CODEBOOKS[0];
    const dist = sampleTopKDistribution(state.selectedCb, state.temperature);
    const estMs = estimateLatencyMs();
    const realtimeOk = estMs <= 40.0;
    const isPlayingAudio = audioDemo.isPlaying();

    const rowsHtml = RVQ_CODEBOOKS.map((item) => {
      const isIncluded = item.idx < state.activeCodebooks;
      const isSelected = item.idx === state.selectedCb;
      const divider =
        item.idx === 8
          ? `<div class="cb-cutoff-divider"><span>▲ 8-bit Compact Cutoff (q0–q7 · matches MRT3 8-cb input · saves ~4.3 ms)</span></div>`
          : '';
      return `
        ${divider}
        <button class="cb-row ${isIncluded ? 'included' : 'skipped'} ${isSelected ? 'selected' : ''}" data-cb="${item.idx}" type="button">
          <div class="cb-id">q${item.idx}</div>
          <div class="cb-info">
            <div class="cb-band">${item.band} <span class="cb-freq">${item.freq}</span></div>
            <div class="cb-bar-track">
              <div class="cb-bar-fill" style="width:${Math.min(100, item.residualPct * 2)}%"></div>
            </div>
          </div>
          <div class="cb-right">
            <span class="cb-token">${isIncluded ? `#${item.token}` : 'SKIP'}</span>
            <span class="cb-res">${item.residualPct}% rem</span>
          </div>
        </button>
      `;
    }).join('');

    container.innerHTML = `
      <div class="cb-layout">
        <aside class="cb-sidebar">
          <div class="cb-intro">
            <div class="lab-kicker">RESIDUAL VECTOR QUANTIZATION (RVQ)</div>
            <h3>12 Stacked Audio Codebooks</h3>
            <p>Each codebook is a <strong>1,024 × 256</strong> lookup table. Every 40 ms, the Depthformer picks 1 token per active codebook coarse-to-fine, and SpectroStream sums them into 48 kHz stereo audio.</p>
          </div>

          <div class="cb-slider-box">
            <div class="cb-slider-head">
              <span>Active Codebooks: <strong>${state.activeCodebooks} / 12</strong></span>
              <span class="latency-pill ${realtimeOk ? 'ok' : 'warn'}">${estMs.toFixed(1)} ms / 40 ms</span>
            </div>
            <input id="cb-count-slider" type="range" min="1" max="12" step="1" value="${state.activeCodebooks}" />
            <div class="cb-slider-ticks">
              <span>1 (Core)</span><span>4 (Warm)</span><span>8 (Compact)</span><span>12 (Studio)</span>
            </div>
            <div class="cb-audio-row">
              <button class="btn-chip ${isPlayingAudio ? 'active' : 'accent'}" id="btn-cb-audio" type="button">
                ${isPlayingAudio ? '⏹ Stop Live Audio Demo' : '▶ Hear Codebooks Live'}
              </button>
              <span class="cb-audio-hint">Drag slider 1 → 12 while listening!</span>
            </div>
          </div>

          <div class="cb-stack">${rowsHtml}</div>
        </aside>

        <section class="cb-main">
          <div class="lab-header-row">
            <div>
              <div class="lab-kicker">CODEBOOK q${cb.idx} OF 12 · SPECTROSTREAM 48 KHZ STEREO</div>
              <h2 class="lab-title">q${cb.idx}: ${cb.band} <span class="mono-pill">${cb.freq}</span></h2>
            </div>
            <div class="lab-actions-inline">
              <button class="btn-chip" id="btn-open-depth-xray" type="button">Inspect Depthformer Matrices →</button>
            </div>
          </div>

          <p class="lab-desc">${cb.role}</p>
          <div class="concept-pill-bar" style="margin-bottom:10px;">${renderConceptPills(['rvq', 'depthformer', 'sampling', 'quantization'])}</div>

          <div class="codec-chain-strip" aria-label="SpectroStream FP32 audio codec chain">
            <div class="cc-node"><span>48 kHz PCM</span><small>[1, 1920, 2] f32</small></div>
            <span class="cc-arr">→</span>
            <div class="cc-node"><span>Causal STFT</span><small>960-pt · 480 bins</small></div>
            <span class="cc-arr">→</span>
            <div class="cc-node"><span>7× 2D ResNet</span><small>FP32 Encoder</small></div>
            <span class="cc-arr">→</span>
            <div class="cc-node active"><span>RVQ Codebooks</span><small>${state.activeCodebooks}× [1024×256]</small></div>
            <span class="cc-arr">→</span>
            <div class="cc-node"><span>7× Transposed</span><small>FP32 Decoder</small></div>
            <span class="cc-arr">→</span>
            <div class="cc-node"><span>Causal iSTFT</span><small>48 kHz Stereo</small></div>
          </div>

          <div class="metric-strip">
            <div class="metric-box">
              <span class="m-label">Codebook Table</span>
              <span class="m-val">1,024 × 256-d</span>
            </div>
            <div class="metric-box">
              <span class="m-label">Sampled Token ID</span>
              <span class="m-val">#${cb.token} ${cb.idx < state.activeCodebooks ? '<small>(active)</small>' : '<small>(skipped)</small>'}</span>
            </div>
            <div class="metric-box">
              <span class="m-label">Residual Energy After q${cb.idx}</span>
              <span class="m-val">${cb.residualPct}%</span>
            </div>
            <div class="metric-box ${realtimeOk ? '' : 'warn-tint'}">
              <span class="m-label">Depthformer Runs / Frame</span>
              <span class="m-val">${state.activeCodebooks}× <small>(~${(state.activeCodebooks * 1.15).toFixed(1)} ms in 8-bit)</small></span>
            </div>
          </div>

          <div class="panel-card">
            <div class="panel-head">
              <span>Progressive Waveform & 480-bin STFT Spectrogram Reconstruction</span>
              <span class="mono-subtle">Summing E_q0 + … + E_q${state.activeCodebooks - 1} → iSTFT</span>
            </div>
            <div class="canvas-wrap">
              <canvas id="cb-recon-canvas" width="840" height="275"></canvas>
            </div>
          </div>

          <div class="panel-card" style="margin-top:12px;">
            <div class="panel-head">
              <span>Depthformer Top-K=30 Softmax Distribution for q${cb.idx} <small>(Logit soft-cap ±30)</small></span>
              <label class="temp-control">
                Temp <strong>${state.temperature.toFixed(2)}</strong>
                <input id="cb-temp-slider" type="range" min="0.5" max="1.5" step="0.05" value="${state.temperature}" />
              </label>
            </div>
            <div class="canvas-wrap">
              <canvas id="cb-topk-canvas" width="840" height="170"></canvas>
            </div>
          </div>
        </section>
      </div>
    `;

    drawAudioReconstructionCanvas(container.querySelector('#cb-recon-canvas'), state.activeCodebooks);
    drawTopKCanvas(container.querySelector('#cb-topk-canvas'), dist);

    container.querySelectorAll('[data-cb]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedCb = Number(btn.dataset.cb);
        render();
      });
    });

    const cbSlider = container.querySelector('#cb-count-slider');
    cbSlider.addEventListener('input', (e) => {
      state.activeCodebooks = Number(e.target.value);
      audioDemo.setCodebooks(state.activeCodebooks);
      render();
    });

    const tempSlider = container.querySelector('#cb-temp-slider');
    tempSlider.addEventListener('input', (e) => {
      state.temperature = Number(e.target.value);
      render();
    });

    const audioBtn = container.querySelector('#btn-cb-audio');
    audioBtn.addEventListener('click', () => {
      if (audioDemo.isPlaying()) audioDemo.stop();
      else audioDemo.start(state.activeCodebooks);
      render();
    });

    const openDepthBtn = container.querySelector('#btn-open-depth-xray');
    if (openDepthBtn && onOpenDepthformer) {
      openDepthBtn.addEventListener('click', () => onOpenDepthformer());
    }
  }

  return {
    setState,
    render,
    stopAudio: () => audioDemo.stop(),
  };
}
