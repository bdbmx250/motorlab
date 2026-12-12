/* ==========================================================================
   MotorLab · 首页封面 · 真实 3D（复用实验台模型，呈现运行状态）
   失败时保留静态图，不白屏
   ========================================================================== */
(function () {
  'use strict';
  var script = document.currentScript || document.querySelector('script[src*="home3d.js"]');
  var base = script && script.src ? script.src.replace(/home3d\.js(\?.*)?$/, '') : 'features/ui/home/';
  var root = base + '../../../';
  var booted = false, views = {}, current = 'dc', api = null;

  function load(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.async = false;
      s.onload = function () { res(); };
      s.onerror = function () { rej(new Error(src)); };
      document.head.appendChild(s);
    });
  }

  function axisOf(box3) {
    var s = box3.getSize(new THREE.Vector3());
    if (s.x >= s.y && s.x >= s.z) return 'x';
    if (s.y >= s.x && s.y >= s.z) return 'y';
    return 'z';
  }

  function boot() {
    var holder = document.querySelector('.ml-hero-machine');
    if (!holder || booted) return;
    booted = true;

    var chain = [root + 'vendor/three.min.js', root + 'core/utils.js', root + 'core/materials.js']
      .concat(['transformer', 'dc', 'induction', 'synchronous'].map(function (id) { return root + 'machines/' + id + '.js'; }));

    chain.reduce(function (p, src) { return p.then(function () { return load(src); }); }, Promise.resolve())
      .then(function () {
        var ML = window.MotorLab, T = window.THREE;
        if (!ML || !T || !ML.machines) throw new Error('engine');

        var reg = {};
        (ML.machines || []).forEach(function (m) { if (m && m.id) reg[m.id] = m; });

        var canvas = document.createElement('canvas');
        canvas.className = 'ml-hero-3d';
        holder.appendChild(canvas);

        var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
        if (T.SRGBColorSpace && renderer.outputColorSpace !== undefined) renderer.outputColorSpace = T.SRGBColorSpace;

        var scene = new T.Scene();
        scene.add(new T.HemisphereLight(0xffffff, 0x334455, 1.15));
        var key = new T.DirectionalLight(0xfff2e0, 1.45); key.position.set(3, 5, 4); scene.add(key);
        var rim = new T.DirectionalLight(0x88ccdd, 0.85); rim.position.set(-4, 2, -3); scene.add(rim);

        var camera = new T.PerspectiveCamera(30, 1, 0.1, 200);
        var groups = {};

        function buildOne(id) {
          if (groups[id]) return groups[id];
          var m = reg[id];
          if (!m || !m.build) return null;
          var built;
          try { built = m.build({}); } catch (e) { return null; }
          var rootObj = built && built.root ? built.root : built;
          if (!rootObj) return null;
          rootObj.visible = false;
          scene.add(rootObj);

          // 转子 = 所有会跟着转的部件（电枢铁心/绕组/换向器/转轴）
          var rotorParts = [];
          if (built.groups) {
            Object.keys(built.groups).forEach(function (k) {
              if (/rotor|armature|commutator|shaft|转子|电枢|换向器|转轴/i.test(k)) rotorParts.push(built.groups[k]);
            });
          }
          var axis = 'y';
          if (rotorParts.length) {
            try {
              var b3 = new T.Box3();
              rotorParts.forEach(function (p) { b3.expandByObject(p); });
              axis = axisOf(b3);
            } catch (e) {}
          }

          // 首页专属：去掉异步机上那一圈彩色圆点（它们是 Sprite 标记，实验台不受影响）
          if (id === 'induction') {
            var dots = 0;
            rootObj.traverse(function (o) {
              if (o.isSprite) { o.visible = false; dots++; }
            });
            if (window.console) console.log('[hero3d] sprites hidden:', dots);
          }

          groups[id] = { obj: rootObj, parts: rotorParts, axis: axis };
          return groups[id];
        }

        function frameCamera(obj) {
          var box = new T.Box3().setFromObject(obj);
          if (!isFinite(box.min.x)) return;
          var size = box.getSize(new T.Vector3());
          var center = box.getCenter(new T.Vector3());
          var radius = Math.max(size.x, size.y, size.z) * 0.62;
          var dist = radius / Math.tan((camera.fov * Math.PI / 180) / 2) * 1.02;
          camera.position.set(center.x + dist * 0.62, center.y + dist * 0.26, center.z + dist * 0.78);
          camera.near = dist / 100; camera.far = dist * 14;
          camera.lookAt(center);
          camera.updateProjectionMatrix();
        }

        function show(id) {
          if (!groups[id]) buildOne(id);
          Object.keys(groups).forEach(function (k) { groups[k].obj.visible = (k === id); });
          if (groups[id]) frameCamera(groups[id].obj);
          current = id;
        }

        // 先建当前机型（默认直流）
        show(current);
        holder.classList.add('has-3d');

        /* ---- 手动拖拽旋转 ---- */
        var drag = null;
        canvas.style.cursor = 'grab';
        canvas.style.touchAction = 'none';
        canvas.addEventListener('pointerdown', function (e) {
          drag = { x: e.clientX, y: e.clientY, base: 0 };
          var g = groups[current];
          if (g) drag.base = g.obj.rotation.y;
          canvas.setPointerCapture(e.pointerId);
          canvas.style.cursor = 'grabbing';
          e.preventDefault();
        });
        canvas.addEventListener('pointermove', function (e) {
          if (!drag) return;
          var g = groups[current];
          if (!g) return;
          var dx = e.clientX - drag.x;
          var dy = e.clientY - drag.y;
          g.touched = true;
          g.obj.rotation.y = drag.base + dx * 0.008;
          g.tiltY = Math.max(-0.5, Math.min(0.5, (g.tiltY || 0) + dy * 0.004));
          e.preventDefault();
        });
        function endDrag(e) {
          if (!drag) return;
          drag = null;
          canvas.style.cursor = 'grab';
          try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
        }
        canvas.addEventListener('pointerup', endDrag);
        canvas.addEventListener('pointercancel', endDrag);

        function resize() {
          var w = holder.clientWidth, h = holder.clientHeight;
          if (!w || !h) return;
          renderer.setSize(w, h, false);
          canvas.width = Math.round(w * Math.min(window.devicePixelRatio || 1, 1.75));
          canvas.height = Math.round(h * Math.min(window.devicePixelRatio || 1, 1.75));
          canvas.style.width = w + 'px';
          canvas.style.height = h + 'px';
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        }
        resize();
        window.addEventListener('resize', resize);

        var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        var last = performance.now(), visible = true;

        function frame(now) {
          var dt = Math.min(0.05, (now - last) / 1000);
          last = now;
          var g = groups[current];
          if (g && visible && !reduce) {
            // 转子持续转动 = 运行状态
            if (g.parts.length) {
              for (var pi = 0; pi < g.parts.length; pi++) {
                g.parts[pi].rotation[g.axis] += dt * 3.2;
              }
            }
            // 没拖过 → 极慢摆动；拖过 → 保持用户角度
            if (!g.touched) g.obj.rotation.y = Math.sin(now / 5200) * 0.18;
            if (g.tiltY) g.obj.rotation.x = g.tiltY * 0.35;
            renderer.render(scene, camera);
          } else if (visible) {
            renderer.render(scene, camera);
          }
          requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);

        var io = new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }, { threshold: 0 });
        io.observe(holder);

        api = { show: show };
        window.__mlHero3D = api;
        // 若轮播已经切过，同步一次
        var on = document.querySelector('.ml-pick.is-on');
        if (on) {
          var i = Number(on.getAttribute('data-i'));
          var ids = ['transformer', 'dc', 'induction', 'synchronous'];
          if (ids[i]) show(ids[i]);
        }
      })
      .catch(function (e) { if (window.console) console.warn('[hero3d] fallback:', e && e.message); });
  }

  function wait() {
    if (document.querySelector('.ml-hero-machine')) { setTimeout(boot, 600); return; }
    var n = 0;
    var t = setInterval(function () {
      if (document.querySelector('.ml-hero-machine') || ++n > 40) { clearInterval(t); if (n <= 40) setTimeout(boot, 600); }
    }, 120);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wait);
  else wait();
})();
