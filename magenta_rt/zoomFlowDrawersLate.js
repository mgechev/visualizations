/**
 * Deep-zoom Studio internals renderers for Decoder & Synthesis stages:
 * Temporal Decoder (Self-Attn w/ fade decay + Cross-Attn over 50 vectors + FFN),
 * Depthformer (translating 1 abstract plan -> 8-12 concrete RVQ sound IDs),
 * SpectroStream Decoder (dictionary lookup + 7-layer audio builder -> stereo wave).
 */

import { drawFittedText, drawVectorColumn, hexAlpha } from './vizPalette.js?v=5';

const FONT_MONO_XS = '500 10px "JetBrains Mono", ui-monospace, monospace';
const FONT_SANS_XS = '500 11.5px Inter, -apple-system, sans-serif';
const FONT_SANS_SM = '600 11.5px Inter, -apple-system, sans-serif';

function drawHeading(ctx, text, x, y, maxW, color) {
  ctx.fillStyle = color;
  ctx.font = FONT_SANS_SM;
  drawFittedText(ctx, text, x, y, maxW);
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
  const tw = Math.min(w - 14, ctx.measureText(label).width + 16);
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

export function drawTemporalDecoderStage(ctx, st, snap, detail, simTime, pal, ablation) {
  const { x, y, w, h, headerH } = st;
  const pad = 18;
  const innerW = w - pad * 2;
  const decSelfOff = ablation && !ablation.decSelfAttn;
  const xAttnOff = ablation && !ablation.crossAttn;

  // 1. Band's own self-attention memory with fade decay
  const dadTop = y + headerH + 24;
  drawHeading(
    ctx,
    decSelfOff ? '1. Band’s own memory · BYPASSED (y = x)' : '1. Band’s own memory · Self-Attention + fade decay',
    x + pad,
    dadTop,
    innerW,
    decSelfOff ? pal.depth : pal.style,
  );

  const dadW = snap.temporalDecoder.dadWeights;
  const barW = innerW / dadW.length;
  const dadBase = dadTop + 42;
  ctx.save();
  if (decSelfOff) ctx.globalAlpha *= 0.2;
  for (let i = 0; i < dadW.length; i++) {
    const age = dadW.length - 1 - i;
    const bh = Math.pow(0.9, age * 0.72) * 28;
    ctx.fillStyle = hexAlpha(pal.style, 0.2 + (bh / 28) * 0.65);
    ctx.fillRect(x + pad + i * barW + 1, dadBase - bh, Math.max(3, barW - 2.5), bh);
  }
  ctx.restore();
  if (decSelfOff) {
    drawResidualBypassOverlay(ctx, x + pad, dadTop + 8, innerW, 38, 'RESIDUAL SKIP · y = x (SELF-ATTN OFF)', pal);
  }
  ctx.fillStyle = pal.inkMuted;
  ctx.font = FONT_SANS_XS;
  drawFittedText(ctx, 'Gently fades older AI notes (0.9× per step) so the band stays fresh', x + pad, dadBase + 16, innerW);

  // Divider
  const divY = dadBase + 30;
  ctx.strokeStyle = pal.hairline;
  ctx.beginPath();
  ctx.moveTo(x + pad, divY);
  ctx.lineTo(x + w - pad, divY);
  ctx.stroke();

  // 2. Cross-Attention to Encoder's past 50 vectors + 3. FFN -> Abstract Plan
  const xTop = divY + 22;
  drawHeading(
    ctx,
    xAttnOff ? '2. Cross-Attention · BYPASSED (DEAF TO GUITAR)' : '2. Listening to you · Cross-Attention (50 slices) + 3. FFN',
    x + pad,
    xTop,
    innerW,
    xAttnOff ? pal.depth : pal.attn,
  );

  const leftX = x + pad;
  const rowW = 148;
  const qX = x + pad + 244;
  const planX = x + w - pad - 36;
  const qCenterY = xTop + 88;
  const pulse = 0.8 + 0.2 * Math.sin(simTime * 3.5);

  const rows = [
    ['Now', 'Your chord', 0.44],
    ['40 ms ago', 'Pick attack', 0.27],
    ['Last beat', 'Rhythm pocket', 0.16],
    ['Last 2 sec', 'Song context', 0.09],
  ];

  ctx.save();
  if (xAttnOff) ctx.globalAlpha *= 0.2;
  rows.forEach(([tLbl, desc, score], idx) => {
    const ry = xTop + 18 + idx * 34;
    ctx.fillStyle = hexAlpha(pal.encoder, 0.14 + score * 0.36);
    ctx.beginPath();
    ctx.roundRect(leftX, ry, rowW, 24, 4);
    ctx.fill();
    ctx.strokeStyle = hexAlpha(pal.encoder, 0.45);
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = pal.ink;
    ctx.font = FONT_SANS_XS;
    drawFittedText(ctx, `${tLbl} · ${desc}`, leftX + 7, ry + 15.5, rowW - 14);

    ctx.strokeStyle = hexAlpha(pal.attn, (0.28 + score * 1.45) * pulse);
    ctx.lineWidth = 1.5 + score * 7.2;
    ctx.beginPath();
    ctx.moveTo(leftX + rowW + 2, ry + 12);
    ctx.bezierCurveTo(leftX + rowW + 46, ry + 12, qX - 38, qCenterY, qX - 4, qCenterY);
    ctx.stroke();

    if (detail > 0.22) {
      ctx.fillStyle = pal.sunken;
      ctx.beginPath();
      ctx.roundRect(leftX + rowW + 8, ry + 1, 32, 15, 3);
      ctx.fill();
      ctx.fillStyle = pal.attn;
      ctx.font = FONT_MONO_XS;
      ctx.fillText(`${Math.round(score * 100)}%`, leftX + rowW + 12, ry + 12);
    }
  });
  ctx.restore();
  if (xAttnOff) {
    drawResidualBypassOverlay(ctx, leftX, xTop + 20, qX - leftX - 4, 134, 'CROSS-ATTN NO-OP (y = x)', pal);
  }

  // Band Query vector
  ctx.fillStyle = pal.style;
  ctx.font = FONT_SANS_XS;
  ctx.fillText('Query', qX - 4, qCenterY - 44);
  drawVectorColumn(ctx, qX, qCenterY - 36, 22, 72, snap.crossAttn.qDecoder, pal.style, pal);

  // FFN step into Next Musical Plan
  ctx.strokeStyle = pal.hairlineStrong;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(qX + 26, qCenterY);
  ctx.lineTo(planX - 8, qCenterY);
  ctx.stroke();
  const ffnMid = (qX + 26 + planX - 8) / 2;
  ctx.fillStyle = pal.inkSub;
  ctx.font = FONT_MONO_XS;
  ctx.textAlign = 'center';
  ctx.fillText('FFN', ffnMid, qCenterY - 8);
  ctx.fillStyle = pal.inkMuted;
  ctx.fillText('8,192', ffnMid, qCenterY + 14);
  ctx.textAlign = 'left';

  ctx.fillStyle = pal.output;
  ctx.font = FONT_SANS_SM;
  ctx.fillText('Plan', planX - 2, qCenterY - 56);
  drawVectorColumn(ctx, planX, qCenterY - 48, 26, 96, snap.temporalDecoder.planVec3072, pal.output, pal);

  ctx.fillStyle = pal.ink;
  ctx.font = FONT_SANS_SM;
  drawFittedText(ctx, 'Output: 1 abstract musical plan (3,072 numbers)', x + pad, y + h - 42, innerW);
  ctx.fillStyle = pal.inkSub;
  ctx.font = FONT_SANS_XS;
  drawFittedText(ctx, 'Repeated 10 times — decides what the band plays next', x + pad, y + h - 20, innerW);
}

export function drawDepthformerStage(ctx, st, snap, detail, simTime, pal, ablation) {
  const { x, y, w, h, headerH } = st;
  const pad = 18;
  const innerW = w - pad * 2;
  const activeCb = ablation ? ablation.codebooks : snap.activeCb;
  const planX = x + pad;
  const adaptX = planX + 48;
  const midY = y + headerH + 178;

  ctx.fillStyle = pal.output;
  ctx.font = FONT_SANS_XS;
  ctx.fillText('Plan', planX - 2, midY - 62);
  drawVectorColumn(ctx, planX, midY - 52, 22, 104, snap.temporalDecoder.planVec3072, pal.output, pal);

  ctx.fillStyle = pal.depthWash;
  ctx.beginPath();
  ctx.moveTo(planX + 24, midY - 44);
  ctx.lineTo(adaptX, midY - 26);
  ctx.lineTo(adaptX, midY + 26);
  ctx.lineTo(planX + 24, midY + 44);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = pal.depth;
  ctx.font = FONT_MONO_XS;
  ctx.fillText('1024', adaptX - 3, midY - 36);
  drawVectorColumn(ctx, adaptX, midY - 28, 18, 56, snap.depthformer.adapted1024, pal.depth, pal);

  const listX = adaptX + 36;
  const listW = x + w - pad - listX;
  const listTop = y + headerH + 24;
  drawHeading(ctx, `Picks ${activeCb} sound ID${activeCb === 1 ? '' : 's'} (coarse → fine)`, listX, listTop, listW, pal.depth);

  const roles = ['Bass & Kick', 'Harmony', 'Groove', 'Body', 'Attack', 'Stereo', 'Overtones', 'Polish', 'Air 1', 'Air 2', 'Shimmer', 'Detail'];
  const activeStep = Math.floor(simTime * 4.8) % Math.max(1, activeCb);

  for (let q = 0; q < 12; q++) {
    const ry = listTop + 12 + q * 24;
    const enabled = q < activeCb;
    const isCur = enabled && q === activeStep;
    const tok = snap.preset.outputTokens[q];

    if (enabled && q % 2 === 0) {
      ctx.strokeStyle = hexAlpha(pal.depth, isCur ? 0.72 : 0.18);
      ctx.lineWidth = isCur ? 1.8 : 1;
      ctx.beginPath();
      ctx.moveTo(adaptX + 20, midY);
      ctx.bezierCurveTo(adaptX + 28, midY, listX - 10, ry + 10, listX - 2, ry + 10);
      ctx.stroke();
    }

    ctx.fillStyle = isCur ? hexAlpha(pal.depth, 0.24) : enabled ? pal.sunken : pal.surfaceAlt;
    ctx.beginPath();
    ctx.roundRect(listX, ry, listW, 19, 4);
    ctx.fill();
    ctx.strokeStyle = isCur ? pal.depth : enabled ? pal.hairlineStrong : pal.hairline;
    ctx.lineWidth = isCur ? 1.4 : 1;
    ctx.stroke();

    ctx.fillStyle = pal.inkMuted;
    ctx.font = FONT_MONO_XS;
    ctx.fillText(`L${q}`, listX + 6, ry + 13);
    ctx.fillStyle = enabled ? pal.depth : pal.inkMuted;
    ctx.fillText(enabled ? `#${tok}` : 'off', listX + 32, ry + 13);
    if (detail > 0.18) {
      ctx.fillStyle = enabled ? pal.inkSub : pal.inkMuted;
      ctx.font = FONT_SANS_XS;
      drawFittedText(ctx, roles[q], listX + 82, ry + 13, listW - 88);
    }
  }

  ctx.fillStyle = pal.ink;
  ctx.font = FONT_SANS_SM;
  drawFittedText(ctx, '6 layers + Top-K pick → concrete RVQ IDs', x + pad, y + h - 42, innerW);
  ctx.fillStyle = pal.inkSub;
  ctx.font = FONT_SANS_XS;
  drawFittedText(ctx, 'Translates an abstract plan into real audio codes', x + pad, y + h - 20, innerW);
}

export function drawSpectroStreamDecStage(ctx, st, snap, _detail, simTime, pal) {
  const { x, y, w, h, headerH } = st;
  const pad = 18;
  const innerW = w - pad * 2;
  const midY = y + headerH + 174;

  // 1. Dictionary lookup & sum
  const latX = x + pad;
  ctx.fillStyle = pal.depth;
  ctx.font = FONT_SANS_XS;
  drawFittedText(ctx, 'Sum IDs', latX - 2, midY - 46, 54);
  drawVectorColumn(ctx, latX, midY - 36, 20, 72, snap.ssDecoder.summedLatent256, pal.output, pal);

  // 2. 7-layer expanding audio builder + inverse STFT
  const fnX = latX + 36;
  drawHeading(ctx, '7-layer synth + iSTFT', fnX, midY - 94, x + w - pad - fnX, pal.inkSub);
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const bh = 62 + t * 94;
    ctx.fillStyle = hexAlpha(pal.output, 0.24 + t * 0.62);
    ctx.beginPath();
    ctx.roundRect(fnX + i * 14, midY - bh / 2, 10, bh, 2);
    ctx.fill();
  }

  // 3. Reconstructed playable stereo waveform
  const wX = fnX + 110;
  const wW = Math.max(48, x + w - pad - wX);
  const phase = simTime * 2.2;
  ctx.strokeStyle = pal.hairline;
  ctx.beginPath();
  ctx.moveTo(wX, midY);
  ctx.lineTo(wX + wW, midY);
  ctx.stroke();

  ctx.strokeStyle = pal.output;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  snap.outputWave.left.forEach((v, i) => {
    const px = wX + (i / 63) * wW;
    const py = midY - v * (0.85 + 0.15 * Math.sin(phase - i * 0.14)) * 48;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  ctx.fillStyle = pal.ink;
  ctx.font = FONT_SANS_SM;
  drawFittedText(ctx, '48 kHz stereo playable music', x + pad, y + h - 42, innerW);
  ctx.fillStyle = pal.depth;
  ctx.font = FONT_SANS_XS;
  drawFittedText(ctx, '↩ Sound IDs loop back to Temporal Decoder', x + pad, y + h - 20, innerW);
}
