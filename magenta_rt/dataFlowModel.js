/**
 * Pure, deterministic simulation of a single 40 ms live audio frame flowing
 * through all 9 stages of Magenta RealTime 3 (MRT3).
 * Provides concrete typed data structures (samples, STFT bins, RVQ tokens,
 * MusicCoCa embeddings, attention weights, logits) that stay coherent across stages.
 */

export const INPUT_PRESETS = {
  classic_rock_em: {
    id: 'classic_rock_em',
    label: 'Em Classic Rock Riff',
    prompt: 'classic rock in E minor',
    role: 'bass+drums',
    fundamentalHz: 164.81,
    chordNotes: [164.81, 196.0, 246.94, 329.63],
    energy: 0.91,
    tempoBpm: 120,
    styleSimilarity: [
      { label: 'Classic Rock', sim: 0.96, x: 0.26, y: 0.30 },
      { label: 'Blues Rock', sim: 0.74, x: 0.36, y: 0.44 },
      { label: 'Funk Pocket', sim: 0.42, x: 0.72, y: 0.44 },
      { label: 'Warm Jazz', sim: 0.24, x: 0.42, y: 0.36 },
      { label: 'EDM / Synth', sim: 0.11, x: 0.84, y: 0.78 },
    ],
    guitarTokens: [518, 294, 811, 402, 739, 165, 904, 327],
    styleTokens: [971, 625, 214, 310, 780, 173, -1, -1, -1, -1, -1, -1],
    outputTokens: [446, 812, 190, 673, 528, 901, 214, 639, 381, 745, 118, 864],
    attnFocusFrames: [0, 1, 12, 24, 36],
  },
  blues_am7: {
    id: 'blues_am7',
    label: 'Am7 Blues Strum',
    prompt: 'slow blues in A minor',
    role: 'bass+drums',
    fundamentalHz: 220,
    chordNotes: [220, 261.63, 329.63, 392.0],
    energy: 0.82,
    tempoBpm: 76,
    styleSimilarity: [
      { label: 'Slow Blues', sim: 0.94, x: 0.24, y: 0.28 },
      { label: 'Warm Jazz', sim: 0.68, x: 0.42, y: 0.36 },
      { label: 'Soul Ballad', sim: 0.61, x: 0.3, y: 0.56 },
      { label: 'Funk Pocket', sim: 0.31, x: 0.72, y: 0.44 },
      { label: 'EDM / Synth', sim: 0.08, x: 0.84, y: 0.78 },
    ],
    guitarTokens: [412, 889, 194, 705, 531, 962, 248, 619],
    styleTokens: [104, 518, 822, 291, 645, 73, -1, -1, -1, -1, -1, -1],
    outputTokens: [388, 742, 215, 618, 490, 811, 134, 577, 309, 684, 152, 912],
    attnFocusFrames: [0, 1, 12, 24, 36],
  },
  funk_e9: {
    id: 'funk_e9',
    label: 'E9 Funk 16th Groove',
    prompt: '70s funk pocket groove',
    role: 'bass+drums',
    fundamentalHz: 164.81,
    chordNotes: [164.81, 207.65, 293.66, 369.99],
    energy: 0.94,
    tempoBpm: 112,
    styleSimilarity: [
      { label: 'Funk Pocket', sim: 0.96, x: 0.72, y: 0.44 },
      { label: 'Soul Ballad', sim: 0.58, x: 0.3, y: 0.56 },
      { label: 'Slow Blues', sim: 0.38, x: 0.24, y: 0.28 },
      { label: 'Warm Jazz', sim: 0.44, x: 0.42, y: 0.36 },
      { label: 'EDM / Synth', sim: 0.27, x: 0.84, y: 0.78 },
    ],
    guitarTokens: [628, 311, 904, 147, 782, 415, 590, 203],
    styleTokens: [712, 244, 609, 981, 135, 488, -1, -1, -1, -1, -1, -1],
    outputTokens: [604, 298, 845, 192, 731, 462, 519, 267, 890, 143, 621, 378],
    attnFocusFrames: [0, 6, 12, 18, 24],
  },
  jazz_dm7: {
    id: 'jazz_dm7',
    label: 'Dm7–G7 Jazz Comp',
    prompt: 'warm upright jazz trio',
    role: 'full-band',
    fundamentalHz: 146.83,
    chordNotes: [146.83, 220, 261.63, 329.63],
    energy: 0.68,
    tempoBpm: 128,
    styleSimilarity: [
      { label: 'Warm Jazz', sim: 0.95, x: 0.42, y: 0.36 },
      { label: 'Slow Blues', sim: 0.71, x: 0.24, y: 0.28 },
      { label: 'Soul Ballad', sim: 0.52, x: 0.3, y: 0.56 },
      { label: 'Funk Pocket', sim: 0.39, x: 0.72, y: 0.44 },
      { label: 'EDM / Synth', sim: 0.05, x: 0.84, y: 0.78 },
    ],
    guitarTokens: [275, 640, 512, 839, 164, 720, 398, 915],
    styleTokens: [338, 871, 152, 490, 764, 219, -1, -1, -1, -1, -1, -1],
    outputTokens: [291, 612, 488, 795, 204, 681, 344, 862, 118, 537, 749, 402],
    attnFocusFrames: [0, 2, 10, 20, 30],
  },
  rest_space: {
    id: 'rest_space',
    label: 'Quiet Tail / Rest',
    prompt: 'ambient lo-fi chill',
    role: 'keys',
    fundamentalHz: 196.0,
    chordNotes: [196.0, 246.94, 293.66, 369.99],
    energy: 0.24,
    tempoBpm: 84,
    styleSimilarity: [
      { label: 'Soul Ballad', sim: 0.89, x: 0.3, y: 0.56 },
      { label: 'Warm Jazz', sim: 0.64, x: 0.42, y: 0.36 },
      { label: 'Slow Blues', sim: 0.48, x: 0.24, y: 0.28 },
      { label: 'EDM / Synth', sim: 0.36, x: 0.84, y: 0.78 },
      { label: 'Funk Pocket', sim: 0.19, x: 0.72, y: 0.44 },
    ],
    guitarTokens: [18, 92, 44, 130, 67, 211, 88, 154],
    styleTokens: [501, 188, 924, 376, 612, 84, -1, -1, -1, -1, -1, -1],
    outputTokens: [142, 418, 675, 290, 533, 109, 784, 361, 622, 198, 455, 819],
    attnFocusFrames: [0, 1, 15, 30, 45],
  },
};

