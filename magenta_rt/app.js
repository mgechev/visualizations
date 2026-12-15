import { MODEL_VARIANTS, VARIANT_ORDER } from './modelData.js';
import { createZoomFlowLab } from './zoomFlowLab.js?v=9';
import { createIntuitionLab } from './intuitionLab.js?v=7';
import { createMatrixLab } from './matrixLab.js?v=6';
import { createCodebookLab } from './codebookLab.js';
import { createConceptDrawer } from './conceptDrawer.js';

const appState = {
  mode: 'flow', // 'flow' | 'intuition' | 'matrix' | 'codebooks'
  variantId: 'q8_cb8',
  breadcrumb: null,
};

const breadcrumbEl = document.getElementById('breadcrumb');
const variantSelect = document.getElementById('variant-select');
const latencyPill = document.getElementById('top-latency-pill');
const flowOverlay = document.getElementById('flow-overlay');
const intuitionOverlay = document.getElementById('intuition-overlay');
const matrixOverlay = document.getElementById('matrix-overlay');
const codebooksOverlay = document.getElementById('codebooks-overlay');
const conceptDrawerEl = document.getElementById('concept-drawer');
const conceptDrawer = createConceptDrawer(conceptDrawerEl);

function currentVariant() {
  return MODEL_VARIANTS[appState.variantId] || MODEL_VARIANTS.q8_cb8;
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

// 1. Zoomable Pipeline Flow (Home Map) with direct drill-downs into Matrices & Codebooks
const zoomFlowLab = createZoomFlowLab({
  container: flowOverlay,
  onOpenMatrices: (bpId, blockId) => openMatrixLab(bpId, 0, blockId),
  onOpenCodebooks: (cbIdx = 0) => openCodebookLab(cbIdx),
});

// 2. How It Works — Mental Models & Real-Time Roofline
const intuitionLab = createIntuitionLab({
  container: intuitionOverlay,
  onSelectVariant: (variantId) => applyVariant(variantId),
  onOpenFlow: () => setMode('flow'),
  onOpenMatrices: () => openMatrixLab('encoder', 0, 'enc_ffn_up'),
  onOpenCodebooks: () => openCodebookLab(0),
});

// 3. Matrices — Weight Heatmaps, Quantization & Attention Maps
const matrixLab = createMatrixLab({
  container: matrixOverlay,
  onBreadcrumbChange: (crumb) => {
    appState.breadcrumb = crumb;
    renderBreadcrumb();
  },
  onOpenFlow: () => setMode('flow'),
  onOpenCodebooks: (cbIdx = 0) => openCodebookLab(cbIdx),
});

// 4. Codebooks — Interactive RVQ Sound Dictionary & Audio Demo
const codebookLab = createCodebookLab({
  container: codebooksOverlay,
  onOpenDepthformer: () => openMatrixLab('depthformer', 0, 'dep_logits'),
});

function renderBreadcrumb() {
  if (appState.mode === 'flow') {
    breadcrumbEl.innerHTML = '<strong>Pipeline Flow</strong>';
  } else if (appState.mode === 'intuition') {
    breadcrumbEl.innerHTML = `
      <button type="button" data-crumb="flow">Flow</button>
      <span>›</span><strong>How It Works</strong>
    `;
  } else if (appState.mode === 'matrix' && appState.breadcrumb) {
    const c = appState.breadcrumb;
    const shortTitle = c.blueprintTitle.replace(/\s+Layer$/i, '').replace('Temporal Decoder', 'Decoder');
    breadcrumbEl.innerHTML = `
      <button type="button" data-crumb="flow">Flow</button>
      <span>›</span><span>${shortTitle}</span>
      ${c.layerIdx !== null ? `<span>›</span><span>L${c.layerIdx}</span>` : ''}
      <span>›</span><strong>${c.blockName}</strong>
    `;
  } else if (appState.mode === 'codebooks') {
    breadcrumbEl.innerHTML = `
      <button type="button" data-crumb="flow">Flow</button>
      <span>›</span><strong>RVQ Codebooks (12 × 1,024)</strong>
    `;
  }

  const flowBtn = breadcrumbEl.querySelector('[data-crumb="flow"]');
  if (flowBtn) flowBtn.addEventListener('click', () => setMode('flow'));
}

function setMode(nextMode) {
  appState.mode = nextMode;
  if (nextMode !== 'flow') zoomFlowLab.stopAnimation();
  if (nextMode !== 'intuition') intuitionLab.stopAnimation();
  if (nextMode !== 'matrix') matrixLab.stopAnimation();
  if (nextMode !== 'codebooks') codebookLab.stopAudio();

  document.querySelectorAll('.mode-tab').forEach((btn) => {
    const isActive = btn.dataset.mode === nextMode;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  });

  flowOverlay.classList.toggle('visible', nextMode === 'flow');
  intuitionOverlay.classList.toggle('visible', nextMode === 'intuition');
  matrixOverlay.classList.toggle('visible', nextMode === 'matrix');
  codebooksOverlay.classList.toggle('visible', nextMode === 'codebooks');

  const v = currentVariant();
  if (nextMode === 'flow') zoomFlowLab.setState({ variant: v });
  else if (nextMode === 'intuition') intuitionLab.setState({ variant: v });
  else if (nextMode === 'matrix') matrixLab.setState({ variant: v });
  else if (nextMode === 'codebooks') codebookLab.setState({ variant: v });
  renderBreadcrumb();
}

function applyVariant(variantId) {
  appState.variantId = variantId;
  const v = currentVariant();
  variantSelect.value = v.id;
  latencyPill.textContent = `${v.medianMs.toFixed(1)} ms / 40 ms ${v.realtimeM1Pro ? '✓' : '⚠'}`;
  latencyPill.className = `latency-pill ${v.badgeClass}`;

  if (appState.mode === 'flow') zoomFlowLab.setState({ variant: v });
  if (appState.mode === 'intuition') intuitionLab.setState({ variant: v });
  if (appState.mode === 'matrix') matrixLab.setState({ variant: v });
  if (appState.mode === 'codebooks') codebookLab.setState({ variant: v });
}

for (const id of VARIANT_ORDER) {
  const v = MODEL_VARIANTS[id];
  const opt = document.createElement('option');
  opt.value = v.id;
  opt.textContent = `${v.shortLabel} · ${v.medianMs.toFixed(1)} ms`;
  variantSelect.appendChild(opt);
}
variantSelect.addEventListener('change', (e) => applyVariant(e.target.value));

document.querySelectorAll('.mode-tab').forEach((btn) => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !conceptDrawerEl.open && appState.mode !== 'flow') {
    setMode('flow');
  }
});

