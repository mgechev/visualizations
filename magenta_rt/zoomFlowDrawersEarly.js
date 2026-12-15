/**
 * Deep-zoom Studio internals renderers for Input & Encoder stages:
 * MusicCoCa, Live Guitar Wave, SpectroStream Encoder, Combine Style + Guitar, Streaming Encoder.
 * Every text draw is fitted strictly inside st.w - pad*2 and positioned below st.y + st.headerH.
 */

import { drawFittedText, drawVectorColumn, hexAlpha } from './vizPalette.js?v=5';

const FONT_MONO_XS = '500 10px "JetBrains Mono", ui-monospace, monospace';
const FONT_MONO_SM = '600 11px "JetBrains Mono", ui-monospace, monospace';
const FONT_SANS_XS = '500 11.5px Inter, -apple-system, sans-serif';
const FONT_SANS_SM = '600 11.5px Inter, -apple-system, sans-serif';

function drawHeading(ctx, text, x, y, maxW, color) {
  ctx.fillStyle = color;
  ctx.font = FONT_SANS_SM;
  drawFittedText(ctx, text, x, y, maxW);
}

export function drawMusicCoCaStage(ctx, st, snap, _detail, _simTime, pal) {
  const { x, y, w, h, headerH } = st;
  const pad = 18;
  const innerW = w - pad * 2;
  const topY = y + headerH + 24;

  // 1. Text style prompt box (w = 208)
  drawHeading(ctx, '1. Your style words', x + pad, topY, 208, pal.style);
  ctx.fillStyle = pal.sunken;
  ctx.strokeStyle = hexAlpha(pal.style, 0.45);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + pad, topY + 12, 208, 108, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = pal.ink;
  ctx.font = '600 12.5px Inter, -apple-system, sans-serif';
  drawFittedText(ctx, `"${snap.preset.prompt}"`, x + pad + 12, topY + 40, 184);
  ctx.fillStyle = pal.inkSub;
  ctx.font = FONT_SANS_XS;
  drawFittedText(ctx, `Band role: ${snap.preset.role}`, x + pad + 12, topY + 66, 184);
  ctx.fillStyle = pal.inkMuted;
  ctx.font = FONT_MONO_XS;
  drawFittedText(ctx, 'Updates on prompt change', x + pad + 12, topY + 94, 184);

  // 2. 12 discrete style IDs (2 rows x 6 chips, 6*44 = 264)
  const tokX = x + pad + 234;
  drawHeading(ctx, '2. Encoded into 12 style IDs', tokX, topY, 268, pal.style);
  snap.musiccoca.styleTokens.slice(0, 12).forEach((tok, i) => {
    const active = tok >= 0;
    const bx = tokX + (i % 6) * 44;
    const by = topY + 16 + Math.floor(i / 6) * 44;
    ctx.fillStyle = active ? pal.styleWash : pal.sunken;
    ctx.beginPath();
    ctx.roundRect(bx, by, 39, 34, 5);
    ctx.fill();
    ctx.strokeStyle = active ? hexAlpha(pal.style, 0.48) : pal.hairline;
    ctx.stroke();
    ctx.fillStyle = active ? pal.ink : pal.inkMuted;
    ctx.font = FONT_MONO_XS;
    drawFittedText(ctx, active ? `#${tok}` : 'pad', bx + 5, by + 20.5, 29);
  });

  // 3. Sum + project to one 3,072-number style vector
  const vecX = x + w - pad - 178;
  drawHeading(ctx, '3. Sum → 3,072 vector', vecX, topY, 178, pal.inkSub);
  ctx.fillStyle = pal.inkMuted;
  ctx.font = FONT_MONO_XS;
  drawFittedText(ctx, 'Sum 12 × 768', vecX, topY + 38, 134);
  drawFittedText(ctx, 'Project → 3,072', vecX, topY + 60, 134);
  drawFittedText(ctx, 'Sent to Combine ↘', vecX, topY + 86, 134);
  drawVectorColumn(ctx, x + w - pad - 28, topY + 12, 24, 108, snap.musiccoca.fusedVec3072, pal.style, pal);

  ctx.fillStyle = pal.inkSub;
  ctx.font = FONT_SANS_XS;
  drawFittedText(
    ctx,
    'Gives the AI band a shared musical target so it replies in the genre you asked for.',
    x + pad,
    y + h - 20,
    innerW,
  );
}

