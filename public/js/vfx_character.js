(function (global) {
  "use strict";

  const REACTION_LABELS = {
    Idle: "🧍 Sẵn Sàng (Idle)",
    Electrocuted: "⚡ Bị Giật Điện (Electrocuted)",
    BurnPanic: "🔥 Cháy Hoảng Loạn (BurnPanic)",
    Frozen: "❄️ Đóng Băng (Frozen)",
    Knockback: "💥 Hất Văng (Knockback)",
    VoidLift: "🌑 Hút Trọng Lực (VoidLift)",
    HitStagger: "⚔️ Trúng Chém Choáng (HitStagger)",
    WindBlown: "🌪️ Gió Cuốn (WindBlown)",
    Blessed: "✨ Thăng Hoa (Blessed)",
  };

  const STATUS_TINTS = {
    Idle:         { hex: 0x000000, boost: 0.0 },
    Electrocuted: { hex: 0x38e8ff, boost: 0.42 },
    BurnPanic:    { hex: 0xff5a12, boost: 0.36 },
    Frozen:       { hex: 0x38d8ff, boost: 0.28 },
    Knockback:    { hex: 0xff3b2f, boost: 0.40 },
    VoidLift:     { hex: 0xa855f7, boost: 0.38 },
    HitStagger:   { hex: 0xff4455, boost: 0.42 },
    WindBlown:    { hex: 0x38e8d8, boost: 0.22 },
    Blessed:      { hex: 0xfacc15, boost: 0.34 },
  };

  class VFXCharacterController {
    constructor(scene, THREE, opts) {
      this.scene = scene;
      this.THREE = THREE;
      this.opts = opts || {};
      this.modelUrl = this.opts.modelUrl || "./assets/models/vfx_hero.glb";
      this.homeX = this.opts.x !== undefined ? this.opts.x : 0.0;
      this.homeZ = this.opts.z !== undefined ? this.opts.z : 0.35;
      this.homeYaw = this.opts.yaw !== undefined ? this.opts.yaw : 0.36;
      this.onStateChange = typeof this.opts.onStateChange === "function" ? this.opts.onStateChange : null;

      this.enabled = true;
      this.loaded = false;
      this.state = "Idle";
      this.stateTimer = 0;
      this.queuedChain = null;
      this.hitStopTimer = 0;
      this.curX = this.homeX;
      this.curY = 0;
      this.curZ = this.homeZ;
      this.curYaw = this.homeYaw;
      this.velX = 0;
      this.velZ = 0;
      this.flashPulse = 0;

      this.root = new THREE.Group();
      this.root.position.set(this.homeX, 0, this.homeZ);
      this.root.rotation.y = this.homeYaw;
      this.scene.add(this.root);

      this.modelRoot = new THREE.Group();
      this.root.add(this.modelRoot);

      this.mixer = null;
      this.actions = {};
      this.activeAction = null;
      this.animNames = [];
      this._materials = [];
      this._baseEmissive = [];

      this._initOverlays();
      this._loadModel();
    }

    _initOverlays() {
      const THREE = this.THREE;

      // 1. Frozen translucent faceted crystal encasement block
      const iceGeo = new THREE.CylinderGeometry(0.62, 0.78, 2.08, 6, 2);
      iceGeo.translate(0, 1.04, 0);
      const pos = iceGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        const topTap = vy > 1.75 ? 0.48 : 1.0;
        const j = 1.0 + Math.sin(vx * 7.3 + vy * 5.1 + vz * 9.7) * 0.14;
        pos.setXYZ(i, vx * topTap * j, vy, vz * topTap * j);
      }
      iceGeo.computeVertexNormals();
      this._iceMat = new THREE.ShaderMaterial({
        customProgramCacheKey: () => "vfx_char_ice",
        uniforms: {
          uAlpha: { value: 0 },
          uTime: { value: 0 },
          uCore: { value: new THREE.Color(0xeafaff) },
          uMid: { value: new THREE.Color(0x1da8ff) },
        },
        vertexShader: `
          varying vec3 vNormal; varying vec3 vView; varying vec3 vObj;
          void main() {
            vObj = position;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vView = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform float uAlpha; uniform float uTime; uniform vec3 uCore; uniform vec3 uMid;
          varying vec3 vNormal; varying vec3 vView; varying vec3 vObj;
          void main() {
            vec3 N = normalize(vNormal);
            vec3 V = normalize(vView);
            vec3 L = normalize(vec3(0.4, 0.85, 0.55));
            vec3 H = normalize(L + V);
            float fres = pow(max(0.0001, 1.0 - abs(dot(N, V))), 1.75);
            float spec = pow(max(0.0001, dot(N, H)), 18.0);
            float facet = 0.45 + 0.55 * max(0.0, dot(N, L));
            vec3 col = mix(uMid * facet * 1.15, uCore * 1.65, fres * 0.72 + spec * 0.95);
            float a = clamp(0.32 + fres * 0.52 + spec * 0.25, 0.0, 0.82) * uAlpha;
            if (a < 0.02) discard;
            gl_FragColor = vec4(col, a);
          }
        `,
        transparent: true, depthWrite: false, side: THREE.FrontSide,
      });
      this._iceMesh = new THREE.Mesh(iceGeo, this._iceMat);
      this._iceMesh.frustumCulled = false;
      this._iceMesh.visible = false;
      this.root.add(this._iceMesh);

      // 2. Pre-allocated 3 crackling body lightning arcs for Electrocuted
      this._elecArcs = [];
      const segs = 11;
      for (let i = 0; i < 3; i++) {
        const verts = new Float32Array(segs * 2 * 3);
        const uvs = new Float32Array(segs * 2 * 2);
        const indices = [];
        for (let k = 0; k < segs; k++) {
          const t = k / (segs - 1);
          uvs[k * 4] = t; uvs[k * 4 + 1] = 0;
          uvs[k * 4 + 2] = t; uvs[k * 4 + 3] = 1;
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
          customProgramCacheKey: () => "vfx_char_elec",
          uniforms: {
            uAlpha: { value: 0 },
            uCore: { value: new THREE.Color(0xf8ffff) },
            uMid: { value: new THREE.Color(0x38d8ff) },
          },
          vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `
            uniform float uAlpha; uniform vec3 uCore; uniform vec3 uMid; varying vec2 vUv;
            void main() {
              float d = abs(vUv.y - 0.5) * 2.0;
              float core = exp(-d * d * 12.0);
              float halo = exp(-d * d * 2.6);
              vec3 col = mix(uMid * 1.65, uCore * 2.35, core);
              float a = halo * uAlpha;
              if (a < 0.02) discard;
              gl_FragColor = vec4(col, a);
            }
          `,
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false;
        mesh.visible = false;
        this.root.add(mesh);
        this._elecArcs.push({ mesh, mat, posAttr, verts, segs });
      }

      this._tmpColor = new THREE.Color();
    }

    _fillElecArcs() {
      for (let i = 0; i < this._elecArcs.length; i++) {
        const arc = this._elecArcs[i];
        const ang0 = Math.random() * Math.PI * 2;
        const ang1 = ang0 + (Math.random() - 0.5) * 2.8;
        const y0 = 0.25 + (i % 3) * 0.45;
        const y1 = 1.15 + Math.random() * 0.72;
        const r = 0.48 + (i % 2) * 0.14;
        const v = arc.verts;
        for (let k = 0; k < arc.segs; k++) {
          const t = k / (arc.segs - 1);
          const ang = ang0 + (ang1 - ang0) * t;
          const jag = Math.sin(t * Math.PI) * 0.22;
          const px = Math.cos(ang) * r + (Math.random() - 0.5) * jag;
          const py = y0 + (y1 - y0) * t + (Math.random() - 0.5) * jag;
          const pz = Math.sin(ang) * r + (Math.random() - 0.5) * jag;
          const off = k * 6;
          const w = 0.11;
          v[off + 0] = px - w; v[off + 1] = py; v[off + 2] = pz;
          v[off + 3] = px + w; v[off + 4] = py; v[off + 5] = pz;
        }
        arc.posAttr.needsUpdate = true;
      }
    }

    _loadModel() {
      if (!global.GLTFLoader) return;
      const loader = new global.GLTFLoader();
      if (global.MeshoptDecoder && loader.setMeshoptDecoder) loader.setMeshoptDecoder(global.MeshoptDecoder);
      loader.load(this.modelUrl, (gltf) => {
        const obj = gltf.scene;
        const THREE = this.THREE;
        // Scale to 1.95m tall & ground feet at y=0
        const b = new THREE.Box3().setFromObject(obj);
        const sz = new THREE.Vector3();
        b.getSize(sz);
        const s = 1.95 / Math.max(0.01, sz.y);
        obj.scale.setScalar(s);
        obj.updateMatrixWorld(true);
        const b2 = new THREE.Box3().setFromObject(obj);
        const c = new THREE.Vector3();
        b2.getCenter(c);
        obj.position.set(-c.x, -b2.min.y, -c.z);
        // Flip 180deg so visor/chest face +Z toward camera and impact targets
        this.modelRoot.rotation.y = Math.PI;

        const seenMat = new Set();
        obj.traverse((node) => {
          if (node.isMesh && node.material) {
            node.frustumCulled = false;
            const list = Array.isArray(node.material) ? node.material : [node.material];
            for (const m of list) {
              if (seenMat.has(m)) continue;
              seenMat.add(m);
              if (m.emissive) {
                this._materials.push(m);
                this._baseEmissive.push({
                  col: m.emissive.clone(),
                  intensity: m.emissiveIntensity !== undefined ? m.emissiveIntensity : 1.0,
                });
              }
            }
          }
        });

        this.modelRoot.add(obj);
        this.mixer = new THREE.AnimationMixer(obj);
        if (gltf.animations && gltf.animations.length) {
          for (const clip of gltf.animations) {
            const act = this.mixer.clipAction(clip);
            if (clip.name === "Knockback" || clip.name === "HitStagger") {
              act.setLoop(THREE.LoopOnce, 1);
              act.clampWhenFinished = true;
            }
            this.actions[clip.name] = act;
            this.animNames.push(clip.name);
          }
        }
        this.loaded = true;
        this._switchAnim("Idle", 0.0);
        this._emitState();
      });
    }

    _emitState() {
      if (this.onStateChange) {
        this.onStateChange(this.getState());
      }
    }

    _switchAnim(name, fadeSec = 0.16) {
      if (!this.mixer) return;
      const next = this.actions[name] || this.actions.Idle;
      if (!next) return;
      if (this.activeAction === next && (name !== "Knockback" && name !== "HitStagger")) return;
      next.reset();
      next.enabled = true;
      next.setEffectiveWeight(1.0);
      next.play();
      if (this.activeAction && this.activeAction !== next) {
        this.activeAction.crossFadeTo(next, Math.max(0.04, fadeSec), false);
      }
      this.activeAction = next;
    }

    setEnabled(flag) {
      this.enabled = !!flag;
      this.root.visible = this.enabled;
      if (!this.enabled) this.reset();
      this._emitState();
    }

    reset() {
      this.state = "Idle";
      this.stateTimer = 0;
      this.queuedChain = null;
      this.hitStopTimer = 0;
      this.flashPulse = 0;
      this.curX = this.homeX;
      this.curY = 0;
      this.curZ = this.homeZ;
      this.curYaw = this.homeYaw;
      this.velX = 0;
      this.velZ = 0;
      this.root.position.set(this.homeX, 0, this.homeZ);
      this.root.rotation.y = this.homeYaw;
      this._iceMesh.visible = false;
      for (const a of this._elecArcs) a.mesh.visible = false;
      this._applyEmissive(0x000000, 0);
      this._switchAnim("Idle", 0.14);
      this._emitState();
    }

    triggerReaction(name, ix = 0, iz = 0, duration = 1.65, opts = null) {
      if (!this.enabled) return;
      const anim = this.actions[name] || !this.loaded ? name : "HitStagger";
      const o = opts || {};
      this.state = REACTION_LABELS[anim] ? anim : "HitStagger";
      this.stateTimer = duration;
      this.queuedChain = o.chain || null;
      this.flashPulse = 1.0;

      // Face impact if directional or push away from epicenter
      const dx = this.curX - ix;
      const dz = this.curZ - iz;
      const dist = Math.hypot(dx, dz);
      const nx = dist > 0.08 ? dx / dist : Math.sin(this.homeYaw);
      const nz = dist > 0.08 ? dz / dist : Math.cos(this.homeYaw);

      if (this.state === "Knockback" || this.state === "HitStagger") {
        this.hitStopTimer = 0.05;
        const imp = this.state === "Knockback" ? 4.8 : 2.2;
        this.velX = nx * imp;
        this.velZ = nz * imp;
        if (dist > 0.12) this.curYaw = Math.atan2(ix - this.curX, iz - this.curZ);
      } else if (this.state === "WindBlown") {
        this.velX = nx * 2.8;
        this.velZ = nz * 2.8;
        if (dist > 0.12) this.curYaw = Math.atan2(ix - this.curX, iz - this.curZ);
      } else if (this.state === "VoidLift") {
        this.velX = -nx * 1.4;
        this.velZ = -nz * 1.4;
      }

      this._switchAnim(this.state, this.state === "Knockback" || this.state === "HitStagger" ? 0.06 : 0.14);
      this._emitState();
    }

    reactToPreset(preset, x = 0, y = 0.05, z = 0) {
      if (!this.enabled || !preset) return;
      const dist = Math.hypot(this.curX - x, this.curZ - z);
      if (dist > 14.5) return; // clicked far away outside blast zone

      const key = String(preset.key || "").toLowerCase();
      const cat = String(preset.cat || "").toLowerCase();

      if (cat === "lightning" || /thunder|volt|lightning|storm|emp|arc/.test(key)) {
        this.triggerReaction("Electrocuted", x, z, 1.65);
      } else if (cat === "ice" || /ice|frost|glacier|blizzard|snow|cryo/.test(key)) {
        this.triggerReaction("Frozen", x, z, 1.9);
      } else if (cat === "void" || /black_hole|void|gravity|abyss|singularity/.test(key)) {
        this.triggerReaction("VoidLift", x, z, 1.85);
      } else if (cat === "fire" || /meteor|magma|volcano|hellfire|inferno|phoenix|flame/.test(key)) {
        if (/meteor|eruption|impact|nova|slam|earthquake|blast/.test(key)) {
          this.triggerReaction("Knockback", x, z, 0.58, { chain: { name: "BurnPanic", dur: 1.3 } });
        } else {
          this.triggerReaction("BurnPanic", x, z, 1.65);
        }
      } else if (cat === "combat" || /execute|slash|sword|berserk|blood/.test(key)) {
        if (/execute|drop|slam|final|judgment|seismic/.test(key)) {
          this.triggerReaction("Knockback", x, z, 0.95);
        } else {
          this.triggerReaction("HitStagger", x, z, 0.9);
        }
      } else if (cat === "water" || /wind|tornado|tempest|gale|whirl|splash|tsunami/.test(key)) {
        this.triggerReaction("WindBlown", x, z, 1.55);
      } else if (cat === "light" || cat === "nature" || /wish|blessing|lotus|festival|heal|sakura/.test(key)) {
        this.triggerReaction("Blessed", x, z, 1.65);
      } else if (cat === "prophunt") {
        if (/bloodlust|hunter/.test(key)) this.triggerReaction("HitStagger", x, z, 1.0);
        else if (/fox|kitsune/.test(key)) this.triggerReaction("BurnPanic", x, z, 1.55);
        else if (/seal|lock/.test(key)) this.triggerReaction("Frozen", x, z, 1.65);
        else this.triggerReaction("Blessed", x, z, 1.6);
      } else {
        this.triggerReaction("VoidLift", x, z, 1.55);
      }
    }

    reactToAtom(atom, x = 0, y = 0.05, z = 0) {
      if (!this.enabled || !atom) return;
      const dist = Math.hypot(this.curX - x, this.curZ - z);
      if (dist > 14.5) return;

      const fam = atom.familyIdx;
      const pal = String(atom.palette || "");
      if (fam === 6 || /storm|plasma_volt/.test(pal)) {
        this.triggerReaction("Electrocuted", x, z, 1.5);
      } else if (/glacial|glacier_indigo/.test(pal) || (fam === 5 && atom.variantIdx === 1)) {
        this.triggerReaction("Frozen", x, z, 1.75);
      } else if (fam === 4 && atom.variantIdx === 1 || /void|abyss_teal/.test(pal)) {
        this.triggerReaction("VoidLift", x, z, 1.65);
      } else if (fam === 4 && atom.variantIdx === 0 || fam === 7) {
        this.triggerReaction("WindBlown", x, z, 1.45);
      } else if (/inferno|bluefire|solar/.test(pal)) {
        this.triggerReaction("BurnPanic", x, z, 1.5);
      } else if (fam === 0 || fam === 1) {
        this.triggerReaction("HitStagger", x, z, 0.9);
      } else {
        this.triggerReaction("Blessed", x, z, 1.5);
      }
    }

    reactToCombo(atomIds, x = 0, y = 0.05, z = 0) {
      if (!this.enabled || !atomIds || !atomIds.length || !global.VFX_ATOM_BY_ID) return;
      const a = global.VFX_ATOM_BY_ID[atomIds[0]];
      if (a) this.reactToAtom(a, x, y, z);
    }

    _applyEmissive(tintHex, intensityScale) {
      if (!this._materials.length) return;
      this._tmpColor.setHex(tintHex);
      for (let i = 0; i < this._materials.length; i++) {
        const m = this._materials[i];
        const base = this._baseEmissive[i];
        if (intensityScale <= 0.01) {
          m.emissive.copy(base.col);
          if (m.emissiveIntensity !== undefined) m.emissiveIntensity = base.intensity;
        } else {
          const isEmissivePart = base.col.r + base.col.g + base.col.b > 0.05;
          m.emissive.copy(base.col).lerp(this._tmpColor, Math.min(0.85, intensityScale * (isEmissivePart ? 0.9 : 0.55)));
          if (m.emissiveIntensity !== undefined) {
            m.emissiveIntensity = isEmissivePart
              ? base.intensity + intensityScale * 1.4
              : intensityScale * 0.42;
          }
        }
      }
    }

    update(dt, elapsed) {
      if (!this.enabled || !this.loaded) return;

      if (this.hitStopTimer > 0) {
        this.hitStopTimer -= dt;
        this._applyEmissive(0xffffff, 1.4);
        return;
      }

      if (this.mixer) this.mixer.update(dt);
      this.flashPulse = Math.max(0, this.flashPulse - dt * 3.8);

      if (this.state !== "Idle") {
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          if (this.queuedChain) {
            const next = this.queuedChain;
            this.queuedChain = null;
            this.triggerReaction(next.name, this.curX, this.curZ, next.dur);
          } else {
            this.state = "Idle";
            this._switchAnim("Idle", 0.24);
            this._emitState();
          }
        }
      }

      // Physics & home return damping
      this.curX += this.velX * dt;
      this.curZ += this.velZ * dt;
      this.velX *= Math.pow(0.06, dt);
      this.velZ *= Math.pow(0.06, dt);

      if (this.state === "Idle") {
        const k = 1.0 - Math.pow(0.02, dt);
        this.curX += (this.homeX - this.curX) * k;
        this.curZ += (this.homeZ - this.curZ) * k;
        // Shortest-angle lerp back to homeYaw
        let diff = this.homeYaw - this.curYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.curYaw += diff * k;
      }

      let jx = 0, jy = 0, jz = 0;
      if (this.state === "Electrocuted") {
        jx = (Math.random() - 0.5) * 0.14;
        jz = (Math.random() - 0.5) * 0.14;
        jy = Math.abs(Math.sin(elapsed * 42.0)) * 0.05;
        this._fillElecArcs();
        const strobe = 0.6 + 0.4 * Math.sin(elapsed * 55.0);
        for (const arc of this._elecArcs) {
          arc.mesh.visible = true;
          arc.mat.uniforms.uAlpha.value = strobe;
        }
        this._iceMesh.visible = false;
        this._applyEmissive(0x38e8ff, 0.25 + strobe * 0.35);
      } else {
        for (const arc of this._elecArcs) arc.mesh.visible = false;

        if (this.state === "Frozen") {
          this._iceMesh.visible = true;
          this._iceMat.uniforms.uTime.value = elapsed;
          const pop = Math.min(1.0, (1.9 - Math.max(0, this.stateTimer)) * 5.0);
          const fade = this.stateTimer < 0.3 ? Math.max(0, this.stateTimer / 0.3) : 1.0;
          this._iceMat.uniforms.uAlpha.value = pop * fade;
          this._iceMesh.scale.setScalar(0.75 + pop * 0.25);
          jx = Math.sin(elapsed * 48.0) * 0.015;
          this._applyEmissive(0x38d8ff, 0.26 * fade);
        } else {
          this._iceMesh.visible = false;
          if (this.state === "VoidLift") {
            jy = 0.55 + Math.sin(elapsed * 3.5) * 0.14;
            this.curYaw += dt * 1.2;
            this._applyEmissive(0xa855f7, 0.35 + Math.sin(elapsed * 6.0) * 0.12);
          } else if (this.state === "BurnPanic") {
            this._applyEmissive(0xff5a12, 0.28 + 0.18 * Math.sin(elapsed * 22.0));
          } else if (this.state === "Idle") {
            this._applyEmissive(0x000000, 0);
          } else {
            const st = STATUS_TINTS[this.state] || STATUS_TINTS.HitStagger;
            this._applyEmissive(st.hex, st.boost * (0.55 + 0.45 * this.flashPulse));
          }
        }
      }

      this.curY += (jy - this.curY) * Math.min(1.0, dt * 14.0);
      this.root.position.set(this.curX + jx, this.curY, this.curZ + jz);
      this.root.rotation.y = this.curYaw;
    }

    getState() {
      return {
        loaded: this.loaded,
        enabled: this.enabled,
        state: this.state,
        label: REACTION_LABELS[this.state] || this.state,
        animations: this.animNames.slice(),
      };
    }
  }

  global.VFXCharacterController = VFXCharacterController;
})(typeof window !== "undefined" ? window : globalThis);
