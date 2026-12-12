/* 三相鼠笼异步电机 — structural cutaway + V/f teaching simulation. */
(function (global) {
  const ML = global.MotorLab;
  const THREE = global.THREE;

  const ACCENT = '#66e6c2';
  const TAU = Math.PI * 2;
  const DEG = Math.PI / 180;

  /* ---------------- teaching prototype (4 kW, 4-pole) ----------------
     These are the defaults of the editable design parameters below.  The live
     simulation always reads the active set from state.params, so editing R2 / X
     changes the same equations that draw the curves. */
  const P = {
    polePairs: 2,
    fRated: 50,
    vRated: 380,
    pn: 4,
    r1: 0.45,
    r2: 0.85,
    x: 3.86,
    j: 0.035,
    damping: 0.012,
    pFe: 110,
    pFric: 55
  };
  const T_MAX_REF = 68;
  const X_REF = 3.86;
  const FLUX_REF = 380 / 50;
  const RATED_SLIP = 0.04;

  const CUT_KEEP = { start: 175 * DEG, length: 250 * DEG };
  const CUT_FACE = { start: 85 * DEG, length: 250 * DEG };

  function paramsOf(source) {
    if (!source) return P;
    const params = source.params || source;
    return Object.assign({}, P, params);
  }

  function ratedSpeed(p) {
    return synchronousSpeed(p.fRated, p) * (1 - RATED_SLIP);
  }

  function baseCurrent(p) {
    return p.pn * 1000 / (Math.sqrt(3) * Math.max(1, p.vRated) * 0.84 * 0.88);
  }

  /* ---------------- physics core ---------------- */

  function statorVoltage(f, vfPu, p) {
    const params = paramsOf(p);
    const base = params.vRated * (f / params.fRated);
    const boost = 22 * (params.vRated / 380) * Math.max(0, 1 - f / params.fRated);
    return Math.max(0, (base + boost) * (vfPu === undefined ? 1 : vfPu));
  }

  function fluxPerUnit(f, v, p) {
    const params = paramsOf(p);
    return (v / Math.max(1, f)) / (params.vRated / params.fRated);
  }

  function synchronousSpeed(f, p) {
    const params = paramsOf(p);
    return 60 * f / Math.max(1, params.polePairs);
  }

  function slipForFrequency(f, p) {
    const params = paramsOf(p);
    const sm = params.r2 / Math.max(0.2, params.x);
    return ML.clamp(sm * (params.fRated / Math.max(1, f)), 0.02, 0.95);
  }

  function maxTorque(f, v, p) {
    const params = paramsOf(p);
    const flux = fluxPerUnit(f, v, params);
    return T_MAX_REF * (params.pn / 4) * flux * flux * (X_REF / Math.max(0.2, params.x));
  }

  function torqueForSlip(s, f, v, p) {
    const tmax = maxTorque(f, v, p);
    const sm = slipForFrequency(f, p);
    if (Math.abs(s) < 1e-7) return 0;
    const u = s / sm;
    return 2 * tmax * u / (u * u + 1);
  }

  function startingCurrent(v, p) {
    const params = paramsOf(p);
    const z = Math.hypot(params.r1 + params.r2, Math.max(0.2, params.x) * 0.31);
    return v / (Math.sqrt(3) * Math.max(0.05, z));
  }

  function steadySlip(loadTorque, f, v, p) {
    const tmax = maxTorque(f, v, p);
    const sm = slipForFrequency(f, p);
    const tl = Math.max(0, loadTorque);
    if (tl < 0.05) return 0.0012;
    if (tl >= tmax * 0.998) return 1;
    const k = 2 * tmax / tl;
    const u = (k - Math.sqrt(Math.max(0, k * k - 4))) / 2;
    return ML.clamp(u * sm, 0, 1);
  }

  function operatingPoint(n, f, v, p) {
    const params = paramsOf(p);
    const ns = synchronousSpeed(f, params);
    const s = ns > 0 ? (ns - n) / ns : 0;
    const wSync = ns * TAU / 60;
    const flux = fluxPerUnit(f, v, params);
    const tmax = maxTorque(f, v, params);
    const sm = slipForFrequency(f, params);
    const te = torqueForSlip(s, f, v, params);
    const pag = Math.max(0, te) * wSync;
    const i0 = baseCurrent(params) * 0.3 * Math.abs(flux);
    const i2 = pag > 1e-6 && s > 1e-6 ? Math.sqrt(pag * s / (3 * Math.max(0.05, params.r2))) : 0;
    const x2 = Math.max(0.2, params.x) * 0.31;
    const reactive = Math.sqrt(3) * v * i0 + pag * Math.max(0, s) * x2 / Math.max(0.05, params.r2);
    const pFe = params.pFe * flux * flux;
    let pcu = 3 * i2 * i2 * params.r1;
    let i1 = i0;
    let pf = 0;
    let pin = 0;
    for (let k = 0; k < 3; k += 1) {
      pin = pag + pcu + pFe;
      const vLine = Math.max(1, v);
      const iActive = pin / (Math.sqrt(3) * vLine);
      const iReactive = reactive / (Math.sqrt(3) * vLine);
      i1 = Math.sqrt(iActive * iActive + iReactive * iReactive);
      pf = i1 > 1e-6 ? ML.clamp(iActive / i1, 0, 1) : 0;
      pcu = 3 * i1 * i1 * params.r1;
    }
    const pMech = Math.max(0, te) * (1 - ML.clamp(s, 0, 1)) * wSync;
    const pFric = params.pFric * Math.pow(Math.abs(n) / Math.max(1, ratedSpeed(params)), 2);
    const pOut = Math.max(0, pMech - pFric);
    pin = pag + pcu + pFe;
    const eff = pin > 1e-6 ? ML.clamp(pOut / pin * 100, 0, 100) : 0;
    return {
      ns: ns, s: s, te: te, tmax: tmax, sm: sm, i0: i0, i1: i1, i2: i2,
      pf: pf, pin: pin, pOut: pOut, pFe: pFe, pcu: pcu, eff: eff,
      flux: flux, v: v, f: f, tst: torqueForSlip(1, f, v, params),
      ist: startingCurrent(v, params), ratedCurrent: baseCurrent(params)
    };
  }

  /* ---------------- geometry helpers ---------------- */

  function axialCylinder(parent, radius, length, material, z, segments, openEnded) {
    const geo = new THREE.CylinderGeometry(radius, radius, length, segments || 44, 1, openEnded !== false, CUT_KEEP.start, CUT_KEEP.length);
    geo.rotateX(Math.PI / 2);
    return ML.addMesh(parent, geo, material, [0, 0, z || 0], { castShadow: true, receiveShadow: true });
  }

  function axialCylinderFull(parent, radius, length, material, z, segments) {
    const geo = new THREE.CylinderGeometry(radius, radius, length, segments || 32, 1, false);
    geo.rotateX(Math.PI / 2);
    return ML.addMesh(parent, geo, material, [0, 0, z || 0], { castShadow: true, receiveShadow: true });
  }

  function faceRing(parent, inner, outer, z, material, segments) {
    const geo = new THREE.RingGeometry(inner, outer, segments || 44, 1, CUT_FACE.start, CUT_FACE.length);
    return ML.addMesh(parent, geo, material, [0, 0, z], { castShadow: false, receiveShadow: true });
  }

  const WHITE = new THREE.Color(0xffffff);

  function keptAngle(angle) {
    const a = ML.mod(angle / DEG, 360);
    return a >= 85 && a <= 335;
  }

  function radialBar(parent, radius, angle, widthRadial, widthTangential, length, z, material) {
    const geo = new THREE.BoxGeometry(widthRadial, widthTangential, length);
    return ML.addMesh(parent, geo, material, [Math.cos(angle) * radius, Math.sin(angle) * radius, z || 0], {
      rotation: [0, 0, angle],
      castShadow: true,
      receiveShadow: true
    });
  }

  function fieldMaterial(color, opacity) {
    const material = ML.makeBasic(color, opacity, {
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    material.userData.baseOpacity = opacity;
    return material;
  }

  ML.registerMachine({
    id: 'induction',
    order: 3,
    title: '三相异步电机',
    en: 'INDUCTION MOTOR',
    cardEn: 'THREE-PHASE SQUIRREL-CAGE INDUCTION MOTOR',
    accent: ACCENT,
    blurb: '定子三相绕组建立旋转磁场，鼠笼转子在转差中感应电流并拖动负载。调节频率、V/f 电压与负载，观察启动、转差与效率。',
    topics: ['旋转磁场', '转差与转子频率', 'Kloss 与等效电路', 'V/f 变频运行'],
    structureTitle: '定子与鼠笼转子',
    structureNote: '机壳前上方剖开 110°，可见定子铁心槽内的三相分布绕组、鼠笼转子的导条与端环，以及穿过转子的转轴。',
    structureFoot: '4 kW · 380 V · 50 Hz · 1440 rpm',
    consoleTitle: '运行控制',
    consoleKicker: 'V/f 变频供电',
    consoleLead: '电机从静止启动，转动惯量积分转速。调节频率、电压与负载，观察转矩、转差和电流的响应。',
    consoleTag: 'INDUCTION / V-F DRIVE',
    stageMode: 'SQUIRREL CAGE / CUTAWAY',
    fieldLabel: '旋转磁场',
    ctaSub: '旋转磁场 · Kloss · V/f 变频',
    knowledgeMeta: 'ROTATING FIELD / SLIP / KLOSS / V-F',
    fieldViewDirection: [0.06, 0.05, 1],
    defaultAxialView: true,
    /* root-local box framed by the axial view: stator cross-section + phase labels */
    fieldFitBox: [-1.85, -1.85, 1.2, 1.85, 1.85, 1.45],
    viewDirection: [0.62, 0.3, 0.72],
    fitPadding: 1.04,
    explodePadding: 1.26,
    explodeDuration: 1100,
    legend: [
      { color: '#66e6c2', label: '旋转磁场' },
      { color: '#57dcff', label: '定子三相绕组' },
      { color: '#ffc66b', label: '鼠笼导条' }
    ],
    cardArt: `
      <svg viewBox="0 0 240 240" fill="none" stroke="currentColor" stroke-width="1.3">
        <circle cx="120" cy="120" r="86" opacity=".45"/>
        <circle cx="120" cy="120" r="72" opacity=".8"/>
        <circle cx="120" cy="120" r="46" opacity=".55"/>
        <circle cx="120" cy="120" r="14" stroke-width="2.2"/>
        <path d="M120 34v16M120 190v16M34 120h16M190 120h16M61 61l12 12M167 167l12 12M179 61l-12 12M73 167l-12 12" stroke-width="3" opacity=".72"/>
        <circle cx="120" cy="120" r="58" stroke-dasharray="3 8" stroke-width="2.6" opacity=".95"/>
        <circle cx="120" cy="120" r="65" stroke-dasharray="2 6" opacity=".45"/>
        <path d="M156 76a54 54 0 0 1 20 44" stroke-width="2" opacity=".85"/>
        <path d="M176 120l-5-9M176 120l-9-3" stroke-width="2"/>
        <path d="M48 156c11 9 24 14 38 15" stroke-width="1.6" opacity=".4"/>
      </svg>
    `,
    parts: [
      {
        id: 'housing', index: '01', name: '机壳与散热筋', en: 'FRAME & COOLING FINS', mass: 28.4,
        description: '铸铁机壳固定定子铁心并构成电机外壳，外表面散热筋增大散热面积。剖切面可以看到机壳壁厚与两端法兰。',
        specs: [['材料', '灰铸铁 HT200'], ['剖切', '前上方 110°'], ['散热', '轴向散热筋']],
        material: '铸铁 / 防腐漆', accent: '#9fb8c4', anchor: [-1.1, 0.6, 1.15],
        explode: [0, 3.5, 0]
      },
      {
        id: 'statorCore', index: '02', name: '定子铁心', en: 'STATOR CORE', mass: 21.6,
        description: '0.5 mm 硅钢片叠压而成的定子铁心，内圆冲有 24 个槽，为旋转磁通提供低磁阻磁路，并嵌放三相绕组。',
        specs: [['材料', '0.5 mm 硅钢片'], ['槽数', '24'], ['叠长', '120 mm']],
        material: '冷轧硅钢片', accent: '#8fd8d0', anchor: [0.72, 0.86, 0.9],
        explode: [0, 0, 0]
      },
      {
        id: 'statorWinding', index: '03', name: '三相分布绕组', en: 'THREE-PHASE WINDING', mass: 9.4,
        description: 'U、V、W 三相绕组在定子槽内按 60° 相带分布，端部用铜线连成线圈组。三相电流合成出 4 极旋转磁场。',
        specs: [['接法', 'Y 接 / 380 V'], ['相带', '60° 分布'], ['绝缘', 'B 级']],
        material: '铜漆包线 / 槽绝缘', accent: '#e0a35f', anchor: [0.86, 0.5, 1.12],
        explode: [0, 0, 0]
      },
      {
        id: 'rotorCage', index: '04', name: '鼠笼转子', en: 'SQUIRREL-CAGE ROTOR', mass: 8.2,
        description: '转子铁心外圆嵌有 20 根铜导条，两端用端环短接成鼠笼。旋转磁场在导条中感应电动势与电流，与磁场作用产生电磁转矩。',
        specs: [['导条', '20 根铜导条'], ['端环', '两端铜环短接'], ['气隙', '0.8 mm']],
        material: '硅钢叠片 / 铜导条', accent: '#ffc66b', anchor: [0.45, 0.42, 0.55],
        explode: [0, 0, 3.2]
      },
      {
        id: 'shaft', index: '05', name: '转轴', en: 'SHAFT', mass: 4.8,
        description: '转轴传递电磁转矩，把机械功率输出给负载。剖切后可以看到轴伸、键槽以及转子铁心与轴的配合段。',
        specs: [['材料', '45 钢调质'], ['直径', 'Ø30 mm'], ['轴伸', '带键槽']],
        material: '合金结构钢', accent: '#c7d4dc', anchor: [0, 0.16, 2.3],
        explode: [0, 0, 3.2]
      },
      {
        id: 'fan', index: '06', name: '风扇与风罩', en: 'COOLING FAN & COWL', mass: 1.6,
        description: '外置轴流风扇随转子同轴旋转，把冷空气从风罩开口吸入并沿散热筋吹过机壳，属于 IC411 自扇冷冷却方式。',
        specs: [['形式', '轴流外风扇'], ['叶片', '7 片'], ['冷却', 'IC411']],
        material: '工程塑料 / 钢', accent: '#57dcff', anchor: [0.55, 0.45, 2.05],
        explode: [0, 0, 6.3]
      },
      {
        id: 'frontEndCap', index: '07', name: '前端盖', en: 'DRIVE-END BEARING CAP', mass: 3.2,
        description: '前端盖支承前轴承并定位转子，轴承室保证气隙均匀。端盖与机壳止口配合，承受转子的径向载荷。',
        specs: [['轴承', '6206 深沟球'], ['配合', '止口定位'], ['材料', '灰铸铁']],
        material: '铸铁 / 轴承钢', accent: '#7fa6b5', anchor: [1.1, 0.6, 1.55],
        explode: [0, 0, 5.3]
      },
      {
        id: 'rearEndCap', index: '08', name: '后端盖', en: 'NON-DRIVE-END CAP', mass: 2.8,
        description: '后端盖支承后轴承并封闭机壳非驱动端，与前端盖共同保证转子轴线与定子内圆同轴。',
        specs: [['轴承', '6206 深沟球'], ['密封', '骨架油封'], ['材料', '灰铸铁']],
        material: '铸铁 / 轴承钢', accent: '#7fa6b5', anchor: [-1.1, 0.55, -1.55],
        explode: [0, 0, -3.0]
      },
      {
        id: 'terminalBox', index: '09', name: '接线盒', en: 'TERMINAL BOX', mass: 1.4,
        description: '国标六端子接线板：上排 W2/U2/V2、下排 U1/V1/W1。三片黄铜连接片在 Δ 接时竖直跨接 (U1-W2)、(V1-U2)、(W1-V2)，Y-Δ 起动的 Y 接时自动转成水平，把上排 W2-U2-V2 短接成星点。前挡边三个格兰头 L1/L2/L3 供外接电源或负载。',
        specs: [['出线', 'W2 U2 V2 / U1 V1 W1'], ['接法', 'Y / Δ 可动连接片'], ['进线', 'L1 L2 L3 · IP55']],
        material: '铸铝 / 电木 / 黄铜', accent: '#b49bff', anchor: [0, 2.2, 0.4],
        explode: [2.8, 1.8, 0]
      },
      {
        id: 'base', index: '10', name: '底座与铭牌', en: 'FEET & NAMEPLATE', mass: 6.5,
        description: '底脚把电机固定在基础上并承受转矩反力；铭牌记录功率、电压、频率、转速与接法，本机为教学样机数据。',
        specs: [['安装', 'B3 卧式底脚'], ['标准', 'GB/T 28575'], ['参数', '教学样机']],
        material: '型钢 / 铝铭牌', accent: '#adc0c8', anchor: [0, -1.62, 1.16],
        explode: [0, 0, 0]
      }
    ],
    controls: [
      {
        id: 'frequency', label: '供电频率', en: 'SUPPLY FREQUENCY', min: 10, max: 60, step: 1, value: 50,
        unit: 'Hz', digits: 0, accent: '#66e6c2', scaleMin: '10', scaleMax: '60', className: 'accent-mint'
      },
      {
        id: 'voltage', label: 'V/f 电压', en: 'V/F VOLTAGE', min: 0.15, max: 1.15, step: 0.01, value: 1,
        unit: 'p.u.', digits: 2, accent: '#57dcff', scaleMin: '0.15', scaleMax: '1.15', className: ''
      },
      {
        id: 'load', label: '负载转矩', en: 'LOAD TORQUE', min: 0, max: 45, step: 0.5, value: 18,
        unit: 'N·m', digits: 1, accent: '#ffc66b', scaleMin: '0', scaleMax: '45', className: 'accent-amber'
      }
    ],
    metrics: [
      { id: 'speed', cn: '转子转速', label: 'ROTOR SPEED', unit: 'rpm', digits: 0, max: 1800, accent: '#57dcff' },
      { id: 'slip', cn: '转差率', label: 'SLIP', unit: '%', digits: 1, max: 100, accent: '#ffc66b' },
      { id: 'torque', cn: '气隙转矩', label: 'AIR-GAP TORQUE', unit: 'N·m', digits: 1, max: 60, accent: '#66e6c2' },
      { id: 'efficiency', cn: '效率', label: 'EFFICIENCY', unit: '%', digits: 1, max: 100, accent: '#b49bff' }
    ],
    dataFields: [
      { id: 'i1', label: 'I₁' },
      { id: 'pf', label: 'cosφ' },
      { id: 'p2', label: 'P₂' },
      { id: 'f2', label: 'f₂' }
    ],
    charts: [
      { id: 'ts', label: 'T-s 曲线', title: '电磁转矩—转差率' },
      { id: 'tn', label: 'T-n 曲线', title: '电磁转矩—转速' },
      { id: 'load', label: '电流 / 效率', title: '定子电流与效率—负载' }
    ],
    params: [
      { id: 'pn', label: '额定功率', en: 'RATED POWER', unit: 'kW', min: 0.75, max: 30, step: 0.25, value: 4, digits: 2, accent: ACCENT, hint: '功率等级决定额定转矩与电流；改大后负载能力提高，但同样的 R、X 会显得偏小。' },
      { id: 'vRated', label: '额定线电压', en: 'RATED VOLTAGE', unit: 'V', min: 220, max: 690, step: 10, value: 380, digits: 0, accent: ACCENT, hint: '电压升高，磁通与最大转矩按 U² 增长；运行电压仍在上方滑块中以 p.u. 调节。' },
      { id: 'fRated', label: '额定频率', en: 'RATED FREQUENCY', unit: 'Hz', min: 50, max: 60, step: 1, value: 50, digits: 0, accent: ACCENT, hint: '频率改变同步转速；V/f 不变时磁通基本不变，机械特性整体平移。' },
      { id: 'polePairs', label: '极对数', en: 'POLE PAIRS', unit: '', min: 1, max: 4, step: 1, value: 2, digits: 0, accent: ACCENT, hint: '极对数越多同步转速越低、额定转矩越大；3D 磁场按 2 极等效教学场显示。' },
      { id: 'tRated', label: '额定负载转矩 Tₙ', en: 'RATED LOAD TORQUE', unit: 'N·m', min: 2, max: 45, step: 0.5, value: 26.5, digits: 1, accent: ACCENT, partId: 'shaft', partName: '05 转轴', hint: '由 Tₙ = 9550 Pₙ / nₙ 决定；修改后运行页负载转矩滑块同步为该额定转矩。' },
      { id: 'r1', label: '定子电阻 R₁', en: 'STATOR RESISTANCE', unit: 'Ω', min: 0.05, max: 3, step: 0.01, value: 0.45, digits: 2, accent: ACCENT, hint: 'R₁ 增大，定子铜耗上升、效率下降；对最大转矩的影响小于漏抗。' },
      { id: 'r2', label: '转子电阻 R₂', en: 'ROTOR RESISTANCE', unit: 'Ω', min: 0.05, max: 3, step: 0.01, value: 0.85, digits: 2, accent: ACCENT, hint: 'R₂ 增大，临界转差率 s_m 增大、起动转矩先升后降；最大转矩幅值基本不变，效率会下降。' },
      { id: 'x', label: '总漏抗 X', en: 'LEAKAGE REACTANCE', unit: 'Ω', min: 0.5, max: 10, step: 0.01, value: 3.86, digits: 2, accent: ACCENT, hint: '漏抗减小，最大转矩和起动转矩提高，但起动电流也会增大。' },
      { id: 'j', label: '转动惯量 J', en: 'INERTIA', unit: 'kg·m²', min: 0.005, max: 0.5, step: 0.005, value: 0.035, digits: 3, accent: ACCENT, hint: 'J 只影响动态过程：越大启动越慢、转速曲线越平滑，不改变稳态工作点。' },
      { id: 'pFe', label: '铁耗 P_FE', en: 'IRON LOSS', unit: 'W', min: 20, max: 600, step: 5, value: 110, digits: 0, accent: ACCENT, hint: '铁耗按磁通平方变化，直接拉低轻载效率。' },
      { id: 'pFric', label: '机械损耗', en: 'FRICTION LOSS', unit: 'W', min: 10, max: 400, step: 5, value: 55, digits: 0, accent: ACCENT, hint: '机械损耗随转速平方增长，主要影响高速轻载效率。' }
    ],
    design: {
      targets: [
        { id: 'pn', label: '额定功率', unit: 'kW', min: 0.75, max: 30, step: 0.25, value: 4, digits: 2 },
        { id: 'un', label: '额定线电压', unit: 'V', min: 220, max: 690, step: 10, value: 380, digits: 0 },
        { id: 'f', label: '额定频率', unit: 'Hz', min: 50, max: 60, step: 1, value: 50, digits: 0 },
        { id: 'poles', label: '极对数', unit: '', min: 1, max: 4, step: 1, value: 2, digits: 0 },
        { id: 'eff', label: '效率下限', unit: '%', min: 70, max: 96, step: 0.5, value: 88, digits: 1 },
        { id: 'pf', label: '功率因数目标', unit: '', min: 0.6, max: 0.95, step: 0.01, value: 0.84, digits: 2 },
        { id: 'kmax', label: '最大转矩倍数', unit: '×T_N', min: 1.6, max: 3.2, step: 0.05, value: 2.4, digits: 2 },
        { id: 'kst', label: '起动转矩倍数', unit: '×T_N', min: 0.8, max: 2.4, step: 0.05, value: 1.6, digits: 2 }
      ],
      generate(targets) {
        const t = Object.assign({ pn: 4, un: 380, f: 50, poles: 2, eff: 88, pf: 0.84, kmax: 2.4, kst: 1.6 }, targets || {});
        const pn = ML.clamp(Number(t.pn) || 4, 0.75, 30);
        const un = ML.clamp(Number(t.un) || 380, 220, 690);
        const f = ML.clamp(Number(t.f) || 50, 50, 60);
        const poles = Math.round(ML.clamp(Number(t.poles) || 2, 1, 4));
        const kmax = ML.clamp(Number(t.kmax) || 2.4, 1.6, 3.2);
        const kst = ML.clamp(Number(t.kst) || 1.6, 0.8, 2.4);
        const effTarget = ML.clamp(Number(t.eff) || 88, 70, 96);
        const ns = 60 * f / poles;
        /* Kloss: choose s_m from the desired starting-torque multiple, then the
           rated slip from the desired maximum-torque multiple. */
        let sm;
        if (kst >= kmax * 0.995) sm = 1;
        else sm = (kmax - Math.sqrt(Math.max(0, kmax * kmax - kst * kst))) / Math.max(0.05, kst);
        sm = ML.clamp(sm, 0.06, 0.95);
        const sRated = ML.clamp(sm * (kmax - Math.sqrt(Math.max(0, kmax * kmax - 1))), 0.008, 0.35);
        const nRated = ns * (1 - sRated);
        const tRated = 9550 * pn / Math.max(60, nRated);
        const tMax = kmax * tRated;
        const fluxPu = (un / f) / FLUX_REF;
        const x = T_MAX_REF * (pn / 4) * fluxPu * fluxPu * X_REF / Math.max(1, tMax);
        let params = {
          pn: pn, vRated: un, fRated: f, polePairs: poles,
          tRated: ML.clamp(Number(tRated.toFixed(1)), 2, 45),
          r1: Math.max(0.03, x * 0.117),
          r2: ML.clamp(sm * x, 0.04, 3),
          x: ML.clamp(x, 0.5, 10),
          j: ML.clamp(0.035 * Math.pow(pn / 4, 0.7) * (50 / f), 0.005, 0.5),
          pFe: ML.clamp(110 * (pn / 4), 20, 600),
          pFric: ML.clamp(55 * (pn / 4), 10, 400)
        };
        /* Pull copper/iron loss down until the teaching estimate clears the
           requested efficiency floor; never touch R2 or X (torque geometry). */
        for (let i = 0; i < 10; i += 1) {
          const op = operatingPoint(nRated, f, un, params);
          if (op.eff >= effTarget) break;
          params.r1 = Math.max(0.03, params.r1 * 0.86);
          params.pFe = Math.max(20, params.pFe * 0.9);
        }
        const op = operatingPoint(nRated, f, un, params);
        return {
          params: params,
          summary: [
            { label: '同步转速', value: ns.toFixed(0) + ' rpm' },
            { label: '额定转速（估算）', value: nRated.toFixed(0) + ' rpm' },
            { label: '额定转矩 T_N', value: tRated.toFixed(1) + ' N·m' },
            { label: '最大转矩 T_max', value: op.tmax.toFixed(1) + ' N·m' },
            { label: '临界转差率 s_m', value: (op.sm * 100).toFixed(1) + ' %' },
            { label: '起动转矩 T_st', value: op.tst.toFixed(1) + ' N·m' },
            { label: '额定电流（估算）', value: op.ratedCurrent.toFixed(2) + ' A' },
            { label: '估算效率', value: op.eff.toFixed(1) + ' %' }
          ],
          warnings: op.eff + 0.3 < effTarget
            ? ['效率下限 ' + effTarget.toFixed(1) + '% 未达到；当前估算 ' + op.eff.toFixed(1) + '%，可降低 R₁ / 铁耗或提高功率因数目标。']
            : (op.eff < effTarget ? ['估算效率 ' + op.eff.toFixed(1) + '% 略低于目标，属于教学估算误差范围。'] : []),
          note: '按 Kloss 公式与集总参数等值电路估算，不是电磁设计软件结果。'
        };
      },
      overview(params, ctx) {
        const p = params || P;
        const ns = synchronousSpeed(p.fRated, p);
        const targetT = Number(p.tRated) || (9550 * p.pn / Math.max(60, ns * 0.96));
        const tmax = maxTorque(p.fRated, p.vRated, p);
        const sm = slipForFrequency(p.fRated, p);
        /* Kloss 转矩在 0 < s < s_m 区间单调上升；用二分法反解产生目标转矩的真实转差率。 */
        let sN;
        if (targetT >= tmax * 0.999) {
          sN = sm;
        } else {
          let lo = 1e-6;
          let hi = sm;
          for (let i = 0; i < 60; i += 1) {
            const mid = (lo + hi) / 2;
            if (torqueForSlip(mid, p.fRated, p.vRated, p) < targetT) lo = mid;
            else hi = mid;
          }
          sN = (lo + hi) / 2;
        }
        const nRated = ns * (1 - sN);
        const op = operatingPoint(nRated, p.fRated, p.vRated, p);
        return [
          { label: '同步转速 n₁', value: ns.toFixed(0) + ' rpm' },
          { label: '额定转速 n_N', value: nRated.toFixed(0) + ' rpm' },
          { label: '额定转差率 s_N', value: ((1 - nRated / Math.max(1, ns)) * 100).toFixed(2) + ' %' },
          { label: '额定负载转矩 T_N', value: targetT.toFixed(1) + ' N·m' },
          { label: '额定定子电流 I_N', value: op.i1.toFixed(2) + ' A' },
          { label: '最大转矩 T_max', value: op.tmax.toFixed(1) + ' N·m' },
          { label: '起动转矩 T_st', value: op.tst.toFixed(1) + ' N·m' },
          { label: '额定点效率 η_N', value: op.eff.toFixed(1) + ' %' }
        ];
      },
      assess(params, ctx) {
        const p = params || P;
        const inputs = (ctx && ctx.inputs) || {};
        const f = Number(inputs.frequency) || p.fRated;
        const v = statorVoltage(f, inputs.voltage === undefined ? 1 : inputs.voltage, p);
        const load = Math.max(0, Number(inputs.load) || 0);
        const tmax = maxTorque(f, v, p);
        const sm = slipForFrequency(f, p);
        const op = operatingPoint(synchronousSpeed(f, p) * (1 - 0.04), f, v, p);
        const notes = [];
        if (tmax < load * 1.02) {
          notes.push({ tone: 'bad', title: '最大转矩不足', text: '当前最大转矩 ' + tmax.toFixed(1) + ' N·m 已低于负载 ' + load.toFixed(1) + ' N·m，电机会堵转。减小漏抗 X 或提高电压。' });
        } else if (tmax < load * 1.35) {
          notes.push({ tone: 'warn', title: '转矩余量偏小', text: '最大转矩只有负载的 ' + (tmax / Math.max(1, load)).toFixed(2) + ' 倍，启动或电压跌落时容易堵转。' });
        }
        if (p.r2 / Math.max(0.2, p.x) < 0.08) {
          notes.push({ tone: 'warn', title: 'R₂ 偏小', text: '临界转差率约 ' + (sm * 100).toFixed(1) + '%，起动转矩偏低。适当增大 R₂ 可提高起动转矩，但效率会下降。' });
        } else if (p.r2 / Math.max(0.2, p.x) > 0.45) {
          notes.push({ tone: 'warn', title: 'R₂ 偏大', text: '临界转差率约 ' + (sm * 100).toFixed(1) + '%，机械特性变软、转差与转子铜耗增大。' });
        }
        if (p.x > 6.5) notes.push({ tone: 'warn', title: '漏抗偏大', text: 'X = ' + p.x.toFixed(2) + ' Ω，最大转矩和起动转矩被压低；减小 X 会同时增大起动电流。' });
        if (op.eff < 80) notes.push({ tone: 'warn', title: '效率偏低', text: '额定点估算效率 ' + op.eff.toFixed(1) + '%；检查 R₁、铁耗和机械损耗。' });
        if (p.j < 0.012) notes.push({ tone: 'warn', title: '惯量偏小', text: 'J = ' + p.j.toFixed(3) + ' kg·m²，启动过程很快，曲线可能显得抖动。' });
        if (!notes.length) notes.push({ tone: 'good', title: '参数组合可稳定运行', text: '最大转矩 ' + tmax.toFixed(1) + ' N·m，负载 ' + load.toFixed(1) + ' N·m，临界转差率 ' + (sm * 100).toFixed(1) + '%。' });
        return notes;
      }
    },
    sim: {
      create() {
        return {
          t: 0, n: 0, rotorAngle: 0, fieldAngle: 0,
          rotorVisual: 0, fieldVisual: 0, electricalAngle: 0,
          animT: 0, glow: 0, locked: false,
          fieldDemo: {
            view: 'phases+sum',
            caseId: 'balanced',
            displayHz: 0.75,
            showLegacyHalo: false
          }
        };
      },
      setMode(state, mode) {
        if (!state) return;
        state.locked = mode === 'locked';
        if (state.locked) state.n = 0;
        else state.ydLine = false;
      },
      step(state, dt, inputs, visual) {
        const p = paramsOf(state);
        const f = inputs.frequency;
        const v = statorVoltage(f, inputs.voltage, p);
        const ns = synchronousSpeed(f, p);
        const nsRad = ns * TAU / 60;
        const extras = visual.extras || {};
        let remaining = ML.clamp(dt, 0, 0.06);
        while (remaining > 1e-6) {
          const h = Math.min(0.004, remaining);
          remaining -= h;
          state.t += h;
          /* Display time scale: rated 50 Hz is shown at displayHz (default 0.75 Hz) so the
             eye can follow each phase's pulsation.  Field and rotor share the same scale. */
          const demoStep = state.fieldDemo || {};
          const kDisp = (demoStep.displayHz === undefined ? 0.75 : demoStep.displayHz) / 50;
          state.electricalAngle = ML.mod((state.electricalAngle || 0) + 2 * Math.PI * f * h * kDisp, Math.PI * 2);
          if (state.locked) {
            /* Locked-rotor test: rotor held at standstill, only the field rotates. */
            state.n = 0;
            state.fieldAngle += nsRad * h;
            state.fieldVisual += nsRad * h * kDisp * p.polePairs;
            state.glow = operatingPoint(0, f, v, p).i2;
            continue;
          }
          const op = operatingPoint(state.n, f, v, p);
          const omega = state.n * TAU / 60;
          let omegaNext = omega + (op.te - inputs.load - p.damping * omega) / Math.max(0.002, p.j) * h;
          if (omegaNext < 0) omegaNext = 0;
          state.n = omegaNext * 60 / TAU;
          state.rotorAngle += omegaNext * h;
          state.fieldAngle += nsRad * h;
          state.rotorVisual += omegaNext * h * kDisp * p.polePairs;
          state.fieldVisual += nsRad * h * kDisp * p.polePairs;
          state.glow = op.i2;
        }
        if (extras.fieldRotator) {
          extras.fieldRotator.rotation.z = state.fieldVisual;
          extras.fieldRotator.visible = !!(state.fieldDemo && state.fieldDemo.showLegacyHalo);
        }
        /* +z rotation = same sense as the forward-rotating MMF (A→B→C) */
        if (extras.cageRotator) extras.cageRotator.rotation.z = state.rotorVisual;
        if (extras.rotorGroup) extras.rotorGroup.rotation.z = state.rotorVisual;
        if (extras.fanSpin) extras.fanSpin.rotation.z = state.rotorVisual;
      },
      fieldCaption(state) {
        const demo = state.fieldDemo || {};
        const id = demo.caseId || 'balanced';
        const seq = demo.sequence ? '【逐相展示】' : '';
        if (id === 'phaseA' || id === 'phaseB' || id === 'phaseC') {
          const k = id.slice(-1);
          return seq + '仅 ' + k + ' 相通电：磁场只在 ' + k + ' 轴上脉振（伸长→过零→反向），不旋转；它等于两个 0.5Fm、转向相反的旋转磁场之和。';
        }
        if (demo.view === 'fwdBwd') {
          return '正反转分量：每相脉振 = 两个 0.5Fm 反向旋转的分量。三相正转分量重合相加为 1.5Fm；反转分量互差 120° 相互抵消。';
        }
        if (id === 'reverseSeq') return '反相序：时间相序变为 A→C→B，合成磁场反向旋转。';
        if (id === 'openB' || id === 'unbalance') return '三相不对称：合成磁场幅值不再恒定，轨迹变为椭圆（含反转分量）。';
        return seq + '每相磁场在自己轴线上脉振，三相空间互差120°、时间互差120°，合成为幅值恒定、匀速旋转的磁场。';
      },
      stepField(state, rad) {
        state.electricalAngle = ML.mod((state.electricalAngle || 0) + rad, Math.PI * 2);
        state.fieldVisual += rad;
      },
      onInput(state) {
        if (state && state.locked) state.n = 0;
      },
      animate(state, dt, inputs, visual) {
        state.animT += dt;
        const extras = visual.extras || {};
        const p = paramsOf(state);
        const f = inputs.frequency;
        const v = statorVoltage(f, inputs.voltage, p);
        const flux = fluxPerUnit(f, v, p);
        const demo = state.fieldDemo || { view: 'phases+sum', caseId: 'balanced' };
        if (extras.mmfViz && ML.Mmf3) {
          const caseConfig = ML.Mmf3.CASES[demo.caseId] || ML.Mmf3.CASES.balanced;
          const opNow = operatingPoint(state.n, f, v, p);
          const slip = Math.abs(opNow.s);
          const drop = ML.clamp(opNow.i1 * p.r1 / Math.max(100, p.vRated), 0, 0.28);
          const Fm = ML.clamp(Math.abs(flux) * (1 - drop * 0.5), 0.10, 1.75);
          const i2pu = opNow.i2 / Math.max(1, opNow.ratedCurrent);
          const psi2 = Math.atan2(Math.max(0.2, p.x) * 0.31 * slip, Math.max(0.05, p.r2));
          /* 3D drawn as the 2-pole equivalent (electrical angle), as in textbooks, so a single
             phase visibly pulsates along ONE axis; rotor display speed is scaled by p to match. */
          extras.mmfSamples = extras.mmfViz.update(
            state.electricalAngle || 0,
            caseConfig,
            demo.view || 'phases+sum',
            Fm,
            p.polePairs,
            {
              induction: { slip: slip, i2pu: i2pu, psi2: psi2 }
            }
          );
          extras.panelData = {
            kind: 'mmf',
            machine: 'induction',
            wt: state.electricalAngle || 0,
            caseConfig: caseConfig,
            Fm: Fm,
            view: demo.view || 'phases+sum',
            polePairs: p.polePairs,
            loadRatio: i2pu,
            induction: { slip: slip, i2pu: i2pu, psi2: psi2 }
          };
          const s0 = extras.mmfSamples;
          const iNorm = [s0.currents.a, s0.currents.b, s0.currents.c].map((v) => v / Math.max(Fm, 1e-4));
          if (extras.beltMaterials) {
            extras.beltMaterials.forEach((b) => {
              const v = iNorm[b.k];
              const out = b.sign * v >= 0; /* current out of the page (⊙) in this belt */
              b.material.emissive.copy(b.hue);
              if (out) b.material.emissive.lerp(WHITE, 0.3); else b.material.emissive.multiplyScalar(0.75);
              b.material.emissiveIntensity = 0.05 + 1.25 * Math.abs(v);
            });
          }
          if (extras.endMaterials) {
            extras.endMaterials.forEach((m, k) => { m.emissiveIntensity = 0.05 + 1.25 * Math.abs(iNorm[k]); });
          }
          if (extras.slotMarkers) {
            extras.slotMarkers.forEach((mk) => {
              const v = iNorm[mk.k];
              const tex = mk.sign * v >= 0 ? extras.markerTex.dot : extras.markerTex.cross;
              if (mk.sprite.material.map !== tex) { mk.sprite.material.map = tex; mk.sprite.material.needsUpdate = true; }
              mk.sprite.material.opacity = 0.12 + 0.88 * Math.min(1, Math.abs(v));
              const sc = 0.11 + 0.1 * Math.min(1, Math.abs(v));
              mk.sprite.scale.set(sc, sc, 1);
            });
          }
        }
        if (extras.fieldRotator) extras.fieldRotator.visible = !!demo.showLegacyHalo;
        if (extras.cageGlowMaterials) {
          const glow = ML.clamp(0.06 + Math.abs(state.glow) / 30, 0, 0.34);
          extras.cageGlowMaterials.forEach((material) => {
            material.opacity = glow * (0.7 + 0.3 * Math.sin(state.animT * 7.5));
          });
        }
        /* Y-Δ：Y 接时连接片转为水平并收拢到上排，短接 W2-U2-V2 星点。 */
        if (extras.ydLinks) {
          const star = !!state.ydLine;
          const k = dt > 0 ? 1 - Math.exp(-dt * 14) : 1;
          extras.ydLinks.forEach((link) => {
            const targetX = star ? link.starX : link.deltaX;
            const targetY = star ? link.starY : link.deltaY;
            const targetRot = star ? 0 : Math.PI / 2;
            link.group.position.x += (targetX - link.group.position.x) * k;
            link.group.position.y += (targetY - link.group.position.y) * k;
            link.group.rotation.z += (targetRot - link.group.rotation.z) * k;
          });
        }
      },
      readout(state, inputs) {
        const p = paramsOf(state);
        const f = inputs.frequency;
        const v = statorVoltage(f, inputs.voltage, p);
        const op = operatingPoint(state.n, f, v, p);
        const slipPct = op.s * 100;
        const f2 = Math.abs(op.s) * f;
        const yd = !!state.ydLine;
        /* Y-Δ 起动：模型以 1/√3 倍电压得到正确相电压和转矩（∝U²）；
           线电流还需再除以 √3，才等于 Δ 接直接起动线电流的 1/3。 */
        const iLine = yd ? op.i1 / Math.sqrt(3) : op.i1;
        const uSupply = yd ? v * Math.sqrt(3) : v;
        const legend = this.legendFor();
        return {
          metrics: {
            speed: state.n,
            slip: slipPct,
            torque: op.te,
            efficiency: op.eff
          },
          data: {
            i1: iLine.toFixed(2) + ' A',
            pf: op.pf.toFixed(2),
            p2: (op.pOut / 1000).toFixed(2) + ' kW',
            f2: f2.toFixed(2) + ' Hz'
          },
          numbers: {
            uLine: yd ? uSupply : v,
            uSupply: uSupply,
            i1: iLine,
            pin: op.pin,
            pOut: op.pOut,
            pf: op.pf,
            torque: op.te,
            speed: state.n,
            slip: slipPct,
            ns: op.ns,
            polePairs: p.polePairs,
            f: f,
            tmax: op.tmax,
            sm: op.sm,
            tst: op.tst,
            ist: yd ? op.ist / Math.sqrt(3) : op.ist
          },
          chartNote: 'U₁ ' + uSupply.toFixed(0) + ' V · V/f ' + (v / f).toFixed(2) + ' · f ' + f.toFixed(0) + ' Hz · X ' + p.x.toFixed(2) + ' Ω' + (state.locked ? (yd ? ' · Y-Δ 起动（Y 接）' : ' · 堵转') : ''),
          chartReadout: 'T ' + op.te.toFixed(1) + ' N·m · n ' + state.n.toFixed(0) + ' rpm · s ' + slipPct.toFixed(1) + '%' + (yd ? ' · I₁(线) ' + iLine.toFixed(2) + ' A' : ''),
          legend: legend,
          stageMode: state.locked ? 'LOCKED-ROTOR / LOW VOLTAGE' : 'SQUIRREL CAGE / CUTAWAY',
          stageAngle: ML.mod(state.rotorAngle / DEG, 360)
        };
      },
      legendFor() {
        return '<span class="legend-item" style="color:#66e6c2"><i style="background:#66e6c2"></i>旋转磁场</span>' +
          '<span class="legend-item" style="color:#57dcff"><i style="background:#57dcff"></i>定子电流 / 风扇</span>' +
          '<span class="legend-item" style="color:#ffc66b"><i style="background:#ffc66b"></i>鼠笼导条 / 负载</span>';
      },
      drawChart(mode, ctx, w, h, state, inputs) {
        if (mode === 'ts') return drawTorqueSlip(ctx, w, h, state, inputs);
        if (mode === 'tn') return drawTorqueSpeed(ctx, w, h, state, inputs);
        return drawLoadCurves(ctx, w, h, state, inputs);
      }
    },
    build() {
      const root = new THREE.Group();
      const groups = {};
      const iron = ML.makeStandard(0x445e6b, 0.86, 0.34, { emissive: 0x0a1418, emissiveIntensity: 0.45, envMapIntensity: 0.62 });
      const ironDark = ML.makeStandard(0x22333c, 0.78, 0.44, { emissive: 0x060d10, emissiveIntensity: 0.35, envMapIntensity: 0.5 });
      const iron2 = ML.makeStandard(0x445e6b, 0.86, 0.34, { side: THREE.DoubleSide, emissive: 0x0a1418, emissiveIntensity: 0.45, envMapIntensity: 0.62 });
      const ironDark2 = ML.makeStandard(0x22333c, 0.78, 0.44, { side: THREE.DoubleSide, emissive: 0x060d10, emissiveIntensity: 0.35, envMapIntensity: 0.5 });
      const copperHi = ML.makeStandard(0xd08449, 0.7, 0.3, { emissive: 0x3a1405, emissiveIntensity: 0.55, envMapIntensity: 0.5 });
      const copperMid = ML.makeStandard(0xb26d3f, 0.78, 0.32, { emissive: 0x331203, emissiveIntensity: 0.5, envMapIntensity: 0.48 });
      const copperLow = ML.makeStandard(0x92552f, 0.8, 0.36, { emissive: 0x2a0e02, emissiveIntensity: 0.45, envMapIntensity: 0.44 });
      const paint = ML.makeStandard(0x2b4652, 0.38, 0.52, { emissive: 0x0a1b22, emissiveIntensity: 0.5, envMapIntensity: 0.42 });
      const paint2 = ML.makeStandard(0x2b4652, 0.38, 0.52, { side: THREE.DoubleSide, emissive: 0x0a1b22, emissiveIntensity: 0.5, envMapIntensity: 0.42 });
      const paintLight = ML.makeStandard(0x54727f, 0.4, 0.48, { emissive: 0x0d222b, emissiveIntensity: 0.45, envMapIntensity: 0.45 });
      const paintLight2 = ML.makeStandard(0x54727f, 0.4, 0.48, { side: THREE.DoubleSide, emissive: 0x0d222b, emissiveIntensity: 0.45, envMapIntensity: 0.45 });
      const steel = ML.Materials.steel();
      const darkSteel = ML.Materials.darkSteel();
      const brass = ML.Materials.brass();
      const polymer = ML.Materials.polymer();

      /* ---- 01 housing ---- */
      const housing = new THREE.Group();
      groups.housing = housing;
      root.add(housing);
      axialCylinder(housing, 1.62, 3.0, paint2, 0, 56, true);
      [1.46, -1.46].forEach((z) => {
        axialCylinder(housing, 1.68, 0.18, paintLight2, z, 56, true);
      });
      [85, -25].forEach((deg) => {
        const a = deg * DEG;
        ML.addBox(housing, 0.34, 0.09, 3.0, paintLight, Math.cos(a) * 1.52, Math.sin(a) * 1.52, 0, { rotation: [0, 0, a] });
      });
      for (let a = 130; a <= 335; a += 17) {
        const angle = a * DEG;
        ML.addBox(housing, 0.17, 0.06, 2.62, paintLight, Math.cos(angle) * 1.68, Math.sin(angle) * 1.68, 0, {
          rotation: [0, 0, angle],
          castShadow: true
        });
      }
      ML.addBox(housing, 0.5, 0.16, 0.5, paintLight, 0, 1.6, 0.35);

      /* ---- 02 stator core ---- */
      const statorCore = new THREE.Group();
      groups.statorCore = statorCore;
      root.add(statorCore);
      axialCylinder(statorCore, 1.28, 2.4, iron2, 0, 56, true);
      axialCylinder(statorCore, 1.02, 2.4, ironDark2, 0, 56, true);
      [1.2, -1.2].forEach((z) => faceRing(statorCore, 1.02, 1.28, z, iron2, 56));
      for (let i = 0; i < 24; i += 1) {
        const a = i / 24 * TAU;
        if (!keptAngle(a)) continue;
        radialBar(statorCore, 0.95, a, 0.13, 0.15, 2.4, 0, iron);
      }
      [85, 335].forEach((deg) => {
        const a = deg * DEG;
        ML.addBox(statorCore, 0.27, 0.07, 2.4, ironDark, Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0, { rotation: [0, 0, a] });
      });

      /* ---- 03 three-phase distributed winding ---- */
      const statorWinding = new THREE.Group();
      groups.statorWinding = statorWinding;
      root.add(statorWinding);
      /* Phase belts of a 2-pole-equivalent 24-slot winding (60° belts, q = 4), matching the
         field display: phase k (axis α_k) has its ⊙ belt at α_k+90° and its ⊗ belt at α_k−90°,
         giving the belt order B' A C' B A' C.  Each belt is coloured by phase and its brightness
         and polarity follow i_k(t) in animate(). */
      const PHASE_HEX = [0xff2d2d, 0xffd21a, 0x2f7bff];
      const AXES = ML.Mmf3 ? [ML.Mmf3.AXIS.A, ML.Mmf3.AXIS.B, ML.Mmf3.AXIS.C] : [0, 120 * DEG, -120 * DEG];
      const wrapA = (x) => ML.mod(x + Math.PI, TAU) - Math.PI;
      function beltOf(a) {
        for (let k = 0; k < 3; k += 1) {
          if (Math.abs(wrapA(a - (AXES[k] + Math.PI / 2))) <= Math.PI / 6) return { k: k, sign: 1 };
          if (Math.abs(wrapA(a - (AXES[k] - Math.PI / 2))) <= Math.PI / 6) return { k: k, sign: -1 };
        }
        return { k: 0, sign: 1 };
      }
      const beltMaterials = [];
      for (let k = 0; k < 3; k += 1) {
        [1, -1].forEach((sign) => {
          const m = ML.makeStandard(new THREE.Color(PHASE_HEX[k]).multiplyScalar(0.55).getHex(), 0.55, 0.25, {
            emissive: PHASE_HEX[k], emissiveIntensity: 0.4, envMapIntensity: 0.4
          });
          beltMaterials.push({ k: k, sign: sign, material: m, hue: new THREE.Color(PHASE_HEX[k]) });
        });
      }
      const beltMat = (k, sign) => beltMaterials.find((b) => b.k === k && b.sign === sign).material;
      const slotInfo = [];
      for (let i = 0; i < 24; i += 1) {
        const a = (i + 0.5) / 24 * TAU;
        const belt = beltOf(a);
        slotInfo.push({ a: a, k: belt.k, sign: belt.sign });
        if (!keptAngle(a)) continue;
        radialBar(statorWinding, 0.965, a, 0.17, 0.11, 2.55, 0, beltMat(belt.k, belt.sign));
      }
      /* end connections: front arc joins ⊙ belt → ⊗ belt through the phase axis, back arc closes the loop */
      const endMaterials = [];
      for (let k = 0; k < 3; k += 1) {
        const m = ML.makeStandard(new THREE.Color(PHASE_HEX[k]).multiplyScalar(0.5).getHex(), 0.55, 0.25, {
          emissive: PHASE_HEX[k], emissiveIntensity: 0.4, envMapIntensity: 0.4
        });
        endMaterials.push(m);
        [[1.3 + k * 0.07, AXES[k] - Math.PI / 2], [-1.3 - k * 0.07, AXES[k] + Math.PI / 2]].forEach((spec) => {
          const geo = new THREE.TorusGeometry(0.965, 0.045, 6, 40, Math.PI);
          const mesh = new THREE.Mesh(geo, m);
          mesh.rotation.z = spec[1];
          mesh.position.z = spec[0];
          mesh.castShadow = true;
          statorWinding.add(mesh);
        });
      }
      // coil cross-section exposed on both cut faces
      [85, 335].forEach((deg) => {
        const a = deg * DEG;
        ML.addBox(statorWinding, 0.17, 0.035, 2.55, copperHi, Math.cos(a) * 0.965, Math.sin(a) * 0.965, 0, {
          rotation: [0, 0, a],
          castShadow: false
        });
      });

      /* ---- 04 squirrel-cage rotor ---- */
      const rotor = new THREE.Group();
      groups.rotorCage = rotor;
      root.add(rotor);
      axialCylinderFull(rotor, 0.85, 2.4, iron, 0, 44);
      for (let i = -3; i <= 3; i += 1) {
        const geo = new THREE.TorusGeometry(0.852, 0.006, 4, 36);
        const ring = new THREE.Mesh(geo, ironDark);
        ring.position.z = i * 0.15;
        ring.castShadow = false;
        rotor.add(ring);
      }
      for (let i = 0; i < 20; i += 1) {
        const a = i / 20 * TAU;
        radialBar(rotor, 0.815, a, 0.075, 0.06, 2.42, 0, copperHi);
      }
      [1.24, -1.24].forEach((z) => {
        const geo = new THREE.TorusGeometry(0.815, 0.062, 8, 40);
        const ring = new THREE.Mesh(geo, copperHi);
        ring.position.z = z;
        ring.castShadow = true;
        ring.receiveShadow = true;
        rotor.add(ring);
      });

      /* ---- 05 shaft ---- */
      const shaft = new THREE.Group();
      groups.shaft = shaft;
      root.add(shaft);
      axialCylinderFull(shaft, 0.15, 4.5, steel, 0.25, 24);
      axialCylinderFull(shaft, 0.19, 0.22, darkSteel, -0.42, 20);
      ML.addBox(shaft, 0.06, 0.06, 0.5, darkSteel, 0, 0.16, 2.28);

      /* ---- 06 cooling fan + cowl ---- */
      const fan = new THREE.Group();
      groups.fan = fan;
      root.add(fan);
      axialCylinder(fan, 0.8, 0.5, paintLight2, 2.0, 48, true);
      faceRing(fan, 0.72, 0.8, 2.25, paintLight2, 48);
      faceRing(fan, 0.72, 0.8, 1.75, paintLight2, 48);
      const fanSpin = new THREE.Group();
      fanSpin.position.z = 2.0;
      fan.add(fanSpin);
      axialCylinderFull(fanSpin, 0.2, 0.28, darkSteel, 0, 20);
      for (let i = 0; i < 7; i += 1) {
        const a = i / 7 * TAU;
        const blade = ML.addBox(fanSpin, 0.52, 0.035, 0.14, polymer, Math.cos(a) * 0.44, Math.sin(a) * 0.44, 0, {
          rotation: [0, 0.42, a],
          castShadow: true
        });
        blade.receiveShadow = true;
      }

      /* ---- 07 front end cap ---- */
      const frontEndCap = new THREE.Group();
      groups.frontEndCap = frontEndCap;
      root.add(frontEndCap);
      axialCylinder(frontEndCap, 1.4, 0.3, paintLight2, 1.45, 48, true);
      faceRing(frontEndCap, 0.22, 1.34, 1.56, paintLight2, 48);
      axialCylinderFull(frontEndCap, 0.32, 0.3, paintLight, 1.66, 24);
      axialCylinderFull(frontEndCap, 0.23, 0.08, brass, 1.82, 20);
      for (let i = 0; i < 8; i += 1) {
        const a = i / 8 * TAU;
        if (!keptAngle(a)) continue;
        ML.addBolt(frontEndCap, Math.cos(a) * 1.16, Math.sin(a) * 1.16, 1.62, 'z', brass, 0.045, 0.05);
      }

      /* ---- 08 rear end cap ---- */
      const rearEndCap = new THREE.Group();
      groups.rearEndCap = rearEndCap;
      root.add(rearEndCap);
      axialCylinder(rearEndCap, 1.4, 0.3, paintLight2, -1.45, 48, true);
      faceRing(rearEndCap, 0.22, 1.34, -1.56, paintLight2, 48);
      axialCylinderFull(rearEndCap, 0.32, 0.3, paintLight, -1.66, 24);
      axialCylinderFull(rearEndCap, 0.23, 0.08, brass, -1.82, 20);
      for (let i = 0; i < 8; i += 1) {
        const a = i / 8 * TAU;
        if (!keptAngle(a)) continue;
        ML.addBolt(rearEndCap, Math.cos(a) * 1.16, Math.sin(a) * 1.16, -1.62, 'z', brass, 0.045, 0.05);
      }

      /* ---- 09 terminal box：敞开式国标六端子接线板 + 可动 Y/Δ 连接片 ---- */
      const terminalBox = new THREE.Group();
      groups.terminalBox = terminalBox;
      root.add(terminalBox);

      const EDGE_TB = { edges: true, edgeColor: 0x86a6b4, edgeOpacity: 0.16 };
      const bakelite = ML.makeStandard(0x2b211a, 0.18, 0.7, { emissive: 0x090604, emissiveIntensity: 0.25, envMapIntensity: 0.28 });
      const redIns = ML.makeStandard(0xb64132, 0.3, 0.5, { emissive: 0x2c0704, emissiveIntensity: 0.35 });
      const blueIns = ML.makeStandard(0x2f6d8a, 0.3, 0.5, { emissive: 0x031720, emissiveIntensity: 0.3 });

      /* 安装座、底板与三面围板：顶部敞开，前面只留低挡边，端子板一览无余。 */
      ML.addBox(terminalBox, 0.56, 0.14, 0.44, paint, 0, 1.67, 0.35, EDGE_TB);
      ML.addBox(terminalBox, 0.9, 0.05, 0.62, paint, 0, 1.64, 0.35, EDGE_TB);
      [-0.44, 0.44].forEach((x) => {
        ML.addBox(terminalBox, 0.04, 0.54, 0.62, paintLight, x, 1.93, 0.35, EDGE_TB);
      });
      ML.addBox(terminalBox, 0.84, 0.54, 0.04, paint, 0, 1.93, 0.06, EDGE_TB);
      ML.addBox(terminalBox, 0.84, 0.13, 0.04, paintLight, 0, 1.705, 0.65, EDGE_TB);
      /* 深色电木绝缘端子板，竖直朝前，上下两排各三个端子。 */
      ML.addBox(terminalBox, 0.78, 0.46, 0.035, bakelite, 0, 1.95, 0.54, {
        edges: true, edgeColor: 0x6f5b45, edgeOpacity: 0.24
      });
      /* 盒盖平整闭合在接线盒顶部（前端 6 端子与 Y/Δ 连接片仍保持完整外露可见）。 */
      const lid = new THREE.Group();
      lid.position.set(0.46, 2.218, 0.35);
      lid.rotation.z = 0;
      terminalBox.add(lid);
      ML.addBox(lid, 0.92, 0.036, 0.62, paintLight, -0.46, 0, 0, EDGE_TB);
      ML.addBox(lid, 0.80, 0.012, 0.50, paint, -0.46, 0.024, 0, { castShadow: false });
      [-0.2, 0.2].forEach((dz) => {
        ML.addCylinder(terminalBox, 0.024, 0.024, 0.09, 10, darkSteel, 0.46, 2.20, 0.35 + dz, 'z');
      });

      /* 六个黄铜接线柱：上排 W2/U2/V2（靠后），下排 U1/V1/W1（靠前）。 */
      const postX = [-0.24, 0, 0.24];
      const upperY = 2.04;
      const lowerY = 1.82;
      postX.forEach((x) => {
        [upperY, lowerY].forEach((y) => {
          ML.addCylinder(terminalBox, 0.034, 0.034, 0.15, 12, brass, x, y, 0.63, 'z');
          ML.addTorus(terminalBox, 0.045, 0.011, brass, x, y, 0.697, null, 5, 16);
          ML.addCylinder(terminalBox, 0.047, 0.047, 0.026, 6, darkSteel, x, y, 0.712, 'z');
        });
      });

      /* 3 片可动黄铜连接片：Δ 接为竖直跨接每列的 (U1-W2)/(V1-U2)/(W1-V2)；
         Y 接时旋转为水平并向上排收拢，短接成 W2-U2-V2 星点。 */
      const ydLinks = [];
      postX.forEach((x) => {
        const link = new THREE.Group();
        link.position.set(x, 1.93, 0.748);
        link.rotation.z = Math.PI / 2;
        terminalBox.add(link);
        ML.addBox(link, 0.28, 0.018, 0.05, brass, 0, 0, 0, { castShadow: true });
        [-0.1, 0.1].forEach((off) => {
          ML.addCylinder(link, 0.027, 0.027, 0.016, 10, darkSteel, off, 0.012, 0, 'y');
        });
        ydLinks.push({
          group: link,
          deltaX: x,
          starX: x === 0 ? 0 : x * 0.46,
          deltaY: 1.93,
          starY: upperY
        });
      });

      /* 端子板两侧的相色绝缘套环（便于区分上下排） */
      [-0.24, 0.24].forEach((x) => {
        ML.addCylinder(terminalBox, 0.043, 0.043, 0.02, 10, blueIns, x, lowerY, 0.575, 'z');
      });
      ML.addCylinder(terminalBox, 0.043, 0.043, 0.02, 10, redIns, 0, upperY, 0.575, 'z');

      /* 清晰的行标签：上排在上方，下排在下挡边上方。 */
      ML.addTextPlane(terminalBox, 'W2    U2    V2', [0, 2.125, 0.565], 0.62, 0.062, {
        color: 'rgba(232,247,242,0.95)', fontPx: 54
      });
      ML.addTextPlane(terminalBox, 'U1    V1    W1', [0, 1.765, 0.565], 0.62, 0.056, {
        color: 'rgba(232,247,242,0.95)', fontPx: 52
      });

      /* 前挡边上的 3 个外接电缆格兰头 L1/L2/L3。 */
      [-0.2, 0, 0.2].forEach((x) => {
        ML.addCylinder(terminalBox, 0.038, 0.038, 0.1, 12, polymer, x, 1.675, 0.7, 'z');
        ML.addTorus(terminalBox, 0.047, 0.01, brass, x, 1.675, 0.665, null, 5, 16);
        ML.addCylinder(terminalBox, 0.05, 0.05, 0.025, 12, darkSteel, x, 1.675, 0.755, 'z');
      });
      ML.addTextPlane(terminalBox, 'L1   L2   L3', [0, 1.728, 0.676], 0.3, 0.04, {
        color: 'rgba(188,214,224,0.92)', fontPx: 44
      });

      /* ---- 10 feet + base + nameplate ---- */
      const base = new THREE.Group();
      groups.base = base;
      root.add(base);
      [0.9, -0.9].forEach((z) => {
        ML.addBox(base, 2.0, 0.2, 0.55, paintLight, 0, -1.72, z, { edges: true, edgeColor: 0x7e9ca8, edgeOpacity: 0.14 });
      });
      ML.addBox(base, 2.4, 0.1, 2.1, paint, 0, -1.86, 0.1, { edges: true, edgeColor: 0x7e9ca8, edgeOpacity: 0.12 });
      ML.addTextPlane(base, '4 kW · 380 V · 50 Hz · 1440 r/min', [0, -1.87, 1.16], 1.7, 0.13, {
        color: 'rgba(203,224,230,0.86)', fontPx: 54
      });
      ML.addBox(base, 0.16, 0.02, 0.16, brass, 0.9, -1.8, 0.55, { castShadow: false });

      /* ---- field overlay: three-phase MMF + optional legacy halo ---- */
      const fieldGroup = new THREE.Group();
      root.add(fieldGroup);
      const fieldRotator = new THREE.Group();
      const cageRotator = new THREE.Group();
      fieldGroup.add(fieldRotator);
      fieldGroup.add(cageRotator);
      const fieldMaterials = [];
      const mintField = fieldMaterial(0x66e6c2, 0.22);
      const cyanField = fieldMaterial(0x57dcff, 0.18);
      fieldMaterials.push(mintField, cyanField);
      for (let i = 0; i < 4; i += 1) {
        const material = i % 2 === 0 ? mintField : cyanField;
        const geo = new THREE.TorusGeometry(0.93, 0.016, 5, 20, 42 * DEG);
        const arc = new THREE.Mesh(geo, material);
        arc.rotation.z = i * Math.PI / 2 + 8 * DEG;
        arc.renderOrder = 8;
        fieldRotator.add(arc);
        /* Legacy halo stays headless: the central three A/B/C arrows are the
         * only arrow set in the field view, even when 旧光环 is toggled. */
      }
      fieldRotator.visible = false;
      const cageGlowMaterial = fieldMaterial(0x66e6c2, 0.2);
      const cageGlowMaterials = [cageGlowMaterial];
      for (let i = 0; i < 8; i += 1) {
        const a = i / 8 * TAU;
        const geo = new THREE.CylinderGeometry(0.015, 0.015, 2.3, 5);
        geo.rotateX(Math.PI / 2);
        const glow = new THREE.Mesh(geo, cageGlowMaterial);
        glow.position.set(Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0);
        glow.renderOrder = 7;
        cageRotator.add(glow);
      }

      let mmfViz = null;
      if (ML.FieldMmfViz) {
        mmfViz = ML.FieldMmfViz.createAirGapMmf({ radius: 0.93, count: 144, maxLen: 0.4, z: 1.34, polePairs: 1, shaftR: 0.20, rPeak: 0.90, yokeInner: 1.02, yokeOuter: 1.28, cutKeepStart: 89 * DEG, cutKeepEnd: 331 * DEG });
        fieldGroup.add(mmfViz.group);
      }
      /* ⊙ / ⊗ current markers on every slot conductor of the front face (always on top) */
      function markerTexture(kind) {
        const c = document.createElement('canvas');
        c.width = 64; c.height = 64;
        const g = c.getContext('2d');
        g.lineWidth = 7;
        g.strokeStyle = '#ffffff';
        g.fillStyle = 'rgba(0,0,0,0.55)';
        g.beginPath(); g.arc(32, 32, 26, 0, TAU); g.fill(); g.stroke();
        if (kind === 'dot') {
          g.fillStyle = '#ffffff';
          g.beginPath(); g.arc(32, 32, 8, 0, TAU); g.fill();
        } else {
          g.beginPath(); g.moveTo(16, 16); g.lineTo(48, 48); g.moveTo(48, 16); g.lineTo(16, 48); g.stroke();
        }
        return new THREE.CanvasTexture(c);
      }
      const dotTex = markerTexture('dot');
      const crossTex = markerTexture('cross');
      const slotMarkers = slotInfo.map((info) => {
        const sm = new THREE.SpriteMaterial({ map: dotTex, color: PHASE_HEX[info.k], depthTest: false, depthWrite: false, transparent: true });
        const sprite = new THREE.Sprite(sm);
        sprite.position.set(Math.cos(info.a) * 1.0, Math.sin(info.a) * 1.0, 1.32);
        sprite.scale.set(0.17, 0.17, 1);
        sprite.renderOrder = 75;
        fieldGroup.add(sprite);
        return { sprite: sprite, k: info.k, sign: info.sign };
      });

      return {
        root: root,
        groups: groups,
        extras: {
          fieldGroup: fieldGroup,
          fieldRotator: fieldRotator,
          cageRotator: cageRotator,
          fieldMaterials: fieldMaterials,
          cageGlowMaterials: cageGlowMaterials,
          mmfViz: mmfViz,
          beltMaterials: beltMaterials,
          endMaterials: endMaterials,
          slotMarkers: slotMarkers,
          markerTex: { dot: dotTex, cross: crossTex },
          rotorGroup: rotor,
          fanSpin: fanSpin,
          ydLinks: ydLinks
        }
      };
    },
    knowledge: [
      {
        id: 'rotating', kicker: '01 / ROTATING FIELD', title: '旋转磁场',
        lead: '三相定子绕组在空间上互差 120° 电角度，通入互差 120° 的三相交流电流后，合成磁动势不再脉动，而是一个幅值恒定、匀速旋转的磁场。',
        html: `
          <div class="topic-section"><h4>三相合成磁动势</h4><p>每相绕组产生的脉振磁动势可以分解为两个反向旋转的磁场，三相的分解结果中反向分量互相抵消、正向分量叠加，于是气隙中只剩下一个旋转磁场。它切割转子导条，是异步电机能量转换的源头。</p></div>
          <div class="formula-grid">
            <div class="formula-card"><span>SYNCHRONOUS SPEED</span><strong>n<em>s</em> = 60 f / p</strong></div>
            <div class="formula-card"><span>THIS MACHINE</span><strong>n<em>s</em> = 60 × 50 / 2 = 1500 rpm</strong></div>
            <div class="formula-card"><span>POLES</span><strong>2p = 4 · p = 2</strong></div>
            <div class="formula-card"><span>FIELD SPEED</span><strong>磁场转速只由 f 和 p 决定</strong></div>
          </div>
          <div class="topic-section"><h4>四极磁场</h4><p>本样机为 4 极（p = 2 对极），气隙圆周上交替出现 N、S、N、S 四个磁极，极距为 90° 机械角。磁场每转过 360° 机械角，电流变化 2 个电周期，因此机械转速只有同步电角速度的 1/2。3D 磁场按两极等效（电角度）展开，便于观察一相沿单一轴线脉振；结构树与公式仍按四极。</p></div>
          <div class="callout"><b>观察</b><p>按 F 显示三相脉振磁动势（A 红 / B 黄 / C 蓝）及其合成旋转波与空间矢量；可用底部「磁场」条切换分相/合成/正反转、缺相与反相序，并按 +30° 电角度步进。</p></div>
          <div class="knowledge-actions"><button type="button" data-knowledge-action="field">显示旋转磁场</button><button type="button" data-knowledge-action="run">运行仿真</button></div>
        `
      },
      {
        id: 'slip', kicker: '02 / SLIP & ROTOR FREQUENCY', title: '转差与转子频率',
        lead: '转子转速必须略低于同步转速，转子导条与旋转磁场之间才有相对运动，才能感应出电流并产生转矩。转差率 s 衡量这种相对运动的大小。',
        html: `
          <div class="topic-section"><h4>转差率定义</h4><p>同步转速与转子转速之差对同步转速的比值称为转差率。空载时 s 只有千分之几；额定负载时通常为 2%–5%；堵转（n = 0）时 s = 1。</p></div>
          <div class="formula-grid">
            <div class="formula-card"><span>SLIP</span><strong>s = (n<em>s</em> − n) / n<em>s</em></strong></div>
            <div class="formula-card"><span>ROTOR FREQUENCY</span><strong>f<em>2</em> = s · f</strong></div>
            <div class="formula-card"><span>ROTOR EMF</span><strong>E<em>2s</em> = s · E<em>20</em></strong></div>
            <div class="formula-card"><span>SPEED</span><strong>n = (1 − s) · n<em>s</em></strong></div>
          </div>
          <div class="topic-section"><h4>转子频率很低</h4><p>额定运行时转子频率只有 1–3 Hz，转子铁心的铁耗和漏抗都很小；启动瞬间转子频率等于电源频率（50 Hz），转子回路接近短路，因此启动电流很大、功率因数很低。</p></div>
          <div class="callout"><b>观察</b><p>把负载转矩调大，转速下降、转差率上升，数据栏中的 f₂ 随之增大；负载超过最大转矩时会堵转，转速跌到 0、s = 100%。</p></div>
          <div class="knowledge-actions"><button type="button" data-knowledge-action="run">运行并加载</button><button type="button" data-knowledge-action="field">显示磁场</button></div>
        `
      },
      {
        id: 'kloss', kicker: '03 / KLOSS & EQUIVALENT CIRCUIT', title: 'Kloss 公式与等效电路',
        lead: '把转子折算到定子侧后，异步电机可以看成一台带励磁支路的变压器。电磁转矩用 Kloss 公式描述，呈 S 形曲线。',
        html: `
          <div class="topic-section"><h4>简化等效电路</h4><p>定子电阻 R₁、定子漏抗 X₁，励磁支路 R<em>m</em> 与 X<em>m</em>，以及折算后的转子电阻 R₂′/s 与漏抗 X₂′。转子电阻随转差变化，是异步电机区别于变压器的地方。</p></div>
          <div class="formula-grid">
            <div class="formula-card"><span>KLOSS</span><strong>T<em>e</em> = 2T<em>max</em> / (s/s<em>m</em> + s<em>m</em>/s)</strong></div>
            <div class="formula-card"><span>PEAK TORQUE</span><strong>T<em>max</em> ∝ (U / f)²</strong></div>
            <div class="formula-card"><span>CRITICAL SLIP</span><strong>s<em>m</em> = R₂′ / X₂′</strong></div>
            <div class="formula-card"><span>STABLE BRANCH</span><strong>0 &lt; s &lt; s<em>m</em> 时稳定运行</strong></div>
          </div>
          <div class="topic-section"><h4>稳定运行区</h4><p>T-s 曲线在 s = s<em>m</em> 处达到最大转矩。负载增大时工作点沿曲线右移，只有 s &lt; s<em>m</em> 的一侧是稳定的；超过最大转矩后转矩反而减小，电机进入堵转。</p></div>
          <div class="callout"><b>观察</b><p>在右侧切换到 T-s / T-n 曲线，青色点就是当前工作点，琥珀虚线为负载转矩。剖解模式下可以看到定子槽、鼠笼导条与端环的相对位置。</p></div>
          <div class="knowledge-actions"><button type="button" data-knowledge-action="explode">剖解结构</button><button type="button" data-knowledge-action="run">运行仿真</button></div>
        `
      },
      {
        id: 'vf', kicker: '04 / V-F OPERATION', title: 'V/f 变频运行',
        lead: '变频调速的关键是保持磁通近似恒定：电压与频率按同一比例变化，磁通就不会随频率改变。低频时还要额外提升电压，补偿定子电阻压降。',
        html: `
          <div class="topic-section"><h4>恒磁通条件</h4><p>由 U ≈ 4.44 f N Φ 可知，若 U/f 恒定，主磁通 Φ 基本不变，最大转矩也基本不变，这就是恒转矩调速区。频率超过额定值后电压无法继续升高，只能弱磁运行，转矩随 f 增大而下降。</p></div>
          <div class="formula-grid">
            <div class="formula-card"><span>CONSTANT FLUX</span><strong>U / f ≈ 常数</strong></div>
            <div class="formula-card"><span>LOW-FREQUENCY BOOST</span><strong>U = k f + ΔU</strong></div>
            <div class="formula-card"><span>TORQUE CAPABILITY</span><strong>T<em>max</em> ∝ (U/f)²</strong></div>
            <div class="formula-card"><span>THIS DRIVE</span><strong>10–60 Hz · 380 V / 50 Hz</strong></div>
          </div>
          <div class="topic-section"><h4>低频补偿</h4><p>频率很低时，定子电阻上的压降在电压中占比变大，实际磁通会减弱、最大转矩下降。变频器通常在低频段把电压抬高一些，本样机按 U = 380·f/50 + 22·(1 − f/50) 补偿，可用第二个滑块微调。</p></div>
          <div class="topic-section"><h4>Y-Δ 起动</h4><p>定子绕组额定按 Δ 接、承受线电压。改接为 Y 时，相电压降为原来的 1/√3；相电流按同样比例下降，而线电流再差一个 √3，因此起动线电流和起动转矩都等于直接起动（Δ 接）的 1/3。本实验在堵转条件下用 0.577 倍电压得到正确的相电压和转矩，线电流再按 Y 接关系折算。</p></div>
          <div class="formula-grid">
            <div class="formula-card"><span>Y-Δ CURRENT</span><strong>I<sub>st,Y</sub> / I<sub>st,Δ</sub> = 1/3</strong></div>
            <div class="formula-card"><span>Y-Δ TORQUE</span><strong>T<sub>st,Y</sub> / T<sub>st,Δ</sub> = 1/3</strong></div>
          </div>
          <div class="callout"><b>观察</b><p>把频率降到 10 Hz，可以看到转速约 300 rpm 以下、转差率明显变大；把 V/f 电压调到 0.7 p.u.，磁通减弱、最大转矩与效率都会下降。</p></div>
          <div class="knowledge-actions"><button type="button" data-knowledge-action="field">显示旋转磁场</button><button type="button" data-knowledge-action="reset">复位视角</button></div>
        `
      }
    ]
  });

  /* ---------------- chart implementations ---------------- */

  function drawTorqueSlip(ctx, w, h, state, inputs) {
    const C = ML.Charts;
    C.clear(ctx, w, h);
    const p = paramsOf(state);
    const f = inputs.frequency;
    const v = statorVoltage(f, inputs.voltage, p);
    const tmax = maxTorque(f, v, p);
    const sm = slipForFrequency(f, p);
    const yMax = Math.max(50, tmax * 1.12);
    const box = C.frame(w, h, { left: 42, right: 18, top: 16, bottom: 26 });
    C.grid(ctx, box, 5, 4);
    C.border(ctx, box);
    const frame = C.frameFor(box, 0, 100, 0, yMax);
    C.axisTicks(ctx, frame, { xTicks: 5, yTicks: 4, yDigits: 0, xUnit: 's %', yUnit: 'T N·m' });
    const points = [];
    for (let i = 0; i <= 100; i += 1) {
      const s = i / 100;
      const torque = 2 * tmax * s * sm / (s * s + sm * sm);
      points.push([frame.x(i), frame.y(torque)]);
    }
    C.line(ctx, points, C.colors.mint, 1.8, { glow: 6 });
    const load = Math.max(0, inputs.load);
    C.line(ctx, [[frame.x(0), frame.y(load)], [frame.x(100), frame.y(load)]], 'rgba(255,198,107,0.9)', 1.1, { dash: [4, 4], glow: 2 });
    ctx.save();
    ctx.setLineDash([2, 4]);
    ctx.strokeStyle = 'rgba(102,230,194,0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(frame.x(sm * 100), box.bottom);
    ctx.lineTo(frame.x(sm * 100), frame.y(tmax));
    ctx.stroke();
    ctx.restore();
    C.label(ctx, 's_m ' + (sm * 100).toFixed(0) + '%', frame.x(sm * 100) + 4, box.top + 10, { color: 'rgba(102,230,194,0.72)', size: 7.5 });
    const ns = synchronousSpeed(f, p);
    const sNow = ns > 0 ? ML.clamp((ns - state.n) / ns, 0, 1) : 1;
    const tNow = torqueForSlip(sNow, f, v, p);
    const px = frame.x(sNow * 100);
    const py = frame.y(tNow);
    C.dot(ctx, px, py, C.colors.cyan, 3.6);
    C.label(ctx, 's ' + (sNow * 100).toFixed(1) + '%', ML.clamp(px + 8, box.left + 4, box.right - 52), ML.clamp(py - 8, box.top + 10, box.bottom - 4), { color: C.colors.cyan, size: 8 });
    C.legendDot(ctx, box.right - 94, box.top + 9, '#66e6c2', 'Te(s)');
    C.legendDot(ctx, box.right - 94, box.top + 20, '#ffc66b', 'T_L');
  }

  function drawTorqueSpeed(ctx, w, h, state, inputs) {
    const C = ML.Charts;
    C.clear(ctx, w, h);
    const p = paramsOf(state);
    const f = inputs.frequency;
    const v = statorVoltage(f, inputs.voltage, p);
    const tmax = maxTorque(f, v, p);
    const sm = slipForFrequency(f, p);
    const ns = synchronousSpeed(f, p);
    const yMax = Math.max(50, tmax * 1.12);
    const box = C.frame(w, h, { left: 42, right: 18, top: 16, bottom: 26 });
    C.grid(ctx, box, 5, 4);
    C.border(ctx, box);
    const frame = C.frameFor(box, 0, ns, 0, yMax);
    C.axisTicks(ctx, frame, { xTicks: 5, yTicks: 4, yDigits: 0, xUnit: 'n r/min', yUnit: 'T N·m' });
    const points = [];
    for (let i = 0; i <= 120; i += 1) {
      const n = ns * i / 120;
      const s = (ns - n) / ns;
      const torque = 2 * tmax * s * sm / (s * s + sm * sm);
      points.push([frame.x(n), frame.y(torque)]);
    }
    C.line(ctx, points, C.colors.mint, 1.8, { glow: 6 });
    const load = Math.max(0, inputs.load);
    C.line(ctx, [[frame.x(0), frame.y(load)], [frame.x(ns), frame.y(load)]], 'rgba(255,198,107,0.9)', 1.1, { dash: [4, 4], glow: 2 });
    ctx.save();
    ctx.setLineDash([2, 4]);
    ctx.strokeStyle = 'rgba(87,220,255,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(box.right, box.bottom);
    ctx.lineTo(box.right, box.top);
    ctx.stroke();
    ctx.restore();
    C.label(ctx, 'n_s ' + ns.toFixed(0), box.right - 2, box.top + 10, { color: 'rgba(87,220,255,0.62)', size: 7.5, align: 'right' });
    const op = operatingPoint(state.n, f, v, p);
    const nx = ML.clamp(state.n, 0, ns);
    const px = frame.x(nx);
    const py = frame.y(op.te);
    C.dot(ctx, px, py, C.colors.cyan, 3.6);
    C.label(ctx, 'n ' + state.n.toFixed(0) + ' rpm', ML.clamp(px + 8, box.left + 4, box.right - 74), ML.clamp(py - 8, box.top + 10, box.bottom - 4), { color: C.colors.cyan, size: 8 });
    C.legendDot(ctx, box.right - 94, box.top + 9, '#66e6c2', 'Te(n)');
    C.legendDot(ctx, box.right - 94, box.top + 20, '#ffc66b', 'T_L');
  }

  function drawLoadCurves(ctx, w, h, state, inputs) {
    const C = ML.Charts;
    C.clear(ctx, w, h);
    const p = paramsOf(state);
    const f = inputs.frequency;
    const v = statorVoltage(f, inputs.voltage, p);
    const ns = synchronousSpeed(f, p);
    const curve = [];
    let maxI = 4;
    for (let tl = 0; tl <= 45.001; tl += 0.5) {
      const s = steadySlip(tl, f, v, p);
      const op = operatingPoint(ns * (1 - s), f, v, p);
      if (op.i1 > maxI) maxI = op.i1;
      curve.push({ tl: tl, i1: op.i1, eff: op.eff });
    }
    const box = C.frame(w, h, { left: 40, right: 26, top: 16, bottom: 26 });
    C.grid(ctx, box, 5, 4);
    C.border(ctx, box);
    const left = C.frameFor(box, 0, 45, 0, maxI * 1.12);
    const right = C.frameFor(box, 0, 45, 0, 100);
    C.axisTicks(ctx, left, { xTicks: 5, yTicks: 4, yDigits: 0, xUnit: 'T_L N·m', yUnit: 'I₁ A' });
    for (let k = 0; k <= 4; k += 1) {
      const value = k * 25;
      C.label(ctx, value.toFixed(0), box.right + 5, right.y(value) + 3, { size: 7, color: 'rgba(102,230,194,0.75)' });
    }
    C.line(ctx, curve.map((p) => [left.x(p.tl), left.y(p.i1)]), C.colors.cyan, 1.7, { glow: 5 });
    C.line(ctx, curve.map((p) => [right.x(p.tl), right.y(p.eff)]), C.colors.mint, 1.7, { glow: 5 });
    const op = operatingPoint(state.n, f, v, p);
    const lx = left.x(ML.clamp(inputs.load, 0, 45));
    C.dot(ctx, lx, left.y(op.i1), C.colors.cyan, 3.4);
    C.dot(ctx, lx, right.y(op.eff), C.colors.mint, 3.4);
    C.label(ctx, 'η %', box.right + 5, box.top + 44, { size: 7, color: 'rgba(102,230,194,0.75)' });
    C.legendDot(ctx, box.left + 4, box.top + 9, '#57dcff', 'I₁');
    C.legendDot(ctx, box.left + 44, box.top + 9, '#66e6c2', 'η');
  }
})(window);
