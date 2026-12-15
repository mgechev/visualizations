/**
 * Canvas visualizers for pipeline stages 5..8 (Cross-Attention, Temporal Decoder,
 * Depthformer, SpectroStream Decoder, and Output Stereo Wave).
 */

const MONO_FONT = '600 10px "JetBrains Mono", ui-monospace, monospace';
const MONO_SM = '600 9px "JetBrains Mono", ui-monospace, monospace';

function clearCard(ctx, width, height) {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#060608';
  ctx.fillRect(0, 0, width, height);
}

function drawPillBox(ctx, x, y, w, h, stroke, fill = '#111114') {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x, y, w, h);
}

export function drawCrossAttnTransform(ctx, w, h, snap) {
  clearCard(ctx, w, h);
  ctx.font = MONO_FONT;
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('CROSS-ATTENTION: DECODER Q QUERIES ENCODER GUITAR K,V', 10, 15);

  // Left column: Encoder Guitar Memory K,V slots
  const slots = [
    ['t (now)', 'Chord Attack', 0.44],
    ['t-1', 'Strum Peak', 0.27],
    ['t-12', 'Prev Beat', 0.16],
    ['t-24', 'Bar Root', 0.09],
  ];
  slots.forEach(([timeLbl, desc, score], idx) => {
    const y = 26 + idx * 26;
    drawPillBox(ctx, 10, y, 146, 21, `rgba(56,189,248,${(0.35 + score).toFixed(2)})`);
    ctx.fillStyle = '#38bdf8';
    ctx.font = MONO_SM;
    ctx.fillText(`${timeLbl} ${desc}`, 16, y + 14);

    // Golden attention bridge to Decoder Query on right
    const qX = w - 142;
    const qY = 74;
    ctx.strokeStyle = `rgba(251, 191, 36, ${(0.25 + score * 1.4).toFixed(2)})`;
    ctx.lineWidth = 1.2 + score * 5.2;
    ctx.beginPath();
    ctx.moveTo(156, y + 10);
    ctx.bezierCurveTo(195, y + 10, qX - 40, qY, qX, qY);
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.fillText(`${Math.round(score * 100)}%`, 170, y + 13);
  });

  // Right box: Temporal Decoder Query
  drawPillBox(ctx, w - 142, 42, 132, 64, '#a78bfa', 'rgba(167,139,250,0.14)');
  ctx.fillStyle = '#c4b5fd';
  ctx.font = MONO_FONT;
  ctx.fillText('Decoder Q_dec', w - 134, 60);
  ctx.fillStyle = '#e4e4e7';
  ctx.font = MONO_SM;
  ctx.fillText(`Role: ${snap.preset.role}`, w - 134, 76);
  ctx.fillText('→ Context [3072]', w - 134, 92);

  ctx.fillStyle = '#a1a1aa';
  ctx.fillText('Thicker gold beam = stronger harmonic/beat lock to your guitar', 10, 136);
}

export function drawTemporalDecoderTransform(ctx, w, h, snap) {
  clearCard(ctx, w, h);
  const weights = snap.temporalDecoder.dadWeights;
  ctx.font = MONO_FONT;
  ctx.fillStyle = '#a78bfa';
  ctx.fillText('TEMPORAL DECODER: SELF-ATTN (DAD α=0.9) + GUITAR X-ATTN', 10, 15);

  const pad = 12;
  const plotW = w - 148;
  const bw = plotW / weights.length;
  const baseY = 104;
  const maxW = Math.max(...weights, 0.05);

  for (let i = 0; i < weights.length; i++) {
    const age = weights.length - 1 - i;
    const bh = (weights[age] / maxW) * 62;
    const x = pad + i * bw;
    ctx.fillStyle = 'rgba(167, 139, 250, 0.72)';
    ctx.fillRect(x + 1, baseY - bh, Math.max(3, bw - 2), bh);
  }

  // DAD alpha=0.9 decay curve
  ctx.strokeStyle = '#fb7185';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < weights.length; i++) {
    const age = weights.length - 1 - i;
    const y = baseY - Math.pow(0.9, age * 0.8) * 66;
    const x = pad + (i + 0.5) * bw;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Output plan vector box
  drawPillBox(ctx, w - 126, 30, 116, 76, '#34d399');
  ctx.fillStyle = '#34d399';
  ctx.font = MONO_SM;
  ctx.fillText('Next 40 ms Plan', w - 118, 48);
  ctx.fillStyle = '#e4e4e7';
  ctx.fillText('[1, 1, 3072]', w - 118, 64);
  ctx.fillStyle = '#a1a1aa';
  ctx.fillText('Sent to 6-layer', w - 118, 82);
  ctx.fillText('Depthformer →', w - 118, 94);

  ctx.fillStyle = '#fb7185';
  ctx.fillText('Red curve = DAD α=0.9 fading stale AI loop so band follows you', 12, 132);
}

