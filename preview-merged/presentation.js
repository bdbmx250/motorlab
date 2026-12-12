/* ==========================================================================
   MotorLab Challenge Cup 3D Spatial Presentation Engine
   Bespoke Swiss Industrial Typography + Continuous Three.js Camera Flights
   + CAD Blueprint Elbow Callouts + One-Click Static Offline HTML/PDF Backup
   ========================================================================== */
(function (global) {
  const ML = global.MotorLab;
  const THREE = global.THREE;

  const ACTS = [
    {
      id: 'cover',
      badge: '01 / 09 — COVER',
      title: '看得见的电机学 · MotorLab',
      budget: '00:00 – 00:25 (25s)',
      machine: 'induction',
      fieldVisible: true,
      isolateField: false,
      explode: 0,
      ambience: 'cool',
      exposure: 0.78,
      dir: [0.68, 0.28, 0.76],
      distMul: 2.66,
      offsetX: -0.36,
      offsetY: 0.08,
      orbitSpeed: 0.16,
      inputs: { frequency: 50, voltage: 1.0, load: 16 },
      notes: '开场 25 秒：各位评委老师好！今天我们汇报的项目是 MotorLab——面向高校《电机学》的全三维实时耦合虚拟仿真实验平台。右侧并不是预渲染动画，而是浏览器里正在实时演算的 Three.js 三维剖切异步电机。'
    },
    {
      id: 'pain',
      badge: '02 / 09 — PROBLEM',
      title: '电机学教学的三道沟壑',
      budget: '00:25 – 00:55 (30s)',
      machine: 'induction',
      fieldVisible: true,
      isolateField: false,
      explode: 0.22,
      ambience: 'cool',
      exposure: 0.62,
      dir: [-0.52, 0.42, 0.84],
      distMul: 3.05,
      offsetX: -0.44,
      offsetY: 0.05,
      orbitSpeed: 0.08,
      inputs: { frequency: 45, voltage: 0.9, load: 14 },
      notes: '30 秒立意：《电机学》难在三道沟壑：磁场无形，静态矢量建立不起三维空间直觉；工况高危，弱磁飞车、堵转、失步无法在真实实验室亲验；知行割裂，结构、公式与实验曲线各自孤立。MotorLab 把一台真正算方程的电磁实验室装进零安装浏览器。'
    },
    {
      id: 'overview',
      badge: '03 / 09 — MACHINES',
      title: '四机一体 · 参数化三维体系',
      budget: '00:55 – 01:30 (35s)',
      machine: 'induction',
      fieldVisible: false,
      isolateField: false,
      explode: 0,
      ambience: 'warm',
      exposure: 0.82,
      dir: [0.64, 0.34, 0.74],
      distMul: 2.74,
      offsetX: -0.36,
      offsetY: 0.08,
      orbitSpeed: 0.2,
      inputs: { frequency: 50, voltage: 1.0, load: 18 },
      notes: '35 秒全景：平台统一覆盖变压器、直流、异步、同步四大核心教学电机，全代码参数化建模。现场点击左侧任意一行（演示点切变压器或直流电机），右侧真机热切换，旁边直接对照核心物理方程。'
    },
    {
      id: 'anatomy',
      badge: '04 / 09 — ANATOMY',
      title: '工业级实时剖解与空间工作台',
      budget: '01:30 – 02:05 (35s)',
      machine: 'dc',
      fieldVisible: false,
      isolateField: false,
      explode: 1,
      ambience: 'warm',
      exposure: 0.9,
      dir: [0.56, 0.34, 0.78],
      distMul: 2.98,
      offsetX: -0.36,
      offsetY: 0.09,
      orbitSpeed: 0.05,
      inputs: { armatureVoltage: 220, fieldCurrent: 1.1, loadTorque: 12 },
      callouts: [
        { partId: 'mainPole', idx: '01', label: '主磁极与励磁绕组', en: 'MAIN POLE & FIELD', dx: -44, dy: -66, shelf: 138 },
        { partId: 'armatureWinding', idx: '02', label: '电枢铁心与绕组', en: 'ARMATURE WINDING', dx: 36, dy: -82, shelf: 128 },
        { partId: 'commutator', idx: '03', label: '换向器（机械整流）', en: 'COMMUTATOR', dx: 46, dy: -36, shelf: 136 },
        { partId: 'brushes', idx: '04', label: '电刷组件', en: 'BRUSH ASSEMBLY', dx: 48, dy: 64, shelf: 112 }
      ],
      notes: '35 秒创新一：右侧直流电机已现场进入三维炸开剖解态，CAD 标尺实时追踪主磁极、电枢绕组、换向器与电刷。我们重构了 90% 舞台优先的空间悬浮工作台，支持等值参数反查三维部件和 Z 键纯净投屏。'
    },
    {
      id: 'mmf',
      badge: '05 / 09 — ROTATING FIELD',
      title: '3D / 2D 耦合旋转磁场',
      budget: '02:05 – 02:45 (40s)',
      machine: 'induction',
      fieldVisible: true,
      isolateField: false,
      explode: 0,
      ambience: 'cool',
      exposure: 0.78,
      dir: [0.08, 0.14, 1.0],
      distMul: 2.24,
      offsetX: 0.35,
      offsetY: 0.02,
      orbitSpeed: 0,
      inputs: { frequency: 50, voltage: 1.0, load: 18 },
      fieldDemo: { view: 'phases+sum', caseId: 'balanced', displayHz: 0.62, showLegacyHalo: false },
      notes: '40 秒创新二：镜头切入轴向气隙视角，左侧实时演绎 A/B/C 分相脉振与恒幅旋转合成磁场，右侧嵌入真 2D 气隙示波窗。现场一键切“缺 B 相椭圆”或“反相序反转”，磁场形态与波形帧级联动。'
    },
    {
      id: 'fvm',
      badge: '06 / 09 — 2D FVM SOLVER',
      title: '纯前端 2D 极坐标 FVM 静磁场求解',
      budget: '02:45 – 03:20 (35s)',
      machine: 'dc',
      fieldVisible: true,
      isolateField: true,
      explode: 0,
      ambience: 'cool',
      exposure: 0.82,
      dir: [1.0, 0.14, 0.2],
      distMul: 2.26,
      offsetX: 0.35,
      offsetY: 0.0,
      orbitSpeed: 0,
      inputs: { armatureVoltage: 220, fieldCurrent: 1.1, loadTorque: 26 },
      notes: '35 秒硬核壁垒：这不是贴图动画，而是我们在浏览器纯 JS 端自研的 32×72 极坐标有限体积静磁场求解器，计入 B-H 非线性饱和。切换空载与重载，能亲眼看到直流电枢反应使主磁路畸变、物理中性线逆转向偏离几何中性线。'
    },
    {
      id: 'telemetry',
      badge: '07 / 09 — TELEMETRY',
      title: '参数 · 曲线 · 公式同频',
      budget: '03:20 – 03:55 (35s)',
      machine: 'synchronous',
      fieldVisible: true,
      isolateField: false,
      explode: 0,
      ambience: 'cool',
      exposure: 0.8,
      dir: [0.3, 0.18, 0.94],
      distMul: 2.34,
      offsetX: 0.36,
      offsetY: 0.02,
      orbitSpeed: 0,
      inputs: { fieldCurrent: 1.35, loadTorque: 18, gridVoltage: 1.0 },
      fieldDemo: { view: 'phases+sum', caseId: 'balanced', displayHz: 0.58, showLegacyHalo: false },
      notes: '35 秒创新三：拖动金属导轨滑块改变同步电机负载，左侧三维功角 δ 实时张开，右侧 P–δ 功角曲线工作点同步攀升，下方代入式公式链毫秒刷新，打通“调参数 → 算公式 → 看曲线 → 观三维”的完整直觉。'
    },
    {
      id: 'pedagogy',
      badge: '08 / 09 — PEDAGOGY',
      title: '教学闭环与零门槛交付',
      budget: '03:55 – 04:35 (40s)',
      machine: 'transformer',
      fieldVisible: true,
      isolateField: false,
      explode: 0,
      ambience: 'warm',
      exposure: 0.82,
      dir: [0.62, 0.34, 0.72],
      distMul: 2.88,
      offsetX: 0.44,
      offsetY: 0.08,
      orbitSpeed: 0.14,
      inputs: { primaryVoltage: 10.0, load: 85, powerFactor: 0.88 },
      notes: '40 秒教学闭环与交付：背景为三相三柱变压器实时主磁通。全平台整合 17 项引导与课程实验、0 风险高危工况试错告警、双向电机设计打分与独立 HTML/PDF 报告，且纯前端单文件即可离线分发给每一位学生。'
    },
    {
      id: 'closing',
      badge: '09 / 09 — FINALE',
      title: '让抽象电磁场成为可见直觉',
      budget: '04:35 – 05:00 (25s)',
      machine: 'induction',
      fieldVisible: true,
      isolateField: false,
      explode: 0.14,
      ambience: 'warm',
      exposure: 0.8,
      dir: [0.56, 0.28, 0.8],
      distMul: 2.68,
      offsetX: -0.1,
      offsetY: -0.22,
      orbitSpeed: 0.2,
      inputs: { frequency: 50, voltage: 1.0, load: 18 },
      notes: '25 秒收尾：让抽象电磁场成为可见直觉，是 MotorLab 的全部初心。感谢各位评委老师聆听！接下来点击右下角即可直接无缝切入实时三维实验台，现场响应各位老师的任意提问。'
    }
  ];

  let stage = null;
  let currentAct = 0;
  let currentMachineId = null;
  let machine = null;
  let visual = null;
  let simState = null;
  let inputs = {};
  let params = {};
  let partsMap = new Map();

  let explodeCur = 0;
  let explodeTarget = 0;
  let fieldIsolated = false;
  let act5Scope = null;
  let act7ChartMode = 'pdelta';
  let userDragging = false;
  let userManualCamera = false;
  let orbitAngleOffset = 0;

  let camGoalPos = new THREE.Vector3(8, 5, 11);
  let camGoalTarget = new THREE.Vector3(0, 0, 0);
  let baseCamVec = new THREE.Vector3(8, 5, 11);
  let baseCenter = new THREE.Vector3(0, 0, 0);
  let baseRadius = 3;

  let particles = null;
  let lastNow = 0;
  let lastUiTick = 0;
  let timerSec = 0;
  let timerRunning = false;
  let timerInterval = 0;

  const $ = (id) => document.getElementById(id);

  function buildAmbientParticles() {
    const count = 130;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const cSilver = new THREE.Color('#9bb6cc');
    const cCopper = new THREE.Color('#de9650');
    for (let i = 0; i < count; i += 1) {
      const r = 4.6 + Math.random() * 14;
      const th = Math.random() * Math.PI * 2;
      pos[i * 3] = Math.cos(th) * r;
      pos[i * 3 + 1] = -2.2 + Math.random() * 8.4;
      pos[i * 3 + 2] = Math.sin(th) * r;
      const c = i % 4 === 0 ? cCopper : cSilver;
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.055,
      vertexColors: true,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    particles = new THREE.Points(geo, mat);
    stage.scene.add(particles);
  }

  function unloadMachine() {
    if (!visual) return;
    const root = visual.sceneRoot || visual.root;
    stage.scene.remove(root);
    ML.disposeObject(root);
    visual = null;
    simState = null;
    machine = null;
    currentMachineId = null;
    partsMap.clear();
    fieldIsolated = false;
  }

  function applyFieldIsolation(enable) {
    if (!visual || !machine) return;
    const want = !!(enable && machine.fieldContextParts && machine.fieldContextParts.length);
    if (want === fieldIsolated) return;
    fieldIsolated = want;
    const keep = new Set(machine.fieldContextParts || []);
    partsMap.forEach((p, id) => {
      p.group.visible = want ? keep.has(id) : true;
    });
    const rotX = Number(machine.fieldContextRotationX || 0);
    visual.root.rotation.x = want ? rotX : 0;
    visual.root.updateMatrixWorld(true);
  }

  function applyFieldVisibility(showField) {
    if (!visual) return;
    const vis = !!(showField && explodeTarget < 0.25);
    if (visual.extras && visual.extras.fieldGroup) visual.extras.fieldGroup.visible = vis;
    if (visual.extras && visual.extras.fieldObjects) {
      visual.extras.fieldObjects.forEach((obj) => { obj.visible = vis; });
    }
  }

  function writeExplode(amount) {
    partsMap.forEach((p) => {
      const base = p.basePos;
      const vec = p.spec.explode || [0, 0, 0];
      p.group.position.set(
        base.x + vec[0] * amount,
        base.y + vec[1] * amount,
        base.z + vec[2] * amount
      );
      if (p.explodeLeads) {
        const hide = amount > 0.1;
        p.explodeLeads.forEach((l) => { l.visible = !hide; });
      }
    });
  }

  function mountMachine(machineId, actCfg, snap) {
    const next = ML.machineMap.get(machineId);
    if (!next) return false;
    const needRebuild = currentMachineId !== machineId;
    if (needRebuild) {
      unloadMachine();
      machine = next;
      currentMachineId = machineId;

      const sceneRoot = new THREE.Group();
      sceneRoot.name = 'deck-' + machineId;
      stage.scene.add(sceneRoot);

      const context = {
        THREE, ML, Materials: ML.Materials, Charts: ML.Charts,
        stage, scene: stage.scene, machine
      };
      const built = machine.build(context) || {};
      const root = built.root || new THREE.Group();
      if (root.parent !== sceneRoot) sceneRoot.add(root);

      root.updateMatrixWorld(true);
      let box = new THREE.Box3().setFromObject(root);
      root.position.y += stage.floorY - box.min.y + 0.16;
      root.updateMatrixWorld(true);
      box = new THREE.Box3().setFromObject(root);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      baseCenter.copy(center);
      baseRadius = Math.max(1.4, size.length() * 0.5);

      if (stage.contactShadow) {
        stage.contactShadow.position.x = center.x;
        stage.contactShadow.position.z = center.z;
        const sc = Math.max(0.85, Math.min(3.1, Math.max(size.x, size.z) / 3.3));
        stage.contactShadow.scale.set(sc, sc, sc);
      }

      visual = { root, sceneRoot, groups: built.groups || {}, extras: built.extras || {}, machine, context };
      partsMap.clear();
      (machine.parts || []).forEach((spec) => {
        const group = built.groups && built.groups[spec.id];
        if (!group) return;
        const explodeLeads = [];
        group.traverse((obj) => {
          if (obj.isMesh) {
            obj.castShadow = obj.castShadow !== false;
            obj.receiveShadow = true;
            if (obj.userData && obj.userData.explodeHide) explodeLeads.push(obj);
          }
        });
        const anchor = new THREE.Object3D();
        if (spec.anchor) anchor.position.fromArray(spec.anchor);
        else {
          const b = new THREE.Box3().setFromObject(group);
          anchor.position.copy(b.getCenter(new THREE.Vector3())).sub(group.position);
        }
        group.add(anchor);
        partsMap.set(spec.id, { spec, group, basePos: group.position.clone(), anchor, explodeLeads });
      });

      params = {};
      (machine.params || []).forEach((p) => { params[p.id] = p.value; });
      inputs = {};
      (machine.controls || []).forEach((c) => { inputs[c.id] = c.value; });

      simState = machine.sim.create(machine);
      simState.params = Object.assign({}, params);
      if (machine.sim.onParams) machine.sim.onParams(simState, inputs, simState.params, visual);
      explodeCur = 0;
    }

    if (actCfg.inputs) Object.assign(inputs, actCfg.inputs);
    if (actCfg.fieldDemo) {
      simState.fieldDemo = Object.assign({ view: 'phases+sum', caseId: 'balanced', displayHz: 0.62, showLegacyHalo: false }, actCfg.fieldDemo);
    }
    if (machine.sim.onInput) machine.sim.onInput(simState, inputs, visual);

    for (let k = 0; k < 24; k += 1) {
      machine.sim.step(simState, 0.04, inputs, visual);
    }

    explodeTarget = Number(actCfg.explode || 0);
    if (snap) {
      explodeCur = explodeTarget;
      writeExplode(explodeCur);
    }
    stage.setExplodedLighting(explodeTarget > 0.35);
    applyFieldIsolation(!!actCfg.isolateField);
    applyFieldVisibility(!!actCfg.fieldVisible);
    if (machine.sim.animate) machine.sim.animate(simState, 0.016, inputs, visual);
    if (needRebuild && stage.renderer) stage.renderer.compile(stage.scene, stage.camera);
    return true;
  }

  function computeCameraGoal(actCfg) {
    const dir = new THREE.Vector3().fromArray(actCfg.dir || [0.6, 0.32, 0.76]).normalize();
    const dist = baseRadius * (actCfg.distMul || 2.5);
    const look = baseCenter.clone();
    if (actCfg.offsetY) look.y += baseRadius * actCfg.offsetY;

    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(up, dir).normalize();
    if (actCfg.offsetX) look.addScaledVector(right, baseRadius * actCfg.offsetX);

    const pos = look.clone().addScaledVector(dir, dist);
    baseCamVec.copy(pos).sub(look);
    camGoalTarget.copy(look);
    camGoalPos.copy(pos);
  }

  function applyStageMood(actCfg) {
    stage.setAmbience(actCfg.ambience === 'warm' ? 'warm' : 'cool');
    stage.renderer.toneMappingExposure = actCfg.exposure || 0.78;
    stage.applyLighting();
    if (stage.renderer) stage.renderer.toneMappingExposure = actCfg.exposure || 0.78;
  }

  let shutterTimer = 0;

  function goToAct(index, opts) {
    const o = opts || {};
    const targetIdx = ML.clamp(index, 0, ACTS.length - 1);
    const act = ACTS[targetIdx];
    const switchingMachine = currentMachineId && currentMachineId !== act.machine;

    currentAct = targetIdx;
    userManualCamera = false;
    orbitAngleOffset = 0;
    document.body.setAttribute('data-act', String(targetIdx));

    if (targetIdx > 0 && !timerRunning && timerSec === 0 && !o.silent) {
      startTimer();
    }

    const doMount = () => {
      mountMachine(act.machine, act, !!o.snap);
      applyStageMood(act);
      computeCameraGoal(act);
      if (o.snap) {
        stage.camera.position.copy(camGoalPos);
        stage.controls.target.copy(camGoalTarget);
        stage.controls.update();
      }
      syncActWidgets(act);
    };

    if (switchingMachine && !o.snap) {
      const shutter = $('deckShutter');
      clearTimeout(shutterTimer);
      if (shutter) shutter.classList.add('is-flash');
      shutterTimer = setTimeout(() => {
        doMount();
        setTimeout(() => { if (shutter) shutter.classList.remove('is-flash'); }, 90);
      }, 95);
    } else {
      doMount();
    }

    document.querySelectorAll('.slide').forEach((sec) => {
      sec.classList.toggle('is-active', Number(sec.dataset.slide) === targetIdx);
    });
    const badge = $('tbActBadge');
    if (badge) badge.textContent = act.badge;
    const navCur = $('navCur');
    if (navCur) navCur.textContent = String(targetIdx + 1).padStart(2, '0');
    const beam = $('progressBeam');
    if (beam) beam.style.width = (((targetIdx + 1) / ACTS.length) * 100).toFixed(2) + '%';
    document.querySelectorAll('.ov-item').forEach((b, idx) => b.classList.toggle('is-active', idx === targetIdx));

    const nBudget = $('notesBudget');
    const nBody = $('notesBody');
    if (nBudget) nBudget.textContent = '建议节奏 ' + act.budget;
    if (nBody) nBody.textContent = act.notes;
  }

  function syncActWidgets(act) {
    if (act.id === 'overview') {
      document.querySelectorAll('#act3MachineCards [data-demo-machine]').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.demoMachine === currentMachineId);
      });
    }
    rebuildCalloutPins(act);

    if (act.id === 'mmf') {
      const bay = $('act5ScopeMount');
      if (bay && ML.FieldPanel && !act5Scope) {
        act5Scope = ML.FieldPanel.create(bay);
        act5Scope.el.classList.add('is-tall');
      }
      if (act5Scope) {
        act5Scope.setVisible(true);
        if (visual && visual.extras && visual.extras.panelData) act5Scope.draw(visual.extras.panelData);
      }
    }

    if (act.id === 'fvm') updateAct6Readout();

    if (act.id === 'telemetry') {
      const slider = $('act7LoadSlider');
      if (slider) slider.value = String(inputs.loadTorque === undefined ? 18 : inputs.loadTorque);
      updateAct7Telemetry(true);
    }
  }

  /* Precision CAD Blueprint L-Shaped Elbow Callouts */
  function rebuildCalloutPins(act) {
    const svg = $('calloutSvg');
    const host = $('calloutPins');
    if (!svg || !host) return;
    svg.innerHTML = '';
    host.innerHTML = '';
    if (!act.callouts) return;
    act.callouts.forEach((c, idx) => {
      const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      poly.id = 'cl-poly-' + idx;
      const ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      ring.id = 'cl-ring-' + idx;
      ring.setAttribute('class', 'cad-ring');
      ring.setAttribute('r', '6');
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.id = 'cl-dot-' + idx;
      dot.setAttribute('class', 'cad-dot');
      dot.setAttribute('r', '2.4');
      svg.appendChild(poly);
      svg.appendChild(ring);
      svg.appendChild(dot);

      const lbl = document.createElement('div');
      lbl.className = 'cad-label';
      lbl.id = 'cl-pin-' + idx;
      lbl.innerHTML =
        `<div class="cad-label-top"><i>${c.idx}</i><b>${c.label}</b></div>` +
        `<span class="cad-label-sub">${c.en || ''}</span>`;
      host.appendChild(lbl);
    });
  }

  const tmpProj = new THREE.Vector3();
  function updateCalloutPins() {
    const act = ACTS[currentAct];
    if (!act || !act.callouts || !visual) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    act.callouts.forEach((c, idx) => {
      const part = partsMap.get(c.partId);
      const poly = document.getElementById('cl-poly-' + idx);
      const ring = document.getElementById('cl-ring-' + idx);
      const dot = document.getElementById('cl-dot-' + idx);
      const lbl = document.getElementById('cl-pin-' + idx);
      if (!part || !poly || !ring || !dot || !lbl) return;

      part.anchor.getWorldPosition(tmpProj);
      tmpProj.project(stage.camera);
      const ax = ML.clamp((tmpProj.x * 0.5 + 0.5) * w, w * 0.42, w - 36);
      const ay = ML.clamp((-tmpProj.y * 0.5 + 0.5) * h, 88, h - 74);

      const shelf = c.shelf || 130;
      const ex = ML.clamp(ax + c.dx, w * 0.44, w - shelf - 32);
      const ey = ML.clamp(ay + c.dy, 108, h - 92);
      const sx = ex + shelf;

      poly.setAttribute('points', `${ax.toFixed(1)},${ay.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)} ${sx.toFixed(1)},${ey.toFixed(1)}`);
      ring.setAttribute('cx', ax.toFixed(1));
      ring.setAttribute('cy', ay.toFixed(1));
      dot.setAttribute('cx', ax.toFixed(1));
      dot.setAttribute('cy', ay.toFixed(1));

      lbl.style.left = ex.toFixed(1) + 'px';
      lbl.style.top = ey.toFixed(1) + 'px';
    });
  }

  function updateAct6Readout() {
    const el = $('act6NeutralAngle');
    if (!el || !visual || !visual.extras) return;
    const pd = visual.extras.panelData;
    const shift = pd && pd.solved && Number.isFinite(pd.solved.neutralShiftDeg)
      ? Math.abs(pd.solved.neutralShiftDeg)
      : (Number(inputs.loadTorque || 0) * 0.52);
    el.textContent = shift < 0.5 ? '0.0°' : ('−' + shift.toFixed(1) + '°');
  }

  function updateAct7Telemetry(forceResize) {
    if (!machine || machine.id !== 'synchronous' || !simState) return;
    const ro = machine.sim.readout(simState, inputs) || {};
    const m = ro.metrics || {};
    const valEl = $('act7LoadVal');
    if (valEl) valEl.textContent = Number(inputs.loadTorque || 0).toFixed(1) + ' N·m';
    const dEl = $('act7Delta');
    if (dEl) dEl.textContent = Number.isFinite(m.delta) ? Number(m.delta).toFixed(1) + '°' : '—';
    const iEl = $('act7Current');
    if (iEl) iEl.textContent = Number.isFinite(m.current) ? Number(m.current).toFixed(2) + ' A' : '—';
    const pfEl = $('act7Pf');
    if (pfEl) pfEl.textContent = Number.isFinite(m.pf) ? Number(m.pf).toFixed(3) : '—';

    const canvas = $('act7ChartCanvas');
    if (canvas && ML.Charts) {
      const prep = ML.Charts.prepare(canvas, !!forceResize);
      ML.Charts.clear(prep.ctx, prep.w, prep.h);
      machine.sim.drawChart(act7ChartMode, prep.ctx, prep.w, prep.h, simState, inputs, visual);
    }

    const chainEl = $('act7ChainList');
    if (chainEl && ML.formulaChain) {
      const ch = ML.formulaChain('synchronous', inputs, ro, params);
      const steps = ((ch && ch.steps) || []).slice(0, 4);
      chainEl.innerHTML = steps.map((s) => (
        `<div class="fl-cell"><span>${s.tag} · ${s.formula}</span><b>${s.value}</b></div>`
      )).join('');
    }
  }

  /* ---------------- Defense Timer ---------------- */
  function paintTimer() {
    const el = $('tbTimerText');
    const btn = $('tbTimer');
    if (!el || !btn) return;
    const mm = String(Math.floor(timerSec / 60)).padStart(2, '0');
    const ss = String(timerSec % 60).padStart(2, '0');
    el.textContent = `${mm}:${ss} / 05:00`;
    btn.classList.toggle('is-running', timerRunning && timerSec <= 300);
    btn.classList.toggle('is-overtime', timerSec > 300);
  }
  function startTimer() {
    if (timerRunning) return;
    timerRunning = true;
    timerInterval = setInterval(() => { timerSec += 1; paintTimer(); }, 1000);
    paintTimer();
  }
  function toggleTimer() {
    if (timerRunning) { timerRunning = false; clearInterval(timerInterval); paintTimer(); }
    else startTimer();
  }
  function resetTimer() {
    timerRunning = false; clearInterval(timerInterval); timerSec = 0; paintTimer();
  }

  function setModal(id, open) {
    const el = $(id);
    if (!el) return;
    el.classList.toggle('is-open', !!open);
    el.setAttribute('aria-hidden', open ? 'false' : 'true');
  }
  function closeAllModals() {
    setModal('overviewModal', false);
    setModal('backupModal', false);
  }

  /* ---------------- Static Backup & 16:9 PDF Exporter ---------------- */
  async function captureAllActsForBackup() {
    const wrap = $('backupProgressWrap');
    const fill = $('backupBarFill');
    const txt = $('backupStatusText');
    if (wrap) wrap.hidden = false;

    const savedAct = currentAct;
    const snapshots = [];

    for (let i = 0; i < ACTS.length; i += 1) {
      if (fill) fill.style.width = Math.round(((i + 1) / ACTS.length) * 100) + '%';
      if (txt) txt.textContent = `RENDERING ACT ${String(i + 1).padStart(2, '0')} / 0${ACTS.length}…`;

      goToAct(i, { snap: true, silent: true });
      for (let f = 0; f < 4; f += 1) {
        if (machine && simState) {
          machine.sim.step(simState, 0.025, inputs, visual);
          if (machine.sim.animate) machine.sim.animate(simState, 0.025, inputs, visual);
        }
      }
      if (i === 3) updateCalloutPins();
      if (i === 4 && act5Scope && visual && visual.extras && visual.extras.panelData) act5Scope.draw(visual.extras.panelData);
      if (i === 5) updateAct6Readout();
      if (i === 6) updateAct7Telemetry(true);

      stage.update(0.016, performance.now() / 1000);
      stage.render();

      const bgPng = stage.canvas.toDataURL('image/png');
      let scopePng = null;
      let chartPng = null;
      let calloutsHtml = '';
      if (i === 3) {
        calloutsHtml =
          `<svg class="callout-svg" style="opacity:1" viewBox="0 0 ${window.innerWidth} ${window.innerHeight}" preserveAspectRatio="none">${$('calloutSvg').innerHTML}</svg>` +
          `<div class="callout-pins" style="opacity:1">${$('calloutPins').innerHTML}</div>`;
      }
      if (i === 4 && act5Scope) {
        const sc = act5Scope.el.querySelector('canvas');
        if (sc) scopePng = sc.toDataURL('image/png');
      }
      if (i === 6) {
        const cc = $('act7ChartCanvas');
        if (cc) chartPng = cc.toDataURL('image/png');
      }

      const slideEl = document.querySelector(`.slide[data-slide="${i}"]`);
      const clone = slideEl.cloneNode(true);
      clone.classList.add('is-active');
      if (scopePng) {
        const bay = clone.querySelector('#act5ScopeMount');
        if (bay) bay.innerHTML = `<img class="print-scope-img" src="${scopePng}" alt="2D 气隙示波" />`;
      }
      if (chartPng) {
        const cw = clone.querySelector('.lc-canvas-wrap');
        if (cw) cw.innerHTML = `<img class="print-chart-img" src="${chartPng}" alt="实时特性曲线" />`;
      }
      snapshots.push({ index: i, act: ACTS[i], bgPng, calloutsHtml, slideHtml: clone.outerHTML });
      await new Promise((r) => setTimeout(r, 35));
    }

    goToAct(savedAct, { snap: true, silent: true });
    if (txt) txt.textContent = 'ALL 09 STATIC ACTS READY.';
    return snapshots;
  }

  function extractPresentationCss() {
    try {
      for (const sheet of Array.from(document.styleSheets)) {
        if (sheet.href && sheet.href.includes('presentation.css')) {
          return Array.from(sheet.cssRules).map((r) => r.cssText).join('\n');
        }
      }
    } catch (e) {}
    return '';
  }

  async function exportStandaloneStaticHtml() {
    const snaps = await captureAllActsForBackup();
    const css = extractPresentationCss();
    const pagesHtml = snaps.map((s, idx) => (
      `<section class="st-slide${idx === 0 ? ' is-active' : ''}" data-st="${idx}" data-act="${idx}">` +
        `<img class="st-bg" src="${s.bgPng}" alt="${s.act.title}" />` +
        `<div class="deck-vignette"></div>` +
        `<div class="vf-marks"><i class="vf-tl"></i><i class="vf-tr"></i><i class="vf-bl"></i><i class="vf-br"></i></div>` +
        s.calloutsHtml +
        s.slideHtml +
      `</section>`
    )).join('\n');

    const doc = `<!DOCTYPE html>
<html lang="zh-CN" data-theme="dark">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>MotorLab · 挑战杯项目汇报（离线静态备份）</title>
<style>
${css}
.st-wrap{position:fixed;inset:0;background:#05080c;overflow:hidden}
.st-slide{position:absolute;inset:0;opacity:0;visibility:hidden;transition:opacity .4s cubic-bezier(.22,1,.36,1),visibility 0s linear .4s}
.st-slide.is-active{opacity:1;visibility:visible;transition:opacity .45s cubic-bezier(.22,1,.36,1),visibility 0s}
.st-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.st-slide .slide{position:absolute;inset:0;opacity:1;visibility:visible;pointer-events:auto}
.st-slide .stg-1,.st-slide .stg-2,.st-slide .stg-3,.st-slide .stg-4,.st-slide .stg-5{opacity:1;transform:none}
.st-slide .ed-actions,.st-slide .underline-tabs,.st-slide #closingBackupBtn{display:none}
.st-hud{position:fixed;right:40px;bottom:24px;z-index:50;display:inline-flex;align-items:center;gap:12px;font-family:Consolas,monospace;font-size:12px;color:#b9c5d1}
.st-hud button{padding:6px 12px;border:1px solid rgba(255,255,255,.22);background:rgba(5,8,12,.76);color:#f4f6f8;cursor:pointer}
.st-hud button:hover{border-color:#de9650;color:#f0b172}
@media print{
  .st-wrap{position:static;overflow:visible}
  .st-hud,.progress-rail{display:none!important}
  .st-slide{position:relative!important;width:16in;height:9in;opacity:1!important;visibility:visible!important;page-break-after:always;break-after:page;overflow:hidden}
  .st-slide:last-child{page-break-after:auto}
}
</style>
</head>
<body>
<div class="st-wrap">${pagesHtml}</div>
<div class="st-hud">
  <button type="button" onclick="go(cur-1)">←</button>
  <span id="pg">01 / 09</span>
  <button type="button" onclick="go(cur+1)">→</button>
  <button type="button" onclick="window.print()">PDF</button>
</div>
<div class="progress-rail"><i id="beam" style="width:11.11%"></i></div>
<script>
var slides=[].slice.call(document.querySelectorAll('.st-slide')),cur=0;
function go(n){cur=Math.max(0,Math.min(slides.length-1,n));slides.forEach(function(s,i){s.classList.toggle('is-active',i===cur)});document.getElementById('pg').textContent=String(cur+1).padStart(2,'0')+' / 0'+slides.length;document.getElementById('beam').style.width=((cur+1)/slides.length*100)+'%';}
window.addEventListener('keydown',function(e){if(['ArrowRight','ArrowDown','Space','PageDown',' '].includes(e.key)||e.code==='Space'){e.preventDefault();go(cur+1);}else if(['ArrowLeft','ArrowUp','PageUp'].includes(e.key)){e.preventDefault();go(cur-1);}else if(e.key==='f'||e.key==='F'){if(!document.fullscreenElement)document.documentElement.requestFullscreen();else document.exitFullscreen();}});
</script>
</body>
</html>`;

    const blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'MotorLab-挑战杯汇报-静态备份.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  async function printStaticPdf() {
    const snaps = await captureAllActsForBackup();
    const deck = $('printDeck');
    if (!deck) return;
    deck.innerHTML = snaps.map((s) => (
      `<div class="print-page" data-act="${s.index}">` +
        `<img class="print-bg" src="${s.bgPng}" alt="${s.act.title}" />` +
        `<div class="deck-vignette"></div>` +
        `<div class="vf-marks"><i class="vf-tl"></i><i class="vf-tr"></i><i class="vf-bl"></i><i class="vf-br"></i></div>` +
        s.calloutsHtml +
        s.slideHtml +
      `</div>`
    )).join('');
    closeAllModals();
    setTimeout(() => window.print(), 180);
  }

  /* ---------------- Animation Loop ---------------- */
  function tick(now) {
    requestAnimationFrame(tick);
    const dt = lastNow ? Math.min((now - lastNow) / 1000, 0.05) : 0.016;
    lastNow = now;
    const act = ACTS[currentAct];

    if (machine && simState && visual) {
      machine.sim.step(simState, dt, inputs, visual);
      if (machine.sim.animate) machine.sim.animate(simState, dt, inputs, visual);
      if (Math.abs(explodeTarget - explodeCur) > 0.001) {
        explodeCur += (explodeTarget - explodeCur) * Math.min(1, dt * 5.2);
        writeExplode(explodeCur);
      }
      if (act.id === 'mmf' && act5Scope && visual.extras && visual.extras.panelData) {
        act5Scope.draw(visual.extras.panelData);
      }
    }

    if (!userDragging && !userManualCamera) {
      const k = 1 - Math.exp(-dt * 4.4);
      if (act.orbitSpeed) {
        orbitAngleOffset += dt * act.orbitSpeed;
        const rotated = baseCamVec.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(orbitAngleOffset) * 0.22);
        camGoalPos.copy(camGoalTarget).add(rotated);
      }
      stage.camera.position.lerp(camGoalPos, k);
      stage.controls.target.lerp(camGoalTarget, k);
    }

    if (particles) particles.rotation.y += dt * 0.02;

    stage.update(dt, now / 1000);
    stage.render();

    if (act.id === 'anatomy') updateCalloutPins();
    if (now - lastUiTick > 110) {
      lastUiTick = now;
      if (act.id === 'fvm') updateAct6Readout();
      if (act.id === 'telemetry') updateAct7Telemetry(false);
    }
  }

  function bindUI() {
    const gridEl = $('overviewGrid');
    if (gridEl) {
      gridEl.innerHTML = ACTS.map((a, idx) => (
        `<button type="button" class="ov-item${idx === 0 ? ' is-active' : ''}" data-jump="${idx}">` +
          `<span>${a.badge}</span><b>${a.title}</b><small>${a.budget}</small>` +
        `</button>`
      )).join('');
      gridEl.addEventListener('click', (e) => {
        const b = e.target.closest('[data-jump]');
        if (b) { closeAllModals(); goToAct(Number(b.dataset.jump)); }
      });
    }

    $('btnPrev').addEventListener('click', () => goToAct(currentAct - 1));
    $('btnNext').addEventListener('click', () => goToAct(currentAct + 1));
    $('btnOverview').addEventListener('click', () => setModal('overviewModal', true));
    $('btnBackup').addEventListener('click', () => setModal('backupModal', true));
    $('closingBackupBtn').addEventListener('click', () => setModal('backupModal', true));
    $('doExportStaticHtml').addEventListener('click', () => exportStandaloneStaticHtml());
    $('doPrintPdf').addEventListener('click', () => printStaticPdf());

    const notesDrawer = $('notesDrawer');
    const toggleNotes = () => {
      const on = !notesDrawer.classList.contains('is-open');
      notesDrawer.classList.toggle('is-open', on);
      notesDrawer.setAttribute('aria-hidden', on ? 'false' : 'true');
    };
    $('btnNotes').addEventListener('click', toggleNotes);
    $('notesClose').addEventListener('click', toggleNotes);

    $('btnFullscreen').addEventListener('click', () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
      else document.exitFullscreen().catch(() => {});
    });

    const timerBtn = $('tbTimer');
    timerBtn.addEventListener('click', toggleTimer);
    timerBtn.addEventListener('dblclick', resetTimer);

    document.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', closeAllModals);
    });

    const mCards = $('act3MachineCards');
    if (mCards) {
      mCards.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-demo-machine]');
        if (!btn) return;
        const id = btn.dataset.demoMachine;
        ACTS[2].machine = id;
        const shutter = $('deckShutter');
        if (shutter) shutter.classList.add('is-flash');
        setTimeout(() => {
          mountMachine(id, ACTS[2], true);
          computeCameraGoal(ACTS[2]);
          mCards.querySelectorAll('[data-demo-machine]').forEach((b) => b.classList.toggle('is-active', b === btn));
          setTimeout(() => { if (shutter) shutter.classList.remove('is-flash'); }, 90);
        }, 90);
      });
    }

    const expBtn = $('act4ExplodeToggle');
    if (expBtn) {
      expBtn.addEventListener('click', () => {
        explodeTarget = explodeTarget > 0.5 ? 0 : 1;
        stage.setExplodedLighting(explodeTarget > 0.35);
      });
    }

    const caseBar = $('act5CaseBar');
    if (caseBar) {
      caseBar.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-field-case]');
        if (!btn || !simState) return;
        simState.fieldDemo = Object.assign(simState.fieldDemo || {}, { caseId: btn.dataset.fieldCase, view: 'phases+sum' });
        caseBar.querySelectorAll('[data-field-case]').forEach((b) => b.classList.toggle('is-active', b === btn));
      });
    }

    const loadBar = $('act6LoadBar');
    if (loadBar) {
      loadBar.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-dc-load]');
        if (!btn || !machine || machine.id !== 'dc') return;
        inputs.loadTorque = Number(btn.dataset.dcLoad);
        if (machine.sim.onInput) machine.sim.onInput(simState, inputs, visual);
        for (let k = 0; k < 24; k += 1) machine.sim.step(simState, 0.04, inputs, visual);
        if (machine.sim.animate) machine.sim.animate(simState, 0.016, inputs, visual);
        updateAct6Readout();
        loadBar.querySelectorAll('[data-dc-load]').forEach((b) => b.classList.toggle('is-active', b === btn));
      });
    }

    const syncSlider = $('act7LoadSlider');
    if (syncSlider) {
      syncSlider.addEventListener('input', () => {
        if (!machine || machine.id !== 'synchronous') return;
        inputs.loadTorque = Number(syncSlider.value);
        if (machine.sim.onInput) machine.sim.onInput(simState, inputs, visual);
        for (let k = 0; k < 12; k += 1) machine.sim.step(simState, 0.04, inputs, visual);
        updateAct7Telemetry(false);
      });
    }
    const chartTabs = $('act7ChartTabs');
    if (chartTabs) {
      chartTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-sync-chart]');
        if (!btn) return;
        act7ChartMode = btn.dataset.syncChart;
        chartTabs.querySelectorAll('[data-sync-chart]').forEach((b) => b.classList.toggle('is-active', b === btn));
        updateAct7Telemetry(true);
      });
    }

    window.addEventListener('keydown', (e) => {
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      const modalOpen = !!document.querySelector('.deck-modal.is-open');
      if (e.key === 'Escape') {
        if (modalOpen) { closeAllModals(); return; }
        if (notesDrawer.classList.contains('is-open')) { toggleNotes(); return; }
        return;
      }
      if (modalOpen) return;

      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown' || e.code === 'Space') {
        e.preventDefault(); goToAct(currentAct + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault(); goToAct(currentAct - 1);
      } else if (e.key >= '1' && e.key <= '9') {
        goToAct(Number(e.key) - 1);
      } else if (e.key === 'g' || e.key === 'G') {
        setModal('overviewModal', true);
      } else if (e.key === 'n' || e.key === 'N') {
        toggleNotes();
      } else if (e.key === 'b' || e.key === 'B') {
        setModal('backupModal', true);
      } else if (e.key === 'f' || e.key === 'F') {
        if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
        else document.exitFullscreen().catch(() => {});
      } else if (e.key === 'r' || e.key === 'R') {
        userManualCamera = false;
        computeCameraGoal(ACTS[currentAct]);
      }
    });

    window.addEventListener('resize', () => {
      if (stage) stage.resize();
      computeCameraGoal(ACTS[currentAct]);
      if (ACTS[currentAct].id === 'telemetry') updateAct7Telemetry(true);
    });
  }

  function init() {
    if (ML.Theme) ML.Theme.apply('dark', { silent: true });
    if (ML.Charts && ML.Charts.setTheme) ML.Charts.setTheme('dark');

    stage = new ML.Stage($('deckCanvas'));
    ML.activeStage = stage;
    stage.applyTheme('dark');
    buildAmbientParticles();

    stage.controls.addEventListener('start', () => { userDragging = true; userManualCamera = true; });
    stage.controls.addEventListener('end', () => { userDragging = false; });

    bindUI();
    paintTimer();
    goToAct(0, { snap: true, silent: true });
    requestAnimationFrame(tick);

    global.__MOTORLAB_DECK__ = {
      goToAct,
      captureAllActsForBackup,
      exportStandaloneStaticHtml,
      acts: ACTS
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
