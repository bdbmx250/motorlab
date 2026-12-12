/* ==========================================================================
   MotorLab Challenge Cup 3D Spatial Presentation Engine
   APPLE KEYNOTE MINIMALIST BIG-TYPE EDITION (Zero-Lag Pure Standalone PPT)
   - Persistent 4-Machine GPU Cache (0.1ms instant slide switches, zero rebuild)
   - Non-Blocking Time-Sliced Idle DC FVM Pre-Solver + Memoized Result Cache
   - Synchronous Motor 3-Axis Exploded <-> Assembled Teardown (Act 04)
   - Seamless Apple Infinity Studio Cyclorama + Sculpted 3-Point Rim Lighting
   - Dual Theme (Pro Black / Studio White), 5-Min Timer, Notes & Static Backup
   ========================================================================== */
(function (global) {
  const ML = global.MotorLab;
  const THREE = global.THREE;

  const ACT4_EXPLODE_AMOUNT = 1.0;

  /* Hand-tuned hero framing & metadata for Act 03 live machine switcher */
  const MACHINE_PRESETS = {
    transformer: {
      formula: '<i>E</i> = 4.44&thinsp;<i>f&thinsp;N&thinsp;&Phi;</i><sub>m</sub>',
      spec: '10 kV / 400 V · Dyn11 三柱芯式磁路 · 主磁通 ΣΦ = 0',
      dir: [0.64, 0.26, 0.72],
      distMul: 3.24,
      offsetX: -0.46,
      offsetY: 0.04,
      ambience: 'warm',
      exposure: 0.94,
      fieldVisible: true,
      inputs: { primaryVoltage: 10.0, load: 80, powerFactor: 0.88 }
    },
    dc: {
      formula: '<i>n</i> = (<i>U</i> &minus; <i>I</i><sub>a</sub><i>R</i><sub>a</sub>) / <i>C</i><sub>e</sub><i>&Phi;</i>',
      spec: '220 V · 1500 rpm · 前端换向器与碳刷全剖切 · 2D FVM 静磁场',
      dir: [0.64, 0.26, 0.72],
      distMul: 2.84,
      offsetX: -0.38,
      offsetY: 0.04,
      ambience: 'warm',
      exposure: 0.94,
      fieldVisible: false,
      inputs: { armatureVoltage: 220, fieldCurrent: 1.1, loadTorque: 12 }
    },
    induction: {
      formula: '<i>n</i><sub>s</sub> = 60<i>f</i> / <i>p</i>',
      spec: '400 V · 50 Hz · 气隙旋转磁场合成 · 鼠笼剖切与 V/f 变频调速',
      dir: [0.64, 0.24, 0.73],
      distMul: 2.76,
      offsetX: -0.36,
      offsetY: 0.08,
      ambience: 'warm',
      exposure: 0.92,
      fieldVisible: true,
      inputs: { frequency: 50, voltage: 1.0, load: 18 }
    },
    synchronous: {
      formula: '<i>P</i> = 3<i>VE</i><sub>0</sub> sin<i>&delta;</i> / <i>X</i><sub>s</sub>',
      spec: '400 V · 50 Hz · 凸极转子同步运行 · 电动/发电切换与 V 形曲线',
      dir: [0.64, 0.25, 0.72],
      distMul: 2.96,
      offsetX: -0.42,
      offsetY: 0.04,
      ambience: 'cool',
      exposure: 0.92,
      fieldVisible: false,
      inputs: { fieldCurrent: 1.35, loadTorque: 18, gridVoltage: 1.0 }
    }
  };

  /* 9-Act Apple Keynote Choreography Script (Target: ~5 min Challenge Cup) */
  const ACTS = [
    {
      id: 'cover',
      badge: '01 · 开场',
      title: '电机学，从此看得见',
      budget: '00:00 – 00:25 (25s)',
      machine: 'induction',
      fieldVisible: true,
      isolateField: false,
      explode: 0,
      ambience: 'warm',
      exposure: 0.92,
      dir: [0.64, 0.23, 0.74],
      distMul: 2.76,
      offsetX: -0.36,
      offsetY: 0.08,
      orbitSpeed: 0.14,
      inputs: { frequency: 50, voltage: 1.0, load: 16 },
      notes: '【00:00–00:25｜开场立钩子】\n各位评委老师好！我们是来自西安理工大学的 MotorLab 团队，在李洁、王敏锐两位老师的指导下，我们带来的是浏览器端全三维实时电磁仿真虚拟实验室——MotorLab。\n请大家看右侧这台正在旋转的异步电机：它不是预渲染视频，也不是静态贴图，而是此刻正在浏览器里逐帧解算出来的真实三维剖切样机与旋转磁场。今天，我们想用 5 分钟时间，带老师们亲眼见证——电机学，如何从此看得见。'
    },
    {
      id: 'pain',
      badge: '02 · 教学痛点',
      title: '磁场看不见 · 极限不敢试 · 公式连不上',
      budget: '00:25 – 00:55 (30s)',
      machine: 'induction',
      fieldVisible: true,
      isolateField: false,
      explode: 0,
      useExplodedBounds: false,
      ambience: 'cool',
      exposure: 0.88,
      dir: [-0.46, 0.28, 0.84],
      distMul: 2.74,
      offsetX: -0.36,
      offsetY: 0.06,
      orbitSpeed: 0.08,
      inputs: { frequency: 45, voltage: 0.95, load: 14 },
      notes: '【00:25–00:55｜痛点共鸣】\n《电机学》被称为电气类专业“最难啃的硬骨头”，一线教学中始终横亘着三道高墙：\n第一，磁场看不见——旋转磁动势、电枢反应全靠黑板上的静态矢量图，学生很难建立三维空间直觉；\n第二，极限不敢试——弱磁飞车、全压堵转、同步失步在物理台架上有烧毁绕组和人身风险，最能揭示物理本质的边界反而无法亲验；\n第三，公式连不上——结构图、解析方程和特性曲线彼此割裂，学生记住了公式，却看不见调一个参数如何引发连锁反应。\n我们的破局思路很直接：把整座能实时算方程的三维电机实验室，直接装进浏览器。'
    },
    {
      id: 'overview',
      badge: '03 · 四台真机',
      title: '四台真机，一套架构',
      budget: '00:55 – 01:30 (35s)',
      machine: 'induction',
      fieldVisible: true,
      isolateField: false,
      explode: 0,
      ambience: 'warm',
      exposure: 0.92,
      dir: [0.64, 0.24, 0.73],
      distMul: 2.76,
      offsetX: -0.36,
      offsetY: 0.08,
      orbitSpeed: 0.16,
      inputs: { frequency: 50, voltage: 1.0, load: 18 },
      notes: '【00:55–01:30｜全景覆盖｜操作：依次点选「三相变压器」→「他励直流电机」→「三相同步电机」】\n很多虚拟仿真只能做单一机型或固定动画，而 MotorLab 用一套统一的参数化引擎，完整覆盖了本科《电机学》四大核心篇章——三相变压器、他励直流电机、三相异步电机与三相同步电机。\n大家看，我现场点选任意机型【点击切换】，无需等待加载，真实的三维剖切实体、电磁物理模型与核心解析公式即刻联动切换，真正做到“四台真机，一套架构”。'
    },
    {
      id: 'anatomy',
      badge: '04 · 三维剖解',
      title: '40+ 独立装配体，实时拆解',
      budget: '01:30 – 02:05 (35s)',
      machine: 'synchronous',
      fieldVisible: false,
      isolateField: false,
      explode: ACT4_EXPLODE_AMOUNT,
      useExplodedBounds: true,
      ambience: 'warm',
      exposure: 0.98,
      dir: [0.34, 0.24, 0.91],
      distMul: 2.66,
      offsetX: -0.26,
      offsetY: 0.02,
      orbitSpeed: 0.04,
      inputs: { fieldCurrent: 1.35, loadTorque: 12, gridVoltage: 1.0 },
      callouts: [
        { partId: 'statorWinding', label: '三相定子绕组', dx: -140, dy: -46 },
        { partId: 'fieldWinding', label: '直流励磁绕组', dx: -115, dy: -66 },
        { partId: 'rotor', label: '凸极转子', dx: -68, dy: 96 },
        { partId: 'slipRing', label: '滑环与励磁机', dx: 112, dy: 74 }
      ],
      notes: '【01:30–02:05｜创新一：全代码参数化剖解｜操作：点「定子绕组」高亮 → 再点「合拢装配体」】\n我们的第一项核心创新，是零外部建模文件的全代码参数化三维剖解。\n传统三维课件依赖几十兆的外部模型，动辄卡顿且无法和参数联动；而我们用纯代码实时生成 40 多个独立装配体。以右侧三相同步电机为例，定子绕组上抬、凸极转子与直流励磁绕组向左逐层展开、滑环与励磁机向前滑出。\n点击任意部件胶囊【点击「定子绕组」】，即可单独高亮聚焦；点击「合拢装配体」【点击合拢】，整机平滑复位，学生甚至可以在调同步电抗时，直接双向定位到对应的物理绕组。'
    },
    {
      id: 'mmf',
      badge: '05 · 旋转磁场',
      title: '磁场在转，波形同频',
      budget: '02:05 – 02:45 (40s)',
      machine: 'induction',
      fieldVisible: true,
      isolateField: false,
      explode: 0,
      ambience: 'cool',
      exposure: 0.90,
      dir: [0.06, 0.12, 1.0],
      distMul: 2.84,
      offsetX: 0.36,
      offsetY: 0.04,
      orbitSpeed: 0,
      inputs: { frequency: 50, voltage: 1.0, load: 18 },
      fieldDemo: { view: 'phases+sum', caseId: 'balanced', displayHz: 0.62, showLegacyHalo: false },
      notes: '【02:05–02:45｜创新二：3D/2D 帧级耦合磁场｜操作：依次点切「单相脉振」→「缺 B 相」→「反相序」】\n第二项创新，是三维旋转磁场与二维气隙波形的帧级同频耦合。\n此时左侧切入轴向气隙大特写，三维空间里 A、B、C 三相脉振磁动势正在合成恒幅旋转波，而右侧的二维示波窗和它保持逐帧同频、共享同一套物理状态。\n课堂上讲故障工况不再靠想象——一键点切「缺 B 相」【点击】，立刻能看到合成磁场退化为椭圆畸变；再点「反相序」【点击】，磁场瞬间反转，三相相序决定转向的物理本质一眼看穿。'
    },
    {
      id: 'fvm',
      badge: '06 · FVM 求解器',
      title: '5.6 万单元，浏览器实时解算',
      budget: '02:45 – 03:20 (35s)',
      machine: 'dc',
      fieldVisible: true,
      isolateField: true,
      explode: 0,
      ambience: 'cool',
      exposure: 0.92,
      dir: [1.0, 0.10, 0.16],
      distMul: 2.04,
      offsetX: 0.35,
      offsetY: 0.0,
      orbitSpeed: 0,
      inputs: { armatureVoltage: 220, fieldCurrent: 1.0, loadTorque: 190 },
      notes: '【02:45–03:20｜核心技术壁垒：纯前端 FVM 求解器｜操作：先点「空载励磁」看 0.0°，再点回「重载」看 −11.8°】\n评委老师可能会问：这些磁力线是不是提前画好的动画？我们的回答是——绝不是。\n这是我们在纯前端自研的 2D 极坐标有限体积静磁场求解器，直接离散求解泊松方程，等效网格 5.6 万单元，预条件共轭梯度法相对残差低于 2×10⁻⁷，并天然满足磁通无散条件。\n大家看现场切换：点「空载励磁」【点击】，磁力线左右对称、物理中性线偏角精确为 0.0°；切回「重载」【点击】，电枢反应将气隙磁场真实拉偏，中性线瞬间偏移至 −11.8°——这是浏览器里真算出来的物理规律。'
    },
    {
      id: 'telemetry',
      badge: '07 · 因果联动',
      title: '一滑到底，因果立现',
      budget: '03:20 – 03:55 (35s)',
      machine: 'synchronous',
      fieldVisible: true,
      isolateField: false,
      explode: 0,
      ambience: 'cool',
      exposure: 0.90,
      dir: [0.24, 0.15, 0.96],
      distMul: 2.66,
      offsetX: 0.36,
      offsetY: 0.08,
      orbitSpeed: 0,
      inputs: { fieldCurrent: 2.15, loadTorque: 18, gridVoltage: 1.0 },
      fieldDemo: { view: 'phases+sum', caseId: 'balanced', displayHz: 0.58, showLegacyHalo: false },
      notes: '【03:20–03:55｜创新三：参数-公式-曲线因果闭环｜操作：滑块先拉到 −25 发电，再拉回 +18，最后推向 +36 失步】\n有了真实模型和实时求解，怎么把“结构、公式和曲线”真正打通？请看右侧的负载滑块。\n我把同步电机负载向负方向拖到 −25 N·m【向左拖】，功角 δ 变为负值，电机平滑进入发电区；向右加到额定负载【拉到 +18】，功角稳定在 34.6°；继续推过 31.7 N·m 的稳定极限【推到最右】，左侧转子瞬间滑极失步，上方读数、P–δ 特性曲线红点与下方四步代入公式毫秒级联动。一滑到底，因果立现。'
    },
    {
      id: 'pedagogy',
      badge: '08 · 教学落地',
      title: '17 项实验 · 0 风险 · 单文件交付',
      budget: '03:55 – 04:35 (40s)',
      machine: 'transformer',
      fieldVisible: true,
      isolateField: false,
      explode: 0,
      ambience: 'warm',
      exposure: 0.94,
      dir: [0.62, 0.26, 0.74],
      distMul: 3.38,
      offsetX: 0.82,
      offsetY: 0.02,
      orbitSpeed: 0.12,
      inputs: { primaryVoltage: 10.0, load: 85, powerFactor: 0.88 },
      notes: '【03:55–04:30｜教学闭环与工程落地】\n落回教学本身，评委老师只需记住四个数字：\n17 项实验——覆盖 9 项运行原理演示与 8 项标准课程实验，支持自动采录数据并导出 CSV；\n0 风险——高危边界工况安全放开给学生反复试错；\n1 键闭环——内置双向等值参数设计体检，并支持一键生成独立 HTML 或 PDF 实验报告；\n1 个单文件——零后端、零安装、纯离线运行，就像今天我用来答辩的这份真 3D 演示一样，拷到任何电脑双击浏览器就能开课，极大降低了高校机房与学生个人电脑的部署门槛。'
    },
    {
      id: 'closing',
      badge: '09 · 压轴收尾',
      title: '让电磁场，触手可及',
      budget: '04:35 – 05:00 (25s)',
      machine: 'induction',
      fieldVisible: true,
      isolateField: false,
      explode: 0,
      ambience: 'warm',
      exposure: 0.95,
      dir: [0.56, 0.18, 0.81],
      distMul: 3.92,
      offsetX: 0,
      offsetY: -0.30,
      orbitSpeed: 0.18,
      inputs: { frequency: 50, voltage: 1.0, load: 18 },
      notes: '【04:30–04:50｜金句收尾（留 10 秒余量）】\n让抽象的电磁场触手可及，让每一次高危边界探索都安全可见，这就是我们团队打造 MotorLab 的初心。\n汇报到此结束，感谢各位评委老师聆听！欢迎各位老师提问，我们随时可以按 G 键跳回任意一幕，现场交互演示。'
    }
  ];

  /* Paired highlight groups for Act 04 Synchronous Motor part spotlighting */
  const FOCUS_PART_GROUPS = {
    statorWinding: ['statorWinding', 'statorCore'],
    rotor: ['rotor', 'shaft'],
    fieldWinding: ['fieldWinding', 'damperWinding'],
    slipRing: ['slipRing', 'exciter']
  };

  /* ---------------- Core State ---------------- */
  const machineCache = new Map();
  let activeEntry = null;

  let stage = null;
  let currentTheme = 'dark';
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
  let focusedPartId = 'all';
  let act5Scope = null;
  let act7ChartMode = 'pdelta';
  let userDragging = false;
  let userManualCamera = false;
  let orbitAngleOffset = 0;
  let inShutter = false;

  let camGoalPos = new THREE.Vector3(8, 5, 11);
  let camGoalTarget = new THREE.Vector3(0, 0, 0);
  let baseCamVec = new THREE.Vector3(8, 5, 11);
  let baseCenter = new THREE.Vector3(0, 0, 0);
  let baseRadius = 3;
  let fovPulse = 0;

  let appleFloorPool = null;
  let appleRimLight = null;
  let appleBackLight = null;

  let lastNow = 0;
  let lastScopeTick = 0;
  let lastUiTick = 0;
  let timerSec = 0;
  let timerRunning = false;
  let timerInterval = 0;

  const $ = (id) => document.getElementById(id);

  /* ---------------- Apple Infinity Cyclorama Studio Rig ---------------- */
  function configureAppleStudioStage() {
    /* Pure-PPT lightweight GPU quality budget (1.5x DPR + 1024 soft shadows = 60fps everywhere) */
    if (stage.applyQuality) {
      stage.applyQuality({ pixelRatio: 1.5, shadowSize: 1024, shadows: true, blur: 'balanced' });
    }

    /* Hide floor cylinder/underlay & sci-fi radar clutter so hardware floats in seamless infinite space */
    if (stage.lab) {
      stage.lab.children.forEach((child) => {
        child.visible = (child === stage.contactShadow);
      });
    }
    if (stage.floorPlatform) stage.floorPlatform.visible = false;
    if (stage.floorUnderlay) stage.floorUnderlay.visible = false;
    if (stage.floorRings) stage.floorRings.forEach((r) => { r.visible = false; });
    if (stage.floorTicks) stage.floorTicks.visible = false;
    if (stage.floorGlow) stage.floorGlow.visible = false;
    if (stage.particles) stage.particles.visible = false;

    /* Subtle feathered overhead studio reflection pool (melts seamlessly to alpha 0, zero disc edge) */
    const poolTex = ML.makeCanvasTexture(512, 512, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.11)');
      g.addColorStop(0.28, 'rgba(215, 222, 232, 0.045)');
      g.addColorStop(0.58, 'rgba(180, 188, 200, 0.01)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    appleFloorPool = new THREE.Mesh(
      new THREE.PlaneGeometry(11.5, 11.5),
      new THREE.MeshBasicMaterial({
        map: poolTex,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false
      })
    );
    appleFloorPool.rotation.x = -Math.PI / 2;
    appleFloorPool.position.y = stage.floorY + 0.014;
    stage.scene.add(appleFloorPool);

    /* Crisp Apple Keynote overhead key-rim light so hardware gleams against pure black */
    appleRimLight = new THREE.DirectionalLight(0xfff7ee, 0.72);
    appleRimLight.position.set(4.5, 9.5, 6.5);
    stage.scene.add(appleRimLight);

    appleBackLight = new THREE.DirectionalLight(0xd8e8ff, 0.46);
    appleBackLight.position.set(-6.5, 4.5, -7.5);
    stage.scene.add(appleBackLight);

    applyStudioThemeSurface(currentTheme);
  }

  function applyStudioThemeSurface(theme) {
    const light = theme === 'light';
    if (stage.floorPlatform) stage.floorPlatform.visible = false;
    if (stage.floorUnderlay) stage.floorUnderlay.visible = false;
    if (stage.scene.fog) {
      stage.scene.fog.color.setHex(light ? 0xf5f5f7 : 0x000000);
      if (stage.scene.fog.density !== undefined) stage.scene.fog.density = light ? 0.004 : 0.009;
    }
    if (appleFloorPool) appleFloorPool.visible = !light;
    if (appleRimLight) appleRimLight.intensity = light ? 0.24 : 0.72;
    if (appleBackLight) appleBackLight.intensity = light ? 0.18 : 0.46;
    if (stage.contactShadow && stage.contactShadow.material) {
      stage.contactShadow.material.opacity = light ? 0.22 : 0.55;
    }
  }

  /* ---------------- Part Focus / Spotlighting (Act 04) ---------------- */
  function clearPartSpotlight() {
    focusedPartId = 'all';
    partsMap.forEach((p) => {
      p.group.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((mat) => {
          if (mat.userData && mat.userData._akOrig) {
            const orig = mat.userData._akOrig;
            mat.opacity = orig.opacity;
            mat.transparent = orig.transparent;
            mat.depthWrite = orig.depthWrite;
            if (mat.emissive && orig.emissive) mat.emissive.copy(orig.emissive);
            if (orig.emissiveIntensity !== undefined) mat.emissiveIntensity = orig.emissiveIntensity;
          }
        });
      });
    });
    syncFocusChips();
  }

  function applyPartSpotlight(partId) {
    if (!partId || partId === 'all') {
      clearPartSpotlight();
      return;
    }
    focusedPartId = partId;
    const targets = new Set(FOCUS_PART_GROUPS[partId] || [partId]);
    partsMap.forEach((p, id) => {
      const isTarget = targets.has(id);
      p.group.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        if (!obj.userData._akMatCloned) {
          obj.material = Array.isArray(obj.material) ? obj.material.map((m) => m.clone()) : obj.material.clone();
          obj.userData._akMatCloned = true;
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((mat) => {
          if (!mat.userData) mat.userData = {};
          if (!mat.userData._akOrig) {
            mat.userData._akOrig = {
              opacity: mat.opacity,
              transparent: mat.transparent,
              depthWrite: mat.depthWrite,
              emissive: mat.emissive ? mat.emissive.clone() : null,
              emissiveIntensity: mat.emissiveIntensity
            };
          }
          const orig = mat.userData._akOrig;
          if (isTarget) {
            mat.opacity = orig.opacity;
            mat.transparent = orig.transparent;
            mat.depthWrite = orig.depthWrite;
            if (mat.emissive) {
              mat.emissive.setHex(0x9e581c);
              mat.emissiveIntensity = Math.max(orig.emissiveIntensity || 0, 0.10);
            }
          } else {
            mat.transparent = true;
            mat.opacity = Math.min(orig.opacity, 0.16);
            mat.depthWrite = false;
            if (mat.emissive && orig.emissive) {
              mat.emissive.copy(orig.emissive);
              mat.emissiveIntensity = orig.emissiveIntensity || 0;
            }
          }
        });
      });
    });
    syncFocusChips();
  }

  function syncFocusChips() {
    document.querySelectorAll('#act4PartFocus [data-focus-part]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.focusPart === focusedPartId);
    });
    const act = ACTS[currentAct];
    if (!act || !act.callouts) return;
    act.callouts.forEach((c, idx) => {
      const isFocus = focusedPartId === c.partId;
      const isDim = focusedPartId !== 'all' && !isFocus;
      ['cl-line-', 'cl-dot-', 'cl-ring-', 'cl-pin-'].forEach((prefix) => {
        const el = document.getElementById(prefix + idx);
        if (!el) return;
        el.classList.toggle('is-focus', isFocus);
        el.classList.toggle('is-dim', isDim);
      });
    });
  }

  /* ---------------- Persistent 4-Machine Cache & Background FVM Pre-Solver ---------------- */
  function buildMachineEntry(machineId) {
    if (machineCache.has(machineId)) return machineCache.get(machineId);
    const m = ML.machineMap.get(machineId);
    if (!m) return null;

    const sceneRoot = new THREE.Group();
    sceneRoot.name = 'ak-deck-' + machineId;
    sceneRoot.visible = false;
    stage.scene.add(sceneRoot);

    const context = {
      THREE, ML, Materials: ML.Materials, Charts: ML.Charts,
      stage, scene: stage.scene, machine: m
    };
    const built = m.build(context) || {};
    const root = built.root || new THREE.Group();
    if (root.parent !== sceneRoot) sceneRoot.add(root);

    root.updateMatrixWorld(true);
    let box = new THREE.Box3().setFromObject(root);
    root.position.y += stage.floorY - box.min.y + 0.18;
    root.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(root);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const radius = Math.max(1.4, size.length() * 0.5);

    const vis = { root, sceneRoot, groups: built.groups || {}, extras: built.extras || {}, machine: m, context };
    const pMap = new Map();
    (m.parts || []).forEach((spec) => {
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
      pMap.set(spec.id, { spec, group, basePos: group.position.clone(), anchor, explodeLeads });
    });

    const pObj = {};
    (m.params || []).forEach((p) => { pObj[p.id] = p.value; });
    const iObj = {};
    (m.controls || []).forEach((c) => { iObj[c.id] = c.value; });

    const sState = m.sim.create(m);
    sState.params = Object.assign({}, pObj);
    if (m.sim.onParams) m.sim.onParams(sState, iObj, sState.params, vis);

    const entry = {
      id: machineId,
      machine: m,
      visual: vis,
      sceneRoot,
      partsMap: pMap,
      params: pObj,
      inputs: iObj,
      simState: sState,
      baseCenter: center,
      baseSize: size,
      baseRadius: radius,
      fieldIsolated: false,
      allowFieldUpdate: true,
      fvmMemo: null,
      fvmPrecomputed: 0
    };

    /* Wrap DC FVM solver with result memoization & field-hidden guard (eliminates all DC stutter!) */
    if (machineId === 'dc' && vis.extras && vis.extras.dcField) {
      const dcField = vis.extras.dcField;
      if (dcField.solver && typeof dcField.solver.makeResult === 'function') {
        const rawMake = dcField.solver.makeResult.bind(dcField.solver);
        const memo = new Map();
        entry.fvmMemo = memo;
        dcField.solver.makeResult = function (ifA, iaA, opts) {
          const key = Number(ifA || 0).toFixed(3) + '|' + Number(iaA || 0).toFixed(1);
          if (memo.has(key)) return memo.get(key);
          const res = rawMake(ifA, iaA, opts);
          if (res) {
            if (memo.size > 16) memo.clear();
            memo.set(key, res);
          }
          return res;
        };
      }
      if (typeof dcField.update === 'function') {
        const rawUpdate = dcField.update.bind(dcField);
        dcField.update = function (arg) {
          if (!entry.allowFieldUpdate) {
            return { shift: 0, result: null, ready: true, solving: false, progress: 1 };
          }
          return rawUpdate(arg);
        };
      }
    }

    /* Pre-compile GPU shaders for this machine once off-peak */
    if (stage.renderer) {
      sceneRoot.visible = true;
      stage.renderer.compile(stage.scene, stage.camera);
      sceneRoot.visible = false;
    }

    machineCache.set(machineId, entry);
    return entry;
  }

  /* Quiet non-blocking background pre-warmer: builds remaining 3 machines + time-slices DC FVM PCG */
  let prewarmTimer = 0;
  const PREWARM_QUEUE = ['synchronous', 'transformer', 'dc'];

  function schedulePrewarm(delayMs) {
    clearTimeout(prewarmTimer);
    prewarmTimer = setTimeout(runPrewarmSlice, delayMs);
  }

  function runPrewarmSlice() {
    if (userDragging || inShutter) {
      schedulePrewarm(120);
      return;
    }
    /* Step 1: Build remaining cached machines one per idle slot */
    for (let i = 0; i < PREWARM_QUEUE.length; i += 1) {
      const id = PREWARM_QUEUE[i];
      if (!machineCache.has(id)) {
        buildMachineEntry(id);
        schedulePrewarm(90);
        return;
      }
    }
    /* Step 2: Advance DC FVM PCG solver in tiny ~2.3ms non-blocking slices while on Acts 01-05 */
    const dcEntry = machineCache.get('dc');
    const fvm = dcEntry && dcEntry.visual && dcEntry.visual.extras && dcEntry.visual.extras.dcField
      ? dcEntry.visual.extras.dcField.solver
      : null;
    if (!fvm) return;

    if (!fvm.isReady()) {
      /* Advance only 6 PCG iterations (~2.3ms) so 60fps stays rock solid */
      fvm.advance(6);
      schedulePrewarm(26);
      return;
    }
    /* Step 3: Pre-populate both Act 06 FVM states (Heavy Load & No-Load) into memo cache */
    if (dcEntry.fvmPrecomputed === 0) {
      fvm.makeResult(1.0, 146.9, { rotorAngle: 0 });
      dcEntry.fvmPrecomputed = 1;
      schedulePrewarm(60);
      return;
    }
    if (dcEntry.fvmPrecomputed === 1) {
      fvm.makeResult(1.0, 0.0, { rotorAngle: 0 });
      dcEntry.fvmPrecomputed = 2;
      /* All 4 machines & DC FVM solutions are 100% pre-warmed! */
    }
  }

  function applyFieldIsolation(enable) {
    if (!activeEntry || !visual || !machine) return;
    const want = !!(enable && machine.fieldContextParts && machine.fieldContextParts.length);
    if (want === activeEntry.fieldIsolated) return;
    activeEntry.fieldIsolated = want;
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
    if (activeEntry) activeEntry.allowFieldUpdate = vis;
    if (visual.extras && visual.extras.fieldGroup) visual.extras.fieldGroup.visible = vis;
    if (visual.extras && visual.extras.fieldObjects) {
      visual.extras.fieldObjects.forEach((obj) => { obj.visible = vis; });
    }
  }

  function writeExplodeFor(map, amount) {
    if (!map) return;
    map.forEach((p) => {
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

  function writeExplode(amount) {
    writeExplodeFor(partsMap, amount);
  }

  function measureBoundsForAct(actCfg) {
    if (!visual) return { center: baseCenter.clone(), radius: baseRadius };
    if (actCfg.useExplodedBounds && Number(actCfg.explode || 0) > 0.05) {
      const prev = explodeCur;
      writeExplode(Number(actCfg.explode));
      visual.root.updateMatrixWorld(true);
      const box = new THREE.Box3();
      partsMap.forEach((p) => {
        if (p.group.visible) box.expandByObject(p.group);
      });
      writeExplode(prev);
      visual.root.updateMatrixWorld(true);
      if (!box.isEmpty()) {
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        return { center, radius: Math.max(1.8, size.length() * 0.5) };
      }
    }
    return { center: baseCenter.clone(), radius: baseRadius };
  }

  function mountMachine(machineId, actCfg, snap) {
    const entry = buildMachineEntry(machineId);
    if (!entry) return false;
    const switched = activeEntry !== entry;

    if (switched) {
      if (activeEntry) {
        if (focusedPartId !== 'all') clearPartSpotlight();
        /* Always return outgoing cached machine to cleanly assembled pose before hiding */
        writeExplodeFor(activeEntry.partsMap, 0);
        activeEntry.sceneRoot.visible = false;
      }
      activeEntry = entry;
      machine = entry.machine;
      currentMachineId = entry.id;
      visual = entry.visual;
      simState = entry.simState;
      partsMap = entry.partsMap;
      params = entry.params;
      inputs = entry.inputs;
      baseCenter.copy(entry.baseCenter);
      baseRadius = entry.baseRadius;
      entry.sceneRoot.visible = true;

      if (stage.contactShadow) {
        stage.contactShadow.position.x = baseCenter.x;
        stage.contactShadow.position.z = baseCenter.z;
        const sc = Math.max(0.95, Math.min(3.2, Math.max(entry.baseSize.x, entry.baseSize.z) / 3.1));
        stage.contactShadow.scale.set(sc, sc, sc);
      }
      if (appleFloorPool) {
        appleFloorPool.position.x = baseCenter.x;
        appleFloorPool.position.z = baseCenter.z;
      }
      /* Reset explode cleanly before transitioning into the new act's explode state */
      explodeCur = 0;
      writeExplode(0);
    }

    if (focusedPartId !== 'all') clearPartSpotlight();

    /* Restore default control values before applying act overrides so switched acts stay clean */
    (machine.controls || []).forEach((c) => { inputs[c.id] = c.value; });
    if (actCfg.inputs) Object.assign(inputs, actCfg.inputs);
    if (actCfg.fieldDemo) {
      simState.fieldDemo = Object.assign({ view: 'phases+sum', caseId: 'balanced', displayHz: 0.62, showLegacyHalo: false }, actCfg.fieldDemo);
    }
    if (machine.sim.onInput) machine.sim.onInput(simState, inputs, visual);

    /* Fast steady-state convergence (pure scalar math, <0.4ms) */
    const warmSteps = machineId === 'dc' ? 60 : 24;
    for (let k = 0; k < warmSteps; k += 1) {
      machine.sim.step(simState, 0.04, inputs, visual);
    }

    /* For static backup snap only, guarantee DC FVM is converged before taking PNG screenshot */
    if (snap && actCfg.isolateField && visual && visual.extras && visual.extras.dcField && visual.extras.dcField.solver) {
      const fvm = visual.extras.dcField.solver;
      let guard = 0;
      while (!fvm.isReady() && guard < 400) {
        fvm.advance(32);
        guard += 1;
      }
    }

    explodeTarget = Number(actCfg.explode || 0);
    /* Guarantee non-exploded slides (including Act 03 / Act 09) ALWAYS land cleanly assembled, never stuck mid-explode */
    if (snap || explodeTarget === 0) {
      explodeCur = explodeTarget;
      writeExplode(explodeCur);
    }
    stage.setExplodedLighting(explodeTarget > 0.35);
    applyFieldIsolation(!!actCfg.isolateField);
    applyFieldVisibility(!!actCfg.fieldVisible);

    if (machine.sim.animate) machine.sim.animate(simState, 0.016, inputs, visual);
    return true;
  }

  function computeCameraGoal(actCfg) {
    const bounds = measureBoundsForAct(actCfg);
    const dir = new THREE.Vector3().fromArray(actCfg.dir || [0.6, 0.28, 0.74]).normalize();
    const dist = bounds.radius * (actCfg.distMul || 2.24);
    const look = bounds.center.clone();
    if (actCfg.offsetY) look.y += bounds.radius * actCfg.offsetY;

    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(up, dir).normalize();
    if (actCfg.offsetX) look.addScaledVector(right, bounds.radius * actCfg.offsetX);

    const pos = look.clone().addScaledVector(dir, dist);
    baseCamVec.copy(pos).sub(look);
    camGoalTarget.copy(look);
    camGoalPos.copy(pos);
  }

  function applyStageMood(actCfg) {
    if (currentTheme === 'light') {
      stage.applyTheme('light');
      applyStudioThemeSurface('light');
      stage.renderer.toneMappingExposure = 1.04;
      return;
    }
    stage.setAmbience(actCfg.ambience === 'warm' ? 'warm' : 'cool');
    stage.applyLighting();
    applyStudioThemeSurface('dark');
    if (stage.renderer) stage.renderer.toneMappingExposure = actCfg.exposure || 0.92;
  }

  /* ---------------- Theme Switcher (Pro Black / Studio White) ---------------- */
  function setTheme(theme) {
    currentTheme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', currentTheme);
    document.body.setAttribute('data-theme', currentTheme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', currentTheme === 'light' ? '#f5f5f7' : '#000000');
    const lbl = $('btnThemeText');
    if (lbl) lbl.textContent = currentTheme === 'light' ? '深色' : '浅色';

    if (ML.Theme) ML.Theme.apply(currentTheme, { silent: true });
    if (ML.Charts && ML.Charts.setTheme) ML.Charts.setTheme(currentTheme);
    if (stage) {
      stage.applyTheme(currentTheme);
      applyStageMood(ACTS[currentAct]);
    }
    if (ACTS[currentAct] && ACTS[currentAct].id === 'telemetry') {
      updateAct7Telemetry(true);
    }
  }

  /* ---------------- Act Transitions ---------------- */
  let shutterTimer = 0;
  let shutterEndTimer = 0;
  let transitionToken = 0;

  function cancelPendingShutter() {
    transitionToken += 1;
    clearTimeout(shutterTimer);
    clearTimeout(shutterEndTimer);
    inShutter = false;
    const shutter = $('deckShutter');
    if (shutter) shutter.classList.remove('is-flash');
    return transitionToken;
  }

  function goToAct(index, opts) {
    const o = opts || {};
    const targetIdx = ML.clamp(index, 0, ACTS.length - 1);
    const act = ACTS[targetIdx];
    const token = cancelPendingShutter();
    const switchingMachine = currentMachineId && currentMachineId !== act.machine;

    /* Release range/button focus when changing slides so ArrowRight/Left never stay trapped on Act 07 slider */
    if (document.activeElement && document.activeElement.tagName === 'INPUT') {
      document.activeElement.blur();
    }
    /* Prevent focus-induced accidental viewport scroll shift */
    if (window.scrollX || window.scrollY) window.scrollTo(0, 0);

    currentAct = targetIdx;
    userManualCamera = false;
    orbitAngleOffset = 0;
    if (!o.snap) fovPulse = 1.65;
    document.body.setAttribute('data-act', String(targetIdx));

    if (targetIdx > 0 && !timerRunning && timerSec === 0 && !o.silent) {
      startTimer();
    }

    const doMount = () => {
      if (token !== transitionToken) return;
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
      inShutter = true;
      if (shutter) shutter.classList.add('is-flash');
      shutterTimer = setTimeout(() => {
        if (token !== transitionToken) return;
        doMount();
        shutterEndTimer = setTimeout(() => {
          if (token !== transitionToken) return;
          inShutter = false;
          if (shutter) shutter.classList.remove('is-flash');
        }, 75);
      }, 75);
    } else {
      doMount();
    }

    document.querySelectorAll('.ak-slide').forEach((sec) => {
      sec.classList.toggle('is-active', Number(sec.dataset.slide) === targetIdx);
    });
    const badge = $('tbActBadge');
    if (badge) badge.textContent = act.badge;
    document.querySelectorAll('.ak-dot').forEach((d, idx) => {
      d.classList.toggle('is-active', idx === targetIdx);
      d.setAttribute('aria-selected', idx === targetIdx ? 'true' : 'false');
    });
    document.querySelectorAll('.ak-ov-item').forEach((b, idx) => b.classList.toggle('is-active', idx === targetIdx));

    const nBudget = $('notesBudget');
    const nBody = $('notesBody');
    if (nBudget) nBudget.textContent = '建议节奏 ' + act.budget;
    if (nBody) nBody.textContent = act.notes;
  }

  /* ---------------- Act-Specific Live Interactive Widgets ---------------- */
  function syncActWidgets(act) {
    if (act.id === 'overview') {
      syncAct3Spotlight(currentMachineId);
    }
    if (act.id === 'anatomy') {
      const exploded = explodeTarget > 0.28;
      document.body.classList.toggle('is-act4-assembled', !exploded);
      const txt = $('act4ExplodeText');
      if (txt) txt.textContent = exploded ? '合拢装配体' : '展开三维剖解';
    } else {
      document.body.classList.remove('is-act4-assembled');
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

    if (act.id === 'fvm') {
      const load = Number(inputs.loadTorque || 0);
      document.querySelectorAll('#act6LoadBar [data-dc-load]').forEach((b) => {
        b.classList.toggle('is-active', Number(b.dataset.dcLoad) === load);
      });
      updateAct6Readout();
    }

    if (act.id === 'telemetry') {
      const slider = $('act7LoadSlider');
      if (slider) slider.value = String(inputs.loadTorque === undefined ? 18 : inputs.loadTorque);
      updateAct7Telemetry(true);
    }
  }

  function syncAct3Spotlight(machineId) {
    const preset = MACHINE_PRESETS[machineId] || MACHINE_PRESETS.induction;
    const eq = $('act3Formula');
    const spec = $('act3Spec');
    if (eq) eq.innerHTML = preset.formula;
    if (spec) spec.textContent = preset.spec;
    document.querySelectorAll('#act3MachineCards [data-demo-machine]').forEach((btn) => {
      const active = btn.dataset.demoMachine === machineId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  /* ---------------- Minimalist Apple Callout Pins (Act 04) ---------------- */
  function rebuildCalloutPins(act) {
    const svg = $('calloutSvg');
    const host = $('calloutPins');
    if (!svg || !host) return;
    svg.innerHTML = '';
    host.innerHTML = '';
    if (!act.callouts) return;
    const ns = 'http://www.w3.org/2000/svg';
    act.callouts.forEach((c, idx) => {
      const line = document.createElementNS(ns, 'line');
      line.setAttribute('class', 'ak-c-line');
      line.id = 'cl-line-' + idx;

      const ring = document.createElementNS(ns, 'circle');
      ring.setAttribute('class', 'ak-c-ring');
      ring.setAttribute('r', '6');
      ring.id = 'cl-ring-' + idx;

      const dot = document.createElementNS(ns, 'circle');
      dot.setAttribute('class', 'ak-c-dot');
      dot.setAttribute('r', '2.8');
      dot.id = 'cl-dot-' + idx;

      svg.appendChild(line);
      svg.appendChild(ring);
      svg.appendChild(dot);

      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'ak-pin';
      pin.id = 'cl-pin-' + idx;
      pin.innerHTML = `<b>${c.label}</b>`;
      pin.addEventListener('click', () => {
        applyPartSpotlight(focusedPartId === c.partId ? 'all' : c.partId);
      });
      host.appendChild(pin);
    });
    syncFocusChips();
  }

  const tmpProj = new THREE.Vector3();
  function updateCalloutPins() {
    const act = ACTS[currentAct];
    if (!act || !act.callouts || !visual) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const safeLeft = Math.max(w * 0.44, 520);
    const safeRight = w - 92;
    const placed = [];

    act.callouts.forEach((c, idx) => {
      const part = partsMap.get(c.partId);
      const line = document.getElementById('cl-line-' + idx);
      const ring = document.getElementById('cl-ring-' + idx);
      const dot = document.getElementById('cl-dot-' + idx);
      const pin = document.getElementById('cl-pin-' + idx);
      if (!part || !line || !ring || !dot || !pin) return;

      part.anchor.getWorldPosition(tmpProj);
      tmpProj.project(stage.camera);
      const ax = ML.clamp((tmpProj.x * 0.5 + 0.5) * w, safeLeft - 24, w - 36);
      const ay = ML.clamp((-tmpProj.y * 0.5 + 0.5) * h, 86, h - 74);

      let lx = ML.clamp(ax + c.dx, safeLeft + 54, safeRight);
      let ly = ML.clamp(ay + c.dy, 84, h - 86);

      /* Light collision avoidance so two pills never overlap */
      for (let p = 0; p < placed.length; p += 1) {
        const prev = placed[p];
        if (Math.abs(lx - prev.x) < 138 && Math.abs(ly - prev.y) < 40) {
          ly = ly >= prev.y ? ML.clamp(prev.y + 46, 84, h - 86) : ML.clamp(prev.y - 46, 84, h - 86);
        }
      }
      placed.push({ x: lx, y: ly });

      line.setAttribute('x1', ax.toFixed(1));
      line.setAttribute('y1', ay.toFixed(1));
      line.setAttribute('x2', lx.toFixed(1));
      line.setAttribute('y2', ly.toFixed(1));
      ring.setAttribute('cx', ax.toFixed(1));
      ring.setAttribute('cy', ay.toFixed(1));
      dot.setAttribute('cx', ax.toFixed(1));
      dot.setAttribute('cy', ay.toFixed(1));

      pin.style.left = lx.toFixed(1) + 'px';
      pin.style.top = ly.toFixed(1) + 'px';
    });
  }

  function updateAct6Readout() {
    const el = $('act6NeutralAngle');
    if (!el || !visual || !visual.extras) return;
    const pd = visual.extras.panelData;
    const solving = pd && pd.solverStatus && !pd.solverStatus.ready;
    if (solving) {
      el.textContent = '求解中…';
      return;
    }
    const rawDeg = pd && Number.isFinite(pd.shiftDeg) ? pd.shiftDeg : 0;
    const shift = Math.abs(rawDeg);
    el.textContent = shift < 0.4 ? '0.0°' : ('−' + shift.toFixed(1) + '°');
  }

  function updateAct7Telemetry(forceResize) {
    if (!machine || machine.id !== 'synchronous' || !simState) return;
    const ro = machine.sim.readout(simState, inputs) || {};
    const m = ro.metrics || {};
    const data = ro.data || {};
    const nums = ro.numbers || {};

    const synced = simState.synced !== false;
    const valEl = $('act7LoadVal');
    if (valEl) valEl.textContent = Number(inputs.loadTorque || 0).toFixed(1) + ' N·m';
    const dEl = $('act7Delta');
    if (dEl) dEl.textContent = synced ? (Number.isFinite(m.delta) ? Number(m.delta).toFixed(1) + '°' : '—') : '失步';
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
      ML.formulaChain('synchronous', inputs, ro, params);
      const pairs = nums.polePairs || params.polePairs || 1;
      const f = nums.f || params.f || 50;
      const ns = nums.ns || (60 * f / Math.max(1, pairs));
      const xs = Number(params.xs || 0.9).toFixed(2);
      const deltaStr = synced ? (Number.isFinite(m.delta) ? Number(m.delta).toFixed(1) + '°' : '—') : '超 ±90° (失步)';
      const curStr = Number.isFinite(m.current) ? Number(m.current).toFixed(2) + ' A' : '—';
      const pfStr = Number.isFinite(m.pf) ? Number(m.pf).toFixed(3) : '—';
      const stages = [
        { tag: '同步电势', eq: 'n₁ = 60f/p', val: `${ns.toFixed(0)} rpm · ${data.emf || '—'}` },
        { tag: '功角方程', eq: 'δ = arcsin(PXₛ/3UE₀)', val: `δ = ${deltaStr} · Xₛ = ${xs}` },
        { tag: '电磁功率', eq: 'P = (3UE₀/Xₛ)sinδ', val: synced ? `${data.power || '—'} · 极限 ${data.limit || '—'}` : `已越过失步极限 ${data.limit || '—'}` },
        { tag: '定子电流', eq: 'cosφ = P / √3UI₁', val: `I₁ = ${curStr} · cosφ = ${pfStr}` }
      ];
      chainEl.innerHTML = stages.map((s) => (
        `<div class="ak-cs-cell">` +
          `<div class="ak-cs-top"><span>${s.tag}</span><em>${s.eq}</em></div>` +
          `<div class="ak-cs-val">${s.val}</div>` +
        `</div>`
      )).join('');
    }
  }

  /* ---------------- Timer & Modals ---------------- */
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
    timerInterval = setInterval(() => {
      timerSec += 1;
      paintTimer();
    }, 1000);
    paintTimer();
  }
  function toggleTimer() {
    if (timerRunning) {
      timerRunning = false;
      clearInterval(timerInterval);
      paintTimer();
    } else {
      startTimer();
    }
  }
  function resetTimer() {
    timerRunning = false;
    clearInterval(timerInterval);
    timerSec = 0;
    paintTimer();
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

  /* ---------------- Static Offline HTML & 16:9 PDF Backup Exporter ---------------- */
  async function captureAllActsForBackup() {
    const wrap = $('backupProgressWrap');
    const fill = $('backupBarFill');
    const txt = $('backupStatusText');
    if (wrap) wrap.hidden = false;

    const savedAct = currentAct;
    const savedAct4 = {
      explode: ACTS[3].explode,
      useExplodedBounds: ACTS[3].useExplodedBounds,
      dir: ACTS[3].dir.slice(),
      distMul: ACTS[3].distMul,
      offsetX: ACTS[3].offsetX,
      offsetY: ACTS[3].offsetY
    };
    /* Always export Act 04 in canonical exploded state matching its callout pins */
    Object.assign(ACTS[3], {
      explode: ACT4_EXPLODE_AMOUNT,
      useExplodedBounds: true,
      dir: [0.34, 0.24, 0.91],
      distMul: 2.66,
      offsetX: -0.26,
      offsetY: 0.02
    });
    const snapshots = [];

    for (let i = 0; i < ACTS.length; i += 1) {
      if (fill) fill.style.width = Math.round(((i + 1) / ACTS.length) * 100) + '%';
      if (txt) txt.textContent = `正在渲染第 ${i + 1} / ${ACTS.length} 幕三维静帧…`;

      goToAct(i, { snap: true, silent: true });
      for (let f = 0; f < 4; f += 1) {
        if (machine && simState) {
          machine.sim.step(simState, 0.025, inputs, visual);
          if (machine.sim.animate) machine.sim.animate(simState, 0.025, inputs, visual);
        }
      }
      if (i === 3) updateCalloutPins();
      if (i === 4 && act5Scope && visual && visual.extras && visual.extras.panelData) {
        act5Scope.draw(visual.extras.panelData);
      }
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
          `<svg class="ak-callout-svg" style="opacity:1" viewBox="0 0 ${window.innerWidth} ${window.innerHeight}" preserveAspectRatio="none">${$('calloutSvg').innerHTML}</svg>` +
          `<div class="ak-callout-pins" style="opacity:1">${$('calloutPins').innerHTML}</div>`;
      }
      if (i === 4 && act5Scope) {
        const sc = act5Scope.el.querySelector('canvas');
        if (sc) scopePng = sc.toDataURL('image/png');
      }
      if (i === 6) {
        const cc = $('act7ChartCanvas');
        if (cc) chartPng = cc.toDataURL('image/png');
      }

      const slideEl = document.querySelector(`.ak-slide[data-slide="${i}"]`);
      const clone = slideEl.cloneNode(true);
      clone.classList.add('is-active');
      if (scopePng) {
        const bay = clone.querySelector('#act5ScopeMount');
        if (bay) bay.innerHTML = `<img class="ak-print-img" src="${scopePng}" alt="2D 气隙示波" />`;
      }
      if (chartPng) {
        const cw = clone.querySelector('.ak-chart-wrap');
        if (cw) cw.innerHTML = `<img class="ak-print-img" src="${chartPng}" alt="实时特性曲线" />`;
      }
      snapshots.push({ index: i, act: ACTS[i], bgPng, calloutsHtml, slideHtml: clone.outerHTML });
      await new Promise((r) => setTimeout(r, 35));
    }

    Object.assign(ACTS[3], savedAct4);
    goToAct(savedAct, { snap: true, silent: true });
    if (fill) fill.style.width = '100%';
    await new Promise((r) => setTimeout(r, 140));
    if (txt) txt.textContent = '全部 9 幕高清静态画面已就绪！';
    return snapshots;
  }

  function extractPresentationCss() {
    /* Works in BOTH http:// and standalone single-file file:// builds */
    const inlineStyle = document.getElementById('akDeckCss');
    if (inlineStyle && inlineStyle.textContent) return inlineStyle.textContent;
    try {
      for (const sheet of Array.from(document.styleSheets)) {
        if (sheet.href && sheet.href.includes('presentation-apple.css')) {
          return Array.from(sheet.cssRules).map((r) => r.cssText).join('\n');
        }
      }
    } catch (e) {}
    return '';
  }

  async function exportStandaloneStaticHtml() {
    const snaps = await captureAllActsForBackup();
    const css = extractPresentationCss();
    const bgColor = currentTheme === 'light' ? '#f5f5f7' : '#000000';
    const pagesHtml = snaps.map((s, idx) => (
      `<section class="st-slide${idx === 0 ? ' is-active' : ''}" data-st="${idx}" data-act="${idx}" data-theme="${currentTheme}">` +
        `<img class="st-bg" src="${s.bgPng}" alt="${s.act.title}" />` +
        `<div class="ak-spotlight"></div>` +
        `<div class="ak-scrim"></div>` +
        s.calloutsHtml +
        s.slideHtml +
      `</section>`
    )).join('\n');

    const doc = `<!DOCTYPE html>
<html lang="zh-CN" data-theme="${currentTheme}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>MotorLab · 挑战杯项目汇报（苹果极简版静态备份）</title>
<style>
${css}
.st-wrap{position:fixed;inset:0;background:${bgColor};overflow:hidden}
.st-slide{position:absolute;inset:0;opacity:0;visibility:hidden;transition:opacity .45s cubic-bezier(.22,1,.36,1),visibility 0s linear .45s}
.st-slide.is-active{opacity:1;visibility:visible;transition:opacity .45s cubic-bezier(.22,1,.36,1),visibility 0s}
.st-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.st-slide .ak-slide{position:absolute;inset:0;opacity:1;visibility:visible;pointer-events:auto}
.st-slide .ak-st-1,.st-slide .ak-st-2,.st-slide .ak-st-3,.st-slide .ak-st-4{opacity:1;transform:none;filter:none}
.st-slide .ak-action-row,.st-slide .ak-part-focus,.st-slide .ak-segmented,.st-slide #closingBackupBtn,.st-slide #closingReplayBtn{display:none}
.st-pager{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:50;display:inline-flex;align-items:center;gap:14px;padding:7px 16px;border-radius:999px;background:rgba(24,24,27,.78);border:1px solid rgba(255,255,255,.12);color:#f5f5f7;font-size:12px}
.st-pager button{background:transparent;border:0;color:inherit;cursor:pointer;padding:2px 6px}
@media print{
  .st-wrap{position:static;overflow:visible}
  .st-pager{display:none!important}
  .st-slide{position:relative!important;width:16in;height:9in;opacity:1!important;visibility:visible!important;page-break-after:always;break-after:page;overflow:hidden}
  .st-slide:last-child{page-break-after:auto}
}
</style>
</head>
<body data-theme="${currentTheme}">
<div class="st-wrap">${pagesHtml}</div>
<div class="st-pager">
  <button type="button" onclick="go(cur-1)">&lsaquo;</button>
  <span id="pg">01 / 09</span>
  <button type="button" onclick="go(cur+1)">&rsaquo;</button>
  <button type="button" onclick="window.print()">打印 PDF</button>
</div>
<script>
var slides=[].slice.call(document.querySelectorAll('.st-slide')),cur=0;
function go(n){cur=Math.max(0,Math.min(slides.length-1,n));slides.forEach(function(s,i){s.classList.toggle('is-active',i===cur)});document.getElementById('pg').textContent=String(cur+1).padStart(2,'0')+' / 0'+slides.length;}
window.addEventListener('keydown',function(e){if(['ArrowRight','ArrowDown','Space','PageDown',' '].includes(e.key)||e.code==='Space'){e.preventDefault();go(cur+1);}else if(['ArrowLeft','ArrowUp','PageUp'].includes(e.key)){e.preventDefault();go(cur-1);}else if(e.key==='f'||e.key==='F'){if(!document.fullscreenElement)document.documentElement.requestFullscreen();else document.exitFullscreen();}});
</script>
</body>
</html>`;

    const blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'MotorLab-挑战杯汇报-苹果极简版-静态备份.html';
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
      `<div class="ak-print-page" data-act="${s.index}" data-theme="${currentTheme}">` +
        `<img class="ak-print-bg" src="${s.bgPng}" alt="${s.act.title}" />` +
        `<div class="ak-spotlight"></div>` +
        `<div class="ak-scrim"></div>` +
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
        explodeCur += (explodeTarget - explodeCur) * Math.min(1, dt * 5.0);
        writeExplode(explodeCur);
      } else if (explodeCur !== explodeTarget) {
        explodeCur = explodeTarget;
        writeExplode(explodeCur);
      }
      /* 30fps throttle for 2D oscilloscope saves half the CPU while staying fluid */
      if (act.id === 'mmf' && act5Scope && visual.extras && visual.extras.panelData && now - lastScopeTick > 32) {
        lastScopeTick = now;
        act5Scope.draw(visual.extras.panelData);
      }
    }

    /* Subtle cinematic lens FOV breath on act transition */
    if (fovPulse > 0.01) {
      fovPulse *= Math.exp(-dt * 4.5);
      stage.camera.fov = 34 + fovPulse;
      stage.camera.updateProjectionMatrix();
    } else if (Math.abs(stage.camera.fov - 34) > 0.01) {
      stage.camera.fov = 34;
      stage.camera.updateProjectionMatrix();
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

    stage.update(dt, now / 1000);
    stage.render();

    if (act.id === 'anatomy') updateCalloutPins();
    if (now - lastUiTick > 110) {
      lastUiTick = now;
      if (act.id === 'fvm') updateAct6Readout();
      if (act.id === 'telemetry') updateAct7Telemetry(false);
    }
  }

  /* ---------------- UI Binding & Init ---------------- */
  function bindUI() {
    const dotsEl = $('tbDots');
    const gridEl = $('overviewGrid');
    if (dotsEl) {
      dotsEl.innerHTML = ACTS.map((a, idx) => (
        `<button type="button" class="ak-dot${idx === 0 ? ' is-active' : ''}" data-jump="${idx}" role="tab" aria-selected="${idx === 0 ? 'true' : 'false'}" title="${a.badge} · ${a.title}" aria-label="${a.title}"></button>`
      )).join('');
      dotsEl.addEventListener('click', (e) => {
        const b = e.target.closest('[data-jump]');
        if (b) goToAct(Number(b.dataset.jump));
      });
    }
    if (gridEl) {
      gridEl.innerHTML = ACTS.map((a, idx) => (
        `<button type="button" class="ak-ov-item${idx === 0 ? ' is-active' : ''}" data-jump="${idx}">` +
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
    $('btnTheme').addEventListener('click', () => setTheme(currentTheme === 'dark' ? 'light' : 'dark'));
    $('btnOverview').addEventListener('click', () => setModal('overviewModal', true));
    $('btnBackup').addEventListener('click', () => setModal('backupModal', true));
    $('closingBackupBtn').addEventListener('click', () => setModal('backupModal', true));
    const replayBtn = $('closingReplayBtn');
    if (replayBtn) {
      replayBtn.addEventListener('click', () => {
        resetTimer();
        goToAct(0);
      });
    }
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

    /* Act 03: Live 4-Machine Family Switcher (Zero-Lag Cached Instant Swap) */
    const mCards = $('act3MachineCards');
    if (mCards) {
      mCards.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-demo-machine]');
        if (!btn) return;
        const id = btn.dataset.demoMachine;
        const preset = MACHINE_PRESETS[id];
        if (!preset) return;
        Object.assign(ACTS[2], {
          machine: id,
          dir: preset.dir,
          distMul: preset.distMul,
          offsetX: preset.offsetX,
          offsetY: preset.offsetY,
          ambience: preset.ambience,
          exposure: preset.exposure,
          fieldVisible: preset.fieldVisible,
          inputs: preset.inputs
        });
        syncAct3Spotlight(id);
        const token = cancelPendingShutter();
        const shutter = $('deckShutter');
        inShutter = true;
        if (shutter) shutter.classList.add('is-flash');
        shutterTimer = setTimeout(() => {
          if (token !== transitionToken || currentAct !== 2) return;
          mountMachine(id, ACTS[2], true);
          applyStageMood(ACTS[2]);
          computeCameraGoal(ACTS[2]);
          stage.camera.position.copy(camGoalPos);
          stage.controls.target.copy(camGoalTarget);
          stage.controls.update();
          shutterEndTimer = setTimeout(() => {
            if (token !== transitionToken) return;
            inShutter = false;
            if (shutter) shutter.classList.remove('is-flash');
          }, 75);
        }, 75);
      });
    }

    /* Act 04: Synchronous Motor Explode <-> Assemble Toggle & Interactive Part Spotlighting */
    const setAct4Exploded = (willExplode) => {
      explodeTarget = willExplode ? ACT4_EXPLODE_AMOUNT : 0;
      ACTS[3].explode = explodeTarget;
      ACTS[3].useExplodedBounds = willExplode;
      ACTS[3].dir = willExplode ? [0.34, 0.24, 0.91] : [0.62, 0.25, 0.74];
      ACTS[3].distMul = willExplode ? 2.66 : 2.86;
      ACTS[3].offsetX = willExplode ? -0.26 : -0.38;
      ACTS[3].offsetY = willExplode ? 0.02 : 0.05;
      document.body.classList.toggle('is-act4-assembled', !willExplode);
      stage.setExplodedLighting(willExplode);
      computeCameraGoal(ACTS[3]);
      const txt = $('act4ExplodeText');
      if (txt) txt.textContent = willExplode ? '合拢装配体' : '展开三维剖解';
      if (!willExplode) clearPartSpotlight();
    };
    const expBtn = $('act4ExplodeToggle');
    if (expBtn) {
      expBtn.addEventListener('click', () => setAct4Exploded(explodeTarget < 0.28));
    }
    const focusBar = $('act4PartFocus');
    if (focusBar) {
      focusBar.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-focus-part]');
        if (!btn) return;
        const partId = btn.dataset.focusPart;
        if (explodeTarget < 0.28 && partId !== 'all') setAct4Exploded(true);
        applyPartSpotlight(partId);
      });
    }

    /* Act 05: Live Rotating Field Fault Cases */
    const caseBar = $('act5CaseBar');
    if (caseBar) {
      caseBar.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-field-case]');
        if (!btn || !simState) return;
        const cid = btn.dataset.fieldCase;
        simState.fieldDemo = Object.assign(simState.fieldDemo || {}, { caseId: cid, view: 'phases+sum' });
        caseBar.querySelectorAll('[data-field-case]').forEach((b) => b.classList.toggle('is-active', b === btn));
      });
    }

    /* Act 06: Live DC FVM No-Load Excitation (Ia = 0) vs Heavy-Load Armature Reaction (Instant Memo Hit) */
    const loadBar = $('act6LoadBar');
    if (loadBar) {
      loadBar.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-dc-load]');
        if (!btn || !machine || machine.id !== 'dc') return;
        const load = Number(btn.dataset.dcLoad);
        inputs.loadTorque = load;
        inputs.armatureVoltage = load > 0 ? 220 : 0;
        if (load === 0) {
          simState.omega = 0;
          simState.ia = 0;
        }
        if (machine.sim.onInput) machine.sim.onInput(simState, inputs, visual);
        for (let k = 0; k < 60; k += 1) machine.sim.step(simState, 0.04, inputs, visual);
        if (machine.sim.animate) machine.sim.animate(simState, 0.016, inputs, visual);
        updateAct6Readout();
        setTimeout(() => {
          if (machine && machine.id === 'dc' && simState && visual) {
            if (machine.sim.animate) machine.sim.animate(simState, 0.016, inputs, visual);
            updateAct6Readout();
          }
        }, 190);
        loadBar.querySelectorAll('[data-dc-load]').forEach((b) => b.classList.toggle('is-active', b === btn));
      });
    }

    /* Act 07: Live Synchronous Load Slider & Chart Tab (zero time-step jump on drag!) */
    const syncSlider = $('act7LoadSlider');
    if (syncSlider) {
      syncSlider.addEventListener('input', () => {
        if (!machine || machine.id !== 'synchronous') return;
        inputs.loadTorque = Number(syncSlider.value);
        /* Only update delta & operating point without advancing fieldAngle/time — prevents motor jumping on drag */
        if (machine.sim.onInput) machine.sim.onInput(simState, inputs, visual);
        if (machine.sim.animate) machine.sim.animate(simState, 0, inputs, visual);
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

    /* Clicker & Keyboard Shortcuts */
    window.addEventListener('keydown', (e) => {
      const isRange = e.target && e.target.tagName === 'INPUT' && e.target.type === 'range' && !!e.target.closest('.ak-slide.is-active');
      if (e.target && (/TEXTAREA|SELECT/.test(e.target.tagName) || (e.target.tagName === 'INPUT' && e.target.type !== 'range'))) return;
      if (isRange && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown')) return;
      const modalOpen = !!document.querySelector('.ak-modal.is-open');
      if (e.key === 'Escape') {
        if (modalOpen) { closeAllModals(); return; }
        if (notesDrawer.classList.contains('is-open')) { toggleNotes(); return; }
        return;
      }
      if (modalOpen) return;

      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown' || e.code === 'Space') {
        e.preventDefault();
        goToAct(currentAct + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        goToAct(currentAct - 1);
      } else if (e.key >= '1' && e.key <= '9') {
        goToAct(Number(e.key) - 1);
      } else if (e.key === 't' || e.key === 'T') {
        setTheme(currentTheme === 'dark' ? 'light' : 'dark');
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
    configureAppleStudioStage();

    stage.controls.addEventListener('start', () => {
      userDragging = true;
      userManualCamera = true;
    });
    stage.controls.addEventListener('end', () => {
      userDragging = false;
    });

    bindUI();
    paintTimer();
    goToAct(0, { snap: true, silent: true });
    requestAnimationFrame(tick);

    /* Gently pre-build all 4 machines & solve DC FVM in tiny ~2ms idle slices */
    schedulePrewarm(260);

    global.__MOTORLAB_APPLE_DECK__ = {
      goToAct,
      setTheme,
      applyPartSpotlight,
      captureAllActsForBackup,
      exportStandaloneStaticHtml,
      acts: ACTS,
      machineCache
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
