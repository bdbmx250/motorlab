/* MotorLab 交互式电机展厅首页 + 按需注入实验台引擎。
   首页零 Three.js 开销；支持 4 机型焦点舞台丝滑切换、鼠标视差透视、键盘方向键漫游、实验矩阵多维筛选。
   路由：#/machine/<机型> 或 #/machine/<机型>/exp/<实验 id>。 */
(function (global) {
  var ROUTE = /^#\/machine\/([a-z0-9-]+)(?:\/exp\/([a-zA-Z0-9-]+))?$/;
  var engine = { loading: false, loaded: false };

  var SHOWCASE_ORDER = ['transformer', 'dc', 'induction', 'synchronous'];
  var SHOWCASE = {
    transformer: {
      index: '01 / 04',
      category: '磁路耦合 · 电压变换',
      title: '三相变压器',
      en: 'THREE-PHASE CORE-TYPE TRANSFORMER · DYN11',
      desc: '三相三柱硅钢芯式磁路，直观呈现 Φa + Φb + Φc = 0 主磁通脉振、高低压绕组电磁感应与带载漏阻抗压降。',
      formulaLabel: 'EMF & RATIO',
      formula: 'E = 4.44 f N Φₘ  ·  K = U₁ / U₂ ≈ 25',
      specs: ['三相三柱芯式剖解', '主磁通 + 漏磁动态', '空载 / 短路课程实验'],
      exps: [
        { label: '变比与空载测量', href: '#/machine/transformer/exp/ratio' },
        { label: '负载特性与电压调整', href: '#/machine/transformer/exp/load' },
        { label: '2A 空载试验', href: '#/machine/transformer/exp/course-tr-noload' },
        { label: '2B 短路试验', href: '#/machine/transformer/exp/course-tr-short' }
      ]
    },
    dc: {
      index: '02 / 04',
      category: '他励磁场 · 机械换向',
      title: '直流电机',
      en: 'SEPARATELY EXCITED DC MOTOR · 2D FVM FIELD',
      desc: '内嵌极坐标有限体积静磁场求解器，真实呈现主极磁场、电枢反应物理中性线偏移、换向器结构与弱磁升速边界。',
      formulaLabel: 'SPEED & TORQUE',
      formula: 'n = (U − IₐRₐ) / (CₑΦ)  ·  T = CₜΦIₐ',
      specs: ['2D 极坐标 FVM 磁场', '换向器与电刷剖解', '电枢反应实时偏移'],
      exps: [
        { label: '空载励磁特性', href: '#/machine/dc/exp/noLoad' },
        { label: '机械特性', href: '#/machine/dc/exp/mech' },
        { label: '1A 电枢冷态电阻', href: '#/machine/dc/exp/course-dc-cold' },
        { label: '1B 启动与调速', href: '#/machine/dc/exp/course-dc-start' }
      ]
    },
    induction: {
      index: '03 / 04',
      category: '旋转磁场 · 交流感应',
      title: '三相异步电机',
      en: 'THREE-PHASE SQUIRREL-CAGE INDUCTION MOTOR',
      desc: '三相对称绕组建立匀速旋转磁场，切割鼠笼导条感应转子电流；实时观察气隙行波合成、转差率与 V/f 变频调速响应。',
      formulaLabel: 'SYNC SPEED & SLIP',
      formula: 'nₛ = 60f / p  ·  s = (nₛ − n) / nₛ',
      specs: ['10 部件三维剖解', '2D 气隙行波示波', 'Kloss 特性曲线'],
      exps: [
        { label: '转差率与负载', href: '#/machine/induction/exp/slip' },
        { label: 'V/f 变频调速', href: '#/machine/induction/exp/vf' },
        { label: '堵转试验', href: '#/machine/induction/exp/locked' },
        { label: '3C 直接起动 / Y-Δ', href: '#/machine/induction/exp/course-ind-start' }
      ]
    },
    synchronous: {
      index: '04 / 04',
      category: '同步锁定 · 无功调节',
      title: '三相同步电机',
      en: 'THREE-PHASE SALIENT-POLE SYNCHRONOUS MACHINE',
      desc: '凸极转子直流励磁与定子旋转磁场严格同步运行；一键切换电动与发电工况，直观演绎功角 δ 极限与 V 形曲线。',
      formulaLabel: 'POWER ANGLE',
      formula: 'P = (3 V E₀ / Xₛ) sin δ  ·  n = 60f / p',
      specs: ['电动 / 发电双工况', '功角 δ 失步极限', '欠励 / 过励 V 形曲线'],
      exps: [
        { label: '功角特性', href: '#/machine/synchronous/exp/pdelta' },
        { label: 'V 形曲线', href: '#/machine/synchronous/exp/vcurve' },
        { label: '4A 发电机空载', href: '#/machine/synchronous/exp/course-sync-noload' },
        { label: '4B 发电机短路', href: '#/machine/synchronous/exp/course-sync-short' }
      ]
    }
  };

  var activeMachine = 'induction';
  var activeKind = 'principle';
  var activeFilter = 'all';
  var switchTimer = 0;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function parseRoute(hash) {
    var m = String(hash || '').match(ROUTE);
    return m ? { machine: m[1], exp: m[2] || null } : null;
  }

  function showBoot() {
    var boot = $('#bootScreen');
    if (boot) boot.classList.remove('is-hidden');
  }

  function loadEngine() {
    if (engine.loaded || engine.loading) return;
    engine.loading = true;
    showBoot();
    var tpl = document.getElementById('engineScripts');
    var nodes = tpl ? $all('script', tpl.content) : [];
    var i = 0;
    function next() {
      if (i >= nodes.length) {
        engine.loading = false;
        engine.loaded = true;
        return;
      }
      var node = nodes[i++];
      var el = document.createElement('script');
      var src = node.getAttribute('src');
      if (src) {
        el.src = src;
        el.async = false;
        el.onload = next;
        el.onerror = function () {
          engine.loading = false;
          var msg = $('#errorMessage');
          if (msg) msg.textContent = '实验台脚本加载失败：' + src;
          var err = $('#errorScreen');
          if (err) { err.classList.add('is-visible'); err.setAttribute('aria-hidden', 'false'); }
          var boot = $('#bootScreen');
          if (boot) boot.classList.add('is-hidden');
        };
        document.body.appendChild(el);
      } else {
        el.text = node.textContent;
        document.body.appendChild(el);
        next();
      }
    }
    next();
  }

  function onRoute() {
    if (engine.loaded) return;
    if (parseRoute(location.hash)) loadEngine();
  }

  /* ---------------- Interactive Showcase ---------------- */

  function moveSelectorPill(instant) {
    var pill = $('#mhSelectorPill');
    var track = $('#mhSelectorTrack');
    var btn = $('[data-showcase-pick="' + activeMachine + '"]');
    if (!pill || !track || !btn) return;
    var tr = track.getBoundingClientRect();
    var br = btn.getBoundingClientRect();
    if (!br.width) return;
    if (instant) pill.style.transition = 'none';
    pill.style.width = br.width + 'px';
    pill.style.transform = 'translateX(' + (br.left - tr.left) + 'px)';
    if (instant) {
      pill.offsetWidth;
      pill.style.transition = '';
    }
  }

  function renderShowcaseContent(id) {
    var data = SHOWCASE[id];
    if (!data) return;
    var el;
    if ((el = $('#mhIndex'))) el.textContent = data.index;
    if ((el = $('#mhCategory'))) el.textContent = data.category;
    if ((el = $('#mhTitle'))) el.textContent = data.title;
    if ((el = $('#mhEn'))) el.textContent = data.en;
    if ((el = $('#mhDesc'))) el.textContent = data.desc;
    if ((el = $('#mhFormulaLabel'))) el.textContent = data.formulaLabel;
    if ((el = $('#mhFormulaEq'))) el.textContent = data.formula;
    if ((el = $('#mhEnterBtn'))) el.setAttribute('href', '#/machine/' + id);
    if ((el = $('#mhSpecChips'))) {
      el.innerHTML = data.specs.map(function (s) {
        return '<span class="mh-spec-chip">' + s + '</span>';
      }).join('');
    }
    if ((el = $('#mhQuickExps'))) {
      el.innerHTML = data.exps.map(function (item) {
        return '<a href="' + item.href + '">' + item.label + '</a>';
      }).join('');
    }
  }

  function focusMachine(id, options) {
    if (!SHOWCASE[id]) return;
    var opts = options || {};
    var changed = activeMachine !== id;
    activeMachine = id;

    var home = $('#homeView');
    if (home) home.setAttribute('data-showcase', id);

    $all('[data-showcase-pick]').forEach(function (btn) {
      var on = btn.getAttribute('data-showcase-pick') === id;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-current', on ? 'true' : 'false');
    });

    $all('[data-stage-machine]').forEach(function (fig) {
      var on = fig.getAttribute('data-stage-machine') === id;
      fig.classList.toggle('is-active', on);
    });

    moveSelectorPill(!!opts.instant);

    if (!changed || opts.instant) {
      renderShowcaseContent(id);
      return;
    }

    var editorial = $('#mhEditorial');
    var chips = $('#mhSpecChips');
    clearTimeout(switchTimer);
    if (editorial) editorial.classList.add('is-morphing');
    if (chips) chips.classList.add('is-morphing');
    switchTimer = setTimeout(function () {
      renderShowcaseContent(id);
      requestAnimationFrame(function () {
        if (editorial) editorial.classList.remove('is-morphing');
        if (chips) chips.classList.remove('is-morphing');
      });
    }, 125);
  }

  function stepShowcase(delta) {
    var idx = SHOWCASE_ORDER.indexOf(activeMachine);
    if (idx < 0) idx = 0;
    var next = SHOWCASE_ORDER[(idx + delta + SHOWCASE_ORDER.length) % SHOWCASE_ORDER.length];
    focusMachine(next);
  }

  /* Subtle pointer-driven 3D studio parallax on the hero stage */
  function bindStageParallax() {
    var stage = $('#mhStage');
    var tilt = $('#mhStageTilt');
    if (!stage || !tilt) return;
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    var targetX = 0, targetY = 0, curX = 0, curY = 0, raf = 0;
    function tick() {
      curX += (targetX - curX) * 0.1;
      curY += (targetY - curY) * 0.1;
      tilt.style.transform = 'perspective(1100px) rotateY(' + (curX * 6.5).toFixed(2) + 'deg) rotateX(' + (-curY * 4.5).toFixed(2) + 'deg) translate3d(' + (curX * 8).toFixed(1) + 'px,' + (curY * 6).toFixed(1) + 'px,0)';
      if (Math.abs(targetX - curX) > 0.002 || Math.abs(targetY - curY) > 0.002) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = 0;
      }
    }
    stage.addEventListener('pointermove', function (e) {
      var r = stage.getBoundingClientRect();
      if (!r.width || !r.height) return;
      targetX = ((e.clientX - r.left) / r.width - 0.5) * 2;
      targetY = ((e.clientY - r.top) / r.height - 0.5) * 2;
      if (!raf) raf = requestAnimationFrame(tick);
    });
    stage.addEventListener('pointerleave', function () {
      targetX = 0; targetY = 0;
      if (!raf) raf = requestAnimationFrame(tick);
    });
  }

  /* ---------------- Catalog Tabs & Machine Filter ---------------- */

  function applyCatalogFilter() {
    $all('[data-kind-panel]').forEach(function (panel) {
      var isPanelActive = panel.getAttribute('data-kind-panel') === activeKind;
      panel.hidden = !isPanelActive;
      if (!isPanelActive) return;
      $all('li[data-exp-machine]', panel).forEach(function (item) {
        var match = activeFilter === 'all' || item.getAttribute('data-exp-machine') === activeFilter;
        item.hidden = !match;
      });
    });
  }

  function selectTab(kind) {
    activeKind = kind === 'course' ? 'course' : 'principle';
    $all('[data-kind-tab]').forEach(function (btn) {
      var on = btn.getAttribute('data-kind-tab') === activeKind;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    applyCatalogFilter();
  }

  function selectMachineFilter(machine) {
    activeFilter = machine || 'all';
    $all('[data-filter-machine]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-filter-machine') === activeFilter);
    });
    applyCatalogFilter();
  }

  function bindHome() {
    $all('[data-showcase-pick]').forEach(function (btn) {
      var id = btn.getAttribute('data-showcase-pick');
      btn.addEventListener('click', function () {
        focusMachine(id);
      });
      btn.addEventListener('dblclick', function () {
        location.hash = '#/machine/' + id;
      });
    });

    var prevBtn = $('#mhPrevBtn');
    var nextBtn = $('#mhNextBtn');
    if (prevBtn) prevBtn.addEventListener('click', function () { stepShowcase(-1); });
    if (nextBtn) nextBtn.addEventListener('click', function () { stepShowcase(1); });

    window.addEventListener('keydown', function (e) {
      var home = $('#homeView');
      if (!home || home.hidden) return;
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); stepShowcase(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); stepShowcase(-1); }
    });

    $all('[data-kind-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () { selectTab(btn.getAttribute('data-kind-tab')); });
    });

    $all('[data-filter-machine]').forEach(function (btn) {
      btn.addEventListener('click', function () { selectMachineFilter(btn.getAttribute('data-filter-machine')); });
    });

    $all('[data-scroll]').forEach(function (link) {
      link.addEventListener('click', function (event) {
        event.preventDefault();
        var tab = link.getAttribute('data-tab');
        if (tab) selectTab(tab);
        var target = document.getElementById(link.getAttribute('data-scroll'));
        var home = document.getElementById('homeView');
        if (home && home.hidden) return;
        $all('.mh-nav a').forEach(function (a) { a.classList.toggle('is-current', a === link); });
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    bindStageParallax();
    focusMachine(activeMachine, { instant: true });
    requestAnimationFrame(function () { moveSelectorPill(true); });
    window.addEventListener('resize', function () {
      var home = $('#homeView');
      if (home && !home.hidden) moveSelectorPill(true);
    });
  }

  function paintThemeButton() {
    var button = document.getElementById('themeToggle');
    if (!button) return;
    var light = document.documentElement.getAttribute('data-theme') !== 'dark';
    button.textContent = light ? '深色' : '浅色';
    button.title = light ? '切换到深色光学台主题' : '切换到浅色建筑展厅主题';
    button.setAttribute('aria-pressed', light ? 'false' : 'true');
  }

  function bindTheme() {
    var button = document.getElementById('themeToggle');
    if (!button) return;
    button.dataset.homeBound = '1';
    button.addEventListener('click', function () {
      var ML = global.MotorLab;
      if (ML && ML.Theme && ML.Theme.toggle) { ML.Theme.toggle(); return; }
      var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.add('theme-transitioning');
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('motorlab-theme', next); } catch (e) {}
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', next === 'light' ? '#f3f5f7' : '#0b1117');
      paintThemeButton();
      setTimeout(function () { document.documentElement.classList.remove('theme-transitioning'); }, 320);
    });
    paintThemeButton();
  }

  global.MotorLabHome = {
    parseRoute: parseRoute,
    isEngineLoaded: function () { return engine.loaded; },
    selectTab: selectTab,
    focusMachine: function (id) {
      focusMachine(id, { instant: true });
      requestAnimationFrame(function () { moveSelectorPill(true); });
    }
  };

  if (!global.__MOTORLAB_ZHENG_HOME__) bindHome();
  bindTheme();
  if (!global.desktop) document.body.classList.add('web-mode');
  window.addEventListener('hashchange', onRoute);
  onRoute();
})(window);
