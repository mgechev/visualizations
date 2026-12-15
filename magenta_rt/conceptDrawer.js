import { CONCEPTS, CONCEPT_ORDER } from './concepts.js';
import { CONCEPT_VISUAL_SPECS } from './conceptVisuals.js';

function installLightDismissFallback(dialogEl) {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const isOutside = (e) => {
    const r = dialogEl.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  dialogEl.addEventListener('pointerdown', (e) => {
    pressedOutside = isOutside(e);
  });
  dialogEl.addEventListener('pointerup', (e) => {
    if (pressedOutside && isOutside(e)) dialogEl.close();
  });
}

function renderControlBar(spec, ctrlState) {
  if (!spec) return '';
  if (spec.kind === 'modes') {
    const buttons = spec.options
      .map(
        ([val, lbl]) =>
          `<button class="btn-chip ${ctrlState.mode === val ? 'active' : ''}" data-cvis-mode="${val}" type="button">${lbl}</button>`,
      )
      .join('');
    return `
      <div class="cv-ctrl-bar">
        <span class="cv-ctrl-label">${spec.label}</span>
        <div class="cv-ctrl-pills">${buttons}</div>
      </div>
    `;
  }
  return `
    <div class="cv-ctrl-bar">
      <label class="cv-slider-label" for="cv-interactive-slider">
        <span>${spec.label}</span>
        <strong id="cv-slider-val">${ctrlState.value}</strong>
      </label>
      <input id="cv-interactive-slider" type="range" min="${spec.min}" max="${spec.max}" step="${spec.step}" value="${ctrlState.value}" />
    </div>
  `;
}

/**
 * Native <dialog> Visual Concept Studio drawer.
 * Displays an interactive diagram + controls alongside intuition, MRT3 usage, and papers.
 */
export function createConceptDrawer(dialogEl) {
  installLightDismissFallback(dialogEl);

  const ctrlStateByConcept = {};

  function getCtrlState(conceptId) {
    const spec = CONCEPT_VISUAL_SPECS[conceptId];
    if (!ctrlStateByConcept[conceptId] && spec) {
      ctrlStateByConcept[conceptId] = {
        mode: spec.defaultMode ?? null,
        value: spec.defaultValue ?? 0,
      };
    }
    return ctrlStateByConcept[conceptId] || {};
  }

  function paintCanvas(conceptId) {
    const spec = CONCEPT_VISUAL_SPECS[conceptId];
    const canvas = dialogEl.querySelector('#concept-visual-canvas');
    if (!spec || !canvas) return;
    spec.draw(canvas.getContext('2d'), canvas.width, canvas.height, getCtrlState(conceptId));
  }

  function renderConcept(conceptId) {
    const c = CONCEPTS[conceptId] || CONCEPTS['self-attention'];
    const spec = CONCEPT_VISUAL_SPECS[c.id];
    const ctrlState = getCtrlState(c.id);

    const navPills = CONCEPT_ORDER.map((id) => {
      const item = CONCEPTS[id];
      return `<button class="concept-nav-pill ${id === c.id ? 'active' : ''}" data-drawer-concept="${id}" type="button">${item.short}</button>`;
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

    dialogEl.innerHTML = `
      <div class="cd-header">
        <div>
          <div class="lab-kicker">${c.category.toUpperCase()} · INTERACTIVE VISUAL GUIDE</div>
          <h1 id="concept-drawer-title">${c.title}</h1>
        </div>
        <button class="btn-chip" id="btn-close-concept" type="button" autofocus>✕ Close</button>
      </div>

      <div class="cd-nav">${navPills}</div>

      <div class="cd-body">
        <section class="cd-visual-card">
          ${renderControlBar(spec, ctrlState)}
          <div class="canvas-wrap">
            <canvas id="concept-visual-canvas" width="580" height="214" aria-label="Interactive visual diagram of ${c.title}"></canvas>
          </div>
        </section>

        <div class="eq-bar"><code>${c.equation}</code></div>

        <section class="cd-section">
          <h2>Intuition (For Deep Learning Readers)</h2>
          <p>${c.intuition}</p>
        </section>

        <section class="cd-section">
          <h2>How Magenta RealTime 3 Uses It</h2>
          <p>${c.inMrt3}</p>
        </section>

        <section class="cd-section">
          <h2>Original Papers &amp; Primary Sources</h2>
          <div class="cd-papers-list">${papersHtml}</div>
        </section>
      </div>
    `;

    paintCanvas(c.id);
    wireDrawerEvents(c.id);
  }

  function wireDrawerEvents(conceptId) {
    dialogEl.querySelector('#btn-close-concept')?.addEventListener('click', () => dialogEl.close());
    dialogEl.querySelectorAll('[data-drawer-concept]').forEach((btn) => {
      btn.addEventListener('click', () => renderConcept(btn.dataset.drawerConcept));
    });
    dialogEl.querySelectorAll('[data-cvis-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ctrl = getCtrlState(conceptId);
        ctrl.mode = btn.dataset.cvisMode;
        dialogEl.querySelectorAll('[data-cvis-mode]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        paintCanvas(conceptId);
      });
    });
    const slider = dialogEl.querySelector('#cv-interactive-slider');
    slider?.addEventListener('input', (e) => {
      const ctrl = getCtrlState(conceptId);
      ctrl.value = Number(e.target.value);
      const valEl = dialogEl.querySelector('#cv-slider-val');
      if (valEl) valEl.textContent = String(ctrl.value);
      paintCanvas(conceptId);
    });
  }

  function open(conceptId = 'self-attention') {
    renderConcept(conceptId);
    if (!dialogEl.open) dialogEl.showModal();
  }

  function close() {
    if (dialogEl.open) dialogEl.close();
  }

  return { open, close };
}
