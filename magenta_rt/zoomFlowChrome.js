/**
 * Studio-styled architectural chrome for the Zoomable Flow canvas:
 * Two-pass connector rendering:
 *  1) drawFlowTracks() draws curves & pulses beneath cards.
 *  2) drawStageShell() draws guitarist.tools Studio panels with embedded descriptions under titles.
 *  3) drawFlowEdgeLabels() draws pill labels ON TOP in open gaps so they are NEVER hidden behind boxes.
 */

import { FLOW_EDGES, WORLD_WIDTH, WORLD_HEIGHT, findFlowStage } from './zoomFlowLayout.js?v=5';
import { drawFittedText, drawWrappedText, hexAlpha } from './vizPalette.js?v=5';

export function drawStudioGrid(ctx, pal) {
  const step = 32;
  ctx.fillStyle = pal.gridDot;
  for (let gx = -160; gx <= WORLD_WIDTH + 160; gx += step) {
    for (let gy = -120; gy <= WORLD_HEIGHT + 140; gy += step) {
      ctx.fillRect(gx, gy, 1.5, 1.5);
    }
  }
}

function cubicPoint(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  const x = mt * mt * mt * p0.x + 3 * mt * mt * t * p1.x + 3 * mt * t * t * p2.x + t * t * t * p3.x;
  const y = mt * mt * mt * p0.y + 3 * mt * mt * t * p1.y + 3 * mt * t * t * p2.y + t * t * t * p3.y;
  return { x, y };
}

function getEdgeGeometry(edge) {
  const a = findFlowStage(edge.from);
  const b = findFlowStage(edge.to);
  const p0 = { x: a.x + a.w, y: a.y + a.h * edge.yRatioFrom };
  const p3 = { x: b.x - 8, y: b.y + b.h * edge.yRatioTo };
  const dx = Math.max(24, (p3.x - p0.x) * 0.5);
  const p1 = { x: p0.x + dx, y: p0.y };
  const p2 = { x: p3.x - dx, y: p3.y };
  return { a, b, p0, p1, p2, p3 };
}

function drawArrowhead(ctx, x, y, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - 9, y - 5);
  ctx.lineTo(x - 9, y + 5);
  ctx.closePath();
  ctx.fill();
}

function getEdgeState(edge, ablation) {
  if (!ablation) return { bypassed: false, label: edge.label };
  if (edge.from === 'musiccoca' && edge.to === 'concat-fuse' && !ablation.stylePrompt) {
    return { bypassed: true, label: 'STYLE OFF' };
  }
  if (edge.from === 'stream-enc' && edge.to === 'temp-dec' && !ablation.crossAttn) {
    return { bypassed: true, label: 'NO-OP' };
  }
  if (edge.from === 'depthformer' && edge.to === 'ss-dec') {
    return { bypassed: false, label: `${ablation.codebooks} ID${ablation.codebooks === 1 ? '' : 's'}` };
  }
  return { bypassed: false, label: edge.label };
}

function getStageStatusChip(st, ablation) {
  if (!ablation) return null;
  if (st.id === 'wave-in' && !ablation.inputGuitarMix) {
    return { text: 'DRY MIX MUTED', tone: 'muted' };
  }
  if (st.id === 'musiccoca' && !ablation.stylePrompt) {
    return { text: 'BYPASSED · CFG=0', tone: 'warn' };
  }
  if (st.id === 'stream-enc') {
    if (!ablation.encSelfAttn && !ablation.encFfn) return { text: 'ALL NO-OP (y = x)', tone: 'warn' };
    if (!ablation.encSelfAttn) return { text: 'SELF-ATTN NO-OP', tone: 'warn' };
    if (!ablation.encFfn) return { text: 'FFN NO-OP', tone: 'warn' };
  }
  if (st.id === 'temp-dec') {
    if (!ablation.crossAttn && !ablation.decSelfAttn) return { text: 'X-ATTN + SELF NO-OP', tone: 'warn' };
    if (!ablation.crossAttn) return { text: 'CROSS-ATTN NO-OP', tone: 'warn' };
    if (!ablation.decSelfAttn) return { text: 'SELF-ATTN NO-OP', tone: 'warn' };
  }
  if (st.id === 'depthformer') {
    return { text: `${ablation.codebooks}/12 CB`, tone: ablation.codebooks <= 4 ? 'warn' : 'muted' };
  }
  return null;
}

