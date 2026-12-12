/* Quiet UI shell: experiment bar, left focus navigation, status metadata. */
(function (ML) {
  class UIShell {
    constructor(workbench) {
      this.workbench = workbench;
      this.activeLeftView = 'structure';
      this.dom = {
        experimentName: document.getElementById('experimentName'),
        topRun: document.getElementById('topRun'),
        topReset: document.getElementById('topReset'),
        modeSwitch: document.getElementById('modeSwitch'),
        leftNav: document.getElementById('leftNav'),
        structurePanel: document.getElementById('structurePanel'),
        partsList: document.getElementById('partsList'),
        panelLead: document.querySelector('#structurePanel .panel-lead'),
        consolePanel: document.getElementById('consolePanel'),
        sliderStack: document.getElementById('sliderStack'),
        chartCard: document.getElementById('chartCard'),
        statusMeta: document.querySelector('.machine-status-meta')
      };
      this.bind();
      this.workbench.onMachineLoadAdd((machine) => this.onMachineLoad(machine));
      this.onMachineLoad(workbench.machine);
    }

    bind() {
      if (this.dom.topRun) {
        this.dom.topRun.addEventListener('click', () => {
          const run = document.getElementById('runBtn');
          if (run) run.click();
          this.syncRunLabel();
        });
      }
      if (this.dom.topReset) {
        this.dom.topReset.addEventListener('click', () => {
          this.workbench.resetSimulation();
          this.syncRunLabel();
          if (ML.showToast) ML.showToast('仿真已复位到初始工况', 1600);
        });
      }
      if (this.dom.modeSwitch) {
        this.dom.modeSwitch.addEventListener('click', (event) => {
          const button = event.target.closest('[data-run-mode]');
          if (!button) return;
          const mode = button.dataset.runMode === 'generator' ? 'generator' : 'normal';
          this.workbench.setMode(mode);
          this.syncModeSwitch();
        });
      }
      document.querySelectorAll('[data-collapse]').forEach((button) => {
        button.addEventListener('click', () => this.togglePanel(button.dataset.collapse));
      });
      if (this.dom.leftNav) {
        this.dom.leftNav.addEventListener('click', (event) => {
          const button = event.target.closest('[data-left-view]');
          if (button) this.activateLeftView(button.dataset.leftView);
        });
      }
    }

    togglePanel(which) {
      const panel = which === 'structure' ? this.dom.structurePanel : this.dom.consolePanel;
      if (!panel) return;
      const collapsed = !panel.classList.contains('is-collapsed');
      panel.classList.toggle('is-collapsed', collapsed);
      const button = document.querySelector('[data-collapse="' + which + '"]');
      if (button) {
        button.textContent = collapsed ? (which === 'structure' ? '›' : '‹') : (which === 'structure' ? '‹' : '›');
        button.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        button.title = collapsed ? '展开面板' : '折叠面板';
      }
      if (!collapsed && this.workbench.resizeChart) setTimeout(() => this.workbench.resizeChart(), 260);
    }

    onMachineLoad(machine) {
      if (!machine) return;
      if (this.dom.experimentName) this.dom.experimentName.textContent = machine.title + ' · 运行特性';
      const sync = machine.id === 'synchronous';
      if (this.dom.modeSwitch) this.dom.modeSwitch.hidden = !sync;
      this.activeLeftView = 'structure';
      this.syncRunLabel();
      this.syncModeSwitch();
      this.applyLeftView('structure');
      this.updateStatusMeta();
    }

    syncRunLabel() {
      if (!this.dom.topRun) return;
      this.dom.topRun.textContent = this.workbench.running ? '暂停' : '继续';
    }

    syncModeSwitch() {
      if (!this.dom.modeSwitch || this.dom.modeSwitch.hidden) return;
      const mode = this.workbench.testMode === 'generator' ? 'generator' : 'motor';
      this.dom.modeSwitch.querySelectorAll('[data-run-mode]').forEach((button) => {
        button.classList.toggle('is-active', button.dataset.runMode === mode);
      });
    }

    updateStatusMeta() {
      if (!this.dom.statusMeta) return;
      const rate = ML.Perf && ML.Perf.uiInterval ? Math.max(1, Math.round(1000 / ML.Perf.uiInterval)) : 4;
      this.dom.statusMeta.innerHTML = '<i></i>本地仿真<b>' + rate + ' Hz</b><em>无告警</em>';
    }

    activateLeftView(view) {
      if (!['structure', 'winding', 'field', 'load', 'wave'].includes(view)) return;
      this.activeLeftView = view;
      if (this.dom.leftNav) {
        this.dom.leftNav.querySelectorAll('[data-left-view]').forEach((button) => {
          button.classList.toggle('is-active', button.dataset.leftView === view);
        });
      }
      this.applyLeftView(view);
    }

    partKeywords(machine) {
      return machine && machine.id === 'transformer'
        ? ['绕组', '线圈', '铁心', '磁路']
        : ['绕组', '线圈', '磁极', '励磁', '定子', '转子', '换向'];
    }

    applyLeftView(view) {
      const machine = this.workbench.machine;
      if (!machine || !this.dom.partsList) return;
      const rows = [...this.dom.partsList.querySelectorAll('[data-part-id]')];
      rows.forEach((row) => { row.hidden = false; });
      if (view === 'winding' || view === 'field') {
        const words = this.partKeywords(machine);
        rows.forEach((row) => {
          const text = row.textContent || '';
          const keep = words.some((word) => text.includes(word));
          row.hidden = !keep;
        });
        if (this.dom.panelLead) this.dom.panelLead.textContent = view === 'winding'
          ? '显示绕组与线圈相关部件；点击查看它在能量转换中的角色。'
          : '显示磁路与励磁相关部件；可结合画布中的磁场层观察。';
        if (view === 'field') {
          if (!this.workbench.fieldVisible && this.workbench.toggleField) this.workbench.toggleField();
          const target = rows.find((row) => !row.hidden && /绕组|磁极|励磁|铁心/.test(row.textContent || ''));
          if (target) this.workbench.selectPart(target.dataset.partId);
        }
        if (view === 'winding') {
          const target = rows.find((row) => !row.hidden);
          if (target) this.workbench.selectPart(target.dataset.partId);
        }
      } else if (this.dom.panelLead) {
        this.dom.panelLead.textContent = '点击部件，观察它在能量转换中的角色。';
      }
      if (view === 'load') this.focusConsole(this.dom.sliderStack);
      if (view === 'wave') this.focusConsole(this.dom.chartCard);
    }

    focusConsole(target) {
      if (!target) return;
      /* 简洁模式下先拉开参数抽屉：否则「负载 / 波形」导航滚动时目标面板仍被收起。 */
      if (ML.UICalm && ML.UICalm.isCalm && ML.UICalm.isCalm()) {
        ML.UICalm.setDrawer('console');
      }
      this.workbench.setConsoleTab('run');
      const panel = this.dom.consolePanel;
      if (!panel) return;
      const top = Math.max(0, target.offsetTop - 54);
      panel.scrollTo({ top, behavior: 'smooth' });
      target.classList.remove('is-pulse');
      void target.offsetWidth;
      target.classList.add('is-pulse');
      setTimeout(() => target.classList.remove('is-pulse'), 900);
    }
  }

  ML.UIShell = {
    init(workbench) {
      if (!workbench || ML.uiShell) return ML.uiShell;
      ML.uiShell = new UIShell(workbench);
      return ML.uiShell;
    }
  };
})(window.MotorLab);
