/* Course experiments aligned with the 2026 motor-lab guide. */
(function (ML) {
  const f = (value, digits) => Number(value || 0).toFixed(digits === undefined ? 1 : digits);
  const near = (value, target, tolerance) => Math.abs(Number(value) - Number(target)) <= tolerance;
  const groups = {
    dc: '课程实验 · 实验一 直流电机认识',
    transformer: '课程实验 · 实验二 三相变压器',
    induction: '课程实验 · 实验三 异步电机工作特性与起动',
    synchronous: '课程实验 · 实验四 同步发电机运行特性'
  };

  const dc = ML.experiments.dc;
  dc.unshift(
    {
      id: 'course-dc-cold', index: '1A', group: groups.dc,
      title: '电枢冷态电阻', en: 'COLD RESISTANCE', accent: '#57dcff', mode: 'locked',
      goal: '用伏安法测量直流他励电动机电枢绕组的冷态电阻，并换算基准工作温度下的电阻值。',
      intro: '把电机堵转，保持励磁电流为额定值，分别施加低电枢电压；待电流稳定后记录 U、I、Rₐ。',
      columns: [
        { key: 'u', label: 'U / V' },
        { key: 'i', label: 'I / A' },
        { key: 'r', label: 'Rₐ / Ω' }
      ],
      steps: [
        { title: '20 V 测量点', instruction: '堵转模式，励磁电流 1.10 A，电枢电压 20 V，记录 U、I。', setup: { armatureVoltage: 20, fieldCurrent: 1.1, loadTorque: 0 }, record: true, check: (ctx) => !!(ctx.state && ctx.state.locked) && near(ctx.inputs.fieldCurrent, 1.1, 0.02) && near(ctx.inputs.armatureVoltage, 20, 1), capture: (ctx) => ({ u: f(ctx.readout.numbers.u, 0), i: f(ctx.readout.numbers.i, 3), r: f(ctx.readout.numbers.r, 2) }) },
        { title: '30 V 测量点', instruction: '保持励磁不变，把电枢电压升到 30 V，记录 U、I。', setup: { armatureVoltage: 30, fieldCurrent: 1.1, loadTorque: 0 }, record: true, check: (ctx) => !!(ctx.state && ctx.state.locked) && near(ctx.inputs.fieldCurrent, 1.1, 0.02) && near(ctx.inputs.armatureVoltage, 30, 1), capture: (ctx) => ({ u: f(ctx.readout.numbers.u, 0), i: f(ctx.readout.numbers.i, 3), r: f(ctx.readout.numbers.r, 2) }) },
        { title: '40 V 测量点', instruction: '保持励磁不变，把电枢电压升到 40 V，记录 U、I。', setup: { armatureVoltage: 40, fieldCurrent: 1.1, loadTorque: 0 }, record: true, check: (ctx) => !!(ctx.state && ctx.state.locked) && near(ctx.inputs.fieldCurrent, 1.1, 0.02) && near(ctx.inputs.armatureVoltage, 40, 1), capture: (ctx) => ({ u: f(ctx.readout.numbers.u, 0), i: f(ctx.readout.numbers.i, 3), r: f(ctx.readout.numbers.r, 2) }) }
      ],
      conclusion: '三组 U/I 基本一致，取其平均值即为电枢冷态电阻；实际实验还要按 75 ℃ 换算基准电阻。'
    },
    {
      id: 'course-dc-start', index: '1B', group: groups.dc,
      title: '启动与调速', en: 'START & SPEED', accent: '#ffc66b', mode: 'normal',
      goal: '观察电枢电压变化对转速、电枢电流和电磁转矩的影响，理解直流他励电动机的调压调速。',
      intro: '保持励磁电流和负载转矩不变，只改变电枢电压，记录启动后的稳定转速和电枢电流。',
      columns: [
        { key: 'u', label: 'U / V' },
        { key: 'n', label: 'n / rpm' },
        { key: 'ia', label: 'Iₐ / A' },
        { key: 't', label: 'T / N·m' }
      ],
      steps: [
        { title: '80 V 低速点', instruction: '励磁 1.10 A、负载 12 N·m，电枢电压调到 80 V，待稳定后记录。', setup: { armatureVoltage: 80, fieldCurrent: 1.1, loadTorque: 12 }, record: true, check: (ctx) => near(ctx.inputs.fieldCurrent, 1.1, 0.02) && near(ctx.inputs.loadTorque, 12, 0.3) && near(ctx.inputs.armatureVoltage, 80, 1), capture: (ctx) => ({ u: '80', n: f(ctx.metrics.speed, 0), ia: f(ctx.metrics.current, 1), t: f(ctx.metrics.torque, 1) }) },
        { title: '160 V 中间点', instruction: '保持励磁和负载不变，电枢电压调到 160 V，待稳定后记录。', setup: { armatureVoltage: 160, fieldCurrent: 1.1, loadTorque: 12 }, record: true, check: (ctx) => near(ctx.inputs.fieldCurrent, 1.1, 0.02) && near(ctx.inputs.loadTorque, 12, 0.3) && near(ctx.inputs.armatureVoltage, 160, 1), capture: (ctx) => ({ u: '160', n: f(ctx.metrics.speed, 0), ia: f(ctx.metrics.current, 1), t: f(ctx.metrics.torque, 1) }) },
        { title: '220 V 额定点', instruction: '保持励磁和负载不变，电枢电压调到 220 V，待稳定后记录。', setup: { armatureVoltage: 220, fieldCurrent: 1.1, loadTorque: 12 }, record: true, check: (ctx) => near(ctx.inputs.fieldCurrent, 1.1, 0.02) && near(ctx.inputs.loadTorque, 12, 0.3) && near(ctx.inputs.armatureVoltage, 220, 1), capture: (ctx) => ({ u: '220', n: f(ctx.metrics.speed, 0), ia: f(ctx.metrics.current, 1), t: f(ctx.metrics.torque, 1) }) }
      ],
      conclusion: '电枢电压升高时转速升高；负载转矩不变时电枢电流变化很小。实际实验中还可通过改变励磁电流或电枢串电阻调速，并观察改变转向。'
    }
  );

  const tr = ML.experiments.transformer;
  tr.unshift(
    {
      id: 'course-tr-noload', index: '2A', group: groups.transformer,
      title: '三相变压器空载', en: 'NO-LOAD TEST', accent: '#57dcff', mode: 'normal',
      goal: '测取三相变压器的空载特性，计算变比和空载损耗。',
      intro: '二次侧开路，改变一次电压；记录一次电压、二次电压、空载电流和空载损耗。',
      columns: [
        { key: 'u1', label: 'U₁ / kV' },
        { key: 'u2', label: 'U₂ / V' },
        { key: 'i0', label: 'I₀ / A' },
        { key: 'p0', label: 'P₀ / kW' },
        { key: 'k', label: 'K' }
      ],
      steps: [
        { title: '9.5 kV 空载点', instruction: '负载率 0%，一次电压 9.5 kV，待稳定后记录。', setup: { primaryVoltage: 9.5, load: 0, powerFactor: 0.85 }, record: true, check: (ctx) => ctx.inputs.load <= 1 && near(ctx.inputs.primaryVoltage, 9.5, 0.06), capture: (ctx) => { const n = ctx.readout.numbers || {}; return { u1: '9.5', u2: f(n.u2, 0), i0: f(n.i1, 2), p0: f(n.p0, 2), k: f(9.5 * 1000 / Math.max(1, n.u2), 2) }; } },
        { title: '10.0 kV 空载点', instruction: '负载率 0%，一次电压 10.0 kV，待稳定后记录。', setup: { primaryVoltage: 10, load: 0, powerFactor: 0.85 }, record: true, check: (ctx) => ctx.inputs.load <= 1 && near(ctx.inputs.primaryVoltage, 10, 0.06), capture: (ctx) => { const n = ctx.readout.numbers || {}; return { u1: '10.0', u2: f(n.u2, 0), i0: f(n.i1, 2), p0: f(n.p0, 2), k: f(10 * 1000 / Math.max(1, n.u2), 2) }; } },
        { title: '10.5 kV 空载点', instruction: '负载率 0%，一次电压 10.5 kV，待稳定后记录。', setup: { primaryVoltage: 10.5, load: 0, powerFactor: 0.85 }, record: true, check: (ctx) => ctx.inputs.load <= 1 && near(ctx.inputs.primaryVoltage, 10.5, 0.06), capture: (ctx) => { const n = ctx.readout.numbers || {}; return { u1: '10.5', u2: f(n.u2, 0), i0: f(n.i1, 2), p0: f(n.p0, 2), k: f(10.5 * 1000 / Math.max(1, n.u2), 2) }; } }
      ],
      conclusion: '三组 K 基本一致；U₀ 与 I₀ 的关系即为空载特性，空载损耗近似为铁耗。'
    },
    {
      id: 'course-tr-short', index: '2B', group: groups.transformer,
      title: '三相变压器短路', en: 'SHORT-CIRCUIT TEST', accent: '#ff7e9b', mode: 'short',
      goal: '测取三相变压器的短路特性，计算短路阻抗、短路电压百分数和短路损耗。',
      intro: '二次侧短接，在一次侧施加低电压；记录短路电压 U_k、短路电流 I_k、短路损耗 P_k 和 cosφ_k。',
      columns: [
        { key: 'uk', label: 'U_k / V' },
        { key: 'ik', label: 'I_k / A' },
        { key: 'pk', label: 'P_k / kW' },
        { key: 'cos', label: 'cosφ_k' },
        { key: 'ukp', label: 'u_k%' }
      ],
      steps: [
        { title: '2% 短路点', instruction: '短路电压调到 0.20 kV（约为额定一次电压 10 kV 的 2%），待读数稳定后记录。', setup: { shortVoltage: 0.2, primaryVoltage: 10, load: 0, powerFactor: 0.85 }, record: true, check: (ctx) => near(ctx.inputs.shortVoltage, 0.2, 0.02), capture: (ctx) => { const n = ctx.readout.numbers || {}; return { uk: f(n.uk, 0), ik: f(n.ik, 2), pk: f(n.pk, 2), cos: f(n.cos, 3), ukp: f(n.ukPct, 1) }; } },
        { title: '3% 短路点', instruction: '短路电压调到 0.30 kV（约 3% 额定电压），待读数稳定后记录。', setup: { shortVoltage: 0.3, primaryVoltage: 10, load: 0, powerFactor: 0.85 }, record: true, check: (ctx) => near(ctx.inputs.shortVoltage, 0.3, 0.02), capture: (ctx) => { const n = ctx.readout.numbers || {}; return { uk: f(n.uk, 0), ik: f(n.ik, 2), pk: f(n.pk, 2), cos: f(n.cos, 3), ukp: f(n.ukPct, 1) }; } },
        { title: '4% 短路点', instruction: '短路电压调到 0.40 kV（约 4% 额定电压），待读数稳定后记录。', setup: { shortVoltage: 0.4, primaryVoltage: 10, load: 0, powerFactor: 0.85 }, record: true, check: (ctx) => near(ctx.inputs.shortVoltage, 0.4, 0.02), capture: (ctx) => { const n = ctx.readout.numbers || {}; return { uk: f(n.uk, 0), ik: f(n.ik, 2), pk: f(n.pk, 2), cos: f(n.cos, 3), ukp: f(n.ukPct, 1) }; } }
      ],
      conclusion: '短路电压与短路电流近似成正比；由 U_k、I_k、P_k 可求短路阻抗和短路电压百分数。实际实验要快速操作，避免绕组过热。'
    }
  );

  const ind = ML.experiments.induction;
  const locked = ind.find((item) => item.id === 'locked');
  if (locked) {
    locked.group = groups.induction;
    locked.title = '短路 / 堵转试验';
    locked.index = '3B';
    ind.splice(ind.indexOf(locked), 1);
  }
  const indNoLoad = {
      id: 'course-ind-noload', index: '3A', group: groups.induction,
      title: '异步电机空载', en: 'NO-LOAD TEST', accent: '#57dcff', mode: 'normal',
      goal: '测取三相异步电动机的空载特性，观察空载电流和空载损耗随电压的变化。',
      intro: '电机空载运行，保持频率 50 Hz，改变定子电压；记录线电压、空载电流、空载功率和 cosφ。',
      columns: [
        { key: 'u', label: 'U₀ / V' },
        { key: 'i', label: 'I₀ / A' },
        { key: 'p', label: 'P₀ / kW' },
        { key: 'cos', label: 'cosφ₀' }
      ],
      steps: [
        { title: '0.80 Uₙ 空载点', instruction: '负载 0，V/f 电压 0.80 p.u.，待转速稳定后记录。', setup: { load: 0, voltage: 0.8, frequency: 50 }, record: true, check: (ctx) => ctx.inputs.load <= 0.2 && near(ctx.inputs.voltage, 0.8, 0.02) && near(ctx.inputs.frequency, 50, 0.5), capture: (ctx) => { const n = ctx.readout.numbers || {}; return { u: f(n.uLine, 0), i: f(n.i1, 2), p: f(n.pin / 1000, 2), cos: f(n.pf, 2) }; } },
        { title: '0.90 Uₙ 空载点', instruction: '负载 0，V/f 电压 0.90 p.u.，待稳定后记录。', setup: { load: 0, voltage: 0.9, frequency: 50 }, record: true, check: (ctx) => ctx.inputs.load <= 0.2 && near(ctx.inputs.voltage, 0.9, 0.02) && near(ctx.inputs.frequency, 50, 0.5), capture: (ctx) => { const n = ctx.readout.numbers || {}; return { u: f(n.uLine, 0), i: f(n.i1, 2), p: f(n.pin / 1000, 2), cos: f(n.pf, 2) }; } },
        { title: '1.00 Uₙ 空载点', instruction: '负载 0，V/f 电压 1.00 p.u.，待稳定后记录。', setup: { load: 0, voltage: 1.0, frequency: 50 }, record: true, check: (ctx) => ctx.inputs.load <= 0.2 && near(ctx.inputs.voltage, 1.0, 0.02) && near(ctx.inputs.frequency, 50, 0.5), capture: (ctx) => { const n = ctx.readout.numbers || {}; return { u: f(n.uLine, 0), i: f(n.i1, 2), p: f(n.pin / 1000, 2), cos: f(n.pf, 2) }; } }
      ],
      conclusion: '空载电流和空载损耗随电压升高而增大；空载功率主要用来补偿铁耗和机械损耗。'
    };
  const indStart = {
      id: 'course-ind-start', index: '3C', group: groups.induction,
      title: '直接起动 / Y-Δ 对比', en: 'STARTING COMPARISON', accent: '#ffc66b', mode: 'locked',
      goal: '比较直接起动和 Y-Δ 起动的起动电流与起动转矩，理解降压起动的代价。',
      intro: '用堵转状态模拟起动瞬间。全电压对应 Δ 接直接起动；Y 接时绕组相电压为额定线电压的 1/√3，仿真以 0.577 p.u. 得到正确的相电压和转矩，线电流再按 Y 接关系折算。记录的起动电流和起动转矩均为直接起动的 1/3。',
      columns: [
        { key: 'method', label: '起动方式' },
        { key: 'u', label: 'U / V' },
        { key: 'i', label: 'I_st / A' },
        { key: 't', label: 'T_st / N·m' }
      ],
      steps: [
        { title: '直接起动（Δ 接 · 全电压）', instruction: '堵转模式，V/f 电压 1.00 p.u.，记录线电压、起动电流和起动转矩。', setup: { load: 0, voltage: 1.0, frequency: 50, ydLine: 0 }, record: true, check: (ctx) => !!(ctx.state && ctx.state.locked) && ctx.inputs.load <= 0.2 && near(ctx.inputs.voltage, 1.0, 0.02) && near(ctx.inputs.frequency, 50, 0.5), capture: (ctx) => { const n = ctx.readout.numbers || {}; return { method: '直接（Δ）', u: f(n.uLine, 0), i: f(n.i1, 2), t: f(n.torque, 1) }; } },
        { title: 'Y-Δ 起动（Y 接）', instruction: '保持堵转，把电压降到 0.577 p.u.（Y 接相电压）。记录的线电压仍为电源线电压，线电流已按 Y 接折算，应为直接起动的 1/3。', setup: { load: 0, voltage: 0.577, frequency: 50, ydLine: 1 }, record: true, check: (ctx) => !!(ctx.state && ctx.state.locked) && ctx.inputs.load <= 0.2 && near(ctx.inputs.voltage, 0.577, 0.015) && near(ctx.inputs.frequency, 50, 0.5), capture: (ctx) => { const n = ctx.readout.numbers || {}; const already = !!(ctx.state && ctx.state.ydLine); const iLine = (n.i1 || 0) * (already ? 1 : 1 / Math.sqrt(3)); const uLine = (n.uSupply || (n.uLine || 0) * Math.sqrt(3)); return { method: 'Y-Δ（Y）', u: f(uLine, 0), i: f(iLine, 2), t: f(n.torque, 1) }; } }
      ],
      conclusion: 'Y-Δ 起动时相电压降为额定线电压的 1/√3，线电流和起动转矩均为直接起动（Δ 接）的 1/3；代价是起动转矩也降到三分之一，重载时可能拖不动。实际实验还要记录直接起动的稳定电流。'
    };
  ind.unshift(indNoLoad);
  if (locked) ind.splice(1, 0, locked, indStart);
  else ind.unshift(indStart);

  const sync = ML.experiments.synchronous;
  sync.unshift(
    {
      id: 'course-sync-noload', index: '4A', group: groups.synchronous,
      title: '同步发电机空载', en: 'GENERATOR NO-LOAD', accent: '#b49bff', mode: 'generator',
      goal: '测取同步发电机的空载特性 U₀ = f(I_f)，理解励磁电流对空载电动势的影响。',
      intro: '原动机保持同步转速，发电机空载；单方向改变励磁电流，记录 I_f 和空载电压 U₀。',
      columns: [
        { key: 'if', label: 'I_f / A' },
        { key: 'u0', label: 'U₀ / V' }
      ],
      steps: [
        { title: 'I_f = 0.40 A', instruction: '发电机空载（电枢开路），原动机维持同步转速，励磁电流调到 0.40 A，待稳定后记录空载电压 U₀。', setup: { loadTorque: 0, fieldCurrent: 0.4, gridVoltage: 1 }, record: true, check: (ctx) => ctx.inputs.loadTorque <= 0.2 && near(ctx.inputs.fieldCurrent, 0.4, 0.02), capture: (ctx) => { const n = ctx.readout.numbers || {}; return { if: f(n.if, 2), u0: f(n.u0, 0) }; } },
        { title: 'I_f = 0.80 A', instruction: '保持空载和同步转速，励磁电流调到 0.80 A，待稳定后记录 U₀。', setup: { loadTorque: 0, fieldCurrent: 0.8, gridVoltage: 1 }, record: true, check: (ctx) => ctx.inputs.loadTorque <= 0.2 && near(ctx.inputs.fieldCurrent, 0.8, 0.02), capture: (ctx) => { const n = ctx.readout.numbers || {}; return { if: f(n.if, 2), u0: f(n.u0, 0) }; } },
        { title: 'I_f = 1.20 A', instruction: '保持空载和同步转速，励磁电流调到 1.20 A，待稳定后记录 U₀。', setup: { loadTorque: 0, fieldCurrent: 1.2, gridVoltage: 1 }, record: true, check: (ctx) => ctx.inputs.loadTorque <= 0.2 && near(ctx.inputs.fieldCurrent, 1.2, 0.02), capture: (ctx) => { const n = ctx.readout.numbers || {}; return { if: f(n.if, 2), u0: f(n.u0, 0) }; } }
      ],
      conclusion: '空载电压 U₀ 随励磁电流上升；低励磁时近似线性，接近和超过额定励磁后因磁路饱和而变平。实际实验的上升、下降曲线还要考虑剩磁和磁滞。'
    },
    {
      id: 'course-sync-short', index: '4B', group: groups.synchronous,
      title: '同步发电机短路', en: 'GENERATOR SHORT-CIRCUIT', accent: '#ff7e9b', mode: 'gen-short',
      goal: '测取同步发电机的短路特性 I_k = f(I_f)，为求同步电抗提供数据。',
      intro: '发电机保持同步转速，输出端三相短接；改变励磁电流，记录 I_f 和定子短路电流 I_k。',
      columns: [
        { key: 'if', label: 'I_f / A' },
        { key: 'ik', label: 'I_k / A' }
      ],
      steps: [
        { title: 'I_f = 0.40 A', instruction: '输出端三相短接，原动机维持同步转速，励磁电流 0.40 A，待稳定后记录短路电流 I_k。', setup: { fieldCurrent: 0.4, gridVoltage: 1, loadTorque: 0 }, record: true, check: (ctx) => !!(ctx.state && ctx.state.shortCircuit) && near(ctx.inputs.fieldCurrent, 0.4, 0.02), capture: (ctx) => { const n = ctx.readout.numbers || {}; return { if: f(n.if, 2), ik: f(n.ik, 2) }; } },
        { title: 'I_f = 0.80 A', instruction: '保持短路和同步转速，励磁电流调到 0.80 A，待稳定后记录 I_k。', setup: { fieldCurrent: 0.8, gridVoltage: 1, loadTorque: 0 }, record: true, check: (ctx) => !!(ctx.state && ctx.state.shortCircuit) && near(ctx.inputs.fieldCurrent, 0.8, 0.02), capture: (ctx) => { const n = ctx.readout.numbers || {}; return { if: f(n.if, 2), ik: f(n.ik, 2) }; } },
        { title: 'I_f = 1.20 A', instruction: '保持短路和同步转速，励磁电流调到 1.20 A，待稳定后记录 I_k。', setup: { fieldCurrent: 1.2, gridVoltage: 1, loadTorque: 0 }, record: true, check: (ctx) => !!(ctx.state && ctx.state.shortCircuit) && near(ctx.inputs.fieldCurrent, 1.2, 0.02), capture: (ctx) => { const n = ctx.readout.numbers || {}; return { if: f(n.if, 2), ik: f(n.ik, 2) }; } }
      ],
      conclusion: '三相短路时电枢反应去磁，磁路不饱和，I_k 随 I_f 近似直线上升（I_k ≈ E₀ / Xₛ，E₀ 取不饱和值）。由空载特性和短路特性可求同步电抗。实际短路实验只做到约 1.2 倍额定电流，避免绕组过热。'
    }
  );
})(window.MotorLab);
