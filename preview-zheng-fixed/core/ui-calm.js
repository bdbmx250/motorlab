/* 界面原型：模式开关（?mode=teach / ?mode=contest，默认竞赛版）+ 控件收纳（抽屉）。
 * 只加 class 和一条侧边按钮栏，不删除、不改写任何原有控件；点「完整界面」即恢复原布局。 */
(function (ML) {
  const params = new URLSearchParams(location.search);
  const MODE = params.get('mode') === 'teach' ? 'teach' : 'contest';
  const CALM_KEY = 'motorlab.ui.calm.v1';
  const body = document.body;
  body.classList.add('mode-' + MODE);

  let calm = true;
  try { calm = localStorage.getItem(CALM_KEY) !== '0'; } catch (e) {}

  const DRAWERS = ['structure', 'console', 'field'];
  let open = 'none';

  const rail = document.createElement('nav');
  rail.className = 'calm-rail';
  rail.id = 'calmRail';
  rail.setAttribute('aria-label', '功能抽屉');
  rail.innerHTML = [
    ['structure', '结构', '结构与部件'],
    ['console', '参数', '运行参数、曲线、公式链、设计与报告'],
    ['field', '磁场工具', '2D 磁场面板、分相/合成、显示频率、颜色图例'],
    ['knowledge', '讲解', '原理讲解（K）'],
    ['lab', '实验', '实验任务'],
    ['guide', '向导', '重新播放分步向导'],
    ['full', '完整界面', '展开全部控件（原布局）']
  ].map(([id, label, title]) => `<button type="button" data-calm="${id}" title="${title}"><span>${label}</span></button>`).join('');

  function wb() { return window.__MOTORLAB__ && window.__MOTORLAB__.workbench; }

  function refit() {
    const w = wb();
    if (!w) return;
    setTimeout(() => {
      if (w.placeFieldPanel) w.placeFieldPanel();
      placeSoloFieldPanel();
      if (w.resizeChart) w.resizeChart();
    }, 280);
  }

  // 简洁界面下只开「磁场工具」时，2D 面板贴在左侧按钮栏右边、磁场工具栏上方，不再借结构面板的位置
  function placeSoloFieldPanel() {
    if (!(calm && open === 'field')) return;
    const fp = document.querySelector('.field-panel');
    if (!fp || fp.hidden) return;
    const host = fp.offsetParent || fp.parentElement;
    if (!host) return;
    const hr = host.getBoundingClientRect();
    const rr = rail.getBoundingClientRect();
    const bar = document.getElementById('mmfFieldBar');
    const h = fp.classList.contains('is-tall') ? 318 : 226;
    let bottom = window.innerHeight - 96;
    if (bar && !bar.hidden) { const br = bar.getBoundingClientRect(); if (br.height) bottom = br.top - 10; }
    const top = Math.max(70, bottom - h);
    body.style.setProperty('--mlg-fp-left', Math.round(rr.right + 12 - hr.left) + 'px');
    body.style.setProperty('--mlg-fp-top', Math.round(top - hr.top) + 'px');
    body.style.setProperty('--mlg-fp-h', Math.round(Math.min(h, bottom - top)) + 'px');
  }
  window.addEventListener('resize', () => { if (open === 'field') placeSoloFieldPanel(); });

  function setDrawer(which) {
    open = DRAWERS.includes(which) ? which : 'none';
    DRAWERS.forEach((d) => body.classList.toggle('drawer-' + d, open === d));
    rail.querySelectorAll('[data-calm]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.calm === open || (b.dataset.calm === 'full' && !calm));
    });
    if (open === 'field') {
      const w = wb();
      if (w && !w.fieldVisible && w.toggleField) w.toggleField();
    }
    refit();
  }

  function setCalm(on) {
    calm = !!on;
    body.classList.toggle('ui-calm', calm);
    try { localStorage.setItem(CALM_KEY, calm ? '1' : '0'); } catch (e) {}
    setDrawer(calm ? 'none' : open);
    const full = rail.querySelector('[data-calm="full"] span');
    if (full) full.textContent = calm ? '完整界面' : '简洁界面';
  }

  rail.addEventListener('click', (event) => {
    const b = event.target.closest('[data-calm]');
    if (!b) return;
    const id = b.dataset.calm;
    if (id === 'full') return setCalm(!calm);
    if (id === 'knowledge') { const k = document.getElementById('knowledgeTop'); if (k) k.click(); return; }
    if (id === 'lab') { const l = document.getElementById('labBtn'); if (l) l.click(); return; }
    if (id === 'guide') { if (ML.Guide) ML.Guide.start({ force: true }); return; }
    if (!calm) setCalm(true);
    setDrawer(open === id ? 'none' : id);
  });

  const host = document.getElementById('workbenchView');
  if (host) host.appendChild(rail);

  /* Esc 按层级退：向导 → 弹层（讲解/实验/信息/性能面板，各自原有逻辑处理）→ 抽屉 → 选中的零件 → 回首页。
   * 用 window 捕获阶段先拿到「按下前」的状态，避免弹层先自己关掉后又被当成「什么都没开」。 */
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !body.classList.contains('machine-open')) return;
    if (event.target && /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) return;
    if (ML.Guide && ML.Guide.isActive()) return; // driver.js 在 keyup 时关向导
    if (document.querySelector('.knowledge-overlay.is-open, .lab-panel.is-open, .info-sheet.is-open, .perf-panel.is-open')) return;
    const w = wb();
    if (w && w.knowledgeOpen) return;
    if (open !== 'none') { event.stopImmediatePropagation(); setDrawer('none'); return; }
    if (w && w.selectedId) return; // 交给原有逻辑：取消选中零件
    event.stopImmediatePropagation();
    const home = document.getElementById('backHome');
    if (home) home.click();
  }, true);

  setCalm(calm);

  ML.UICalm = {
    mode: MODE,
    isCalm: () => calm,
    setCalm,
    setDrawer,
    drawer: () => open
  };
})(window.MotorLab);
