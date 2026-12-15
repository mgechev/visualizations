/**
 * Interactive canvas visualizers for the 6 Audio, Codec & Inference concepts:
 * depthformer, rvq (SpectroStream), musiccoca, cfg, quantization, sampling.
 */

const FONT_MD = '600 11px "JetBrains Mono", ui-monospace, monospace';
const FONT_SM = '600 9.5px "JetBrains Mono", ui-monospace, monospace';

function resetBg(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#060608';
  ctx.fillRect(0, 0, w, h);
}

function box(ctx, x, y, w, h, stroke, fill = '#111114') {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x, y, w, h);
}

export function drawDepthformer(ctx, w, h, ctrl) {
  resetBg(ctx, w, h);
  const activeCb = ctrl.mode === 'cb12' ? 12 : 8;
  ctx.font = FONT_MD;
  ctx.fillStyle = '#fb7185';
  ctx.fillText(`HIERARCHICAL DEPTHFORMER: 1 SLOW TEMPORAL STEP × ${activeCb} FAST DEPTH STEPS`, 14, 20);

  // Outer loop box
  box(ctx, 14, 38, 152, 118, '#a78bfa', 'rgba(167,139,250,0.12)');
  ctx.fillStyle = '#c4b5fd';
  ctx.font = FONT_MD;
  ctx.fillText('Temporal Dec', 24, 60);
  ctx.font = FONT_SM;
  ctx.fillStyle = '#e4e4e7';
  ctx.fillText('10L · 3,072-d', 24, 80);
  ctx.fillText('Runs 1× / 40 ms', 24, 96);
  ctx.fillStyle = '#34d399';
  ctx.fillText('→ 1 Plan Vector', 24, 122);
  ctx.fillText('  (3072 → 1024)', 24, 138);

  // Inner loop sequential chain
  const startX = 186;
  const colW = (w - startX - 14) / 6;
  for (let q = 0; q < 12; q++) {
    const col = q % 6;
    const row = Math.floor(q / 6);
    const x = startX + col * colW;
    const y = 40 + row * 60;
    const enabled = q < activeCb;
    box(ctx, x, y, colW - 8, 46, enabled ? '#fb7185' : 'rgba(255,255,255,0.1)', enabled ? 'rgba(251,113,133,0.14)' : '#0d0d10');
    ctx.fillStyle = enabled ? '#fda4af' : '#52525b';
    ctx.font = FONT_MD;
    ctx.fillText(`q${q}`, x + 8, y + 19);
    ctx.font = FONT_SM;
    ctx.fillStyle = enabled ? '#e4e4e7' : '#3f3f46';
    ctx.fillText(enabled ? (q < 4 ? 'Coarse' : q < 8 ? 'Body' : 'Air') : 'SKIP', x + 8, y + 36);
  }

  ctx.fillStyle = activeCb === 8 ? '#34d399' : '#fbbf24';
  ctx.font = FONT_SM;
  ctx.fillText(
    activeCb === 8
      ? '8-bit Compact skips q8–q11 (saves 4 full 6-layer loops = -4.3 ms on M1 Pro!)'
      : '12-cb Studio loops all 12 codebooks (~1.10 GB read per frame from RAM).',
    14,
    h - 10,
  );
}

