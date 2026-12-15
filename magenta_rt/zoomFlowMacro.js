/**
 * Calm High-Level Story visual diagrams shown at Macro Overview zoom (< 72%).
 * The stage's plain-English description already sits directly under its title in drawStageShell,
 * so the body stays crisp, spacious, and strictly contained within each box.
 */

import { drawFittedText, hexAlpha } from './vizPalette.js?v=5';

const MACRO_META = {
  musiccoca: { tag: 'STYLE INPUT', metric: '12 style IDs' },
  'wave-in': { tag: 'AUDIO INPUT', metric: '48 kHz stereo' },
  'ss-enc': { tag: 'CLEAN & COMPRESS', metric: '480× smaller' },
  'concat-fuse': { tag: 'FUSE TWO INPUTS', metric: '2 inputs → 1 vector' },
  'stream-enc': { tag: 'LISTEN & UNDERSTAND', metric: '10 layers · 2 s memory' },
  'temp-dec': { tag: 'COMPOSE NEXT 40 MS', metric: '10 layers · Cross-Attn' },
  depthformer: { tag: 'PLAN → SOUND IDs', metric: '6 layers · coarse → fine' },
  'ss-dec': { tag: 'PLAYABLE MUSIC', metric: '48 kHz stereo out' },
};

function drawMacroIcon(ctx, st, snap, simTime, pal, accent, cy) {
  const cx = st.x + st.w / 2;
  const pad = 20;

  if (st.id === 'musiccoca') {
    const px = st.x + pad;
    ctx.fillStyle = pal.sunken;
    ctx.strokeStyle = hexAlpha(accent, 0.45);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(px, cy - 22, 260, 44, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.ink;
    ctx.font = '500 13.5px Inter, -apple-system, sans-serif';
    drawFittedText(ctx, `"${snap.preset.prompt}"`, px + 14, cy + 5, 232);

    ctx.strokeStyle = hexAlpha(accent, 0.65);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + 274, cy);
    ctx.lineTo(px + 344, cy);
    ctx.stroke();

    for (let i = 0; i < 12; i++) {
      const bx = px + 362 + i * 28;
      ctx.fillStyle = hexAlpha(accent, 0.35 + (i % 3) * 0.22);
      ctx.beginPath();
      ctx.roundRect(bx, cy - 18, 19, 36, 4);
      ctx.fill();
    }
    return;
  }

  if (st.id === 'wave-in' || st.id === 'ss-dec') {
    const arr = st.id === 'wave-in' ? snap.inputWave.left : snap.outputWave.left;
    const span = st.w - 56;
    const amp = st.h < 400 ? 34 : 52;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    arr.forEach((v, i) => {
      const px = cx - span / 2 + (i / 63) * span;
      const py = cy - v * (0.86 + 0.14 * Math.sin(simTime * 2.4 + i * 0.14)) * amp;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    return;
  }

  if (st.id === 'ss-enc') {
    ctx.fillStyle = hexAlpha(accent, 0.16);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - 104, cy - 34);
    ctx.lineTo(cx + 8, cy - 14);
    ctx.lineTo(cx + 8, cy + 14);
    ctx.lineTo(cx - 104, cy + 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = pal.output;
      ctx.beginPath();
      ctx.arc(cx + 36 + (i % 4) * 20, cy - 12 + Math.floor(i / 4) * 24, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (st.id === 'concat-fuse') {
    const drawCurve = (dy, col, label) => {
      ctx.strokeStyle = hexAlpha(col, 0.72);
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(cx - 116, cy + dy);
      ctx.bezierCurveTo(cx - 38, cy + dy, cx - 10, cy, cx + 28, cy);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.font = '600 12px Inter, -apple-system, sans-serif';
      ctx.fillText(label, cx - 116, cy + dy + (dy < 0 ? -15 : 26));
    };
    drawCurve(-44, pal.style, 'Style IDs (MusicCoCa)');
    drawCurve(44, pal.audio, 'Guitar IDs (SpectroStream)');
    ctx.fillStyle = pal.output;
    ctx.beginPath();
    ctx.roundRect(cx + 38, cy - 54, 26, 108, 5);
    ctx.fill();
    return;
  }

  if (st.id === 'stream-enc') {
    for (let i = 0; i < 10; i++) {
      const bx = cx - 118 + i * 24;
      ctx.fillStyle = i === 9 ? pal.output : hexAlpha(accent, 0.24 + (i / 10) * 0.64);
      ctx.beginPath();
      ctx.roundRect(bx, cy - 28, 15, 56, 3);
      ctx.fill();
    }
    for (const back of [2, 5, 8]) {
      const x1 = cx - 118 + 9 * 24 + 7.5;
      const x2 = cx - 118 + back * 24 + 7.5;
      ctx.strokeStyle = pal.attn;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x1, cy + 32);
      ctx.quadraticCurveTo((x1 + x2) / 2, cy + 72, x2, cy + 32);
      ctx.stroke();
    }
    return;
  }

  if (st.id === 'temp-dec') {
    for (let i = 0; i < 4; i++) {
      const py = cy - 42 + i * 28;
      ctx.fillStyle = hexAlpha(pal.encoder, 0.38 + (3 - i) * 0.14);
      ctx.beginPath();
      ctx.roundRect(cx - 116, py - 7, 58, 14, 3);
      ctx.fill();
      ctx.strokeStyle = hexAlpha(pal.attn, 0.36 + (3 - i) * 0.18);
      ctx.lineWidth = 1.6 + (3 - i) * 1.2;
      ctx.beginPath();
      ctx.moveTo(cx - 54, py);
      ctx.bezierCurveTo(cx - 10, py, cx + 10, cy, cx + 52, cy);
      ctx.stroke();
    }
    ctx.fillStyle = pal.output;
    ctx.beginPath();
    ctx.roundRect(cx + 60, cy - 48, 26, 96, 5);
    ctx.fill();
    return;
  }

  // Depthformer
  ctx.fillStyle = pal.output;
  ctx.beginPath();
  ctx.roundRect(cx - 88, cy - 44, 22, 88, 4);
  ctx.fill();
  for (let q = 0; q < 6; q++) {
    const py = cy - 45 + q * 18;
    ctx.strokeStyle = hexAlpha(accent, 0.42);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 62, cy);
    ctx.lineTo(cx + 12, py);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.roundRect(cx + 18, py - 5.5, 68, 11, 3);
    ctx.fill();
  }
}

function drawMacroBypassWire(ctx, st, cy, pal, label) {
  const x1 = st.x + 26;
  const x2 = st.x + st.w - 26;
  ctx.save();
  ctx.strokeStyle = pal.depth;
  ctx.lineWidth = 2.2;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(x1, cy);
  ctx.lineTo(x2, cy);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
  const tw = ctx.measureText(label).width + 18;
  const cx = (x1 + x2) / 2;
  ctx.fillStyle = pal.sunken;
  ctx.strokeStyle = pal.depth;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(cx - tw / 2, cy - 13, tw, 26, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = pal.depth;
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + 4);
  ctx.restore();
}

export function drawStageMacroStory(ctx, st, snap, simTime, pal, ablation) {
  const meta = MACRO_META[st.id];
  if (!meta) return;
  const accent = pal[st.roleKey];
  const pad = 18;
  const innerW = st.w - pad * 2;
  const bodyTop = st.y + st.headerH;
  const bodyH = st.h - st.headerH;
  const iconCy = bodyTop + bodyH * 0.44;

  const bypassLabel = !ablation
    ? null
    : st.id === 'musiccoca' && !ablation.stylePrompt
      ? 'STYLE BYPASSED (CFG = 0)'
      : st.id === 'stream-enc' && (!ablation.encSelfAttn || !ablation.encFfn)
        ? !ablation.encSelfAttn && !ablation.encFfn
          ? 'RESIDUAL NO-OP (y = x)'
          : !ablation.encSelfAttn
            ? 'SELF-ATTN BYPASSED (y = x)'
            : 'FFN BYPASSED (y = x)'
        : st.id === 'temp-dec' && (!ablation.crossAttn || !ablation.decSelfAttn)
          ? !ablation.crossAttn && !ablation.decSelfAttn
            ? 'X-ATTN + SELF-ATTN NO-OP'
            : !ablation.crossAttn
              ? 'CROSS-ATTN BYPASSED (y = x)'
              : 'SELF-ATTN BYPASSED (y = x)'
          : null;

  ctx.save();
  if (bypassLabel) ctx.globalAlpha *= 0.28;
  drawMacroIcon(ctx, st, snap, simTime, pal, accent, iconCy);
  ctx.restore();

  if (bypassLabel) {
    drawMacroBypassWire(ctx, st, iconCy, pal, bypassLabel);
  }

  // Clean bottom metadata strip inside box
  const footY = st.y + st.h - 20;
  const metricText = st.id === 'depthformer' && ablation
    ? `${ablation.codebooks} of 12 active codebooks`
    : meta.metric;
  ctx.fillStyle = bypassLabel ? pal.depth : accent;
  ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
  drawFittedText(ctx, `${meta.tag}  ·  ${metricText}`, st.x + pad, footY - 18, innerW);

  ctx.fillStyle = pal.inkMuted;
  ctx.font = '500 11.5px Inter, -apple-system, sans-serif';
  drawFittedText(ctx, 'Click or scroll in to inspect internals →', st.x + pad, footY, innerW);
}
