(function (root) {
  "use strict";

  // Pooled 3D Action-RPG Combat Conduits: Sword Trail, Beams, Projectiles, Chain Lightning, Lock-On Sigils, Shockwaves, Dash Ghosts & Impact Flashes
  class VFXSkillCombatFX {
    constructor(scene, THREE) {
      this.scene = scene;
      this.THREE = THREE;
      this.group = new THREE.Group();
      this.scene.add(this.group);

      this.trailColorCore = new THREE.Color(0xffffff);
      this.trailColorMid = new THREE.Color(0x4df3d8);
      this.trailAlpha = 0;

      this._hiltTmp = new THREE.Vector3();
      this._tipTmp = new THREE.Vector3();
      this._vTmp = new THREE.Vector3();
      this._vTmp2 = new THREE.Vector3();
      this._upVec = new THREE.Vector3(0, 1, 0);

      this._initWeaponTrail();
      this._initProjectiles();
      this._initBeams();
      this._initChains();
      this._initSigils();
      this._initShockwaves();
      this._initFlashes();
      this._initGhosts();
    }

    _makeRibbonShader(key, extraVert = "", extraFrag = "") {
      const THREE = this.THREE;
      return new THREE.ShaderMaterial({
        customProgramCacheKey: () => key,
        uniforms: {
          uTime: { value: 0 },
          uProg: { value: 0 },
          uAlpha: { value: 0 },
          uCore: { value: new THREE.Color(0xffffff) },
          uMid: { value: new THREE.Color(0x4df3d8) },
        },
        vertexShader: `
          varying vec2 vUv;
          ${extraVert}
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: extraFrag,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
    }

    _initWeaponTrail() {
      const THREE = this.THREE;
      this._trailN = 28;
      this._trailHilts = Array.from({ length: this._trailN }, () => new THREE.Vector3());
      this._trailTips = Array.from({ length: this._trailN }, () => new THREE.Vector3());
      this._trailVerts = new Float32Array(this._trailN * 2 * 3);
      const uvs = new Float32Array(this._trailN * 2 * 2);
      const indices = [];
      for (let i = 0; i < this._trailN; i++) {
        const u = 1.0 - i / (this._trailN - 1);
        uvs[i * 4 + 0] = u;
        uvs[i * 4 + 1] = 0.0;
        uvs[i * 4 + 2] = u;
        uvs[i * 4 + 3] = 1.0;
        if (i < this._trailN - 1) {
          const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
          indices.push(a, b, c, b, d, c);
        }
      }
      const geo = new THREE.BufferGeometry();
      this._trailPosAttr = new THREE.BufferAttribute(this._trailVerts, 3);
      this._trailPosAttr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute("position", this._trailPosAttr);
      geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
      geo.setIndex(indices);

      this._trailMat = this._makeRibbonShader(
        "vfx_combat_sword_trail",
        "",
        `
          uniform float uAlpha; uniform float uTime; uniform vec3 uCore; uniform vec3 uMid;
          varying vec2 vUv;
          void main() {
            float lenFade = pow(max(0.0001, vUv.x), 1.45);
            float bladeEdge = smoothstep(0.05, 0.92, vUv.y);
            float hotEdge = pow(max(0.0001, vUv.y), 3.0) * smoothstep(0.35, 1.0, vUv.x);
            float streak = 0.72 + 0.28 * sin(vUv.x * 22.0 - uTime * 24.0);
            vec3 col = mix(uMid * 1.45, uCore * 2.55, hotEdge * 0.85 + 0.15) * streak;
            float a = lenFade * (0.28 + 0.72 * bladeEdge) * uAlpha;
            if (a < 0.015) discard;
            gl_FragColor = vec4(col, a);
          }
        `
      );
      this._trailMesh = new THREE.Mesh(geo, this._trailMat);
      this._trailMesh.frustumCulled = false;
      this._trailMesh.visible = false;
      this.group.add(this._trailMesh);
      this._trailActive = false;
    }

    _initProjectiles() {
      const THREE = this.THREE;
      // Crescent arc blade geometry + lance geometry + sphere orb
      const cresGeo = new THREE.RingGeometry(0.42, 1.08, 22, 1, -Math.PI * 0.44, Math.PI * 0.88);
      const lanceGeo = new THREE.ConeGeometry(0.24, 1.9, 6);
      lanceGeo.rotateX(Math.PI * 0.5);
      const orbGeo = new THREE.SphereGeometry(0.34, 12, 10);

      this._projPool = [];
      for (let i = 0; i < 12; i++) {
        const g = new THREE.Group();
        g.visible = false;
        const mat = this._makeRibbonShader(
          "vfx_combat_proj",
          "",
          `
            uniform float uAlpha; uniform vec3 uCore; uniform vec3 uMid;
            varying vec2 vUv;
            void main() {
              float radial = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159);
              float core = pow(max(0.0001, sin(clamp(vUv.y, 0.0, 1.0) * 3.14159)), 1.6);
              vec3 col = mix(uMid * 1.75, uCore * 2.65, core * 0.75);
              float a = clamp(0.45 + 0.55 * core + 0.25 * radial, 0.0, 1.0) * uAlpha;
              if (a < 0.02) discard;
              gl_FragColor = vec4(col, a);
            }
          `
        );
        const cresMesh = new THREE.Mesh(cresGeo, mat);
        cresMesh.rotation.x = Math.PI * 0.5;
        cresMesh.frustumCulled = false;
        const lanceMesh = new THREE.Mesh(lanceGeo, mat);
        lanceMesh.frustumCulled = false;
        const orbMesh = new THREE.Mesh(orbGeo, mat);
        orbMesh.frustumCulled = false;
        g.add(cresMesh, lanceMesh, orbMesh);
        this.group.add(g);
        this._projPool.push({
          g, cresMesh, lanceMesh, orbMesh, mat,
          active: false, age: 0, dur: 0.35, style: "crescent",
          start: new THREE.Vector3(), end: new THREE.Vector3(), arcH: 0.25, tilt: 0.3,
        });
      }
    }

    _initBeams() {
      const THREE = this.THREE;
      // Unit cylinder along Z from 0..1 so scaling Z stretches cleanly from Caster -> Dummy
      const geo = new THREE.CylinderGeometry(0.24, 0.14, 1.0, 12, 1, true);
      geo.translate(0, 0.5, 0);
      geo.rotateX(Math.PI * 0.5);

      const coreGeo = new THREE.CylinderGeometry(0.09, 0.05, 1.0, 8, 1, true);
      coreGeo.translate(0, 0.5, 0);
      coreGeo.rotateX(Math.PI * 0.5);

      this._beamPool = [];
      for (let i = 0; i < 6; i++) {
        const g = new THREE.Group();
        g.visible = false;
        const outerMat = this._makeRibbonShader(
          "vfx_combat_beam_outer",
          "",
          `
            uniform float uTime; uniform float uAlpha; uniform vec3 uCore; uniform vec3 uMid;
            varying vec2 vUv;
            void main() {
              float pulse = 0.65 + 0.35 * sin(vUv.y * 28.0 - uTime * 26.0);
              float helix = 0.5 + 0.5 * sin(vUv.x * 18.849 + vUv.y * 12.0 - uTime * 14.0);
              float endFade = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.90, vUv.y);
              vec3 col = mix(uMid * 1.65, uCore * 2.4, helix * 0.65) * pulse;
              float a = (0.45 + 0.55 * helix) * endFade * uAlpha;
              if (a < 0.02) discard;
              gl_FragColor = vec4(col, a);
            }
          `
        );
        const coreMat = this._makeRibbonShader(
          "vfx_combat_beam_core",
          "",
          `
            uniform float uAlpha; uniform vec3 uCore;
            varying vec2 vUv;
            void main() {
              float endFade = smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
              gl_FragColor = vec4(uCore * 3.1, endFade * uAlpha);
            }
          `
        );
        const outerMesh = new THREE.Mesh(geo, outerMat);
        outerMesh.frustumCulled = false;
        const coreMesh = new THREE.Mesh(coreGeo, coreMat);
        coreMesh.frustumCulled = false;
        g.add(outerMesh, coreMesh);
        this.group.add(g);
        this._beamPool.push({
          g, outerMat, coreMat,
          active: false, age: 0, dur: 0.6, radius: 1.0,
          start: new THREE.Vector3(), end: new THREE.Vector3(),
        });
      }
    }

    _initChains() {
      const THREE = this.THREE;
      const segs = 14;
      this._chainPool = [];
      for (let i = 0; i < 8; i++) {
        const verts = new Float32Array(segs * 2 * 3);
        const uvs = new Float32Array(segs * 2 * 2);
        const idx = [];
        for (let k = 0; k < segs; k++) {
          const t = k / (segs - 1);
          uvs[k * 4 + 0] = t; uvs[k * 4 + 1] = 0;
          uvs[k * 4 + 2] = t; uvs[k * 4 + 3] = 1;
          if (k < segs - 1) {
            const a = k * 2, b = k * 2 + 1, c = k * 2 + 2, d = k * 2 + 3;
            idx.push(a, b, c, b, d, c);
          }
        }
        const geo = new THREE.BufferGeometry();
        const posAttr = new THREE.BufferAttribute(verts, 3);
        posAttr.setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute("position", posAttr);
        geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
        geo.setIndex(idx);
        const mat = this._makeRibbonShader(
          "vfx_combat_chain",
          "",
          `
            uniform float uAlpha; uniform vec3 uCore; uniform vec3 uMid;
            varying vec2 vUv;
            void main() {
              float d = abs(vUv.y - 0.5) * 2.0;
              float core = exp(-d * d * 14.0);
              float halo = exp(-d * d * 2.8);
              vec3 col = mix(uMid * 1.85, uCore * 2.9, core);
              float a = halo * uAlpha;
              if (a < 0.02) discard;
              gl_FragColor = vec4(col, a);
            }
          `
        );
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false;
        mesh.visible = false;
        this.group.add(mesh);
        this._chainPool.push({
          mesh, mat, posAttr, verts, segs,
          active: false, age: 0, dur: 0.35,
          start: new THREE.Vector3(), end: new THREE.Vector3(),
        });
      }
    }

    _initSigils() {
      const THREE = this.THREE;
      const geo = new THREE.PlaneGeometry(2.4, 2.4);
      geo.rotateX(-Math.PI * 0.5);
      this._sigilPool = [];
      for (let i = 0; i < 8; i++) {
        const mat = this._makeRibbonShader(
          "vfx_combat_lockon",
          "",
          `
            uniform float uTime; uniform float uProg; uniform float uAlpha; uniform vec3 uCore; uniform vec3 uMid;
            varying vec2 vUv;
            void main() {
              vec2 p = vUv * 2.0 - 1.0;
              float r = length(p);
              float a = atan(p.y, p.x);
              float shrink = mix(0.92, 0.42, uProg);
              float ring1 = smoothstep(0.055, 0.0, abs(r - shrink));
              float ring2 = smoothstep(0.035, 0.0, abs(r - 0.85)) * step(0.15, sin(a * 8.0 + uTime * 6.0));
              float cross = smoothstep(0.03, 0.0, abs(p.x)) * step(abs(p.y), shrink) +
                            smoothstep(0.03, 0.0, abs(p.y)) * step(abs(p.x), shrink);
              float m = clamp(ring1 * 1.2 + ring2 + cross * 0.55, 0.0, 1.0);
              vec3 col = mix(uMid * 1.7, uCore * 2.5, ring1);
              float alpha = m * uAlpha * (1.0 - smoothstep(0.85, 1.0, r));
              if (alpha < 0.02) discard;
              gl_FragColor = vec4(col, alpha);
            }
          `
        );
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false;
        mesh.visible = false;
        this.group.add(mesh);
        this._sigilPool.push({ mesh, mat, active: false, age: 0, dur: 0.6, maxScale: 1.3 });
      }
    }

    _initShockwaves() {
      const THREE = this.THREE;
      const geo = new THREE.PlaneGeometry(2.0, 2.0);
      geo.rotateX(-Math.PI * 0.5);
      this._shockPool = [];
      for (let i = 0; i < 12; i++) {
        const mat = this._makeRibbonShader(
          "vfx_combat_shockring",
          "",
          `
            uniform float uAlpha; uniform vec3 uCore; uniform vec3 uMid;
            varying vec2 vUv;
            void main() {
              vec2 p = vUv * 2.0 - 1.0;
              float r = length(p);
              float ring = exp(-pow((r - 0.82) * 8.5, 2.0));
              float inner = exp(-pow((r - 0.55) * 6.0, 2.0)) * 0.45;
              vec3 col = mix(uMid * 1.65, uCore * 2.6, ring);
              float a = (ring + inner) * smoothstep(1.0, 0.88, r) * uAlpha;
              if (a < 0.015) discard;
              gl_FragColor = vec4(col, a);
            }
          `
        );
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false;
        mesh.visible = false;
        this.group.add(mesh);
        this._shockPool.push({ mesh, mat, active: false, age: 0, dur: 0.42, maxRadius: 3.4 });
      }
    }

    _initFlashes() {
      const THREE = this.THREE;
      const planeA = new THREE.PlaneGeometry(2.0, 2.0);
      const planeB = new THREE.PlaneGeometry(2.0, 2.0);
      planeB.rotateY(Math.PI * 0.5);
      this._flashPool = [];
      for (let i = 0; i < 12; i++) {
        const g = new THREE.Group();
        g.visible = false;
        const mat = this._makeRibbonShader(
          "vfx_combat_impact_flash",
          "",
          `
            uniform float uAlpha; uniform vec3 uCore; uniform vec3 uMid;
            varying vec2 vUv;
            void main() {
              vec2 p = vUv * 2.0 - 1.0;
              float r = length(p);
              float spikeX = exp(-abs(p.y) * 14.0) * exp(-abs(p.x) * 2.2);
              float spikeY = exp(-abs(p.x) * 14.0) * exp(-abs(p.y) * 2.2);
              float core = exp(-r * r * 12.0);
              float m = clamp(core + (spikeX + spikeY) * 0.85, 0.0, 1.3);
              vec3 col = mix(uMid * 1.8, uCore * 3.0, clamp(core + 0.25, 0.0, 1.0));
              float a = m * smoothstep(1.0, 0.5, r) * uAlpha;
              if (a < 0.015) discard;
              gl_FragColor = vec4(col, a);
            }
          `
        );
        const mA = new THREE.Mesh(planeA, mat);
        const mB = new THREE.Mesh(planeB, mat);
        mA.frustumCulled = false;
        mB.frustumCulled = false;
        g.add(mA, mB);
        this.group.add(g);
        this._flashPool.push({ g, mat, active: false, age: 0, dur: 0.22, maxScale: 1.5 });
      }
    }

    _initGhosts() {
      const THREE = this.THREE;
      const geo = new THREE.CylinderGeometry(0.18, 0.36, 1.85, 8, 1, true);
      geo.translate(0, 0.925, 0);
      this._ghostPool = [];
      for (let i = 0; i < 12; i++) {
        const mat = this._makeRibbonShader(
          "vfx_combat_ghost",
          "",
          `
            uniform float uAlpha; uniform vec3 uCore; uniform vec3 uMid;
            varying vec2 vUv;
            void main() {
              float top = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
              float stripe = 0.65 + 0.35 * sin(vUv.y * 18.0);
              vec3 col = mix(uMid * 1.5, uCore * 2.2, 0.35) * stripe;
              float a = top * uAlpha * 0.7;
              if (a < 0.02) discard;
              gl_FragColor = vec4(col, a);
            }
          `
        );
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false;
        mesh.visible = false;
        this.group.add(mesh);
        this._ghostPool.push({ mesh, mat, active: false, age: 0, dur: 0.45 });
      }
    }

    setTrailColor(coreHex, midHex) {
      this.trailColorCore.setHex(coreHex !== undefined ? coreHex : 0xffffff);
      this.trailColorMid.setHex(midHex !== undefined ? midHex : 0x4df3d8);
      this._trailMat.uniforms.uCore.value.copy(this.trailColorCore);
      this._trailMat.uniforms.uMid.value.copy(this.trailColorMid);
    }

    spawnProjectile(start, end, durSec, coreHex, midHex, style = "crescent", arcH = 0.22) {
      const item = this._projPool.find((x) => !x.active) || this._projPool[0];
      item.active = true;
      item.age = 0;
      item.dur = Math.max(0.14, durSec || 0.34);
      item.style = style;
      item.arcH = arcH;
      item.tilt = (Math.random() - 0.5) * 0.85;
      item.start.copy(start);
      item.end.copy(end);
      item.mat.uniforms.uCore.value.setHex(coreHex);
      item.mat.uniforms.uMid.value.setHex(midHex);
      item.cresMesh.visible = style === "crescent";
      item.lanceMesh.visible = style === "lance";
      item.orbMesh.visible = style === "orb";
      item.g.position.copy(start);
      item.g.visible = true;
    }

    spawnBeam(start, end, durSec, coreHex, midHex, radius = 1.0) {
      const item = this._beamPool.find((x) => !x.active) || this._beamPool[0];
      item.active = true;
      item.age = 0;
      item.dur = Math.max(0.25, durSec || 0.65);
      item.radius = radius;
      item.start.copy(start);
      item.end.copy(end);
      item.outerMat.uniforms.uCore.value.setHex(coreHex);
      item.outerMat.uniforms.uMid.value.setHex(midHex);
      item.coreMat.uniforms.uCore.value.setHex(coreHex);
      item.g.visible = true;
    }

    spawnChainLightning(start, end, durSec, coreHex, midHex) {
      const item = this._chainPool.find((x) => !x.active) || this._chainPool[0];
      item.active = true;
      item.age = 0;
      item.dur = Math.max(0.15, durSec || 0.32);
      item.start.copy(start);
      item.end.copy(end);
      item.mat.uniforms.uCore.value.setHex(coreHex);
      item.mat.uniforms.uMid.value.setHex(midHex);
      this._fillChainGeo(item);
      item.mesh.visible = true;
    }

    _fillChainGeo(item) {
      const v = item.verts;
      const sx = item.start.x, sy = item.start.y, sz = item.start.z;
      const ex = item.end.x, ey = item.end.y, ez = item.end.z;
      for (let k = 0; k < item.segs; k++) {
        const t = k / (item.segs - 1);
        const jag = Math.sin(t * Math.PI) * 0.36;
        const px = sx + (ex - sx) * t + (Math.random() - 0.5) * jag;
        const py = sy + (ey - sy) * t + Math.sin(t * Math.PI) * 0.22 + (Math.random() - 0.5) * jag;
        const pz = sz + (ez - sz) * t + (Math.random() - 0.5) * jag;
        const off = k * 6;
        const w = 0.095;
        v[off + 0] = px; v[off + 1] = py - w; v[off + 2] = pz;
        v[off + 3] = px; v[off + 4] = py + w; v[off + 5] = pz;
      }
      item.posAttr.needsUpdate = true;
    }

    spawnLockOnSigil(x, z, durSec, coreHex, midHex, maxScale = 1.35) {
      const item = this._sigilPool.find((s) => !s.active) || this._sigilPool[0];
      item.active = true;
      item.age = 0;
      item.dur = Math.max(0.25, durSec || 0.65);
      item.maxScale = maxScale;
      item.mesh.position.set(x, 0.04, z);
      item.mat.uniforms.uCore.value.setHex(coreHex);
      item.mat.uniforms.uMid.value.setHex(midHex);
      item.mesh.visible = true;
    }

    spawnShockwaveRing(x, y, z, durSec, coreHex, midHex, maxRadius = 3.2) {
      const item = this._shockPool.find((s) => !s.active) || this._shockPool[0];
      item.active = true;
      item.age = 0;
      item.dur = Math.max(0.2, durSec || 0.42);
      item.maxRadius = maxRadius;
      item.mesh.position.set(x, Math.max(0.06, y), z);
      item.mat.uniforms.uCore.value.setHex(coreHex);
      item.mat.uniforms.uMid.value.setHex(midHex);
      item.mesh.visible = true;
    }

    spawnImpactFlash(x, y, z, coreHex, midHex, maxScale = 1.55) {
      const item = this._flashPool.find((f) => !f.active) || this._flashPool[0];
      item.active = true;
      item.age = 0;
      item.dur = 0.22;
      item.maxScale = maxScale;
      item.g.position.set(x, y, z);
      item.g.rotation.set(Math.random() * 0.8, Math.random() * 3.14, Math.random() * 0.8);
      item.mat.uniforms.uCore.value.setHex(coreHex);
      item.mat.uniforms.uMid.value.setHex(midHex);
      item.g.visible = true;
    }

    spawnDashGhosts(sx, sz, ex, ez, yaw, coreHex, midHex) {
      const steps = [0.22, 0.50, 0.78];
      for (let i = 0; i < steps.length; i++) {
        const f = steps[i];
        const item = this._ghostPool.find((g) => !g.active) || this._ghostPool[0];
        item.active = true;
        item.age = -i * 0.04;
        item.dur = 0.42;
        item.mesh.position.set(sx + (ex - sx) * f, 0.02, sz + (ez - sz) * f);
        item.mesh.rotation.y = yaw;
        item.mat.uniforms.uCore.value.setHex(coreHex);
        item.mat.uniforms.uMid.value.setHex(midHex);
        item.mesh.visible = true;
      }
    }

    clear() {
      this._trailActive = false;
      this.trailAlpha = 0;
      this._trailMesh.visible = false;
      const pools = [
        this._projPool,
        this._beamPool,
        this._chainPool,
        this._sigilPool,
        this._shockPool,
        this._flashPool,
        this._ghostPool,
      ];
      for (let p = 0; p < pools.length; p++) {
        for (let i = 0; i < pools[p].length; i++) {
          const it = pools[p][i];
          it.active = false;
          if (it.mesh) it.mesh.visible = false;
          if (it.g) it.g.visible = false;
        }
      }
    }

    update(dt, elapsed, casterChar) {
      const casting = Boolean(casterChar && casterChar.enabled && casterChar.loaded && casterChar.state.indexOf("Cast") === 0);

      // 1. Update live glowing Sword Trail attached to Caster's Weapon_R bone
      if (casting) {
        casterChar.getWeaponSegmentWorld(this._hiltTmp, this._tipTmp);
        if (!this._trailActive) {
          this._trailActive = true;
          for (let i = 0; i < this._trailN; i++) {
            this._trailHilts[i].copy(this._hiltTmp);
            this._trailTips[i].copy(this._tipTmp);
          }
        } else {
          for (let i = this._trailN - 1; i > 0; i--) {
            this._trailHilts[i].copy(this._trailHilts[i - 1]);
            this._trailTips[i].copy(this._trailTips[i - 1]);
          }
          this._trailHilts[0].copy(this._hiltTmp);
          this._trailTips[0].copy(this._tipTmp);
        }
        this.trailAlpha = Math.min(1.0, this.trailAlpha + dt * 16.0);
      } else {
        this.trailAlpha = Math.max(0.0, this.trailAlpha - dt * 4.5);
        if (this.trailAlpha <= 0.01) this._trailActive = false;
      }

      if (this._trailActive && this.trailAlpha > 0.01) {
        this._trailMesh.visible = true;
        this._trailMat.uniforms.uAlpha.value = this.trailAlpha;
        this._trailMat.uniforms.uTime.value = elapsed;
        const v = this._trailVerts;
        for (let i = 0; i < this._trailN; i++) {
          const h = this._trailHilts[i];
          const t = this._trailTips[i];
          const off = i * 6;
          v[off + 0] = h.x; v[off + 1] = h.y; v[off + 2] = h.z;
          v[off + 3] = t.x; v[off + 4] = t.y; v[off + 5] = t.z;
        }
        this._trailPosAttr.needsUpdate = true;
      } else {
        this._trailMesh.visible = false;
      }

      // 2. Projectiles
      for (let i = 0; i < this._projPool.length; i++) {
        const it = this._projPool[i];
        if (!it.active) continue;
        it.age += dt;
        const p = it.age / it.dur;
        if (p >= 1.0) { it.active = false; it.g.visible = false; continue; }
        this._vTmp.lerpVectors(it.start, it.end, p);
        this._vTmp.y += Math.sin(p * Math.PI) * it.arcH;
        it.g.position.copy(this._vTmp);
        this._vTmp2.lerpVectors(it.start, it.end, Math.min(1.0, p + 0.06));
        this._vTmp2.y += Math.sin(Math.min(1.0, p + 0.06) * Math.PI) * it.arcH;
        it.g.lookAt(this._vTmp2);
        if (it.style === "crescent") {
          it.g.rotateZ(it.tilt);
          const s = 0.85 + p * 0.55;
          it.g.scale.set(s, s, s);
        } else {
          it.g.scale.setScalar(1.0 + Math.sin(p * Math.PI) * 0.25);
        }
        it.mat.uniforms.uAlpha.value = Math.sin(Math.min(1.0, p * 4.0) * Math.PI * 0.5) * (1.0 - Math.max(0, (p - 0.72) / 0.28));
      }

      // 3. Continuous Beams
      for (let i = 0; i < this._beamPool.length; i++) {
        const it = this._beamPool[i];
        if (!it.active) continue;
        it.age += dt;
        const p = it.age / it.dur;
        if (p >= 1.0) { it.active = false; it.g.visible = false; continue; }
        const dist = Math.max(0.2, it.start.distanceTo(it.end));
        it.g.position.copy(it.start);
        it.g.lookAt(it.end);
        const pulseW = it.radius * (0.78 + 0.24 * Math.sin(elapsed * 32.0)) * Math.sin(Math.min(1, p * 4.5) * Math.PI * 0.5) * (1.0 - Math.max(0, (p - 0.75) / 0.25));
        it.g.scale.set(Math.max(0.05, pulseW), Math.max(0.05, pulseW), dist);
        const a = 1.0 - Math.max(0, (p - 0.75) / 0.25);
        it.outerMat.uniforms.uTime.value = elapsed;
        it.outerMat.uniforms.uAlpha.value = a;
        it.coreMat.uniforms.uAlpha.value = a;
      }

      // 4. Chain Lightning
      for (let i = 0; i < this._chainPool.length; i++) {
        const it = this._chainPool[i];
        if (!it.active) continue;
        it.age += dt;
        const p = it.age / it.dur;
        if (p >= 1.0) { it.active = false; it.mesh.visible = false; continue; }
        this._fillChainGeo(it);
        it.mat.uniforms.uAlpha.value = 1.0 - p * 0.75;
      }

      // 5. Lock-On Sigils
      for (let i = 0; i < this._sigilPool.length; i++) {
        const it = this._sigilPool[i];
        if (!it.active) continue;
        it.age += dt;
        const p = it.age / it.dur;
        if (p >= 1.0) { it.active = false; it.mesh.visible = false; continue; }
        it.mesh.rotation.y += dt * 3.8;
        it.mesh.scale.setScalar(it.maxScale);
        it.mat.uniforms.uTime.value = elapsed;
        it.mat.uniforms.uProg.value = p;
        it.mat.uniforms.uAlpha.value = Math.sin(Math.min(1, p * 5.0) * Math.PI * 0.5) * (1.0 - Math.max(0, (p - 0.75) / 0.25));
      }

      // 6. Shockwave Rings
      for (let i = 0; i < this._shockPool.length; i++) {
        const it = this._shockPool[i];
        if (!it.active) continue;
        it.age += dt;
        const p = it.age / it.dur;
        if (p >= 1.0) { it.active = false; it.mesh.visible = false; continue; }
        const ease = 1.0 - Math.pow(1.0 - p, 2.5);
        it.mesh.scale.setScalar(0.35 + it.maxRadius * ease);
        it.mat.uniforms.uAlpha.value = (1.0 - p) * 0.95;
      }

      // 7. Impact Flashes
      for (let i = 0; i < this._flashPool.length; i++) {
        const it = this._flashPool[i];
        if (!it.active) continue;
        it.age += dt;
        const p = it.age / it.dur;
        if (p >= 1.0) { it.active = false; it.g.visible = false; continue; }
        const pop = p < 0.25 ? p / 0.25 : 1.0 - (p - 0.25) / 0.75;
        it.g.scale.setScalar(it.maxScale * (0.4 + 0.85 * pop));
        it.mat.uniforms.uAlpha.value = pop;
      }

      // 8. Dash Ghosts
      for (let i = 0; i < this._ghostPool.length; i++) {
        const it = this._ghostPool[i];
        if (!it.active) continue;
        it.age += dt;
        if (it.age < 0) continue;
        const p = it.age / it.dur;
        if (p >= 1.0) { it.active = false; it.mesh.visible = false; continue; }
        it.mesh.scale.set(1.0 + p * 0.25, 1.0 + p * 0.12, 1.0 + p * 0.25);
        it.mat.uniforms.uAlpha.value = (1.0 - p) * 0.85;
      }
    }
  }

  root.VFXSkillCombatFX = VFXSkillCombatFX;
})(typeof window !== "undefined" ? window : globalThis);
