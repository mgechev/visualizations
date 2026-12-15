import { STAGES, LAYER_BLUEPRINTS } from './modelData.js';
import { STAGE_CONCEPTS, renderConceptPills } from './concepts.js';
import {
  INPUT_PRESETS,
  PRESET_ORDER,
  PIPELINE_STAGE_ORDER,
  buildFrameSnapshot,
} from './dataFlowModel.js';
import { getStageDataSpec } from './stageDataSpecs.js';
import { STAGE_PLAIN_GUIDES } from './plainEnglishGuides.js';
import { JARGON_GLOSSARY } from './jargonGlossary.js';
import {
  drawOverviewTransform,
  drawInputWaveTransform,
  drawSsEncoderTransform,
  drawMusicCoCaTransform,
  drawEncoderTransform,
} from './stageTransformDrawersA.js';
import {
  drawCrossAttnTransform,
  drawTemporalDecoderTransform,
  drawDepthformerTransform,
  drawSsDecoderTransform,
  drawOutputWaveTransform,
} from './stageTransformDrawersB.js';

const CANVAS_DRAWERS = {
  overview: drawOverviewTransform,
  'input-wave': drawInputWaveTransform,
  'ss-encoder': drawSsEncoderTransform,
  musiccoca: drawMusicCoCaTransform,
  encoder: drawEncoderTransform,
  'cross-attn': drawCrossAttnTransform,
  'temporal-decoder': drawTemporalDecoderTransform,
  depthformer: drawDepthformerTransform,
  'ss-decoder': drawSsDecoderTransform,
  'output-wave': drawOutputWaveTransform,
};

function resolveHeading(stage, layerIdx, codebookIdx, variant) {
  if (layerIdx !== null && LAYER_BLUEPRINTS[stage.id]?.layerCount > 1) {
    return `${stage.title.split('(')[0].trim()} · Layer L${layerIdx}`;
  }
  if (codebookIdx !== null) {
    const status = codebookIdx < variant.activeCodebooks ? 'Active' : 'Skipped in 8-cb';
    return `RVQ Codebook q${codebookIdx} (${status})`;
  }
  return stage.title;
}

function resolvePrimaryCta(stage, layerIdx, codebookIdx) {
  if (codebookIdx !== null) return `Open RVQ Codebook q${codebookIdx} Lab →`;
  if (stage.drillTarget === 'codebooks') return 'Open 12-Codebook RVQ & Audio Lab →';
  if (stage.drillTarget?.startsWith('layer:')) {
    const lSuffix = layerIdx !== null ? ` L${layerIdx}` : '';
    return `Open Layer${lSuffix} X-Ray & Matrices →`;
  }
  return '';
}

function renderDataFlowSection(spec, showRaw) {
  if (showRaw) {
    return `<pre class="raw-struct-box"><code>${JSON.stringify(spec.rawStruct, null, 2)}</code></pre>`;
  }
  return `
    <div class="df-io-stack">
      <div class="df-io-card df-in">
        <div class="df-io-head"><span>IN · ${spec.inputLabel}</span><code>${spec.inputType}</code></div>
        <div class="df-io-vals">${spec.inputValues}</div>
      </div>
      <div class="df-op-bar">↓ ${spec.transformOp}</div>
      <div class="df-io-card df-out">
        <div class="df-io-head"><span>OUT · ${spec.outputLabel}</span><code>${spec.outputType}</code></div>
        <div class="df-io-vals">${spec.outputValues}</div>
      </div>
    </div>
  `;
}

function renderPlainEnglishCard(guide) {
  if (!guide) return '';
  const layersHtml = guide.layerGuide
    ? `<div class="layer-purpose-list">
        <div class="lp-head">What each step / layer does:</div>
        ${guide.layerGuide.map(([k, txt]) => `<div class="lp-row"><strong>${k}:</strong> <span>${txt}</span></div>`).join('')}
      </div>`
    : '';
  return `
    <section class="why-card">
      <div class="why-title">🎯 ${guide.whyTitle}</div>
      <p class="why-text">${guide.whyText}</p>
      ${layersHtml}
    </section>
  `;
}

