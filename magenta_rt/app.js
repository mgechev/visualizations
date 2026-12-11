import {
  MODEL_VARIANTS,
  VARIANT_ORDER,
  STAGES,
  FRAME_TRACE_STEPS,
  LAYER_BLUEPRINTS,
} from './modelData.js';
import { createMrt3Scene } from './scene3d.js';
import { createIntuitionLab } from './intuitionLab.js';
import { createMatrixLab } from './matrixLab.js';
import { createCodebookLab } from './codebookLab.js';
import { CONCEPTS, CONCEPT_ORDER, STAGE_CONCEPTS, renderConceptPills } from './concepts.js';

const BUDGET_STAGES = [
  { id: 'ss-encoder', label: 'SS Enc', color: '#38bdf8' },
  { id: 'musiccoca', label: 'Cond', color: '#c084fc' },
  { id: 'encoder', label: 'Encoder 10L', color: '#7a85ff' },
  { id: 'cross-attn', label: 'X-Attn', color: '#fbbf24' },
  { id: 'temporal-decoder', label: 'Temporal 10L', color: '#939cff' },
  { id: 'depthformer', label: 'Depthformer', color: '#f87171' },
  { id: 'ss-decoder', label: 'SS Dec', color: '#34d399' },
];

const appState = {
  mode: '3d', // '3d' | 'matrix' | 'codebooks'
  variantId: 'q8_cb8',
  selectedStageId: 'overview',
  selectedLayerIdx: null,
  selectedCodebookIdx: null,
  traceStepIdx: 0,
  tracePlaying: false,
  traceTimer: null,
  scenePlaying: true,
  labelsVisible: true,
  breadcrumb: null,
};

// DOM references
const breadcrumbEl = document.getElementById('breadcrumb');
const variantSelect = document.getElementById('variant-select');
const latencyPill = document.getElementById('top-latency-pill');
const hud3d = document.getElementById('hud-3d');
const zoomLodPill = document.getElementById('zoom-lod-pill');
const zoomLodText = document.getElementById('zoom-lod-text');
const microMatrixBar = document.getElementById('micro-matrix-bar');
const intuitionOverlay = document.getElementById('intuition-overlay');
const matrixOverlay = document.getElementById('matrix-overlay');
const codebooksOverlay = document.getElementById('codebooks-overlay');
const conceptBackdrop = document.getElementById('concept-backdrop');
const conceptDrawer = document.getElementById('concept-drawer');

const inspectorEl = document.getElementById('inspector-3d');
const stageJumpGrid = document.getElementById('stage-jump-grid');
const flowStepsStrip = document.getElementById('flow-steps-strip');
const flowStepTitle = document.getElementById('flow-step-title');
const flowStepTensor = document.getElementById('flow-step-tensor');
const flowStepOp = document.getElementById('flow-step-op');
const budgetBarWrap = document.getElementById('budget-bar-wrap');
const budgetCaption = document.getElementById('budget-caption');

function currentVariant() {
  return MODEL_VARIANTS[appState.variantId] || MODEL_VARIANTS.q8_cb8;
}

