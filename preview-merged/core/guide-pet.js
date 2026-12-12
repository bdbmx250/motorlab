/* MotorLab guide character — teach-mode cat desk pet and contest-mode badge.
 * Classic script, no dependencies, no network. Exposes window.GuidePet.
 * Coder owns engine integration (driver.js or ML.Guide). */
(function (global) {
  'use strict';

  var TEACH_SIZE = 96;
  var CONTEST_SIZE = 56;
  var MARGIN = 14;
  var GAP = 22;
  var BUBBLE_PAD = 12;

  var CAT_SVG =
    '<svg class="gp-cat" viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<ellipse class="gp-cat-shadow" cx="48" cy="88" rx="22" ry="4.5"/>' +
      '<g class="gp-cat-tail">' +
        '<path d="M30 64c-10 2-18-6-16-16 1.5-7-6-12-10-6-3 5-1 16 6 22 8 7 16 8 22 6" fill="#d8873c"/>' +
        '<path d="M30 64c-8 1-14-5-13-12" fill="none" stroke="#c26e2c" stroke-width="2" stroke-linecap="round"/>' +
      '</g>' +
      '<g class="gp-cat-breath">' +
        '<ellipse cx="46" cy="66" rx="22" ry="18" fill="#e39b48"/>' +
        '<path d="M32 58c4 2 5 8 3 12M40 54c4 3 5 9 2 14M48 54c4 3 4 10 1 15" fill="none" stroke="#c26e2c" stroke-width="2" stroke-linecap="round" opacity=".7"/>' +
        '<ellipse cx="50" cy="70" rx="13" ry="11" fill="#f3e0c3"/>' +
        '<ellipse cx="34" cy="82" rx="9" ry="5" fill="#d8873c"/>' +
        '<ellipse cx="58" cy="83" rx="8" ry="4.5" fill="#cf7d36"/>' +
        '<g class="gp-cat-head">' +
          '<path d="M32 34l-2-16 16 10z" fill="#e39b48"/>' +
          '<path d="M33 30l1-9 9 6z" fill="#f0b7a0"/>' +
          '<path d="M62 28l16-12-2 18z" fill="#e39b48"/>' +
          '<path d="M64 26l10-7v11z" fill="#f0b7a0"/>' +
          '<circle cx="50" cy="38" r="16.5" fill="#e39b48"/>' +
          '<path d="M46 24c1 5 0 8-1 11M50 23c0 5 0 9 0 12M54 24c-1 5 0 8 1 11" fill="none" stroke="#c26e2c" stroke-width="1.6" stroke-linecap="round" opacity=".75"/>' +
          '<ellipse cx="50" cy="44" rx="8" ry="5.5" fill="#f3e0c3"/>' +
          '<g class="gp-cat-eye gp-eye-l">' +
            '<ellipse cx="43.5" cy="37" rx="3.1" ry="3.6" fill="#3a342f"/>' +
            '<circle cx="44.5" cy="36" r=".9" fill="#f7efe4"/>' +
          '</g>' +
          '<g class="gp-cat-eye gp-eye-r">' +
            '<ellipse cx="57.5" cy="37" rx="3.1" ry="3.6" fill="#3a342f"/>' +
            '<circle cx="58.5" cy="36" r=".9" fill="#f7efe4"/>' +
          '</g>' +
          '<path d="M48.2 43.2l1.8 1.6 1.8-1.6z" fill="#d4887a"/>' +
          '<path d="M50 45v2.2M47 48c1.6 2 4.4 2 6 0" fill="none" stroke="#8a5a44" stroke-width="1.1" stroke-linecap="round"/>' +
        '</g>' +
      '</g>' +
    '</svg>' +
    '<div class="gp-paw-pivot">' +
      '<svg class="gp-paw-svg" viewBox="0 0 46 22" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
        '<path d="M4 11h22c3 0 5-1 8-3" fill="none" stroke="#d8873c" stroke-width="7" stroke-linecap="round"/>' +
        '<ellipse cx="36" cy="8.5" rx="8" ry="6.2" fill="#e39b48"/>' +
        '<ellipse cx="41.5" cy="5.6" rx="2.1" ry="2.4" fill="#e39b48"/>' +
        '<ellipse cx="37.2" cy="3.6" rx="2" ry="2.3" fill="#e39b48"/>' +
        '<ellipse cx="32.4" cy="5.2" rx="1.9" ry="2.2" fill="#e39b48"/>' +
        '<ellipse cx="36.5" cy="11" rx="3.2" ry="2.4" fill="#e8b090"/>' +
      '</svg>' +
    '</div>';

  var BADGE_SVG =
    '<svg class="gp-badge" viewBox="0 0 56 56" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<circle class="gp-badge-ring" cx="28" cy="28" r="25"/>' +
      '<circle class="gp-badge-face" cx="28" cy="28" r="20"/>' +
      '<path class="gp-badge-ticks" d="M28 10v4M28 42v4M10 28h4M42 28h4"/>' +
      '<g class="gp-compass">' +
        '<path class="gp-compass-n" d="M28 14l3.2 14L28 26l-3.2 2z"/>' +
        '<path class="gp-compass-s" d="M28 42l-3.2-14L28 30l3.2-2z"/>' +
      '</g>' +
      '<circle class="gp-badge-hub" cx="28" cy="28" r="2.2"/>' +
    '</svg>' +
    '<div class="gp-pointer">' +
      '<svg class="gp-pointer-svg" viewBox="0 0 14 10" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
        '<polygon points="1,1 13,5 1,9"/>' +
      '</svg>' +
    '</div>';

  var state = {
    mounted: false,
    hidden: false,
    mode: 'contest',
    compact: false,
    root: null,
    actor: null,
    figure: null,
    bubble: null,
    bubbleText: null,
    bubbleActions: null,
    container: null,
    targetRect: null,
    lastCall: 0,
    moveTimer: 0,
    onMove: null,
    onResize: null,
    driverHooked: null
  };

  function normalizeMode(mode) {
    return mode === 'teach' ? 'teach' : 'contest';
  }

  function modeFromSearch() {
    try {
      var params = new URLSearchParams(global.location && global.location.search ? global.location.search : '');
      var m = params.get('mode');
      if (m === 'teach' || m === 'contest') return m;
    } catch (err) { /* ignore */ }
    return 'contest';
  }

  function figureSize() {
    return state.mode === 'teach' ? TEACH_SIZE : CONTEST_SIZE;
  }

  function bindMotorLab() {
    try {
      if (global.MotorLab) global.MotorLab.GuidePet = GuidePet;
    } catch (err) { /* ignore */ }
  }

  function setHtml(el, html) {
    el.innerHTML = '';
    if (html == null || html === '') return;
    var str = typeof html === 'string' ? html : String(html);
    if (str.indexOf('<') === -1) {
      el.textContent = str;
      return;
    }
    var wrap = document.createElement('div');
    wrap.innerHTML = str;
    var blocked = wrap.querySelectorAll('script,style,iframe,object,embed,link,meta');
    var i;
    for (i = 0; i < blocked.length; i++) blocked[i].parentNode.removeChild(blocked[i]);
    var all = wrap.querySelectorAll('*');
    for (i = 0; i < all.length; i++) {
      var attrs = all[i].attributes;
      var j;
      for (j = attrs.length - 1; j >= 0; j--) {
        var name = attrs[j].name;
        var val = attrs[j].value || '';
        if (/^on/i.test(name) || /^\s*javascript:/i.test(val)) all[i].removeAttribute(name);
      }
    }
    while (wrap.firstChild) el.appendChild(wrap.firstChild);
  }

  function bubbleOn() {
    return !!(state.bubble && state.bubble.classList.contains('gp-is-on'));
  }

  function avoidRects() {
    var list = [];
    if (state.targetRect) list.push(state.targetRect);
    try {
      var nodes = document.querySelectorAll('.driver-popover, .guide-bubble');
      var i;
      for (i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (!el || (el.getClientRects && el.getClientRects().length === 0)) continue;
        var r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        list.push({
          left: r.left, top: r.top, right: r.right, bottom: r.bottom,
          width: r.width, height: r.height
        });
      }
    } catch (err) { /* ignore */ }
    return list;
  }

  function overlapArea(a, b) {
    if (!a || !b) return 0;
    var w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    var h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return (w > 0 && h > 0) ? w * h : 0;
  }

  function overflowAmt(r, vw, vh) {
    var x = 0;
    if (r.left < MARGIN) x += MARGIN - r.left;
    if (r.top < MARGIN) x += MARGIN - r.top;
    if (r.right > vw - MARGIN) x += r.right - (vw - MARGIN);
    if (r.bottom > vh - MARGIN) x += r.bottom - (vh - MARGIN);
    return x;
  }

  function bubbleBox(figLeft, figTop, size, side, bw, bh) {
    var box;
    if (side === 'left') {
      box = { left: figLeft - BUBBLE_PAD - bw, top: figTop + size / 2 - bh / 2 };
    } else if (side === 'right') {
      box = { left: figLeft + size + BUBBLE_PAD, top: figTop + size / 2 - bh / 2 };
    } else if (side === 'top') {
      box = { left: figLeft + size / 2 - bw / 2, top: figTop - BUBBLE_PAD - bh };
    } else {
      box = { left: figLeft + size / 2 - bw / 2, top: figTop + size + BUBBLE_PAD };
    }
    box.width = bw;
    box.height = bh;
    box.right = box.left + bw;
    box.bottom = box.top + bh;
    return box;
  }

  function figureBox(left, top, size) {
    return { left: left, top: top, right: left + size, bottom: top + size, width: size, height: size };
  }

  function scoreLayout(fig, bub, vw, vh, avoids) {
    var score = overflowAmt(fig, vw, vh) * 80;
    if (bub) score += overflowAmt(bub, vw, vh) * 60;
    var i;
    for (i = 0; i < avoids.length; i++) {
      score += overlapArea(fig, avoids[i]) * 8;
      if (bub) score += overlapArea(bub, avoids[i]) * 6;
    }
    return score;
  }

  function oppositeSides(target, figLeft, figTop, size) {
    var cx = figLeft + size / 2;
    var cy = figTop + size / 2;
    var dx = target ? target.cx - cx : 0;
    var dy = target ? target.cy - cy : 0;
    if (Math.abs(dx) > Math.abs(dy)) return dx >= 0 ? ['left', 'top', 'bottom', 'right'] : ['right', 'top', 'bottom', 'left'];
    return dy >= 0 ? ['top', 'left', 'right', 'bottom'] : ['bottom', 'left', 'right', 'top'];
  }

  function applyBubbleSide(side) {
    var bubble = state.bubble;
    bubble.classList.remove('gp-bubble-left', 'gp-bubble-right', 'gp-bubble-top', 'gp-bubble-bottom');
    bubble.classList.add('gp-bubble-' + side);
  }

  function clamp(val, min, max) {
    if (max < min) return min;
    return val < min ? min : (val > max ? max : val);
  }

  function layout() {
    if (!state.mounted || !state.actor) return;
    var vw = global.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 1024;
    var vh = global.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 768;
    var size = figureSize();
    var showBubble = bubbleOn();
    var bw = 0;
    var bh = 0;
    if (showBubble) {
      bw = state.bubble.offsetWidth || 220;
      bh = state.bubble.offsetHeight || 72;
    }
    var target = state.targetRect;
    var avoids = avoidRects();
    var candidates = [];
    var sides = ['left', 'top', 'right', 'bottom'];

    function pushCandidate(left, top) {
      var order = showBubble ? oppositeSides(target, left, top, size) : ['left'];
      var s = 0;
      for (s = 0; s < order.length; s++) {
        candidates.push({ left: left, top: top, side: order[s] });
      }
    }

    if (!target) {
      pushCandidate(vw - MARGIN - size, vh - MARGIN - size);
    } else {
      var cx = target.cx;
      var cy = target.cy;
      pushCandidate(target.right + GAP, cy - size / 2);
      pushCandidate(target.left - GAP - size, cy - size / 2);
      pushCandidate(cx - size / 2, target.bottom + GAP);
      pushCandidate(cx - size / 2, target.top - GAP - size);
      pushCandidate(target.right + GAP, target.bottom + 8);
      pushCandidate(target.left - GAP - size, target.bottom + 8);
      pushCandidate(target.right + GAP, target.top - GAP - size);
      pushCandidate(target.left - GAP - size, target.top - GAP - size);
    }

    var best = null;
    var bestScore = Infinity;
    var i;
    for (i = 0; i < candidates.length; i++) {
      var c = candidates[i];
      var fig = figureBox(c.left, c.top, size);
      var bub = showBubble ? bubbleBox(c.left, c.top, size, c.side, bw, bh) : null;
      var sc = scoreLayout(fig, bub, vw, vh, avoids);
      if (sc < bestScore) {
        bestScore = sc;
        best = c;
      }
    }
    if (!best) best = { left: vw - MARGIN - size, top: vh - MARGIN - size, side: 'left' };

    var left = clamp(best.left, MARGIN, Math.max(MARGIN, vw - MARGIN - size));
    var top = clamp(best.top, MARGIN, Math.max(MARGIN, vh - MARGIN - size));

    if (showBubble) {
      var order = oppositeSides(target, left, top, size);
      var picked = best.side;
      var minOver = Infinity;
      for (i = 0; i < order.length; i++) {
        var over = overflowAmt(bubbleBox(left, top, size, order[i], bw, bh), vw, vh);
        if (over < minOver) {
          minOver = over;
          picked = order[i];
        }
      }
      applyBubbleSide(picked);
    }

    state.actor.style.left = Math.round(left) + 'px';
    state.actor.style.top = Math.round(top) + 'px';

    var angle = -28;
    if (target) {
      var pivotX = left + (state.mode === 'teach' ? 61 : size / 2);
      var pivotY = top + (state.mode === 'teach' ? 63 : size / 2);
      angle = Math.atan2(target.cy - pivotY, target.cx - pivotX) * 180 / Math.PI;
    }
    state.actor.style.setProperty('--gp-point-deg', angle.toFixed(2) + 'deg');
  }

  function scheduleLayout() {
    if (!state.mounted) return;
    if (state.moveTimer) return;
    state.moveTimer = (global.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); })(function () {
      state.moveTimer = 0;
      layout();
    });
  }

  function markTracking() {
    var now = (global.performance && performance.now) ? performance.now() : Date.now();
    var rapid = (now - state.lastCall) < 50;
    state.lastCall = now;
    if (state.root) state.root.classList.toggle('gp-tracking', rapid);
  }

  function resolveTarget(target) {
    if (target == null || target === false) return null;
    if (typeof target === 'string') {
      if (!target) return null;
      try { return document.querySelector(target); } catch (err) { return null; }
    }
    if (typeof target === 'object' && target.nodeType === 1) return target;
    if (typeof target === 'object' && target !== null && isFinite(target.x) && isFinite(target.y)) {
      return { type: 'point', x: Number(target.x), y: Number(target.y) };
    }
    return null;
  }

  function rectFromResolved(resolved) {
    if (!resolved) return null;
    if (resolved.type === 'point') {
      return {
        left: resolved.x, top: resolved.y, right: resolved.x, bottom: resolved.y,
        width: 0, height: 0, cx: resolved.x, cy: resolved.y
      };
    }
    if (!resolved.isConnected && resolved.isConnected === false) return null;
    var r;
    try { r = resolved.getBoundingClientRect(); } catch (err) { return null; }
    if (!r) return null;
    return {
      left: r.left, top: r.top, right: r.right, bottom: r.bottom,
      width: r.width, height: r.height,
      cx: r.left + r.width / 2, cy: r.top + r.height / 2
    };
  }

  function fillFigure() {
    var figure = state.figure;
    figure.innerHTML = state.mode === 'teach' ? CAT_SVG : BADGE_SVG;
  }

  function buildRoot() {
    var root = document.createElement('div');
    root.className = 'gp-root';
    root.setAttribute('data-gp-mode', state.mode);
    root.setAttribute('aria-hidden', 'false');

    var actor = document.createElement('div');
    actor.className = 'gp-actor';

    var figure = document.createElement('div');
    figure.className = 'gp-figure';
    figure.setAttribute('aria-hidden', 'true');

    var bubble = document.createElement('div');
    bubble.className = 'gp-bubble gp-bubble-left';
    bubble.setAttribute('role', 'note');
    bubble.setAttribute('aria-live', 'polite');

    var text = document.createElement('div');
    text.className = 'gp-bubble-text';

    var actions = document.createElement('div');
    actions.className = 'gp-actions';
    actions.hidden = true;

    bubble.appendChild(text);
    bubble.appendChild(actions);
    actor.appendChild(figure);
    actor.appendChild(bubble);
    root.appendChild(actor);

    state.root = root;
    state.actor = actor;
    state.figure = figure;
    state.bubble = bubble;
    state.bubbleText = text;
    state.bubbleActions = actions;
    fillFigure();
  }

  function attachListeners() {
    state.onMove = function () { scheduleLayout(); };
    state.onResize = function () { scheduleLayout(); };
    global.addEventListener('resize', state.onResize);
    global.addEventListener('scroll', state.onMove, true);
    if (global.visualViewport) {
      global.visualViewport.addEventListener('resize', state.onResize);
      global.visualViewport.addEventListener('scroll', state.onMove);
    }
  }

  function detachListeners() {
    if (state.onResize) global.removeEventListener('resize', state.onResize);
    if (state.onMove) global.removeEventListener('scroll', state.onMove, true);
    if (global.visualViewport) {
      if (state.onResize) global.visualViewport.removeEventListener('resize', state.onResize);
      if (state.onMove) global.visualViewport.removeEventListener('scroll', state.onMove);
    }
    state.onMove = null;
    state.onResize = null;
    if (state.moveTimer && global.cancelAnimationFrame) {
      try { cancelAnimationFrame(state.moveTimer); } catch (err) { /* ignore */ }
    }
    state.moveTimer = 0;
  }

  function mount(opts) {
    opts = opts || {};
    var mode = opts.mode != null ? normalizeMode(opts.mode) : modeFromSearch();
    var container = opts.container || null;
    if (container && container.nodeType !== 1) container = null;
    if (!container) container = document.body || document.documentElement;

    if (typeof opts.compact === 'boolean') {
      state.compact = opts.compact;
    } else if (!state.mounted) {
      /* First mount: if driver.js is already on the page, default compact
         so our bubble does not repeat the driver popover text. Demo pages
         that do not load driver.js still get a visible say() bubble. */
      state.compact = !!(global.driver && global.driver.js);
    }
    state.mode = mode;
    state.container = container;

    if (state.mounted && state.root) {
      if (state.root.parentNode !== container) container.appendChild(state.root);
      state.root.setAttribute('data-gp-mode', state.mode);
      fillFigure();
      if (state.hidden) show();
      scheduleLayout();
      bindMotorLab();
      return GuidePet;
    }

    buildRoot();
    container.appendChild(state.root);
    attachListeners();
    state.mounted = true;
    state.hidden = false;
    bindMotorLab();
    layout();
    return GuidePet;
  }

  function destroy() {
    detachListeners();
    if (state.root && state.root.parentNode) {
      try { state.root.parentNode.removeChild(state.root); } catch (err) { /* ignore */ }
    }
    state.mounted = false;
    state.hidden = false;
    state.root = null;
    state.actor = null;
    state.figure = null;
    state.bubble = null;
    state.bubbleText = null;
    state.bubbleActions = null;
    state.container = null;
    state.targetRect = null;
    state.driverHooked = null;
  }

  function isMounted() {
    return !!(state.mounted && state.root && state.root.isConnected !== false);
  }

  function hide() {
    if (!state.mounted || !state.root) return GuidePet;
    state.hidden = true;
    state.root.classList.add('gp-is-hidden');
    state.root.setAttribute('aria-hidden', 'true');
    return GuidePet;
  }

  function show() {
    if (!state.mounted || !state.root) return GuidePet;
    state.hidden = false;
    state.root.classList.remove('gp-is-hidden');
    state.root.setAttribute('aria-hidden', 'false');
    scheduleLayout();
    return GuidePet;
  }

  function setMode(mode) {
    mode = normalizeMode(mode);
    if (state.mode === mode && state.root && state.root.getAttribute('data-gp-mode') === mode) return GuidePet;
    state.mode = mode;
    if (state.root) state.root.setAttribute('data-gp-mode', mode);
    if (state.figure) fillFigure();
    scheduleLayout();
    return GuidePet;
  }

  function getMode() {
    return state.mode;
  }

  function setCompact(on) {
    state.compact = !!on;
    if (state.compact && state.bubble) {
      state.bubble.classList.remove('gp-is-on');
      state.bubbleActions.hidden = true;
      state.bubbleActions.innerHTML = '';
    }
    scheduleLayout();
    return GuidePet;
  }

  function pointTo(target, y) {
    try {
      if (!state.mounted) return GuidePet;
      markTracking();
      if (typeof target === 'number' && typeof y === 'number' && isFinite(target) && isFinite(y)) {
        target = { x: target, y: y };
      }
      var resolved = resolveTarget(target);
      state.targetRect = rectFromResolved(resolved);
      layout();
    } catch (err) {
      state.targetRect = null;
      try { layout(); } catch (err2) { /* never throw */ }
    }
    return GuidePet;
  }

  function say(html, opts) {
    try {
      if (!state.mounted || !state.bubble) return GuidePet;
      opts = opts || {};
      if (state.compact && !opts.force) {
        state.bubble.classList.remove('gp-is-on');
        scheduleLayout();
        return GuidePet;
      }
      var actions = opts.actions || [];
      var hasText = html != null && String(html) !== '';
      var hasActions = actions && actions.length;
      setHtml(state.bubbleText, hasText ? html : '');
      state.bubbleActions.innerHTML = '';
      if (hasActions) {
        state.bubbleActions.hidden = false;
        var i;
        for (i = 0; i < actions.length; i++) {
          (function (action) {
            if (!action || !action.label) return;
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.textContent = action.label;
            btn.addEventListener('click', function (event) {
              event.stopPropagation();
              if (typeof action.onClick === 'function') action.onClick(event);
            });
            state.bubbleActions.appendChild(btn);
          })(actions[i]);
        }
        if (!state.bubbleActions.childNodes.length) state.bubbleActions.hidden = true;
      } else {
        state.bubbleActions.hidden = true;
      }
      if (hasText || (hasActions && state.bubbleActions.childNodes.length)) {
        state.bubble.classList.add('gp-is-on');
      } else {
        state.bubble.classList.remove('gp-is-on');
      }
      layout();
    } catch (err) { /* never throw */ }
    return GuidePet;
  }

  function hookHighlighted(element, step) {
    var target = element;
    if (!target && step) target = step.element;
    pointTo(target);
    if (!state.compact) {
      var pop = step && step.popover;
      var text = pop && (pop.description || pop.title) || '';
      if (text) say(text);
    }
  }

  function hookDestroyed() {
    pointTo(null);
  }

  function wrapHook(prev, fn) {
    return function () {
      var args = arguments;
      try { fn.apply(null, args); } catch (err) { /* ignore */ }
      if (typeof prev === 'function') return prev.apply(this, args);
    };
  }

  function attachToDriver(driverInstance, opts) {
    opts = opts || {};
    if (typeof opts.compact === 'boolean') setCompact(opts.compact);
    else setCompact(true);

    var hooks = {
      onHighlighted: function (element, step) { hookHighlighted(element, step); },
      onDestroyed: function () { hookDestroyed(); }
    };

    if (!driverInstance) return hooks;
    if (state.driverHooked === driverInstance) return driverInstance;

    var cfg = {};
    try {
      if (typeof driverInstance.getConfig === 'function') cfg = driverInstance.getConfig() || {};
    } catch (err) { cfg = {}; }

    try {
      if (typeof driverInstance.setConfig === 'function') {
        driverInstance.setConfig({
          onHighlighted: wrapHook(cfg.onHighlighted, hooks.onHighlighted),
          onDestroyed: wrapHook(cfg.onDestroyed, hooks.onDestroyed)
        });
        state.driverHooked = driverInstance;
      }
    } catch (err) { /* ignore */ }
    return driverInstance;
  }

  var GuidePet = {
    mount: mount,
    pointTo: pointTo,
    say: say,
    hide: hide,
    show: show,
    destroy: destroy,
    setMode: setMode,
    setCompact: setCompact,
    isMounted: isMounted,
    getMode: getMode,
    attachToDriver: attachToDriver
  };

  global.GuidePet = GuidePet;
  bindMotorLab();
})(typeof window !== 'undefined' ? window : this);
