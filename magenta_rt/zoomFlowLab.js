import { FLOW_STAGES, WORLD_WIDTH, WORLD_HEIGHT, findFlowStage } from './zoomFlowLayout.js?v=5';
import { getVizPalette } from './vizPalette.js?v=5';
import { drawStudioGrid, drawFlowTracks, drawFlowEdgeLabels, drawStageShell } from './zoomFlowChrome.js?v=8';
import { drawStageMacroStory } from './zoomFlowMacro.js?v=8';
import {
  drawMusicCoCaStage,
  drawWaveInStage,
  drawSpectroStreamEncStage,
  drawConcatFuseStage,
  drawStreamingEncoderStage,
} from './zoomFlowDrawersEarly.js?v=8';
import {
  drawTemporalDecoderStage,
  drawDepthformerStage,
  drawSpectroStreamDecStage,
} from './zoomFlowDrawersLate.js?v=8';
import { buildFrameSnapshot } from './dataFlowModel.js?v=8';
import { DEFAULT_ABLATION } from './ablationState.js?v=8';
import { createAblationAudioEngine } from './ablationAudio.js?v=8';
import { createAblationConsole } from './ablationConsole.js?v=8';

const STAGE_DRAWERS = {
  musiccoca: drawMusicCoCaStage,
  'wave-in': drawWaveInStage,
  'ss-enc': drawSpectroStreamEncStage,
  'concat-fuse': drawConcatFuseStage,
  'stream-enc': drawStreamingEncoderStage,
  'temp-dec': drawTemporalDecoderStage,
  depthformer: drawDepthformerStage,
  'ss-dec': drawSpectroStreamDecStage,
};

/**
 * Interactive 2D Semantic-Zoom Pipeline Explorer styled with guitarist.tools Studio tokens.
 * Clean full-bleed canvas (click any stage to zoom in, click background to fit overview,
 * scroll/pinch to zoom, drag to pan) paired with the docked Live Audio & Ablation Console.
 */
