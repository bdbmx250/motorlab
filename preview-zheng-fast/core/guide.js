/* 分步向导引擎：基于 driver.js 1.11.0（MIT，本地 vendor/driver/），高亮、上一步/下一步/跳过由 driver.js 提供；
 * 「看过没有」自己用 localStorage 记，教学版和竞赛版分开存：motorlab.guide.seen.v1.contest / .teach。
 * 步骤：ML.GuideSteps.machines[机型]（core/guide-steps.js）。
 * 引导角色（可选）：window.GuidePet（core/guide-pet.js），compact 模式：只指向目标，文案由 driver 气泡显示，不再 say。 */
(function (ML) {
  const mode = (ML.UICalm && ML.UICalm.mode) || 'contest';
  const SEEN_KEY = 'motorlab.guide.seen.v1.' + mode;

  function wb() { return window.__MOTORLAB__ && window.__MOTORLAB__.workbench; }
  function readSeen() { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function markSeen(id) {
    const seen = readSeen();
    seen[id] = Date.now();
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch (e) {}
  }
  function hasSeen(id) { return !!readSeen()[id]; }
  function pet() { return window.GuidePet || ML.GuidePet || null; }
  function petCall(name, arg) { const p = pet(); if (p && typeof p[name] === 'function') { try { p[name](arg); } catch (e) {} } }
  function escapeHtml(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  function stepsFor(id) {
    const src = ML.GuideSteps || {};
    const list = (src.machines && src.machines[id]) || [];
    const common = (src.machines && src.machines['*']) || [];
    return list.concat(common);
  }

  function runAction(action) {
    if (!action) return;
    const w = wb();
    const parts = String(action).split(':');
    const kind = parts[0];
    const arg = parts[1];
    if (kind === 'drawer' && ML.UICalm && ML.UICalm.isCalm()) ML.UICalm.setDrawer(arg);
    if (kind === 'field' && w) {
      const want = arg === 'on';
      if (!!w.fieldVisible !== want && w.toggleField) w.toggleField();
    }
    if (kind === 'console' && w && w.setConsoleTab) w.setConsoleTab(arg || 'run');
  }

  function findTarget(sel) {
    if (!sel) return null;
    let nodes = [];
    try { nodes = Array.from(document.querySelectorAll(sel)); } catch (e) { return null; }
    const sized = nodes.filter((n) => { const r = n.getBoundingClientRect(); return r.width >= 2 && r.height >= 2; });
    // 优先取已在视口里的；都不在（抽屉还在滑入）就先返回第一个，等 transitionend 再对齐
    return sized.find(inViewport) || sized[0] || null;
  }

  function inViewport(n) {
    const r = n.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    return r.right > 0 && r.bottom > 0 && r.left < vw && r.top < vh;
  }

  // 抽屉滑入结束、以及目标仍在屏外时，反复对齐高亮框和猫
  let settleTimer = 0;
  function settle(tries) {
    if (tries == null) tries = 8;
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      if (!drv || !drv.isActive()) return;
      drv.refresh();
      const el = drv.getActiveElement && drv.getActiveElement();
      if (el && el.id !== 'driver-dummy-element') {
        petCall('pointTo', el);
        if (!inViewport(el) && tries > 0) settle(tries - 1);
      }
    }, 30);
  }
  document.addEventListener('transitionend', (e) => {
    if (!drv || !drv.isActive()) return;
    const p = e.propertyName;
    if (p === 'transform' || p === 'left' || p === 'right' || p === 'top' || p === 'bottom' || p === 'opacity') settle();
  }, true);

  let drv = null;
  let machineId = '';
  let refreshTimer = 0;

  function textOf(step) { return mode === 'teach' ? (step.teachText || step.text || '') : (step.text || ''); }

  function start(opts) {
    const w = wb();
    const factory = window.driver && window.driver.js && window.driver.js.driver;
    if (!w || !w.machine || !factory) return false;
    const force = opts && opts.force;
    machineId = w.machine.id;
    if (!force && hasSeen(machineId)) return false;
    const raw = stepsFor(machineId);
    if (!raw.length) {
      if (force && ML.showToast) ML.showToast('这台电机的向导步骤还在编写中', 1600);
      return false;
    }
    stop();
    petCall('mount', { mode, compact: true });
    const steps = raw.map((step) => ({
      element: step.target ? () => { runAction(step.action); return findTarget(step.target) || undefined; } : undefined,
      popover: {
        title: escapeHtml(step.title || '向导'),
        description: escapeHtml(textOf(step)),
        onPopoverRender: () => { if (!step.target) runAction(step.action); }
      },
      _ml: step
    }));
    drv = factory({
      steps,
      animate: true,
      smoothScroll: false,
      allowClose: true,
      allowKeyboardControl: true,
      overlayOpacity: 0.38,
      stagePadding: 6,
      stageRadius: 10,
      popoverClass: 'mlg mlg-' + mode,
      showProgress: true,
      progressText: '{{current}} / {{total}}',
      showButtons: ['next', 'previous', 'close'],
      nextBtnText: '下一步',
      prevBtnText: '上一步',
      doneBtnText: '完成',
      onHighlighted: (element, step) => {
        if (element) petCall('pointTo', element);
        clearTimeout(refreshTimer);
        // 抽屉 0.28s 过渡；目标若还在屏外则继续对齐，直到进来或超时
        refreshTimer = setTimeout(() => settle(10), 340);
      },
      onDestroyed: () => {
        if (machineId) markSeen(machineId);
        petCall('hide');
        if (ML.UICalm && ML.UICalm.isCalm()) ML.UICalm.setDrawer('none');
        drv = null;
      }
    });
    drv.drive();
    return true;
  }

  function stop() {
    clearTimeout(refreshTimer);
    clearTimeout(settleTimer);
    if (drv && drv.isActive()) drv.destroy();
    drv = null;
  }

  function autoStart() {
    const w = wb();
    if (!w || !w.machine) return;
    if (drv && machineId !== w.machine.id) stop();
    setTimeout(() => { if (!drv) start(); }, 700);
  }

  function hook() {
    const w = wb();
    if (!w) return setTimeout(hook, 200);
    if (w.onMachineLoadAdd) w.onMachineLoadAdd(autoStart);
    autoStart();
  }
  hook();

  window.addEventListener('hashchange', () => { if (!/#\/machine\//.test(location.hash)) stop(); });

  ML.Guide = {
    start,
    stop,
    isActive: () => !!(drv && drv.isActive()),
    current: () => {
      if (!drv || !drv.isActive()) return null;
      const s = drv.getActiveStep();
      return s && s._ml ? s._ml : null;
    },
    next: () => drv && drv.moveNext(),
    prev: () => drv && drv.movePrevious(),
    resetSeen: () => { try { localStorage.removeItem(SEEN_KEY); } catch (e) {} },
    mode
  };
})(window.MotorLab);
