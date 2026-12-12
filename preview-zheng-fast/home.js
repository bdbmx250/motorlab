/* MotorLab 竞赛版首页：纯 HTML 首页 + 按需注入实验台引擎。
   首页不加载 three.js；点机型或实验后，按顺序注入 <template id="engineScripts"> 里的经典脚本
   （开发目录里是 src 引用，单文件发布版里是内联代码，两种都兼容，file:// 也能打开）。
   路由：#/machine/<机型>  或  #/machine/<机型>/exp/<实验 id>，可直接作为分享链接。 */
(function (global) {
  var ROUTE = /^#\/machine\/([a-z0-9-]+)(?:\/exp\/([a-zA-Z0-9-]+))?$/;
  var engine = { loading: false, loaded: false };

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
    var pending = 0;
    var failed = false;
    function fail(src) {
      if (failed) return;
      failed = true;
      engine.loading = false;
      var msg = $('#errorMessage');
      if (msg) msg.textContent = '实验台脚本加载失败：' + src;
      var err = $('#errorScreen');
      if (err) { err.classList.add('is-visible'); err.setAttribute('aria-hidden', 'false'); }
      var boot = $('#bootScreen');
      if (boot) boot.classList.add('is-hidden');
    }
    function finish() {
      if (failed) return;
      if (--pending === 0) { engine.loading = false; engine.loaded = true; }
    }
    nodes.forEach(function (node) {
      var el = document.createElement('script');
      var src = node.getAttribute('src');
      if (src) {
        pending += 1;
        el.src = src;
        el.async = false;
        el.onload = finish;
        el.onerror = function () { fail(src); };
      } else {
        el.text = node.textContent;
      }
      document.body.appendChild(el);
    });
    if (pending === 0) { engine.loading = false; engine.loaded = true; }
  }

  /* 引擎加载前由这里处理路由；引擎加载后 app.js 接管 hashchange。 */
  function onRoute() {
    if (engine.loaded) return;
    if (parseRoute(location.hash)) loadEngine();
  }

  function selectTab(kind) {
    $all('[data-kind-tab]').forEach(function (btn) {
      var on = btn.getAttribute('data-kind-tab') === kind;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $all('[data-kind-panel]').forEach(function (panel) {
      panel.hidden = panel.getAttribute('data-kind-panel') !== kind;
    });
  }

  function bindHome() {
    $all('[data-kind-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () { selectTab(btn.getAttribute('data-kind-tab')); });
    });
    $all('[data-scroll]').forEach(function (link) {
      link.addEventListener('click', function (event) {
        event.preventDefault();
        var tab = link.getAttribute('data-tab');
        if (tab) selectTab(tab);
        var target = document.getElementById(link.getAttribute('data-scroll'));
        var home = document.getElementById('homeView');
        if (home && home.hidden) return;
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }

  function paintThemeButton() {
    var button = document.getElementById('themeToggle');
    if (!button) return;
    var light = document.documentElement.getAttribute('data-theme') !== 'dark';
    button.textContent = light ? '深色' : '浅色';
    button.title = light ? '切换到深色' : '切换到浅色';
    button.setAttribute('aria-pressed', light ? 'false' : 'true');
  }

  /* 主题按钮只绑这一处：引擎加载后交给 MotorLab.Theme，避免两套绑定互相抵消。 */
  function bindTheme() {
    var button = document.getElementById('themeToggle');
    if (!button) return;
    button.dataset.homeBound = '1';
    button.addEventListener('click', function () {
      var ML = global.MotorLab;
      if (ML && ML.Theme && ML.Theme.toggle) { ML.Theme.toggle(); return; }
      var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('motorlab-theme', next); } catch (e) {}
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', next === 'light' ? '#f6f7f8' : '#12181c');
      paintThemeButton();
    });
    paintThemeButton();
  }

  global.MotorLabHome = {
    parseRoute: parseRoute,
    isEngineLoaded: function () { return engine.loaded; },
    selectTab: selectTab
  };

  bindHome();
  bindTheme();
  if (!global.desktop) document.body.classList.add('web-mode');
  window.addEventListener('hashchange', onRoute);
  onRoute();
})(window);
