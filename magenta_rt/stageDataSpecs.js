/**
 * Formats concrete, stage-by-stage Input -> Transform -> Output data structures
 * from a live FrameSnapshot so users can inspect exact values at every stage.
 */

function fmtVec(arr, limit = 5) {
  const slice = arr.slice(0, limit).map((v) => (v >= 0 ? `+${v.toFixed(2)}` : v.toFixed(2)));
  return `[${slice.join(', ')}, …]`;
}

const STAGE_FORMATTERS = {
  overview: (snap) => ({
    inputLabel: 'Live Guitar PCM + Text Prompt',
    inputType: '[1, 1920, 2] f32 + string',
    inputValues: `L[0..2]=[${snap.inputWave.left.slice(0, 3).join(', ')}], prompt="${snap.preset.prompt}"`,
    transformOp: 'SpectroStream Enc → MusicCoCa → 10L Enc → X-Attn → 10L Dec → 6L Depth → SS Dec',
    outputLabel: '48 kHz AI Band Stereo PCM',
    outputType: '[1, 2, 1920] int16',
    outputValues: `RVQ=[${snap.depthformer.activeTokens.join(', ')}] → stereo speakers`,
    rawStruct: {
      preset: snap.preset.label,
      prompt: snap.preset.prompt,
      in_pcm_shape: [1, 1920, 2],
      guitar_rvq_8: snap.ssEncoder.rvqTokens,
      out_rvq_active: snap.depthformer.activeTokens,
      out_pcm_shape: [1, 2, 1920],
    },
  }),
  'input-wave': (snap) => ({
    inputLabel: 'ADC Audio Callback (40 ms)',
    inputType: '48 kHz Stereo Float32Array',
    inputValues: `1,920 frames × 2 ch (Peak ${snap.inputWave.peakDb} dB, f0 ≈ ${snap.preset.fundamentalHz} Hz)`,
    transformOp: 'Your mic records 1,920 pairs of air-pressure snapshots — raw wave squiggles with no chord or beat structure yet.',
    outputLabel: 'PCM Tensor sent to SpectroStream',
    outputType: 'float32[1, 1920, 2]',
    outputValues: snap.inputWave.firstSamples.slice(0, 3).map((s) => `t${s.idx}:(${s.l.toFixed(2)}, ${s.r.toFixed(2)})`).join('  '),
    rawStruct: {
      tensor: 'audio_pcm_in',
      shape: [1, 1920, 2],
      dtype: 'float32',
      sample_rate_hz: 48000,
      duration_ms: 40,
      samples_preview: snap.inputWave.firstSamples,
    },
  }),
  'ss-encoder': (snap) => ({
    inputLabel: 'Raw Stereo Waveform',
    inputType: 'float32[1, 1920, 2]',
    inputValues: `L=[${snap.inputWave.left.slice(0, 4).join(', ')}, …]`,
    transformOp: '1) Turns wave squiggles into a frequency equalizer (STFT)  2) Compresses into a 256-number musical fingerprint (latent)  3) Snaps it to 8 sound-dictionary IDs (RVQ).',
    outputLabel: '8 Discrete Guitar RVQ Tokens',
    outputType: 'int32[1, 8] (0..1023)',
    outputValues: `[${snap.ssEncoder.rvqTokens.join(', ')}]  (480× compression!)`,
    rawStruct: {
      stft_bins: snap.ssEncoder.stftShape,
      cnn_pyramid: snap.ssEncoder.cnnPyramid,
      latent_256d_head: snap.ssEncoder.latent256,
      rvq_guitar_tokens: snap.ssEncoder.rvqTokens,
      precision: 'FP32 (never quantized)',
    },
  }),
  musiccoca: (snap) => ({
    inputLabel: 'Prompt + Guitar + Role + CFG',
    inputType: 'int32[1, 1, 24] tokens',
    inputValues: `"${snap.musiccoca.prompt}" + 8 guitar IDs + role="${snap.musiccoca.role}"`,
    transformOp: 'Translates your text prompt into musical style codes, then merges style + 8 guitar codes + instrument role + 3 obedience knobs (CFG) into one 3,072-number briefing.',
    outputLabel: 'Fused Encoder Input Vector',
    outputType: 'bfloat16[1, 1, 3072]',
    outputValues: fmtVec(snap.musiccoca.fusedVec3072),
    rawStruct: {
      text_prompt: snap.musiccoca.prompt,
      nearest_audio_genres: snap.preset.styleSimilarity.slice(0, 3).map((g) => `${g.label} (${g.sim})`),
      style_rvq_12: snap.musiccoca.styleTokens,
      guitar_rvq_8: snap.musiccoca.guitarTokens,
      role_token: snap.musiccoca.role,
      cfg_scales_3: snap.musiccoca.cfgScales,
      fused_3072d_head: snap.musiccoca.fusedVec3072,
    },
  }),
  encoder: (snap) => ({
    inputLabel: 'Fused Conditioning Vector',
    inputType: 'bfloat16[1, 1, 3072]',
    inputValues: fmtVec(snap.musiccoca.fusedVec3072),
    transformOp: 'The "Active Listener": saves your frame in a 2-second notepad (KV cache) and runs 10 layers so early layers hear notes and deep layers grasp 4-bar chord progressions.',
    outputLabel: 'Contextualized Frame + KV Ring',
    outputType: 'bf16[1,1,3072] + 10× KV[50]',
    outputValues: fmtVec(snap.encoder.outVec3072),
    rawStruct: {
      layers: 10,
      heads: '24 × 128-d (RoPE + Sink)',
      kv_ring_slots: 50,
      query_head_preview: snap.encoder.qSample,
      key_head_preview: snap.encoder.kSample,
      output_3072d_head: snap.encoder.outVec3072,
    },
  }),
  'cross-attn': (snap) => ({
    inputLabel: 'Decoder Q × Encoder KV[50]',
    inputType: 'Q[24,1,128] × KV[24,50,128]',
    inputValues: `Q_dec=${fmtVec(snap.crossAttn.qDecoder, 3)} queries last 2.0 s of guitar`,
    transformOp: 'How the AI band listens to YOU: every Composer layer asks the Listener’s 2-second guitar memory "what chord and beat is happening right now?"',
    outputLabel: 'Live Guitar Context Vector',
    outputType: 'bfloat16[1, 1, 3072]',
    outputValues: fmtVec(snap.crossAttn.contextVec3072),
    rawStruct: {
      decoder_query_head: snap.crossAttn.qDecoder,
      encoder_key_head: snap.crossAttn.kEncoder,
      top_frame_weights: { now: 0.44, 't-1': 0.27, 't-12': 0.16, 't-24': 0.09 },
      guitar_context_3072d_head: snap.crossAttn.contextVec3072,
    },
  }),
  'temporal-decoder': (snap) => ({
    inputLabel: 'Prev Frame AI Tokens + Guitar Context',
    inputType: 'bf16[1, 1, 3072]',
    inputValues: `Prev AI=[${snap.temporalDecoder.prevTokens.slice(0, 4).join(', ')}…] + X-Attn`,
    transformOp: 'The "Band Composer": combines what the AI just played (gently fading old loops via DAD) + your live guitar to decide one 3,072-number musical plan for the next 40 ms.',
    outputLabel: 'Next-Frame Musical Plan',
    outputType: 'bfloat16[1, 1, 3072]',
    outputValues: fmtVec(snap.temporalDecoder.planVec3072),
    rawStruct: {
      prev_ai_tokens: snap.temporalDecoder.prevTokens,
      dad_alpha: 0.9,
      layers: 10,
      ffn_hidden_dim: 8192,
      next_frame_plan_3072d_head: snap.temporalDecoder.planVec3072,
    },
  }),
  depthformer: (snap) => ({
    inputLabel: 'Temporal Decoder Plan Vector',
    inputType: 'bf16[1, 1, 3072] → [1, 1, 1024]',
    inputValues: `Adapter projects 3,072-d → 1,024-d ${fmtVec(snap.depthformer.adapted1024, 3)}`,
    transformOp: `The "Detail Painter": takes the Composer’s single plan and loops a fast 6-layer helper ${snap.activeCb}× to pick coarse-to-fine sound dictionary IDs (bass/kick → tone → air).`,
    outputLabel: `${snap.activeCb} Sampled RVQ Audio Tokens`,
    outputType: `int32[1, ${snap.activeCb}]`,
    outputValues: `[${snap.depthformer.activeTokens.join(', ')}]`,
    rawStruct: {
      active_codebooks: snap.activeCb,
      depth_layers: 6,
      logits_vocab: 12294,
      q0_top_candidates: snap.depthformer.topCandidates,
      sampled_tokens: snap.depthformer.activeTokens,
      skipped_tokens: snap.depthformer.skippedTokens,
    },
  }),
  'ss-decoder': (snap) => ({
    inputLabel: `${snap.activeCb} Discrete RVQ Tokens`,
    inputType: `int32[1, ${snap.activeCb}]`,
    inputValues: `[${snap.ssDecoder.activeTokens.join(', ')}]`,
    transformOp: 'Reverses SpectroStream Encoder: looks up each dictionary ID, adds rough + fine sound pieces together, expands to frequencies, and converts back to a smooth audio wave.',
    outputLabel: 'Reconstructed Stereo Float PCM',
    outputType: 'float32[1, 2, 1920]',
    outputValues: `L=[${snap.outputWave.left.slice(0, 4).join(', ')}, …]`,
    rawStruct: {
      rvq_tokens_in: snap.ssDecoder.activeTokens,
      summed_256d_latent_head: snap.ssDecoder.summedLatent256,
      transposed_resnet_blocks: 7,
      istft_window: '960-pt Hann',
      precision: 'FP32',
    },
  }),
  'output-wave': (snap) => ({
    inputLabel: 'Synthesized 48 kHz Float Audio',
    inputType: 'float32[1, 2, 1920]',
    inputValues: `L=[${snap.outputWave.left.slice(0, 4).join(', ')}, …]`,
    transformOp: 'Plays the 40 ms stereo accompaniment out your speakers AND sends its chosen sound IDs right back to the Composer so the band remembers what it just played!',
    outputLabel: 'Speaker Output + Autoregressive Loop',
    outputType: 'int16[1, 2, 1920] + tokens',
    outputValues: snap.outputWave.firstInt16.slice(0, 3).map((s) => `t${s.idx}:(${s.l},${s.r})`).join(' '),
    rawStruct: {
      tensor: 'audio_pcm_out',
      shape: [1, 2, 1920],
      dtype: 'int16',
      int16_samples_preview: snap.outputWave.firstInt16,
      looped_back_tokens: snap.outputWave.feedbackTokens,
    },
  }),
};

/**
 * Returns structured Input -> Operation -> Output data info for any pipeline stage.
 */
export function getStageDataSpec(stageId, snap) {
  const formatter = STAGE_FORMATTERS[stageId] || STAGE_FORMATTERS.overview;
  return formatter(snap);
}
