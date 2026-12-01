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
    CastSlash: "⚔️ Chém Trảm (CastSlash)",
    CastSpin: "🌀 Toàn Phong Trảm (CastSpin)",
    CastThrust: "🗡️ Đột Kích Thương (CastThrust)",
    CastSlam: "💥 Giáng Trọng Kiếm (CastSlam)",
    CastBeam: "☄️ Bắn Tia Năng Lượng (CastBeam)",
    CastSummon: "🔮 Triệu Hồi Pháp Trận (CastSummon)",
    CastNova: "💫 Bùng Nổ Năng Lượng (CastNova)",
    CastBarrier: "🛡️ Khai Kết Giới (CastBarrier)",
    CastDash: "💨 Thuấn Bộ Áp Sát (CastDash)",
    CastUltimate: "🌟 Tối Thượng Tuyệt Kỹ (CastUltimate)",
    CastZigZagDash: "⚡ Lướt Chém Chữ Z (CastZigZagDash)",
    CastSkyPlunge: "☄️ Bay Lên Đâm Xuống (CastSkyPlunge)",
    CastAirCombo: "🦅 Liên Hoàn Trên Không (CastAirCombo)",
    CastBlinkStrike: "👤 Biến Ảnh Sau Lưng (CastBlinkStrike)",
    CastRisingDragon: "🐉 Thăng Long Toàn Phong (CastRisingDragon)",
    CastMeteorBarrage: "🌪️ Loạn Trảm Tứ Phương (CastMeteorBarrage)",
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
      this.role = this.opts.role || "hero";
      this.castTint = 0x4df3d8;
      this.movePlan = null;
      this._weaponBone = null;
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
      this.airY = 0;
      this.velY = 0;
      this.airGravity = 20.0;
      this.airPitch = 0;
      this.flashPulse = 0;
      this._tmpBoneQ = new THREE.Quaternion();
      this._tmpDir = new THREE.Vector3();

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
          if (node.isBone && node.name === "Weapon_R") {
            this._weaponBone = node;
          }
          if (node.isMesh && node.material) {
            node.frustumCulled = false;
            const list = Array.isArray(node.material) ? node.material : [node.material];
            for (const m of list) {
              if (seenMat.has(m)) continue;
              seenMat.add(m);
              if (this.role === "dummy") {
                if (m.name === "HeroCape" && m.color) m.color.setHex(0x2d1b4e);
                if (m.name === "EmissiveCore" && m.emissive) m.emissive.setHex(0xff3366);
                if (m.name === "ArmorDark" && m.color) m.color.setHex(0x161922);
              }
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
            if (clip.name === "Knockback" || clip.name === "HitStagger" || clip.name.indexOf("Cast") === 0) {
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
      const isOneShot = name === "Knockback" || name === "HitStagger" || name.indexOf("Cast") === 0;
      if (this.activeAction === next && !isOneShot) return;
      next.reset();
      next.enabled = true;
      next.setEffectiveWeight(1.0);
      next.play();
      if (this.activeAction && this.activeAction !== next) {
        this.activeAction.crossFadeTo(next, Math.max(0.04, fadeSec), false);
      }
      this.activeAction = next;
    }

    setHome(x, z, yaw, immediate = false) {
      this.homeX = x;
      this.homeZ = z;
      if (yaw !== undefined) this.homeYaw = yaw;
      if (immediate) {
        this.curX = this.homeX;
        this.curY = 0;
        this.curZ = this.homeZ;
        this.curYaw = this.homeYaw;
        this.airY = 0;
        this.velY = 0;
        this.airPitch = 0;
        this.movePlan = null;
        this.root.position.set(this.curX, 0, this.curZ);
        this.root.rotation.y = this.curYaw;
        this.modelRoot.rotation.x = 0;
      }
    }

    getWeaponSegmentWorld(hiltOut, tipOut) {
      const h = hiltOut || new this.THREE.Vector3();
      const t = tipOut || new this.THREE.Vector3();
      if (this._weaponBone) {
        this.root.updateMatrixWorld(true);
        this._weaponBone.getWorldPosition(h);
        this._weaponBone.getWorldQuaternion(this._tmpBoneQ);
        this._tmpDir.set(0, 1, 0).applyQuaternion(this._tmpBoneQ).normalize();
        t.copy(h).addScaledVector(this._tmpDir, 0.94);
        return { hilt: h, tip: t };
      }
      const sy = Math.sin(this.curYaw);
      const cy = Math.cos(this.curYaw);
      h.set(this.curX + sy * 0.45, this.curY + this.airY + 1.05, this.curZ + cy * 0.45);
      t.set(h.x + sy * 0.85, h.y + 0.35, h.z + cy * 0.85);
      return { hilt: h, tip: t };
    }

    applyHitStop(sec = 0.055) {
      if (!this.enabled) return;
      this.hitStopTimer = Math.max(this.hitStopTimer, Number(sec || 0.055));
    }

    launchAirborne(upVel = 6.8, pushVel = 3.6, fromX = 0, fromZ = 0, duration = 1.45) {
      if (!this.enabled) return;
      if (this.airY > 0.16) {
        this.velY = Math.max(this.velY, upVel * 0.68);
      } else {
        this.velY = upVel;
      }
      this.airPitch = -0.34;
      const dx = this.curX - fromX;
      const dz = this.curZ - fromZ;
      const d = Math.hypot(dx, dz) || 1;
      this.velX = (dx / d) * pushVel;
      this.velZ = (dz / d) * pushVel;
      this.triggerReaction("Knockback", fromX, fromZ, duration);
    }

    getWeaponWorldPos(outVec) {
      const target = outVec || new this.THREE.Vector3();
      if (this._weaponBone) {
        this.root.updateMatrixWorld(true);
        this._weaponBone.getWorldPosition(target);
        target.x += Math.sin(this.curYaw) * 0.45;
        target.z += Math.cos(this.curYaw) * 0.45;
        return target;
      }
      target.set(
        this.curX + Math.sin(this.curYaw) * 0.65,
        this.curY + 1.15,
        this.curZ + Math.cos(this.curYaw) * 0.65
      );
      return target;
    }

    playCast(opts) {
      if (!this.enabled) return;
      const o = opts || {};
      const anim = o.anim && this.actions[o.anim] ? o.anim : "CastSlash";
      const durSec = Math.max(0.55, Number(o.durSec || 0.95));
      this.castTint = o.tintHex !== undefined ? o.tintHex : 0x4df3d8;
      this.queuedChain = null;
      this.state = anim;
      this.stateTimer = durSec;
      this.flashPulse = 1.0;

      // Orient caster toward target coordinate (hero model faces +Z in local coords)
      const tx = o.targetX !== undefined ? o.targetX : this.homeX;
      const tz = o.targetZ !== undefined ? o.targetZ : this.homeZ - 2.6;
      const dx = tx - this.homeX;
      const dz = tz - this.homeZ;
      const dist = Math.hypot(dx, dz) || 1;
      const dirX = dx / dist;
      const dirZ = dz / dist;
      const faceYaw = dist > 0.05 ? Math.atan2(dx, dz) : this.homeYaw;
      this.curYaw = faceYaw;

      const moveType = o.moveType || "none";
      const moveDist = Number(o.moveDist || 0);
      if (moveType !== "none") {
        let ex = this.homeX;
        let ez = this.homeZ;
        let apexY = 0;
        if (moveType === "lunge") {
          ex = this.homeX + dirX * Math.min(moveDist, dist * 0.72);
          ez = this.homeZ + dirZ * Math.min(moveDist, dist * 0.72);
        } else if (moveType === "dash_through") {
          const step = Math.max(moveDist, dist + 1.0);
          ex = this.homeX + dirX * step;
          ez = this.homeZ + dirZ * step;
        } else if (moveType === "leap_slam") {
          ex = this.homeX + dirX * Math.min(moveDist, dist * 0.78);
          ez = this.homeZ + dirZ * Math.min(moveDist, dist * 0.78);
          apexY = 1.45;
        } else if (moveType === "ascend") {
          ex = this.homeX + dirX * 0.35;
          ez = this.homeZ + dirZ * 0.35;
          apexY = 1.25;
        } else if (moveType === "backstep") {
          ex = this.homeX - dirX * (moveDist || 1.15);
          ez = this.homeZ - dirZ * (moveDist || 1.15);
        } else if (moveType === "sky_plunge") {
          ex = tx - dirX * 0.45;
          ez = tz - dirZ * 0.45;
          apexY = 3.75;
        } else if (moveType === "air_combo") {
          ex = tx - dirX * 0.95;
          ez = tz - dirZ * 0.95;
          apexY = 2.25;
        } else if (moveType === "rising_spiral") {
          ex = tx - dirX * 0.65;
          ez = tz - dirZ * 0.65;
          apexY = 2.45;
        } else if (moveType === "blink_behind") {
          ex = tx + dirX * 1.55;
          ez = tz + dirZ * 1.55;
        } else if (moveType === "zigzag_dash") {
          ex = tx + dirX * 0.75;
          ez = tz + dirZ * 0.75;
        } else if (moveType === "omni_barrage") {
          ex = tx;
          ez = tz;
        }
        this.movePlan = {
          type: moveType,
          duration: durSec,
          elapsed: 0,
          startX: this.homeX,
          startZ: this.homeZ,
          endX: ex,
          endZ: ez,
          tx,
          tz,
          dirX,
          dirZ,
          perpX: -dirZ,
          perpZ: dirX,
          dist,
          faceYaw,
          apexY,
        };
      } else {
        this.movePlan = null;
      }

      if (this.loaded) {
        const clip = this.actions[anim] ? this.actions[anim].getClip() : null;
        if (clip && this.actions[anim]) {
          this.actions[anim].setEffectiveTimeScale(clip.duration / durSec);
        }
        this._switchAnim(anim, 0.08);
      }
      this._emitState();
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
      this.movePlan = null;
      this.curX = this.homeX;
      this.curY = 0;
      this.curZ = this.homeZ;
      this.curYaw = this.homeYaw;
      this.velX = 0;
      this.velZ = 0;
      this.airY = 0;
      this.velY = 0;
      this.airPitch = 0;
      this.root.position.set(this.homeX, 0, this.homeZ);
      this.root.rotation.y = this.homeYaw;
      this.modelRoot.rotation.x = 0;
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
            this.movePlan = null;
            this._switchAnim("Idle", 0.24);
            this._emitState();
          }
        }
      }

      // Physics, skill kinematics & home return damping
      let jy = 0;
      if (this.state.indexOf("Cast") === 0 && this.movePlan) {
        const mp = this.movePlan;
        mp.elapsed = Math.min(mp.duration, mp.elapsed + dt);
        const p = mp.duration > 0 ? mp.elapsed / mp.duration : 1;
        if (mp.type === "lunge" || mp.type === "backstep") {
          const arc = Math.sin(p * Math.PI);
          this.curX = mp.startX + (mp.endX - mp.startX) * arc;
          this.curZ = mp.startZ + (mp.endZ - mp.startZ) * arc;
        } else if (mp.type === "dash_through") {
          const s = p < 0.72 ? Math.min(1, p / 0.45) : Math.max(0, 1 - (p - 0.72) / 0.28);
          const ease = s * s * (3 - 2 * s);
          this.curX = mp.startX + (mp.endX - mp.startX) * ease;
          this.curZ = mp.startZ + (mp.endZ - mp.startZ) * ease;
        } else if (mp.type === "leap_slam") {
          const rush = Math.min(1, p / 0.65);
          const ret = p > 0.78 ? (p - 0.78) / 0.22 : 0;
          const blend = rush * (1 - ret);
          this.curX = mp.startX + (mp.endX - mp.startX) * blend;
          this.curZ = mp.startZ + (mp.endZ - mp.startZ) * blend;
          jy = p < 0.68 ? Math.sin((p / 0.68) * Math.PI) * mp.apexY : 0;
        } else if (mp.type === "ascend") {
          const bell = Math.sin(p * Math.PI);
          this.curX = mp.startX + (mp.endX - mp.startX) * bell;
          this.curZ = mp.startZ + (mp.endZ - mp.startZ) * bell;
          jy = bell * mp.apexY;
        } else if (mp.type === "sky_plunge") {
          const rush = Math.min(1.0, p / 0.30);
          const ret = p > 0.80 ? (p - 0.80) / 0.20 : 0.0;
          const blend = rush * (1.0 - ret);
          this.curX = mp.startX + (mp.endX - mp.startX) * blend;
          this.curZ = mp.startZ + (mp.endZ - mp.startZ) * blend;
          if (p < 0.28) {
            jy = Math.sin((p / 0.28) * Math.PI * 0.5) * mp.apexY;
          } else if (p < 0.52) {
            jy = mp.apexY + Math.sin((p - 0.28) * 18.0) * 0.08;
          } else if (p < 0.66) {
            const k = (p - 0.52) / 0.14;
            jy = mp.apexY * (1.0 - k * k);
          } else {
            jy = 0;
          }
          this.curYaw = Math.atan2(mp.tx - this.curX, mp.tz - this.curZ);
        } else if (mp.type === "air_combo") {
          const rush = Math.min(1.0, p / 0.22);
          const ret = p > 0.82 ? (p - 0.82) / 0.18 : 0.0;
          const blend = rush * (1.0 - ret);
          const side = Math.sin(p * Math.PI * 3.0) * 0.38 * blend;
          this.curX = mp.startX + (mp.endX - mp.startX) * blend + mp.perpX * side;
          this.curZ = mp.startZ + (mp.endZ - mp.startZ) * blend + mp.perpZ * side;
          if (p < 0.22) jy = (p / 0.22) * mp.apexY;
          else if (p < 0.74) jy = mp.apexY + Math.sin(p * Math.PI * 6.0) * 0.16;
          else if (p < 0.88) jy = mp.apexY * Math.max(0, 1.0 - (p - 0.74) / 0.14);
          else jy = 0;
          this.curYaw = Math.atan2(mp.tx - this.curX, mp.tz - this.curZ);
        } else if (mp.type === "rising_spiral") {
          const rush = Math.min(1.0, p / 0.45);
          const ret = p > 0.75 ? (p - 0.75) / 0.25 : 0.0;
          const blend = rush * (1.0 - ret);
          const rad = (1.0 - ret) * 0.45 * Math.sin(p * Math.PI * 2.0);
          this.curX = mp.startX + (mp.endX - mp.startX) * blend + mp.perpX * rad;
          this.curZ = mp.startZ + (mp.endZ - mp.startZ) * blend + mp.perpZ * rad;
          jy = p < 0.65 ? Math.sin((p / 0.65) * Math.PI * 0.5) * mp.apexY : mp.apexY * Math.max(0, 1.0 - (p - 0.65) / 0.30);
          this.curYaw = Math.atan2(mp.tx - this.curX, mp.tz - this.curZ);
        } else if (mp.type === "blink_behind") {
          if (p < 0.24) {
            const k = p / 0.24;
            this.curX = mp.startX - mp.dirX * 0.45 * k;
            this.curZ = mp.startZ - mp.dirZ * 0.45 * k;
            this.curYaw = mp.faceYaw;
          } else if (p < 0.76) {
            this.curX = mp.endX;
            this.curZ = mp.endZ;
            this.curYaw = Math.atan2(mp.tx - this.curX, mp.tz - this.curZ);
          } else {
            const k = (p - 0.76) / 0.24;
            this.curX = mp.endX + (mp.startX - mp.endX) * k;
            this.curZ = mp.endZ + (mp.startZ - mp.endZ) * k;
            this.curYaw = mp.faceYaw;
          }
        } else if (mp.type === "zigzag_dash") {
          const midX = (mp.startX + mp.tx) * 0.5;
          const midZ = (mp.startZ + mp.tz) * 0.5;
          const wp1X = midX + mp.perpX * 1.95;
          const wp1Z = midZ + mp.perpZ * 1.95;
          const wp2X = mp.tx - mp.dirX * 0.25 - mp.perpX * 1.95;
          const wp2Z = mp.tz - mp.dirZ * 0.25 - mp.perpZ * 1.95;
          const wp3X = mp.tx + mp.dirX * 0.85;
          const wp3Z = mp.tz + mp.dirZ * 0.85;
          let ax = mp.startX, az = mp.startZ, bx = wp1X, bz = wp1Z, segT = 0;
          if (p < 0.28) {
            segT = p / 0.28;
          } else if (p < 0.58) {
            ax = wp1X; az = wp1Z; bx = wp2X; bz = wp2Z; segT = (p - 0.28) / 0.30;
          } else if (p < 0.82) {
            ax = wp2X; az = wp2Z; bx = wp3X; bz = wp3Z; segT = (p - 0.58) / 0.24;
          } else {
            ax = wp3X; az = wp3Z; bx = mp.startX; bz = mp.startZ; segT = (p - 0.82) / 0.18;
          }
          const smooth = segT * segT * (3 - 2 * segT);
          this.curX = ax + (bx - ax) * smooth;
          this.curZ = az + (bz - az) * smooth;
          if (Math.hypot(bx - ax, bz - az) > 0.05) {
            this.curYaw = Math.atan2(bx - ax, bz - az);
          }
        } else if (mp.type === "omni_barrage") {
          if (p < 0.82) {
            const u = p / 0.82;
            const ang = mp.faceYaw + Math.PI - 2.1 + u * 4.2;
            const r = 1.65;
            this.curX = mp.tx + Math.sin(ang) * r;
            this.curZ = mp.tz + Math.cos(ang) * r;
            jy = Math.sin(u * Math.PI * 3.0) * 0.45;
            this.curYaw = Math.atan2(mp.tx - this.curX, mp.tz - this.curZ);
          } else {
            const k = (p - 0.82) / 0.18;
            const ang = mp.faceYaw + Math.PI + 2.1;
            const lx = mp.tx + Math.sin(ang) * 1.65;
            const lz = mp.tz + Math.cos(ang) * 1.65;
            this.curX = lx + (mp.startX - lx) * k;
            this.curZ = lz + (mp.startZ - lz) * k;
            this.curYaw = mp.faceYaw;
          }
        }
      } else {
        this.curX += this.velX * dt;
        this.curZ += this.velZ * dt;
        if (this.role === "dummy") {
          const ox = this.curX - this.homeX;
          const oz = this.curZ - this.homeZ;
          const dist = Math.hypot(ox, oz);
          if (dist > 2.35) {
            const s = 2.35 / dist;
            this.curX = this.homeX + ox * s;
            this.curZ = this.homeZ + oz * s;
            this.velX *= 0.25;
            this.velZ *= 0.25;
          }
        }
      }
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

      let jx = 0, jz = 0;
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
          } else if (this.state.indexOf("Cast") === 0) {
            this._applyEmissive(this.castTint, 0.24 + 0.16 * this.flashPulse);
          } else {
            const st = STATUS_TINTS[this.state] || STATUS_TINTS.HitStagger;
            this._applyEmissive(st.hex, st.boost * (0.55 + 0.45 * this.flashPulse));
          }
        }
      }

      if (this.airY > 0 || this.velY !== 0) {
        this.velY -= this.airGravity * dt;
        this.airY += this.velY * dt;
        if (this.airY <= 0) {
          if (this.velY < -4.2) {
            this.airY = 0;
            this.velY = -this.velY * 0.24;
          } else {
            this.airY = 0;
            this.velY = 0;
          }
        }
      }
      this.airPitch *= Math.pow(this.airY > 0.05 ? 0.35 : 0.008, dt);

      this.curY += (jy - this.curY) * Math.min(1.0, dt * 14.0);
      this.root.position.set(this.curX + jx, this.curY + this.airY, this.curZ + jz);
      this.root.rotation.y = this.curYaw;
      this.modelRoot.rotation.x = this.airPitch;
    }

    getState() {
      return {
        loaded: this.loaded,
        enabled: this.enabled,
        state: this.state,
        curX: +this.curX.toFixed(2),
        curY: +this.curY.toFixed(2),
        curZ: +this.curZ.toFixed(2),
        airY: +this.airY.toFixed(2),
        label: REACTION_LABELS[this.state] || this.state,
        animations: this.animNames.slice(),
      };
    }
  }

  global.VFXCharacterController = VFXCharacterController;
})(typeof window !== "undefined" ? window : globalThis);
