/* 2D air-gap side panel (canvas overlay), synced to the 3D field animation.
 * kind 'mmf': unrolled air-gap waves F_A/F_B/F_C/ΣF over θe 0…360° + space-vector diagram.
 * kind 'tf' : limb fluxes Φ(t) with moving cursor + signed limb bars. */
(function (global) {
  const ML = global.MotorLab = global.MotorLab || {};
  const COL = { A: '#ff2d2d', B: '#ffd21a', C: '#2f7bff', N: '#e07018', S: '#1a6ad4', sum: '#ffffff', fwd: '#c06bff', bwd: '#ff8a1f', grid: 'rgba(160,185,210,0.22)', text: '#d8e4f0', dim: '#8ea3b8' };
  const DEG = Math.PI / 180;
  const N = 181;
  const GRID = new Float32Array(N);
  for (let i = 0; i < N; i += 1) GRID[i] = i / (N - 1) * Math.PI * 2;

  function create(container) {
    const el = document.createElement('div');
    el.className = 'field-panel';
    el.id = 'fieldPanel';
    el.hidden = true;
    const canvas = document.createElement('canvas');
    el.appendChild(canvas);
    container.appendChild(el);
    const ctx = canvas.getContext('2d');
    let W = 0;
    let H = 0;
    let showBMap = false;
    let lastData = null;

    /* 右上角切换：波形 / 矢量视图 ⇄ 铁心磁密饱和云图。 */
    const modeBtn = document.createElement('button');
    modeBtn.type = 'button';
    modeBtn.className = 'field-panel-mode';
    modeBtn.textContent = '磁密云图';
    modeBtn.title = '切换 波形视图 / 铁心磁密饱和云图';
    modeBtn.setAttribute('aria-pressed', 'false');
    modeBtn.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      showBMap = !showBMap;
      syncModeBtn();
      if (lastData) draw(lastData);
    });
    el.appendChild(modeBtn);

    function syncModeBtn() {
      modeBtn.textContent = showBMap ? '波形视图' : '磁密云图';
      modeBtn.setAttribute('aria-pressed', showBMap ? 'true' : 'false');
    }

    function fit() {
      const r = el.getBoundingClientRect();
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const w = Math.max(10, Math.round(r.width));
      const h = Math.max(10, Math.round(r.height));
      if (w !== W || h !== H || canvas.width !== Math.round(w * dpr)) {
        W = w; H = h;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        canvas.style.width = w + 'px';
        canvas.style.height = h + 'px';
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function line(xs, ys, color, width, dash) {
      ctx.beginPath();
      for (let i = 0; i < xs.length; i += 1) {
        if (i) ctx.lineTo(xs[i], ys[i]); else ctx.moveTo(xs[i], ys[i]);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = width || 2;
      ctx.setLineDash(dash || []);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    function arrow(x0, y0, x1, y1, color, width) {
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy);
      if (len < 2) return;
      const ux = dx / len;
      const uy = dy / len;
      const hl = Math.min(10, len * 0.45);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = width || 3;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1 - ux * hl, y1 - uy * hl);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 - ux * hl - uy * hl * 0.5, y1 - uy * hl + ux * hl * 0.5);
      ctx.lineTo(x1 - ux * hl + uy * hl * 0.5, y1 - uy * hl - ux * hl * 0.5);
      ctx.closePath();
      ctx.fill();
    }
    /* Two-pole circular section: solid N/S orange-slice lobes that clearly
     * fill the bore. angle is the resultant direction in math coordinates (y up). */
    function drawYoke(cx, cy, innerR, outerR) {
      if (outerR - innerR < 3) return;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2, true);
      ctx.closePath();
      ctx.fillStyle = 'rgba(126, 138, 150, 0.42)';
      ctx.fill();
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = 'rgba(72, 86, 100, 0.8)';
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    /* 2p alternating N/S sectors. angle is the MECHANICAL angle of the N axis;
     * p=2 therefore fills the bore with two orange N and two blue S sectors. */
    function drawLobes(cx, cy, radius, angle, level, pairs) {
      const p = Math.max(1, Math.min(4, Math.round(pairs || 1)));
      if (level < 0.04 || radius < 4) return;
      const alpha = 0.78 + 0.18 * level;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-angle);
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.clip();
      const half = Math.PI / p;
      for (let k = 0; k < p; k += 1) {
        const n0 = k * Math.PI * 2 / p - half * 0.5;
        const n1 = n0 + half;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, radius, n0, n1);
        ctx.closePath();
        ctx.fillStyle = 'rgba(224,112,24,' + alpha + ')';
        ctx.fill();
        const s0 = n1;
        const s1 = s0 + half;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, radius, s0, s1);
        ctx.closePath();
        ctx.fillStyle = 'rgba(26,106,212,' + alpha + ')';
        ctx.fill();
      }
      const g = ctx.createRadialGradient(0, 0, radius * 0.08, 0, 0, radius);
      g.addColorStop(0, 'rgba(8,14,24,0.55)');
      g.addColorStop(0.55, 'rgba(8,14,24,0.06)');
      g.addColorStop(1, 'rgba(8,14,24,0.42)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function poleLetter(str, x, y, fill, size) {
      ctx.save();
      ctx.font = 'bold ' + (size || 11) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(8, 10, 16, 0.72)';
      ctx.strokeText(str, x, y);
      ctx.fillStyle = fill;
      ctx.fillText(str, x, y);
      ctx.restore();
    }
    /* Annular sector used by the DC salient-pole / armature drawing. */
    function sector(cx, cy, rIn, rOut, a0, a1, fill, stroke) {
      if (rOut <= rIn || a1 <= a0) return;
      ctx.beginPath();
      ctx.arc(cx, cy, rOut, a0, a1);
      ctx.arc(cx, cy, rIn, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke !== false) {
        ctx.strokeStyle = stroke || 'rgba(6,10,16,0.6)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }
    /* 有限元风格网格单元：环形扇区，用于磁轭/磁极的径向 3 层 × 周向细分。 */
    function gridCell(cx, cy, rInner, rOuter, a0, a1, fill, stroke) {
      if (rOuter <= rInner || a1 <= a0) return;
      ctx.beginPath();
      ctx.arc(cx, cy, rOuter, a0, a1);
      ctx.arc(cx, cy, rInner, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke || 'rgba(6,10,16,0.34)';
      ctx.lineWidth = 0.35;
      ctx.stroke();
    }
    /* 梯形齿的网格单元：r0/r1 处半宽 w0/w1，周向用 f0/f1（-1…1）细分。 */
    function toothCell(cx, cy, sa, r0, r1, w0, w1, f0, f1, fill) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(sa);
      ctx.beginPath();
      ctx.moveTo(r0, w0 * f0);
      ctx.lineTo(r0, w0 * f1);
      ctx.lineTo(r1, w1 * f1);
      ctx.lineTo(r1, w1 * f0);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = 'rgba(6,10,16,0.34)';
      ctx.lineWidth = 0.35;
      ctx.stroke();
      ctx.restore();
    }
    function text(str, x, y, color, size, align) {
      ctx.fillStyle = color || COL.text;
      ctx.font = (size || 11) + 'px system-ui, sans-serif';
      ctx.textAlign = align || 'left';
      ctx.fillText(str, x, y);
    }
    function fmt(v) { return (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2); }

    /* iA, iB, iC over two periods with a cursor sweeping at ωt (like the transformer panel) */
    function drawCurrents(d, cfg, y0, y1) {
      const x0 = 34;
      const x1 = W - 10;
      const ym = (y0 + y1) / 2;
      const ky = (y1 - y0) / 2 / 1.2;
      const span = 720;
      ctx.strokeStyle = COL.grid; ctx.lineWidth = 1;
      [0, 180, 360, 540, 720].forEach(function (deg) {
        const x = x0 + (x1 - x0) * deg / span;
        ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
        text(deg + '°', x, y1 + 10, COL.dim, 8, 'center');
      });
      line([x0, x1], [ym, ym], 'rgba(200,215,230,0.6)', 1);
      const keys = ['A', 'B', 'C'];
      const amps = [cfg.Ia, cfg.Ib, cfg.Ic];
      const ph = [cfg.phaseA || 0, cfg.phaseB || 0, cfg.phaseC || 0];
      const M = 145;
      keys.forEach(function (key, k) {
        if (amps[k] < 1e-6) return;
        const xs = [];
        const ys = [];
        for (let i = 0; i < M; i += 1) {
          const deg = i / (M - 1) * span;
          xs.push(x0 + (x1 - x0) * i / (M - 1));
          ys.push(ym - amps[k] * Math.cos(deg * DEG + ph[k]) * ky);
        }
        line(xs, ys, COL[key], 2);
      });
      const cdeg = ((d.wt / DEG) % span + span) % span;
      const cx = x0 + (x1 - x0) * cdeg / span;
      line([cx, cx], [y0, y1], '#ffffff', 1.5);
      keys.forEach(function (key, k) {
        if (amps[k] < 1e-6) return;
        ctx.fillStyle = COL[key];
        ctx.beginPath(); ctx.arc(cx, ym - amps[k] * Math.cos(d.wt + ph[k]) * ky, 4, 0, Math.PI * 2); ctx.fill();
      });
      text('相电流 iA iB iC (t)', x0, y0 - 4, COL.text, 11);
      text('ωt=' + Math.round(((d.wt / DEG) % 360 + 360) % 360) + '°', x1, y0 - 4, COL.text, 10, 'right');
    }

    function drawMmf(d) {
      const cfg = d.caseConfig || ML.Mmf3.CASES.balanced;
      const Fm = d.Fm || 1;
      const pairs = Math.max(1, Math.min(4, Math.round(d.polePairs || 1)));
      const smp = ML.Mmf3.sample(GRID, d.wt, { Fm: Fm, caseConfig: cfg, polePairs: pairs });
      const view = d.view || 'phases+sum';
      const showPh = view !== 'sum';
      const showSum = view !== 'phases';
      const tall = el.classList.contains('is-tall');
      const top = tall ? 104 : 0;
      if (tall) drawCurrents(d, cfg, 20, 88);
      /* left: unrolled mechanical-angle air gap, 2p pole pitches */
      const x0 = 30;
      const x1 = W * 0.58;
      const yTop = top + 32;
      const yBot = H - 26;
      const ym = (yTop + yBot) / 2;
      const ky = (yBot - yTop) / 2 / 1.62 / Math.max(0.05, Fm);
      text('气隙磁动势 F(θm) · 2p = ' + (pairs * 2) + ' 极 (p=' + pairs + ')', x0, top + 13, COL.text, 9);
      ctx.strokeStyle = COL.grid; ctx.lineWidth = 1;
      [0, 90, 180, 270, 360].forEach(function (deg) {
        const x = x0 + (x1 - x0) * deg / 360;
        ctx.beginPath(); ctx.moveTo(x, yTop); ctx.lineTo(x, yBot); ctx.stroke();
        text(deg + '°', x, yBot + 13, COL.dim, 8, 'center');
      });
      [1.5, 1, -1, -1.5].forEach(function (v) {
        const y = ym - v * Fm * ky;
        line([x0, x1], [y, y], COL.grid, 1, [2, 3]);
        text((v > 0 ? '+' : '') + v + 'Fm', x0 - 3, y + 3, COL.dim, 7, 'right');
      });
      line([x0, x1], [ym, ym], 'rgba(200,215,230,0.6)', 1);
      const xs = new Array(N);
      for (let i = 0; i < N; i += 1) xs[i] = x0 + (x1 - x0) * i / (N - 1);
      const toY = function (arr) { const out = new Array(N); for (let i = 0; i < N; i += 1) out[i] = ym - arr[i] * ky; return out; };
      if (showSum) line(xs, toY(smp.Fsum), 'rgba(255,255,255,0.78)', 4.5);
      if (showPh) {
        if (smp.amps.a > 1e-6) line(xs, toY(smp.Fa), COL.A, 1.6);
        if (smp.amps.b > 1e-6) line(xs, toY(smp.Fb), COL.B, 1.6);
        if (smp.amps.c > 1e-6) line(xs, toY(smp.Fc), COL.C, 1.6);
      }
      if (view === 'fwdBwd') {
        line(xs, toY(smp.Ffwd), COL.fwd, 1.6, [5, 3]);
        line(xs, toY(smp.Fbwd), COL.bwd, 1.6, [5, 3]);
      }
      /* moving N/S pole marks on the 2p resultant wave */
      if (showSum && smp.vector.mag > 0.03 * Fm) {
        const peakPx = Math.min((yBot - yTop) / 2 - 7, 1.5 * Fm * ky);
        const dir = smp.vector.angle;
        for (let k = 0; k < pairs; k += 1) {
          const thN = ((dir / pairs + k * Math.PI * 2 / pairs) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
          const thS = (thN + Math.PI / pairs) % (Math.PI * 2);
          const xn = x0 + (x1 - x0) * thN / (Math.PI * 2);
          const xsx = x0 + (x1 - x0) * thS / (Math.PI * 2);
          poleLetter('N', Math.max(x0 + 6, Math.min(x1 - 6, xn)), ym - peakPx - 2, COL.N, 8);
          poleLetter('S', Math.max(x0 + 6, Math.min(x1 - 6, xsx)), ym + peakPx + 10, COL.S, 8);
        }
      }
      /* compact legend */
      let lx = x0;
      const ly = top + 24;
      (showPh
        ? [['A', COL.A], ['B', COL.B], ['C', COL.C], ['ΣF', COL.sum], ['N', COL.N], ['S', COL.S]]
        : [['ΣF', COL.sum], ['N', COL.N], ['S', COL.S]]).forEach(function (it) {
        ctx.fillStyle = it[1];
        ctx.beginPath(); ctx.arc(lx, ly - 3, 2.6, 0, Math.PI * 2); ctx.fill();
        text(it[0], lx + 4, ly, it[1], 7.5, 'left');
        lx += it[0].length > 1 ? 27 : 17;
      });

      /* right: 2p circular air-gap section + space vectors */
      const cx = x1 + (W - x1) / 2 + 3;
      const cy = ym + 2;
      const budget = Math.min((W - x1) / 2 - 8, (yBot - yTop) / 2 - 5);
      const yokeOuter = Math.max(18, budget);
      const ringR = yokeOuter * 0.78;
      const mechAngle = d.sync && d.sync.fieldAxis !== undefined ? d.sync.fieldAxis : smp.vector.angle / pairs;
      drawYoke(cx, cy, ringR, yokeOuter);
      ['A', 'B', 'C'].forEach(function (key) {
        const a = ML.Mmf3.AXIS[key];
        const ex = Math.cos(a);
        const ey = -Math.sin(a);
        line([cx - ex * yokeOuter, cx + ex * yokeOuter], [cy - ey * yokeOuter, cy + ey * yokeOuter], 'rgba(160,185,210,0.24)', 1, [2, 3]);
        text(key, cx + ex * (yokeOuter + 7), cy + ey * (yokeOuter + 7) + 3, COL[key], 8, 'center');
      });
      if (showSum && smp.vector.mag > 0.02 * Fm) {
        const level = Math.max(0, Math.min(1, smp.vector.mag / Math.max(1.5 * Fm, 1e-4)));
        drawLobes(cx, cy, ringR, mechAngle, level, pairs);
        for (let k = 0; k < pairs; k += 1) {
          const aN = mechAngle + k * Math.PI * 2 / pairs;
          const aS = aN + Math.PI / pairs;
          const rr = ringR * 0.61;
          poleLetter('N', cx + Math.cos(aN) * rr, cy - Math.sin(aN) * rr, '#ffffff', 8);
          poleLetter('S', cx + Math.cos(aS) * rr, cy - Math.sin(aS) * rr, '#e8f7ff', 8);
        }
      }
      ctx.strokeStyle = 'rgba(160,185,210,0.45)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, ringR, 0, Math.PI * 2); ctx.stroke();
      const vecLen = ringR * Math.max(0, Math.min(0.94, smp.vector.mag / Math.max(1.5 * Fm, 1e-4)));
      if (view === 'fwdBwd') {
        const kFb = ringR / (1.5 * Fm);
        ['A', 'B', 'C'].forEach(function (key, i) {
          const f = smp.phaseFwd[i];
          const b = smp.phaseBwd[i];
          arrow(cx, cy, cx + f.x * kFb, cy - f.y * kFb, COL[key], 5.5 - i * 1.6);
          ctx.globalAlpha = 0.7;
          arrow(cx, cy, cx + b.x * kFb, cy - b.y * kFb, COL[key], 1.4);
          ctx.globalAlpha = 1;
        });
      }
      if (d.induction && showSum) {
        /* F1 + F2 = F0, head-to-tail inside the 2p section. */
        const ind = d.induction;
        const slip = Math.max(0, Math.min(1, Math.abs(ind.slip || 0)));
        const i2 = Math.max(0, Math.min(1.6, ind.i2pu || 0));
        const psi2 = ind.psi2 || 0;
        const f0x = Math.cos(smp.vector.angle) * vecLen;
        const f0y = Math.sin(smp.vector.angle) * vecLen;
        const f2Len = vecLen * Math.max(0, Math.min(0.78, 0.62 * i2 * (0.28 + 1.05 * slip)));
        const f2Ang = smp.vector.angle - (Math.PI / 2 + psi2);
        const f2x = Math.cos(f2Ang) * f2Len;
        const f2y = Math.sin(f2Ang) * f2Len;
        const f1x = f0x - f2x;
        const f1y = f0y - f2y;
        if (Math.hypot(f0x, f0y) > 3) {
          arrow(cx, cy, cx + f1x, cy - f1y, '#c06bff', 3.2);
          arrow(cx + f1x, cy - f1y, cx + f0x, cy - f0y, '#ff8a1f', 3.2);
          arrow(cx, cy, cx + f0x, cy - f0y, 'rgba(255,255,255,0.96)', 4.8);
          text('F₁', cx + f1x * 0.55 + 3, cy - f1y * 0.55, '#d3a0ff', 7, 'left');
          text('F₂', cx + f1x + f2x * 0.5, cy - f1y - f2y * 0.5, '#ffb05e', 7, 'left');
          text('F₀', cx + f0x + 3, cy - f0y - 3, '#ffffff', 7.5, 'left');
        }
        text('s = ' + (slip * 100).toFixed(1) + '% · F₁+F₂=F₀', x1 + 2, H - 5, '#c9d8e6', 7, 'left');
      } else if (d.sync && showSum) {
        /* rotor field axis Ff + power-angle sector + resultant F0 */
        const sync = d.sync;
        const rotorAxis = sync.rotorAxis === undefined ? smp.vector.angle : sync.rotorAxis;
        const deltaDeg = sync.deltaDeg === undefined ? ML.Mmf3.wrapPi(smp.vector.angle - rotorAxis) * 180 / Math.PI : sync.deltaDeg;
        /* Keep both axes on the same angular branch across ±π / 2π.
         * δ is electrical; the section shows the mechanical offset δ/p. */
        const rotorMech = mechAngle - deltaDeg * DEG / pairs;
        const fld = Math.max(0, Math.min(1.6, sync.fieldMmf === undefined ? 1 : sync.fieldMmf));
        const ffLen = ringR * (0.48 + 0.22 * Math.min(1, fld));
        const alert = Math.abs(deltaDeg) > 90;
        const arcColor = alert ? '#ff5a5a' : '#ffc66b';
        const a0 = -rotorMech;
        const a1 = -mechAngle;
        if (Math.abs(a1 - a0) > 0.02) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, ringR * 0.52, Math.min(a0, a1), Math.max(a0, a1));
          ctx.arc(cx, cy, ringR * 0.36, Math.max(a0, a1), Math.min(a0, a1), true);
          ctx.closePath();
          ctx.fillStyle = alert ? 'rgba(255,90,90,0.30)' : 'rgba(255,198,107,0.28)';
          ctx.fill();
          ctx.strokeStyle = arcColor;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        }
        arrow(cx, cy, cx + Math.cos(rotorMech) * ffLen, cy - Math.sin(rotorMech) * ffLen, '#ffc66b', 4);
        if (vecLen > 3) arrow(cx, cy, cx + Math.cos(mechAngle) * vecLen, cy - Math.sin(mechAngle) * vecLen, 'rgba(255,255,255,0.96)', 4.4);
        text('Ff', cx + Math.cos(rotorMech) * (ffLen + 8), cy - Math.sin(rotorMech) * (ffLen + 8), '#ffc66b', 7.5, 'center');
        text(pairs === 1 ? 'δ = ' + Math.abs(deltaDeg).toFixed(1) + '°' : 'δ/p = ' + Math.abs(deltaDeg / pairs).toFixed(1) + '°', cx, cy + ringR * 0.72, arcColor, 7.5, 'center');
        text(alert ? '失步风险' : '同步运行', x1 + 2, H - 5, alert ? '#ff8a7a' : '#9fd8c8', 7.5, 'left');
      } else {
        /* generic 2-pole synthesis chain A→B→C, plus resultant */
        if (showPh) {
          const k = ringR / (1.5 * Fm);
          let px = cx;
          let py = cy;
          ['A', 'B', 'C'].forEach(function (key, i) {
            const a = ML.Mmf3.AXIS[key];
            const nx = px + Math.cos(a) * smp.currents[key.toLowerCase()] * k;
            const ny = py - Math.sin(a) * smp.currents[key.toLowerCase()] * k;
            if (Math.hypot(nx - px, ny - py) >= 2) arrow(px, py, nx, ny, COL[key], 3);
            px = nx; py = ny;
          });
        }
        if (showSum) arrow(cx, cy, cx + Math.cos(smp.vector.angle) * vecLen, cy - Math.sin(smp.vector.angle) * vecLen, 'rgba(255,255,255,0.95)', 5);
      }
      text('|ΣF| = ' + (smp.vector.mag / Fm).toFixed(2) + ' Fm', W - 6, top + 13, COL.sum, 8, 'right');
      if (cfg && cfg.label) text(cfg.label, x0, H - 5, COL.dim, 8);
    }

    function drawTf(d) {
      const amp = d.amp || 1;
      const x0 = 30;
      const x1 = W * 0.55;
      const yTop = 24;
      const yBot = H - 22;
      const ym = (yTop + yBot) / 2;
      const ky = (yBot - yTop) / 2 / 1.25 / Math.max(amp, 0.2);
      const span = 720;
      const wtDeg = ((d.wt / DEG) % 360 + 360) % 360;
      ctx.strokeStyle = COL.grid; ctx.lineWidth = 1;
      [0, 180, 360, 540, 720].forEach(function (deg) {
        const x = x0 + (x1 - x0) * deg / span;
        ctx.beginPath(); ctx.moveTo(x, yTop); ctx.lineTo(x, yBot); ctx.stroke();
        text(deg + '°', x, yBot + 13, COL.dim, 8, 'center');
      });
      line([x0, x1], [ym, ym], 'rgba(200,215,230,0.6)', 1);
      const M = 181;
      const xs = [];
      const ys = [[], [], []];
      const shifts = [0, -120 * DEG, -240 * DEG];
      for (let i = 0; i < M; i += 1) {
        const deg = i / (M - 1) * span;
        xs.push(x0 + (x1 - x0) * i / (M - 1));
        for (let k = 0; k < 3; k += 1) ys[k].push(ym - amp * Math.sin(deg * DEG + shifts[k]) * ky);
      }
      ['A', 'B', 'C'].forEach(function (key, k) { line(xs, ys[k], COL[key], 1.8); });
      const cursorDeg = ((d.wt / DEG) % span + span) % span;
      const cxp = x0 + (x1 - x0) * cursorDeg / span;
      line([cxp, cxp], [yTop, yBot], '#ffffff', 1.2);
      const lf = ML.Mmf3.transformerCoreFlux(d.wt, amp);
      const vals = [lf.fa, lf.fb, lf.fc];
      ['A', 'B', 'C'].forEach(function (key, k) {
        ctx.fillStyle = COL[key];
        ctx.beginPath(); ctx.arc(cxp, ym - vals[k] * ky, 3.5, 0, Math.PI * 2); ctx.fill();
      });
      text('铁心柱磁通 Φ(t)', x0, 13, COL.text, 10);
      text('ωt = ' + Math.round(wtDeg) + '°', x1, 13, COL.text, 9, 'right');

      /* ---- right: 2D three-limb core topology, same loops as the 3D layer ---- */
      const rx0 = W * 0.57;
      const rx1 = W - 8;
      const ry0 = 28;
      const ry1 = H - 36;
      const coreW = Math.max(70, rx1 - rx0);
      const coreH = Math.max(70, ry1 - ry0);
      const limbW = coreW * 0.18;
      const gap = (coreW - limbW * 3) / 2;
      const yokeH = Math.max(7, coreH * 0.12);
      const limbTop = ry0 + yokeH;
      const limbH = Math.max(24, coreH - yokeH * 2);
      const limbBottom = limbTop + limbH;
      const lx = [rx0, rx0 + limbW + gap, rx0 + (limbW + gap) * 2];
      const midX = lx[1] + limbW / 2;
      const bA = Math.min(2.2, 1.65 * Math.abs(lf.fa));
      const bB = Math.min(2.2, 1.65 * Math.abs(lf.fb));
      const bC = Math.min(2.2, 1.65 * Math.abs(lf.fc));
      function rr(xa, ya, xb, yb, r) {
        const q = Math.max(0, Math.min(r, (xb - xa) / 2, (yb - ya) / 2));
        ctx.beginPath();
        ctx.moveTo(xa + q, ya);
        ctx.lineTo(xb - q, ya);
        ctx.quadraticCurveTo(xb, ya, xb, ya + q);
        ctx.lineTo(xb, yb - q);
        ctx.quadraticCurveTo(xb, yb, xb - q, yb);
        ctx.lineTo(xa + q, yb);
        ctx.quadraticCurveTo(xa, yb, xa, yb - q);
        ctx.lineTo(xa, ya + q);
        ctx.quadraticCurveTo(xa, ya, xa + q, ya);
      }
      /* yoke segments: left = ΦA, right = −ΦC */
      ctx.fillStyle = bColor(bA);
      ctx.fillRect(rx0, ry0, coreW / 2, yokeH);
      ctx.fillStyle = bColor(bC);
      ctx.fillRect(rx0 + coreW / 2, ry0, coreW / 2, yokeH);
      ctx.fillStyle = bColor(bA);
      ctx.fillRect(rx0, limbBottom, coreW / 2, yokeH);
      ctx.fillStyle = bColor(bC);
      ctx.fillRect(rx0 + coreW / 2, limbBottom, coreW / 2, yokeH);
      ctx.strokeStyle = 'rgba(6,10,16,0.55)';
      ctx.lineWidth = 0.9;
      ctx.strokeRect(rx0, ry0, coreW, yokeH);
      ctx.strokeRect(rx0, limbBottom, coreW, yokeH);
      /* limbs: B centre shows total ΦB, with a split line for the two half fluxes */
      ['A', 'B', 'C'].forEach(function (key, k) {
        ctx.fillStyle = bColor([bA, bB, bC][k]);
        ctx.fillRect(lx[k], limbTop, limbW, limbH);
        ctx.strokeRect(lx[k], limbTop, limbW, limbH);
      });
      ctx.strokeStyle = 'rgba(220,240,255,0.22)';
      ctx.beginPath();
      ctx.moveTo(midX, limbTop);
      ctx.lineTo(midX, limbBottom);
      ctx.stroke();

      /* closed left/right loops inside the iron, 3 nested lines */
      function loop(xL, xR, flux, color, signKey) {
        const t = Math.min(1, Math.abs(flux) / Math.max(0.08, amp));
        for (let n = -1; n <= 1; n += 1) {
          const inset = n * 3.2;
          rr(xL + inset, ry0 + yokeH * 0.5 + inset, xR - inset, limbBottom - yokeH * 0.5 - inset, 4.5 + n);
          ctx.strokeStyle = color;
          ctx.globalAlpha = 0.16 + 0.70 * t * (n === 0 ? 1 : 0.62);
          ctx.lineWidth = n === 0 ? 1.6 : 1;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        const dir = flux >= 0 ? 1 : -1;
        arrow(xL, ym + dir * 6, xL, ym - dir * 6, color, 2.2);
        return t;
      }
      const bLeftCenter = (midX + lx[1] + limbW) / 2;
      const tA = loop(lx[0] + limbW / 2, (lx[1] + midX) / 2, lf.fa, '#ff9a84');
      const tC = loop(bLeftCenter, lx[2] + limbW / 2, lf.fc, '#8ab4ff');
      /* B-half flow arrows: left half −ΦA, right half −ΦC */
      const dA = lf.fa >= 0 ? 7 : -7;
      const dC = lf.fc >= 0 ? 7 : -7;
      arrow((lx[1] + midX) / 2 - 3, ym - dA, (lx[1] + midX) / 2 - 3, ym + dA, '#ff9a84', 1.6);
      arrow(bLeftCenter + 3, ym - dC, bLeftCenter + 3, ym + dC, '#8ab4ff', 1.6);

      /* winding section ⊙ / ⊗: LV cyan r=0.43, HV amber r=0.64 (scaled) */
      const rows = [limbTop + limbH * 0.25, limbTop + limbH * 0.5, limbTop + limbH * 0.75];
      [-1, 1].forEach(function (side) {
        [0, 1, 2].forEach(function (k) {
          const wave = Math.sin(d.wt - k * Math.PI * 2 / 3 - (d.phase || 0));
          const hvOut = side < 0 ? wave >= 0 : wave < 0;
          const alpha = 0.22 + 0.74 * Math.min(1, Math.abs(wave));
          const xLV = lx[k] + limbW / 2 + side * limbW * 0.42;
          const xHV = lx[k] + limbW / 2 + side * limbW * 0.72;
          rows.forEach(function (yy) {
            ctx.globalAlpha = alpha;
            [[xLV, !hvOut, '#57dcff'], [xHV, hvOut, '#ffb45e']].forEach(function (p) {
              ctx.beginPath();
              ctx.arc(p[0], yy, 2.5, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(5,11,18,0.88)';
              ctx.fill();
              ctx.strokeStyle = p[2];
              ctx.lineWidth = 0.9;
              ctx.stroke();
              ctx.fillStyle = p[2];
              ctx.strokeStyle = p[2];
              if (p[1]) {
                ctx.beginPath(); ctx.arc(p[0], yy, 0.9, 0, Math.PI * 2); ctx.fill();
              } else {
                ctx.lineWidth = 0.9;
                ctx.beginPath();
                ctx.moveTo(p[0] - 1.2, yy - 1.2); ctx.lineTo(p[0] + 1.2, yy + 1.2);
                ctx.moveTo(p[0] + 1.2, yy - 1.2); ctx.lineTo(p[0] - 1.2, yy + 1.2);
                ctx.stroke();
              }
            });
            ctx.globalAlpha = 1;
          });
        });
      });
      text('2D 铁心磁通拓扑' + (d.short ? ' · 短路' : ''), rx0, H - 19, COL.text, 8);
      text('A ' + fmt(lf.fa / Math.max(amp, 1e-3)) + '  B ' + fmt(lf.fb / Math.max(amp, 1e-3)) + '  C ' + fmt(lf.fc / Math.max(amp, 1e-3)), rx0, H - 7, COL.dim, 7.5);
      text(bA > 1.65 || bB > 1.65 || bC > 1.65 ? '饱和' : '线性', rx1, H - 7, bA > 1.65 || bB > 1.65 || bC > 1.65 ? '#ff9a6b' : '#7ddfc0', 7, 'right');
      text('ΣΦ = ' + (Math.abs(lf.sum) < 5e-3 ? '0' : lf.sum.toFixed(2)), rx0, 22, COL.sum, 8);
    }

    /* ---- iron-core flux-density cloud map (BMap) ------------------- */
    const BMAP_STOPS = [
      [0.00, 22, 58, 112],
      [0.80, 40, 184, 148],
      [1.40, 242, 193, 46],
      [1.65, 232, 56, 40],
      [2.00, 150, 22, 26]
    ];
    function bColor(b) {
      const v = Math.max(0, Math.min(2, Number(b) || 0));
      for (let i = 1; i < BMAP_STOPS.length; i += 1) {
        const a = BMAP_STOPS[i - 1];
        const z = BMAP_STOPS[i];
        if (v <= z[0]) {
          const t = (v - a[0]) / Math.max(1e-6, z[0] - a[0]);
          return 'rgb(' + Math.round(a[1] + (z[1] - a[1]) * t) + ',' +
            Math.round(a[2] + (z[2] - a[2]) * t) + ',' +
            Math.round(a[3] + (z[3] - a[3]) * t) + ')';
        }
      }
      return 'rgb(150,22,26)';
    }
    function drawBColorbar(x, y, w, h) {
      if (h <= 0) return;
      const g = ctx.createLinearGradient(0, y + h, 0, y);
      BMAP_STOPS.forEach(function (s) {
        g.addColorStop(s[0] / 2, 'rgb(' + s[1] + ',' + s[2] + ',' + s[3] + ')');
      });
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(210,228,240,0.38)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, Math.max(1, w - 1), Math.max(1, h - 1));
      text('B/T', x + w / 2, y - 6, COL.dim, 7, 'center');
      [0, 0.8, 1.4, 1.65, 2].forEach(function (v) {
        const yy = y + h * (1 - v / 2);
        line([x - 4, x], [yy, yy], 'rgba(210,228,240,0.45)', 1);
        text(v === 0 ? '0' : v === 2 ? '2.0' : v === 1.65 ? '1.65' : String(v), x - 6, yy + 3, COL.dim, 7, 'right');
      });
    }
    function bRegion(bPeak) {
      if (bPeak < 1.18) return { label: '线性区', color: '#7ddfc0' };
      if (bPeak < 1.65) return { label: '膝点区', color: '#ffd27a' };
      return { label: '深饱和区', color: '#ff8a6b' };
    }
    /* 50W470（DW470-50）冷轧硅钢片典型实测 B-H 数据点：H [A/m] ↔ B [T]。
       用分段线性插值替代原先简单的 1.95·tanh(H/420) 经验式。 */
    const BH_50W470 = [
      [0, 0], [120, 0.6], [220, 1.0], [400, 1.3], [800, 1.48],
      [1500, 1.60], [3000, 1.71], [6000, 1.82], [10000, 1.92]
    ];
    const BH_H_MAX = BH_50W470[BH_50W470.length - 1][0];
    const BH_B_MAX = BH_50W470[BH_50W470.length - 1][1];
    function bhB(h) {
      const hh = Math.max(0, Number(h) || 0);
      for (let i = 1; i < BH_50W470.length; i += 1) {
        if (hh <= BH_50W470[i][0]) {
          const a = BH_50W470[i - 1];
          const z = BH_50W470[i];
          const t = (hh - a[0]) / Math.max(1e-6, z[0] - a[0]);
          return a[1] + (z[1] - a[1]) * t;
        }
      }
      const a = BH_50W470[BH_50W470.length - 2];
      const z = BH_50W470[BH_50W470.length - 1];
      const slope = (z[1] - a[1]) / Math.max(1e-6, z[0] - a[0]);
      return Math.min(2.0, z[1] + (hh - z[0]) * slope);
    }
    function bhH(b) {
      const bb = Math.max(0, Number(b) || 0);
      for (let i = 1; i < BH_50W470.length; i += 1) {
        if (bb <= BH_50W470[i][1]) {
          const a = BH_50W470[i - 1];
          const z = BH_50W470[i];
          const t = (bb - a[1]) / Math.max(1e-6, z[1] - a[1]);
          return a[0] + (z[0] - a[0]) * t;
        }
      }
      return BH_H_MAX;
    }
    function drawBHCurve(bPeak, x0, y0, x1, y1) {
      const gx0 = x0 + 16;
      const gy0 = y0 + 12;
      const gy1 = y1;
      if (x1 - gx0 < 24 || gy1 - gy0 < 30) return;
      /* 深饱和区底色，工作点进入后一眼可见。 */
      ctx.save();
      ctx.fillStyle = 'rgba(232,56,40,0.10)';
      ctx.fillRect(gx0, gy0, Math.max(1, x1 - gx0), Math.max(0, gy1 - 1.65 / 2 * (gy1 - gy0) - gy0));
      ctx.restore();
      line([gx0, gx0], [gy0, gy1], 'rgba(160,185,210,0.35)', 1);
      line([gx0, x1], [gy1, gy1], 'rgba(160,185,210,0.35)', 1);
      /* B 轴刻度（0 / 1.0 / 2.0 T），保持窄面板也能读。 */
      [0, 1, 2].forEach(function (v) {
        const yy = gy1 - v / 2 * (gy1 - gy0);
        line([gx0 - 2, gx0], [yy, yy], 'rgba(160,185,210,0.28)', 1);
        text(v === 0 ? '0' : v.toFixed(1), gx0 - 3, yy + 2, COL.dim, 6, 'right');
      });
      /* H 轴用 √ 比例：低场线性段展开，10 kA/m 深饱和段也能落在图内。 */
      const hx = function (h) {
        return gx0 + (x1 - gx0) * Math.sqrt(Math.max(0, Math.min(BH_H_MAX, h)) / BH_H_MAX);
      };
      const xs = [];
      const ys = [];
      for (let i = 0; i <= 64; i += 1) {
        const f = i / 64;
        xs.push(gx0 + (x1 - gx0) * f);
        ys.push(gy1 - bhB(BH_H_MAX * f * f) / 2 * (gy1 - gy0));
      }
      line(xs, ys, 'rgba(150,220,242,0.92)', 1.5);
      const kneeY = gy1 - 1.65 / 2 * (gy1 - gy0);
      line([gx0, x1], [kneeY, kneeY], 'rgba(232,56,40,0.34)', 1, [2, 3]);
      const b = Math.max(0, Math.min(BH_B_MAX, bPeak));
      const hh = bhH(b);
      const px = hx(hh);
      const py = gy1 - b / 2 * (gy1 - gy0);
      line([px, px], [py, gy1], 'rgba(255,210,122,0.55)', 1, [2, 2]);
      line([gx0, px], [py, py], 'rgba(255,210,122,0.55)', 1, [2, 2]);
      ctx.fillStyle = '#ffe08a';
      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fill();
      text('50W470 B-H 曲线', x0, y0 + 7, 'rgba(180,205,225,0.92)', 6.3);
      const right = px > x1 - 26;
      text(b.toFixed(2) + 'T', px + (right ? -3 : 3), py - 4, '#ffd27a', 7, right ? 'right' : 'left');
      text('H ' + Math.round(hh) + ' A/m', gx0, gy1 + 9, 'rgba(180,205,225,0.85)', 6.5);
      text('√H', x1, gy1 + 9, COL.dim, 6, 'right');
      const region = bRegion(b);
      text(region.label, x0, gy1 + 19, region.color, 7.5);
    }

    /* ---- DC machine: field quantities, air-gap waveform, 2D pole/armature map ---- */
    function dcField(d) {
      const Fm = Math.max(0.02, Math.min(1.9, Number(d.Fm) || 0));
      const phi = Number(d.phi) || 0;
      const ia = Number(d.ia) || 0;
      const load = Math.max(0, Math.min(1.25, Math.abs(ia) / 180));
      const solution = d.solution || null;
      const shiftDeg = solution ? solution.diagnostics.neutral.shiftDeg : (Number(d.shiftDeg) || 0);
      const bMain = Math.max(0.04, Math.min(1.95, 1.9 * Math.tanh(0.82 * Fm) + Math.max(0, phi - 1) * 0.12));
      const bm = d.bm === undefined ? ML.clamp(bMain / 1.9, 0.04, 1.2) : ML.clamp(Number(d.bm) || 0, 0, 1.2);
      return { Fm: Fm, phi: phi, ia: ia, load: load, shiftDeg: shiftDeg, bMain: bMain, bm: bm };
    }

    function drawDcWave(d) {
      const v = dcField(d);
      const x0 = 30;
      const x1 = Math.max(130, W * 0.56);
      const yTop = 32;
      const yBot = H - 26;
      const ym = (yTop + yBot) / 2;
      const ky = (yBot - yTop) / 2 / Math.max(1.02, v.bMain * 1.12);
      const shift = v.shiftDeg * DEG;
      ctx.strokeStyle = COL.grid;
      ctx.lineWidth = 1;
      for (let deg = 0; deg <= 360; deg += 45) {
        const x = x0 + (x1 - x0) * deg / 360;
        ctx.beginPath(); ctx.moveTo(x, yTop); ctx.lineTo(x, yBot); ctx.stroke();
        if (deg % 90 === 0) text(deg + '°', x, yBot + 13, COL.dim, 8, 'center');
      }
      line([x0, x1], [ym, ym], 'rgba(200,215,230,0.6)', 1);
      [-1, 1].forEach(function (s) {
        line([x0, x1], [ym - s * v.bMain * ky, ym - s * v.bMain * ky], COL.grid, 1, [2, 3]);
      });
      text((v.bMain).toFixed(2) + ' T', x0 - 3, ym - v.bMain * ky + 3, COL.dim, 7, 'right');
      text('0', x0 - 3, ym + 3, COL.dim, 7, 'right');
      const M = 181;
      const base = [];
      const actual = [];
      const xs = [];
      for (let i = 0; i < M; i += 1) {
        const th = i / (M - 1) * Math.PI * 2;
        xs.push(x0 + (x1 - x0) * i / (M - 1));
        base.push(v.bMain * Math.tanh(2.3 * Math.cos(th)));
        actual.push(v.bMain * Math.tanh(2.3 * Math.cos(th - shift)) * (1 + 0.035 * Math.cos(18 * th)));
      }
      line(xs, base.map(function (b) { return ym - b * ky; }), 'rgba(160,185,210,0.55)', 1.2, [4, 3]);
      line(xs, actual.map(function (b) { return ym - b * ky; }), '#57dcff', 2.1);
      [90, 270].forEach(function (deg) {
        const x = x0 + (x1 - x0) * deg / 360;
        line([x, x], [yTop, yBot], 'rgba(255,255,255,0.5)', 1, [2, 3]);
        text('G.N.', x + 3, yTop + 8, 'rgba(220,235,245,0.8)', 7);
      });
      const pn = ((90 + v.shiftDeg) % 360 + 360) % 360;
      if (Math.abs(shift) >= 0.035) {
        const pnx = x0 + (x1 - x0) * pn / 360;
        line([pnx, pnx], [yTop, yBot], 'rgba(255,203,122,0.9)', 1.2, [3, 2]);
        text('P.N.', pnx + 3, yBot - 4, '#ffcb7a', 7);
      }
      const wdeg = ((d.wt / DEG) % 360 + 360) % 360;
      const cxw = x0 + (x1 - x0) * wdeg / 360;
      line([cxw, cxw], [yTop, yBot], '#ffffff', 1.1);
      const curB = v.bMain * Math.tanh(2.3 * Math.cos(wdeg * DEG - shift));
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(cxw, ym - curB * ky, 3.5, 0, Math.PI * 2); ctx.fill();
      text('N极', x0 + 6, yTop + 10, COL.N, 8);
      text('S极', x0 + (x1 - x0) * 0.5 + 6, yBot - 6, COL.S, 8);
      text('气隙磁密 B(θ)', x0, 13, COL.text, 10);
      text('θ 机械角', x1, yBot + 13, COL.dim, 8, 'right');
      text('实线：含电枢反应 · 虚线：空载', x0, H - 5, COL.dim, 6.8);

      /* ---- right: 18-slot commutator ring + Ff + Fa = Fδ vector triangle ---- */
      const rx0 = x1 + 8;
      const rw = Math.max(70, W - rx0 - 6);
      const cx = x1 + (W - x1) / 2;
      const cy = 78;
      const R = Math.max(24, Math.min(rw / 2 - 7, 52));
      const iaSign = d.iaSign === undefined ? (v.ia >= 0 ? 1 : -1) : (d.iaSign >= 0 ? 1 : -1);
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(9,17,26,0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,190,215,0.42)';
      ctx.lineWidth = 1;
      ctx.stroke();
      const rs = R * 0.82;
      const rotorAngle = d.wt || 0;
      for (let i = 0; i < 18; i += 1) {
        const th = rotorAngle + i / 18 * Math.PI * 2;
        const px = cx - Math.cos(th) * rs;
        const py = cy + Math.sin(th) * rs;
        const out = Math.cos(th) * iaSign >= 0;
        ctx.beginPath();
        ctx.arc(px, py, 3.1, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(4,10,16,0.95)';
        ctx.fill();
        ctx.strokeStyle = out ? '#ffb45e' : '#57dcff';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = out ? '#ffb45e' : '#57dcff';
        ctx.strokeStyle = out ? '#ffb45e' : '#57dcff';
        if (out) {
          ctx.beginPath(); ctx.arc(px, py, 1.1, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px - 1.4, py - 1.4); ctx.lineTo(px + 1.4, py + 1.4);
          ctx.moveTo(px + 1.4, py - 1.4); ctx.lineTo(px - 1.4, py + 1.4);
          ctx.stroke();
        }
      }
      /* 90° 磁场视图下的同一投影：x=-u, y=+v。
       * G.N. 竖直；物理中性线方向 (sin shift, cos shift)，与 Fδ=(-Lf,Lq) 正交。
       * P.N. 标注在背离矢量三角的一端，G.N. 放在另一端，文字不会互相遮挡。 */
      line([cx, cx], [cy - R * 0.96, cy + R * 0.96], 'rgba(255,255,255,0.55)', 1, [3, 3]);
      const pnTop = shift >= 0;
      text('G.N.', cx + 4, cy + (pnTop ? R * 0.78 : -R * 0.78),
        'rgba(235,245,252,0.85)', 6.5, 'left');
      if (Math.abs(shift) >= 0.035) {
        const pdx = Math.sin(shift);
        const pdy = Math.cos(shift);
        line([cx - pdx * R, cx + pdx * R],
          [cy - pdy * R, cy + pdy * R],
          'rgba(255,203,122,0.95)', 1.1, [3, 2]);
        text('P.N.', cx + (pnTop ? -pdx : pdx) * R * 0.86 + 3,
          cy + (pnTop ? -pdy : pdy) * R * 0.86 + 2,
          '#ffcb7a', 6.5, 'left');
      }
      /* vector triangle: Ff (d-axis, left) + Fa (q-axis, down for shift>0) = Fδ。
       * 三矢量共用同一尺度 Lf/Lq，只按新投影方向重排文字。 */
      const bf = Math.max(0.08, Math.min(1.05, v.bm));
      const qEff = bf * Math.tan(shift);
      const vBase = R * 0.52;
      const vfit = Math.min(1, (R * 0.86) / Math.max(1e-6, Math.hypot(bf, qEff) * vBase));
      const Lf = bf * vBase * vfit;
      const Lq = qEff * vBase * vfit;
      arrow(cx, cy, cx - Lf, cy, '#ffc66b', 3.2);
      text('Ff', cx - Lf - 2, cy + (Lq >= 0 ? -6 : 11), '#ffc66b', 7, 'right');
      if (Math.abs(Lq) > 0.5) {
        arrow(cx - Lf, cy, cx - Lf, cy + Lq, '#ff6bd6', 3.2);
        arrow(cx, cy, cx - Lf, cy + Lq, 'rgba(87,220,255,0.96)', 3.8);
        text('Fa', cx - Lf - 4, cy + Lq * 0.5 + 2, '#ff9fe4', 7, 'right');
        text('Fδ', cx - Lf, cy + Lq + (Lq >= 0 ? 11 : -7), '#57dcff', 7, 'center');
      }

      const ry0 = Math.min(H - 52, cy + R + 20);
      text('Φ  ' + v.phi.toFixed(2) + ' p.u.', rx0, ry0, COL.text, 7);
      text('Ia ' + v.ia.toFixed(0) + ' A', rx0 + rw * 0.54, ry0, Math.abs(v.ia) > 120 ? '#ff9a6b' : COL.text, 7);
      text('Bm ' + v.bMain.toFixed(2) + ' T', rx0, ry0 + 13, '#ffd27a', 7);
      text('δ  ' + v.shiftDeg.toFixed(0) + '°', rx0 + rw * 0.54, ry0 + 13, '#ffcb7a', 7);
      text('Ff + Fa = Fδ', rx0, ry0 + 27, '#9fd8c8', 7);
    }

    /* 新 DC 绘图专用局部配色：浅色主题用深灰文字、深灰轴与深青主曲线；
     * 深色主题保留原配色。不修改共享 COL，也不影响其他绘图。 */
    function dcPalette() {
      const light = document.documentElement.getAttribute('data-theme') === 'light';
      if (light) {
        return {
          text: '#2b3540',
          axis: '#4d5a66',
          dim: '#5f6c78',
          pn: '#a86400',
          read: '#2b3540',
          warn: '#a15a00'
        };
      }
      return {
        text: COL.text,
        axis: COL.dim,
        dim: COL.dim,
        pn: '#ffcb7a',
        read: COL.text,
        warn: '#ffd27a'
      };
    }

    function drawDcBMap(d) {
      const v = dcField(d);
      const pal = dcPalette();
      const bMain = v.bMain;
      const yTop = 38;
      const yBot = H - 18;
      const leftW = Math.max(150, W * 0.57);
      const cx = 10 + leftW / 2;
      const cy = (yTop + yBot) / 2;
      const R = Math.max(28, Math.min(leftW / 2 - 12, (yBot - yTop) / 2 - 4));
      const yokeInner = R * 0.82;
      const rotorR = R * 0.56;
      const poleShoe = rotorR * (1 + (d.gapRatio || 0.021));
      const shaftR = R * 0.17;
      const top = -Math.PI;
      const bottom = 0;
      const halfPole = 0.86;
      const shift = v.shiftDeg * DEG;
      const asym = -Math.max(-1, Math.min(1, v.ia / 180));
      const bTopL = Math.max(0.02, Math.min(2.3, bMain * (1 + asym * 0.62)));
      const bTopR = Math.max(0.02, Math.min(2.3, bMain * (1 - asym * 0.48)));
      const bBotL = Math.max(0.02, Math.min(2.3, bMain * (1 - asym * 0.48)));
      const bBotR = Math.max(0.02, Math.min(2.3, bMain * (1 + asym * 0.62)));
      text('直流电机主磁极磁密 B', 10, 14, pal.text, 11);
      text('Fm ' + v.Fm.toFixed(2) + ' · Ia ' + v.ia.toFixed(0) + ' A · δ ' + v.shiftDeg.toFixed(0) + '°', 10, 27, pal.axis, 8);
      /* 机座/磁轭：径向 3 层 × 周向 24 细分渐变网格 */
      const DC_CARTER_K = 1.12;
      const DC_SLOT_LEAK_B = 0.05;
      const DC_YOKE_GAIN = [1.04, 1.0, 0.96];
      const DC_YOKE_CIRC = 24;
      for (let q = 0; q < DC_YOKE_CIRC; q += 1) {
        const a0 = top + q * Math.PI * 2 / DC_YOKE_CIRC;
        const a1 = top + (q + 1) * Math.PI * 2 / DC_YOKE_CIRC;
        const am = (a0 + a1) / 2;
        const by = bMain * 0.72 * (0.90 + 0.10 * Math.abs(Math.sin(am - top)));
        for (let l = 0; l < 3; l += 1) {
          const r0 = yokeInner + (R - yokeInner) * l / 3;
          const r1 = yokeInner + (R - yokeInner) * (l + 1) / 3;
          gridCell(cx, cy, r0, r1, a0, a1, bColor(by * DC_YOKE_GAIN[l]));
        }
      }
      ctx.strokeStyle = 'rgba(160,190,215,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, yokeInner, 0, Math.PI * 2);
      ctx.stroke();
      /* 主磁极 N/S：径向 3 层 × 周向 3 列网格；两半分别着色，体现电枢反应增/去磁。 */
      function poleGrid(a0, a1, b) {
        for (let l = 0; l < 3; l += 1) {
          const r0 = poleShoe + (yokeInner - poleShoe) * l / 3;
          const r1 = poleShoe + (yokeInner - poleShoe) * (l + 1) / 3;
          for (let q = 0; q < 3; q += 1) {
            const aa0 = a0 + (a1 - a0) * q / 3;
            const aa1 = a0 + (a1 - a0) * (q + 1) / 3;
            gridCell(cx, cy, r0, r1, aa0, aa1, bColor(b * (1.04 - 0.035 * l)));
          }
        }
      }
      poleGrid(top - halfPole, top, bTopL);
      poleGrid(top, top + halfPole, bTopR);
      poleGrid(bottom - halfPole, bottom, bBotL);
      poleGrid(bottom, bottom + halfPole, bBotR);
      /* 换向极（上下两个窄极，同样网格化） */
      const bInter = Math.max(0.04, bMain * (0.28 + 0.18 * v.load));
      [-0.14 - Math.PI / 2, Math.PI - 0.14 - Math.PI / 2].forEach(function (a0) {
        for (let l = 0; l < 3; l += 1) {
          const r0 = poleShoe + (yokeInner - poleShoe) * l / 3;
          const r1 = poleShoe + (yokeInner - poleShoe) * (l + 1) / 3;
          gridCell(cx, cy, r0, r1, a0, a0 + 0.28, bColor(bInter * (1.0 + 0.02 * l)));
        }
      });
      poleLetter('N', cx - (yokeInner + poleShoe) / 2, cy, '#ffffff');
      poleLetter('S', cx + (yokeInner + poleShoe) / 2, cy, '#e8f7ff');
      /* 18 槽电枢：槽内深蓝 0.05 T 漏磁底色 + 每齿径向 3 层 × 周向 3 列网格。 */
      ctx.beginPath();
      ctx.arc(cx, cy, rotorR, 0, Math.PI * 2);
      ctx.fillStyle = bColor(DC_SLOT_LEAK_B);
      ctx.fill();
      const step = Math.PI * 2 / 18;
      const dcToothGain = [1 + (DC_CARTER_K - 1) * 0.7, 1, DC_CARTER_K];
      for (let i = 0; i < 18; i += 1) {
        const sa = top + i * step;
        const disp = sa - top + shift;
        let bt = bMain * Math.abs(Math.cos(disp));
        bt *= 1 + 0.16 * v.load * Math.abs(Math.sin(disp));
        const halfA = step * 0.40;
        for (let l = 0; l < 3; l += 1) {
          const r0 = shaftR + (rotorR - shaftR) * l / 3;
          const r1 = shaftR + (rotorR - shaftR) * (l + 1) / 3;
          for (let q = 0; q < 3; q += 1) {
            const aa0 = sa - halfA + halfA * 2 * q / 3;
            const aa1 = sa - halfA + halfA * 2 * (q + 1) / 3;
            const cg = 0.98 + 0.01 * q;
            gridCell(cx, cy, r0, r1, aa0, aa1, bColor(Math.min(1.98, bt * dcToothGain[l] * cg)));
          }
        }
      }
      for (let i = 0; i < 18; i += 1) {
        const slotA = top + (i + 0.5) * step;
        ctx.beginPath();
        ctx.arc(cx, cy, rotorR + 0.5, slotA - step * 0.10, slotA + step * 0.10);
        ctx.arc(cx, cy, rotorR * 0.84, slotA + step * 0.10, slotA - step * 0.10, true);
        ctx.closePath();
        ctx.fillStyle = bColor(DC_SLOT_LEAK_B);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, shaftR, 0, Math.PI * 2);
      ctx.fillStyle = '#57626c';
      ctx.fill();
      ctx.strokeStyle = 'rgba(8,12,18,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
      text('18 槽', cx + rotorR * 0.52, cy + rotorR * 0.72, 'rgba(220,235,245,0.75)', 7, 'center');
      /* 几何中性线（竖直）与物理中性线（电枢反应偏移）。
       * 与 3D 同投影：P.N. 方向 (sin shift, cos shift)，与 Fδ=(-Lf,Lq) 正交。
       * P.N. 文字放在轴的上端，G.N. 放在下端；G.N. 再偏向 P.N. 下端对侧。 */
      line([cx, cx], [cy - R * 0.94, cy + R * 0.94], 'rgba(255,255,255,0.62)', 1, [3, 3]);
      const gnRight = Math.sin(shift) < 0;
      text('G.N.', cx + (gnRight ? 4 : -4), cy + R * 0.76,
        'rgba(235,245,252,0.85)', 7, gnRight ? 'left' : 'right');
      if (Math.abs(shift) >= 0.035) {
        const pdx = Math.sin(shift);
        const pdy = Math.cos(shift);
        line([cx - pdx * R, cx + pdx * R],
          [cy - pdy * R, cy + pdy * R], 'rgba(255,203,122,0.95)', 1.2, [3, 2]);
        text('P.N.', cx - pdx * R * 0.64 + 3,
          cy - pdy * R * 0.64 + 2, '#ffcb7a', 7, 'left');
      }
      /* 右侧 B-H 工作点 + 参数读数 */
      const maxB = Math.max(bTopL, bTopR, bBotL, bBotR, bInter, bMain);
      const rx0 = Math.max(leftW + 8, W * 0.64);
      drawBHCurve(Math.min(1.95, maxB), rx0, 30, W - 40, H - 92);
      drawBColorbar(W - 16, 36, 8, Math.max(24, H - 112));
      text('Φ ' + v.phi.toFixed(2) + ' p.u.', rx0, H - 56, pal.read, 7);
      text('Ia ' + v.ia.toFixed(0) + ' A', rx0, H - 43, Math.abs(v.ia) > 120 ? '#ff9a6b' : pal.read, 7);
      text('Bmax ' + maxB.toFixed(2) + ' T', rx0, H - 30, maxB > 1.65 ? pal.warn : pal.read, 7);
      text('δ ' + v.shiftDeg.toFixed(0) + '°', rx0, H - 17, pal.pn, 7);
      text('教学示意', 10, H - 8, pal.dim, 7);
    }

    function drawBMap(d) {
      if (d.kind === 'tf') {
        const amp = d.amp === undefined ? 1 : d.amp;
        const lf = ML.Mmf3.transformerCoreFlux(d.wt, amp);
        const bA = Math.min(2.2, 1.65 * Math.abs(lf.fa));
        const bB = Math.min(2.2, 1.65 * Math.abs(lf.fb));
        const bC = Math.min(2.2, 1.65 * Math.abs(lf.fc));
        const bMax = Math.max(bA, bB, bC);
        const coreX = 14;
        const coreY = 36;
        const coreW = Math.max(110, W * 0.54 - 20);
        const coreH = Math.max(90, H - 58);
        const limbW = coreW * 0.18;
        const gap = (coreW - limbW * 3) / 2;
        const yokeH = Math.max(9, coreH * 0.13);
        const limbTop = coreY + yokeH;
        const limbH = Math.max(20, coreH - yokeH * 2);
        const limbBottom = limbTop + limbH;
        const lx = [coreX, coreX + limbW + gap, coreX + (limbW + gap) * 2];
        const midX = lx[1] + limbW / 2;
        text('三相三柱铁心磁密分布', 10, 14, COL.text, 10);
        text('B = 1.65·|Φ| / 1.0 T · 4 个窗口内角 ×1.12', 10, 27, COL.dim, 7.5);
        /* finite-element style cells: radial bands × circumferential columns */
        function cells(x, y, w, h, cols, rows, b, gain) {
          const cw = w / cols;
          const rh = h / rows;
          for (let c = 0; c < cols; c += 1) {
            for (let r = 0; r < rows; r += 1) {
              const lift = 1 + (gain || 0) * (0.02 + 0.03 * Math.sin((c + 1) * 1.7 + r));
              ctx.fillStyle = bColor(b * lift);
              ctx.fillRect(x + c * cw, y + r * rh, cw + 0.4, rh + 0.4);
            }
          }
          ctx.strokeStyle = 'rgba(6,10,16,0.35)';
          ctx.lineWidth = 0.35;
          ctx.strokeRect(x, y, w, h);
        }
        cells(coreX, coreY, coreW / 2, yokeH, 12, 3, bA, 0.04);
        cells(midX, coreY, coreW / 2, yokeH, 12, 3, bC, 0.04);
        cells(coreX, limbBottom, coreW / 2, yokeH, 12, 3, bA, 0.04);
        cells(midX, limbBottom, coreW / 2, yokeH, 12, 3, bC, 0.04);
        cells(lx[0], limbTop, limbW, limbH, 3, 10, bA, 0.04);
        cells(lx[1], limbTop, limbW, limbH, 3, 10, bB, 0.04);
        cells(lx[2], limbTop, limbW, limbH, 3, 10, bC, 0.04);
        /* corner concentration: four inner corners around the centre limb */
        [[midX - limbW - 6, limbTop - 6, bA], [midX - 6, limbTop - 6, bC],
          [midX - limbW - 6, limbBottom - 6, bA], [midX - 6, limbBottom - 6, bC]].forEach(function (c) {
          ctx.fillStyle = bColor(c[2] * 1.12);
          ctx.fillRect(c[0], c[1], 12, 12);
          ctx.strokeStyle = 'rgba(255,235,180,0.45)';
          ctx.lineWidth = 0.6;
          ctx.strokeRect(c[0], c[1], 12, 12);
        });
        /* instantaneous flux arrows */
        const signs = [lf.fa >= 0 ? 1 : -1, lf.fb >= 0 ? 1 : -1, lf.fc >= 0 ? 1 : -1];
        const keys = ['A', 'B', 'C'];
        const bVals = [bA, bB, bC];
        for (let k = 0; k < 3; k += 1) {
          const cyL = limbTop + limbH / 2;
          const ay = Math.min(18, limbH * 0.22);
          if (bVals[k] > 0.02) {
            arrow(lx[k] + limbW / 2, cyL + signs[k] * ay, lx[k] + limbW / 2, cyL - signs[k] * ay, 'rgba(8,14,22,0.80)', 1.6);
          }
          text(keys[k] + ' ' + bVals[k].toFixed(2) + 'T', lx[k] + limbW / 2, coreY + coreH + 12, COL[keys[k]], 7.5, 'center');
        }
        [[coreX + coreW * 0.25, coreY + yokeH / 2, lf.yoke.upperAB],
          [coreX + coreW * 0.75, coreY + yokeH / 2, lf.yoke.upperBC],
          [coreX + coreW * 0.25, limbBottom + yokeH / 2, lf.yoke.lowerAB],
          [coreX + coreW * 0.75, limbBottom + yokeH / 2, lf.yoke.lowerBC]].forEach(function (y) {
          const dir = y[2] >= 0 ? 1 : -1;
          arrow(y[0] - 10 * dir, y[1], y[0] + 10 * dir, y[1], 'rgba(8,14,22,0.72)', 1.3);
        });
        const rx0 = Math.max(coreX + coreW + 8, W * 0.61);
        drawBHCurve(Math.min(1.95, bMax), rx0, 30, W - 40, H - 62);
        drawBColorbar(W - 16, 36, 8, Math.max(24, H - 86));
        text('Bmax ' + bMax.toFixed(2) + ' T', rx0, H - 28, bMax > 1.65 ? '#ff9a6b' : '#ffd27a', 8);
        text(bMax > 1.65 ? '过压 · 铁心深饱和' : '膝点前线性区', rx0, H - 16, bMax > 1.65 ? '#ffb36b' : COL.dim, 7);
        text('瞬时磁密 · 50W470', rx0, H - 6, COL.dim, 7);
        return;
      }
      if (d.kind === 'dc') {
        drawDcBMap(d);
        return;
      }

      const Fm = d.Fm || 1;
      const pairs = Math.max(1, Math.min(4, Math.round(d.polePairs || 1)));
      const smp = ML.Mmf3.sample(GRID, d.wt, { Fm: Fm, caseConfig: d.caseConfig, polePairs: pairs });
      const alpha = smp.vector.angle;
      const bPeak = Math.min(1.98, 1.98 * Math.tanh(0.68 * smp.vector.mag));
      const loadRatio = Math.max(0, Math.min(1.5, Number(d.loadRatio) || 0));
      const twist = loadRatio * 0.30;
      const yTop = 34;
      const yBot = H - 20;
      const leftW = Math.max(140, W * 0.60);
      const cx = 10 + leftW / 2;
      const cy = (yTop + yBot) / 2;
      const R = Math.max(24, Math.min(leftW / 2 - 10, (yBot - yTop) / 2));
      const yokeInner = R * 0.80;
      const toothTip = R * 0.59;
      const rotorR = Math.max(6, toothTip - Math.max(2.5, R * 0.075));
      const shaftR = R * 0.19;
      const nTeeth = 24;
      const step = Math.PI * 2 / nTeeth;
      const toothHalf = step * 0.29;
      const CARTER_K = 1.12;
      const SLOT_LEAK_B = 0.05;
      const TOOTH_GAIN = [CARTER_K, 1, 1 + (CARTER_K - 1) * 0.7];
      text('定子铁心磁密 B(θm) · ' + (pairs * 2) + ' 极', 10, 14, COL.text, 10);
      text('B_peak = ' + bPeak.toFixed(2) + ' T · 24 齿', 10, 27, bRegion(bPeak).color, 8);
      /* stator yoke: 24 pole-pitch cells × radial 3 layers × 2 circumferential */
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.arc(cx, cy, yokeInner, 0, Math.PI * 2, true);
      ctx.closePath();
      ctx.fillStyle = 'rgba(18,28,38,0.92)';
      ctx.fill();
      const YOKE_LAYERS = 3;
      const YOKE_CIRC = 2;
      const YOKE_GAIN = [1.05, 1.0, 0.96];
      for (let i = 0; i < nTeeth; i += 1) {
        const sa = -Math.PI / 2 + i * step;
        const arg = pairs * sa + alpha;
        const by = bPeak * 0.68 * Math.abs(Math.cos(arg + twist * Math.cos(arg)));
        for (let l = 0; l < YOKE_LAYERS; l += 1) {
          const r0 = yokeInner + (R - yokeInner) * l / YOKE_LAYERS;
          const r1 = yokeInner + (R - yokeInner) * (l + 1) / YOKE_LAYERS;
          for (let q = 0; q < YOKE_CIRC; q += 1) {
            const a0 = sa - step * 0.5 + step * q / YOKE_CIRC;
            const a1 = sa - step * 0.5 + step * (q + 1) / YOKE_CIRC;
            const ripple = 1 + 0.035 * Math.cos(nTeeth * ((a0 + a1) / 2 - sa));
            gridCell(cx, cy, r0, r1, a0, a1, bColor(by * YOKE_GAIN[l] * ripple));
          }
        }
      }
      /* slot leakage background + bore */
      ctx.beginPath();
      ctx.arc(cx, cy, yokeInner, 0, Math.PI * 2);
      ctx.arc(cx, cy, toothTip, 0, Math.PI * 2, true);
      ctx.closePath();
      ctx.fillStyle = bColor(SLOT_LEAK_B);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, toothTip, 0, Math.PI * 2);
      ctx.fillStyle = '#081018';
      ctx.fill();
      /* 24 stator teeth: 3 radial × 3 circumferential finite-element cells */
      const TOOTH_LAYERS = 3;
      const TOOTH_CIRC = 3;
      for (let i = 0; i < nTeeth; i += 1) {
        const sa = -Math.PI / 2 + i * step;
        const arg = pairs * sa + alpha;
        const bt = bPeak * Math.abs(Math.cos(arg + twist * Math.sin(arg)));
        const w0 = toothTip * Math.tan(toothHalf) * 0.92;
        const w1 = yokeInner * Math.tan(toothHalf);
        for (let l = 0; l < TOOTH_LAYERS; l += 1) {
          const r0 = toothTip + (yokeInner - toothTip) * l / TOOTH_LAYERS;
          const r1 = toothTip + (yokeInner - toothTip) * (l + 1) / TOOTH_LAYERS;
          const hw0 = w0 + (w1 - w0) * l / TOOTH_LAYERS;
          const hw1 = w0 + (w1 - w0) * (l + 1) / TOOTH_LAYERS;
          for (let q = 0; q < TOOTH_CIRC; q += 1) {
            const f0 = -1 + 2 * q / TOOTH_CIRC;
            const f1 = -1 + 2 * (q + 1) / TOOTH_CIRC;
            const cg = 0.97 + 0.03 * q;
            toothCell(cx, cy, sa, r0, r1, hw0, hw1, f0, f1, bColor(bt * TOOTH_GAIN[l] * cg));
          }
        }
      }
      /* rotor core: same 2p spatial B wave */
      ctx.beginPath();
      ctx.arc(cx, cy, rotorR, 0, Math.PI * 2);
      ctx.fillStyle = '#1f2b36';
      ctx.fill();
      for (let i = 0; i < nTeeth; i += 1) {
        const sa = -Math.PI / 2 + i * step;
        const br = bPeak * 0.92 * Math.abs(Math.cos(pairs * sa + alpha));
        ctx.beginPath();
        ctx.arc(cx, cy, rotorR, sa - step * 0.5, sa + step * 0.5);
        ctx.arc(cx, cy, shaftR, sa + step * 0.5, sa - step * 0.5, true);
        ctx.closePath();
        ctx.fillStyle = bColor(br);
        ctx.fill();
        ctx.strokeStyle = 'rgba(8,12,18,0.35)';
        ctx.lineWidth = 0.5;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, shaftR, 0, Math.PI * 2);
      ctx.fillStyle = '#57626c';
      ctx.fill();
      ctx.strokeStyle = 'rgba(8,12,18,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(160,190,215,0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, yokeInner, 0, Math.PI * 2); ctx.stroke();
      /* 2p N/S labels inside the rotor section */
      if (bPeak > 0.05) {
        const mech = alpha / pairs;
        for (let k = 0; k < pairs; k += 1) {
          const aN = mech + k * Math.PI * 2 / pairs;
          const aS = aN + Math.PI / pairs;
          const rr = rotorR * 0.60;
          poleLetter('N', cx + Math.cos(aN) * rr, cy - Math.sin(aN) * rr, '#ffffff', 8);
          poleLetter('S', cx + Math.cos(aS) * rr, cy - Math.sin(aS) * rr, '#e8f7ff', 8);
        }
      }
      const rx0 = Math.max(leftW + 6, W * 0.61);
      drawBHCurve(bPeak, rx0, 30, W - 40, H - 58);
      drawBColorbar(W - 16, 34, 8, H - 70);
      text('24 齿 · 2p=' + (pairs * 2) + ' · Kδ≈1.12 · 槽内 0.05 T', 10, H - 8, COL.dim, 6.8);
      text(bPeak > 1.55 ? '齿部进入饱和膝点区' : '铁心处于膝点前线性区', rx0, H - 10, bPeak > 1.55 ? '#ffb36b' : COL.dim, 8);
    }

    function draw(d) {
      if (!d) return;
      lastData = d;
      if (el.hidden) return;
      fit();
      ctx.clearRect(0, 0, W, H);
      if (showBMap) drawBMap(d);
      else if (d.kind === 'mmf') drawMmf(d);
      else if (d.kind === 'tf') drawTf(d);
      else if (d.kind === 'dc') drawDcWave(d);
    }
    function setVisible(on) { el.hidden = !on; }
    return { el: el, draw: draw, setVisible: setVisible };
  }

  ML.FieldPanel = { create: create };
})(window);
