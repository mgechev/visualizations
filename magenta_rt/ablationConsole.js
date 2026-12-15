/**
 * Compact Studio Audio & Architecture Ablation Console docked below the 2D Flow view.
 * Lets users play the predefined guitar + AI band loop and toggle neural blocks
 * on/off (residual no-op y = x) plus active RVQ codebooks in real time.
 */

import {
  ABLATION_TOGGLES,
  CODEBOOK_PRESETS,
  DEFAULT_ABLATION,
  describeAblationImpact,
  isBaselineAblation,
  resolveStemKey,
} from './ablationState.js?v=8';

const ROLE_COLORS = {
  audio: '#38bdf8',
  style: '#c084fc',
  encoder: '#7a85ff',
  attn: '#fbbf24',
  depth: '#f87171',
};

export function createAblationConsole({
  container,
  audioEngine,
  onAblationChange,
  onFocusStage,
}) {
  let ablation = { ...DEFAULT_ABLATION };
  let playheadRaf = null;

  function renderSwitches() {
    return ABLATION_TOGGLES.map((t) => {
      const checked = Boolean(ablation[t.key]);
      const accent = ROLE_COLORS[t.roleKey] || '#7a85ff';
      return `
        <div class="ab-toggle-chip ${checked ? 'is-on' : 'is-bypassed'}" style="--ab-accent:${accent}" title="${t.tip}">
          <label class="ab-switch-label">
            <input
              class="ab-switch-input"
              type="checkbox"
              switch
              role="switch"
              data-abkey="${t.key}"
              ${checked ? 'checked' : ''}
              aria-label="${t.label}: ${checked ? 'Active' : t.offLabel}"
            />
            <span class="ab-switch-track" aria-hidden="true"><span class="ab-switch-thumb"></span></span>
            <span class="ab-switch-text">
              <span class="ab-name">${t.label}</span>
              <span class="ab-state">${checked ? 'ON' : t.offLabel}</span>
            </span>
          </label>
          <button class="ab-focus-dot" type="button" data-abfocus="${t.stageId}" aria-label="Focus ${t.label} in Flow" title="Focus ${t.short} in Flow">↗</button>
        </div>
      `;
    }).join('');
  }

  function renderCodebookPills() {
    return CODEBOOK_PRESETS.map(
      (cb) => `
        <button
          class="ab-cb-btn ${ablation.codebooks === cb ? 'active' : ''}"
          type="button"
          data-abcb="${cb}"
          aria-pressed="${ablation.codebooks === cb}"
        >${cb}</button>
      `,
    ).join('');
  }

  function updatePlayheadUi() {
    const ph = audioEngine.getPlayhead();
    const fill = container.querySelector('#ab-progress-fill');
    const meter = container.querySelector('#ab-bar-readout');
    if (fill) fill.style.width = `${(ph.progress * 100).toFixed(1)}%`;
    if (meter) {
      meter.textContent = ph.playing
        ? `Bar ${ph.bar}/4 · Beat ${ph.beat} · ${ph.chord}`
        : '120 BPM · Classic Rock in E minor (4 bars)';
    }
    if (ph.playing) {
      playheadRaf = requestAnimationFrame(updatePlayheadUi);
    } else {
      playheadRaf = null;
    }
  }

  function startPlayheadLoop() {
    if (playheadRaf) cancelAnimationFrame(playheadRaf);
    playheadRaf = requestAnimationFrame(updatePlayheadUi);
  }

  function stopPlayheadLoop() {
    if (playheadRaf) {
      cancelAnimationFrame(playheadRaf);
      playheadRaf = null;
    }
  }

  function render() {
    const status = audioEngine.getStatus();
    const isBaseline = isBaselineAblation(ablation);
    const modeBadge = status.audioMode === 'stems'
      ? (status.hasRealStem ? 'Real MRT3 Audio' : 'Real MRT3 (Fallback)')
      : 'Live Preview Synth · Precalculated MRT3 Ready';

    container.innerHTML = `
      <div class="ab-console">
        <div class="ab-row ab-row-top">
          <div class="ab-transport">
            <button id="ab-play-btn" class="ab-play-btn ${status.playing ? 'playing' : ''}" type="button">
              ${status.playing ? '⏸ Pause' : '▶ Play Loop'}
            </button>
            <div class="ab-meta">
              <div class="ab-meta-top">
                <span id="ab-bar-readout" class="ab-bar-readout">120 BPM · Classic Rock in E minor (4 bars)</span>
                <span class="ab-source-badge ${status.audioMode === 'stems' ? 'real' : 'synth'}" title="Stem key: ${resolveStemKey(ablation)}">${modeBadge}</span>
              </div>
              <div class="ab-progress-track" aria-hidden="true">
                <div id="ab-progress-fill" class="ab-progress-fill"></div>
              </div>
            </div>
          </div>

          <div class="ab-cb-group" role="group" aria-label="Active RVQ Codebooks">
            <span class="ab-cb-label">Codebooks</span>
            <div class="ab-cb-pills">${renderCodebookPills()}</div>
          </div>

          <button id="ab-reset-btn" class="btn-chip" type="button" ${isBaseline ? 'disabled' : ''}>Reset All ON</button>
        </div>

        <div class="ab-row ab-row-toggles">
          <div class="ab-switches">${renderSwitches()}</div>
        </div>

        <div class="ab-impact-line">
          <span class="ab-impact-dot ${isBaseline ? 'ok' : 'mod'}"></span>
          <span>${describeAblationImpact(ablation)}</span>
        </div>
      </div>
    `;

    container.querySelector('#ab-play-btn').addEventListener('click', async () => {
      await audioEngine.toggle();
      render();
      if (audioEngine.getStatus().playing) startPlayheadLoop();
      else stopPlayheadLoop();
    });

    container.querySelector('#ab-reset-btn').addEventListener('click', () => {
      update({ ...DEFAULT_ABLATION });
    });

    container.querySelectorAll('[data-abkey]').forEach((input) => {
      input.addEventListener('change', () => {
        update({ [input.dataset.abkey]: input.checked });
      });
    });

    container.querySelectorAll('[data-abcb]').forEach((btn) => {
      btn.addEventListener('click', () => {
        update({ codebooks: Number(btn.dataset.abcb) });
      });
    });

    container.querySelectorAll('[data-abfocus]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (onFocusStage) onFocusStage(btn.dataset.abfocus);
      });
    });

    if (status.playing) startPlayheadLoop();
  }

  function update(patch, silent = false) {
    ablation = { ...ablation, ...patch };
    audioEngine.setAblation(ablation);
    render();
    if (!silent && onAblationChange) onAblationChange({ ...ablation });
  }

  function syncFromExternal(patch) {
    update(patch, true);
  }

  function getAblation() {
    return { ...ablation };
  }

  render();

  return {
    render,
    syncFromExternal,
    getAblation,
    stopPlayheadLoop,
  };
}
