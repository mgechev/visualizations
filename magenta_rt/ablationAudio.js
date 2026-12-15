/**
 * Synchronized Audio Engine for MRT3 Architecture Ablation Console.
 *
 * Mode 1 (Real MRT3 Audio): Automatically loads `./audio/manifest.json` if present,
 *   playing real precalculated MRT3 stems in sample-accurate loop sync with the dry
 *   guitar input and smooth 45 ms crossfades on every toggle change.
 * Mode 2 (Interactive Preview Synth): When real stems aren't generated yet, plays a
 *   120 BPM 4-bar A-minor blues guitar + AI band Web Audio preview whose harmony,
 *   pocket, style, and SpectroStream bandwidth respond live to every toggle.
 */

import { DEFAULT_ABLATION, resolveStemKey } from './ablationState.js?v=8';

const LOOP_BEATS = 16; // 4 bars @ 4/4
const BPM = 120;
const STEP_SEC = 60 / BPM / 2; // 8th-note step = 0.25 s (32 steps = 8.0 s loop)
const TOTAL_STEPS = LOOP_BEATS * 2;
const LOOP_DURATION = TOTAL_STEPS * STEP_SEC;

// 4-bar Classic Rock in E minor progression: Bar 1 Em | Bar 2 G | Bar 3 D | Bar 4 C → D
const PROGRESSION = [
  { name: 'Em', bass: 82.41, chord: [164.81, 196.0, 246.94, 329.63], riff: [329.63, 392.0, 440.0, 493.88] },
  { name: 'G', bass: 98.0, chord: [196.0, 246.94, 293.66, 392.0], riff: [392.0, 440.0, 493.88, 392.0] },
  { name: 'D', bass: 146.83, chord: [146.83, 220.0, 293.66, 369.99], riff: [440.0, 493.88, 392.0, 369.99] },
  { name: 'C → D', bass: 130.81, chord: [130.81, 196.0, 261.63, 329.63], riff: [392.0, 440.0, 493.88, 587.33] },
];

// Disconnected harmonic center played when Cross-Attention is bypassed ("deaf band")
const DEAF_CHORD = { name: 'Fmaj7 (off-key)', bass: 87.31, chord: [174.61, 220.0, 261.63, 329.63] };

const CODEBOOK_CUTOFFS = {
  1: 420,
  2: 920,
  4: 2600,
  8: 10800,
  12: 20000,
};