document.getElementById('btn-open-concepts').addEventListener('click', () => {
  const defaultId = appState.mode === 'codebooks' ? 'rvq' : 'self-attention';
  conceptDrawer.open(defaultId);
});

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-concept]');
  if (btn) conceptDrawer.open(btn.dataset.concept);
});

const themeBtn = document.getElementById('btn-theme-toggle');
function applyTheme(preset) {
  const isLight = preset === 'light';
  document.documentElement.dataset.theme = isLight ? 'light' : 'dark';
  document.documentElement.dataset.preset = isLight ? 'light' : 'studio';
  document.documentElement.style.colorScheme = isLight ? 'light' : 'dark';
  localStorage.setItem('mrt3-studio-theme', isLight ? 'light' : 'studio');
  if (themeBtn) {
    themeBtn.textContent = isLight ? '☾' : '☀';
    themeBtn.setAttribute('aria-label', isLight ? 'Switch to Studio theme' : 'Switch to Light theme');
    themeBtn.title = isLight ? 'Switch to Studio theme' : 'Switch to Light theme';
  }
}
const initialTheme = localStorage.getItem('mrt3-studio-theme') || 'studio';
themeBtn?.addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'light' ? 'studio' : 'light');
});

applyTheme(initialTheme);
applyVariant('q8_cb8');
setMode('flow');