export function drawWaveInStage(ctx, st, snap, detail, simTime, pal) {
  const { x, y, w, h, headerH } = st;
  const pad = 18;
  const innerW = w - pad * 2;
  const waveTop = y + headerH + 26;
  const waveH = 74;
  const midY = waveTop + waveH / 2;

  drawHeading(ctx, `48 kHz stereo · Peak ${snap.inputWave.peakDb} dB`, x + pad, waveTop - 6, innerW, pal.audio);

  ctx.strokeStyle = pal.hairline;
  ctx.beginPath();
  ctx.moveTo(x + pad, midY);
  ctx.lineTo(x + w - pad, midY);
  ctx.stroke();

  const phase = simTime * 2.0;
  const waveY = (v, i) => midY - v * (0.88 + 0.12 * Math.sin(phase + i * 0.14)) * 30;
  ctx.fillStyle = pal.audioWash;
  ctx.beginPath();
  ctx.moveTo(x + pad, midY);
  snap.inputWave.left.forEach((v, i) => ctx.lineTo(x + pad + (i / 63) * innerW, waveY(v, i)));
  ctx.lineTo(x + w - pad, midY);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = pal.audio;
  ctx.lineWidth = 2;
  ctx.beginPath();
  snap.inputWave.left.forEach((v, i) => {
    const px = x + pad + (i / 63) * innerW;
    if (i === 0) ctx.moveTo(px, waveY(v, i));
    else ctx.lineTo(px, waveY(v, i));
  });
  ctx.stroke();

  const stemCount = detail > 0.3 ? 10 : 7;
  for (let i = 0; i < stemCount; i++) {
    const sampleIdx = Math.floor((i / (stemCount - 1)) * 42);
    const px = x + pad + (sampleIdx / 63) * innerW;
    ctx.fillStyle = pal.audio;
    ctx.beginPath();
    ctx.arc(px, midY - snap.inputWave.left[sampleIdx] * 30, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  const matY = waveTop + waveH + 24;
  drawHeading(ctx, 'Raw air-pressure numbers', x + pad, matY, innerW, pal.inkSub);
  ctx.font = FONT_MONO_XS;
  snap.inputWave.firstSamples.slice(0, 4).forEach((s, i) => {
    const ry = matY + 20 + i * 17;
    ctx.fillStyle = pal.inkMuted;
    ctx.fillText(`#${s.idx}`, x + pad, ry);
    ctx.fillStyle = pal.ink;
    ctx.fillText(`L ${s.l >= 0 ? '+' : ''}${s.l.toFixed(3)}`, x + pad + 34, ry);
    ctx.fillStyle = pal.inkSub;
    ctx.fillText(`R ${s.r >= 0 ? '+' : ''}${s.r.toFixed(3)}`, x + pad + 124, ry);
  });

  ctx.fillStyle = pal.inkMuted;
  ctx.font = FONT_SANS_XS;
  drawFittedText(ctx, '3,840 raw floats every 40 ms', x + pad, y + h - 18, innerW);
}

export function drawSpectroStreamEncStage(ctx, st, snap, _detail, _simTime, pal) {
  const { x, y, w, h, headerH } = st;
  const pad = 18;
  const innerW = w - pad * 2;
  const midY = y + headerH + 104;

  // 1. Frequency map (STFT)
  const spX = x + pad;
  const spW = 76;
  const spH = 114;
  const spY = midY - spH / 2;
  drawHeading(ctx, 'Frequencies', spX, spY - 10, 84, pal.inkSub);

  const spec = snap.ssEncoder.spectrogram;
  const cw = spW / spec[0].length;
  const ch = spH / spec.length;
  for (let r = 0; r < spec.length; r++) {
    for (let c = 0; c < spec[0].length; c++) {
      const v = spec[spec.length - 1 - r][c];
      ctx.fillStyle = hexAlpha(pal.audio, 0.1 + v * 0.82);
      ctx.fillRect(spX + c * cw, spY + r * ch, Math.max(2, cw - 0.8), Math.max(2, ch - 0.8));
    }
  }
  ctx.strokeStyle = pal.hairlineStrong;
  ctx.strokeRect(spX, spY, spW, spH);

  // 2. 7-layer audio compressor funnel
  const fnX = spX + spW + 18;
  drawHeading(ctx, '7-layer shrink', fnX, spY - 10, 92, pal.inkSub);
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const bh = spH - t * 64;
    ctx.fillStyle = hexAlpha(pal.encoder, 0.25 + t * 0.6);
    ctx.beginPath();
    ctx.roundRect(fnX + i * 12, midY - bh / 2, 9, bh, 2);
    ctx.fill();
  }

  // 3. 256-number sound fingerprint
  const latX = fnX + 94;
  ctx.fillStyle = pal.inkMuted;
  ctx.font = FONT_MONO_XS;
  ctx.fillText('256', latX - 2, midY - 36);
  drawVectorColumn(ctx, latX, midY - 28, 18, 56, snap.ssEncoder.latent256, pal.encoder, pal);

  // 4. 8 clean RVQ sound IDs (2 cols x 4 rows)
  const tokX = latX + 30;
  const tokAvail = x + w - pad - tokX;
  drawHeading(ctx, '8 sound IDs', tokX, spY - 10, tokAvail, pal.output);
  snap.ssEncoder.rvqTokens.forEach((tok, idx) => {
    const tx = tokX + (idx % 2) * 52;
    const ty = spY + 6 + Math.floor(idx / 2) * 27;
    ctx.fillStyle = pal.outputWash;
    ctx.beginPath();
    ctx.roundRect(tx, ty, 47, 21, 4);
    ctx.fill();
    ctx.strokeStyle = hexAlpha(pal.output, 0.5);
    ctx.stroke();
    ctx.fillStyle = pal.ink;
    ctx.font = FONT_MONO_XS;
    drawFittedText(ctx, `#${tok}`, tx + 5, ty + 14, 37);
  });

  ctx.fillStyle = pal.inkSub;
  ctx.font = FONT_SANS_XS;
  drawFittedText(ctx, '480× smaller (~50× smaller than MP3)', x + pad, y + h - 38, innerW);
  ctx.fillStyle = pal.inkMuted;
  drawFittedText(ctx, 'Turns raw audio into 8 clean sound IDs', x + pad, y + h - 18, innerW);
}

export function drawConcatFuseStage(ctx, st, snap, detail, _simTime, pal) {
  const { x, y, w, h, headerH } = st;
  const pad = 18;
  const innerW = w - pad * 2;
  const leftX = x + pad;
  const colW = 178;
  const midX = leftX + colW + 56;
  const outX = x + w - pad - 36;

  // Top input: MusicCoCa style stream
  const b1Y = y + headerH + 34;
  drawHeading(ctx, 'Top input · MusicCoCa style', leftX, b1Y - 8, colW + 10, pal.style);
  ctx.fillStyle = pal.styleWash;
  ctx.beginPath();
  ctx.roundRect(leftX, b1Y, colW, 84, 6);
  ctx.fill();
  ctx.strokeStyle = hexAlpha(pal.style, 0.48);
  ctx.stroke();
  ctx.fillStyle = pal.ink;
  ctx.font = FONT_SANS_XS;
  drawFittedText(ctx, '12 style IDs (prompt)', leftX + 10, b1Y + 25, colW - 20);
  ctx.fillStyle = pal.inkSub;
  ctx.font = FONT_MONO_XS;
  drawFittedText(ctx, 'sum 768 → 3,072', leftX + 10, b1Y + 49, colW - 20);
  ctx.fillStyle = pal.style;
  drawFittedText(ctx, 'Sets band genre & feel', leftX + 10, b1Y + 70, colW - 20);

  // Bottom input: Live Guitar + Controls stream
  const b2Y = b1Y + 136;
  drawHeading(ctx, 'Bottom input · Live guitar', leftX, b2Y - 8, colW + 10, pal.audio);
  ctx.fillStyle = pal.audioWash;
  ctx.beginPath();
  ctx.roundRect(leftX, b2Y, colW, 106, 6);
  ctx.fill();
  ctx.strokeStyle = hexAlpha(pal.audio, 0.48);
  ctx.stroke();
  ctx.fillStyle = pal.ink;
  ctx.font = FONT_SANS_XS;
  drawFittedText(ctx, `8 guitar IDs (#${snap.ssEncoder.rvqTokens[0]}, …)`, leftX + 10, b2Y + 25, colW - 20);
  drawFittedText(ctx, `+ Band role (${snap.preset.role})`, leftX + 10, b2Y + 48, colW - 20);
  drawFittedText(ctx, '+ 3 style-strength knobs', leftX + 10, b2Y + 71, colW - 20);
  ctx.fillStyle = pal.audio;
  ctx.font = FONT_MONO_XS;
  drawFittedText(ctx, 'average → 3,072', leftX + 10, b2Y + 93, colW - 20);

  // Converging ribbons -> AVG disc -> ONE 3,072 vector
  const mergeY = b1Y + 114;
  const drawRibbon = (yStart, col) => {
    ctx.strokeStyle = hexAlpha(col, 0.55);
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(leftX + colW + 2, yStart);
    ctx.bezierCurveTo(leftX + colW + 32, yStart, midX - 24, mergeY, midX, mergeY);
    ctx.stroke();
  };
  drawRibbon(b1Y + 42, pal.style);
  drawRibbon(b2Y + 53, pal.audio);

  ctx.fillStyle = pal.sunken;
  ctx.strokeStyle = pal.hairlineStrong;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(midX + 14, mergeY, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = pal.ink;
  ctx.font = FONT_MONO_XS;
  ctx.textAlign = 'center';
  ctx.fillText('AVG', midX + 14, mergeY + 3.5);
  ctx.textAlign = 'left';

  ctx.strokeStyle = pal.hairlineStrong;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(midX + 33, mergeY);
  ctx.lineTo(outX - 8, mergeY);
  ctx.stroke();

  ctx.fillStyle = pal.output;
  ctx.font = FONT_MONO_XS;
  ctx.fillText('1×3072', outX - 6, mergeY - 102);
  drawVectorColumn(ctx, outX, mergeY - 92, 28, 184, snap.musiccoca.fusedVec3072, pal.output, pal);

  ctx.fillStyle = pal.ink;
  ctx.font = FONT_SANS_SM;
  drawFittedText(ctx, 'Output: ONE single 3,072-number vector', leftX, y + h - 42, innerW);
  ctx.fillStyle = pal.inkSub;
  ctx.font = FONT_SANS_XS;
  drawFittedText(
    ctx,
    detail > 0.3
      ? `Sample: [${snap.musiccoca.fusedVec3072.slice(0, 3).join(', ')}, …]`
      : 'Not a matrix — one fused summary per 40 ms',
    leftX,
    y + h - 20,
    innerW,
  );
}

function drawResidualBypassOverlay(ctx, x, y, w, h, label, pal) {
  const cy = y + h / 2;
  ctx.save();
  ctx.strokeStyle = pal.depth;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(x + 4, cy);
  ctx.lineTo(x + w - 4, cy);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = '700 10.5px "JetBrains Mono", ui-monospace, monospace';
  const tw = Math.min(w - 16, ctx.measureText(label).width + 16);
  const cx = x + w / 2;
  ctx.fillStyle = pal.sunken;
  ctx.strokeStyle = pal.depth;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(cx - tw / 2, cy - 12, tw, 24, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = pal.depth;
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + 3.5, tw - 10);
  ctx.restore();
}

export function drawStreamingEncoderStage(ctx, st, snap, detail, simTime, pal, ablation) {
  const { x, y, w, h, headerH } = st;
  const pad = 18;
  const innerW = w - pad * 2;
  const attnOff = ablation && !ablation.encSelfAttn;
  const ffnOff = ablation && !ablation.encFfn;

  const attnTop = y + headerH + 26;
  drawHeading(
    ctx,
    attnOff ? '1. Self-Attention · BYPASSED (y = x)' : '1. Self-Attention · Look back at last 50 slices (2 s)',
    x + pad,
    attnTop,
    innerW,
    attnOff ? pal.depth : pal.encoder,
  );

  const weights = snap.encoder.selfAttn;
  const slots = weights.length;
  const sw = innerW / slots;
  const stripY = attnTop + 14;
  const stripH = 54;
  const maxW = Math.max(...weights, 0.05);
  const pulse = 0.75 + 0.25 * Math.sin(simTime * 3.4);

  ctx.save();
  if (attnOff) ctx.globalAlpha *= 0.22;
  for (let i = 0; i < slots; i++) {
    const age = slots - 1 - i;
    const wt = weights[age];
    const bx = x + pad + i * sw;
    const isNow = age === 0;
    ctx.fillStyle = isNow ? pal.output : hexAlpha(pal.encoder, 0.16 + (wt / maxW) * 0.74);
    ctx.beginPath();
    ctx.roundRect(bx + 1.5, stripY, Math.max(4, sw - 3), stripH, 2.5);
    ctx.fill();

    if (!isNow && wt > maxW * 0.45) {
      const fromX = x + pad + (slots - 1) * sw + sw / 2;
      const toX = bx + sw / 2;
      const drop = 24 + (age / slots) * 32;
      ctx.strokeStyle = hexAlpha(pal.attn, (0.3 + (wt / maxW) * 0.62) * pulse);
      ctx.lineWidth = 1.2 + (wt / maxW) * 2.4;
      ctx.beginPath();
      ctx.moveTo(fromX, stripY + stripH + 2);
      ctx.quadraticCurveTo((fromX + toX) / 2, stripY + stripH + drop, toX, stripY + stripH + 2);
      ctx.stroke();
    }
  }
  ctx.restore();
  if (attnOff) {
    drawResidualBypassOverlay(ctx, x + pad, stripY, innerW, stripH + 22, 'RESIDUAL SKIP · y = x (SELF-ATTN OFF)', pal);
  }
  ctx.fillStyle = pal.inkMuted;
  ctx.font = FONT_SANS_XS;
  drawFittedText(ctx, '2.0 seconds ago (slice t-49)', x + pad, stripY + stripH + 46, innerW - 80);
  ctx.fillText('Right now', x + w - pad - 58, stripY + stripH + 46);

  const divY = stripY + stripH + 62;
  ctx.strokeStyle = pal.hairline;
  ctx.beginPath();
  ctx.moveTo(x + pad, divY);
  ctx.lineTo(x + w - pad, divY);
  ctx.stroke();

  const ffnTop = divY + 22;
  drawHeading(
    ctx,
    ffnOff ? '2. Feed-Forward Network · BYPASSED (y = x)' : '2. Feed-Forward Network · Extract musical features',
    x + pad,
    ffnTop,
    innerW,
    ffnOff ? pal.depth : pal.attn,
  );

  const cy = ffnTop + 68;
  const vInX = x + pad + 12;
  const expX = x + pad + 148;
  const vOutX = x + w - pad - 36;
  const drawTrapezoid = (x1, h1, x2, h2) => {
    ctx.beginPath();
    ctx.moveTo(x1, cy - h1);
    ctx.lineTo(x2, cy - h2);
    ctx.lineTo(x2, cy + h2);
    ctx.lineTo(x1, cy + h1);
    ctx.closePath();
    ctx.fill();
  };
  ctx.save();
  if (ffnOff) ctx.globalAlpha *= 0.22;
  ctx.fillStyle = pal.attnWash;
  drawTrapezoid(vInX + 24, 28, expX, 46);
  drawTrapezoid(expX + 104, 46, vOutX - 4, 28);

  drawVectorColumn(ctx, vInX, cy - 30, 22, 60, snap.musiccoca.fusedVec3072, pal.encoder, pal);
  drawVectorColumn(ctx, expX, cy - 46, 104, 92, snap.encoder.qSample, pal.attn, pal);
  drawVectorColumn(ctx, vOutX, cy - 30, 22, 60, snap.encoder.outVec3072, pal.output, pal);

  ctx.fillStyle = pal.ink;
  ctx.font = FONT_MONO_SM;
  ctx.textAlign = 'center';
  ctx.fillText('8,192 GELU', expX + 52, cy + 4);
  ctx.textAlign = 'left';
  ctx.restore();
  if (ffnOff) {
    drawResidualBypassOverlay(ctx, x + pad, ffnTop + 18, innerW, 100, 'RESIDUAL SKIP · y = x (FFN OFF)', pal);
  }

  ctx.fillStyle = pal.ink;
  ctx.font = FONT_SANS_SM;
  drawFittedText(ctx, 'Repeated across 10 layers (with RMSNorm)', x + pad, y + h - 42, innerW);
  ctx.fillStyle = pal.inkSub;
  ctx.font = FONT_SANS_XS;
  drawFittedText(
    ctx,
    detail > 0.3
      ? 'Saves 1 enriched 3,072-number vector into Encoder memory'
      : 'Outputs 1 rich context vector per 40 ms',
    x + pad,
    y + h - 20,
    innerW,
  );
}
