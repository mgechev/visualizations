/**
 * Interactive plain-English canvas visualizers for foundational concepts:
 * 1. stft-explained: Air Pressure (PCM) -> 960-pt Hann Window -> Causal STFT Frequencies
 * 2. latent-quantize: Latent Vector ("Musical Fingerprint") & Two Types of Quantization
 * 3. layer-roles: Purpose of Every Layer Stack (Encoder vs Temporal Decoder vs Depthformer)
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

function drawWaveTrace(ctx, x0, midY, width, amp, applyHann) {
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i <= 80; i++) {
    const t = i / 80;
    const hann = applyHann ? 0.5 * (1 - Math.cos(Math.PI * 2 * t)) : 1;
    const y = midY - Math.sin(t * Math.PI * 10) * Math.cos(t * Math.PI * 3) * amp * hann;
    const x = x0 + t * width;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

export function drawStftExplained(ctx, w, h, ctrl) {
  resetBg(ctx, w, h);
  const mode = ctrl.mode || 'stft';

  if (mode === 'pcm') {
    ctx.font = FONT_MD;
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('1. AIR-PRESSURE READINGS (48,000 SAMPLES/SEC = 1,920 IN 40 MS)', 14, 20);
    box(ctx, 14, 34, w - 28, 134, 'rgba(56,189,248,0.45)');
    const midY = 102;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.moveTo(24, midY);
    ctx.lineTo(w - 24, midY);
    ctx.stroke();
    drawWaveTrace(ctx, 24, midY, w - 48, 44, false);
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const x = 24 + t * (w - 48);
      const y = midY - Math.sin(t * Math.PI * 10) * Math.cos(t * Math.PI * 3) * 44;
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = FONT_SM;
    ctx.fillStyle = '#34d399';
    ctx.fillText('+1.0 (Air pushed in)', 24, 50);
    ctx.fillStyle = '#fb7185';
    ctx.fillText('-1.0 (Air pulled out)', 24, 158);
    ctx.fillStyle = '#8c8c9c';
    ctx.fillText('Gold dots = discrete PCM numbers recorded by your mic. Raw squiggles hide which notes you played.', 14, h - 10);
    return;
  }

  if (mode === 'hann') {
    ctx.font = FONT_MD;
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('2. 960-PT HANN WINDOW: SMOOTH FADE-IN / FADE-OUT AVOIDS CLICKS', 14, 20);
    box(ctx, 14, 34, w - 28, 134, 'rgba(251,191,36,0.45)');
    const midY = 104;
    // Hann bell envelope
    ctx.strokeStyle = '#fbbf24';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i <= 80; i++) {
      const t = i / 80;
      const hann = 0.5 * (1 - Math.cos(Math.PI * 2 * t));
      const x = 24 + t * (w - 48);
      const y = midY - hann * 48;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    drawWaveTrace(ctx, 24, midY, w - 48, 44, true);
    ctx.font = FONT_SM;
    ctx.fillStyle = '#fde68a';
    ctx.fillText('Hann Bell Curve (960 samples = 20 ms)', 24, 52);
    ctx.fillStyle = '#8c8c9c';
    ctx.fillText('Multiplying by a smooth bell tapers both ends to 0 so sharp slice edges don’t add fake buzz.', 14, h - 10);
    return;
  }

  ctx.font = FONT_MD;
  ctx.fillStyle = '#34d399';
  ctx.fillText('3. CAUSAL STFT: PAST/NOW ONLY (NO FUTURE!) → 480 FREQUENCY BARS', 14, 20);
  // Left: Causal timeline
  box(ctx, 14, 34, 232, 134, 'rgba(56,189,248,0.45)');
  ctx.fillStyle = 'rgba(52,211,153,0.12)';
  ctx.fillRect(16, 36, 152, 130);
  ctx.fillStyle = 'rgba(248,113,113,0.14)';
  ctx.fillRect(168, 36, 76, 130);
  ctx.strokeStyle = '#f87171';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(168, 36);
  ctx.lineTo(168, 166);
  ctx.stroke();
  drawWaveTrace(ctx, 22, 108, 140, 32, true);
  ctx.font = FONT_SM;
  ctx.fillStyle = '#34d399';
  ctx.fillText('PAST + NOW ✓', 24, 52);
  ctx.fillStyle = '#f87171';
  ctx.fillText('FUTURE ✕', 176, 52);
  ctx.fillText('(blocked)', 176, 66);

  // Right: 480 Frequency Bins equalizer
  box(ctx, 266, 34, w - 280, 134, 'rgba(122,133,255,0.5)');
  ctx.fillStyle = '#a5b4fc';
  ctx.fillText('Equalizer View (480 Freq Bins):', 276, 52);
  const peaks = [0.2, 0.88, 0.3, 0.72, 0.22, 0.64, 0.45, 0.28, 0.18, 0.12];
  const labels = ['A2', 'A3', '', 'C4', '', 'E4', 'G4', 'Hi', '', 'Air'];
  const bw = (w - 304) / peaks.length;
  peaks.forEach((p, i) => {
    const bh = p * 78;
    const x = 276 + i * bw;
    ctx.fillStyle = p > 0.55 ? '#34d399' : '#7a85ff';
    ctx.fillRect(x + 2, 146 - bh, bw - 5, bh);
    if (labels[i]) {
      ctx.fillStyle = '#e4e4e7';
      ctx.fillText(labels[i], x + 4, 160);
    }
  });
  ctx.fillStyle = '#8c8c9c';
  ctx.fillText('Now the chord notes (A, C, E, G) jump right off the page! "Causal" ensures zero future lag.', 14, h - 10);
}

export function drawLatentQuantize(ctx, w, h, ctrl) {
  resetBg(ctx, w, h);
  const mode = ctrl.mode || 'latent';

  if (mode === 'latent') {
    ctx.font = FONT_MD;
    ctx.fillStyle = '#a78bfa';
    ctx.fillText('WHAT IS A LATENT VECTOR? A COMPACT 256-NUMBER "MUSICAL FINGERPRINT"', 14, 20);
    box(ctx, 14, 38, 136, 126, 'rgba(56,189,248,0.45)');
    ctx.fillStyle = '#7dd3fc';
    ctx.font = FONT_SM;
    ctx.fillText('Raw Audio Frame', 24, 58);
    ctx.fillStyle = '#e4e4e7';
    ctx.fillText('3,840 floats', 24, 76);
    ctx.fillStyle = '#8c8c9c';
    ctx.fillText('Noisy squiggles,', 24, 102);
    ctx.fillText('hard to compare', 24, 116);
    ctx.fillText('directly.', 24, 130);

    // Funnel arrow
    ctx.fillStyle = '#a78bfa';
    ctx.fillText('7× CNN →', 158, 102);

    box(ctx, 218, 38, w - 232, 126, '#a78bfa', 'rgba(167,139,250,0.12)');
    ctx.fillStyle = '#c4b5fd';
    ctx.font = FONT_MD;
    ctx.fillText('Latent Vector z (256 numbers)', 230, 60);
    ctx.font = FONT_SM;
    const dims = [
      ['dim 0: +0.84', 'Bass / Warmth', 0.84],
      ['dim 1: -0.62', 'Minor Chord', 0.62],
      ['dim 2: +0.91', 'Pick Attack', 0.91],
      ['dim 3..255', 'Timbre & Stereo', 0.54],
    ];
    dims.forEach(([num, desc, v], i) => {
      const y = 76 + i * 21;
      ctx.fillStyle = '#fde68a';
      ctx.fillText(num, 230, y + 10);
      ctx.fillStyle = '#7a85ff';
      ctx.fillRect(322, y + 2, v * 84, 10);
      ctx.fillStyle = '#e4e4e7';
      ctx.fillText(desc, 414, y + 10);
    });
    ctx.fillStyle = '#8c8c9c';
    ctx.fillText('"Latent" = hidden coordinates learned by the model so similar sounds sit nearby.', 14, h - 10);
    return;
  }

  if (mode === 'audio-q') {
    ctx.font = FONT_MD;
    ctx.fillStyle = '#34d399';
    ctx.fillText('QUANTIZING AUDIO: SNAPPING A SMOOTH FINGERPRINT TO A DICTIONARY ID', 14, 20);
    box(ctx, 14, 38, 224, 126, '#38bdf8');
    ctx.fillStyle = '#7dd3fc';
    ctx.font = FONT_SM;
    ctx.fillText('Smooth 256-d Fingerprint z:', 24, 56);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(128, 108, 7, 0, Math.PI * 2);
    ctx.fill();
    const entries = [
      ['#104', 56, 82, false],
      ['#412 (CLOSEST!)', 142, 98, true],
      ['#788', 74, 140, false],
      ['#901', 186, 138, false],
    ];
    entries.forEach(([id, ex, ey, win]) => {
      ctx.fillStyle = win ? '#34d399' : '#64748b';
      ctx.beginPath();
      ctx.arc(ex, ey, win ? 5.5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillText(id, ex + 8, ey + 3);
    });
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(128, 108);
    ctx.lineTo(142, 98);
    ctx.stroke();

    box(ctx, 256, 38, w - 270, 126, '#34d399', 'rgba(52,211,153,0.1)');
    ctx.fillStyle = '#34d399';
    ctx.font = FONT_MD;
    ctx.fillText('Why quantize to IDs?', 268, 62);
    ctx.font = FONT_SM;
    ctx.fillStyle = '#f4f4f5';
    ctx.fillText('Transformers work like LLMs:', 268, 86);
    ctx.fillText('they predict discrete token IDs', 268, 102);
    ctx.fillText('from a vocabulary (0..1023),', 268, 118);
    ctx.fillText('just like words in a sentence!', 268, 134);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('Result: z  →  Token #412', 268, 154);

    ctx.fillStyle = '#8c8c9c';
    ctx.fillText('RVQ repeats this 8–12 times on the leftover error so audio stays crisp 48 kHz stereo.', 14, h - 10);
    return;
  }

  ctx.font = FONT_MD;
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('TWO DIFFERENT USES OF "QUANTIZE" IN MRT3 (DON’T CONFUSE THEM!)', 14, 20);
  box(ctx, 14, 38, 266, 128, '#34d399');
  ctx.fillStyle = '#34d399';
  ctx.font = FONT_MD;
  ctx.fillText('1. Audio Token Quantize (RVQ)', 24, 60);
  ctx.font = FONT_SM;
  ctx.fillStyle = '#e4e4e7';
  ctx.fillText('WHAT: Turns audio into 8–12 IDs', 24, 84);
  ctx.fillText('WHY: So Transformer predicts', 24, 102);
  ctx.fillText('     sound like language words', 24, 116);
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText('PRECISION: Always clean FP32!', 24, 146);

  box(ctx, 296, 38, w - 310, 128, '#7a85ff');
  ctx.fillStyle = '#939cff';
  ctx.font = FONT_MD;
  ctx.fillText('2. Weight Quantize (4–8 bit)', 306, 60);
  ctx.font = FONT_SM;
  ctx.fillStyle = '#e4e4e7';
  ctx.fillText('WHAT: Packs 2.36B weights', 306, 84);
  ctx.fillText('WHY: Shrinks 4.7 GB → 1.5–2.7 GB', 306, 102);
  ctx.fillText('     to beat 40 ms on Mac RAM', 306, 116);
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('AUDIO QUALITY: Still 48 kHz!', 306, 146);

  ctx.fillStyle = '#8c8c9c';
  ctx.fillText('Both snap continuous numbers to discrete grids — one creates sound words, the other speeds up RAM.', 14, h - 10);
}

export function drawLayerRoles(ctx, w, h, ctrl) {
  resetBg(ctx, w, h);
  const stacks = {
    encoder: {
      title: 'STREAMING ENCODER (10 LAYERS) — THE "ACTIVE LISTENER"',
      color: '#818cf8',
      goal: 'Reads YOUR live guitar + text prompt → understands chords, key & 20 s groove',
      bands: [
        ['Layers L0–L2 (Bottom)', 'Hear individual notes, pick transients & immediate beat hits'],
        ['Layers L3–L6 (Middle)', 'Combine recent frames into chords, tempo grid & rhythmic feel'],
        ['Layers L7–L9 (Top)', 'Track full 4-bar progressions & energy across ~20 seconds'],
      ],
    },
    temporal: {
      title: 'TEMPORAL DECODER (10 LAYERS) — THE "AI BAND COMPOSER"',
      color: '#a78bfa',
      goal: 'Listens to YOUR Encoder + its OWN past band audio → plans NEXT 40 ms',
      bands: [
        ['Layers L0–L2 (Groove)', 'Lock drum & bass timing to your strum and the previous 40 ms beat'],
        ['Layers L3–L6 (Harmony)', 'Cross-attend to your guitar to choose matching bass notes & chords'],
        ['Layers L7–L9 (Plan)', 'Output one rich 3,072-number musical plan for the next 40 ms slice'],
      ],
    },
    depth: {
      title: 'DEPTHFORMER (6 LAYERS) — THE "SOUND DETAIL PAINTER"',
      color: '#fb7185',
      goal: 'Unpacks the Composer’s single plan into 8–12 RVQ sound IDs coarse-to-fine',
      bands: [
        ['Steps q0–q2 (Skeleton)', 'Picks bass pitch, kick punch, snare crack & core chord notes'],
        ['Steps q3–q7 (Body)', 'Fills in instrument tone, pluck attack & stereo warmth matching q0–q2'],
        ['Steps q8–q11 (Air)', 'Adds ultra-high cymbal shimmer (skipped in 8-bit Compact for speed!)'],
      ],
    },
  };
  const active = stacks[ctrl.mode] || stacks.temporal;

  ctx.font = FONT_MD;
  ctx.fillStyle = active.color;
  ctx.fillText(active.title, 14, 20);
  ctx.font = FONT_SM;
  ctx.fillStyle = '#e4e4e7';
  ctx.fillText(`Job: ${active.goal}`, 14, 38);

  active.bands.forEach(([band, desc], idx) => {
    const y = 52 + idx * 44;
    box(ctx, 14, y, w - 28, 36, active.color, 'rgba(255,255,255,0.03)');
    ctx.fillStyle = active.color;
    ctx.font = FONT_SM;
    ctx.fillText(band, 24, y + 14);
    ctx.fillStyle = '#f4f4f5';
    ctx.fillText(desc, 24, y + 29);
  });

  ctx.fillStyle = '#8c8c9c';
  ctx.fillText('Why stack layers? Early layers handle fine local details; deeper layers handle big-picture music.', 14, h - 8);
}
