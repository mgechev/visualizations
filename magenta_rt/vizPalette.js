/**
 * Theme-aware palette ported directly from guitarist.tools Studio preset
 * (canvas #22282c, panel #2a3136, teal accent #64dfcc) with Alabaster Light fallback,
 * plus safe canvas typography helpers that prevent text from overflowing any box.
 */

export function getVizPalette() {
  const isLight = document.documentElement.dataset.theme === 'light';
  if (isLight) {
    return {
      isDark: false,
      bg: '#fafafa',
      gridDot: 'rgba(9, 9, 11, 0.08)',
      surface: '#ffffff',
      surfaceAlt: '#f6f6f8',
      sunken: '#efeff2',
      hairline: 'rgba(9, 9, 11, 0.11)',
      hairlineStrong: 'rgba(9, 9, 11, 0.22)',
      ink: '#09090b',
      inkSub: '#52525b',
      inkMuted: '#565660',
      audio: '#0369a1',
      audioWash: 'rgba(3, 105, 161, 0.10)',
      style: '#6d28d9',
      styleWash: 'rgba(109, 40, 217, 0.09)',
      encoder: '#4537ba',
      encoderWash: 'rgba(69, 55, 186, 0.10)',
      attn: '#b45309',
      attnWash: 'rgba(180, 83, 9, 0.11)',
      depth: '#be185d',
      depthWash: 'rgba(190, 24, 93, 0.09)',
      output: '#006158',
      outputWash: 'rgba(0, 97, 88, 0.10)',
      ribbon: 'rgba(9, 9, 11, 0.12)',
    };
  }

  return {
    isDark: true,
    bg: '#22282c',
    gridDot: 'rgba(224, 241, 246, 0.08)',
    surface: '#2a3136',
    surfaceAlt: '#333b40',
    sunken: '#1a2024',
    hairline: 'rgba(224, 241, 246, 0.14)',
    hairlineStrong: 'rgba(224, 241, 246, 0.28)',
    ink: '#eef4f5',
    inkSub: '#c3cfd3',
    inkMuted: '#acbabf',
    audio: '#7fd4ff',
    audioWash: 'rgba(127, 212, 255, 0.13)',
    style: '#d2aaff',
    styleWash: 'rgba(210, 170, 255, 0.13)',
    encoder: '#aeb6ff',
    encoderWash: 'rgba(174, 182, 255, 0.13)',
    attn: '#ffdc70',
    attnWash: 'rgba(255, 220, 112, 0.13)',
    depth: '#ffb484',
    depthWash: 'rgba(255, 180, 132, 0.13)',
    output: '#64dfcc',
    outputWash: 'rgba(100, 223, 204, 0.14)',
    ribbon: 'rgba(224, 241, 246, 0.14)',
  };
}

/**
 * Draws single-line text clamped cleanly inside maxW with ellipsis if needed.
 */
export function drawFittedText(ctx, text, x, y, maxW) {
  if (maxW <= 0) return;
  if (ctx.measureText(text).width <= maxW) {
    ctx.fillText(text, x, y);
    return;
  }
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxW) {
    out = out.slice(0, -1);
  }
  ctx.fillText(`${out}…`, x, y);
}

/**
 * Wraps text strictly inside maxW (up to maxLines) and returns the final baseline y.
 */
export function drawWrappedText(ctx, text, x, y, maxW, lineH, maxLines = 4) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);

  lines.forEach((ln, idx) => {
    const isLast = idx === lines.length - 1;
    if (isLast) drawFittedText(ctx, ln, x, y + idx * lineH, maxW);
    else ctx.fillText(ln, x, y + idx * lineH);
  });
  return y + Math.max(0, lines.length - 1) * lineH;
}

/**
 * Draws a compact vertical heatmap strip representing a multi-number vector.
 */
export function drawVectorColumn(ctx, x, y, w, h, values, accentHex, pal) {
  const count = values.length;
  const ch = h / count;
  ctx.fillStyle = pal.sunken;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();

  for (let i = 0; i < count; i++) {
    const v = Math.max(-1, Math.min(1, values[i]));
    const mag = Math.abs(v);
    ctx.fillStyle =
      v >= 0
        ? hexAlpha(accentHex, 0.2 + mag * 0.75)
        : hexAlpha(pal.output, 0.16 + mag * 0.65);
    ctx.fillRect(x + 2, y + 2 + i * ch, w - 4, Math.max(2, ch - 1.5));
  }

  ctx.strokeStyle = pal.hairlineStrong;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.stroke();
}

export function hexAlpha(hex, alpha) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(2)})`;
}