export function createZoomFlowLab({ container }) {
  const state = {
    variant: null,
    presetId: 'classic_rock_em',
    ablation: { ...DEFAULT_ABLATION },
    focusedStageId: null,
    playing: true,
    camX: WORLD_WIDTH / 2,
    camY: WORLD_HEIGHT / 2,
    zoom: 0.4,
    goal: null,
    rafId: null,
    simTime: 0,
    lastTs: 0,
  };

  let canvas = null;
  let ctx = null;
  let ablationConsole = null;
  const audioEngine = createAblationAudioEngine({
    onStateChange: () => {
      if (ablationConsole) ablationConsole.render();
    },
  });
  let dragging = false;
  let dragStart = { x: 0, y: 0, camX: 0, camY: 0 };
  let movedPx = 0;

  function computeFitTransform() {
    if (!canvas) return { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2, z: 0.4 };
    const rect = canvas.getBoundingClientRect();
    const z = Math.min((rect.width - 40) / WORLD_WIDTH, (rect.height - 36) / WORLD_HEIGHT);
    return { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 + 4, z: Math.max(0.22, Math.min(1.05, z)) };
  }

  function flyToFit() {
    state.focusedStageId = null;
    state.goal = computeFitTransform();
  }

  function flyToStage(stageId) {
    const st = findFlowStage(stageId);
    state.focusedStageId = st.id;
    const rect = canvas ? canvas.getBoundingClientRect() : { width: 1200, height: 680 };
    const z = Math.min((rect.width * 0.7) / st.w, (rect.height * 0.84) / st.h);
    state.goal = { x: st.x + st.w / 2, y: st.y + st.h / 2, z: Math.max(0.88, Math.min(1.45, z)) };
  }

  function screenToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left - rect.width / 2;
    const sy = clientY - rect.top - rect.height / 2;
    return { x: state.camX + sx / state.zoom, y: state.camY + sy / state.zoom };
  }

  function stepCameraGoal(dt) {
    if (!state.goal) return;
    const k = 1 - Math.exp(-8 * dt);
    state.camX += (state.goal.x - state.camX) * k;
    state.camY += (state.goal.y - state.camY) * k;
    state.zoom += (state.goal.z - state.zoom) * k;
    if (
      Math.abs(state.goal.x - state.camX) < 0.8 &&
      Math.abs(state.goal.y - state.camY) < 0.8 &&
      Math.abs(state.goal.z - state.zoom) < 0.004
    ) {
      state.camX = state.goal.x;
      state.camY = state.goal.y;
      state.zoom = state.goal.z;
      state.goal = null;
    }
  }

  function drawFrame(ts) {
    state.rafId = requestAnimationFrame(drawFrame);
    if (!canvas || !ctx) return;

    const dt = state.lastTs ? Math.min(0.05, (ts - state.lastTs) / 1000) : 0.016;
    state.lastTs = ts;
    if (state.playing) state.simTime += dt;
    stepCameraGoal(dt);

    const rect = canvas.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(rect.width * dpr);
    const ph = Math.round(rect.height * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }

    const pal = getVizPalette();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, rect.width, rect.height);

    ctx.save();
    ctx.translate(rect.width / 2, rect.height / 2);
    ctx.scale(state.zoom, state.zoom);
    ctx.translate(-state.camX, -state.camY);

    drawStudioGrid(ctx, pal);
    drawFlowTracks(ctx, state.simTime, pal, state.ablation);

    const snap = buildFrameSnapshot(state.presetId, state.variant);
    const detail = Math.max(0, Math.min(1, (state.zoom - 0.62) / 0.28));
    const macroAlpha = Math.max(0, Math.min(1, (0.76 - state.zoom) / 0.16));
    const deepAlpha = Math.max(0, Math.min(1, (state.zoom - 0.66) / 0.18));

    for (const st of FLOW_STAGES) {
      drawStageShell(ctx, st, st.id === state.focusedStageId, pal, state.ablation);

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(st.x + 1, st.y + st.headerH, st.w - 2, st.h - st.headerH - 1, [0, 0, 7, 7]);
      ctx.clip();

      if (macroAlpha > 0.02) {
        ctx.save();
        ctx.globalAlpha = macroAlpha;
        drawStageMacroStory(ctx, st, snap, state.simTime, pal, state.ablation);
        ctx.restore();
      }
      if (deepAlpha > 0.02) {
        const drawer = STAGE_DRAWERS[st.id];
        if (drawer) {
          ctx.save();
          ctx.globalAlpha = deepAlpha;
          drawer(ctx, st, snap, detail, state.simTime, pal, state.ablation);
          ctx.restore();
        }
      }
      ctx.restore();
    }

    drawFlowEdgeLabels(ctx, pal, state.zoom, state.ablation);
    ctx.restore();
  }

  function wireCanvasEvents() {
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      state.goal = null;
      const before = screenToWorld(e.clientX, e.clientY);
      const factor = Math.exp(-e.deltaY * 0.0014);
      state.zoom = Math.max(0.22, Math.min(2.2, state.zoom * factor));
      const after = screenToWorld(e.clientX, e.clientY);
      state.camX += before.x - after.x;
      state.camY += before.y - after.y;
    }, { passive: false });

    canvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      movedPx = 0;
      state.goal = null;
      dragStart = { x: e.clientX, y: e.clientY, camX: state.camX, camY: state.camY };
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = 'grabbing';
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      movedPx = Math.hypot(dx, dy);
      state.camX = dragStart.camX - dx / state.zoom;
      state.camY = dragStart.camY - dy / state.zoom;
    });

    canvas.addEventListener('pointerup', (e) => {
      dragging = false;
      canvas.style.cursor = 'grab';
      if (movedPx < 6) {
        const pt = screenToWorld(e.clientX, e.clientY);
        const hit = FLOW_STAGES.find((s) => pt.x >= s.x && pt.x <= s.x + s.w && pt.y >= s.y && pt.y <= s.y + s.h);
        if (hit) flyToStage(hit.id);
        else if (state.focusedStageId || state.zoom > 0.65) flyToFit();
      }
    });
  }

  function render() {
    container.innerHTML = `
      <div class="zf-shell">
        <div class="zf-canvas-stage">
          <canvas id="zf-canvas" class="zf-canvas" aria-label="Zoomable Magenta RealTime 3 architecture flow"></canvas>
        </div>

        <section id="zf-ablation-host" class="ab-host" aria-label="Live Audio and Architecture Ablation Console"></section>
      </div>
    `;

    canvas = container.querySelector('#zf-canvas');
    ctx = canvas.getContext('2d');
    wireCanvasEvents();

    const ablationHost = container.querySelector('#zf-ablation-host');
    ablationConsole = createAblationConsole({
      container: ablationHost,
      audioEngine,
      onAblationChange: (next) => {
        state.ablation = next;
      },
      onFocusStage: (stageId) => flyToStage(stageId),
    });

    const fit = computeFitTransform();
    state.camX = fit.x;
    state.camY = fit.y;
    state.zoom = fit.z;
    startAnimation();
  }

  function startAnimation() {
    stopAnimation();
    state.lastTs = 0;
    state.rafId = requestAnimationFrame(drawFrame);
  }

  function stopAnimation() {
    if (state.rafId !== null) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
  }

  function setState(patch) {
    const prevVariantId = state.variant?.id;
    Object.assign(state, patch);
    if (patch.variant && patch.variant.id !== prevVariantId && patch.variant.activeCodebooks) {
      state.ablation = { ...state.ablation, codebooks: patch.variant.activeCodebooks };
      audioEngine.setAblation(state.ablation);
      if (ablationConsole) ablationConsole.syncFromExternal({ codebooks: patch.variant.activeCodebooks });
    }
    if (!canvas) render();
    else startAnimation();
  }

  return { setState, stopAnimation, stopAudio: () => audioEngine.stop() };
}
