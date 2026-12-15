/**
 * Canvas visualizers for pipeline stages 0..4 (Overview, Input Wave,
 * SpectroStream Encoder, MusicCoCa Conditioning, and Streaming Encoder).
 * Each renderer draws how concrete input data transforms into output data.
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

function drawArrow(ctx, x1, y, x2, color = '#7a85ff') {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2 - 4, y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y);
  ctx.lineTo(x2 - 6, y - 3.5);
  ctx.lineTo(x2 - 6, y + 3.5);
  ctx.closePath();
  ctx.fill();
}

export function drawOverviewTransform(ctx, w, h, snap) {
  clearCard(ctx, w, h);
  const nodes = [
    ['Wave', '1920×2', '#38bdf8'],
    ['SS Enc', '8 int', '#38bdf8'],
    ['CoCa', '3072-d', '#c084fc'],
    ['Enc 10L', 'KV[50]', '#7a85ff'],
    ['X-Attn', '24h', '#fbbf24'],
    ['Dec 10L', 'plan', '#939cff'],
    ['Depth', `${snap.activeCb} int`, '#f87171'],
    ['Out', '48 kHz', '#34d399'],
  ];
  const pad = 10;
  const gap = 8;
  const boxW = (w - pad * 2 - gap * (nodes.length - 1)) / nodes.length;
  ctx.font = MONO_SM;
  ctx.fillStyle = '#8c8c9c';
  ctx.fillText(`LIVE FLOW (${snap.preset.label}) · Click any stage in 3D or use Prev/Next`, 10, 15);

  nodes.forEach(([title, sub, col], idx) => {
    const x = pad + idx * (boxW + gap);
    drawPillBox(ctx, x, 30, boxW, 66, col, '#111114');
    ctx.fillStyle = col;
    ctx.font = '700 9.5px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(title, x + 4, 52);
    ctx.fillStyle = '#e4e4e7';
    ctx.font = MONO_SM;
    ctx.fillText(sub, x + 4, 72);
    if (idx < nodes.length - 1) drawArrow(ctx, x + boxW + 1, 63, x + boxW + gap - 1, '#52525b');
  });

  ctx.fillStyle = '#a1a1aa';
  ctx.font = MONO_SM;
  ctx.fillText('3,840 f32 → 8 tokens → 3,072-d → 8–12 tokens → 3,840 PCM', 10, 118);
  ctx.fillStyle = '#34d399';
  ctx.fillText(`Prompt: "${snap.preset.prompt}" · Role: ${snap.preset.role}`, 10, 134);
}

export function drawInputWaveTransform(ctx, w, h, snap) {
  clearCard(ctx, w, h);
  const { left, right, firstSamples, peakDb } = snap.inputWave;
  ctx.font = MONO_FONT;
  ctx.fillStyle = '#38bdf8';
  ctx.fillText(`RAW PCM WAVE · [1, 1920, 2] float32 · Peak ${peakDb} dB`, 10, 15);

  const midY = 58;
  const waveW = w - 20;
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.moveTo(10, midY);
  ctx.lineTo(w - 10, midY);
  ctx.stroke();

  const drawTrace = (arr, color, width) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    arr.forEach((v, i) => {
      const x = 10 + (i / (arr.length - 1)) * waveW;
      const y = midY - v * 30;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  };
  drawTrace(right, 'rgba(122, 133, 255, 0.65)', 1.2);
  drawTrace(left, '#38bdf8', 1.8);

  // Sample stem markers for first 6 indices
  const stemY = 104;
  ctx.fillStyle = '#8c8c9c';
  ctx.font = MONO_SM;
  ctx.fillText('Zoomed Stereo Samples (t=0..5 of 1,920):', 10, 99);
  const colW = (w - 20) / firstSamples.length;
  firstSamples.forEach((s, i) => {
    const x = 10 + i * colW;
    drawPillBox(ctx, x, stemY + 4, colW - 4, 34, 'rgba(56,189,248,0.4)');
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText(`L:${s.l >= 0 ? '+' : ''}${s.l.toFixed(2)}`, x + 4, stemY + 18);
    ctx.fillStyle = '#a5b4fc';
    ctx.fillText(`R:${s.r >= 0 ? '+' : ''}${s.r.toFixed(2)}`, x + 4, stemY + 31);
  });
}

export function drawSsEncoderTransform(ctx, w, h, snap) {
  clearCard(ctx, w, h);
  const { spectrogram, rvqTokens } = snap.ssEncoder;
  ctx.font = MONO_FONT;
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('WAVE → STFT SPECTROGRAM → 7× 2D CNN → 8 RVQ TOKENS', 10, 15);

  // 1. Mini waveform
  drawPillBox(ctx, 10, 26, 62, 74, 'rgba(56,189,248,0.45)');
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  snap.inputWave.left.forEach((v, i) => {
    const x = 14 + (i / 63) * 54;
    const y = 63 - v * 20;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.fillStyle = '#8c8c9c';
  ctx.font = MONO_SM;
  ctx.fillText('1920×2', 18, 114);
  drawArrow(ctx, 74, 63, 88, '#38bdf8');

  // 2. STFT 2D Spectrogram heatmap
  drawPillBox(ctx, 90, 26, 94, 74, 'rgba(122,133,255,0.5)');
  const rows = spectrogram.length;
  const cols = spectrogram[0].length;
  const cw = 88 / cols;
  const ch = 68 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const val = spectrogram[rows - 1 - r][c];
      ctx.fillStyle = `rgba(56, 189, 248, ${(0.1 + val * 0.88).toFixed(2)})`;
      ctx.fillRect(93 + c * cw, 29 + r * ch, Math.max(2, cw - 0.5), Math.max(2, ch - 0.5));
    }
  }
  ctx.fillStyle = '#8c8c9c';
  ctx.fillText('STFT 480 bins', 94, 114);
  drawArrow(ctx, 186, 63, 200, '#7a85ff');

  // 3. 7-layer CNN downsampling funnel
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const bh = 68 - t * 38;
    const bx = 202 + i * 11;
    ctx.fillStyle = `rgba(122, 133, 255, ${(0.35 + t * 0.5).toFixed(2)})`;
    ctx.fillRect(bx, 63 - bh / 2, 8, bh);
  }
  ctx.fillStyle = '#a1a1aa';
  ctx.fillText('7× ResNet', 208, 114);
  drawArrow(ctx, 281, 63, 295, '#34d399');

  // 4. 8 Discrete RVQ Integer Tokens
  drawPillBox(ctx, 297, 24, w - 307, 78, 'rgba(52,211,153,0.55)');
  ctx.fillStyle = '#34d399';
  ctx.fillText('8 RVQ IDs', 304, 37);
  rvqTokens.forEach((tok, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const tx = 304 + col * 58;
    const ty = 51 + row * 13;
    ctx.fillStyle = '#e4e4e7';
    ctx.fillText(`q${idx}:#${tok}`, tx, ty);
  });
  ctx.fillStyle = '#34d399';
  ctx.fillText('480× smaller · 8 ints ∈ [0..1023]', 10, 134);
}

export function drawMusicCoCaTransform(ctx, w, h, snap) {
  clearCard(ctx, w, h);
  const { preset, musiccoca } = snap;
  ctx.font = MONO_FONT;
  ctx.fillStyle = '#c084fc';
  ctx.fillText('MUSICCOCA SHARED TEXT–AUDIO SPACE + FUSION', 10, 15);

  // Left: 2D Shared Embedding Space with well-spaced genre coordinates
  const sx = 10;
  const sy = 24;
  const sw = 186;
  const sh = 108;
  drawPillBox(ctx, sx, sy, sw, sh, 'rgba(192,132,252,0.5)', '#09090b');

  const layoutMap = {
    'Slow Blues': [0.12, 0.16],
    'Warm Jazz': [0.52, 0.34],
    'Soul Ballad': [0.1, 0.56],
    'Funk Pocket': [0.5, 0.72],
    'EDM / Synth': [0.14, 0.88],
  };

  preset.styleSimilarity.forEach((pt, idx) => {
    const [nx, ny] = layoutMap[pt.label] || [pt.x, pt.y];
    const px = sx + 12 + nx * (sw - 86);
    const py = sy + 12 + ny * (sh - 22);
    const isBest = idx === 0;
    ctx.fillStyle = isBest ? '#c084fc' : 'rgba(148,163,184,0.45)';
    ctx.beginPath();
    ctx.arc(px, py, isBest ? 4.8 : 3, 0, Math.PI * 2);
    ctx.fill();
    if (isBest) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = isBest ? '#f4f4f5' : '#8c8c9c';
    ctx.font = MONO_SM;
    ctx.fillText(`${pt.label.split(' ')[0]} ${(pt.sim * 100).toFixed(0)}%`, px + 10, py + 3);
  });

  drawArrow(ctx, 198, 76, 214, '#c084fc');

  // Right: Branched Embedder merging 24 channels -> 3,072-d
  const rx = 216;
  const rw = w - rx - 10;
  const channels = [
    ['12 Style RVQ (6 active)', `#${musiccoca.styleTokens.slice(0, 3).join(', #')}…`, '#c084fc'],
    ['8 Live Guitar RVQ', `#${musiccoca.guitarTokens.slice(0, 3).join(', #')}…`, '#38bdf8'],
    ['1 Role + 3 CFG Scales', `${musiccoca.role} · w=${musiccoca.cfgScales[0]}`, '#fbbf24'],
  ];
  channels.forEach(([lbl, val, col], idx) => {
    const by = 24 + idx * 28;
    drawPillBox(ctx, rx, by, rw, 23, col);
    ctx.fillStyle = col;
    ctx.font = MONO_SM;
    ctx.fillText(lbl, rx + 6, by + 10);
    ctx.fillStyle = '#e4e4e7';
    ctx.fillText(val, rx + 6, by + 20);
  });

  drawPillBox(ctx, rx, 110, rw, 22, '#34d399', 'rgba(52,211,153,0.12)');
  ctx.fillStyle = '#34d399';
  ctx.fillText(`→ Fused [1, 1, 3072] bf16`, rx + 8, 124);
}

export function drawEncoderTransform(ctx, w, h, snap) {
  clearCard(ctx, w, h);
  const weights = snap.encoder.selfAttn;
  ctx.font = MONO_FONT;
  ctx.fillStyle = '#818cf8';
  ctx.fillText('SELF-ATTENTION OVER ROLLING 50-FRAME KV RING', 10, 15);

  const slots = weights.length;
  const pad = 12;
  const slotW = (w - pad * 2) / slots;
  const barY = 74;
  const maxW = Math.max(...weights, 0.05);

  for (let i = 0; i < slots; i++) {
    const age = slots - 1 - i;
    const weight = weights[age];
    const x = pad + i * slotW;
    const bh = (weight / maxW) * 42;
    const isNow = age === 0;
    ctx.fillStyle = isNow ? '#34d399' : `rgba(129, 140, 248, ${(0.2 + (weight / maxW) * 0.78).toFixed(2)})`;
    ctx.fillRect(x + 1, barY - bh, Math.max(4, slotW - 2), bh);

    if (!isNow && weight > maxW * 0.55) {
      const fromX = pad + (slots - 1) * slotW + slotW / 2;
      const toX = x + slotW / 2;
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(fromX, barY + 4);
      ctx.quadraticCurveTo((fromX + toX) / 2, barY + 34, toX, barY + 4);
      ctx.stroke();
    }
  }

  ctx.fillStyle = '#8c8c9c';
  ctx.font = MONO_SM;
  ctx.fillText('t-19 (-0.76s) ← Rolling KV Cache → NOW (Query Q_t)', 12, 118);
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('Gold arcs = high Q·Kᵀ similarity to past guitar beats & chords', 12, 134);
}