/** Pass 1: connector curves, arrowheads, moving signal beads, and feedback arc. */
export function drawFlowTracks(ctx, simTime, pal, ablation) {
  FLOW_EDGES.forEach((edge, idx) => {
    const { a, b, p0, p1, p2, p3 } = getEdgeGeometry(edge);
    const colA = pal[a.roleKey];
    const colB = pal[b.roleKey];
    const isMerge = edge.kind.startsWith('merge');
    const { bypassed } = getEdgeState(edge, ablation);

    if (bypassed) {
      ctx.save();
      ctx.strokeStyle = hexAlpha(pal.depth, 0.55);
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.bezierCurveTo(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y);
      ctx.stroke();
      ctx.restore();
      drawArrowhead(ctx, p3.x + 8, p3.y, hexAlpha(pal.depth, 0.55));
      return;
    }

    ctx.strokeStyle = isMerge ? hexAlpha(colA, 0.22) : pal.ribbon;
    ctx.lineWidth = isMerge ? 10 : 7;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.bezierCurveTo(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y);
    ctx.stroke();

    ctx.strokeStyle = isMerge ? hexAlpha(colA, 0.85) : pal.hairlineStrong;
    ctx.lineWidth = isMerge ? 1.8 : 1.4;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.bezierCurveTo(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y);
    ctx.stroke();

    drawArrowhead(ctx, p3.x + 8, p3.y, isMerge ? colA : colB);

    const u = (simTime * 0.48 + idx * 0.19) % 1;
    const pt = cubicPoint(p0, p1, p2, p3, u);
    ctx.fillStyle = colA;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4.2, 0, Math.PI * 2);
    ctx.fill();
  });

  // Autoregressive feedback arc: Depthformer -> Temporal Decoder
  const dec = findFlowStage('temp-dec');
  const dep = findFlowStage('depthformer');
  const fx1 = dep.x + dep.w * 0.46;
  const fy1 = dep.y + dep.h + 4;
  const fx2 = dec.x + dec.w * 0.30;
  const fy2 = dec.y + dec.h + 4;
  const loopY = fy1 + 72;
  const selfBypassed = ablation && !ablation.decSelfAttn;

  ctx.strokeStyle = hexAlpha(pal.depth, selfBypassed ? 0.3 : 0.65);
  ctx.lineWidth = 1.8;
  ctx.setLineDash(selfBypassed ? [4, 7] : [6, 5]);
  ctx.beginPath();
  ctx.moveTo(fx1, fy1);
  ctx.quadraticCurveTo((fx1 + fx2) / 2, loopY + 30, fx2, fy2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = hexAlpha(pal.depth, selfBypassed ? 0.35 : 1);
  ctx.beginPath();
  ctx.moveTo(fx2, fy2);
  ctx.lineTo(fx2 - 5, fy2 + 9);
  ctx.lineTo(fx2 + 5, fy2 + 9);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = selfBypassed ? pal.inkMuted : pal.depth;
  ctx.font = '600 12.5px Inter, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    selfBypassed
      ? '↩ Decoder Self-Attention bypassed (y = x) — band ignores its own recent notes'
      : `↩ Feedback loop: the AI band remembers the ${ablation ? ablation.codebooks : '8–12'} sound IDs it just chose when planning the next 40 ms`,
    (fx1 + fx2) / 2,
    loopY + 18,
  );
  ctx.textAlign = 'left';
}

