/* MotorLab design + report panels.
   Design edits the machine's teaching parameters; report collects the current
   simulation state and experiment records into an offline HTML/CSV. */
(function (ML) {
  const esc = (value) => String(value === undefined || value === null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  function fmt(value, def) {
    const num = Number(value);
    if (!Number.isFinite(num)) return '—';
    const digits = def && def.digits !== undefined ? def.digits : (def && Number(def.step) < 1 ? 2 : 0);
    return num.toFixed(digits);
  }

  function nf(value, digits) {
    const num = Number(value);
    return Number.isFinite(num) ? num.toFixed(digits === undefined ? 1 : digits) : '—';
  }

  function toNumber(value) {
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }

  function meanOf(values) {
    const list = values.map(toNumber).filter((value) => value !== null);
    if (!list.length) return null;
    return list.reduce((sum, value) => sum + value, 0) / list.length;
  }

  function spreadOf(values) {
    const list = values.map(toNumber).filter((value) => value !== null);
    const avg = meanOf(list);
    if (avg === null || Math.abs(avg) < 1e-9 || list.length < 2) return null;
    const variance = list.reduce((sum, value) => sum + (value - avg) * (value - avg), 0) / list.length;
    return Math.sqrt(variance) / Math.abs(avg);
  }

  function linearFit(points) {
    const list = (points || []).filter((point) => Number.isFinite(point[0]) && Number.isFinite(point[1]));
    if (list.length < 2) return null;
    let sx = 0;
    let sy = 0;
    let sxx = 0;
    let sxy = 0;
    list.forEach((point) => {
      sx += point[0]; sy += point[1]; sxx += point[0] * point[0]; sxy += point[0] * point[1];
    });
    const n = list.length;
    const den = n * sxx - sx * sx;
    if (Math.abs(den) < 1e-9) return null;
    const a = (n * sxy - sx * sy) / den;
    const b = (sy - a * sx) / n;
    const ym = sy / n;
    let ssTot = 0;
    let ssRes = 0;
    list.forEach((point) => {
      const fit = a * point[0] + b;
      ssTot += (point[1] - ym) * (point[1] - ym);
      ssRes += (point[1] - fit) * (point[1] - fit);
    });
    return { a, b, r2: ssTot > 1e-9 ? 1 - ssRes / ssTot : 1 };
  }

  function fitThroughOrigin(points) {
    const list = (points || []).filter((point) => Number.isFinite(point[0]) && Number.isFinite(point[1]));
    if (!list.length) return null;
    let sxx = 0;
    let sxy = 0;
    list.forEach((point) => { sxx += point[0] * point[0]; sxy += point[0] * point[1]; });
    if (sxx < 1e-9) return null;
    return { a: sxy / sxx };
  }

  function chartRange(values, pad, includeZero) {
    const list = values.map(toNumber).filter((value) => value !== null);
    if (!list.length) return [0, 1];
    let min = Math.min.apply(null, list);
    let max = Math.max.apply(null, list);
    if (includeZero) min = Math.min(0, min);
    if (max - min < 1e-9) max = min + Math.max(1, Math.abs(min) * 0.1);
    const span = max - min;
    return [min - span * (pad === undefined ? 0.06 : pad), max + span * (pad === undefined ? 0.08 : pad)];
  }

  /* 参数 ↔ 3D 零部件映射：点击设计页参数下方的徽章即可在 3D 舞台定位。 */
  const PARAM_PARTS = {
    transformer: {
      ratedKva: ['core', '01 铁心'],
      ukR: ['hvWinding', '02 高压绕组 / 03 低压绕组'],
      ukX: ['lvWinding', '03 低压绕组（漏磁通道）'],
      p0: ['core', '01 硅钢片铁心'],
      pk: ['hvWinding', '02 高低压绕组铜导体']
    },
    dc: {
      vRated: ['terminalBox', '10 接线盒'],
      tRated: ['shaft', '09 转轴'],
      Ra: ['armatureWinding', '05 电枢绕组 / 06 换向器'],
      Ke: ['mainPole', '02 主磁极与励磁绕组'],
      Kt: ['mainPole', '02 主磁极与电枢铁心'],
      J: ['armatureCore', '04 电枢铁心与转轴'],
      B: ['endShield', '08 前后端盖轴承']
    },
    induction: {
      pn: ['base', '10 底座与铭牌'],
      vRated: ['terminalBox', '09 接线盒'],
      fRated: ['statorWinding', '03 三相分布绕组'],
      polePairs: ['statorWinding', '03 三相分布绕组'],
      tRated: ['shaft', '05 转轴'],
      r1: ['statorWinding', '03 三相分布绕组'],
      r2: ['rotorCage', '04 鼠笼转子导条/端环'],
      x: ['statorCore', '02 定子铁心齿槽与气隙'],
      j: ['rotorCage', '04 鼠笼转子与转轴'],
      pFe: ['statorCore', '02 定子硅钢片铁心'],
      pFric: ['fan', '06 风扇与端盖轴承']
    },
    synchronous: {
      sKva: ['terminalBox', '10 接线盒'],
      vRated: ['statorWinding', '03 三相定子绕组'],
      f: ['statorWinding', '03 三相定子绕组'],
      polePairs: ['rotor', '04 凸极转子'],
      tRated: ['shaft', '09 转轴'],
      xs: ['statorCore', '02 定子铁心与气隙磁路'],
      rs: ['statorWinding', '03 三相定子绕组'],
      ifRated: ['fieldWinding', '05 励磁绕组 / 07 滑环'],
      pFePct: ['statorCore', '02 定子铁心'],
      pMechPct: ['shaft', '09 转轴与轴承']
    }
  };

  function partForParam(machineId, param) {
    if (!param) return null;
    const mapped = (PARAM_PARTS[machineId] || {})[param.id];
    if (mapped) return { id: mapped[0], name: mapped[1] };
    if (param.partId) return { id: param.partId, name: param.partName || param.partId };
    return null;
  }

  function chartAxes(ctx, box, options) {
    const o = options || {};
    const frame = ML.Charts.frameFor(box, o.xMin, o.xMax, o.yMin, o.yMax);
    ML.Charts.grid(ctx, box, o.xTicks || 4, o.yTicks || 3);
    ML.Charts.border(ctx, box);
    ML.Charts.axisTicks(ctx, frame, {
      xTicks: o.xTicks || 4,
      yTicks: o.yTicks || 3,
      xDigits: o.xDigits === undefined ? 0 : o.xDigits,
      yDigits: o.yDigits === undefined ? 0 : o.yDigits,
      xFormat: o.xFormat,
      yFormat: o.yFormat,
      size: o.size || 7
    });
    if (o.title) {
      ML.Charts.label(ctx, o.title, box.left, box.top - 5, { color: o.titleColor, size: o.titleSize || 8 });
    }
    return frame;
  }

  function chartRightAxis(ctx, frame, box, digits) {
    for (let i = 0; i <= 3; i += 1) {
      const value = frame.yMin + (i / 3) * (frame.yMax - frame.yMin);
      ML.Charts.label(ctx, value.toFixed(digits === undefined ? 0 : digits), box.right + 4, frame.y(value) + 3, { size: 7 });
    }
  }

  function chartPoints(ctx, frame, points, color, radius) {
    points.forEach((point) => {
      if (!Number.isFinite(point[0]) || !Number.isFinite(point[1])) return;
      ML.Charts.dot(ctx, frame.x(point[0]), frame.y(point[1]), color, radius || 2.5);
    });
  }

  function chartBars(ctx, box, items, options) {
    const o = options || {};
    const max = Math.max.apply(null, items.map((item) => Math.abs(Number(item.value) || 0)).concat([1e-6])) * 1.22;
    for (let i = 0; i <= 3; i += 1) {
      const y = box.bottom - (i / 3) * (box.bottom - box.top);
      ML.Charts.line(ctx, [[box.left, y], [box.right, y]], ML.Charts.colors.grid, 1, { dash: [2, 5], glow: false });
      ML.Charts.label(ctx, (max * i / 3).toFixed(o.digits === undefined ? 1 : o.digits), box.left - 5, y + 3, { align: 'right', size: 7 });
    }
    ML.Charts.border(ctx, box);
    const slot = (box.right - box.left) / Math.max(1, items.length);
    items.forEach((item, index) => {
      const value = Number(item.value) || 0;
      const barW = Math.max(8, slot * 0.42);
      const x = box.left + slot * index + slot / 2;
      const barH = Math.max(0, Math.min(1, Math.abs(value) / max)) * (box.bottom - box.top);
      ctx.save();
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = ML.Charts.color(item.color || ML.Charts.colors.cyan);
      ctx.fillRect(x - barW / 2, box.bottom - barH, barW, barH);
      ctx.restore();
      ML.Charts.label(ctx, value.toFixed(o.digits === undefined ? 1 : o.digits), x, box.bottom - barH - 4, { align: 'center', size: 7.5, color: item.color });
      ML.Charts.label(ctx, item.label, x, box.bottom + 11, { align: 'center', size: 7.5 });
    });
    if (o.title) ML.Charts.label(ctx, o.title, box.left, box.top - 5, { size: 8 });
  }

  function downloadBlob(filename, text, type) {
    const blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  }

  class DesignReport {
    constructor(workbench, lab) {
      this.workbench = workbench;
      this.lab = lab || null;
      this.mode = 'auto';
      this.targets = {};
      this.results = {};
      this.conclusions = {};
      this.reportChartId = {};
      this.dom = {
        designPanel: document.getElementById('designPanel'),
        designMode: document.getElementById('designMode'),
        designBody: document.getElementById('designBody'),
        reportPanel: document.getElementById('reportPanel'),
        reportBody: document.getElementById('reportBody'),
        reportChart: document.getElementById('reportChart'),
        reportChartSelect: document.getElementById('reportChartSelect'),
        reportConclusion: document.getElementById('reportConclusion'),
        reportRefresh: document.getElementById('reportRefresh'),
        reportExportHtml: document.getElementById('reportExportHtml'),
        reportExportCsv: document.getElementById('reportExportCsv'),
        reportPrint: document.getElementById('reportPrint')
      };
      this.bind();
      workbench.onMachineLoadAdd((machine) => this.onMachineLoad(machine));
      workbench.onTabChangeAdd((tab) => this.onTabChange(tab));
      workbench.onParamsChangeAdd(() => this.onParamsChange());
    }

    bind() {
      if (this.dom.designMode) {
        this.dom.designMode.addEventListener('click', (event) => {
          const button = event.target.closest('[data-design-mode]');
          if (button) this.setMode(button.dataset.designMode);
        });
      }
      if (this.dom.designBody) {
        this.dom.designBody.addEventListener('click', (event) => {
          const partLink = event.target.closest('[data-part-link]');
          if (partLink) {
            const partId = partLink.dataset.partLink;
            const partName = partLink.dataset.partName || partId;
            if (partId && this.workbench.selectPart) this.workbench.selectPart(partId);
            if (ML.showToast) ML.showToast('已在 3D 舞台定位零部件：' + partName, 1800);
            return;
          }
          const button = event.target.closest('[data-design-action]');
          if (!button) return;
          const action = button.dataset.designAction;
          if (action === 'generate') this.generate();
          else if (action === 'apply') this.applyResult();
          else if (action === 'reset') this.resetParams();
        });
        this.dom.designBody.addEventListener('input', (event) => {
          const input = event.target.closest('[data-design-param]');
          if (input) {
            const id = input.dataset.designParam;
            if (id) this.workbench.setParam(id, Number(input.value));
          }
        });
      }
      if (this.dom.reportChartSelect) {
        this.dom.reportChartSelect.addEventListener('change', () => {
          const machine = this.workbench.machine;
          if (!machine) return;
          this.reportChartId[machine.id] = this.dom.reportChartSelect.value;
          this.drawReportChart();
        });
      }
      if (this.dom.reportConclusion) {
        this.dom.reportConclusion.addEventListener('input', () => {
          const machine = this.workbench.machine;
          if (machine) this.conclusions[machine.id] = this.dom.reportConclusion.value;
        });
      }
      if (this.dom.reportRefresh) this.dom.reportRefresh.addEventListener('click', () => this.renderReport(true));
      if (this.dom.reportExportHtml) this.dom.reportExportHtml.addEventListener('click', () => this.exportHtml());
      if (this.dom.reportExportCsv) this.dom.reportExportCsv.addEventListener('click', () => this.exportCsv());
      if (this.dom.reportPrint) this.dom.reportPrint.addEventListener('click', () => this.printReport());
    }

    onMachineLoad(machine) {
      if (!machine) return;
      this.mode = 'auto';
      if (!this.targets[machine.id]) {
        const targets = {};
        ((machine.design && machine.design.targets) || []).forEach((target) => { targets[target.id] = target.value; });
        this.targets[machine.id] = targets;
      }
      if (!this.reportChartId[machine.id]) {
        this.reportChartId[machine.id] = (machine.charts && machine.charts[0] && machine.charts[0].id) || null;
      }
      this.syncModeButtons();
      this.renderDesign();
      this.renderReport();
    }

    onTabChange(tab) {
      if (tab === 'design') this.renderDesign();
      else if (tab === 'report') this.renderReport(true);
    }

    onParamsChange() {
      const machine = this.workbench.machine;
      if (!machine) return;
      if (this.workbench.consoleTab === 'design' && this.mode === 'manual') {
        this.syncManualControls();
        this.refreshManualFeedback();
      }
      if (this.workbench.consoleTab === 'report') this.renderReport();
    }

    syncModeButtons() {
      if (!this.dom.designMode) return;
      this.dom.designMode.querySelectorAll('[data-design-mode]').forEach((button) => {
        const active = button.dataset.designMode === this.mode;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    }

    setMode(mode) {
      this.mode = mode === 'manual' ? 'manual' : 'auto';
      this.syncModeButtons();
      this.renderDesign();
    }

    design() {
      return this.workbench.machine && this.workbench.machine.design;
    }

    currentTargets() {
      const machine = this.workbench.machine;
      if (!machine) return {};
      const targets = Object.assign({}, this.targets[machine.id] || {});
      if (!this.dom.designBody) return targets;
      this.dom.designBody.querySelectorAll('[data-target]').forEach((input) => {
        targets[input.dataset.target] = Number(input.value);
      });
      this.targets[machine.id] = targets;
      return targets;
    }

    renderDesign() {
      if (!this.dom.designBody) return;
      const machine = this.workbench.machine;
      const design = this.design();
      if (!machine || !design) {
        this.dom.designBody.innerHTML = '<p class="design-empty">该机型暂无设计参数。</p>';
        return;
      }
      if (this.mode === 'manual') this.renderManual();
      else this.renderAuto();
    }

    renderAuto() {
      const machine = this.workbench.machine;
      const design = this.design();
      if (!machine || !design || !this.dom.designBody) return;
      const targets = this.currentTargets();
      const targetDefs = design.targets || [];
      const result = this.results[machine.id] || null;
      this.dom.designBody.innerHTML =
        '<div class="design-note"><b>教学估算</b>：按教材公式生成一套可运行参数，不是电机设计软件结果。</div>' +
        '<div class="design-targets">' + targetDefs.map((def) => (
          '<label class="design-target"><span>' + esc(def.label) + '<small>' + esc(def.unit || '') + '</small></span>' +
          '<input type="number" data-target="' + esc(def.id) + '" min="' + def.min + '" max="' + def.max + '" step="' + def.step + '" value="' + esc(targets[def.id] !== undefined ? targets[def.id] : def.value) + '">' +
          '</label>'
        )).join('') + '</div>' +
        '<div class="design-actions"><button type="button" class="design-primary" data-design-action="generate">生成参数</button>' +
        '<button type="button" data-design-action="reset">恢复默认</button></div>' +
        this.autoResultHtml(result) +
        (result ? '' : '<p class="design-placeholder">先填设计目标，再点“生成参数”。</p>');
    }

    autoResultHtml(result) {
      if (!result) return '';
      const summary = result.summary || [];
      const warnings = result.warnings || [];
      return '<div class="design-result">' +
        '<div class="design-result-head"><b>生成结果</b><span>TEACHING ESTIMATE</span></div>' +
        '<div class="design-summary">' + summary.map((item) => (
          '<div class="design-summary-item"><span>' + esc(item.label) + '</span><b>' + esc(item.value) + '</b></div>'
        )).join('') + '</div>' +
        (warnings.length ? '<div class="design-warnings">' + warnings.map((text) => '<p>' + esc(text) + '</p>').join('') + '</div>' : '') +
        (result.note ? '<p class="design-result-note">' + esc(result.note) + '</p>' : '') +
        '<div class="design-actions"><button type="button" class="design-primary" data-design-action="apply">写入仿真</button></div>' +
        '</div>';
    }

    generate() {
      const machine = this.workbench.machine;
      const design = this.design();
      if (!machine || !design || !design.generate) return;
      const targets = this.currentTargets();
      try {
        const result = design.generate(targets);
        if (!result || !result.params) throw new Error('生成结果为空');
        this.results[machine.id] = result;
        this.renderAuto();
        if (ML.showToast) ML.showToast('已生成一套教学估算参数 · 尚未写入仿真', 2200);
      } catch (error) {
        if (ML.showToast) ML.showToast('参数估算失败：' + error.message, 2600);
      }
    }

    applyResult() {
      const machine = this.workbench.machine;
      const result = machine && this.results[machine.id];
      if (!result || !result.params) return;
      this.workbench.applyParams(result.params, { message: '教学估算参数已写入仿真 · 可切到“自行设置”继续调' });
      this.syncManualControls();
      if (this.workbench.consoleTab === 'design' && this.mode === 'manual') this.refreshManualFeedback();
    }

    renderManual() {
      const machine = this.workbench.machine;
      const design = this.design();
      if (!machine || !design || !this.dom.designBody) return;
      const params = this.workbench.getParamDefs ? this.workbench.getParamDefs() : [];
      this.dom.designBody.innerHTML =
        '<div class="design-note"><b>自行设置</b>：改的是等值电路/额定常数，运行工况仍由“运行”页的滑块控制。所有结果均为教学仿真。</div>' +
        '<div class="design-param-list">' + params.map((param) => {
          const part = partForParam(machine.id, param);
          const partHtml = part
            ? '<button type="button" class="param-part-tag" data-part-link="' + esc(part.id) + '" data-part-name="' + esc(part.name) + '" title="点击在 3D 舞台中高亮对应零部件">关联部件：' + esc(part.name) + ' ↗</button>'
            : '';
          return '<div class="design-param-row">' +
            '<div class="design-param-copy"><b>' + esc(param.label) + '</b><small>' + esc(param.en || '') + '</small><p>' + esc(param.hint || '') + '</p>' + partHtml + '</div>' +
            '<div class="design-param-control"><input type="range" data-design-param="' + esc(param.id) + '" min="' + param.min + '" max="' + param.max + '" step="' + param.step + '" value="' + esc(this.workbench.params[param.id]) + '"><b data-param-value="' + esc(param.id) + '">' + fmt(this.workbench.params[param.id], param) + ' <small>' + esc(param.unit || '') + '</small></b></div>' +
          '</div>';
        }).join('') + '</div>' +
        '<div class="design-actions"><button type="button" data-design-action="reset">恢复教学默认</button></div>' +
        '<div id="designFeedback" class="design-feedback"></div>';
      this.refreshManualFeedback();
      this.syncManualControls();
    }

    refreshManualFeedback() {
      const machine = this.workbench.machine;
      const design = this.design();
      const wrap = document.getElementById('designFeedback');
      if (!machine || !design || !wrap) return;
      const params = this.workbench.getParamSettings ? this.workbench.getParamSettings() : {};
      let overview = [];
      let notes = [];
      try {
        overview = design.overview ? design.overview(params, { inputs: this.workbench.inputs }) || [] : [];
        notes = design.assess ? design.assess(params, { inputs: this.workbench.inputs }) || [] : [];
      } catch (error) {
        notes = [{ tone: 'bad', title: '参数组合无效', text: error.message }];
      }
      wrap.innerHTML =
        '<div class="design-result-head"><b>当前参数的影响</b><span>LIVE ESTIMATE</span></div>' +
        '<div class="design-summary">' + overview.map((item) => (
          '<div class="design-summary-item"><span>' + esc(item.label) + '</span><b>' + esc(item.value) + '</b></div>'
        )).join('') + '</div>' +
        '<div class="design-assess">' + notes.map((note) => (
          '<p class="design-assess-item is-' + esc(note.tone || 'good') + '"><b>' + esc(note.title || '') + '</b>' + esc(note.text || '') + '</p>'
        )).join('') + '</div>';
      const bad = notes.find((note) => note.tone === 'bad');
      if (bad && this.lastDanger !== bad.title) {
        this.lastDanger = bad.title;
        if (ML.showToast) ML.showToast(bad.title + '：' + (bad.text || ''), 2600);
      } else if (!bad) {
        this.lastDanger = null;
      }
    }

    syncManualControls() {
      if (!this.dom.designBody) return;
      const params = this.workbench.params || {};
      this.dom.designBody.querySelectorAll('[data-design-param]').forEach((input) => {
        const id = input.dataset.designParam;
        if (params[id] === undefined) return;
        input.value = params[id];
        const value = this.dom.designBody.querySelector('[data-param-value="' + id + '"]');
        const def = (this.workbench.getParamDefs ? this.workbench.getParamDefs() : []).find((item) => item.id === id);
        if (value && def) value.innerHTML = fmt(params[id], def) + ' <small>' + esc(def.unit || '') + '</small>';
      });
    }

    resetParams() {
      this.workbench.resetParams();
      this.syncManualControls();
      if (this.mode === 'manual') this.refreshManualFeedback();
      if (ML.showToast) ML.showToast('已恢复该机型的教学默认参数', 1800);
    }

    /* ---------------- report ---------------- */

    reportData() {
      const machine = this.workbench.machine;
      if (!machine) return null;
      const readout = this.workbench.getReadout() || {};
      const params = (this.workbench.getParamDefs ? this.workbench.getParamDefs() : []).map((def) => ({
        label: def.label, en: def.en, unit: def.unit,
        value: fmt(this.workbench.params[def.id], def)
      }));
      const inputs = (machine.controls || []).map((control) => ({
        label: control.label, en: control.en, unit: control.unit,
        value: fmt(this.workbench.inputs[control.id], control)
      }));
      const metrics = (machine.metrics || []).map((metric) => ({
        label: metric.cn || metric.label, en: metric.label, unit: metric.unit,
        value: readout.metrics && readout.metrics[metric.id] !== undefined ? fmt(readout.metrics[metric.id], metric) : '—'
      }));
      const data = (machine.dataFields || []).map((field) => ({
        label: field.label,
        value: readout.data && readout.data[field.id] !== undefined ? readout.data[field.id] : '—'
      }));
      const records = (this.lab && this.lab.active && this.lab.records) ? this.lab.records.slice() : [];
      const recordColumns = (this.lab && this.lab.active && this.lab.active.columns) ? this.lab.active.columns.slice() : [];
      return {
        machine, readout, params, inputs, metrics, data,
        records, recordColumns,
        experimentId: this.lab && this.lab.active ? this.lab.active.id : '',
        experimentTitle: this.lab && this.lab.active ? this.lab.active.title : '',
        experimentSteps: this.lab && this.lab.active && this.lab.active.steps ? this.lab.active.steps.length : 0,
        paramsRaw: Object.assign({}, this.workbench.params || {}),
        inputValues: Object.assign({}, this.workbench.inputs || {}),
        testMode: this.workbench.testMode || 'normal',
        state: this.workbench.state || null,
        conclusion: this.conclusions[machine.id] || '',
        date: new Date().toLocaleString('zh-CN')
      };
    }

    renderReport(forceChart) {
      if (!this.dom.reportBody) return;
      const report = this.reportData();
      if (!report) {
        this.dom.reportBody.innerHTML = '<p class="design-empty">请先打开一个机型。</p>';
        return;
      }
      const m = report.machine;
      const rows = (items, useUnit) => items.map((item) => (
        '<tr><td>' + esc(item.label) + (item.en ? '<small>' + esc(item.en) + '</small>' : '') + '</td><td>' + esc(item.value) + (useUnit && item.unit ? ' <small>' + esc(item.unit) + '</small>' : '') + '</td></tr>'
      )).join('');
      const recordsHtml = report.records.length ? (
        '<div class="report-table-wrap"><table class="report-table report-record-table"><thead><tr>' +
        report.recordColumns.map((column) => '<th>' + esc(column.label) + '</th>').join('') +
        '</tr></thead><tbody>' + report.records.map((record) => '<tr>' + report.recordColumns.map((column) => '<td>' + esc(record[column.key]) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>'
      ) : '<p class="report-empty">暂无实验记录。到“实验任务”里记录数据后会出现在这里。</p>';
      this.dom.reportBody.innerHTML =
        '<div class="report-hero"><span>教学仿真报告 / SIMULATION REPORT</span><h3>' + esc(m.title) + ' <small>' + esc(m.en || '') + '</small></h3><p>' + esc(report.date) + ' · 参数与数据来自当前仿真，不是实验台实测。</p></div>' +
        this.buildAuditHtml(report) +
        '<div class="report-section"><div class="report-section-head"><h3>电机参数</h3><span>DESIGN PARAMETERS</span></div><div class="report-table-wrap"><table class="report-table"><tbody>' + rows(report.params, true) + '</tbody></table></div></div>' +
        '<div class="report-section"><div class="report-section-head"><h3>当前运行工况</h3><span>OPERATING POINT</span></div><div class="report-table-wrap"><table class="report-table"><tbody>' + rows(report.inputs, true) + '</tbody></table></div></div>' +
        '<div class="report-section"><div class="report-section-head"><h3>实时指标</h3><span>LIVE METRICS</span></div><div class="report-kpis">' + report.metrics.map((metric) => '<div class="report-kpi"><span>' + esc(metric.label) + '</span><b>' + esc(metric.value) + ' <small>' + esc(metric.unit || '') + '</small></b></div>').join('') + '</div><div class="report-data-row">' + report.data.map((item) => '<span>' + esc(item.label) + ' <b>' + esc(item.value) + '</b></span>').join('') + '</div></div>' +
        '<div class="report-section"><div class="report-section-head"><h3>实验记录</h3><span>' + esc(report.experimentTitle || 'NO ACTIVE EXPERIMENT') + '</span></div>' + recordsHtml + '</div>';
      if (this.dom.reportConclusion) this.dom.reportConclusion.value = report.conclusion;
      const charts = m.charts || [];
      let current = this.reportChartId[m.id] || (charts[0] && charts[0].id);
      /* 有实验记录时默认切到“实验指导书数据处理曲线”；用户改选其它曲线后不再强制覆盖。 */
      if (report.records.length > 0 && (!current || (charts[0] && current === charts[0].id))) current = 'exp-process';
      if (!current) current = 'exp-process';
      this.reportChartId[m.id] = current;
      if (this.dom.reportChartSelect) {
        const options = charts.map((chart) => '<option value="' + esc(chart.id) + '"' + (chart.id === current ? ' selected' : '') + '>' + esc(chart.label) + '</option>').join('') +
          '<option value="exp-process"' + (current === 'exp-process' ? ' selected' : '') + '>实验指导书 · 实验数据处理曲线</option>';
        this.dom.reportChartSelect.innerHTML = options;
      }
      if (forceChart || this.workbench.consoleTab === 'report') this.drawReportChart();
    }

    /* 《实验指导书》标准数据处理曲线：
       有实验记录时按实验 ID 选横/纵轴并做拟合；无记录时按机型画理论基准处理曲线。 */
    drawExpProcessChart(canvas, report) {
      if (!canvas || !report) return;
      const prep = ML.Charts.prepare(canvas, true);
      const ctx = prep.ctx;
      const w = prep.w;
      const h = prep.h;
      ML.Charts.clear(ctx, w, h);
      const C = ML.Charts.colors;
      const dark = !ML.Charts.isLight();
      const titleColor = dark ? C.ink : '#2c5159';
      const noteColor = dark ? 'rgba(155, 195, 212, 0.82)' : 'rgba(74, 91, 84, 0.82)';
      const records = Array.isArray(report.records) ? report.records : [];
      const expId = report.experimentId || '';
      const machineId = report.machine && report.machine.id;
      const p = report.paramsRaw || {};
      const theory = records.length === 0;
      ML.Charts.label(ctx, theory ? '实验指导书 · 标准数据处理曲线' : '实验指导书 · 实验数据处理与拟合曲线', 8, 12, { color: titleColor, size: 10, weight: 600 });
      const corner = theory
        ? '实验指导书标准数据处理图'
        : (report.experimentTitle || expId || '实验记录') + ' · ' + records.length + ' 组';
      ML.Charts.label(ctx, corner, w - 8, 12, { align: 'right', size: 7.5, color: noteColor });
      const oneBox = () => ({ left: 38, right: w - 14, top: 34, bottom: h - 24 });
      const twoBoxes = () => {
        const mid = Math.round(w / 2);
        return [
          { left: 34, right: mid - 10, top: 34, bottom: h - 24 },
          { left: mid + 8, right: w - 12, top: 34, bottom: h - 24 }
        ];
      };
      const drawSeries = (frame, points, color, width, dash) => {
        const list = points.filter((point) => Number.isFinite(point[0]) && Number.isFinite(point[1]));
        if (list.length < 2) return;
        ML.Charts.line(ctx, list.map((point) => [frame.x(point[0]), frame.y(point[1])]), color, width || 1.8, { dash: dash });
      };
      const drawNote = (text, y) => ML.Charts.label(ctx, text, 10, y || (h - 7), { color: noteColor, size: 7 });
      const box = oneBox();
      const boxes = twoBoxes();

      if (machineId === 'dc') {
        const coldPts = records.map((row) => [toNumber(row.u), toNumber(row.i)]).filter((point) => point[0] !== null && point[1] !== null);
        if (!theory && expId === 'course-dc-cold' && coldPts.length) {
          const xr = chartRange(coldPts.map((point) => point[0]), 0.05, true);
          const yr = chartRange(coldPts.map((point) => point[1]), 0.12, true);
          const frame = chartAxes(ctx, box, { xMin: 0, xMax: xr[1], yMin: 0, yMax: yr[1], xTicks: 4, yTicks: 3, title: '电枢伏安特性 U-I（冷态电阻 Rₐ = U/I）', xDigits: 0, yDigits: 2 });
          const fit = fitThroughOrigin(coldPts);
          if (fit) drawSeries(frame, [[0, 0], [frame.xMax, fit.a * frame.xMax]], C.amber, 1.7, [5, 3]);
          chartPoints(ctx, frame, coldPts, C.cyan, 3);
          const avgR = meanOf(records.map((row) => row.r)) || (fit ? 1 / fit.a : null);
          drawNote('R̄ₐ = ' + nf(avgR, 2) + ' Ω · 拟合 I = (' + nf(fit ? fit.a : 0, 3) + ')·U · 记录 ' + coldPts.length + ' 点');
          return;
        }
        if (!theory && expId === 'course-dc-start' && coldPts.length) {
          const speedPts = records.map((row) => [toNumber(row.u), toNumber(row.n)]).filter((point) => point[0] !== null && point[1] !== null);
          if (speedPts.length) {
            const xr = chartRange(speedPts.map((point) => point[0]), 0.05, true);
            const yr = chartRange(speedPts.map((point) => point[1]), 0.1, true);
            const frame = chartAxes(ctx, box, { xMin: 0, xMax: xr[1], yMin: 0, yMax: yr[1], xTicks: 4, yTicks: 3, title: '调压调速特性 n-U（保持 I_f、T_L 不变）', xDigits: 0, yDigits: 0 });
            const fit = linearFit(speedPts);
            if (fit) {
              drawSeries(frame, [[0, fit.b], [frame.xMax, fit.a * frame.xMax + fit.b]], C.amber, 1.7, [5, 3]);
              drawNote('n = ' + nf(fit.a, 1) + '·U ' + (fit.b >= 0 ? '+' : '−') + ' ' + nf(Math.abs(fit.b), 0) + ' rpm · R² = ' + nf(fit.r2, 3));
            } else {
              drawNote('记录 ' + speedPts.length + ' 点，继续补点可做线性拟合');
            }
            chartPoints(ctx, frame, speedPts, C.cyan, 3);
            return;
          }
        }
        const phi = 0.03 + 0.97 * Math.tanh(1.1 / 0.9);
        const ke = Math.max(0.05, Number(p.Ke || 1.6) * phi);
        const kt = Math.max(0.05, Number(p.Kt || 1.6) * phi);
        const Ra = Math.max(0.01, Number(p.Ra || 0.6));
        const uMax = Math.max(50, Number(p.vRated || 220));
        const nAt = (u) => Math.max(0, u / ke * 60 / (Math.PI * 2));
        const nMax = Math.max(1, nAt(uMax));
        const f1 = chartAxes(ctx, boxes[0], { xMin: 0, xMax: uMax * 1.02, yMin: 0, yMax: nMax * 1.08, xTicks: 3, yTicks: 3, title: '调压调速 n-U', xDigits: 0, yDigits: 0 });
        const line1 = [];
        for (let i = 0; i <= 28; i += 1) { const u = (i / 28) * uMax; line1.push([u, nAt(u)]); }
        drawSeries(f1, line1, C.cyan, 1.8);
        ML.Charts.dot(ctx, f1.x(uMax), f1.y(nMax), C.amber, 3);
        ML.Charts.label(ctx, 'U_N ' + nf(uMax, 0) + ' V', f1.x(uMax) - 4, f1.y(nMax) - 6, { align: 'right', size: 7, color: C.amber });
        const tMax = Math.max(2, Number(p.tRated || 12) * 2);
        const f2 = chartAxes(ctx, boxes[1], { xMin: 0, xMax: tMax, yMin: 0, yMax: nAt(uMax) * 1.05, xTicks: 3, yTicks: 3, title: '机械特性 n-T', xDigits: 0, yDigits: 0 });
        const line2 = [];
        for (let i = 0; i <= 28; i += 1) { const t = (i / 28) * tMax; line2.push([t, nAt(uMax - Ra * t / kt)]); }
        drawSeries(f2, line2, C.mint, 1.8);
        drawNote('n ≈ [U − Rₐ·T/(KₜΦ)] / (KₑΦ) · Φ = ' + nf(phi, 2) + ' p.u.');
        return;
      }

      if (machineId === 'transformer') {
        if (!theory && expId === 'course-tr-noload') {
          const u1 = records.map((row) => toNumber(row.u1)).filter((value) => value !== null);
          const i0 = records.map((row) => [toNumber(row.u1), toNumber(row.i0)]).filter((point) => point[0] !== null && point[1] !== null);
          const p0 = records.map((row) => [toNumber(row.u1), toNumber(row.p0)]).filter((point) => point[0] !== null && point[1] !== null);
          if (u1.length && (i0.length || p0.length)) {
            const xr = chartRange(u1, 0.04, false);
            const xMin = Math.max(0, xr[0]);
            const f1 = chartAxes(ctx, boxes[0], { xMin, xMax: xr[1], yMin: 0, yMax: chartRange(i0.map((point) => point[1]), 0.12, true)[1], xTicks: 3, yTicks: 3, title: '空载 I₀-U₁', xDigits: 1, yDigits: 2 });
            const f2 = chartAxes(ctx, boxes[1], { xMin, xMax: xr[1], yMin: 0, yMax: chartRange(p0.map((point) => point[1]), 0.12, true)[1], xTicks: 3, yTicks: 3, title: '空载 P₀-U₁', xDigits: 1, yDigits: 2 });
            drawSeries(f1, i0.slice().sort((a, b) => a[0] - b[0]), C.cyan, 1.7);
            drawSeries(f2, p0.slice().sort((a, b) => a[0] - b[0]), C.amber, 1.7);
            chartPoints(ctx, f1, i0, C.cyan, 2.5);
            chartPoints(ctx, f2, p0, C.amber, 2.5);
            const avgK = meanOf(records.map((row) => row.k));
            drawNote('K̄ = U₁/U₂ = ' + nf(avgK, 2) + ' · 空载损耗主要为铁耗 P_FE ≈ P₀');
            return;
          }
        }
        if (!theory && expId === 'course-tr-short') {
          const ik = records.map((row) => toNumber(row.ik)).filter((value) => value !== null);
          const uk = records.map((row) => [toNumber(row.ik), toNumber(row.uk)]).filter((point) => point[0] !== null && point[1] !== null);
          const pk = records.map((row) => [toNumber(row.ik), toNumber(row.pk)]).filter((point) => point[0] !== null && point[1] !== null);
          if (ik.length && (uk.length || pk.length)) {
            const xr = chartRange(ik, 0.05, true);
            const f1 = chartAxes(ctx, boxes[0], { xMin: 0, xMax: xr[1], yMin: 0, yMax: chartRange(uk.map((point) => point[1]), 0.12, true)[1], xTicks: 3, yTicks: 3, title: '短路 U_k-I_k', xDigits: 1, yDigits: 1 });
            const f2 = chartAxes(ctx, boxes[1], { xMin: 0, xMax: xr[1], yMin: 0, yMax: chartRange(pk.map((point) => point[1]), 0.12, true)[1], xTicks: 3, yTicks: 3, title: '短路 P_k-I_k', xDigits: 1, yDigits: 2 });
            drawSeries(f1, uk.slice().sort((a, b) => a[0] - b[0]), C.rose, 1.7);
            drawSeries(f2, pk.slice().sort((a, b) => a[0] - b[0]), C.amber, 1.7);
            chartPoints(ctx, f1, uk, C.rose, 2.5);
            chartPoints(ctx, f2, pk, C.amber, 2.5);
            drawNote('u_k% ≈ ' + nf(meanOf(records.map((row) => row.ukp)), 2) + ' · Z_k ≈ U_k/I_k，铜耗 P_k ∝ I_k²');
            return;
          }
        }
        const sN = Math.max(30, Number(p.ratedKva || 630));
        const iN = sN * 1000 / (Math.sqrt(3) * 10000);
        const iMax = Math.max(0.5, iN * 4);
        const f1 = chartAxes(ctx, boxes[0], { xMin: 9.4, xMax: 10.6, yMin: 0, yMax: iN * 0.09, xTicks: 3, yTicks: 3, title: '空载 I₀-U₁（理论）', xDigits: 1, yDigits: 2 });
        const noLoad = [];
        for (let i = 0; i <= 24; i += 1) { const u = 9.4 + i / 24 * 1.2; noLoad.push([u, iN * 0.05 * Math.pow(u / 10, 2.5)]); }
        drawSeries(f1, noLoad, C.cyan, 1.8);
        const ukPct = Math.max(1, Math.hypot(Number(p.ukR || 1.2), Number(p.ukX || 4.8)));
        const f2 = chartAxes(ctx, boxes[1], { xMin: 0, xMax: iMax, yMin: 0, yMax: 10 * ukPct / 100 * (iMax / iN) * 1.1, xTicks: 3, yTicks: 3, title: '短路 U_k-I_k（理论）', xDigits: 1, yDigits: 2 });
        const shortLine = [];
        for (let i = 0; i <= 24; i += 1) { const current = (i / 24) * iMax; shortLine.push([current, 10 * ukPct / 100 * (current / iN)]); }
        drawSeries(f2, shortLine, C.rose, 1.8);
        drawNote('u_k = √(u_r² + u_x²) ≈ ' + nf(ukPct, 2) + '% · S_N = ' + nf(sN, 0) + ' kVA');
        return;
      }

      if (machineId === 'induction') {
        if (!theory && expId === 'course-ind-noload') {
          const u = records.map((row) => toNumber(row.u)).filter((value) => value !== null);
          const i0 = records.map((row) => [toNumber(row.u), toNumber(row.i)]).filter((point) => point[0] !== null && point[1] !== null);
          const p0 = records.map((row) => [toNumber(row.u), toNumber(row.p)]).filter((point) => point[0] !== null && point[1] !== null);
          if (u.length) {
            const xr = chartRange(u, 0.04, true);
            const f1 = chartAxes(ctx, boxes[0], { xMin: 0, xMax: xr[1], yMin: 0, yMax: chartRange(i0.map((point) => point[1]), 0.12, true)[1], xTicks: 3, yTicks: 3, title: '空载 I₀-U₀', xDigits: 0, yDigits: 2 });
            const f2 = chartAxes(ctx, boxes[1], { xMin: 0, xMax: xr[1], yMin: 0, yMax: chartRange(p0.map((point) => point[1]), 0.12, true)[1], xTicks: 3, yTicks: 3, title: '空载 P₀-U₀', xDigits: 0, yDigits: 2 });
            drawSeries(f1, i0.slice().sort((a, b) => a[0] - b[0]), C.cyan, 1.7);
            drawSeries(f2, p0.slice().sort((a, b) => a[0] - b[0]), C.amber, 1.7);
            chartPoints(ctx, f1, i0, C.cyan, 2.5);
            chartPoints(ctx, f2, p0, C.amber, 2.5);
            drawNote('cosφ̄ = ' + nf(meanOf(records.map((row) => row.cos)), 3) + ' · P₀ ≈ P_FE + P_mech');
            return;
          }
        }
        let directI = 0;
        let ydI = 0;
        let directT = 0;
        let ydT = 0;
        if (!theory && expId === 'course-ind-start') {
          const direct = records.find((row) => /Δ|直接/.test(String(row.method || ''))) || records[0] || {};
          const star = records.find((row) => row !== direct && /Y|星/.test(String(row.method || ''))) || records[1] || null;
          directI = Number(direct.i) || 0;
          directT = Number(direct.t) || 0;
          ydI = star ? Number(star.i) || 0 : directI / 3;
          ydT = star ? Number(star.t) || 0 : directT / 3;
        }
        if (!directI) {
          const pn = Math.max(0.2, Number(p.pn || 4));
          const vRated = Math.max(100, Number(p.vRated || 380));
          const iN = pn * 1000 / (Math.sqrt(3) * vRated * 0.85 * 0.88);
          directI = iN * 6.5;
          directT = Math.max(1, Number(p.tRated || 26.5) * 2);
          ydI = directI / 3;
          ydT = directT / 3;
        }
        chartBars(ctx, boxes[0], [
          { label: 'Δ 直接', value: directI, color: C.cyan },
          { label: 'Y-Δ', value: ydI, color: C.amber }
        ], { title: '起动电流 I_st', digits: 1 });
        chartBars(ctx, boxes[1], [
          { label: 'Δ 直接', value: directT, color: C.mint },
          { label: 'Y-Δ', value: ydT, color: C.rose }
        ], { title: '起动转矩 T_st', digits: 1 });
        drawNote('I_st,Y/I_st,Δ = ' + nf(directI > 0 ? ydI / directI : 1 / 3, 3) + ' · T_st,Y/T_st,Δ = ' + nf(directT > 0 ? ydT / directT : 1 / 3, 3) + ' · 降压起动代价是转矩降至 1/3');
        return;
      }

      if (machineId === 'synchronous') {
        const ifRated = Math.max(0.2, Number(p.ifRated || 1.2));
        const xs = Math.max(0.1, Number(p.xs || 0.9));
        const vPhase = Math.max(1, Number(p.vRated || 400) / Math.sqrt(3));
        const sBase = Math.max(100, Number(p.sKva || 5) * 1000);
        const iBase = sBase / (Math.sqrt(3) * Math.max(50, Number(p.vRated || 400)));
        const sat = (e) => (e <= 0.85 ? e : 0.85 + (e - 0.85) / (1 + (e - 0.85) / 0.55));
        const u0At = (current) => sat(Math.max(0.012, current / ifRated)) * vPhase;
        const ikAt = (current) => (Math.max(0.012, current / ifRated) / xs) * iBase;
        let u0Pts = [];
        let ikPts = [];
        if (!theory && (expId === 'course-sync-noload' || expId === 'course-sync-short')) {
          u0Pts = records.map((row) => [toNumber(row.if), toNumber(row.u0)]).filter((point) => point[0] !== null && point[1] !== null);
          ikPts = records.map((row) => [toNumber(row.if), toNumber(row.ik)]).filter((point) => point[0] !== null && point[1] !== null);
        }
        const ifMax = Math.max(ifRated * 1.7, 0.6, u0Pts.concat(ikPts).reduce((max, point) => Math.max(max, point[0]), 0) * 1.1);
        const u0Max = Math.max(vPhase, u0Pts.reduce((max, point) => Math.max(max, point[1]), 0)) * 1.12;
        const ikMax = Math.max(iBase, ikPts.reduce((max, point) => Math.max(max, point[1]), 0)) * 1.12;
        const frame = chartAxes(ctx, box, { xMin: 0, xMax: ifMax, yMin: 0, yMax: u0Max, xTicks: 4, yTicks: 3, title: '空载特性 U₀(I_f) 与三相短路特性 I_k(I_f)', xDigits: 1, yDigits: 0 });
        const frameR = ML.Charts.frameFor(box, 0, ifMax, 0, ikMax);
        chartRightAxis(ctx, frameR, box, 1);
        const u0Line = [];
        const ikLine = [];
        for (let i = 0; i <= 32; i += 1) { const current = (i / 32) * ifMax; u0Line.push([current, u0At(current)]); ikLine.push([current, ikAt(current)]); }
        drawSeries(frame, u0Line, C.cyan, 1.7);
        drawSeries(frameR, ikLine, C.rose, 1.7, [4, 3]);
        if (u0Pts.length) chartPoints(ctx, frame, u0Pts, C.cyan, 3);
        if (ikPts.length) chartPoints(ctx, frameR, ikPts, C.rose, 3);
        ML.Charts.legendDot(ctx, box.left + 8, box.top + 10, C.cyan, 'U₀(I_f)');
        ML.Charts.legendDot(ctx, box.left + 78, box.top + 10, C.rose, 'I_k(I_f)');
        let if0 = ifRated;
        for (let i = 1; i <= 100; i += 1) { if (u0At(ifMax * i / 100) >= vPhase) { if0 = ifMax * i / 100; break; } }
        const ifk = Math.max(0.05, ifRated * xs);
        drawNote('短路比 K_c ≈ I_f0/I_fk = ' + nf(if0 / ifk, 2) + ' · Xₛ = ' + nf(xs, 2) + ' p.u. · I_k ≈ E₀/Xₛ');
        return;
      }

      const keys = (report.recordColumns || []).map((column) => column.key).filter((key) => records.some((row) => Number.isFinite(Number(row[key]))));
      if (keys.length >= 2) {
        const pts = records.map((row) => [toNumber(row[keys[0]]), toNumber(row[keys[1]])]).filter((point) => point[0] !== null && point[1] !== null);
        if (pts.length) {
          const xr = chartRange(pts.map((point) => point[0]), 0.06, true);
          const yr = chartRange(pts.map((point) => point[1]), 0.1, true);
          const frame = chartAxes(ctx, box, { xMin: xr[0], xMax: xr[1], yMin: yr[0], yMax: yr[1], xTicks: 4, yTicks: 3, title: '实验数据散点', xDigits: 1, yDigits: 2 });
          chartPoints(ctx, frame, pts, C.cyan, 3);
          drawNote('记录 ' + records.length + ' 组 · 第一列作横轴、第二列作纵轴');
          return;
        }
      }
      ML.Charts.label(ctx, '当前没有可绘制的实验数据', w / 2, h / 2, { align: 'center', size: 10, color: noteColor });
    }

    drawReportChart() {
      const machine = this.workbench.machine;
      if (!machine || !this.dom.reportChart) return;
      const id = this.reportChartId[machine.id] || (machine.charts && machine.charts[0] && machine.charts[0].id);
      if (!id) return;
      const draw = () => {
        if (id === 'exp-process') this.drawExpProcessChart(this.dom.reportChart, this.reportData());
        else this.workbench.drawChartTo(this.dom.reportChart, id);
      };
      requestAnimationFrame(() => {
        draw();
        setTimeout(draw, 120);
      });
    }

    auditRecords(report) {
      const records = report.records || [];
      if (!records.length) {
        return {
          score: 12,
          tone: 'warn',
          value: '未记录实验点',
          text: '尚未记录实验点：完成课程实验并逐点记录后，这里会自动计算平均冷态电阻、平均变比、Y-Δ 起动比等核心结论。'
        };
      }
      const expId = report.experimentId || '';
      const steps = Math.max(records.length, Number(report.experimentSteps) || 0, 1);
      let value = '记录 ' + records.length + ' 组';
      let text = '';
      let bonus = 0;
      if (expId === 'course-dc-cold') {
        const avg = meanOf(records.map((row) => row.r));
        const spread = spreadOf(records.map((row) => row.r));
        value = 'R̄ₐ = ' + nf(avg, 2) + ' Ω';
        text = '用伏安法取 U/I 的平均值作为冷态电阻；' + (spread === null ? '补点后可评估离散度。' : '相对离散 ' + nf(spread * 100, 1) + '%，Rₐ 基本为常数。');
        if (spread !== null && spread < 0.08) bonus = 7;
      } else if (expId === 'course-dc-start') {
        const points = records.map((row) => [toNumber(row.u), toNumber(row.n)]).filter((point) => point[0] !== null && point[1] !== null);
        const fit = linearFit(points);
        value = fit ? 'dn/dU = ' + nf(fit.a, 1) + ' rpm/V' : '记录 ' + records.length + ' 组';
        text = fit
          ? '线性拟合 n = ' + nf(fit.a, 1) + '·U ' + (fit.b >= 0 ? '+ ' : '− ') + nf(Math.abs(fit.b), 0) + ' rpm，R² = ' + nf(fit.r2, 3) + '，验证调压调速 n∝U。'
          : '继续补点后可拟合 n-U 直线并检查线性度。';
        if (fit && fit.r2 > 0.98) bonus = 7;
      } else if (expId === 'course-tr-noload') {
        const avgK = meanOf(records.map((row) => row.k));
        const spread = spreadOf(records.map((row) => row.k));
        value = 'K̄ = ' + nf(avgK, 2);
        text = '变比 K = U₁/U₂ 的平均值；' + (spread === null ? '补点后检查各点一致性。' : '相对离散 ' + nf(spread * 100, 1) + '%，符合空载试验要求。');
        if (spread !== null && spread < 0.03) bonus = 7;
      } else if (expId === 'course-tr-short') {
        const avgUk = meanOf(records.map((row) => row.ukp));
        value = 'u_k% = ' + nf(avgUk, 2);
        text = '由 U_k、I_k、P_k 求短路阻抗与短路电压百分数；u_k 应随 I_k 近似线性增长。';
        if (avgUk !== null && avgUk >= 2 && avgUk <= 8) bonus = 7;
      } else if (expId === 'course-ind-start') {
        const direct = records.find((row) => /Δ|直接/.test(String(row.method || ''))) || records[0] || {};
        const star = records.find((row) => row !== direct && /Y|星/.test(String(row.method || ''))) || records[1] || null;
        const directI = Number(direct.i) || 0;
        const starI = star ? Number(star.i) || 0 : directI / 3;
        const directT = Number(direct.t) || 0;
        const starT = star ? Number(star.t) || 0 : directT / 3;
        const iRatio = directI > 0 ? starI / directI : 1 / 3;
        const tRatio = directT > 0 ? starT / directT : 1 / 3;
        value = 'I_Y/I_Δ = ' + nf(iRatio, 3) + ' · T_Y/T_Δ = ' + nf(tRatio, 3);
        text = 'Y-Δ 起动相电压降为 1/√3，线电流与起动转矩均约为直接起动的 1/3（实测记录比 ' + nf(iRatio, 2) + '）。';
        if (iRatio > 0.28 && iRatio < 0.38) bonus = 7;
      } else if (expId === 'course-ind-noload') {
        value = 'cosφ̄ = ' + nf(meanOf(records.map((row) => row.cos)), 3);
        text = '空载电流 I₀ 与空载损耗 P₀ 随电压升高而增大；P₀ 主要补偿铁耗与机械损耗。';
        bonus = records.length >= 2 ? 7 : 0;
      } else if (expId === 'course-sync-noload') {
        const points = records.map((row) => [toNumber(row.if), toNumber(row.u0)]).filter((point) => point[0] !== null && point[1] !== null);
        const fit = linearFit(points);
        value = 'U₀,max = ' + nf(points.reduce((max, point) => Math.max(max, point[1]), 0), 0) + ' V';
        text = fit
          ? 'U₀(I_f) 低励磁段近似线性（斜率 ' + nf(fit.a, 0) + ' V/A），高励磁段因磁路饱和而变平。'
          : '记录点不足，继续增加励磁电流测点以观察饱和膝点。';
        bonus = points.length >= 2 ? 7 : 0;
      } else if (expId === 'course-sync-short') {
        const points = records.map((row) => [toNumber(row.if), toNumber(row.ik)]).filter((point) => point[0] !== null && point[1] !== null);
        const fit = linearFit(points);
        value = fit ? 'dI_k/dI_f = ' + nf(fit.a, 2) + ' A/A' : '记录 ' + records.length + ' 组';
        text = fit
          ? '三相短路时电枢反应去磁，I_k ≈ E₀/Xₛ 随 I_f 近似线性（R² = ' + nf(fit.r2, 3) + '）。'
          : '记录点不足，继续补点后可拟合 I_k(I_f) 直线。';
        if (fit && fit.r2 > 0.98) bonus = 7;
      } else {
        text = '已记录 ' + records.length + ' 组实验数据，可在报告中核对趋势与理论公式。';
        bonus = records.length >= 2 ? 4 : 0;
      }
      const score = Math.min(35, 18 + Math.round(10 * records.length / steps) + bonus);
      const tone = score >= 30 ? 'good' : score >= 24 ? 'warn' : 'bad';
      return { score, tone, value, text };
    }

    auditData(report) {
      if (!report || !report.machine) return { total: 0, grade: '—', items: [] };
      const machineId = report.machine.id;
      const params = report.paramsRaw || {};
      const inputs = report.inputValues || {};
      const readout = report.readout || {};
      const metrics = readout.metrics || {};
      const defs = this.workbench.getParamDefs ? this.workbench.getParamDefs() : [];
      const parts = PARAM_PARTS[machineId] || {};
      const mapped = defs.filter((def) => parts[def.id] || def.partId).length;
      const ratedBits = [];
      let ratedKey = '';
      if (machineId === 'transformer') {
        ratedBits.push('S_N=' + nf(params.ratedKva, 0) + ' kVA');
        ratedBits.push('u_k=' + nf(Math.hypot(Number(params.ukR) || 0, Number(params.ukX) || 0), 2) + '%');
        ratedKey = 'P₀=' + nf(params.p0, 2) + ' kW · P_k=' + nf(params.pk, 2) + ' kW';
      } else if (machineId === 'dc') {
        ratedBits.push('U_N=' + nf(params.vRated, 0) + ' V');
        ratedBits.push('T_N=' + nf(params.tRated, 1) + ' N·m');
        ratedKey = 'Rₐ=' + nf(params.Ra, 2) + ' Ω · Kₑ=' + nf(params.Ke, 2);
      } else if (machineId === 'induction') {
        ratedBits.push('U_N=' + nf(params.vRated, 0) + ' V');
        ratedBits.push('T_N=' + nf(params.tRated, 1) + ' N·m');
        ratedKey = "R₁=" + nf(params.r1, 2) + ' Ω · R₂\'=' + nf(params.r2, 2) + ' Ω · X_σ=' + nf(params.x, 2) + ' Ω';
      } else {
        ratedBits.push('S_N=' + nf(params.sKva, 1) + ' kVA');
        ratedBits.push('T_N=' + nf(params.tRated, 1) + ' N·m');
        ratedKey = 'Xₛ=' + nf(params.xs, 2) + ' p.u. · I_fN=' + nf(params.ifRated, 2) + ' A';
      }
      let ratedScore = 0;
      if (params.tRated !== undefined) ratedScore += 10;
      if (machineId === 'transformer' ? params.ratedKva !== undefined : params.vRated !== undefined) ratedScore += 6;
      if (machineId === 'transformer' ? params.ukX !== undefined : (params.Ra !== undefined || params.r1 !== undefined || params.xs !== undefined)) ratedScore += 8;
      ratedScore += defs.length ? Math.round(8 * mapped / defs.length) : 0;
      if (Number(params.tRated) > 0) ratedScore += 3;
      ratedScore = Math.min(35, ratedScore);
      const ratedTone = ratedScore >= 30 ? 'good' : ratedScore >= 22 ? 'warn' : 'bad';

      let safetyScore = 30;
      const safetyNotes = [];
      if (machineId === 'dc') {
        if (Number(inputs.fieldCurrent) < 0.35) {
          safetyScore -= 12;
          safetyNotes.push('弱磁升速：n≈U/(CₑΦ)，Φ→0 会导致飞车');
        }
        if (report.testMode === 'locked' && Number(inputs.armatureVoltage) > 0.5 * Number(params.vRated || 220)) {
          safetyScore -= 6;
          safetyNotes.push('堵转电压偏高：Iₐ=(U−Eₐ)/Rₐ，直接起动电流冲击大');
        }
        if (Math.abs(Number(metrics.current)) > 150) {
          safetyScore -= 5;
          safetyNotes.push('电枢电流超过 150 A，注意绕组发热');
        }
      } else if (machineId === 'induction') {
        if (Number(inputs.load) > Number(params.tRated || 26.5) * 1.25) {
          safetyScore -= 8;
          safetyNotes.push('过载：T_L>T_N，转差率与定子电流上升');
        }
        if (report.testMode === 'locked' && Number(inputs.voltage) >= 0.95) {
          safetyScore -= 12;
          safetyNotes.push('全压堵转：s=1 时 I_st≈U/Z_k，易烧绕组');
        }
        if (Number(metrics.slip) > 25 && report.testMode !== 'locked') {
          safetyScore -= 5;
          safetyNotes.push('转差率过大：转子铜耗 sP_em 增加');
        }
      } else if (machineId === 'synchronous') {
        if (report.state && report.state.synced === false) {
          safetyScore -= 14;
          safetyNotes.push('失步：δ>90° 时电磁转矩下降，失去同步');
        }
        if (Number(inputs.fieldCurrent) < 0.45 * Number(params.ifRated || 1.2)) {
          safetyScore -= 8;
          safetyNotes.push('欠励：E₀ 降低，无功吸收增加');
        }
        const syncRatedSpeed = 60 * Number(params.f || 50) / Math.max(1, Number(params.polePairs || 1));
        if (Number(inputs.loadTorque) > Number(params.tRated || 9550 * 4 / syncRatedSpeed) * 1.25) {
          safetyScore -= 7;
          safetyNotes.push('过载：Pₑₘ=(3UE₀/Xₛ)sinδ，δ 接近 90°');
        }
      } else if (machineId === 'transformer') {
        if (report.testMode === 'short' && Number(inputs.shortVoltage) > 0.5) {
          safetyScore -= 12;
          safetyNotes.push('短路试验电压过高：I_k≈U_k/Z_k，绕组迅速过热');
        }
        if (Number(inputs.load) > 105) {
          safetyScore -= 7;
          safetyNotes.push('过负载：β>1，铜耗 β²P_k 快速增长');
        }
        if (Number(inputs.primaryVoltage) > 10.4) {
          safetyScore -= 4;
          safetyNotes.push('一次电压高于额定，铁耗与励磁电流上升');
        }
      }
      safetyScore = Math.max(8, Math.min(30, safetyScore));
      if (!safetyNotes.length) safetyNotes.push('当前工况在额定范围内；继续观察温升、电流与功率因数余量。');
      const safetyTone = safetyScore >= 26 ? 'good' : safetyScore >= 18 ? 'warn' : 'bad';

      const dataAudit = this.auditRecords(report);
      const items = [
        {
          title: '额定参数与部件匹配度',
          score: ratedScore,
          max: 35,
          tone: ratedTone,
          value: ratedBits.join(' · '),
          text: ratedKey + '；' + mapped + '/' + Math.max(1, defs.length) + ' 个参数已关联 3D 部件。'
        },
        {
          title: '工况安全性诊断',
          score: safetyScore,
          max: 30,
          tone: safetyTone,
          value: safetyNotes.length === 1 && safetyScore >= 26 ? '额定范围' : safetyNotes.length + ' 项提示',
          text: safetyNotes.join('；') + '。'
        },
        {
          title: '实验数据核验',
          score: dataAudit.score,
          max: 35,
          tone: dataAudit.tone,
          value: dataAudit.value,
          text: dataAudit.text
        }
      ];
      const total = Math.max(0, Math.min(100, ratedScore + safetyScore + dataAudit.score));
      const grade = total >= 90 ? '优秀' : total >= 80 ? '良好' : total >= 70 ? '合格' : '待改进';
      return { total, grade, items };
    }

    buildAuditHtml(report) {
      const audit = this.auditData(report);
      if (!audit || !audit.items.length) return '';
      const tone = audit.total >= 90 ? 'good' : audit.total >= 75 ? 'warn' : 'bad';
      return '<div class="report-audit is-' + tone + '">' +
        '<div class="report-audit-head"><div><b>实验自查与批阅辅助单</b><span>EXPERIMENT SELF-CHECK / TEACHING AUDIT</span></div>' +
        '<div class="report-audit-score"><b>' + audit.total + '</b><span>/ 100 · ' + esc(audit.grade) + '</span></div></div>' +
        '<div class="report-audit-grid">' + audit.items.map((item, index) => (
          '<div class="report-audit-item is-' + item.tone + '"><span>0' + (index + 1) + ' · ' + esc(item.title) + '</span>' +
          '<b>' + item.score + ' / ' + item.max + '</b><p>' + esc(item.text) + '</p><em>' + esc(item.value) + '</em></div>'
        )).join('') + '</div>' +
        '<p class="report-audit-note">自动核对依据：当前额定参数、运行工况与已记录实验数据；仅用于教学自查，不作为实验台实测评分。</p>' +
        '</div>';
    }

    reportHtml(report, chartData) {
      const table = (title, sub, items, unit) => '<section class="rp-section"><div class="rp-head"><h2>' + esc(title) + '</h2><span>' + esc(sub) + '</span></div><table>' + items.map((item) => '<tr><th>' + esc(item.label) + (item.en ? '<small>' + esc(item.en) + '</small>' : '') + '</th><td>' + esc(item.value) + (unit && item.unit ? ' ' + esc(item.unit) : '') + '</td></tr>').join('') + '</table></section>';
      const recordTable = report.records.length ? (
        '<section class="rp-section"><div class="rp-head"><h2>实验记录</h2><span>' + esc(report.experimentTitle) + '</span></div><table><thead><tr>' +
        report.recordColumns.map((column) => '<th>' + esc(column.label) + '</th>').join('') +
        '</tr></thead><tbody>' + report.records.map((record) => '<tr>' + report.recordColumns.map((column) => '<td>' + esc(record[column.key]) + '</td>').join('') + '</tr>').join('') + '</tbody></table></section>'
      ) : '';
      return '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>MotorLab 教学仿真报告 · ' + esc(report.machine.title) + '</title><style>' +
        'body{margin:0;padding:28px;background:#f4f7f9;color:#18313c;font:14px/1.65 "Microsoft YaHei",sans-serif}main{max-width:900px;margin:auto;background:#fff;padding:32px 36px;border:1px solid #cddde3;border-radius:8px}h1{margin:0 0 4px;font-size:24px;color:#0f4d5b}.sub{color:#6f8792;font-size:12px}.warn{margin:18px 0;padding:10px 12px;border-left:3px solid #d86c2c;background:#fff5ed;color:#7d4828;font-size:12px}.rp-section{margin:22px 0;break-inside:avoid}.rp-head{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid #d7e4e8;padding-bottom:6px;margin-bottom:8px}.rp-head h2{font-size:15px;margin:0;color:#0f4d5b}.rp-head span{font:10px monospace;color:#89a0a9}table{width:100%;border-collapse:collapse;font-size:12px}th,td{text-align:left;padding:5px 7px;border-bottom:1px solid #e5eef1;vertical-align:top}th{font-weight:500;color:#3b5965;width:42%}th small{display:block;font:9px monospace;color:#9aafb7;font-weight:400}td{font-family:"Cascadia Mono",Consolas,monospace}thead th{background:#eef6f7;font-family:inherit}.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.kpi{padding:8px 9px;background:#f2f8f9;border:1px solid #dcebed;border-radius:4px}.kpi span{display:block;font-size:10px;color:#6f8792}.kpi b{display:block;font:14px "Cascadia Mono",monospace;color:#173b47;margin-top:2px}.chart{margin:18px 0;padding:10px;border:1px solid #385461;background:#0b1c27;border-radius:5px;-webkit-print-color-adjust:exact;print-color-adjust:exact}.chart img{width:100%;display:block}.report-audit{margin:18px 0;padding:12px 14px;border:1px solid #cfe3dd;border-radius:6px;background:#f4faf8}.report-audit-head{display:flex;justify-content:space-between;align-items:baseline;gap:10px;border-bottom:1px solid #d7e4e8;padding-bottom:7px}.report-audit-head b{color:#0f4d5b;font-size:14px}.report-audit-head span{display:block;font:9px monospace;color:#89a0a9}.report-audit-score b{font:22px "Cascadia Mono",monospace;color:#1d6b52}.report-audit-score span{display:inline;font-size:10px;color:#6f8792}.report-audit-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin-top:9px}.report-audit-item{padding:8px 10px;border:1px solid #e0ebee;border-radius:4px;background:#fff}.report-audit-item>span{display:block;color:#6f8792;font-size:10px}.report-audit-item>b{display:block;margin:2px 0;font:14px "Cascadia Mono",monospace;color:#173b47}.report-audit-item p{margin:0;font-size:11px;line-height:1.5;color:#3b5965}.report-audit-item em{display:block;margin-top:4px;font-style:normal;font:10px "Cascadia Mono",monospace;color:#0f4d5b}.report-audit-item.is-warn{border-color:#f0d6ae;background:#fffaf1}.report-audit-item.is-bad{border-color:#f0c3cc;background:#fff6f7}.report-audit-note{margin:9px 0 0;font-size:10px;color:#8da3ac}.conclusion{white-space:pre-wrap;min-height:42px;padding:10px;background:#f7fafb;border:1px solid #e0ebee;border-radius:4px;font-size:13px}.foot{margin-top:24px;padding-top:10px;border-top:1px solid #e0ebee;font-size:10px;color:#8da3ac}@media print{@page{size:A4;margin:13mm}body{padding:0;background:#fff}main{border:0;border-radius:0;padding:0;max-width:none}h1{font-size:20px}.rp-section{break-inside:avoid}.chart{break-inside:avoid} }</style></head><body><main>' +
        '<h1>' + esc(report.machine.title) + ' · 教学仿真报告</h1><div class="sub">' + esc(report.machine.en || '') + ' · ' + esc(report.date) + '</div>' +
        '<div class="warn"><b>教学仿真，不是实验报告实测数据。</b> 参数为教学样机/估算值，结果用于理解趋势和参数影响。</div>' +
        this.buildAuditHtml(report) +
        table('电机参数', 'DESIGN PARAMETERS', report.params, true) +
        table('当前运行工况', 'OPERATING POINT', report.inputs, true) +
        '<section class="rp-section"><div class="rp-head"><h2>实时指标</h2><span>LIVE METRICS</span></div><div class="kpis">' + report.metrics.map((metric) => '<div class="kpi"><span>' + esc(metric.label) + '</span><b>' + esc(metric.value) + ' ' + esc(metric.unit || '') + '</b></div>').join('') + '</div><p class="sub">' + report.data.map((item) => esc(item.label) + '：' + esc(item.value)).join(' · ') + '</p></section>' +
        (chartData ? '<div class="chart"><img src="' + chartData + '" alt="仿真曲线"></div>' : '') +
        recordTable +
        '<section class="rp-section"><div class="rp-head"><h2>结论</h2><span>CONCLUSION</span></div><div class="conclusion">' + esc(report.conclusion || '（未填写）') + '</div></section>' +
        '<div class="foot">MotorLab · 教学仿真报告 · 不是实验台实测报告 · ' + esc(report.date) + '</div>' +
        '</main></body></html>';
    }

    currentReportHtml() {
      const report = this.reportData();
      if (!report) return '';
      const machine = this.workbench.machine;
      const chartId = this.reportChartId[machine.id] || (machine.charts && machine.charts[0] && machine.charts[0].id);
      if (chartId === 'exp-process') this.drawExpProcessChart(this.dom.reportChart, report);
      else if (chartId) this.workbench.drawChartTo(this.dom.reportChart, chartId);
      let chartData = '';
      try { chartData = this.dom.reportChart ? this.dom.reportChart.toDataURL('image/png') : ''; } catch (error) { chartData = ''; }
      return this.reportHtml(report, chartData);
    }

    exportHtml() {
      const html = this.currentReportHtml();
      if (!html) return;
      const machine = this.workbench.machine;
      downloadBlob('MotorLab-教学报告-' + machine.id + '-' + Date.now() + '.html', html, 'text/html;charset=utf-8');
      if (ML.showToast) ML.showToast('报告 HTML 已导出，可直接打印为 PDF', 2200);
    }

    printReport() {
      const html = this.currentReportHtml();
      if (!html) return;
      const win = window.open('', '_blank');
      if (!win) {
        if (ML.showToast) ML.showToast('浏览器拦截了打印窗口，请允许弹窗后重试', 2600);
        return;
      }
      win.document.open();
      win.document.write(html);
      win.document.close();
      win.focus();
      setTimeout(() => win.print(), 500);
    }

    exportCsv() {
      const report = this.reportData();
      if (!report) return;
      const rows = [
        ['MotorLab 教学仿真报告'],
        ['机型', report.machine.title, '时间', report.date],
        ['说明', '教学仿真，不是实验台实测数据'],
        [],
        ['电机参数', '值', '单位'],
        ...report.params.map((item) => [item.label, item.value, item.unit || '']),
        [],
        ['运行工况', '值', '单位'],
        ...report.inputs.map((item) => [item.label, item.value, item.unit || '']),
        [],
        ['实时指标', '值', '单位'],
        ...report.metrics.map((item) => [item.label, item.value, item.unit || '']),
        [],
        ['数据', '值'],
        ...report.data.map((item) => [item.label, item.value]),
        [],
        ['结论', report.conclusion || '']
      ];
      if (report.records.length) {
        rows.push([], ['实验记录'], report.recordColumns.map((column) => column.label));
        report.records.forEach((record) => rows.push(report.recordColumns.map((column) => record[column.key])));
      }
      const csv = '\uFEFF' + rows.map((row) => row.map((cell) => '"' + String(cell === undefined ? '' : cell).replace(/"/g, '""') + '"').join(',')).join('\r\n');
      downloadBlob('MotorLab-教学报告-' + report.machine.id + '-' + Date.now() + '.csv', csv, 'text/csv;charset=utf-8');
      if (ML.showToast) ML.showToast('报告 CSV 已导出', 1800);
    }
  }

  ML.DesignReport = {
    init(workbench, lab) {
      if (!workbench || ML.designReport) return ML.designReport;
      ML.designReport = new DesignReport(workbench, lab);
      return ML.designReport;
    }
  };
})(window.MotorLab);
