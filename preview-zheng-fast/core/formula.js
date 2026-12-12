/* MotorLab live formula chain: parameter values -> formulas -> current result. */
(function (ML) {
  const num = (value, digits) => {
    const n = Number(value);
    return Number.isFinite(n) ? n.toFixed(digits === undefined ? 1 : digits) : '—';
  };

  function dcChain(inputs, readout, params) {
    params = params || {};
    const metrics = readout.metrics || {};
    const data = readout.data || {};
    return {
      steps: [
        { tag: '额定与输入', formula: 'U , I_f , T_N', value: `${num(inputs.armatureVoltage, 0)} V (U_N=${num(params.vRated || 220, 0)}V) · I_f=${num(inputs.fieldCurrent, 2)} A · T_N=${num(params.tRated || 12, 1)} N·m` },
        { tag: '主磁通与电势', formula: 'Eₐ = Cₑ Φ n', value: `${data.emf || '—'} (Φ=${data.flux || '—'}, Kₑ=${num(params.Ke || 1.6, 2)})` },
        { tag: '电枢回路方程', formula: 'Iₐ = (U − Eₐ) / Rₐ', value: `${num(metrics.current, 1)} A (Rₐ=${num(params.Ra || 0.6, 2)} Ω)` },
        { tag: '电磁转矩方程', formula: 'Tₑ = C_T Φ Iₐ', value: `${num(metrics.torque, 1)} N·m (K_T=${num(params.Kt || 1.6, 2)})` },
        { tag: '固有机械特性', formula: 'n = U/(CₑΦ) − Rₐ/(CₑC_TΦ²)·T', value: `${num(metrics.speed, 0)} rpm` },
        { tag: '效率与铜耗', formula: 'η = P₂ / P₁ × 100%', value: `${num(metrics.efficiency, 1)} % (P_Cu=${data.copper || '—'})` }
      ]
    };
  }

  function inductionChain(inputs, readout, params) {
    params = params || {};
    const metrics = readout.metrics || {};
    const data = readout.data || {};
    const numbers = readout.numbers || {};
    const f = Number(inputs.frequency) || 0;
    const poles = Number(numbers.polePairs) || 2;
    const ns = Number(numbers.ns) || (f > 0 ? 60 * f / Math.max(1, poles) : 0);
    return {
      steps: [
        { tag: '定子输入与铭牌', formula: 'f₁ , U₁ , T_N', value: `${num(f, 0)} Hz · ${num(numbers.uLine, 0)} V (U_N=${num(params.vRated || 380, 0)}V, T_N=${num(params.tRated || 26.5, 1)}N·m)` },
        { tag: '旋转磁场同步速', formula: 'n₁ = 60 f₁ / p', value: `${num(ns, 0)} rpm (p=${poles})` },
        { tag: '转差率与转子频率', formula: 's = (n₁ − n)/n₁ , f₂ = s·f₁', value: `s=${num(metrics.slip, 1)}% · f₂=${data.f2 || (num(f * (metrics.slip || 0) / 100, 1) + ' Hz')}` },
        { tag: '等值电路与临界转差', formula: "sₘ ≈ R₂' / √(R₁² + X_σ²)", value: `R₁=${num(params.r1 || 0.45, 2)}Ω, R₂'=${num(params.r2 || 0.85, 2)}Ω, X_σ=${num(params.x || 3.86, 2)}Ω` },
        { tag: 'Kloss 电磁转矩', formula: 'Tₑ = 2Tₘₐₓ / (s/sₘ + sₘ/s)', value: `${num(metrics.torque, 1)} N·m` },
        { tag: '机械输出与效率', formula: 'P₂ = T₂·Ω , η = P₂/P₁', value: `${num((numbers.pOut || 0) / 1000, 2)} kW · η=${num(metrics.efficiency, 1)}%` }
      ]
    };
  }

  function transformerChain(inputs, readout, params) {
    params = params || {};
    const metrics = readout.metrics || {};
    const data = readout.data || {};
    const u1 = Number(inputs.primaryVoltage) || 0;
    const u2 = Number(metrics.u2) || 0;
    const k = u2 > 0 ? u1 * 1000 / u2 : 0;
    return {
      steps: [
        { tag: '一次输入与容量', formula: 'U₁ , β , S_N', value: `${num(u1, 1)} kV · β=${num(inputs.load, 0)}% · S_N=${num(params.ratedKva || 630, 0)} kVA` },
        { tag: '主磁通感应电势', formula: 'E₁ = 4.44 f N₁ Φₘ ≈ U₁', value: `Dyn11 线电压比 K=${num(k, 2)} (匝比 N₁/N₂=√3K≈43.3)` },
        { tag: '短路阻抗压降', formula: 'ΔU% ≈ β(u_r cosφ₂ + u_x sinφ₂)', value: `${data.regulation || '—'} (u_r=${num(params.ukR || 1.2, 2)}%, u_x=${num(params.ukX || 4.8, 2)}%)` },
        { tag: '二次端电压', formula: 'U₂ = U₂₀(1 − ΔU%)', value: `${num(u2, 0)} V` },
        { tag: '二次线电流', formula: 'I₂ = β S_N / (√3 U₂)', value: data.i2 || '—' },
        { tag: '损耗与效率', formula: 'η = βS_N cosφ₂ / (βS_N cosφ₂ + P₀ + β²P_k)', value: `${num(metrics.efficiency, 1)}% (P₀=${num(params.p0 || 1.15, 2)}kW, P_k=${num(params.pk || 4.7, 2)}kW)` }
      ]
    };
  }

  function synchronousChain(inputs, readout, params) {
    params = params || {};
    const metrics = readout.metrics || {};
    const data = readout.data || {};
    const numbers = readout.numbers || {};
    const f = numbers.f || params.f || 50;
    const pairs = numbers.polePairs || params.polePairs || 1;
    const ns = numbers.ns || 60 * f / Math.max(1, pairs);
    return {
      steps: [
        { tag: '励磁与电网基准', formula: 'I_f , U , T_N', value: `I_f=${num(inputs.fieldCurrent, 2)}A (I_fN=${num(params.ifRated || 1.2, 2)}A) · U=${num(inputs.gridVoltage, 2)}p.u. · T_N=${num(params.tRated || 9550 * 4 / ns, 1)}N·m` },
        { tag: '同步转速与空载电势', formula: 'n₁ = 60f/p , E₀ = f(I_f)', value: `${num(ns, 0)} rpm · p=${pairs} · ${data.emf || '—'}` },
        { tag: '磁极与空间角度', formula: '极数 = 2p , θe = pθm , δm = δ/p', value: `${2 * pairs} 极 · δ=${num(metrics.delta, 1)}°（电角度）· δm=${num(Number(metrics.delta) / pairs, 1)}°（机械角度）` },
        { tag: '功角与同步电抗', formula: 'δ = arcsin(P·Xₛ / 3UE₀)', value: `δ=${num(metrics.delta, 1)}° (Xₛ=${num(params.xs || 0.9, 2)} p.u., Rₛ=${num(params.rs || 0.05, 3)} p.u.)` },
        { tag: '有功功角特性', formula: 'Pₑₘ = (3 U E₀ / Xₛ) sinδ', value: `${data.power || '—'} (失步极限 ${data.limit || '—'})` },
        { tag: '无功与 V 形曲线', formula: 'Q = 3U(U − E₀cosδ)/Xₛ', value: `${data.reactive || '—'} (吸收感性为正)` },
        { tag: '定子电流与功率因数', formula: 'I₁ , cosφ = P / (√3 U I₁)', value: `I₁=${num(metrics.current, 2)} A · cosφ=${num(metrics.pf, 3)}` }
      ]
    };
  }

  ML.formulaChain = function (machineId, inputs, readout, params) {
    if (!readout) return { steps: [] };
    const p = params || {};
    if (machineId === 'dc') return dcChain(inputs, readout, p);
    if (machineId === 'induction') return inductionChain(inputs, readout, p);
    if (machineId === 'transformer') return transformerChain(inputs, readout, p);
    if (machineId === 'synchronous') return synchronousChain(inputs, readout, p);
    return { steps: [] };
  };
})(window.MotorLab);