// Initialize 3D Scene with Semantic Zoom LOD callback
const scene3d = createMrt3Scene({
  canvasHost: document.getElementById('canvas-container'),
  labelsLayer: document.getElementById('labels-layer'),
  onSelect: (meta, fly) => {
    select3DTarget(meta.stageId, meta.layerIdx ?? null, meta.codebookIdx ?? null, fly);
  },
  onDrill: (meta) => {
    drillFromTarget(meta);
  },
  onZoomChange: ({ tier, layerLabel, matrixChoices, activeMatrixIdx }) => {
    zoomLodPill.className = `zoom-lod-pill tier-${tier}`;
    if (tier === 'micro') {
      zoomLodText.textContent = `Micro Zoom · ${layerLabel} — Live Numbers & y = x · Wᵀ Multiplication`;
      if (matrixChoices) {
        microMatrixBar.classList.remove('hidden');
        microMatrixBar.innerHTML = matrixChoices
          .map(
            ([lbl], idx) =>
              `<button class="micro-mat-btn ${idx === activeMatrixIdx ? 'active' : ''}" data-mmat="${idx}" type="button">${lbl}</button>`,
          )
          .join('');
        microMatrixBar.querySelectorAll('[data-mmat]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.dataset.mmat);
            scene3d.setMicroMatrix(idx);
            microMatrixBar.querySelectorAll('[data-mmat]').forEach((b, i) => b.classList.toggle('active', i === idx));
          });
        });
      }
    } else if (tier === 'mid') {
      zoomLodText.textContent = `Mid Zoom · ${layerLabel} — Internal 3D Weight Matrices (zoom closer for numbers)`;
      microMatrixBar.classList.add('hidden');
    } else {
      zoomLodText.textContent = 'Macro View · Scroll in on any layer to reveal matrices & live numbers';
      microMatrixBar.classList.add('hidden');
    }
  },
});

// Initialize How It Works Intuition & Roofline Lab
const intuitionLab = createIntuitionLab({
  container: intuitionOverlay,
  onSelectVariant: (variantId) => applyVariant(variantId),
  onOpen3DZoom: () => {
    setMode('3d');
    trigger3DZoomIntoNumbers();
  },
  onOpenCodebooks: () => openCodebookLab(0),
});

// Initialize Layer X-Ray & Matrix Lab
const matrixLab = createMatrixLab({
  container: matrixOverlay,
  onBreadcrumbChange: (crumb) => {
    appState.breadcrumb = crumb;
    renderBreadcrumb();
  },
  onOpenCodebooks: (cbIdx = 0) => {
    openCodebookLab(cbIdx);
  },
});

// Initialize RVQ Codebook Lab
const codebookLab = createCodebookLab({
  container: codebooksOverlay,
  onOpenDepthformer: () => {
    openMatrixLab('depthformer', 0, 'dep_logits');
  },
});

function renderBreadcrumb() {
  const stage = STAGES.find((s) => s.id === appState.selectedStageId) || STAGES[0];
  if (appState.mode === '3d') {
    const layerPart = appState.selectedLayerIdx !== null ? `<span>›</span><strong>L${appState.selectedLayerIdx}</strong>` : '';
    const cbPart = appState.selectedCodebookIdx !== null ? `<span>›</span><strong>q${appState.selectedCodebookIdx}</strong>` : '';
    breadcrumbEl.innerHTML = `
      <button type="button" data-crumb="overview">3D Overview</button>
      ${stage.id !== 'overview' ? `<span>›</span><span>${stage.title.split('(')[0].trim()}</span>` : ''}
      ${layerPart}${cbPart}
    `;
  } else if (appState.mode === 'matrix' && appState.breadcrumb) {
    const c = appState.breadcrumb;
    breadcrumbEl.innerHTML = `
      <button type="button" data-crumb="overview">3D Overview</button>
      <span>›</span><span>${c.blueprintTitle}</span>
      ${c.layerIdx !== null ? `<span>›</span><span>L${c.layerIdx}</span>` : ''}
      <span>›</span><strong>${c.blockName}</strong>
    `;
  } else if (appState.mode === 'intuition') {
    breadcrumbEl.innerHTML = `
      <button type="button" data-crumb="overview">3D Overview</button>
      <span>›</span><strong>How It Works · Mental Models &amp; Roofline</strong>
    `;
  } else if (appState.mode === 'codebooks') {
    breadcrumbEl.innerHTML = `
      <button type="button" data-crumb="overview">3D Overview</button>
      <span>›</span><strong>RVQ Codebooks (12 × 1,024)</strong>
    `;
  }

  const ovBtn = breadcrumbEl.querySelector('[data-crumb="overview"]');
  if (ovBtn) {
    ovBtn.addEventListener('click', () => {
      setMode('3d');
      select3DTarget('overview', null, null, true);
    });
  }
}