export function drawRvqSpectroStream(ctx, w, h, ctrl) {
  resetBg(ctx, w, h);
  const k = Math.max(1, Math.min(12, Math.round(ctrl.value ?? 8)));
  ctx.font = FONT_MD;
  ctx.fillStyle = '#38bdf8';
  ctx.fillText(`SPECTROSTREAM CODEC + RESIDUAL VQ LADDER (${k} OF 12 CODEBOOKS)`, 14, 20);

  // Top strip: Codec compression stages
  const stages = [
    ['PCM Wave', '[1920, 2]', '#38bdf8'],
    ['960-pt STFT', '480 bins', '#7a85ff'],
    ['7× 2D CNN', '256-d z', '#a78bfa'],
    [`RVQ (×${k})`, `${k} ints`, '#34d399'],
  ];
  const sw = (w - 58) / 4;
  stages.forEach(([t, sub, col], i) => {
    const x = 14 + i * (sw + 10);
    box(ctx, x, 32, sw, 42, col);
    ctx.fillStyle = col;
    ctx.font = FONT_SM;
    ctx.fillText(t, x + 8, 49);
    ctx.fillStyle = '#e4e4e7';
    ctx.fillText(sub, x + 8, 65);
  });

  // Bottom: Residual Error shrinking step by step as codebooks stack!
  const residuals = [48, 30, 20, 14, 9.8, 7.0, 5.0, 3.6, 2.7, 2.1, 1.7, 1.4];
  ctx.fillStyle = '#a1a1aa';
  ctx.fillText('Residual Vector Error after subtracting each codebook centroid (r_k = z − Σ E_i[q_i]):', 14, 94);
  const barW = (w - 28) / 12;
  for (let i = 0; i < 12; i++) {
    const included = i < k;
    const bh = (residuals[i] / 50) * 62;
    const x = 14 + i * barW;
    ctx.fillStyle = !included ? 'rgba(63,63,70,0.4)' : i < 8 ? '#7a85ff' : '#34d399';
    ctx.fillRect(x + 2, 168 - bh, barW - 5, bh);
    ctx.fillStyle = included ? '#f4f4f5' : '#52525b';
    ctx.fillText(`q${i}`, x + 8, 182);
  }
  ctx.fillStyle = '#34d399';
  ctx.fillText(`After q${k - 1}: only ${residuals[k - 1]}% audio residual remains (FP32 neural codec — never quantized!).`, 14, h - 6);
}

