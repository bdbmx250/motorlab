/* ==========================================================================
   MotorLab · 首页（P1 封面 + P2 全部区块）
   运行时接管 .ml-home 的全部内容；不改 core 结构，只替换节点。
   ========================================================================== */
(function () {
  'use strict';

  var script = document.currentScript || document.querySelector('script[src*="features/ui/home/home.js"]');
  var base = script && script.src ? script.src.replace(/home\.js(\?.*)?$/, '') : 'features/ui/home/';

  var MACHINES = [
    { id: 'transformer', name: '三相变压器', spec: '10 kVA · 10 kV', img: 'transformer-cut.webp',
      rated: '10 kVA / 10 kV', count: '4 个实验', point: '主磁通与变比' },
    { id: 'dc', name: '直流电机', spec: '220 V · 12.6 N·m', img: 'dc-cut.webp',
      rated: '220 V / 12.6 N·m', count: '4 个实验', point: '主磁场与电枢反应' },
    { id: 'induction', name: '三相异步电机', spec: '4 kW · 1410 r/min', img: 'induction-cut.webp',
      rated: '4 kW / 1410 r/min', count: '5 个实验', point: '旋转磁场与转差率' },
    { id: 'synchronous', name: '三相同步电机', spec: '3 kVA · 1500 r/min', img: 'synchronous-cut.webp',
      rated: '3 kVA / 1500 r/min', count: '4 个实验', point: '功角特性与 V 形曲线' }
  ];
  var ORDER = [1, 2, 3, 0];
  var FIRST_MS = 8000;
  var NORMAL_MS = 6500;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var hero = null, layers = [], curLayer = 0, pos = 0, timer = null, startedAt = 0, remain = 0, paused = false;
  var scroller = null;

  /* ---------------- 数据 ---------------- */
  var CONCEPTS = [
    { key: 'flux', label: '主磁通 Φ', exps: [
      { id: 'ratio', name: '变比与空载测量', mid: 'transformer', tag: '变压器' },
      { id: 'course-tr-noload', name: '2A 三相变压器空载', mid: 'transformer', tag: '变压器' },
      { id: 'noLoad', name: '空载励磁特性', mid: 'dc', tag: '直流电机' }
    ]},
    { key: 'ratio', label: '变比 k', exps: [
      { id: 'load', name: '负载特性与电压调整', mid: 'transformer', tag: '变压器' },
      { id: 'course-tr-short', name: '2B 三相变压器短路', mid: 'transformer', tag: '变压器' }
    ]},
    { key: 'slip', label: '转差率 s', exps: [
      { id: 'slip', name: '转差率与负载', mid: 'induction', tag: '异步电机' },
      { id: 'vf', name: 'V/f 变频调速', mid: 'induction', tag: '异步电机' },
      { id: 'locked', name: '堵转试验', mid: 'induction', tag: '异步电机' },
      { id: 'course-ind-noload', name: '3A 异步电机空载', mid: 'induction', tag: '异步电机' },
      { id: 'course-ind-start', name: '3C 直接起动 / Y-Δ', mid: 'induction', tag: '异步电机' }
    ]},
    { key: 'mech', label: '机械特性', exps: [
      { id: 'mech', name: '机械特性', mid: 'dc', tag: '直流电机' },
      { id: 'course-dc-cold', name: '1A 电枢冷态电阻', mid: 'dc', tag: '直流电机' },
      { id: 'course-dc-start', name: '1B 启动与调速', mid: 'dc', tag: '直流电机' }
    ]},
    { key: 'delta', label: '功角 δ', exps: [
      { id: 'pdelta', name: '功角特性', mid: 'synchronous', tag: '同步电机' },
      { id: 'vcurve', name: 'V 形曲线', mid: 'synchronous', tag: '同步电机' },
      { id: 'course-sync-noload', name: '4A 同步发电机空载', mid: 'synchronous', tag: '同步电机' },
      { id: 'course-sync-short', name: '4B 同步发电机短路', mid: 'synchronous', tag: '同步电机' }
    ]}
  ];

  var HISTORY = [
    { y: '1821', who: '迈克尔·法拉第', en: 'MICHAEL FARADAY', img: 'faraday.jpg', side: 'up',
      text: '<strong>法拉第</strong>把通电导线垂进磁极旁的汞池，导线绕着磁铁转了起来——电第一次化作持续的运动。' },
    { y: '1832', who: '安德烈-玛丽·安培', en: 'ANDRÉ-MARIE AMPÈRE', img: 'ampere.jpg', side: 'down',
      text: '皮克西的手摇磁电发电机配上<strong>安培建议的换向器</strong>，把交变整成直流——直流机的骨架就此定型。' },
    { y: '1888', who: '尼古拉·特斯拉', en: 'NIKOLA TESLA', img: 'tesla.jpg', side: 'up',
      text: '<strong>特斯拉</strong>在 AIEE 宣读多相电机：两相交变电流产生旋转磁场，转子不必导线接触也能转动。' },
    { y: '1891', who: '多利沃-多布罗沃尔斯基', en: 'M. DOLIVO-DOBROWOLSKY', img: 'dolivo.jpg', side: 'down',
      text: '劳芬至法兰克福：<strong>175 公里、15 千伏、效率逾 75%</strong>。三相电从实验室演示变成工程。' }
  ];

  /* ---------------- 工具 ---------------- */
  function readCompleted() {
    var done = {};
    for (var i = 0; i < MACHINES.length; i++) {
      try {
        var arr = JSON.parse(localStorage.getItem('motorlab.lab.v1.' + MACHINES[i].id) || '[]');
        if (Array.isArray(arr)) for (var k = 0; k < arr.length; k++) done[arr[k]] = true;
      } catch (e) { /* 忽略 */ }
    }
    return done;
  }

  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }

  /* ---------------- 封面 ---------------- */
  function pickBtn(i) {
    var on = i === ORDER[0];
    return '<button class="ml-pick' + (on ? ' is-on' : '') + '" type="button" role="tab" aria-selected="' +
      (on ? 'true' : 'false') + '" data-i="' + i + '">' +
      '<i class="bar"></i><b><span class="dot"></span>' + MACHINES[i].name + '</b>' +
      '<span>' + MACHINES[i].spec + '</span></button>';
  }

  function heroHTML() {
    var picks = '';
    for (var i = 0; i < MACHINES.length; i++) picks += pickBtn(i);
    return '' +
    '<section class="ml-hero" id="mlHero" aria-labelledby="mhTitle">' +
      '<div class="ml-hero-sky" aria-hidden="true">' +
        '<div class="ml-hero-aurora a1"></div><div class="ml-hero-aurora a2"></div>' +
        '<div class="ml-hero-grid"></div><div class="ml-hero-horizon"></div>' +
      '</div>' +
      '<svg class="ml-hero-arc" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
        '<path class="glow" d="M-120,930 C260,906 520,800 760,632 S1160,300 1740,186"/>' +
        '<path class="line" d="M-120,930 C260,906 520,800 760,632 S1160,300 1740,186"/>' +
      '</svg>' +
      '<div class="ml-hero-inner">' +
        '<div class="ml-hero-copy">' +
          '<div class="ml-hero-lock"><i></i>西安理工大学 · 电机学虚拟仿真</div>' +
          '<h1 class="ml-hero-title" id="mhTitle">' +
            '<span class="ln"><span>看得见的</span></span>' +
            '<span class="ln"><span>电机学</span></span>' +
          '</h1>' +
          '<p class="ml-hero-sub">四台教学电机的三维剖解、实时参数、特性曲线与磁场可视化。调节电压与负载，读数、曲线与公式同步变化；做完实验，直接生成报告。</p>' +
          '<div class="ml-hero-cta">' +
            '<a class="ml-btn ml-btn-main" href="#mhMachines"><span>进入实验室</span>' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg></a>' +
            '<a class="ml-btn ml-btn-ghost" href="#mhCatalog"><span>课程实验</span></a>' +
          '</div>' +
          '<dl class="ml-hero-facts">' +
            '<div><dt data-count="4">0</dt><dd>台教学电机</dd></div>' +
            '<div><dt data-count="9">0</dt><dd>个运行原理实验</dd></div>' +
            '<div><dt data-count="8">0</dt><dd>个课程实验</dd></div>' +
          '</dl>' +
        '</div>' +
        '<div class="ml-hero-stage" id="mlStage">' +
          '<div class="ml-hero-ring" aria-hidden="true"></div>' +
          '<div class="ml-hero-ring r2" aria-hidden="true"></div>' +
          '<div class="ml-hero-machine" id="mlMachine"><img alt="" /><img alt="" />' +
            '<div class="ml-hero-pool" aria-hidden="true"></div></div>' +
        '</div>' +
      '</div>' +
      '<div class="ml-hero-plate" id="mlPlate">' +
        '<b>' + MACHINES[ORDER[0]].name + '</b><span>' + MACHINES[ORDER[0]].spec + '</span>' +
      '</div>' +
      '<div class="ml-hero-picker" id="mlPicker" role="tablist" aria-label="教学样机">' + picks + '</div>' +
      '<div class="ml-hero-foot">' +
        '<button class="ml-hero-resume" id="mlResume" type="button">▶ 继续轮播</button>' +
        '<span>教学样机参数 · 与具体厂家型号无关</span>' +
        '<span class="ml-hero-scroll"><i></i>SCROLL</span>' +
      '</div>' +
    '</section>';
  }

  /* ---------------- S2 结构 ---------------- */
  var PARTS = ['机座与磁轭', '磁极与励磁绕组', '电枢铁心', '电枢绕组', '换向器', '电刷与刷架', '端盖与轴承'];

  function structHTML() {
    var parts = '';
    for (var i = 0; i < PARTS.length; i++) {
      parts += '<li><b>' + String(i + 1).padStart(2, '0') + '</b>' + PARTS[i] + '</li>';
    }
    return '<section class="ml-sec" id="mhStructure">' +
      '<div class="ml-sec-head ml-rv"><h2>拆开看，它只有七层</h2><span>STRUCTURE / 3D CUTAWAY</span></div>' +
      '<div class="ml-struct">' +
        '<figure class="ml-struct-card ml-rv" style="margin:0">' +
          '<img src="' + base + 'assets/dc-cut.webp" alt="直流电机剖切模型" loading="lazy" />' +
          '<figcaption>直流电机 · 剖切装配 · 部件可单独高亮</figcaption>' +
        '</figure>' +
        '<div class="ml-struct-copy ml-rv">' +
          '<h3>一台机器，七个部件，一条能量路径</h3>' +
          '<p>励磁电流建立主磁通，磁通穿过气隙进入电枢；电枢绕组通电后与主磁场作用产生转矩。换向器把外部直流变成电枢内的交变电流，电刷负责把电流送进转子。</p>' +
          '<ul class="ml-parts">' + parts + '</ul>' +
        '</div>' +
      '</div>' +
    '</section>';
  }

  /* ---------------- S3 图谱 ---------------- */
  function graphHTML() {
    return '<section class="ml-sec" id="mhCatalog">' +
      '<div class="ml-sec-head ml-rv"><h2>17 个实验，一条主线</h2><span>EXPERIMENT MAP</span></div>' +
      '<p class="ml-lead ml-rv">所有实验都挂在五个概念上。悬停任一实验，看它属于哪台机器、做到哪一步；进度从本机记录里读出来。</p>' +
      '<div class="ml-graph-wrap ml-rv"><svg class="ml-graph" viewBox="0 0 1300 730" role="img" aria-label="实验与概念关系图"></svg>' +
      '<div class="ml-tip" id="mlTip" role="status"></div></div>' +
      '<div class="ml-legend ml-rv">' +
        '<span class="a"><i></i>已完成</span>' +
        '<span class="b"><i></i>进行中</span>' +
        '<span class="c"><i></i>未开始</span>' +
        '<span style="margin-left:auto">数据来自本机实验记录</span>' +
      '</div>' +
    '</section>';
  }

  /* ---------------- S5 样机 ---------------- */
  function machinesHTML() {
    var cards = '';
    for (var i = 0; i < MACHINES.length; i++) {
      var m = MACHINES[i];
      cards += '<a class="ml-mcard ml-rv" href="#/machine/' + m.id + '" style="--i:' + i + '">' +
        '<span class="ml-mcard-img">' +
          '<img src="' + base + 'assets/' + m.img + '" alt="' + m.name + '" loading="lazy" />' +
        '</span>' +
        '<span class="ml-mcard-body">' +
          '<b>' + m.name + '</b>' +
          '<span class="ml-mcard-go">进入实验台' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg>' +
          '</span>' +
        '</span>' +
      '</a>';
    }
    return '<section class="ml-sec" id="mhMachines">' +
      '<div class="ml-sec-head ml-rv"><h2>四台样机</h2><span>FOUR MACHINES</span></div>' +
      '<p class="ml-lead ml-rv">每一台都能剖开外壳、拆解部件、查看磁场与实时曲线。选中部件时，它在能量转换中的角色会同步显示。</p>' +
      '<div class="ml-machines">' + cards + '</div>' +
    '</section>';
  }

  /* ---------------- S6 简史 ---------------- */
  function historyHTML() {
    var stages = '';
    for (var i = 0; i < HISTORY.length; i++) {
      var h = HISTORY[i];
      stages += '<article class="ml-hist-panel ' + (h.side === 'up' ? 'is-up' : 'is-down') + '" data-i="' + i + '">' +
        '<div class="stage">' +
          '<figure class="ph">' +
            '<img src="' + base + 'assets/history/' + h.img + '" alt="' + h.who + '" loading="lazy" ' +
              'onerror="this.parentNode.classList.add(\'is-empty\');this.remove();" />' +
            '<span class="ph-fallback">' + h.who + '</span>' +
          '</figure>' +
          '<div class="copy">' +
            '<span class="y">' + h.y + '</span>' +
            '<b class="who">' + h.who + '</b>' +
            '<span class="en">' + h.en + '</span>' +
            '<p>' + h.text + '</p>' +
          '</div>' +
        '</div>' +
        '<i class="dot" aria-hidden="true"></i>' +
      '</article>';
    }
    stages += '<article class="ml-hist-panel is-blank" data-i="' + HISTORY.length + '" aria-label="留白，待续">' +
      '<div class="ml-blank">' +
        '<p class="couplet">前人铺卷书春秋，<br>后人执笔画山河。</p>' +
        '<div class="rule" aria-hidden="true"><i class="caret"></i></div>' +
        '<p class="note">这一页空白——等你来写。</p>' +
      '</div>' +
      '<i class="dot" aria-hidden="true"></i>' +
    '</article>';

    return '<section class="ml-hist" id="mhHistory" aria-label="电机简史">' +
      '<div class="ml-hist-pin">' +
        '<div class="ml-hist-track" id="mlTrack">' +
          '<svg class="ml-hist-curve" viewBox="0 0 5000 1000" preserveAspectRatio="none" aria-hidden="true">' +
            '<path class="wire" d="M0,560 C420,470 700,650 1120,585 C1500,525 1700,395 2060,450 C2420,505 2600,660 3000,600 C3380,540 3560,400 3960,455 C4300,500 4650,560 5000,505" />' +
            '<path class="wire glow" d="M0,560 C420,470 700,650 1120,585 C1500,525 1700,395 2060,450 C2420,505 2600,660 3000,600 C3380,540 3560,400 3960,455 C4300,500 4650,560 5000,505" />' +
          '</svg>' + stages +
        '</div>' +
        '<div class="ml-hist-progress" aria-hidden="true"><i id="mlHistBar"></i></div>' +
      '</div>' +
    '</section>';
  }

  /* ---------------- S7 结尾 ---------------- */
  function endHTML() {
    return '<section class="ml-end" id="mhAbilities">' +
      '<div class="ml-cta">' +
        '<h2>从第一个实验开始</h2>' +
        '<p>不用装软件，不用等设备。打开一台样机，把电压加上去，看读数怎么变。</p>' +
        '<a class="ml-btn ml-btn-main" href="#mhMachines"><span>进入实验室</span>' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg></a>' +
      '</div>' +
      '<footer class="ml-footer">' +
        '<div>' +
          '<div class="brand-lg">MOTORLAB</div>' +
          '<div class="brand-sub">电机学虚拟实验室<br>西安理工大学 · 纯前端离线运行<br><b id="appVersion">v2.4.0</b></div>' +
        '</div>' +
        '<div><h3>样机</h3>' +
          '<a href="#/machine/transformer">三相变压器</a><a href="#/machine/dc">直流电机</a>' +
          '<a href="#/machine/induction">三相异步电机</a><a href="#/machine/synchronous">三相同步电机</a></div>' +
        '<div><h3>课程</h3>' +
          '<a href="#mhCatalog">实验目录</a><a href="#mhStructure">结构剖解</a><a href="#mhHistory">电机简史</a></div>' +
        '<div><h3>说明</h3>' +
          '<span>教学样机参数</span><span>与具体厂家型号无关</span><span>结果均为教学仿真</span></div>' +
      '</footer>' +
      '<div class="ml-legal"><span>© 2026 MotorLab · 电机学虚拟实验室</span><span>西安理工大学</span></div>' +
    '</section>';
  }


  /* ---------------- 图谱渲染 ---------------- */
  var SVGNS = 'http://www.w3.org/2000/svg';

  function svgEl(tag, attrs) {
    var n = document.createElementNS(SVGNS, tag);
    for (var k in attrs) if (attrs.hasOwnProperty(k)) n.setAttribute(k, attrs[k]);
    return n;
  }

  function buildGraph() {
    var svg = document.querySelector('.ml-graph');
    var tip = document.getElementById('mlTip');
    if (!svg) return;
    var CX = 650, CY = 366, R1 = 164, R2 = 292;
    var done = readCompleted();
    var doing = readProgress();
    var base = [];

    var core = svgEl('g', { 'class': 'core' });
    core.appendChild(svgEl('circle', { cx: CX, cy: CY, r: 52, fill: 'none', stroke: 'var(--p-line-2)' }));
    core.appendChild(svgEl('circle', { cx: CX, cy: CY, r: 7, fill: 'var(--p-copper)' }));
    var coreT = svgEl('text', { x: CX, y: CY + 88, 'text-anchor': 'middle' });
    coreT.textContent = '电磁能量转换';
    core.appendChild(coreT);
    svg.appendChild(core);

    CONCEPTS.forEach(function (c, ci) {
      var ai = -90 + ci * 72;
      var ar = ai * Math.PI / 180;
      var cxp = CX + Math.cos(ar) * R1;
      var cyp = CY + Math.sin(ar) * R1;

      base.push({ x1: CX, y1: CY, x2: cxp, y2: cyp, kind: 'spoke' });

      var cg = svgEl('g', { 'class': 'concept node' });
      cg.appendChild(svgEl('line', { x1: CX, y1: CY, x2: cxp, y2: cyp, stroke: 'var(--p-line)', 'stroke-width': 1 }));
      cg.appendChild(svgEl('circle', { cx: cxp, cy: cyp, r: 6 }));
      var ty = (cyp - CY) > 40 ? cyp + 34 : (cyp - CY) < -40 ? cyp - 22 : cyp - 22;
      var t = svgEl('text', { x: cxp, y: ty, 'text-anchor': 'middle', 'font-size': 20 });
      t.textContent = c.label;
      cg.appendChild(t);
      svg.appendChild(cg);

      var n = c.exps.length;
      c.exps.forEach(function (e, ei) {
        var spread = 17;
        var ea = ai + (ei - (n - 1) / 2) * spread;
        var ear = ea * Math.PI / 180;
        var ex = CX + Math.cos(ear) * R2;
        var ey = CY + Math.sin(ear) * R2;

        var edge = svgEl('line', { x1: cxp, y1: cyp, x2: ex, y2: ey, 'class': 'edge' });
        edge.dataset.exp = e.id;
        svg.appendChild(edge);

        var state = done[e.id] ? 'done' : (doing[e.id] ? 'doing' : 'todo');
        var g = svgEl('g', { 'class': 'node exp ' + state });
        g.dataset.exp = e.id;
        g.dataset.name = e.name;
        g.dataset.tag = e.tag;
        g.dataset.state = state;
        g.appendChild(svgEl('circle', { cx: ex, cy: ey, r: state === 'done' ? 6 : 5 }));
        var anchor = Math.cos(ear) > 0.18 ? 'start' : (Math.cos(ear) < -0.18 ? 'end' : 'middle');
        var dx = anchor === 'start' ? 14 : (anchor === 'end' ? -14 : 0);
        var dy = Math.abs(Math.cos(ear)) > 0.18 ? 4 : (Math.sin(ear) > 0 ? 18 : -10);
        var et = svgEl('text', { x: ex + dx, y: ey + dy, 'text-anchor': anchor });
        et.textContent = e.name;
        g.appendChild(et);
        svg.appendChild(g);
      });
    });

    [].forEach.call(svg.querySelectorAll('.exp'), function (node) {
      node.addEventListener('mouseenter', function () {
        var id = node.dataset.exp;
        [].forEach.call(svg.querySelectorAll('.edge'), function (ed) {
          ed.classList.toggle('is-hot', ed.dataset.exp === id);
        });
        [].forEach.call(svg.querySelectorAll('.node'), function (nd) {
          nd.classList.toggle('dim', nd !== node && !nd.classList.contains('concept'));
        });
        var stateText = node.dataset.state === 'done' ? '已完成' : (node.dataset.state === 'doing' ? '进行中' : '未开始');
        tip.innerHTML = '<b>' + node.dataset.name + '</b><span>' + node.dataset.tag + ' · <em>' + stateText + '</em></span>';
        var box = svg.getBoundingClientRect();
        var nb = node.getBoundingClientRect();
        tip.style.left = Math.max(0, nb.left - box.left - 30) + 'px';
        tip.style.top = Math.max(0, nb.top - box.top - 92) + 'px';
        tip.classList.add('is-on');
      });
      node.addEventListener('mouseleave', function () {
        tip.classList.remove('is-on');
        [].forEach.call(svg.querySelectorAll('.edge'), function (ed) { ed.classList.remove('is-hot'); });
        [].forEach.call(svg.querySelectorAll('.node'), function (nd) { nd.classList.remove('dim'); });
      });
      node.addEventListener('click', function () {
        var exp = null;
        CONCEPTS.some(function (c) { return c.exps.some(function (e) { if (e.id === node.dataset.exp) { exp = e; return true; } return false; }); });
        if (exp) location.hash = '#/machine/' + exp.mid + '/exp/' + exp.id;
      });
    });
  }

  function readProgress() {
    var map = {};
    MACHINES.forEach(function (m) {
      try {
        var p = JSON.parse(localStorage.getItem('motorlab.lab.progress.v1.' + m.id) || 'null');
        if (p && p.id && (!p.at || Date.now() - p.at < 30 * 864e5)) map[p.id] = true;
      } catch (e) { /* 忽略 */ }
    });
    return map;
  }

  /* ---------------- 简史横向滚动 ---------------- */
  function initHistory() {
    var root = document.getElementById('mhHistory');
    var track = document.getElementById('mlTrack');
    var bar = document.getElementById('mlHistBar');
    if (!root || !track) return;
    var panels = [].slice.call(track.querySelectorAll('.ml-hist-panel'));   /* 轨道里还有 SVG，不能用 children */
    var n = panels.length;

    function update() {
      var vh = window.innerHeight;
      var rect = root.getBoundingClientRect();
      var total = rect.height - vh;
      var p = total > 0 ? Math.min(1, Math.max(0, (0 - rect.top) / total)) : 0;
      var dist = (n - 1) * window.innerWidth;
      track.style.transform = 'translate3d(' + (-p * dist) + 'px,0,0)';
      if (bar) bar.style.transform = 'scaleX(' + (p || 0.02) + ')';
      var idx = Math.round(p * (n - 1));
      panels.forEach(function (el, i) { el.classList.toggle('is-near', Math.abs(i - idx) <= 1); });
    }
    window.addEventListener('scroll', update, { passive: true });
    var sc = document.querySelector('.home-view');

    // 停止滚动后吸附到最近一屏，保证每段都正中
    var idle = null;
    function snap() {
      if (!sc) return;
      var vh = window.innerHeight;
      var travel = root.offsetHeight - vh;
      if (travel <= 0) return;
      var top = root.getBoundingClientRect().top + sc.scrollTop;
      var p = Math.min(1, Math.max(0, (sc.scrollTop - top) / travel));
      var steps = panels.length - 1;
      var snapped = Math.round(p * steps) / steps;
      // 靠近最后一屏时吸附到留白页；已经滚过这一节就直接放开
      if (p > 0.86) {
        var nearEnd = sc.scrollTop + window.innerHeight < top + root.offsetHeight - 120;
        if (nearEnd && Math.abs(1 - p) > 0.004) {
          sc.scrollTo({ top: top + travel, behavior: 'smooth' });
        }
        return;
      }
      if (Math.abs(p - snapped) > 0.003 && Math.abs(p - snapped) < 0.22) {
        sc.scrollTo({ top: top + snapped * travel, behavior: 'smooth' });
      }
    }
    if (sc) {
      sc.addEventListener('scroll', function () {
        update();
        clearTimeout(idle);
        idle = setTimeout(snap, 190);
      }, { passive: true });
    }
    window.addEventListener('resize', update);
    update();
  }

  /* ---------------- 揭示与计数 ---------------- */
  function initReveal() {
    var list = [].slice.call(document.querySelectorAll('.ml-rv'));
    if (!('IntersectionObserver' in window)) { list.forEach(function (n) { n.classList.add('is-in'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add('is-in');
        io.unobserve(en.target);
      });
    }, { threshold: .12, rootMargin: '0px 0px -8% 0px' });
    list.forEach(function (n, i) {
      n.style.transitionDelay = (i % 4) * 70 + 'ms';
      io.observe(n);
    });

    var counters = [].slice.call(document.querySelectorAll('.ml-stat b'));
    if (!counters.length) return;
    var io2 = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        countUp(en.target);
        io2.unobserve(en.target);
      });
    }, { threshold: .6 });
    counters.forEach(function (n) { io2.observe(n); });
  }


  /* ---------------- 封面行为 ---------------- */
  function setMachine(index, silent) {
    var m = MACHINES[index];
    var next = layers[1 - curLayer], prev = layers[curLayer];
    if (!next || !m) return;

    var apply = function () {
      next.classList.remove('is-out');
      next.classList.add('is-in');
      prev.classList.remove('is-in');
      prev.classList.add('is-out');
      curLayer = 1 - curLayer;
    };

    var url = base + 'assets/' + m.img;
    if (next.getAttribute('src') === url && next.complete) apply();
    else { next.onload = function () { next.onload = null; apply(); }; next.src = url; }
    next.alt = m.name + ' 三维剖切模型';

    if (!silent) {
      var plate = document.getElementById('mlPlate');
      if (plate) {
        plate.classList.remove('swap'); void plate.offsetWidth; plate.classList.add('swap');
        setTimeout(function () {
          plate.querySelector('b').textContent = m.name;
          plate.querySelector('span').textContent = m.spec;
        }, 130);
      }
    }

    var picks = document.querySelectorAll('.ml-pick');
    for (var k = 0; k < picks.length; k++) {
      var on = Number(picks[k].getAttribute('data-i')) === index;
      picks[k].classList.toggle('is-on', on);
      picks[k].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    pos = ORDER.indexOf(index);
    if (window.__mlHero3D) { try { window.__mlHero3D.show(m.id); } catch (e) {} }
  }

  function schedule(ms) {
    clearTimeout(timer);
    remain = ms; startedAt = Date.now();
    var bar = document.querySelector('.ml-pick.is-on .bar');
    if (bar) {
      bar.style.animation = 'none'; void bar.offsetWidth;
      bar.style.animation = 'mlFill ' + ms + 'ms linear forwards';
      bar.style.animationPlayState = paused ? 'paused' : 'running';
    }
    timer = setTimeout(function () {
      setMachine(ORDER[(pos + 1) % ORDER.length]);
      schedule(NORMAL_MS);
    }, ms);
  }

  function pause() {
    if (paused || !timer) return;
    paused = true;
    clearTimeout(timer);
    remain = Math.max(600, remain - (Date.now() - startedAt));
    var bar = document.querySelector('.ml-pick.is-on .bar');
    if (bar) bar.style.animationPlayState = 'paused';
    if (hero) hero.classList.add('is-paused');
  }

  function resume() {
    if (!paused) return;
    paused = false;
    if (hero) hero.classList.remove('is-paused');
    var bar = document.querySelector('.ml-pick.is-on .bar');
    if (bar) bar.style.animationPlayState = 'running';
    startedAt = Date.now();
    clearTimeout(timer);
    timer = setTimeout(function () {
      setMachine(ORDER[(pos + 1) % ORDER.length]);
      schedule(NORMAL_MS);
    }, remain);
  }

  function stopAuto() {
    clearTimeout(timer); timer = null;
    if (hero) hero.classList.add('is-manual');
  }

  function startAuto() {
    if (hero) hero.classList.remove('is-manual');
    paused = false;
    schedule(FIRST_MS);
  }

  function countUp(el) {
    var target = Number(el.getAttribute('data-count')) || 0;
    if (reduce) { el.textContent = String(target); return; }
    var t0 = 0;
    function step(t) {
      if (!t0) t0 = t;
      var k = Math.min(1, (t - t0) / 900);
      el.textContent = String(Math.round(target * (1 - Math.pow(1 - k, 3))));
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function initHero() {
    layers = [].slice.call(hero.querySelectorAll('.ml-hero-machine img'));

    var arc = hero.querySelector('.ml-hero-arc');
    if (arc) {
      var path = arc.querySelector('.line');
      try { arc.style.setProperty('--len', Math.ceil(path.getTotalLength())); } catch (e) {}
    }

    var startM = MACHINES[ORDER[0]];
    layers[0].src = base + 'assets/' + startM.img;
    layers[0].alt = startM.name + ' 三维剖切模型';
    layers[0].classList.add('is-in');
    curLayer = 0; pos = 0;

    for (var i = 0; i < MACHINES.length; i++) { var im = new Image(); im.src = base + 'assets/' + MACHINES[i].img; }

    [].forEach.call(hero.querySelectorAll('[data-count]'), countUp);

    var picker = document.getElementById('mlPicker');
    if (picker) picker.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.ml-pick') : null;
      if (!btn || btn.classList.contains('is-on')) return;
      setMachine(Number(btn.getAttribute('data-i')));
      stopAuto();
    });

    var resumeBtn = document.getElementById('mlResume');
    if (resumeBtn) resumeBtn.addEventListener('click', startAuto);

    var stage = document.getElementById('mlStage');
    if (stage) {
      stage.addEventListener('mouseenter', pause);
      stage.addEventListener('mouseleave', resume);
    }

    if (!reduce && window.matchMedia && window.matchMedia('(pointer:fine)').matches) {
      var raf = 0, px = 0, py = 0;
      hero.addEventListener('pointermove', function (e) {
        px = (e.clientX / window.innerWidth - .5) * 2;
        py = (e.clientY / window.innerHeight - .5) * 2;
        if (raf) return;
        raf = requestAnimationFrame(function () {
          raf = 0;
          hero.style.setProperty('--px', px.toFixed(3));
          hero.style.setProperty('--py', py.toFixed(3));
        });
      });
    }

    if (!reduce) schedule(FIRST_MS);
  }

  /* ---------------- 顶栏浮层 ---------------- */
  function initTitlebar() {
    scroller = (function (el) {
      var n = el.parentElement;
      while (n && n !== document.body) {
        if (/(auto|scroll)/.test(getComputedStyle(n).overflowY)) return n;
        n = n.parentElement;
      }
      return window;
    })(hero);

    var endSec = document.querySelector('.ml-end');
    var sync = function () {
      var top = scroller === window ? window.scrollY : scroller.scrollTop;
      var mo = document.body.classList.contains('machine-open');
      var over = top < hero.offsetHeight - 96 && !mo;
      document.body.classList.toggle('ml-over-hero', over);
      // 结尾黑场：顶栏同样转深色
      var overEnd = false;
      if (endSec && !mo) {
        var r = endSec.getBoundingClientRect();
        overEnd = r.top < 64;
      }
      document.body.classList.toggle('ml-over-end', overEnd);
    };
    if (scroller !== window) scroller.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    sync();

    var queued = false;
    var observer = new MutationObserver(function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () {
        queued = false;
        if (document.body.classList.contains('machine-open')) {
          if (document.body.classList.contains('ml-over-hero')) document.body.classList.remove('ml-over-hero');
        } else sync();
      });
    });
    observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  /* ---------------- 主流程 ---------------- */
  function init() {
    var home = document.querySelector('.ml-home');
    if (!home || home.querySelector('.ml-hero')) return;

    // 清掉旧首页的全部内容（原来的 hero / 四个 section / footer）
    while (home.firstChild) home.removeChild(home.firstChild);

    var holder = document.createElement('div');
    holder.innerHTML = heroHTML();
    hero = holder.firstElementChild;

    var pin = document.createElement('div');
    pin.className = 'ml-hero-pin';
    pin.appendChild(hero);
    home.appendChild(pin);

    var page = document.createElement('div');
    page.className = 'ml-page';
    page.innerHTML = structHTML() + graphHTML() + machinesHTML() + historyHTML();
    home.appendChild(page);

    var endHolder = document.createElement('div');
    endHolder.innerHTML = endHTML();
    home.appendChild(endHolder.firstElementChild);

    initHero();
    initTitlebar();
    buildGraph();
    initHistory();
    initReveal();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
