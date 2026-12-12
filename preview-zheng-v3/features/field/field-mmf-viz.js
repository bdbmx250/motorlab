/* Three.js layers for teaching MMF / flux visualization (r128).
 * v2: normal-blended, saturated, depth-test-free geometry so the pulsation is
 * always readable on top of the machine body.  Phase A red, B yellow, C blue. */
(function (global) {
  const ML = global.MotorLab;
  const THREE = global.THREE;

  const COLORS = {
    A: 0xff2d2d,
    B: 0xffd21a,
    C: 0x2f7bff,
    sum: 0xffffff,
    resultant: 0x6b8cff,
    fwd: 0xc06bff,
    bwd: 0xff8a1f,
    zero: 0x9fb3c8,
    leak: 0xff5fa2,
    dcMain: 0x35e0ff,
    dcArm: 0xffa21f,
    neutral: 0xff3df2,
    plus: 0xff3b3b,
    minus: 0x2f8bff,
    /* N/S teaching lobes: orange-amber, kept apart from phase-A red #ff2d2d */
    lobeN: 0xe07018,
    lobeS: 0x1a6ad4
  };
  const PHASE_KEYS = ['A', 'B', 'C'];
  const RENDER_ORDER = 40;

  function mat(hex, opacity) {
    return new THREE.MeshBasicMaterial({
      color: hex,
      transparent: true,
      opacity: opacity === undefined ? 0.95 : opacity,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide
    });
  }

  function tagMesh(mesh, order) {
    mesh.renderOrder = RENDER_ORDER + (order || 0);
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Plane basis: point(r, θ) = origin + u·r·cosθ + v·r·sinθ */
  function makeBasis(o) {
    return {
      origin: new THREE.Vector3().fromArray(o.origin || [0, 0, 0]),
      u: new THREE.Vector3().fromArray(o.u || [1, 0, 0]),
      v: new THREE.Vector3().fromArray(o.v || [0, 1, 0])
    };
  }
  function planePoint(basis, r, th, out) {
    const c = Math.cos(th) * r;
    const s = Math.sin(th) * r;
    out.x = basis.origin.x + basis.u.x * c + basis.v.x * s;
    out.y = basis.origin.y + basis.u.y * c + basis.v.y * s;
    out.z = basis.origin.z + basis.u.z * c + basis.v.z * s;
    return out;
  }

  /**
   * Closed polar strip around the air gap. setRadii(inner[i], outer[i]) per sample.
   * Used both as a thick curve (r±w) and as a filled area (R … R+F).
   */
  function makePolarStrip(basis, n, hex, opacity, order) {
    const positions = new Float32Array((n + 1) * 2 * 3);
    const index = [];
    for (let i = 0; i < n; i += 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      index.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(index);
    const material = mat(hex, opacity);
    const mesh = tagMesh(new THREE.Mesh(geo, material), order);
    const tmp = new THREE.Vector3();
    function setRadii(thetas, inner, outer) {
      for (let i = 0; i <= n; i += 1) {
        const k = i % n;
        const th = i === n ? thetas[0] + Math.PI * 2 : thetas[k];
        planePoint(basis, inner[k], th, tmp);
        positions[i * 6] = tmp.x; positions[i * 6 + 1] = tmp.y; positions[i * 6 + 2] = tmp.z;
        planePoint(basis, outer[k], th, tmp);
        positions[i * 6 + 3] = tmp.x; positions[i * 6 + 4] = tmp.y; positions[i * 6 + 5] = tmp.z;
      }
      geo.attributes.position.needsUpdate = true;
    }
    return { mesh: mesh, material: material, setRadii: setRadii };
  }

  /** Lobe r(φ)=size·cos(φ−dir), |φ−dir|≤90° — the polar plot of one pulsating cos field. */
  function makeLobe(basis, hex, opacity, order) {
    const M = 40;
    const positions = new Float32Array((M + 2) * 3);
    const index = [];
    for (let i = 1; i <= M; i += 1) index.push(0, i, i + 1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(index);
    const material = mat(hex, opacity);
    const mesh = tagMesh(new THREE.Mesh(geo, material), order);
    const tmp = new THREE.Vector3();
    function set(size, dir) {
      if (size < 0.01) { mesh.visible = false; return; }
      mesh.visible = true;
      positions[0] = basis.origin.x; positions[1] = basis.origin.y; positions[2] = basis.origin.z;
      for (let i = 0; i <= M; i += 1) {
        const phi = -Math.PI / 2 + Math.PI * i / M;
        planePoint(basis, size * Math.cos(phi), dir + phi, tmp);
        positions[(i + 1) * 3] = tmp.x; positions[(i + 1) * 3 + 1] = tmp.y; positions[(i + 1) * 3 + 2] = tmp.z;
      }
      geo.attributes.position.needsUpdate = true;
    }
    return { mesh: mesh, material: material, set: set };
  }

  /** Arrow (cylinder + cone) re-posed every frame with set(from, to). */
  function makeArrow(hex, radius, opacity, order) {
    const group = new THREE.Group();
    const material = mat(hex, opacity);
    const r = radius || 0.03;
    const shaft = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 10), material), order);
    const head = tagMesh(new THREE.Mesh(new THREE.ConeGeometry(r * 2.6, 1, 14), material), order);
    group.add(shaft);
    group.add(head);
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    function set(from, to) {
      dir.subVectors(to, from);
      const len = dir.length();
      if (len < 0.012) {
        group.visible = false;
        return;
      }
      group.visible = true;
      dir.divideScalar(len);
      const headLen = Math.min(len * 0.45, r * 6.5);
      const shaftLen = Math.max(0.001, len - headLen);
      shaft.scale.set(1, shaftLen, 1);
      tmp.copy(from).addScaledVector(dir, shaftLen * 0.5);
      shaft.position.copy(tmp);
      shaft.quaternion.setFromUnitVectors(up, dir);
      head.scale.set(1, headLen, 1);
      tmp.copy(from).addScaledVector(dir, shaftLen + headLen * 0.5);
      head.position.copy(tmp);
      head.quaternion.copy(shaft.quaternion);
    }
    return { group: group, material: material, set: set };
  }

  /**
   * Headless vector guide: a thin shaft plus a terminal dot, re-posed with
   * set(from, to).  Used for resultants, rotor axes and decomposition helpers so
   * their direction and magnitude stay readable without adding a second set of
   * central arrowheads beside the three A/B/C phase arrows.
   */
  function makeVectorRay(hex, radius, opacity, order) {
    const group = new THREE.Group();
    const material = mat(hex, opacity === undefined ? 0.9 : opacity);
    const r = radius || 0.022;
    const shaft = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 8), material), order);
    const tip = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(r * 2.1, 10, 8), material), order);
    group.add(shaft);
    group.add(tip);
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    function set(from, to) {
      dir.subVectors(to, from);
      const len = dir.length();
      if (len < 0.012) {
        group.visible = false;
        return;
      }
      group.visible = true;
      dir.divideScalar(len);
      const dot = r * 2.1;
      const shaftLen = Math.max(0.001, len - dot * 0.65);
      shaft.scale.set(1, shaftLen, 1);
      tmp.copy(from).addScaledVector(dir, shaftLen * 0.5);
      shaft.position.copy(tmp);
      shaft.quaternion.setFromUnitVectors(up, dir);
      tmp.copy(from).addScaledVector(dir, len - dot * 0.65);
      tip.position.copy(tmp);
    }
    return { group: group, material: material, set: set };
  }


  function orientGroup(basis) {
    const root = new THREE.Group();
    root.position.copy(basis.origin);
    const normal = new THREE.Vector3().crossVectors(basis.u, basis.v).normalize();
    const orient = new THREE.Matrix4().makeBasis(basis.u.clone().normalize(), basis.v.clone().normalize(), normal);
    root.quaternion.setFromRotationMatrix(orient);
    return root;
  }

  /**
   * Two-pole sinusoidal field as a pair of solid N/S orange-slice lobes that
   * fill the bore and air-gap cross-section. No ring of flux tubes.
   * set(angle, level) turns the pair with the resultant.
   */
  function makeOrangeLobes(basis, radius, hexN, hexS) {
    const root = orientGroup(basis);
    const spinner = new THREE.Group();
    root.add(spinner);

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(size, size);
    const colN = new THREE.Color(hexN);
    const colS = new THREE.Color(hexS);
    let polePairs = 1;

    /* Repaint 2p alternating sectors so a p-pole machine no longer looks like
     * the 2-pole equivalent.  Colours stay N/S; the field axis is still at 0. */
    function paint(pairs) {
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          const u = (x + 0.5) / size * 2 - 1;
          const v = 1 - (y + 0.5) / size * 2;
          const r = Math.hypot(u, v);
          const i = (y * size + x) * 4;
          if (r > 1) continue;
          const cth = r < 1e-4 ? 1 : Math.cos(pairs * Math.atan2(v, u));
          const col = cth >= 0 ? colN : colS;
          /* Fill each sector solid so the lobes survive the light-theme viewport saturate. */
          const a = 0.88 + 0.12 * Math.min(1, Math.abs(cth) / 0.12);
          img.data[i] = Math.round(col.r * 255);
          img.data[i + 1] = Math.round(col.g * 255);
          img.data[i + 2] = Math.round(col.b * 255);
          img.data[i + 3] = Math.round(Math.min(1, a) * 255);
        }
      }
      ctx.putImageData(img, 0, 0);
    }
    paint(1);
    const tex = new THREE.CanvasTexture(canvas);
    const diskMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.96,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    spinner.add(tagMesh(new THREE.Mesh(new THREE.CircleGeometry(radius, 96), diskMat), 1));

    function set(angle, level) {
      const on = level > 0.04;
      root.visible = on;
      if (!on) return;
      spinner.rotation.z = angle;
      diskMat.opacity = 0.88 + 0.12 * level;
    }
    function setPolePairs(next) {
      const n = Math.max(1, Math.min(4, Math.round(next || 1)));
      if (n === polePairs) return;
      polePairs = n;
      paint(n);
      tex.needsUpdate = true;
    }
    return { group: root, set: set, setPolePairs: setPolePairs };
  }

  /**
   * DC main flux: a sparse, evenly spaced family of open N -> S flux lines.
   *
   * Local plane: u = +Y is the N-pole axis, v = +Z is the brush axis; the N
   * shoe is centred on u=+poleIn and the S shoe on u=-poleIn.  Each of the
   * `lines` seed lines is a shallow C1 sine-guided arc that lands on two
   * *different* points of the curved shoe faces:
   * (u,v) = (±sqrt(poleIn^2 - v^2), v).  The lines are therefore local N->S
   * main-flux segments; their return path lies outside this cross-section and
   * is intentionally not forced through a shared pole tip.
   *
   * Load warp.  Let q in [0,1] run from the N shoe to the S shoe, u the local
   * vertical coordinate, k = tan(shift) (shift is the signed physical-neutral
   * angle already computed in createDcField), and
   *
   *   W(q) = sin^2(pi q)                  (0 at both shoes, 1 at mid-gap)
   *   G(u) = normalized odd C1 S-curve    (G(0)=G'(0)=0, |G|<=1)
   *   D(u,q) = W(q) * (k u + 0.16 k G(u))
   *   B(q) = bowAmp sin(pi q) (0.35 + 0.65 |v0| / zMax)
   *   v_line(u,q) = v0 + D(u,q) + B(q)
   *
   * W anchors both ends on the shoe arc, while dD/du = k at mid-gap, so the
   * central flux direction is perpendicular to the displayed physical neutral
   * line (angle pi/2 + shift).  G adds the gentle S-shaped armature-reaction
   * distortion without changing that neutral direction.  The shift-independent
   * bow B is the same smooth arch for every line and vanishes on both shoes,
   * so reversals of k only reverse D continuously.  For Ba=0 shift=0 and D=0:
   * equally spaced shallow arcs rather than ruler-straight vertical lines.  The
   * odd sign of k reverses the warp for reverse armature current, and the
   * smooth W taper keeps every tangent finite and every curve simple (u is
   * monotone, and the small line-to-line difference in W is numerically checked
   * not to close the 9-point spacing).  The ribbon half-width is also tapered
   * with a smoothstep near both ends, giving rounded tips instead of knife-cut
   * flat caps.
   *
   * Geometry stays in the local XY plane and is mapped by orientGroup to the
   * world YZ cross-section; no vertices are placed edge-on to the camera.
   */
  function makeDcMainFlux(basis, hexN, hexS, options) {
    const o = options || {};
    const root = orientGroup(basis);
    const poleIn = o.poleShoeInner === undefined ? 0.876 : o.poleShoeInner;
    const poleArcHalf = o.poleArcHalf === undefined ? 0.54 : o.poleArcHalf;
    /* Keep the farthest end a little inside the curved shoe arc, not on its
     * corner.  0.52 of the iron arc keeps the bundle at about 0.62 of the
     * previous 0.82 span, still on the coloured N/S inset. */
    const arcHalf = Math.max(0.18, Math.min(0.32, poleArcHalf * 0.52));
    const count = Math.max(6, Math.min(11, Math.round(o.lines === undefined ? 9 : o.lines)));
    const SEG = 320;
    /* Small extra vertical stub into each shoe: 0.035 of the half-height. */
    const endFrac = 0.035;
    const qStart = -endFrac;
    const qEnd = 1 + endFrac;
    const nPts = SEG + 1;
    const colorHalf = (o.lineWidth === undefined ? 0.0115 : o.lineWidth) * 0.5;
    const underHalf = (o.haloWidth === undefined ? 0.024 : o.haloWidth) * 0.5;
    const colN = new THREE.Color(hexN === undefined ? COLORS.plus : hexN);
    const colS = new THREE.Color(hexS === undefined ? COLORS.minus : hexS);
    const waveScale = 0.16;
    /* Above the largest physical shift this model can produce
     * (atan2(0.935, 1)*0.85 = 0.639 rad); the clamp is only a numerical guard.
     */
    const shiftLimit = 0.66;

    const lineMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const underMat = new THREE.MeshBasicMaterial({
      color: 0x071018,
      transparent: true,
      opacity: 0.34,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const markerMat = new THREE.MeshBasicMaterial({
      color: 0xfff0b8,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    /* Open polyline ribbon: nPts centre samples, two vertices per sample and
     * nPts-1 quads.  No seam vertex because these lines are intentionally open. */
    const index = [];
    for (let i = 0; i < nPts - 1; i += 1) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    function makeGeo(withColor) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nPts * 2 * 3), 3));
      if (withColor) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nPts * 2 * 3), 3));
      geo.setIndex(index);
      return geo;
    }

    /* Equal lateral spacing at the gap mid-plane: v0_j is uniform.  This is
     * the visual "equally spaced" requirement; the corresponding shoe angles
     * vary as asin(v0_j/poleIn), so the ends are spread over the arc rather
     * than sharing one tip. */
    const zMax = poleIn * Math.sin(arcHalf);
    const lines = [];
    for (let j = 0; j < count; j += 1) {
      const z0 = count > 1 ? -zMax + 2 * zMax * j / (count - 1) : 0;
      const uTop = Math.sqrt(Math.max(0.0001, poleIn * poleIn - z0 * z0));
      const underGeo = makeGeo(false);
      const colorGeo = makeGeo(true);
      const under = tagMesh(new THREE.Mesh(underGeo, underMat), 2);
      const color = tagMesh(new THREE.Mesh(colorGeo, lineMat), 3);
      root.add(under);
      root.add(color);
      lines.push({
        z0: z0,
        uTop: uTop,
        underGeo: underGeo,
        colorGeo: colorGeo,
        uy: new Float32Array(nPts),
        vz: new Float32Array(nPts)
      });
    }

    /* One small arrowhead on every other line.  It is a flat chevron in the
     * same cross-section plane, not a second 3-D arrow set. */
    const markerLines = [];
    for (let j = 0; j < count; j += 2) markerLines.push(j);
    const markerGeo = new THREE.BufferGeometry();
    markerGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(markerLines.length * 3 * 3), 3));
    const markerMesh = tagMesh(new THREE.Mesh(markerGeo, markerMat), 5);
    root.add(markerMesh);

    /* Normalised odd C1 S-curve: x^3 e^{-x^2} has a smooth zero slope at the
     * axial centre; dividing by its maximum keeps |G| <= 1. */
    function dcWave(u) {
      const x = u / 0.46;
      const x2 = x * x;
      return x * x2 * Math.exp(-x2) / 0.410;
    }
    function clamp01(x) {
      return x < 0 ? 0 : (x > 1 ? 1 : x);
    }
    /* Gentle teaching bow: a C1 sine arch that vanishes on both shoe faces and
     * is scaled by each line's lateral position.  It does not depend on the
     * shift sign, so reversing the armature current only reverses the smooth
     * S-warp d; the bow itself stays continuous (no jump at shift = 0). */
    const bowAmp = 0.045;
    function samplePoint(line, k, q) {
      const u = line.uTop * (1 - 2 * q);
      const qc = clamp01(q);
      const s = Math.sin(Math.PI * qc);
      const taper = s * s;
      /* D=0 exactly on both shoe faces; dD/du=k at the mid-gap line. */
      const d = taper * (k * u + waveScale * k * dcWave(u));
      const bow = bowAmp * Math.sin(Math.PI * qc) * (0.35 + 0.65 * Math.abs(line.z0) / Math.max(zMax, 1e-6));
      return { u: u, v: line.z0 + d + bow };
    }

    function rebuild(shift) {
      const k = Math.tan(Math.max(-shiftLimit, Math.min(shiftLimit, shift)));
      lines.forEach(function (line) {
        const uy = line.uy;
        const vz = line.vz;
        const cp = line.colorGeo.attributes.position.array;
        const up = line.underGeo.attributes.position.array;
        const cc = line.colorGeo.attributes.color.array;
        let i;
        for (i = 0; i < nPts; i += 1) {
          const q = qStart + (qEnd - qStart) * i / (nPts - 1);
          const p = samplePoint(line, k, q);
          uy[i] = p.u;
          vz[i] = p.v;
        }
        for (i = 0; i < nPts; i += 1) {
          const prev = i === 0 ? 0 : i - 1;
          const next = i === nPts - 1 ? nPts - 1 : i + 1;
          const tx = uy[next] - uy[prev];
          const ty = vz[next] - vz[prev];
          const len = Math.hypot(tx, ty) || 1;
          const nx = -ty / len;
          const ny = tx / len;
          const q = qStart + (qEnd - qStart) * i / (nPts - 1);
          const qc = clamp01(q);
          /* Rounded, smoothstepped end taper: full width in the middle, a
           * slender rounded point at both shoe ends (no flat knife cut). */
          const edge = Math.min(1, Math.min(qc, 1 - qc) / 0.055);
          const edgeTaper = edge * edge * (3 - 2 * edge);
          const wScale = 0.12 + 0.88 * edgeTaper;
          const halfColor = colorHalf * wScale;
          const halfUnder = underHalf * wScale;
          const o6 = i * 6;
          /* Local (u, v, 0): orientGroup maps local X/Y to plane u/v, so the
           * ribbon lies in the machine cross-section instead of edge-on. */
          cp[o6] = uy[i] + nx * halfColor;
          cp[o6 + 1] = vz[i] + ny * halfColor;
          cp[o6 + 2] = 0;
          cp[o6 + 3] = uy[i] - nx * halfColor;
          cp[o6 + 4] = vz[i] - ny * halfColor;
          cp[o6 + 5] = 0;
          up[o6] = uy[i] + nx * halfUnder;
          up[o6 + 1] = vz[i] + ny * halfUnder;
          up[o6 + 2] = 0;
          up[o6 + 3] = uy[i] - nx * halfUnder;
          up[o6 + 4] = vz[i] - ny * halfUnder;
          up[o6 + 5] = 0;
          const mix = qc;
          const cr = colN.r + (colS.r - colN.r) * mix;
          const cg = colN.g + (colS.g - colN.g) * mix;
          const cb = colN.b + (colS.b - colN.b) * mix;
          cc[o6] = cr; cc[o6 + 1] = cg; cc[o6 + 2] = cb;
          cc[o6 + 3] = cr; cc[o6 + 4] = cg; cc[o6 + 5] = cb;
        }
        line.colorGeo.attributes.position.needsUpdate = true;
        line.underGeo.attributes.position.needsUpdate = true;
        line.colorGeo.attributes.color.needsUpdate = true;
        line.colorGeo.computeBoundingSphere();
        line.underGeo.computeBoundingSphere();
      });

      /* Flat chevrons: tip points toward increasing q (N -> S). */
      const mp = markerGeo.attributes.position.array;
      const qa = 0.62;
      const qaEdge = Math.min(1, Math.min(qa, 1 - qa) / 0.055);
      const qaTaper = qaEdge * qaEdge * (3 - 2 * qaEdge);
      const arrowScale = 0.12 + 0.88 * qaTaper;
      const halfLen = 0.030 * arrowScale;
      const halfW = 0.020 * arrowScale;
      let mo = 0;
      markerLines.forEach(function (j) {
        const line = lines[j];
        const a = samplePoint(line, k, qa - 0.018);
        const b = samplePoint(line, k, qa + 0.018);
        const p = samplePoint(line, k, qa);
        let tu = b.u - a.u;
        let tv = b.v - a.v;
        const tlen = Math.hypot(tu, tv) || 1;
        tu /= tlen;
        tv /= tlen;
        const nu = -tv;
        const nv = tu;
        mp[mo] = p.u + tu * halfLen; mp[mo + 1] = p.v + tv * halfLen; mp[mo + 2] = 0;
        mp[mo + 3] = p.u - tu * halfLen + nu * halfW; mp[mo + 4] = p.v - tv * halfLen + nv * halfW; mp[mo + 5] = 0;
        mp[mo + 6] = p.u - tu * halfLen - nu * halfW; mp[mo + 7] = p.v - tv * halfLen - nv * halfW; mp[mo + 8] = 0;
        mo += 9;
      });
      markerGeo.attributes.position.needsUpdate = true;
      markerGeo.computeBoundingSphere();
    }

    let lastShift = null;
    function set(shift, level) {
      const on = level > 0.04;
      root.visible = on;
      if (!on) {
        lastShift = null;
        return;
      }
      const lv = Math.min(1, Math.max(0, level));
      lineMat.opacity = 0.60 + 0.32 * lv;
      underMat.opacity = 0.22 + 0.18 * lv;
      markerMat.opacity = 0.64 + 0.30 * lv;
      const s = Math.max(-shiftLimit, Math.min(shiftLimit, shift || 0));
      if (lastShift === null || Math.abs(s - lastShift) > 0.0015) {
        lastShift = s;
        rebuild(s);
      }
    }

    /* First paint at no load so the layer is valid before the first animate(). */
    rebuild(0);
    return { group: root, set: set };
  }

  /** Smooth closed DC flux paths drawn in one uniformly scaled rotor section. */
  function makeDcRotorFlux(basis, rotorRadius) {
    const root = orientGroup(basis);
    root.name = 'dc-rotor-flux';
    const rIn = 0.20;
    const rCore = 0.78;
    const rYokeIn = 1.43;
    const rYokeOut = 1.55;
    const rDisk = rYokeOut + 0.03;
    const scale = 1.12 * rotorRadius / rYokeOut;
    const nArm = 48;
    const nPole = 20;
    const nYoke = 56;
    const size = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    const material = mat(0xffffff, 0.94);
    material.map = texture;
    const section = tagMesh(new THREE.Mesh(new THREE.CircleGeometry(rDisk * scale, 128), material), 3);
    root.add(section);
    const gradient = ctx.createLinearGradient(0, 0, size, 0);
    gradient.addColorStop(0, '#f39d95');
    gradient.addColorStop(0.5, '#bcb1ea');
    gradient.addColorStop(1, '#7cc6f3');

    /* Precompute normalized periodic Gaussian kernel to turn sharp radial/tangential
     * pole-yoke & pole-core junctions into seamless C^infty electromagnetic streamlines. */
    const SMOOTH_N = 200;
    const SMOOTH_SIGMA = 7.6;
    const SMOOTH_RAD = 22;
    const gaussW = [];
    let gaussSum = 0;
    for (let k = -SMOOTH_RAD; k <= SMOOTH_RAD; k += 1) {
      const w = Math.exp(-0.5 * (k / SMOOTH_SIGMA) * (k / SMOOTH_SIGMA));
      gaussW.push(w);
      gaussSum += w;
    }
    for (let k = 0; k < gaussW.length; k += 1) gaussW[k] /= gaussSum;

    function gOf(r) {
      if (r <= rIn || r >= rYokeOut) return 0;
      if (r <= rCore) return (r - rIn) / (rCore - rIn);
      if (r >= rYokeIn) return (rYokeOut - r) / (rYokeOut - rYokeIn);
      return 1;
    }
    function gInvArm(gt) {
      const g = Math.max(0, Math.min(1, gt));
      return rIn + g * (rCore - rIn);
    }
    function gInvYoke(gt) {
      const g = Math.max(0, Math.min(1, gt));
      return rYokeOut - g * (rYokeOut - rYokeIn);
    }
    /* μ term packs N's +θ tip and S's −Z tip when μ>0; ψ=0 stays on the polar axis
     * and crossings of the geometric neutral stay at the same r. */
    function denom(th, mu) {
      return Math.sin(th) * (1 - mu * Math.sin(2 * th));
    }
    function solveTheta(D, side, mu, nearN) {
      let lo;
      let hi;
      if (side > 0) {
        if (nearN) { lo = 1e-6; hi = Math.PI * 0.5 - 1e-6; }
        else { lo = Math.PI * 0.5 + 1e-6; hi = Math.PI - 1e-6; }
      } else if (nearN) {
        lo = -Math.PI * 0.5 + 1e-6;
        hi = -1e-6;
      } else {
        lo = -Math.PI + 1e-6;
        hi = -Math.PI * 0.5 - 1e-6;
      }
      function f(th) { return denom(th, mu) - D; }
      let flo = f(lo);
      if (flo * f(hi) > 0) return Math.abs(flo) < Math.abs(f(hi)) ? lo : hi;
      for (let n = 0; n < 26; n += 1) {
        const mid = 0.5 * (lo + hi);
        const fm = f(mid);
        if (flo * fm <= 0) {
          hi = mid;
        } else {
          lo = mid;
          flo = fm;
        }
      }
      return 0.5 * (lo + hi);
    }
    function addPt(pts, r, th) {
      pts.push({ uy: r * Math.cos(th), vz: r * Math.sin(th) });
    }
    function resampleClosed(pts, count) {
      const n = pts.length;
      if (n < 3) return pts;
      const cum = new Float64Array(n + 1);
      for (let i = 1; i <= n; i += 1) {
        const a = pts[i - 1];
        const b = pts[i % n];
        cum[i] = cum[i - 1] + Math.hypot(b.uy - a.uy, b.vz - a.vz);
      }
      const total = cum[n];
      if (total < 1e-8) return pts;
      const out = new Array(count);
      let j = 0;
      for (let k = 0; k < count; k += 1) {
        const target = total * (k / count);
        while (j < n - 1 && cum[j + 1] < target) j += 1;
        const seg = Math.max(1e-9, cum[j + 1] - cum[j]);
        const t = (target - cum[j]) / seg;
        const a = pts[j];
        const b = pts[(j + 1) % n];
        out[k] = { uy: a.uy + (b.uy - a.uy) * t, vz: a.vz + (b.vz - a.vz) * t };
      }
      return out;
    }
    function smoothClosed(pts) {
      const n = pts.length;
      if (n < 8) return pts;
      const out = new Array(n);
      for (let i = 0; i < n; i += 1) {
        let su = 0;
        let sv = 0;
        for (let k = -SMOOTH_RAD; k <= SMOOTH_RAD; k += 1) {
          const p = pts[(i + k + n) % n];
          const w = gaussW[k + SMOOTH_RAD];
          su += p.uy * w;
          sv += p.vz * w;
        }
        out[i] = { uy: su, vz: sv };
      }
      return out;
    }
    function sampleLoop(c, side, mu) {
      const pts = [];
      const signed = side * c;
      let i;
      let r;
      let th;
      let d;
      let gt;
      for (i = 0; i <= nPole; i += 1) {
        r = rYokeIn + (rCore - rYokeIn) * (i / nPole);
        addPt(pts, r, solveTheta(signed / Math.max(gOf(r), 1e-6), side, mu, true));
      }
      const thN = solveTheta(signed, side, mu, true);
      const thS = solveTheta(signed, side, mu, false);
      for (i = 1; i <= nArm; i += 1) {
        th = thN + (thS - thN) * (i / nArm);
        d = denom(th, mu);
        if (Math.abs(d) < 1e-6) continue;
        gt = signed / d;
        if (gt < 0 || gt > 1.02) continue;
        addPt(pts, gInvArm(gt), th);
      }
      for (i = 1; i <= nPole; i += 1) {
        r = rCore + (rYokeIn - rCore) * (i / nPole);
        addPt(pts, r, solveTheta(signed / Math.max(gOf(r), 1e-6), side, mu, false));
      }
      for (i = 1; i < nYoke; i += 1) {
        th = thS + (thN - thS) * (i / nYoke);
        d = denom(th, mu);
        if (Math.abs(d) < 1e-6) continue;
        gt = signed / d;
        if (gt < 0 || gt > 1.02) continue;
        addPt(pts, gInvYoke(gt), th);
      }
      return smoothClosed(resampleClosed(pts, SMOOTH_N));
    }

    function drawLoop(points) {
      const xy = points.map(function (p) {
        return { x: (p.uy / rDisk + 1) * size * 0.5, y: (1 - p.vz / rDisk) * size * 0.5 };
      });
      const first = xy[0];
      const last = xy[xy.length - 1];
      ctx.beginPath();
      ctx.moveTo((first.x + last.x) * 0.5, (first.y + last.y) * 0.5);
      for (let i = 0; i < xy.length; i += 1) {
        const p = xy[i];
        const next = xy[(i + 1) % xy.length];
        ctx.quadraticCurveTo(p.x, p.y, (p.x + next.x) * 0.5, (p.y + next.y) * 0.5);
      }
      ctx.closePath();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 8.0;
      ctx.strokeStyle = 'rgba(7,16,24,0.46)';
      ctx.stroke();
      ctx.lineWidth = 3.6;
      ctx.strokeStyle = gradient;
      ctx.stroke();
    }

    let lastShift = null;
    function set(shift, level) {
      root.visible = level > 0.04;
      if (!root.visible) return;
      material.opacity = 0.65 + 0.30 * Math.min(1, level);
      const warp = ML.clamp(shift, -0.18, 0.18);
      if (lastShift !== null && Math.abs(warp - lastShift) < 0.002) return;
      lastShift = warp;
      ctx.clearRect(0, 0, size, size);
      for (const side of [1, -1]) {
        for (let i = 0; i < 4; i += 1) {
          drawLoop(sampleLoop(0.12 + 0.24 * i, side, warp));
        }
      }
      texture.needsUpdate = true;
    }
    set(0, 1);
    return { group: root, set: set };
  }

  /**
   * Solved DC working-section flux: A iso-contours from the finite-volume
   * solver, clipped to the rotor/pole region by the solver.  No sin/S warp and
   * no hand seed geometry.  Every arrow is oriented by the same solved B.
   */
  function makeDcSolvedFlux(basis, hexN, hexS, options) {
    const o = options || {};
    const root = orientGroup(basis);
    root.visible = false;
    const maxLines = Math.max(6, Math.min(12, Math.round(o.lines || 9)));
    const maxPts = 520;
    const lineMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const underMat = new THREE.MeshBasicMaterial({
      color: 0x071018,
      transparent: true,
      opacity: 0.32,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const markerMat = new THREE.MeshBasicMaterial({
      color: 0xfff0b8,
      transparent: true,
      opacity: 0.94,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const colN = new THREE.Color(hexN === undefined ? COLORS.plus : hexN);
    const colS = new THREE.Color(hexS === undefined ? COLORS.minus : hexS);
    const halfColor = (o.lineWidth === undefined ? 0.011 : o.lineWidth) * 0.5;
    const halfUnder = (o.haloWidth === undefined ? 0.024 : o.haloWidth) * 0.5;
    const index = [];
    for (let i = 0; i < maxPts - 1; i += 1) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    function makeGeo(withColor) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxPts * 2 * 3), 3));
      if (withColor) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(maxPts * 2 * 3), 3));
      geo.setIndex(index);
      return geo;
    }
    const pool = [];
    for (let j = 0; j < maxLines; j += 1) {
      const underGeo = makeGeo(false);
      const colorGeo = makeGeo(true);
      const under = tagMesh(new THREE.Mesh(underGeo, underMat), 2);
      const color = tagMesh(new THREE.Mesh(colorGeo, lineMat), 3);
      root.add(under);
      root.add(color);
      pool.push({ underGeo: underGeo, colorGeo: colorGeo, under: under, color: color });
    }
    const markerGeo = new THREE.BufferGeometry();
    markerGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * 3 * 3), 3));
    const markerMesh = tagMesh(new THREE.Mesh(markerGeo, markerMat), 5);
    root.add(markerMesh);
    let lastKey = null;
    let lastLevel = -1;
    function set(result, level) {
      const on = !!result && result.streamlines && result.streamlines.length > 0 && level > 0.02;
      root.visible = on;
      if (!on) {
        lastKey = null;
        return;
      }
      const lv = Math.min(1, Math.max(0, level));
      lineMat.opacity = 0.64 + 0.28 * lv;
      underMat.opacity = 0.22 + 0.16 * lv;
      markerMat.opacity = 0.70 + 0.24 * lv;
      if (lastKey === result.key && Math.abs(lastLevel - lv) < 0.02) return;
      lastKey = result.key;
      lastLevel = lv;
      const lines = result.streamlines;
      for (let j = 0; j < pool.length; j += 1) {
        const item = pool[j];
        const pts = lines[j];
        if (!pts || pts.length < 2) {
          item.color.visible = false;
          item.under.visible = false;
          continue;
        }
        item.color.visible = true;
        item.under.visible = true;
        const step = Math.max(1, Math.ceil(pts.length / maxPts));
        let count = 0;
        const cp = item.colorGeo.attributes.position.array;
        const up = item.underGeo.attributes.position.array;
        const cc = item.colorGeo.attributes.color.array;
        let prev = pts[0];
        for (let q = 0; q < pts.length && count < maxPts; q += step) {
          const p = pts[q];
          const nxt = pts[Math.min(pts.length - 1, q + step)];
          let tu = nxt.u - prev.u;
          let tv = nxt.v - prev.v;
          if (Math.abs(tu) + Math.abs(tv) < 1e-8) {
            tu = p.u - prev.u;
            tv = p.v - prev.v;
          }
          const tl = Math.hypot(tu, tv) || 1;
          tu /= tl;
          tv /= tl;
          const nu = -tv;
          const nv = tu;
          const o6 = count * 6;
          cp[o6] = p.u + nu * halfColor; cp[o6 + 1] = p.v + nv * halfColor; cp[o6 + 2] = 0;
          cp[o6 + 3] = p.u - nu * halfColor; cp[o6 + 4] = p.v - nv * halfColor; cp[o6 + 5] = 0;
          up[o6] = p.u + nu * halfUnder; up[o6 + 1] = p.v + nv * halfUnder; up[o6 + 2] = 0;
          up[o6 + 3] = p.u - nu * halfUnder; up[o6 + 4] = p.v - nv * halfUnder; up[o6 + 5] = 0;
          const mix = Math.min(1, Math.max(0, (p.u + 1.06) / 2.12));
          const cr = colN.r + (colS.r - colN.r) * mix;
          const cg = colN.g + (colS.g - colN.g) * mix;
          const cb = colN.b + (colS.b - colN.b) * mix;
          cc[o6] = cr; cc[o6 + 1] = cg; cc[o6 + 2] = cb;
          cc[o6 + 3] = cr; cc[o6 + 4] = cg; cc[o6 + 5] = cb;
          count += 1;
          prev = p;
        }
        item.colorGeo.attributes.position.needsUpdate = true;
        item.underGeo.attributes.position.needsUpdate = true;
        item.colorGeo.attributes.color.needsUpdate = true;
        item.colorGeo.setDrawRange(0, Math.max(0, (count - 1) * 6));
        item.underGeo.setDrawRange(0, Math.max(0, (count - 1) * 6));
        item.colorGeo.computeBoundingSphere();
        item.underGeo.computeBoundingSphere();
      }
      const mp = markerGeo.attributes.position.array;
      const arrows = result.arrows || [];
      let mo = 0;
      const nArrow = Math.min(12, arrows.length);
      for (let k = 0; k < nArrow; k += 1) {
        const a = arrows[k];
        const bl = Math.hypot(a.bu, a.bv) || 1;
        const du = a.bu / bl;
        const dv = a.bv / bl;
        const nu = -dv;
        const nv = du;
        const tipU = a.u + du * 0.060;
        const tipV = a.v + dv * 0.060;
        const baseU = a.u - du * 0.034;
        const baseV = a.v - dv * 0.034;
        const halfW = 0.023;
        mp[mo] = tipU; mp[mo + 1] = tipV; mp[mo + 2] = 0;
        mp[mo + 3] = baseU + nu * halfW; mp[mo + 4] = baseV + nv * halfW; mp[mo + 5] = 0;
        mp[mo + 6] = baseU - nu * halfW; mp[mo + 7] = baseV - nv * halfW; mp[mo + 8] = 0;
        mo += 9;
      }
      markerGeo.attributes.position.needsUpdate = true;
      markerGeo.setDrawRange(0, nArrow * 3);
      markerGeo.computeBoundingSphere();
      markerMesh.visible = nArrow > 0;
    }
    return { group: root, set: set };
  }

  function makeTextLabel(text, hex, sx, sy) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.font = 'bold 52px system-ui, "Noto Sans SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.strokeText(text, 256, 68);
    ctx.fillStyle = '#' + new THREE.Color(hex).getHexString();
    ctx.fillText(text, 256, 68);
    const tex = new THREE.CanvasTexture(canvas);
    const sm = new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true });
    const sprite = new THREE.Sprite(sm);
    sprite.scale.set(sx || 0.95, sy || 0.24, 1);
    sprite.renderOrder = RENDER_ORDER + 22;
    return sprite;
  }

  function makeLabel(text, hex, size) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.strokeText(text, 64, 68);
    ctx.fillStyle = '#' + new THREE.Color(hex).getHexString();
    ctx.fillText(text, 64, 68);
    const tex = new THREE.CanvasTexture(canvas);
    const sm = new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true });
    const sprite = new THREE.Sprite(sm);
    sprite.scale.set(size || 0.22, size || 0.22, 1);
    sprite.renderOrder = RENDER_ORDER + 20;
    return sprite;
  }

  /** Text sprite whose string / tint can be refreshed every frame (δ readout). */
  function makeDynamicTextLabel(hex, sx, sy, fontPx) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    const sm = new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true });
    const sprite = new THREE.Sprite(sm);
    sprite.scale.set(sx || 1.15, sy || 0.29, 1);
    sprite.renderOrder = RENDER_ORDER + 23;
    const baseColor = '#' + new THREE.Color(hex).getHexString();
    let lastKey = null;
    function set(text, tint) {
      const key = String(text) + '|' + (tint === undefined ? '' : tint);
      if (key === lastKey) return;
      lastKey = key;
      const px = fontPx || 52;
      ctx.clearRect(0, 0, 512, 128);
      ctx.font = 'bold ' + px + 'px system-ui, "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 10;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.strokeText(String(text), 256, 68);
      ctx.fillStyle = tint === undefined ? baseColor : '#' + new THREE.Color(tint).getHexString();
      ctx.fillText(String(text), 256, 68);
      tex.needsUpdate = true;
    }
    return { sprite: sprite, set: set };
  }

  /** Flat annular sector in the local XY plane; set(a0, a1, r0, r1). */
  function makeSectorArc(hex, opacity, order) {
    const N = 72;
    const positions = new Float32Array((N + 1) * 2 * 3);
    const index = [];
    for (let i = 0; i < N; i += 1) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(index);
    const material = mat(hex, opacity === undefined ? 0.55 : opacity);
    const mesh = tagMesh(new THREE.Mesh(geo, material), order);
    const root = new THREE.Group();
    root.add(mesh);
    function set(a0, a1, r0, r1) {
      const da = a1 - a0;
      for (let i = 0; i <= N; i += 1) {
        const a = a0 + da * (i / N);
        const c = Math.cos(a);
        const s = Math.sin(a);
        positions[i * 6] = c * r0; positions[i * 6 + 1] = s * r0; positions[i * 6 + 2] = 0;
        positions[i * 6 + 3] = c * r1; positions[i * 6 + 4] = s * r1; positions[i * 6 + 5] = 0;
      }
      geo.attributes.position.needsUpdate = true;
      mesh.visible = Math.abs(da) > 0.004;
    }
    return { group: root, mesh: mesh, material: material, set: set };
  }

  /** Closed planar ribbon through {x,y} points; width is re-settable per frame. */
  function makeClosedRibbon(points, hex, opacity, order) {
    const n = points.length;
    const positions = new Float32Array((n + 1) * 2 * 3);
    const index = [];
    for (let i = 0; i < n; i += 1) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const normals = points.map(function (p, i) {
      const prev = points[(i - 1 + n) % n];
      const next = points[(i + 1) % n];
      const tx = next.x - prev.x;
      const ty = next.y - prev.y;
      const len = Math.hypot(tx, ty) || 1;
      return { x: -ty / len, y: tx / len };
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(index);
    const material = mat(hex, opacity === undefined ? 0.8 : opacity);
    const mesh = tagMesh(new THREE.Mesh(geo, material), order);
    function setWidth(w) {
      for (let i = 0; i <= n; i += 1) {
        const k = i % n;
        const p = points[k];
        const nr = normals[k];
        positions[i * 6] = p.x + nr.x * w;
        positions[i * 6 + 1] = p.y + nr.y * w;
        positions[i * 6 + 2] = 0;
        positions[i * 6 + 3] = p.x - nr.x * w;
        positions[i * 6 + 4] = p.y - nr.y * w;
        positions[i * 6 + 5] = 0;
      }
      geo.attributes.position.needsUpdate = true;
    }
    return { mesh: mesh, material: material, setWidth: setWidth };
  }

  /** Rounded-rectangle centre line inside a transformer window. */
  function roundedRectPoints(x0, x1, y0, y1, radius, divisions) {
    const r = Math.max(0.001, radius);
    const shape = new THREE.Shape();
    shape.moveTo(x0 + r, y0);
    shape.lineTo(x1 - r, y0);
    shape.quadraticCurveTo(x1, y0, x1, y0 + r);
    shape.lineTo(x1, y1 - r);
    shape.quadraticCurveTo(x1, y1, x1 - r, y1);
    shape.lineTo(x0 + r, y1);
    shape.quadraticCurveTo(x0, y1, x0, y1 - r);
    shape.lineTo(x0, y0 + r);
    shape.quadraticCurveTo(x0, y0, x0 + r, y0);
    const raw = shape.getPoints(divisions || 40);
    const pts = [];
    raw.forEach(function (p, i) {
      if (i === raw.length - 1 && pts.length && Math.abs(p.x - pts[0].x) < 1e-4 && Math.abs(p.y - pts[0].y) < 1e-4) return;
      pts.push({ x: p.x, y: p.y });
    });
    return pts;
  }

  /* Shared ⊙ / ⊗ textures; sprite material colour tints the ring and symbol. */
  let markerTexCache = null;
  function markerTextures() {
    if (markerTexCache) return markerTexCache;
    function build(kind) {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const g = c.getContext('2d');
      g.lineWidth = 7;
      g.strokeStyle = '#ffffff';
      g.fillStyle = 'rgba(0,0,0,0.55)';
      g.beginPath();
      g.arc(32, 32, 26, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      if (kind === 'dot') {
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(32, 32, 8, 0, Math.PI * 2);
        g.fill();
      } else {
        g.beginPath();
        g.moveTo(16, 16); g.lineTo(48, 48);
        g.moveTo(48, 16); g.lineTo(16, 48);
        g.stroke();
      }
      return new THREE.CanvasTexture(c);
    }
    markerTexCache = { dot: build('dot'), cross: build('cross') };
    return markerTexCache;
  }

  function makeMarkerSprite(hex, size) {
    const tex = markerTextures();
    const sm = new THREE.SpriteMaterial({ map: tex.dot, color: hex, depthTest: false, depthWrite: false, transparent: true });
    const sprite = new THREE.Sprite(sm);
    const s = size || 0.15;
    sprite.scale.set(s, s, 1);
    sprite.renderOrder = RENDER_ORDER + 19;
    function set(outOfPage, tint) {
      sprite.material.map = outOfPage ? tex.dot : tex.cross;
      if (tint !== undefined) sprite.material.color.setHex(tint);
      sprite.material.needsUpdate = true;
    }
    return { sprite: sprite, set: set, material: sm };
  }

  /**
   * AC teaching flux: closed streamlines of ψ = g(r)·sin(θ) that cross the bore
   * (N → around the shaft → S) and return in the stator yoke. Two-pole.
   * g(r) peaks smoothly at the air-gap mid-radius so the bore–yoke join is a
   * rounded cap, not a radial corner. The canvas stays in the stator frame and
   * is redrawn as the field rotates, so a fixed cutaway can clip yoke returns
   * that would otherwise hang in the opening.
   * options: shaftR, yokeInner, yokeOuter, rPeak, cutKeepStart, cutKeepEnd (rad).
   */
  function makeYokeClosedFlux(basis, options) {
    const o = options || {};
    const shaftR = o.shaftR;
    const rPeak = o.rPeak;
    const yokeInner = o.yokeInner;
    const yokeOuter = o.yokeOuter;
    let polePairs = Math.max(1, Math.min(4, Math.round(o.polePairs || 1)));
    const rGap = 0.5 * (rPeak + yokeInner);
    const rDisk = yokeOuter * 1.04;
    const clipMinR = rGap;
    const hasCut = o.cutKeepStart !== undefined && o.cutKeepEnd !== undefined;
    const cutStart = hasCut ? o.cutKeepStart : 0;
    const cutEnd = hasCut ? o.cutKeepEnd : 0;
    const TWO_PI = Math.PI * 2;
    const root = orientGroup(basis);

    const size = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    const diskMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 1,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    /* Above the orange lobes (order 1), strictly below labels (20+) and the A→B→C chain (24–28).
     * Mesh stays in the stator frame; strokes are redrawn at the current field angle. */
    root.add(tagMesh(new THREE.Mesh(new THREE.CircleGeometry(rDisk, 128), diskMat), 3));

    const nLines = 5;
    const nBore = 120;
    const nYoke = 100;
    const psiInner = 0.16;
    const psiOuter = 0.86;
    const under = 'rgba(12, 16, 22, 0.9)';
    const ink = 'rgba(255, 228, 160, 0.98)';
    const mark = 'rgba(255, 236, 186, 0.98)';
    const sides = [1, -1];

    function wrap2pi(th) {
      let w = th % TWO_PI;
      if (w < 0) w += TWO_PI;
      return w;
    }
    /* C1 peak at rGap: g = sin(π/2·t) inward, cos(π/2·t) outward, g'(rGap)=0. */
    function gInvInner(gt) {
      const g = Math.max(0, Math.min(1, gt));
      const t = (2 / Math.PI) * Math.asin(g);
      return shaftR + t * (rGap - shaftR);
    }
    function gInvOuter(gt) {
      const g = Math.max(0, Math.min(1, gt));
      const t = (2 / Math.PI) * Math.acos(g);
      return rGap + t * (yokeOuter - rGap);
    }
    function isKept(r, th) {
      if (!hasCut || r < clipMinR) return true;
      const w = wrap2pi(th);
      return w >= cutStart && w <= cutEnd;
    }
    function sampleLoop(c, side, k) {
      const pts = [];
      const tip = Math.asin(Math.min(0.999, c));
      const off = (k || 0) * TWO_PI / polePairs;
      const thN = off + side * tip / polePairs;
      const thS = off + side * (Math.PI - tip) / polePairs;
      const signed = side * c;
      let i;
      let th;
      let d;
      let gt;
      for (i = 0; i <= nBore; i += 1) {
        th = thN + (thS - thN) * (i / nBore);
        d = Math.sin(polePairs * th);
        if (Math.abs(d) < 1e-6) continue;
        gt = signed / d;
        if (gt < 0 || gt > 1.02) continue;
        pts.push({ r: gInvInner(gt), th: th });
      }
      for (i = 1; i <= nYoke; i += 1) {
        th = thS + (thN - thS) * (i / nYoke);
        d = Math.sin(polePairs * th);
        if (Math.abs(d) < 1e-6) continue;
        gt = signed / d;
        if (gt < 0 || gt > 1.02) continue;
        pts.push({ r: gInvOuter(gt), th: th });
      }
      return pts;
    }
    function toWorld(pt, angle) {
      const th = pt.th + angle;
      return { uy: pt.r * Math.cos(th), vz: pt.r * Math.sin(th), r: pt.r, th: th };
    }
    function toXY(uy, vz) {
      return [(uy / rDisk + 1) * 0.5 * size, (1 - vz / rDisk) * 0.5 * size];
    }
    function crossPoint(a, b) {
      let lo = 0;
      let hi = 1;
      const ka0 = isKept(a.r, a.th);
      let k;
      for (k = 0; k < 10; k += 1) {
        const m = (lo + hi) * 0.5;
        const r = a.r + (b.r - a.r) * m;
        let dth = b.th - a.th;
        if (dth > Math.PI) dth -= TWO_PI;
        if (dth < -Math.PI) dth += TWO_PI;
        const th = a.th + dth * m;
        if (isKept(r, th) === ka0) lo = m;
        else hi = m;
      }
      const m = (lo + hi) * 0.5;
      const r = a.r + (b.r - a.r) * m;
      let dth = b.th - a.th;
      if (dth > Math.PI) dth -= TWO_PI;
      if (dth < -Math.PI) dth += TWO_PI;
      const th = a.th + dth * m;
      return { uy: r * Math.cos(th), vz: r * Math.sin(th), r: r, th: th };
    }
    function strokeClipped(worldPts, width, color) {
      const n = worldPts.length;
      if (n < 2) return;
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      let drawing = false;
      let i;
      for (i = 0; i < n; i += 1) {
        const a = worldPts[i];
        const b = worldPts[(i + 1) % n];
        const ka = isKept(a.r, a.th);
        const kb = isKept(b.r, b.th);
        if (ka && kb) {
          if (!drawing) {
            const p = toXY(a.uy, a.vz);
            ctx.beginPath();
            ctx.moveTo(p[0], p[1]);
            drawing = true;
          }
          const q = toXY(b.uy, b.vz);
          ctx.lineTo(q[0], q[1]);
        } else if (ka && !kb) {
          if (!drawing) {
            const p = toXY(a.uy, a.vz);
            ctx.beginPath();
            ctx.moveTo(p[0], p[1]);
            drawing = true;
          }
          const x = crossPoint(a, b);
          const q = toXY(x.uy, x.vz);
          ctx.lineTo(q[0], q[1]);
          ctx.stroke();
          drawing = false;
        } else if (!ka && kb) {
          const x = crossPoint(a, b);
          const p = toXY(x.uy, x.vz);
          ctx.beginPath();
          ctx.moveTo(p[0], p[1]);
          const q = toXY(b.uy, b.vz);
          ctx.lineTo(q[0], q[1]);
          drawing = true;
        }
      }
      if (drawing) ctx.stroke();
    }
    function drawArrow(r, th, sense, worldLen, color) {
      if (!isKept(r, th)) return;
      const uy = r * Math.cos(th);
      const vz = r * Math.sin(th);
      const tu = -Math.sin(th) * sense;
      const tv = Math.cos(th) * sense;
      const half = worldLen * 0.5;
      const head = worldLen * 0.42;
      const wing = worldLen * 0.28;
      const ax = uy - tu * half;
      const ay = vz - tv * half;
      const bx = uy + tu * half;
      const by = vz + tv * half;
      const nx = -tv;
      const ny = tu;
      const pa = toXY(ax, ay);
      const pb = toXY(bx, by);
      const pl = toXY(bx - tu * head + nx * wing, by - tv * head + ny * wing);
      const pr = toXY(bx - tu * head - nx * wing, by - tv * head - ny * wing);
      ctx.beginPath();
      ctx.moveTo(pa[0], pa[1]);
      ctx.lineTo(pb[0], pb[1]);
      ctx.strokeStyle = color;
      ctx.lineWidth = 4.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pl[0], pl[1]);
      ctx.lineTo(pb[0], pb[1]);
      ctx.lineTo(pr[0], pr[1]);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }

    function redraw(angle) {
      drawAngle = angle;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      let k;
      sides.forEach(function (side) {
        for (k = 0; k < polePairs; k += 1) {
          let j;
          for (j = 0; j < nLines; j += 1) {
            const psi = psiInner + (psiOuter - psiInner) * (j / (nLines - 1));
            const local = sampleLoop(psi, side, k);
            const world = local.map(function (pt) { return toWorld(pt, angle); });
            strokeClipped(world, 9.0, under);
            strokeClipped(world, 5.5, ink);
          }
        }
      });
      const midPsi = psiInner + (psiOuter - psiInner) * 0.5;
      sides.forEach(function (side) {
        for (k = 0; k < polePairs; k += 1) {
          const thMid = k * TWO_PI / polePairs + side * Math.PI * 0.5 / polePairs + angle;
          drawArrow(gInvInner(midPsi), thMid, 1, 0.13, mark);
          drawArrow(gInvOuter(midPsi), thMid, -1, 0.13, mark);
        }
      });
      tex.needsUpdate = true;
    }

    let drawAngle = 0;
    let lastAngle = null;
    function set(angle, level) {
      const on = level > 0.04;
      root.visible = on;
      if (!on) {
        lastAngle = null;
        return;
      }
      diskMat.opacity = 0.88 + 0.12 * level;
      if (lastAngle !== null && Math.abs(angle - lastAngle) < 0.01) return;
      lastAngle = angle;
      redraw(angle);
    }
    function setPolePairs(next) {
      const n = Math.max(1, Math.min(4, Math.round(next || 1)));
      if (n === polePairs) return;
      polePairs = n;
      lastAngle = null;
      redraw(drawAngle);
    }
    redraw(0);
    lastAngle = 0;
    return { group: root, set: set, setPolePairs: setPolePairs };
  }

  /**
   * Air-gap MMF with 2p spatial poles and electrical-to-mechanical angle conversion.
   * Default view (phases+sum): one reusable head-to-tail A→B→C arrow group
   * (exactly three arrows, independent of p), over filled N/S pole lobes.  The
   * resultant, rotor axis, power angle and induction F1+F2=F0 construction are
   * drawn as headless guides/labels so they never become a second arrow set.
   * viewMode: 'phases' | 'sum' | 'phases+sum' | 'fwdBwd'.
   */
  function createAirGapMmf(options) {
    const o = options || {};
    const R = o.radius === undefined ? 0.93 : o.radius;
    const basis = makeBasis({ origin: [0, 0, o.z || 0], u: o.u, v: o.v });
    const shaftR = o.shaftR === undefined ? R * 0.22 : o.shaftR;
    const yokeInner = o.yokeInner === undefined ? R * 1.10 : o.yokeInner;
    const yokeOuter = o.yokeOuter === undefined ? R * 1.38 : o.yokeOuter;
    const rPeak = o.rPeak === undefined ? Math.min(R, yokeInner - 0.06) : o.rPeak;
    const group = new THREE.Group();
    group.name = 'mmfAirGap';
    const L = R * 0.68;
    const A = new THREE.Vector3();
    const B = new THREE.Vector3();

    const hub = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), mat(0xffffff, 1)), 21);
    hub.position.copy(basis.origin);
    group.add(hub);

    PHASE_KEYS.forEach(function (key) {
      const th = ML.Mmf3.AXIS[key];
      const label = makeLabel(key, COLORS[key], 0.24);
      label.position.copy(planePoint(basis, R + 0.28, th, new THREE.Vector3()));
      group.add(label);
    });

    const flux = makeOrangeLobes(basis, R, COLORS.lobeN, COLORS.lobeS);
    group.add(flux.group);

    const yokeFlux = makeYokeClosedFlux(basis, {
      shaftR: shaftR,
      rPeak: rPeak,
      yokeInner: yokeInner,
      yokeOuter: yokeOuter,
      cutKeepStart: o.cutKeepStart,
      cutKeepEnd: o.cutKeepEnd
    });
    group.add(yokeFlux.group);

    /* ONE reusable central phase-arrow group.  It always contains exactly three
     * A/B/C arrows, built once here; view changes, p changes, legacy overlays and
     * model-specific extras only toggle them or the headless guides below. */
    const centralPhaseArrows = new THREE.Group();
    centralPhaseArrows.name = 'centralPhaseArrows';
    group.add(centralPhaseArrows);
    const synthArrows = PHASE_KEYS.map(function (key, k) {
      const arrow = makeArrow(COLORS[key], 0.075, 1, 24 + k);
      centralPhaseArrows.add(arrow.group);
      return arrow;
    });

    /* Headless helpers: direction and magnitude remain visible, but no extra
     * cone/arrowhead can overlap the three central phase arrows. */
    const resultantAxis = makeVectorRay(COLORS.resultant, 0.026, 0.9, 28);
    resultantAxis.group.name = 'mmfResultantAxis';
    group.add(resultantAxis.group);
    const fwdAxis = makeVectorRay(COLORS.fwd, 0.018, 0.72, 29);
    fwdAxis.group.name = 'mmfForwardAxis';
    const bwdAxis = makeVectorRay(COLORS.bwd, 0.018, 0.72, 29);
    bwdAxis.group.name = 'mmfBackwardAxis';
    group.add(fwdAxis.group);
    group.add(bwdAxis.group);
    const fwdLabel = makeTextLabel('F+', COLORS.fwd, 0.50, 0.16);
    const bwdLabel = makeTextLabel('F−', COLORS.bwd, 0.50, 0.16);
    group.add(fwdLabel);
    group.add(bwdLabel);

    function planeOffset(cu, cv, out) {
      out.set(
        basis.origin.x + basis.u.x * cu + basis.v.x * cv,
        basis.origin.y + basis.u.y * cu + basis.v.y * cv,
        basis.origin.z + basis.u.z * cu + basis.v.z * cv
      );
      return out;
    }
    const fromV = new THREE.Vector3();
    const toV = new THREE.Vector3();

    /* N/S labels for up to four pole pairs: the p-pole flux pattern gets 2p
     * pole labels, so changing 极对数 visibly changes the pole count. */
    const poleLabels = { N: [], S: [] };
    for (let k = 0; k < 4; k += 1) {
      const n = makeLabel('N', 0xffffff, 0.26);
      const s = makeLabel('S', 0x7fdcff, 0.26);
      group.add(n);
      group.add(s);
      poleLabels.N.push(n);
      poleLabels.S.push(s);
    }

    /* Rotor-current MMF construction (induction): F1 + F2 = F0.
     * Head-to-tail headless guides keep the triangle readable in the dedicated
     * sum view without adding a second set of central arrowheads. */
    const f1Axis = makeVectorRay(COLORS.fwd, 0.022, 0.85, 29);
    f1Axis.group.name = 'mmfF1Axis';
    const f2Axis = makeVectorRay(COLORS.bwd, 0.022, 0.85, 29);
    f2Axis.group.name = 'mmfF2Axis';
    group.add(f1Axis.group);
    group.add(f2Axis.group);
    const f1Label = makeTextLabel('F1', COLORS.fwd, 0.58, 0.17);
    const f2Label = makeTextLabel('F2', COLORS.bwd, 0.58, 0.17);
    const f0Label = makeTextLabel('F0', COLORS.resultant, 0.58, 0.17);
    group.add(f1Label);
    group.add(f2Label);
    group.add(f0Label);

    /* Synchronous rotor-field axis + power-angle (δ) sector.  The axis is a
     * headless guide; the sector and δ/p label carry the angle meaning. */
    const rotorAxis = makeVectorRay(0xffc66b, 0.026, 0.95, 29);
    rotorAxis.group.name = 'mmfRotorAxis';
    group.add(rotorAxis.group);
    const ffLabel = makeTextLabel('Ff', 0xffc66b, 0.58, 0.17);
    group.add(ffLabel);
    const deltaArc = makeSectorArc(0xffc66b, 0.52, 30);
    const deltaRoot = orientGroup(basis);
    deltaRoot.add(deltaArc.group);
    group.add(deltaRoot);
    const deltaLabel = makeDynamicTextLabel(0xffc66b, 1.18, 0.29);
    group.add(deltaLabel.sprite);

    function hideHeadlessGuides() {
      resultantAxis.group.visible = false;
      fwdAxis.group.visible = false;
      bwdAxis.group.visible = false;
      fwdLabel.visible = false;
      bwdLabel.visible = false;
      f1Axis.group.visible = false;
      f2Axis.group.visible = false;
      f1Label.visible = false;
      f2Label.visible = false;
      f0Label.visible = false;
      rotorAxis.group.visible = false;
      ffLabel.visible = false;
      deltaArc.mesh.visible = false;
      deltaLabel.sprite.visible = false;
    }

    function update(wt, caseConfig, viewMode, Fm, polePairs, extra) {
      const fm = Fm === undefined ? 1 : Fm;
      const pairs = Math.max(1, Math.min(4, Math.round(polePairs || 1)));
      const samples = ML.Mmf3.sample(ML.Mmf3.makeThetaGrid(72), wt, { Fm: fm, caseConfig: caseConfig, polePairs: pairs });
      const mode = viewMode || 'phases+sum';
      /* The same three-arrow group serves phases and phases+sum.  sum shows only
       * the resultant/rotor indications, fwdBwd shows the two headless component
       * resultants, so no mode ever builds a second A/B/C arrow set. */
      const showPh = mode === 'phases' || mode === 'phases+sum';
      const showSum = mode === 'sum' || mode === 'phases+sum';
      const showFwdBwd = mode === 'fwdBwd';
      const showResultant = showSum || showFwdBwd;
      const cur = [samples.currents.a, samples.currents.b, samples.currents.c];
      const amps = [samples.amps.a, samples.amps.b, samples.amps.c];
      const sync = extra && extra.sync;
      const mechAngle = sync
        ? (sync.fieldAxis === undefined ? samples.vector.angle / pairs : sync.fieldAxis)
        : wt / pairs;
      /* Rotate the synthesis triangle as a whole so F0 aligns with a physical
       * N axis; its head-to-tail vector sum and electrical load angle stay exact. */
      const vectorOffset = sync ? mechAngle - samples.vector.angle : 0;
      flux.setPolePairs(pairs);
      yokeFlux.setPolePairs(pairs);

      let cu = 0;
      let cv = 0;
      let anyPhase = false;
      PHASE_KEYS.forEach(function (key, k) {
        const al = ML.Mmf3.AXIS[key] + vectorOffset;
        const v = cur[k] * L;
        const active = amps[k] > 1e-6;
        planeOffset(cu, cv, fromV);
        cu += v * Math.cos(al);
        cv += v * Math.sin(al);
        planeOffset(cu, cv, toV);
        if (showPh && active) {
          synthArrows[k].set(fromV, toV);
          anyPhase = true;
        } else {
          synthArrows[k].group.visible = false;
        }
      });
      centralPhaseArrows.visible = showPh && anyPhase;

      hideHeadlessGuides();
      const vec = samples.vector;
      const on = showResultant && vec.mag > 0.02 * fm;
      if (on) {
        resultantAxis.set(basis.origin, planePoint(basis, vec.mag * L, vec.angle + vectorOffset, B));
        const level = ML.clamp(vec.mag / Math.max(1.5 * fm, 1e-4), 0, 1);
        flux.set(mechAngle, level);
        /* ψ = g·sin(pθ) puts the N loop centre at +90°; subtract it so the
         * yoke loops line up with the orange N lobe / MMF vector axis. */
        yokeFlux.set(mechAngle - Math.PI / (2 * pairs), level);
        for (let k = 0; k < 4; k += 1) {
          const show = k < pairs;
          poleLabels.N[k].visible = show;
          poleLabels.S[k].visible = show;
          if (!show) continue;
          const offset = k * Math.PI * 2 / pairs;
          poleLabels.N[k].position.copy(planePoint(basis, R + 0.22, mechAngle + offset, B));
          poleLabels.S[k].position.copy(planePoint(basis, R + 0.22, mechAngle + Math.PI / pairs + offset, B));
        }
      } else {
        flux.set(0, 0);
        yokeFlux.set(0, 0);
        poleLabels.N.forEach(function (l) { l.visible = false; });
        poleLabels.S.forEach(function (l) { l.visible = false; });
      }
      hub.visible = true;

      if (on && showFwdBwd) {
        const fwd = samples.fwdVector;
        const bwd = samples.bwdVector;
        const fwdLen = fwd.mag * L;
        const bwdLen = bwd.mag * L;
        if (fwdLen > 0.012 * L) {
          fwdAxis.set(basis.origin, planePoint(basis, fwdLen, fwd.angle + vectorOffset, B));
          fwdLabel.position.copy(planePoint(basis, fwdLen + 0.14, fwd.angle + vectorOffset, B));
          fwdLabel.visible = true;
        }
        if (bwdLen > 0.012 * L) {
          bwdAxis.set(basis.origin, planePoint(basis, bwdLen, bwd.angle + vectorOffset, B));
          bwdLabel.position.copy(planePoint(basis, bwdLen + 0.14, bwd.angle + vectorOffset, B));
          bwdLabel.visible = true;
        }
      }
      if (on && extra && extra.induction) {
        const ind = extra.induction;
        const vecLen = vec.mag * L;
        const f0x = Math.cos(vec.angle) * vecLen;
        const f0y = Math.sin(vec.angle) * vecLen;
        const slip = ML.clamp(Math.abs(ind.slip || 0), 0, 1);
        const i2 = ML.clamp(ind.i2pu || 0, 0, 1.6);
        const f2Len = vecLen * ML.clamp(0.62 * i2 * (0.28 + 1.05 * slip), 0, 0.78);
        /* The F1+F2=F0 construction is a meaning of the dedicated sum view;
         * in the default phase+resultant view it stays out of the way. */
        if (mode === 'sum' && f2Len > 0.012 * L) {
          const f2Ang = vec.angle - (Math.PI / 2 + (ind.psi2 || 0));
          const f2x = Math.cos(f2Ang) * f2Len;
          const f2y = Math.sin(f2Ang) * f2Len;
          const f1x = f0x - f2x;
          const f1y = f0y - f2y;
          planeOffset(f1x, f1y, fromV);
          f1Axis.set(basis.origin, fromV);
          planeOffset(f1x, f1y, fromV);
          planeOffset(f0x, f0y, toV);
          f2Axis.set(fromV, toV);
          planeOffset(f1x * 0.58, f1y * 0.58, fromV);
          f1Label.position.copy(fromV);
          f1Label.visible = true;
          planeOffset(f1x + f2x * 0.5, f1y + f2y * 0.5, fromV);
          f2Label.position.copy(fromV);
          f2Label.visible = true;
          planeOffset(f0x * 1.06, f0y * 1.06, fromV);
          f0Label.position.copy(fromV);
          f0Label.visible = true;
        }
      }
      if (on && extra && extra.sync) {
        const sync = extra.sync;
        const rotorAxisAngle = sync.rotorAxis === undefined ? vec.angle : sync.rotorAxis;
        const deltaDeg = sync.deltaDeg === undefined ? ML.Mmf3.wrapPi(vec.angle - rotorAxisAngle) * 180 / Math.PI : sync.deltaDeg;
        const dRad = deltaDeg * Math.PI / 180 / pairs;
        const rotorMech = mechAngle - dRad;
        const fld = ML.clamp(sync.fieldMmf === undefined ? 1 : sync.fieldMmf, 0, 1.6);
        const ffLen = L * (0.72 + 0.22 * Math.min(1, fld));
        rotorAxis.set(basis.origin, planePoint(basis, ffLen, rotorMech, B));
        ffLabel.position.copy(planePoint(basis, ffLen + 0.16, rotorMech, B));
        ffLabel.visible = true;
        if (mode === 'sum') {
          f0Label.position.copy(planePoint(basis, vec.mag * L + 0.14, mechAngle, B));
          f0Label.visible = true;
        }
        const alert = Math.abs(deltaDeg) > 90;
        const tone = alert ? 0xff5a5a : 0xffc66b;
        deltaArc.material.color.setHex(tone);
        deltaArc.set(rotorMech, mechAngle, R * 0.40, R * 0.47);
        deltaLabel.sprite.position.copy(planePoint(basis, R * 0.63, rotorMech + dRad * 0.5, B));
        deltaLabel.set((pairs === 1 ? 'δ = ' : 'δ/p = ') + Math.abs(deltaDeg / pairs).toFixed(1) + '°', tone);
        deltaLabel.sprite.visible = Math.abs(dRad) > 0.012;
      }
      return samples;
    }

    return { group: group, update: update, centralPhaseArrows: centralPhaseArrows };
  }

  /** V2.0 three-limb flux: phase arrows, animated beads and load leakage. */
  function createTransformerFlux(options) {
    const o = options || {};
    const limbX = o.limbX || [-1.15, 0, 1.15];
    const group = new THREE.Group();
    group.name = 'tfLimbField';
    const z = o.z === undefined ? 0.52 : o.z;
    const yTop = 1.47;
    const yBot = -1.47;
    const keys = ['A', 'B', 'C'];
    const dark = new THREE.Color(0x1a2230);
    const V = function (x, y, zz) { return new THREE.Vector3(x, y, zz === undefined ? z : zz); };

    const limbs = limbX.map(function (x, index) {
      const key = keys[index];
      const glowMat = mat(COLORS[key], 0.3);
      const glow = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.34, 2.5, 0.02), glowMat), 0);
      glow.position.set(x, 0, z - 0.02);
      group.add(glow);
      const arrow = makeArrow(COLORS[key], 0.06, 0.98, 10);
      group.add(arrow.group);
      const dotMat = mat(COLORS[key], 1);
      const dots = [];
      for (let i = 0; i < 9; i += 1) {
        const d = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), dotMat), 12);
        d.userData.u = i / 9;
        d.position.set(x - 0.12, 0, z + 0.02);
        group.add(d);
        dots.push(d);
      }
      const label = makeLabel(key, COLORS[key], 0.3);
      label.position.set(x, -1.85, z + 0.05);
      group.add(label);
      return { x: x, key: key, glow: glow, glowMat: glowMat, arrow: arrow, dots: dots, dotMat: dotMat, base: new THREE.Color(COLORS[key]) };
    });

    /* yoke segments: [x0, x1, y] */
    const yokes = [
      { x0: limbX[0], x1: -0.12, y: yTop, which: 'a', sign: +1 },
      { x0: limbX[2], x1: 0.12, y: yTop, which: 'c', sign: +1 },
      { x0: -0.12, x1: limbX[0], y: yBot, which: 'a', sign: +1 },
      { x0: 0.12, x1: limbX[2], y: yBot, which: 'c', sign: +1 }
    ].map(function (y) {
      const arrow = makeArrow(0xdfe8f5, 0.04, 0.9, 9);
      group.add(arrow.group);
      y.arrow = arrow;
      return y;
    });

    /* leakage flux near windings — visible with load */
    const leakGroup = new THREE.Group();
    group.add(leakGroup);
    const leakArrows = [];
    limbX.forEach(function (x) {
      const a = makeArrow(COLORS.leak, 0.022, 0.8, 8);
      const b = makeArrow(COLORS.leak, 0.022, 0.8, 8);
      leakGroup.add(a.group);
      leakGroup.add(b.group);
      leakArrows.push({ x: x, a: a, b: b });
    });
    leakGroup.visible = false;

    const Y0 = -1.22;
    const Y1 = 1.22;

    function update(wt, amp, loadFrac, showLeak, dt) {
      const lf = ML.Mmf3.transformerLimbs(wt, amp);
      const vals = [lf.fa, lf.fb, lf.fc];
      const step = dt === undefined ? 0 : dt;
      limbs.forEach(function (limb, k) {
        const v = vals[k];
        const t = ML.clamp(Math.abs(v) / Math.max(amp, 0.1), 0, 1);
        const half = 1.15 * ML.clamp(v / 1.1, -1.25, 1.25);
        limb.arrow.set(V(limb.x, -half), V(limb.x, half));
        limb.glowMat.opacity = 0.06 + 0.5 * t;
        limb.dotMat.color.copy(dark).lerp(limb.base, 0.25 + 0.75 * t);
        limb.dotMat.opacity = 0.35 + 0.65 * t;
        /* particles stream along the limb: speed ∝ Φ, direction = sign(Φ) */
        limb.dots.forEach(function (d) {
          d.userData.u = ML.mod(d.userData.u + v * step * 0.9, 1);
          d.position.y = Y0 + d.userData.u * (Y1 - Y0);
          d.scale.setScalar(0.55 + 0.75 * t);
        });
      });
      yokes.forEach(function (y) {
        const v = y.which === 'a' ? lf.fa : lf.fc;
        const t = ML.clamp(v / 1.1, -1.2, 1.2);
        const mid = (y.x0 + y.x1) / 2;
        const half = (y.x1 - y.x0) / 2 * t;
        y.arrow.set(V(mid - half, y.y), V(mid + half, y.y));
        y.arrow.material.opacity = 0.35 + 0.6 * Math.abs(t);
      });
      const leak = showLeak || (loadFrac || 0) > 0.08;
      leakGroup.visible = !!leak;
      if (leak) {
        leakArrows.forEach(function (l, k) {
          const v = vals[k];
          const w = 0.24 * ML.clamp(v, -1.2, 1.2) * (0.35 + ML.clamp(loadFrac || 0, 0, 1.2));
          l.a.set(V(l.x - w, -0.25, z + 0.25), V(l.x + w, -0.25, z + 0.25));
          l.b.set(V(l.x + w, 0.25, z + 0.25), V(l.x - w, 0.25, z + 0.25));
        });
      }
      return lf;
    }

    return { group: group, update: update, leakGroup: leakGroup };
  }

  /**
   * DC machine: stationary main field in the armature cross-section (YZ plane,
   * machine axis = x), armature-reaction distortion, and rotating armature
   * conductors coloured by current direction — they flip as they cross the
   * brush (geometric neutral) axis, i.e. commutation, in real time.
   */
  function createDcField(options) {
    const o = options || {};
    const group = new THREE.Group();
    /* The field belongs in the working section (middle of core + poles), not on
     * the commutator end face.  Depth-independent strokes keep it readable. */
    const x = o.x === undefined ? (o.workX === undefined ? -0.15 : o.workX) : o.x;
    /* Label/neutral ring sits just outside the pole bodies; the flux paths stay
     * compact around the actual rotor and pole-shoe radii. */
    const R = o.fluxRadius === undefined ? 1.34 : o.fluxRadius;
    const basis = makeBasis({ origin: [x, 0, 0], u: [0, 1, 0], v: [0, 0, 1] });
    /* Teaching layer only: open, evenly spaced N->S main-flux paths + fixed
     * geometric neutral + shifting physical neutral. No polar waveform or
     * diameter arrows. */

    /* Geometric neutral: fixed at 90 electrical degrees from the pole axis (brush axis). */
    const geoNeutral = makeArrow(0x9fb3c8, 0.012, 0.9, 4);
    geoNeutral.group.children[1].visible = false;
    group.add(geoNeutral.group);
    geoNeutral.set(planePoint(basis, R + 0.14, Math.PI / 2, new THREE.Vector3()), planePoint(basis, R + 0.14, -Math.PI / 2, new THREE.Vector3()));
    const geoLabel = makeTextLabel('几何中性线', 0xc5d4e0, 1.05, 0.24);
    geoLabel.position.copy(planePoint(basis, R + 0.40, Math.PI / 2, new THREE.Vector3()));
    group.add(geoLabel);

    /* Physical neutral: same magnitude as neutralShift, direction from the film. */
    const physNeutral = makeArrow(COLORS.neutral, 0.014, 0.95, 5);
    physNeutral.group.children[1].visible = false;
    group.add(physNeutral.group);
    const physLabel = makeTextLabel('物理中性线', COLORS.neutral, 1.05, 0.24);
    /* Hidden until the field is loaded and the two neutral axes separate. */
    physNeutral.group.visible = false;
    physLabel.visible = false;
    group.add(physLabel);

    const nLabel = makeLabel('N', COLORS.plus, 0.26);
    nLabel.position.copy(planePoint(basis, R + 0.22, 0, new THREE.Vector3()));
    group.add(nLabel);
    const sLabel = makeLabel('S', COLORS.minus, 0.26);
    sLabel.position.copy(planePoint(basis, R + 0.22, Math.PI, new THREE.Vector3()));
    group.add(sLabel);

    const flux = makeDcMainFlux(basis, COLORS.plus, COLORS.minus, {
      lines: o.lines === undefined ? 9 : o.lines,
      poleShoeInner: o.poleShoeInner,
      poleShoeOuter: o.poleShoeOuter,
      poleArcHalf: o.poleArcHalf,
      lineWidth: o.lineWidth,
      haloWidth: o.haloWidth
    });
    group.add(flux.group);

    /* 直轴励磁磁动势 Ff、交轴电枢反应磁动势 Fa 与合成气隙磁动势 Fδ 矢量 */
    const ffArrow = makeArrow(0xffc66b, 0.016, 0.92, 26);
    const faArrow = makeArrow(0xff6bd6, 0.016, 0.92, 27);
    const fSumArrow = makeArrow(0x57dcff, 0.020, 0.96, 28);
    group.add(ffArrow.group);
    group.add(faArrow.group);
    group.add(fSumArrow.group);
    const ffLabel = makeTextLabel('Ff', 0xffc66b, 0.52, 0.16);
    const faLabel = makeTextLabel('Fa', 0xff6bd6, 0.52, 0.16);
    const fSumLabel = makeTextLabel('Fδ', 0x57dcff, 0.54, 0.16);
    group.add(ffLabel);
    group.add(faLabel);
    group.add(fSumLabel);

    /* 18 槽电枢导体电流方向符号（⊙ / ⊗）：随电枢旋转，跨过几何中性线（电刷轴线）实时换向翻转。 */
    const condRadius = o.conductorRadius || 0.815;
    const conductors = [];
    for (let i = 0; i < 18; i += 1) {
      const m = makeMarkerSprite(0xff9f40, 0.13);
      group.add(m.sprite);
      conductors.push(m);
    }

    const A = new THREE.Vector3();
    const B = new THREE.Vector3();
    const C = new THREE.Vector3();

    function update(Bm, Ba, rotorAngle, currentSign, omega, iaPu) {
      /* Use existing neutralShift only for magnitude. Motor: against rotation; generator: with rotation. */
      const mag = Math.abs(ML.Mmf3.neutralShift(Bm, Ba || 0));
      const iaSign = currentSign < 0 ? -1 : 1;
      const rotSense = Math.abs(omega || 0) > 1e-4 ? (omega > 0 ? 1 : -1) : iaSign;
      const motoring = rotSense * iaSign >= 0;
      const shift = mag * (motoring ? -rotSense : rotSense);
      /* The main-flux layer is scaled by the main field only.  A pure armature
       * field (Bm=0, Ba>0) must not masquerade as the default N->S main flux. */
      const fieldLevel = ML.clamp(Math.abs(Bm), 0, 1);
      const loaded = fieldLevel > 0.04 && Math.abs(shift) > 0.035;
      if (loaded) {
        physNeutral.set(planePoint(basis, R + 0.14, Math.PI / 2 + shift, A), planePoint(basis, R + 0.14, -Math.PI / 2 + shift, B));
        /* Put the physical label at the opposite end of its diameter from the
         * geometric label, so the two wide sprites cannot overlap even when
         * the neutral axes are only a few degrees apart. */
        physLabel.position.copy(planePoint(basis, R + 0.46, -Math.PI / 2 + shift, B));
        physLabel.visible = true;
      } else {
        physNeutral.group.visible = false;
        physLabel.visible = false;
      }
      flux.set(shift, fieldLevel);

      /* 三矢量：Ff 沿直轴 +u，Fa 沿交轴 +v，Fδ 为二者在同一尺度下的矢量和。
       * 直角分解由 Bm 与 shift 决定，iaPu 只用于下方导体显色。 */
      const iaLevel = ML.clamp(iaPu === undefined ? Math.abs(Ba || 0) / 0.85 : Math.abs(iaPu), 0, 1.35);
      const bf = Math.abs(Bm);
      const qEff = bf * Math.tan(shift);
      const vecScale = Math.min(0.72, 0.70 / Math.max(Math.hypot(bf, qEff), 0.001));
      const Lf = bf * vecScale;
      const Lq = qEff * vecScale;
      planePoint(basis, Lf, 0, A);
      ffArrow.set(basis.origin, A);
      ffLabel.position.copy(planePoint(basis, Lf + 0.14, 0, C));
      ffLabel.visible = Lf > 0.05;
      if (Math.abs(Lq) > 0.015) {
        B.copy(A).addScaledVector(basis.v, Lq);
        faArrow.set(A, B);
        faLabel.position.copy(A).addScaledVector(basis.v, Lq * 0.5).addScaledVector(basis.u, 0.10);
        faLabel.visible = true;
        fSumArrow.set(basis.origin, B);
        fSumLabel.position.copy(B).addScaledVector(basis.v, Lq >= 0 ? 0.14 : -0.14).addScaledVector(basis.u, 0.06);
        fSumLabel.visible = true;
      } else {
        faArrow.group.visible = false;
        faLabel.visible = false;
        fSumArrow.group.visible = false;
        fSumLabel.visible = false;
      }

      /* 18 槽电枢导体随转子旋转，跨过几何中性线（θ = ±π/2）时电流方向翻转 */
      const rAng = rotorAngle || 0;
      for (let i = 0; i < 18; i += 1) {
        const th = rAng + i / 18 * Math.PI * 2;
        const pos = planePoint(basis, condRadius, th, C);
        pos.x = x + 0.03;
        const out = Math.cos(th) * iaSign >= 0;
        const c = conductors[i];
        c.sprite.position.copy(pos);
        c.set(out, out ? 0xff9f40 : 0x57dcff);
        c.material.opacity = 0.24 + 0.70 * ML.clamp(iaLevel + 0.15, 0, 1);
      }

      return { shift: shift };
    }

    return { group: group, update: update, neutral: physNeutral, geoNeutral: geoNeutral };
  }

  /**
   * The DC teaching loops use the solved neutral shift. The same 2D solver
   * supplies the quantitative panel and the equivalent field vectors.
   */
  function createDcFieldSolved(options) {
    const o = options || {};
    const group = new THREE.Group();
    const x = o.x === undefined ? (o.workX === undefined ? -0.15 : o.workX) : o.x;
    const rotorRadius = o.geometry ? o.geometry.rotorEnvelope : 0.85;
    const R = rotorRadius * 1.12;
    const basis = makeBasis({ origin: [x, 0, 0], u: [0, 1, 0], v: [0, 0, 1] });
    const solver = (ML.DcMagnetostatics && o.geometry) ? ML.DcMagnetostatics.create({
      geometry: o.geometry,
      ironMuR: o.ironMuR,
      steelMuR: o.steelMuR,
      fieldCoilNI: o.fieldCoilNI,
      armSlotNI: o.armSlotNI,
      grid: o.grid,
      display: o.display,
      pcg: o.pcg
    }) : null;

    const geoNeutral = makeArrow(0x9fb3c8, 0.012, 0.9, 4);
    geoNeutral.group.children[1].visible = false;
    group.add(geoNeutral.group);
    geoNeutral.set(planePoint(basis, R + 0.14, Math.PI / 2, new THREE.Vector3()), planePoint(basis, R + 0.14, -Math.PI / 2, new THREE.Vector3()));
    const geoLabel = makeTextLabel('几何中性线', 0xc5d4e0, 1.05, 0.24);
    geoLabel.position.copy(planePoint(basis, R + 0.40, Math.PI / 2, new THREE.Vector3()));
    group.add(geoLabel);

    const physNeutral = makeArrow(COLORS.neutral, 0.014, 0.95, 5);
    physNeutral.group.children[1].visible = false;
    group.add(physNeutral.group);
    const physLabel = makeTextLabel('等效中性轴', COLORS.neutral, 1.05, 0.24);
    physNeutral.group.visible = false;
    physLabel.visible = false;
    group.add(physLabel);

    const nLabel = makeLabel('N', COLORS.plus, 0.26);
    nLabel.position.copy(planePoint(basis, R + 0.22, 0, new THREE.Vector3()));
    group.add(nLabel);
    const sLabel = makeLabel('S', COLORS.minus, 0.26);
    sLabel.position.copy(planePoint(basis, R + 0.22, Math.PI, new THREE.Vector3()));
    group.add(sLabel);

    const flux = makeDcRotorFlux(basis, rotorRadius);
    group.add(flux.group);

    const ffArrow = makeArrow(0xffc66b, 0.016, 0.92, 26);
    const faArrow = makeArrow(0xff6bd6, 0.016, 0.92, 27);
    const fSumArrow = makeArrow(0x57dcff, 0.020, 0.96, 28);
    group.add(ffArrow.group);
    group.add(faArrow.group);
    group.add(fSumArrow.group);
    const ffLabel = makeTextLabel('Ff', 0xffc66b, 0.52, 0.16);
    const faLabel = makeTextLabel('Fa', 0xff6bd6, 0.52, 0.16);
    const fSumLabel = makeTextLabel('Fδ', 0x57dcff, 0.54, 0.16);
    group.add(ffLabel);
    group.add(faLabel);
    group.add(fSumLabel);

    const condRadius = o.conductorRadius || 0.815;
    const conductors = [];
    for (let i = 0; i < 18; i += 1) {
      const m = makeMarkerSprite(0xff9f40, 0.13);
      group.add(m.sprite);
      conductors.push(m);
    }

    const A = new THREE.Vector3();
    const B = new THREE.Vector3();
    const C = new THREE.Vector3();
    let lastResult = null;
    let lastBuild = 0;
    let lastKey = null;

    function update(input) {
      const d = input || {};
      const ifA = ML.clamp(Number(d.fieldCurrent) || 0, -3, 3);
      const iaA = ML.clamp(Number(d.armatureCurrent) || 0, -1200, 1200);
      const rotorAngle = Number(d.rotorAngle) || 0;
      let ready = false;
      if (solver) {
        if (!solver.isReady()) solver.advance(8);
        ready = solver.isReady();
      }
      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      const key = ifA.toFixed(3) + '|' + iaA.toFixed(1);
      if (solver && ready && (!lastResult || (key !== lastKey && now - lastBuild >= 160))) {
        const next = solver.makeResult(ifA, iaA, { rotorAngle: rotorAngle });
        if (next) {
          lastResult = next;
          lastKey = key;
          lastBuild = now;
        }
      }
      const result = lastResult;
      const shift = result ? result.neutral.shift : 0;
      const fieldLevel = ML.clamp(Math.abs(ifA) / 1.1, 0, 1.2);
      const iaSign = iaA >= 0 ? 1 : -1;
      flux.set(shift, fieldLevel);
      const loaded = !!result && fieldLevel > 0.05 &&
        result.diagnostics.fields.gapPeak > 0.015 && Math.abs(shift) > 0.025;
      if (loaded) {
        physNeutral.set(planePoint(basis, R + 0.14, Math.PI / 2 + shift, A), planePoint(basis, R + 0.14, -Math.PI / 2 + shift, B));
        physLabel.position.copy(planePoint(basis, R + 0.46, -Math.PI / 2 + shift, B));
        physNeutral.group.visible = true;
        physLabel.visible = true;
      } else {
        physNeutral.group.visible = false;
        physLabel.visible = false;
      }

      if (result) {
        const mmf = result.mmf;
        const scale = 0.58 / Math.max(0.18, result.diagnostics.fields.gapPeak);
        let lf = ML.clamp(mmf.ff * scale, 0, 0.72);
        let lq = ML.clamp(mmf.fa * scale, -0.72, 0.72);
        /* Ff is the equivalent main-flux-axis MMF: local -u (N -> S).
         * Positive Ia produces Fa along local +v. */
        A.copy(basis.origin).addScaledVector(basis.u, -lf);
        ffArrow.set(basis.origin, A);
        ffLabel.position.copy(A).addScaledVector(basis.u, -0.12);
        ffLabel.visible = lf > 0.035;
        if (Math.abs(lq) > 0.012) {
          B.copy(A).addScaledVector(basis.v, lq);
          faArrow.set(A, B);
          faLabel.position.copy(A).addScaledVector(basis.v, lq * 0.5).addScaledVector(basis.u, -0.10);
          faLabel.visible = true;
          fSumArrow.set(basis.origin, B);
          fSumLabel.position.copy(B).addScaledVector(basis.v, lq >= 0 ? 0.14 : -0.14).addScaledVector(basis.u, 0.06);
          fSumLabel.visible = true;
          faArrow.group.visible = true;
          fSumArrow.group.visible = true;
        } else {
          faArrow.group.visible = false;
          faLabel.visible = false;
          fSumArrow.group.visible = false;
          fSumLabel.visible = false;
        }
      } else {
        ffArrow.group.visible = false;
        faArrow.group.visible = false;
        fSumArrow.group.visible = false;
        ffLabel.visible = false;
        faLabel.visible = false;
        fSumLabel.visible = false;
      }

      const iaLevel = ML.clamp(Math.abs(iaA) / 180, 0, 1.35);
      for (let i = 0; i < 18; i += 1) {
        const th = rotorAngle + i / 18 * Math.PI * 2;
        const pos = planePoint(basis, condRadius, th, C);
        /* Jx > 0 is out of the page (⊙).  Positive Ia: upper half (u>0,
         * cos th>0) carries Jx<0 into the page, lower half out. */
        const out = Math.cos(th) * iaSign < 0;
        const c = conductors[i];
        c.sprite.position.copy(pos);
        c.set(out, out ? 0xff9f40 : 0x57dcff);
        c.material.opacity = 0.24 + 0.70 * ML.clamp(iaLevel + 0.15, 0, 1);
      }
      return {
        shift: shift,
        result: result,
        ready: ready,
        solving: !!solver && !ready,
        progress: solver ? (solver.isReady() ? 1 : 0.5) : 0
      };
    }

    return { group: group, update: update, neutral: physNeutral, geoNeutral: geoNeutral, solver: solver, getResult: function () { return lastResult; } };
  }

  ML.FieldMmfViz = {
    COLORS: COLORS,
    createAirGapMmf: createAirGapMmf,
    createTransformerFlux: createTransformerFlux,
    createDcField: createDcFieldSolved
  };
})(window);
