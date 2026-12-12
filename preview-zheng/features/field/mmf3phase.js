/* Three-phase pulsating MMF math — no Three.js dependency. */
(function (global) {
  const root = global;
  const ML = root.MotorLab = root.MotorLab || {};

  const DEG = Math.PI / 180;
  const TWO_PI = Math.PI * 2;

  const CASES = {
    balanced: {
      id: 'balanced', label: '三相对称',
      Ia: 1, Ib: 1, Ic: 1,
      phaseA: 0, phaseB: -120 * DEG, phaseC: 120 * DEG
    },
    phaseA: {
      id: 'phaseA', label: '仅 A 相',
      Ia: 1, Ib: 0, Ic: 0,
      phaseA: 0, phaseB: -120 * DEG, phaseC: 120 * DEG
    },
    phaseB: {
      id: 'phaseB', label: '仅 B 相',
      Ia: 0, Ib: 1, Ic: 0,
      phaseA: 0, phaseB: -120 * DEG, phaseC: 120 * DEG
    },
    phaseC: {
      id: 'phaseC', label: '仅 C 相',
      Ia: 0, Ib: 0, Ic: 1,
      phaseA: 0, phaseB: -120 * DEG, phaseC: 120 * DEG
    },
    openB: {
      id: 'openB', label: '缺 B 相',
      Ia: 1, Ib: 0, Ic: 1,
      phaseA: 0, phaseB: -120 * DEG, phaseC: 120 * DEG
    },
    unbalance: {
      id: 'unbalance', label: '不平衡',
      Ia: 1, Ib: 0.55, Ic: 1,
      phaseA: 0, phaseB: -120 * DEG, phaseC: 120 * DEG
    },
    reverseSeq: {
      id: 'reverseSeq', label: '反相序',
      Ia: 1, Ib: 1, Ic: 1,
      phaseA: 0, phaseB: 120 * DEG, phaseC: -120 * DEG
    }
  };

  function wrapPi(a) {
    return ((a + Math.PI) % TWO_PI + TWO_PI) % TWO_PI - Math.PI;
  }

  /** Spatial axes of A/B/C windings (electrical radians). */
  /* A at 0°, B at +120°, C at +240° (= −120°): with i_B lagging 120° the resultant rotates toward +θ. */
  const AXIS = { A: 0, B: 120 * DEG, C: -120 * DEG };

  /**
   * Sample MMF waves on an array of mechanical/electrical angles θ.
   * F_k = I_k * Fm * cos(ωt + φ_k) * cos(θ - α_k)
   * Forward/backward: cos(ωt)cosθ = ½cos(θ−ωt) + ½cos(θ+ωt)
   */
  function sample(thetaList, wt, opts) {
    const o = opts || {};
    const Fm = o.Fm === undefined ? 1 : o.Fm;
    const p = o.polePairs === undefined ? 1 : o.polePairs;
    const c = o.caseConfig || CASES.balanced;
    const Ia = c.Ia * Fm;
    const Ib = c.Ib * Fm;
    const Ic = c.Ic * Fm;
    const aA = AXIS.A;
    const aB = AXIS.B;
    const aC = AXIS.C;
    const tA = wt + (c.phaseA || 0);
    const tB = wt + (c.phaseB || 0);
    const tC = wt + (c.phaseC || 0);

    const n = thetaList.length;
    const Fa = new Float32Array(n);
    const Fb = new Float32Array(n);
    const Fc = new Float32Array(n);
    const Fsum = new Float32Array(n);
    const Ffwd = new Float32Array(n);
    const Fbwd = new Float32Array(n);

    let vx = 0;
    let vy = 0;
    let fx = 0;
    let fy = 0;
    let bx = 0;
    let by = 0;

    for (let i = 0; i < n; i += 1) {
      const th = p * thetaList[i]; /* electrical angle along air gap */
      const fa = Ia * Math.cos(tA) * Math.cos(th - aA);
      const fb = Ib * Math.cos(tB) * Math.cos(th - aB);
      const fc = Ic * Math.cos(tC) * Math.cos(th - aC);
      Fa[i] = fa;
      Fb[i] = fb;
      Fc[i] = fc;
      Fsum[i] = fa + fb + fc;

      const fwd =
        0.5 * Ia * Math.cos((th - aA) - tA) +
        0.5 * Ib * Math.cos((th - aB) - tB) +
        0.5 * Ic * Math.cos((th - aC) - tC);
      const bwd =
        0.5 * Ia * Math.cos((th - aA) + tA) +
        0.5 * Ib * Math.cos((th - aB) + tB) +
        0.5 * Ic * Math.cos((th - aC) + tC);
      Ffwd[i] = fwd;
      Fbwd[i] = bwd;

      /* Project onto pole-pair spatial harmonic so p>1 still yields a rotating vector. */
      vx += Fsum[i] * Math.cos(th);
      vy += Fsum[i] * Math.sin(th);
      fx += fwd * Math.cos(th);
      fy += fwd * Math.sin(th);
      bx += bwd * Math.cos(th);
      by += bwd * Math.sin(th);
    }

    const scale = n > 0 ? 2 / n : 0;
    vx *= scale;
    vy *= scale;
    /* exact (analytic) space vectors — independent of grid sampling */
    vx = Ia * Math.cos(tA) * Math.cos(aA) + Ib * Math.cos(tB) * Math.cos(aB) + Ic * Math.cos(tC) * Math.cos(aC);
    vy = Ia * Math.cos(tA) * Math.sin(aA) + Ib * Math.cos(tB) * Math.sin(aB) + Ic * Math.cos(tC) * Math.sin(aC);
    fx = 0.5 * (Ia * Math.cos(aA + tA) + Ib * Math.cos(aB + tB) + Ic * Math.cos(aC + tC));
    fy = 0.5 * (Ia * Math.sin(aA + tA) + Ib * Math.sin(aB + tB) + Ic * Math.sin(aC + tC));
    bx = 0.5 * (Ia * Math.cos(aA - tA) + Ib * Math.cos(aB - tB) + Ic * Math.cos(aC - tC));
    by = 0.5 * (Ia * Math.sin(aA - tA) + Ib * Math.sin(aB - tB) + Ic * Math.sin(aC - tC));
    /* instantaneous phase currents (×Fm) — the pulsation amplitude of each phase */
    const ia = Ia * Math.cos(tA);
    const ib = Ib * Math.cos(tB);
    const ic = Ic * Math.cos(tC);
    const mag = Math.hypot(vx, vy);
    const angle = Math.atan2(vy, vx);

    let peakSum = 0;
    let peakA = 0;
    for (let i = 0; i < n; i += 1) {
      peakSum = Math.max(peakSum, Math.abs(Fsum[i]));
      peakA = Math.max(peakA, Math.abs(Fa[i]));
    }

    return {
      Fa: Fa, Fb: Fb, Fc: Fc, Fsum: Fsum, Ffwd: Ffwd, Fbwd: Fbwd,
      vector: { x: vx, y: vy, mag: mag, angle: angle },
      fwdVector: { x: fx, y: fy, mag: Math.hypot(fx, fy), angle: Math.atan2(fy, fx) },
      bwdVector: { x: bx, y: by, mag: Math.hypot(bx, by), angle: Math.atan2(by, bx) },
      currents: { a: ia, b: ib, c: ic },
      /* per-phase rotating components: F_k = ½I_k e^{j(α_k+t_k)} (forward) + ½I_k e^{j(α_k−t_k)} (backward) */
      phaseFwd: [[Ia, aA, tA], [Ib, aB, tB], [Ic, aC, tC]].map(function (q) {
        return { x: 0.5 * q[0] * Math.cos(q[1] + q[2]), y: 0.5 * q[0] * Math.sin(q[1] + q[2]) };
      }),
      phaseBwd: [[Ia, aA, tA], [Ib, aB, tB], [Ic, aC, tC]].map(function (q) {
        return { x: 0.5 * q[0] * Math.cos(q[1] - q[2]), y: 0.5 * q[0] * Math.sin(q[1] - q[2]) };
      }),
      amps: { a: Ia, b: Ib, c: Ic },
      Fm: Fm,
      polePairs: p,
      peakSum: peakSum,
      peakA: peakA,
      wt: wt,
      caseId: c.id
    };
  }

  /** Instantaneous limb fluxes of a three-limb core-type transformer:
   *  Φk = Φm·sin(ωt − k·120°), k = 0/1/2 for A/B/C (ΣΦ = 0).
   *  Sign convention: positive = upward in the limb. */
  function transformerLimbs(wt, amp) {
    const A = amp === undefined ? 1 : amp;
    const fa = A * Math.sin(wt);
    const fb = A * Math.sin(wt - 120 * DEG);
    const fc = A * Math.sin(wt - 240 * DEG);
    return { fa: fa, fb: fb, fc: fc, sum: fa + fb + fc };
  }

  /** Limb + yoke fluxes by flux continuity (main flux closes only in the iron).
   *  Yoke sign convention: positive = +x (left → right, A side → C side).
   *  upper A–B = +Φa, upper B–C = −Φc; lower A–B = −Φa, lower B–C = +Φc;
   *  middle limb Φb = −(Φa + Φc) meets at the junction of the two segments. */
  function transformerCoreFlux(wt, amp) {
    const lf = transformerLimbs(wt, amp);
    lf.yoke = {
      upperAB: lf.fa,
      upperBC: -lf.fc,
      lowerAB: -lf.fa,
      lowerBC: lf.fc
    };
    return lf;
  }

  /** DC air-gap B(θ) ≈ Bm cosθ − Ba sinθ (armature reaction on q-axis). */
  function dcAirGap(thetaList, Bm, Ba) {
    const n = thetaList.length;
    const B = new Float32Array(n);
    for (let i = 0; i < n; i += 1) {
      const th = thetaList[i];
      B[i] = Bm * Math.cos(th) - Ba * Math.sin(th);
    }
    return B;
  }

  /** Neutral-axis shift (rad) growing with armature reaction ratio. */
  function neutralShift(Bm, Ba) {
    if (Math.abs(Bm) < 1e-6) return 0;
    return Math.atan2(Ba, Bm) * 0.85;
  }

  function makeThetaGrid(count) {
    const n = count || 72;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i += 1) out[i] = (i / n) * TWO_PI;
    return out;
  }

  ML.Mmf3 = {
    DEG: DEG,
    CASES: CASES,
    AXIS: AXIS,
    sample: sample,
    transformerLimbs: transformerLimbs,
    transformerCoreFlux: transformerCoreFlux,
    dcAirGap: dcAirGap,
    neutralShift: neutralShift,
    makeThetaGrid: makeThetaGrid,
    wrapPi: wrapPi,
    caseList: function () {
      return ['balanced', 'phaseA', 'phaseB', 'phaseC', 'openB', 'unbalance', 'reverseSeq'].map(function (id) {
        return CASES[id];
      });
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
