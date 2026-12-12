/* 三相同步电机 — 凸极转子 / 励磁绕组 / 滑环与电刷的剖切教学模型。 */
(function (global) {
  const ML = global.MotorLab;
  const THREE = global.THREE;

  const ACCENT = '#b49bff';
  const CYAN = '#57dcff';
  const AMBER = '#ffc66b';
  const MINT = '#66e6c2';
  const ROSE = '#ff7e9b';

  /* 教学样机默认值：4 kW 级、400 V、50 Hz、两极（p=1）。
     运行时使用 state.params 中的可编辑副本。 */
  const P = {
    sKva: 5,            // kVA（视在功率基准）
    vRated: 400,        // V（线电压）
    f: 50,              // Hz
    polePairs: 1,
    xs: 0.9,            // 同步电抗（标幺）
    rs: 0.05,           // 定子电阻（标幺）
    ifRated: 1.2,       // A（对应 E₀=1.0 p.u.）
    pFePct: 0.02,       // 铁耗（标幺）
    pMechPct: 0.02      // 机械损耗（标幺）
  };
  const TWO_PI = Math.PI * 2;
  const CUT_START_DEG = 78;                   // 剖切窗口：+X 方向开口 156°
  const CUT_END_DEG = 282;

  /* ---------------- 几何辅助 ---------------- */

  function addSector(parent, inner, outer, startDeg, endDeg, depth, material, opts) {
    const o = opts || {};
    const geo = ML.createSectorGeometry(
      inner, outer,
      ML.degToRad(startDeg), ML.degToRad(endDeg),
      depth,
      {
        bevelSize: o.bevel === undefined ? 0.004 : o.bevel,
        bevelThickness: 0.004,
        curveSegments: o.curveSegments || 26
      }
    );
    return ML.addMesh(parent, geo, material, [o.x || 0, o.y || 0, o.z || 0], {
      edges: !!o.edges,
      edgeColor: o.edgeColor === undefined ? 0x8d7fbc : o.edgeColor,
      edgeOpacity: o.edgeOpacity === undefined ? 0.14 : o.edgeOpacity,
      castShadow: o.castShadow !== false,
      receiveShadow: true
    });
  }

  /* Legacy halo rays are deliberately headless: the central three A/B/C arrows
   * are the only arrowheads in the field view, so toggling 旧光环 cannot add a
   * second arrow set on top of them. */
  function addFieldRay(parent, from, to, color, opacity) {
    const start = new THREE.Vector3(from[0], from[1], from[2]);
    const end = new THREE.Vector3(to[0], to[1], to[2]);
    const dir = end.clone().sub(start);
    const len = dir.length();
    if (len < 0.03) return null;
    const unit = dir.clone().normalize();
    const mat = ML.makeBasic(color, opacity === undefined ? 0.82 : opacity, {
      transparent: true, depthWrite: false, side: THREE.DoubleSide
    });
    const shaftLen = Math.max(0.02, len - 0.12);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, shaftLen, 6), mat);
    shaft.position.copy(start).addScaledVector(unit, shaftLen / 2 + 0.02);
    shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), unit);
    parent.add(shaft);
    return mat;
  }

  /* ---------------- 同步电机稳态模型 ---------------- */

  function paramsOf(source) {
    if (!source) return P;
    const params = source.params || source;
    const p = Object.assign({}, P, params);
    p.polePairs = Math.round(ML.clamp(Number(p.polePairs) || 1, 1, 2));
    return p;
  }

  function syncSpeed(p) {
    return 60 * p.f / Math.max(1, p.polePairs);
  }

  function omegaSync(p) {
    return syncSpeed(p) * Math.PI / 30;
  }

  function sBase(p) {
    return Math.max(100, p.sKva * 1000);
  }

  function vPhase(p) {
    return p.vRated / Math.sqrt(3);
  }

  function iBase(p) {
    return sBase(p) / (Math.sqrt(3) * Math.max(50, p.vRated));
  }

  function tBase(p) {
    return sBase(p) / Math.max(1, omegaSync(p));
  }

  function currentAt(V, E, delta, source) {
    const p = paramsOf(source);
    const xs = Math.max(0.1, p.xs);
    const ir = E * Math.sin(delta) / xs;
    const ii = -(V - E * Math.cos(delta)) / xs;
    return { ir: ir, ii: ii, iPu: Math.sqrt(ir * ir + ii * ii) };
  }

  function excitationPu(If, p) {
    return Math.max(0.012, If / Math.max(0.1, p.ifRated));
  }

  /* Open-circuit characteristic: linear below the knee, then saturates.
     Short-circuit and grid-connected models keep the unsaturated E₀. */
  function satOpenCircuitPu(eUnsat) {
    const knee = 0.85;
    if (eUnsat <= knee) return eUnsat;
    const excess = eUnsat - knee;
    return knee + excess / (1 + excess / 0.55);
  }

  function computeOperatingPoint(inputs, source, flags) {
    const p = paramsOf(source);
    const xs = Math.max(0.1, p.xs);
    const rs = Math.max(0.005, p.rs);
    const If = ML.clamp(Number(inputs.fieldCurrent) || 0, 0, 3);
    const E = excitationPu(If, p);
    const shortCircuit = !!(flags && flags.shortCircuit);
    const openCircuit = !!(flags && flags.generator) && !shortCircuit;
    if (openCircuit) {
      const u0pu = satOpenCircuitPu(E);
      return {
        V: u0pu, If: If, torque: 0, E: E,
        Ppu: 0, Pmax: Math.max(0.002, E / xs), synced: true,
        delta: 0, deltaDeg: 0,
        iPu: 0, iAmps: 0, pf: 1, leading: false,
        pShaft: 0, pCu: 0, pFe: Math.max(0, p.pFePct) * sBase(p),
        pMechLoss: Math.max(0, p.pMechPct) * sBase(p), eta: 0,
        qPu: 0, torqueMax: (E / xs) * tBase(p),
        EVolts: E * vPhase(p), u0Volts: u0pu * vPhase(p)
      };
    }
    if (shortCircuit) {
      const iPu = E / xs;
      const base = sBase(p);
      const pCu = iPu * iPu * rs * base;
      return {
        V: 0, If: If, torque: 0, E: E,
        Ppu: pCu / base, Pmax: Math.max(0.002, E / xs), synced: true,
        delta: Math.atan2(xs, rs), deltaDeg: ML.radToDeg(Math.atan2(xs, rs)),
        iPu: iPu, iAmps: iPu * iBase(p), pf: rs / Math.hypot(rs, xs), leading: false,
        pShaft: pCu, pCu: pCu, pFe: 0, pMechLoss: Math.max(0, p.pMechPct) * base, eta: 0,
        qPu: 0, torqueMax: (E / xs) * tBase(p),
        EVolts: E * vPhase(p), u0Volts: 0
      };
    }
    const V = ML.clamp(Number(inputs.gridVoltage) || 1, 0.5, 1.4);
    const torque = ML.clamp(Number(inputs.loadTorque) || 0, -60, 60);
    const base = sBase(p);
    const wSync = omegaSync(p);
    const Ppu = torque * wSync / base;
    const Pmax = Math.max(0.002, E * V / xs);
    const synced = Math.abs(Ppu) <= Pmax * 0.995;
    const delta = synced
      ? Math.asin(ML.clamp(Ppu * xs / (E * V), -0.9999, 0.9999))
      : (Ppu >= 0 ? Math.PI / 2 : -Math.PI / 2);
    const cur = currentAt(V, E, delta, p);
    const iPu = synced ? cur.iPu : ML.clamp(1.5 + 0.55 * Math.max(0, Math.abs(Ppu) - Pmax), 1.5, 2.45);
    const pf = synced ? (cur.iPu > 1e-6 ? Math.abs(cur.ir) / cur.iPu : 1) : 0.32;
    const pShaft = Ppu * base;
    const pCu = iPu * iPu * rs * base;
    const pFe = Math.max(0, p.pFePct) * base;
    const pMechLoss = Math.max(0, p.pMechPct) * base;
    let eta = 0;
    if (synced) {
      if (pShaft >= 0) {
        const pIn = pShaft + pMechLoss + pCu + pFe;
        eta = pIn > 1 ? ML.clamp(pShaft / pIn, 0, 1) : 0;
      } else {
        const pIn = -pShaft + pMechLoss;
        const pOutE = -pShaft - pCu - pFe;
        eta = pIn > 1 ? ML.clamp(Math.max(0, pOutE) / pIn, 0, 1) : 0;
      }
    }
    const qPu = V * (V - E * Math.cos(delta)) / xs;
    return {
      V: V, If: If, torque: torque, E: E,
      Ppu: Ppu, Pmax: Pmax, synced: synced,
      delta: delta, deltaDeg: ML.radToDeg(delta),
      iPu: iPu, iAmps: iPu * iBase(p),
      pf: pf, leading: cur.ii > 1e-6,
      pShaft: pShaft, pCu: pCu, pFe: pFe, pMechLoss: pMechLoss, eta: eta,
      qPu: qPu, torqueMax: Pmax * tBase(p),
      EVolts: E * vPhase(p), u0Volts: satOpenCircuitPu(E) * vPhase(p)
    };
  }

  function evaluate(state, inputs) {
    const p = paramsOf(state);
    const op = computeOperatingPoint(inputs, p, state);
    if (state && (state.shortCircuit || state.generator)) {
      return {
        op: op,
        V: op.V, If: op.If, torque: op.torque, E: op.E,
        Ppu: op.Ppu, Pmax: op.Pmax, torqueMax: op.torqueMax, EVolts: op.EVolts,
        u0Volts: op.u0Volts,
        synced: true, deltaDeg: op.deltaDeg,
        iPu: op.iPu, iAmps: op.iAmps, pf: op.pf, leading: op.leading,
        pShaft: op.pShaft, qPu: op.qPu, eta: op.eta,
        speed: syncSpeed(p), syncSpeed: syncSpeed(p)
      };
    }
    const synced = op.synced;
    let iPu = op.iPu;
    let pf = op.pf;
    let leading = op.leading;
    if (synced) {
      const cur = currentAt(op.V, op.E, ML.degToRad(state.deltaDeg), p);
      iPu = cur.iPu;
      pf = cur.iPu > 1e-6 ? Math.abs(cur.ir) / cur.iPu : 1;
      leading = cur.ii > 1e-6;
    }
    const deltaDeg = synced ? state.deltaDeg : (op.Ppu >= 0 ? 90 : -90);
    const base = sBase(p);
    const pCu = iPu * iPu * Math.max(0.005, p.rs) * base;
    const pFe = Math.max(0, p.pFePct) * base;
    const pMechLoss = Math.max(0, p.pMechPct) * base;
    let eta = 0;
    if (synced) {
      if (op.pShaft >= 0) {
        const pIn = op.pShaft + pMechLoss + pCu + pFe;
        eta = pIn > 1 ? ML.clamp(op.pShaft / pIn, 0, 1) : 0;
      } else {
        const pIn = -op.pShaft + pMechLoss;
        const pOutE = -op.pShaft - pCu - pFe;
        eta = pIn > 1 ? ML.clamp(Math.max(0, pOutE) / pIn, 0, 1) : 0;
      }
    }
    return {
      op: op,
      V: op.V, If: op.If, torque: op.torque, E: op.E,
      Ppu: op.Ppu, Pmax: op.Pmax, torqueMax: op.torqueMax, EVolts: op.EVolts,
      u0Volts: op.u0Volts,
      synced: synced, deltaDeg: deltaDeg,
      iPu: iPu, iAmps: iPu * iBase(p), pf: pf, leading: leading,
      pShaft: op.pShaft, qPu: op.qPu, eta: eta,
      speed: state.speed, syncSpeed: syncSpeed(p)
    };
  }

  function vCurvePoints(torque, V, source) {
    const p = paramsOf(source);
    const pts = [];
    const Ppu = torque * omegaSync(p) / sBase(p);
    for (let i = 0; i <= 60; i += 1) {
      const ifA = i * 0.05;
      const E = Math.max(0.012, ifA / Math.max(0.1, p.ifRated));
      const Pmax = E * V / Math.max(0.1, p.xs);
      if (Math.abs(Ppu) > Pmax * 0.995) continue;
      const delta = Math.asin(ML.clamp(Ppu * p.xs / (E * V), -0.9999, 0.9999));
      const cur = currentAt(V, E, delta, p);
      pts.push([ifA, cur.iPu * iBase(p)]);
    }
    return pts;
  }

  function applyVisual(state, visual) {
    if (!visual) return;
    const groups = visual.groups || {};
    const angle = state.rotorAngle;
    const rotating = ['rotor', 'fieldWinding', 'damperWinding', 'shaft'];
    for (let i = 0; i < rotating.length; i += 1) {
      const group = groups[rotating[i]];
      if (group) group.rotation.z = angle;
    }
    const extras = visual.extras || {};
    if (extras.setPolePairs) extras.setPolePairs(paramsOf(state).polePairs);
    if (extras.armatureField) {
      extras.armatureField.rotation.z = state.fieldAngle;
      extras.armatureField.visible = !!(state.fieldDemo && state.fieldDemo.showLegacyHalo);
    }
    if (extras.rotorField) {
      extras.rotorField.rotation.z = angle;
      extras.rotorField.visible = !!(state.fieldDemo && state.fieldDemo.showLegacyHalo);
    }
  }

  /* ---------------- 曲线绘制 ---------------- */

  function drawPowerAngle(ctx, w, h, state, inputs) {
    const C = ML.Charts;
    const p = paramsOf(state);
    const ev = evaluate(state, inputs);
    const box = C.frame(w, h, { left: 40, right: 12, top: 18, bottom: 26 });
    const amp = Math.max(6, Math.abs(ev.E * ev.V / Math.max(0.1, p.xs)) * sBase(p) / 1000 * 1.35);
    const frame = C.frameFor(box, -180, 180, -amp, amp);
    C.grid(ctx, box, 6, 4);
    C.border(ctx, box);
    C.axisTicks(ctx, frame, {
      xTicks: 6, yTicks: 4, yDigits: 0, size: 7.5,
      xFormat: function (v) { return v.toFixed(0) + '°'; },
      xUnit: '功角 δ', yUnit: 'P kW'
    });
    ctx.save();
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = 'rgba(255, 126, 155, 0.42)';
    ctx.lineWidth = 1;
    [-90, 90].forEach(function (d) {
      const x = frame.x(d);
      ctx.beginPath();
      ctx.moveTo(x, box.top);
      ctx.lineTo(x, box.bottom);
      ctx.stroke();
    });
    ctx.restore();
    const refPts = [];
    for (let d = -180; d <= 180; d += 3) {
      refPts.push([
        frame.x(d),
        frame.y(ML.clamp((1 * ev.V / Math.max(0.1, p.xs)) * Math.sin(ML.degToRad(d)) * sBase(p) / 1000, -amp * 1.45, amp * 1.45))
      ]);
    }
    C.line(ctx, refPts, 'rgba(137, 168, 196, 0.42)', 1.1, { dash: [3, 4], glow: 0 });
    const pts = [];
    for (let d = -180; d <= 180; d += 2) {
      pts.push([frame.x(d), frame.y((ev.E * ev.V / Math.max(0.1, p.xs)) * Math.sin(ML.degToRad(d)) * sBase(p) / 1000)]);
    }
    C.line(ctx, pts, C.colors.violet, 1.7, { glow: 6 });
    const pMaxKw = (ev.E * ev.V / Math.max(0.1, p.xs)) * sBase(p) / 1000;
    const pKw = ev.synced ? (ev.pShaft / 1000) : (ev.deltaDeg >= 0 ? pMaxKw : -pMaxKw);
    const px = frame.x(ML.clamp(ev.deltaDeg, -180, 180));
    const py = frame.y(ML.clamp(pKw, -amp * 0.96, amp * 0.96));
    ctx.save();
    ctx.setLineDash([2, 4]);
    ctx.strokeStyle = ev.synced ? 'rgba(180, 155, 255, 0.34)' : 'rgba(255, 126, 155, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, box.bottom);
    ctx.lineTo(px, py);
    ctx.lineTo(box.left, py);
    ctx.stroke();
    ctx.restore();
    C.dot(ctx, px, py, ev.synced ? C.colors.violet : C.colors.rose, 3.6);
    const lblText = ev.synced ? ((ev.deltaDeg >= 0 ? '+' : '') + ev.deltaDeg.toFixed(1) + '°') : '失步 ±90°';
    const lblRight = px > box.right - 56;
    C.label(ctx, lblText, lblRight ? px - 7 : px + 7, Math.max(box.top + 12, py - 8), {
      align: lblRight ? 'right' : 'left',
      color: ev.synced ? C.colors.violet : C.colors.rose,
      size: 8
    });
    C.label(ctx, 'Pmax ' + ev.torqueMax.toFixed(0) + ' N·m', box.right - 4, box.top + 10, { align: 'right', color: 'rgba(180, 155, 255, 0.75)', size: 7.5 });
    C.label(ctx, '电动区', frame.x(46), frame.y(amp * 0.72), { color: 'rgba(125, 166, 185, 0.7)', size: 7.5 });
    C.label(ctx, '发电区', frame.x(-46), frame.y(-amp * 0.72), { align: 'right', color: 'rgba(125, 166, 185, 0.7)', size: 7.5 });
  }

  function drawVCurve(ctx, w, h, state, inputs) {
    const C = ML.Charts;
    const p = paramsOf(state);
    const ev = evaluate(state, inputs);
    const box = C.frame(w, h, { left: 40, right: 12, top: 18, bottom: 26 });
    const frame = C.frameFor(box, 0, 3, 0, 16);
    C.grid(ctx, box, 6, 4);
    C.border(ctx, box);
    C.axisTicks(ctx, frame, { xTicks: 6, yTicks: 4, xDigits: 1, yDigits: 0, size: 7.5, xUnit: 'If A', yUnit: 'Ia A' });
    const loadList = [0, 4, 8, 12, 16];
    loadList.forEach(function (t, index) {
      const groupPts = vCurvePoints(t, ev.V, p);
      if (groupPts.length < 2) return;
      C.line(ctx, groupPts.map(function (p) {
        return [frame.x(p[0]), frame.y(ML.clamp(p[1], 0, 16))];
      }), 'rgba(124, 176, 214, ' + (0.2 + index * 0.08) + ')', 1.1, { glow: 0 });
    });
    const torque = ev.torque;
    const curvePts = vCurvePoints(torque, ev.V, p);
    const accent = torque < 0 ? C.colors.cyan : C.colors.violet;
    if (curvePts.length > 1) {
      C.line(ctx, curvePts.map(function (p) {
        return [frame.x(p[0]), frame.y(ML.clamp(p[1], 0, 16))];
      }), accent, 1.8, { glow: 6 });
    }
    const px = frame.x(ev.If);
    const py = frame.y(ML.clamp(ev.iAmps, 0, 16));
    ctx.save();
    ctx.setLineDash([2, 4]);
    ctx.strokeStyle = 'rgba(180, 155, 255, 0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, box.bottom);
    ctx.lineTo(px, py);
    ctx.lineTo(box.left, py);
    ctx.stroke();
    ctx.restore();
    C.dot(ctx, px, py, ev.synced ? accent : C.colors.rose, 3.6);
    C.label(ctx, 'Ia ' + ev.iAmps.toFixed(2) + ' A', px + 7, py - 7, { color: accent, size: 8 });
    C.legendDot(ctx, box.right - 98, box.bottom - 19, '#b49bff', '当前负载 ' + torque.toFixed(1) + ' N·m');
    C.legendDot(ctx, box.right - 98, box.bottom - 7, 'rgba(124, 176, 214, 0.8)', '负载曲线 0 / 4 / … / 16');
    if (ev.If > 2.2) C.label(ctx, '过励', px - 6, box.top + 10, { align: 'right', color: 'rgba(180, 155, 255, 0.7)', size: 7.5 });
    else if (ev.If < 0.8) C.label(ctx, '欠励', px + 6, box.top + 10, { color: 'rgba(255, 198, 107, 0.7)', size: 7.5 });
  }

  function drawEfficiency(ctx, w, h, state, inputs) {
    const C = ML.Charts;
    const ev = evaluate(state, inputs);
    const box = C.frame(w, h, { left: 40, right: 14, top: 18, bottom: 26 });
    const frame = C.frameFor(box, -45, 45, 0, 100);
    C.grid(ctx, box, 6, 4);
    C.border(ctx, box);
    C.axisTicks(ctx, frame, { xTicks: 6, yTicks: 4, yDigits: 0, size: 7.5, xUnit: '负载转矩 N·m', yUnit: 'η %' });
    ctx.save();
    ctx.setLineDash([2, 4]);
    ctx.strokeStyle = 'rgba(137, 168, 196, 0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(frame.x(0), box.top);
    ctx.lineTo(frame.x(0), box.bottom);
    ctx.stroke();
    ctx.restore();
    const params = paramsOf(state);
    const motorPts = [];
    for (let t = 0; t <= 45; t += 1) {
      const op = computeOperatingPoint({ fieldCurrent: inputs.fieldCurrent, gridVoltage: inputs.gridVoltage, loadTorque: t }, params);
      if (!op.synced) break;
      motorPts.push([frame.x(t), frame.y(op.eta * 100)]);
    }
    const genPts = [];
    for (let t = 0; t >= -45; t -= 1) {
      const op = computeOperatingPoint({ fieldCurrent: inputs.fieldCurrent, gridVoltage: inputs.gridVoltage, loadTorque: t }, params);
      if (!op.synced) break;
      genPts.push([frame.x(t), frame.y(op.eta * 100)]);
    }
    if (motorPts.length > 1) C.line(ctx, motorPts, C.colors.violet, 1.7, { glow: 6 });
    if (genPts.length > 1) C.line(ctx, genPts, C.colors.cyan, 1.6, { glow: 5 });
    const px = frame.x(ML.clamp(ev.torque, -45, 45));
    const py = frame.y(ML.clamp(ev.eta * 100, 0, 100));
    C.dot(ctx, px, py, ev.synced ? C.colors.violet : C.colors.rose, 3.6);
    C.label(ctx, 'η ' + (ev.eta * 100).toFixed(1) + '%', px + 7, py - 7, { color: C.colors.violet, size: 8 });
    C.legendDot(ctx, box.right - 66, box.top + 10, '#b49bff', '电动');
    C.legendDot(ctx, box.right - 66, box.top + 22, '#57dcff', '发电');
  }

  /* ---------------- 机型定义 ---------------- */

  ML.registerMachine({
    id: 'synchronous',
    order: 4,
    title: '同步电机',
    en: 'SYNCHRONOUS MACHINE',
    cardEn: 'SALIENT-POLE SYNCHRONOUS MACHINE',
    accent: ACCENT,
    blurb: '凸极转子、励磁绕组与滑环电刷剖开呈现。调节励磁电流与负载转矩，观察功角、定子电流和 V 形曲线如何被“锁定”在同步转速上。',
    topics: ['同步转速', '励磁与功角', 'V 形曲线', '并网与失步'],
    structureTitle: '定子、凸极转子与滑环',
    structureNote: '剖切窗口露出定子铁心、三相绕组与凸极转子。励磁绕组套在磁极上，电流经滑环与电刷引入；转子后端还有一台同轴励磁机。',
    structureFoot: '4 kW · 400 V · 50 Hz · 两极 / 四极 · n₁=60f/p',
    consoleTitle: '运行控制',
    consoleKicker: '励磁与负载',
    consoleLead: '调节励磁电流、负载转矩与电网电压，观察功角、电流、功率因数与 V 形曲线。',
    consoleTag: 'SYNCHRONOUS / 50 Hz',
    stageMode: 'SYNCHRONOUS / CUTAWAY',
    fieldLabel: '旋转磁场',
    ctaSub: '动角 · V 形 · 失步',
    knowledgeMeta: 'SYNC SPEED / EXCITATION / V CURVE / STABILITY',
    fieldViewDirection: [0.22, 0.16, 1],
    defaultAxialView: true,
    /* root-local box framed on the end-face overlay + A/B/C and N/S labels */
    fieldFitBox: [-2.00, -2.00, 1.16, 2.00, 2.00, 1.42],
    viewDirection: [0.88, 0.32, 0.36],
    fitPadding: 1.05,
    explodePadding: 1.02,
    explodeDuration: 1050,
    legend: [
      { color: '#b49bff', label: '电枢磁场' },
      { color: '#ffc66b', label: '转子磁场' },
      { color: '#57dcff', label: '三相定子绕组' }
    ],
    cardArt: `
      <svg viewBox="0 0 240 240" fill="none" stroke="currentColor" stroke-width="1.3">
        <circle cx="106" cy="120" r="84" stroke-dasharray="2 7" opacity=".22"/>
        <circle cx="106" cy="120" r="66" opacity=".5"/>
        <circle cx="106" cy="120" r="50" opacity=".32"/>
        <circle cx="106" cy="120" r="28" opacity=".9"/>
        <path d="M106 62v20M106 158v20M48 120h20M144 120h20" stroke-width="2.2" opacity=".85"/>
        <path d="M76 90l-9-9M136 150l9 9M136 90l9-9M76 150l-9 9" opacity=".35"/>
        <path d="M92 72h28M92 168h28M68 106v28M144 106v28" stroke-width="3.6" stroke-linecap="round" opacity=".8"/>
        <path d="M24 120h164" stroke-width="1.6" opacity=".65"/>
        <path d="M178 110v20M186 110v20M194 110v20" stroke-width="3.2" stroke-linecap="round" opacity=".9"/>
        <path d="M174 96h26M174 91v12M200 91v12" stroke-width="1.5" opacity=".8"/>
        <path d="M204 100v40" stroke-width="1.1" opacity=".4"/>
        <path d="M106 30v-10M106 210v-10" opacity=".35"/>
        <path d="M158 54l14-8M44 178l-14 8" opacity=".3"/>
      </svg>
    `,
    parts: [
      {
        id: 'frame', index: '01', name: '机座与端盖', en: 'FRAME & END SHIELDS', mass: 26.5,
        description: '灰铸铁机座支撑定子铁心并封闭磁路外侧，两端端盖内装轴承。顶部接线盒引出三相定子线，底部机脚与底座固定；+X 侧开剖切窗口，便于观察内部。',
        specs: [['材料', '灰铸铁 HT250'], ['结构', '机座 + 端盖'], ['防护', 'IP44 教学样机']],
        material: '铸铁 / 铸铝端盖', accent: '#8f9bb8', anchor: [1.07, 1.37, 0.8],
        explode: [3.4, -0.2, 0]
      },
      {
        id: 'statorCore', index: '02', name: '定子铁心', en: 'STATOR CORE', mass: 16.2,
        description: '0.5 mm 硅钢片叠压成定子铁心，内圆开槽放置三相绕组。槽与齿交替排列形成磁路，剖切后可以看到叠片与齿槽结构。',
        specs: [['材料', '0.5 mm 硅钢叠片'], ['槽数', '24'], ['内径', 'Ø204 mm']],
        material: '冷轧硅钢片', accent: '#57dcff', anchor: [0.65, 1.126, 0.5],
        explode: [0, 0.2, 0]
      },
      {
        id: 'statorWinding', index: '03', name: '三相定子绕组', en: '3-PHASE STATOR WINDING', mass: 5.6,
        description: '三相分布绕组嵌入定子槽中，通入三相对称电流后合成旋转磁场。端部绕组与引出线把电能送入或送出电枢。',
        specs: [['连接', 'Y 接'], ['导线', '铜圆线'], ['冷却', '自然风冷']],
        material: '铜导线 / B 级绝缘', accent: '#66e6c2', anchor: [-0.25, 0.82, 0.45],
        explode: [0, 3.25, 0]
      },
      {
        id: 'rotor', index: '04', name: '凸极转子', en: 'SALIENT-POLE ROTOR', mass: 12.4,
        description: '转子支持两极（p=1，一对 N/S 极）与四极（p=2，两对 N/S 极）。改变极对数时，凸极、励磁绕组和阻尼绕组随之切换，转子按 n₁=60f/p 旋转。',
        specs: [['极数', '2 / 4（p=1 / 2）'], ['结构', '凸极'], ['材料', '转子钢 / 硅钢']],
        material: '铸钢磁极 / 硅钢', accent: '#b49bff', anchor: [0.42, -0.25, 0.35],
        explode: [-2.85, 0, 0]
      },
      {
        id: 'fieldWinding', index: '05', name: '励磁绕组', en: 'FIELD WINDING', mass: 2.9,
        description: '直流励磁电流流过套在磁极上的集中式铜绕组，建立转子主磁场。励磁电流大小决定励磁电动势 E₀，也决定功率因数与稳定裕度。',
        specs: [['形式', '集中式'], ['电流', '0–3 A'], ['导线', '铜扁线']],
        material: '铜绕组 / F 级绝缘', accent: '#ffc66b', anchor: [0.15, 0.35, 0.45],
        explode: [-5.1, 1.05, 0]
      },
      {
        id: 'damperWinding', index: '06', name: '阻尼绕组', en: 'DAMPER WINDING', mass: 1.4,
        description: '磁极表面嵌入的铜导条与两端短路环构成阻尼绕组。它抑制转速与功角振荡，并在异步启动时提供启动转矩。',
        specs: [['形式', '笼型阻尼条'], ['材料', '铜导条'], ['作用', '抑制振荡']],
        material: '铜导条 / 短路环', accent: '#ff9e7a', anchor: [0.55, 0.1, 0.5],
        explode: [-5.1, -1.45, 0]
      },
      {
        id: 'slipRing', index: '07', name: '滑环与电刷', en: 'SLIP RINGS & BRUSHES', mass: 1.3,
        description: '三只滑环固定在轴上，与静止的电刷滑动接触，把外部直流励磁电流送入旋转的励磁绕组。剖切展示中滑环与电刷保持静止，便于观察接触结构。',
        specs: [['滑环', '3 只'], ['电刷', '石墨电刷'], ['作用', '引入励磁']],
        material: '黄铜滑环 / 石墨电刷', accent: '#e0b56d', anchor: [0, 0.32, 1.77],
        explode: [0, -0.1, 2.0]
      },
      {
        id: 'exciter', index: '08', name: '励磁机', en: 'EXCITER', mass: 3.8,
        description: '与主轴同轴的小型励磁机为励磁绕组提供直流电源，经滑环与电刷送入转子。励磁机使同步电机无需外部独立直流电源即可运行。',
        specs: [['形式', '同轴励磁机'], ['输出', '直流'], ['安装', '后端']],
        material: '铸铁机座 / 铜绕组', accent: '#8fd6ff', anchor: [0, 0.52, 2.30],
        explode: [0, -0.25, 3.9]
      },
      {
        id: 'shaft', index: '09', name: '转轴', en: 'SHAFT', mass: 8.6,
        description: '转轴把电磁转矩传递给机械负载，两端由端盖轴承支撑。驱动端带联轴器法兰与键槽，后端穿过滑环与励磁机。',
        specs: [['材料', '45 号钢'], ['轴承', '深沟球轴承'], ['驱动端', '联轴器法兰']],
        material: '45 号钢', accent: '#b8c7d1', anchor: [0.12, 0.12, 2.55],
        explode: [-2.85, 0, 0]
      },
      {
        id: 'terminalBox', index: '10', name: '接线盒', en: 'TERMINAL BOX', mass: 0.9,
        description: '敞开式双腔工业接线盒：主腔为定子三相大功率黄铜柱 U1/V1/W1，带铜母排引出舌，用于并网或接三相阻感容负载；副腔为励磁端 If+/If- 直流接线柱，配红/黑极性环，经盒体后端引线通往滑环电刷。两腔由绝缘隔板分开。',
        specs: [['定子', 'U1 · V1 · W1'], ['励磁', 'If+ · If-'], ['结构', '双腔 / 铜母排']],
        material: '铸铝盒体 / 电木 / 铜端子', accent: '#c8b7ff', anchor: [0, 2.35, 0.05],
        explode: [3.4, 1.55, 0]
      }
    ],
    controls: [
      {
        id: 'fieldCurrent', label: '励磁电流', en: 'FIELD CURRENT', min: 0, max: 3,
        step: 0.05, value: 1.2, unit: 'A', digits: 2, accent: ACCENT,
        scaleMin: '0', scaleMax: '3.0', className: 'accent-violet'
      },
      {
        id: 'loadTorque', label: '负载转矩', en: 'LOAD TORQUE', min: -45, max: 45,
        step: 0.5, value: 7.5, unit: 'N·m', digits: 1, accent: CYAN,
        scaleMin: '-45', scaleMax: '45', className: ''
      },
      {
        id: 'gridVoltage', label: '电网电压', en: 'GRID VOLTAGE', min: 0.9, max: 1.1,
        step: 0.005, value: 1, unit: 'p.u.', digits: 3, accent: MINT,
        scaleMin: '0.90', scaleMax: '1.10', className: 'accent-mint'
      }
    ],
    metrics: [
      { id: 'speed', cn: '同步转速', label: 'SYNCHRONOUS SPEED', unit: 'rpm', digits: 0, max: 4000, accent: CYAN },
      { id: 'delta', cn: '功角', label: 'LOAD ANGLE δ', unit: '°', digits: 1, max: 90, accent: ACCENT },
      { id: 'current', cn: '定子电流', label: 'STATOR CURRENT', unit: 'A', digits: 2, max: 16, accent: AMBER },
      { id: 'pf', cn: '功率因数', label: 'POWER FACTOR', unit: 'cosφ', digits: 3, max: 1, accent: MINT }
    ],
    dataFields: [
      { id: 'emf', label: 'E₀ 励磁电动势' },
      { id: 'power', label: 'P₂ 轴功率' },
      { id: 'reactive', label: 'Q 无功功率' },
      { id: 'limit', label: 'T_max 失步转矩' }
    ],
    charts: [
      { id: 'pdelta', label: 'P-δ 曲线', title: '功角特性 P—δ' },
      { id: 'vcurve', label: 'V 形曲线', title: '定子电流—励磁电流' },
      { id: 'efficiency', label: '效率曲线', title: '效率—负载转矩' }
    ],
    params: [
      { id: 'sKva', label: '容量基准 Sₙ', en: 'RATED CAPACITY', unit: 'kVA', min: 1, max: 30, step: 0.5, value: 5, digits: 1, accent: ACCENT, hint: '容量基准决定电流与转矩的标幺换算；改大会同时放大额定电流和失步转矩。' },
      { id: 'vRated', label: '额定线电压', en: 'RATED VOLTAGE', unit: 'V', min: 220, max: 690, step: 10, value: 400, digits: 0, accent: ACCENT, hint: '电压改变每相基准与 E₀ 实际值；电网电压仍在上方滑块中以 p.u. 调节。' },
      { id: 'f', label: '额定频率', en: 'RATED FREQUENCY', unit: 'Hz', min: 25, max: 60, step: 1, value: 50, digits: 0, accent: ACCENT, hint: '频率改变同步转速；极对数不变时，转速与频率成正比。' },
      { id: 'polePairs', label: '极对数 p', en: 'POLE PAIRS', unit: '', min: 1, max: 2, step: 1, value: 1, digits: 0, accent: ACCENT, hint: 'p=1 为两极，p=2 为四极；磁场工具中也可切换。二维磁场、3D 转子与磁场共同更新。50 Hz 时分别为 3000 / 1500 rpm，机械功角为 δ/p。' },
      { id: 'tRated', label: '额定负载转矩 Tₙ', en: 'RATED LOAD TORQUE', unit: 'N·m', min: 2, max: 45, step: 0.1, value: 12.7, digits: 1, accent: ACCENT, partId: 'shaft', partName: '09 转轴', hint: '同步转速下的额定轴转矩 Tₙ = 9550 Pₙ / n₁；4 kW、3000 rpm 时约 12.7 N·m。修改后运行页负载转矩同步为该额定值。' },
      { id: 'xs', label: '同步电抗 Xₛ', en: 'SYNCHRONOUS REACTANCE', unit: 'p.u.', min: 0.3, max: 2.2, step: 0.01, value: 0.9, digits: 2, accent: ACCENT, hint: 'Xₛ 增大，功角特性变矮、失步转矩降低、定子电流减小；V 形曲线右移。' },
      { id: 'rs', label: '定子电阻 Rₛ', en: 'STATOR RESISTANCE', unit: 'p.u.', min: 0.005, max: 0.2, step: 0.005, value: 0.05, digits: 3, accent: ACCENT, hint: 'Rₛ 主要影响铜耗与效率，对同步转速和功角影响较小。' },
      { id: 'ifRated', label: '额定励磁电流', en: 'RATED FIELD CURRENT', unit: 'A', min: 0.4, max: 3, step: 0.05, value: 1.2, digits: 2, accent: ACCENT, hint: '额定励磁电流对应 E₀ = 1.0 p.u.；改大后同样 If 对应的 E₀ 变小，需要更多励磁。' },
      { id: 'pFePct', label: '铁耗', en: 'IRON LOSS', unit: '% Sₙ', min: 0.5, max: 6, step: 0.1, value: 2, digits: 1, accent: ACCENT, hint: '铁耗按容量基准的百分比计入效率，不改变功角。' },
      { id: 'pMechPct', label: '机械损耗', en: 'MECHANICAL LOSS', unit: '% Sₙ', min: 0.5, max: 6, step: 0.1, value: 2, digits: 1, accent: ACCENT, hint: '机械损耗影响电动/发电两种模式的效率。' }
    ],
    design: {
      targets: [
        { id: 'pn', label: '额定功率', unit: 'kW', min: 1, max: 30, step: 0.5, value: 4, digits: 1 },
        { id: 'un', label: '额定线电压', unit: 'V', min: 220, max: 690, step: 10, value: 400, digits: 0 },
        { id: 'f', label: '额定频率', unit: 'Hz', min: 50, max: 60, step: 1, value: 50, digits: 0 },
        { id: 'poles', label: '极对数 p', unit: '', min: 1, max: 2, step: 1, value: 1, digits: 0 },
        { id: 'eff', label: '效率下限', unit: '%', min: 70, max: 96, step: 0.5, value: 86, digits: 1 },
        { id: 'pf', label: '功率因数目标', unit: '', min: 0.7, max: 1, step: 0.01, value: 0.9, digits: 2 },
        { id: 'kmax', label: '失步转矩倍数', unit: '×T_N', min: 1.5, max: 3.2, step: 0.05, value: 2.4, digits: 2 }
      ],
      generate(targets) {
        const t = Object.assign({ pn: 4, un: 400, f: 50, poles: 1, eff: 86, pf: 0.9, kmax: 2.4 }, targets || {});
        const pn = ML.clamp(Number(t.pn) || 4, 1, 30);
        const un = ML.clamp(Number(t.un) || 400, 220, 690);
        const f = ML.clamp(Number(t.f) || 50, 50, 60);
        const poles = Math.round(ML.clamp(Number(t.poles) || 1, 1, 2));
        const eff = ML.clamp(Number(t.eff) || 86, 70, 96);
        const pf = ML.clamp(Number(t.pf) || 0.9, 0.7, 1);
        const kmax = ML.clamp(Number(t.kmax) || 2.4, 1.5, 3.2);
        const sKva = Math.max(1, pn / (eff / 100) / pf);
        const ns = 60 * f / poles;
        const tRated = 9550 * pn / ns;
        const pRatedPu = pn / sKva; /* kW / kVA */
        const xs = ML.clamp(1 / Math.max(0.1, kmax * pRatedPu), 0.3, 2.2);
        let params = {
          sKva: sKva,
          vRated: un,
          f: f,
          polePairs: poles,
          tRated: ML.clamp(Number(tRated.toFixed(1)), 2, 45),
          xs: xs,
          rs: ML.clamp(0.05 * Math.pow(5 / sKva, 0.35), 0.005, 0.2),
          ifRated: ML.clamp(1.2 * Math.sqrt(sKva / 5), 0.4, 3),
          pFePct: 0.02,
          pMechPct: 0.02
        };
        const inputs = { gridVoltage: 1, fieldCurrent: params.ifRated, loadTorque: tRated };
        let op = computeOperatingPoint(inputs, params);
        for (let i = 0; i < 10 && op.eta * 100 < eff; i += 1) {
          params.rs = Math.max(0.005, params.rs * 0.86);
          params.pFePct = Math.max(0.005, params.pFePct * 0.9);
          params.pMechPct = Math.max(0.005, params.pMechPct * 0.9);
          op = computeOperatingPoint(inputs, params);
        }
        return {
          params: params,
          summary: [
            { label: '同步转速', value: ns.toFixed(0) + ' rpm' },
            { label: '视在容量', value: sKva.toFixed(2) + ' kVA' },
            { label: '额定转矩 T_N', value: tRated.toFixed(1) + ' N·m' },
            { label: '同步电抗 Xₛ', value: params.xs.toFixed(2) + ' p.u.' },
            { label: '定子电阻 Rₛ', value: params.rs.toFixed(3) + ' p.u.' },
            { label: '失步转矩', value: op.torqueMax.toFixed(1) + ' N·m' },
            { label: '定子电流（估算）', value: op.iAmps.toFixed(2) + ' A' },
            { label: '估算效率', value: (op.eta * 100).toFixed(1) + ' %' }
          ],
          warnings: op.eta * 100 + 0.4 < eff ? ['效率下限未达到，可继续降低 Rₛ 或铁耗。'] : [],
          note: '按隐极机 P = 3VE₀sinδ/Xₛ 与功率平衡估算，未做凸极/饱和修正。'
        };
      },
      overview(params) {
        const p = params || P;
        const ns = syncSpeed(p);
        const tRated = Number(p.tRated) || 9550 * 4 / ns;
        const op = computeOperatingPoint({ gridVoltage: 1, fieldCurrent: p.ifRated, loadTorque: tRated }, p);
        const deltaN = op.synced ? op.deltaDeg : 90;
        return [
          { label: '同步额定转速 n_N', value: ns.toFixed(0) + ' rpm' },
          { label: '额定负载转矩 T_N', value: tRated.toFixed(1) + ' N·m' },
          { label: '额定定子电流 I_N', value: iBase(p).toFixed(2) + ' A' },
          { label: '额定功角 δ_N', value: deltaN.toFixed(1) + ' °' },
          { label: '失步最大转矩 T_max', value: op.torqueMax.toFixed(1) + ' N·m' },
          { label: '额定点效率 η_N', value: (op.eta * 100).toFixed(1) + ' %' }
        ];
      },
      assess(params, ctx) {
        const p = params || P;
        const inputs = (ctx && ctx.inputs) || {};
        const op = computeOperatingPoint({ gridVoltage: inputs.gridVoltage || 1, fieldCurrent: inputs.fieldCurrent === undefined ? p.ifRated : inputs.fieldCurrent, loadTorque: inputs.loadTorque || 0 }, p);
        const notes = [];
        if (p.xs > 1.4) notes.push({ tone: 'warn', title: 'Xₛ 偏大', text: '功角特性变矮，失步转矩只有 ' + op.torqueMax.toFixed(1) + ' N·m，带载能力下降。' });
        if (p.xs < 0.45) notes.push({ tone: 'warn', title: 'Xₛ 偏小', text: '短路电流会很大，实际同步电机通常不会这么小；失步转矩 ' + op.torqueMax.toFixed(1) + ' N·m。' });
        if (p.rs > 0.12) notes.push({ tone: 'warn', title: 'Rₛ 偏大', text: '定子铜耗增加，额定点效率约 ' + (op.eta * 100).toFixed(1) + '%。' });
        if (op.synced && Math.abs(op.deltaDeg) > 70) notes.push({ tone: 'warn', title: '功角接近稳定极限', text: 'δ = ' + op.deltaDeg.toFixed(1) + '°，再增加负载就会失步。' });
        if (!op.synced) notes.push({ tone: 'bad', title: '已越过失步转矩', text: '当前负载超过 P_max，电机失步；减小负载、增大励磁或减小 Xₛ。' });
        if (!notes.length) notes.push({ tone: 'good', title: '参数组合可同步运行', text: 'δ = ' + op.deltaDeg.toFixed(1) + '°，失步转矩 ' + op.torqueMax.toFixed(1) + ' N·m，效率 ' + (op.eta * 100).toFixed(1) + '%。' });
        return notes;
      }
    },
    sim: {
      create: function (machine) {
        const inputs = {};
        (machine.controls || []).forEach(function (control) {
          inputs[control.id] = control.value;
        });
        const params = {};
        (machine.params || []).forEach(function (param) { params[param.id] = param.value; });
        const op = computeOperatingPoint(inputs, params);
        const deltaMech = ML.degToRad(op.deltaDeg) / Math.max(1, params.polePairs);
        return {
          t: 0,
          speed: syncSpeed(params),
          params: params,
          synced: op.synced,
          generator: false,
          shortCircuit: false,
          deltaDeg: op.synced ? op.deltaDeg : (op.Ppu >= 0 ? 90 : -90),
          fieldAngle: 0,
          rotorAngle: ML.mod(-deltaMech, TWO_PI),
          electricalAngle: 0,
          fieldPolePairs: params.polePairs,
          pendingNotice: null,
          fieldDemo: {
            view: 'phases+sum',
            caseId: 'balanced',
            displayHz: 0.75,
            showLegacyHalo: false
          }
        };
      },
      step: function (state, dt, inputs, visual) {
        const p = paramsOf(state);
        const op = computeOperatingPoint(inputs, p, state);
        const ns = syncSpeed(p);
        state.t += dt;
        const demo = state.fieldDemo || {};
        /* one display time scale for stator MMF and rotor: rated frequency shown at displayHz */
        const kDisp = (demo.displayHz === undefined ? 0.75 : demo.displayHz) / Math.max(1, p.f);
        const testOpenOrShort = !!(state.generator || state.shortCircuit);
        const targetSpeed = (op.synced || testOpenOrShort) ? ns : ns * (op.torque >= 0 ? 0.6 : 1.08);
        const speedRate = op.synced ? 2.2 : 3.2;
        state.speed += (targetSpeed - state.speed) * (1 - Math.exp(-dt * speedRate));
        state.speed = ML.clamp(state.speed, 0, ns * 1.25);
        const deltaTarget = (op.synced || testOpenOrShort) ? op.deltaDeg : (op.Ppu >= 0 ? 90 : -90);
        state.deltaDeg += (deltaTarget - state.deltaDeg) * (1 - Math.exp(-dt * 4.2));
        state.fieldAngle = ML.mod(state.fieldAngle + omegaSync(p) * dt * kDisp, TWO_PI);
        /* stator MMF resultant locked to the synchronous field axis */
        state.electricalAngle = ML.mod(p.polePairs * state.fieldAngle, TWO_PI);
        if (op.synced || testOpenOrShort) {
          const targetRotor = ML.mod(state.fieldAngle - ML.degToRad(state.deltaDeg) / Math.max(1, p.polePairs), TWO_PI);
          const angDiff = Math.atan2(Math.sin(targetRotor - state.rotorAngle), Math.cos(targetRotor - state.rotorAngle));
          if (Math.abs(angDiff) > 0.08 && !state._lockedRotor) {
            /* Smoothly pull the rotor back into synchronous lock after slipping, preventing 180° snaps */
            state.rotorAngle = ML.mod(state.rotorAngle + angDiff * (1 - Math.exp(-dt * 9.0)), TWO_PI);
          } else {
            state.rotorAngle = targetRotor;
            state._lockedRotor = true;
          }
        } else {
          state._lockedRotor = false;
          state.rotorAngle = ML.mod(state.rotorAngle + (state.speed * Math.PI / 30) * dt * kDisp, TWO_PI);
        }
        if (state.pendingNotice) {
          if (state.pendingNotice === 'slip') {
            ML.showToast('负载超过失步转矩 · 电机失步，转速下降', 2600);
          } else if (state.pendingNotice === 'restore') {
            ML.showToast('已恢复同步运行 · 转子重新被磁场锁定', 2000);
          }
          state.pendingNotice = null;
        }
        state.synced = testOpenOrShort ? true : op.synced;
        applyVisual(state, visual);
      },
      stepField: function (state, rad) {
        const p = paramsOf(state);
        state.fieldAngle = ML.mod(state.fieldAngle + rad / Math.max(1, p.polePairs), TWO_PI);
        state.rotorAngle = ML.mod(state.rotorAngle + rad / Math.max(1, p.polePairs), TWO_PI);
        state.electricalAngle = ML.mod(p.polePairs * state.fieldAngle, TWO_PI);
      },
      onInput: function (state, inputs, visual) {
        const p = paramsOf(state);
        if (state.fieldPolePairs !== p.polePairs) {
          /* Keep electrical phase continuous when changing the machine's pole count. */
          state.fieldAngle = (state.electricalAngle || 0) / p.polePairs;
          state.fieldPolePairs = p.polePairs;
          state.speed = syncSpeed(p);
        }
        const op = computeOperatingPoint(inputs, p, state);
        const testOpenOrShort = !!(state.generator || state.shortCircuit);
        const wasSynced = !!state.synced;
        if (!testOpenOrShort && op.synced !== state.synced) state.pendingNotice = op.synced ? 'restore' : 'slip';
        state.synced = testOpenOrShort ? true : op.synced;
        state.deltaDeg = (op.synced || testOpenOrShort) ? op.deltaDeg : (op.Ppu >= 0 ? 90 : -90);
        if ((op.synced || testOpenOrShort) && wasSynced) {
          state.rotorAngle = ML.mod(state.fieldAngle - ML.degToRad(state.deltaDeg) / Math.max(1, p.polePairs), TWO_PI);
          state._lockedRotor = true;
        } else if (!op.synced && !testOpenOrShort) {
          state._lockedRotor = false;
        }
        applyVisual(state, visual);
      },
      animate: function (state, dt, inputs, visual) {
        if (!visual) return;
        applyVisual(state, visual);
        const extras = visual.extras || {};
        const p = paramsOf(state);
        const demo = state.fieldDemo || { view: 'phases+sum', caseId: 'balanced' };
        const If = ML.clamp(Number(inputs.fieldCurrent) || 0, 0, 3);
        const E = Math.max(0.012, If / Math.max(0.1, p.ifRated));
        if (extras.mmfViz && ML.Mmf3) {
          const caseConfig = ML.Mmf3.CASES[demo.caseId] || ML.Mmf3.CASES.balanced;
          const vPu = (Number(inputs.gridVoltage) || 1) * (p.vRated / 400);
          const ifPu = If / Math.max(0.2, p.ifRated);
          const loadPu = Math.abs(Number(inputs.loadTorque) || 0) / Math.max(2, p.tRated || 9550 * 4 / syncSpeed(p));
          const Fm = ML.clamp(0.35 * vPu + 0.65 * ifPu + 0.12 * loadPu / Math.max(0.3, p.xs), 0.12, 1.75);
          const rotorAxis = ML.mod((state.electricalAngle || 0) - ML.degToRad(state.deltaDeg || 0), Math.PI * 2);
          extras.mmfSamples = extras.mmfViz.update(
            state.electricalAngle || 0,
            caseConfig,
            demo.view || 'phases+sum',
            Fm,
            p.polePairs,
            {
              sync: {
                rotorAxis: rotorAxis,
                fieldAxis: state.fieldAngle,
                deltaDeg: state.deltaDeg || 0,
                fieldMmf: ifPu
              }
            }
          );
          extras.panelData = {
            kind: 'mmf',
            machine: 'synchronous',
            wt: state.electricalAngle || 0,
            caseConfig: caseConfig,
            Fm: Fm,
            view: demo.view || 'phases+sum',
            polePairs: p.polePairs,
            ifPu: ifPu,
            vPu: vPu,
            loadRatio: loadPu,
            deltaDeg: state.deltaDeg || 0,
            sync: { rotorAxis: rotorAxis, fieldAxis: state.fieldAngle, deltaDeg: state.deltaDeg || 0, fieldMmf: ifPu }
          };
        }
        if (extras.rotorField) {
          extras.rotorField.visible = !!demo.showLegacyHalo;
          const scale = ML.clamp(E, 0.15, 1.8);
          extras.rotorField.scale.set(1, 1, 1);
          extras.rotorField.traverse(function (obj) {
            if (obj.isMesh && obj.material && obj.material.opacity !== undefined) {
              obj.material.opacity = 0.35 + 0.5 * ML.clamp(E, 0, 1.6);
            }
            if (obj.isMesh && obj.geometry && obj.geometry.type === 'CylinderGeometry') {
              obj.scale.y = ML.clamp(0.55 + 0.55 * E, 0.45, 1.6);
            }
          });
        }
        if (extras.armatureField) extras.armatureField.visible = !!demo.showLegacyHalo;
      },
      setMode: function (state, mode) {
        state.generator = mode === 'generator' || mode === 'gen-short';
        state.shortCircuit = mode === 'gen-short';
      },
      fieldCaption: function (state) {
        const p = paramsOf(state);
        return 'p=' + p.polePairs + ' · ' + (2 * p.polePairs) + ' 极 · n₁=60f/p=' + syncSpeed(p).toFixed(0) + ' rpm · θe=pθm · 机械功角 δm=δ/p';
      },
      readout: function (state, inputs) {
        const p = paramsOf(state);
        const ev = evaluate(state, inputs);
        const deltaText = ev.deltaDeg.toFixed(1);
        const pText = (ev.pShaft / 1000).toFixed(2);
        const qText = (ev.qPu * sBase(p) / 1000).toFixed(2);
        const pfText = ev.pf.toFixed(3) + (ev.leading ? ' 超前' : ' 滞后');
        const legend = '<span class="legend-item" style="color:#b49bff"><i style="background:#b49bff"></i>工作点</span>' +
          '<span class="legend-item" style="color:#ffc66b"><i style="background:#ffc66b"></i>额定励磁参考</span>' +
          '<span class="legend-item" style="color:#ff7e9b"><i style="background:#ff7e9b"></i>稳定极限 δ=±90°</span>';
        const zBase = vPhase(p) / Math.max(0.1, iBase(p));
        const ik = ev.EVolts / Math.max(0.05, p.xs * zBase);
        const u0 = ev.u0Volts !== undefined ? ev.u0Volts : ev.EVolts;
        const open = !!state.generator && !state.shortCircuit;
        return {
          metrics: {
            speed: state.speed,
            delta: ev.deltaDeg,
            current: state.shortCircuit ? ik : ev.iAmps,
            pf: ev.pf
          },
          data: {
            emf: ev.EVolts.toFixed(0) + ' V',
            power: pText + ' kW',
            reactive: qText + ' kvar',
            limit: ev.torqueMax.toFixed(1) + ' N·m'
          },
          numbers: { u0: open ? u0 : ev.EVolts, ik: ik, if: ev.If, ns: syncSpeed(p), f: p.f, xs: p.xs, rs: p.rs, torqueMax: ev.torqueMax, polePairs: p.polePairs },
          chartNote: open
            ? ('空载 · If ' + ev.If.toFixed(2) + ' A · U₀ ' + u0.toFixed(0) + ' V · E₀(不饱和) ' + ev.EVolts.toFixed(0) + ' V')
            : (state.shortCircuit
              ? ('短路 · If ' + ev.If.toFixed(2) + ' A · I_k ' + ik.toFixed(2) + ' A · I_k ≈ E₀ / Xₛ')
              : ('If ' + ev.If.toFixed(2) + ' A · E₀ ' + ev.EVolts.toFixed(0) + ' V · V ' + ev.V.toFixed(2) + ' p.u. · Xₛ ' + p.xs.toFixed(2) + ' p.u.' + (ev.synced ? '' : ' · 失步'))),
          chartReadout: state.shortCircuit
            ? ('I_k ' + ik.toFixed(2) + ' A · If ' + ev.If.toFixed(2) + ' A')
            : (open
              ? ('U₀ ' + u0.toFixed(0) + ' V · If ' + ev.If.toFixed(2) + ' A')
              : ('δ ' + deltaText + '° · Ia ' + ev.iAmps.toFixed(2) + ' A · cosφ ' + pfText)),
          legend: legend,
          stageMode: state.shortCircuit ? 'SYNC GENERATOR / SHORT-CIRCUIT' : (state.generator ? 'SYNC GENERATOR / NO-LOAD' : (ev.synced ? 'SYNCHRONOUS / CUTAWAY' : 'SYNCHRONOUS / LOSS OF SYNC')),
          stageAngle: ML.mod(ML.radToDeg(state.rotorAngle), 360)
        };
      },
      drawChart: function (mode, ctx, w, h, state, inputs) {
        const C = ML.Charts;
        C.clear(ctx, w, h);
        if (mode === 'vcurve') return drawVCurve(ctx, w, h, state, inputs);
        if (mode === 'efficiency') return drawEfficiency(ctx, w, h, state, inputs);
        return drawPowerAngle(ctx, w, h, state, inputs);
      }
    },
    build: function (ctx) {
      const root = new THREE.Group();
      const groups = {};

      const paint = ML.makeStandard(0x453d63, 0.4, 0.48, { envMapIntensity: 0.5 });
      const paintLight = ML.makeStandard(0x6e5c96, 0.36, 0.42, { envMapIntensity: 0.62 });
      const paintDark = ML.makeStandard(0x2b2639, 0.38, 0.54, { envMapIntensity: 0.42 });
      const steel = ML.Materials.steel();
      const darkSteel = ML.Materials.darkSteel();
      const iron = ML.Materials.ironCore();
      const ironDark = ML.Materials.ironDark();
      const copper = ML.Materials.copper();
      const copperBright = ML.Materials.copperBright();
      const copperDark = ML.Materials.copperDark();
      const brass = ML.Materials.brass();
      const polymer = ML.Materials.polymer();
      const rotorSteel = ML.makeStandard(0x8b9db0, 0.82, 0.3, { envMapIntensity: 0.7 });
      const rotorPole = ML.makeStandard(0x9fb2c2, 0.8, 0.28, { envMapIntensity: 0.75 });
      const toothSteel = ML.makeStandard(0x5b7180, 0.8, 0.36, { envMapIntensity: 0.6 });
      const fieldGroup = new THREE.Group();
      const fieldMaterials = [];
      const poleVariants = [];

      /* 内部补光：让剖切窗口里的转子与励磁绕组可读 */
      const innerCool = new THREE.PointLight(0x9fdcff, 1.5, 5.4, 2);
      innerCool.position.set(1.2, 0.9, 0.4);
      root.add(innerCool);
      const innerViolet = new THREE.PointLight(0xc9b4ff, 1.15, 4.8, 2);
      innerViolet.position.set(-0.8, -0.5, -0.7);
      root.add(innerViolet);
      const innerWarm = new THREE.PointLight(0xffd6a8, 0.9, 4.4, 2);
      innerWarm.position.set(1.9, 0.2, 1.1);
      root.add(innerWarm);

      /* ---------- 01 机座与端盖 ---------- */
      const frame = new THREE.Group();
      groups.frame = frame;
      root.add(frame);
      addSector(frame, 1.66, 1.82, CUT_START_DEG, CUT_END_DEG, 2.6, paint, {
        edges: true, edgeColor: 0x9a8cc4, edgeOpacity: 0.16, curveSegments: 44, bevel: 0.014
      });
      [-1.3, 1.3].forEach(function (z) {
        addSector(frame, 1.6, 1.88, CUT_START_DEG, CUT_END_DEG, 0.1, paintLight, { z: z, curveSegments: 40 });
      });
      [90, 140, 180, 220, 270].forEach(function (deg) {
        const a = ML.degToRad(deg);
        ML.addBox(frame, 0.07, 0.1, 2.36, paintLight, Math.cos(a) * 1.855, Math.sin(a) * 1.855, 0, {
          rotation: [0, 0, a - Math.PI / 2], castShadow: false
        });
      });
      [-0.82, 0.82].forEach(function (z) {
        ML.addBox(frame, 2.5, 0.18, 0.5, paintDark, 0, -1.86, z, {
          edges: true, edgeColor: 0x6d608f, edgeOpacity: 0.18
        });
        ML.addBox(frame, 1.2, 0.04, 0.54, steel, 0, -1.97, z, { castShadow: false });
      });
      ML.addBox(frame, 2.9, 0.1, 2.3, paintDark, 0, -2.04, 0, {
        edges: true, edgeColor: 0x6d608f, edgeOpacity: 0.14
      });
      const basePlate = ML.addTextPlane(frame, '4 kW  ·  400 V  ·  50 Hz  ·  2 / 4 POLES', [1.462, -2.04, 0.0], 2.1, 0.095, {
        color: 'rgba(226, 220, 255, 0.86)', fontPx: 64, opacity: 0.92
      });
      basePlate.rotation.y = Math.PI / 2;
      [-1.42, 1.42].forEach(function (z) {
        addSector(frame, 0.3, 1.84, CUT_START_DEG, CUT_END_DEG, 0.16, paintDark, {
          z: z, curveSegments: 40, edges: true, edgeColor: 0x6d608f, edgeOpacity: 0.14
        });
        addSector(frame, 1.68, 1.86, CUT_START_DEG, CUT_END_DEG, 0.22, paintLight, { z: z, curveSegments: 34 });
        ML.addCylinder(frame, 0.28, 0.28, 0.12, 20, paintDark, 0, 0, z + (z > 0 ? 0.09 : -0.09), 'z');
        for (let i = 0; i < 5; i += 1) {
          const a = ML.degToRad(90 + i * 45);
          ML.addBolt(frame, Math.cos(a) * 0.66, Math.sin(a) * 0.66, z + (z > 0 ? 0.1 : -0.1), 'z', steel, 0.035, 0.03);
        }
      });

      /* ---------- 02 定子铁心 ---------- */
      const statorCore = new THREE.Group();
      groups.statorCore = statorCore;
      root.add(statorCore);
      const SLICE_COUNT = 13;
      for (let i = 0; i < SLICE_COUNT; i += 1) {
        const z = -0.9 + i * 0.152;
        addSector(statorCore, 1.02, 1.58, CUT_START_DEG, CUT_END_DEG, 0.138, i % 2 === 0 ? iron : ironDark, {
          z: z, curveSegments: 30,
          edges: i === 0 || i === SLICE_COUNT - 1,
          edgeColor: 0x7f9bb5, edgeOpacity: 0.13
        });
      }
      for (let k = 0; k < 24; k += 1) {
        const deg = k * 15;
        if (deg <= CUT_START_DEG || deg >= CUT_END_DEG) continue;
        const a = ML.degToRad(deg);
        ML.addBox(statorCore, 0.1, 0.15, 1.9, toothSteel, Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0, {
          rotation: [0, 0, a - Math.PI / 2]
        });
      }

      /* ---------- 03 三相定子绕组 ---------- */
      const statorWinding = new THREE.Group();
      groups.statorWinding = statorWinding;
      root.add(statorWinding);
      const phaseMaterials = [copperBright, copper, copperDark];
      for (let k = 0; k < 24; k += 1) {
        const mid = k * 15 + 7.5;
        if (mid < CUT_START_DEG + 4 || mid > CUT_END_DEG - 4) continue;
        const a = ML.degToRad(mid);
        ML.addBox(statorWinding, 0.078, 0.13, 1.72, phaseMaterials[k % 3], Math.cos(a) * 0.96, Math.sin(a) * 0.96, 0, {
          rotation: [0, 0, a - Math.PI / 2], castShadow: false
        });
      }
      [-0.97, 0.97].forEach(function (z) {
        const geo = new THREE.TorusGeometry(0.95, 0.05, 6, 40, ML.degToRad(CUT_END_DEG - CUT_START_DEG));
        const mesh = ML.addMesh(statorWinding, geo, copperDark, [0, 0, z], { castShadow: true, receiveShadow: true });
        mesh.rotation.z = ML.degToRad(CUT_START_DEG);
      });
      [116, 132, 148].forEach(function (deg, index) {
        const a = ML.degToRad(deg);
        const lead = [
          [Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0.98],
          [Math.cos(a) * 0.92, Math.sin(a) * 0.92, 1.18],
          [0.2 - index * 0.2, 1.72, 0.55],
          [0.2 - index * 0.2, 1.88, 0.3]
        ];
        ML.addTube(statorWinding, lead, 0.028, phaseMaterials[index], { tubularSegments: 22, radialSegments: 5 }).userData.explodeHide = true;
      });

      /* ---------- 04 凸极转子 ---------- */
      const rotor = new THREE.Group();
      groups.rotor = rotor;
      root.add(rotor);
      ML.addCylinder(rotor, 0.5, 0.5, 1.66, 36, rotorSteel, 0, 0, 0, 'z');
      [-0.84, 0.84].forEach(function (z) {
        ML.addCylinder(rotor, 0.36, 0.36, 0.05, 28, ironDark, 0, 0, z, 'z', { castShadow: false });
      });
      /* ---------- 05 励磁绕组 ---------- */
      const fieldWinding = new THREE.Group();
      groups.fieldWinding = fieldWinding;
      root.add(fieldWinding);
      ML.addTube(fieldWinding, [[0.3, 0.05, 0.88], [0.26, 0.06, 1.24], [0.22, 0.07, 1.62]], 0.022, copperBright, { tubularSegments: 16, radialSegments: 5 }).userData.explodeHide = true;
      ML.addTube(fieldWinding, [[0.14, -0.2, 0.88], [0.12, -0.17, 1.26], [0.1, -0.14, 1.74]], 0.022, copperDark, { tubularSegments: 16, radialSegments: 5 }).userData.explodeHide = true;

      /* ---------- 06 阻尼绕组 ---------- */
      const damperWinding = new THREE.Group();
      groups.damperWinding = damperWinding;
      root.add(damperWinding);
      [1, 2].forEach(function (pairs) {
        const rotorPoles = new THREE.Group();
        const coils = new THREE.Group();
        const dampers = new THREE.Group();
        rotorPoles.name = 'rotor-poles-' + pairs * 2;
        coils.name = 'field-coils-' + pairs * 2;
        dampers.name = 'damper-poles-' + pairs * 2;
        rotor.add(rotorPoles);
        fieldWinding.add(coils);
        damperWinding.add(dampers);
        poleVariants.push({ pairs: pairs, groups: [rotorPoles, coils, dampers] });
        for (let k = 0; k < pairs * 2; k += 1) {
          const deg = k * 180 / pairs;
          const a = ML.degToRad(deg);
          ML.addBox(rotorPoles, 0.72 / pairs, 0.28, 1.56, rotorPole, Math.cos(a) * 0.58, Math.sin(a) * 0.58, 0, {
            rotation: [0, 0, a - Math.PI / 2], edges: true, edgeColor: 0xb9cede, edgeOpacity: 0.14
          });
          addSector(rotorPoles, 0.66, 0.82, deg - 64 / pairs, deg + 64 / pairs, 1.6, rotorPole, {
            curveSegments: 24, edges: true, edgeColor: 0xb9cede, edgeOpacity: 0.12
          });
          [-1, 1].forEach(function (side) {
            const sa = a + side * ML.degToRad(40 / pairs);
            ML.addBox(coils, 0.12, 0.46, 1.42, side > 0 ? copper : copperBright, Math.cos(sa) * 0.55, Math.sin(sa) * 0.55, 0, {
              rotation: [0, 0, sa - Math.PI / 2], edges: true, edgeColor: 0xd6a066, edgeOpacity: 0.18
            });
          });
          [-0.88, 0.88].forEach(function (z) {
            ML.addBox(coils, 0.98 / pairs, 0.30, 0.11, copper, Math.cos(a) * 0.57, Math.sin(a) * 0.57, z, {
              rotation: [0, 0, a - Math.PI / 2], edges: true, edgeColor: 0xd6a066, edgeOpacity: 0.2
            });
          });
          for (let i = -3; i <= 3; i += 1) {
            const da = ML.degToRad(deg + i * 14 / pairs);
            ML.addCylinder(dampers, 0.028, 0.028, 1.76, 6, copperBright, Math.cos(da) * 0.83, Math.sin(da) * 0.83, 0, 'z');
          }
          [-0.9, 0.9].forEach(function (z) {
            const span = 100 / pairs;
            const geo = new THREE.TorusGeometry(0.83, 0.032, 5, 24, ML.degToRad(span));
            const mesh = ML.addMesh(dampers, geo, copper, [0, 0, z], { castShadow: true, receiveShadow: true });
            mesh.rotation.z = a - ML.degToRad(span / 2);
          });
        }
      });

      /* ---------- 07 滑环与电刷（静止，齐平端盖前端面且与励磁机留出净空） ---------- */
      const slipRing = new THREE.Group();
      groups.slipRing = slipRing;
      root.add(slipRing);
      [1.65, 1.77, 1.89].forEach(function (z) {
        ML.addTorus(slipRing, 0.215, 0.05, brass, 0, 0, z, null, 8, 40);
        ML.addBox(slipRing, 0.12, 0.16, 0.085, polymer, 0, 0.34, z, {
          edges: true, edgeColor: 0x5b6f86, edgeOpacity: 0.2
        });
        ML.addCylinder(slipRing, 0.036, 0.036, 0.09, 10, steel, 0, 0.455, z, 'y');
      });
      ML.addBox(slipRing, 0.38, 0.11, 0.40, darkSteel, 0, 0.545, 1.77, {
        edges: true, edgeColor: 0x6f8194, edgeOpacity: 0.2
      });
      /* 紧凑悬臂支座：齐平前端盖 +Z 表面 (z = 1.50)，彻底杜绝穿入端盖或挡住定子剖口 */
      ML.addBox(slipRing, 0.10, 0.09, 0.12, darkSteel, -0.14, 0.545, 1.59, { castShadow: false });
      ML.addBox(slipRing, 0.24, 0.22, 0.035, paintLight, -0.18, 0.545, 1.522, {
        edges: true, edgeColor: 0x9a8cc4, edgeOpacity: 0.18, castShadow: false
      });
      [-0.06, 0.06].forEach(function (dy) {
        ML.addBolt(slipRing, -0.23, 0.545 + dy, 1.545, 'z', steel, 0.022, 0.02);
      });
      ML.addTube(slipRing, [[0.12, 0.56, 1.86], [0.16, 0.60, 2.02], [0.06, 0.62, 2.22]], 0.018, copper, { tubularSegments: 14, radialSegments: 5 }).userData.explodeHide = true;

      /* ---------- 08 励磁机 ---------- */
      const exciter = new THREE.Group();
      groups.exciter = exciter;
      root.add(exciter);
      ML.addCylinder(exciter, 0.52, 0.52, 0.46, 26, paintLight, 0, 0, 2.30, 'z', {
        edges: true, edgeColor: 0x9a8cc4, edgeOpacity: 0.16
      });
      [2.05, 2.55].forEach(function (z) {
        ML.addCylinder(exciter, 0.56, 0.56, 0.06, 26, paintDark, 0, 0, z, 'z');
      });
      ML.addCylinder(exciter, 0.30, 0.30, 0.56, 22, steel, 0, 0, 2.30, 'z');
      ML.addBox(exciter, 0.18, 0.14, 0.20, brass, 0, 0.59, 2.30, { edges: true, edgeColor: 0xc7a463, edgeOpacity: 0.2 });
      ML.addTube(exciter, [[-0.18, -1.04, 1.52], [-0.10, -0.78, 1.90], [0, -0.50, 2.22]], 0.04, darkSteel, { tubularSegments: 14, radialSegments: 6 }).userData.explodeHide = true;

      /* ---------- 09 转轴 ---------- */
      const shaft = new THREE.Group();
      groups.shaft = shaft;
      root.add(shaft);
      ML.addCylinder(shaft, 0.16, 0.16, 4.9, 26, steel, 0, 0, 0.45, 'z');
      [-1.35, 1.35].forEach(function (z) {
        ML.addCylinder(shaft, 0.215, 0.215, 0.3, 20, darkSteel, 0, 0, z, 'z');
      });
      ML.addCylinder(shaft, 0.34, 0.34, 0.16, 26, steel, 0, 0, -1.92, 'z', {
        edges: true, edgeColor: 0x9db4c8, edgeOpacity: 0.16
      });
      for (let i = 0; i < 4; i += 1) {
        const a = i * Math.PI / 2;
        ML.addCylinder(shaft, 0.045, 0.045, 0.08, 8, darkSteel, Math.cos(a) * 0.24, Math.sin(a) * 0.24, -1.86, 'z');
      }
      ML.addBox(shaft, 0.062, 0.045, 1.4, darkSteel, 0, 0.172, -1.15, { castShadow: false });

      /* 后端风扇：随转子转动，便于观察同步转速与功角变化。 */
      const shaftFan = new THREE.Group();
      shaftFan.position.set(0, 0, 2.78);
      ML.addCylinder(shaftFan, 0.12, 0.12, 0.12, 16, darkSteel, 0, 0, 0, 'z', { castShadow: false });
      for (let i = 0; i < 5; i += 1) {
        const a = i / 5 * Math.PI * 2;
        const blade = ML.addBox(shaftFan, 0.44, 0.045, 0.13, paintLight, 0, 0, 0, { castShadow: false });
        blade.position.set(Math.cos(a) * 0.23, Math.sin(a) * 0.23, 0);
        blade.rotation.z = a;
      }
      ML.addTorus(shaftFan, 0.43, 0.022, brass, 0, 0, 0, [0, 0, 0], 6, 22);
      shaft.add(shaftFan);

      /* ---------- 10 接线盒：敞开式双腔端子盒（定子 / 励磁） ---------- */
      const terminalBox = new THREE.Group();
      groups.terminalBox = terminalBox;
      root.add(terminalBox);

      const EDGE_TB = { edges: true, edgeColor: 0x9a8cc4, edgeOpacity: 0.18 };
      const bakelite = ML.makeStandard(0x2a211a, 0.18, 0.72, { emissive: 0x090604, emissiveIntensity: 0.25, envMapIntensity: 0.28 });
      const redRing = ML.makeStandard(0xb43a2f, 0.32, 0.5, { emissive: 0x2c0704, emissiveIntensity: 0.35 });
      const blackRing = ML.makeStandard(0x12181c, 0.22, 0.64, { emissive: 0x030405, emissiveIntensity: 0.2 });
      const busbar = ML.makeStandard(0xb8743f, 0.8, 0.3, { emissive: 0x2a0e02, emissiveIntensity: 0.35, envMapIntensity: 0.5 });

      /* 安装底板 + 敞开式双腔盒体，顶部无盖，内部端子板朝向观察者。 */
      ML.addBox(terminalBox, 0.9, 0.06, 0.5, paintDark, 0, 1.85, 0.05, { castShadow: false });
      ML.addBox(terminalBox, 1.18, 0.05, 0.56, paint, 0, 1.87, 0.05, EDGE_TB);
      [-0.575, 0.575].forEach((x) => {
        ML.addBox(terminalBox, 0.04, 0.44, 0.56, paintLight, x, 2.11, 0.05, EDGE_TB);
      });
      ML.addBox(terminalBox, 1.1, 0.44, 0.04, paint, 0, 2.11, -0.22, EDGE_TB);
      ML.addBox(terminalBox, 1.1, 0.12, 0.04, paintLight, 0, 1.94, 0.33, EDGE_TB);

      /* 深色电木端子板 + 中间绝缘隔板：主腔定子、副腔励磁。 */
      ML.addBox(terminalBox, 1.04, 0.34, 0.035, bakelite, 0, 2.1, 0.24, {
        edges: true, edgeColor: 0x6f5b45, edgeOpacity: 0.24
      });
      ML.addBox(terminalBox, 0.03, 0.28, 0.13, ML.Materials.insulation(), 0.165, 2.1, 0.19, {
        edges: true, edgeColor: 0xc9ad88, edgeOpacity: 0.22
      });

      /* 主腔：3 个定子大功率黄铜柱 U1/V1/W1，带铜母排引出舌。 */
      [-0.36, -0.14, 0.08].forEach((x) => {
        ML.addCylinder(terminalBox, 0.045, 0.045, 0.16, 14, brass, x, 2.1, 0.34, 'z');
        ML.addCylinder(terminalBox, 0.06, 0.06, 0.03, 14, copper, x, 2.1, 0.29, 'z');
        ML.addCylinder(terminalBox, 0.055, 0.055, 0.03, 6, brass, x, 2.1, 0.43, 'z');
        ML.addBox(terminalBox, 0.085, 0.16, 0.022, busbar, x, 2.015, 0.465, {
          edges: true, edgeColor: 0xd6a066, edgeOpacity: 0.2
        });
        ML.addCylinder(terminalBox, 0.012, 0.012, 0.022, 8, darkSteel, x, 2.085, 0.478, 'z');
      });

      /* 副腔（励磁端）：If+ / If- 直流励磁柱，红/黑极性环，引线经盒体后端通向滑环电刷。 */
      [0.3, 0.47].forEach((x, index) => {
        ML.addCylinder(terminalBox, 0.028, 0.028, 0.13, 10, brass, x, 2.1, 0.33, 'z');
        ML.addCylinder(terminalBox, 0.043, 0.043, 0.03, 12, index === 0 ? redRing : blackRing, x, 2.1, 0.285, 'z');
        ML.addCylinder(terminalBox, 0.036, 0.036, 0.026, 6, brass, x, 2.1, 0.4, 'z');
        ML.addBox(terminalBox, 0.05, 0.07, 0.016, brass, x, 2.05, 0.415, { castShadow: false });
      });
      ML.addTube(terminalBox, [[0.3, 2.08, 0.19], [0.3, 2.02, 0.02], [0.3, 1.96, -0.16]], 0.014, redRing, { tubularSegments: 6, radialSegments: 5 }).userData.explodeHide = true;
      ML.addTube(terminalBox, [[0.47, 2.08, 0.19], [0.47, 2.02, 0.02], [0.42, 1.96, -0.16]], 0.014, blackRing, { tubularSegments: 6, radialSegments: 5 }).userData.explodeHide = true;

      /* 铭牌：分区标注 + 完整端子牌。 */
      ML.addTextPlane(terminalBox, 'STATOR  U1   V1   W1', [-0.17, 2.215, 0.262], 0.62, 0.06, {
        color: 'rgba(235,229,255,0.95)', fontPx: 45
      });
      ML.addTextPlane(terminalBox, 'FIELD  If+  If-', [0.34, 2.215, 0.262], 0.34, 0.055, {
        color: 'rgba(255,222,210,0.95)', fontPx: 38
      });
      ML.addTextPlane(terminalBox, 'STATOR: U1 V1 W1  ·  FIELD: If+ If-', [0, 1.948, 0.352], 1.0, 0.052, {
        color: 'rgba(220,214,240,0.9)', fontPx: 28
      });

      /* ---------- 磁场可视化（extras，F 键控制） ---------- */
      const armatureField = new THREE.Group();
      const rotorField = new THREE.Group();
      fieldGroup.add(armatureField);
      fieldGroup.add(rotorField);
      root.add(fieldGroup);
      const armatureZ = 1.06;
      armatureField.visible = false;
      const rotorZ = 1.2;
      poleVariants.forEach(function (variant) {
        const statorRays = new THREE.Group();
        const rotorRays = new THREE.Group();
        armatureField.add(statorRays);
        rotorField.add(rotorRays);
        variant.groups.push(statorRays, rotorRays);
        for (let k = 0; k < variant.pairs * 2; k += 1) {
          const a = k * Math.PI / variant.pairs;
          const outward = k % 2 === 0;
          [[statorRays, 0.74, 1.38, armatureZ, 0xb49bff, 0.35],
            [rotorRays, 0.24, 1.02, rotorZ, outward ? 0xffc66b : 0x57dcff, 0.72]].forEach(function (spec) {
            const inner = [Math.cos(a) * spec[1], Math.sin(a) * spec[1], spec[3]];
            const outer = [Math.cos(a) * spec[2], Math.sin(a) * spec[2], spec[3]];
            const material = addFieldRay(spec[0], outward ? inner : outer, outward ? outer : inner, spec[4], spec[5]);
            if (material) fieldMaterials.push(material);
          });
        }
      });
      rotorField.visible = false;
      let activePairs = null;
      function setPolePairs(pairs) {
        if (activePairs === pairs) return;
        activePairs = pairs;
        poleVariants.forEach(function (variant) {
          variant.groups.forEach(function (group) {
            /* Hidden meshes must also be excluded by the part picker. */
            group.traverse(function (object) { object.visible = variant.pairs === pairs; });
          });
        });
      }
      setPolePairs(1);

      let mmfViz = null;
      if (ML.FieldMmfViz) {
        mmfViz = ML.FieldMmfViz.createAirGapMmf({ radius: 1.05, count: 144, maxLen: 0.28, z: 1.3, polePairs: 1, shaftR: 0.22, rPeak: 0.95, yokeInner: 1.12, yokeOuter: 1.55, cutKeepStart: ML.degToRad(CUT_START_DEG + 4), cutKeepEnd: ML.degToRad(CUT_END_DEG - 4) });
        fieldGroup.add(mmfViz.group);
      }

      return {
        root: root,
        groups: groups,
        extras: {
          fieldGroup: fieldGroup,
          fieldMaterials: fieldMaterials,
          armatureField: armatureField,
          rotorField: rotorField,
          setPolePairs: setPolePairs,
          mmfViz: mmfViz
        }
      };
    },
    knowledge: [
      {
        id: 'sync-speed', kicker: '01 / SYNCHRONOUS SPEED', title: '同步转速',
        lead: '同步电机的转子转速由电网频率与极对数决定。并网运行时，转子励磁磁场被旋转磁场“锁定”，只能以同步转速旋转。',
        html: `
          <div class="topic-section"><h4>旋转磁场决定转速</h4><p>三相对称电流在定子绕组中合成一个以同步转速旋转的磁场。转子上的直流励磁绕组建立转子磁场，两者同速旋转、相对静止，靠气隙中的磁拉力传递转矩。这是同步电机与异步电机最根本的区别。</p></div>
          <div class="formula-grid">
            <div class="formula-card"><span>SYNCHRONOUS SPEED</span><strong>n₁ = 60 f / p</strong></div>
            <div class="formula-card"><span>TWO / FOUR POLES · 50 Hz</span><strong>p=1 → 3000 rpm；p=2 → 1500 rpm</strong></div>
            <div class="formula-card"><span>ROTOR SPEED</span><strong>n = n₁（稳定同步时）</strong></div>
            <div class="formula-card"><span>SLIP</span><strong>s = 0</strong></div>
          </div>
          <div class="topic-section"><h4>电角度与机械角度</h4><p>电角度 θe = pθm。在磁场工具中输入极对数 p：p=1 为两极，一对 N/S 极，360° 机械角对应一个电周期；p=2 为四极，两对 N/S 极，180° 机械角对应一个电周期。功角 δ 是电角度，转子相对定子磁场轴线的机械偏移为 δm=δ/p：四极时若 δ=30°，图上夹角为 15°。气隙基波 F(θm,t) = 1.5Fm cos(pθm − ωt)，两极与四极分别在一圈中出现 1、2 个空间周期。</p></div>
          <div class="callout"><b>观察</b><p>保持 50 Hz，切换 p=1 / 2，观察两极 / 四极磁场及 3000 / 1500 rpm 同步转速。额定功率约 4 kW 时，Tₙ=9550Pₙ/n₁，额定转矩分别约 12.7 / 25.5 N·m。负载改变功角，稳定运行时转速仍由频率与极对数决定。</p></div>
          <div class="knowledge-actions"><button type="button" data-knowledge-action="run">运行并观察转速</button><button type="button" data-knowledge-action="field">显示旋转磁场</button></div>
        `
      },
      {
        id: 'excitation', kicker: '02 / EXCITATION & LOAD ANGLE', title: '励磁与功角',
        lead: '直流励磁电流建立转子主磁场。负载转矩通过功角改变电磁转矩，励磁电流则改变电动势、无功电流与稳定裕度。',
        html: `
          <div class="topic-section"><h4>励磁建立转子磁场</h4><p>直流励磁电流 I_f 经滑环与电刷流入凸极转子上的励磁绕组，产生转子磁通。忽略饱和时，励磁电动势 E₀ 与 I_f 成正比；本教学样机取 I_f = 1.2 A 时不饱和 E₀ = 1.0 p.u.（相电动势 230 V）。空载特性 U₀ = f(I_f) 在额定励磁以上计及饱和，曲线逐渐变平；并网运行和短路特性仍用不饱和 E₀。</p></div>
          <div class="formula-grid">
            <div class="formula-card"><span>EXCITATION EMF</span><strong>E₀ ∝ I_f</strong></div>
            <div class="formula-card"><span>POWER–ANGLE</span><strong>P = 3 V E₀ sin δ / X_s</strong></div>
            <div class="formula-card"><span>TORQUE</span><strong>T = P / Ω₁</strong></div>
            <div class="formula-card"><span>STABILITY LIMIT</span><strong>P_max = 3 V E₀ / X_s（δ = 90°）</strong></div>
          </div>
          <div class="topic-section"><h4>功角的物理意义</h4><p>负载增大时，转子瞬间减速，功角 δ 增大，电磁转矩随之增大并与负载转矩重新平衡；负载减小则相反。因此功角是同步电机传递有功功率的“弹簧伸长量”。</p></div>
          <div class="topic-section"><h4>调节励磁的作用</h4><p>在相同有功功率下增大 I_f，功角 δ 会减小，稳定裕度提高；同时定子电流的无功分量改变：欠励时从电网吸收感性无功，过励时向电网发出感性无功（电流超前电压）。本教学模型按隐极机同步电抗 Xₛ 计算功角特性，未计入凸极机 X_d、X_q 的磁阻转矩。</p></div>
          <div class="knowledge-actions"><button type="button" data-knowledge-action="field">显示转子 / 电枢磁场</button><button type="button" data-knowledge-action="run">运行并观察功角</button></div>
        `
      },
      {
        id: 'v-curve', kicker: '03 / V CURVE', title: 'V 形曲线',
        lead: '保持负载转矩不变，只改变励磁电流，定子电流随励磁电流变化形成 V 形曲线，最低点对应 cosφ = 1。',
        html: `
          <div class="topic-section"><h4>恒定负载下的 V 形曲线</h4><p>保持有功负载不变，只调节励磁电流 I_f，记录定子电流 I_a，会得到一条 V 形曲线。曲线最低点对应 cosφ = 1，此时定子电流全部为有功分量；左侧为欠励（滞后）区，右侧为过励（超前）区。</p></div>
          <div class="formula-grid">
            <div class="formula-card"><span>REACTIVE POWER（电动机惯例，吸收为正）</span><strong>Q = 3V(V − E₀ cos δ) / X_s</strong></div>
            <div class="formula-card"><span>POWER FACTOR</span><strong>cos φ = P / (√3 U I_a)</strong></div>
            <div class="formula-card"><span>UNDER-EXCITED</span><strong>E₀ cos δ &lt; V → 滞后电流，吸收 Q</strong></div>
            <div class="formula-card"><span>OVER-EXCITED</span><strong>E₀ cos δ &gt; V → 超前电流，发出 Q</strong></div>
          </div>
          <div class="topic-section"><h4>负载对 V 形曲线的影响</h4><p>负载越大，V 形曲线整体上移，最低点对应的励磁电流也越大。右侧“V 形曲线”标签里画出 0、4、8、12、16 N·m 一组负载曲线，紫色为当前负载，工作点随励磁电流滑动。</p></div>
          <div class="callout"><b>注意</b><p>上式 Q 取电动机惯例，即以电机吸收无功为正。发电运行时与发电机惯例（过励发出 Q 为正）符号相反。励磁过低时电流可能不大，但功角接近 90°，稳定裕度不足；励磁过高则定子电流与转子发热增加。V 形曲线最低点并不意味着最安全，只是无功电流为零。</p></div>
          <div class="knowledge-actions"><button type="button" data-knowledge-action="run">调节励磁观察 V 形曲线</button></div>
        `
      },
      {
        id: 'grid', kicker: '04 / GRID & STABILITY', title: '并网与失步',
        lead: '同步电机并网需要电压、频率、相序与相位一致；负载超过失步转矩后，转子将滑极并失去同步。',
        html: `
          <div class="topic-section"><h4>并网条件</h4><p>同步电机并入电网需要电压幅值、频率、相序和相位一致。条件不满足时，合闸瞬间会产生很大的冲击电流和冲击转矩，严重时会损伤绕组与联轴器。</p></div>
          <div class="formula-grid">
            <div class="formula-card"><span>GRID CONDITIONS</span><strong>同电压 · 同频率 · 同相序 · 同相位</strong></div>
            <div class="formula-card"><span>STABLE REGION</span><strong>−90° &lt; δ &lt; 90°</strong></div>
            <div class="formula-card"><span>DAMPER WINDING</span><strong>抑制振荡 · 提供异步启动转矩</strong></div>
            <div class="formula-card"><span>OUT OF STEP</span><strong>|T| &gt; T_max 时失步</strong></div>
          </div>
          <div class="topic-section"><h4>失步与阻尼绕组</h4><p>负载转矩超过失步转矩 T_max 后，转子无法维持同步，出现滑极：默认两极、50 Hz 时，转速会偏离 3000 rpm 并给出失步提示。实机中磁极上的阻尼绕组像鼠笼一样提供异步转矩，抑制振荡并帮助电机再同步。</p></div>
          <div class="callout"><b>教学口径</b><p>本页为 4 kW 级教学样机（50 Hz、X_s = 0.9 p.u.），支持两极 p=1 与四极 p=2；3D 转子、二维磁场与公式采用相同极数。损耗与电流为等效隐极模型，不对应具体厂家铭牌。</p></div>
          <div class="knowledge-actions"><button type="button" data-knowledge-action="explode">剖解观察滑环与励磁绕组</button><button type="button" data-knowledge-action="run">运行并观察失步</button></div>
        `
      }
    ]
  });
})(window);