function renderJargonDecoder(guide, openJargonId) {
  if (!guide || !guide.jargonIds?.length) return '';
  const chips = guide.jargonIds
    .map((id) => JARGON_GLOSSARY[id])
    .filter(Boolean)
    .map(
      (item) =>
        `<button class="jargon-chip ${openJargonId === item.id ? 'active' : ''}" data-jargon="${item.id}" type="button" aria-expanded="${openJargonId === item.id}">💡 ${item.term}</button>`,
    )
    .join('');

  const activeItem = openJargonId ? JARGON_GLOSSARY[openJargonId] : null;
  const detailHtml = activeItem
    ? `<div class="jargon-callout">
        <div class="jc-head">
          <strong>${activeItem.plainTitle}</strong>
          <button class="jc-close" id="btn-close-jargon" type="button" aria-label="Close definition">✕</button>
        </div>
        <p class="jc-meaning">${activeItem.meaning.replace(/\n/g, '<br>')}</p>
        <p class="jc-why"><strong>Why it’s here:</strong> ${activeItem.whyHere}</p>
        ${activeItem.conceptId ? `<button class="btn-chip accent" data-concept="${activeItem.conceptId}" type="button">✦ Open Interactive Diagram →</button>` : ''}
      </div>`
    : '';

  return `
    <div class="jargon-section">
      <div class="jargon-label">Decode unfamiliar terms (click any):</div>
      <div class="jargon-bar">${chips}</div>
      ${detailHtml}
    </div>
  `;
}

/**
 * Interactive 3D Pipeline Data-Transformation Inspector.
 * Explains WHY each stage exists in plain English alongside live data structures.
 */
