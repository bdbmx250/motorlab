/* 直流电机 — 他励直流电动机，剖切结构 + 实时教学仿真。 */
(function (global) {
  const ML = global.MotorLab;
  const THREE = global.THREE;

  const ACCENT = '#57dcff';

  /* 教学样机默认参数（SI 单位，标注为教学样机，不对应厂家铭牌）。
     仿真运行时使用 state.params 中的可编辑副本。 */
  const P = {
    vRated: 220,
    Ke: 1.6,                   // V·s/rad，反电动势系数（归一到每极磁通）
    Kt: 1.6,                   // N·m/A，转矩系数
    Ra: 0.6,                   // Ω，电枢回路总电阻
    J: 0.08,                   // kg·m²，转动惯量
    B: 0.004                   // N·m·s/rad，粘性阻尼
  };
  const UF = 110;              // V，他励励磁电源
  const PHI0 = 1.0;            // 每极磁通饱和值（标幺）
  const PHI_R = 0.03;          // 剩磁（标幺）
  const IF0 = 0.9;             // A，磁化曲线拐点电流
  const IA_LIMIT = 900;        // A，显示/数值保护
  const OMEGA_MAX = Math.PI * 2 * 3600 / 60; // 机械限速（约 3600 rpm）
  const VISUAL_SCALE = 0.045;  // 3D 转子可视转速缩放

  function paramsOf(source) {
    if (!source) return P;
    const params = source.params || source;
    return Object.assign({}, P, params);
  }

  function fluxOf(ifA) {
    return PHI_R + (PHI0 - PHI_R) * Math.tanh(Math.max(0, ifA) / IF0);
  }

  function rpmOf(omega) {
    return omega * 60 / (2 * Math.PI);
  }

  /* 稳态解析解：用于特性曲线，和时域积分共用同一组方程。 */
  function steadyState(U, If, TL, source) {
    const p = paramsOf(source);
    const phi = fluxOf(If);
    const k = Math.max(0.02, p.Kt * phi);
    const kE = Math.max(0.02, p.Ke * phi);
    const Ra = Math.max(0.01, p.Ra);
    const B = Math.max(0, p.B);
    const omega = ML.clamp((U - Ra * TL / k) / (kE + Ra * B / k), -OMEGA_MAX, OMEGA_MAX);
    const ia = (TL + B * omega) / k;
    const p1 = U * ia + UF * If;
    const p2 = TL * omega;
    return {
      phi: phi,
      omega: omega,
      ia: ia,
      e: kE * omega,
      torque: k * ia,
      p1: p1,
      p2: p2,
      eta: p1 > 1 ? ML.clamp(p2 / p1 * 100, 0, 100) : 0
    };
  }

  function updateRotor(visual, state) {
    if (!visual || !visual.groups) return;
    const g = visual.groups;
    const angle = state.visualAngle;
    if (g.armatureCore) g.armatureCore.rotation.x = angle;
    if (g.armatureWinding) g.armatureWinding.rotation.x = angle;
    if (g.commutator) g.commutator.rotation.x = angle;
    if (g.shaft) g.shaft.rotation.x = angle;
  }

  /* 磁通箭头：普通混合、半透明、参与深度测试，只作为场线提示，不遮挡模型。 */
  function addFluxArrow(parent, from, to, color) {
    const dir = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const len = Math.max(0.001, dir.length());
    const axis = dir.clone().normalize();
    const material = ML.makeBasic(color, 0.36, {
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, len * 0.74, 6), material);
    shaft.position.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
    shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
    parent.add(shaft);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 8), material);
    head.position.set(to[0], to[1], to[2]).addScaledVector(axis, -0.07);
    head.quaternion.copy(shaft.quaternion);
    parent.add(head);
    return material;
  }

  ML.registerMachine({
    id: 'dc',
    order: 2,
    title: '直流电机',
    en: 'DC MACHINE',
    cardEn: 'SEPARATELY EXCITED DC MOTOR',
    accent: ACCENT,
    blurb: '主磁极、电枢与换向器共同完成直流的机电能量转换。改变电枢电压、励磁电流和负载转矩，观察启动电流冲击、转速与机械特性。',
    topics: ['换向与电刷', 'E/T 公式', '启动与调速', '机械特性'],
    structureTitle: '磁极、电枢与换向器',
    structureNote: '机座内壁安装主磁极与换向极，电枢铁心嵌放电枢绕组，换向器与电刷把外部直流转换为绕组内的交变电流。前端剖开，换向器与电刷完全暴露。',
    structureFoot: '3 kW · 220 V · 1500 rpm',
    consoleTitle: '运行控制',
    consoleKicker: '电枢与励磁',
    consoleLead: '调节电枢电压、励磁与负载，观察转速、电流与效率。',
    consoleTag: 'DC MACHINE / SIM',
    stageMode: 'DC MACHINE / CUTAWAY',
    fieldLabel: '主磁场',
    ctaSub: '公式 · 换向 · 启动 · 特性',
    knowledgeMeta: 'COMMUTATION / EMF / TORQUE / CHARACTERISTIC',
    fieldViewDirection: [1, 0.16, 0.22],
    defaultAxialView: true,
    /* Isolate the rotor while the teaching section is displayed. */
    fieldContextParts: ['armatureCore', 'armatureWinding', 'shaft'],
    /* 教材视图：磁场展示整体绕局部 X 轴转 90°，使 N 极在左、S 极在右、
     * 主磁力线水平、中性线竖直。由 workbench 在进入/退出磁场视图时应用与还原。 */
    fieldContextRotationX: Math.PI / 2,
    /* Frame the rotor and the labels around the compact field section. */
    fieldFitBox: [-1.80, -1.54, -1.54, 1.45, 1.54, 1.54],
    viewDirection: [0.62, 0.3, 0.72],
    fitPadding: 1.0,
    explodePadding: 0.92,
    explodeDuration: 1000,
    legend: [
      { color: '#57dcff', label: '电枢与主磁场' },
      { color: '#ffc66b', label: '励磁回路' },
      { color: '#66e6c2', label: '机械输出' }
    ],
    cardArt: `
      <svg viewBox="0 0 240 240" fill="none" stroke="currentColor" stroke-width="1.3">
        <circle cx="104" cy="120" r="76" opacity=".52"/>
        <path d="M104 44a76 76 0 0 1 0 152" stroke-width="2.2" opacity=".9"/>
        <path d="M18 120h10M180 120h10" opacity=".5"/>
        <rect x="72" y="48" width="64" height="17" rx="3" opacity=".85"/>
        <rect x="72" y="175" width="64" height="17" rx="3" opacity=".85"/>
        <path d="M58 66c-9 14-9 96 0 110M150 66c9 14 9 96 0 110" opacity=".42"/>
        <circle cx="104" cy="120" r="44" opacity=".9"/>
        <circle cx="104" cy="120" r="30" opacity=".35" stroke-dasharray="3 5"/>
        <path d="M104 76v-7M104 171v-7M60 120h-7M155 120h-7M73 89l-5-5M136 151l5 5M135 89l5-5M73 151l-5 5" opacity=".55"/>
        <path d="M104 120h96" stroke-width="2.2" opacity=".92"/>
        <rect x="184" y="108" width="24" height="24" rx="3" opacity=".9"/>
        <path d="M196 108v-12M196 132v12" opacity=".55"/>
        <path d="M160 94v52M188 96v48" opacity=".5"/>
        <circle cx="104" cy="120" r="10" opacity=".85"/>
        <rect x="76" y="24" width="56" height="10" rx="2" opacity=".8"/>
        <path d="M86 34v10M104 34v9M122 34v10" opacity=".55"/>
        <path d="M58 206c10 8 22 11 36 12M150 206c-10 8-22 11-36 12" opacity=".3"/>
      </svg>
    `,
    parts: [
      {
        id: 'frame', index: '01', name: '机座', en: 'FRAME / YOKE', mass: 96,
        description: '机座由铸铁或钢板焊接而成，既是主磁极的安装基础，也构成主磁通回路的一部分。前端剖开后可以看到磁极与电枢之间的气隙。',
        specs: [['材料', '灰铸铁 / 钢板'], ['结构', '整体式机座'], ['安装', '底脚式']],
        material: '铸铁 / 结构钢', accent: '#7fb2c4', anchor: [0.9, 1.34, 0.42],
        explode: [0, 0, -3.2]
      },
      {
        id: 'mainPole', index: '02', name: '主磁极与励磁绕组', en: 'MAIN POLES & FIELD WINDING', mass: 48,
        description: '主磁极铁心套有励磁绕组，通入直流励磁电流后建立主磁场。磁极极性沿圆周交替排列，本模型采用 N、S 两极限教学结构。',
        specs: [['极数', '2 极'], ['励磁', '他励 DC'], ['绕组', '铜线绕制']],
        material: '硅钢 / 铜绕组', accent: '#ffc66b', anchor: [-0.15, 0.84, 0.34],
        explode: [0, 3.2, 0]
      },
      {
        id: 'interpole', index: '03', name: '换向极', en: 'COMMUTATING POLES', mass: 12,
        description: '换向极装在主磁极之间，其绕组与电枢串联。换向极磁场抵消换向区电枢反应磁通，减小电刷下的火花。',
        specs: [['数量', '2 个'], ['绕组', '与电枢串联'], ['作用', '改善换向']],
        material: '硅钢 / 铜绕组', accent: '#8fd7e8', anchor: [-0.15, 0.12, 1.22],
        explode: [0, 2.0, 3.2]
      },
      {
        id: 'armatureCore', index: '04', name: '电枢铁心', en: 'ARMATURE CORE', mass: 42,
        description: '电枢铁心由硅钢片叠压而成，外圆冲有槽，用于嵌放电枢绕组。叠片结构可以减小旋转时磁通交变引起的涡流损耗。',
        specs: [['材料', '0.5 mm 硅钢叠片'], ['槽数', '18'], ['直径', 'Ø156 mm']],
        material: '冷轧硅钢片', accent: '#57dcff', anchor: [-0.15, 0.62, 0.56],
        explode: [0, 0, 0]
      },
      {
        id: 'armatureWinding', index: '05', name: '电枢绕组', en: 'ARMATURE WINDING', mass: 26,
        description: '电枢绕组嵌放在电枢槽内，通过换向器与电刷接入外部电路。转子旋转时，绕组中的感应电动势方向随位置交变，经换向器整流后输出。',
        specs: [['导线', '高强度漆包铜线'], ['槽数', '18'], ['连接', '换向器']],
        material: '铜绕组 / 绝缘漆', accent: '#7ce7ff', anchor: [0.55, 0.52, 0.5],
        explode: [0, 0, 0]
      },
      {
        id: 'commutator', index: '06', name: '换向器', en: 'COMMUTATOR', mass: 18,
        description: '换向器由若干铜换向片和云母绝缘片组成，随电枢一起旋转。它与静止电刷滑动接触，把外部直流电流分配给不断换位的电枢绕组。',
        specs: [['换向片', '24 片'], ['绝缘', '云母'], ['安装', '压装在转轴上']],
        material: '硬铜 / 云母', accent: '#ffd27a', anchor: [1.75, 0.34, 0.34],
        explode: [2.4, 0, 0]
      },
      {
        id: 'brushes', index: '07', name: '电刷与刷架', en: 'BRUSHES & BRUSH GEAR', mass: 6,
        description: '电刷由石墨制成，被弹簧压在换向器表面，静止不动。刷架、刷握与引线把电刷电流引到外部端子，换向质量直接影响火花与寿命。',
        specs: [['电刷', '石墨'], ['数量', '2 组'], ['压紧', '弹簧']],
        material: '石墨 / 黄铜 / 绝缘件', accent: '#ffb066', anchor: [1.75, 0.96, 0.05],
        explode: [0, 6.2, 1.6]
      },
      {
        id: 'endShield', index: '08', name: '前后端盖', en: 'END SHIELDS', mass: 30,
        description: '端盖固定轴承并支撑转轴，同时把电枢封闭在机座内。剖切后可以看到端盖上的轴承室与固定螺栓。',
        specs: [['材料', '铸铁'], ['轴承', '滚动轴承'], ['固定', '螺栓连接']],
        material: '灰铸铁 / 轴承钢', accent: '#9ab6c2', anchor: [1.31, 0.62, 1.0],
        explode: [0, 0, 4.0]
      },
      {
        id: 'shaft', index: '09', name: '转轴', en: 'SHAFT', mass: 22,
        description: '转轴传递电磁转矩并支撑电枢、换向器与轴承。轴伸端通过联轴器拖动负载，剖切模型中可以清楚看到轴与电枢的同轴关系。',
        specs: [['材料', '45 钢'], ['轴伸', '单轴伸'], ['连接', '联轴器']],
        material: '优质碳素钢', accent: '#c3d6de', anchor: [2.2, 0.16, 0.1],
        explode: [0, 0, 0]
      },
      {
        id: 'terminalBox', index: '10', name: '接线盒', en: 'TERMINAL BOX', mass: 5,
        description: '敞开式工业四端子接线排：左侧大电流区 A1/A2 为粗黄铜柱，配红/蓝极性环和铜排母线头，可接电枢电源或起动/调速电阻；右侧励磁区 F1/F2 为细黄铜柱，配红/黑极性环，接他励直流电源或磁场变阻器，两区之间由绝缘隔板隔开。',
        specs: [['电枢', 'A1 · A2'], ['励磁', 'F1 · F2'], ['结构', '绝缘分区 / IP54']],
        material: '钢板 / 电木 / 黄铜', accent: '#b8cdd6', anchor: [-0.75, 2.1, 0.2],
        explode: [-2.2, 1.6, 0]
      }
    ],
    controls: [
      { id: 'armatureVoltage', label: '电枢电压', en: 'ARMATURE VOLTAGE', min: 0, max: 440, step: 1, value: 220, unit: 'V', digits: 0, accent: '#57dcff', scaleMin: '0', scaleMax: '440' },
      { id: 'fieldCurrent', label: '励磁电流', en: 'FIELD CURRENT', min: 0, max: 2, step: 0.02, value: 1.1, unit: 'A', digits: 2, accent: '#ffc66b', scaleMin: '0', scaleMax: '2.0', className: 'accent-amber' },
      { id: 'loadTorque', label: '负载转矩', en: 'LOAD TORQUE', min: 0, max: 40, step: 0.5, value: 12, unit: 'N·m', digits: 1, accent: '#66e6c2', scaleMin: '0', scaleMax: '40', className: 'accent-mint' }
    ],
    metrics: [
      { id: 'speed', cn: '机械转速', label: 'MECHANICAL SPEED', unit: 'rpm', digits: 0, max: 3600, accent: '#57dcff' },
      { id: 'current', cn: '电枢电流', label: 'ARMATURE CURRENT', unit: 'A', digits: 1, max: 300, accent: '#ffc66b' },
      { id: 'torque', cn: '电磁转矩', label: 'ELECTROMAGNETIC TORQUE', unit: 'N·m', digits: 1, max: 60, accent: '#66e6c2' },
      { id: 'efficiency', cn: '效率', label: 'EFFICIENCY', unit: '%', digits: 1, max: 100, accent: '#b49bff' }
    ],
    dataFields: [
      { id: 'emf', label: 'E' },
      { id: 'flux', label: 'Φ' },
      { id: 'copper', label: 'P_Cu' },
      { id: 'power', label: 'P₂' }
    ],
    charts: [
      { id: 'mech', label: '机械特性', title: '转速—电磁转矩特性' },
      { id: 'current', label: '电流—负载', title: '电枢电流—负载转矩' },
      { id: 'eff', label: '效率—负载', title: '效率—负载转矩' }
    ],
    params: [
      { id: 'vRated', label: '额定电枢电压', en: 'RATED ARMATURE VOLTAGE', unit: 'V', min: 110, max: 440, step: 5, value: 220, digits: 0, accent: ACCENT, hint: '额定电压是机械特性参考曲线的基准；运行电压仍由上方滑块调节。' },
      { id: 'tRated', label: '额定负载转矩 Tₙ', en: 'RATED LOAD TORQUE', unit: 'N·m', min: 2, max: 40, step: 0.5, value: 12, digits: 1, accent: ACCENT, partId: 'shaft', partName: '09 转轴', hint: '额定功率与额定转速对应的轴输出转矩 Tₙ = 9550 Pₙ / nₙ；修改后运行页负载转矩将同步到该额定值。' },
      { id: 'Ra', label: '电枢电阻 Rₐ', en: 'ARMATURE RESISTANCE', unit: 'Ω', min: 0.05, max: 3, step: 0.01, value: 0.6, digits: 2, accent: ACCENT, hint: 'Rₐ 增大，机械特性变软、铜耗上升、效率下降，但直接起动电流会减小。' },
      { id: 'Ke', label: '反电动势系数 Kₑ', en: 'EMF CONSTANT', unit: 'V·s/rad', min: 0.4, max: 4, step: 0.01, value: 1.6, digits: 2, accent: ACCENT, hint: 'Kₑ 增大，同样电压下转速降低；弱磁升速相当于有效 Kₑ 减小。' },
      { id: 'Kt', label: '转矩系数 Kₜ', en: 'TORQUE CONSTANT', unit: 'N·m/A', min: 0.4, max: 4, step: 0.01, value: 1.6, digits: 2, accent: ACCENT, hint: 'Kₜ 增大，同样电流产生更大转矩，启动更有力；稳态时 Kₜ 与 Kₑ 应接近。' },
      { id: 'J', label: '转动惯量 J', en: 'INERTIA', unit: 'kg·m²', min: 0.01, max: 1, step: 0.005, value: 0.08, digits: 3, accent: ACCENT, hint: 'J 只影响启动/调速的动态快慢；越大响应越慢，稳态转速不变。' },
      { id: 'B', label: '粘性阻尼 B', en: 'VISCOUS DAMPING', unit: 'N·m·s/rad', min: 0, max: 0.05, step: 0.001, value: 0.004, digits: 3, accent: ACCENT, hint: 'B 增大相当于增加空载制动转矩，空载转速略降、损耗增加。' }
    ],
    design: {
      targets: [
        { id: 'pn', label: '额定功率', unit: 'kW', min: 0.5, max: 30, step: 0.25, value: 3, digits: 2 },
        { id: 'un', label: '额定电枢电压', unit: 'V', min: 110, max: 440, step: 5, value: 220, digits: 0 },
        { id: 'nN', label: '额定转速', unit: 'rpm', min: 500, max: 3600, step: 50, value: 1500, digits: 0 },
        { id: 'eff', label: '效率下限', unit: '%', min: 60, max: 92, step: 0.5, value: 82, digits: 1 },
        { id: 'ifRated', label: '额定励磁电流', unit: 'A', min: 0.4, max: 2, step: 0.05, value: 1.1, digits: 2 }
      ],
      generate(targets) {
        const t = Object.assign({ pn: 3, un: 220, nN: 1500, eff: 82, ifRated: 1.1 }, targets || {});
        const pn = ML.clamp(Number(t.pn) || 3, 0.5, 30);
        const un = ML.clamp(Number(t.un) || 220, 110, 440);
        const nN = ML.clamp(Number(t.nN) || 1500, 500, 3600);
        const eff = ML.clamp(Number(t.eff) || 82, 60, 92);
        const ifRated = ML.clamp(Number(t.ifRated) || 1.1, 0.4, 2);
        const phi = fluxOf(ifRated);
        const omega = nN * Math.PI / 30;
        const ia = pn * 1000 / (un * eff / 100);
        /* C_e and C_t are the same SI constant when flux is in Wb; here Ke/Kt are
           normalised to the rated flux, so start from U/(ωΦ) and let the load drop
           settle the actual speed. */
        const Ke = ML.clamp(un / Math.max(1, omega * phi), 0.2, 4);
        let params = {
          vRated: un,
          Ke: Ke,
          Kt: Ke,
          Ra: ML.clamp(0.045 * un / Math.max(0.5, ia), 0.05, 3),
          J: ML.clamp(0.08 * (pn / 3) * Math.pow(1500 / nN, 2), 0.01, 1),
          B: ML.clamp(0.004 * Math.sqrt(pn / 3), 0.0005, 0.05)
        };
        const TL = 9550 * pn / nN;
        params.tRated = ML.clamp(Number(TL.toFixed(1)), 2, 40);
        let op = steadyState(un, ifRated, TL, params);
        for (let i = 0; i < 10 && op.eta < eff; i += 1) {
          params.Ra = Math.max(0.05, params.Ra * 0.88);
          op = steadyState(un, ifRated, TL, params);
        }
        return {
          params: params,
          summary: [
            { label: '额定转矩 T_N', value: TL.toFixed(1) + ' N·m' },
            { label: '电枢电流（估算）', value: ia.toFixed(1) + ' A' },
            { label: 'Kₑ = Kₜ', value: params.Ke.toFixed(2) },
            { label: '电枢电阻 Rₐ', value: params.Ra.toFixed(2) + ' Ω' },
            { label: '转动惯量 J', value: params.J.toFixed(3) + ' kg·m²' },
            { label: '直接起动电流 U/Rₐ', value: (un / params.Ra).toFixed(0) + ' A' },
            { label: '额定点转速（估算）', value: rpmOf(op.omega).toFixed(0) + ' rpm' },
            { label: '估算效率', value: op.eta.toFixed(1) + ' %' }
          ],
          warnings: op.eta + 0.4 < eff ? ['效率下限未达到：继续减小 Rₐ 或降低励磁损耗。'] : [],
          note: '按 E = KₑΦω、T = KₜΦIₐ 与稳态功率平衡估算，不是电机设计程序。'
        };
      },
      overview(params) {
        const p = params || P;
        const ratedTL = Number(p.tRated) || 12;
        const op = steadyState(p.vRated, 1.1, ratedTL, p);
        const n0 = rpmOf(p.vRated / Math.max(0.05, p.Ke * fluxOf(1.1)));
        const nN = rpmOf(op.omega);
        const pN = ratedTL * op.omega / 1000;
        const start = p.vRated / Math.max(0.01, p.Ra);
        return [
          { label: '额定电枢电压 U_N', value: p.vRated.toFixed(0) + ' V' },
          { label: '理想空载转速 n₀', value: n0.toFixed(0) + ' rpm' },
          { label: '额定负载转速 n_N', value: nN.toFixed(0) + ' rpm' },
          { label: '额定负载转矩 T_N', value: ratedTL.toFixed(1) + ' N·m' },
          { label: '额定电枢电流 I_N', value: op.ia.toFixed(1) + ' A' },
          { label: '额定输出功率 P_N', value: pN.toFixed(2) + ' kW' },
          { label: '直接起动电流', value: start.toFixed(0) + ' A' },
          { label: '额定点效率 η_N', value: op.eta.toFixed(1) + ' %' }
        ];
      },
      assess(params, ctx) {
        const p = params || P;
        const inputs = (ctx && ctx.inputs) || {};
        const U = Number(inputs.armatureVoltage) || 0;
        const If = Number(inputs.fieldCurrent) || 0;
        const TL = Number(inputs.loadTorque) || 0;
        const start = U / Math.max(0.01, p.Ra);
        const op = steadyState(U, If, TL, p);
        const notes = [];
        if (start > 500) notes.push({ tone: 'bad', title: '起动电流过大', text: '当前 U/Rₐ ≈ ' + start.toFixed(0) + ' A，直接起动会冲击电刷与换向器。可增大 Rₐ 或采用降压启动。' });
        else if (start > 250) notes.push({ tone: 'warn', title: '起动电流偏高', text: 'U/Rₐ ≈ ' + start.toFixed(0) + ' A，检查是否需要启动电阻。' });
        if (p.Ra > 1.2) notes.push({ tone: 'warn', title: 'Rₐ 偏大', text: '机械特性变软、铜耗增加，额定点效率约 ' + op.eta.toFixed(1) + '%。' });
        if (p.Ke > 2.6 && U < 220) notes.push({ tone: 'warn', title: 'Kₑ 偏大 / 电压偏低', text: '转速可能过低，甚至无法建立足够反电动势。' });
        if (p.J < 0.03) notes.push({ tone: 'warn', title: '惯量偏小', text: '启动电流冲击时间很短，曲线可能抖动；J = ' + p.J.toFixed(3) + ' kg·m²。' });
        if (!notes.length) notes.push({ tone: 'good', title: '参数组合可运行', text: '额定点转速 ' + rpmOf(op.omega).toFixed(0) + ' rpm，效率 ' + op.eta.toFixed(1) + '%，起动电流 ' + start.toFixed(0) + ' A。' });
        return notes;
      }
    },
    sim: {
      create(machine) {
        const params = {};
        ((machine && machine.params) || []).forEach((param) => { params[param.id] = param.value; });
        /* 默认工况（220 V / 1.1 A / 12 N·m）从稳态出发，首屏即为稳定工作点。 */
        const initial = steadyState(220, 1.1, 12, params);
        return {
          t: 0,
          animT: 0,
          omega: initial.omega,
          ia: initial.ia,
          torque: initial.torque,
          phi: initial.phi,
          theta: 0,
          visualAngle: 0,
          locked: false,
          params: params
        };
      },
      setMode(state, mode) {
        state.locked = mode === 'locked';
        if (state.locked) state.omega = 0;
      },
      onInput(state, inputs) {
        const p = paramsOf(state);
        const Ra = Math.max(0.01, p.Ra);
        if (state.locked) {
          state.omega = 0;
          state.phi = fluxOf(inputs.fieldCurrent);
          state.ia = ML.clamp(inputs.armatureVoltage / Ra, -IA_LIMIT, IA_LIMIT);
          state.torque = p.Kt * state.phi * state.ia;
          return;
        }
        const phi = fluxOf(inputs.fieldCurrent);
        state.phi = phi;
        state.ia = ML.clamp((inputs.armatureVoltage - p.Ke * phi * state.omega) / Ra, -IA_LIMIT, IA_LIMIT);
        state.torque = p.Kt * phi * state.ia;
      },
      step(state, dt, inputs, visual) {
        const p = paramsOf(state);
        const U = inputs.armatureVoltage;
        const If = inputs.fieldCurrent;
        const TL = inputs.loadTorque;
        const phi = fluxOf(If);
        const Ra = Math.max(0.01, p.Ra);
        const J = Math.max(0.005, p.J);
        const B = Math.max(0, p.B);
        state.phi = phi;
        const h = Math.min(dt, 0.05);
        if (state.locked) {
          state.omega = 0;
          state.ia = ML.clamp(U / Ra, -IA_LIMIT, IA_LIMIT);
          state.torque = p.Kt * phi * state.ia;
          state.t += h;
          updateRotor(visual, state);
          return;
        }
        const substeps = Math.max(1, Math.min(40, Math.ceil(h / 0.004)));
        const hs = h / substeps;
        for (let i = 0; i < substeps; i += 1) {
          const e = p.Ke * phi * state.omega;
          const ia = ML.clamp((U - e) / Ra, -IA_LIMIT, IA_LIMIT);
          const torque = p.Kt * phi * ia;
          const dOmega = (torque - TL - B * state.omega) / J;
          state.omega = ML.clamp(state.omega + dOmega * hs, -OMEGA_MAX, OMEGA_MAX);
          state.ia = ia;
          state.torque = torque;
          state.theta += state.omega * hs;
          state.t += hs;
        }
        state.visualAngle += state.omega * h * VISUAL_SCALE;
        updateRotor(visual, state);
      },
      animate(state, dt, inputs, visual) {
        state.animT += dt;
        const p = paramsOf(state);
        const If = Number(inputs.fieldCurrent) || 0;
        const phi = fluxOf(If);
        const norm = ML.clamp((phi - PHI_R) / (PHI0 - PHI_R), 0, 1);
        const extras = (visual && visual.extras) || {};
        /* Legacy per-unit values remain only as a fallback for the panel before
         * the first 2D solve finishes.  All displayed field data below come
         * from the same solver result. */
        const Ba = ML.clamp(Math.abs(state.ia) / 180, 0, 1.1) * norm * 0.85;
        let shift = 0;
        let solution = null;
        let solverStatus = null;
        if (extras.dcField && extras.dcField.update) {
          const fieldUpdate = extras.dcField.update({
            fieldCurrent: If,
            armatureCurrent: state.ia,
            rotorAngle: state.visualAngle || 0,
            omega: state.omega || 0
          });
          solution = fieldUpdate && fieldUpdate.result ? fieldUpdate.result : null;
          solverStatus = fieldUpdate ? {
            ready: fieldUpdate.ready,
            solving: fieldUpdate.solving,
            progress: fieldUpdate.progress
          } : null;
          if (fieldUpdate && Number.isFinite(fieldUpdate.shift)) shift = fieldUpdate.shift;
        }
        const materials = extras.fieldMaterials || [];
        for (let i = 0; i < materials.length; i += 1) {
          materials[i].opacity = 0.18 + norm * 0.55; /* steady, no AC flicker */
        }
        const sparks = extras.sparks || [];
        const level = ML.clamp(Math.abs(state.ia) / 140, 0, 1);
        for (let i = 0; i < sparks.length; i += 1) {
          const mesh = sparks[i];
          if (!mesh || !mesh.material) continue;
          const flicker = 0.5 + 0.5 * Math.sin(state.animT * (46 + i * 13) + i * 1.9);
          mesh.material.opacity = (0.08 + level * 0.5) * flicker;
        }
        extras.panelData = {
          kind: 'dc',
          gapRatio: extras.gapRatio,
          wt: state.visualAngle || 0,
          Fm: ML.clamp(If / 1.1 * (p.Ke / 1.6), 0.05, 1.8),
          phi: phi,
          ia: state.ia,
          ifA: If,
          bm: norm,
          ba: Ba,
          iaSign: state.ia >= 0 ? 1 : -1,
          shiftDeg: solution ? solution.diagnostics.neutral.shiftDeg : shift * 180 / Math.PI,
          solution: solution,
          geometry: extras.dcField && extras.dcField.solver ? extras.dcField.solver.geometry : null,
          solverStatus: solverStatus
        };
      },
      readout(state, inputs) {
        const p = paramsOf(state);
        const U = inputs.armatureVoltage;
        const If = inputs.fieldCurrent;
        const TL = inputs.loadTorque;
        const phi = state.phi || fluxOf(If);
        const e = p.Ke * phi * state.omega;
        const p1 = U * state.ia + UF * If;
        const p2 = TL * state.omega;
        const copper = state.ia * state.ia * Math.max(0.01, p.Ra);
        const efficiency = p1 > 1 ? ML.clamp(p2 / p1 * 100, 0, 100) : 0;
        const notes = [];
        if (If < 0.12) notes.push('励磁过弱');
        if (Math.abs(state.omega) >= OMEGA_MAX * 0.98) notes.push('转速受限');
        if (state.ia > 120) notes.push('启动电流冲击');
        const legend = '<span class="legend-item" style="color:#57dcff"><i style="background:#57dcff"></i>电枢回路 Ia</span>' +
          '<span class="legend-item" style="color:#ffc66b"><i style="background:#ffc66b"></i>励磁回路 If</span>' +
          '<span class="legend-item" style="color:#66e6c2"><i style="background:#66e6c2"></i>机械输出 T·ω</span>';
        return {
          metrics: {
            speed: rpmOf(state.omega),
            current: state.ia,
            torque: state.torque,
            efficiency: efficiency
          },
          data: {
            emf: e.toFixed(1) + ' V',
            flux: phi.toFixed(3) + ' p.u.',
            copper: copper.toFixed(0) + ' W',
            power: p2.toFixed(0) + ' W'
          },
          numbers: {
            u: U,
            i: state.ia,
            r: Math.abs(state.ia) > 0.01 ? Math.abs(U / state.ia) : 0
          },
          chartNote: 'U ' + U.toFixed(0) + ' V · If ' + If.toFixed(2) + ' A · TL ' + TL.toFixed(1) + ' N·m' +
            (notes.length ? ' · ' + notes.join(' / ') : ''),
          chartReadout: 'E ' + e.toFixed(1) + ' V · Ia ' + state.ia.toFixed(1) + ' A · η ' + efficiency.toFixed(1) + '%',
          legend: legend,
          stageMode: 'SEPARATELY EXCITED / CUTAWAY',
          stageAngle: ML.mod(ML.radToDeg(state.theta), 360)
        };
      },
      drawChart(mode, ctx, w, h, state, inputs, visual) {
        const C = ML.Charts;
        C.clear(ctx, w, h);
        if (mode === 'mech') return drawMechanicalChart(ctx, w, h, state, inputs);
        if (mode === 'current') return drawCurrentChart(ctx, w, h, state, inputs);
        return drawEfficiencyChart(ctx, w, h, state, inputs);
      }
    },
    build(ctx) {
      const root = new THREE.Group();
      const groups = {};
      const M = ML.Materials;

      /* 每个部件独立材质，便于选中高亮与调暗。 */
      const paint = M.paint();
      const paintLight = M.paintLight();
      const castIron = M.castIron();
      const steel = M.steel();
      const darkSteel = M.darkSteel();
      const ironCore = M.ironCore();
      const ironDark = M.ironDark();
      const copper = M.copper();
      const copperBright = M.copperBright();
      const copperDark = M.copperDark();
      const polymer = M.polymer();
      const insulation = M.insulation();
      const brass = M.brass();
      const magnetN = M.magnetNorth();
      const magnetS = M.magnetSouth();
      const innerWall = ML.makeStandard(0x16262f, 0.3, 0.66, { side: THREE.DoubleSide, envMapIntensity: 0.18 });
      const shieldMat = ML.makeStandard(0x3f5b66, 0.5, 0.48, { side: THREE.DoubleSide, envMapIntensity: 0.5 });
      const shieldMatDark = ML.makeStandard(0x2b424c, 0.5, 0.52, { side: THREE.DoubleSide, envMapIntensity: 0.4 });

      const EDGE = { edges: true, edgeColor: 0x8fb6c6, edgeOpacity: 0.14 };
      const EDGE_DIM = { edges: true, edgeColor: 0x6f97a8, edgeOpacity: 0.1, castShadow: false };

      const R = 1.55;              // 机座外半径
      const YOKE_LEN = 2.9;
      const YOKE_X = -0.15;
      const CORE_R = 0.78;
      const CORE_LEN = 2.5;
      const CORE_X = -0.15;
      const SHAFT_R = 0.17;
      const COMM_X = 1.75;
      const COMM_R = 0.52;
      const COMM_LEN = 0.6;

      /* Rotating envelope shared by the 3D pole shoes and the field overlay.
       * The slot/winding boxes are radial (height) by tangential (depth); the
       * true envelope is the farthest box corner, not just the centre radius. */
      const WINDING_R = 0.815;
      const WINDING_RADIAL = 0.075;
      const WINDING_TANGENTIAL = 0.105;
      const SLOT_R = 0.79;
      const SLOT_RADIAL = 0.05;
      const SLOT_TANGENTIAL = 0.13;
      const ROTOR_ENVELOPE_R = Math.max(
        CORE_R,
        Math.hypot(WINDING_R + WINDING_RADIAL / 2, WINDING_TANGENTIAL / 2),
        Math.hypot(SLOT_R + SLOT_RADIAL / 2, SLOT_TANGENTIAL / 2)
      );
      const POLE_CLEARANCE = 0.022;
      const POLE_SHOE_INNER = ROTOR_ENVELOPE_R + POLE_CLEARANCE;
      const POLE_SHOE_OUTER = 1.03;
      const POLE_INSET_INNER = POLE_SHOE_INNER - 0.004;
      /* Overlap the shoe by 4 mm so the inset has no coplanar surface, while
       * its visible face still leaves 18 mm to the rotating envelope. */
      const POLE_INSET_OUTER = POLE_SHOE_INNER + 0.004;
      const MAIN_POLE_HALF_ARC = 0.54;
      const MAIN_INSET_HALF_ARC = 0.46;
      const INTERPOLE_HALF_ARC = 0.38;
      /* Same cross-section constants are handed to the 2D magnetostatic
       * solver; it must not invent a different rotor or pole geometry. */
      const DC_FIELD_GEOMETRY = {
        coreR: CORE_R,
        shaftR: SHAFT_R,
        slotCount: 18,
        slotR: SLOT_R,
        slotRadial: SLOT_RADIAL,
        slotTangential: SLOT_TANGENTIAL,
        toothPhase: Math.PI / 18,
        windingR: WINDING_R,
        windingRadial: WINDING_RADIAL,
        windingTangential: WINDING_TANGENTIAL,
        rotorEnvelope: ROTOR_ENVELOPE_R,
        poleShoeInner: POLE_SHOE_INNER,
        poleShoeOuter: POLE_SHOE_OUTER,
        poleHalfArc: MAIN_POLE_HALF_ARC,
        poleU: 1.16,
        poleHeight: 0.44,
        poleWidth: 0.80,
        interpoleV: 1.13,
        interpoleHeight: 0.56,
        interpoleDepth: 0.50,
        interpoleHalfArc: INTERPOLE_HALF_ARC,
        yokeInner: R - 0.12,
        yokeOuter: R
      };

      /* Curved pole shoe: annular sector in the rotor's y–z plane, extruded
       * along the machine axis.  The inner radius is concentric with the
       * rotating envelope, so the shoe never cuts the winding. */
      function poleShoeGeometry(rIn, rOut, halfArc, axialLen, arcSegments) {
        const n = Math.max(10, arcSegments || 28);
        const shape = new THREE.Shape();
        for (let q = 0; q <= n; q += 1) {
          const a = -halfArc + 2 * halfArc * q / n;
          const px = Math.sin(a) * rIn;
          const py = Math.cos(a) * rIn;
          if (q === 0) shape.moveTo(px, py);
          else shape.lineTo(px, py);
        }
        for (let q = 0; q <= n; q += 1) {
          const a = halfArc - 2 * halfArc * q / n;
          shape.lineTo(Math.sin(a) * rOut, Math.cos(a) * rOut);
        }
        shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, { depth: axialLen, bevelEnabled: false, steps: 1 });
        geo.translate(0, 0, -axialLen / 2);
        geo.computeVertexNormals();
        return geo;
      }

      /* radialAxis points from the centre into the pole; the shoe arc is
       * symmetric about it and sits in the rotor cross-section. */
      function addCurvedPoleShoe(parent, radialAxis, x, rIn, rOut, halfArc, axialLen, material, opts) {
        const radial = new THREE.Vector3(radialAxis[0], radialAxis[1], radialAxis[2]).normalize();
        const axial = new THREE.Vector3(1, 0, 0);
        const tangent = new THREE.Vector3().crossVectors(radial, axial).normalize();
        const quat = new THREE.Quaternion().setFromRotationMatrix(
          new THREE.Matrix4().makeBasis(tangent, radial, axial)
        );
        const geo = poleShoeGeometry(rIn, rOut, halfArc, axialLen, 28);
        const mesh = ML.addMesh(parent, geo, material, [x, 0, 0], opts || {});
        mesh.quaternion.copy(quat);
        return mesh;
      }

      /* ---------- 01 机座：剖开前端窗口的圆筒 ---------- */
      const frame = new THREE.Group();
      groups.frame = frame;
      root.add(frame);

      const ringMat = ML.makeStandard(0x46626e, 0.48, 0.5, { side: THREE.DoubleSide, envMapIntensity: 0.45 });

      /* 机座分两段：后段保留顶部支撑接线盒，前段开大窗口露出主磁极与励磁绕组。 */
      function addYokeSegment(length, centerX, thetaStart, thetaLength) {
        const outer = new THREE.CylinderGeometry(R, R, length, 48, 1, true, thetaStart, thetaLength);
        ML.addMesh(frame, outer, paint, [centerX, 0, 0], { rotation: [0, 0, Math.PI / 2] });
        const inner = new THREE.CylinderGeometry(R - 0.12, R - 0.12, length, 48, 1, true, thetaStart, thetaLength);
        ML.addMesh(frame, inner, innerWall, [centerX, 0, 0], { rotation: [0, 0, Math.PI / 2], castShadow: false });
      }
      addYokeSegment(1.25, -0.975, Math.PI * 0.30, Math.PI * 1.40);
      addYokeSegment(1.65, 0.475, Math.PI * 0.57, Math.PI * 1.12);
      /* 两段窗口宽度不同处的台阶剖面 */
      const stepRing = new THREE.Mesh(new THREE.RingGeometry(R - 0.12, R, 26, 1, Math.PI * 0.43, Math.PI * 0.27), ringMat);
      stepRing.rotation.y = Math.PI / 2;
      stepRing.position.set(-0.35, 0, 0);
      stepRing.castShadow = false;
      frame.add(stepRing);

      /* 端部法兰环，表现机座壁厚 */
      [-YOKE_LEN / 2, YOKE_LEN / 2].forEach((dx) => {
        const ring = new THREE.Mesh(new THREE.RingGeometry(R - 0.13, R, 48), ringMat);
        ring.rotation.y = Math.PI / 2;
        ring.position.set(YOKE_X + dx, 0, 0);
        ring.castShadow = true;
        ring.receiveShadow = true;
        frame.add(ring);
      });

      /* 剖切边：各段窗口的轴向切面，强化“剖开”的读图感 */
      function addCutEdges(centerX, length, thetas) {
        thetas.forEach((theta) => {
          const rr = R - 0.065;
          const edge = ML.addBox(frame, length, 0.12, 0.032, paintLight, centerX, rr * Math.sin(theta), rr * Math.cos(theta), { castShadow: false });
          edge.rotation.x = Math.PI / 2 - theta;
        });
      }
      addCutEdges(-0.975, 1.25, [Math.PI * 0.30, Math.PI * 1.70]);
      addCutEdges(0.475, 1.65, [Math.PI * 0.57, Math.PI * 1.69]);

      /* 底脚与安装板 */
      [-1.0, 0.72].forEach((x) => {
        ML.addBox(frame, 0.8, 0.24, 1.9, paintLight, x, -R - 0.02, 0, EDGE);
        ML.addBox(frame, 0.95, 0.06, 2.02, darkSteel, x, -R - 0.16, 0, EDGE_DIM);
        [-0.62, 0.62].forEach((dz) => {
          ML.addBolt(frame, x, -R - 0.13, dz, 'y', steel, 0.055, 0.05);
        });
      });

      /* ---------- 02 主磁极 + 励磁绕组（上下两极限教学结构） ---------- */
      const mainPole = new THREE.Group();
      groups.mainPole = mainPole;
      root.add(mainPole);

      [1, -1].forEach((sign) => {
        ML.addBox(mainPole, 1.75, 0.44, 0.8, steel, -0.15, sign * 1.16, 0, EDGE);
        /* Curved shoe replaces the flat tip that cut into the winding. */
        addCurvedPoleShoe(mainPole, [0, sign, 0], -0.15, POLE_SHOE_INNER, POLE_SHOE_OUTER,
          MAIN_POLE_HALF_ARC, 1.9, castIron, EDGE);
        /* Colored N/S inset recessed into the shoe face, inside the clearance. */
        addCurvedPoleShoe(mainPole, [0, sign, 0], -0.15, POLE_INSET_INNER, POLE_INSET_OUTER,
          MAIN_INSET_HALF_ARC, 1.84, sign > 0 ? magnetN : magnetS, { castShadow: false });
        for (let i = 0; i < 4; i += 1) {
          const coil = new THREE.Group();
          coil.position.set(-0.15, sign * (1.0 + i * 0.12), 0);
          coil.rotation.x = Math.PI / 2;
          coil.scale.set(1.55, 0.86, 1);
          const torus = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.12, 8, 30), i % 2 === 0 ? copperBright : copper);
          torus.castShadow = true;
          torus.receiveShadow = true;
          coil.add(torus);
          mainPole.add(coil);
        }
      });
      /* 励磁引线：从主磁极绕组引向接线盒 */
      ML.addTube(mainPole, [[0.4, 1.3, 0.55], [0.0, 1.62, 0.5], [-0.4, 1.78, 0.32], [-0.55, 1.86, 0.18]], 0.022, copper, { tubularSegments: 10, radialSegments: 5 }).userData.explodeHide = true;
      ML.addTube(mainPole, [[-0.7, -1.3, 0.55], [-0.7, -1.55, 0.6], [-0.75, -1.66, 0.3]], 0.022, copperDark, { tubularSegments: 8, radialSegments: 5 }).userData.explodeHide = true;

      /* ---------- 03 换向极 ---------- */
      const interpole = new THREE.Group();
      groups.interpole = interpole;
      root.add(interpole);

      function buildInterpole(sign, cutaway) {
        if (cutaway) {
          /* 剖切面切掉换向极的前半部，保留带切口的短段 */
          ML.addBox(interpole, 0.62, 0.56, 0.26, steel, -0.15, 0, sign * 1.27, EDGE);
          ML.addBox(interpole, 0.6, 0.54, 0.03, brass, -0.15, 0, sign * 1.13, { castShadow: false });
        } else {
          ML.addBox(interpole, 0.62, 0.56, 0.5, steel, -0.15, 0, sign * 1.13, EDGE);
          /* Same concentric shoe treatment for the commutating poles. */
          addCurvedPoleShoe(interpole, [0, 0, sign], -0.15, POLE_SHOE_INNER, POLE_SHOE_OUTER,
            INTERPOLE_HALF_ARC, 0.74, castIron, EDGE);
          [-0.13, 0, 0.13].forEach((dz) => {
            const coil = new THREE.Group();
            coil.position.set(-0.15, 0, sign * (1.13 + dz));
            coil.scale.set(1.06, 0.96, 1);
            const torus = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.075, 7, 26), copper);
            torus.castShadow = true;
            coil.add(torus);
            interpole.add(coil);
          });
        }
      }
      buildInterpole(-1, false);
      buildInterpole(1, true);

      /* ---------- 04 电枢铁心（随转子旋转） ---------- */
      const armatureCore = new THREE.Group();
      groups.armatureCore = armatureCore;
      root.add(armatureCore);
      ML.addCylinder(armatureCore, CORE_R, CORE_R, CORE_LEN, 44, ironCore, CORE_X, 0, 0, 'x', { edges: false });
      for (let i = 0; i < 11; i += 1) {
        ML.addTorus(armatureCore, CORE_R * 0.995, 0.0085, ironDark, CORE_X - 1.25 + i * 0.25, 0, 0, [0, Math.PI / 2, 0], 4, 44);
      }
      for (let i = 0; i < 18; i += 1) {
        const a = i / 18 * Math.PI * 2;
        ML.addBox(armatureCore, CORE_LEN * 0.94, SLOT_RADIAL, SLOT_TANGENTIAL, ironDark, CORE_X, Math.cos(a + Math.PI / 18) * SLOT_R, Math.sin(a + Math.PI / 18) * SLOT_R, {
          rotation: [a + Math.PI / 18, 0, 0], castShadow: false
        });
      }
      /* 电枢压圈 */
      [CORE_X - CORE_LEN / 2 - 0.03, CORE_X + CORE_LEN / 2 + 0.03].forEach((x) => {
        ML.addCylinder(armatureCore, CORE_R * 0.92, CORE_R * 0.92, 0.07, 32, darkSteel, x, 0, 0, 'x', { edges: false });
      });

      /* ---------- 05 电枢绕组（随转子旋转） ---------- */
      const armatureWinding = new THREE.Group();
      groups.armatureWinding = armatureWinding;
      root.add(armatureWinding);
      for (let i = 0; i < 18; i += 1) {
        const a = i / 18 * Math.PI * 2;
        ML.addBox(armatureWinding, CORE_LEN * 0.9, WINDING_RADIAL, WINDING_TANGENTIAL, copperBright, CORE_X, Math.cos(a) * WINDING_R, Math.sin(a) * WINDING_R, {
          rotation: [a, 0, 0], castShadow: false
        });
      }
      [CORE_X - CORE_LEN / 2 - 0.1, CORE_X + CORE_LEN / 2 + 0.1].forEach((x) => {
        ML.addTorus(armatureWinding, 0.58, 0.1, copper, x, 0, 0, [0, Math.PI / 2, 0], 8, 34);
      });
      /* 绕组端部与换向片的连接线 */
      for (let i = 0; i < 18; i += 1) {
        const a = i / 18 * Math.PI * 2;
        ML.addTube(armatureWinding, [
          [CORE_X + CORE_LEN / 2 + 0.02, Math.cos(a) * 0.7, Math.sin(a) * 0.7],
          [1.24, Math.cos(a) * 0.64, Math.sin(a) * 0.64],
          [1.46, Math.cos(a) * 0.52, Math.sin(a) * 0.52]
        ], 0.026, copperBright, { tubularSegments: 4, radialSegments: 5 });
      }

      /* ---------- 06 换向器（随转子旋转） ---------- */
      const commutator = new THREE.Group();
      groups.commutator = commutator;
      root.add(commutator);
      ML.addCylinder(commutator, COMM_R - 0.09, COMM_R - 0.09, COMM_LEN, 28, ironDark, COMM_X, 0, 0, 'x', { edges: false });
      for (let i = 0; i < 24; i += 1) {
        const a = i / 24 * Math.PI * 2;
        ML.addBox(commutator, COMM_LEN, 0.11, 0.1, i % 2 ? copper : copperBright, COMM_X, Math.cos(a) * (COMM_R - 0.05), Math.sin(a) * (COMM_R - 0.05), {
          rotation: [a, 0, 0], castShadow: false
        });
      }
      [COMM_X - COMM_LEN / 2 - 0.012, COMM_X + COMM_LEN / 2 + 0.012].forEach((x) => {
        ML.addTorus(commutator, COMM_R - 0.01, 0.022, copperDark, x, 0, 0, [0, Math.PI / 2, 0], 6, 30);
      });
      ML.addCylinder(commutator, 0.2, 0.2, 0.12, 18, brass, COMM_X + COMM_LEN / 2 + 0.08, 0, 0, 'x', { edges: false });

      /* ---------- 07 电刷与刷架（静止） ---------- */
      const brushes = new THREE.Group();
      groups.brushes = brushes;
      root.add(brushes);
      ML.addTorus(brushes, 0.9, 0.045, brass, COMM_X, 0, 0, [0, Math.PI / 2, 0], 6, 36);
      ML.addTube(brushes, [[1.3, 1.3, 0], [1.55, 1.08, 0], [COMM_X, 0.95, 0]], 0.035, steel, { tubularSegments: 8, radialSegments: 6 }).userData.explodeHide = true;

      function addBrush(angle) {
        const g = new THREE.Group();
        g.position.set(COMM_X, 0, 0);
        g.rotation.x = angle;
        ML.addBox(g, 0.26, 0.18, 0.12, polymer, 0, 0.61, 0, { castShadow: false });
        ML.addBox(g, 0.32, 0.3, 0.2, darkSteel, 0, 0.84, 0, EDGE);
        ML.addBox(g, 0.34, 0.06, 0.22, insulation, 0, 1.0, 0, { castShadow: false });
        ML.addCylinder(g, 0.03, 0.03, 0.12, 8, brass, 0, 0.72, 0, 'y');
        ML.addTube(g, [[0.0, 0.9, 0.1], [0.0, 0.98, 0.14], [0.0, 1.02, 0.06]], 0.016, copper, { tubularSegments: 5, radialSegments: 5 }).userData.explodeHide = true;
        brushes.add(g);
      }
      addBrush(0);
      addBrush(Math.PI);
      ML.addBox(brushes, 0.3, 0.1, 0.22, insulation, COMM_X, 1.06, 0, { castShadow: false });
      ML.addTube(brushes, [[COMM_X, 1.06, 0.02], [1.62, 1.35, 0.08], [0.9, 1.68, 0.12], [0.1, 1.85, 0.14], [-0.42, 1.93, 0.14]], 0.022, insulation, { tubularSegments: 14, radialSegments: 5 }).userData.explodeHide = true;

      /* 换向火花（电刷与换向器接触处，亮度随电流变化） */
      const sparkMaterial = ML.makeBasic(0xffb066, 0, { transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
      const sparks = [];
      [0.55, -0.55].forEach((y) => {
        const spark = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), sparkMaterial);
        spark.position.set(COMM_X, y, 0);
        spark.renderOrder = 8;
        brushes.add(spark);
        sparks.push(spark);
      });

      /* ---------- 08 前后端盖（静止） ---------- */
      const endShield = new THREE.Group();
      groups.endShield = endShield;
      root.add(endShield);

      function addEndShield(x, front) {
        const plate = new THREE.Mesh(new THREE.RingGeometry(0.4, 1.48, 46), front ? shieldMat : shieldMatDark);
        plate.rotation.y = Math.PI / 2;
        plate.position.x = x;
        plate.castShadow = true;
        plate.receiveShadow = true;
        endShield.add(plate);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.48, 0.16, 46, 1, true), shieldMatDark);
        band.rotation.z = Math.PI / 2;
        band.position.x = x;
        band.castShadow = true;
        endShield.add(band);
        const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.26, 28, 1, true), shieldMat);
        boss.rotation.z = Math.PI / 2;
        boss.position.x = x;
        boss.castShadow = true;
        endShield.add(boss);
        ML.addTorus(endShield, 0.24, 0.055, brass, x, 0, 0, [0, Math.PI / 2, 0], 6, 22);
        for (let i = 0; i < 8; i += 1) {
          const a = i / 8 * Math.PI * 2;
          ML.addBolt(endShield, x + (front ? 0.09 : -0.09), Math.cos(a) * 1.3, Math.sin(a) * 1.3, 'x', steel, 0.045, 0.1);
        }
      }
      addEndShield(1.3, true);
      addEndShield(-1.68, false);

      /* ---------- 09 转轴（随转子旋转） ---------- */
      const shaft = new THREE.Group();
      groups.shaft = shaft;
      root.add(shaft);
      ML.addCylinder(shaft, SHAFT_R, SHAFT_R, 4.45, 24, steel, 0.22, 0, 0, 'x', { edges: false });
      ML.addCylinder(shaft, 0.13, 0.13, 0.4, 16, darkSteel, -1.95, 0, 0, 'x', { edges: false });
      ML.addCylinder(shaft, 0.13, 0.13, 0.72, 16, darkSteel, 2.28, 0, 0, 'x', { edges: false });
      ML.addCylinder(shaft, 0.26, 0.26, 0.16, 20, castIron, 2.12, 0, 0, 'x', EDGE);
      ML.addBox(shaft, 0.28, 0.05, 0.06, brass, 2.32, 0.135, 0, { castShadow: false });
      [-1.42, 1.42].forEach((x) => {
        ML.addTorus(shaft, 0.2, 0.04, brass, x, 0, 0, [0, Math.PI / 2, 0], 6, 20);
      });

      /* 轴伸风扇：跟随转轴旋转，给“电机在转”一个明显的视觉参照。 */
      const shaftFan = new THREE.Group();
      shaftFan.position.set(2.48, 0, 0);
      ML.addCylinder(shaftFan, 0.1, 0.1, 0.12, 14, darkSteel, 0, 0, 0, 'x', { castShadow: false });
      ML.addCylinder(shaftFan, 0.15, 0.15, 0.08, 14, brass, 0.09, 0, 0, 'x');
      for (let i = 0; i < 5; i += 1) {
        const a = i / 5 * Math.PI * 2;
        const blade = ML.addBox(shaftFan, 0.045, 0.44, 0.13, paintLight, 0, 0, 0, { castShadow: false });
        blade.position.set(0, Math.cos(a) * 0.23, Math.sin(a) * 0.23);
        blade.rotation.x = a;
      }
      ML.addTorus(shaftFan, 0.42, 0.022, brass, 0, 0, 0, [0, Math.PI / 2, 0], 6, 22);
      shaft.add(shaftFan);

      /* ---------- 10 接线盒：敞开式工业 4 端子排（电枢区 / 励磁区） ---------- */
      const terminalBox = new THREE.Group();
      groups.terminalBox = terminalBox;
      root.add(terminalBox);

      const EDGE_TB = { edges: true, edgeColor: 0x8fb6c6, edgeOpacity: 0.16 };
      const bakelite = ML.makeStandard(0x2a211a, 0.18, 0.72, { emissive: 0x090604, emissiveIntensity: 0.25, envMapIntensity: 0.28 });
      const redRing = ML.makeStandard(0xb43a2f, 0.32, 0.5, { emissive: 0x2c0704, emissiveIntensity: 0.35 });
      const blueRing = ML.makeStandard(0x2a5f7c, 0.3, 0.52, { emissive: 0x03141d, emissiveIntensity: 0.3 });
      const blackRing = ML.makeStandard(0x12181c, 0.22, 0.64, { emissive: 0x030405, emissiveIntensity: 0.2 });
      const busbar = ML.makeStandard(0xb8743f, 0.8, 0.3, { emissive: 0x2a0e02, emissiveIntensity: 0.35, envMapIntensity: 0.5 });

      /* 安装座 + 敞开式盒体（顶部敞开，前面低挡边露出端子排）。 */
      ML.addBox(terminalBox, 0.62, 0.14, 0.4, paintLight, -0.75, 1.64, 0.18, EDGE_TB);
      ML.addBox(terminalBox, 1.0, 0.05, 0.48, paint, -0.75, 1.65, 0.18, EDGE_TB);
      [-1.235, -0.265].forEach((x) => {
        ML.addBox(terminalBox, 0.04, 0.44, 0.48, paintLight, x, 1.89, 0.18, EDGE_TB);
      });
      ML.addBox(terminalBox, 0.94, 0.44, 0.04, paint, -0.75, 1.89, -0.04, EDGE_TB);
      ML.addBox(terminalBox, 0.94, 0.12, 0.04, paintLight, -0.75, 1.72, 0.4, EDGE_TB);

      /* 绝缘分区端子板：左电枢大电流，右励磁，中间隔板隔开。 */
      ML.addBox(terminalBox, 0.9, 0.32, 0.035, bakelite, -0.75, 1.94, 0.3, {
        edges: true, edgeColor: 0x6f5b45, edgeOpacity: 0.24
      });
      ML.addBox(terminalBox, 0.03, 0.27, 0.13, insulation, -0.715, 1.96, 0.245, {
        edges: true, edgeColor: 0xc9ad88, edgeOpacity: 0.22
      });

      /* 左侧大电流区：A1 红色极性环 / A2 蓝色极性环，粗黄铜柱 + 铜排母线头。 */
      [-1.05, -0.86].forEach((x, index) => {
        ML.addCylinder(terminalBox, 0.05, 0.05, 0.17, 14, brass, x, 1.94, 0.405, 'z');
        ML.addCylinder(terminalBox, 0.068, 0.068, 0.032, 14, index === 0 ? redRing : blueRing, x, 1.94, 0.345, 'z');
        ML.addCylinder(terminalBox, 0.062, 0.062, 0.032, 6, brass, x, 1.94, 0.49, 'z');
        ML.addBox(terminalBox, 0.075, 0.13, 0.018, busbar, x, 1.865, 0.497, {
          edges: true, edgeColor: 0xd6a066, edgeOpacity: 0.2
        });
        ML.addCylinder(terminalBox, 0.018, 0.018, 0.022, 8, darkSteel, x, 1.845, 0.51, 'z');
      });

      /* 右侧励磁区：F1 红色 / F2 黑色极性环，细黄铜柱。 */
      [-0.56, -0.37].forEach((x, index) => {
        ML.addCylinder(terminalBox, 0.028, 0.028, 0.13, 10, brass, x, 1.94, 0.385, 'z');
        ML.addCylinder(terminalBox, 0.044, 0.044, 0.03, 12, index === 0 ? redRing : blackRing, x, 1.94, 0.335, 'z');
        ML.addCylinder(terminalBox, 0.036, 0.036, 0.026, 6, brass, x, 1.94, 0.46, 'z');
        ML.addBox(terminalBox, 0.05, 0.08, 0.016, brass, x, 1.885, 0.465, { castShadow: false });
      });

      /* 端子排上方铭牌与分区小标。 */
      ML.addTextPlane(terminalBox, 'A1   A2   |   F1   F2', [-0.75, 2.06, 0.32], 0.8, 0.064, {
        color: 'rgba(222,242,248,0.95)', fontPx: 50
      });
      ML.addTextPlane(terminalBox, 'ARMATURE', [-0.955, 1.802, 0.319], 0.34, 0.042, {
        color: 'rgba(255,198,150,0.85)', fontPx: 40
      });
      ML.addTextPlane(terminalBox, 'FIELD', [-0.465, 1.802, 0.319], 0.22, 0.042, {
        color: 'rgba(180,205,255,0.85)', fontPx: 40
      });

      /* ---------- 主磁场叠加层（F 键显示/隐藏）— 静止，不随电枢转 ---------- */
      const fieldGroup = new THREE.Group();
      root.add(fieldGroup);
      const fieldMaterials = [];
      let dcField = null;
      if (ML.FieldMmfViz) {
        dcField = ML.FieldMmfViz.createDcField({
          x: CORE_X,
          geometry: DC_FIELD_GEOMETRY,
          conductorRadius: WINDING_R
        });
        fieldGroup.add(dcField.group);
      } else {
        fieldMaterials.push(addFluxArrow(fieldGroup, [-0.55, 1.1, 0.95], [-0.55, -1.1, 0.95], 0x57dcff));
        fieldMaterials.push(addFluxArrow(fieldGroup, [0.45, 1.1, 0.95], [0.45, -1.1, 0.95], 0x57dcff));
        fieldMaterials.push(addFluxArrow(fieldGroup, [-1.15, -1.0, 0.95], [-1.15, 1.0, 0.95], 0x4fb6d8));
        fieldMaterials.push(addFluxArrow(fieldGroup, [1.05, -1.0, 0.95], [1.05, 1.0, 0.95], 0x4fb6d8));
      }

      return {
        root: root,
        groups: groups,
        extras: {
          fieldGroup: fieldGroup,
          fieldMaterials: fieldMaterials,
          dcField: dcField,
          gapRatio: (POLE_INSET_INNER - ROTOR_ENVELOPE_R) / ROTOR_ENVELOPE_R,
          sparks: sparks
        }
      };
    },
    knowledge: [
      {
        id: 'commutation', kicker: '01 / COMMUTATION', title: '换向与电刷',
        lead: '换向器与电刷是直流电机独有的机械整流装置。转子旋转时，绕组元件从一个支路换到另一个支路，元件中的电流必须反向，这个过程就叫换向。',
        html: `
          <div class="topic-section"><h4>换向器怎样工作</h4><p>换向片随电枢旋转，静止的电刷依次与不同的换向片接触。每个绕组元件经过电刷下方时，电流从 +Ia 变为 −Ia；正是这种“机械式逆变”，让外部直流在电枢内部变成交变电流，从而产生方向稳定的电磁转矩。</p></div>
          <div class="formula-grid">
            <div class="formula-card"><span>COMMUTATION PERIOD</span><strong>T<em>c</em> = 60 / (2p · n)</strong></div>
            <div class="formula-card"><span>BRUSH CURRENT</span><strong>I<em>brush</em> = 2 I<em>a</em> / (2p)</strong></div>
            <div class="formula-card"><span>INDUCTIVE EMF</span><strong>e<em>L</em> = −L dI/dt</strong></div>
            <div class="formula-card"><span>INTERPOLE EMF</span><strong>e<em>k</em> ≈ −e<em>L</em></strong></div>
          </div>
          <div class="topic-section"><h4>火花从哪里来</h4><p>换向元件是电感，电流不能瞬间反向，自感电动势会阻碍换向。换向极（本模型的小磁极）与电枢串联，在换向区建立抵消电枢反应的磁场，把换向电动势补偿掉，从而减小电刷下的火花。</p></div>
          <div class="callout"><b>观察</b><p>运行时把电枢电压调高、负载加大，换向器与电刷接触处的火花会变亮；实际电机中的火花会烧蚀换向片与电刷，所以需要定期维护。</p></div>
          <div class="knowledge-actions">
            <button type="button" data-knowledge-action="field">显示主磁场</button>
            <button type="button" data-knowledge-action="explode">剖解结构观察电刷</button>
          </div>
        `
      },
      {
        id: 'equations', kicker: '02 / EMF & TORQUE', title: '电动势与转矩公式',
        lead: '直流电机把电枢电流与主磁通的乘积转换为转矩，同时旋转的电枢又会产生反电动势。这两条公式是整个直流电机分析的起点。',
        html: `
          <div class="topic-section"><h4>反电动势</h4><p>电枢在磁场中旋转，导体切割磁通产生感应电动势。反电动势的方向总是与电枢电压相反，因此电枢电流由电压差决定。</p></div>
          <div class="formula-grid">
            <div class="formula-card"><span>BACK EMF</span><strong>E = C<sub>e</sub> Φ n</strong></div>
            <div class="formula-card"><span>TORQUE</span><strong>T = C<sub>T</sub> Φ I<sub>a</sub></strong></div>
            <div class="formula-card"><span>ARMATURE CURRENT</span><strong>I<sub>a</sub> = (U − E) / R<sub>a</sub></strong></div>
            <div class="formula-card"><span>ELECTROMAGNETIC POWER</span><strong>P<sub>em</sub> = E I<sub>a</sub> = T ω</strong></div>
          </div>
          <div class="topic-section"><h4>磁路饱和</h4><p>励磁电流增大时，磁通随之增大，但铁心逐渐饱和，磁通增长越来越慢。本模型用 Φ = Φ<sub>r</sub> + Φ<sub>0</sub>·tanh(I<sub>f</sub>/I<sub>f0</sub>) 描述这一趋势，所以继续增大励磁电流，转速与转矩的收益会明显下降。仿真参数名 K<sub>e</sub>、K<sub>t</sub> 分别对应教材中的 C<sub>e</sub>、C<sub>T</sub>。</p></div>
          <div class="callout"><b>注意</b><p>稳态时电磁转矩 T 与负载转矩加摩擦转矩平衡。看右侧“机械特性”曲线的当前工作点，它总是落在当前电压、励磁对应的 n–T 曲线上。</p></div>
          <div class="knowledge-actions">
            <button type="button" data-knowledge-action="run">运行并观察 E 与 T</button>
          </div>
        `
      },
      {
        id: 'starting', kicker: '03 / START & SPEED', title: '启动与调速',
        lead: '启动瞬间转速为零、反电动势为零，电枢电流只由电阻限制，因此直接启动会产生很大的电流冲击；这也是直流电机必须考虑启动方式的原因。',
        html: `
          <div class="topic-section"><h4>启动电流冲击</h4><p>合闸瞬间 E = 0，I<em>a</em> = U / R<em>a</em>。本教学样机 220 V、0.6 Ω，直接启动电流可达数百安，是额定电流的几十倍。随着转速建立、反电动势上升，电流会快速回落到负载对应值。</p></div>
          <div class="formula-grid">
            <div class="formula-card"><span>STARTING CURRENT</span><strong>I<em>st</em> = U / R<em>a</em></strong></div>
            <div class="formula-card"><span>STARTING TORQUE</span><strong>T<sub>st</sub> = C<sub>T</sub> Φ I<sub>st</sub></strong></div>
            <div class="formula-card"><span>SPEED EQUATION</span><strong>n = (U − I<sub>a</sub> R<sub>a</sub>) / (C<sub>e</sub> Φ)</strong></div>
            <div class="formula-card"><span>MECHANICS</span><strong>J dω/dt = T − T<em>L</em> − Bω</strong></div>
          </div>
          <div class="topic-section"><h4>三种调速方式</h4><p><b>调压调速</b>：改变电枢电压，机械特性平行移动，可实现宽范围无级调速，是直流电机最常用的方式。<b>调磁调速</b>：减小励磁电流使磁通下降，转速升高，属于恒功率调速。<b>电枢串电阻</b>：特性变软、有级调速，损耗较大。</p></div>
          <div class="callout"><b>实验</b><p>把电压从 440 V 调到 0，观察电流从正向冲击逐渐变为反向制动电流；把励磁电流调到 0.2 A 以下，会看到“弱磁升速”甚至触发转速限制提示。</p></div>
          <div class="knowledge-actions">
            <button type="button" data-knowledge-action="run">运行启动过程</button>
            <button type="button" data-knowledge-action="explode">剖解观察电枢</button>
          </div>
        `
      },
      {
        id: 'characteristic', kicker: '04 / CHARACTERISTIC', title: '机械特性',
        lead: '机械特性描述稳态转速与电磁转矩（或负载）之间的关系。他励直流电机的机械特性接近一条略向下倾斜的直线，属于“硬特性”。',
        html: `
          <div class="topic-section"><h4>特性方程</h4><p>把 I<em>a</em> = T / (K<em>t</em>Φ) 代入转速公式，就得到机械特性方程。斜率由电枢电阻和磁通决定：电阻越大、磁通越小，特性越软。</p></div>
          <div class="formula-grid">
            <div class="formula-card"><span>MECHANICAL CHARACTERISTIC</span><strong>n = U / (C<sub>e</sub> Φ) − R<sub>a</sub> T / (C<sub>e</sub> C<sub>T</sub> Φ²)</strong></div>
            <div class="formula-card"><span>NO-LOAD SPEED</span><strong>n<sub>0</sub> ≈ U / (C<sub>e</sub> Φ)</strong></div>
            <div class="formula-card"><span>STALL TORQUE</span><strong>T<sub>k</sub> = C<sub>T</sub> Φ U / R<sub>a</sub></strong></div>
            <div class="formula-card"><span>SPEED REGULATION</span><strong>Δn% = (n<em>0</em> − n<em>N</em>) / n<em>N</em> × 100%</strong></div>
          </div>
          <div class="topic-section"><h4>曲线怎么读</h4><p>机械特性图上，青色实线是当前电压与励磁下的 n–T 曲线，虚线是额定 220 V 的参考曲线。黄色竖线标出当前负载转矩，青色圆点就是当前工作点。负载转矩增大，工作点沿曲线向右下移动：转速略降、电流与转矩增大。</p></div>
          <div class="callout"><b>风险</b><p>励磁回路不能开路。磁通接近剩磁时，反电动势很小，转速会急剧上升（飞车），电枢电流也会过大。所以运行中要保证励磁可靠。</p></div>
          <div class="knowledge-actions">
            <button type="button" data-knowledge-action="field">显示主磁场方向</button>
            <button type="button" data-knowledge-action="reset">重置视角</button>
          </div>
        `
      }
    ]
  });

  /* ---------------- 曲线 ---------------- */

  function chartFrame(ctx, w, h, pad) {
    const box = ML.Charts.frame(w, h, pad || { left: 42, right: 16, top: 22, bottom: 30 });
    ML.Charts.grid(ctx, box, 6, 4);
    ML.Charts.border(ctx, box);
    return box;
  }

  function drawMechanicalChart(ctx, w, h, state, inputs) {
    const C = ML.Charts;
    const p = paramsOf(state);
    const box = chartFrame(ctx, w, h);
    const U = inputs.armatureVoltage;
    const If = inputs.fieldCurrent;
    const TL = inputs.loadTorque;
    const phi = fluxOf(If);
    const k = Math.max(0.02, p.Kt * phi);
    const kE = Math.max(0.02, p.Ke * phi);
    const Ra = Math.max(0.01, p.Ra);
    const Tmax = ML.clamp(Math.max(45, TL * 1.5), 45, 160);
    const nNL = rpmOf(Math.max(0, U) / kE);
    const nMax = ML.clamp(Math.max(1200, nNL * 1.08, Math.abs(rpmOf(state.omega)) * 1.2), 600, 4200);
    const frame = C.frameFor(box, 0, Tmax, 0, nMax);
    const clampY = (value) => Math.max(box.top, Math.min(box.bottom, frame.y(value)));

    if (Math.abs(U - p.vRated) > 4) {
      const ghost = [];
      for (let T = 0; T <= Tmax; T += Tmax / 90) {
        const n = rpmOf((p.vRated - Ra * T / k) / kE);
        if (n < 0) break;
        ghost.push([frame.x(T), clampY(n)]);
      }
      C.line(ctx, ghost, 'rgba(125,166,185,0.42)', 1.2, { glow: 2, dash: [3, 4] });
    }

    const points = [];
    for (let T = 0; T <= Tmax; T += Tmax / 90) {
      const n = rpmOf((U - Ra * T / k) / kE);
      if (n < 0) break;
      points.push([frame.x(T), clampY(n)]);
    }
    C.line(ctx, points, C.colors.cyan, 1.8, { glow: 6 });

    ctx.save();
    ctx.setLineDash([2, 4]);
    ctx.strokeStyle = 'rgba(255,198,107,0.42)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(frame.x(TL), box.top);
    ctx.lineTo(frame.x(TL), box.bottom);
    ctx.stroke();
    ctx.restore();
    C.label(ctx, 'TL', frame.x(TL) + 4, box.top + 10, { color: '#ffc66b', size: 8 });

    const pT = ML.clamp(state.torque, 0, Tmax);
    const pn = ML.clamp(rpmOf(state.omega), 0, nMax);
    C.dot(ctx, frame.x(pT), frame.y(pn), C.colors.cyan, 3.6);
    C.label(ctx, '工作点', frame.x(pT) + 8, frame.y(pn) - 7, { color: C.colors.cyan, size: 8 });

    C.axisTicks(ctx, frame, { xTicks: 5, yTicks: 4, xDigits: 0, yDigits: 0, xUnit: 'T / N·m', yUnit: 'n / rpm' });
    C.label(ctx, 'U ' + U.toFixed(0) + ' V · Φ ' + phi.toFixed(2), box.right, box.top - 7, {
      align: 'right', size: 8, color: 'rgba(150,205,225,0.85)'
    });
  }

  function drawCurrentChart(ctx, w, h, state, inputs) {
    const C = ML.Charts;
    const p = paramsOf(state);
    const box = chartFrame(ctx, w, h);
    const U = inputs.armatureVoltage;
    const If = inputs.fieldCurrent;
    const TL = inputs.loadTorque;
    const TAxis = 40;
    const top = steadyState(U, If, TAxis, p);
    const yMax = ML.clamp(Math.max(top.ia * 1.18, 12), 12, 260);
    const frame = C.frameFor(box, 0, TAxis, 0, yMax);
    const clampY = (value) => Math.max(box.top, Math.min(box.bottom, frame.y(value)));

    const points = [];
    for (let t = 0; t <= TAxis; t += 0.5) {
      const s = steadyState(U, If, t, p);
      points.push([frame.x(t), clampY(s.ia)]);
    }
    C.line(ctx, points, C.colors.amber, 1.8, { glow: 5 });
    C.axisTicks(ctx, frame, { xTicks: 4, yTicks: 4, xDigits: 0, yDigits: 1, xUnit: 'TL / N·m', yUnit: 'Ia / A' });

    ctx.save();
    ctx.setLineDash([2, 4]);
    ctx.strokeStyle = 'rgba(255,198,107,0.36)';
    ctx.beginPath();
    ctx.moveTo(frame.x(TL), box.top);
    ctx.lineTo(frame.x(TL), box.bottom);
    ctx.stroke();
    ctx.restore();

    const py = clampY(state.ia);
    C.dot(ctx, frame.x(TL), py, C.colors.amber, 3.6);
    C.label(ctx, 'Ia ' + state.ia.toFixed(1) + ' A', frame.x(TL) + 8, py - 7, { color: C.colors.amber, size: 8 });
    C.label(ctx, 'U ' + U.toFixed(0) + ' V · If ' + If.toFixed(2) + ' A', box.right, box.top - 7, {
      align: 'right', size: 8, color: 'rgba(150,205,225,0.85)'
    });
  }

  function drawEfficiencyChart(ctx, w, h, state, inputs) {
    const C = ML.Charts;
    const p = paramsOf(state);
    const box = chartFrame(ctx, w, h);
    const U = inputs.armatureVoltage;
    const If = inputs.fieldCurrent;
    const TL = inputs.loadTorque;
    const frame = C.frameFor(box, 0, 40, 0, 100);
    const points = [];
    let peak = { eta: 0, TL: 0 };
    for (let t = 0; t <= 40; t += 0.5) {
      const s = steadyState(U, If, t, p);
      if (s.eta > peak.eta) peak = { eta: s.eta, TL: t };
      points.push([frame.x(t), frame.y(s.eta)]);
    }
    C.line(ctx, points, C.colors.mint, 1.8, { glow: 5 });
    C.axisTicks(ctx, frame, { xTicks: 4, yTicks: 4, xDigits: 0, yDigits: 0, xUnit: 'TL / N·m', yUnit: 'η / %' });

    const p1 = U * state.ia + UF * If;
    const p2 = TL * state.omega;
    const eta = p1 > 1 ? ML.clamp(p2 / p1 * 100, 0, 100) : 0;
    C.dot(ctx, frame.x(TL), frame.y(eta), C.colors.mint, 3.6);
    C.label(ctx, 'η ' + eta.toFixed(1) + '%', frame.x(TL) + 8, Math.max(box.top + 9, frame.y(eta) - 7), {
      color: C.colors.mint, size: 8
    });
    if (peak.eta > 1) {
      C.dot(ctx, frame.x(peak.TL), frame.y(peak.eta), 'rgba(180,155,255,0.9)', 2.4);
      C.label(ctx, '峰值 ' + peak.TL.toFixed(0) + ' N·m', frame.x(peak.TL) + 6, frame.y(peak.eta) + 12, {
        color: 'rgba(180,155,255,0.85)', size: 7.5
      });
    }
    C.label(ctx, 'U ' + U.toFixed(0) + ' V · If ' + If.toFixed(2) + ' A', box.right, box.top - 7, {
      align: 'right', size: 8, color: 'rgba(150,205,225,0.85)'
    });
  }
})(window);
