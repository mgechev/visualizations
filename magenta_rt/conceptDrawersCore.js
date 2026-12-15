/**
 * Interactive canvas visualizers for the 6 core Transformer & Attention concepts:
 * self-attention, cross-attention, kv-cache, rope, rmsnorm, dad.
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

export function drawSelfAttention(ctx, w, h, ctrl) {
  resetBg(ctx, w, h);
  const profiles = {
    beat: { title: 'Head H0: Downbeat & Kick Tracker', weights: [0.06, 0.36, 0.08, 0.09, 0.41] },
    chord: { title: 'Head H1: Chord Root & Voicing Lock', weights: [0.22, 0.14, 0.34, 0.12, 0.18] },
    recent: { title: 'Head H6: Immediate Transient Focus', weights: [0.04, 0.06, 0.1, 0.24, 0.56] },
  };
  const active = profiles[ctrl.mode] || profiles.beat;
  const frames = ['t-24 (Beat 1)', 't-12 (Beat 2)', 't-4 (Strum)', 't-1 (Prev)', 't (NOW)'];

  ctx.font = FONT_MD;
  ctx.fillStyle = '#7a85ff';
  ctx.fillText(active.title, 14, 20);

  // Left: Current frame x_t -> Q vector
  box(ctx, 14, 42, 108, 128, '#7a85ff', 'rgba(122,133,255,0.12)');
  ctx.fillStyle = '#f4f4f5';
  ctx.fillText('Current x_t', 24, 62);
  ctx.fillStyle = '#a1a1aa';
  ctx.font = FONT_SM;
  ctx.fillText('× W_Q → Query Q', 22, 82);
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('[+0.62, -0.18,', 22, 104);
  ctx.fillText(' +0.44, +0.91]', 22, 118);
  ctx.fillStyle = '#8c8c9c';
  ctx.fillText('Asks: "Which past', 22, 142);
  ctx.fillText('frames match?"', 22, 155);

  // Middle: Past frames K_i, V_i with Softmax beams
  const midX = 190;
  frames.forEach((lbl, idx) => {
    const y = 34 + idx * 34;
    const weight = active.weights[idx];
    const isStrong = weight >= 0.25;
    box(ctx, midX, y, 166, 26, isStrong ? '#fbbf24' : 'rgba(255,255,255,0.14)');
    ctx.fillStyle = isStrong ? '#fde68a' : '#d4d4d8';
    ctx.font = FONT_SM;
    ctx.fillText(`${lbl}  K,V`, midX + 8, y + 16);

    // Dot-product beam Q -> K_i
    ctx.strokeStyle = `rgba(251, 191, 36, ${(0.18 + weight * 1.35).toFixed(2)})`;
    ctx.lineWidth = 1 + weight * 6;
    ctx.beginPath();
    ctx.moveTo(122, 106);
    ctx.bezierCurveTo(152, 106, 158, y + 13, midX, y + 13);
    ctx.stroke();

    // Softmax bar + weighted flow to Output
    const barX = midX + 174;
    const barW = Math.round(weight * 92);
    ctx.fillStyle = isStrong ? '#34d399' : '#7a85ff';
    ctx.fillRect(barX, y + 7, Math.max(4, barW), 12);
    ctx.fillStyle = '#e4e4e7';
    ctx.fillText(`${Math.round(weight * 100)}%`, barX + barW + 6, y + 16);
  });

  // Right: Weighted Sum Output
  box(ctx, w - 114, 52, 100, 108, '#34d399', 'rgba(52,211,153,0.12)');
  ctx.fillStyle = '#34d399';
  ctx.font = FONT_MD;
  ctx.fillText('Output', w - 102, 74);
  ctx.font = FONT_SM;
  ctx.fillStyle = '#f4f4f5';
  ctx.fillText('Σ (w_i · V_i)', w - 102, 96);
  ctx.fillStyle = '#a1a1aa';
  ctx.fillText('Blended', w - 102, 120);
  ctx.fillText('context vec', w - 102, 134);
  ctx.fillText('[128-d/head]', w - 102, 148);

  ctx.fillStyle = '#8c8c9c';
  ctx.fillText('1) Q·Kᵀ/√128 similarity  →  2) Softmax (sum=1.0)  →  3) Weighted mix Σ(w_i·V_i)', 14, h - 10);
}

export function drawCrossAttention(ctx, w, h, ctrl) {
  resetBg(ctx, w, h);
  const queries = {
    bass: { label: 'Bass Role Query', ask: '"What chord root is guitar playing?"', weights: [0.46, 0.24, 0.2, 0.1] },
    drums: { label: 'Drums Role Query', ask: '"Where is the strum transient / beat?"', weights: [0.18, 0.44, 0.3, 0.08] },
    keys: { label: 'Keys Role Query', ask: '"What style + chord voicing fits?"', weights: [0.22, 0.16, 0.2, 0.42] },
  };
  const q = queries[ctrl.mode] || queries.bass;
  const encFrames = [
    ['t (Now)', 'Guitar Am7 Root'],
    ['t-1', 'Pick Transient'],
    ['t-12', 'Last Downbeat'],
    ['Style', 'MusicCoCa Blues'],
  ];

  ctx.font = FONT_MD;
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('ENCODER MEMORY (K_enc, V_enc)', 14, 20);
  ctx.fillStyle = '#a78bfa';
  ctx.fillText('DECODER QUERY (Q_dec)', w - 196, 20);

  encFrames.forEach(([tag, desc], idx) => {
    const y = 38 + idx * 38;
    const weight = q.weights[idx];
    box(ctx, 14, y, 174, 30, weight > 0.28 ? '#38bdf8' : 'rgba(56,189,248,0.35)');
    ctx.fillStyle = '#7dd3fc';
    ctx.font = FONT_SM;
    ctx.fillText(`${tag}:`, 22, y + 13);
    ctx.fillStyle = '#f4f4f5';
    ctx.fillText(desc, 22, y + 25);

    // Golden Cross-Attention Bridge
    const qX = w - 200;
    const qY = 104;
    ctx.strokeStyle = `rgba(251, 191, 36, ${(0.22 + weight * 1.4).toFixed(2)})`;
    ctx.lineWidth = 1.2 + weight * 6.5;
    ctx.beginPath();
    ctx.moveTo(188, y + 15);
    ctx.bezierCurveTo(245, y + 15, qX - 55, qY, qX, qY);
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.fillText(`${Math.round(weight * 100)}%`, 204, y + 18);
  });

  box(ctx, w - 200, 48, 186, 114, '#a78bfa', 'rgba(167,139,250,0.14)');
  ctx.fillStyle = '#c4b5fd';
  ctx.font = FONT_MD;
  ctx.fillText(q.label, w - 188, 72);
  ctx.fillStyle = '#f4f4f5';
  ctx.font = FONT_SM;
  ctx.fillText(q.ask.slice(0, 26), w - 188, 96);
  ctx.fillText(q.ask.slice(26), w - 188, 110);
  ctx.fillStyle = '#34d399';
  ctx.fillText('→ Pulls weighted V_enc', w - 188, 134);
  ctx.fillText('   into AI band output!', w - 188, 148);

  ctx.fillStyle = '#8c8c9c';
  ctx.fillText('Unlike Self-Attention, Q comes from the AI Decoder while K & V come from your live Guitar Encoder.', 14, h - 10);
}

export function drawKvCache(ctx, w, h, ctrl) {
  resetBg(ctx, w, h);
  const frame = Math.round(ctrl.value ?? 58);
  const writeSlot = frame % 50;

  ctx.font = FONT_MD;
  ctx.fillStyle = '#34d399';
  ctx.fillText(`ROLLING 50-FRAME KV RING BUFFER · LIVE FRAME #${frame} → SLOT ${writeSlot}`, 14, 20);

  // Circular ring of 25 visual buckets representing 50 slots
  const cx = 136;
  const cy = 114;
  const radius = 68;
  for (let i = 0; i < 25; i++) {
    const slotIdx = i * 2;
    const angle = (i / 25) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    const age = (writeSlot - slotIdx + 50) % 50;
    const isHead = age < 2;
    ctx.fillStyle = isHead ? '#34d399' : `rgba(122, 133, 255, ${(1 - age / 55).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, isHead ? 7 : 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#f4f4f5';
  ctx.font = FONT_SM;
  ctx.textAlign = 'center';
  ctx.fillText('50 slots', cx, cy - 4);
  ctx.fillStyle = '#34d399';
  ctx.fillText('= 2.00 s', cx, cy + 10);
  ctx.textAlign = 'left';

  // Right: 10-layer hop receptive field ladder
  const rx = 250;
  ctx.fillStyle = '#a1a1aa';
  ctx.fillText('10 Stacked Layers = ~20 s Receptive Field (O(1) cost!):', rx, 44);
  for (let l = 0; l < 5; l++) {
    const y = 56 + l * 25;
    const spanW = 46 + l * 58;
    box(ctx, rx, y, w - rx - 16, 19, 'rgba(255,255,255,0.08)', '#0d0d10');
    ctx.fillStyle = `rgba(122, 133, 255, ${(0.35 + l * 0.14).toFixed(2)})`;
    ctx.fillRect(w - 18 - spanW, y + 2, spanW, 15);
    ctx.fillStyle = '#e4e4e7';
    ctx.fillText(`L${l * 2 + 1}: ${(l + 1) * 4}s span`, rx + 6, y + 13);
  }
  ctx.fillStyle = '#8c8c9c';
  ctx.fillText('Every 40 ms: compute ONLY 1 new (K, V) pair, overwrite oldest slot — compute stays flat forever!', 14, h - 10);
}

export function drawRope(ctx, w, h, ctrl) {
  resetBg(ctx, w, h);
  const deltaFrames = Number(ctrl.value ?? 12);
  const qAngle = -0.35;
  const kAngle = qAngle - deltaFrames * 0.11;

  ctx.font = FONT_MD;
  ctx.fillStyle = '#7a85ff';
  ctx.fillText(`RoPE RELATIVE ROTATION (Δt = ${deltaFrames} frames = ${(deltaFrames * 0.04).toFixed(2)} s) + SINK`, 14, 20);

  // Left: 2D unit circle rotating Q and K
  const cx = 132;
  const cy = 114;
  const r = 64;
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  const drawVec = (ang, col, lbl) => {
    const ex = cx + Math.cos(ang) * r;
    const ey = cy + Math.sin(ang) * r;
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.font = FONT_SM;
    ctx.fillText(lbl, ex + 6, ey + 4);
  };
  drawVec(qAngle, '#fbbf24', 'R(t)q');
  drawVec(kAngle, '#38bdf8', 'R(t-Δt)k');

  const dotVal = Math.cos(qAngle - kAngle);
  // Right: Attention Sink visual + Dot product readout
  box(ctx, 252, 40, w - 266, 62, 'rgba(122,133,255,0.45)');
  ctx.fillStyle = '#f4f4f5';
  ctx.font = FONT_MD;
  ctx.fillText(`cos(Δθ) = ${dotVal.toFixed(3)}`, 264, 64);
  ctx.fillStyle = '#a1a1aa';
  ctx.font = FONT_SM;
  ctx.fillText('Dot product depends ONLY on relative distance Δt!', 264, 86);

  box(ctx, 252, 114, w - 266, 66, 'rgba(251,191,36,0.55)', 'rgba(251,191,36,0.08)');
  ctx.fillStyle = '#fbbf24';
  ctx.font = FONT_MD;
  ctx.fillText('Learned Attention Sink Slot', 264, 136);
  ctx.fillStyle = '#e4e4e7';
  ctx.font = FONT_SM;
  ctx.fillText('When no recent frame matches, Softmax dumps extra', 264, 155);
  ctx.fillText('probability into Sink so streaming never explodes.', 264, 170);

  ctx.fillStyle = '#8c8c9c';
  ctx.fillText('Drag Δt slider to rotate Key relative to Query and watch the similarity oscillate cleanly.', 14, h - 10);
}

export function drawRmsNorm(ctx, w, h, ctrl) {
  resetBg(ctx, w, h);
  const spike = Number(ctrl.value ?? 3.2);
  const raw = [0.6, -1.1, spike, -0.4, 1.4, -spike * 0.75, 0.8, -0.9, 1.2, -0.5];
  const rms = Math.sqrt(raw.reduce((s, v) => s + v * v, 0) / raw.length);
  const normed = raw.map((v) => v / rms);

  ctx.font = FONT_MD;
  ctx.fillStyle = '#34d399';
  ctx.fillText(`PRE-RMSNORM (RMS = ${rms.toFixed(2)}) + RESIDUAL HIGHWAY`, 14, 20);

  const drawBars = (arr, x0, title, col, maxAbs) => {
    box(ctx, x0, 34, 240, 122, 'rgba(255,255,255,0.12)');
    ctx.fillStyle = col;
    ctx.font = FONT_SM;
    ctx.fillText(title, x0 + 10, 50);
    const mid = 104;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.moveTo(x0 + 8, mid);
    ctx.lineTo(x0 + 232, mid);
    ctx.stroke();
    arr.forEach((v, i) => {
      const bh = (v / maxAbs) * 42;
      ctx.fillStyle = col;
      ctx.fillRect(x0 + 14 + i * 21, bh >= 0 ? mid - bh : mid, 15, Math.abs(bh));
    });
  };
  drawBars(raw, 14, `Raw Input x (spiky ±${spike.toFixed(1)})`, '#fb7185', 5.5);
  drawBars(normed, w - 254, 'After RMSNorm (unit RMS = 1.00)', '#34d399', 5.5);

  ctx.fillStyle = '#fbbf24';
  ctx.font = FONT_MD;
  ctx.fillText('÷ RMS →', 262, 100);
  ctx.fillStyle = '#8c8c9c';
  ctx.font = FONT_SM;
  ctx.fillText('Clean residual highway:  x_next = x + Sublayer(RMSNorm(x))  keeps activations stable across 20 layers.', 14, h - 10);
}

export function drawDad(ctx, w, h, ctrl) {
  resetBg(ctx, w, h);
  const alpha = Number(ctrl.value ?? 0.9);
  ctx.font = FONT_MD;
  ctx.fillStyle = '#fb7185';
  ctx.fillText(`DISTANCE-AWARE DECAY (α = ${alpha.toFixed(2)}) — SELF-HISTORY vs LIVE GUITAR`, 14, 20);

  const padL = 42;
  const plotW = w - 60;
  const baseY = 166;
  const plotH = 114;

  // Cross-Attention flat 100% reference line
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(padL, baseY - plotH);
  ctx.lineTo(padL + plotW, baseY - plotH);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#38bdf8';
  ctx.font = FONT_SM;
  ctx.fillText('Cross-Attn to YOUR Guitar (100% strength — never decayed!)', padL + 8, baseY - plotH - 6);

  // DAD alpha^age bars + curve
  const slots = 25;
  const bw = plotW / slots;
  for (let i = 0; i < slots; i++) {
    const age = slots - 1 - i;
    const decay = Math.pow(alpha, age);
    const bh = decay * plotH;
    ctx.fillStyle = `rgba(251, 113, 133, ${(0.18 + decay * 0.72).toFixed(2)})`;
    ctx.fillRect(padL + i * bw + 1, baseY - bh, bw - 3, bh);
  }
  ctx.fillStyle = '#fda4af';
  ctx.fillText('t-24 (-1.0s)', padL, baseY + 14);
  ctx.fillText('NOW (t)', padL + plotW - 42, baseY + 14);
  ctx.fillStyle = '#8c8c9c';
  ctx.fillText(
    alpha >= 0.99
      ? 'α=1.00 (OFF): Decoder over-trusts its own past loop and ignores your guitar changes!'
      : `α=${alpha.toFixed(2)} (ON): Gently forgets stale AI loop so the band reacts to your new chords!`,
    14,
    h - 6,
  );
}