export function createPipelineInspector({
  container,
  onSelectStage,
  onZoomNumbers,
  onDrill,
  onOpenMatrix,
  onOpenCodebooks,
}) {
  const localState = {
    presetId: 'blues_am7',
    showRawStruct: false,
    openJargonId: null,
    lastStageId: null,
  };

  function stepPipeline(currentStageId, delta) {
    const idx = PIPELINE_STAGE_ORDER.indexOf(currentStageId);
    const nextIdx =
      idx === -1
        ? delta > 0
          ? 0
          : PIPELINE_STAGE_ORDER.length - 1
        : (idx + delta + PIPELINE_STAGE_ORDER.length) % PIPELINE_STAGE_ORDER.length;
    onSelectStage(PIPELINE_STAGE_ORDER[nextIdx]);
  }

  function render({ stageId, layerIdx, codebookIdx, variant }) {
    if (localState.lastStageId !== stageId) {
      localState.openJargonId = null;
      localState.lastStageId = stageId;
    }

    const stage = STAGES.find((s) => s.id === stageId) || STAGES[0];
    const guide = STAGE_PLAIN_GUIDES[stage.id] || STAGE_PLAIN_GUIDES.overview;
    const snap = buildFrameSnapshot(localState.presetId, variant);
    const spec = getStageDataSpec(stage.id, snap);
    const stageMs =
      stage.id !== 'overview' && variant.stageMs[stage.id] !== undefined
        ? `${variant.stageMs[stage.id].toFixed(2)} ms`
        : `${variant.medianMs.toFixed(1)} ms total`;

    const orderIdx = PIPELINE_STAGE_ORDER.indexOf(stage.id);
    const stepBadge = orderIdx >= 0 ? `Stage ${orderIdx + 1}/${PIPELINE_STAGE_ORDER.length}` : 'Overview';
    const heading = resolveHeading(stage, layerIdx, codebookIdx, variant);
    const primaryCta = resolvePrimaryCta(stage, layerIdx, codebookIdx);
    const isTransformer = stage.id === 'encoder' || stage.id === 'temporal-decoder' || stage.id === 'depthformer';

    const presetOptions = PRESET_ORDER.map((id) => {
      const p = INPUT_PRESETS[id];
      return `<option value="${id}" ${id === localState.presetId ? 'selected' : ''}>🎸 ${p.label}</option>`;
    }).join('');

    container.innerHTML = `
      <div class="inspector-top-row">
        <div class="kicker">${stage.kicker} · ${stageMs}</div>
        <button class="btn-chip mobile-sheet-close" id="btn-close-inspector-mobile" type="button" aria-label="Close inspector">✕</button>
      </div>
      <h2>${heading}</h2>

      <div class="df-walk-bar">
        <button class="btn-chip" id="btn-df-prev" type="button">← Prev</button>
        <span class="mono-subtle">${stepBadge}</span>
        <button class="btn-chip accent" id="btn-df-next" type="button">Next →</button>
      </div>

      <div class="df-toolbar">
        <label class="df-preset-label" for="df-preset-select">Input:</label>
        <select id="df-preset-select" class="df-preset-select" aria-label="Choose simulated guitar input">${presetOptions}</select>
        <button class="btn-chip ${localState.showRawStruct ? 'active' : ''}" id="btn-df-raw" type="button">
          ${localState.showRawStruct ? '{ } Raw' : '⊞ Flow'}
        </button>
      </div>

      <div class="df-canvas-wrap">
        <canvas id="stage-transform-canvas" width="440" height="146" aria-label="Visual data transformation diagram for ${heading}"></canvas>
      </div>

      ${renderPlainEnglishCard(guide)}
      ${renderJargonDecoder(guide, localState.openJargonId)}
      ${renderDataFlowSection(spec, localState.showRawStruct)}

      <div class="concept-pill-bar" style="margin-bottom:10px;">
        ${renderConceptPills(STAGE_CONCEPTS[stage.id] || STAGE_CONCEPTS.overview)}
      </div>

      <div class="cta-stack">
        ${isTransformer ? `<button class="btn-secondary-drill" id="btn-inspector-zoom-nums" type="button">🔍 Zoom Into 3D Live Numbers (y = x·Wᵀ)</button>` : ''}
        ${
          primaryCta
            ? `<button class="btn-primary-drill" id="btn-drill-primary" type="button">${primaryCta}</button>`
            : `<div class="cta-row-2">
                 <button class="btn-primary-drill" id="btn-jump-xray" type="button">Layer &amp; Matrices →</button>
                 <button class="btn-secondary-drill" id="btn-jump-cb" type="button">12 RVQ Codebooks →</button>
               </div>`
        }
      </div>
    `;

    const canvas = container.querySelector('#stage-transform-canvas');
    const drawer = CANVAS_DRAWERS[stage.id] || drawOverviewTransform;
    if (canvas) drawer(canvas.getContext('2d'), canvas.width, canvas.height, snap);

    wireEvents({ stage, layerIdx, codebookIdx, variant });
  }

  function wireEvents({ stage, layerIdx, codebookIdx, variant }) {
    container.querySelector('#btn-df-prev')?.addEventListener('click', () => stepPipeline(stage.id, -1));
    container.querySelector('#btn-df-next')?.addEventListener('click', () => stepPipeline(stage.id, 1));
    container.querySelector('#df-preset-select')?.addEventListener('change', (e) => {
      localState.presetId = e.target.value;
      render({ stageId: stage.id, layerIdx, codebookIdx, variant });
    });
    container.querySelector('#btn-df-raw')?.addEventListener('click', () => {
      localState.showRawStruct = !localState.showRawStruct;
      render({ stageId: stage.id, layerIdx, codebookIdx, variant });
    });
    container.querySelectorAll('[data-jargon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const jId = btn.dataset.jargon;
        localState.openJargonId = localState.openJargonId === jId ? null : jId;
        render({ stageId: stage.id, layerIdx, codebookIdx, variant });
      });
    });
    container.querySelector('#btn-close-jargon')?.addEventListener('click', () => {
      localState.openJargonId = null;
      render({ stageId: stage.id, layerIdx, codebookIdx, variant });
    });
    container.querySelector('#btn-close-inspector-mobile')?.addEventListener('click', () => {
      container.classList.remove('mobile-open');
      document.getElementById('btn-mobile-inspector')?.classList.remove('active');
    });
    container.querySelector('#btn-inspector-zoom-nums')?.addEventListener('click', onZoomNumbers);
    container.querySelector('#btn-drill-primary')?.addEventListener('click', () => {
      onDrill({ stageId: stage.id, layerIdx, codebookIdx });
    });
    container.querySelector('#btn-jump-xray')?.addEventListener('click', () => onOpenMatrix('encoder', 0, 'enc_ffn_up'));
    container.querySelector('#btn-jump-cb')?.addEventListener('click', () => onOpenCodebooks(0));
  }

  return { render };
}