export function drawDepthformerTransform(ctx, w, h, snap) {
  clearCard(ctx, w, h);
  const { activeTokens, topCandidates } = snap.depthformer;
  ctx.font = MONO_FONT;
  ctx.fillStyle = '#fb7185';
  ctx.fillText(`DEPTHFORMER INNER LOOP (q0 → q${snap.activeCb - 1}) + TOP-K=30`, 10, 15);

  // Top row: autoregressive token chain
  const stepW = (w - 20) / 12;
  for (let q = 0; q < 12; q++) {
    const x = 10 + q * stepW;
    const active = q < snap.activeCb;
    drawPillBox(
      ctx,
      x,
      26,
      stepW - 3,
      36,
      active ? '#fb7185' : 'rgba(255,255,255,0.1)',
      active ? 'rgba(251,113,133,0.15)' : '#0d0d10',
    );
    ctx.fillStyle = active ? '#fda4af' : '#52525b';
    ctx.font = MONO_SM;
    ctx.fillText(`q${q}`, x + 5, 40);
    ctx.fillStyle = active ? '#f4f4f5' : '#3f3f46';
    ctx.fillText(active ? `${activeTokens[q]}` : '—', x + 3, 55);
  }

  // Bottom: Top-K candidate probabilities for q0
  ctx.fillStyle = '#a1a1aa';
  ctx.fillText('Soft-capped Logits (30·tanh(l/30)) → Top-K=30 Softmax Sample:', 10, 79);
  topCandidates.forEach((cand, idx) => {
    const y = 86 + idx * 13;
    const barW = cand.prob * 260;
    ctx.fillStyle = idx === 0 ? '#34d399' : '#7a85ff';
    ctx.fillRect(78, y, barW, 9);
    ctx.fillStyle = idx === 0 ? '#6ee7b7' : '#a1a1aa';
    ctx.fillText(`#${cand.token}`, 10, y + 8);
    ctx.fillText(`${(cand.prob * 100).toFixed(0)}% (l=${cand.logit})`, 84 + barW, y + 8);
  });
}

export function drawSsDecoderTransform(ctx, w, h, snap) {
  clearCard(ctx, w, h);
  ctx.font = MONO_FONT;
  ctx.fillStyle = '#34d399';
  ctx.fillText(`RVQ SUM (${snap.activeCb} CODEBOOKS) → 7× TRANSPOSED CNN → iSTFT`, 10, 15);

  // Left: RVQ embeddings summed
  drawPillBox(ctx, 10, 26, 94, 78, '#fb7185');
  ctx.fillStyle = '#fda4af';
  ctx.font = MONO_SM;
  ctx.fillText('Lookup & Sum:', 16, 40);
  snap.ssDecoder.activeTokens.slice(0, 4).forEach((t, i) => {
    ctx.fillStyle = '#e4e4e7';
    ctx.fillText(`E${i}[#${t}] +`, 16, 54 + i * 12);
  });
  ctx.fillStyle = '#34d399';
  ctx.fillText('→ ẑ [256-d]', 16, 100);

  // Middle: Expanding transposed CNN pyramid
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const bh = 28 + t * 44;
    ctx.fillStyle = `rgba(52, 211, 153, ${(0.3 + t * 0.6).toFixed(2)})`;
    ctx.fillRect(118 + i * 12, 65 - bh / 2, 9, bh);
  }

  // Right: Output spectrogram + iSTFT waveform
  drawPillBox(ctx, 212, 26, w - 222, 78, '#34d399');
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  snap.outputWave.left.forEach((v, i) => {
    const x = 220 + (i / 63) * (w - 238);
    const y = 65 - v * 26;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  ctx.fillStyle = '#a1a1aa';
  ctx.fillText('FP32 Audio Synthesis (never quantized to 4/8-bit!)', 10, 130);
}

export function drawOutputWaveTransform(ctx, w, h, snap) {
  clearCard(ctx, w, h);
  ctx.font = MONO_FONT;
  ctx.fillStyle = '#34d399';
  ctx.fillText('OUTPUT 48 KHZ STEREO PCM + AUTOREGRESSIVE FEEDBACK', 10, 15);

  const midY = 58;
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.moveTo(10, midY);
  ctx.lineTo(w - 10, midY);
  ctx.stroke();

  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  snap.outputWave.left.forEach((v, i) => {
    const x = 10 + (i / 63) * (w - 20);
    const y = midY - v * 28;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // Feedback loop banner showing tokens sent back to Temporal Decoder
  drawPillBox(ctx, 10, 96, w - 20, 38, 'rgba(248,113,113,0.55)', 'rgba(248,113,113,0.1)');
  ctx.fillStyle = '#fca5a5';
  ctx.font = MONO_SM;
  ctx.fillText('↩ Feedback to Temporal Decoder (next 40 ms frame):', 18, 111);
  ctx.fillStyle = '#f4f4f5';
  ctx.fillText(`[${snap.outputWave.feedbackTokens.join(', ')}]`, 18, 126);
}