export const PRESET_ORDER = ['classic_rock_em', 'blues_am7', 'funk_e9', 'jazz_dm7', 'rest_space'];

export const PIPELINE_STAGE_ORDER = [
  'input-wave',
  'ss-encoder',
  'musiccoca',
  'encoder',
  'cross-attn',
  'temporal-decoder',
  'depthformer',
  'ss-decoder',
  'output-wave',
];

function createSeededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashText(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function synthesizeWaveform(preset, count, isAccompaniment = false) {
  const left = [];
  const right = [];
  const freqScale = isAccompaniment ? 0.5 : 1.0;
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const env = isAccompaniment
      ? 0.55 + 0.45 * Math.sin(t * Math.PI)
      : Math.exp(-t * 1.45) * (0.75 + 0.25 * Math.sin(t * Math.PI * 3));
    let sampleL = 0;
    let sampleR = 0;
    for (let n = 0; n < preset.chordNotes.length; n++) {
      const ratio = (preset.chordNotes[n] / 110) * freqScale;
      const amp = (preset.energy / (n + 1.4)) * env;
      sampleL += amp * Math.sin(t * Math.PI * 2 * ratio + n * 0.4);
      sampleR += amp * Math.sin(t * Math.PI * 2 * ratio + n * 0.4 + 0.28);
    }
    if (isAccompaniment) {
      sampleL += 0.28 * Math.sin(t * Math.PI * 4) * Math.exp(-t * 2.8);
      sampleR += 0.26 * Math.sin(t * Math.PI * 4 + 0.15) * Math.exp(-t * 2.8);
    }
    left.push(Number(Math.max(-0.98, Math.min(0.98, sampleL)).toFixed(4)));
    right.push(Number(Math.max(-0.98, Math.min(0.98, sampleR)).toFixed(4)));
  }
  return { left, right };
}

function buildSampleVector(seedKey, length, scale = 0.85) {
  const rng = createSeededRng(hashText(seedKey));
  return Array.from({ length }, () => Number(((rng() * 2 - 1) * scale).toFixed(3)));
}

function buildSpectrogram(preset, cols = 16, bins = 12) {
  const rng = createSeededRng(hashText(`spec:${preset.id}`));
  const grid = [];
  for (let b = 0; b < bins; b++) {
    const row = [];
    const harmonicBoost = b === 1 || b === 3 || b === 5 || b === 7 ? 0.45 : 0.1;
    for (let c = 0; c < cols; c++) {
      const decay = Math.exp(-c * 0.08) * Math.exp(-b * 0.12);
      const val = Math.min(1, (preset.energy * (0.35 + harmonicBoost) * decay) + rng() * 0.14);
      row.push(Number(val.toFixed(2)));
    }
    grid.push(row);
  }
  return grid;
}