/** Pass 3: crisp pill labels rendered AFTER all cards so they are never covered by any box. */
export function drawFlowEdgeLabels(ctx, pal, zoom, ablation) {
  FLOW_EDGES.forEach((edge) => {
    const { bypassed, label } = getEdgeState(edge, ablation);
    const isMerge = edge.kind.startsWith('merge');
    if (!isMerge && !bypassed && zoom < 0.52) return;

    const { a, p0, p1, p2, p3 } = getEdgeGeometry(edge);
    const colA = bypassed ? pal.depth : pal[a.roleKey];
    const gapW = p3.x - p0.x;
    if (gapW < 42) return;

    const mid = cubicPoint(p0, p1, p2, p3, 0.5);
    const lx = (p0.x + p3.x) / 2;
    const ly = edge.kind === 'merge-top'
      ? mid.y - 24
      : edge.kind === 'merge-bottom'
        ? mid.y + 26
        : mid.y - 20;

    ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
    const maxPillTextW = Math.max(36, gapW - 14);
    const tw = Math.min(ctx.measureText(label).width, maxPillTextW);
    const pw = tw + 14;
    const ph = 20;

    ctx.fillStyle = bypassed ? hexAlpha(pal.depth, pal.isDark ? 0.2 : 0.12) : pal.sunken;
    ctx.strokeStyle = hexAlpha(colA, bypassed ? 0.9 : 0.65);
    ctx.lineWidth = bypassed ? 1.5 : 1.2;
    ctx.beginPath();
    ctx.roundRect(lx - pw / 2, ly - ph / 2, pw, ph, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = colA;
    ctx.textAlign = 'center';
    ctx.fillText(label, lx, ly + 4, maxPillTextW);
    ctx.textAlign = 'left';
  });
}

/** Pass 2: guitarist.tools Studio card shell with embedded plain-English description under title. */
export function drawStageShell(ctx, st, isSelected, pal, ablation) {
  const accent = pal[st.roleKey];
  const pad = 18;
  const innerW = st.w - pad * 2;
  const chip = getStageStatusChip(st, ablation);
  const isWarnChip = chip && chip.tone === 'warn';

  ctx.save();
  ctx.shadowColor = pal.isDark ? 'rgba(0, 0, 0, 0.34)' : 'rgba(9, 9, 11, 0.08)';
  ctx.shadowBlur = isSelected ? 22 : 10;
  ctx.shadowOffsetY = isSelected ? 6 : 2;
  ctx.fillStyle = pal.surface;
  ctx.beginPath();
  ctx.roundRect(st.x, st.y, st.w, st.h, 8);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = isSelected ? accent : isWarnChip ? hexAlpha(pal.depth, 0.72) : pal.hairline;
  ctx.lineWidth = isSelected ? 1.8 : isWarnChip ? 1.5 : 1;
  if (isWarnChip && !isSelected) ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.roundRect(st.x, st.y, st.w, st.h, 8);
  ctx.stroke();
  ctx.restore();

  // Top accent hairline rule
  ctx.fillStyle = isWarnChip ? pal.depth : accent;
  ctx.beginPath();
  ctx.roundRect(st.x + 1, st.y + 1, st.w - 2, 3, [7, 7, 0, 0]);
  ctx.fill();

  // Stage badge + fitted title + optional live bypass/ablation chip
  ctx.font = '600 10.5px "JetBrains Mono", ui-monospace, monospace';
  const badgeW = ctx.measureText(st.num).width + 12;
  ctx.fillStyle = hexAlpha(accent, pal.isDark ? 0.16 : 0.12);
  ctx.beginPath();
  ctx.roundRect(st.x + pad, st.y + 14, badgeW, 19, 4);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.fillText(st.num, st.x + pad + 6, st.y + 27);

  let chipSpace = 0;
  if (chip) {
    ctx.font = '700 10px "JetBrains Mono", ui-monospace, monospace';
    const cw = ctx.measureText(chip.text).width + 12;
    const cx = st.x + st.w - pad - cw;
    const cCol = chip.tone === 'warn' ? pal.depth : pal.inkSub;
    ctx.fillStyle = hexAlpha(cCol, pal.isDark ? 0.18 : 0.12);
    ctx.strokeStyle = hexAlpha(cCol, 0.55);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(cx, st.y + 14, cw, 19, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = cCol;
    ctx.fillText(chip.text, cx + 6, st.y + 27);
    chipSpace = cw + 8;
  }

  ctx.fillStyle = pal.ink;
  ctx.font = '600 15px Inter, -apple-system, sans-serif';
  drawFittedText(ctx, st.title, st.x + pad + badgeW + 8, st.y + 28.5, innerW - badgeW - 8 - chipSpace);

  // Short data transformation subtitle
  ctx.fillStyle = accent;
  ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
  drawFittedText(ctx, st.shape, st.x + pad, st.y + 49, innerW);

  // Human-readable description right beneath the title (always visible!)
  ctx.fillStyle = pal.inkSub;
  ctx.font = '400 12px Inter, -apple-system, sans-serif';
  drawWrappedText(ctx, st.desc, st.x + pad, st.y + 70, innerW, 16.5, 3);

  // Clean header separator hairline
  const divY = st.y + st.headerH;
  ctx.strokeStyle = pal.hairline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(st.x + pad, divY);
  ctx.lineTo(st.x + st.w - pad, divY);
  ctx.stroke();
}