function setMode(nextMode) {
  appState.mode = nextMode;
  if (nextMode !== 'intuition') intuitionLab.stopAnimation();
  if (nextMode !== 'matrix') matrixLab.stopAnimation();
  if (nextMode !== 'codebooks') codebookLab.stopAudio();

  document.querySelectorAll('.mode-tab').forEach((btn) => {
    const isActive = btn.dataset.mode === nextMode;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  });

  hud3d.classList.toggle('hidden', nextMode !== '3d');
  intuitionOverlay.classList.toggle('visible', nextMode === 'intuition');
  matrixOverlay.classList.toggle('visible', nextMode === 'matrix');
  codebooksOverlay.classList.toggle('visible', nextMode === 'codebooks');

  if (nextMode === 'intuition') {
    intuitionLab.setState({ variant: currentVariant() });
  } else if (nextMode === 'matrix') {
    matrixLab.setState({ variant: currentVariant() });
  } else if (nextMode === 'codebooks') {
    codebookLab.setState({ variant: currentVariant() });
  }
  renderBreadcrumb();
}

function openMatrixLab(blueprintId = 'encoder', layerIdx = 0, blockId = null) {
  setMode('matrix');
  matrixLab.setState({
    blueprintId,
    layerIdx: layerIdx ?? 0,
    ...(blockId ? { blockId } : {}),
    variant: currentVariant(),
  });
}

function openCodebookLab(cbIdx = 0) {
  setMode('codebooks');
  codebookLab.setState({
    selectedCb: cbIdx ?? 0,
    variant: currentVariant(),
  });
}

function drillFromTarget(meta) {
  if (meta.codebookIdx !== undefined && meta.codebookIdx !== null) {
    openCodebookLab(meta.codebookIdx);
    return;
  }
  const sid = meta.stageId;
  if (sid === 'encoder' || sid === 'temporal-decoder' || sid === 'depthformer' || sid === 'musiccoca') {
    openMatrixLab(sid, meta.layerIdx ?? 0);
  } else if (sid === 'cross-attn') {
    openMatrixLab('temporal-decoder', meta.layerIdx ?? 0, 'dec_x_attn');
  } else if (sid === 'ss-encoder' || sid === 'ss-decoder') {
    openCodebookLab(0);
  }
}

function select3DTarget(stageId, layerIdx = null, codebookIdx = null, fly = true) {
  appState.selectedStageId = stageId;
  appState.selectedLayerIdx = layerIdx;
  appState.selectedCodebookIdx = codebookIdx;

  scene3d.highlightSelection(stageId, layerIdx);
  if (fly) scene3d.flyToStage(stageId, layerIdx);

  stageJumpGrid.querySelectorAll('.stage-pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.stage === stageId);
  });

  render3DInspector();
  renderBreadcrumb();
}

function trigger3DZoomIntoNumbers() {
  const sid =
    appState.selectedStageId === 'encoder' ||
    appState.selectedStageId === 'temporal-decoder' ||
    appState.selectedStageId === 'depthformer'
      ? appState.selectedStageId
      : 'encoder';
  const lIdx = appState.selectedLayerIdx ?? (sid === 'depthformer' ? 2 : 4);
  appState.selectedStageId = sid;
  appState.selectedLayerIdx = lIdx;
  scene3d.zoomIntoNumbers(sid, lIdx);
  render3DInspector();
  renderBreadcrumb();
}