export function drawMusicCoCa(ctx, w, h, ctrl) {
  resetBg(ctx, w, h);
  const prompts = {
    blues: { text: '"slow blues in A minor"', target: [0.1, 0.14], codes: [104, 518, 822, 291, 645, 73] },
    funk: { text: '"70s funk pocket groove"', target: [0.58, 0.48], codes: [712, 244, 609, 981, 135, 488] },
    jazz: { text: '"warm upright jazz trio"', target: [0.56, 0.16], codes: [338, 871, 152, 490, 764, 219] },
    lofi: { text: '"ambient lo-fi chill"', target: [0.1, 0.72], codes: [501, 188, 924, 376, 612, 84] },
  };
  const active = prompts[ctrl.mode] || prompts.blues;
  const clusters = [
    ['Slow Blues', 0.1, 0.14],
    ['Warm Jazz', 0.56, 0.16],
    ['70s Funk', 0.58, 0.48],
    ['Lo-Fi Chill', 0.1, 0.72],
    ['EDM Synth', 0.56, 0.84],
  ];

  ctx.font = FONT_MD;
  ctx.fillStyle = '#c084fc';
  ctx.fillText('MUSICCOCA SHARED 768-D TEXT–AUDIO SPACE (LIKE CLIP FOR MUSIC)', 14, 20);

  // Left: Shared 768-d embedding space
  const sx = 14;
  const sy = 34;
  const sw = 278;
  const sh = 136;
  box(ctx, sx, sy, sw, sh, 'rgba(192,132,252,0.55)', '#09090b');
  clusters.forEach(([name, nx, ny]) => {
    const px = sx + 18 + nx * (sw - 98);
    const py = sy + 18 + ny * (sh - 34);
    ctx.fillStyle = 'rgba(56,189,248,0.65)';
    ctx.beginPath();
    ctx.arc(px, py, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = FONT_SM;
    ctx.fillText(name, px + 11, py + 3);
  });

  // Active Text Prompt landing point
  const tx = sx + 18 + active.target[0] * (sw - 98);
  const ty = sy + 18 + active.target[1] * (sh - 34);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(tx, ty, 9.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#c084fc';
  ctx.beginPath();
  ctx.arc(tx, ty, 4.8, 0, Math.PI * 2);
  ctx.fill();

  // Right: Quantization + Fusion into Encoder
  const rx = 308;
  const rw = w - rx - 14;
  box(ctx, rx, 34, rw, 44, '#c084fc');
  ctx.fillStyle = '#e9d5ff';
  ctx.fillText('Text Tower → 768-d:', rx + 8, 51);
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(active.text, rx + 8, 67);

  box(ctx, rx, 86, rw, 40, '#7a85ff');
  ctx.fillStyle = '#a5b4fc';
  ctx.fillText('6 Active Style RVQ IDs:', rx + 8, 102);
  ctx.fillStyle = '#f4f4f5';
  ctx.fillText(`[${active.codes.join(', ')}]`, rx + 8, 118);

  box(ctx, rx, 134, rw, 36, '#34d399', 'rgba(52,211,153,0.12)');
  ctx.fillStyle = '#34d399';
  ctx.fillText('+ 8 Guitar + Role + 3 CFG', rx + 8, 149);
  ctx.fillText('→ Branched Mean [3,072-d]', rx + 8, 163);

  ctx.fillStyle = '#8c8c9c';
  ctx.fillText('Contrastive training aligns text prompts with real audio clips so the Encoder understands genre!', 14, h - 10);
}

export function drawCfg(ctx, w, h, ctrl) {
  resetBg(ctx, w, h);
  const weight = Number(ctrl.value ?? 4.0);
  ctx.font = FONT_MD;
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(`CLASSIFIER-FREE GUIDANCE VECTOR PUSH (w = ${weight.toFixed(1)})`, 14, 20);

  const baseX = 76;
  const baseY = 128;
  const condX = 210;
  const condY = 98;
  const guidedX = Math.min(w - 40, baseX + (condX - baseX) * (weight / 2.2));
  const guidedY = Math.max(42, baseY + (condY - baseY) * (weight / 2.2));

  // Uncond -> Guided arrow
  ctx.strokeStyle = 'rgba(251,191,36,0.45)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.lineTo(guidedX, guidedY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Delta arrow (Uncond -> Cond)
  ctx.strokeStyle = '#7a85ff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.lineTo(condX, condY);
  ctx.stroke();

  const dot = (x, y, col, lbl, sub) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = FONT_SM;
    ctx.fillText(lbl, x - 24, y - 13);
    ctx.fillStyle = '#a1a1aa';
    ctx.fillText(sub, x - 24, y + 20);
  };
  dot(baseX, baseY, '#a1a1aa', 'Uncond', 'generic jam');
  dot(condX, condY, '#7a85ff', 'Cond (w=1)', 'mild prompt');
  dot(guidedX, guidedY, '#34d399', `Guided (w=${weight.toFixed(1)})`, 'strong lock!');

  ctx.fillStyle = '#8c8c9c';
  ctx.font = FONT_SM;
  ctx.fillText('logits_guided = logits_uncond + w · (logits_cond − logits_uncond)   (passed as 3 CFG tokens in MRT3)', 14, h - 10);
}

export function drawQuantization(ctx, w, h, ctrl) {
  resetBg(ctx, w, h);
  const bits = Number(ctrl.mode || 8);
  const levels = 1 << bits;
  ctx.font = FONT_MD;
  ctx.fillStyle = '#34d399';
  ctx.fillText(`GROUP-WISE AFFINE QUANTIZATION · ${bits}-BIT (${levels} LEVELS / GROUP OF 64)`, 14, 20);

  const weights = [-0.088, -0.052, -0.019, +0.004, +0.031, +0.067, +0.092];
  const minW = -0.095;
  const maxW = 0.095;
  const scale = (maxW - minW) / (levels - 1);

  // Number line with quantization ticks
  const lineY = 88;
  const x0 = 28;
  const x1 = w - 28;
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, lineY);
  ctx.lineTo(x1, lineY);
  ctx.stroke();

  const tickStep = Math.max(1, Math.floor(levels / 32));
  for (let q = 0; q < levels; q += tickStep) {
    const tx = x0 + (q / (levels - 1)) * (x1 - x0);
    ctx.strokeStyle = 'rgba(122,133,255,0.45)';
    ctx.beginPath();
    ctx.moveTo(tx, lineY - 7);
    ctx.lineTo(tx, lineY + 7);
    ctx.stroke();
  }

  let avgErr = 0;
  weights.forEach((val) => {
    const q = Math.round((val - minW) / scale);
    const deq = minW + q * scale;
    avgErr += Math.abs(val - deq);
    const rx = x0 + ((val - minW) / (maxW - minW)) * (x1 - x0);
    const qx = x0 + ((deq - minW) / (maxW - minW)) * (x1 - x0);
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(rx, lineY - 22, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(qx, lineY + 22, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251,191,36,0.55)';
    ctx.beginPath();
    ctx.moveTo(rx, lineY - 17);
    ctx.lineTo(qx, lineY + 17);
    ctx.stroke();
  });

  ctx.font = FONT_SM;
  ctx.fillStyle = '#fb7185';
  ctx.fillText('● True FP16 Weight', 28, 46);
  ctx.fillStyle = '#34d399';
  ctx.fillText(`● Snapped ${bits}-bit ŵ = b + q·s  (Avg error: ${(avgErr / weights.length).toFixed(5)})`, 176, 46);
  ctx.fillStyle = '#a1a1aa';
  ctx.fillText(`Compression vs FP16: ${(16 / (bits + 0.5)).toFixed(2)}× less RAM bandwidth per frame!`, 28, 152);
  ctx.fillStyle = '#8c8c9c';
  ctx.fillText('Switch 4-bit vs 8-bit above to see rounding snap errors shrink 16×!', 14, h - 10);
}

export function drawSampling(ctx, w, h, ctrl) {
  resetBg(ctx, w, h);
  const temp = Number(ctrl.value ?? 1.0);
  ctx.font = FONT_MD;
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(`SOFT-CAPPING (±30) + TOP-K=30 FILTER (Temp T = ${temp.toFixed(2)})`, 14, 20);

  // Left: 30 * tanh(x/30) S-curve
  const sx = 14;
  const sw = 216;
  box(ctx, sx, 34, sw, 134, 'rgba(122,133,255,0.45)');
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let i = 0; i <= 80; i++) {
    const t = (i / 80) * 2 - 1;
    const raw = t * 65;
    const cap = 30 * Math.tanh(raw / 30);
    const px = sx + 12 + ((t + 1) / 2) * (sw - 24);
    const py = 101 - (cap / 35) * 54;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.fillStyle = '#a1a1aa';
  ctx.font = FONT_SM;
  ctx.fillText('30·tanh(l/30) caps ±30', sx + 10, 50);

  // Right: Top-K=30 Softmax cutoff wall
  const rx = 244;
  const rw = w - rx - 14;
  box(ctx, rx, 34, rw, 134, 'rgba(52,211,153,0.45)');
  const rawScores = Array.from({ length: 20 }, (_, i) => 16 - Math.pow(i, 0.72) * 1.6);
  const maxS = rawScores[0];
  const exps = rawScores.map((s) => Math.exp((s - maxS) / Math.max(0.25, temp)));
  const sum = exps.slice(0, 12).reduce((a, b) => a + b, 0);
  const bw = (rw - 20) / 20;
  for (let i = 0; i < 20; i++) {
    const kept = i < 12;
    const p = kept ? exps[i] / sum : 0.02;
    const bh = Math.min(92, p * 170);
    ctx.fillStyle = !kept ? 'rgba(248,113,113,0.28)' : i === 0 ? '#34d399' : '#7a85ff';
    ctx.fillRect(rx + 10 + i * bw, 158 - bh, bw - 2, bh);
  }
  const wallX = rx + 10 + 12 * bw;
  ctx.strokeStyle = '#f87171';
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(wallX, 42);
  ctx.lineTo(wallX, 162);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#f87171';
  ctx.fillText('Top-K=30 Cutoff (zeroed)', wallX - 96, 52);

  ctx.fillStyle = '#8c8c9c';
  ctx.fillText('Lower Temp T = safer chord/beat tokens; Higher T = more creative improvisation.', 14, h - 10);
}
