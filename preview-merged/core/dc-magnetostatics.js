/* MotorLab — two-dimensional DC-machine magnetostatics (teaching model).
 *
 * Solves  -div(nu grad A_x) = J_x  on a half-plane polar finite-volume grid
 * (v >= 0).  The main-field potential is odd across v=0 (A=0); the armature
 * potential is even (zero normal derivative).  Both use A=0 at the far outer
 * boundary.  Their respective mirrors recover the full cross-section.
 * The vector potential is along +x,
 * B_u = dA/dv, B_v = -dA/du (u = local +Y, v = local +Z).
 *
 * This is a finite-volume / Maxwell-style magnetostatic approximation, NOT an
 * Ansys Maxwell result.  The iron is linear high-mu unless a caller supplies a
 * different ironMuR; the field values are tied to the teaching geometry and
 * ampere-turn calibration documented in DECISIONS.md.
 *
 * Pure JS, no DOM, no workers, no external API.  Can be loaded in Node VM.
 */
(function (global) {
  'use strict';

  const ML = global.MotorLab = global.MotorLab || {};
  const MU0 = 4 * Math.PI * 1e-7;
  const L0 = 0.1;                 /* model length unit -> metre (0.78 = 78 mm) */
  const TWO_PI = Math.PI * 2;

  const DEFAULTS = {
    ironMuR: 800,
    steelMuR: 800,
    /* Teaching calibration: deliberately kept low enough that the explicit
     * 0.05 pole-body-to-yoke mounting gap does not drive the linear iron into
     * absurd multi-tesla values at the default operating point.  This is not a
     * manufacturer's ampere-turn rating. */
    fieldCoilNI: 1100,            /* ampere-turns per pole side at fieldIfRef */
    fieldIfRef: 1.1,
    armSlotNI: 86,                /* ampere-turns per armature slot at armIaRef */
    armIaRef: 180,
    grid: {
      nr: 192,
      nt: 144,                    /* half plane: theta in [0, pi] */
      outerRadius: 2.2,
      innerRadius: 0.01
    },
    pcg: { tol: 2e-7, maxIterations: 1600 },
    display: { size: 256, radius: 1.70 }
  };

  function num(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }
  function clamp(value, lo, hi) {
    return value < lo ? lo : (value > hi ? hi : value);
  }
  function wrapPi(a) {
    let x = a % TWO_PI;
    if (x > Math.PI) x -= TWO_PI;
    if (x < -Math.PI) x += TWO_PI;
    return x;
  }
  function wrapTwoPi(a) {
    let x = a % TWO_PI;
    if (x < 0) x += TWO_PI;
    return x;
  }
  function catmull(a, b, t) {
    return a + (b - a) * t;
  }

  /* ------------------------------------------------------------------ *
   * Geometry
   * ------------------------------------------------------------------ */

  const GEOMETRY_DEFAULTS = {
    coreR: 0.78,
    shaftR: 0.17,
    slotCount: 18,
    slotR: 0.79,
    slotRadial: 0.05,
    slotTangential: 0.13,
    toothPhase: Math.PI / 18,
    windingR: 0.815,
    windingRadial: 0.075,
    windingTangential: 0.105,
    rotorEnvelope: 0.854115,
    poleShoeInner: 0.876115,
    poleShoeOuter: 1.03,
    poleHalfArc: 0.54,
    poleU: 1.16,
    poleHeight: 0.44,
    poleWidth: 0.80,
    interpoleV: 1.13,
    interpoleHeight: 0.56,
    interpoleDepth: 0.50,
    interpoleHalfArc: 0.38,
    yokeInner: 1.43,
    yokeOuter: 1.55
  };

  function normalizeGeometry(input) {
    const g = Object.assign({}, GEOMETRY_DEFAULTS, input || {});
    g.slotCount = Math.max(2, Math.round(num(g.slotCount, 18)));
    g.coreR = Math.max(0.02, num(g.coreR, GEOMETRY_DEFAULTS.coreR));
    g.shaftR = clamp(num(g.shaftR, GEOMETRY_DEFAULTS.shaftR), 0.002, g.coreR);
    g.poleShoeInner = Math.max(g.rotorEnvelope, num(g.poleShoeInner, GEOMETRY_DEFAULTS.poleShoeInner));
    g.poleShoeOuter = Math.max(g.poleShoeInner + 0.001, num(g.poleShoeOuter, GEOMETRY_DEFAULTS.poleShoeOuter));
    g.yokeInner = Math.max(g.poleShoeOuter, num(g.yokeInner, GEOMETRY_DEFAULTS.yokeInner));
    g.yokeOuter = Math.max(g.yokeInner + 0.001, num(g.yokeOuter, GEOMETRY_DEFAULTS.yokeOuter));
    g.rotorEnvelope = Math.max(g.coreR, num(g.rotorEnvelope, GEOMETRY_DEFAULTS.rotorEnvelope));
    g.toothPhase = num(g.toothPhase, Math.PI / g.slotCount);
    return g;
  }

  function inRotatedRect(u, v, angle, radialCentre, radialSize, tangentialSize) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const du = u - c * radialCentre;
    const dv = v - s * radialCentre;
    const rx = du * c + dv * s;
    const ry = -du * s + dv * c;
    return Math.abs(rx) <= radialSize * 0.5 && Math.abs(ry) <= tangentialSize * 0.5;
  }

  function inMainShoe(g, u, v) {
    const r = Math.hypot(u, v);
    if (r < g.poleShoeInner || r > g.poleShoeOuter) return false;
    const th = Math.atan2(v, u);
    const dPlus = Math.abs(wrapPi(th));
    const dMinus = Math.abs(wrapPi(th - Math.PI));
    return dPlus <= g.poleHalfArc || dMinus <= g.poleHalfArc;
  }

  function inInterpoleShoe(g, u, v) {
    const r = Math.hypot(u, v);
    if (r < g.poleShoeInner || r > g.poleShoeOuter) return false;
    const th = Math.atan2(v, u);
    const dPlus = Math.abs(wrapPi(th - Math.PI * 0.5));
    const dMinus = Math.abs(wrapPi(th + Math.PI * 0.5));
    return dPlus <= g.interpoleHalfArc || dMinus <= g.interpoleHalfArc;
  }

  function inMainPoleBody(g, u, v) {
    if (Math.abs(v) > g.poleWidth * 0.5) return false;
    return Math.abs(Math.abs(u) - g.poleU) <= g.poleHeight * 0.5;
  }

  function inInterpoleBody(g, u, v) {
    if (Math.abs(u) > g.interpoleHeight * 0.5) return false;
    return Math.abs(Math.abs(v) - g.interpoleV) <= g.interpoleDepth * 0.5;
  }

  function materialAt(g, u, v) {
    const r = Math.hypot(u, v);
    if (r <= g.shaftR) return 'shaft';
    const n = g.slotCount;
    const step = TWO_PI / n;
    for (let k = 0; k < n; k += 1) {
      if (inRotatedRect(u, v, k * step, g.windingR, g.windingRadial, g.windingTangential)) return 'copper';
    }
    for (let k = 0; k < n; k += 1) {
      if (inRotatedRect(u, v, k * step + g.toothPhase, g.slotR, g.slotRadial, g.slotTangential)) return 'tooth';
    }
    if (r <= g.coreR) return 'core';
    if (inMainShoe(g, u, v)) return 'shoe';
    if (inMainPoleBody(g, u, v)) return 'pole';
    if (inInterpoleShoe(g, u, v)) return 'interpoleShoe';
    if (inInterpoleBody(g, u, v)) return 'interpole';
    if (r >= g.yokeInner && r <= g.yokeOuter) return 'yoke';
    return 'air';
  }

  const MAT_KEYS = ['air', 'copper', 'core', 'tooth', 'shaft', 'shoe', 'pole', 'interpoleShoe', 'interpole', 'yoke'];
  const MAT_INDEX = {};
  MAT_KEYS.forEach(function (key, index) { MAT_INDEX[key] = index; });

  function muOf(cat, ironMuR, steelMuR) {
    if (cat === 'air' || cat === 'copper') return 1;
    if (cat === 'shaft') return steelMuR;
    return ironMuR;
  }

  /* ------------------------------------------------------------------ *
   * Sources
   * ------------------------------------------------------------------ */

  function mainCoilSideGeometry(g) {
    const thickness = Math.max(0.06, g.poleWidth * 0.14);
    const gap = Math.max(0.008, g.poleWidth * 0.02);
    return {
      uCentre: g.poleU,
      height: g.poleHeight,
      thickness: thickness,
      gap: gap,
      vCentre: g.poleWidth * 0.5 + gap + thickness * 0.5
    };
  }

  function armatureConductorArea(g) {
    return g.windingRadial * g.windingTangential;
  }

  function mainSourceAt(g, u, v, coilNI) {
    if (!coilNI) return 0;
    const s = mainCoilSideGeometry(g);
    const area = s.height * s.thickness * L0 * L0;
    const J = coilNI / area;
    /* v>0 side is Jx < 0, v<0 side is Jx > 0.  The half-domain solve only
     * sees v>0, but the full source pattern is used for diagnostics. */
    if (v >= 0) {
      if (v >= s.vCentre - s.thickness * 0.5 && v <= s.vCentre + s.thickness * 0.5 &&
          Math.abs(Math.abs(u) - s.uCentre) <= s.height * 0.5) return -J;
    } else {
      const av = -v;
      if (av >= s.vCentre - s.thickness * 0.5 && av <= s.vCentre + s.thickness * 0.5 &&
          Math.abs(Math.abs(u) - s.uCentre) <= s.height * 0.5) return J;
    }
    return 0;
  }

  function armatureSourceAt(g, u, v, slotNI) {
    if (!slotNI) return 0;
    const n = g.slotCount;
    const step = TWO_PI / n;
    const area = armatureConductorArea(g) * L0 * L0;
    const J = slotNI / area;
    for (let k = 0; k < n; k += 1) {
      const a = k * step;
      if (inRotatedRect(u, v, a, g.windingR, g.windingRadial, g.windingTangential)) {
        const c = Math.cos(a);
        if (Math.abs(c) < 1e-9) return 0;
        return c > 0 ? -J : J;
      }
    }
    return 0;
  }

  /* ------------------------------------------------------------------ *
   * Small bilinear sampler on the half-plane polar solution
   * ------------------------------------------------------------------ */

  function createHalfSampler(grid, values, symmetry) {
    const nr = grid.nr;
    const nt = grid.nt;
    const dth = grid.dth;
    const rCell = grid.rCell;
    const halfDth = dth * 0.5;
    const dirichlet = symmetry !== 'neumann';
    function angularNode(i, theta) {
      const base = i * nt;
      if (dirichlet) {
        if (theta <= 0 || theta >= Math.PI) return 0;
        if (theta < halfDth) return values[base] * (theta / halfDth);
        if (theta > Math.PI - halfDth) return values[base + nt - 1] * ((Math.PI - theta) / halfDth);
      } else {
        /* Even symmetry: dA/dtheta = 0 at v=0, so the boundary value equals
         * the first/last cell-centre value. */
        if (theta <= halfDth) return values[base];
        if (theta >= Math.PI - halfDth) return values[base + nt - 1];
      }
      const fj = theta / dth - 0.5;
      let j0 = Math.floor(fj);
      if (j0 < 0) j0 = 0;
      if (j0 > nt - 2) j0 = nt - 2;
      const tj = fj - j0;
      return values[base + j0] + (values[base + j0 + 1] - values[base + j0]) * tj;
    }
    function radialIndex(r) {
      if (r <= rCell[0]) return 0;
      if (r >= rCell[nr - 1]) return nr - 1;
      let lo = 0;
      let hi = nr - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (rCell[mid] <= r) lo = mid;
        else hi = mid;
      }
      return lo;
    }
    function sample(r, theta) {
      const rt = r < 0 ? -r : r;
      let th = theta;
      if (th < 0) th = -th;
      if (th > Math.PI) th = TWO_PI - th;
      if (rt >= grid.rMax) return 0;
      if (rt <= rCell[0]) return angularNode(0, th);
      if (rt >= rCell[nr - 1]) return angularNode(nr - 1, th);
      const i0 = radialIndex(rt);
      const i1 = Math.min(nr - 1, i0 + 1);
      const ti = (rt - rCell[i0]) / Math.max(1e-12, rCell[i1] - rCell[i0]);
      const a0 = angularNode(i0, th);
      const a1 = angularNode(i1, th);
      return a0 + (a1 - a0) * ti;
    }
    return sample;
  }

  /* ------------------------------------------------------------------ *
   * PCG (matrix-free, diagonal preconditioner)
   * ------------------------------------------------------------------ */

  function createPcg(n, matvec, diag, b, tol, maxIterations) {
    const x = new Float64Array(n);
    const r = new Float64Array(n);
    const z = new Float64Array(n);
    const p = new Float64Array(n);
    const ap = new Float64Array(n);
    let bnorm2 = 0;
    for (let i = 0; i < n; i += 1) {
      const bi = b[i];
      r[i] = bi;
      bnorm2 += bi * bi;
    }
    const bnorm = Math.sqrt(bnorm2);
    let rz = 0;
    for (let i = 0; i < n; i += 1) {
      const d = diag[i] > 0 ? diag[i] : 1;
      z[i] = r[i] / d;
      p[i] = z[i];
      rz += r[i] * z[i];
    }
    let iterations = 0;
    let residualNorm = bnorm;
    let relativeResidual = bnorm > 0 ? 1 : 0;
    let done = bnorm === 0;
    let finite = true;
    let lastReason = done ? 'zero-source' : 'running';

    function step(limit) {
      let count = 0;
      while (!done && count < limit && iterations < maxIterations) {
        matvec(p, ap);
        let pap = 0;
        for (let i = 0; i < n; i += 1) pap += p[i] * ap[i];
        if (!(pap > 0) || !Number.isFinite(pap)) {
          finite = false;
          lastReason = 'breakdown';
          done = true;
          break;
        }
        const alpha = rz / pap;
        let r2 = 0;
        for (let i = 0; i < n; i += 1) {
          x[i] += alpha * p[i];
          r[i] -= alpha * ap[i];
          r2 += r[i] * r[i];
        }
        iterations += 1;
        count += 1;
        residualNorm = Math.sqrt(r2);
        relativeResidual = bnorm > 0 ? residualNorm / bnorm : 0;
        if (!Number.isFinite(relativeResidual)) {
          finite = false;
          lastReason = 'non-finite';
          done = true;
          break;
        }
        if (relativeResidual <= tol) {
          done = true;
          lastReason = 'converged';
          break;
        }
        if (iterations >= maxIterations) {
          done = true;
          lastReason = 'iteration-limit';
          break;
        }
        let rzNew = 0;
        for (let i = 0; i < n; i += 1) {
          const d = diag[i] > 0 ? diag[i] : 1;
          z[i] = r[i] / d;
          rzNew += r[i] * z[i];
        }
        if (!(rzNew > 0) || !Number.isFinite(rzNew)) {
          finite = false;
          lastReason = 'breakdown';
          done = true;
          break;
        }
        const beta = rzNew / rz;
        for (let i = 0; i < n; i += 1) p[i] = z[i] + beta * p[i];
        rz = rzNew;
      }
      if (!done && iterations >= maxIterations) {
        done = true;
        lastReason = 'iteration-limit';
      }
      return {
        done: done,
        iterations: iterations,
        residualNorm: residualNorm,
        relativeResidual: relativeResidual,
        finite: finite,
        reason: lastReason
      };
    }

    return {
      step: step,
      x: x,
      isDone: function () { return done; },
      state: function () {
        return {
          done: done,
          iterations: iterations,
          residualNorm: residualNorm,
          relativeResidual: relativeResidual,
          finite: finite,
          reason: lastReason
        };
      }
    };
  }

  /* ------------------------------------------------------------------ *
   * Solver
   * ------------------------------------------------------------------ */

  /* Radial mesh: deliberately clustered through the winding/envelope and the
   * real magnetic air gap, and through the yoke.  The mechanical 0.022 copper
   * clearance is not the magnetic gap; the tooth-tip-to-shoe gap is > 0.06
   * model units, and the mesh resolves all of it. */
  function buildRadialMesh(geometry, rMin, rMax, refine) {
    const scale = Math.max(0.55, Math.min(3.2, num(refine, 1)));
    const breaks = [
      rMin,
      geometry.shaftR,
      Math.max(geometry.shaftR, 0.70),
      Math.max(0.70, geometry.slotR - geometry.slotRadial * 0.5),
      geometry.coreR,
      geometry.windingR - geometry.windingRadial * 0.5,
      geometry.rotorEnvelope,
      geometry.poleShoeInner,
      geometry.poleShoeOuter,
      geometry.poleU,
      geometry.yokeInner,
      geometry.yokeOuter,
      Math.max(geometry.yokeOuter, 1.60),
      rMax
    ];
    const unique = [];
    for (let i = 0; i < breaks.length; i += 1) {
      const r = breaks[i];
      if (r > rMin + 1e-9 && r < rMax - 1e-9) unique.push(r);
    }
    unique.sort(function (a, b) { return a - b; });
    const faces = [rMin];
    function targetH(a, b) {
      const m = 0.5 * (a + b);
      if (m < geometry.shaftR) return 0.030 * scale;
      if (m < 0.70) return 0.026 * scale;
      if (m < 0.765) return 0.009 * scale;
      if (m < geometry.rotorEnvelope) return 0.0035 * scale;
      if (m < geometry.poleShoeOuter) return 0.0040 * scale;
      if (m < geometry.yokeInner) return 0.010 * scale;
      if (m < geometry.yokeOuter) return 0.0055 * scale;
      if (m < 1.62) return 0.012 * scale;
      return 0.030 * scale;
    }
    let a = rMin;
    for (let q = 0; q < unique.length; q += 1) {
      const b = unique[q];
      if (b <= a + 1e-9) continue;
      const h = targetH(a, b);
      const n = Math.max(1, Math.ceil((b - a) / h));
      for (let k = 1; k <= n; k += 1) faces.push(a + (b - a) * k / n);
      a = b;
    }
    if (a < rMax - 1e-9) {
      const h = targetH(a, rMax);
      const n = Math.max(1, Math.ceil((rMax - a) / h));
      for (let k = 1; k <= n; k += 1) faces.push(a + (rMax - a) * k / n);
    }
    faces[faces.length - 1] = rMax;
    const nr = faces.length - 1;
    const rCell = new Float64Array(nr);
    const drCell = new Float64Array(nr);
    for (let i = 0; i < nr; i += 1) {
      drCell[i] = faces[i + 1] - faces[i];
      rCell[i] = 0.5 * (faces[i] + faces[i + 1]);
    }
    return { faces: faces, nr: nr, rCell: rCell, drCell: drCell, scale: scale };
  }

  /* Series face coefficient for -div(nu grad A)=J.  The two half-cells are
   * two reluctances in series, so the correct face nu is
   *   nu_f = (dA+dB) / (dA/nuA + dB/nuB).
   * With dA=dB this is 2 nuA nuB/(nuA+nuB), the harmonic mean of nu (not of
   * mu).  Continuity of nu times the normal derivative of A gives tangential
   * H continuity; the continuous tangential derivative of A gives normal B
   * continuity across a piecewise-material face. */
  function faceNu(nuA, nuB, dA, dB) {
    return (dA + dB) / (dA / nuA + dB / nuB);
  }

  function createSolver(options) {
    const o = options || {};
    const geometry = normalizeGeometry(o.geometry);
    const ironMuR = Math.max(1, num(o.ironMuR, DEFAULTS.ironMuR));
    const steelMuR = Math.max(1, num(o.steelMuR, DEFAULTS.steelMuR));
    const gridOpts = Object.assign({}, DEFAULTS.grid, o.grid || {});
    const rMax = Math.max(geometry.yokeOuter + 0.15, num(gridOpts.outerRadius, DEFAULTS.grid.outerRadius));
    const rMin = Math.max(0.002, num(gridOpts.innerRadius, DEFAULTS.grid.innerRadius));
    const refine = gridOpts.refine !== undefined ? gridOpts.refine :
      (gridOpts.nr ? Math.max(0.55, 192 / Math.max(24, gridOpts.nr)) : 1);
    const radial = buildRadialMesh(geometry, rMin, rMax, refine);
    const nr = radial.nr;
    const nt = Math.max(24, Math.min(512, Math.round(gridOpts.nt)));
    const rFace = radial.faces;
    const rCell = radial.rCell;
    const drCell = radial.drCell;
    const dth = Math.PI / nt;
    const cellCount = nr * nt;
    let drMin = Infinity;
    let drMax = 0;
    for (let i = 0; i < nr; i += 1) {
      if (drCell[i] < drMin) drMin = drCell[i];
      if (drCell[i] > drMax) drMax = drCell[i];
    }
    function cellsBetween(a, b) {
      let n = 0;
      for (let i = 0; i < nr; i += 1) {
        if (rCell[i] >= a - 1e-9 && rCell[i] <= b + 1e-9) n += 1;
      }
      return n;
    }
    const gapCellCount = cellsBetween(geometry.windingR + geometry.windingRadial * 0.5, geometry.poleShoeInner);
    const mechanicalGapCellCount = cellsBetween(geometry.rotorEnvelope, geometry.poleShoeInner);

    const fieldIfRef = Math.max(1e-6, num(o.fieldIfRef, DEFAULTS.fieldIfRef));
    const armIaRef = Math.max(1e-6, num(o.armIaRef, DEFAULTS.armIaRef));
    const fieldCoilNI = num(o.fieldCoilNI, DEFAULTS.fieldCoilNI);
    const armSlotNI = num(o.armSlotNI, DEFAULTS.armSlotNI);

    const grid = {
      nr: nr, nt: nt, dth: dth, rMin: rMin, rMax: rMax,
      rFace: rFace, rCell: rCell, drCell: drCell,
      drMin: drMin, drMax: drMax, radialRefine: radial.scale,
      innerRadius: rMin, outerRadius: rMax, cells: cellCount,
      halfPlane: true,
      radialMesh: 'nonuniform, clustered at 0.70-0.90 and 1.38-1.56; ' + gapCellCount + ' radial cells through the magnetic gap',
      boundary: 'main A=0 on theta=0,pi and r=rMax; armature Neumann on theta=0,pi; dA/dr=0 at rMin',
      metric: 'u=r cos(theta), v=r sin(theta); u=+Y, v=+Z, A along +x'
    };

    let built = false;
    let materialIndex = null;
    let muR = null;
    let nu = null;
    let counts = null;
    let cR = null;
    let cT = null;
    let boundaryTheta0 = null;
    let boundaryThetaPi = null;
    let boundaryOuter = null;
    let diagField = null;
    let diagArm = null;
    let rhsField = null;
    let rhsArm = null;
    let sourceStats = null;
    let fieldPcg = null;
    let armPcg = null;
    let fieldA = null;
    let armA = null;
    let ready = false;
    let gapReference = null;
    let buildTime = 0;
    let displayAirMask = null;
    let displayAirMaskKey = null;

    function cellCentre(i, j) {
      const r = rCell[i];
      const th = dth * (j + 0.5);
      return { r: r, theta: th, u: r * Math.cos(th), v: r * Math.sin(th) };
    }

    function build() {
      if (built) return;
      const t0 = Date.now();
      materialIndex = new Uint8Array(cellCount);
      muR = new Float64Array(cellCount);
      nu = new Float64Array(cellCount);
      counts = {};
      MAT_KEYS.forEach(function (key) { counts[key] = 0; });

      for (let i = 0; i < nr; i += 1) {
        for (let j = 0; j < nt; j += 1) {
          const c = cellCentre(i, j);
          const cat = materialAt(geometry, c.u, c.v);
          const idx = i * nt + j;
          const m = muOf(cat, ironMuR, steelMuR);
          materialIndex[idx] = MAT_INDEX[cat];
          muR[idx] = m;
          nu[idx] = 1 / (MU0 * m);
          counts[cat] += 1;
        }
      }

      cR = new Float64Array((nr - 1) * nt);
      for (let i = 0; i < nr - 1; i += 1) {
        const rf = rFace[i + 1];
        const area = rf * dth * L0;         /* metric face length, unit depth */
        const dA = (rFace[i + 1] - rCell[i]) * L0;
        const dB = (rCell[i + 1] - rFace[i + 1]) * L0;
        const dist = (rCell[i + 1] - rCell[i]) * L0;
        for (let j = 0; j < nt; j += 1) {
          const a = i * nt + j;
          const b = (i + 1) * nt + j;
          const nf = faceNu(nu[a], nu[b], dA, dB);
          cR[i * nt + j] = nf * area / dist;
        }
      }

      cT = new Float64Array(nr * nt);
      boundaryTheta0 = new Float64Array(nr);
      boundaryThetaPi = new Float64Array(nr);
      boundaryOuter = new Float64Array(nt);
      for (let i = 0; i < nr; i += 1) {
        const r = rCell[i];
        const rArea = drCell[i] * L0;
        const tand = r * dth * L0;
        boundaryTheta0[i] = nu[i * nt] * rArea / (tand * 0.5);
        boundaryThetaPi[i] = nu[i * nt + nt - 1] * rArea / (tand * 0.5);
        for (let j = 0; j < nt - 1; j += 1) {
          const a = i * nt + j;
          const b = a + 1;
          const nf = faceNu(nu[a], nu[b], tand * 0.5, tand * 0.5);
          cT[a] = nf * rArea / tand;
        }
      }
      for (let j = 0; j < nt; j += 1) {
        const rf = rMax;
        const area = rf * dth * L0;
        boundaryOuter[j] = nu[(nr - 1) * nt + j] * area / (drCell[nr - 1] * L0 * 0.5);
      }

      diagField = new Float64Array(cellCount);
      diagArm = new Float64Array(cellCount);
      for (let i = 0; i < nr; i += 1) {
        for (let j = 0; j < nt; j += 1) {
          const idx = i * nt + j;
          let d = 0;
          if (i > 0) d += cR[(i - 1) * nt + j];
          if (i < nr - 1) d += cR[i * nt + j];
          if (j > 0) d += cT[idx - 1];
          if (j < nt - 1) d += cT[idx];
          if (i === nr - 1) d += boundaryOuter[j];
          /* Main field: odd symmetry -> A=0 on the symmetry plane.
           * Armature: even symmetry -> natural Neumann (no face) there. */
          diagArm[idx] = d;
          if (j === 0) d += boundaryTheta0[i];
          if (j === nt - 1) d += boundaryThetaPi[i];
          diagField[idx] = d;
        }
      }

      rhsField = new Float64Array(cellCount);
      rhsArm = new Float64Array(cellCount);
      let fieldAbsHalf = 0;
      let armAbsHalf = 0;
      let fieldNetHalf = 0;
      let armNetHalf = 0;
      for (let i = 0; i < nr; i += 1) {
        const r = rCell[i];
        const vol = r * drCell[i] * dth * L0 * L0;
        for (let j = 0; j < nt; j += 1) {
          const th = dth * (j + 0.5);
          const u = r * Math.cos(th);
          const v = r * Math.sin(th);
          const idx = i * nt + j;
          const jf = mainSourceAt(geometry, u, v, fieldCoilNI);
          const ja = armatureSourceAt(geometry, u, v, armSlotNI);
          rhsField[idx] = jf * vol;
          rhsArm[idx] = ja * vol;
          fieldAbsHalf += Math.abs(jf) * vol;
          armAbsHalf += Math.abs(ja) * vol;
          fieldNetHalf += jf * vol;
          armNetHalf += ja * vol;
        }
      }

      const mainSide = mainCoilSideGeometry(geometry);
      const coilSideArea = mainSide.height * mainSide.thickness * L0 * L0;
      const condArea = armatureConductorArea(geometry) * L0 * L0;
      sourceStats = {
        fieldCoilNI: fieldCoilNI,
        fieldIfRef: fieldIfRef,
        fieldTotalMMF: 2 * fieldCoilNI,
        fieldCoilSideArea: coilSideArea,
        fieldCurrentDensity: fieldCoilNI / coilSideArea,
        armSlotNI: armSlotNI,
        armIaRef: armIaRef,
        armConductorArea: condArea,
        armCurrentDensity: armSlotNI / condArea,
        halfFieldAbsCurrent: fieldAbsHalf,
        halfFieldNetCurrent: fieldNetHalf,
        halfArmAbsCurrent: armAbsHalf,
        halfArmNetCurrent: armNetHalf,
        fullFieldAbsCurrent: 2 * fieldAbsHalf,
        fullFieldNetCurrent: 0,
        fullArmAbsCurrent: 2 * armAbsHalf,
        fullArmNetCurrent: 0,
        note: '2D half-plane source currents; full values include the odd/even mirror. Teaching NI calibration, not a nameplate rating.'
      };

      built = true;
      buildTime = Date.now() - t0;
    }

    function makeMatvec(diagonal) {
      return function matvec(x, out) {
        for (let i = 0; i < nr; i += 1) {
          const row = i * nt;
          for (let j = 0; j < nt; j += 1) {
            const idx = row + j;
            let v = diagonal[idx] * x[idx];
            if (i > 0) v -= cR[(i - 1) * nt + j] * x[idx - nt];
            if (i < nr - 1) v -= cR[idx] * x[idx + nt];
            if (j > 0) v -= cT[idx - 1] * x[idx - 1];
            if (j < nt - 1) v -= cT[idx] * x[idx + 1];
            out[idx] = v;
          }
        }
      };
    }

    function startFieldPcg() {
      fieldPcg = createPcg(cellCount, makeMatvec(diagField), diagField, rhsField,
        num(o.pcg && o.pcg.tol, DEFAULTS.pcg.tol),
        num(o.pcg && o.pcg.maxIterations, DEFAULTS.pcg.maxIterations));
    }
    function startArmPcg() {
      armPcg = createPcg(cellCount, makeMatvec(diagArm), diagArm, rhsArm,
        num(o.pcg && o.pcg.tol, DEFAULTS.pcg.tol),
        num(o.pcg && o.pcg.maxIterations, DEFAULTS.pcg.maxIterations));
    }

    function advance(iterationsPerCall) {
      build();
      const budget = Math.max(1, Math.round(iterationsPerCall || 1));
      if (!fieldPcg) startFieldPcg();
      if (!fieldPcg.isDone()) {
        fieldPcg.step(budget);
        return {
          done: false, phase: 'field', ready: false,
          iterations: fieldPcg.state().iterations,
          residual: fieldPcg.state().relativeResidual,
          progress: 0.5 * Math.min(1, fieldPcg.state().iterations /
            Math.max(1, num(o.pcg && o.pcg.maxIterations, DEFAULTS.pcg.maxIterations)))
        };
      }
      if (!fieldA) fieldA = fieldPcg.x;
      if (!armPcg) startArmPcg();
      if (!armPcg.isDone()) {
        armPcg.step(budget);
        return {
          done: false, phase: 'armature', ready: false,
          iterations: armPcg.state().iterations,
          residual: armPcg.state().relativeResidual,
          progress: 0.5 + 0.5 * Math.min(1, armPcg.state().iterations /
            Math.max(1, num(o.pcg && o.pcg.maxIterations, DEFAULTS.pcg.maxIterations)))
        };
      }
      if (!armA) armA = armPcg.x;
      if (!gapReference) gapReference = computeGapReference();
      ready = true;
      return { done: true, phase: 'ready', ready: true, progress: 1 };
    }

    function solveSync() {
      build();
      let guard = 0;
      while (!ready && guard < 200000) {
        advance(64);
        guard += 1;
      }
      if (!ready) throw new Error('DC magnetostatics did not finish');
      return api;
    }

    function pcgState(pcg) {
      if (!pcg) return null;
      const s = pcg.state();
      return {
        done: s.done,
        iterations: s.iterations,
        residualNorm: s.residualNorm,
        relativeResidual: s.relativeResidual,
        finite: s.finite,
        reason: s.reason
      };
    }

    function combinedHalfA(mainScale, armScale) {
      const ms = Number.isFinite(mainScale) ? mainScale : 0;
      const as = Number.isFinite(armScale) ? armScale : 0;
      const out = new Float64Array(cellCount);
      for (let i = 0; i < cellCount; i += 1) out[i] = ms * fieldA[i] + as * armA[i];
      return out;
    }

    function combinedRhs(mainScale, armScale) {
      const out = new Float64Array(cellCount);
      for (let i = 0; i < cellCount; i += 1) out[i] = mainScale * rhsField[i] + armScale * rhsArm[i];
      return out;
    }

    function sampleHalfA(values, r, theta, symmetry) {
      return createHalfSampler(grid, values, symmetry)(r, theta);
    }

    function halfBAt(values, r, theta, symmetry) {
      /* B from the polar-grid A with central differences in (r, theta).
       * Each basis uses its own symmetry ghost: Dirichlet A=0 (main) or
       * Neumann dA/dtheta=0 (armature) on v=0. */
      let ri = 0;
      while (ri < nr - 2 && rCell[ri + 1] < r) ri += 1;
      const localDr = drCell[ri];
      const epsR = Math.max(1e-4, localDr * 0.35);
      const epsT = dth * 0.5;
      const rp = Math.min(rMax - 1e-9, r + epsR);
      const rm = Math.max(rMin + 1e-9, r - epsR);
      const tp = Math.min(Math.PI - 1e-9, theta + epsT);
      const tm = Math.max(0, theta - epsT);
      const dTheta = Math.max(1e-9, tp - tm);
      const dR = Math.max(1e-9, rp - rm);
      const ap = sampleHalfA(values, r, tp, symmetry);
      const am = sampleHalfA(values, r, tm, symmetry);
      const rpA = sampleHalfA(values, rp, theta, symmetry);
      const rmA = sampleHalfA(values, rm, theta, symmetry);
      const br = (ap - am) / (dTheta * r * L0);
      const bt = -(rpA - rmA) / (dR * L0);
      const c = Math.cos(theta);
      const s = Math.sin(theta);
      return {
        br: br,
        bt: bt,
        bu: br * c - bt * s,
        bv: br * s + bt * c
      };
    }

    function computeGapReference() {
      const gapR = 0.5 * (geometry.rotorEnvelope + geometry.poleShoeInner);
      const N = 720;
      const theta = new Float64Array(N);
      const brField = new Float64Array(N);
      const brArm = new Float64Array(N);
      for (let k = 0; k < N; k += 1) {
        const t = k * TWO_PI / N;
        theta[k] = t;
        const th = t <= Math.PI ? t : TWO_PI - t;
        const bf = halfBAt(fieldA, gapR, th, 'dirichlet');
        const ba = halfBAt(armA, gapR, th, 'neumann');
        brField[k] = bf.br;                 /* main: Br even in v */
        brArm[k] = t <= Math.PI ? ba.br : -ba.br; /* armature: Br odd in v */
      }
      return {
        radius: gapR,
        theta: theta,
        brFieldRef: brField,
        brArmRef: brArm,
        N: N
      };
    }

    function gapWaveform(mainScale, armScale) {
      const ref = gapReference;
      const N = ref.N;
      const br = new Float64Array(N);
      const brMain = new Float64Array(N);
      for (let k = 0; k < N; k += 1) {
        brMain[k] = mainScale * ref.brFieldRef[k];
        br[k] = brMain[k] + armScale * ref.brArmRef[k];
      }
      return { theta: ref.theta, br: br, brMain: brMain, radius: ref.radius, N: N };
    }

    function harmonicProjection(theta, br) {
      let bu = 0;
      let bv = 0;
      let peak = 0;
      const N = theta.length;
      for (let k = 0; k < N; k += 1) {
        const t = theta[k];
        const v = br[k];
        bu += v * Math.cos(t);
        bv += v * Math.sin(t);
        if (Math.abs(v) > peak) peak = Math.abs(v);
      }
      bu *= 2 / N;
      bv *= 2 / N;
      return { bu: bu, bv: bv, peak: peak };
    }

    function findNeutral(theta, br, harmonic) {
      /* The open interpolar region has a genuinely small radial field, so raw
       * zero crossings can be shallow or multiple.  The physical neutral is
       * obtained from the first-harmonic zero of the solved gap B; if a raw
       * B zero lies within a narrow window of it, that raw crossing refines it.
       * This is not the old hand-tuned atan shift: b1u/b1v come from the FV
       * solution itself. */
      const N = theta.length;
      const smooth = new Float64Array(N);
      const half = 4;
      for (let k = 0; k < N; k += 1) {
        let s = 0;
        let w = 0;
        for (let q = -half; q <= half; q += 1) {
          const kk = (k + q + N) % N;
          const ww = half + 1 - Math.abs(q);
          s += br[kk] * ww;
          w += ww;
        }
        smooth[k] = s / w;
      }
      const phase = Math.atan2(harmonic.bv, harmonic.bu);
      const harmonicZero = wrapPi(phase - Math.PI * 0.5);
      const raw = [];
      for (let k = 0; k < N; k += 1) {
        const k2 = (k + 1) % N;
        const a = smooth[k];
        const b = smooth[k2];
        if ((a <= 0 && b > 0) || (a >= 0 && b < 0)) {
          let t0 = theta[k];
          let t1 = theta[k2];
          if (t1 <= t0) t1 += TWO_PI;
          const frac = Math.abs(a) / Math.max(1e-12, Math.abs(a) + Math.abs(b));
          raw.push(wrapTwoPi(t0 + (t1 - t0) * frac));
        }
      }
      function nearestRaw(center) {
        let best = null;
        for (let k = 0; k < raw.length; k += 1) {
          let d = raw[k] - center;
          if (d > Math.PI) d -= TWO_PI;
          if (d < -Math.PI) d += TWO_PI;
          if (Math.abs(d) < 0.30 && (!best || Math.abs(d) < Math.abs(best.d))) {
            best = { angle: raw[k], d: d };
          }
        }
        return best;
      }
      const pair = [
        { target: Math.PI * 0.5, base: harmonicZero },
        { target: Math.PI * 1.5, base: wrapTwoPi(harmonicZero + Math.PI) }
      ].map(function (entry) {
        const near = nearestRaw(entry.base);
        const angle = near ? near.angle : wrapTwoPi(entry.base);
        let d = angle - entry.target;
        if (d > Math.PI) d -= TWO_PI;
        if (d < -Math.PI) d += TWO_PI;
        return {
          target: entry.target,
          angle: angle,
          deviation: d,
          source: near ? 'raw gap-B zero crossing' : 'first-harmonic zero of solved gap B'
        };
      });
      let shift = 0;
      for (let k = 0; k < pair.length; k += 1) shift += pair[k].deviation;
      shift = wrapPi(shift / pair.length);
      return {
        shift: shift,
        crossings: pair,
        method: pair.some(function (p) { return p.source.indexOf('raw') === 0; })
          ? 'raw gap-B zero where resolvable; first-harmonic zero otherwise'
          : 'first-harmonic zero of solved gap B (raw interpolar zero is broad)',
        rawCrossings: raw
      };
    }

    /* ------------------------------------------------------------------ *
     * Display grid, field lines, B map
     * ------------------------------------------------------------------ */

    function makeDisplayGrid(mainScale, armScale) {
      const size = Math.max(96, Math.min(320, Math.round(num(o.display && o.display.size, DEFAULTS.display.size))));
      const R = Math.max(geometry.yokeOuter + 0.05, num(o.display && o.display.radius, DEFAULTS.display.radius));
      const x0 = -R;
      const y0 = -R;
      const h = (2 * R) / (size - 1);
      const A = new Float64Array(size * size);
      const Bu = new Float64Array(size * size);
      const Bv = new Float64Array(size * size);
      const Bmag = new Float64Array(size * size);
      const fieldSampler = createHalfSampler(grid, fieldA, 'dirichlet');
      const armSampler = createHalfSampler(grid, armA, 'neumann');
      const ms = Number.isFinite(mainScale) ? mainScale : 0;
      const as = Number.isFinite(armScale) ? armScale : 0;
      for (let j = 0; j < size; j += 1) {
        const v = y0 + h * j;
        for (let i = 0; i < size; i += 1) {
          const u = x0 + h * i;
          const r = Math.hypot(u, v);
          const th = Math.abs(Math.atan2(v, u));
          const fh = fieldSampler(r, th);
          const ah = armSampler(r, th);
          /* main A is odd-v, armature A is even-v. */
          const af = v >= 0 ? fh : -fh;
          A[j * size + i] = ms * af + as * ah;
        }
      }
      function dAdu(i, j) {
        const row = j * size;
        if (i <= 0) return (A[row + 1] - A[row]) / h;
        if (i >= size - 1) return (A[row + size - 1] - A[row + size - 2]) / h;
        return (A[row + i + 1] - A[row + i - 1]) / (2 * h);
      }
      function dAdv(i, j) {
        const idx = j * size + i;
        if (j <= 0) return (A[idx + size] - A[idx]) / h;
        if (j >= size - 1) return (A[idx] - A[idx - size]) / h;
        return (A[idx + size] - A[idx - size]) / (2 * h);
      }
      let bmax = 0;
      for (let j = 0; j < size; j += 1) {
        for (let i = 0; i < size; i += 1) {
          const idx = j * size + i;
          const bu = dAdv(i, j) / L0;
          const bv = -dAdu(i, j) / L0;
          Bu[idx] = bu;
          Bv[idx] = bv;
          const m = Math.hypot(bu, bv);
          Bmag[idx] = m;
          if (m > bmax) bmax = m;
        }
      }
      return {
        size: size, x0: x0, y0: y0, h: h, R: R,
        A: A, Bu: Bu, Bv: Bv, Bmag: Bmag, bmax: bmax
      };
    }

    function displayAirMaskFor(display) {
      const size = display.size;
      const key = size + '|' + display.x0 + '|' + display.y0 + '|' + display.h;
      if (displayAirMask && displayAirMaskKey === key) return displayAirMask;
      const mask = new Uint8Array(size * size);
      for (let j = 0; j < size; j += 1) {
        const v = display.y0 + display.h * j;
        for (let i = 0; i < size; i += 1) {
          const u = display.x0 + display.h * i;
          const cat = materialAt(geometry, u, v);
          mask[j * size + i] = (cat === 'air' || cat === 'copper') ? 1 : 0;
        }
      }
      displayAirMask = mask;
      displayAirMaskKey = key;
      return mask;
    }

    function sampleFieldGrid(gridData, u, v) {
      const size = gridData.size;
      const fi = (u - gridData.x0) / gridData.h;
      const fj = (v - gridData.y0) / gridData.h;
      if (fi < 0 || fj < 0 || fi > size - 1.001 || fj > size - 1.001) {
        return { A: 0, Bu: 0, Bv: 0, Bmag: 0 };
      }
      const i0 = Math.floor(fi);
      const j0 = Math.floor(fj);
      const ti = fi - i0;
      const tj = fj - j0;
      const idx = j0 * size + i0;
      function bl(arr) {
        const a00 = arr[idx];
        const a10 = arr[idx + 1];
        const a01 = arr[idx + size];
        const a11 = arr[idx + size + 1];
        const x0 = a00 + (a01 - a00) * tj;
        const x1 = a10 + (a11 - a10) * tj;
        return x0 + (x1 - x0) * ti;
      }
      return { A: bl(gridData.A), Bu: bl(gridData.Bu), Bv: bl(gridData.Bv), Bmag: bl(gridData.Bmag) };
    }

    function marchingSegments(gridData, level, outSegments) {
      const size = gridData.size;
      const A = gridData.A;
      const x0 = gridData.x0;
      const y0 = gridData.y0;
      const h = gridData.h;
      function val(i, j) { return A[j * size + i] - level; }
      function edgePoint(edge, i, j) {
        const a = val(i, j);
        const b = val(i + 1, j);
        const c = val(i + 1, j + 1);
        const d = val(i, j + 1);
        if (edge === 0) {
          const t = a / (a - b);
          return { u: x0 + (i + t) * h, v: y0 + j * h };
        }
        if (edge === 1) {
          const t = b / (b - c);
          return { u: x0 + (i + 1) * h, v: y0 + (j + t) * h };
        }
        if (edge === 2) {
          const t = d / (d - c);
          return { u: x0 + (i + t) * h, v: y0 + (j + 1) * h };
        }
        const t = a / (a - d);
        return { u: x0 + i * h, v: y0 + (j + t) * h };
      }
      for (let j = 0; j < size - 1; j += 1) {
        for (let i = 0; i < size - 1; i += 1) {
          const a = val(i, j);
          const b = val(i + 1, j);
          const c = val(i + 1, j + 1);
          const d = val(i, j + 1);
          const code = (a > 0 ? 1 : 0) | (b > 0 ? 2 : 0) | (c > 0 ? 4 : 0) | (d > 0 ? 8 : 0);
          if (code === 0 || code === 15) continue;
          const pts = [];
          if (((a > 0) !== (b > 0))) pts.push({ e: 0, p: edgePoint(0, i, j) });
          if (((b > 0) !== (c > 0))) pts.push({ e: 1, p: edgePoint(1, i, j) });
          if (((c > 0) !== (d > 0))) pts.push({ e: 2, p: edgePoint(2, i, j) });
          if (((d > 0) !== (a > 0))) pts.push({ e: 3, p: edgePoint(3, i, j) });
          if (pts.length === 2) {
            outSegments.push([pts[0].p, pts[1].p]);
          } else if (pts.length === 4) {
            /* Saddle: connect with the centre sign to keep the contour local. */
            const centre = 0.25 * (a + b + c + d);
            if ((a > 0) === (centre > 0)) {
              outSegments.push([pts[0].p, pts[3].p]);
              outSegments.push([pts[1].p, pts[2].p]);
            } else {
              outSegments.push([pts[0].p, pts[1].p]);
              outSegments.push([pts[2].p, pts[3].p]);
            }
          }
        }
      }
    }

    function stitchSegments(segments) {
      const keyOf = function (p) {
        return Math.round(p.u * 1e6) + ',' + Math.round(p.v * 1e6);
      };
      const byKey = new Map();
      for (let s = 0; s < segments.length; s += 1) {
        const seg = segments[s];
        const k0 = keyOf(seg[0]);
        const k1 = keyOf(seg[1]);
        if (!byKey.has(k0)) byKey.set(k0, []);
        if (!byKey.has(k1)) byKey.set(k1, []);
        byKey.get(k0).push(s);
        byKey.get(k1).push(s);
      }
      const used = new Uint8Array(segments.length);
      const lines = [];
      function other(seg, key) {
        return keyOf(seg[0]) === key ? seg[1] : seg[0];
      }
      function trace(startKey, startSeg) {
        const pts = [];
        let key = startKey;
        let segIdx = startSeg;
        for (let guard = 0; guard < segments.length + 4; guard += 1) {
          if (used[segIdx]) break;
          used[segIdx] = 1;
          const seg = segments[segIdx];
          const p = key === keyOf(seg[0]) ? seg[0] : seg[1];
          pts.push({ u: p.u, v: p.v });
          const next = other(seg, key);
          key = keyOf(next);
          const candidates = byKey.get(key) || [];
          let nextSeg = -1;
          for (let q = 0; q < candidates.length; q += 1) {
            if (!used[candidates[q]]) { nextSeg = candidates[q]; break; }
          }
          if (nextSeg < 0) {
            pts.push({ u: next.u, v: next.v });
            break;
          }
          segIdx = nextSeg;
        }
        return pts;
      }
      /* Open ends first, then closed loops. */
      byKey.forEach(function (list, key) {
        if (list.length !== 1) return;
        const segIdx = list[0];
        if (used[segIdx]) return;
        const p = trace(key, segIdx);
        if (p.length > 2) lines.push(p);
      });
      for (let s = 0; s < segments.length; s += 1) {
        if (used[s]) continue;
        const p = trace(keyOf(segments[s][0]), s);
        if (p.length > 2) lines.push(p);
      }
      return lines;
    }

    function polylineLength(points) {
      let len = 0;
      for (let i = 1; i < points.length; i += 1) {
        len += Math.hypot(points[i].u - points[i - 1].u, points[i].v - points[i - 1].v);
      }
      return len;
    }

    /* Split a polyline wherever it leaves the working-section disk.  Only the
     * rotor/pole working section is drawn; the yoke return is still solved but
     * is deliberately not turned into a huge outer-air loop. */
    function clipPolylineRadius(points, R) {
      const out = [];
      let current = [];
      function flush() {
        if (current.length > 2) out.push(current);
        current = [];
      }
      for (let i = 0; i < points.length; i += 1) {
        const p = points[i];
        const r = Math.hypot(p.u, p.v);
        if (r <= R) {
          current.push(p);
        } else {
          flush();
        }
      }
      flush();
      return out;
    }

    function spansWorkingSection(points) {
      let minU = Infinity;
      let maxU = -Infinity;
      let minR = Infinity;
      for (let i = 0; i < points.length; i += 1) {
        const p = points[i];
        if (p.u < minU) minU = p.u;
        if (p.u > maxU) maxU = p.u;
        const r = Math.hypot(p.u, p.v);
        if (r < minR) minR = r;
      }
      /* A main working path must reach both pole sides and enter the rotor /
       * pole-shoe region; it need not pass through the shaft. */
      return minU < -0.30 && maxU > 0.30 && minR < 0.80;
    }

    /* Uniform arc-length resampling + endpoint-preserving Gaussian smoothing
     * to eliminate marching-squares staircase kinks on extracted A-contours. */
    function smoothOpenPolyline(points, targetCount) {
      const n = points.length;
      if (n < 6) return points;
      const cum = new Float64Array(n);
      for (let i = 1; i < n; i += 1) {
        cum[i] = cum[i - 1] + Math.hypot(points[i].u - points[i - 1].u, points[i].v - points[i - 1].v);
      }
      const total = cum[n - 1];
      if (total < 1e-8) return points;
      const count = Math.max(24, Math.min(160, targetCount || Math.round(total * 56)));
      const res = new Array(count);
      let j = 0;
      for (let k = 0; k < count; k += 1) {
        const target = total * (k / (count - 1));
        while (j < n - 2 && cum[j + 1] < target) j += 1;
        const seg = Math.max(1e-9, cum[j + 1] - cum[j]);
        const t = (target - cum[j]) / seg;
        res[k] = {
          u: points[j].u + (points[j + 1].u - points[j].u) * t,
          v: points[j].v + (points[j + 1].v - points[j].v) * t
        };
      }
      const rad = 6;
      const sigma = 2.4;
      const out = new Array(count);
      out[0] = res[0];
      out[count - 1] = res[count - 1];
      for (let i = 1; i < count - 1; i += 1) {
        const localRad = Math.min(rad, i, count - 1 - i);
        let su = 0;
        let sv = 0;
        let ws = 0;
        for (let k = -localRad; k <= localRad; k += 1) {
          const w = Math.exp(-0.5 * (k / sigma) * (k / sigma));
          su += res[i + k].u * w;
          sv += res[i + k].v * w;
          ws += w;
        }
        out[i] = { u: su / ws, v: sv / ws };
      }
      return out;
    }

    function bestWorkingContour(gridData, level, workingR) {
      const segs = [];
      marchingSegments(gridData, level, segs);
      const stitched = stitchSegments(segs);
      let best = null;
      for (let s = 0; s < stitched.length; s += 1) {
        const pieces = clipPolylineRadius(stitched[s], workingR);
        for (let q = 0; q < pieces.length; q += 1) {
          const piece = pieces[q];
          if (!spansWorkingSection(piece)) continue;
          const len = polylineLength(piece);
          if (len < 0.55) continue;
          if (!best || len > best.len) best = { points: piece, len: len };
        }
      }
      if (best) best.points = smoothOpenPolyline(best.points);
      return best;
    }

    function streamlineSet(gridData) {
      const A = gridData.A;
      let aMin = Infinity;
      let aMax = -Infinity;
      const size = gridData.size;
      const R = gridData.R;
      const workingR = Math.min(1.06, geometry.poleShoeOuter + 0.03);
      for (let j = 0; j < size; j += 1) {
        for (let i = 0; i < size; i += 1) {
          const u = gridData.x0 + i * gridData.h;
          const v = gridData.y0 + j * gridData.h;
          if (Math.hypot(u, v) > R * 1.02) continue;
          const a = A[j * size + i];
          if (a < aMin) aMin = a;
          if (a > aMax) aMax = a;
        }
      }
      if (!Number.isFinite(aMin) || !Number.isFinite(aMax) || aMax - aMin < 1e-12) {
        return { lines: [], levels: [], aMin: aMin, aMax: aMax, workingRadius: workingR };
      }
      const selected = [];
      const usedLevels = [];
      /* Low, evenly spaced |A| levels stay on the main N->S working paths.
       * Higher levels close around one pole shoe and are not main flux paths. */
      const fractions = [0.06, 0.15, 0.24, 0.33];
      const pos = Math.max(0, aMax);
      const neg = Math.max(0, -aMin);
      [pos, neg].forEach(function (extreme, signIndex) {
        if (extreme <= 1e-12) return;
        for (let k = 0; k < fractions.length; k += 1) {
          const level = (signIndex === 0 ? 1 : -1) * extreme * fractions[k];
          const best = bestWorkingContour(gridData, level, workingR);
          if (best) {
            selected.push(best.points);
            usedLevels.push(level);
          }
        }
      });
      /* The A=0 contour is the central working flux path. */
      const zeroBest = bestWorkingContour(gridData, 0, workingR);
      if (zeroBest) {
        selected.splice(Math.min(4, selected.length), 0, zeroBest.points);
        usedLevels.splice(Math.min(4, usedLevels.length), 0, 0);
      }
      return { lines: selected, levels: usedLevels, aMin: aMin, aMax: aMax, workingRadius: workingR };
    }

    function makeArrows(gridData, lines) {
      const arrows = [];
      for (let s = 0; s < lines.length; s += 1) {
        const pts = lines[s];
        let best = null;
        /* Prefer a point in the air-gap / pole-shoe band on either side of
         * the machine; every selected working line gets one B-aligned arrow. */
        for (let q = 2; q < pts.length - 2; q += 1) {
          const p = pts[q];
          const r = Math.hypot(p.u, p.v);
          const b = sampleFieldGrid(gridData, p.u, p.v);
          const m = Math.hypot(b.Bu, b.Bv);
          if (m < 1e-6) continue;
          let score = m;
          if (r >= 0.76 && r <= 1.02) score += 1.5;
          if (!best || score > best.score) {
            best = { u: p.u, v: p.v, bu: b.Bu, bv: b.Bv, m: m, score: score };
          }
        }
        if (best) arrows.push(best);
        if (arrows.length >= 12) break;
      }
      return arrows;
    }

    function fluxResidual(values, rhs, diagonal, skipSymmetry) {
      let max = 0;
      let sum = 0;
      let maxRhs = 0;
      let cells = 0;
      for (let i = 0; i < nr; i += 1) {
        for (let j = 0; j < nt; j += 1) {
          if (skipSymmetry && (j === 0 || j === nt - 1)) continue;
          const idx = i * nt + j;
          let div = diagonal[idx] * values[idx];
          if (i > 0) div -= cR[(i - 1) * nt + j] * values[idx - nt];
          if (i < nr - 1) div -= cR[idx] * values[idx + nt];
          if (j > 0) div -= cT[idx - 1] * values[idx - 1];
          if (j < nt - 1) div -= cT[idx] * values[idx + 1];
          const res = Math.abs(div - rhs[idx]);
          if (res > max) max = res;
          if (Math.abs(rhs[idx]) > maxRhs) maxRhs = Math.abs(rhs[idx]);
          sum += res;
          cells += 1;
        }
      }
      return { max: max, sum: sum, maxRhs: maxRhs, cells: cells };
    }

    function maxDivB(gridData) {
      const size = gridData.size;
      const h = gridData.h * L0;
      let max = 0;
      for (let j = 1; j < size - 1; j += 1) {
        for (let i = 1; i < size - 1; i += 1) {
          const idx = j * size + i;
          const du = (gridData.Bu[idx + 1] - gridData.Bu[idx - 1]) / (2 * h);
          const dv = (gridData.Bv[idx + size] - gridData.Bv[idx - size]) / (2 * h);
          const d = Math.abs(du + dv);
          if (d > max) max = d;
        }
      }
      return max;
    }

    function makeResult(fieldCurrent, armatureCurrent, resultOptions) {
      if (!ready) return null;
      const roi = resultOptions || {};
      const mainScale = num(fieldCurrent, 0) / fieldIfRef;
      const armScale = num(armatureCurrent, 0) / armIaRef;
      /* The tooth layer and the armature current sheet are frozen in the
       * stator frame (quasi-static average), so the display field key does not
       * depend on the visual rotor angle. */
      const key = mainScale.toFixed(4) + '|' + armScale.toFixed(4) + '|' + ironMuR.toFixed(0);
      const aHalf = combinedHalfA(mainScale, armScale);
      const rhs = combinedRhs(mainScale, armScale);
      const display = makeDisplayGrid(mainScale, armScale);
      const gap = gapWaveform(mainScale, armScale);
      const harmonic = harmonicProjection(gap.theta, gap.br);
      const neutral = findNeutral(gap.theta, gap.br, harmonic);
      const stream = streamlineSet(display);
      const arrows = makeArrows(display, stream.lines);
      const resField = fluxResidual(fieldA, rhsField, diagField, false);
      const resArm = fluxResidual(armA, rhsArm, diagArm, false);
      const resCombined = fluxResidual(aHalf, rhs, diagField, true);
      const divB = maxDivB(display);
      const bmax = display.bmax;
      const airMask = displayAirMaskFor(display);
      let bmaxIron = 0;
      let bmaxAir = 0;
      for (let j = 0; j < display.size; j += 1) {
        for (let i = 0; i < display.size; i += 1) {
          const idx = j * display.size + i;
          const b = display.Bmag[idx];
          if (airMask[idx]) {
            if (b > bmaxAir) bmaxAir = b;
          } else if (b > bmaxIron) bmaxIron = b;
        }
      }
      const ff = -harmonic.bu;
      const fa = harmonic.bv;
      const fMag = Math.hypot(ff, fa);
      const diagnostics = {
        kind: 'dc-magnetostatics-2d',
        solver: 'polar finite-volume half-plane; main A=0 odd, armature Neumann even; A=0 outer boundary',
        notAnsys: true,
        key: key,
        mesh: {
          nr: nr, nt: nt, cells: cellCount, fullPlaneEquivalent: cellCount * 2,
          drMin: drMin, drMax: drMax, dTheta: dth,
          innerRadius: rMin, outerRadius: rMax,
          minCellSize: Math.min(drMin * L0, rMin * dth * L0),
          maxCellSize: Math.max(drMax * L0, rMax * dth * L0),
          airGapCells: gapCellCount,
          mechanicalClearanceCells: mechanicalGapCellCount,
          magneticGap: geometry.poleShoeInner - (geometry.windingR + geometry.windingRadial * 0.5),
          mechanicalClearance: geometry.poleShoeInner - geometry.rotorEnvelope,
          radialMesh: 'nonuniform; refined through the winding envelope, tooth gap, pole shoe and yoke'
        },
        boundary: {
          outer: 'A=0 at r=' + rMax.toFixed(3) + ' (about ' + (rMax - geometry.yokeOuter).toFixed(3) + ' model units beyond yoke OD)',
          symmetry: 'main: A=0, odd mirror; armature: dA/dtheta=0, even mirror',
          inner: 'dA/dr=0 at r=' + rMin.toFixed(3) + ' inside steel shaft',
          note: 'finite-domain approximation; not a balloon/open boundary'
        },
        materials: {
          muR: { iron: ironMuR, steel: steelMuR, air: 1, copper: 1 },
          model: 'linear high-mu iron; no B-H saturation table used',
          counts: counts,
          cells: cellCount
        },
        sources: Object.assign({}, sourceStats, {
          fieldCurrent: num(fieldCurrent, 0),
          armatureCurrent: num(armatureCurrent, 0),
          mainScale: mainScale,
          armatureScale: armScale
        }),
        pcg: {
          field: pcgState(fieldPcg),
          armature: pcgState(armPcg),
          converged: !!(fieldPcg && armPcg && fieldPcg.state().done && armPcg.state().done &&
            fieldPcg.state().finite && armPcg.state().finite &&
            fieldPcg.state().reason === 'converged' && armPcg.state().reason === 'converged')
        },
        flux: {
          pdeField: {
            maxCellResidual: resField.max,
            maxSourceRhs: resField.maxRhs,
            relativeToMaxSource: resField.max / Math.max(1e-12, resField.maxRhs)
          },
          pdeArmature: {
            maxCellResidual: resArm.max,
            maxSourceRhs: resArm.maxRhs,
            relativeToMaxSource: resArm.max / Math.max(1e-12, resArm.maxRhs)
          },
          pdeCombinedInterior: {
            maxCellResidual: resCombined.max,
            maxSourceRhs: resCombined.maxRhs,
            relativeToMaxSource: resCombined.max / Math.max(1e-12, resCombined.maxRhs),
            note: 'symmetry-edge columns excluded; interior operator is linear'
          },
          divBmax: divB,
          divBrelative: divB / Math.max(1e-12, bmax / (display.h * L0)),
          cells: cellCount,
          note: 'PDE residual is the discrete finite-volume balance; divB is a post-check on B=curl(A).'
        },
        fields: {
          bMax: bmax,
          bMaxIron: bmaxIron,
          bMaxAirOrCopper: bmaxAir,
          gapPeak: harmonic.peak,
          gapFundamentalU: harmonic.bu,
          gapFundamentalV: harmonic.bv
        },
        neutral: {
          shiftRad: neutral.shift,
          shiftDeg: neutral.shift * 180 / Math.PI,
          crossings: neutral.crossings,
          rawCrossings: neutral.rawCrossings,
          method: neutral.method
        },
        mmf: {
          ff: ff, fa: fa, magnitude: fMag,
          fu: harmonic.bu, fv: harmonic.bv,
          note: 'equivalent gap field-axis values; Ff along the main N->S flux axis, Fa along the armature cross axis'
        },
        gap: {
          radius: gap.radius,
          samples: gap.N,
          normal: 'rotor radial outward n=+u at theta=0'
        },
        display: {
          size: display.size, radius: display.R, h: display.h,
          x0: display.x0, y0: display.y0,
          workingRadius: stream.workingRadius,
          streamlines: stream.lines.length,
          levels: stream.levels
        },
        buildTimeMs: buildTime,
        note: 'Teaching 2D magnetostatic approximation; not an Ansys Maxwell run.'
      };
      const bMap = {
        key: key, size: display.size, x0: display.x0, y0: display.y0, h: display.h,
        radius: display.R, values: display.Bmag
      };
      return {
        key: key,
        mainScale: mainScale,
        armatureScale: armScale,
        fieldCurrent: num(fieldCurrent, 0),
        armatureCurrent: num(armatureCurrent, 0),
        gap: gap,
        neutral: neutral,
        harmonic: harmonic,
        mmf: { ff: ff, fa: fa, fv: harmonic.bv, fu: harmonic.bu, magnitude: fMag },
        diagnostics: diagnostics,
        bMap: bMap,
        display: display,
        streamlines: stream.lines,
        levels: stream.levels,
        arrows: arrows,
        sampleA: function (u, v) {
          return sampleFieldGrid(display, u, v).A;
        },
        sampleB: function (u, v) {
          const b = sampleFieldGrid(display, u, v);
          return { bu: b.Bu, bv: b.Bv, bmag: b.Bmag };
        },
        sampleGap: function (theta) {
          const N = gap.N;
          let t = wrapTwoPi(theta);
          let f = t / TWO_PI * N;
          const i0 = Math.floor(f) % N;
          const i1 = (i0 + 1) % N;
          const frac = f - Math.floor(f);
          const br = gap.br[i0] + (gap.br[i1] - gap.br[i0]) * frac;
          return { br: br, theta: t };
        }
      };
    }

    function diagnostics() {
      build();
      return {
        ready: ready,
        grid: grid,
        materials: {
          muR: { iron: ironMuR, steel: steelMuR, air: 1, copper: 1 },
          counts: counts,
          categories: MAT_KEYS,
          model: 'linear high-mu iron'
        },
        sources: sourceStats,
        pcg: { field: pcgState(fieldPcg), armature: pcgState(armPcg) },
        buildTimeMs: buildTime,
        boundary: {
          outer: 'A=0 at r=' + rMax.toFixed(3),
          symmetry: 'main A=0 odd; armature dA/dtheta=0 even',
          inner: 'dA/dr=0 at r=' + rMin.toFixed(3)
        }
      };
    }

    const api = {
      geometry: geometry,
      grid: grid,
      muR: function () { return { iron: ironMuR, steel: steelMuR }; },
      build: build,
      advance: advance,
      solveSync: solveSync,
      isReady: function () { return ready; },
      makeResult: makeResult,
      diagnostics: diagnostics,
      sampleBasisA: function (kind, u, v) {
        build();
        const arm = kind === 'armature';
        const arr = arm ? armA : fieldA;
        if (!arr) return null;
        const r = Math.hypot(u, v);
        const th = Math.abs(Math.atan2(v, u));
        const a = sampleHalfA(arr, r, th, arm ? 'neumann' : 'dirichlet');
        /* main A odd-v, armature A even-v */
        return arm ? a : (v >= 0 ? a : -a);
      },
      sampleBasisB: function (kind, u, v) {
        build();
        const arm = kind === 'armature';
        const arr = arm ? armA : fieldA;
        if (!arr) return null;
        const r = Math.hypot(u, v);
        if (r < 0.02) {
          /* Solid steel shaft: use Cartesian differences of the scalar A to
           * avoid the 1/r polar derivative at the axis. */
          /* At the axis the first radial cell is the smallest meaningful
           * Cartesian stencil; a sub-cell stencil would only re-use the same
           * clamped interpolation value and inflate B. */
          const h = Math.max(0.004, rCell[0] * 0.75);
          function aAt(uu, vv) {
            const rr = Math.hypot(uu, vv);
            const tt = Math.abs(Math.atan2(vv, uu));
            const aa = sampleHalfA(arr, rr, tt, arm ? 'neumann' : 'dirichlet');
            return arm ? aa : (vv >= 0 ? aa : -aa);
          }
          const bu = (aAt(u, v + h) - aAt(u, v - h)) / (2 * h * L0);
          const bv = -(aAt(u + h, v) - aAt(u - h, v)) / (2 * h * L0);
          return { bu: bu, bv: bv, br: Math.hypot(bu, bv), center: true };
        }
        const th = Math.abs(Math.atan2(v, u));
        const b = halfBAt(arr, r, th, arm ? 'neumann' : 'dirichlet');
        /* main: Bu even, Bv odd; armature: Bu odd, Bv even. */
        const neg = v < 0;
        return {
          bu: arm && neg ? -b.bu : b.bu,
          bv: !arm && neg ? -b.bv : b.bv,
          br: arm ? (neg ? -b.br : b.br) : b.br
        };
      },
      gapReference: function () { return gapReference; }
    };
    return api;
  }

  ML.DcMagnetostatics = {
    version: '1.0.0',
    MU0: MU0,
    L0: L0,
    DEFAULTS: DEFAULTS,
    GEOMETRY_DEFAULTS: GEOMETRY_DEFAULTS,
    normalizeGeometry: normalizeGeometry,
    materialAt: materialAt,
    faceNu: faceNu,
    mainCoilSideGeometry: mainCoilSideGeometry,
    create: createSolver,
    MAT_KEYS: MAT_KEYS
  };
})(typeof window !== 'undefined' ? window : globalThis);
