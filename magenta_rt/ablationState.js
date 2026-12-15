/**
 * Central state & stem-key resolution for Magenta RealTime 3 architecture ablations.
 * Every neural toggle maps to a residual no-op bypass (y = x) that can be precalculated
 * offline from real MRT3 weights (audio/manifest.json) or auditioned live via preview synth.
 */

export const CODEBOOK_PRESETS = [1, 2, 4, 8, 12];

export const DEFAULT_ABLATION = {
  inputGuitarMix: true,
  stylePrompt: true,
  encSelfAttn: true,
  encFfn: true,
  crossAttn: true,
  decSelfAttn: true,
  codebooks: 8,
};

export const ABLATION_TOGGLES = [
  {
    key: 'inputGuitarMix',
    label: 'Input Guitar',
    short: 'Dry Mix',
    stageId: 'wave-in',
    roleKey: 'audio',
    offLabel: 'MUTED',
    tip: 'Mix the predefined dry guitar riff alongside the AI band output.',
  },
  {
    key: 'stylePrompt',
    label: 'Style Prompt',
    short: 'MusicCoCa',
    stageId: 'musiccoca',
    roleKey: 'style',
    offLabel: 'CFG = 0',
    tip: 'MusicCoCa text-style conditioning (turn off for unconditioned generation).',
  },
  {
    key: 'encSelfAttn',
    label: 'Enc Self-Attn',
    short: 'Encoder 10L',
    stageId: 'stream-enc',
    roleKey: 'encoder',
    offLabel: 'NO-OP',
    tip: 'Bypass Streaming Encoder Self-Attention (y = x) across all 10 layers.',
  },
  {
    key: 'encFfn',
    label: 'Enc FFN',
    short: 'Encoder 10L',
    stageId: 'stream-enc',
    roleKey: 'encoder',
    offLabel: 'NO-OP',
    tip: 'Bypass Streaming Encoder Feed-Forward Network (y = x) across all 10 layers.',
  },
  {
    key: 'crossAttn',
    label: 'Cross-Attn',
    short: 'Guitar Lock',
    stageId: 'temp-dec',
    roleKey: 'attn',
    offLabel: 'NO-OP',
    tip: 'Bypass Cross-Attention (y = x) so the AI band stops listening to your guitar.',
  },
  {
    key: 'decSelfAttn',
    label: 'Dec Self-Attn',
    short: 'Decoder 10L',
    stageId: 'temp-dec',
    roleKey: 'style',
    offLabel: 'NO-OP',
    tip: 'Bypass Temporal Decoder Self-Attention (y = x), removing internal beat memory.',
  },
];

/**
 * Deterministic stem identifier used to look up precalculated MRT3 audio files
 * in `./audio/manifest.json` (e.g. `s1_es1_ef1_xa0_ds1_cb8`).
 */
export function resolveStemKey(ablation) {
  const b = (v) => (v ? 1 : 0);
  return (
    `s${b(ablation.stylePrompt)}` +
    `_es${b(ablation.encSelfAttn)}` +
    `_ef${b(ablation.encFfn)}` +
    `_xa${b(ablation.crossAttn)}` +
    `_ds${b(ablation.decSelfAttn)}` +
    `_cb${ablation.codebooks}`
  );
}

export function isBaselineAblation(ablation) {
  return (
    ablation.inputGuitarMix &&
    ablation.stylePrompt &&
    ablation.encSelfAttn &&
    ablation.encFfn &&
    ablation.crossAttn &&
    ablation.decSelfAttn &&
    ablation.codebooks >= 8
  );
}

export function describeAblationImpact(ablation) {
  const notes = [];
  if (!ablation.crossAttn) {
    notes.push('Cross-Attn = y = x → band goes deaf to guitar chords');
  }
  if (!ablation.encSelfAttn && !ablation.encFfn) {
    notes.push('Entire Streaming Encoder bypassed → raw fused vector passed straight through');
  } else {
    if (!ablation.encSelfAttn) notes.push('Enc Self-Attn = y = x → loses 2 s chord & tempo context');
    if (!ablation.encFfn) notes.push('Enc FFN = y = x → simpler, flatter harmonic features');
  }
  if (!ablation.decSelfAttn) {
    notes.push('Dec Self-Attn = y = x → band loses its own rhythmic pocket');
  }
  if (!ablation.stylePrompt) {
    notes.push('Style Prompt OFF → unconditioned genre feel');
  }
  if (!ablation.inputGuitarMix) {
    notes.push('Dry guitar muted (AI band solo)');
  }
  if (ablation.codebooks <= 4) {
    notes.push(`Only ${ablation.codebooks} RVQ codebook${ablation.codebooks === 1 ? '' : 's'} → coarse pitch & rhythm skeleton`);
  }
  if (notes.length === 0) {
    return `Full MRT3 pipeline active (${ablation.codebooks} RVQ codebooks · 120 BPM Classic Rock in E minor)`;
  }
  return notes.join(' · ');
}
