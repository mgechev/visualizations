import {
  drawStftExplained,
  drawLatentQuantize,
  drawLayerRoles,
} from './conceptDrawersPlain.js';
import {
  drawSelfAttention,
  drawCrossAttention,
  drawKvCache,
  drawRope,
  drawRmsNorm,
  drawDad,
} from './conceptDrawersCore.js';
import {
  drawDepthformer,
  drawRvqSpectroStream,
  drawMusicCoCa,
  drawCfg,
  drawQuantization,
  drawSampling,
} from './conceptDrawersAudio.js';

/**
 * Interactive visual specifications for all 12 concepts.
 * Each entry defines either clickable mode pills or an interactive slider,
 * plus its pure canvas drawing function.
 */
export const CONCEPT_VISUAL_SPECS = {
  'stft-explained': {
    kind: 'modes',
    defaultMode: 'stft',
    label: 'Step Through Sound → Frequencies',
    options: [
      ['pcm', '1. Air Pressure (PCM)'],
      ['hann', '2. 960-pt Hann Bell'],
      ['stft', '3. Causal STFT (480 Bins)'],
    ],
    draw: drawStftExplained,
  },
  'latent-quantize': {
    kind: 'modes',
    defaultMode: 'latent',
    label: 'Explore Concept',
    options: [
      ['latent', 'Latent Vector (256-d)'],
      ['audio-q', 'Audio Token Quantize'],
      ['both', 'Audio vs Weight Quantize'],
    ],
    draw: drawLatentQuantize,
  },
  'layer-roles': {
    kind: 'modes',
    defaultMode: 'temporal',
    label: 'Inspect Layer Stack Purpose',
    options: [
      ['encoder', 'Encoder 10L (Listener)'],
      ['temporal', 'Temporal Dec 10L (Composer)'],
      ['depth', 'Depthformer 6L (Detail Painter)'],
    ],
    draw: drawLayerRoles,
  },
  'self-attention': {
    kind: 'modes',
    defaultMode: 'beat',
    label: 'Inspect Head Specialty',
    options: [
      ['beat', 'Beat Tracker (H0)'],
      ['chord', 'Chord Root (H1)'],
      ['recent', 'Transient Focus (H6)'],
    ],
    draw: drawSelfAttention,
  },
  'cross-attention': {
    kind: 'modes',
    defaultMode: 'bass',
    label: 'Switch AI Band Query',
    options: [
      ['bass', 'Bass Root Lock'],
      ['drums', 'Drum Transient Lock'],
      ['keys', 'Keys Style Voicing'],
    ],
    draw: drawCrossAttention,
  },
  'kv-cache': {
    kind: 'slider',
    label: 'Live Frame # (40 ms ticks)',
    min: 50,
    max: 149,
    step: 1,
    defaultValue: 64,
    draw: drawKvCache,
  },
  rope: {
    kind: 'slider',
    label: 'Relative Distance Δt (frames)',
    min: 0,
    max: 40,
    step: 1,
    defaultValue: 12,
    draw: drawRope,
  },
  rmsnorm: {
    kind: 'slider',
    label: 'Activation Spike Magnitude',
    min: 1.0,
    max: 5.0,
    step: 0.2,
    defaultValue: 3.4,
    draw: drawRmsNorm,
  },
  dad: {
    kind: 'slider',
    label: 'DAD Decay Factor (α)',
    min: 0.7,
    max: 1.0,
    step: 0.02,
    defaultValue: 0.9,
    draw: drawDad,
  },
  depthformer: {
    kind: 'modes',
    defaultMode: 'cb8',
    label: 'Active Codebook Budget',
    options: [
      ['cb8', '8-bit Compact (8 cb · 38.5 ms ✓)'],
      ['cb12', '8-bit Studio (12 cb · 42.8 ms ⚠)'],
    ],
    draw: drawDepthformer,
  },
  rvq: {
    kind: 'slider',
    label: 'Stacked RVQ Codebooks (k)',
    min: 1,
    max: 12,
    step: 1,
    defaultValue: 8,
    draw: drawRvqSpectroStream,
  },
  musiccoca: {
    kind: 'modes',
    defaultMode: 'blues',
    label: 'Test Text Style Prompt',
    options: [
      ['blues', '"slow blues"'],
      ['funk', '"70s funk"'],
      ['jazz', '"warm jazz"'],
      ['lofi', '"lo-fi chill"'],
    ],
    draw: drawMusicCoCa,
  },
  cfg: {
    kind: 'slider',
    label: 'CFG Guidance Scale (w)',
    min: 0.0,
    max: 7.0,
    step: 0.5,
    defaultValue: 4.0,
    draw: drawCfg,
  },
  quantization: {
    kind: 'modes',
    defaultMode: '8',
    label: 'Weight Bit-Width (group=64)',
    options: [
      ['4', '4-bit (16 lvls)'],
      ['5', '5-bit (32 lvls)'],
      ['6', '6-bit (64 lvls)'],
      ['8', '8-bit (256 lvls)'],
    ],
    draw: drawQuantization,
  },
  sampling: {
    kind: 'slider',
    label: 'Sampling Temperature (T)',
    min: 0.4,
    max: 1.6,
    step: 0.1,
    defaultValue: 1.0,
    draw: drawSampling,
  },
};
