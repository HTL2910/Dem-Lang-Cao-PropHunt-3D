(function (root) {
  "use strict";

  const VFX_CATEGORIES = [
    { id: "fire", label: "🔥 Lửa & Nổ", color: "#ff7340" },
    { id: "ice", label: "❄️ Băng & Sương", color: "#6ee7ff" },
    { id: "lightning", label: "⚡ Sét & Bão", color: "#ffd84d" },
    { id: "arcane", label: "🔮 Ma Pháp", color: "#b388ff" },
    { id: "void", label: "🌑 Bóng Tối", color: "#9c4dff" },
    { id: "holy", label: "☀️ Ánh Sáng", color: "#ffe58f" },
    { id: "nature", label: "🌿 Thiên Nhiên", color: "#52f78c" },
    { id: "water", label: "💧 Nước & Sương", color: "#4df3d8" },
    { id: "combat", label: "⚔️ Chiến Đấu", color: "#ff5e7e" },
    { id: "prophunt", label: "🦊 Đêm Làng Cáo", color: "#ffb84d" },
  ];

  // Shared GLSL ES 1.00 noise (NaN-safe, 3-octave fast fBm)
  const GLSL_NOISE = `
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453123); }
    float noise(vec2 p){
      vec2 i = floor(p); vec2 f = fract(p);
      vec2 u = f*f*(3.0-2.0*f);
      return mix(mix(hash(i), hash(i+vec2(1.0,0.0)), u.x), mix(hash(i+vec2(0.0,1.0)), hash(i+vec2(1.0,1.0)), u.x), u.y);
    }
    float fbm(vec2 p){
      float v = 0.0; float a = 0.5;
      for(int k=0;k<3;k++){ v += a*noise(p); p *= 2.07; a *= 0.5; }
      return v;
    }
  `;

  // ==================== PROCEDURAL GEOMETRY BUILDERS ====================
  // Chunky 5-prism hexagonal crystal geode with wide grounded collar (zero skinny needles)
  function buildCrystalClusterGeometry(THREE) {
    const pos = [], norm = [], uv = [];
    const q = new THREE.Quaternion(), eul = new THREE.Euler();
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
    const pushTri = (a, b, c, ua, va, ub, vb, uc, vc) => {
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      e1.subVectors(b, a); e2.subVectors(c, a); fn.crossVectors(e1, e2);
      if (fn.lengthSq() > 1e-8) fn.normalize(); else fn.set(0, 1, 0);
      norm.push(fn.x, fn.y, fn.z, fn.x, fn.y, fn.z, fn.x, fn.y, fn.z);
      uv.push(ua, va, ub, vb, uc, vc);
    };

    // Wide embedded crystal/ice collar base (y = -0.24..0.22)
    const cSides = 7, cBase = [], cTop = [];
    for (let i = 0; i < cSides; i++) {
      const a = (i / cSides) * Math.PI * 2;
      const r0 = 0.86 + ((i * 23) % 7) * 0.035;
      const r1 = 0.62 + ((i * 17) % 5) * 0.035;
      cBase.push(new THREE.Vector3(Math.cos(a) * r0, -0.24, Math.sin(a) * r0));
      cTop.push(new THREE.Vector3(Math.cos(a + 0.14) * r1, 0.22, Math.sin(a + 0.14) * r1));
    }
    const cCap = new THREE.Vector3(0, 0.26, 0);
    for (let i = 0; i < cSides; i++) {
      const ni = (i + 1) % cSides;
      pushTri(cBase[i], cTop[i], cBase[ni], 0, 0, 0, 0.2, 1, 0);
      pushTri(cBase[ni], cTop[i], cTop[ni], 1, 0, 0, 0.2, 1, 0.2);
      pushTri(cTop[i], cCap, cTop[ni], 0, 0.2, 0.5, 0.28, 1, 0.2);
    }

    const prisms = [
      { ox: 0.0,  oz: 0.0,  rx: 0.06,  rz: -0.05, h: 1.0,  r: 0.46, sides: 6 },
      { ox: 0.30, oz: 0.18, rx: 0.34,  rz: -0.26, h: 0.72, r: 0.34, sides: 6 },
      { ox: -0.28,oz: 0.20, rx: -0.32, rz: 0.28,  h: 0.64, r: 0.30, sides: 6 },
      { ox: 0.12, oz:-0.28, rx: -0.34, rz: -0.18, h: 0.54, r: 0.25, sides: 6 },
      { ox: -0.22,oz:-0.20, rx: 0.22,  rz: 0.32,  h: 0.46, r: 0.22, sides: 6 },
    ];
    for (const pr of prisms) {
      eul.set(pr.rx, 0, pr.rz); q.setFromEuler(eul);
      const off = new THREE.Vector3(pr.ox, 0, pr.oz);
      const r0 = [], r1 = [];
      for (let i = 0; i < pr.sides; i++) {
        const a = (i / pr.sides) * Math.PI * 2;
        const j0 = pr.r * (0.85 + ((i * 29) % 7) * 0.04);
        const j1 = pr.r * 0.72 * (0.86 + ((i * 13) % 5) * 0.04);
        r0.push(new THREE.Vector3(Math.cos(a) * j0, -0.1, Math.sin(a) * j0).applyQuaternion(q).add(off));
        r1.push(new THREE.Vector3(Math.cos(a + 0.08) * j1, pr.h * 0.74, Math.sin(a + 0.08) * j1).applyQuaternion(q).add(off));
      }
      const tip = new THREE.Vector3(0.03, pr.h, -0.02).applyQuaternion(q).add(off);
      for (let i = 0; i < pr.sides; i++) {
        const ni = (i + 1) % pr.sides;
        pushTri(r0[i], r1[i], r0[ni], 0, 0, 0, 0.75, 1, 0);
        pushTri(r0[ni], r1[i], r1[ni], 1, 0, 0, 0.75, 1, 0.75);
        pushTri(r1[i], tip, r1[ni], 0, 0.75, 0.5, 1.0, 1, 0.75);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    return geo;
  }

  // Heavy jagged Volcanic/Basalt Crater Crag with flat chiseled ridge & 3 buttresses
  function buildCragRockGeometry(THREE) {
    const pos = [], norm = [], uv = [];
    const q = new THREE.Quaternion(), eul = new THREE.Euler();
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
    const pushTri = (a, b, c, ua, va, ub, vb, uc, vc) => {
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      e1.subVectors(b, a); e2.subVectors(c, a); fn.crossVectors(e1, e2);
      if (fn.lengthSq() > 1e-8) fn.normalize(); else fn.set(0, 1, 0);
      norm.push(fn.x, fn.y, fn.z, fn.x, fn.y, fn.z, fn.x, fn.y, fn.z);
      uv.push(ua, va, ub, vb, uc, vc);
    };

    // Embedded wide rock skirt (y = -0.26..0.28)
    const sSides = 8, sBot = [], sTop = [];
    for (let i = 0; i < sSides; i++) {
      const a = (i / sSides) * Math.PI * 2;
      const rb = 0.92 + ((i * 19) % 5) * 0.04;
      const rt = 0.68 + ((i * 23) % 5) * 0.04;
      sBot.push(new THREE.Vector3(Math.cos(a) * rb, -0.26, Math.sin(a) * rb));
      sTop.push(new THREE.Vector3(Math.cos(a + 0.16) * rt, 0.28, Math.sin(a + 0.16) * rt));
    }
    const sCap = new THREE.Vector3(0, 0.32, 0);
    for (let i = 0; i < sSides; i++) {
      const ni = (i + 1) % sSides;
      pushTri(sBot[i], sTop[i], sBot[ni], 0, 0, 0, 0.25, 1, 0);
      pushTri(sBot[ni], sTop[i], sTop[ni], 1, 0, 0, 0.25, 1, 0.25);
      pushTri(sTop[i], sCap, sTop[ni], 0, 0.25, 0.5, 0.35, 1, 0.25);
    }

    // Chiseled primary basalt slab + 3 outward-leaning rock buttresses (beveled flat top caps)
    const chunks = [
      { ox: 0.0,   oz: 0.0,   rx: 0.08,  rz: -0.06, h: 1.0,  rb: 0.62, rt: 0.42, topScale: 0.45, sides: 6 },
      { ox: 0.36,  oz: 0.22,  rx: 0.36,  rz: -0.28, h: 0.62, rb: 0.44, rt: 0.30, topScale: 0.48, sides: 5 },
      { ox: -0.34, oz: 0.24,  rx: -0.34, rz: 0.30,  h: 0.48, rb: 0.38, rt: 0.26, topScale: 0.50, sides: 5 },
      { ox: 0.08,  oz: -0.34, rx: -0.38, rz: -0.14, h: 0.38, rb: 0.32, rt: 0.22, topScale: 0.52, sides: 5 },
    ];
    for (const ch of chunks) {
      eul.set(ch.rx, 0, ch.rz); q.setFromEuler(eul);
      const off = new THREE.Vector3(ch.ox, 0, ch.oz);
      const bRing = [], mRing = [], tRing = [];
      for (let i = 0; i < ch.sides; i++) {
        const a = (i / ch.sides) * Math.PI * 2;
        const jb = ch.rb * (0.82 + ((i * 31) % 7) * 0.05);
        const jm = ch.rt * (0.84 + ((i * 17) % 7) * 0.04);
        const jt = ch.rt * ch.topScale * (0.85 + ((i * 11) % 5) * 0.04);
        bRing.push(new THREE.Vector3(Math.cos(a) * jb, -0.12, Math.sin(a) * jb).applyQuaternion(q).add(off));
        mRing.push(new THREE.Vector3(Math.cos(a + 0.14) * jm, ch.h * 0.58, Math.sin(a + 0.14) * jm).applyQuaternion(q).add(off));
        tRing.push(new THREE.Vector3(Math.cos(a + 0.22) * jt, ch.h * (0.88 + ((i % 2) * 0.10)), Math.sin(a + 0.22) * jt).applyQuaternion(q).add(off));
      }
      const ridgeCenter = new THREE.Vector3(0.04, ch.h * 0.94, -0.03).applyQuaternion(q).add(off);
      for (let i = 0; i < ch.sides; i++) {
        const ni = (i + 1) % ch.sides;
        pushTri(bRing[i], mRing[i], bRing[ni], 0, 0, 0, 0.55, 1, 0);
        pushTri(bRing[ni], mRing[i], mRing[ni], 1, 0, 0, 0.55, 1, 0.55);
        pushTri(mRing[i], tRing[i], mRing[ni], 0, 0.55, 0, 0.92, 1, 0.55);
        pushTri(mRing[ni], tRing[i], tRing[ni], 1, 0.55, 0, 0.92, 1, 0.92);
        pushTri(tRing[i], ridgeCenter, tRing[ni], 0, 0.92, 0.5, 1.0, 1, 0.92);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    return geo;
  }

  // Sculpted 3D Spirit Greatsword / Blade (tip at y=0, hilt at y=2.6)
  function buildSwordGeometry(THREE) {
    const pos = [], norm = [], uv = [];
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
    const pushQuad = (a, b, c, d, v0, v1) => {
      const addT = (p1, p2, p3, ua, va, ub, vb, uc, vc) => {
        pos.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
        e1.subVectors(p2, p1); e2.subVectors(p3, p1); fn.crossVectors(e1, e2);
        if (fn.lengthSq() > 1e-8) fn.normalize(); else fn.set(0, 1, 0);
        norm.push(fn.x, fn.y, fn.z, fn.x, fn.y, fn.z, fn.x, fn.y, fn.z);
        uv.push(ua, va, ub, vb, uc, vc);
      };
      addT(a, b, c, 0, v0, 1, v0, 1, v1);
      addT(a, c, d, 0, v0, 1, v1, 0, v1);
    };
    const rings = [
      { y: 0.0, w: 0.003, t: 0.003, v: 0.0 },
      { y: 0.42, w: 0.13, t: 0.045, v: 0.24 },
      { y: 1.96, w: 0.16, t: 0.06, v: 0.72 },
      { y: 1.98, w: 0.42, t: 0.075, v: 0.8 },  // crossguard
      { y: 2.08, w: 0.36, t: 0.07, v: 0.84 },
      { y: 2.10, w: 0.055, t: 0.05, v: 0.88 }, // grip
      { y: 2.55, w: 0.07, t: 0.055, v: 0.96 },
      { y: 2.66, w: 0.008, t: 0.008, v: 1.0 },  // pommel
    ];
    const pts = rings.map((r) => [
      new THREE.Vector3(0, r.y, r.t),
      new THREE.Vector3(r.w, r.y, 0),
      new THREE.Vector3(0, r.y, -r.t),
      new THREE.Vector3(-r.w, r.y, 0),
    ]);
    for (let i = 0; i < rings.length - 1; i++) {
      for (let k = 0; k < 4; k++) {
        const nk = (k + 1) % 4;
        pushQuad(pts[i][k], pts[i][nk], pts[i + 1][nk], pts[i + 1][k], rings[i].v, rings[i + 1].v);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    return geo;
  }

  // Sculpted 3D Spear / Lance (tip at y=0, tail at y=3.0)
  function buildSpearGeometry(THREE) {
    const pos = [], norm = [], uv = [];
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
    const rings = [
      { y: 0.0, r: 0.004, v: 0.0 },
      { y: 0.62, r: 0.19, v: 0.25 },
      { y: 0.82, r: 0.07, v: 0.35 },
      { y: 2.85, r: 0.055, v: 0.95 },
      { y: 3.0, r: 0.005, v: 1.0 },
    ];
    const pts = rings.map((r) => {
      const a = [];
      for (let k = 0; k < 4; k++) {
        const th = k * Math.PI * 0.5;
        const rx = k % 2 === 1 ? r.r * 1.45 : r.r * 0.7;
        a.push(new THREE.Vector3(Math.cos(th) * rx, r.y, Math.sin(th) * r.r));
      }
      return a;
    });
    for (let i = 0; i < rings.length - 1; i++) {
      for (let k = 0; k < 4; k++) {
        const nk = (k + 1) % 4;
        const a = pts[i][k], b = pts[i][nk], c = pts[i + 1][nk], d = pts[i + 1][k];
        const addT = (p1, p2, p3, ua, va, ub, vb, uc, vc) => {
          pos.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
          e1.subVectors(p2, p1); e2.subVectors(p3, p1); fn.crossVectors(e1, e2);
          if (fn.lengthSq() > 1e-8) fn.normalize(); else fn.set(0, 1, 0);
          norm.push(fn.x, fn.y, fn.z, fn.x, fn.y, fn.z, fn.x, fn.y, fn.z);
          uv.push(ua, va, ub, vb, uc, vc);
        };
        addT(a, b, c, 0, rings[i].v, 1, rings[i].v, 1, rings[i + 1].v);
        addT(a, c, d, 0, rings[i].v, 1, rings[i + 1].v, 0, rings[i + 1].v);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    return geo;
  }

  // Sculpted 3D Floating Hexagonal Obelisk
  function buildObeliskGeometry(THREE) {
    const geo = new THREE.CylinderGeometry(0.22, 0.38, 2.6, 6, 1);
    geo.translate(0, 1.3, 0);
    return geo;
  }

  // Sculpted 3D Curved Lotus Petal Geometry (anchored at base (0,0,0), extends along +Z/+Y)
  function buildLotusPetalGeometry(THREE) {
    const geo = new THREE.PlaneGeometry(0.95, 1.9, 6, 10);
    geo.translate(0, 0.95, 0);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const t = y / 1.9;
      const widthEnv = Math.sin(t * Math.PI) * 1.15 + 0.12;
      const cup = (x * x) * 0.65;
      const curveBack = Math.pow(t, 1.8) * 0.45;
      p.setXYZ(i, x * widthEnv, y, cup - curveBack);
    }
    geo.computeVertexNormals();
    return geo;
  }

  // ==================== 1. RADIAL SPARK / STAR PARTICLE POOL ====================
  class ParticlePool {
    constructor(scene, THREE, maxCount, isStar) {
      this.max = maxCount;
      this.pos = new Float32Array(maxCount * 3);
      this.vel = new Float32Array(maxCount * 3);
      this.col = new Float32Array(maxCount * 3);
      this.colA = new Float32Array(maxCount * 3);
      this.colB = new Float32Array(maxCount * 3);
      this.meta = new Float32Array(maxCount * 2);
      this.sizeBase = new Float32Array(maxCount);
      this.life = new Float32Array(maxCount);
      this.maxLife = new Float32Array(maxCount);
      this.grav = new Float32Array(maxCount);
      this.swirl = new Float32Array(maxCount);
      this.cx = new Float32Array(maxCount);
      this.cz = new Float32Array(maxCount);
      this.cursor = 0;
      this.highWater = 0;
      this.active = false;
      this.activeCount = 0;

      const geo = new THREE.BufferGeometry();
      this.posAttr = new THREE.BufferAttribute(this.pos, 3);
      this.colAttr = new THREE.BufferAttribute(this.col, 3);
      this.metaAttr = new THREE.BufferAttribute(this.meta, 2);
      this.posAttr.setUsage(THREE.DynamicDrawUsage);
      this.colAttr.setUsage(THREE.DynamicDrawUsage);
      this.metaAttr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute("position", this.posAttr);
      geo.setAttribute("aColor", this.colAttr);
      geo.setAttribute("aMeta", this.metaAttr);
      geo.setDrawRange(0, 0);

      const cacheKey = isStar ? "vfx_p_star" : "vfx_p_spark";
      this.mat = new THREE.ShaderMaterial({
        uniforms: { uScale: { value: 380.0 }, uIsStar: { value: isStar ? 1.0 : 0.0 } },
        customProgramCacheKey: () => cacheKey,
        vertexShader: `
          attribute vec3 aColor; attribute vec2 aMeta; uniform float uScale;
          varying vec3 vColor; varying float vAlpha;
          void main() {
            vColor = aColor; vAlpha = aMeta.y;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp((aMeta.x * uScale) / max(1.0, -mv.z), 2.0, 44.0);
          }
        `,
        fragmentShader: `
          uniform float uIsStar; varying vec3 vColor; varying float vAlpha;
          void main() {
            if (vAlpha <= 0.01) discard;
            vec2 p = gl_PointCoord * 2.0 - 1.0;
            float r = length(p);
            if (r > 1.0) discard;
            float glow = exp(-r * r * 5.2);
            if (uIsStar > 0.5) {
              float crossFlare = exp(-abs(p.x) * 8.5) * exp(-abs(p.y) * 2.0) + exp(-abs(p.y) * 8.5) * exp(-abs(p.x) * 2.0);
              glow = clamp(glow * 0.72 + crossFlare * 0.68, 0.0, 1.4);
            }
            vec3 col = mix(vColor * 1.45, vec3(1.85), smoothstep(0.65, 1.25, glow));
            gl_FragColor = vec4(col, glow * vAlpha);
          }
        `,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      this.points = new THREE.Points(geo, this.mat);
      this.points.frustumCulled = false;
      this.points.visible = false;
      scene.add(this.points);
    }

    spawn(x, y, z, cfg, scale, countMul) {
      const count = Math.max(6, Math.round(cfg.pCount * countMul));
      const rA = ((cfg.cA >> 16) & 255) / 255, gA = ((cfg.cA >> 8) & 255) / 255, bA = (cfg.cA & 255) / 255;
      const rB = ((cfg.cB >> 16) & 255) / 255, gB = ((cfg.cB >> 8) & 255) / 255, bB = (cfg.cB & 255) / 255;
      const shape = cfg.shape || "sphere";
      const yaw = cfg.yaw || 0;
      const dirX = -Math.sin(yaw), dirZ = -Math.cos(yaw);

      for (let s = 0; s < count; s++) {
        let idx = -1;
        for (let t = 0; t < 16; t++) {
          const probe = (this.cursor + t) % this.max;
          if (this.life[probe] <= 0) { idx = probe; break; }
        }
        if (idx === -1) idx = this.cursor;
        this.cursor = (idx + 1) % this.max;

        const i3 = idx * 3, i2 = idx * 2;
        const th = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const spd = (cfg.pSpd || 10) * scale * (0.55 + Math.random() * 0.9);
        let px = x, py = y, pz = z, vx = 0, vy = 0, vz = 0;

        if (shape === "sphere") {
          vx = Math.sin(phi) * Math.cos(th) * spd;
          vy = Math.abs(Math.cos(phi)) * spd * 0.85 + 0.5 * scale;
          vz = Math.sin(phi) * Math.sin(th) * spd;
        } else if (shape === "cone") {
          const ang = Math.atan2(dirX, dirZ) + (Math.random() - 0.5) * 1.15;
          vx = Math.sin(ang) * spd; vy = (0.1 + Math.random() * 0.5) * spd * 0.55; vz = Math.cos(ang) * spd;
          py += (0.4 + Math.random() * 0.7) * scale;
        } else if (shape === "ring") {
          px += Math.cos(th) * 0.8 * scale; pz += Math.sin(th) * 0.8 * scale;
          vx = Math.cos(th) * spd; vy = Math.random() * 0.25 * spd; vz = Math.sin(th) * spd;
        } else if (shape === "helix") {
          const rad = (1.4 + Math.random() * 2.6) * scale;
          px += Math.cos(th) * rad; pz += Math.sin(th) * rad; py += Math.random() * scale;
          vx = -Math.sin(th) * spd * 0.6; vy = (1.2 + Math.random() * 0.8) * spd * 0.65; vz = Math.cos(th) * spd * 0.6;
        } else if (shape === "fountain") {
          vx = Math.cos(th) * spd * 0.42; vy = spd * (0.85 + Math.random() * 0.45); vz = Math.sin(th) * spd * 0.42;
        } else if (shape === "rain") {
          const rad = Math.random() * 8.5 * scale;
          px += Math.cos(th) * rad; pz += Math.sin(th) * rad; py += (9.0 + Math.random() * 5.0) * scale;
          vy = -spd * 1.15;
        } else {
          const rad = (2.2 + Math.random() * 4.5) * scale;
          px += Math.cos(th) * rad; pz += Math.sin(th) * rad; py += (0.4 + Math.random() * 3.0) * scale;
          vx = -Math.sin(th) * spd * 0.45; vy = (0.2 + Math.random() * 0.7) * spd * 0.35; vz = Math.cos(th) * spd * 0.45;
        }

        this.pos[i3] = px; this.pos[i3 + 1] = py; this.pos[i3 + 2] = pz;
        this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
        this.colA[i3] = rA; this.colA[i3 + 1] = gA; this.colA[i3 + 2] = bA;
        this.colB[i3] = rB; this.colB[i3 + 1] = gB; this.colB[i3 + 2] = bB;
        this.col[i3] = rA; this.col[i3 + 1] = gA; this.col[i3 + 2] = bA;
        const ml = (cfg.pLife || 1.0) * (0.7 + Math.random() * 0.55);
        this.life[idx] = ml; this.maxLife[idx] = ml;
        const sz = (0.36 + Math.random() * 0.48) * scale;
        this.sizeBase[idx] = sz;
        this.meta[i2] = sz; this.meta[i2 + 1] = 1.0;
        this.grav[idx] = (cfg.grav || -4) * scale;
        this.swirl[idx] = cfg.swirl || 0;
        this.cx[idx] = x; this.cz[idx] = z;
        if (idx + 1 > this.highWater) this.highWater = idx + 1;
      }

      this.active = true; this.points.visible = true;
      this.points.geometry.setDrawRange(0, this.highWater);
      this.posAttr.needsUpdate = true; this.colAttr.needsUpdate = true; this.metaAttr.needsUpdate = true;
    }

    update(dt) {
      if (!this.active) return 0;
      let alive = 0;
      let maxIdx = 0;
      const limit = this.highWater || this.max;
      const damp = Math.pow(0.86, dt * 8);
      for (let i = 0; i < limit; i++) {
        const l = this.life[i];
        if (l <= 0) continue;
        const nl = l - dt;
        this.life[i] = nl;
        const i3 = i * 3, i2 = i * 2;
        if (nl <= 0) { this.meta[i2 + 1] = 0.0; this.pos[i3 + 1] = -999; continue; }
        alive++;
        maxIdx = i + 1;
        const t = 1.0 - nl / this.maxLife[i];
        this.vel[i3 + 1] += this.grav[i] * dt;
        this.vel[i3] *= damp; this.vel[i3 + 2] *= damp;
        let px = this.pos[i3] + this.vel[i3] * dt;
        let py = this.pos[i3 + 1] + this.vel[i3 + 1] * dt;
        let pz = this.pos[i3 + 2] + this.vel[i3 + 2] * dt;
        const sw = this.swirl[i];
        if (sw !== 0) {
          const ang = sw * dt, ca = Math.cos(ang), sa = Math.sin(ang);
          const dx = px - this.cx[i], dz = pz - this.cz[i];
          px = this.cx[i] + dx * ca - dz * sa;
          pz = this.cz[i] + dx * sa + dz * ca;
        }
        if (py < 0.06) { py = 0.06; if (this.vel[i3 + 1] < 0) this.vel[i3 + 1] *= -0.35; }
        this.pos[i3] = px; this.pos[i3 + 1] = py; this.pos[i3 + 2] = pz;
        this.col[i3] = this.colA[i3] + (this.colB[i3] - this.colA[i3]) * t;
        this.col[i3 + 1] = this.colA[i3 + 1] + (this.colB[i3 + 1] - this.colA[i3 + 1]) * t;
        this.col[i3 + 2] = this.colA[i3 + 2] + (this.colB[i3 + 2] - this.colA[i3 + 2]) * t;
        this.meta[i2] = this.sizeBase[i] * (0.7 + 0.45 * Math.sin(t * Math.PI));
        this.meta[i2 + 1] = t < 0.12 ? t / 0.12 : Math.max(0, 1.0 - (t - 0.12) / 0.88);
      }
      this.posAttr.needsUpdate = true; this.colAttr.needsUpdate = true; this.metaAttr.needsUpdate = true;
      this.activeCount = alive;
      this.highWater = maxIdx;
      this.points.geometry.setDrawRange(0, maxIdx);
      if (alive === 0) { this.active = false; this.points.visible = false; }
      return alive;
    }

    clear() {
      this.life.fill(0); this.meta.fill(0);
      this.metaAttr.needsUpdate = true;
      this.highWater = 0;
      this.points.geometry.setDrawRange(0, 0);
      this.active = false; this.activeCount = 0; this.points.visible = false;
    }
  }

  // ==================== 2. FLUTTERING 3D QUADS INSTANCED POOL (Petals, Confetti, Leaves, Runes) ====================
  class FlutterInstancedPool {
    constructor(scene, THREE, maxCount) {
      this.THREE = THREE;
      this.max = maxCount;
      this.items = Array.from({ length: maxCount }, () => ({
        life: 0, maxLife: 1.5, px: 0, py: -999, pz: 0, vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rz: 0, sx: 0.35, sy: 0.22, flutter: 3, swirl: 0, cx: 0, cz: 0, grav: -1.6,
      }));
      this.cursor = 0;
      this.highWater = 0;
      this.active = false;
      this.activeCount = 0;

      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute([
        0, 0.36, 0,   -0.24, 0.02, 0.06,   0, -0.34, 0,
        0, 0.36, 0,    0, -0.34, 0,       0.24, 0.02, -0.06,
      ], 3));
      geo.computeVertexNormals();
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.mesh = new THREE.InstancedMesh(geo, mat, maxCount);
      this.mesh.frustumCulled = false;
      this.mesh.visible = false;
      this.mesh.count = 0;
      const c = new THREE.Color(0xffffff);
      for (let i = 0; i < maxCount; i++) this.mesh.setColorAt(i, c);
      this._dummy = new THREE.Object3D();
      this._col = new THREE.Color();
      scene.add(this.mesh);
    }

    spawn(x, y, z, count, cCore, cMid, mode, scale, extra) {
      const n = Math.min(this.max, Math.max(8, count));
      const ex = extra || {};
      const lifeMul = ex.lifeMul || 1.0;
      const swirlMul = ex.swirlMul !== undefined ? ex.swirlMul : 1.0;
      const vyAdd = ex.vyAdd || 0;
      for (let i = 0; i < n; i++) {
        const idx = this.cursor;
        this.cursor = (this.cursor + 1) % this.max;
        const it = this.items[idx];
        const th = Math.random() * Math.PI * 2;
        it.cx = x; it.cz = z;
        it.maxLife = (1.4 + Math.random() * 0.85) * lifeMul;
        it.life = it.maxLife;
        it.rx = Math.random() * 6.28; it.ry = Math.random() * 6.28; it.rz = Math.random() * 6.28;
        it.flutter = 4 + Math.random() * 6;

        if (mode === "confetti") {
          it.px = x + (Math.random() - 0.5) * 1.5 * scale;
          it.py = y + 0.5;
          it.pz = z + (Math.random() - 0.5) * 1.5 * scale;
          const spd = (5 + Math.random() * 8) * scale;
          it.vx = Math.cos(th) * spd * 0.55;
          it.vy = spd * 1.15;
          it.vz = Math.sin(th) * spd * 0.55;
          it.grav = -9.5 * scale;
          it.swirl = 1.4;
          it.sx = 0.28 * scale; it.sy = 0.22 * scale;
        } else if (mode === "snow") {
          const rad = Math.random() * 9 * scale;
          it.px = x + Math.cos(th) * rad; it.py = y + (4 + Math.random() * 8) * scale; it.pz = z + Math.sin(th) * rad;
          it.vx = -Math.sin(th) * 2.5 * scale; it.vy = -(2.0 + Math.random() * 2.5) * scale; it.vz = Math.cos(th) * 2.5 * scale;
          it.grav = -0.3 * scale; it.swirl = 2.6;
          it.sx = 0.26 * scale; it.sy = 0.26 * scale;
        } else {
          // Petals / leaves / feathers swirling upward in wide cylinder
          const rad = (1.5 + Math.random() * 6.5) * scale;
          it.px = x + Math.cos(th) * rad;
          it.py = y + (0.2 + Math.random() * 3.5) * scale;
          it.pz = z + Math.sin(th) * rad;
          it.vx = -Math.sin(th) * 3.2 * scale;
          it.vy = (1.8 + Math.random() * 3.0) * scale;
          it.vz = Math.cos(th) * 3.2 * scale;
          it.grav = -1.2 * scale;
          it.swirl = 4.2;
          it.sx = (0.34 + Math.random() * 0.24) * scale;
          it.sy = (0.22 + Math.random() * 0.14) * scale;
        }
        it.vy += vyAdd;
        it.swirl *= swirlMul;

        const useCore = Math.random() < 0.45;
        this._col.setHex(useCore ? cCore : cMid).multiplyScalar(1.35);
        this.mesh.setColorAt(idx, this._col);
        if (idx + 1 > this.highWater) this.highWater = idx + 1;
      }
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
      this.mesh.count = this.highWater;
      this.active = true;
      this.mesh.visible = true;
    }

    update(dt, elapsed) {
      if (!this.active) return 0;
      let alive = 0;
      let maxIdx = 0;
      const limit = this.highWater || this.max;
      const d = this._dummy;
      for (let i = 0; i < limit; i++) {
        const it = this.items[i];
        if (it.life <= 0) {
          d.position.set(0, -999, 0);
          d.scale.setScalar(0.0001);
          d.updateMatrix();
          this.mesh.setMatrixAt(i, d.matrix);
          continue;
        }
        it.life -= dt;
        if (it.life <= 0) {
          d.position.set(0, -999, 0); d.scale.setScalar(0.0001); d.updateMatrix();
          this.mesh.setMatrixAt(i, d.matrix);
          continue;
        }
        alive++;
        maxIdx = i + 1;
        const t = 1.0 - it.life / it.maxLife;
        it.vy += it.grav * dt;
        it.px += (it.vx + Math.sin(elapsed * it.flutter + i) * 1.1) * dt;
        it.py += it.vy * dt;
        it.pz += (it.vz + Math.cos(elapsed * it.flutter + i) * 1.1) * dt;
        if (it.swirl !== 0) {
          const ang = it.swirl * dt, ca = Math.cos(ang), sa = Math.sin(ang);
          const dx = it.px - it.cx, dz = it.pz - it.cz;
          it.px = it.cx + dx * ca - dz * sa;
          it.pz = it.cz + dx * sa + dz * ca;
        }
        if (it.py < 0.08) { it.py = 0.08; it.vy = Math.abs(it.vy) * 0.25; }
        it.rx += it.flutter * dt; it.ry += it.flutter * 0.7 * dt; it.rz += it.flutter * 0.5 * dt;
        const fade = t < 0.12 ? t / 0.12 : t > 0.78 ? Math.max(0, (1.0 - t) / 0.22) : 1.0;
        d.position.set(it.px, it.py, it.pz);
        d.rotation.set(it.rx, it.ry, it.rz);
        d.scale.set(it.sx * fade, it.sy * fade, 1);
        d.updateMatrix();
        this.mesh.setMatrixAt(i, d.matrix);
      }
      this.mesh.instanceMatrix.needsUpdate = true;
      this.activeCount = alive;
      this.highWater = maxIdx;
      this.mesh.count = maxIdx;
      if (alive === 0) { this.active = false; this.mesh.visible = false; }
      return alive;
    }

    clear() {
      const d = this._dummy;
      d.position.set(0, -999, 0); d.scale.setScalar(0.0001); d.updateMatrix();
      for (let i = 0; i < this.max; i++) {
        this.items[i].life = 0;
        this.mesh.setMatrixAt(i, d.matrix);
      }
      this.mesh.instanceMatrix.needsUpdate = true;
      this.highWater = 0;
      this.mesh.count = 0;
      this.active = false; this.activeCount = 0; this.mesh.visible = false;
    }
  }

  // ==================== 3. V4 10-ARCHETYPE POOLED ENGINE + 3,000 MASTER RECIPES ====================
  class VFX100Engine {
    constructor(scene, THREE, opts) {
      this.scene = scene;
      this.THREE = THREE;
      this.quality = "medium";
      this.totalPlayed = 0;
      this.onShake = opts && opts.onShake ? opts.onShake : null;
      this.onChroma = opts && opts.onChroma ? opts.onChroma : null;
      this._timeline = [];
      this._isIdle = true;
      this._lastChromaTime = 0;

      // Single container group keeps scene.children tiny & gives O(1) idle skip
      this.root = new THREE.Group();
      this.root.visible = false;
      this.scene.add(this.root);

      const light = !!(opts && opts.lightMode);
      this.pools = {
        spark: new ParticlePool(this.root, THREE, light ? 600 : 1200, false),
        star: new ParticlePool(this.root, THREE, light ? 450 : 900, true),
        flutter: new FlutterInstancedPool(this.root, THREE, light ? 160 : 360),
      };

      this._initSlashPool(light ? 8 : 16);
      this._initWeaponPool(light ? 12 : 24);
      this._initSigilPool(light ? 6 : 10);
      this._initGyroPool(light ? 8 : 16);
      this._initTornadoPool(light ? 2 : 4);
      this._initBlackHolePool(light ? 2 : 4);
      this._initLotusPool(light ? 2 : 4);
      this._initVortexBeamPool(light ? 4 : 6);
      this._initShellPool(light ? 4 : 6);
      this._initFireballPool(light ? 4 : 8);
      this._initWavePool(light ? 2 : 4);
      this._initCrystalPool(light ? 12 : 24);
      this._initDebrisPool(light ? 14 : 28);
      this._initBoltPool(light ? 8 : 16);
      this._initRibbonPool(light ? 10 : 20);
      this._initContrastPools(light ? 6 : 10, light ? 4 : 8);
      this._initFlarePool(light ? 2 : 4);
      this._initLightPool();
    }

    // ---- POOL 1: RAZOR CURVED 3D ANIME SLASHES (crisp ink edge + vivid hue + thin bright tip!) ----
    _initSlashPool(n) {
      const THREE = this.THREE;
      this.slashes = [];
      const geo = new THREE.RingGeometry(0.68, 1.0, 28, 1, 0, Math.PI * 1.4);
      geo.rotateX(-Math.PI * 0.5);
      for (let i = 0; i < n; i++) {
        const mat = new THREE.ShaderMaterial({
          customProgramCacheKey: () => "vfx_slash",
          uniforms: {
            uProg: { value: 0 }, uAlpha: { value: 1 },
            uColorCore: { value: new THREE.Color(0xffffff) },
            uColorMid: { value: new THREE.Color(0xff3b0a) },
            uColorDark: { value: new THREE.Color(0x1a0604) },
          },
          vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: GLSL_NOISE + `
            uniform float uProg; uniform float uAlpha;
            uniform vec3 uColorCore; uniform vec3 uColorMid; uniform vec3 uColorDark;
            varying vec3 vPos;
            void main() {
              float r = length(vPos.xz);
              float ang = atan(vPos.z, -vPos.x);
              float tAng = clamp((ang + 3.1415926) / 4.4, 0.0, 1.0);
              float taper = smoothstep(0.0, 0.14, tAng) * smoothstep(1.0, 0.88, tAng);
              float head = uProg * 1.25;
              float trail = smoothstep(head - 0.82, head, tAng) * smoothstep(head + 0.04, head - 0.02, tAng) * taper;
              float blade = smoothstep(0.68, 0.88, r) * smoothstep(1.0, 0.94, r);
              float edgeRim = smoothstep(0.89, 0.985, r) * blade;
              float n = fbm(vec2(r * 7.5, tAng * 10.0));
              float mask = blade * trail * smoothstep(0.18, 0.62, n + edgeRim * 0.85);
              if (mask < 0.02) discard;
              vec3 col = mix(uColorDark * 0.6, uColorMid * 1.65, smoothstep(0.69, 0.89, r));
              col = mix(col, uColorCore * 2.15, edgeRim);
              gl_FragColor = vec4(col, mask * uAlpha);
            }
          `,
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false; mesh.visible = false;
        this.root.add(mesh);
        this.slashes.push({ mesh, mat, life: 0, maxLife: 0.36, baseScale: 8, yaw0: 0, spinSpeed: 3.5, vx: 0, vy: 0, vz: 0 });
      }
    }

    // ---- POOL 2: SCULPTED 3D SUMMONED WEAPONS (Sword, Spear, Obelisk, Meteor) ----
    _initWeaponPool(n) {
      const THREE = this.THREE;
      this.weapons = [];
      this._weaponGeos = {
        sword: buildSwordGeometry(THREE),
        spear: buildSpearGeometry(THREE),
        obelisk: buildObeliskGeometry(THREE),
        meteor: new THREE.DodecahedronGeometry(0.95, 0),
      };
      for (let i = 0; i < n; i++) {
        const mat = new THREE.ShaderMaterial({
          customProgramCacheKey: () => "vfx_weapon_v2",
          uniforms: {
            uAlpha: { value: 1 }, uTime: { value: 0 },
            uColorCore: { value: new THREE.Color(0xfff59d) },
            uColorMid: { value: new THREE.Color(0xff3b0a) },
            uColorDark: { value: new THREE.Color(0x1a0604) },
          },
          vertexShader: `
            varying vec3 vNormal; varying vec3 vView; varying vec2 vUv; varying vec3 vObjPos;
            void main() {
              vUv = uv;
              vObjPos = position;
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              vNormal = normalize(normalMatrix * normal);
              vView = normalize(-mv.xyz);
              gl_Position = projectionMatrix * mv;
            }
          `,
          fragmentShader: `
            uniform float uAlpha; uniform float uTime;
            uniform vec3 uColorCore; uniform vec3 uColorMid; uniform vec3 uColorDark;
            varying vec3 vNormal; varying vec3 vView; varying vec2 vUv; varying vec3 vObjPos;
            void main() {
              vec3 N = normalize(vNormal);
              vec3 V = normalize(vView);
              vec3 L = normalize(vec3(0.4, 0.85, 0.5));
              vec3 H = normalize(L + V);
              float fres = pow(max(0.0001, 1.0 - abs(dot(N, V))), 1.9);
              float facet = 0.36 + 0.64 * max(0.0, dot(N, L));
              float spec = pow(max(0.0001, dot(N, H)), 24.0);
              float fuller = 1.0 - smoothstep(0.0, 0.085, abs(vObjPos.x)) * 0.42;
              float edge = smoothstep(0.06, 0.16, abs(vObjPos.x));
              float pulse = 0.5 + 0.5 * sin(vUv.y * 14.0 - uTime * 7.5);
              vec3 baseCol = mix(uColorDark * 0.72, uColorMid * 1.38, facet) * fuller;
              vec3 col = baseCol + uColorCore * (fres * 1.35 + spec * 1.15 + edge * smoothstep(0.55, 1.0, pulse) * 0.55);
              gl_FragColor = vec4(col, uAlpha);
            }
          `,
          transparent: true, depthWrite: true, side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(this._weaponGeos.sword, mat);
        mesh.frustumCulled = false; mesh.visible = false;
        this.root.add(mesh);
        this.weapons.push({
          mesh, mat, life: 0, maxLife: 1.4, mode: "plunge",
          sx: 0, sy: 16, sz: 0, tx: 0, ty: 0, tz: 0, flyTime: 0.25, age: 0,
          orbitRad: 0, orbitAng: 0, orbitSpd: 0, spinY: 0, isMeteor: false, cCore: 0xffffff, cMid: 0xff5500,
        });
      }
    }

    // ---- POOL 3: 10 DISTINCT GLSL SIGIL / MANDALA / FISSURE PATTERNS (uPattern 0..9) ----
    _initSigilPool(n) {
      const THREE = this.THREE;
      this.sigils = [];
      const geo = new THREE.PlaneGeometry(1, 1);
      geo.rotateX(-Math.PI * 0.5);
      for (let i = 0; i < n; i++) {
        const mat = new THREE.ShaderMaterial({
          customProgramCacheKey: () => "vfx_sigil",
          uniforms: {
            uTime: { value: 0 }, uAlpha: { value: 0 }, uPattern: { value: 0 }, uSeed: { value: i * 1.37 },
            uColorCore: { value: new THREE.Color(0x52f7de) },
            uColorMid: { value: new THREE.Color(0x0284c7) },
          },
          vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: GLSL_NOISE + `
            uniform float uTime; uniform float uAlpha; uniform float uPattern; uniform float uSeed;
            uniform vec3 uColorCore; uniform vec3 uColorMid;
            varying vec2 vUv;
            float ring(float r, float rad, float w) { return smoothstep(w, 0.0, abs(r - rad)); }
            float polyStar(vec2 p, float sides, float radius, float rot) {
              float a = (dot(p, p) > 1e-6 ? atan(p.y, p.x) : 0.0) + rot;
              float seg = 6.2831853 / sides;
              float d = cos(floor(0.5 + a / seg) * seg - a) * length(p);
              return smoothstep(0.018, 0.0, abs(d - radius));
            }
            void main() {
              vec2 p = vUv * 2.0 - 1.0;
              float r = length(p);
              if (r > 1.0) discard;
              float a = dot(p, p) > 1e-6 ? atan(p.y, p.x) : 0.0;
              float pat = 0.0;

              if (uPattern < 0.5) {
                // 0: Hexagram Star
                pat = ring(r, 0.92, 0.022) + ring(r, 0.78, 0.015) + polyStar(p, 3.0, 0.44, uTime * 0.9) + polyStar(p, 3.0, 0.44, uTime * 0.9 + 1.0472) + ring(r, 0.62, 0.03) * step(0.2, sin((a - uTime) * 18.0));
              } else if (uPattern < 1.5) {
                // 1: Clockwork Chrono Gears & Roman Dial Ticks
                float gear1 = ring(r, 0.84 + 0.055 * step(0.0, sin((a + uTime * 0.6) * 16.0)), 0.024);
                float gear2 = ring(r, 0.56 + 0.045 * step(0.0, sin((a - uTime * 1.1) * 12.0)), 0.022);
                float ticks12 = ring(r, 0.71, 0.055) * smoothstep(0.88, 0.96, cos(a * 12.0));
                float hand1 = smoothstep(0.022, 0.0, abs(sin(a - uTime * 1.4)) * r) * step(r, 0.68);
                float hand2 = smoothstep(0.018, 0.0, abs(sin(a + uTime * 0.35)) * r) * step(r, 0.46);
                pat = gear1 + gear2 + ticks12 + hand1 + hand2 + ring(r, 0.96, 0.016);
              } else if (uPattern < 2.5) {
                // 2: Fox-Shrine Torii & 9-Tail Crest
                float outer = ring(r, 0.91, 0.024) + ring(r, 0.83, 0.012);
                float tails = ring(r, 0.62 + 0.14 * abs(sin(a * 4.5 + uTime * 1.2)), 0.022);
                float diamond = smoothstep(0.02, 0.0, abs((abs(p.x) + abs(p.y)) - 0.38));
                float orbs = ring(r, 0.74, 0.032) * smoothstep(0.7, 0.95, sin((a - uTime * 0.9) * 9.0));
                pat = outer + tails + diamond + orbs;
              } else if (uPattern < 3.5) {
                // 3: Void Eye & Logarithmic Spiral
                float spiral = smoothstep(0.35, 0.9, sin(a * 4.0 + log(max(0.05, r)) * 8.0 - uTime * 4.2)) * smoothstep(0.95, 0.2, r);
                float slit = smoothstep(0.025, 0.0, abs(p.x) * 2.2 - sqrt(max(0.0, 0.14 - p.y * p.y)) * 0.7) * step(abs(p.y), 0.36);
                pat = spiral * 0.85 + ring(r, 0.88, 0.024) + ring(r, 0.38, 0.02) + slit;
              } else if (uPattern < 4.5) {
                // 4: 6-Fold Snowflake Mandala
                float petal6 = smoothstep(0.024, 0.0, abs(r - (0.36 + 0.42 * abs(cos(a * 3.0 + uTime * 0.5)))));
                float spokes = smoothstep(0.018, 0.0, abs(sin((a + uTime * 0.5) * 3.0)) * r) * step(r, 0.88);
                pat = petal6 + spokes + polyStar(p, 6.0, 0.65, -uTime * 0.4) + ring(r, 0.92, 0.018);
              } else if (uPattern < 5.5) {
                // 5: Cyber Hex-Circuit Grid
                vec2 hp = p * 5.2;
                float g = abs(sin(hp.x + sin(hp.y) * 0.5) * cos(hp.y - uTime));
                float grid = smoothstep(0.09, 0.0, g) * smoothstep(0.95, 0.25, r);
                float nodes = ring(r, 0.68, 0.026) * step(0.5, sin(a * 8.0 - uTime * 3.0));
                pat = grid * 0.85 + ring(r, 0.92, 0.024) + nodes;
              } else if (uPattern < 6.5) {
                // 6: 8-Petal Lotus Mandala
                float lotusA = ring(r, 0.42 + 0.34 * abs(sin(a * 4.0 + uTime * 0.6)), 0.025);
                float lotusB = ring(r, 0.28 + 0.24 * abs(cos(a * 4.0 - uTime * 0.8)), 0.022);
                pat = lotusA + lotusB + ring(r, 0.88, 0.018) + exp(-r * 5.0) * 0.6;
              } else if (uPattern < 7.5) {
                // 7: Jagged Voronoi Seismic Fissures
                float n = fbm(vec2(a * 4.5 + uSeed, r * 3.6));
                float rays = abs(sin(a * 9.0 + n * 4.6 + uSeed));
                float crack1 = smoothstep(0.085, 0.0, rays) * smoothstep(1.0, 0.12, r);
                float crack2 = smoothstep(0.048, 0.0, abs(r - (0.45 + n * 0.22))) * smoothstep(0.95, 0.25, r);
                float crackBranch = smoothstep(0.055, 0.0, abs(sin(a * 19.0 - n * 6.2 + r * 4.5 + uSeed))) * smoothstep(0.92, 0.18, r);
                pat = (crack1 + crack2 * 0.9 + crackBranch * 0.68) * 1.35 + exp(-r * 3.6) * 0.62;
              } else if (uPattern < 8.5) {
                // 8: Double Counter-Rotating Halos
                pat = ring(r, 0.92, 0.025) + ring(r, 0.68, 0.022) + polyStar(p, 4.0, 0.56, uTime * 1.2) + polyStar(p, 4.0, 0.42, -uTime * 1.5);
              } else {
                // 9: Sonar / Radar Expanding Pulse Rings
                float pulseR = fract(uTime * 0.9);
                float pulseR2 = fract(uTime * 0.9 + 0.5);
                pat = ring(r, pulseR, 0.04) * (1.0 - pulseR) + ring(r, pulseR2, 0.035) * (1.0 - pulseR2) + ring(r, 0.92, 0.02);
              }

              float aOut = clamp(pat, 0.0, 1.0) * uAlpha;
              if (aOut < 0.02) discard;
              vec3 col = mix(uColorMid * 1.4, uColorCore * 2.0, clamp(pat * 0.65, 0.0, 1.0));
              gl_FragColor = vec4(col, aOut);
            }
          `,
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false; mesh.visible = false;
        this.root.add(mesh);
        this.sigils.push({ mesh, mat, life: 0, maxLife: 1.4, maxScale: 16 });
      }
    }

    // ---- POOL 4: 3D TORUS & ARMILLARY GYRO RINGS ----
    _initGyroPool(n) {
      const THREE = this.THREE;
      this.gyros = [];
      const geo = new THREE.TorusGeometry(1, 0.036, 8, 36);
      for (let i = 0; i < n; i++) {
        const mat = new THREE.ShaderMaterial({
          customProgramCacheKey: () => "vfx_gyro",
          uniforms: {
            uTime: { value: 0 }, uAlpha: { value: 0 }, uDash: { value: 1.0 },
            uColorCore: { value: new THREE.Color(0xfff59d) },
            uColorMid: { value: new THREE.Color(0x38bdf8) },
          },
          vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `
            uniform float uTime; uniform float uAlpha; uniform float uDash;
            uniform vec3 uColorCore; uniform vec3 uColorMid;
            varying vec2 vUv;
            void main() {
              float band = mix(1.0, 0.45 + 0.55 * sin(vUv.x * 37.699 - uTime * 8.0), uDash);
              float core = smoothstep(0.15, 0.5, 1.0 - abs(vUv.y - 0.5) * 2.0);
              vec3 col = mix(uColorMid * 1.45, uColorCore * 2.1, core) * band;
              float a = band * uAlpha;
              if (a < 0.02) discard;
              gl_FragColor = vec4(col, a);
            }
          `,
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.order = "YXZ";
        mesh.frustumCulled = false; mesh.visible = false;
        this.root.add(mesh);
        this.gyros.push({ mesh, mat, life: 0, maxLife: 1.2, mode: "shock", rStart: 1, rEnd: 10, sX: 0, sY: 0, sZ: 1.8, y0: 0.25, yEnd: 0.25, thick: 1 });
      }
    }

    // ---- POOL 5: 3D TWISTING TORNADO FUNNEL ----
    _initTornadoPool(n) {
      const THREE = this.THREE;
      this.tornadoes = [];
      const geo = new THREE.CylinderGeometry(1.45, 0.24, 1.0, 20, 8, true);
      geo.translate(0, 0.5, 0);
      for (let i = 0; i < n; i++) {
        const mat = new THREE.ShaderMaterial({
          customProgramCacheKey: () => "vfx_tornado",
          uniforms: {
            uTime: { value: 0 }, uAlpha: { value: 0 },
            uColorCore: { value: new THREE.Color(0xdffbff) },
            uColorMid: { value: new THREE.Color(0x38bdf8) },
          },
          vertexShader: `
            uniform float uTime; varying vec2 vUv;
            void main() {
              vUv = uv;
              vec3 p = position;
              float sway = sin(uv.y * 5.0 - uTime * 6.5) * 0.16 * uv.y;
              p.x += sway; p.z += cos(uv.y * 5.0 - uTime * 6.5) * 0.16 * uv.y;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
            }
          `,
          fragmentShader: GLSL_NOISE + `
            uniform float uTime; uniform float uAlpha;
            uniform vec3 uColorCore; uniform vec3 uColorMid;
            varying vec2 vUv;
            void main() {
              float twist = vUv.x * 6.0 + vUv.y * 4.5 - uTime * 5.8;
              float n = fbm(vec2(twist * 1.4, vUv.y * 4.0 - uTime * 3.5));
              float streak = smoothstep(0.28, 0.78, n);
              float vFade = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
              vec3 col = mix(uColorMid * 1.3, uColorCore * 1.9, smoothstep(0.55, 0.9, n));
              float a = streak * vFade * uAlpha;
              if (a < 0.02) discard;
              gl_FragColor = vec4(col, a);
            }
          `,
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false; mesh.visible = false;
        this.root.add(mesh);
        this.tornadoes.push({ mesh, mat, life: 0, maxLife: 1.5, h: 11, r: 2.8, spinSpeed: 4.5 });
      }
    }

    // ---- POOL 6: BLACK HOLE + TILTED KEPLERIAN ACCRETION DISK ----
    _initBlackHolePool(n) {
      const THREE = this.THREE;
      this.blackHoles = [];
      const coreGeo = new THREE.SphereGeometry(1, 18, 14);
      const diskGeo = new THREE.RingGeometry(1.12, 3.6, 36, 1);
      diskGeo.rotateX(-Math.PI * 0.5);
      for (let i = 0; i < n; i++) {
        const group = new THREE.Group();
        const core = new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({ color: 0x000000 }));
        core.renderOrder = 2;
        const diskMat = new THREE.ShaderMaterial({
          customProgramCacheKey: () => "vfx_blackhole_disk",
          uniforms: {
            uTime: { value: 0 }, uAlpha: { value: 1 },
            uColorCore: { value: new THREE.Color(0xe879f9) },
            uColorMid: { value: new THREE.Color(0x5b21b6) },
          },
          vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: GLSL_NOISE + `
            uniform float uTime; uniform float uAlpha;
            uniform vec3 uColorCore; uniform vec3 uColorMid;
            varying vec3 vPos;
            void main() {
              float r = length(vPos.xz);
              float ang = atan(vPos.z, vPos.x);
              float spiral = ang + 4.4 / max(0.8, r) - uTime * 5.0;
              float n = fbm(vec2(cos(spiral) * 2.4 + r, sin(spiral) * 2.4 + r));
              float photonRing = exp(-abs(r - 1.2) * 16.0) * 1.65;
              float band = smoothstep(1.12, 1.45, r) * smoothstep(3.6, 1.85, r) * smoothstep(0.28, 0.82, n);
              float val = band * 1.25 + photonRing;
              if (val < 0.02) discard;
              vec3 col = mix(uColorMid * 1.45, uColorCore * 1.85, clamp(val, 0.0, 1.0));
              col += uColorCore * 0.9 * smoothstep(0.95, 1.65, photonRing);
              gl_FragColor = vec4(col, clamp(val, 0.0, 1.0) * uAlpha);
            }
          `,
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        });
        const disk = new THREE.Mesh(diskGeo, diskMat);
        disk.rotation.set(0.28, 0, -0.18); disk.renderOrder = 3;
        group.add(core); group.add(disk);
        group.visible = false;
        this.root.add(group);
        this.blackHoles.push({ group, diskMat, life: 0, maxLife: 1.5, maxScale: 2.2, spinSpeed: 0 });
      }
    }

    // ---- POOL 7: 3D BLOOMING LOTUS CONSTRUCT (8 sculpted animated petals!) ----
    _initLotusPool(n) {
      const THREE = this.THREE;
      this.lotuses = [];
      const petalGeo = buildLotusPetalGeometry(THREE);
      for (let i = 0; i < n; i++) {
        const group = new THREE.Group();
        const mat = new THREE.ShaderMaterial({
          customProgramCacheKey: () => "vfx_lotus",
          uniforms: {
            uAlpha: { value: 1 },
            uColorCore: { value: new THREE.Color(0xffe4f3) },
            uColorMid: { value: new THREE.Color(0xf43f8e) },
          },
          vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `
            uniform float uAlpha; uniform vec3 uColorCore; uniform vec3 uColorMid;
            varying vec2 vUv;
            void main() {
              float edge = smoothstep(0.24, 0.5, abs(vUv.x - 0.5));
              float tip = smoothstep(0.62, 1.0, vUv.y);
              float veins = smoothstep(0.75, 0.98, cos((vUv.x - 0.5) * 24.0)) * 0.3;
              vec3 col = mix(uColorMid * 0.55, uColorCore * 1.25, max(edge * 0.85, tip * 0.75) + veins);
              float a = (0.14 + edge * 0.36 + tip * 0.25 + veins * 0.25) * smoothstep(0.0, 0.16, vUv.y) * uAlpha;
              gl_FragColor = vec4(col, clamp(a, 0.0, 0.78));
            }
          `,
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        });
        const petals = [];
        for (let k = 0; k < 12; k++) {
          const holder = new THREE.Group();
          const outer = k >= 6;
          const idxInRing = k % 6;
          holder.rotation.y = (idxInRing / 6) * Math.PI * 2 + (outer ? Math.PI / 6 : 0);
          const pMesh = new THREE.Mesh(petalGeo, mat);
          pMesh.scale.setScalar(outer ? 1.15 : 0.88);
          holder.add(pMesh);
          group.add(holder);
          petals.push({ mesh: pMesh, outer });
        }
        group.frustumCulled = false; group.visible = false;
        this.root.add(group);
        this.lotuses.push({ group, petals, mat, life: 0, maxLife: 1.6, maxScale: 2.4, spinSpeed: 0.65 });
      }
    }

    // ---- POOL 8: DOUBLE-CORE FBM VORTEX BEAMS ----
    _initVortexBeamPool(n) {
      const THREE = this.THREE;
      this.beams = [];
      const outerGeo = new THREE.CylinderGeometry(0.16, 0.72, 1.0, 20, 12, true);
      outerGeo.translate(0, 0.5, 0);
      const innerGeo = new THREE.CylinderGeometry(0.05, 0.44, 1.0, 14, 12, true);
      innerGeo.translate(0, 0.5, 0);
      for (let i = 0; i < n; i++) {
        const group = new THREE.Group();
        const outerMat = new THREE.ShaderMaterial({
          customProgramCacheKey: () => "vfx_beam_v2",
          uniforms: {
            uTime: { value: 0 }, uAlpha: { value: 0 },
            uColorCore: { value: new THREE.Color(0xffffff) }, uColorMid: { value: new THREE.Color(0xff4400) },
          },
          vertexShader: `varying vec2 vUv; varying vec3 vNormal; varying vec3 vView; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vNormal = normalize(normalMatrix * normal); vView = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
          fragmentShader: GLSL_NOISE + `
            uniform float uTime; uniform float uAlpha; uniform vec3 uColorCore; uniform vec3 uColorMid;
            varying vec2 vUv; varying vec3 vNormal; varying vec3 vView;
            void main() {
              float fres = pow(max(0.0001, 1.0 - abs(dot(normalize(vNormal), normalize(vView)))), 1.35);
              float n = fbm(vec2(vUv.x * 7.0 + uTime * 1.8, vUv.y * 5.0 - uTime * 4.8));
              float mask = smoothstep(0.32, 0.80, n + fres * 0.36);
              float vFade = smoothstep(0.0, 0.10, vUv.y) * pow(max(0.0001, smoothstep(0.95, 0.25, vUv.y)), 1.75);
              vec3 col = mix(uColorMid * 1.25, uColorCore * 1.75, smoothstep(0.5, 0.9, n));
              float a = mask * vFade * uAlpha;
              if (a < 0.02) discard;
              gl_FragColor = vec4(col, a);
            }
          `,
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        });
        const innerMat = new THREE.ShaderMaterial({
          customProgramCacheKey: () => "vfx_beam_core_v2",
          uniforms: {
            uTime: { value: 0 }, uAlpha: { value: 0 },
            uColorCore: { value: new THREE.Color(0xffffff) }, uColorMid: { value: new THREE.Color(0xff4400) },
          },
          vertexShader: `varying vec2 vUv; varying vec3 vNormal; varying vec3 vView; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vNormal = normalize(normalMatrix * normal); vView = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
          fragmentShader: GLSL_NOISE + `
            uniform float uTime; uniform float uAlpha; uniform vec3 uColorCore; uniform vec3 uColorMid;
            varying vec2 vUv; varying vec3 vNormal; varying vec3 vView;
            void main() {
              float coreGlow = pow(max(0.0001, abs(dot(normalize(vNormal), normalize(vView)))), 0.75);
              float n = fbm(vec2(vUv.x * 5.0 - uTime * 1.4, vUv.y * 4.5 - uTime * 7.2));
              float baseFlare = smoothstep(0.0, 0.08, vUv.y);
              float tipDissolve = smoothstep(1.0, 0.14, vUv.y);
              float streak = smoothstep(0.24, 0.82, n + coreGlow * 0.45);
              vec3 col = mix(uColorMid * 1.35, uColorCore * 1.95, smoothstep(0.35, 0.88, coreGlow * 0.65 + n * 0.45));
              float a = streak * baseFlare * tipDissolve * uAlpha;
              if (a < 0.02) discard;
              gl_FragColor = vec4(col, a);
            }
          `,
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        });
        group.add(new THREE.Mesh(outerGeo, outerMat));
        group.add(new THREE.Mesh(innerGeo, innerMat));
        group.frustumCulled = false; group.visible = false;
        this.root.add(group);
        this.beams.push({ group, outerMat, innerMat, life: 0, maxLife: 1.0, height: 14, radius: 1.8 });
      }
    }

    // ---- POOL 9: HEX FRESNEL SHIELD SHELLS ----
    _initShellPool(n) {
      const THREE = this.THREE;
      this.shells = [];
      const geo = new THREE.SphereGeometry(1, 18, 14);
      for (let i = 0; i < n; i++) {
        const mat = new THREE.ShaderMaterial({
          customProgramCacheKey: () => "vfx_shell",
          uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uColorCore: { value: new THREE.Color(0x52f7de) }, uColorMid: { value: new THREE.Color(0x0284c7) } },
          vertexShader: `varying vec3 vNormal; varying vec3 vView; varying vec3 vPos; void main(){ vPos = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vNormal = normalize(normalMatrix * normal); vView = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
          fragmentShader: `
            uniform float uTime; uniform float uAlpha; uniform vec3 uColorCore; uniform vec3 uColorMid;
            varying vec3 vNormal; varying vec3 vView; varying vec3 vPos;
            void main() {
              float ndv = abs(dot(normalize(vNormal), normalize(vView)));
              float fres = pow(max(0.0001, 1.0 - ndv), 3.2);
              float hex = 0.5 + 0.5 * sin(vPos.y * 18.0 - uTime * 6.0 + cos(vPos.x * 12.0));
              vec3 thinFilm = 0.5 + 0.5 * cos(fres * 9.0 + uTime * 0.8 + vec3(0.0, 2.1, 4.2));
              vec3 col = mix(uColorMid * 1.15, uColorCore * 1.72, fres) + thinFilm * fres * 0.42;
              float a = (fres * 0.9 + hex * fres * 0.4) * uAlpha;
              if (a < 0.015) discard;
              gl_FragColor = vec4(col, a);
            }
          `,
          transparent: true, depthWrite: false, side: THREE.FrontSide, blending: THREE.AdditiveBlending,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false; mesh.visible = false;
        this.root.add(mesh);
        this.shells.push({ mesh, mat, life: 0, maxLife: 1, maxRadius: 7 });
      }
    }

    // ---- POOL 10: VOLUMETRIC FBM FIREBALLS / PLASMA CORES ----
    _initFireballPool(n) {
      const THREE = this.THREE;
      this.fireballs = [];
      const geo = new THREE.SphereGeometry(1, 18, 14);
      for (let i = 0; i < n; i++) {
        const mat = new THREE.ShaderMaterial({
          customProgramCacheKey: () => "vfx_fireball",
          uniforms: {
            uTime: { value: 0 }, uProg: { value: 0 }, uAlpha: { value: 1 },
            uColorCore: { value: new THREE.Color(0xffd27d) }, uColorMid: { value: new THREE.Color(0xff3b0a) },
          },
          vertexShader: GLSL_NOISE + `
            uniform float uTime; uniform float uProg; varying vec3 vNormal; varying vec3 vView; varying vec3 vObjPos;
            void main() {
              float n = fbm(position.xy * 2.4 + vec2(uTime * 3.0, -uTime * 2.2));
              vec3 displaced = position + normal * ((n - 0.5) * (0.28 + uProg * 0.22));
              vObjPos = position;
              vec4 mv = modelViewMatrix * vec4(displaced, 1.0);
              vNormal = normalize(normalMatrix * normal); vView = normalize(-mv.xyz);
              gl_Position = projectionMatrix * mv;
            }
          `,
          fragmentShader: GLSL_NOISE + `
            uniform float uTime; uniform float uProg; uniform float uAlpha;
            uniform vec3 uColorCore; uniform vec3 uColorMid;
            varying vec3 vNormal; varying vec3 vView; varying vec3 vObjPos;
            void main() {
              float flame = fbm(vObjPos.xy * 3.2 + vObjPos.zz * 1.4 + vec2(uTime * 2.4, -uTime * 3.2));
              float clip = smoothstep(0.18 + uProg * 0.55, 0.72 + uProg * 0.24, flame);
              if (clip < 0.03) discard;
              float fres = pow(max(0.0001, 1.0 - abs(dot(normalize(vNormal), normalize(vView)))), 1.5);
              float heat = smoothstep(0.28, 0.82, flame);
              vec3 soot = uColorMid * 0.22;
              vec3 col = mix(soot, uColorMid * 1.35, smoothstep(0.12, 0.55, heat));
              col = mix(col, uColorCore * 1.85, smoothstep(0.48, 0.92, heat)) + uColorCore * fres * 0.55;
              gl_FragColor = vec4(col, clip * uAlpha);
            }
          `,
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false; mesh.visible = false;
        this.root.add(mesh);
        this.fireballs.push({ mesh, mat, life: 0, maxLife: 0.9, maxScale: 6 });
      }
    }

    // ---- POOL 11: 3D FLARED TIDAL WAVE CREST RINGS ----
    _initWavePool(n) {
      const THREE = this.THREE;
      this.waves = [];
      const geo = new THREE.CylinderGeometry(1.38, 0.85, 1.0, 28, 6, true);
      geo.translate(0, 0.5, 0);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        const flare = Math.pow(y, 2.2) * 0.35;
        const x = p.getX(i), z = p.getZ(i);
        const len = Math.hypot(x, z) || 1;
        p.setXYZ(i, x + (x / len) * flare, y, z + (z / len) * flare);
      }
      geo.computeVertexNormals();
      for (let i = 0; i < n; i++) {
        const mat = new THREE.ShaderMaterial({
          customProgramCacheKey: () => "vfx_wave",
          uniforms: {
            uTime: { value: 0 }, uAlpha: { value: 0 },
            uColorCore: { value: new THREE.Color(0xdffbff) }, uColorMid: { value: new THREE.Color(0x0ea5e9) },
          },
          vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: GLSL_NOISE + `
            uniform float uTime; uniform float uAlpha; uniform vec3 uColorCore; uniform vec3 uColorMid;
            varying vec2 vUv;
            void main() {
              float foam = fbm(vec2(vUv.x * 12.0 + uTime * 2.5, vUv.y * 5.0 - uTime * 3.0));
              float crest = smoothstep(0.62, 0.95, vUv.y) * smoothstep(0.3, 0.7, foam);
              float body = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.78, vUv.y) * smoothstep(0.2, 0.75, foam);
              vec3 col = mix(uColorMid * 1.35, uColorCore * 1.9, crest);
              float a = clamp(body * 0.7 + crest, 0.0, 1.0) * uAlpha;
              if (a < 0.02) discard;
              gl_FragColor = vec4(col, a);
            }
          `,
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false; mesh.visible = false;
        this.root.add(mesh);
        this.waves.push({ mesh, mat, life: 0, maxLife: 1.0, rEnd: 9.5, hMax: 3.2, spinSpeed: 1.8 });
      }
    }

    // ---- POOL 12: DUAL VOLCANIC BASALT CRAGS + FACETED CRYSTAL CLUSTERS ----
    _initCrystalPool(n) {
      const THREE = this.THREE;
      this.crystals = [];
      this._eruptionGeos = {
        rock: buildCragRockGeometry(THREE),
        crystal: buildCrystalClusterGeometry(THREE),
      };
      for (let i = 0; i < n; i++) {
        const mat = new THREE.ShaderMaterial({
          customProgramCacheKey: () => "vfx_eruption_v2",
          uniforms: {
            uAlpha: { value: 1 }, uStyle: { value: 1.0 },
            uColorCore: { value: new THREE.Color(0xe0fcff) },
            uColorMid: { value: new THREE.Color(0x0284c7) },
            uColorDark: { value: new THREE.Color(0x061b3a) },
          },
          vertexShader: `varying vec3 vNormal; varying vec3 vView; varying vec2 vUv; varying vec3 vObjPos; void main(){ vUv = uv; vObjPos = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vNormal = normalize(normalMatrix * normal); vView = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
          fragmentShader: GLSL_NOISE + `
            uniform float uAlpha; uniform float uStyle;
            uniform vec3 uColorCore; uniform vec3 uColorMid; uniform vec3 uColorDark;
            varying vec3 vNormal; varying vec3 vView; varying vec2 vUv; varying vec3 vObjPos;
            void main() {
              vec3 n = normalize(vNormal), v = normalize(vView);
              vec3 lightDir = normalize(vec3(0.45, 0.85, 0.45));
              float diff = 0.28 + 0.72 * max(0.0, dot(n, lightDir));
              float fres = pow(max(0.0001, 1.0 - abs(dot(n, v))), 2.2);
              vec3 col;
              if (uStyle < 0.5) {
                // Basalt / Volcanic Crag Rock: charred dark stone + molten fissure veins + crater root glow
                vec3 darkRock = mix(vec3(0.055, 0.045, 0.055), uColorDark * 0.9, 0.65) * (0.45 + 0.85 * diff);
                float veinN = fbm(vObjPos.xz * 3.8 + vec2(vObjPos.y * 2.4, -vObjPos.y * 1.9));
                float crack = smoothstep(0.56, 0.76, veinN) * smoothstep(0.94, 0.06, vUv.y);
                float baseGlow = exp(-max(0.0, vUv.y) * 4.4);
                float underBounce = max(0.0, -n.y) * 0.5;
                vec3 magma = mix(uColorMid * 1.35, uColorCore * 1.75, clamp(baseGlow * 0.75 + crack * 0.65, 0.0, 1.0));
                col = darkRock + magma * (crack * 0.95 + baseGlow * 0.78 + underBounce * 0.45) + vec3(0.28, 0.34, 0.52) * fres * 0.45;
              } else {
                // Specular Faceted Crystal / Glacial Ice Cluster
                vec3 refl = reflect(-lightDir, n);
                float spec = pow(max(0.0001, dot(refl, v)), 14.0) * 0.85;
                col = mix(uColorDark * 0.85, uColorMid * 1.18, diff) + uColorCore * (fres * 1.05 + spec + smoothstep(0.76, 1.0, vUv.y) * 0.35);
              }
              gl_FragColor = vec4(col, uAlpha);
            }
          `,
          transparent: true, depthWrite: true,
        });
        const mesh = new THREE.Mesh(this._eruptionGeos.crystal, mat);
        mesh.rotation.order = "YXZ";
        mesh.frustumCulled = false; mesh.visible = false;
        this.root.add(mesh);
        this.crystals.push({ mesh, mat, life: 0, maxLife: 1.2, maxH: 3.5, rad: 1.2, levitate: 0 });
      }
    }

    // ---- POOL 13: TUMBLING 3D DEBRIS & SHATTER PANELS ----
    _initDebrisPool(n) {
      const THREE = this.THREE;
      this.debris = [];
      const geo = new THREE.DodecahedronGeometry(0.36, 0).toNonIndexed();
      const pos = geo.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const vx = pos.getX(k), vy = pos.getY(k), vz = pos.getZ(k);
        const h = Math.sin(vx * 13.7 + vy * 7.3 + vz * 19.1);
        const sx = 1.08 + h * 0.22;
        const sy = 0.82 - h * 0.16;
        const sz = 1.04 + Math.cos(vx * 9.2 - vz * 11.4) * 0.20;
        pos.setXYZ(k, vx * sx, vy * sy, vz * sz);
      }
      geo.computeVertexNormals();
      for (let i = 0; i < n; i++) {
        const mat = new THREE.ShaderMaterial({
          customProgramCacheKey: () => "vfx_debris_v2",
          uniforms: {
            uAlpha: { value: 1 },
            uColorMid: { value: new THREE.Color(0xff5511) },
            uColorDark: { value: new THREE.Color(0x1e1310) },
          },
          vertexShader: `
            varying vec3 vNormal; varying vec3 vView; varying vec3 vObjPos;
            void main() {
              vObjPos = position;
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              vNormal = normalize(normalMatrix * normal);
              vView = normalize(-mv.xyz);
              gl_Position = projectionMatrix * mv;
            }
          `,
          fragmentShader: `
            uniform float uAlpha; uniform vec3 uColorMid; uniform vec3 uColorDark;
            varying vec3 vNormal; varying vec3 vView; varying vec3 vObjPos;
            void main() {
              vec3 N = normalize(vNormal);
              vec3 V = normalize(vView);
              float ndl = max(0.0, dot(N, normalize(vec3(0.45, 0.85, 0.35))));
              float skyFill = max(0.0, N.y * 0.5 + 0.5) * 0.28;
              float fres = pow(max(0.0001, 1.0 - abs(dot(N, V))), 2.2);
              float edge = smoothstep(0.18, 0.42, length(vObjPos));
              vec3 rock = mix(uColorDark * 0.55, uColorDark * 1.45 + vec3(0.08, 0.07, 0.08), ndl * 0.85 + skyFill);
              vec3 col = rock + uColorMid * (fres * 0.95 + edge * 0.28);
              gl_FragColor = vec4(col, uAlpha);
            }
          `,
          transparent: true, depthWrite: true,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false; mesh.visible = false;
        this.root.add(mesh);
        this.debris.push({ mesh, mat, life: 0, maxLife: 1.0, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, grav: -18 });
      }
    }

    // ---- POOL 14: CROOKED MULTI-SEGMENT 3D LIGHTNING BOLTS ----
    _initBoltPool(n) {
      const THREE = this.THREE;
      this.bolts = [];
      const segs = 14;
      for (let i = 0; i < n; i++) {
        const verts = new Float32Array(segs * 4 * 3);
        const uvs = new Float32Array(segs * 4 * 2);
        const indices = [];
        for (let k = 0; k < segs; k++) {
          const t = k / (segs - 1);
          uvs[k * 8 + 0] = t; uvs[k * 8 + 1] = 0; uvs[k * 8 + 2] = t; uvs[k * 8 + 3] = 1;
          uvs[k * 8 + 4] = t; uvs[k * 8 + 5] = 0; uvs[k * 8 + 6] = t; uvs[k * 8 + 7] = 1;
          if (k < segs - 1) {
            const b1 = k * 4, n1 = (k + 1) * 4;
            indices.push(b1, b1 + 1, n1, b1 + 1, n1 + 1, n1);
            indices.push(b1 + 2, b1 + 3, n1 + 2, b1 + 3, n1 + 3, n1 + 2);
          }
        }
        const geo = new THREE.BufferGeometry();
        const posAttr = new THREE.BufferAttribute(verts, 3);
        posAttr.setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute("position", posAttr);
        geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        const mat = new THREE.ShaderMaterial({
          customProgramCacheKey: () => "vfx_bolt",
          uniforms: { uAlpha: { value: 1 }, uColorCore: { value: new THREE.Color(0xfff59d) }, uColorMid: { value: new THREE.Color(0x38bdf8) } },
          vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `
            uniform float uAlpha; uniform vec3 uColorCore; uniform vec3 uColorMid; varying vec2 vUv;
            void main() {
              float d = abs(vUv.y - 0.5) * 2.0;
              float core = exp(-d * d * 14.0);
              float halo = exp(-d * d * 3.0);
              vec3 col = mix(uColorMid * 1.75, uColorCore * 2.25, core);
              float a = halo * uAlpha;
              if (a < 0.02) discard;
              gl_FragColor = vec4(col, a);
            }
          `,
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false; mesh.visible = false;
        this.root.add(mesh);
        this.bolts.push({ mesh, posAttr, verts, segs, mat, life: 0, maxLife: 0.42, ox: 0, oy: 0, oz: 0, tx: 0, ty: 0, tz: 0, width: 0.45, jag: 1.5 });
      }
    }

    // ---- POOL 15: DYNAMIC 3D MOTION RIBBON TRAILS ----
    _initRibbonPool(n) {
      const THREE = this.THREE;
      this.ribbons = [];
      const segs = 16;
      for (let i = 0; i < n; i++) {
        const verts = new Float32Array(segs * 2 * 3);
        const uvs = new Float32Array(segs * 2 * 2);
        const indices = [];
        for (let k = 0; k < segs; k++) {
          const t = k / (segs - 1);
          uvs[k * 4] = t; uvs[k * 4 + 1] = 0; uvs[k * 4 + 2] = t; uvs[k * 4 + 3] = 1;
          if (k < segs - 1) {
            const a = k * 2, b = k * 2 + 1, c = k * 2 + 2, d = k * 2 + 3;
            indices.push(a, b, c, b, d, c);
          }
        }
        const geo = new THREE.BufferGeometry();
        const posAttr = new THREE.BufferAttribute(verts, 3);
        posAttr.setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute("position", posAttr);
        geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        const mat = new THREE.ShaderMaterial({
          customProgramCacheKey: () => "vfx_ribbon_v2",
          uniforms: { uAlpha: { value: 1 }, uTime: { value: 0 }, uPlume: { value: 0 }, uColorCore: { value: new THREE.Color(0xffffff) }, uColorMid: { value: new THREE.Color(0x4df3d8) } },
          vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: GLSL_NOISE + `
            uniform float uAlpha; uniform float uTime; uniform float uPlume; uniform vec3 uColorCore; uniform vec3 uColorMid; varying vec2 vUv;
            void main() {
              float trailFade = smoothstep(0.0, 0.85, vUv.x);
              float plumeFade = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.72, vUv.x);
              float lenFade = mix(trailFade, plumeFade, uPlume);
              float n = fbm(vec2(vUv.x * 4.8 - uTime * 2.8, vUv.y * 3.2));
              float edgeFlicker = mix(0.74, 1.22, n);
              float core = smoothstep(0.0, 0.36, vUv.y) * smoothstep(1.0, 0.64, vUv.y);
              vec3 col = mix(uColorMid * 1.45, uColorCore * 2.05, pow(max(0.0001, core), 1.55) * (0.35 + 0.65 * sin(vUv.x * 2.3)));
              float a = lenFade * core * edgeFlicker * uAlpha;
              if (a < 0.02) discard;
              gl_FragColor = vec4(col, a);
            }
          `,
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false; mesh.visible = false;
        this.root.add(mesh);
        this.ribbons.push({
          mesh, geo, posAttr, verts, mat, segs,
          pts: Array.from({ length: segs }, () => new THREE.Vector3()),
          life: 0, maxLife: 1, mode: "helix",
          ox: 0, oy: 0, oz: 0, ang: 0, rad: 3, spd: 8, hSpd: 6, width: 0.42, swirl: 5, phase: 0,
        });
      }
    }

    // ---- POOL 16: DARK-CONTRAST LAYERS (NormalBlending — Charcoal Smoke Billows & Ink/Burn Decals!) ----
    _initContrastPools(nSmoke, nInk) {
      const THREE = this.THREE;
      this.smokes = [];
      const sphereGeo = new THREE.SphereGeometry(1, 14, 10);
      for (let i = 0; i < nSmoke; i++) {
        const mat = new THREE.ShaderMaterial({
          customProgramCacheKey: () => "vfx_smoke",
          uniforms: {
            uTime: { value: 0 }, uProg: { value: 0 }, uAlpha: { value: 0.85 },
            uColorDark: { value: new THREE.Color(0x160c0a) },
            uColorEmber: { value: new THREE.Color(0xff5500) },
          },
          vertexShader: GLSL_NOISE + `
            uniform float uTime; uniform float uProg; varying vec3 vNormal; varying vec3 vView; varying vec3 vPos;
            void main() {
              vPos = position;
              float n = fbm(position.xy * 2.1 + uTime * 1.2);
              vec3 disp = position + normal * ((n - 0.5) * 0.42);
              vec4 mv = modelViewMatrix * vec4(disp, 1.0);
              vNormal = normalize(normalMatrix * normal); vView = normalize(-mv.xyz);
              gl_Position = projectionMatrix * mv;
            }
          `,
          fragmentShader: GLSL_NOISE + `
            uniform float uTime; uniform float uProg; uniform float uAlpha;
            uniform vec3 uColorDark; uniform vec3 uColorEmber;
            varying vec3 vNormal; varying vec3 vView; varying vec3 vPos;
            void main() {
              float n = fbm(vPos.xy * 2.8 + vec2(uTime * 0.9, -uTime * 1.1));
              float clip = smoothstep(0.24 + uProg * 0.48, 0.72, n);
              if (clip < 0.03) discard;
              float fres = pow(max(0.0001, 1.0 - abs(dot(normalize(vNormal), normalize(vView)))), 2.2);
              vec3 col = mix(uColorDark * 0.55, uColorEmber * 0.42, fres * 0.65);
              gl_FragColor = vec4(col, clip * uAlpha * 0.82);
            }
          `,
          transparent: true, depthWrite: false, blending: THREE.NormalBlending,
        });
        const mesh = new THREE.Mesh(sphereGeo, mat);
        mesh.frustumCulled = false; mesh.visible = false;
        this.root.add(mesh);
        this.smokes.push({ mesh, mat, life: 0, maxLife: 1.4, vx: 0, vy: 0, vz: 0, r0: 0.9, r1: 2.6 });
      }

      this.inks = [];
      const planeGeo = new THREE.PlaneGeometry(1, 1);
      planeGeo.rotateX(-Math.PI * 0.5);
      for (let i = 0; i < nInk; i++) {
        const mat = new THREE.ShaderMaterial({
          customProgramCacheKey: () => "vfx_ink",
          uniforms: {
            uTime: { value: 0 }, uAlpha: { value: 0.9 }, uMode: { value: 0 },
            uColorDark: { value: new THREE.Color(0x09040e) },
            uColorMid: { value: new THREE.Color(0x6d28d9) },
          },
          vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: GLSL_NOISE + `
            uniform float uTime; uniform float uAlpha; uniform float uMode;
            uniform vec3 uColorDark; uniform vec3 uColorMid;
            varying vec2 vUv;
            void main() {
              vec2 p = vUv * 2.0 - 1.0;
              float r = length(p);
              if (r > 1.0) discard;
              float a = dot(p, p) > 1e-6 ? atan(p.y, p.x) : 0.0;
              float n = fbm(vec2(a * 3.0 + uTime * 0.5, r * 4.0));
              float body = smoothstep(0.95, 0.25, r + (n - 0.5) * 0.35);
              if (uMode > 0.5) {
                // Scorched burn ring / splatter tendrils
                float spikes = abs(sin(a * 7.0 + n * 3.5));
                body = smoothstep(0.85, 0.2, r) * smoothstep(0.2, 0.7, n + spikes * 0.35);
              }
              if (body < 0.03) discard;
              vec3 col = mix(uColorDark * 0.45, uColorMid * 0.55, fresnelStub(r));
              gl_FragColor = vec4(col, body * uAlpha * 0.88);
            }
          `.replace("fresnelStub(r)", "smoothstep(0.5, 0.95, r)"),
          transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(planeGeo, mat);
        mesh.frustumCulled = false; mesh.visible = false;
        this.root.add(mesh);
        this.inks.push({ mesh, mat, life: 0, maxLife: 1.5, maxScale: 12 });
      }
    }

    // ---- POOL 17: ANAMORPHIC HORIZONTAL IMPACT FLARES ----
    _initFlarePool(n) {
      const THREE = this.THREE;
      this.flares = [];
      const geo = new THREE.PlaneGeometry(18, 0.65);
      for (let i = 0; i < n; i++) {
        const mat = new THREE.ShaderMaterial({
          customProgramCacheKey: () => "vfx_flare",
          uniforms: { uAlpha: { value: 0 }, uColorCore: { value: new THREE.Color(0xffffff) }, uColorMid: { value: new THREE.Color(0x38bdf8) } },
          vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `
            uniform float uAlpha; uniform vec3 uColorCore; uniform vec3 uColorMid; varying vec2 vUv;
            void main() {
              vec2 p = vUv * 2.0 - 1.0;
              float xFade = exp(-abs(p.x) * 3.2);
              float yFade = exp(-abs(p.y) * 5.0);
              float core = exp(-dot(p * vec2(1.4, 3.2), p * vec2(1.4, 3.2)) * 2.2);
              float val = xFade * yFade + core * 0.8;
              if (val < 0.02) discard;
              vec3 col = mix(uColorMid * 1.4, uColorCore * 2.1, smoothstep(0.35, 1.2, val));
              gl_FragColor = vec4(col, clamp(val, 0.0, 1.0) * uAlpha);
            }
          `,
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false; mesh.visible = false;
        this.root.add(mesh);
        this.flares.push({ mesh, mat, life: 0, maxLife: 0.24, maxW: 1.0 });
      }
    }

    _initLightPool() {
      const THREE = this.THREE;
      // Single always-visible PointLight avoids dynamic PBR shader recompilation spikes
      this.vfxLight = new THREE.PointLight(0xffffff, 0, 38, 1.35);
      this.vfxLight.visible = true;
      this.scene.add(this.vfxLight);
      this._lightState = { life: 0, maxLife: 0.65, peak: 42 };
    }

    _countFree(arr) {
      let c = 0;
      for (let i = 0; i < arr.length; i++) if (arr[i].life <= 0) c++;
      return c;
    }

    // ==================== PRIMITIVE SPAWNERS ====================
    _spawnSlash(x, y, z, cCore, cMid, cDark, scale, rx, ry, rz, spinSpeed, vx, vy, vz, life) {
      for (let i = 0; i < this.slashes.length; i++) {
        const s = this.slashes[i];
        if (s.life <= 0) {
          s.mesh.position.set(x, y, z);
          s.mesh.rotation.set(rx, ry, rz);
          s.yaw0 = ry;
          s.spinSpeed = spinSpeed;
          s.vx = vx; s.vy = vy; s.vz = vz;
          s.baseScale = scale;
          s.mesh.scale.setScalar(scale * 0.8);
          s.mat.uniforms.uColorCore.value.setHex(cCore);
          s.mat.uniforms.uColorMid.value.setHex(cMid);
          s.mat.uniforms.uColorDark.value.setHex(cDark);
          s.mat.uniforms.uProg.value = 0;
          s.mat.uniforms.uAlpha.value = 1;
          s.life = life; s.maxLife = life;
          s.mesh.visible = true;
          return;
        }
      }
    }

    _spawnWeapon(kind, mode, sx, sy, sz, tx, ty, tz, flyTime, life, scale, cCore, cMid, cDark, orbitRad, orbitAng, orbitSpd, spinY) {
      for (let i = 0; i < this.weapons.length; i++) {
        const w = this.weapons[i];
        if (w.life <= 0) {
          w.mesh.geometry = this._weaponGeos[kind] || this._weaponGeos.sword;
          w.mode = mode;
          w.isMeteor = kind === "meteor";
          w.sx = sx; w.sy = sy; w.sz = sz;
          w.tx = tx; w.ty = ty; w.tz = tz;
          w.flyTime = flyTime; w.age = 0;
          w.orbitRad = orbitRad || 0; w.orbitAng = orbitAng || 0; w.orbitSpd = orbitSpd || 0;
          w.spinY = spinY !== undefined ? spinY : (kind === "obelisk" ? 1.4 : 0);
          w.cCore = cCore; w.cMid = cMid;
          w.mesh.position.set(sx, sy, sz);
          w.mesh.scale.setScalar(scale);
          if (mode === "riser") {
            w.mesh.rotation.set(0, orbitAng || 0, 0);
          } else if (mode === "orbit") {
            w.mesh.rotation.set(0, orbitAng || 0, 0);
          } else {
            w.mesh.lookAt(tx, ty, tz);
            // Tip is at y=0 and hilt at y=+2.66 (tip points toward -Y relative to hilt),
            // so rotating -90deg on X aligns local -Y with +Z (flight direction)
            w.mesh.rotateX(-Math.PI * 0.5);
          }
          w.mat.uniforms.uColorCore.value.setHex(cCore);
          w.mat.uniforms.uColorMid.value.setHex(cMid);
          w.mat.uniforms.uColorDark.value.setHex(cDark);
          w.mat.uniforms.uAlpha.value = 1;
          w.life = life; w.maxLife = life;
          w.mesh.visible = true;
          return;
        }
      }
    }

    _spawnSigil(x, y, z, pattern, cCore, cMid, maxScale, life) {
      for (let i = 0; i < this.sigils.length; i++) {
        const s = this.sigils[i];
        if (s.life <= 0) {
          s.mesh.position.set(x, y + 0.05, z);
          s.mesh.scale.setScalar(maxScale * 0.4);
          s.mat.uniforms.uPattern.value = pattern;
          s.mat.uniforms.uColorCore.value.setHex(cCore);
          s.mat.uniforms.uColorMid.value.setHex(cMid);
          s.mat.uniforms.uAlpha.value = 1;
          s.maxScale = maxScale; s.life = life; s.maxLife = life;
          s.mesh.visible = true;
          return;
        }
      }
    }

    _spawnGyro(x, y, z, mode, cCore, cMid, rStart, rEnd, yEnd, rx, ry, rz, sX, sY, sZ, dash, life) {
      for (let i = 0; i < this.gyros.length; i++) {
        const g = this.gyros[i];
        if (g.life <= 0) {
          g.mesh.position.set(x, y, z);
          g.mesh.rotation.set(rx, ry, rz);
          g.mode = mode;
          g.rStart = rStart; g.rEnd = rEnd;
          g.y0 = y; g.yEnd = yEnd;
          g.sX = sX; g.sY = sY; g.sZ = sZ;
          g.mesh.scale.setScalar(rStart);
          g.mat.uniforms.uColorCore.value.setHex(cCore);
          g.mat.uniforms.uColorMid.value.setHex(cMid);
          g.mat.uniforms.uDash.value = dash;
          g.mat.uniforms.uAlpha.value = 1;
          g.life = life; g.maxLife = life;
          g.mesh.visible = true;
          return;
        }
      }
    }

    _spawnTornado(x, y, z, cCore, cMid, r, h, life, spinSpeed) {
      for (let i = 0; i < this.tornadoes.length; i++) {
        const t = this.tornadoes[i];
        if (t.life <= 0) {
          t.mesh.position.set(x, y, z);
          t.r = r; t.h = h;
          t.spinSpeed = spinSpeed !== undefined ? spinSpeed : 4.5;
          t.mesh.scale.set(r * 0.2, h * 0.2, r * 0.2);
          t.mat.uniforms.uColorCore.value.setHex(cCore);
          t.mat.uniforms.uColorMid.value.setHex(cMid);
          t.mat.uniforms.uAlpha.value = 1;
          t.life = life; t.maxLife = life;
          t.mesh.visible = true;
          return;
        }
      }
    }

    _spawnBlackHole(x, y, z, cCore, cMid, maxScale, life, spinSpeed) {
      for (let i = 0; i < this.blackHoles.length; i++) {
        const bh = this.blackHoles[i];
        if (bh.life <= 0) {
          bh.group.position.set(x, y + maxScale * 0.9, z);
          bh.group.scale.setScalar(0.1);
          bh.spinSpeed = spinSpeed || 0;
          bh.diskMat.uniforms.uColorCore.value.setHex(cCore);
          bh.diskMat.uniforms.uColorMid.value.setHex(cMid);
          bh.maxScale = maxScale; bh.life = life; bh.maxLife = life;
          bh.group.visible = true;
          return;
        }
      }
    }

    _spawnLotus(x, y, z, cCore, cMid, maxScale, life, spinSpeed) {
      for (let i = 0; i < this.lotuses.length; i++) {
        const lt = this.lotuses[i];
        if (lt.life <= 0) {
          lt.group.position.set(x, y + 0.08, z);
          lt.group.scale.setScalar(maxScale * 0.3);
          lt.spinSpeed = spinSpeed !== undefined ? spinSpeed : 0.65;
          lt.mat.uniforms.uColorCore.value.setHex(cCore);
          lt.mat.uniforms.uColorMid.value.setHex(cMid);
          lt.maxScale = maxScale; lt.life = life; lt.maxLife = life;
          lt.group.visible = true;
          return;
        }
      }
    }

    _spawnBeam(x, y, z, cCore, cMid, radius, height, life) {
      for (let i = 0; i < this.beams.length; i++) {
        const b = this.beams[i];
        if (b.life <= 0) {
          b.group.position.set(x, y, z);
          b.group.scale.set(radius, 0.2, radius);
          b.outerMat.uniforms.uColorCore.value.setHex(cCore);
          b.outerMat.uniforms.uColorMid.value.setHex(cMid);
          b.innerMat.uniforms.uColorCore.value.setHex(cCore);
          b.innerMat.uniforms.uColorMid.value.setHex(cMid);
          b.innerMat.uniforms.uAlpha.value = 0;
          b.height = height; b.radius = radius; b.life = life; b.maxLife = life;
          b.group.visible = true;
          return;
        }
      }
    }

    _spawnShell(x, y, z, cCore, cMid, maxRadius, life) {
      for (let i = 0; i < this.shells.length; i++) {
        const s = this.shells[i];
        if (s.life <= 0) {
          s.mesh.position.set(x, y + 0.25, z);
          s.mesh.scale.setScalar(0.5);
          s.mat.uniforms.uColorCore.value.setHex(cCore);
          s.mat.uniforms.uColorMid.value.setHex(cMid);
          s.maxRadius = maxRadius; s.life = life; s.maxLife = life;
          s.mesh.visible = true;
          return;
        }
      }
    }

    _spawnFireball(x, y, z, cCore, cMid, maxScale, life) {
      for (let i = 0; i < this.fireballs.length; i++) {
        const fb = this.fireballs[i];
        if (fb.life <= 0) {
          fb.mesh.position.set(x, y + maxScale * 0.26, z);
          fb.mesh.scale.setScalar(maxScale * 0.25);
          fb.mat.uniforms.uColorCore.value.setHex(cCore);
          fb.mat.uniforms.uColorMid.value.setHex(cMid);
          fb.maxScale = maxScale; fb.life = life; fb.maxLife = life;
          fb.mesh.visible = true;
          return;
        }
      }
    }

    _spawnWave(x, y, z, cCore, cMid, rEnd, hMax, life, spinSpeed) {
      for (let i = 0; i < this.waves.length; i++) {
        const w = this.waves[i];
        if (w.life <= 0) {
          w.mesh.position.set(x, y, z);
          w.mesh.scale.set(1, 0.2, 1);
          w.spinSpeed = spinSpeed !== undefined ? spinSpeed : 1.8;
          w.mat.uniforms.uColorCore.value.setHex(cCore);
          w.mat.uniforms.uColorMid.value.setHex(cMid);
          w.rEnd = rEnd; w.hMax = hMax; w.life = life; w.maxLife = life;
          w.mesh.visible = true;
          return;
        }
      }
    }

    _spawnCrystal(x, y, z, outYaw, tilt, rad, maxH, cCore, cMid, cDark, life, levitate, style) {
      for (let i = 0; i < this.crystals.length; i++) {
        const c = this.crystals[i];
        if (c.life <= 0) {
          const isRock = style === 0;
          c.mesh.geometry = isRock ? this._eruptionGeos.rock : this._eruptionGeos.crystal;
          c.mesh.position.set(x, y - 0.08, z);
          c.mesh.rotation.order = "YXZ";
          c.mesh.rotation.set(tilt, outYaw, (Math.random() - 0.5) * 0.22);
          c.mesh.scale.set(rad, 0.05, rad);
          c.mat.uniforms.uStyle.value = isRock ? 0.0 : 1.0;
          c.mat.uniforms.uColorCore.value.setHex(cCore);
          c.mat.uniforms.uColorMid.value.setHex(cMid);
          c.mat.uniforms.uColorDark.value.setHex(cDark);
          c.mat.uniforms.uAlpha.value = 1;
          c.maxH = maxH; c.rad = rad; c.levitate = levitate || 0;
          c.life = life; c.maxLife = life;
          c.mesh.visible = true;
          return;
        }
      }
    }

    _spawnDebris(x, y, z, count, cMid, cDark, scale, extra) {
      let n = 0;
      const ex = extra || {};
      const lifeMul = ex.lifeMul || 1.0;
      const vyMul = ex.vyMul || 1.0;
      const gravMul = ex.gravMul || 1.0;
      const spdMul = ex.spdMul || 1.0;
      for (let i = 0; i < this.debris.length && n < count; i++) {
        const d = this.debris[i];
        if (d.life <= 0) {
          const ang = Math.random() * Math.PI * 2;
          const spd = (5 + Math.random() * 8.5) * scale * spdMul;
          d.mesh.position.set(x + Math.cos(ang) * 0.4, y + 0.35, z + Math.sin(ang) * 0.4);
          const bs = (0.38 + Math.random() * 0.56) * scale;
          d.mesh.scale.set(bs * (0.85 + Math.random() * 0.45), bs * (0.62 + Math.random() * 0.38), bs * (0.85 + Math.random() * 0.45));
          d.mat.uniforms.uColorMid.value.setHex(cMid);
          d.mat.uniforms.uColorDark.value.setHex(cDark);
          d.mat.uniforms.uAlpha.value = 1;
          d.vx = Math.cos(ang) * spd; d.vy = (6.5 + Math.random() * 7.5) * scale * vyMul; d.vz = Math.sin(ang) * spd;
          d.rx = (Math.random() - 0.5) * 14; d.rz = (Math.random() - 0.5) * 14;
          d.grav = -21 * scale * gravMul;
          d.life = (0.8 + Math.random() * 0.45) * lifeMul; d.maxLife = d.life;
          d.mesh.visible = true;
          n++;
        }
      }
    }

    _spawnBolt(ox, oy, oz, tx, ty, tz, cCore, cMid, width, jag, life) {
      for (let i = 0; i < this.bolts.length; i++) {
        const b = this.bolts[i];
        if (b.life <= 0) {
          b.ox = ox; b.oy = oy; b.oz = oz;
          b.tx = tx; b.ty = ty; b.tz = tz;
          b.width = width; b.jag = jag;
          b.mat.uniforms.uColorCore.value.setHex(cCore);
          b.mat.uniforms.uColorMid.value.setHex(cMid);
          b.life = life; b.maxLife = life;
          this._fillBoltVertices(b);
          b.mesh.visible = true;
          return;
        }
      }
    }

    _fillBoltVertices(b) {
      const segs = b.segs, v = b.verts, hw = b.width * 0.5;
      for (let k = 0; k < segs; k++) {
        const t = k / (segs - 1);
        const env = Math.sin(t * Math.PI);
        const px = b.ox + (b.tx - b.ox) * t + (Math.random() - 0.5) * b.jag * env;
        const py = b.oy + (b.ty - b.oy) * t + (Math.random() - 0.5) * b.jag * 0.55 * env;
        const pz = b.oz + (b.tz - b.oz) * t + (Math.random() - 0.5) * b.jag * env;
        const off = k * 12;
        v[off + 0] = px - hw; v[off + 1] = py; v[off + 2] = pz;
        v[off + 3] = px + hw; v[off + 4] = py; v[off + 5] = pz;
        v[off + 6] = px; v[off + 7] = py; v[off + 8] = pz - hw;
        v[off + 9] = px; v[off + 10] = py; v[off + 11] = pz + hw;
      }
      b.posAttr.needsUpdate = true;
    }

    _spawnRibbon(x, y, z, mode, cCore, cMid, rad, spd, hSpd, width, swirl, life, ang0) {
      for (let i = 0; i < this.ribbons.length; i++) {
        const rb = this.ribbons[i];
        if (rb.life <= 0) {
          rb.mode = mode; rb.ox = x; rb.oy = y; rb.oz = z;
          rb.ang = ang0 !== undefined ? ang0 : Math.random() * Math.PI * 2;
          rb.phase = rb.ang;
          rb.rad = rad; rb.spd = spd; rb.hSpd = hSpd; rb.width = width; rb.swirl = swirl;
          rb.mat.uniforms.uColorCore.value.setHex(cCore);
          rb.mat.uniforms.uColorMid.value.setHex(cMid);
          rb.mat.uniforms.uPlume.value = mode === "kitsune9" ? 1.0 : 0.0;
          rb.life = life; rb.maxLife = life;
          const sx = mode === "implode" ? x + Math.cos(rb.ang) * rad : x;
          const sz = mode === "implode" ? z + Math.sin(rb.ang) * rad : z;
          const sy = mode === "implode" ? y + 1.4 : y + 0.25;
          for (let k = 0; k < rb.segs; k++) rb.pts[k].set(sx, sy, sz);
          this._rebuildRibbonMesh(rb);
          rb.mesh.visible = true;
          return;
        }
      }
    }

    _rebuildRibbonMesh(rb) {
      const segs = rb.segs, verts = rb.verts;
      const isKitsune = rb.mode === "kitsune9";
      for (let k = 0; k < segs; k++) {
        const p = rb.pts[k], t = k / (segs - 1);
        const w = isKitsune
          ? rb.width * (0.18 + Math.sin(Math.pow(t, 0.68) * Math.PI) * 1.25)
          : rb.width * (0.14 + t * 0.86);
        const next = k < segs - 1 ? rb.pts[k + 1] : p;
        const prev = k > 0 ? rb.pts[k - 1] : p;
        const dx = next.x - prev.x, dy = next.y - prev.y, dz = next.z - prev.z;
        const lenXZ = Math.hypot(dx, dz) || 0.001;
        let rx, ry, rz;
        if (isKitsune) {
          // Billboards tail cross-section cleanly across both horizontal and upward arcs
          const len = Math.hypot(dx, dy, dz) || 1;
          rx = (-dz / lenXZ) * w * 0.42;
          ry = (lenXZ / len) * w * 0.46;
          rz = (dx / lenXZ) * w * 0.42;
        } else {
          rx = (-dz / lenXZ) * w * 0.5;
          ry = w * 0.22;
          rz = (dx / lenXZ) * w * 0.5;
        }
        const base = k * 6;
        verts[base + 0] = p.x - rx; verts[base + 1] = p.y - ry; verts[base + 2] = p.z - rz;
        verts[base + 3] = p.x + rx; verts[base + 4] = p.y + ry; verts[base + 5] = p.z + rz;
      }
      rb.posAttr.needsUpdate = true;
    }

    _spawnSmoke(x, y, z, cDark, cEmber, r0, r1, vx, vy, vz, life) {
      for (let i = 0; i < this.smokes.length; i++) {
        const sm = this.smokes[i];
        if (sm.life <= 0) {
          sm.mesh.position.set(x, y, z);
          sm.mesh.scale.setScalar(r0);
          sm.vx = vx; sm.vy = vy; sm.vz = vz;
          sm.r0 = r0; sm.r1 = r1;
          sm.mat.uniforms.uColorDark.value.setHex(cDark);
          sm.mat.uniforms.uColorEmber.value.setHex(cEmber);
          sm.mat.uniforms.uProg.value = 0;
          sm.mat.uniforms.uAlpha.value = 0.88;
          sm.life = life; sm.maxLife = life;
          sm.mesh.visible = true;
          return;
        }
      }
    }

    _spawnInk(x, y, z, mode, cDark, cMid, maxScale, life) {
      for (let i = 0; i < this.inks.length; i++) {
        const ik = this.inks[i];
        if (ik.life <= 0) {
          ik.mesh.position.set(x, y + 0.03, z);
          ik.mesh.scale.setScalar(maxScale * 0.5);
          ik.mat.uniforms.uMode.value = mode;
          ik.mat.uniforms.uColorDark.value.setHex(cDark);
          ik.mat.uniforms.uColorMid.value.setHex(cMid);
          ik.mat.uniforms.uAlpha.value = 0.9;
          ik.maxScale = maxScale; ik.life = life; ik.maxLife = life;
          ik.mesh.visible = true;
          return;
        }
      }
    }

    _spawnFlare(x, y, z, cCore, cMid, scale, life) {
      for (let i = 0; i < this.flares.length; i++) {
        const fl = this.flares[i];
        if (fl.life <= 0) {
          fl.mesh.position.set(x, y, z);
          fl.maxW = scale;
          fl.mesh.scale.set(scale * 0.4, scale * 0.4, 1);
          fl.mat.uniforms.uColorCore.value.setHex(cCore);
          fl.mat.uniforms.uColorMid.value.setHex(cMid);
          fl.life = life; fl.maxLife = life;
          fl.mesh.visible = true;
          return;
        }
      }
    }

    _spawnLight(x, y, z, colorHex, peak, life) {
      const clampedPeak = Math.min(44, peak);
      this.vfxLight.position.set(x, y + 2.4, z);
      this.vfxLight.color.setHex(colorHex);
      this.vfxLight.intensity = clampedPeak;
      this._lightState.peak = clampedPeak;
      this._lightState.life = life;
      this._lightState.maxLife = life;
    }

    // Compile every pool ShaderMaterial once up front to eliminate mid-animation stalls
    prewarm(renderer, camera) {
      if (!renderer || !camera) return;
      const singleArrs = [
        this.slashes, this.weapons, this.sigils, this.gyros, this.tornadoes,
        this.shells, this.fireballs, this.waves, this.crystals, this.debris,
        this.bolts, this.ribbons, this.smokes, this.inks, this.flares,
      ];
      const groupArrs = [this.blackHoles, this.lotuses, this.beams];
      const wasRootVis = this.root.visible;
      this.root.visible = true;
      for (const arr of singleArrs) {
        if (arr.length) arr[0].mesh.visible = true;
      }
      for (const g of groupArrs) {
        if (g.length) g[0].group.visible = true;
      }
      this.pools.spark.points.visible = true;
      this.pools.spark.points.geometry.setDrawRange(0, 1);
      this.pools.star.points.visible = true;
      this.pools.star.points.geometry.setDrawRange(0, 1);
      this.pools.flutter.mesh.visible = true;
      this.pools.flutter.mesh.count = 1;

      renderer.compile(this.scene, camera);

      for (const arr of singleArrs) {
        if (arr.length && arr[0].life <= 0) arr[0].mesh.visible = false;
      }
      for (const g of groupArrs) {
        if (g.length && g[0].life <= 0) g[0].group.visible = false;
      }
      if (!this.pools.spark.active) {
        this.pools.spark.points.visible = false;
        this.pools.spark.points.geometry.setDrawRange(0, 0);
      }
      if (!this.pools.star.active) {
        this.pools.star.points.visible = false;
        this.pools.star.points.geometry.setDrawRange(0, 0);
      }
      if (!this.pools.flutter.active) {
        this.pools.flutter.mesh.visible = false;
        this.pools.flutter.mesh.count = 0;
      }
      this.root.visible = wasRootVis;
    }

    // ==================== ATOMIC EXECUTOR: PLAY ANY OF 10,000 ATOMS ====================
    playAtom(atomIdOrKey, x, y, z, opts) {
      const BY_ID = root.VFX_ATOM_BY_ID;
      const BY_KEY = root.VFX_ATOM_BY_KEY;
      if (!BY_ID) return null;
      let atom = typeof atomIdOrKey === "number" ? BY_ID[atomIdOrKey] : (BY_KEY ? BY_KEY[atomIdOrKey] : null);
      if (!atom && typeof atomIdOrKey === "string") {
        const m = atomIdOrKey.trim().match(/^#?A?0*(\d+)$/i);
        if (m) atom = BY_ID[Number(m[1])];
      }
      if (!atom) return null;

      this.root.visible = true;
      this._isIdle = false;
      const o = opts || {};
      const modIdx = o._skipMod ? 0 : (atom.modifierIdx || 0);
      const baseS = Number.isFinite(o.scale) && o.scale !== 0 ? o.scale : 1.0;
      let s = baseS;
      let lifeMul = 1.0;
      let spinMul = 1.0;
      let liftY = 0;
      let dashVal = 1.0;
      let yaw = Number.isFinite(o.yaw) ? o.yaw : 0;

      if (modIdx === 1) {
        s = baseS * 1.38;
        lifeMul = 1.18;
        spinMul = 0.85;
      } else if (modIdx === 2) {
        s = baseS * 0.94;
      } else if (modIdx === 3) {
        s = baseS * 1.02;
        lifeMul = 1.12;
        spinMul = 1.4;
        liftY = 0.55 * baseS;
        yaw += 0.35;
      } else if (modIdx === 4) {
        s = baseS * 1.06;
        lifeMul = 0.72;
        spinMul = -1.45;
        dashVal = 2.3;
      }

      const bx = Number.isFinite(x) ? x : 0;
      const by = Number.isFinite(y) ? y : 0;
      const bz = Number.isFinite(z) ? z : 0;
      const ox = Number.isFinite(o.ox) ? o.ox : 0;
      const oy = Number.isFinite(o.oy) ? o.oy : 0;
      const oz = Number.isFinite(o.oz) ? o.oz : 0;
      const px = bx + ox;
      const py = by + oy;
      const pz = bz + oz;
      const { cCore, cMid, cDark, familyIdx, variantIdx } = atom;
      const baseQ = this.quality === "low" ? 0.55 : this.quality === "medium" ? 0.85 : 1.0;
      const qMul = baseQ * (o._echoCountMul || 1.0);

      if (modIdx === 2 && !o._skipMod) {
        let echoFallback = false;
        if (familyIdx === 4) {
          if (variantIdx === 0 && this._countFree(this.tornadoes) < 2) echoFallback = true;
          else if (variantIdx === 1 && this._countFree(this.blackHoles) < 2) echoFallback = true;
          else if (variantIdx === 2 && this._countFree(this.lotuses) < 2) echoFallback = true;
          else if (variantIdx === 3 && this._countFree(this.shells) < 2) echoFallback = true;
          else if ((variantIdx === 4 || variantIdx === 5 || variantIdx === 7) && this._countFree(this.beams) < 2) echoFallback = true;
          else if (variantIdx === 6 && this._countFree(this.ribbons) < 12) echoFallback = true;
          else if (variantIdx === 8 && this._countFree(this.waves) < 2) echoFallback = true;
          else if (variantIdx === 9 && this._countFree(this.fireballs) < 2) echoFallback = true;
        } else if (familyIdx === 7 && variantIdx === 1 && this._countFree(this.ribbons) < 12) {
          echoFallback = true;
        } else if (familyIdx === 9 && variantIdx === 8 && this._countFree(this.flares) < 2) {
          echoFallback = true;
        }
        const echoCountMul =
          (familyIdx === 1 && this._countFree(this.weapons) < 10) ||
          (familyIdx === 5 && this._countFree(this.crystals) < 10)
            ? 0.5
            : 1.0;

        this._timeline.push({
          delay: 0.12,
          atom: atom.id,
          s: baseS * 0.72,
          ox: ox + Math.cos(yaw) * 0.55 * baseS,
          oy: oy + 0.35 * baseS,
          oz: oz - Math.sin(yaw) * 0.55 * baseS,
          yawOff: yaw + 0.52,
          x: bx, y: by, z: bz,
          baseScale: 1.0,
          baseYaw: 0,
          skipMod: true,
          echoFallback,
          echoCountMul,
        });
      }

      let lightPeak = Math.min(40, 18 * s);
      let lightLife = 0.45 * lifeMul;

      // 0: SLASHES
      if (familyIdx === 0) {
        const bScale = 6.2 * s;
        const vyLift = modIdx === 3 ? 2.6 * s : 0;
        if (variantIdx === 0) {
          this._spawnSlash(px, py + 1.2 * s + liftY, pz, cCore, cMid, cDark, bScale, 0.12, yaw, 0, 4.2 * spinMul, 0, vyLift, 0, 0.36 * lifeMul);
        } else if (variantIdx === 1) {
          this._spawnSlash(px, py + 2.1 * s + liftY, pz, cCore, cMid, cDark, bScale, 1.38, yaw, 0.2, -4.6 * spinMul, 0, vyLift, 0, 0.34 * lifeMul);
        } else if (variantIdx === 2) {
          this._spawnSlash(px, py + 1.6 * s + liftY, pz, cCore, cMid, cDark, bScale, 0.55, yaw, 0.45, 4.2 * spinMul, 0, vyLift, 0, 0.36 * lifeMul);
          this._spawnSlash(px, py + 1.6 * s + liftY, pz, cCore, cMid, cDark, bScale, -0.55, yaw + 1.5, -0.45, -4.2 * spinMul, 0, vyLift, 0, 0.36 * lifeMul);
        } else if (variantIdx === 3) {
          this._spawnSlash(px, py + 1.1 * s + liftY, pz, cCore, cMid, cDark, bScale * 1.15, 0.06, yaw, 0, 6.8 * spinMul, 0, vyLift, 0, 0.46 * lifeMul);
          this._spawnSlash(px, py + 1.5 * s + liftY, pz, cCore, cMid, cDark, bScale * 0.95, -0.1, yaw + 3.14, 0, -6.4 * spinMul, 0, vyLift, 0, 0.46 * lifeMul);
        } else if (variantIdx === 4) {
          // Crescent wave projectile flying forward
          const dirX = -Math.sin(yaw), dirZ = -Math.cos(yaw);
          this._spawnSlash(px, py + 1.1 * s + liftY, pz, cCore, cMid, cDark, bScale * 0.85, 0.25, yaw, 0, 1.2 * spinMul, dirX * 16 * s, vyLift, dirZ * 16 * s, 0.58 * lifeMul);
        } else if (variantIdx === 5) {
          for (let k = -1; k <= 1; k++) {
            this._spawnSlash(px, py + (1.0 + k * 0.35) * s + liftY, pz, cCore, cMid, cDark, bScale * 0.92, k * 0.25, yaw + k * 0.55, k * 0.2, 4.4 * spinMul, 0, vyLift, 0, 0.38 * lifeMul);
          }
        } else if (variantIdx === 6) {
          this._spawnSlash(px, py + 3.4 * s + liftY, pz, cCore, cMid, cDark, bScale * 1.18, 1.48, yaw, 0, 5.5 * spinMul, 0, -3.5 * s + vyLift, 0, 0.38 * lifeMul);
        } else if (variantIdx === 7) {
          this._spawnSlash(px, py + 1.2 * s + liftY, pz, cCore, cMid, cDark, bScale * 1.1, 0.32, yaw, 0.22, 5.4 * spinMul, 0, vyLift, 0, 0.4 * lifeMul);
          this._spawnSlash(px, py + 1.9 * s + liftY, pz, cCore, cMid, cDark, bScale * 1.0, -0.32, yaw + 2.8, -0.22, -5.4 * spinMul, 0, vyLift, 0, 0.4 * lifeMul);
        } else if (variantIdx === 8) {
          // Judgment Cut 6 multi-angle slashes!
          const nCuts = this.quality === "low" ? 4 : 6;
          for (let k = 0; k < nCuts; k++) {
            const a = (k / nCuts) * Math.PI * 2;
            this._spawnSlash(px + Math.cos(a) * 1.2 * s, py + (1.2 + (k % 3) * 0.8) * s + liftY, pz + Math.sin(a) * 1.2 * s,
              cCore, cMid, cDark, bScale * 0.85, (k % 2 === 0 ? 0.85 : -0.85), a + yaw, (k - 2) * 0.3, (k % 2 === 0 ? 5.2 : -5.2) * spinMul, 0, vyLift, 0, 0.36 * lifeMul);
          }
        } else {
          this._spawnSlash(px, py + 2.4 * s + liftY, pz, cCore, cMid, cDark, bScale * 1.25, 0.72, yaw, 0.35, 4.6 * spinMul, 0, vyLift, 0, 0.42 * lifeMul);
        }
      }

      // 1: 3D SUMMONED WEAPONS
      else if (familyIdx === 1) {
        const count = Math.max(4, Math.round(9 * qMul));
        const flyMul = modIdx === 4 ? 0.68 : 1.0;
        const wLifeMul = lifeMul;
        if (variantIdx === 0) {
          // Sword rain stabbing into floor
          for (let k = 0; k < count; k++) {
            const ang = (k / count) * Math.PI * 2 + Math.random() * 0.3;
            const r = (1.2 + Math.random() * 4.5) * s;
            const tx = px + Math.cos(ang) * r, tz = pz + Math.sin(ang) * r;
            this._spawnWeapon("sword", "plunge", tx + 1.4 * s, py + (12 + Math.random() * 5) * s + liftY, tz - 1.2 * s, tx, py + 0.1 + liftY * 0.4, tz, (0.22 + k * 0.03) * flyMul, 1.35 * wLifeMul, 1.45 * s, cCore, cMid, cDark);
          }
        } else if (variantIdx === 1) {
          // Giant Excalibur plunge
          this._spawnWeapon("sword", "plunge", px, py + 17 * s + liftY, pz, px, py + 0.08 + liftY * 0.3, pz, 0.22 * flyMul, 1.6 * wLifeMul, 3.2 * s, cCore, cMid, cDark);
        } else if (variantIdx === 2) {
          // Ring of blades impaling outward circle
          for (let k = 0; k < count; k++) {
            const ang = (k / count) * Math.PI * 2 + (modIdx === 3 ? 0.25 : 0);
            const r = 4.6 * s;
            const tx = px + Math.cos(ang) * r, tz = pz + Math.sin(ang) * r;
            this._spawnWeapon("sword", "plunge", tx * 1.15 - px * 0.15, py + 9 * s + liftY, tz * 1.15 - pz * 0.15, tx, py + 0.1 + liftY * 0.4, tz, 0.18 * flyMul, 1.4 * wLifeMul, 1.3 * s, cCore, cMid, cDark);
          }
        } else if (variantIdx === 3 || variantIdx === 6) {
          // Spear volley / twin lances
          const cnt = variantIdx === 6 ? 2 : count;
          for (let k = 0; k < cnt; k++) {
            const ang = (k / cnt) * Math.PI * 2 + yaw;
            const r = (variantIdx === 6 ? 2.2 : 3.8 + Math.random() * 2.0) * s;
            const tx = px + Math.cos(ang) * r, tz = pz + Math.sin(ang) * r;
            this._spawnWeapon("spear", "plunge", tx + Math.cos(ang) * 4 * s, py + 14 * s + liftY, tz + Math.sin(ang) * 4 * s, tx, py + 0.1 + liftY * 0.4, tz, (0.2 + k * 0.02) * flyMul, 1.35 * wLifeMul, 1.45 * s, cCore, cMid, cDark);
          }
        } else if (variantIdx === 4) {
          // Ring of rising hexagonal Obelisks
          const obN = Math.max(4, Math.round(6 * qMul));
          for (let k = 0; k < obN; k++) {
            const ang = (k / obN) * Math.PI * 2 + yaw;
            const r = 5.2 * s;
            this._spawnWeapon("obelisk", "riser", px + Math.cos(ang) * r, py + liftY * 0.5, pz + Math.sin(ang) * r, px, py, pz, 0.15 * flyMul, 1.55 * wLifeMul, 1.65 * s, cCore, cMid, cDark, r, ang, 0, 1.4 * spinMul);
          }
        } else if (variantIdx === 5 || variantIdx === 9) {
          // Orbiting halo blades / kunai spiral
          for (let k = 0; k < count; k++) {
            const ang = (k / count) * Math.PI * 2;
            const rad = (variantIdx === 9 ? 3.8 : 4.8) * s;
            this._spawnWeapon("sword", "orbit", px + Math.cos(ang) * rad, py + (2.0 + (k % 2) * 0.8) * s + liftY, pz + Math.sin(ang) * rad, px, py, pz, 0.1 * flyMul, 1.4 * wLifeMul, 1.05 * s, cCore, cMid, cDark, rad, ang, 3.8 * spinMul, modIdx === 3 ? 1.8 * s : 0);
          }
        } else if (variantIdx === 7) {
          // Falling molten Meteor comet
          this._spawnWeapon("meteor", "plunge", px + 5.5 * s, py + 18 * s + liftY, pz - 4.5 * s, px, py + 0.6 * s + liftY * 0.4, pz, 0.34 * flyMul, 0.55 * wLifeMul, 1.8 * s, cCore, cMid, cDark);
        } else {
          // Dagger fan volley outward
          for (let k = -3; k <= 3; k++) {
            const ang = yaw + k * 0.28;
            this._spawnWeapon("spear", "plunge", px, py + 1.4 * s + liftY, pz, px - Math.sin(ang) * 11 * s, py + 1.1 * s + liftY, pz - Math.cos(ang) * 11 * s, 0.38 * flyMul, 0.45 * wLifeMul, 0.9 * s, cCore, cMid, cDark);
          }
        }
      }

      // 2: 10 PROCEDURAL GLSL SIGIL PATTERNS
      else if (familyIdx === 2) {
        const maxSc = (variantIdx === 9 ? 16.0 : variantIdx === 7 ? 13.0 : 12.0) * s;
        this._spawnSigil(px, py + liftY * 0.25, pz, variantIdx, cCore, cMid, maxSc, 1.45 * lifeMul);
        if (modIdx === 3) {
          this._spawnGyro(px, py + 0.3 * s, pz, "rise", cCore, cMid, maxSc * 0.35, maxSc * 0.48, py + 4.5 * s, Math.PI * 0.5, yaw, 0, 0, 0, 3.6, 1.0, 1.1);
        } else if (modIdx === 4) {
          this._spawnGyro(px, py + 0.5 * s, pz, "implode", cCore, cMid, maxSc * 0.55, 0.4 * s, py + 0.5 * s, Math.PI * 0.5, yaw, 0, 0, 0, -5.2, 2.3, 0.62);
        }
      }

      // 3: 3D TORUS & ARMILLARY GYRO RINGS
      else if (familyIdx === 3) {
        const yEndShift = modIdx === 3 ? 3.6 * s : liftY;
        if (variantIdx === 0 || variantIdx === 6) {
          const gMode = modIdx === 4 ? "implode" : "shock";
          const rA = modIdx === 4 ? 8.5 * s : 0.6 * s;
          const rB = modIdx === 4 ? 0.5 * s : 9.0 * s;
          this._spawnGyro(px, py + 0.25 + liftY, pz, gMode, cCore, cMid, rA, rB, py + 0.25 + yEndShift, Math.PI * 0.5, 0, 0, 0, 0, 1.8 * spinMul, 1.0 * dashVal, 0.85 * lifeMul);
          if (variantIdx === 6) {
            this._spawnGyro(px, py + 0.25 + liftY, pz, gMode, cCore, cMid, modIdx === 4 ? 6.8 * s : 0.4 * s, modIdx === 4 ? 0.4 * s : 7.0 * s, py + 0.25 + yEndShift, Math.PI * 0.5, 0, 0, 0, 0, -2.0 * spinMul, 0.5 * dashVal, 1.05 * lifeMul);
          }
        } else if (variantIdx === 1 || variantIdx === 9) {
          // 3-Axis Armillary Sphere / Cage!
          const r = (variantIdx === 9 ? 5.2 : 4.2) * s;
          this._spawnGyro(px, py + r * 0.72 + liftY, pz, "armillary", cCore, cMid, r, r, py + r * 0.72 + yEndShift, 0.3, 0, 0, 2.2 * spinMul, 3.1 * spinMul, 1.4 * spinMul, 1.0 * dashVal, 1.5 * lifeMul);
          this._spawnGyro(px, py + r * 0.72 + liftY, pz, "armillary", cCore, cMid, r * 0.84, r * 0.84, py + r * 0.72 + yEndShift, 1.1, 0.6, 0.2, -2.6 * spinMul, 1.8 * spinMul, 2.5 * spinMul, 1.0 * dashVal, 1.5 * lifeMul);
          this._spawnGyro(px, py + r * 0.72 + liftY, pz, "armillary", cCore, cMid, r * 0.68, r * 0.68, py + r * 0.72 + yEndShift, 0.5, 1.4, 0.9, 1.6 * spinMul, -3.4 * spinMul, 1.8 * spinMul, 1.0 * dashVal, 1.5 * lifeMul);
        } else if (variantIdx === 2) {
          // Vertical Stargate Portal ring
          this._spawnGyro(px, py + 3.4 * s + liftY, pz, "armillary", cCore, cMid, 3.2 * s, 3.6 * s, py + 3.4 * s + yEndShift, 0, yaw, 0, 0, 0, 2.8 * spinMul, 1.0 * dashVal, 1.5 * lifeMul);
          this._spawnGyro(px, py + 3.4 * s + liftY, pz, "armillary", cCore, cMid, 2.5 * s, 2.8 * s, py + 3.4 * s + yEndShift, 0, yaw, 0, 0, 0, -3.5 * spinMul, 1.0 * dashVal, 1.5 * lifeMul);
        } else if (variantIdx === 3) {
          // Ascending sacred halos (flat on ground plane, rising along +Y)
          for (let k = 0; k < 3; k++) {
            this._spawnGyro(px, py + (0.3 + k * 0.4) * s + liftY, pz, "rise", cCore, cMid, (2.2 + k * 0.7) * s, (2.5 + k * 0.7) * s, py + (5.5 + k * 1.4) * s + yEndShift, Math.PI * 0.5, 0, 0, 0, 0, (k % 2 === 0 ? 3 : -3) * spinMul, 1.0 * dashVal, 1.25 * lifeMul);
          }
        } else if (variantIdx === 4) {
          this._spawnGyro(px, py + 2.0 * s + liftY, pz, "implode", cCore, cMid, 7.2 * s, 0.3 * s, py + 2.0 * s + yEndShift, Math.PI * 0.5, 0, 0, 0, 0, 5.2 * spinMul, 1.0 * dashVal, 0.85 * lifeMul);
        } else if (variantIdx === 7) {
          this._spawnGyro(px, py + 3.6 * s + liftY, pz, "armillary", cCore, cMid, 2.2 * s, 2.6 * s, py + 3.6 * s + yEndShift, Math.PI * 0.5, 0, 0.14, 0, 0, 4.2 * spinMul, 1.0 * dashVal, 1.4 * lifeMul);
        } else {
          this._spawnGyro(px, py + 2.2 * s + liftY, pz, "armillary", cCore, cMid, 4.4 * s, 5.0 * s, py + 2.2 * s + yEndShift, Math.PI * 0.5 + 0.38, yaw, -0.22, 0, 5.4 * spinMul, 0, 1.0 * dashVal, 1.35 * lifeMul);
        }
      }

      // 4: 3D CONSTRUCTS & VORTICES
      else if (familyIdx === 4) {
        if (o._echoFallback) {
          this._spawnGyro(px, py + 1.4 * s, pz, "armillary", cCore, cMid, 2.4 * s, 4.6 * s, py + 1.4 * s, 0.35, yaw, -0.25, 1.4, -3.2, 2.2, 1.0, 0.95);
          this.pools.star.spawn(px, py + 0.5 * s, pz, {
            cA: cCore, cB: cMid, shape: "ring", yaw,
            pCount: Math.round(24 * baseQ), pSpd: 9, pLife: 0.9, grav: -4.0, swirl: 2.0,
          }, s, 1.0);
          return atom;
        }
        if (variantIdx === 0) {
          this._spawnTornado(px, py + liftY * 0.45, pz, cCore, cMid, 3.0 * s, 11.5 * s, 1.55 * lifeMul, 4.5 * spinMul);
        } else if (variantIdx === 1) {
          this._spawnBlackHole(px, py + liftY, pz, cCore, cMid, 2.1 * s, 1.55 * lifeMul, modIdx === 3 ? 1.8 : modIdx === 4 ? -2.4 : 0);
        } else if (variantIdx === 2) {
          this._spawnLotus(px, py + liftY * 0.45, pz, cCore, cMid, 2.45 * s, 1.65 * lifeMul, 0.65 * spinMul);
        } else if (variantIdx === 3) {
          this._spawnShell(px, py + liftY, pz, cCore, cMid, 5.8 * s, 1.35 * lifeMul);
        } else if (variantIdx === 4 || variantIdx === 7) {
          this._spawnBeam(px, py + liftY * 0.45, pz, cCore, cMid, (variantIdx === 7 ? 1.5 : 2.1) * s, (variantIdx === 7 ? 18 : 13) * s, 1.15 * lifeMul);
        } else if (variantIdx === 5) {
          this._spawnBeam(px, py + liftY * 0.45, pz, cCore, cMid, 2.4 * s, 10 * s, 1.0 * lifeMul);
          this._spawnWave(px, py + liftY * 0.45, pz, cCore, cMid, 5.5 * s, 3.6 * s, 0.95 * lifeMul, 1.8 * spinMul);
        } else if (variantIdx === 6) {
          // Kitsune 9-Tail Spirit Flame Construct!
          const kLift = 5.4 * (modIdx === 3 ? 1.32 : modIdx === 1 ? 1.18 : 1.0);
          for (let k = 0; k < 9; k++) {
            const a = yaw + ((k - 4) / 4.2) * 1.55;
            this._spawnRibbon(px, py + 0.35 + liftY * 0.45, pz, "kitsune9", cCore, cMid, 6.8 * s, 11.0 * s, kLift, 0.85 * s, 3.6 * spinMul, 1.55 * lifeMul, a);
          }
        } else if (variantIdx === 8) {
          this._spawnWave(px, py + liftY * 0.45, pz, cCore, cMid, 9.5 * s, 3.2 * s, 1.1 * lifeMul, 1.8 * spinMul);
        } else {
          this._spawnFireball(px, py + liftY, pz, cCore, cMid, 4.4 * s, 1.05 * lifeMul);
        }
      }

      // 5: 3D BASALT CRAG ROCKS & CRYSTAL ERUPTIONS
      else if (familyIdx === 5) {
        const cnt = Math.max(4, Math.round(9 * qMul));
        const palIdx = atom.paletteIdx;
        const palKey = atom.palette || "";
        const isDarkRockPal = palIdx === 0 || palIdx === 4 || palIdx === 9 ||
          /magma|ember|ash|obsidian|abyss|blood|shadow|lava|eclipse|volcan|inferno|crimson|void/i.test(palKey);
        const isMagmaPrimary = palIdx === 0 || /inferno|magma|lava|volcan/i.test(palKey);
        const preferRock = variantIdx === 2 || variantIdx === 6 || variantIdx === 7 || variantIdx === 8 || isDarkRockPal;
        const style = (variantIdx === 1 || variantIdx === 0 || variantIdx === 9) && !isMagmaPrimary ? 1 : (preferRock ? 0 : 1);
        const tiltMul = modIdx === 3 ? 0.82 : modIdx === 4 ? 0.65 : 1.0;
        const yawShift = modIdx === 4 ? 0.5 : 0;

        if (variantIdx === 1) {
          // Semicircular Glacial / Crystal Rampart Wall
          for (let k = 0; k < cnt; k++) {
            const ang = yaw + ((k / Math.max(1, cnt - 1)) - 0.5) * 2.1;
            const r = 4.2 * s;
            const cx = px - Math.sin(ang) * r, cz = pz - Math.cos(ang) * r;
            const outYaw = Math.atan2(cx - px, cz - pz) + yawShift;
            this._spawnCrystal(cx, py, cz, outYaw, 0.32 * tiltMul, (1.1 + (k % 2) * 0.22) * s, (2.9 + Math.sin(k * 1.7) * 0.7) * s, cCore, cMid, cDark, 1.35 * lifeMul, modIdx === 3 ? 2.8 * s : 0, 1);
          }
        } else if (variantIdx === 5) {
          this._spawnDebris(px, py, pz, Math.round(14 * qMul), cMid, cDark, s, {
            lifeMul,
            vyMul: modIdx === 3 ? 1.35 : 1.0,
            gravMul: modIdx === 3 ? 0.75 : 1.0,
            spdMul: modIdx === 4 ? 1.25 : 1.0,
          });
        } else if (variantIdx === 6) {
          // Levitating gravity basalt chunks
          for (let k = 0; k < cnt; k++) {
            const ang = (k / cnt) * Math.PI * 2;
            const r = (2.6 + (k % 3) * 0.9) * s;
            const cx = px + Math.cos(ang) * r, cz = pz + Math.sin(ang) * r;
            const outYaw = Math.atan2(cx - px, cz - pz) + yawShift;
            this._spawnCrystal(cx, py + 0.5 * s, cz, outYaw, 0.38 * tiltMul, 0.85 * s, 1.45 * s, cCore, cMid, cDark, 1.5 * lifeMul, (modIdx === 3 ? 3.8 : 3.0) * s, 0);
          }
        } else if (variantIdx === 8) {
          // Tight jagged Crater Rim Basalt Crags (chunky, blasted outward at 26-34 deg!)
          for (let k = 0; k < cnt; k++) {
            const ang = (k / cnt) * Math.PI * 2 + (k % 2) * 0.14;
            const r = (3.6 + (k % 2) * 0.75) * s;
            const cx = px + Math.cos(ang) * r, cz = pz + Math.sin(ang) * r;
            const outYaw = Math.atan2(cx - px, cz - pz) + yawShift;
            const wScale = (1.22 + (k % 3) * 0.24) * s;
            const hScale = (1.85 + (k % 3) * 0.52) * s;
            const tilt = (0.44 + (k % 2) * 0.14) * tiltMul;
            this._spawnCrystal(cx, py, cz, outYaw, tilt, wScale, hScale, cCore, cMid, cDark, 1.35 * lifeMul, modIdx === 3 ? 2.8 * s : 0, 0);
          }
        } else {
          // Crystal ring / Obsidian monoliths / Spiral wave
          for (let k = 0; k < cnt; k++) {
            const ang = (k / cnt) * Math.PI * 2 + (variantIdx === 3 ? k * 0.2 : 0);
            const r = (variantIdx === 3 ? 2.2 + k * 0.5 : 3.8 + (k % 2) * 0.8) * s;
            const cx = px + Math.cos(ang) * r, cz = pz + Math.sin(ang) * r;
            const outYaw = Math.atan2(cx - px, cz - pz) + yawShift;
            const wScale = (style === 0 ? 1.25 : 1.15) * s;
            const tall = (variantIdx === 2 ? 3.2 : 2.5 + (k % 2) * 0.55) * s;
            const tilt = (variantIdx === 2 ? 0.24 : 0.36) * tiltMul;
            this._spawnCrystal(cx, py, cz, outYaw, tilt, wScale, tall, cCore, cMid, cDark, 1.3 * lifeMul, modIdx === 3 ? 2.8 * s : 0, style);
          }
        }
      }

      // 6: CROOKED 3D LIGHTNING & CHAINS
      else if (familyIdx === 6) {
        const cnt = Math.max(4, Math.round(7 * qMul));
        const jagMul = modIdx === 4 ? 1.35 : 1.0;
        const angOff = modIdx === 3 ? 0.35 : 0;
        const bPy = py + liftY * 0.45;
        if (variantIdx === 0) {
          for (let k = 0; k < cnt; k++) {
            const ang = (k / cnt) * Math.PI * 2 + angOff;
            const r = (1.0 + Math.random() * 4.5) * s;
            this._spawnBolt(px + (Math.random() - 0.5) * 4 * s, bPy + 17 * s, pz + (Math.random() - 0.5) * 4 * s,
              px + Math.cos(ang) * r, bPy + 0.08, pz + Math.sin(ang) * r, cCore, cMid, 0.5 * s, 1.75 * s * jagMul, 0.48 * lifeMul);
          }
        } else if (variantIdx === 1) {
          // Ground radial spiderweb arcs
          for (let k = 0; k < cnt; k++) {
            const ang = (k / cnt) * Math.PI * 2 + angOff;
            const r = (5.5 + Math.random() * 2.5) * s;
            this._spawnBolt(px, bPy + 0.28, pz, px + Math.cos(ang) * r, bPy + 0.14, pz + Math.sin(ang) * r, cCore, cMid, 0.38 * s, 1.35 * s * jagMul, 0.52 * lifeMul);
          }
        } else if (variantIdx === 4) {
          // Vertical prison static cage
          for (let k = 0; k < cnt; k++) {
            const ang = (k / cnt) * Math.PI * 2 + angOff;
            const r = 4.2 * s;
            this._spawnBolt(px + Math.cos(ang) * r, bPy, pz + Math.sin(ang) * r, px + Math.cos(ang) * r, bPy + 6.5 * s, pz + Math.sin(ang) * r, cCore, cMid, 0.36 * s, 0.85 * s * jagMul, 0.9 * lifeMul);
          }
        } else {
          // Chain jump / tesla arcs between ring points
          for (let k = 0; k < cnt; k++) {
            const a1 = (k / cnt) * Math.PI * 2 + angOff, a2 = ((k + 1) / cnt) * Math.PI * 2 + angOff;
            const r = (3.4 + (k % 2) * 1.4) * s;
            const h1 = (1.2 + (k % 3) * 1.5) * s, h2 = (1.4 + ((k + 1) % 3) * 1.5) * s;
            this._spawnBolt(px + Math.cos(a1) * r, bPy + h1, pz + Math.sin(a1) * r, px + Math.cos(a2) * r, bPy + h2, pz + Math.sin(a2) * r, cCore, cMid, 0.36 * s, 1.2 * s * jagMul, 0.72 * lifeMul);
          }
        }
      }

      // 7: DYNAMIC 3D MOTION RIBBONS
      else if (familyIdx === 7) {
        if (o._echoFallback) {
          this._spawnGyro(px, py + 1.4 * s, pz, "armillary", cCore, cMid, 2.4 * s, 4.6 * s, py + 1.4 * s, 0.35, yaw, -0.25, 1.4, -3.2, 2.2, 1.0, 0.95);
          this.pools.star.spawn(px, py + 0.5 * s, pz, {
            cA: cCore, cB: cMid, shape: "ring", yaw,
            pCount: Math.round(24 * baseQ), pSpd: 9, pLife: 0.9, grav: -4.0, swirl: 2.0,
          }, s, 1.0);
          return atom;
        }
        const modeMap = ["helix", "kitsune9", "implode", "firework", "helix", "figure8", "ground", "firework", "wind", "firework"];
        let rMode = modeMap[variantIdx] || "helix";
        if (modIdx === 3 && (rMode === "ground" || rMode === "wind")) rMode = "helix";
        else if (modIdx === 4 && (rMode === "ground" || rMode === "wind")) rMode = "implode";
        const cnt = rMode === "kitsune9" ? 9 : Math.max(4, Math.round(8 * qMul));
        for (let k = 0; k < cnt; k++) {
          const tailAng = rMode === "kitsune9"
            ? yaw + ((k / Math.max(1, cnt - 1)) - 0.5) * 2.6
            : yaw + (k / cnt) * Math.PI * 2;
          const hSpd = rMode === "kitsune9"
            ? 5.4 * (modIdx === 3 ? 1.32 : modIdx === 1 ? 1.18 : 1.0)
            : (4.8 + (k % 2) * 2.2) * s * (modIdx === 3 ? 1.45 : 1.0);
          this._spawnRibbon(
            px, py + liftY * 0.6, pz, rMode, cCore, cMid,
            (3.2 + (k % 3) * 1.1) * s,
            10.5 * s,
            hSpd,
            rMode === "kitsune9" ? 0.78 * s : 0.44 * s,
            (rMode === "implode" ? 7.5 : 5.6) * spinMul,
            (rMode === "kitsune9" ? 1.45 : 1.15) * lifeMul,
            tailAng
          );
        }
      }

      // 8: DARK-CONTRAST LAYERS (NormalBlending charcoal smoke & ink!)
      else if (familyIdx === 8) {
        if (variantIdx === 0 || variantIdx === 4 || variantIdx === 6) {
          const smN = Math.max(4, Math.round(7 * qMul));
          for (let k = 0; k < smN; k++) {
            const a = (k / smN) * Math.PI * 2;
            const spd = (variantIdx === 4 ? 1.8 : 4.2) * s;
            const r0 = modIdx === 4 ? 2.4 * s : 1.0 * s;
            const r1 = modIdx === 4 ? 0.65 * s : (variantIdx === 4 ? 3.2 : 2.4) * s;
            const vx = Math.cos(a) * spd * (modIdx === 4 ? -0.65 : 1.0);
            const vz = Math.sin(a) * spd * (modIdx === 4 ? -0.65 : 1.0);
            const vy = (variantIdx === 4 ? 3.5 : 1.0) * s + (modIdx === 3 ? 2.6 * s : 0);
            this._spawnSmoke(px + Math.cos(a) * (modIdx === 4 ? 2.2 : 1.1) * s, py + (0.6 + (k % 2) * 0.5) * s, pz + Math.sin(a) * (modIdx === 4 ? 2.2 : 1.1) * s,
              cDark, cMid, r0, r1, vx, vy, vz, 1.35 * lifeMul);
          }
        } else if (variantIdx === 2 || variantIdx === 8) {
          this._spawnSmoke(px, py + 1.8 * s + liftY * 0.4, pz, cDark, cMid, 2.2 * s, 0.8 * s, 0, modIdx === 3 ? 2.2 * s : 0, 0, 1.1 * lifeMul);
          this._spawnInk(px, py, pz, modIdx === 4 ? 1 : 0, cDark, cMid, 8.5 * s, 1.35 * lifeMul);
        } else {
          this._spawnInk(px, py, pz, 1, cDark, cMid, 11.5 * s, 1.45 * lifeMul);
        }
      }

      // 9: STYLIZED PARTICLES & CINEMA BEAT CUES
      else {
        if (variantIdx === 0 || variantIdx === 3 || variantIdx === 6) {
          const flMode = variantIdx === 6 ? "confetti" : variantIdx === 3 ? "snow" : "petal";
          this.pools.flutter.spawn(px, py, pz, Math.round(55 * qMul), cCore, cMid, flMode, s, {
            lifeMul,
            swirlMul: spinMul,
            vyAdd: modIdx === 3 ? 2.2 * s : 0,
          });
        } else if (variantIdx === 8) {
          if (o._echoFallback) {
            this._spawnGyro(px, py + 1.4 * s, pz, "armillary", cCore, cMid, 2.4 * s, 4.6 * s, py + 1.4 * s, 0.35, yaw, -0.25, 1.4, -3.2, 2.2, 1.0, 0.95);
            this.pools.star.spawn(px, py + 0.5 * s, pz, {
              cA: cCore, cB: cMid, shape: "ring", yaw,
              pCount: Math.round(24 * baseQ), pSpd: 9, pLife: 0.9, grav: -4.0, swirl: 2.0,
            }, s, 1.0);
            return atom;
          }
          this._spawnFlare(px, py + 1.6 * s + liftY * 0.5, pz, cCore, cMid, 1.2 * s, 0.28 * lifeMul);
        } else if (variantIdx === 9) {
          lightPeak = Math.min(44, 38 * s);
          lightLife = 0.65 * lifeMul;
          if (this.onShake) this.onShake(0.45 * s, 0.28);
          if (this.onChroma) this.onChroma(0.42);
        } else {
          const baseShape = variantIdx === 7 ? "rain" : variantIdx === 4 ? "helix" : variantIdx === 2 ? "orbit" : "sphere";
          const shape = modIdx === 3 && (baseShape === "sphere" || baseShape === "orbit") ? "helix" : baseShape;
          const pool = (variantIdx === 2 || variantIdx === 5) ? this.pools.star : this.pools.spark;
          pool.spawn(px, py + 0.4 * s + liftY * 0.5, pz, {
            cA: cCore, cB: cMid, shape, yaw,
            pCount: Math.round(80 * qMul),
            pSpd: (variantIdx === 1 ? 14 : 9) * (modIdx === 4 ? 1.25 : 1.0),
            pLife: 1.15 * lifeMul,
            grav: modIdx === 3 ? 1.5 : (variantIdx === 4 ? 3.2 : variantIdx === 7 ? -15 : -6.5),
            swirl: (variantIdx === 5 ? 4.5 : 1.5) * spinMul + (modIdx === 3 ? 2.8 : 0),
          }, s, 1.0);
        }
      }

      if (modIdx === 4 && this.onChroma && !(familyIdx === 9 && variantIdx === 9)) {
        const isImpactVariant =
          familyIdx === 0 ||
          (familyIdx === 1 && (variantIdx === 1 || variantIdx === 7)) ||
          (familyIdx === 3 && (variantIdx === 0 || variantIdx === 4)) ||
          (familyIdx === 4 && (variantIdx === 1 || variantIdx === 8 || variantIdx === 9)) ||
          (familyIdx === 5 && (variantIdx === 8 || variantIdx === 9)) ||
          (familyIdx === 6 && variantIdx === 0) ||
          (familyIdx === 9 && variantIdx === 8);
        if (isImpactVariant) {
          const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
          if (nowMs - this._lastChromaTime >= 180) {
            this._lastChromaTime = nowMs;
            this.onChroma(0.24);
          }
        }
      }

      this._spawnLight(px, py, pz, cMid, lightPeak, lightLife);
      return atom;
    }

    playCombo(atomIds, x, y, z, opts) {
      if (!Array.isArray(atomIds)) return null;
      if (atomIds.length === 0) return atomIds;
      this.root.visible = true;
      this._isIdle = false;
      const o = opts || {};
      const bx = Number.isFinite(x) ? x : 0;
      const by = Number.isFinite(y) ? y : 0;
      const bz = Number.isFinite(z) ? z : 0;
      const s = Number.isFinite(o.scale) && o.scale !== 0 ? o.scale : 1.0;
      const ox = Number.isFinite(o.ox) ? o.ox : 0;
      const oy = Number.isFinite(o.oy) ? o.oy : 0;
      const oz = Number.isFinite(o.oz) ? o.oz : 0;
      const yawOff = Number.isFinite(o.yaw) ? o.yaw : 0;
      for (let i = 0; i < atomIds.length; i++) {
        this._timeline.push({ delay: i * 0.08, atom: atomIds[i], s, ox, oy, oz, yawOff, x: bx, y: by, z: bz, baseScale: 1.0, baseYaw: 0 });
      }
      this.totalPlayed++;
      return atomIds;
    }

    // ==================== MASTER VFX CHOREOGRAPHY DISPATCH ====================
    play(idOrKey, x, y, z, opts) {
      let cfg = typeof idOrKey === "number" ? BY_ID[idOrKey] : BY_KEY[idOrKey];
      if (!cfg && typeof idOrKey === "string") {
        const m = idOrKey.trim().match(/^#?0*(\d+)$/);
        if (m) cfg = BY_ID[Number(m[1])];
      }
      if (!cfg) return null;
      this.root.visible = true;
      this._isIdle = false;
      const o = opts || {};
      const bx = Number.isFinite(x) ? x : 0;
      const by = Number.isFinite(y) ? y : 0;
      const bz = Number.isFinite(z) ? z : 0;
      const scale = Number.isFinite(o.scale) ? o.scale : 1.0;
      const yaw = Number.isFinite(o.yaw) ? o.yaw : 0;
      this.totalPlayed++;

      for (let i = 0; i < cfg.stages.length; i++) {
        const st = cfg.stages[i];
        const stOx = Number.isFinite(st.ox) ? st.ox : 0;
        const stOy = Number.isFinite(st.oy) ? st.oy : 0;
        const stOz = Number.isFinite(st.oz) ? st.oz : 0;
        if (st.t <= 0.005) {
          this.playAtom(st.atom, bx, by, bz, { scale: scale * (st.s || 1.0), yaw: yaw + (st.yawOff || 0), ox: stOx * scale, oy: stOy * scale, oz: stOz * scale });
        } else {
          this._timeline.push({
            delay: st.t,
            atom: st.atom,
            s: st.s || 1.0,
            ox: stOx * scale,
            oy: stOy * scale,
            oz: stOz * scale,
            yawOff: st.yawOff || 0,
            x: bx, y: by, z: bz, baseScale: scale, baseYaw: yaw,
          });
        }
      }
      return cfg;
    }

    setQuality(q) { this.quality = q === "low" || q === "high" ? q : "medium"; }

    update(dt, elapsed, camera) {
      if (this._isIdle && this._timeline.length === 0) return;

      for (let i = this._timeline.length - 1; i >= 0; i--) {
        const ev = this._timeline[i];
        ev.delay -= dt;
        if (ev.delay <= 0) {
          this.playAtom(ev.atom, ev.x, ev.y, ev.z, {
            scale: ev.baseScale * ev.s,
            yaw: ev.baseYaw + ev.yawOff,
            ox: ev.ox, oy: ev.oy, oz: ev.oz,
            _skipMod: !!ev.skipMod,
            _echoFallback: !!ev.echoFallback,
            _echoCountMul: ev.echoCountMul || 1.0,
          });
          this._timeline.splice(i, 1);
        }
      }

      const p1 = this.pools.spark.update(dt);
      const p2 = this.pools.star.update(dt);
      const p3 = this.pools.flutter.update(dt, elapsed);
      let activeParticles = p1 + p2 + p3;
      let activePrimitives = 0;

      // Slashes
      for (let i = 0; i < this.slashes.length; i++) {
        const s = this.slashes[i];
        if (s.life <= 0) continue;
        s.life -= dt;
        if (s.life <= 0) s.mesh.visible = false;
        else {
          const t = 1.0 - s.life / s.maxLife;
          s.mesh.position.x += s.vx * dt; s.mesh.position.y += s.vy * dt; s.mesh.position.z += s.vz * dt;
          s.mesh.rotation.y = s.yaw0 + t * s.spinSpeed;
          s.mesh.scale.setScalar(s.baseScale * (0.85 + t * 0.35));
          s.mat.uniforms.uProg.value = Math.min(1.0, t * 1.35);
          s.mat.uniforms.uAlpha.value = t > 0.65 ? Math.max(0, (1.0 - t) / 0.35) : 1.0;
          activePrimitives++;
        }
      }

      // Weapons (Swords, Spears, Obelisks, Meteors)
      for (let i = 0; i < this.weapons.length; i++) {
        const w = this.weapons[i];
        if (w.life <= 0) continue;
        w.life -= dt; w.age += dt;
        if (w.life <= 0) { w.mesh.visible = false; continue; }
        const tLife = 1.0 - w.life / w.maxLife;
        w.mat.uniforms.uTime.value = elapsed;
        if (w.mode === "plunge") {
          const ft = Math.min(1.0, w.age / Math.max(0.05, w.flyTime));
          const ease = ft * ft;
          w.mesh.position.set(w.sx + (w.tx - w.sx) * ease, w.sy + (w.ty - w.sy) * ease, w.sz + (w.tz - w.sz) * ease);
          if (w.isMeteor) { w.mesh.rotation.x += dt * 10; w.mesh.rotation.z += dt * 7; }
          if (ft >= 1.0 && !w.isMeteor && w.age < w.flyTime + 0.14) {
            w.mesh.position.x += (Math.random() - 0.5) * 0.08;
          }
        } else if (w.mode === "riser") {
          const rise = Math.min(1.0, w.age / 0.18);
          w.mesh.position.y = w.sy - (1.0 - rise) * 2.2;
          w.mesh.rotation.y += w.spinY * dt;
        } else if (w.mode === "orbit") {
          w.orbitAng += w.orbitSpd * dt;
          w.mesh.position.x = w.tx + Math.cos(w.orbitAng) * w.orbitRad;
          w.mesh.position.z = w.tz + Math.sin(w.orbitAng) * w.orbitRad;
          if (w.spinY) w.mesh.position.y += w.spinY * dt;
          w.mesh.rotation.y = -w.orbitAng + Math.PI * 0.5;
        }
        w.mat.uniforms.uAlpha.value = tLife > 0.72 ? Math.max(0, (1.0 - tLife) / 0.28) : 1.0;
        activePrimitives++;
      }

      // Sigils
      for (let i = 0; i < this.sigils.length; i++) {
        const s = this.sigils[i];
        if (s.life <= 0) continue;
        s.life -= dt;
        if (s.life <= 0) s.mesh.visible = false;
        else {
          const t = 1.0 - s.life / s.maxLife;
          s.mesh.scale.setScalar(s.maxScale * (0.42 + (1 - Math.pow(1 - Math.min(1, t * 3.5), 3)) * 0.58));
          s.mat.uniforms.uTime.value = elapsed;
          s.mat.uniforms.uAlpha.value = t < 0.1 ? t / 0.1 : t > 0.68 ? Math.max(0, (1.0 - t) / 0.32) : 1.0;
          activePrimitives++;
        }
      }

      // Gyros
      for (let i = 0; i < this.gyros.length; i++) {
        const g = this.gyros[i];
        if (g.life <= 0) continue;
        g.life -= dt;
        if (g.life <= 0) g.mesh.visible = false;
        else {
          const t = 1.0 - g.life / g.maxLife;
          const ease = 1 - Math.pow(1 - t, 2.2);
          g.mesh.scale.setScalar(g.rStart + (g.rEnd - g.rStart) * ease);
          g.mesh.position.y = g.y0 + (g.yEnd - g.y0) * ease;
          g.mesh.rotation.x += g.sX * dt; g.mesh.rotation.y += g.sY * dt; g.mesh.rotation.z += g.sZ * dt;
          g.mat.uniforms.uTime.value = elapsed;
          g.mat.uniforms.uAlpha.value = t < 0.1 ? t / 0.1 : t > 0.65 ? Math.max(0, (1.0 - t) / 0.35) : 1.0;
          activePrimitives++;
        }
      }

      // Tornadoes
      for (let i = 0; i < this.tornadoes.length; i++) {
        const tn = this.tornadoes[i];
        if (tn.life <= 0) continue;
        tn.life -= dt;
        if (tn.life <= 0) tn.mesh.visible = false;
        else {
          const t = 1.0 - tn.life / tn.maxLife;
          const sc = t < 0.15 ? t / 0.15 : t > 0.78 ? Math.max(0.05, (1.0 - t) / 0.22) : 1.0;
          tn.mesh.scale.set(tn.r * sc, tn.h * sc, tn.r * sc);
          tn.mesh.rotation.y += dt * tn.spinSpeed;
          tn.mat.uniforms.uTime.value = elapsed;
          tn.mat.uniforms.uAlpha.value = sc;
          activePrimitives++;
        }
      }

      // Black Holes
      for (let i = 0; i < this.blackHoles.length; i++) {
        const bh = this.blackHoles[i];
        if (bh.life <= 0) continue;
        bh.life -= dt;
        if (bh.life <= 0) bh.group.visible = false;
        else {
          const t = 1.0 - bh.life / bh.maxLife;
          const sc = bh.maxScale * (t < 0.18 ? t / 0.18 : t > 0.8 ? Math.max(0.05, (1.0 - t) / 0.2) : 1.0);
          bh.group.scale.setScalar(sc);
          if (bh.spinSpeed) bh.group.rotation.y += dt * bh.spinSpeed;
          bh.diskMat.uniforms.uTime.value = elapsed;
          bh.diskMat.uniforms.uAlpha.value = t > 0.78 ? Math.max(0, (1.0 - t) / 0.22) : 1.0;
          activePrimitives++;
        }
      }

      // 3D Blooming Lotuses
      for (let i = 0; i < this.lotuses.length; i++) {
        const lt = this.lotuses[i];
        if (lt.life <= 0) continue;
        lt.life -= dt;
        if (lt.life <= 0) lt.group.visible = false;
        else {
          const t = 1.0 - lt.life / lt.maxLife;
          const sc = lt.maxScale * (t < 0.2 ? t / 0.2 : t > 0.8 ? Math.max(0.1, (1.0 - t) / 0.2) : 1.0);
          lt.group.scale.setScalar(sc);
          lt.group.rotation.y += dt * lt.spinSpeed;
          const bloom = Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5);
          for (const pt of lt.petals) {
            pt.mesh.rotation.x = (pt.outer ? 1.18 : 0.68) * bloom + 0.18;
          }
          lt.mat.uniforms.uAlpha.value = t > 0.75 ? Math.max(0, (1.0 - t) / 0.25) : 1.0;
          activePrimitives++;
        }
      }

      // Beams
      for (let i = 0; i < this.beams.length; i++) {
        const b = this.beams[i];
        if (b.life <= 0) continue;
        b.life -= dt;
        if (b.life <= 0) b.group.visible = false;
        else {
          const t = 1.0 - b.life / b.maxLife;
          b.group.scale.set(b.radius * (1 - t * 0.22), Math.min(1, t * 5) * b.height, b.radius * (1 - t * 0.22));
          b.outerMat.uniforms.uTime.value = elapsed;
          b.outerMat.uniforms.uAlpha.value = Math.sin(t * Math.PI);
          b.innerMat.uniforms.uTime.value = elapsed;
          b.innerMat.uniforms.uAlpha.value = Math.sin(t * Math.PI) * 0.92;
          activePrimitives++;
        }
      }

      // Shells
      for (let i = 0; i < this.shells.length; i++) {
        const sh = this.shells[i];
        if (sh.life <= 0) continue;
        sh.life -= dt;
        if (sh.life <= 0) sh.mesh.visible = false;
        else {
          const t = 1.0 - sh.life / sh.maxLife;
          sh.mesh.scale.setScalar(0.5 + Math.pow(t, 0.55) * sh.maxRadius);
          sh.mat.uniforms.uTime.value = elapsed;
          sh.mat.uniforms.uAlpha.value = Math.sin(t * Math.PI) * 0.85;
          activePrimitives++;
        }
      }

      // Fireballs
      for (let i = 0; i < this.fireballs.length; i++) {
        const fb = this.fireballs[i];
        if (fb.life <= 0) continue;
        fb.life -= dt;
        if (fb.life <= 0) fb.mesh.visible = false;
        else {
          const t = 1.0 - fb.life / fb.maxLife;
          fb.mesh.scale.setScalar(fb.maxScale * (0.25 + (1 - Math.pow(1 - Math.min(1, t * 2.2), 3)) * 0.75));
          fb.mat.uniforms.uTime.value = elapsed;
          fb.mat.uniforms.uProg.value = t;
          fb.mat.uniforms.uAlpha.value = t > 0.5 ? Math.max(0, (1.0 - t) / 0.5) : 1.0;
          activePrimitives++;
        }
      }

      // Tidal Waves
      for (let i = 0; i < this.waves.length; i++) {
        const w = this.waves[i];
        if (w.life <= 0) continue;
        w.life -= dt;
        if (w.life <= 0) w.mesh.visible = false;
        else {
          const t = 1.0 - w.life / w.maxLife;
          const r = 1.0 + Math.pow(t, 0.75) * w.rEnd;
          w.mesh.scale.set(r, Math.sin(t * Math.PI) * w.hMax, r);
          w.mesh.rotation.y += dt * w.spinSpeed;
          w.mat.uniforms.uTime.value = elapsed;
          w.mat.uniforms.uAlpha.value = Math.sin(t * Math.PI) * 0.92;
          activePrimitives++;
        }
      }

      // Crystals
      for (let i = 0; i < this.crystals.length; i++) {
        const c = this.crystals[i];
        if (c.life <= 0) continue;
        c.life -= dt;
        if (c.life <= 0) c.mesh.visible = false;
        else {
          const t = 1.0 - c.life / c.maxLife;
          const pop = t < 0.12 ? t / 0.12 : t > 0.76 ? Math.max(0, (1.0 - t) / 0.24) : 1.0;
          c.mesh.scale.set(c.rad, Math.max(0.05, c.maxH * pop), c.rad);
          if (c.levitate > 0) c.mesh.position.y += dt * c.levitate * 0.55;
          c.mat.uniforms.uAlpha.value = t > 0.72 ? Math.max(0, (1.0 - t) / 0.28) : 0.98;
          activePrimitives++;
        }
      }

      // Debris
      for (let i = 0; i < this.debris.length; i++) {
        const d = this.debris[i];
        if (d.life <= 0) continue;
        d.life -= dt;
        if (d.life <= 0) d.mesh.visible = false;
        else {
          const tLife = 1.0 - d.life / d.maxLife;
          d.vy += d.grav * dt;
          d.mesh.position.x += d.vx * dt; d.mesh.position.y += d.vy * dt; d.mesh.position.z += d.vz * dt;
          d.mesh.rotation.x += d.rx * dt; d.mesh.rotation.z += d.rz * dt;
          if (d.mesh.position.y < 0.14) { d.mesh.position.y = 0.14; d.vy = Math.abs(d.vy) * 0.4; d.vx *= 0.72; d.vz *= 0.72; }
          d.mat.uniforms.uAlpha.value = tLife > 0.72 ? Math.max(0, (1.0 - tLife) / 0.28) : 1.0;
          activePrimitives++;
        }
      }

      // Bolts
      for (let i = 0; i < this.bolts.length; i++) {
        const b = this.bolts[i];
        if (b.life <= 0) continue;
        b.life -= dt;
        if (b.life <= 0) b.mesh.visible = false;
        else {
          this._fillBoltVertices(b);
          b.mat.uniforms.uAlpha.value = Math.max(0, b.life / b.maxLife);
          activePrimitives++;
        }
      }

      // Motion Ribbons
      for (let i = 0; i < this.ribbons.length; i++) {
        const rb = this.ribbons[i];
        if (rb.life <= 0) continue;
        rb.life -= dt;
        if (rb.life <= 0) rb.mesh.visible = false;
        else {
          const t = 1.0 - rb.life / rb.maxLife;
          rb.mat.uniforms.uTime.value = elapsed;
          if (rb.mode === "kitsune9") {
            const grow = Math.min(1.0, t * 2.8);
            const fanSpread = (rb.ang - Math.floor(rb.ang / (Math.PI * 2)) * Math.PI * 2);
            const dirMul = rb.swirl < 0 ? -1.4 : rb.swirl > 4 ? 1.3 : 1.0;
            const liftScale = rb.hSpd > 0 ? rb.hSpd : 5.4;
            for (let k = 0; k < rb.segs; k++) {
              const s = (k / (rb.segs - 1)) * grow;
              const sway = Math.sin(s * 5.2 - elapsed * 5.5 * dirMul + rb.phase * 1.9) * (0.45 + s * 1.15);
              const arc = s * rb.rad * 1.15;
              const lift = Math.pow(s, 0.72) * liftScale + Math.sin(s * Math.PI) * (liftScale * 0.35);
              rb.pts[k].set(
                rb.ox + Math.sin(fanSpread) * arc + Math.cos(fanSpread) * sway,
                rb.oy + 0.35 + lift,
                rb.oz - Math.abs(Math.cos(fanSpread)) * arc * 0.72 + Math.sin(elapsed * 3.0 * dirMul + rb.phase) * s * 0.65
              );
            }
          } else {
            for (let k = 0; k < rb.segs - 1; k++) rb.pts[k].copy(rb.pts[k + 1]);
            const head = rb.pts[rb.segs - 1];
            if (rb.mode === "implode") {
              rb.ang += rb.swirl * dt;
              const cr = rb.rad * (1.0 - t * 0.92);
              head.set(rb.ox + Math.cos(rb.ang) * cr, rb.oy + (1.0 - t) * 2.0, rb.oz + Math.sin(rb.ang) * cr);
            } else if (rb.mode === "firework") {
              head.set(rb.ox + Math.cos(rb.ang) * rb.spd * t * 1.15, rb.oy + 0.5 + rb.hSpd * t * 1.6 - 7.5 * t * t, rb.oz + Math.sin(rb.ang) * rb.spd * t * 1.15);
            } else if (rb.mode === "figure8") {
              rb.ang += rb.swirl * dt;
              head.set(rb.ox + Math.sin(rb.ang) * rb.rad, rb.oy + 2.0 + Math.cos(rb.ang * 2) * 1.2, rb.oz + Math.sin(rb.ang * 2) * rb.rad * 0.55);
            } else if (rb.mode === "ground") {
              rb.ang += rb.swirl * 0.45 * dt;
              const cr = 0.6 + t * rb.rad * 1.8;
              head.set(rb.ox + Math.cos(rb.ang) * cr, rb.oy + 0.32 + Math.abs(Math.sin(t * 10)) * 0.4, rb.oz + Math.sin(rb.ang) * cr);
            } else if (rb.mode === "wind") {
              rb.ang += rb.swirl * 0.6 * dt;
              head.set(rb.ox + Math.cos(rb.ang) * rb.rad * 1.4, rb.oy + 1.2 + Math.sin(t * 6 + rb.phase) * 1.2, rb.oz + Math.sin(rb.ang) * rb.rad * 1.4);
            } else {
              rb.ang += rb.swirl * dt;
              const cr = rb.rad * (0.45 + Math.sin(t * Math.PI) * 0.7);
              head.set(rb.ox + Math.cos(rb.ang) * cr, rb.oy + 0.2 + rb.hSpd * t, rb.oz + Math.sin(rb.ang) * cr);
            }
          }
          this._rebuildRibbonMesh(rb);
          rb.mat.uniforms.uAlpha.value = t < 0.12 ? t / 0.12 : t > 0.72 ? Math.max(0, (1.0 - t) / 0.28) : 1.0;
          activePrimitives++;
        }
      }

      // Smokes & Inks (NormalBlending contrast)
      for (let i = 0; i < this.smokes.length; i++) {
        const sm = this.smokes[i];
        if (sm.life <= 0) continue;
        sm.life -= dt;
        if (sm.life <= 0) sm.mesh.visible = false;
        else {
          const t = 1.0 - sm.life / sm.maxLife;
          sm.mesh.position.x += sm.vx * dt; sm.mesh.position.y += sm.vy * dt; sm.mesh.position.z += sm.vz * dt;
          sm.vx *= Math.pow(0.85, dt * 4); sm.vz *= Math.pow(0.85, dt * 4);
          sm.mesh.scale.setScalar(sm.r0 + (sm.r1 - sm.r0) * (1 - Math.pow(1 - t, 2)));
          sm.mat.uniforms.uTime.value = elapsed;
          sm.mat.uniforms.uProg.value = t;
          sm.mat.uniforms.uAlpha.value = t > 0.55 ? Math.max(0, (1.0 - t) / 0.45) : 0.88;
          activePrimitives++;
        }
      }
      for (let i = 0; i < this.inks.length; i++) {
        const ik = this.inks[i];
        if (ik.life <= 0) continue;
        ik.life -= dt;
        if (ik.life <= 0) ik.mesh.visible = false;
        else {
          const t = 1.0 - ik.life / ik.maxLife;
          ik.mesh.scale.setScalar(ik.maxScale * (0.55 + Math.min(1, t * 4) * 0.45));
          ik.mat.uniforms.uTime.value = elapsed;
          ik.mat.uniforms.uAlpha.value = t > 0.65 ? Math.max(0, (1.0 - t) / 0.35) : 0.9;
          activePrimitives++;
        }
      }

      // Anamorphic Flares
      for (let i = 0; i < this.flares.length; i++) {
        const fl = this.flares[i];
        if (fl.life <= 0) continue;
        fl.life -= dt;
        if (fl.life <= 0) fl.mesh.visible = false;
        else {
          const t = 1.0 - fl.life / fl.maxLife;
          if (camera) fl.mesh.quaternion.copy(camera.quaternion);
          const sc = Math.sin(t * Math.PI) * fl.maxW;
          fl.mesh.scale.set(sc * 1.4, sc * 0.7, 1);
          fl.mat.uniforms.uAlpha.value = Math.sin(t * Math.PI);
          activePrimitives++;
        }
      }

      // Single always-visible VFX PointLight
      const l = this._lightState;
      if (l.life > 0) {
        l.life -= dt;
        if (l.life <= 0) this.vfxLight.intensity = 0;
        else this.vfxLight.intensity = l.peak * (l.life / l.maxLife);
      }

      if (activeParticles === 0 && activePrimitives === 0 && this._timeline.length === 0 && l.life <= 0) {
        this.root.visible = false;
        this._isIdle = true;
      }

      this._lastStats = { activeParticles, activePrimitives, totalPlayed: this.totalPlayed };
    }

    getStats() { return this._lastStats || { activeParticles: 0, activePrimitives: 0, totalPlayed: this.totalPlayed }; }

    clear() {
      this._timeline.length = 0;
      this.pools.spark.clear();
      this.pools.star.clear();
      this.pools.flutter.clear();
      for (const arr of [this.slashes, this.weapons, this.sigils, this.gyros, this.tornadoes, this.shells, this.fireballs, this.waves, this.crystals, this.debris, this.bolts, this.ribbons, this.smokes, this.inks, this.flares]) {
        for (const item of arr) {
          item.life = 0;
          item.mesh.visible = false;
          item.mesh.position.set(0, 0, 0);
        }
      }
      for (const g of [this.blackHoles, this.lotuses, this.beams]) {
        for (const item of g) {
          item.life = 0;
          item.group.visible = false;
          item.group.position.set(0, 0, 0);
        }
      }
      this._lightState.life = 0;
      this.vfxLight.intensity = 0;
      this.vfxLight.position.set(0, 2, 0);
      this.root.visible = false;
      this._isIdle = true;
      this._lastStats = { activeParticles: 0, activePrimitives: 0, totalPlayed: this.totalPlayed };
    }
  }

  // ==================== 4. 3,000 MASTER CHOREOGRAPHED VFX COMBINING THE 10,000 ATOMS ====================
  // Helper: Atom ID = familyIdx*1000 + variantIdx*100 + paletteIdx*5 + modIdx + 1
  const _clampIdx = (val, max) => {
    const n = Number(val);
    if (Number.isNaN(n) || n <= 0) return 0;
    if (n >= max) return max;
    return Math.trunc(n);
  };
  const A = (f, v, p, m = 0) =>
    typeof root.vfxAtomId === "function"
      ? root.vfxAtomId(f, v, p, m)
      : _clampIdx(f, 9) * 1000 +
        _clampIdx(v, 9) * 100 +
        _clampIdx(p, 19) * 5 +
        _clampIdx(m, 4) + 1;
  // Families: 0=slash, 1=weapon, 2=sigil, 3=gyro, 4=construct, 5=eruption, 6=lightning, 7=ribbon, 8=contrast, 9=particles
  // Palettes: 0..19 (0..9 core + 10..19 HDR expansion); Modifiers: 0=standard, 1=giant, 2=twin, 3=spiral, 4=hyper

  const MASTER_DEFS = [
    // 1. FIRE (001-010)
    ["fire_torch_slash", "Nhát Chém Đuốc Lửa", "fire", [A(8,1,0), A(0,7,0), A(7,9,0), A(9,1,0)], [[0,0,0.85],[0.03,1,0.9],[0.06,2,0.8],[0.08,3,0.75]], "Song liềm lửa 3D kèm bóng mực tương phản và tia lửa hàn"],
    ["fire_ember_burst", "Hỏa Cầu Địa Chấn", "fire", [A(8,3,0), A(8,0,0), A(4,9,0), A(2,7,0), A(5,5,0), A(9,1,0)], [[0,0,0.9],[0,1,1.0],[0.05,2,0.95],[0.06,3,0.95],[0.08,4,0.9],[0.1,5,1.0]], "Nổ cầu lửa fBm kèm vòng khói than, vết nứt dung nham và đá văng"],
    ["fire_flame_pillar", "Trụ Lửa Địa Ngục", "fire", [A(2,8,0), A(8,4,0), A(4,4,0), A(7,4,0), A(3,3,0), A(9,4,0)], [[0,0,1.0],[0.05,1,0.9],[0.1,2,1.05],[0.12,3,1.0],[0.18,4,0.95],[0.2,5,1.0]], "Cột lửa lõi kép fBm quấn rồng lửa và vòng thánh quang tro bụi"],
    ["fire_phoenix_nova", "Phượng Hoàng Niết Bàn", "fire", [A(2,6,5), A(0,5,0), A(4,9,0), A(7,3,5), A(3,0,0), A(9,8,5)], [[0,0,1.0],[0.06,1,1.0],[0.1,2,0.95],[0.12,3,1.05],[0.16,4,1.1],[0.18,5,0.9]], "Tam liên trảm phượng hoàng, cầu lửa, cánh hoa pháo hoa và lóe sáng ngang"],
    ["fire_meteor_impact", "Thiên Thạch Giáng Lâm", "fire", [A(2,7,0), A(8,0,0), A(1,7,0), A(4,9,0), A(3,0,0), A(5,8,0), A(9,8,0)], [[0,1,1.0],[0,2,1.15],[0.32,0,1.1],[0.33,3,1.1],[0.34,4,1.15],[0.35,5,1.0],[0.35,6,1.1]], "Thiên thạch lao xuống đánh nứt địa chấn 20m, khói than đen & sóng nổ torus"],
    ["fire_inferno_vortex", "Lốc Xoáy Hỏa Ngục", "fire", [A(8,0,0), A(4,0,0), A(7,0,0), A(2,0,0), A(9,4,0)], [[0,0,0.95],[0.04,1,1.05],[0.06,2,1.0],[0.06,3,1.0],[0.12,4,1.05]], "Vòi rồng lửa fBm 11m xoắn DNA lửa cùng vòng khói tro"],
    ["fire_magma_eruption", "Núi Lửa Phun Trào", "fire", [A(8,3,0), A(2,7,0), A(5,2,0), A(4,5,0), A(5,5,0), A(9,1,0)], [[0,0,1.0],[0.04,1,1.05],[0.08,2,1.0],[0.1,3,1.0],[0.12,4,1.1],[0.14,5,1.0]], "Bầy trụ đá hắc diện nóng đỏ trồi khỏi khe nứt dung nham"],
    ["fire_hellfire_ring", "Pháp Trận Hỏa Đạo", "fire", [A(2,0,0), A(3,8,0), A(1,2,0), A(0,3,0), A(9,9,0)], [[0,0,1.05],[0.08,1,0.95],[0.12,2,1.0],[0.2,3,1.05],[0.22,4,0.8]], "Ấn lục mang tinh dựng vòng tròn kiếm cắm đất + đĩa cưa lửa"],
    ["fire_cinder_rain", "Mưa Thiên Thạch Rực Cháy", "fire", [A(1,7,0), A(7,9,0), A(8,4,0), A(2,7,0), A(9,4,0)], [[0,0,0.95],[0.02,1,1.0],[0.24,2,1.0],[0.3,3,1.0],[0.32,4,1.1]], "Thiên thạch kèm đuôi lửa kéo tro bụi và mưa than hồng"],
    ["fire_dragon_breath", "Long Hỏa Cuồng Nộ", "fire", [A(0,4,0), A(7,4,0), A(4,9,0), A(8,0,0), A(9,1,0)], [[0,3,0.9],[0.04,0,1.15],[0.06,1,1.05],[0.1,2,0.9],[0.14,4,1.05]], "Hỏa long rồng lượn phóng nguyệt đao lửa về phía trước"],

    // 2. ICE (011-020)
    ["ice_frost_nova", "Bùng Nổ Sương Giá", "ice", [A(2,4,1), A(8,7,1), A(5,0,1), A(3,0,1), A(9,3,1)], [[0,0,1.1],[0,1,0.95],[0.05,2,1.05],[0.08,3,1.0],[0.1,4,1.05]], "Mạn đà la bông tuyết dựng vòng tinh thể băng và sương xanh thẫm"],
    ["ice_blizzard_swirl", "Bão Tuyết Cuồng Phong", "ice", [A(4,0,1), A(7,8,1), A(2,4,1), A(9,3,1), A(5,6,1)], [[0,2,1.0],[0.04,0,1.05],[0.06,1,1.0],[0.1,3,1.15],[0.14,4,0.9]], "Vòi rồng bão tuyết cuốn đá trọng lực và màn bông tuyết"],
    ["ice_glacier_pillar", "Trụ Băng Vĩnh Cửu", "ice", [A(2,4,1), A(5,1,1), A(1,3,1), A(8,7,1), A(9,3,1), A(9,8,1)], [[0,0,1.05],[0.04,3,0.95],[0.08,1,1.1],[0.14,2,1.05],[0.18,4,1.0],[0.32,5,0.9]], "Bức tường băng thạch dựng đứng cùng loạt giáo băng lao xuống"],
    ["ice_cryo_slash", "Tuyệt Đao Hàn Băng", "ice", [A(8,1,1), A(0,9,1), A(5,3,1), A(9,3,1)], [[0,0,0.85],[0.02,1,1.0],[0.08,2,0.85],[0.1,3,0.9]], "Thiên không tà trảm băng kéo đợt sóng gai pha lê"],
    ["ice_hail_barrage", "Mưa Băng Hủy Diệt", "ice", [A(1,3,1), A(5,4,1), A(2,7,1), A(8,7,1), A(9,3,1)], [[0,0,1.05],[0.1,3,1.0],[0.2,1,1.0],[0.24,2,0.95],[0.26,4,1.1]], "Mưa giáo băng đâm xuống vỡ tung mảnh kính kết giới"],
    ["ice_frozen_sigil", "Ma Trận Hàn Băng", "ice", [A(2,4,1), A(3,1,1), A(1,4,1), A(9,2,1)], [[0,0,1.15],[0.08,1,0.95],[0.14,2,0.95],[0.2,3,1.0]], "Mạn đà la tuyết + thiên cầu tam trục + vòng bia đá cổ ngữ"],
    ["ice_shatter_burst", "Phá Vỡ Pha Lê", "ice", [A(3,4,1), A(5,9,1), A(5,5,1), A(0,2,1), A(9,8,1)], [[0,0,0.95],[0.18,1,1.1],[0.18,2,1.0],[0.2,3,0.95],[0.2,4,1.0]], "Thu tâm kích nổ pha lê đa tầng và song kiếm chữ X"],
    ["ice_permafrost_dome", "Khiên Cầu Vĩnh Cửu", "ice", [A(4,3,1), A(2,4,1), A(3,9,1), A(5,1,1), A(9,3,1)], [[0,1,1.0],[0.04,0,1.0],[0.08,2,0.95],[0.12,3,0.9],[0.14,4,0.95]], "Vòm khiên lục giác lồng thiên cầu và tường băng bảo hộ"],
    ["ice_snowfall_veil", "Đêm Bão Tuyết Lạnh", "ice", [A(2,4,1), A(9,3,1), A(9,2,1), A(7,8,1)], [[0,0,1.0],[0.04,1,1.2],[0.08,2,1.0],[0.1,3,0.95]], "Tuyết rơi nhẹ cuộn cùng ngàn sao lấp lánh"],
    ["ice_subzero_geyser", "Mạch Phun Băng Âm Độ", "ice", [A(4,5,1), A(5,0,1), A(2,7,1), A(9,3,1)], [[0,2,0.95],[0.05,0,1.05],[0.1,1,1.0],[0.14,3,1.0]], "Mạch phun năng lượng băng dựng tinh thể âm độ"],

    // 3. LIGHTNING (021-030)
    ["elec_thunder_strike", "Thiên Lôi Giáng Thế", "lightning", [A(2,5,2), A(8,3,2), A(6,0,2), A(6,1,2), A(3,0,2), A(9,8,2), A(9,9,2)], [[0,1,1.0],[0.02,0,1.05],[0.04,2,1.15],[0.06,3,1.1],[0.07,4,1.05],[0.07,5,1.1],[0.07,6,1.0]], "Thiên lôi phân nhánh đánh nứt lưới hex, mạng nhện sét mặt sân & xung điện"],
    ["elec_chain_arc", "Chuỗi Sét Liên Hoàn", "lightning", [A(6,2,2), A(6,3,2), A(2,5,2), A(9,1,2)], [[0,2,0.9],[0.04,0,1.05],[0.08,1,1.0],[0.1,3,0.95]], "Xích hồ quang nhảy bậc cùng vòng sét Tesla quỹ đạo"],
    ["elec_plasma_orb", "Lõi Hạch Nhân Plasma", "lightning", [A(8,2,2), A(4,9,2), A(6,8,2), A(7,2,2), A(3,1,2)], [[0,0,0.9],[0.04,3,1.0],[0.12,1,1.0],[0.16,2,1.0],[0.2,4,0.95]], "Lõi nhật thực hút hồ quang phát nổ cầu lưới điện plasma"],
    ["elec_static_ring", "Vòng Tĩnh Điện", "lightning", [A(6,4,2), A(3,6,2), A(0,3,2), A(2,5,2)], [[0,3,1.0],[0.04,0,1.05],[0.1,1,1.0],[0.14,2,0.95]], "Lồng tĩnh điện giam cầm kèm sóng gợn điện và toàn phong trảm"],
    ["elec_storm_vortex", "Bão Sấm Sét Xoáy", "lightning", [A(4,0,2), A(6,0,2), A(7,0,2), A(8,6,2), A(9,1,2)], [[0,3,1.0],[0.04,0,1.05],[0.08,2,1.0],[0.12,1,1.0],[0.16,4,1.0]], "Siêu bão vòi rồng sét đánh liên hồi giữa màn sương tối"],
    ["elec_emp_blast", "Xung Từ EMP Hủy Diệt", "lightning", [A(2,9,2), A(3,0,2), A(4,3,2), A(6,1,2), A(9,8,2), A(9,9,2)], [[0,0,1.15],[0.04,2,1.05],[0.08,1,1.15],[0.08,3,1.05],[0.1,4,1.1],[0.1,5,1.0]], "Xung cầu vòm hex + sóng torus EMP và mạng nhện điện"],
    ["elec_volt_slash", "Lôi Kiếm Nhất Kích", "lightning", [A(8,1,2), A(0,2,2), A(6,6,2), A(9,1,2)], [[0,0,0.85],[0.03,1,1.0],[0.06,2,0.95],[0.08,3,0.9]], "Song kiếm chữ X mang theo tia chớp bám lưỡi kiếm"],
    ["elec_ion_pillar", "Pháo Hạt Ion Quỹ Đạo", "lightning", [A(2,5,2), A(4,7,2), A(6,7,2), A(3,0,2), A(9,8,2), A(9,9,2)], [[0,0,1.0],[0.08,1,1.1],[0.12,2,1.05],[0.16,3,1.1],[0.18,4,1.15],[0.18,5,1.0]], "Pháo hạt quỹ đạo giáng thẳng kèm lôi trụ ngược trời"],
    ["elec_spark_fountain", "Mạch Phun Hồ Quang", "lightning", [A(4,5,2), A(6,2,2), A(9,1,2), A(7,3,2)], [[0,0,0.95],[0.06,1,1.0],[0.1,2,1.1],[0.12,3,0.95]], "Mạch phun năng lượng điện tóe tia lửa hàn & sao chổi"],
    ["elec_overcharge_aura", "Quá Tải Siêu Điện", "lightning", [A(3,9,2), A(6,3,2), A(7,5,2), A(9,2,2)], [[0,0,0.95],[0.06,1,1.0],[0.1,2,0.95],[0.14,3,1.0]], "Lồng thiên cầu siêu điện quấn quỹ đạo số 8"],

    // 4. ARCANE (031-040)
    ["arcane_morph_poof", "Biến Hình Ma Pháp", "arcane", [A(2,8,3), A(3,3,3), A(7,0,3), A(9,2,3)], [[0,0,0.85],[0.04,1,0.85],[0.08,2,0.85],[0.1,3,0.9]], "Song ấn luân hồi nâng vòng thánh quang biến hình ma pháp"],
    ["arcane_rune_circle", "Pháp Trận Cổ Ngữ", "arcane", [A(2,1,3), A(3,1,3), A(1,4,3), A(7,0,3), A(9,2,3)], [[0,0,1.15],[0.08,1,1.05],[0.14,2,1.0],[0.18,3,1.0],[0.2,4,1.05]], "Bánh răng thời không quay đồng bộ cùng thiên cầu tam trục & 6 bia đá cổ ngữ"],
    ["arcane_portal_rift", "Cổng Dịch Chuyển", "arcane", [A(3,2,3), A(2,3,3), A(6,2,3), A(7,2,3), A(9,2,3)], [[0,1,1.0],[0.04,0,1.1],[0.1,2,1.0],[0.14,3,1.0],[0.16,4,1.0]], "Cổng sao dựng đứng mở vết nứt không gian & hút ma lực"],
    ["arcane_mana_fountain", "Suối Nguồn Ma Lực", "arcane", [A(4,5,3), A(7,0,3), A(2,8,3), A(9,5,3)], [[0,2,0.95],[0.05,0,0.95],[0.1,1,0.95],[0.14,3,1.05]], "Suối nguồn ma lực dâng cao cùng đàn đom đóm linh hồn"],
    ["arcane_star_barrage", "Mưa Sao Băng Ngân Hà", "arcane", [A(1,7,3), A(7,9,3), A(9,2,3), A(2,8,3)], [[0,0,0.9],[0.03,1,1.0],[0.28,3,1.05],[0.3,2,1.2]], "Sao băng phép lao xuống nổ tung ngàn sao ngân hà"],
    ["arcane_chrono_dome", "Kết Giới Ngưng Đọng", "arcane", [A(2,1,3), A(4,3,3), A(3,1,3), A(9,2,3)], [[0,0,1.1],[0.05,1,1.0],[0.12,2,1.0],[0.18,3,1.0]], "Vòm kết giới lục giác đồng hồ thời gian ngưng đọng"],
    ["arcane_astral_slash", "Trảm Tinh Tú Ngân Hà", "arcane", [A(0,5,3), A(7,7,3), A(9,2,3), A(2,8,3)], [[0,3,0.9],[0.03,0,1.05],[0.08,1,1.0],[0.1,2,1.0]], "Tam liên trảm tinh tú rải ngàn sao ngân hà"],
    ["arcane_sigil_ascend", "Thăng Hoa Ma Đạo", "arcane", [A(2,0,3), A(4,4,3), A(3,3,3), A(5,6,3), A(9,2,3)], [[0,0,1.05],[0.06,1,1.0],[0.12,2,1.0],[0.18,3,0.95],[0.2,4,1.0]], "Trụ cổ ngữ thăng hoa nâng đá trọng lực lơ lửng"],
    ["arcane_spell_implode", "Thu Hồi Lõi Ma Pháp", "arcane", [A(3,4,3), A(7,2,3), A(4,9,3), A(9,8,3)], [[0,0,1.0],[0.04,1,1.05],[0.26,2,1.05],[0.28,3,1.0]], "Vòng thu hút co tâm kích nổ lõi ma pháp rực sáng"],
    ["arcane_prism_burst", "Lăng Kính Đa Sắc", "arcane", [A(5,0,7), A(5,4,3), A(0,2,7), A(9,0,7), A(9,6,3)], [[0,0,1.0],[0.06,1,1.0],[0.1,2,1.0],[0.14,3,1.1],[0.16,4,1.05]], "Pha lê đa sắc vỡ kính kết giới kèm cánh hoa sakura"],

    // 5. VOID (041-050)
    ["void_blackhole_pull", "Hố Đen Nuốt Chửng", "void", [A(8,2,4), A(4,1,4), A(2,3,4), A(3,9,4), A(7,2,4), A(5,6,4), A(9,9,4)], [[0,0,1.05],[0.04,2,1.05],[0.08,1,1.15],[0.12,3,1.0],[0.14,4,1.1],[0.18,5,1.0],[0.2,6,1.0]], "Hố đen tuyệt đối cùng đĩa bồi tụ Kepler, thiên nhãn hư vô & lồng thiên cầu"],
    ["void_shadow_slash", "Ảnh Trảm Đoạt Hồn", "void", [A(8,1,4), A(0,9,4), A(8,9,4), A(9,5,4)], [[0,0,1.0],[0.02,1,1.1],[0.06,2,0.95],[0.1,3,1.0]], "Vết trảm bóng tối tương phản mực đen xé nứt không gian"],
    ["void_abyss_pillar", "Trụ Vực Thẳm Hắc Ám", "void", [A(8,7,4), A(5,2,4), A(4,4,4), A(6,4,4), A(9,5,4)], [[0,0,1.0],[0.04,1,1.05],[0.1,2,1.0],[0.14,3,0.95],[0.18,4,1.0]], "Trụ vực thẳm vây bởi bia hắc diện & lồng tĩnh điện tím"],
    ["void_nightmare_dome", "Lồng Ác Mộng", "void", [A(4,3,4), A(2,3,4), A(1,4,4), A(8,6,4), A(9,5,4)], [[0,3,1.0],[0.04,1,1.05],[0.08,0,1.0],[0.14,2,0.95],[0.18,4,1.0]], "Lồng ác mộng phong ấn bởi 6 bia đá & màn sương tối"],
    ["void_dark_sigil", "Phong Ấn Hắc Ám", "void", [A(2,3,4), A(8,9,4), A(1,2,4), A(0,3,4)], [[0,1,1.0],[0.04,0,1.15],[0.1,2,1.0],[0.16,3,1.0]], "Thiên nhãn hắc ám dựng vòng tròn kiếm phong ấn"],
    ["void_spectral_mist", "Sương Mù Oan Hồn", "void", [A(8,7,4), A(8,6,4), A(7,6,4), A(9,5,4)], [[0,0,1.05],[0.06,1,1.0],[0.1,2,1.0],[0.14,3,1.1]], "Khí hắc diện xoáy thấp cùng rắn bóng tối & oan hồn"],
    ["void_curse_orbit", "Lời Nguyền Vây Hãm", "void", [A(1,5,4), A(3,1,4), A(6,3,4), A(8,8,4)], [[0,3,0.95],[0.06,0,1.0],[0.12,1,0.95],[0.16,2,1.0]], "Phi tiêu & vòng thiên cầu lời nguyền vây siết"],
    ["void_rift_collapse", "Sụp Đổ Chiều Không Gian", "void", [A(8,2,4), A(1,7,4), A(4,1,4), A(5,4,4), A(6,0,4), A(9,9,4)], [[0,0,1.0],[0,1,1.1],[0.3,2,1.05],[0.32,3,1.0],[0.34,4,1.0],[0.35,5,1.0]], "Thiên thạch hư không đánh sập mở hố đen và kính vỡ chiều không gian"],
    ["void_reaper_sweep", "Lưỡi Hái Tử Thần", "void", [A(8,1,9), A(0,7,9), A(0,7,4), A(8,9,4), A(9,1,9)], [[0,0,1.0],[0.02,1,1.15],[0.06,2,1.05],[0.1,3,0.95],[0.12,4,1.0]], "Song liềm tử thần kép đỏ tím chém tan bóng tối"],
    ["void_umbral_rain", "Mưa Bóng Đêm Tận Thế", "void", [A(1,0,4), A(8,6,4), A(2,7,4), A(6,0,4)], [[0,1,1.0],[0.04,0,1.05],[0.2,2,1.0],[0.24,3,1.0]], "Mưa kiếm hắc ám giáng xuống giữa màn sương tối"],

    // 6. HOLY (051-060)
    ["holy_heal_fountain", "Suối Hồi Sinh Thần Thánh", "holy", [A(2,6,5), A(4,5,5), A(7,0,6), A(9,0,5), A(9,2,5)], [[0,0,1.0],[0.04,1,0.95],[0.08,2,0.95],[0.12,3,1.0],[0.14,4,1.0]], "Suối hồi sinh vàng lục cùng cánh hoa và ngàn sao lấp lánh"],
    ["holy_divine_pillar", "Thánh Quang Giáng Thế", "holy", [A(2,8,5), A(4,7,5), A(3,3,5), A(1,1,5), A(9,8,5), A(9,9,5)], [[0,0,1.1],[0.08,1,1.1],[0.12,2,1.0],[0.18,3,1.0],[0.24,4,1.1],[0.24,5,1.0]], "Pháo thánh quang 18m giáng thế kèm đại thánh kiếm & vòng thiên sứ"],
    ["holy_sanctuary_dome", "Thánh Vực Bất Khả Xâm", "holy", [A(4,3,5), A(2,6,5), A(3,7,5), A(9,2,5)], [[0,1,1.05],[0.04,0,1.05],[0.1,2,1.0],[0.16,3,1.05]], "Vòm thánh vực bảo hộ đỉnh vương miện thiên sứ"],
    ["holy_angel_halo", "Hào Quang Thiên Sứ", "holy", [A(3,7,5), A(0,5,5), A(7,5,5), A(9,0,5)], [[0,0,1.0],[0.06,1,0.95],[0.1,2,0.95],[0.12,3,1.0]], "Vương miện thiên sứ xoay hào quang cùng cánh hoa vàng"],
    ["holy_sun_nova", "Thái Dương Bộc Phát", "holy", [A(4,9,5), A(3,0,5), A(3,5,5), A(2,8,5), A(9,8,5), A(9,9,5)], [[0,3,1.1],[0.04,0,1.1],[0.08,1,1.15],[0.1,2,1.05],[0.12,4,1.2],[0.12,5,1.0]], "Mặt trời bùng nổ vành đai hành tinh nghiêng rực cháy"],
    ["holy_purify_ring", "Sóng Thanh Tẩy Vô Cực", "holy", [A(2,9,5), A(3,0,5), A(3,6,5), A(9,2,5)], [[0,0,1.15],[0.04,1,1.15],[0.12,2,1.1],[0.16,3,1.05]], "Sóng thanh tẩy mở rộng dọn sạch toàn bộ bóng tối"],
    ["holy_grace_rain", "Mưa Ân Sủng Ngàn Sao", "holy", [A(1,0,5), A(9,2,5), A(9,0,5), A(2,6,5)], [[0,3,1.0],[0.04,0,0.95],[0.1,1,1.15],[0.14,2,1.0]], "Mưa thánh kiếm và ngàn sao rơi xuống trận đồ sen vàng"],
    ["holy_radiant_slash", "Thánh Kiếm Phán Quyết", "holy", [A(0,6,5), A(1,1,5), A(2,7,5), A(9,8,5)], [[0,0,1.05],[0.1,1,1.05],[0.18,2,1.0],[0.2,3,1.0]], "Đòn chém giáng xuống & đại thánh kiếm cắm xuống đất"],
    ["holy_resurrect_beam", "Hồi Sinh Huyền Quang", "holy", [A(4,2,5), A(4,4,5), A(7,0,5), A(9,0,5)], [[0,0,1.0],[0.06,1,1.0],[0.1,2,1.0],[0.14,3,1.1]], "Đài hoa sen vàng nở rộ đưa cột huyền quang lên trời"],
    ["holy_gold_bless", "Phước Lành Hoàng Kim", "holy", [A(2,1,5), A(3,3,5), A(9,2,5), A(1,9,5)], [[0,0,1.05],[0.08,1,0.95],[0.12,2,1.0],[0.16,3,0.95]], "Ấn đồng hồ hoàng kim xoay vạn kiếm ban phước"],

    // 7. NATURE (061-070)
    ["nat_poison_cloud", "Bão Mây Độc Tố", "nature", [A(8,0,6), A(4,9,6), A(5,7,6), A(9,5,6)], [[0,0,1.0],[0.04,1,0.95],[0.08,2,0.95],[0.12,3,1.0]], "Mây khói tối độc tố kết tinh gai rừng & bào tử"],
    ["nat_spore_burst", "Nấm Ma Phát Tán Bào Tử", "nature", [A(4,2,6), A(9,0,6), A(9,5,6), A(2,6,6)], [[0,3,1.0],[0.04,0,0.95],[0.12,1,1.1],[0.14,2,1.05]], "Hoa sen bào tử ngọc bích phát tán đom đóm & cánh hoa"],
    ["nat_acid_geyser", "Mạch Phun Axit Địa Ngục", "nature", [A(4,5,6), A(2,7,6), A(5,7,6), A(8,3,6)], [[0,3,1.0],[0.04,1,1.0],[0.08,0,1.05],[0.12,2,1.0]], "Mạch phun axit ăn mòn nứt nền đá mọc đầy gai độc"],
    ["nat_vine_helix", "Cổ Mộc Trói Buộc", "nature", [A(7,4,6), A(5,7,6), A(2,6,6), A(9,0,6)], [[0,2,1.0],[0.05,0,1.0],[0.1,1,1.05],[0.14,3,1.0]], "Rồng dây leo xoắn siết quanh rừng gai cổ thụ"],
    ["nat_blossom_swirl", "Cơn Lốc Hoa Đom Đóm", "nature", [A(2,6,7), A(4,2,7), A(7,8,6), A(9,0,7), A(9,5,6)], [[0,0,1.05],[0.05,1,1.15],[0.1,2,1.0],[0.14,3,1.35],[0.16,4,1.15]], "Đài hoa sen 3D nở rộ tung lốc cánh hoa sakura & đom đóm"],
    ["nat_venom_ring", "Vòng Nọc Độc Tử Thần", "nature", [A(3,8,6), A(5,0,6), A(0,3,6), A(8,6,6)], [[0,3,0.95],[0.04,0,1.0],[0.08,1,1.0],[0.14,2,1.0]], "Đĩa cưa nọc độc & toàn phong trảm dựng tinh thể xanh"],
    ["nat_leaf_tornado", "Cuồng Phong Lục Bão", "nature", [A(4,0,6), A(7,8,6), A(9,0,6), A(5,6,6)], [[0,0,1.05],[0.06,1,1.0],[0.1,2,1.25],[0.14,3,0.95]], "Cuồng phong vòi rồng cuốn ngàn lá cây bay lượn 3D"],
    ["nat_fungal_nova", "Sóng Nấm Đêm Ngọc Bích", "nature", [A(5,3,6), A(3,0,6), A(2,6,6), A(9,5,6)], [[0,2,1.0],[0.04,1,1.0],[0.08,0,1.05],[0.14,3,1.05]], "Sóng gai xoắn ngọc bích bung sáng cả thảm cỏ đêm"],
    ["nat_thorn_slash", "Trảm Gai Rừng Độc", "nature", [A(0,4,6), A(5,7,6), A(8,1,6), A(9,0,6)], [[0,2,0.85],[0.02,0,1.05],[0.08,1,0.95],[0.12,3,1.0]], "Nguyệt đao phóng xa rạch đất dựng hàng gai độc"],
    ["nat_forest_spirit", "Tinh Linh Cổ Thụ", "nature", [A(4,2,6), A(9,5,6), A(7,5,6), A(3,3,6)], [[0,0,1.0],[0.06,2,1.0],[0.1,1,1.15],[0.16,3,0.95]], "Đài sen tinh linh hội tụ đom đóm theo quỹ đạo số 8"],

    // 8. WATER (071-080)
    ["wat_aqua_splash", "Sóng Nước Tung Tóe", "water", [A(4,8,1), A(4,5,1), A(3,6,1), A(9,1,1)], [[0,0,0.95],[0.04,1,0.95],[0.08,2,1.0],[0.1,3,1.0]], "Sóng thủy triều cuộn kết hợp mạch phun tung tóe"],
    ["wat_tidal_ring", "Sóng Triều Cuồn Cuộn", "water", [A(4,8,1), A(0,3,1), A(2,9,1), A(7,6,1)], [[0,2,1.05],[0.04,0,1.15],[0.1,1,1.0],[0.14,3,1.0]], "Sóng thủy triều dâng cao 3.2m quét xoáy khắp sân"],
    ["wat_geyser_spout", "Suối Phun Giếng Ngọc", "water", [A(4,5,8), A(4,8,8), A(3,3,8), A(9,2,8)], [[0,0,1.05],[0.06,1,1.0],[0.12,2,1.0],[0.16,3,1.05]], "Cột giếng ngọc phun trào tạo sóng lan tỏa"],
    ["wat_whirlpool", "Xoáy Thủy Quái Thẳm", "water", [A(4,0,1), A(8,7,1), A(7,2,1), A(4,8,1)], [[0,1,1.0],[0.04,0,1.0],[0.08,2,1.05],[0.14,3,1.0]], "Xoáy nước vòi rồng thẳm hút dòng nước vào tâm"],
    ["wat_bubble_stream", "Bong Bóng Giếng Cổ", "water", [A(9,5,8), A(3,3,8), A(7,0,8), A(2,9,8)], [[0,3,0.95],[0.04,1,0.95],[0.08,2,0.95],[0.12,0,1.05]], "Bong bóng đom đóm ngọc bay lên giữa vòng nâng"],
    ["wat_mist_veil", "Sương Mù Làng Cổ", "water", [A(8,6,1), A(8,7,8), A(2,9,1), A(9,3,1)], [[0,0,1.05],[0.06,1,1.0],[0.1,2,1.0],[0.14,3,1.0]], "Màn sương lạnh giếng cổ phủ khắp khoảng sân"],
    ["wat_frost_wave", "Sóng Lạnh Thủy Tinh", "water", [A(4,8,1), A(5,0,1), A(2,4,1), A(9,3,1)], [[0,2,1.0],[0.04,0,1.05],[0.12,1,1.0],[0.16,3,1.0]], "Sóng nước kết tinh tức thời thành vòng pha lê"],
    ["wat_tsunami_slash", "Thủy Long Cuồng Trảm", "water", [A(0,4,1), A(4,8,1), A(7,4,1), A(9,1,1)], [[0,0,1.1],[0.04,1,1.0],[0.08,2,1.05],[0.12,3,1.0]], "Thủy long rồng lượn phóng lưỡi kiếm sóng thần"],
    ["wat_rain_curtain", "Cơn Mưa Giông Đêm", "water", [A(9,7,1), A(6,0,2), A(3,6,1), A(8,6,1)], [[0,3,1.0],[0.02,0,1.15],[0.1,1,1.05],[0.16,2,1.0]], "Màn mưa rào xối xả kèm thiên lôi rạch đêm"],
    ["wat_deep_aura", "Hào Quang Đại Dương", "water", [A(4,3,1), A(4,8,1), A(7,5,1), A(2,9,1)], [[0,3,1.0],[0.04,0,0.95],[0.1,1,0.9],[0.14,2,0.95]], "Trường thủy lực vòm bảo hộ & sóng đại dương"],

    // 9. COMBAT (081-090)
    ["cmb_wood_hit", "Đập Trúng Vật Thể", "combat", [A(8,1,0), A(0,0,0), A(5,5,9), A(9,1,0)], [[0,0,0.8],[0.02,1,0.8],[0.04,2,0.8],[0.06,3,0.9]], "Đòn đánh trúng nảy lửa tóe mảnh vỡ & tia lửa hàn"],
    ["cmb_catch_banish", "Bắt Gọn Kết Liễu", "combat", [A(2,8,9), A(1,2,9), A(4,4,9), A(6,0,5), A(9,8,9), A(9,9,9)], [[0,0,1.0],[0.06,1,1.0],[0.14,2,1.0],[0.2,3,1.0],[0.22,4,1.05],[0.22,5,0.95]], "Vòng tròn kiếm vây bắt & cột quang kết liễu Phe Trốn"],
    ["cmb_crit_explosion", "Đòn Chí Mạng Tối Thượng", "combat", [A(8,1,9), A(0,2,9), A(4,9,9), A(6,1,5), A(2,7,9), A(9,8,9), A(9,9,9)], [[0,0,0.95],[0.02,1,1.05],[0.08,2,1.0],[0.1,3,1.05],[0.1,4,1.05],[0.12,5,1.15],[0.12,6,1.05]], "Chém X chí mạng kích nổ khe nứt, mạng sét & lóe sáng ngang"],
    ["cmb_steel_spark", "Tia Lửa Kiếm Thép", "combat", [A(0,1,5), A(9,1,5), A(6,6,5), A(9,8,5)], [[0,0,0.9],[0.02,1,1.1],[0.04,2,0.9],[0.06,3,0.85]], "Kiếm thép va chạm tóe mưa tia lửa hàn HDR"],
    ["cmb_shockwave_slam", "Địa Chấn Đập Đất", "combat", [A(8,3,0), A(2,7,0), A(5,8,0), A(5,5,0), A(3,0,5), A(9,9,0)], [[0,0,1.05],[0.02,1,1.1],[0.04,2,1.05],[0.04,3,1.15],[0.06,4,1.1],[0.06,5,1.0]], "Cú dậm vỡ đất dựng vành hố đá & sóng nổ torus"],
    ["cmb_whirlwind_cleave", "Bão Kiếm Toàn Diện", "combat", [A(8,1,9), A(0,8,9), A(0,3,5), A(3,8,9), A(9,1,9)], [[0,0,0.95],[0.02,1,1.05],[0.1,2,1.1],[0.14,3,1.0],[0.16,4,1.0]], "Lồng kiếm Phán Quyết 6 hướng + toàn phong trảm 360°"],
    ["cmb_shield_deflect", "Phản Đòn Giáp Thép", "combat", [A(4,3,1), A(3,2,5), A(5,4,1), A(9,1,5)], [[0,0,0.9],[0.02,1,0.9],[0.08,2,0.95],[0.1,3,0.95]], "Khiên lục giác bật vỡ mảnh kính phản đòn"],
    ["cmb_berserk_aura", "Cuồng Nộ Huyết Khí", "combat", [A(8,4,9), A(4,4,9), A(7,4,9), A(6,7,9), A(9,4,9)], [[0,0,0.95],[0.04,1,1.0],[0.08,2,1.0],[0.14,3,1.0],[0.16,4,1.0]], "Huyết khí cuồng nộ rồng đỏ & sét ngược lên trời"],
    ["cmb_execute_drop", "Thiên Kiếm Trảm Tử", "combat", [A(8,2,9), A(1,1,5), A(1,0,9), A(0,2,9), A(2,7,9), A(3,0,5), A(9,8,9)], [[0,0,0.95],[0.04,1,1.25],[0.26,4,1.1],[0.28,3,1.1],[0.28,5,1.1],[0.28,6,1.15],[0.32,2,1.05]], "Đại thánh kiếm giáng xuống kéo theo mưa 9 thanh kiếm cắm sân & sóng nổ"],
    ["cmb_dust_dash", "Lướt Bóng Siêu Tốc", "combat", [A(8,0,1), A(0,4,1), A(7,8,1), A(9,1,1)], [[0,0,0.85],[0.02,1,0.95],[0.04,2,0.95],[0.08,3,0.85]], "Luồng gió tốc độ để lại nguyệt đao & khói bụi"],

    // 10. PROPHUNT (091-100)
    ["ph_lantern_radar", "Radar Đèn Lồng Quét", "prophunt", [A(2,9,8), A(3,0,8), A(4,3,8), A(6,1,8), A(9,8,8)], [[0,0,1.25],[0.05,1,1.25],[0.08,2,1.2],[0.12,3,1.1],[0.14,4,1.0]], "Sóng radar sonar 16m quét toàn bộ Làng Cáo"],
    ["ph_taunt_whistle", "Huýt Sáo Khiêu Khích", "prophunt", [A(2,2,5), A(3,3,5), A(9,6,5), A(9,2,5)], [[0,0,1.0],[0.04,1,1.0],[0.08,2,1.15],[0.1,3,1.05]], "Ấn đền hồ ly phát pháo giấy & ngàn sao trêu ngươi"],
    ["ph_prop_lock_seal", "Phong Ấn Khóa Góc [F]", "prophunt", [A(2,2,8), A(3,1,8), A(1,4,8), A(9,5,8)], [[0,0,0.85],[0.04,1,0.8],[0.08,2,0.8],[0.1,3,0.9]], "Ấn khóa cổ ngữ & thiên cầu bảo vệ vật biến hình"],
    ["ph_fox_spirit_flame", "Hồ Ly Đêm Lửa Lam", "prophunt", [A(2,2,8), A(8,7,8), A(4,6,8), A(1,9,8), A(9,5,8), A(9,8,8)], [[0,1,0.95],[0.04,0,1.1],[0.08,2,1.15],[0.16,3,1.0],[0.2,4,1.1],[0.22,5,0.95]], "9 đuôi lửa hồ ly lam tím xòe rộng trên ấn đền hồ ly cùng vạn kiếm hào quang"],
    ["ph_well_wish_glow", "Giếng Ngọc Ban Phước", "prophunt", [A(2,6,8), A(4,2,8), A(4,5,8), A(7,0,8), A(9,0,8)], [[0,0,1.05],[0.05,1,1.05],[0.1,2,1.0],[0.14,3,1.0],[0.18,4,1.05]], "Đài sen giếng ngọc bung nở đưa linh khí lên trời"],
    ["ph_hunter_bloodlust", "Cuồng Huyết Săn Mồi", "prophunt", [A(8,1,9), A(0,8,9), A(6,3,9), A(3,9,9), A(9,1,9)], [[0,0,0.95],[0.03,1,1.0],[0.08,2,1.0],[0.12,3,0.95],[0.16,4,1.0]], "Lồng kiếm săn mồi & vòng sét Tesla truy sát"],
    ["ph_decoy_confetti", "Pháo Giấy Trêu Ngươi", "prophunt", [A(9,6,5), A(9,6,7), A(7,3,8), A(2,2,5)], [[0,3,0.95],[0.04,0,1.2],[0.08,1,1.2],[0.1,2,1.05]], "Pháo giấy đa sắc 3D & sao chổi bay tung trời"],
    ["ph_midnight_chime", "Chuông Đêm Giao Thời", "prophunt", [A(2,1,3), A(3,7,5), A(3,0,3), A(9,2,3)], [[0,0,1.1],[0.05,1,1.05],[0.1,2,1.15],[0.14,3,1.05]], "Đồng hồ điểm chuông giao thời lan sóng rung chuyển"],
    ["ph_firework_gold", "Pháo Hoa Hoàng Kim", "prophunt", [A(7,3,5), A(7,3,7), A(9,6,5), A(9,2,5), A(9,8,5)], [[0,0,1.15],[0.12,1,1.15],[0.18,2,1.1],[0.2,3,1.2],[0.22,4,1.0]], "Pháo hoa vàng hồng bung nở nhiều đợt trên nền trời đêm"],
    ["ph_grand_finale", "Đại Lễ Hội Làng Cáo", "prophunt", [A(2,2,8), A(3,1,5), A(4,2,7), A(1,0,8), A(7,3,5), A(6,0,8), A(9,6,5), A(9,8,5)], [[0,0,1.25],[0.05,1,1.1],[0.12,2,1.25],[0.2,3,1.05],[0.28,4,1.15],[0.32,5,1.05],[0.36,6,1.25],[0.38,7,1.1]], "Siêu đại chiêu hội tụ Ấn Hồ Ly, Thiên Cầu Hoàng Kim, Đài Sen 3D, Mưa Kiếm & Pháo Hoa"],
  ];

  const VFX_CATALOG = MASTER_DEFS.map((m, idx) => {
    const atomIds = m[3];
    const atomMeta = root.VFX_ATOM_BY_ID && atomIds.length ? root.VFX_ATOM_BY_ID[atomIds[0]] : null;
    const stages = m[4].map((st) => ({ t: st[0], atom: atomIds[st[1]] || atomIds[0], s: st[2] }));
    return {
      id: idx + 1,
      key: m[0],
      name: m[1],
      cat: m[2],
      cA: atomMeta ? atomMeta.cCore : 0xffb84d,
      cB: atomMeta ? atomMeta.cMid : 0x4df3d8,
      atoms: atomIds,
      stages,
      desc: m[5],
    };
  });

  // ==================== 5. DETERMINISTIC 2,900-RECIPE MASTER VFX COMPOSER (#0101-#3000) ====================
  (function composeMasterCatalog() {
    const ATOM_BY_ID = root.VFX_ATOM_BY_ID || Object.create(null);
    const canonSig = (stages) =>
      stages
        .map(
          (st) =>
            st.t.toFixed(2) +
            ":" +
            st.atom +
            ":" +
            st.s.toFixed(2) +
            ":" +
            (st.ox || 0).toFixed(1) +
            ":" +
            (st.oy || 0).toFixed(1) +
            ":" +
            (st.oz || 0).toFixed(1) +
            ":" +
            (st.yawOff || 0).toFixed(2)
        )
        .join("|");

    const usedKeys = new Set();
    const usedNames = new Set();
    const usedSigs = new Set();
    for (let i = 0; i < VFX_CATALOG.length; i++) {
      usedKeys.add(VFX_CATALOG[i].key);
      usedNames.add(VFX_CATALOG[i].name);
      usedSigs.add(canonSig(VFX_CATALOG[i].stages));
    }

    let seed = 0x5f3759df;
    const rand = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const randInt = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];
    const round2 = (v) => Math.round(v * 100) / 100;
    const round1 = (v) => Math.round(v * 10) / 10;

    const CAT_PROFILES = {
      fire: {
        palettes: [0, 10, 5, 9, 15, 19],
        ant: [[8, 0], [8, 3], [2, 0], [2, 7], [3, 4], [1, 7]],
        imp: [[0, 0], [0, 4], [0, 7], [4, 0], [4, 4], [4, 5], [4, 9], [5, 2], [5, 8], [1, 7]],
        chn: [[7, 4], [7, 9], [3, 0], [3, 8], [0, 5], [5, 5], [6, 7]],
        aft: [[9, 1], [9, 4], [9, 8], [9, 9], [8, 4], [3, 0]],
        anchor8: [0, 1, 3, 4, 9],
        prefixes: [
          ["hoa_nguc", "Hỏa Ngục"], ["xich_diem", "Xích Diễm"], ["liet_hoa", "Liệt Hỏa"], ["phuong_hoang", "Phượng Hoàng"],
          ["dung_nham", "Dung Nham"], ["thien_thach", "Thiên Thạch"], ["cuong_viem", "Cuồng Viêm"], ["thanh_viem", "Thanh Viêm"],
          ["thieu_dot", "Thiêu Đốt"], ["hoang_hon", "Hoàng Hôn"], ["long_viem", "Long Viêm"], ["tinh_hoa", "Tinh Hỏa"],
          ["hac_diem", "Hắc Diễm"], ["bich_hoa", "Bích Hỏa"], ["cuu_u", "Cửu U"], ["phan_thien", "Phần Thiên"],
        ],
        cores: [
          ["tram", "Trảm"], ["boc_pha", "Bộc Phá"], ["tru_quang", "Trụ Quang"], ["vong_xoay", "Vòng Xoáy"],
          ["dia_chan", "Địa Chấn"], ["thien_vu", "Thiên Vũ"], ["long_tuc", "Long Tức"], ["phap_tran", "Pháp Trận"],
          ["vu_no", "Vụ Nổ"], ["kiem_anh", "Kiếm Ảnh"], ["con_loc", "Cơn Lốc"], ["hoa_cau", "Hỏa Cầu"],
          ["nhat_kich", "Nhất Kích"], ["lien_hoan", "Liên Hoàn"], ["tinh_the", "Tinh Thể"], ["bao_tap", "Bão Táp"],
        ],
        suffixes: [
          ["tan_tro", "Tàn Tro"], ["vo_cuc", "Vô Cực"], ["khuynh_thanh", "Khuynh Thành"], ["tuyet_dinh", "Tuyệt Đỉnh"],
          ["doat_menh", "Đoạt Mệnh"], ["phan_quyet", "Phán Quyết"], ["luu_tinh", "Lưu Tinh"], ["thien_dia", "Thiên Địa"],
          ["liet_khong", "Liệt Không"], ["cuong_no", "Cuồng Nộ"], ["liet_tran", "Liệt Trận"], ["bat_diet", "Bất Diệt"],
          ["vinh_hang", "Vĩnh Hằng"], ["huy_diet", "Hủy Diệt"],
        ],
      },
      ice: {
        palettes: [1, 11, 17, 3, 18, 8],
        ant: [[2, 4], [8, 7], [3, 4], [2, 8], [8, 6], [1, 3]],
        imp: [[5, 0], [5, 1], [5, 3], [5, 4], [5, 9], [4, 0], [4, 3], [4, 5], [0, 9], [1, 3]],
        chn: [[7, 8], [3, 1], [3, 9], [5, 6], [0, 2], [1, 4], [7, 0]],
        aft: [[9, 3], [9, 2], [9, 8], [8, 7], [3, 0], [3, 6]],
        anchor8: [1, 6, 7, 8, 9],
        prefixes: [
          ["han_bang", "Hàn Băng"], ["suong_gia", "Sương Giá"], ["tuyet_vuc", "Tuyết Vực"], ["am_do", "Âm Độ"],
          ["thien_son", "Thiên Sơn"], ["bang_ha", "Băng Hà"], ["huyen_bang", "Huyền Băng"], ["thuy_tinh", "Thủy Tinh"],
          ["tuyet_nguyet", "Tuyết Nguyệt"], ["lam_ngoc", "Lam Ngọc"], ["dong_cung", "Đông Cứng"], ["cuc_han", "Cực Hàn"],
          ["co_han", "Cô Hàn"], ["bang_phong", "Băng Phong"], ["tuyet_hoa", "Tuyết Hoa"], ["nguyet_han", "Nguyệt Hàn"],
        ],
        cores: [
          ["ket_gioi", "Kết Giới"], ["tinh_the", "Tinh Thể"], ["thuong_hai", "Thương Hải"], ["tru_bang", "Trụ Băng"],
          ["tuong_thanh", "Tường Thành"], ["mua_giao", "Mưa Giáo"], ["nhan_tram", "Nhẫn Trảm"], ["man_da_la", "Mạn Đà La"],
          ["con_bao", "Cơn Bão"], ["vong_xoay", "Vòng Xoáy"], ["gai_nhon", "Gai Nhọn"], ["guom_bang", "Gươm Băng"],
          ["mach_phun", "Mạch Phun"], ["pha_vo", "Phá Vỡ"], ["thien_cau", "Thiên Cầu"], ["suong_mu", "Sương Mù"],
        ],
        suffixes: [
          ["vinh_cuu", "Vĩnh Cửu"], ["tinh_lang", "Tĩnh Lặng"], ["vo_tan", "Vô Tận"], ["lanh_leo", "Lạnh Lẽo"],
          ["tram_nam", "Trăm Năm"], ["bac_cuc", "Bắc Cực"], ["tuyet_doi", "Tuyệt Đối"], ["ngung_dong", "Ngưng Đọng"],
          ["thanh_khiet", "Thanh Khiết"], ["chieu_sang", "Chiếu Sáng"], ["vo_vun", "Vỡ Vụn"], ["phong_an", "Phong Ấn"],
          ["han_thien", "Hàn Thiên"], ["thau_xuong", "Thấu Xương"],
        ],
      },
      lightning: {
        palettes: [2, 12, 8, 10, 13, 18],
        ant: [[2, 5], [2, 9], [8, 3], [8, 2], [3, 4], [6, 1]],
        imp: [[6, 0], [6, 1], [6, 4], [6, 7], [6, 8], [4, 0], [4, 7], [4, 9], [0, 2], [0, 8]],
        chn: [[6, 2], [6, 3], [6, 6], [6, 9], [3, 0], [3, 9], [7, 5]],
        aft: [[9, 1], [9, 8], [9, 9], [9, 2], [3, 6], [8, 6]],
        anchor8: [1, 2, 3, 6, 9],
        prefixes: [
          ["thien_loi", "Thiên Lôi"], ["cuong_dien", "Cuồng Điện"], ["ho_quang", "Hồ Quang"], ["tesla", "Tesla"],
          ["sieu_ap", "Siêu Áp"], ["loi_quang", "Lôi Quang"], ["sam_set", "Sấm Sét"], ["xung_tu", "Xung Từ"],
          ["van_dien", "Vạn Điện"], ["hoang_kim", "Hoàng Kim"], ["bach_loi", "Bạch Lôi"], ["cuu_thien", "Cửu Thiên"],
          ["tu_dien", "Từ Điện"], ["tinh_dien", "Tĩnh Điện"], ["plasma", "Plasma"], ["cao_the", "Cao Thế"],
        ],
        cores: [
          ["phan_nhanh", "Phân Nhánh"], ["luoi_set", "Lưới Sét"], ["chuoi_xich", "Chuỗi Xích"], ["phap_tran", "Pháp Trận"],
          ["cuc_quang", "Cực Quang"], ["loi_kiem", "Lôi Kiếm"], ["phao_ion", "Pháo Ion"], ["long_giam", "Lồng Giam"],
          ["mang_nhen", "Mạng Nhện"], ["xoay_bao", "Xoáy Bão"], ["vong_quy_dao", "Vòng Quỹ Đạo"], ["tia_xa", "Tia Xạ"],
          ["hac_nhan", "Hạch Nhân"], ["xung_chan", "Xung Chấn"], ["loi_tru", "Lôi Trụ"], ["sieu_tai", "Siêu Tải"],
        ],
        suffixes: [
          ["giang_the", "Giáng Thế"], ["lien_hoan", "Liên Hoàn"], ["tuc_thoi", "Tức Thời"], ["vo_han", "Vô Hạn"],
          ["huy_diet", "Hủy Diệt"], ["xuyen_thau", "Xuyên Thấu"], ["chan_dong", "Chấn Động"], ["quang_toc", "Quang Tốc"],
          ["cuong_bao", "Cuồng Bạo"], ["ap_dao", "Áp Đảo"], ["thien_phat", "Thiên Phạt"], ["tu_truong", "Từ Trường"],
          ["cuc_han", "Cực Hạn"], ["xich_long", "Xích Long"],
        ],
      },
      arcane: {
        palettes: [3, 13, 4, 8, 11, 7],
        ant: [[2, 0], [2, 1], [2, 8], [3, 4], [8, 2], [2, 6]],
        imp: [[3, 1], [3, 2], [4, 2], [4, 3], [4, 4], [4, 5], [1, 4], [1, 9], [0, 5], [5, 4]],
        chn: [[7, 0], [7, 2], [7, 5], [7, 7], [3, 3], [5, 6], [6, 2]],
        aft: [[9, 2], [9, 5], [9, 8], [9, 0], [2, 8], [3, 7]],
        anchor8: [1, 2, 6, 8, 9],
        prefixes: [
          ["huyen_bi", "Huyền Bí"], ["ma_phap", "Ma Pháp"], ["co_ngu", "Cổ Ngữ"], ["thoi_khong", "Thời Không"],
          ["tinh_tu", "Tinh Tú"], ["ngan_ha", "Ngân Hà"], ["lang_kinh", "Lăng Kính"], ["bi_truyen", "Bí Truyền"],
          ["hoan_ao", "Hoán Ảo"], ["tu_vi", "Tử Vi"], ["thang_hoa", "Thăng Hoa"], ["luan_hoi", "Luân Hồi"],
          ["tinh_van", "Tinh Vân"], ["thai_co", "Thái Cổ"], ["phap_su", "Pháp Sư"], ["ao_anh", "Ảo Ảnh"],
        ],
        cores: [
          ["phap_tran", "Pháp Trận"], ["cong_sao", "Cổng Sao"], ["banh_rang", "Bánh Răng"], ["bia_da", "Bia Đá"],
          ["suoi_ma", "Suối Ma"], ["thien_cau", "Thiên Cầu"], ["kiem_anh", "Kiếm Ảnh"], ["sao_bang", "Sao Băng"],
          ["ket_gioi", "Kết Giới"], ["loi_nang", "Lõi Năng"], ["chuoi_dna", "Chuỗi DNA"], ["da_sac", "Đa Sắc"],
          ["quy_dao", "Quỹ Đạo"], ["luan_ban", "Luân Bàn"], ["tinh_linh", "Tinh Linh"], ["anh_sang", "Ánh Sáng"],
        ],
        suffixes: [
          ["ngan_nam", "Ngàn Năm"], ["vinh_vien", "Vĩnh Viễn"], ["da_chieu", "Đa Chiều"], ["khoi_nguyen", "Khởi Nguyên"],
          ["ngung_dong", "Ngưng Đọng"], ["thang_thien", "Thăng Thiên"], ["huyen_ao", "Huyền Ảo"], ["vo_tan", "Vô Tận"],
          ["tinh_khi", "Tinh Khí"], ["ky_nguyen", "Kỷ Nguyên"], ["bien_ao", "Biến Ảo"], ["tuyet_dieu", "Tuyệt Diệu"],
          ["cuu_trung", "Cửu Trùng"], ["khai_mo", "Khai Mở"],
        ],
      },
      void: {
        palettes: [4, 14, 9, 8, 13, 18],
        ant: [[8, 2], [8, 7], [8, 8], [2, 3], [8, 1], [3, 4]],
        imp: [[4, 1], [4, 3], [4, 4], [0, 7], [0, 9], [1, 0], [1, 2], [5, 2], [5, 4], [6, 4]],
        chn: [[8, 9], [7, 2], [7, 6], [3, 9], [5, 6], [6, 0], [1, 5]],
        aft: [[8, 6], [9, 5], [9, 9], [9, 1], [8, 9], [3, 4]],
        anchor8: [0, 1, 2, 5, 6, 7, 8, 9],
        prefixes: [
          ["hu_khong", "Hư Không"], ["hac_am", "Hắc Ám"], ["vuc_tham", "Vực Thẳm"], ["vo_cuc", "Vô Cực"],
          ["oan_hon", "Oan Hồn"], ["nhat_thuc", "Nhật Thực"], ["ac_mong", "Ác Mộng"], ["u_minh", "U Minh"],
          ["doat_hon", "Đoạt Hồn"], ["diet_the", "Diệt Thế"], ["bong_dem", "Bóng Đêm"], ["am_anh", "Ám Ảnh"],
          ["tu_than", "Tử Thần"], ["ta_khi", "Tà Khí"], ["hac_dien", "Hắc Diện"], ["tuyet_vong", "Tuyệt Vọng"],
        ],
        cores: [
          ["ho_den", "Hố Đen"], ["luoi_hai", "Lưỡi Hái"], ["thien_nhan", "Thiên Nhãn"], ["vet_nut", "Vết Nứt"],
          ["muc_den", "Mực Đen"], ["xuc_tu", "Xúc Tu"], ["phong_an", "Phong Ấn"], ["loi_nguyen", "Lời Nguyền"],
          ["tru_vuc", "Trụ Vực"], ["man_suong", "Màn Sương"], ["anh_tram", "Ảnh Trảm"], ["bia_da", "Bia Đá"],
          ["vong_hut", "Vòng Hút"], ["chieu_sau", "Chiều Sâu"], ["mua_kiem", "Mưa Kiếm"], ["long_giam", "Lồng Giam"],
        ],
        suffixes: [
          ["nuot_chung", "Nuốt Chửng"], ["tan_the", "Tận Thế"], ["sup_do", "Sụp Đổ"], ["vo_hinh", "Vô Hình"],
          ["tuyet_diet", "Tuyệt Diệt"], ["am_u", "Âm U"], ["vinh_hang", "Vĩnh Hằng"], ["tan_bien", "Tan Biến"],
          ["kinh_hoang", "Kinh Hoàng"], ["huyen_bi", "Huyền Bí"], ["tram_luan", "Trầm Luân"], ["co_doc", "Cô Độc"],
          ["vo_day", "Vô Đáy"], ["khac_nghiet", "Khắc Nghiệt"],
        ],
      },
      holy: {
        palettes: [5, 15, 12, 6, 7, 10],
        ant: [[2, 6], [2, 8], [2, 1], [2, 9], [3, 3], [8, 6]],
        imp: [[4, 2], [4, 3], [4, 4], [4, 5], [4, 7], [4, 9], [1, 1], [1, 9], [0, 5], [0, 6]],
        chn: [[3, 7], [3, 5], [3, 0], [3, 3], [7, 0], [7, 5], [1, 0]],
        aft: [[9, 0], [9, 2], [9, 8], [9, 9], [3, 6], [9, 5]],
        anchor8: [1, 5, 6, 7],
        prefixes: [
          ["thanh_quang", "Thánh Quang"], ["thien_su", "Thiên Sứ"], ["hoang_kim", "Hoàng Kim"], ["thai_duong", "Thái Dương"],
          ["huyen_quang", "Huyền Quang"], ["thanh_tay", "Thanh Tẩy"], ["quang_minh", "Quang Minh"], ["bach_kim", "Bạch Kim"],
          ["cuu_roi", "Cứu Rỗi"], ["an_sung", "Ân Sủng"], ["thien_gioi", "Thiên Giới"], ["thanh_vuc", "Thánh Vực"],
          ["phuoc_lanh", "Phước Lành"], ["hao_quang", "Hào Quang"], ["linh_quang", "Linh Quang"], ["tri_lieu", "Trị Liệu"],
        ],
        cores: [
          ["vuong_mien", "Vương Miện"], ["thanh_kiem", "Thánh Kiếm"], ["dai_sen", "Đài Sen"], ["phao_quang", "Pháo Quang"],
          ["mat_troi", "Mặt Trời"], ["suoi_nguon", "Suối Nguồn"], ["vanh_dai", "Vành Đai"], ["ket_gioi", "Kết Giới"],
          ["mua_sao", "Mưa Sao"], ["truc_quang", "Trục Quang"], ["canh_hoa", "Cánh Hoa"], ["dong_ho", "Đồng Hồ"],
          ["song_am", "Sóng Âm"], ["van_kiem", "Vạn Kiếm"], ["tru_thanh", "Trụ Thánh"], ["tam_an", "Tâm Ấn"],
        ],
        suffixes: [
          ["giang_the", "Giáng Thế"], ["bat_kha_xam", "Bất Khả Xâm"], ["hoi_sinh", "Hồi Sinh"], ["ruc_ro", "Rực Rỡ"],
          ["ban_phuoc", "Ban Phước"], ["vien_man", "Viên Mãn"], ["thanh_khiet", "Thanh Khiết"], ["chieu_roi", "Chiếu Rọi"],
          ["trang_le", "Tráng Lệ"], ["thien_dinh", "Thiên Đỉnh"], ["vinh_quang", "Vinh Quang"], ["vo_cuc", "Vô Cực"],
          ["thang_thien", "Thăng Thiên"], ["toan_nang", "Toàn Năng"],
        ],
      },
      nature: {
        palettes: [6, 16, 7, 14, 5, 17],
        ant: [[2, 6], [8, 0], [8, 3], [8, 6], [2, 7], [3, 3]],
        imp: [[4, 2], [4, 0], [4, 5], [4, 9], [5, 7], [5, 0], [5, 3], [0, 4], [0, 3], [1, 4]],
        chn: [[7, 4], [7, 5], [7, 8], [3, 8], [5, 6], [3, 0], [7, 0]],
        aft: [[9, 0], [9, 5], [9, 3], [8, 6], [9, 2], [3, 6]],
        anchor8: [0, 3, 5, 6, 7],
        prefixes: [
          ["thien_nhien", "Thiên Nhiên"], ["co_moc", "Cổ Mộc"], ["doc_to", "Độc Tố"], ["ngoc_bich", "Ngọc Bích"],
          ["linh_hoa", "Linh Hoa"], ["dai_ngan", "Đại Ngàn"], ["bao_tu", "Bào Tử"], ["noc_doc", "Nọc Độc"],
          ["luc_bao", "Lục Bảo"], ["xuan_phong", "Xuân Phong"], ["sakura", "Sakura"], ["tinh_linh", "Tinh Linh"],
          ["axit", "Axit"], ["rong_reu", "Rong Rêu"], ["rung_ram", "Rừng Rậm"], ["thao_moc", "Thảo Mộc"],
        ],
        cores: [
          ["day_leo", "Dây Leo"], ["gai_nhon", "Gai Nhọn"], ["hoa_sen", "Hoa Sen"], ["dom_dom", "Đom Đóm"],
          ["canh_hoa", "Cánh Hoa"], ["mach_phun", "Mạch Phun"], ["voi_rong", "Vòi Rồng"], ["tinh_the", "Tinh Thể"],
          ["dia_cua", "Đĩa Cưa"], ["lan_song", "Làn Sóng"], ["nguyet_dao", "Nguyệt Đao"], ["dam_may", "Đám Mây"],
          ["hat_giong", "Hạt Giống"], ["la_rung", "Lá Rừng"], ["bia_co", "Bia Cổ"], ["vong_linh", "Vòng Linh"],
        ],
        suffixes: [
          ["no_ro", "Nở Rộ"], ["troi_buoc", "Trói Buộc"], ["phat_tan", "Phát Tán"], ["sinh_soi", "Sinh Sôi"],
          ["an_mon", "Ăn Mòn"], ["mua_xuan", "Mùa Xuân"], ["nguyen_sinh", "Nguyên Sinh"], ["tu_than", "Tử Thần"],
          ["xanh_tham", "Xanh Thẳm"], ["huong_dem", "Hương Đêm"], ["cuong_phong", "Cuồng Phong"], ["bat_diet", "Bất Diệt"],
          ["hoang_da", "Hoang Dã"], ["linh_khi", "Linh Khí"],
        ],
      },
      water: {
        palettes: [17, 1, 10, 8, 14, 11],
        ant: [[2, 9], [8, 6], [8, 7], [2, 6], [3, 6], [2, 4]],
        imp: [[4, 8], [4, 5], [4, 0], [4, 3], [0, 4], [0, 3], [5, 0], [5, 1], [1, 3], [4, 2]],
        chn: [[7, 2], [7, 4], [7, 6], [7, 5], [3, 3], [3, 6], [6, 0]],
        aft: [[9, 7], [9, 5], [9, 3], [9, 2], [9, 1], [8, 7]],
        anchor8: [5, 6, 7, 8, 9],
        prefixes: [
          ["thuy_trieu", "Thủy Triều"], ["dai_duong", "Đại Dương"], ["song_than", "Sóng Thần"], ["gieng_ngoc", "Giếng Ngọc"],
          ["bich_thuy", "Bích Thủy"], ["mua_giong", "Mưa Giông"], ["thuy_long", "Thủy Long"], ["hac_thuy", "Hắc Thủy"],
          ["suong_lanh", "Sương Lạnh"], ["bong_bong", "Bong Bóng"], ["thuy_quai", "Thủy Quái"], ["hai_luu", "Hải Lưu"],
          ["ngan_giang", "Ngân Giang"], ["bach_thuy", "Bạch Thủy"], ["thac_do", "Thác Đổ"], ["ho_nuoc", "Hồ Nước"],
        ],
        cores: [
          ["xoay_nuoc", "Xoáy Nước"], ["cot_nuoc", "Cột Nước"], ["song_cuon", "Sóng Cuộn"], ["man_mua", "Màn Mưa"],
          ["suoi_phun", "Suối Phun"], ["luoi_kiem", "Lưỡi Kiếm"], ["ket_tinh", "Kết Tinh"], ["truong_luc", "Trường Lực"],
          ["lan_song", "Làn Sóng"], ["rong_nuoc", "Rồng Nước"], ["giot_suong", "Giọt Sương"], ["vong_go", "Vòng Gợn"],
          ["thuy_cau", "Thủy Cầu"], ["tuyet_suong", "Tuyết Sương"], ["tia_set", "Tia Sét"], ["bien_khoi", "Biển Khơi"],
        ],
        suffixes: [
          ["cuon_cuon", "Cuồn Cuộn"], ["tung_toe", "Tung Tóe"], ["sau_tham", "Sâu Thẳm"], ["xoi_xa", "Xối Xả"],
          ["bao_phu", "Bao Phủ"], ["tuc_thoi", "Tức Thời"], ["vo_bo", "Vô Bờ"], ["thanh_loc", "Thanh Lọc"],
          ["mat_lanh", "Mát Lạnh"], ["trong_veo", "Trong Veo"], ["chay_xiet", "Chảy Xiết"], ["lang_co", "Làng Cổ"],
          ["menh_mong", "Mênh Mông"], ["song_sanh", "Sóng Sánh"],
        ],
      },
      combat: {
        palettes: [9, 18, 0, 5, 15, 12],
        ant: [[8, 1], [8, 2], [8, 3], [2, 7], [2, 8], [8, 0]],
        imp: [[0, 0], [0, 2], [0, 3], [0, 6], [0, 8], [1, 0], [1, 1], [1, 2], [1, 8], [5, 8]],
        chn: [[0, 5], [0, 7], [1, 5], [1, 6], [3, 8], [5, 5], [6, 6], [7, 4]],
        aft: [[9, 1], [9, 8], [9, 9], [3, 0], [8, 1], [8, 4]],
        anchor8: [0, 1, 2, 3, 4, 9],
        prefixes: [
          ["chien_than", "Chiến Thần"], ["huyet_chien", "Huyết Chiến"], ["cuong_no", "Cuồng Nộ"], ["kiem_thanh", "Kiếm Thánh"],
          ["bach_chien", "Bách Chiến"], ["vo_song", "Vô Song"], ["chi_mang", "Chí Mạng"], ["tuyet_ky", "Tuyệt Kỹ"],
          ["thiet_giap", "Thiết Giáp"], ["sat_khi", "Sát Khí"], ["doc_co", "Độc Cô"], ["pha_giap", "Phá Giáp"],
          ["luyen_thep", "Luyện Thép"], ["cuong_phong", "Cuồng Phong"], ["truy_sat", "Truy Sát"], ["phan_don", "Phản Đòn"],
        ],
        cores: [
          ["lien_tram", "Liên Trảm"], ["mua_kiem", "Mưa Kiếm"], ["song_kiem", "Song Kiếm"], ["dai_kiem", "Đại Kiếm"],
          ["long_kiem", "Lồng Kiếm"], ["dia_chan", "Địa Chấn"], ["tia_lua", "Tia Lửa"], ["phi_tieu", "Phi Tiêu"],
          ["ho_da", "Hố Đá"], ["song_thuong", "Song Thương"], ["dao_gam", "Dao Găm"], ["van_kiem", "Vạn Kiếm"],
          ["trung_kich", "Trúng Kích"], ["luot_bong", "Lướt Bóng"], ["pha_thien", "Phá Thiên"], ["bao_kiem", "Bão Kiếm"],
        ],
        suffixes: [
          ["ket_lieu", "Kết Liễu"], ["toi_thuong", "Tối Thượng"], ["toan_dien", "Toàn Diện"], ["sieu_toc", "Siêu Tốc"],
          ["vo_dich", "Vô Địch"], ["bat_bai", "Bất Bại"], ["xuyen_tam", "Xuyên Tâm"], ["dap_nat", "Đập Nát"],
          ["phan_quyet", "Phán Quyết"], ["doat_menh", "Đoạt Mệnh"], ["huy_diet", "Hủy Diệt"], ["tung_hoanh", "Tung Hoành"],
          ["dinh_cao", "Đỉnh Cao"], ["khong_khoan", "Không Khoan Nhượng"],
        ],
      },
      prophunt: {
        palettes: [8, 19, 5, 7, 13, 12],
        ant: [[2, 2], [2, 9], [2, 6], [8, 7], [8, 1], [2, 1]],
        imp: [[4, 6], [4, 2], [4, 3], [4, 5], [1, 9], [0, 8], [3, 1], [3, 7], [7, 1], [5, 0]],
        chn: [[7, 3], [7, 0], [3, 0], [3, 3], [3, 9], [6, 0], [6, 3]],
        aft: [[9, 6], [9, 5], [9, 2], [9, 0], [9, 8], [9, 9]],
        anchor8: [1, 5, 6, 7, 9],
        prefixes: [
          ["lang_cao", "Làng Cáo"], ["ho_ly", "Hồ Ly"], ["den_long", "Đèn Lồng"], ["gieng_ngoc", "Giếng Ngọc"],
          ["linh_hoa", "Linh Hỏa"], ["hoang_hon", "Hoàng Hôn"], ["le_hoi", "Lễ Hội"], ["giao_thoi", "Giao Thời"],
          ["den_thieng", "Đền Thiêng"], ["anh_trang", "Ánh Trăng"], ["phe_tron", "Phe Trốn"], ["tho_san", "Thợ Săn"],
          ["cuu_vi", "Cửu Vĩ"], ["treu_nguoi", "Trêu Ngươi"], ["bien_hoa", "Biến Hóa"], ["huyen_dem", "Huyền Đêm"],
        ],
        cores: [
          ["duoi_lua", "Đuôi Lửa"], ["sonar", "Sonar"], ["phao_giay", "Pháo Giấy"], ["phong_an", "Phong Ấn"],
          ["chuong_dem", "Chuông Đêm"], ["dai_sen", "Đài Sen"], ["phao_hoa", "Pháo Hoa"], ["van_kiem", "Vạn Kiếm"],
          ["dom_dom", "Đom Đóm"], ["canh_dao", "Cánh Đào"], ["vong_quet", "Vòng Quét"], ["long_giam", "Lồng Giam"],
          ["tinh_linh", "Tinh Linh"], ["ngan_sao", "Ngàn Sao"], ["thien_cau", "Thiên Cầu"], ["ban_phuoc", "Ban Phước"],
        ],
        suffixes: [
          ["dem_trang", "Đêm Trăng"], ["khieu_khich", "Khiêu Khích"], ["khoa_goc", "Khóa Góc"], ["san_moi", "Săn Mồi"],
          ["huyen_ao", "Huyền Ảo"], ["ruc_chay", "Rực Cháy"], ["linh_thieng", "Linh Thiêng"], ["tu_tap", "Tụ Tập"],
          ["bi_an", "Bí Ẩn"], ["bung_no", "Bung Nổ"], ["tuyet_my", "Tuyệt Mỹ"], ["van_dam", "Vạn Dặm"],
          ["huyen_thoai", "Huyền Thoại"], ["mua_thu", "Mùa Thu"],
        ],
      },
    };

    const TIER_TAGS = [
      ["nhi_thuc", "Nhị Thức"], ["tam_thuc", "Tam Thức"], ["tu_thuc", "Tứ Thức"],
      ["ngu_thuc", "Ngũ Thức"], ["luc_thuc", "Lục Thức"], ["that_thuc", "Thất Thức"],
      ["bat_thuc", "Bát Thức"], ["cuu_thuc", "Cửu Thức"], ["cuc_thuc", "Cực Thức"],
      ["tuyet_thuc", "Tuyệt Thức"], ["chan_thuc", "Chân Thức"], ["nguyen_thuc", "Nguyên Thức"],
    ];

    const isNineRibbon = (f, v) => (f === 4 && v === 6) || (f === 7 && v === 1);
    const modWeights = [0, 1, 2, 3, 4];

    for (let n = 0; n < 2900; n++) {
      const catObj = VFX_CATEGORIES[n % VFX_CATEGORIES.length];
      const catId = catObj.id;
      const prof = CAT_PROFILES[catId];
      let committed = null;

      for (let attempt = 0; attempt < 32 && !committed; attempt++) {
        const palMain = prof.palettes[(n + attempt + randInt(0, prof.palettes.length - 1)) % prof.palettes.length];
        const palAccent = prof.palettes[(prof.palettes.indexOf(palMain) + 1 + randInt(0, 2)) % prof.palettes.length];
        const beatCount = 4 + randInt(0, 4); // 4..8 stages

        const rawStages = [];
        // Phase 1: Anticipation (t = 0.00..0.05)
        const nAnt = beatCount >= 7 && rand() < 0.55 ? 2 : 1;
        for (let k = 0; k < nAnt; k++) {
          const [f, v] = pick(prof.ant);
          const m = pick([0, 0, 3, 4]);
          const pal = k === 0 ? palMain : palAccent;
          rawStages.push({ t: k === 0 ? 0.0 : round2(0.01 + rand() * 0.04), f, v, pal, m, s: round2(0.82 + rand() * 0.28) });
        }

        // Phase 2: Impact (t = 0.06..0.18)
        const nImp = beatCount >= 6 ? 2 : 1;
        for (let k = 0; k < nImp; k++) {
          const [f, v] = pick(prof.imp);
          const m = modWeights[(n + k + attempt + randInt(0, 4)) % modWeights.length];
          const pal = k === 0 ? palMain : palAccent;
          const st = { t: round2(0.06 + k * 0.05 + rand() * 0.05), f, v, pal, m, s: round2(0.86 + rand() * 0.34) };
          if ((f === 0 || f === 1 || f === 5 || f === 6) && rand() < 0.42) {
            const ox = round1((rand() - 0.5) * 1.8);
            const oz = round1((rand() - 0.5) * 1.8);
            const yawOff = [0, 0.78, -0.78, 1.57, -1.57, 3.14][randInt(0, 5)];
            if (ox !== 0) st.ox = ox;
            if (oz !== 0) st.oz = oz;
            if (yawOff !== 0) st.yawOff = yawOff;
          }
          rawStages.push(st);
        }

        // Phase 3: Chain (t = 0.16..0.34)
        const remaining = beatCount - rawStages.length;
        const nAft = remaining >= 3 ? 2 : 1;
        const nChn = Math.max(1, remaining - nAft);
        for (let k = 0; k < nChn; k++) {
          const [f, v] = pick(prof.chn);
          const m = pick([0, 2, 3, 4, 1]);
          const pal = k % 2 === 0 ? palMain : palAccent;
          const st = { t: round2(0.16 + k * 0.07 + rand() * 0.05), f, v, pal, m, s: round2(0.8 + rand() * 0.32) };
          if ((f === 0 || f === 1 || f === 5 || f === 6) && rand() < 0.45) {
            const ox = round1((rand() - 0.5) * 2.2);
            const oz = round1((rand() - 0.5) * 2.2);
            const oy = f === 0 ? round1(rand() * 0.5) : 0;
            const yawOff = [0, 0.78, -0.78, 1.57, -1.57, 3.14][randInt(0, 5)];
            if (ox !== 0) st.ox = ox;
            if (oy !== 0) st.oy = oy;
            if (oz !== 0) st.oz = oz;
            if (yawOff !== 0) st.yawOff = yawOff;
          }
          rawStages.push(st);
        }

        // Phase 4: Aftermath (t = 0.24..0.48)
        for (let k = 0; k < nAft; k++) {
          const [f, v] = pick(prof.aft);
          const m = pick([0, 1, 3, 4]);
          const pal = k === 0 ? palMain : palAccent;
          rawStages.push({ t: round2(Math.min(0.48, 0.24 + k * 0.1 + rand() * 0.09)), f, v, pal, m, s: round2(0.78 + rand() * 0.32) });
        }

        // Enforce pool-safety & anti-white-out invariants
        let f4Count = 0;
        const seenF4 = new Set();
        let nineRibbonCount = 0;
        let hasAnchor = false;

        for (let k = 0; k < rawStages.length; k++) {
          const st = rawStages[k];
          if (st.f === 4) {
            if (f4Count >= 2 || seenF4.has(st.v)) {
              const rep = pick([[3, 0], [3, 1], [7, 0], [0, 3]]);
              st.f = rep[0];
              st.v = rep[1];
            } else {
              f4Count++;
              seenF4.add(st.v);
            }
          }
          if (isNineRibbon(st.f, st.v)) {
            if (nineRibbonCount >= 1) {
              st.f = 7;
              st.v = 0;
            } else {
              nineRibbonCount++;
            }
          }
          if (st.f === 8 || st.f === 1 || st.f === 5) hasAnchor = true;
        }

        if (!hasAnchor) {
          rawStages[0].f = 8;
          rawStages[0].v = pick(prof.anchor8);
          rawStages[0].t = 0.0;
          rawStages[0].s = 0.92;
        }

        // Separate anamorphic_flare (9,8) and cinema_impact_cue (9,9) if on same t
        let flareIdx = -1;
        let cueIdx = -1;
        for (let k = 0; k < rawStages.length; k++) {
          if (rawStages[k].f === 9 && rawStages[k].v === 8) flareIdx = k;
          if (rawStages[k].f === 9 && rawStages[k].v === 9) cueIdx = k;
        }
        if (flareIdx !== -1 && cueIdx !== -1 && Math.abs(rawStages[flareIdx].t - rawStages[cueIdx].t) < 0.015) {
          if (rawStages[cueIdx].t + 0.06 <= 0.48) rawStages[cueIdx].t = round2(rawStages[cueIdx].t + 0.06);
          else rawStages[flareIdx].v = 2;
        }

        // Clamp scales & materialize atom IDs
        const stages = rawStages.map((st) => {
          let sc = Math.max(0.68, Math.min(1.28, st.s));
          if (st.m === 1 || st.m === 2) sc = Math.min(sc, 1.05);
          const atomId = A(st.f, st.v, st.pal, st.m);
          const out = { t: Math.max(0, Math.min(0.48, round2(st.t))), atom: atomId, s: round2(sc) };
          if (st.ox) out.ox = st.ox;
          if (st.oy) out.oy = st.oy;
          if (st.oz) out.oz = st.oz;
          if (st.yawOff) out.yawOff = st.yawOff;
          return out;
        });

        stages.sort((a, b) => a.t - b.t);
        const sig = canonSig(stages);
        if (usedSigs.has(sig)) continue;

        const pPair = pick(prof.prefixes);
        const cPair = pick(prof.cores);
        const sPair = pick(prof.suffixes);
        let key = catId + "_" + pPair[0] + "_" + cPair[0] + "_" + sPair[0];
        let name = pPair[1] + " " + cPair[1] + " " + sPair[1];
        if (attempt >= 10 || usedKeys.has(key) || usedNames.has(name)) {
          const tier = TIER_TAGS[(n + attempt) % TIER_TAGS.length];
          key = key + "_" + tier[0];
          name = name + " · " + tier[1];
        }
        if (usedKeys.has(key) || usedNames.has(name)) continue;

        const atomSet = [];
        for (let k = 0; k < stages.length; k++) {
          if (atomSet.indexOf(stages[k].atom) === -1) atomSet.push(stages[k].atom);
        }
        const antAtom = ATOM_BY_ID[stages[0].atom];
        const impAtom = ATOM_BY_ID[stages[Math.min(1, stages.length - 1)].atom];
        const chnAtom = ATOM_BY_ID[stages[Math.min(2, stages.length - 1)].atom];
        const aftAtom = ATOM_BY_ID[stages[stages.length - 1].atom];
        const heroMeta = impAtom || antAtom;
        const desc =
          "Khởi ấn " +
          (antAtom ? antAtom.shortName : "Pháp Ấn") +
          " kích hoạt " +
          (impAtom ? impAtom.shortName : "Xung Kích") +
          " [" +
          (heroMeta ? heroMeta.paletteLabel : "HDR") +
          "], nối chuỗi " +
          (chnAtom ? chnAtom.shortName : "Liên Hoàn") +
          " và kết màn " +
          (aftAtom ? aftAtom.shortName : "Dư Chấn") +
          ".";

        committed = {
          id: 101 + n,
          key,
          name,
          cat: catId,
          cA: heroMeta ? heroMeta.cCore : 0xffb84d,
          cB: heroMeta ? heroMeta.cMid : 0x4df3d8,
          atoms: atomSet,
          stages,
          desc,
        };
        usedKeys.add(key);
        usedNames.add(name);
        usedSigs.add(sig);
        VFX_CATALOG.push(committed);
      }

      if (!committed) {
        throw new Error("Failed to compose unique Master VFX at index " + n + " (" + catId + ")");
      }
    }
  })();

  const BY_KEY = Object.create(null);
  const BY_ID = Object.create(null);
  for (let i = 0; i < VFX_CATALOG.length; i++) {
    BY_KEY[VFX_CATALOG[i].key] = VFX_CATALOG[i];
    BY_ID[VFX_CATALOG[i].id] = VFX_CATALOG[i];
  }

  root.VFX_CATEGORIES = VFX_CATEGORIES;
  root.VFX_CATALOG = VFX_CATALOG;
  root.VFX100Engine = VFX100Engine;
})(typeof window !== "undefined" ? window : globalThis);
