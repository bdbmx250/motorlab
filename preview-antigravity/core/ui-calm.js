/* MotorLab Spatial Workbench Controller (replaces legacy left calm-rail).
 * Preserves full ML.UICalm API for guide.js & ui-shell.js while delivering:
 * - Bottom-integrated Spatial Lens Switcher with SVG icons & spring sliding indicator
 * - Top-center #machineTabs animated sliding active pill
 * - Floating Live Telemetry HUD (#stageTelemetry) synced cleanly at 4 Hz
 * - One-click Zen Immersive Mode (Z key / #zenBtn)
 * - Zero-overlap 2D Oscilloscope placement + smooth camera refit
 */
(function (ML) {
  const params = new URLSearchParams(location.search);
  const MODE = params.get('mode') === 'teach' ? 'teach' : 'contest';
  const CALM_KEY = 'motorlab.ui.calm.v2';
  const body = document.body;
  body.classList.add('mode-' + MODE);

  let calm = true;
  try { calm = localStorage.getItem(CALM_KEY) !== '0'; } catch (e) {}

  const DRAWERS = ['structure', 'console', 'field'];
  let open = 'none';
  let zen = false;

  const ICONS = {
    structure: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3L3 7l7 4 7-4-7-4z"/><path d="M3 10.5l7 4 7-4"/><path d="M3 14l7 4 7-4"/></svg>',
    console: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"><path d="M4 6h12M4 10h12M4 14h12"/><circle cx="8" cy="6" r="1.8" fill="currentColor"/><circle cx="13" cy="10" r="1.8" fill="currentColor"/><circle cx="7" cy="14" r="1.8" fill="currentColor"/></svg>',
    field: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"><path d="M2.5 10c2.2-4.2 4.8-4.2 7.5 0s5.3 4.2 7.5 0"/><path d="M2.5 14.2c2.2-3.2 4.8-3.2 7.5 0s5.3 3.2 7.5 0" opacity=".5"/><path d="M2.5 5.8c2.2-3.2 4.8-3.2 7.5 0s5.3 3.2 7.5 0" opacity=".5"/></svg>',
    guide: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="7.2"/><polygon points="12.8 7.2 11.2 11.2 7.2 12.8 8.8 8.8 12.8 7.2"/></svg>',
    full: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><rect x="2.8" y="3.5" width="14.4" height="13" rx="2.2"/><line x1="7.2" y1="3.5" x2="7.2" y2="16.5"/><line x1="12.8" y1="3.5" x2="12.8" y2="16.5"/></svg>'
  };

  const rail = document.createElement('nav');
  rail.className = 'calm-rail';
  rail.id = 'calmRail';
  rail.setAttribute('aria-label', '情境视图切换');
  rail.innerHTML = '<span class="calm-lens-slider" id="calmLensSlider" aria-hidden="true"></span>' + [
    ['structure', '结构', '展开三维部件解剖抽屉'],
    ['console', '调参', '展开运行参数、曲线、公式链、设计与报告'],
    ['field', '磁场工具', '展开 2D 磁场示波窗与分相/合成控制条'],
    ['guide', '向导', '重新播放交互式分步向导'],
    ['full', '双栏', '切换双侧面板全览视图']
  ].map(([id, label, title]) => (
    `<button type="button" data-calm="${id}" title="${title}"${id === 'guide' || id === 'full' ? ' class="is-util"' : ''}>` +
      `<span class="calm-ic" aria-hidden="true">${ICONS[id] || ''}</span>` +
      `<span class="calm-txt">${label}</span>` +
    `</button>`
  )).join('');

  function wb() { return window.__MOTORLAB__ && window.__MOTORLAB__.workbench; }

  /* ---------------- Sliding Pill Indicators ---------------- */

  function moveLensSlider(instant) {
    const slider = document.getElementById('calmLensSlider');
    if (!slider) return;
    const activeBtn = rail.querySelector('button.is-active:not(.is-util)');
    if (!activeBtn) {
      slider.style.opacity = '0';
      return;
    }
    const rr = rail.getBoundingClientRect();
    const br = activeBtn.getBoundingClientRect();
    if (!br.width) return;
    if (instant) slider.style.transition = 'none';
    slider.style.opacity = '1';
    slider.style.width = br.width + 'px';
    slider.style.transform = 'translateX(' + (br.left - rr.left) + 'px)';
    if (instant) {
      slider.offsetWidth;
      slider.style.transition = '';
    }
  }

  function ensureTabSlider() {
    const tabs = document.getElementById('machineTabs');
    if (!tabs) return null;
    let slider = tabs.querySelector('.tab-slider');
    if (!slider) {
      slider = document.createElement('span');
      slider.className = 'tab-slider';
      slider.setAttribute('aria-hidden', 'true');
      tabs.insertBefore(slider, tabs.firstChild);
    }
    return slider;
  }

  function syncMachineTabSlider(instant) {
    const tabs = document.getElementById('machineTabs');
    if (!tabs || tabs.hidden) return;
    const slider = ensureTabSlider();
    const active = tabs.querySelector('.machine-tab.is-active');
    if (!slider || !active) return;
    const tr = tabs.getBoundingClientRect();
    const ar = active.getBoundingClientRect();
    if (!ar.width) return;
    if (instant) slider.style.transition = 'none';
    slider.style.opacity = '1';
    slider.style.width = ar.width + 'px';
    slider.style.transform = 'translateX(' + (ar.left - tr.left) + 'px)';
    if (instant) {
      slider.offsetWidth;
      slider.style.transition = '';
    }
  }

  /* ---------------- 2D Oscilloscope Placement ---------------- */

  function placeSoloFieldPanel() {
    if (!(calm && open === 'field')) return;
    const fp = document.querySelector('.field-panel');
    if (!fp || fp.hidden) return;
    const host = fp.offsetParent || fp.parentElement;
    if (!host) return;
    const hr = host.getBoundingClientRect();
    const dock = document.getElementById('spatialDockShell') || document.querySelector('.control-dock');
    const bar = document.getElementById('mmfFieldBar');
    const h = fp.classList.contains('is-tall') ? 304 : 220;
    const w = Math.min(344, Math.max(260, Math.round(window.innerWidth * 0.27)));
    let bottom = window.innerHeight - 92;
    if (dock) {
      const dr = dock.getBoundingClientRect();
      if (dr.height) bottom = Math.min(bottom, dr.top - 14);
    }
    if (bar && !bar.hidden) {
      const br = bar.getBoundingClientRect();
      if (br.height && br.left < 18 + w + 16) bottom = Math.min(bottom, br.top - 12);
    }
    const top = Math.max(74, bottom - h);
    body.style.setProperty('--mlg-fp-left', Math.round(18 - hr.left) + 'px');
    body.style.setProperty('--mlg-fp-top', Math.round(top - hr.top) + 'px');
    body.style.setProperty('--mlg-fp-h', Math.round(Math.min(h, Math.max(180, bottom - top))) + 'px');
    body.style.setProperty('--mlg-fp-w', w + 'px');
  }

  function resetStageScroll() {
    const view = document.getElementById('workbenchView');
    if (view && (view.scrollLeft || view.scrollTop)) {
      view.scrollLeft = 0;
      view.scrollTop = 0;
    }
  }

  function refit(refitCamera) {
    resetStageScroll();
    const w = wb();
    if (!w) return;
    requestAnimationFrame(() => {
      moveLensSlider(false);
      syncMachineTabSlider(false);
    });
    setTimeout(() => {
      resetStageScroll();
      if (open === 'field' && calm) placeSoloFieldPanel();
      else if (w.placeFieldPanel) w.placeFieldPanel();
      if (w.resizeChart) w.resizeChart();
      if (refitCamera && w.fitCurrent) w.fitCurrent();
    }, 300);
  }

  /* ---------------- Zen Immersive Focus Mode ---------------- */

  function setZen(on) {
    zen = !!on;
    body.classList.toggle('ui-zen', zen);
    const zenBtn = document.getElementById('zenBtn');
    const zenExit = document.getElementById('zenExitBtn');
    if (zenBtn) {
      zenBtn.classList.toggle('is-active', zen);
      zenBtn.setAttribute('aria-pressed', zen ? 'true' : 'false');
    }
    if (zenExit) zenExit.hidden = !zen;
    if (zen && open !== 'none') setDrawer('none');
    syncTelemetryVisibility();
  }

  /* ---------------- Drawer & Layout Mode ---------------- */

  function setDrawer(which) {
    open = DRAWERS.includes(which) ? which : 'none';
    if (open !== 'none' && zen) setZen(false);
    DRAWERS.forEach((d) => body.classList.toggle('drawer-' + d, open === d));
    rail.querySelectorAll('[data-calm]').forEach((b) => {
      const id = b.dataset.calm;
      b.classList.toggle('is-active', id === open || (id === 'full' && !calm));
    });
    /* Ensure panels are not stuck in legacy collapsed state when opening as drawer */
    if (open === 'structure') {
      const sp = document.getElementById('structurePanel');
      if (sp) sp.classList.remove('is-collapsed');
    } else if (open === 'console') {
      const cp = document.getElementById('consolePanel');
      if (cp) cp.classList.remove('is-collapsed');
    } else if (open === 'field') {
      const w = wb();
      if (w && !w.fieldVisible && w.toggleField) w.toggleField();
    }
    syncTelemetryVisibility();
    refit(false);
  }

  function setCalm(on) {
    const changed = calm !== !!on;
    calm = !!on;
    body.classList.toggle('ui-calm', calm);
    try { localStorage.setItem(CALM_KEY, calm ? '1' : '0'); } catch (e) {}
    if (!calm) {
      const sp = document.getElementById('structurePanel');
      const cp = document.getElementById('consolePanel');
      if (sp) sp.classList.remove('is-collapsed');
      if (cp) cp.classList.remove('is-collapsed');
    }
    setDrawer(calm ? 'none' : open);
    const fullTxt = rail.querySelector('[data-calm="full"] .calm-txt');
    if (fullTxt) fullTxt.textContent = calm ? '双栏' : '精简';
    if (changed) refit(true);
  }

  /* ---------------- Floating Live Telemetry HUD ---------------- */

  const stCard = document.getElementById('stageTelemetry');
  const stDot = document.getElementById('stDot');
  const stState = document.getElementById('stState');
  const stMetrics = document.getElementById('stMetrics');
  const stWarn = document.getElementById('stWarn');

  function syncTelemetryVisibility() {
    if (!stCard) return;
    const labOpen = !!(document.getElementById('labPanel') && document.getElementById('labPanel').classList.contains('is-open'));
    const show = body.classList.contains('machine-open') && calm && !zen && open === 'none' && !labOpen;
    stCard.hidden = !show;
  }

  function refreshTelemetry() {
    if (!stCard || stCard.hidden) return;
    const w = wb();
    if (!w || !w.machine || !w.state) return;
    const readout = w.getReadout ? w.getReadout() : null;
    if (!readout) return;

    const statusEl = document.getElementById('machineStatus');
    const statusText = document.getElementById('machineStatusText');
    const statusDetail = document.getElementById('machineStatusDetail');
    const isWarn = statusEl && statusEl.classList.contains('is-warn');
    const isBad = statusEl && statusEl.classList.contains('is-bad');
    const isMuted = statusEl && statusEl.classList.contains('is-muted');

    stCard.classList.toggle('is-warn', !!isWarn);
    stCard.classList.toggle('is-bad', !!isBad);
    stCard.classList.toggle('is-muted', !!isMuted);

    if (stState && statusText) {
      const raw = String(statusText.textContent || '运行中').split('/')[0].trim();
      if (stState.textContent !== raw) stState.textContent = raw;
    }

    const metrics = readout.metrics || {};
    const defs = (w.machine.metrics || []).slice(0, 3);
    if (stMetrics && defs.length) {
      if (stMetrics.dataset.machine !== w.machine.id) {
        stMetrics.dataset.machine = w.machine.id;
        stMetrics.innerHTML = defs.map((m) => (
          `<div class="st-item"><span>${m.cn || m.label}</span><b data-st-id="${m.id}">—</b><em>${m.unit || ''}</em></div>`
        )).join('');
      }
      defs.forEach((m) => {
        const node = stMetrics.querySelector('[data-st-id="' + m.id + '"]');
        if (!node) return;
        const val = metrics[m.id];
        const digits = m.digits === undefined ? 1 : m.digits;
        const txt = Number.isFinite(val) ? Number(val).toFixed(digits) : '—';
        if (node.textContent !== txt) node.textContent = txt;
      });
    }

    if (stWarn && statusDetail) {
      const det = String(statusDetail.textContent || '');
      const idx = det.indexOf('[安全试错]');
      if ((isWarn || isBad) && idx >= 0) {
        stWarn.textContent = det.slice(idx + 6).trim();
        stWarn.hidden = false;
      } else {
        stWarn.hidden = true;
      }
    }
  }

  if (stCard) {
    stCard.addEventListener('click', () => {
      if (!calm) setCalm(true);
      setDrawer('console');
    });
  }
  setInterval(() => {
    syncTelemetryVisibility();
    refreshTelemetry();
  }, 240);

  /* ---------------- Event Wiring ---------------- */

  rail.addEventListener('click', (event) => {
    const b = event.target.closest('[data-calm]');
    if (!b) return;
    const id = b.dataset.calm;
    if (id === 'full') return setCalm(!calm);
    if (id === 'guide') { if (ML.Guide) ML.Guide.start({ force: true }); return; }
    if (!calm) setCalm(true);
    setDrawer(open === id ? 'none' : id);
  });

  const dockShell = document.getElementById('spatialDockShell');
  const host = dockShell || document.getElementById('workbenchView');
  if (host) {
    if (dockShell) {
      const sep = document.createElement('span');
      sep.className = 'spatial-dock-divider';
      sep.setAttribute('aria-hidden', 'true');
      dockShell.appendChild(sep);
    }
    host.appendChild(rail);
  }

  /* In Spatial Calm mode, panel collapse buttons dismiss the active drawer cleanly */
  document.querySelectorAll('[data-collapse]').forEach((btn) => {
    btn.addEventListener('click', (event) => {
      if (!calm) return;
      event.stopImmediatePropagation();
      setDrawer('none');
    }, true);
  });

  const zenBtn = document.getElementById('zenBtn');
  const zenExitBtn = document.getElementById('zenExitBtn');
  if (zenBtn) zenBtn.addEventListener('click', () => setZen(!zen));
  if (zenExitBtn) zenExitBtn.addEventListener('click', () => setZen(false));

  /* Observe lab panel open/close to keep telemetry HUD cleanly out of the way */
  const labPanel = document.getElementById('labPanel');
  if (labPanel && window.MutationObserver) {
    new MutationObserver(() => {
      if (labPanel.classList.contains('is-open') && calm && open === 'structure') setDrawer('none');
      syncTelemetryVisibility();
    }).observe(labPanel, { attributes: true, attributeFilter: ['class'] });
  }

  /* Observe machine-open & active tab changes */
  if (window.MutationObserver) {
    new MutationObserver(() => {
      if (!body.classList.contains('machine-open') && zen) setZen(false);
      syncTelemetryVisibility();
      requestAnimationFrame(() => {
        moveLensSlider(true);
        syncMachineTabSlider(true);
      });
    }).observe(body, { attributes: true, attributeFilter: ['class'] });
  }

  window.addEventListener('resize', () => {
    if (open === 'field' && calm) placeSoloFieldPanel();
    moveLensSlider(true);
    syncMachineTabSlider(true);
  });

  /* Keyboard shortcuts: Z for Zen mode; Esc hierarchy */
  window.addEventListener('keydown', (event) => {
    if (!body.classList.contains('machine-open')) return;
    if (event.target && /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) return;

    if ((event.key === 'z' || event.key === 'Z') && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (document.querySelector('.knowledge-overlay.is-open, .info-sheet.is-open')) return;
      event.preventDefault();
      setZen(!zen);
      return;
    }

    if (event.key !== 'Escape') return;
    if (zen) { event.stopImmediatePropagation(); setZen(false); return; }
    if (ML.Guide && ML.Guide.isActive()) return;
    if (document.querySelector('.knowledge-overlay.is-open, .lab-panel.is-open, .info-sheet.is-open, .perf-panel.is-open')) return;
    const w = wb();
    if (w && w.knowledgeOpen) return;
    if (open !== 'none') { event.stopImmediatePropagation(); setDrawer('none'); return; }
    if (w && w.selectedId) return;
    event.stopImmediatePropagation();
    const home = document.getElementById('backHome');
    if (home) home.click();
  }, true);

  setCalm(calm);
  requestAnimationFrame(() => {
    moveLensSlider(true);
    syncMachineTabSlider(true);
  });

  ML.UICalm = {
    mode: MODE,
    isCalm: () => calm,
    setCalm,
    setDrawer,
    drawer: () => open,
    setZen,
    isZen: () => zen,
    placeFieldPanel: placeSoloFieldPanel,
    syncMachineTabSlider
  };
})(window.MotorLab);