function render3DInspector() {
  const stage = STAGES.find((s) => s.id === appState.selectedStageId) || STAGES[0];
  const v = currentVariant();
  const stageMs = stage.id !== 'overview' ? v.stageMs[stage.id] : v.medianMs;

  let selectionHeading = stage.title;
  if (appState.selectedLayerIdx !== null && LAYER_BLUEPRINTS[stage.id]?.layerCount > 1) {
    selectionHeading = `${stage.title.split('(')[0].trim()} · Layer L${appState.selectedLayerIdx}`;
  } else if (appState.selectedCodebookIdx !== null) {
    selectionHeading = `RVQ Codebook q${appState.selectedCodebookIdx} (${appState.selectedCodebookIdx < v.activeCodebooks ? 'Active' : 'Skipped in 8-cb'})`;
  }

  let primaryCtaLabel = '';
  if (appState.selectedCodebookIdx !== null) {
    primaryCtaLabel = `Open RVQ Codebook q${appState.selectedCodebookIdx} Lab →`;
  } else if (stage.drillTarget === 'codebooks') {
    primaryCtaLabel = 'Open Interactive 12-Codebook RVQ Lab →';
  } else if (stage.drillTarget?.startsWith('layer:')) {
    const lSuffix = appState.selectedLayerIdx !== null ? ` L${appState.selectedLayerIdx}` : '';
    primaryCtaLabel = `Open Full Layer${lSuffix} X-Ray & Matrices →`;
  }

  const isTransformerLayer =
    stage.id === 'encoder' || stage.id === 'temporal-decoder' || stage.id === 'depthformer';

  inspectorEl.innerHTML = `
    <div class="inspector-top-row">
      <div class="kicker">${stage.kicker} · ${stageMs.toFixed(2)} ms</div>
      <button class="btn-chip mobile-sheet-close" id="btn-close-inspector-mobile" type="button" aria-label="Close inspector">✕</button>
    </div>
    <h2>${selectionHeading}</h2>
    <p>${stage.desc}</p>

    <div class="tensor-pill-row">
      <span>${stage.tensorIn}</span>
      <span class="arrow">→</span>
      <span>${stage.tensorOut}</span>
    </div>

    <div class="specs-grid">
      ${stage.specs.map(([k, val]) => `<div class="spec-box"><span class="k">${k}</span><span class="v">${val}</span></div>`).join('')}
    </div>

    <div class="concept-pill-bar" style="margin-bottom:10px;">
      ${renderConceptPills(STAGE_CONCEPTS[stage.id] || STAGE_CONCEPTS.overview)}
    </div>

    <div class="variant-mini-box">
      <div class="variant-mini-head">
        <span>${v.shortLabel} · ${v.sizeGb} GB</span>
        <span>${(v.bytesPerFrameMb / 1000).toFixed(2)} GB/frame</span>
      </div>
      <div>${v.summary}</div>
    </div>

    <div class="cta-stack">
      ${
        isTransformerLayer
          ? `<button class="btn-secondary-drill" id="btn-inspector-zoom-nums" type="button">🔍 Zoom Into 3D Live Numbers (y = x·Wᵀ)</button>`
          : ''
      }
      ${
        primaryCtaLabel
          ? `<button class="btn-primary-drill" id="btn-drill-primary" type="button">${primaryCtaLabel}</button>`
          : `<div class="cta-row-2">
               <button class="btn-primary-drill" id="btn-jump-xray" type="button">Layer &amp; Matrices →</button>
               <button class="btn-secondary-drill" id="btn-jump-cb" type="button">12 RVQ Codebooks →</button>
             </div>`
      }
    </div>
  `;

  const closeMobBtn = inspectorEl.querySelector('#btn-close-inspector-mobile');
  if (closeMobBtn) {
    closeMobBtn.addEventListener('click', () => {
      inspectorEl.classList.remove('mobile-open');
      const toggleBtn = document.getElementById('btn-mobile-inspector');
      if (toggleBtn) toggleBtn.classList.remove('active');
    });
  }

  const zoomBtn = inspectorEl.querySelector('#btn-inspector-zoom-nums');
  if (zoomBtn) zoomBtn.addEventListener('click', trigger3DZoomIntoNumbers);

  const primaryBtn = inspectorEl.querySelector('#btn-drill-primary');
  if (primaryBtn) {
    primaryBtn.addEventListener('click', () => {
      drillFromTarget({
        stageId: stage.id,
        layerIdx: appState.selectedLayerIdx,
        codebookIdx: appState.selectedCodebookIdx,
      });
    });
  }
  const jumpXray = inspectorEl.querySelector('#btn-jump-xray');
  if (jumpXray) jumpXray.addEventListener('click', () => openMatrixLab('encoder', 0, 'enc_ffn_up'));
  const jumpCb = inspectorEl.querySelector('#btn-jump-cb');
  if (jumpCb) jumpCb.addEventListener('click', () => openCodebookLab(0));
}