function buildAttentionWeights(preset, mode) {
  const weights = [];
  let sum = 0;
  for (let age = 0; age < 20; age++) {
    const isPeak = preset.attnFocusFrames.some((p) => Math.abs(p - age) <= 1);
    let score = 0.06 + (isPeak ? 0.85 : 0.12) * Math.exp(-age * 0.06);
    if (mode === 'dad') score *= Math.pow(0.9, age * 0.8);
    if (mode === 'cross' && age <= 2) score += 0.95;
    weights.push(score);
    sum += score;
  }
  return weights.map((w) => Number((w / sum).toFixed(3)));
}

/**
 * Builds the complete end-to-end live data snapshot for one 40 ms frame.
 * Every stage reads directly from this coherent snapshot so numbers match across views.
 */
export function buildFrameSnapshot(presetId = 'blues_am7', variant = null) {
  const preset = INPUT_PRESETS[presetId] || INPUT_PRESETS.blues_am7;
  const activeCb = variant ? variant.activeCodebooks : 8;
  const inWave = synthesizeWaveform(preset, 64, false);
  const outWave = synthesizeWaveform(preset, 64, true);
  const peakAmp = Math.max(...inWave.left.map(Math.abs));
  const peakDb = (20 * Math.log10(Math.max(0.001, peakAmp))).toFixed(1);

  return {
    preset,
    activeCb,
    inputWave: {
      shape: '[1, 1920, 2]',
      dtype: 'float32',
      sampleRateHz: 48000,
      durationMs: 40,
      peakDb,
      left: inWave.left,
      right: inWave.right,
      firstSamples: inWave.left.slice(0, 6).map((l, idx) => ({
        idx,
        l,
        r: inWave.right[idx],
      })),
    },
    ssEncoder: {
      stftShape: '[1, 4, 480, 2] complex',
      spectrogram: buildSpectrogram(preset),
      cnnPyramid: ['480×4', '240×4', '120×2', '60×2', '30×1', '15×1', '256-d'],
      latent256: buildSampleVector(`${preset.id}:lat`, 8, 1.15),
      rvqTokens: preset.guitarTokens,
    },
    musiccoca: {
      prompt: preset.prompt,
      role: preset.role,
      cfgScales: [4.5, 3.0, 1.0],
      styleVec768: buildSampleVector(`${preset.id}:coca`, 6, 0.9),
      styleTokens: preset.styleTokens,
      guitarTokens: preset.guitarTokens,
      fusedVec3072: buildSampleVector(`${preset.id}:fused`, 8, 0.72),
    },
    encoder: {
      qSample: buildSampleVector(`${preset.id}:encQ`, 6, 0.9),
      kSample: buildSampleVector(`${preset.id}:encK`, 6, 0.9),
      vSample: buildSampleVector(`${preset.id}:encV`, 6, 0.9),
      selfAttn: buildAttentionWeights(preset, 'self'),
      outVec3072: buildSampleVector(`${preset.id}:encOut`, 8, 0.84),
    },
    crossAttn: {
      qDecoder: buildSampleVector(`${preset.id}:decQ`, 6, 0.9),
      kEncoder: buildSampleVector(`${preset.id}:encK`, 6, 0.9),
      weights: buildAttentionWeights(preset, 'cross'),
      contextVec3072: buildSampleVector(`${preset.id}:xCtx`, 8, 0.88),
    },
    temporalDecoder: {
      prevTokens: preset.outputTokens.slice(0, activeCb),
      dadWeights: buildAttentionWeights(preset, 'dad'),
      planVec3072: buildSampleVector(`${preset.id}:plan`, 8, 0.95),
    },
    depthformer: {
      adapted1024: buildSampleVector(`${preset.id}:adapt`, 6, 0.85),
      activeTokens: preset.outputTokens.slice(0, activeCb),
      skippedTokens: preset.outputTokens.slice(activeCb),
      topCandidates: [
        { token: preset.outputTokens[0], logit: 14.8, prob: 0.42 },
        { token: (preset.outputTokens[0] + 137) % 1024, logit: 13.9, prob: 0.19 },
        { token: (preset.outputTokens[0] + 419) % 1024, logit: 13.4, prob: 0.12 },
        { token: (preset.outputTokens[0] + 703) % 1024, logit: 12.8, prob: 0.07 },
      ],
    },
    ssDecoder: {
      activeTokens: preset.outputTokens.slice(0, activeCb),
      summedLatent256: buildSampleVector(`${preset.id}:decLat`, 8, 1.05),
      outSpectrogram: buildSpectrogram(preset, 16, 12),
    },
    outputWave: {
      shape: '[1, 2, 1920]',
      dtype: 'int16 PCM',
      left: outWave.left,
      right: outWave.right,
      firstInt16: outWave.left.slice(0, 6).map((l, idx) => ({
        idx,
        l: Math.round(l * 32767),
        r: Math.round(outWave.right[idx] * 32767),
      })),
      feedbackTokens: preset.outputTokens.slice(0, activeCb),
    },
  };
}
