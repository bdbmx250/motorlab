/* MotorLab workbench: machine lifecycle, 3D selection, simulation UI, charts. */
(function (global) {
  const ML = global.MotorLab;
  const THREE = global.THREE;

  const FIELD_TRANSITION_MS = 900;
  const FIELD_PART_OFFSET = 0.3;
  const FIELD_PART_FADE_END = 0.72;

  class Workbench {
    constructor(options) {
      ML.activeWorkbench = this; /* debug / automation hook */
      this.stage = options.stage;
      this.dom = options.dom;
      this.machine = null;
      this.visual = null;
      this.state = null;
      this.inputs = {};
      this.params = {};
      this.paramDefs = [];
      this.consoleTab = 'run';
      this.machineLoadListeners = [];
      this.tabListeners = [];
      this.paramListeners = [];
      this.parts = new Map();
      this.pickables = [];
      this.selectedId = null;
      this.hoveredId = null;
      this.previewId = null;
      this.pointer = new THREE.Vector2();
      this.raycaster = new THREE.Raycaster();
      this.pointerInside = false;
      this.pointerDown = false;
      this.downX = 0;
      this.downY = 0;
      this.downTime = 0;
      this.running = true;
      this.fieldVisible = true;
      this.fieldIsolation = null;
      this.fieldMix = 0;
      this.fieldTarget = 0;
      this.fieldTransition = null;
      this.exploded = false;
      this.explodeValue = 0;
      this.explodeFrom = 0;
      this.explodeTarget = 0;
      this.explodeStart = 0;
      this.chartMode = null;
      this.chartView = 'curve';
      this.knowledgeOpen = false;
      this.activeTopic = null;
      this.previousFocus = null;
      this.partBox = new THREE.Box3();
      this.partCenter = new THREE.Vector3();
      this.partSize = new THREE.Vector3();
      this.tmpVec = new THREE.Vector3();
      this.lastMetrics = 0;
      this.lastChart = 0;
      this.lastRaycast = 0;
      this.animTime = 0;
      this.renderEnabled = true;
      this.testMode = 'normal';
      this._forceChartResize = true;
      this._legendCache = '';
      this._chartTitleCache = '';
      this._chartNoteCache = '';
      this._metricEls = {};
      this._dataEls = {};
      this.selectionRig = null;
      this.initSelectionRig();
      this.bindStatic();
    }

    /* ---------------- scene lifecycle ---------------- */

    open(machineId, isInitial) {
      const machine = ML.machineMap.get(machineId);
      if (!machine) return false;
      if (this.machine && this.machine.id === machineId) return true;
      this.unload();
      this.stage.setExplodedLighting(false);
      this.machine = machine;
      this.running = true;
      this.fieldVisible = true;
      this.fieldMix = 0;
      this.fieldTarget = 0;
      this.fieldTransition = null;
      this.exploded = false;
      this.testMode = 'normal';
      this.explodeValue = 0;
      this.explodeFrom = 0;
      this.explodeTarget = 0;
      this.explodeStart = 0;
      this.selectedId = null;
      this.hoveredId = null;
      this.previewId = null;
      this.inputs = {};
      (machine.controls || []).forEach((control) => {
        this.inputs[control.id] = control.value;
      });
      /* Design parameters are reset to each machine's teaching defaults on every
         load, so a page refresh (or a machine switch) never inherits edited values. */
      this.paramDefs = (machine.params || []).slice();
      this.params = {};
      this.paramDefs.forEach((param) => { this.params[param.id] = param.value; });
      this.axialView = false;
      this.stage.defaultDirection = new THREE.Vector3().fromArray(machine.viewDirection || [0.58, 0.32, 0.76]).normalize();
      this.buildUI();
      this.buildScene();
      this.resizeChart();
      this.updateAll();
      this.setConsoleTab('run');
      this.syncMmfBar();
      if (machine.defaultAxialView && this.fieldVisible) {
        this.axialView = true;
        this.fitAxial();
      } else {
        this.stage.fitToObject(this.visual.root, this.getSafeArea(), machine.fitPadding || 1.06);
      }
      this.updateExplodeHint();
      document.body.classList.remove('is-paused');
      this.syncMmfBar();
      return true;
    }

    unload() {
      if (this.mmfBar) this.mmfBar.hidden = true;
      this.exitFieldContext(true);
      if (!this.visual) return;
      const sceneRoot = this.visual.sceneRoot || this.visual.root;
      this.stage.scene.remove(sceneRoot);
      ML.disposeObject(sceneRoot);
      this.stage.setExplodedLighting(false);
      if (this.selectionRig) this.selectionRig.visible = false;
      this.parts.clear();
      this.pickables = [];
      this.visual = null;
      this.state = null;
      this.machine = null;
      this.selectedId = null;
      this.hoveredId = null;
      this.knowledgeOpen = false;
      this.syncMmfBar();
      this.hideTooltip();
    }

    buildScene() {
      const machine = this.machine;
      if (!machine) return;
      const sceneRoot = new THREE.Group();
      sceneRoot.name = machine.id + '-root';
      this.stage.scene.add(sceneRoot);
      const context = {
        THREE,
        ML,
        Materials: ML.Materials,
        Charts: ML.Charts,
        stage: this.stage,
        scene: this.stage.scene,
        machine
      };
      const built = machine.build(context) || {};
      const root = built.root || new THREE.Group();
      root.name = machine.id + '-assembly';
      if (root.parent !== sceneRoot) sceneRoot.add(root);

      // Sit the assembly on the laboratory floor.
      root.updateMatrixWorld(true);
      let box = new THREE.Box3().setFromObject(root);
      root.position.y += this.stage.floorY - box.min.y + 0.12;
      root.updateMatrixWorld(true);
      box = new THREE.Box3().setFromObject(root);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      this.stage.controls.target.copy(center);
      if (this.stage.contactShadow) {
        this.stage.contactShadow.position.x = center.x;
        this.stage.contactShadow.position.z = center.z;
        const scale = Math.max(0.8, Math.min(3.2, Math.max(size.x, size.z) / 3.4));
        this.stage.contactShadow.scale.set(scale, scale, scale);
      }

      this.visual = {
        root: root,
        sceneRoot: sceneRoot,
        groups: built.groups || {},
        extras: built.extras || {},
        machine: machine,
        context: context
      };

      this.parts.clear();
      this.pickables = [];
      (machine.parts || []).forEach((spec) => {
        const group = built.groups && built.groups[spec.id];
        if (!group) return;
        group.name = 'part-' + spec.id;
        group.userData.partId = spec.id;
        group.userData.basePosition = group.position.clone();
        const materials = [];
        const explodeLeads = [];
        group.traverse((object) => {
          if (!object.isMesh) return;
          object.userData.partId = spec.id;
          if (object.userData.explodeHide) explodeLeads.push(object);
          if (object.material) {
            const list = Array.isArray(object.material) ? object.material : [object.material];
            const cloned = list.map((material) => {
              const clone = material.clone();
              if (material.userData) clone.userData = Object.assign({}, material.userData);
              if (material.color) clone.userData.baseColor = material.color.clone();
              if (material.emissive) {
                clone.userData.baseEmissive = material.emissive.clone();
                clone.userData.baseEmissiveIntensity = material.emissiveIntensity === undefined ? 1 : material.emissiveIntensity;
              }
              if (material.envMapIntensity !== undefined) clone.userData.baseEnvMapIntensity = material.envMapIntensity;
              return clone;
            });
            object.material = Array.isArray(object.material) ? cloned : cloned[0];
            cloned.forEach((material) => materials.push(material));
          }
          this.pickables.push(object);
        });
        let anchor = null;
        if (spec.anchor) {
          anchor = new THREE.Object3D();
          anchor.position.fromArray(spec.anchor);
          group.add(anchor);
        } else {
          const b = new THREE.Box3().setFromObject(group);
          anchor = new THREE.Object3D();
          anchor.position.copy(b.getCenter(new THREE.Vector3()));
          root.add(anchor);
        }
        this.parts.set(spec.id, { spec, group, materials, anchor, explodeLeads });
      });

      this.state = machine.sim.create(machine);
      this.state.params = Object.assign({}, this.params);
      if (machine.sim.onParams) machine.sim.onParams(this.state, this.inputs, this.state.params, this.visual);
      if (machine.sim.onInput) machine.sim.onInput(this.state, this.inputs, this.visual);
      this.visual.root.traverse((object) => {
        if (object.isMesh) {
          object.castShadow = object.castShadow !== false;
          object.receiveShadow = true;
        }
      });
      this.applyFieldVisibility();
      this.updateHighlights();
      this.resetExplodedPositions();
    }

    resetExplodedPositions() {
      this.parts.forEach((part) => {
        part.group.position.copy(part.group.userData.basePosition);
        if (part.explodeLeads) part.explodeLeads.forEach((lead) => { lead.visible = true; });
      });
    }

    /* ---------------- UI construction ---------------- */

    buildUI() {
      const machine = this.machine;
      document.body.classList.add('machine-open');
      this.dom.structureTitle.textContent = machine.structureTitle || '结构解剖';
      this.dom.structureFoot.textContent = machine.structureFoot || machine.en;
      this.dom.consoleTitle.textContent = machine.consoleTitle || '运行控制';
      this.dom.consoleKicker.textContent = machine.consoleKicker || '运行控制';
      this.dom.consoleLead.textContent = machine.consoleLead || '调节参数，实时观察电磁响应。';
      this.dom.consoleTag.textContent = machine.consoleTag || 'SIMULATION';
      this.dom.partCount.textContent = (machine.parts || []).length + ' MODULES';
      this.dom.massGauge.querySelector('b').textContent = String(Math.round((machine.parts || []).reduce((sum, part) => sum + (part.mass || 0), 0)));
      this.dom.ctaSub.textContent = machine.ctaSub || '公式 · 特性 · 实验提示';
      this.dom.stageMode.textContent = machine.stageMode || 'STRUCTURE / CUTAWAY';

      this.dom.partsList.innerHTML = (machine.parts || []).map((part, index) => `
        <button class="part-row" type="button" data-part-id="${part.id}" style="--row-accent:${part.accent || machine.accent}" aria-pressed="false">
          <span class="part-num">${String(index + 1).padStart(2, '0')}</span>
          <span class="part-copy"><span class="part-name">${part.name}</span><span class="part-en">${part.en}</span></span>
          <span class="part-mass">${Number(part.mass || 0).toFixed(1)}<small>KG</small></span>
        </button>
      `).join('');
      this.dom.partsList.querySelectorAll('[data-part-id]').forEach((row) => {
        const id = row.dataset.partId;
        row.addEventListener('mouseenter', () => this.setPreview(id));
        row.addEventListener('mouseleave', () => this.setPreview(null));
        row.addEventListener('click', () => this.selectPart(id));
      });
      this.dom.partDetail.style.setProperty('--detail-accent', machine.accent);
      this.renderDetail();

      this.dom.metricGrid.innerHTML = (machine.metrics || []).map((metric) => `
        <div class="live-metric" style="--metric-accent:${metric.accent || machine.accent}">
          <span class="metric-label"><b>${metric.cn || metric.label}</b><small>${metric.label}</small></span>
          <strong><b id="metric-${metric.id}">—</b><small>${metric.unit || ''}</small></strong>
          <i class="metric-bar"><em id="bar-${metric.id}"></em></i>
        </div>
      `).join('');
      this._metricEls = {};
      (machine.metrics || []).forEach((metric) => {
        this._metricEls[metric.id] = {
          value: document.getElementById('metric-' + metric.id),
          bar: document.getElementById('bar-' + metric.id)
        };
      });
      this.dom.sliderStack.innerHTML = (machine.controls || []).map((control) => `
        <div class="slider-block${control.modes ? ' is-mode-control' : ''}" data-control-row="${control.id}" style="--slider-accent:${control.accent || machine.accent}">
          <div class="slider-label">
            <span>${control.label} <small>${control.en || ''}</small></span>
            <span class="slider-value-edit"><input id="control-${control.id}" type="number" min="${control.min}" max="${control.max}" step="${control.step}" value="${this.formatControl(control, control.value)}" aria-label="${control.label} 数值"><small>${control.unit || ''}</small></span>
          </div>
          <input class="range-input ${control.className || ''}" id="input-${control.id}" type="range" min="${control.min}" max="${control.max}" step="${control.step}" value="${control.value}" aria-label="${control.label}" />
          <div class="range-scale"><span>${control.scaleMin || control.min}</span><span>${control.scaleMax || control.max}</span></div>
        </div>
      `).join('');
      (machine.controls || []).forEach((control) => {
        const input = document.getElementById('input-' + control.id);
        const valueEl = document.getElementById('control-' + control.id);
        const row = input.closest('.slider-block');
        const update = (fromNumber) => {
          let raw = Number(fromNumber ? valueEl.value : input.value);
          if (!Number.isFinite(raw)) raw = Number(this.inputs[control.id]);
          const value = ML.clamp(raw, Number(control.min), Number(control.max));
          this.inputs[control.id] = value;
          input.value = value;
          valueEl.value = this.formatControl(control, value);
          if (row) {
            row.classList.toggle('is-limit', value <= Number(control.min) || value >= Number(control.max));
            row.classList.toggle('is-dragging', false);
          }
          this.updateSliderFill(input);
          if (this.machine.sim.onInput) this.machine.sim.onInput(this.state, this.inputs, this.visual);
          this.updateReadout(true);
          /* 异步机供电频率滑块 → 底部磁场慢放频率同步。 */
          if (control.id === 'frequency' && this.machine.id === 'induction') this.syncDisplayHzFromSupply();
        };
        input.addEventListener('input', () => update(false));
        input.addEventListener('pointerdown', () => { if (row) row.classList.add('is-dragging'); });
        input.addEventListener('pointerup', () => { if (row) row.classList.remove('is-dragging'); });
        valueEl.addEventListener('input', () => update(true));
        valueEl.addEventListener('change', () => update(true));
        valueEl.addEventListener('blur', () => update(true));
        this.updateSliderFill(input);
        if (row) row.classList.toggle('is-limit', Number(input.value) <= Number(control.min) || Number(input.value) >= Number(control.max));
      });
      this.applyControlVisibility();

      this.setChartView('curve');
      this.dom.chartTabs.innerHTML = (machine.charts || []).map((chart) => `
        <button type="button" data-chart="${chart.id}">${chart.label}</button>
      `).join('');
      this.dom.chartTabs.querySelectorAll('[data-chart]').forEach((button) => {
        button.addEventListener('click', () => this.setChartMode(button.dataset.chart));
      });
      this.chartMode = machine.charts && machine.charts[0] ? machine.charts[0].id : null;
      this.updateChartTabs();

      this.dom.dataStrip.innerHTML = (machine.dataFields || []).map((field) => `
        <div><span>${field.label}</span><b id="data-${field.id}">—</b></div>
      `).join('');
      this._dataEls = {};
      (machine.dataFields || []).forEach((field) => {
        this._dataEls[field.id] = document.getElementById('data-' + field.id);
      });

      this.dom.dockLegend.innerHTML = ML.Theme ? ML.Theme.mapHtml((machine.legend || []).map((item) => `<span><i style="background:${item.color};box-shadow:0 0 7px ${item.color}"></i>${item.label}</span>`).join('')) : (machine.legend || []).map((item) => `<span><i style="background:${item.color};box-shadow:0 0 7px ${item.color}"></i>${item.label}</span>`).join('');
      this.dom.knowledgeNav.innerHTML = (machine.knowledge || []).map((topic, index) => `
        <button type="button" data-topic="${topic.id}" class="${index === 0 ? 'active' : ''}" role="tab">
          <span>${String(index + 1).padStart(2, '0')}</span>
          <span><b>${topic.title}</b><small>${topic.kicker || ''}</small></span>
        </button>
      `).join('');
      this.dom.knowledgeNav.querySelectorAll('[data-topic]').forEach((button) => {
        button.addEventListener('click', () => this.renderTopic(button.dataset.topic));
      });
      this.activeTopic = machine.knowledge && machine.knowledge[0] ? machine.knowledge[0].id : null;
      if (this.activeTopic) this.renderTopic(this.activeTopic, false);
      this.dom.knowledgeKicker.textContent = 'MOTORLAB / ' + machine.en;
      this.dom.knowledgeTitle.textContent = machine.title + ' · 原理讲解';
      this.dom.knowledgeMeta.textContent = machine.knowledgeMeta || 'THEORY / FORMULA / EXPERIMENT';
      this.dom.fluxLabel.textContent = machine.fieldLabel || '磁场';
      this.dom.explodeLabel.textContent = '外壳剖解';
      this.updateRunUI();
      if (this.onMachineLoad) this.onMachineLoad(this.machine);
      (this.machineLoadListeners || []).forEach((listener) => listener(this.machine));
    }

    getReadout() {
      if (!this.machine || !this.state) return null;
      return this.machine.sim.readout(this.state, this.inputs) || null;
    }

    onMachineLoadAdd(listener) {
      if (typeof listener === 'function') this.machineLoadListeners.push(listener);
    }

    onTabChangeAdd(listener) {
      if (typeof listener === 'function') this.tabListeners.push(listener);
    }

    onParamsChangeAdd(listener) {
      if (typeof listener === 'function') this.paramListeners.push(listener);
    }

    setConsoleTab(tab) {
      const next = ['run', 'design', 'report'].includes(tab) ? tab : 'run';
      this.consoleTab = next;
      if (!this.consoleTabs) this.consoleTabs = document.getElementById('consoleTabs');
      if (!this.runPanel) this.runPanel = document.getElementById('runPanel');
      if (!this.designPanel) this.designPanel = document.getElementById('designPanel');
      if (!this.reportPanel) this.reportPanel = document.getElementById('reportPanel');
      if (this.consoleTabs) {
        this.consoleTabs.querySelectorAll('[data-console-tab]').forEach((button) => {
          const active = button.dataset.consoleTab === next;
          button.classList.toggle('is-active', active);
          button.setAttribute('aria-selected', active ? 'true' : 'false');
        });
      }
      if (this.runPanel) this.runPanel.hidden = next !== 'run';
      if (this.designPanel) this.designPanel.hidden = next !== 'design';
      if (this.reportPanel) this.reportPanel.hidden = next !== 'report';
      const consolePanel = document.getElementById('consolePanel');
      if (consolePanel) consolePanel.scrollTop = 0;
      if (this.dom.consoleTag) this.dom.consoleTag.textContent = next === 'run' ? (this.machine && this.machine.consoleTag || 'SIMULATION') : (next === 'design' ? 'DESIGN / 教学估算' : 'REPORT / 教学仿真');
      this.tabListeners.forEach((listener) => listener(next, this.machine));
      if (next === 'run') {
        requestAnimationFrame(() => {
          this._forceChartResize = true;
          this.resizeChart();
        });
      }
    }

    getParamDefs() {
      return this.paramDefs || [];
    }

    getParamSettings() {
      return Object.assign({}, this.params);
    }

    /* 底部「显示频率」是 50 Hz 的慢放比例：0.75 Hz ↔ 50 Hz。 */
    displayHzForSupply(frequency) {
      const f = Number(frequency);
      if (!Number.isFinite(f) || f <= 0) return 0.75;
      return ML.clamp(Number((0.75 * f / 50).toFixed(2)), 0.1, 2.0);
    }

    /* 当前机型的实际供电频率（用于 mmfHzOut 与双向联动）。DC 无交流供电。 */
    supplyFrequency(machineId) {
      const id = machineId || (this.machine && this.machine.id);
      if (id === 'induction') {
        const f = Number(this.inputs.frequency);
        return Number.isFinite(f) && f > 0 ? f : 50;
      }
      if (id === 'synchronous') {
        const f = Number(this.params.f);
        return Number.isFinite(f) && f > 0 ? f : 50;
      }
      if (id === 'transformer') return 50;
      return null;
    }

    /* 反向联动：右侧频率/参数变化时，把底部慢放滑块与输出文字同步过去。 */
    syncDisplayHzFromSupply() {
      if (!this.state || !this.machine) return;
      const id = this.machine.id;
      if (id !== 'induction' && id !== 'synchronous') return;
      const f = this.supplyFrequency(id);
      if (!Number.isFinite(f) || f <= 0) return;
      const displayHz = this.displayHzForSupply(f);
      if (!this.state.fieldDemo) {
        this.state.fieldDemo = { view: 'phases+sum', caseId: 'balanced', displayHz: 0.75, showLegacyHalo: false };
      }
      this.state.fieldDemo.displayHz = displayHz;
      this.syncMmfBar();
    }

    /* 正向联动：拖慢放频率 → 反推实际供电频率，让右侧转速/转矩/效率一起变。 */
    applyDisplayHzToSupply(displayHz) {
      if (!this.machine) return;
      const hz = Number(displayHz);
      if (!Number.isFinite(hz)) return;
      const fActual = ML.clamp(Math.round(50 * hz / 0.75), 10, 60);
      if (this.machine.id === 'induction') {
        this.setInput('frequency', fActual);
      } else if (this.machine.id === 'synchronous') {
        /* 同步机 f 参数下限已放宽到 25 Hz，这里按 30~60 Hz 教学范围取整。 */
        this.setParam('f', ML.clamp(fActual, 30, 60));
      }
    }

    /* 参数改动后，把「运行」页的滑块同步到新的额定运行点。
       changedIds 为空表示全量同步；否则只同步受影响的输入。 */
    syncRatedInputsFromParams(changedIds) {
      if (!this.machine) return;
      const changed = Array.isArray(changedIds) ? changedIds.filter(Boolean) : [];
      const full = !changed.length || (this.paramDefs.length > 0 && this.paramDefs.every((def) => changed.includes(def.id)));
      const has = (id) => full || changed.includes(id);
      const p = this.params || {};
      const write = (inputId, value) => {
        if (this.setInput(inputId, value)) return;
        const control = (this.machine.controls || []).find((item) => item.id === inputId);
        if (control) this.inputs[inputId] = ML.clamp(Number(value), Number(control.min), Number(control.max));
      };
      const machineId = this.machine.id;
      if (machineId === 'dc') {
        if (has('vRated')) write('armatureVoltage', p.vRated);
        if (has('tRated')) write('loadTorque', p.tRated);
        if (full) write('fieldCurrent', 1.1);
      } else if (machineId === 'induction') {
        if (has('fRated')) write('frequency', p.fRated);
        if (has('vRated')) write('voltage', 1.0);
        if ((has('pn') || has('fRated') || has('polePairs')) && !changed.includes('tRated')) {
          const ns = 60 * Number(p.fRated) / Math.max(1, Number(p.polePairs));
          const tN = ML.clamp(Number((9550 * Number(p.pn) / (ns * 0.96)).toFixed(1)), 2, 45);
          p.tRated = tN;
          if (this.state && this.state.params) this.state.params.tRated = tN;
          write('load', tN);
        }
        if (has('tRated')) write('load', p.tRated);
      } else if (machineId === 'synchronous') {
        if (has('ifRated')) write('fieldCurrent', p.ifRated);
        if (has('vRated')) write('gridVoltage', 1.0);
        if ((has('sKva') || has('f') || has('polePairs')) && !changed.includes('tRated')) {
          const ns = 60 * Number(p.f) / Math.max(1, Number(p.polePairs));
          const tN = ML.clamp(Number((9550 * (Number(p.sKva) * 0.8) / ns).toFixed(1)), 2, 45);
          p.tRated = tN;
          if (this.state && this.state.params) this.state.params.tRated = tN;
          write('loadTorque', tN);
        }
        if (has('tRated')) write('loadTorque', p.tRated);
      } else if (machineId === 'transformer') {
        if (has('ratedKva') || full) {
          write('primaryVoltage', 10.0);
          write('load', 100);
        }
      }
    }

    setParam(id, value, options) {
      const opts = options || {};
      const def = (this.paramDefs || []).find((param) => param.id === id);
      if (!def) return false;
      const numeric = Number(value);
      if (!Number.isFinite(numeric)) return false;
      const next = ML.clamp(id === 'polePairs' ? Math.round(numeric) : numeric, def.min, def.max);
      const changed = this.params[id] !== next;
      this.params[id] = next;
      if (this.state) {
        if (!this.state.params) this.state.params = {};
        this.state.params[id] = next;
      }
      if (!changed && !opts.force) return false;
      /* 先把额定工况滑块同步到新参数（Ra/Ke/Kt/r1/r2/x/xs/rs 等都会影响额定点），
         再刷新读数并把最新 params + readout 交给设计页监听者。 */
      this.syncRatedInputsFromParams([id]);
      if (this.state && this.machine.sim.onParams) this.machine.sim.onParams(this.state, this.inputs, this.params, this.visual);
      if (this.state && this.machine.sim.onInput) this.machine.sim.onInput(this.state, this.inputs, this.visual);
      this.syncDisplayHzFromSupply();
      this.updateReadout(true);
      this.paramListeners.forEach((listener) => listener(this.params, this.getReadout()));
      return true;
    }

    applyParams(values, options) {
      const opts = options || {};
      const keys = Object.keys(values || {});
      if (!keys.length) return false;
      keys.forEach((id) => {
        const def = (this.paramDefs || []).find((param) => param.id === id);
        if (!def) return;
        const numeric = Number(values[id]);
        if (!Number.isFinite(numeric)) return;
        this.params[id] = ML.clamp(id === 'polePairs' ? Math.round(numeric) : numeric, def.min, def.max);
        if (this.state) {
          if (!this.state.params) this.state.params = {};
          this.state.params[id] = this.params[id];
        }
      });
      this.syncRatedInputsFromParams(keys);
      this.syncDisplayHzFromSupply();
      if (this.state && this.machine.sim.onParams) this.machine.sim.onParams(this.state, this.inputs, this.params, this.visual);
      if (this.state && this.machine.sim.onInput) this.machine.sim.onInput(this.state, this.inputs, this.visual);
      this.updateReadout(true);
      this.paramListeners.forEach((listener) => listener(this.params, this.getReadout()));
      if (!opts.silent && ML.showToast) ML.showToast(opts.message || '设计参数已写入仿真 · 教学估算', 2200);
      return true;
    }

    resetParams(options) {
      const values = {};
      (this.paramDefs || []).forEach((param) => { values[param.id] = param.value; });
      return this.applyParams(values, Object.assign({ message: '已恢复该机型的教学默认参数' }, options || {}));
    }

    /* Render any chart into an arbitrary canvas (used by the report page). */
    drawChartTo(canvas, mode) {
      if (!this.machine || !this.state || !canvas) return false;
      const chartId = mode || this.chartMode;
      const prep = ML.Charts.prepare(canvas, true);
      ML.Charts.clear(prep.ctx, prep.w, prep.h);
      this.machine.sim.drawChart(chartId, prep.ctx, prep.w, prep.h, this.state, this.inputs, this.visual);
      return true;
    }

    updateFormulaChain(readout) {
      if (!this.dom.chainList || !ML.formulaChain) return;
      const chain = ML.formulaChain(this.machine && this.machine.id, this.inputs, readout, this.params);
      const steps = (chain && chain.steps) || [];
      if (!steps.length) {
        this.dom.chainList.innerHTML = '<p class="chain-empty">当前机型暂无计算链。</p>';
        return;
      }
      this.dom.chainList.innerHTML = steps.map((step, index) => (
        '<div class="chain-step">' +
          '<span class="chain-index">' + String(index + 1).padStart(2, '0') + '</span>' +
          '<div class="chain-main"><span class="chain-tag">' + step.tag + '</span><b class="chain-formula">' + step.formula + '</b></div>' +
          '<span class="chain-value">' + step.value + '</span>' +
        '</div>'
      )).join('');
    }

    applyControlVisibility() {
      if (!this.machine || !this.dom.sliderStack) return;
      (this.machine.controls || []).forEach((control) => {
        const row = this.dom.sliderStack.querySelector('[data-control-row="' + control.id + '"]');
        if (!row) return;
        row.hidden = !!(control.modes && !control.modes.includes(this.testMode));
      });
    }

    setMode(mode) {
      this.testMode = mode || 'normal';
      if (this.machine && this.machine.sim.setMode) {
        this.machine.sim.setMode(this.state, this.testMode);
      }
      this.applyControlVisibility();
      this.updateReadout(true);
      this.drawChart();
    }

    setInput(id, value) {
      if (!this.machine) return false;
      const control = (this.machine.controls || []).find((item) => item.id === id);
      const input = document.getElementById('input-' + id);
      if (!control || !input) return false;
      const next = ML.clamp(Number(value), Number(control.min), Number(control.max));
      input.value = next;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }

    formatControl(control, value) {
      const digits = control.digits === undefined ? (Number(control.step) < 1 ? 2 : 0) : control.digits;
      return Number(value).toFixed(digits);
    }

    updateSliderFill(input) {
      const min = Number(input.min);
      const max = Number(input.max);
      const value = Number(input.value);
      const pct = max > min ? ((value - min) / (max - min)) * 100 : 50;
      input.style.setProperty('--fill', pct.toFixed(2) + '%');
    }

    updateChartTabs() {
      this.dom.chartTabs.querySelectorAll('[data-chart]').forEach((button) => {
        button.classList.toggle('active', button.dataset.chart === this.chartMode);
      });
    }

    /* ---------------- simulation ---------------- */

    updateAll() {
      this.updateRunUI();
      this.updateReadout(true);
      this.resizeChart();
    }

    update(dt, now) {
      if (!this.visual || !this.state) return;
      this.animTime += dt;
      if (this.running) {
        this.machine.sim.step(this.state, Math.min(dt, 0.05), this.inputs, this.visual);
      }
      if (this.machine.sim.animate) {
        this.machine.sim.animate(this.state, Math.min(dt, 0.05), this.inputs, this.visual);
      }
      const seqDemo = this.state.fieldDemo;
      if (seqDemo && seqDemo.sequence) {
        const order = ['phaseA', 'phaseB', 'phaseC', 'balanced'];
        const idx = Math.floor((now - (this.seqStart || now)) / 3200) % order.length;
        if (seqDemo.caseId !== order[idx]) this.setFieldDemo({ caseId: order[idx] });
      }
      if (this.fieldPanel && this.visual.extras && this.visual.extras.panelData) {
        if (now - (this.lastPanelPlace || 0) > 500) { this.lastPanelPlace = now; this.placeFieldPanel(); }
        this.fieldPanel.draw(this.visual.extras.panelData);
      }
      this.updateFieldTransition(now);
      this.updateExplosion(now);
      this.updateSelectionRig();
      this.updateTooltip();
      const perf = ML.Perf;
      const metricInterval = perf ? perf.uiInterval : 96;
      const chartInterval = perf ? perf.chartInterval : 52;
      if (now - this.lastMetrics > metricInterval) {
        this.lastMetrics = now;
        this.updateReadout();
      }
      if (!this.knowledgeOpen && now - this.lastChart > chartInterval) {
        this.lastChart = now;
        this.drawChart();
      }
      this.stage.update(dt, now / 1000);
      if (this.renderEnabled && !this.knowledgeOpen) this.stage.render();
    }

    updateReadout(force) {
      if (!this.machine || !this.state) return;
      const readout = this.machine.sim.readout(this.state, this.inputs) || {};
      const metrics = readout.metrics || {};
      (this.machine.metrics || []).forEach((metric) => {
        const els = this._metricEls[metric.id] || {};
        const value = metrics[metric.id];
        const text = Number.isFinite(value) ? Number(value).toFixed(metric.digits === undefined ? 1 : metric.digits) : '—';
        if (els.value && els.value.textContent !== text) els.value.textContent = text;
        if (els.bar && metric.max) {
          const width = ML.clamp(Math.abs(value || 0) / metric.max * 100, 0, 100).toFixed(1) + '%';
          if (els.bar.style.width !== width) els.bar.style.width = width;
        }
      });
      const data = readout.data || {};
      (this.machine.dataFields || []).forEach((field) => {
        const el = this._dataEls[field.id];
        if (!el) return;
        const value = data[field.id];
        const text = value === undefined || value === null ? '—' : (field.format ? field.format(value) : String(value));
        if (el.textContent !== text) el.textContent = text;
      });
      let angleText = this.dom.stageAngle.textContent;
      if (readout.stageAngleText) angleText = readout.stageAngleText;
      else if (readout.stageAngle !== undefined) angleText = 'θ ' + Number(readout.stageAngle).toFixed(1).padStart(5, '0') + '°';
      if (this.dom.stageAngle.textContent !== angleText) this.dom.stageAngle.textContent = angleText;

      const title = readout.chartTitle || (this.machine.charts || []).find((chart) => chart.id === this.chartMode)?.title || '实时曲线';
      if (this._chartTitleCache !== title) {
        this._chartTitleCache = title;
        this.dom.chartTitle.textContent = title;
      }
      const note = readout.chartNote || '';
      if (this._chartNoteCache !== note) {
        this._chartNoteCache = note;
        this.dom.chartNote.textContent = note;
      }
      if (readout.chartReadout !== undefined && this.dom.chartReadout.textContent !== readout.chartReadout) {
        this.dom.chartReadout.textContent = readout.chartReadout;
      }
      if (Array.isArray(readout.status)) {
        this.dom.runChip.lastChild.textContent = readout.status[0];
        this.dom.runChip.classList.toggle('is-paused', !!readout.status[1]);
      }
      const legendHtml = ML.Theme ? ML.Theme.mapHtml(readout.legend || '') : (readout.legend || '');
      if (legendHtml && this._legendCache !== legendHtml) {
        this._legendCache = legendHtml;
        this.dom.chartLegend.innerHTML = legendHtml;
      }
      const stageMode = readout.stageMode || this.machine.stageMode || 'STRUCTURE / CUTAWAY';
      if (this.dom.stageMode.textContent !== stageMode) this.dom.stageMode.textContent = stageMode;
      this.updateFormulaChain(readout);
      this.updateMachineStatus(readout);
      if (force) this.drawChart();
    }

    drawChart() {
      if (!this.machine || !this.state || !this.chartMode) return;
      const prep = ML.Charts.prepare(this.dom.chartCanvas, this._forceChartResize);
      this._forceChartResize = false;
      ML.Charts.clear(prep.ctx, prep.w, prep.h);
      const chartDef = (this.machine.charts || []).find((chart) => chart.id === this.chartMode);
      if (chartDef && chartDef.title && this._chartTitleCache !== chartDef.title) {
        this._chartTitleCache = chartDef.title;
        this.dom.chartTitle.textContent = chartDef.title;
      }
      this.machine.sim.drawChart(this.chartMode, prep.ctx, prep.w, prep.h, this.state, this.inputs, this.visual);
    }

    setChartMode(mode) {
      this.chartMode = mode;
      this.updateChartTabs();
      this.drawChart();
    }

    toggleChartLegend() {
      const card = this.dom.chartCard;
      if (!card) return;
      const hidden = card.classList.toggle('is-legend-hidden');
      const button = document.getElementById('legendToggle');
      if (button) button.setAttribute('aria-pressed', hidden ? 'false' : 'true');
    }

    setChartView(view) {
      this.chartView = view === 'formula' ? 'formula' : 'curve';
      if (this.dom.chartCard) this.dom.chartCard.classList.toggle('is-formula', this.chartView === 'formula');
      if (this.dom.chartViewToggle) {
        this.dom.chartViewToggle.querySelectorAll('[data-chart-view]').forEach((button) => {
          button.classList.toggle('is-active', button.dataset.chartView === this.chartView);
        });
      }
      if (this.chartView === 'curve') this._forceChartResize = true;
    }

    updateMachineStatus(readout) {
      if (!this.dom.machineStatus || !this.machine) return;
      const m = readout.metrics || {};
      const data = readout.data || {};
      let label = '运行中 / RUNNING';
      let detail = '';
      let tone = '';
      if (this.machine.id === 'transformer') {
        if (String(readout.stageMode || '').includes('SHORT')) {
          const n = readout.numbers || {};
          label = '短路试验 / SHORT-CIRCUIT';
          tone = 'is-warn';
          detail = 'U_k ' + Number(n.uk || 0).toFixed(0) + ' V · I_k ' + Number(n.ik || 0).toFixed(1) + ' A · cosφ ' + Number(n.cos || 0).toFixed(3);
          const hint = this.safetyHint(label);
          if (hint) detail += ' · [安全试错] ' + hint;
          this.dom.machineStatus.className = 'machine-status ' + tone;
          if (this.dom.machineStatusText) this.dom.machineStatusText.textContent = label;
          if (this.dom.machineStatusDetail) this.dom.machineStatusDetail.textContent = detail;
          return;
        }
        const load = Number(this.inputs.load) || 0;
        if (load <= 1) { label = '空载 / NO-LOAD'; tone = 'is-muted'; }
        else if (load < 30) { label = '轻载 / LIGHT LOAD'; tone = 'is-muted'; }
        else if (load < 99) { label = '负载运行 / ON LOAD'; }
        else if (load <= 101) { label = '额定负载 / RATED LOAD'; }
        else { label = '过载 / OVERLOAD'; tone = 'is-bad'; }
        detail = 'U₂ ' + (m.u2 === undefined ? '—' : Number(m.u2).toFixed(0) + ' V') + ' · I₁ ' + (m.i1 === undefined ? '—' : Number(m.i1).toFixed(1) + ' A') + ' · η ' + (m.efficiency === undefined ? '—' : Number(m.efficiency).toFixed(1) + '%');
      } else if (this.machine.id === 'dc') {
        if (this.inputs.fieldCurrent < 0.12) { label = '励磁过弱 / WEAK FIELD'; tone = 'is-warn'; }
        else if (Number(m.speed) > 3500) { label = '转速受限 / SPEED LIMIT'; tone = 'is-warn'; }
        else if (Number(m.current) > 120) { label = '启动电流冲击 / START CURRENT'; tone = 'is-warn'; }
        else if (Number(m.speed) < 260) { label = '启动中 / STARTING'; tone = 'is-muted'; }
        else { label = '电动运行 / MOTORING'; }
        detail = 'n ' + (m.speed === undefined ? '—' : Number(m.speed).toFixed(0) + ' rpm') + ' · Iₐ ' + (m.current === undefined ? '—' : Number(m.current).toFixed(1) + ' A') + ' · T ' + (m.torque === undefined ? '—' : Number(m.torque).toFixed(1) + ' N·m');
      } else if (this.machine.id === 'induction') {
        if (String(readout.stageMode || '').includes('LOCKED')) { label = '堵转 / LOCKED ROTOR'; tone = 'is-bad'; }
        else if (Number(m.slip) < 0) { label = '发电运行 / GENERATING'; tone = 'is-muted'; }
        else if (Number(m.slip) < 1) { label = '空载 / NO-LOAD'; tone = 'is-muted'; }
        else if (Number(m.speed) < (Number(this.inputs.frequency) * 60 / 2) * 0.85) { label = '启动中 / STARTING'; tone = 'is-muted'; }
        else { label = '电动运行 / MOTORING'; }
        detail = 'n ' + (m.speed === undefined ? '—' : Number(m.speed).toFixed(0) + ' rpm') + ' · s ' + (m.slip === undefined ? '—' : Number(m.slip).toFixed(1) + '%') + ' · T ' + (m.torque === undefined ? '—' : Number(m.torque).toFixed(1) + ' N·m');
      } else if (this.machine.id === 'synchronous') {
        const stage = String(readout.stageMode || '');
        const n = readout.numbers || {};
        if (stage.includes('SHORT-CIRCUIT')) {
          label = '发电机短路 / GEN SHORT-CIRCUIT';
          tone = 'is-warn';
          detail = 'I_f ' + Number(n.if || this.inputs.fieldCurrent || 0).toFixed(2) + ' A · I_k ' + Number(n.ik || 0).toFixed(2) + ' A';
          const hint = this.safetyHint(label);
          if (hint) detail += ' · [安全试错] ' + hint;
          this.dom.machineStatus.className = 'machine-status ' + tone;
          if (this.dom.machineStatusText) this.dom.machineStatusText.textContent = label;
          if (this.dom.machineStatusDetail) this.dom.machineStatusDetail.textContent = detail;
          return;
        }
        if (stage.includes('GENERATOR')) {
          label = '发电机空载 / GEN NO-LOAD';
          detail = 'I_f ' + Number(n.if || this.inputs.fieldCurrent || 0).toFixed(2) + ' A · U₀ ' + Number(n.u0 || 0).toFixed(0) + ' V';
          this.dom.machineStatus.className = 'machine-status is-muted';
          if (this.dom.machineStatusText) this.dom.machineStatusText.textContent = label;
          if (this.dom.machineStatusDetail) this.dom.machineStatusDetail.textContent = detail;
          return;
        }
        const lost = String(readout.stageMode || '').includes('LOSS');
        if (lost) { label = '失步 / LOSS OF SYNC'; tone = 'is-bad'; }
        else if (Number(this.inputs.loadTorque) < 0) { label = '发电机运行 / GENERATING'; }
        else { label = '电动机运行 / MOTORING'; }
        if (!lost && this.inputs.fieldCurrent > 2.2) label += ' · 过励';
        else if (!lost && this.inputs.fieldCurrent < 0.8) label += ' · 欠励';
        detail = 'δ ' + (m.delta === undefined ? '—' : Number(m.delta).toFixed(1) + '°') + ' · P ' + (data.power || '—') + ' · Q ' + (data.reactive || '—');
      }
      if ((tone === 'is-warn' || tone === 'is-bad') && detail) {
        const hint = this.safetyHint(label);
        if (hint) detail += ' · [安全试错] ' + hint;
      }
      this.dom.machineStatus.className = 'machine-status' + (tone ? ' ' + tone : '');
      if (this.dom.machineStatusText) this.dom.machineStatusText.textContent = label;
      if (this.dom.machineStatusDetail) this.dom.machineStatusDetail.textContent = detail;
    }

    /* 高危试错工况的教材机理提示。 */
    safetyHint(label) {
      const id = this.machine && this.machine.id;
      const text = String(label || '');
      if (id === 'dc') {
        if (text.includes('励磁过弱')) return 'n≈U/(CₑΦ)，Φ→0 会导致飞车';
        if (text.includes('转速受限')) return '弱磁升速已触及机械限速，实际弱磁过深会飞车';
        if (text.includes('启动电流')) return 'I_st=U/Rₐ，直接起动电流可达额定数十倍';
      } else if (id === 'induction') {
        if (text.includes('堵转')) return 's=1 时 I_st≈U/Z_k，全压堵转易烧绕组';
      } else if (id === 'synchronous') {
        if (text.includes('失步')) return 'δ>90° 电磁转矩下降，失去同步';
        if (text.includes('短路')) return '短路电流受 Xₛ 限制，持续运行会烧毁定子绕组';
      } else if (id === 'transformer') {
        if (text.includes('过载')) return 'β>1 时铜耗按 β² 增长，绕组温升迅速上升';
        if (text.includes('短路')) return '短路试验电流受 Z_k 限制，长时间运行会烧毁绕组';
      }
      return '';
    }

    resizeChart() {
      if (!this.machine) return;
      this._forceChartResize = true;
      this.drawChart();
    }

    onQualityChange() {
      this._forceChartResize = true;
      this.resizeChart();
    }

    /* ---------------- controls ---------------- */

    bindStatic() {
      const tabs = document.getElementById('consoleTabs');
      if (tabs) {
        tabs.addEventListener('click', (event) => {
          const button = event.target.closest('[data-console-tab]');
          if (button) this.setConsoleTab(button.dataset.consoleTab);
        });
      }
      this.dom.runBtn.addEventListener('click', () => this.toggleRun());
      this.dom.fluxBtn.addEventListener('click', () => this.toggleField());
      this.dom.explodeBtn.addEventListener('click', () => this.toggleExplode());
      this.dom.resetBtn.addEventListener('click', () => this.resetView());
      this.bindMmfBar();
      if (this.dom.chartViewToggle) {
        this.dom.chartViewToggle.querySelectorAll('[data-chart-view]').forEach((button) => {
          button.addEventListener('click', () => this.setChartView(button.dataset.chartView));
        });
      }
      /* 图例按钮只在初始化时绑定一次：避免随视图切换反复注册，导致点击切换失灵。 */
      const legendToggle = document.getElementById('legendToggle');
      if (legendToggle) legendToggle.addEventListener('click', () => this.toggleChartLegend());
      this.dom.knowledgeBtn.addEventListener('click', () => this.openKnowledge());
      this.dom.knowledgeClose.addEventListener('click', () => this.closeKnowledge());
      this.dom.knowledgeBack.addEventListener('click', () => this.closeKnowledge());
      this.dom.knowledgeOverlay.addEventListener('click', (event) => {
        if (event.target.closest('[data-close-knowledge]')) this.closeKnowledge();
      });
      this.dom.knowledgeContent.addEventListener('click', (event) => {
        const action = event.target.closest('[data-knowledge-action]');
        if (action) this.handleKnowledgeAction(action.dataset.knowledgeAction);
      });
      this.dom.canvas.addEventListener('pointermove', (event) => this.onPointerMove(event));
      this.dom.canvas.addEventListener('pointerdown', (event) => this.onPointerDown(event));
      this.dom.canvas.addEventListener('pointerup', (event) => this.onPointerUp(event));
      this.dom.canvas.addEventListener('pointerleave', () => {
        this.pointerInside = false;
        if (!this.pointerDown) this.setHovered(null);
      });
      this.dom.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
      this.stage.controls.addEventListener('start', () => {
        this.dom.canvas.classList.add('is-grabbing');
        this.hideTooltip();
      });
      this.stage.controls.addEventListener('end', () => {
        this.dom.canvas.classList.remove('is-grabbing');
      });
      window.addEventListener('resize', () => {
        if (!this.machine) return;
        this.stage.resize();
        this.resizeChart();
        if (this.selectedId) this.updateSelectionRig();
      });
      window.addEventListener('keydown', (event) => this.onKeyDown(event));
    }

    onKeyDown(event) {
      if (!this.machine) return;
      if (this.knowledgeOpen) {
        if (event.key === 'Escape' || event.key === 'k' || event.key === 'K') {
          event.preventDefault();
          this.closeKnowledge();
        }
        return;
      }
      if (event.target && /INPUT|TEXTAREA/.test(event.target.tagName)) return;
      if (event.code === 'Space') {
        event.preventDefault();
        this.toggleRun();
      } else if (event.key === 'f' || event.key === 'F') {
        event.preventDefault();
        this.toggleField();
      } else if (event.key === 'e' || event.key === 'E') {
        event.preventDefault();
        this.toggleExplode();
      } else if (event.key === 'r' || event.key === 'R') {
        event.preventDefault();
        this.resetView();
      } else if (event.key === 'k' || event.key === 'K') {
        event.preventDefault();
        this.openKnowledge();
      } else if (event.key === ']') {
        event.preventDefault();
        this.stepElectricalAngle(30);
      } else if (event.key === 'Escape') {
        this.selectPart(null);
      }
    }

    toggleRun() {
      this.running = !this.running;
      this.updateRunUI();
      if (this.running) this.stage.cameraTween = this.stage.cameraTween;
    }

    resetSimulation() {
      if (!this.machine) return false;
      this.running = true;
      this.testMode = 'normal';
      this.state = this.machine.sim.create(this.machine);
      this.state.params = Object.assign({}, this.params);
      if (this.machine.sim.onParams) this.machine.sim.onParams(this.state, this.inputs, this.state.params, this.visual);
      if (this.machine.sim.onInput) this.machine.sim.onInput(this.state, this.inputs, this.visual);
      this.applyControlVisibility();
      this.updateRunUI();
      this.updateAll();
      this.syncMmfBar();
      return true;
    }

    updateRunUI() {
      this.dom.runBtn.classList.toggle('is-active', this.running);
      this.dom.runBtn.setAttribute('aria-pressed', this.running ? 'true' : 'false');
      this.dom.runLabel.textContent = this.running ? '暂停仿真' : '继续仿真';
      this.dom.runChip.classList.toggle('is-paused', !this.running);
      if (this.dom.runChip.lastChild) this.dom.runChip.lastChild.textContent = this.running ? 'RUN' : 'PAUSED';
      document.body.classList.toggle('is-paused', !this.running);
      this.dom.fluxBtn.classList.toggle('is-active', this.fieldVisible);
      this.dom.fluxBtn.setAttribute('aria-pressed', this.fieldVisible ? 'true' : 'false');
      this.dom.explodeBtn.classList.toggle('is-active', this.exploded);
      this.dom.explodeBtn.setAttribute('aria-pressed', this.exploded ? 'true' : 'false');
      this.dom.explodeLabel.textContent = this.exploded ? '合拢装配' : '外壳剖解';
    }

    bindMmfBar() {
      this.mmfBar = document.getElementById('mmfFieldBar');
      this.mmfCaseSelect = document.getElementById('mmfCaseSelect');
      this.mmfPolePairs = document.getElementById('mmfPolePairs');
      this.mmfSlowRange = document.getElementById('mmfSlowRange');
      this.mmfStepBtn = document.getElementById('mmfStepBtn');
      this.mmfLegacyBtn = document.getElementById('mmfLegacyBtn');
      const view = document.getElementById('workbenchView');
      if (view && ML.FieldPanel && !this.fieldPanel) this.fieldPanel = ML.FieldPanel.create(view);
      if (view && !this.fieldCaption) {
        this.fieldCaption = document.createElement('div');
        this.fieldCaption.className = 'field-caption';
        this.fieldCaption.hidden = true;
        view.appendChild(this.fieldCaption);
      }
      if (!this.mmfBar) return;
      this.mmfBar.addEventListener('click', (event) => {
        const viewBtn = event.target.closest('[data-mmf-view]');
        if (viewBtn) {
          this.setFieldDemo({ view: viewBtn.dataset.mmfView });
          return;
        }
        if (event.target.closest('#mmfStepBtn')) {
          this.stepElectricalAngle(30);
          return;
        }
        if (event.target.closest('#mmfSeqBtn')) {
          const demo = this.getFieldDemo();
          const on = !demo.sequence;
          this.seqStart = performance.now();
          this.setFieldDemo(on ? { sequence: true, caseId: 'phaseA', view: 'phases+sum' } : { sequence: false, caseId: 'balanced' });
          return;
        }
        if (event.target.closest('#mmfAxialBtn')) {
          this.toggleAxialView();
          return;
        }
        if (event.target.closest('#mmfLegacyBtn')) {
          const demo = this.getFieldDemo();
          this.setFieldDemo({ showLegacyHalo: !demo.showLegacyHalo });
        }
      });
      if (this.mmfCaseSelect) {
        this.mmfCaseSelect.addEventListener('change', () => {
          this.setFieldDemo({ caseId: this.mmfCaseSelect.value, sequence: false });
        });
      }
      if (this.mmfPolePairs) {
        this.mmfPolePairs.addEventListener('change', () => {
          if (this.machine && this.machine.id === 'synchronous') {
            this.setParam('polePairs', Number(this.mmfPolePairs.value));
            this.syncMmfBar();
          }
        });
      }
      if (this.mmfSlowRange) {
        this.mmfSlowRange.addEventListener('input', () => {
          const displayHz = Number(this.mmfSlowRange.value);
          this.setFieldDemo({ displayHz: displayHz });
          this.applyDisplayHzToSupply(displayHz);
        });
      }
    }

    /* Dock the 2D air-gap panel cleanly without colliding with bottom controls or structure cards. */
    placeFieldPanel() {
      const el = this.fieldPanel && this.fieldPanel.el;
      const visible = !!(el && !el.hidden);
      document.body.classList.toggle('has-field-panel', visible);
      if (!visible || !this.dom.structurePanel) return;
      if (document.body.classList.contains('ui-calm') && ML.UICalm && ML.UICalm.placeFieldPanel) {
        ML.UICalm.placeFieldPanel();
        return;
      }
      /* Dual-panel mode: CSS docks .field-panel neatly below #structurePanel with zero overlap. */
      el.style.left = '';
      el.style.top = '';
      el.style.width = '';
      el.style.height = '';
    }

    /* Look (almost) along the machine axis so the air-gap cross-section faces the viewer. */
    toggleAxialView() {
      if (!this.machine || !this.visual) return;
      if (!this.machine.fieldViewDirection) return;
      this.axialView = !this.axialView;
      if (this.axialView) this.fitAxial();
      else if (this.fieldIsolation) this.fitVisibleParts();
      else this.stage.fitToObject(this.visual.root, this.getSafeArea(), this.machine.fitPadding || 1.06);
      this.syncAxialBtn();
    }

    fitCurrent() {
      if (!this.visual || !this.machine) return;
      if (this.axialView && !this.exploded) this.fitAxial();
      else if (this.fieldIsolation) this.fitVisibleParts();
      else this.stage.fitToObject(this.visual.root, this.getSafeArea(), this.machine.fitPadding || 1.06);
    }

    /* In the field view, frame the keep set (or the machine's fieldFitBox), never
       the shell that is currently flying away. */
    fitVisibleParts() {
      if (!this.visual || !this.machine) return;
      const safe = this.getSafeArea();
      let box = null;
      if (this.machine.fieldFitBox) {
        const b = this.machine.fieldFitBox;
        box = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]));
        this.visual.root.updateMatrixWorld(true);
        box.applyMatrix4(this.visual.root.matrixWorld);
      } else {
        box = new THREE.Box3();
        const keep = this.fieldIsolation ? this.fieldIsolation.keep : new Set(this.machine.fieldContextParts || []);
        this.parts.forEach((part) => {
          if (!keep.has(part.spec.id) || !this.isObjectShown(part.group)) return;
          box.expandByObject(part.group);
        });
      }
      if (box && !box.isEmpty()) this.stage.applyFit(box, safe, this.machine.fitPadding || 1.06);
      else this.stage.fitToObject(this.visual.root, safe, this.machine.fitPadding || 1.06);
    }

    syncAxialBtn() {
      const btn = document.getElementById('mmfAxialBtn');
      if (btn) btn.setAttribute('aria-pressed', this.axialView ? 'true' : 'false');
    }

    /* Axial view framed on the air-gap cross-section (machine.fieldFitBox, root-local) so it is as large as possible. */
    fitAxial() {
      const m = this.machine;
      const safe = this.getSafeArea();
      safe.direction = new THREE.Vector3().fromArray(m.fieldViewDirection).normalize();
      if (m.fieldFitBox) {
        const b = m.fieldFitBox;
        this.visual.root.updateMatrixWorld(true);
        const box = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]));
        box.applyMatrix4(this.visual.root.matrixWorld);
        this.stage.applyFit(box, safe, 1.0);
      } else {
        this.stage.fitToObject(this.visual.root, safe, m.fitPadding || 1.06);
      }
      this.syncAxialBtn();
    }

    getFieldDemo() {
      if (this.state && this.state.fieldDemo) return this.state.fieldDemo;
      return { view: 'phases+sum', caseId: 'balanced', displayHz: 0.75, showLegacyHalo: false };
    }

    setFieldDemo(patch) {
      if (!this.state) return;
      if (!this.state.fieldDemo) {
        this.state.fieldDemo = { view: 'phases+sum', caseId: 'balanced', displayHz: 0.75, showLegacyHalo: false };
      }
      Object.assign(this.state.fieldDemo, patch || {});
      this.syncMmfBar();
      if (this.machine && this.machine.sim && this.machine.sim.animate && this.visual) {
        this.machine.sim.animate(this.state, 0, this.inputs, this.visual);
      }
    }

    stepElectricalAngle(deg) {
      if (!this.state) return;
      const rad = ML.degToRad(deg || 30);
      if (this.machine && this.machine.sim && this.machine.sim.stepField) {
        this.machine.sim.stepField(this.state, rad);
      } else {
        this.state.electricalAngle = ML.mod((this.state.electricalAngle || 0) + rad, Math.PI * 2);
      }
      if (this.machine && this.machine.sim && this.machine.sim.animate && this.visual) {
        this.machine.sim.animate(this.state, 0, this.inputs, this.visual);
        if (this.fieldPanel && this.visual.extras) this.fieldPanel.draw(this.visual.extras.panelData);
      }
      ML.showToast('电角度 +' + (deg || 30) + '°', 900);
    }

    syncMmfBar() {
      if (!this.mmfBar) this.mmfBar = document.getElementById('mmfFieldBar');
      if (!this.mmfBar) return;
      const id = this.machine ? this.machine.id : '';
      const show = !!this.machine && this.fieldVisible && !this.exploded;
      this.mmfBar.hidden = !show;
      this.mmfBar.classList.remove('is-machine-dc', 'is-machine-transformer', 'is-machine-induction', 'is-machine-synchronous');
      if (id) this.mmfBar.classList.add('is-machine-' + id);
      const demo = this.getFieldDemo();
      this.mmfBar.querySelectorAll('[data-mmf-view]').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.mmfView === demo.view);
      });
      if (this.mmfCaseSelect && demo.caseId) this.mmfCaseSelect.value = demo.caseId;
      if (this.mmfPolePairs) {
        this.mmfPolePairs.parentElement.hidden = id !== 'synchronous';
        if (id === 'synchronous') this.mmfPolePairs.value = String(this.params.polePairs);
      }
      if (this.mmfSlowRange && demo.displayHz !== undefined) this.mmfSlowRange.value = String(demo.displayHz);
      const hzOut = document.getElementById('mmfHzOut');
      if (hzOut) {
        const displayHz = demo.displayHz === undefined ? 0.75 : demo.displayHz;
        const supply = this.supplyFrequency(id);
        hzOut.textContent = supply === null
          ? displayHz.toFixed(2) + ' Hz'
          : displayHz.toFixed(2) + ' Hz (供电 ' + Math.round(supply) + ' Hz)';
      }
      const seqBtn = document.getElementById('mmfSeqBtn');
      if (seqBtn) seqBtn.setAttribute('aria-pressed', demo.sequence ? 'true' : 'false');
      if (this.fieldCaption) {
        const capFn = this.machine && this.machine.sim && this.machine.sim.fieldCaption;
        const capOn = show && !!capFn && !this.knowledgeOpen;
        this.fieldCaption.hidden = !capOn;
        if (capOn) {
          const txt = capFn.call(this.machine.sim, this.state);
          if (this.fieldCaption.textContent !== txt) this.fieldCaption.textContent = txt;
        }
      }
      if (this.fieldPanel) {
        this.fieldPanel.el.classList.toggle('is-tall', id === 'induction' || id === 'synchronous' || id === 'dc');
        const panelOn = show && !this.knowledgeOpen &&
          (id === 'induction' || id === 'synchronous' || id === 'transformer' || id === 'dc');
        this.fieldPanel.setVisible(panelOn);
        document.body.classList.toggle('has-field-panel', panelOn);
        if (panelOn) this.placeFieldPanel();
        if (panelOn && this.visual && this.visual.extras) this.fieldPanel.draw(this.visual.extras.panelData);
      }
      if (this.mmfLegacyBtn) this.mmfLegacyBtn.setAttribute('aria-pressed', demo.showLegacyHalo ? 'true' : 'false');
      /* DC: hide 3-phase-only controls via CSS; still show slow/step unused harmlessly */
      if (id === 'dc') {
        this.mmfBar.querySelectorAll('.mmf-group, .mmf-case').forEach(() => {});
      }
    }

    toggleField() {
      this.fieldVisible = !this.fieldVisible;
      this.applyFieldVisibility();
      this.updateRunUI();
      this.syncMmfBar();
    }

    applyFieldVisibility() {
      if (!this.visual) return;
      if (!this.hasFieldContext()) {
        if (this.visual.extras.fieldGroup) this.visual.extras.fieldGroup.visible = this.fieldVisible && !this.exploded;
        if (this.visual.extras.fieldObjects) {
          this.visual.extras.fieldObjects.forEach((object) => {
            object.visible = this.fieldVisible && !this.exploded;
          });
        }
      } else if (!this.fieldIsolation && (!this.fieldVisible || this.exploded)) {
        if (this.visual.extras.fieldGroup) this.visual.extras.fieldGroup.visible = false;
      }
      this.syncFieldContext();
      this.syncMmfBar();
    }

    /* Machines with fieldContextParts use a reversible transition: mix 0 is the
       assembled machine, mix 1 keeps only the magnetic working section. */
    hasFieldContext() {
      return !!(this.machine && this.machine.fieldContextParts && this.machine.fieldContextParts.length);
    }

    fieldContextActive() {
      if (!this.machine || !this.visual || !this.hasFieldContext()) return false;
      if (!this.fieldVisible || this.exploded) return false;
      return true;
    }

    isFieldPartLeaving(id) {
      const iso = this.fieldIsolation;
      if (!iso || iso.keep.has(id)) return false;
      return !!this.fieldTransition || this.fieldMix > 0.001;
    }

    syncFieldContext(now) {
      if (!this.visual) return;
      if (this.fieldContextActive()) this.enterFieldContext(now);
      else this.exitFieldContext(false, now);
    }

    enterFieldContext(now) {
      if (!this.visual || !this.machine || !this.hasFieldContext()) return;
      this.ensureFieldContextSaved();
      this.startFieldTransition(1, now);
    }

    exitFieldContext(immediate, now) {
      if (immediate) {
        this.releaseFieldContext();
        return;
      }
      if (!this.fieldIsolation) {
        this.fieldMix = 0;
        this.fieldTarget = 0;
        this.fieldTransition = null;
        return;
      }
      this.startFieldTransition(0, now);
    }

    startFieldTransition(target, now) {
      const iso = this.fieldIsolation;
      if (!iso) {
        if (target === 0) {
          this.fieldMix = 0;
          this.fieldTarget = 0;
          this.fieldTransition = null;
        }
        return;
      }
      const at = now === undefined ? performance.now() : now;
      const from = this.fieldMix;
      this.fieldTarget = target;
      if (Math.abs(target - from) < 0.0001) {
        this.fieldMix = target;
        this.fieldTransition = null;
      } else if (!this.fieldTransition || this.fieldTransition.target !== target) {
        this.fieldTransition = {
          from: from,
          target: target,
          start: at,
          duration: Math.max(1, FIELD_TRANSITION_MS * Math.abs(target - from))
        };
      }
      this.updateFieldTransition(at);
    }

    /* Save the assembled pose/material state once.  Every later frame starts from
       this snapshot, so a mid-transition state never becomes the new base. */
    ensureFieldContextSaved() {
      if (this.fieldIsolation || !this.visual || !this.machine) return;
      const keep = new Set(this.machine.fieldContextParts);
      const saved = [];
      const fadeMaterials = [];
      const seenMaterials = new Set();
      this.parts.forEach((part) => {
        if (keep.has(part.spec.id)) return;
        saved.push({ group: part.group, visible: part.group.visible });
        part.group.traverse((object) => {
          if (!object.material || !(object.isMesh || object.isLine || object.isSprite)) return;
          const list = Array.isArray(object.material) ? object.material : [object.material];
          list.forEach((material) => {
            if (!material || seenMaterials.has(material)) return;
            seenMaterials.add(material);
            fadeMaterials.push({
              material: material,
              opacity: material.opacity,
              transparent: material.transparent,
              depthWrite: material.depthWrite
            });
          });
        });
      });
      const root = this.visual.root;
      const baseQuaternion = root.quaternion.clone();
      const rotationX = Number(this.machine.fieldContextRotationX);
      const rotated = Number.isFinite(rotationX) && rotationX !== 0;
      const targetQuaternion = baseQuaternion.clone();
      if (rotated) {
        targetQuaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), rotationX));
      }
      this.fieldIsolation = {
        keep: keep,
        saved: saved,
        fadeMaterials: fadeMaterials,
        root: root,
        quaternion: baseQuaternion,
        targetQuaternion: targetQuaternion,
        rotated: rotated,
        fieldGroup: this.visual.extras.fieldGroup || null,
        fieldOpacity: null,
        appliedMix: -1
      };
      if (this.hoveredId && !keep.has(this.hoveredId)) this.setHovered(null);
      this.updateSelectionRig();
    }

    captureFieldOpacity(iso) {
      if (!iso.fieldGroup) return;
      const seen = new Set();
      const list = [];
      iso.fieldGroup.traverse((object) => {
        if (!object.material || !(object.isMesh || object.isLine || object.isSprite)) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => {
          if (!material || seen.has(material)) return;
          seen.add(material);
          list.push({ material: material, opacity: material.opacity });
        });
      });
      iso.fieldOpacity = list;
    }

    restoreFieldOpacity(iso) {
      if (!iso.fieldOpacity) return;
      iso.fieldOpacity.forEach((entry) => { entry.material.opacity = entry.opacity; });
      iso.fieldOpacity = null;
    }

    restoreFadeMaterials(iso) {
      iso.fadeMaterials.forEach((entry) => {
        const material = entry.material;
        material.opacity = entry.opacity;
        if (material.transparent !== entry.transparent) {
          material.transparent = entry.transparent;
          material.needsUpdate = true;
        }
        material.depthWrite = entry.depthWrite;
      });
    }

    releaseFieldContext() {
      const iso = this.fieldIsolation;
      this.fieldIsolation = null;
      this.fieldMix = 0;
      this.fieldTarget = 0;
      this.fieldTransition = null;
      if (!iso) return;
      iso.saved.forEach((item) => { item.group.visible = item.visible; });
      this.restoreFadeMaterials(iso);
      this.restoreFieldOpacity(iso);
      if (iso.fieldGroup) iso.fieldGroup.visible = !!(this.fieldVisible && !this.exploded);
      iso.root.quaternion.copy(iso.quaternion);
      iso.root.updateMatrixWorld(true);
      this.writeExplodedPositions(this.explodeValue, 0);
      this.updateHighlights();
      this.updateSelectionRig();
    }

    updateFieldTransition(now) {
      const iso = this.fieldIsolation;
      if (!iso) {
        this.fieldMix = 0;
        this.fieldTarget = 0;
        this.fieldTransition = null;
        return;
      }
      const transition = this.fieldTransition;
      if (transition) {
        const t = ML.clamp((now - transition.start) / transition.duration, 0, 1);
        this.fieldMix = ML.lerp(transition.from, transition.target, ML.easeInOutCubic(t));
        if (t >= 1) {
          this.fieldMix = transition.target;
          this.fieldTransition = null;
        }
      }
      const mix = this.fieldMix;
      if (iso.appliedMix !== mix) {
        iso.root.quaternion.slerpQuaternions(iso.quaternion, iso.targetQuaternion, mix);
        iso.root.updateMatrixWorld(true);
        iso.appliedMix = mix;
      }
      const fade = ML.clamp(1 - mix / FIELD_PART_FADE_END, 0, 1);
      const partsVisible = mix < FIELD_PART_FADE_END;
      iso.saved.forEach((item) => { item.group.visible = item.visible && partsVisible; });
      iso.fadeMaterials.forEach((entry) => {
        const material = entry.material;
        if (mix > 0.0001) {
          material.opacity = entry.opacity * fade;
          if (!material.transparent) {
            material.transparent = true;
            material.needsUpdate = true;
          }
          material.depthWrite = false;
        } else {
          material.opacity = entry.opacity;
          if (material.transparent !== entry.transparent) {
            material.transparent = entry.transparent;
            material.needsUpdate = true;
          }
          material.depthWrite = entry.depthWrite;
        }
      });
      if (iso.fieldGroup) {
        if (this.fieldTransition) {
          if (!iso.fieldOpacity) this.captureFieldOpacity(iso);
          const raw = ML.clamp((mix - 0.35) / 0.65, 0, 1);
          const factor = raw * raw * (3 - 2 * raw);
          iso.fieldGroup.visible = factor > 0.001;
          if (iso.fieldOpacity) {
            iso.fieldOpacity.forEach((entry) => { entry.material.opacity = entry.opacity * factor; });
          }
        } else if (mix >= 1) {
          iso.fieldGroup.visible = true;
          this.restoreFieldOpacity(iso);
        } else {
          iso.fieldGroup.visible = false;
          this.restoreFieldOpacity(iso);
        }
      }
      if (!this.fieldTransition && mix <= 0) this.releaseFieldContext();
    }

    isObjectShown(object) {
      let node = object;
      while (node) {
        if (node.visible === false) return false;
        if (node === this.stage.scene) break;
        node = node.parent;
      }
      return true;
    }

    isPartShown(id) {
      const part = this.parts.get(id);
      return !!part && this.isObjectShown(part.group);
    }

    toggleExplode() {
      this.exploded = !this.exploded;
      this.explodeFrom = this.explodeValue;
      this.explodeTarget = this.exploded ? 1 : 0;
      this.explodeStart = performance.now();
      this.updateRunUI();
      this.hideTooltip();
      this.applyFieldVisibility();
      this.stage.setExplodedLighting(this.exploded);
      this.updateHighlights();
      if (this.exploded) {
        if (!this.hasFieldContext()) this.explodeValue = 0;
        this.stage.fitToObject(this.getExplodedRoot(), this.getSafeArea(), this.machine.explodePadding || 1.0);
      } else {
        this.fitCurrent();
      }
      this.updateExplodeHint();
    }

    updateExplodeHint() {
      const hint = this.dom.explodeHint;
      if (!hint) return;
      hint.classList.toggle('is-visible', this.exploded);
    }

    /* The only place that writes part positions: explode displacement plus the
       field-view offset of non-keep parts.  Both animations therefore compose
       without either path overwriting the other. */
    writeExplodedPositions(amount, fieldMix) {
      const iso = this.fieldIsolation;
      const fieldAmount = fieldMix > 0 ? fieldMix * FIELD_PART_OFFSET : 0;
      const hideLeads = amount > 0.1;
      this.parts.forEach((part) => {
        const base = part.group.userData.basePosition;
        const vector = part.spec.explode || [0, 0, 0];
        const offset = iso && !iso.keep.has(part.spec.id) ? fieldAmount : 0;
        part.group.position.set(
          base.x + vector[0] * (amount + offset),
          base.y + vector[1] * (amount + offset),
          base.z + vector[2] * (amount + offset)
        );
        if (part.explodeLeads) {
          part.explodeLeads.forEach((lead) => { lead.visible = !hideLeads; });
        }
      });
    }

    updateExplosion(now) {
      if (!this.machine) return;
      if (this.explodeStart) {
        const t = ML.clamp((now - this.explodeStart) / (this.machine.explodeDuration || 1100), 0, 1);
        this.explodeValue = ML.lerp(this.explodeFrom, this.explodeTarget, ML.easeInOutCubic(t));
        if (t >= 1) {
          this.explodeValue = this.explodeTarget;
          this.explodeStart = 0;
        }
      }
      this.writeExplodedPositions(this.explodeValue, this.fieldIsolation ? this.fieldMix : 0);
      if (this.selectedId) this.updateSelectionRig();
    }

    getExplodedRoot() {
      if (!this.visual) return null;
      const temp = new THREE.Group();
      this.parts.forEach((part) => {
        const clone = part.group.clone(true);
        const base = part.group.userData.basePosition || new THREE.Vector3();
        const vector = part.spec.explode || [0, 0, 0];
        clone.position.set(base.x + vector[0], base.y + vector[1], base.z + vector[2]);
        temp.add(clone);
      });
      temp.position.copy(this.visual.root.position);
      return temp;
    }

    resetView() {
      this.axialView = false;
      if (this.visual && this.machine && this.machine.defaultAxialView && this.fieldVisible && !this.exploded) {
        this.axialView = true;
        this.fitAxial();
        return;
      }
      this.syncAxialBtn();
      if (!this.visual) return;
      /* Frame the keep set while a field transition still exists; the camera
         tween must not interrupt the in-flight part/root animation. */
      if (this.fieldIsolation) {
        this.fitCurrent();
        return;
      }
      this.stage.fitToObject(this.visual.root, this.getSafeArea(), this.machine.fitPadding || 1.06);
    }

    /* ---------------- camera ---------------- */

    getSafeArea() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const left = this.dom.structurePanel.getBoundingClientRect();
      const right = this.dom.consolePanel.getBoundingClientRect();
      const dockShell = document.getElementById('spatialDockShell');
      const dock = (dockShell || this.dom.dock).getBoundingClientRect();
      const centerX = w / 2;
      const centerY = h / 2 + 12;
      /* 空间工作台（简洁模式）左右全开，电机居中放大呈现；双栏模式下夹在两侧浮窗之间。 */
      const isCalm = document.body.classList.contains('ui-calm');
      const leftEdge = isCalm ? 36 : (left.right + 20);
      const rightEdge = isCalm ? (w - 36) : (right.left - 20);
      const topEdge = 74;
      const bottomEdge = (dock.top > 100 ? dock.top : (h - 76)) - 18;
      const halfW = Math.min(centerX - leftEdge, rightEdge - centerX) / centerX;
      const halfH = Math.min(centerY - topEdge, bottomEdge - centerY) / centerY;
      return {
        halfW: Math.max(0.2, halfW * 0.92),
        halfH: Math.max(0.22, halfH * 0.92),
        direction: this.stage.defaultDirection
      };
    }

    /* ---------------- selection / tooltip ---------------- */

    initSelectionRig() {
      const rig = new THREE.Group();
      rig.visible = false;
      const positions = [];
      const arm = 0.13;
      [-1, 1].forEach((x) => [-1, 1].forEach((y) => [-1, 1].forEach((z) => {
        positions.push(x * 0.5, y * 0.5, z * 0.5, x * (0.5 - arm), y * 0.5, z * 0.5);
        positions.push(x * 0.5, y * 0.5, z * 0.5, x * 0.5, y * (0.5 - arm), z * 0.5);
        positions.push(x * 0.5, y * 0.5, z * 0.5, x * 0.5, y * 0.5, z * (0.5 - arm));
      })));
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      this.selectionBrackets = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x57dcff, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false }));
      this.selectionBrackets.renderOrder = 20;
      rig.add(this.selectionBrackets);
      this.selectionRig = rig;
      this.stage.scene.add(rig);
    }

    selectPart(id) {
      if (id && !this.parts.has(id)) return;
      /* A non-keep row stays clickable during the fade-out; close the field
         view even though the part is still visible mid-transition. */
      if (id && this.fieldIsolation && this.fieldTarget > 0 && !this.fieldIsolation.keep.has(id)) this.toggleField();
      this.selectedId = id || null;
      this.dom.partsList.querySelectorAll('[data-part-id]').forEach((row) => {
        const active = row.dataset.partId === this.selectedId;
        row.classList.toggle('is-active', active);
        row.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      this.renderDetail();
      this.updateHighlights();
      if (!id) {
        this.selectionRig.visible = false;
        this.hideTooltip();
      }
    }

    setPreview(id) {
      if (this.previewId === id) return;
      this.previewId = id;
      this.updateHighlights();
    }

    setHovered(id) {
      if (this.hoveredId === id) return;
      this.hoveredId = id;
      this.updateHighlights();
      this.dom.canvas.classList.toggle('is-hovering', !!id);
      if (id) this.showTooltip(id);
      else this.hideTooltip();
    }

    renderDetail() {
      const part = this.selectedId ? this.parts.get(this.selectedId) : null;
      const machine = this.machine;
      if (!part) {
        this.dom.partDetail.style.setProperty('--detail-accent', machine.accent);
        this.dom.partDetail.innerHTML = `
          <div class="detail-overview">
            <div class="detail-rings"></div>
            <div>
              <span class="detail-kicker">${machine.en} / STRUCTURE</span>
              <h3>${machine.structureTitle || '结构与能量转换'}</h3>
              <p>${machine.structureNote || '点击左侧部件，查看它在能量转换中的角色。'}</p>
            </div>
          </div>
          <div class="detail-material">${machine.structureFoot || machine.en}</div>
        `;
        return;
      }
      const spec = part.spec;
      this.dom.partDetail.style.setProperty('--detail-accent', spec.accent || machine.accent);
      const specs = (spec.specs || []).slice(0, 3).map((item) => `<span>${item[0]} ${item[1]}</span>`).join('');
      this.dom.partDetail.innerHTML = `
        <div class="detail-selected-head">
          <div class="detail-index">${spec.index || ''}</div>
          <div class="detail-title-block"><span class="detail-kicker">${spec.en || ''}</span><h3>${spec.name}</h3></div>
          <span class="detail-mass">${Number(spec.mass || 0).toFixed(1)} <small>KG</small></span>
          <button class="detail-close" type="button" data-clear-part aria-label="取消选择"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M3 3l10 10M13 3L3 13"/></svg></button>
        </div>
        <p class="detail-desc">${spec.description || ''}</p>
        <div class="detail-specs">${specs}</div>
        <div class="detail-material">MATERIAL / ${spec.material || '—'}</div>
        <button class="detail-expand" type="button" data-expand-part>放大查看完整说明</button>
      `;
      const close = this.dom.partDetail.querySelector('[data-clear-part]');
      if (close) close.addEventListener('click', () => this.selectPart(null));
      const expand = this.dom.partDetail.querySelector('[data-expand-part]');
      if (expand) expand.addEventListener('click', () => this.showPartInfo(part));
    }

    showPartInfo(part) {
      if (!part || !ML.Info) return;
      const spec = part.spec;
      const tags = (spec.specs || []).map((item) => '<span>' + item[0] + ' ' + item[1] + '</span>').join('');
      ML.Info.open({
        kicker: 'PART ' + (spec.index || '') + ' · ' + (this.machine.en || ''),
        title: spec.name,
        lead: spec.en || '',
        body: '<p>' + (spec.description || '') + '</p>' +
          '<h4>结构参数 / SPECIFICATIONS</h4>' +
          '<div class="info-tag-row">' + (tags || '<span>教学样机参数</span>') + '</div>' +
          '<p class="info-note">材料 / ' + (spec.material || '—') + ' · 质量 / ' + Number(spec.mass || 0).toFixed(1) + ' kg</p>',
        actions: [{ label: '关闭' }]
      });
    }

    updateHighlights() {
      const selected = this.selectedId;
      this.parts.forEach((part) => {
        const active = selected === part.spec.id;
        const hovered = !selected && (this.hoveredId === part.spec.id || this.previewId === part.spec.id);
        /* 剖解状态下不再压暗其它部件：外壳等大件要保持原色，选中的部件仍用描边/强调色提示。 */
        const dimmed = !!selected && !active && !this.exploded;
        const accent = new THREE.Color(part.spec.accent || this.machine.accent);
        part.materials.forEach((material) => {
          if (material.userData.baseColor) {
            if (dimmed) material.color.copy(material.userData.baseColor).multiplyScalar(0.46);
            else if (active || hovered) material.color.copy(material.userData.baseColor).lerp(accent, active ? 0.2 : 0.1);
            else material.color.copy(material.userData.baseColor);
          }
          if (material.userData.baseEnvMapIntensity !== undefined) {
            material.envMapIntensity = dimmed ? material.userData.baseEnvMapIntensity * 0.5 : material.userData.baseEnvMapIntensity;
          }
          if (material.emissive && material.userData.baseEmissive) {
            if (active) {
              material.emissive.copy(material.userData.baseEmissive).lerp(accent, 0.3);
              material.emissiveIntensity = (material.userData.baseEmissiveIntensity || 0) + 0.15;
            } else {
              material.emissive.copy(material.userData.baseEmissive);
              material.emissiveIntensity = material.userData.baseEmissiveIntensity || 0;
            }
          }
        });
      });
    }

    updateSelectionRig() {
      if (!this.selectionRig) return;
      if (!this.selectedId) {
        this.selectionRig.visible = false;
        return;
      }
      const part = this.parts.get(this.selectedId);
      if (!part || !this.isPartShown(this.selectedId) || this.isFieldPartLeaving(this.selectedId)) {
        this.selectionRig.visible = false;
        return;
      }
      part.group.updateMatrixWorld(true);
      this.partBox.setFromObject(part.group);
      if (this.partBox.isEmpty()) {
        this.selectionRig.visible = false;
        return;
      }
      this.partBox.getCenter(this.partCenter);
      this.partBox.getSize(this.partSize);
      this.selectionRig.position.copy(this.partCenter);
      this.selectionRig.scale.set(
        Math.max(0.25, this.partSize.x + 0.1),
        Math.max(0.25, this.partSize.y + 0.1),
        Math.max(0.25, this.partSize.z + 0.1)
      );
      this.selectionRig.visible = true;
      const accent = new THREE.Color(part.spec.accent || this.machine.accent);
      this.selectionBrackets.material.color.copy(accent);
      this.selectionBrackets.material.opacity = 0.72 + Math.sin(this.animTime * 3.2) * 0.16;
    }

    showTooltip(id) {
      const part = this.parts.get(id);
      if (!part) return;
      const spec = part.spec;
      this.dom.tipIndex.textContent = spec.index || '—';
      this.dom.tipKicker.textContent = spec.en || '';
      this.dom.tipName.textContent = spec.name;
      this.dom.tipSpec.textContent = spec.specs && spec.specs[0] ? spec.specs[0][1] : (spec.material || '');
      this.dom.tipMass.textContent = Number(spec.mass || 0).toFixed(1) + ' KG';
      this.dom.tooltip.style.setProperty('--tooltip-accent', spec.accent || this.machine.accent);
      this.dom.leaderLayer.style.setProperty('--tooltip-accent', spec.accent || this.machine.accent);
      this.dom.tooltip.classList.add('is-visible');
      this.dom.tooltip.setAttribute('aria-hidden', 'false');
      this.dom.leaderLayer.classList.add('is-visible');
      this.updateTooltip();
    }

    hideTooltip() {
      this.dom.tooltip.classList.remove('is-visible');
      this.dom.tooltip.setAttribute('aria-hidden', 'true');
      this.dom.leaderLayer.classList.remove('is-visible');
    }

    updateTooltip() {
      if (!this.hoveredId || !this.parts.has(this.hoveredId)) return;
      if (!this.isPartShown(this.hoveredId) || this.isFieldPartLeaving(this.hoveredId)) {
        this.hideTooltip();
        return;
      }
      const part = this.parts.get(this.hoveredId);
      part.anchor.getWorldPosition(this.tmpVec);
      this.tmpVec.project(this.stage.camera);
      if (this.tmpVec.z < -1 || this.tmpVec.z > 1) {
        this.hideTooltip();
        return;
      }
      const w = window.innerWidth;
      const h = window.innerHeight;
      const ax = (this.tmpVec.x * 0.5 + 0.5) * w;
      const ay = (-this.tmpVec.y * 0.5 + 0.5) * h;
      const leftRect = this.dom.structurePanel.getBoundingClientRect();
      const rightRect = this.dom.consolePanel.getBoundingClientRect();
      const dockShell = document.getElementById('spatialDockShell');
      const dockRect = (dockShell || this.dom.dock).getBoundingClientRect();
      const safeLeft = Math.max(18, leftRect.right > 0 && leftRect.right < w * 0.5 ? leftRect.right + 16 : 18);
      const safeRight = Math.min(w - 18, rightRect.left < w && rightRect.left > w * 0.5 ? rightRect.left - 16 : w - 18);
      const safeTop = 76;
      const safeBottom = (dockRect.top > 100 ? dockRect.top : (h - 76)) - 16;
      const cardW = this.dom.tooltip.offsetWidth || 280;
      const cardH = this.dom.tooltip.offsetHeight || 60;
      let side = ax < (safeLeft + safeRight) / 2 ? 'right' : 'left';
      if (side === 'right' && ax + cardW + 50 > safeRight) side = 'left';
      if (side === 'left' && ax - cardW - 50 < safeLeft) side = 'right';
      let x = side === 'right' ? ax + 34 : ax - cardW - 34;
      x = ML.clamp(x, safeLeft, Math.max(safeLeft, safeRight - cardW));
      let y = ay - cardH - 18;
      if (y < safeTop) y = ay + 24;
      y = ML.clamp(y, safeTop, Math.max(safeTop, safeBottom - cardH));
      this.dom.tooltip.style.left = Math.round(x) + 'px';
      this.dom.tooltip.style.top = Math.round(y) + 'px';
      const endX = side === 'right' ? x - 3 : x + cardW + 3;
      const endY = ML.clamp(ay, y + 10, y + cardH - 10);
      this.dom.leaderLine.setAttribute('x1', ax);
      this.dom.leaderLine.setAttribute('y1', ay);
      this.dom.leaderLine.setAttribute('x2', endX);
      this.dom.leaderLine.setAttribute('y2', endY);
      this.dom.leaderDot.setAttribute('cx', ax);
      this.dom.leaderDot.setAttribute('cy', ay);
    }

    updatePointer(event) {
      const rect = this.dom.canvas.getBoundingClientRect();
      this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    }

    pick() {
      this.raycaster.setFromCamera(this.pointer, this.stage.camera);
      const hits = this.raycaster.intersectObjects(this.pickables, false);
      for (let i = 0; i < hits.length; i += 1) {
        const hit = hits[i].object;
        if (!this.isObjectShown(hit)) continue;
        let object = hit;
        while (object && !object.userData.partId) object = object.parent;
        if (object && !this.isFieldPartLeaving(object.userData.partId)) return object.userData.partId;
      }
      return null;
    }

    onPointerMove(event) {
      if (!this.machine) return;
      this.pointerInside = true;
      this.updatePointer(event);
      if (this.pointerDown) {
        this.hideTooltip();
        return;
      }
      const now = performance.now();
      if (now - this.lastRaycast < 38) return;
      this.lastRaycast = now;
      this.setHovered(this.pick());
    }

    onPointerDown(event) {
      if (!this.machine) return;
      if (event.button !== undefined && event.button !== 0) return;
      this.pointerDown = true;
      this.downX = event.clientX;
      this.downY = event.clientY;
      this.downTime = performance.now();
      this.stage.cameraTween = null;
      this.hideTooltip();
    }

    onPointerUp(event) {
      if (!this.machine) return;
      const wasDown = this.pointerDown;
      const moved = Math.hypot(event.clientX - this.downX, event.clientY - this.downY);
      const elapsed = performance.now() - this.downTime;
      this.pointerDown = false;
      if (!wasDown) return;
      if (moved < 7 && elapsed < 700) {
        this.updatePointer(event);
        const id = this.pick();
        this.selectPart(id || null);
      }
      this.pointerInside = true;
      this.setHovered(this.pick());
    }

    /* ---------------- knowledge ---------------- */

    renderTopic(topicId, focus) {
      const topic = (this.machine.knowledge || []).find((item) => item.id === topicId);
      if (!topic) return;
      this.activeTopic = topicId;
      this.dom.knowledgeNav.querySelectorAll('[data-topic]').forEach((button) => {
        const active = button.dataset.topic === topicId;
        button.classList.toggle('active', active);
        button.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      this.dom.knowledgeContent.innerHTML = `
        <div class="topic-kicker">${topic.kicker || ''}</div>
        <h3 class="topic-title">${topic.title}</h3>
        <p class="topic-lead">${topic.lead || ''}</p>
        ${topic.html || ''}
      `;
      this.dom.knowledgeContent.scrollTop = 0;
    }

    openKnowledge(topicId) {
      if (!this.machine) return;
      if (!this.activeTopic) this.activeTopic = this.machine.knowledge[0].id;
      this.renderTopic(topicId || this.activeTopic);
      this.knowledgeOpen = true;
      this.syncMmfBar();
      this.previousFocus = document.activeElement;
      this.dom.knowledgeOverlay.classList.add('is-open');
      this.dom.knowledgeOverlay.setAttribute('aria-hidden', 'false');
      this.dom.knowledgeOverlay.inert = false;
      this.hideTooltip();
      setTimeout(() => this.dom.knowledgeClose.focus(), 60);
    }

    closeKnowledge() {
      this.knowledgeOpen = false;
      this.syncMmfBar();
      this.dom.knowledgeOverlay.classList.remove('is-open');
      this.dom.knowledgeOverlay.setAttribute('aria-hidden', 'true');
      this.dom.knowledgeOverlay.inert = true;
      if (this.previousFocus && this.previousFocus.focus) setTimeout(() => this.previousFocus.focus(), 50);
    }

    handleKnowledgeAction(action) {
      if (action === 'run') {
        this.closeKnowledge();
        this.running = true;
        this.updateRunUI();
      } else if (action === 'field') {
        this.closeKnowledge();
        this.toggleField();
      } else if (action === 'explode') {
        this.closeKnowledge();
        if (!this.exploded) this.toggleExplode();
      } else if (action === 'reset') {
        this.closeKnowledge();
        this.resetView();
      }
    }
  }

  ML.Workbench = Workbench;
})(window);