function renderBudgetBar() {
  const v = currentVariant();
  const maxAxisMs = 46.0;
  const deadlinePct = (40.0 / maxAxisMs) * 100;

  budgetBarWrap.innerHTML = `
    ${BUDGET_STAGES.map((seg) => {
      const ms = v.stageMs[seg.id] || 0;
      const pct = (ms / maxAxisMs) * 100;
      const text = pct > 9 ? `${seg.label} ${ms.toFixed(1)}m` : '';
      return `<div class="budget-seg" data-bstage="${seg.id}" title="${seg.label}: ${ms.toFixed(2)} ms" style="width:${pct}%;background:${seg.color}">${text}</div>`;
    }).join('')}
    <div class="budget-deadline" style="left:${deadlinePct}%" title="40.0 ms Real-Time Deadline"></div>
  `;

  budgetBarWrap.querySelectorAll('[data-bstage]').forEach((el) => {
    el.addEventListener('click', () => select3DTarget(el.dataset.bstage, null, null, true));
  });

  const delta = (40.0 - v.medianMs).toFixed(1);
  budgetCaption.innerHTML = `
    <span>M1 Pro 200 GB/s · Total: <strong>${v.medianMs.toFixed(1)} ms</strong> (${v.underruns10s} underruns/10s)</span>
    <span>Red line = 40.0 ms real-time frame budget (${v.realtimeM1Pro ? `+${delta} ms headroom ✓` : `${delta} ms overrun ⚠`})</span>
  `;
}

function renderFlowScrubber() {
  const cur = FRAME_TRACE_STEPS[appState.traceStepIdx];
  flowStepTitle.textContent = `Step ${cur.step}/9 · ${cur.title}`;
  flowStepTensor.textContent = cur.tensor;
  flowStepOp.textContent = cur.op;

  flowStepsStrip.querySelectorAll('.step-chip').forEach((chip, i) => {
    chip.classList.toggle('active', i === appState.traceStepIdx);
  });
}

function goToTraceStep(idx, fly = true) {
  appState.traceStepIdx = (idx + FRAME_TRACE_STEPS.length) % FRAME_TRACE_STEPS.length;
  const step = FRAME_TRACE_STEPS[appState.traceStepIdx];
  renderFlowScrubber();
  select3DTarget(step.stageId, null, null, fly);
}

function toggleTracePlay() {
  const btn = document.getElementById('btn-trace-play');
  if (appState.tracePlaying) {
    appState.tracePlaying = false;
    clearInterval(appState.traceTimer);
    appState.traceTimer = null;
    btn.textContent = '▶ Trace 40 ms';
    btn.classList.remove('active');
  } else {
    appState.tracePlaying = true;
    btn.textContent = '⏸ Stop Trace';
    btn.classList.add('active');
    goToTraceStep(appState.traceStepIdx, true);
    appState.traceTimer = setInterval(() => {
      if (appState.mode !== '3d') return;
      goToTraceStep(appState.traceStepIdx + 1, true);
    }, 2600);
  }
}

