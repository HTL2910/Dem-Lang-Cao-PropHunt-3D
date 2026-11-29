(function () {
  "use strict";

  class VillageVFX {
    constructor(scene, THREE) {
      this.scene = scene;
      this.THREE = THREE;
      this.root = new THREE.Group();
      this.scene.add(this.root);

      const tl = new THREE.TextureLoader();
      this.sparkTex = tl.load("/assets/vfx/spark_04.png");
      this._initFireflies();

      this.engine = window.VFX100Engine ? new window.VFX100Engine(scene, THREE, { lightMode: true }) : null;
    }

    prewarm(renderer, camera) {
      if (this.engine && this.engine.prewarm) this.engine.prewarm(renderer, camera);
    }

    _initFireflies() {
      const THREE = this.THREE;
      const count = 240;
      const pos = new Float32Array(count * 3);
      const seed = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        pos[i3] = (Math.random() - 0.5) * 40;
        pos[i3 + 1] = 0.5 + Math.random() * 3.8;
        pos[i3 + 2] = (Math.random() - 0.5) * 40;
        seed[i3] = 0.4 + Math.random() * 0.9;
        seed[i3 + 1] = Math.random() * 6.28;
        seed[i3 + 2] = 0.6 + Math.random() * 0.9;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 3));

      this.fireflyMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uMap: { value: this.sparkTex },
        },
        vertexShader: `
          attribute vec3 aSeed;
          uniform float uTime;
          varying float vAlpha;
          void main() {
            vec3 p = position;
            p.x += sin(uTime * aSeed.x + aSeed.y) * 0.8;
            p.y += cos(uTime * 1.3 + aSeed.y) * 0.35;
            p.z += cos(uTime * aSeed.x * 0.9 + aSeed.y) * 0.8;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp((55.0 * aSeed.z) / max(1.0, -mv.z), 3.0, 22.0);
            vAlpha = 0.35 + 0.55 * (0.5 + 0.5 * sin(uTime * 2.4 + aSeed.y));
          }
        `,
        fragmentShader: `
          uniform sampler2D uMap;
          varying float vAlpha;
          void main() {
            vec4 c = texture2D(uMap, gl_PointCoord);
            float a = c.a * vAlpha;
            if (a < 0.03) discard;
            gl_FragColor = vec4(0.45, 1.0, 0.78, a);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      const pts = new THREE.Points(geo, this.fireflyMat);
      pts.frustumCulled = false;
      this.fireflyGeo = geo;
      this.root.add(pts);
    }

    setQuality(q) {
      if (this.fireflyGeo) {
        this.fireflyGeo.setDrawRange(0, q === "low" ? 100 : q === "medium" ? 180 : 240);
      }
      if (this.engine) this.engine.setQuality(q);
    }

    play(idOrKey, x, y, z, opts) {
      if (!this.engine) return null;
      const px = Number.isFinite(x) ? x : 0;
      const py = Number.isFinite(y) ? y : 0;
      const pz = Number.isFinite(z) ? z : 0;
      const merged = Object.assign({ scale: 0.42 }, opts || {});
      return this.engine.play(idOrKey, px, py, pz, merged);
    }

    triggerMorph(x, y, z) {
      const px = Number.isFinite(x) ? x : 0;
      const py = Number.isFinite(y) ? y : 0;
      const pz = Number.isFinite(z) ? z : 0;
      this.play("arcane_morph_poof", px, py + 0.1, pz, { scale: 0.38 });
    }

    triggerTaunt(x, y, z) {
      const px = Number.isFinite(x) ? x : 0;
      const py = Number.isFinite(y) ? y : 0;
      const pz = Number.isFinite(z) ? z : 0;
      this.play("ph_taunt_whistle", px, py + 0.15, pz, { scale: 0.46 });
    }

    triggerRadar(x, y, z) {
      const px = Number.isFinite(x) ? x : 0;
      const py = Number.isFinite(y) ? y : 0;
      const pz = Number.isFinite(z) ? z : 0;
      this.play("ph_lantern_radar", px, py + 0.05, pz, { scale: 0.72 });
    }

    triggerSlash(x, y, z, yaw) {
      const px = Number.isFinite(x) ? x : 0;
      const py = Number.isFinite(y) ? y : 0;
      const pz = Number.isFinite(z) ? z : 0;
      const pyaw = Number.isFinite(yaw) ? yaw : 0;
      this.play("fire_torch_slash", px, py, pz, { yaw: pyaw, scale: 0.36 });
    }

    triggerLock(x, y, z) {
      const px = Number.isFinite(x) ? x : 0;
      const py = Number.isFinite(y) ? y : 0;
      const pz = Number.isFinite(z) ? z : 0;
      this.play("ph_prop_lock_seal", px, py, pz, { scale: 0.32 });
    }

    triggerHit(x, y, z, caught) {
      const px = Number.isFinite(x) ? x : 0;
      const py = Number.isFinite(y) ? y : 0;
      const pz = Number.isFinite(z) ? z : 0;
      if (caught) {
        this.play("cmb_catch_banish", px, py + 0.1, pz, { scale: 0.48 });
      } else {
        this.play("cmb_wood_hit", px, py + 0.15, pz, { scale: 0.34 });
      }
    }

    triggerVictory(x, y, z) {
      const px = Number.isFinite(x) ? x : 0;
      const py = Number.isFinite(y) && y !== 0 ? y : 0.2;
      const pz = Number.isFinite(z) ? z : 0;
      this.play("ph_grand_finale", px, py, pz, { scale: 0.7 });
    }

    update(dt, elapsed, camera) {
      this.fireflyMat.uniforms.uTime.value = elapsed;
      if (this.engine) this.engine.update(dt, elapsed, camera);
    }
  }

  window.VillageVFX = VillageVFX;
})();