function createNoiseBuffer(ctx) {
  const len = Math.floor(ctx.sampleRate * 0.14);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

export function createAblationAudioEngine({ onStateChange } = {}) {
  let ctx = null;
  let guitarGain = null;
  let bandGain = null;
  let toneFilter = null;
  let airShelf = null;
  let noiseBuf = null;

  let playing = false;
  let ablation = { ...DEFAULT_ABLATION };
  let startClock = 0;
  let stepIndex = 0;
  let synthTimer = null;

  // Optional real precalculated stem manifest support
  let manifest = null;
  let audioMode = 'synth'; // 'synth' | 'stems'
  const decodedCache = new Map();
  let activeGuitarSrc = null;
  let activeBandSrc = null;
  let switchSeq = 0;

  async function probeManifest() {
    try {
      const res = await fetch('./audio/manifest.json', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.stems && Object.keys(data.stems).length > 0) {
        manifest = data;
        audioMode = 'stems';
        notify();
      }
    } catch {
      // No precalculated stems yet — stay in interactive preview synth mode.
    }
  }
  probeManifest();

  function notify() {
    if (onStateChange) onStateChange(getStatus());
  }

  function ensureContext() {
    if (ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    ctx = new AudioCtx();

    guitarGain = ctx.createGain();
    guitarGain.gain.value = ablation.inputGuitarMix ? (audioMode === 'stems' ? 0.38 : 0.55) : 0.0;
    guitarGain.connect(ctx.destination);

    bandGain = ctx.createGain();
    bandGain.gain.value = 0.72;

    toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.Q.value = 0.85;

    airShelf = ctx.createBiquadFilter();
    airShelf.type = 'highshelf';
    airShelf.frequency.value = 6200;

    toneFilter.connect(airShelf).connect(bandGain).connect(ctx.destination);
    noiseBuf = createNoiseBuffer(ctx);
    applyFilterParams();
  }

  function applyFilterParams() {
    if (!ctx || !toneFilter || !airShelf) return;
    const now = ctx.currentTime;
    const cutoff = CODEBOOK_CUTOFFS[ablation.codebooks] || 10800;
    toneFilter.frequency.setTargetAtTime(cutoff, now, 0.035);
    const shelfDb = ablation.codebooks >= 12 ? 3.5 : ablation.codebooks >= 8 ? 0.5 : -6.0;
    airShelf.gain.setTargetAtTime(shelfDb, now, 0.035);
    if (guitarGain) {
      const targetGuitarLevel = audioMode === 'stems' ? 0.38 : 0.55;
      guitarGain.gain.setTargetAtTime(ablation.inputGuitarMix ? targetGuitarLevel : 0.0, now, 0.025);
    }
  }

  async function loadStemBuffer(url) {
    if (decodedCache.has(url)) return decodedCache.get(url);
    const res = await fetch(url);
    const arr = await res.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arr);
    decodedCache.set(url, decoded);
    return decoded;
  }

  async function syncStemPlayback() {
    if (!ctx || !playing || audioMode !== 'stems' || !manifest) return;
    const reqId = ++switchSeq;
    const key = resolveStemKey(ablation);
    const bandUrl = manifest.stems[key] || manifest.stems[manifest.fallbackKey];
    if (!bandUrl) return;

    const nextBuf = await loadStemBuffer(`./audio/${bandUrl}`);
    if (!playing || reqId !== switchSeq) return;

    const loopDur = manifest.loopSeconds || nextBuf.duration || LOOP_DURATION;
    const offset = ((ctx.currentTime - startClock) % loopDur + loopDur) % loopDur;

    const prevSrc = activeBandSrc;
    const nextGain = ctx.createGain();
    nextGain.gain.setValueAtTime(0.001, ctx.currentTime);
    nextGain.gain.linearRampToValueAtTime(1.0, ctx.currentTime + 0.045);
    nextGain.connect(ctx.destination);

    const src = ctx.createBufferSource();
    src.buffer = nextBuf;
    src.loop = true;
    src.connect(nextGain);
    src.start(ctx.currentTime, offset % nextBuf.duration);
    activeBandSrc = { src, gain: nextGain };

    if (prevSrc) {
      prevSrc.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.02);
      setTimeout(() => { try { prevSrc.src.stop(); } catch {} }, 80);
    }
    notify();
  }

  function triggerGuitarNote(now, step, bar) {
    const stepInBar = step % 8;
    const pattern = [0, -1, 1, 2, -1, 3, 2, -1];
    const riffIdx = pattern[stepInBar];
    if (riffIdx < 0) return;

    const freq = bar.riff[riffIdx];
    const osc = ctx.createOscillator();
    const body = ctx.createBiquadFilter();
    const env = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    body.type = 'lowpass';
    body.frequency.setValueAtTime(1950, now);
    body.frequency.exponentialRampToValueAtTime(680, now + 0.24);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.24, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(body).connect(env).connect(guitarGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  function triggerBandStep(now, step, barIdx) {
    const stepInBar = step % 8;
    // Cross-Attention OFF -> band stops tracking guitar chords completely
    let activeChord = PROGRESSION[barIdx];
    if (!ablation.crossAttn) {
      activeChord = DEAF_CHORD;
    } else if (!ablation.encSelfAttn) {
      // Encoder Self-Attn OFF -> loses 2 s context, lags 1 bar behind chord changes
      activeChord = PROGRESSION[(barIdx + PROGRESSION.length - 1) % PROGRESSION.length];
    }

    // Decoder Self-Attn OFF -> broken internal rhythmic memory (drops/stutters beats)
    const skipBeat = !ablation.decSelfAttn && (step % 5 === 2 || step % 7 === 4);
    const swing = ablation.stylePrompt && stepInBar % 2 === 1 ? 0.028 : 0;
    const t = now + swing;

    // 1. Bassline (present from q0+)
    if (!skipBeat && (stepInBar === 0 || stepInBar === 3 || stepInBar === 4 || stepInBar === 6)) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = ablation.codebooks >= 4 ? 'triangle' : 'sine';
      const mult = !ablation.encFfn ? 1.0 : stepInBar === 6 ? 1.5 : stepInBar === 3 ? 1.189 : 1.0;
      osc.frequency.setValueAtTime(activeChord.bass * mult, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.32, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(g).connect(toneFilter);
      osc.start(t);
      osc.stop(t + 0.28);
    }

    // 2. Rhodes / Keys comping (enters from q2+, simplified when Enc FFN or Style OFF)
    if (!skipBeat && ablation.codebooks >= 2 && (stepInBar === 0 || stepInBar === 4)) {
      const voices = !ablation.encFfn ? 1 : ablation.codebooks >= 4 ? activeChord.chord.length : 2;
      for (let v = 0; v < voices; v++) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = ablation.stylePrompt ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(activeChord.chord[v], t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.065, t + 0.018);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.44);
        osc.connect(g).connect(toneFilter);
        osc.start(t);
        osc.stop(t + 0.46);
      }
    }

    // 3. Kick + Snare + Hi-Hat (coarse drums q0+, crisp snare/hats q4-q12)
    if (!skipBeat && (stepInBar === 0 || stepInBar === 4)) {
      const kOsc = ctx.createOscillator();
      const kGain = ctx.createGain();
      kOsc.type = 'sine';
      kOsc.frequency.setValueAtTime(118, t);
      kOsc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
      kGain.gain.setValueAtTime(0.34, t);
      kGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      kOsc.connect(kGain).connect(toneFilter);
      kOsc.start(t);
      kOsc.stop(t + 0.15);
    }

    if (!skipBeat && (stepInBar === 2 || stepInBar === 6) && ablation.codebooks >= 2) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1650;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      src.connect(bp).connect(g).connect(toneFilter);
      src.start(t);
      src.stop(t + 0.12);
    }

    if (!skipBeat && ablation.codebooks >= 4) {
      const hat = ctx.createBufferSource();
      hat.buffer = noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = ablation.codebooks >= 8 ? 7800 : 5200;
      const g = ctx.createGain();
      const level = ablation.codebooks >= 12 ? 0.085 : 0.055;
      g.gain.setValueAtTime(level, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      hat.connect(hp).connect(g).connect(toneFilter);
      hat.start(t);
      hat.stop(t + 0.05);
    }
  }

  function tickSynth() {
    if (!playing || !ctx) return;
    const step = stepIndex % TOTAL_STEPS;
    const barIdx = Math.floor(step / 8);
    const now = ctx.currentTime;
    triggerGuitarNote(now, step, PROGRESSION[barIdx]);
    triggerBandStep(now, step, barIdx);
    stepIndex += 1;
  }

  async function start() {
    ensureContext();
    if (ctx.state === 'suspended') await ctx.resume();
    if (playing) return;
    playing = true;
    startClock = ctx.currentTime;
    stepIndex = 0;

    if (audioMode === 'stems' && manifest) {
      if (manifest.inputGuitar) {
        const gBuf = await loadStemBuffer(`./audio/${manifest.inputGuitar}`);
        if (playing) {
          const gSrc = ctx.createBufferSource();
          gSrc.buffer = gBuf;
          gSrc.loop = true;
          gSrc.connect(guitarGain);
          gSrc.start(ctx.currentTime, 0);
          activeGuitarSrc = gSrc;
        }
      }
      await syncStemPlayback();
    } else {
      tickSynth();
      synthTimer = setInterval(tickSynth, STEP_SEC * 1000);
    }
    notify();
  }

  function stop() {
    playing = false;
    switchSeq += 1;
    if (synthTimer) {
      clearInterval(synthTimer);
      synthTimer = null;
    }
    if (activeGuitarSrc) {
      try { activeGuitarSrc.stop(); } catch {}
      activeGuitarSrc = null;
    }
    if (activeBandSrc) {
      try { activeBandSrc.src.stop(); } catch {}
      activeBandSrc = null;
    }
    notify();
  }

  function setAblation(nextAblation) {
    ablation = { ...ablation, ...nextAblation };
    applyFilterParams();
    if (playing && audioMode === 'stems') {
      syncStemPlayback();
    }
  }

  function getPlayhead() {
    if (!playing || !ctx) {
      return { playing: false, progress: 0, bar: 1, beat: 1, chord: PROGRESSION[0].name };
    }
    const elapsed = (ctx.currentTime - startClock) % LOOP_DURATION;
    const progress = elapsed / LOOP_DURATION;
    const beatFloat = progress * LOOP_BEATS;
    const barIdx = Math.floor(beatFloat / 4) % PROGRESSION.length;
    const beat = (Math.floor(beatFloat) % 4) + 1;
    return {
      playing: true,
      progress,
      bar: barIdx + 1,
      beat,
      chord: PROGRESSION[barIdx].name,
    };
  }

  function getStatus() {
    return {
      playing,
      audioMode,
      stemKey: resolveStemKey(ablation),
      hasRealStem: Boolean(manifest && manifest.stems && manifest.stems[resolveStemKey(ablation)]),
    };
  }

  return {
    start,
    stop,
    toggle: () => (playing ? stop() : start()),
    setAblation,
    getPlayhead,
    getStatus,
  };
}