function applyVariant(variantId) {
  appState.variantId = variantId;
  const v = currentVariant();
  variantSelect.value = v.id;
  latencyPill.textContent = `${v.medianMs.toFixed(1)} ms / 40 ms ${v.realtimeM1Pro ? '✓' : '⚠'}`;
  latencyPill.className = `latency-pill ${v.badgeClass}`;

  scene3d.applyVariant(v);
  render3DInspector();
  renderBudgetBar();

  if (appState.mode === 'intuition') intuitionLab.setState({ variant: v });
  if (appState.mode === 'matrix') matrixLab.setState({ variant: v });
  if (appState.mode === 'codebooks') codebookLab.setState({ variant: v });
}

// --- Bootstrap Static Controls ---
for (const id of VARIANT_ORDER) {
  const v = MODEL_VARIANTS[id];
  const opt = document.createElement('option');
  opt.value = v.id;
  opt.textContent = `${v.shortLabel} · ${v.medianMs.toFixed(1)} ms`;
  variantSelect.appendChild(opt);
}
variantSelect.addEventListener('change', (e) => applyVariant(e.target.value));

const stageButtons = [
  ['overview', 'Overview'],
  ['ss-encoder', '1. SS Enc'],
  ['musiccoca', '2. Style'],
  ['encoder', '3. Enc 10L'],
  ['cross-attn', '4. X-Attn'],
  ['temporal-decoder', '5. Dec 10L'],
  ['depthformer', '6. Depth 6L'],
  ['ss-decoder', '7. SS Dec'],
];
stageJumpGrid.innerHTML = stageButtons
  .map(([id, label]) => `<button class="stage-pill ${id === 'overview' ? 'active' : ''}" data-stage="${id}" type="button">${label}</button>`)
  .join('');
stageJumpGrid.querySelectorAll('.stage-pill').forEach((btn) => {
  btn.addEventListener('click', () => select3DTarget(btn.dataset.stage, null, null, true));
});

flowStepsStrip.innerHTML = FRAME_TRACE_STEPS.map(
  (s, i) => `<button class="step-chip ${i === 0 ? 'active' : ''}" data-step="${i}" type="button">${s.step}. ${s.title.split(' ')[0]}</button>`,
).join('');
flowStepsStrip.querySelectorAll('.step-chip').forEach((btn) => {
  btn.addEventListener('click', () => goToTraceStep(Number(btn.dataset.step), true));
});

document.querySelectorAll('.mode-tab').forEach((btn) => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});

const btnPlay3d = document.getElementById('btn-3d-play');
btnPlay3d.addEventListener('click', () => {
  appState.scenePlaying = !appState.scenePlaying;
  scene3d.setPlaying(appState.scenePlaying);
  btnPlay3d.textContent = appState.scenePlaying ? '⏸ Flow' : '▶ Flow';
});

const btnLabels3d = document.getElementById('btn-3d-labels');
btnLabels3d.addEventListener('click', () => {
  appState.labelsVisible = !appState.labelsVisible;
  scene3d.setShowLabels(appState.labelsVisible);
  btnLabels3d.classList.toggle('active', appState.labelsVisible);
});

document.getElementById('btn-3d-reset').addEventListener('click', () => {
  select3DTarget('overview', null, null, true);
});

document.getElementById('explode-slider').addEventListener('input', (e) => {
  scene3d.setExplode(Number(e.target.value));
});

document.getElementById('btn-zoom-numbers').addEventListener('click', trigger3DZoomIntoNumbers);

// Mobile 3D quick controls strip
const mobile3dBar = document.getElementById('mobile-3d-bar');
if (mobile3dBar) {
  mobile3dBar.querySelectorAll('[data-mstage]').forEach((btn) => {
    btn.addEventListener('click', () => {
      select3DTarget(btn.dataset.mstage, null, null, true);
      mobile3dBar.querySelectorAll('[data-mstage]').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });
  const mobZoom = document.getElementById('btn-mobile-zoom-nums');
  if (mobZoom) {
    mobZoom.addEventListener('click', () => {
      inspectorEl.classList.remove('mobile-open');
      trigger3DZoomIntoNumbers();
    });
  }
  const mobInsp = document.getElementById('btn-mobile-inspector');
  if (mobInsp) {
    mobInsp.addEventListener('click', () => {
      const open = inspectorEl.classList.toggle('mobile-open');
      mobInsp.classList.toggle('active', open);
    });
  }
}

document.getElementById('btn-trace-prev').addEventListener('click', () => goToTraceStep(appState.traceStepIdx - 1, true));
document.getElementById('btn-trace-next').addEventListener('click', () => goToTraceStep(appState.traceStepIdx + 1, true));
document.getElementById('btn-trace-play').addEventListener('click', toggleTracePlay);

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!conceptDrawer.classList.contains('hidden')) {
      closeConceptDrawer();
    } else if (appState.mode !== '3d') {
      setMode('3d');
    }
  }
});

// --- Slide-Over Concept Explainer & Papers Drawer ---
function closeConceptDrawer() {
  conceptDrawer.classList.add('hidden');
  conceptBackdrop.classList.add('hidden');
}

function openConceptDrawer(conceptId = 'self-attention') {
  const c = CONCEPTS[conceptId] || CONCEPTS['self-attention'];
  const navPills = CONCEPT_ORDER.map((id) => {
    const item = CONCEPTS[id];
    return `<button class="concept-nav-pill ${id === c.id ? 'active' : ''}" data-concept="${id}" type="button">${item.short}</button>`;
  }).join('');

  const papersHtml = c.papers
    .map(
      (p) => `
        <a class="drawer-paper-card" href="${p.url}" target="_blank" rel="noopener noreferrer">
          <div class="dpc-title">${p.title} <span>↗</span></div>
          <div class="dpc-note">${p.note}</div>
        </a>
      `,
    )
    .join('');

  conceptDrawer.innerHTML = `
    <div class="cd-header">
      <div>
        <div class="lab-kicker">${c.category.toUpperCase()} · DL ENGINEER GUIDE</div>
        <h3>${c.title}</h3>
      </div>
      <button class="btn-chip" id="btn-close-concept" type="button" aria-label="Close concept guide">✕ Close</button>
    </div>

    <div class="cd-nav">${navPills}</div>

    <div class="cd-body">
      <div class="eq-bar"><code>${c.equation}</code></div>

      <section class="cd-section">
        <h4>Intuition (For Deep Learning Readers)</h4>
        <p>${c.intuition}</p>
      </section>

      <section class="cd-section">
        <h4>How Magenta RealTime 3 Uses It</h4>
        <p>${c.inMrt3}</p>
      </section>

      <section class="cd-section">
        <h4>Original Papers &amp; Primary Sources</h4>
        <div class="cd-papers-list">${papersHtml}</div>
      </section>
    </div>
  `;

  conceptDrawer.classList.remove('hidden');
  conceptBackdrop.classList.remove('hidden');
  conceptDrawer.querySelector('#btn-close-concept').addEventListener('click', closeConceptDrawer);
}

conceptBackdrop.addEventListener('click', closeConceptDrawer);
document.getElementById('btn-open-concepts').addEventListener('click', () => {
  const defaultId =
    appState.mode === 'codebooks'
      ? 'rvq'
      : (STAGE_CONCEPTS[appState.selectedStageId] && STAGE_CONCEPTS[appState.selectedStageId][0]) || 'self-attention';
  openConceptDrawer(defaultId);
});

// Single delegated listener so inline ? Concept pills work seamlessly across ALL 4 views & drawer!
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-concept]');
  if (btn) {
    openConceptDrawer(btn.dataset.concept);
  }
});

// Initial render
applyVariant('q8_cb8');
renderFlowScrubber();
renderBreadcrumb();
