(function () {
  "use strict";

  class VillageVFX {
    constructor(scene, THREE) {
      this.scene = scene;
      this.THREE = THREE;
      this.root = new THREE.Group();
      this.scene.add(this.root);

      const tl = new THREE.TextureLoader();
      this.tex = {
        spark: tl.load("/assets/vfx/spark_04.png"),
        star: tl.load("/assets/vfx/star_07.png"),
        circle: tl.load("/assets/vfx/circle_05.png"),
      };

      this._initFireflies();
      this._initBurstPool();
      this._initRingPool();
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
          uMap: { value: this.tex.spark },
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
      if (!this.fireflyGeo) return;
      this.fireflyGeo.setDrawRange(0, q === "low" ? 100 : q === "medium" ? 180 : 240);
    }

    _initBurstPool() {
      const THREE = this.THREE;
      this.maxBurst = 280;
      this._bPos = new Float32Array(this.maxBurst * 3);
      this._bVel = new Float32Array(this.maxBurst * 3);
      this._bCol = new Float32Array(this.maxBurst * 3);
      this._bLife = new Float32Array(this.maxBurst);
      this._bActive = false;

      const geo = new THREE.BufferGeometry();
      this._bPosAttr = new THREE.BufferAttribute(this._bPos, 3);
      this._bColAttr = new THREE.BufferAttribute(this._bCol, 3);
      this._bPosAttr.setUsage(THREE.DynamicDrawUsage);
      this._bColAttr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute("position", this._bPosAttr);
      geo.setAttribute("color", this._bColAttr);

      const mat = new THREE.PointsMaterial({
        size: 0.55,
        map: this.tex.star,
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.burstPts = new THREE.Points(geo, mat);
      this.burstPts.frustumCulled = false;
      this.burstPts.visible = false;
      this.root.add(this.burstPts);
    }

    _initRingPool() {
      const THREE = this.THREE;
      this.rings = [];
      const geo = new THREE.PlaneGeometry(1, 1);
      geo.rotateX(-Math.PI * 0.5);
      for (let i = 0; i < 12; i++) {
        const mat = new THREE.MeshBasicMaterial({
          map: this.tex.circle,
          color: 0x52f7de,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.visible = false;
        this.root.add(mesh);
        this.rings.push({ mesh, mat, life: 0, maxLife: 1, maxScale: 4 });
      }
    }

    _spawnRing(x, y, z, colorHex, maxScale, duration) {
      for (let i = 0; i < this.rings.length; i++) {
        const r = this.rings[i];
        if (r.life <= 0) {
          r.mesh.position.set(x, y + 0.08, z);
          r.mesh.scale.setScalar(0.4);
          r.mat.color.setHex(colorHex);
          r.mat.opacity = 0.9;
          r.life = duration;
          r.maxLife = duration;
          r.maxScale = maxScale;
          r.mesh.visible = true;
          return;
        }
      }
    }

    _spawnBurst(x, y, z, count, rCol, gCol, bCol, spdScale) {
      let spawned = 0;
      for (let i = 0; i < this.maxBurst && spawned < count; i++) {
        if (this._bLife[i] <= 0) {
          const i3 = i * 3;
          const th = Math.random() * Math.PI * 2;
          const up = 0.6 + Math.random() * 1.4;
          const spd = (1.2 + Math.random() * 2.4) * (spdScale || 1);
          this._bPos[i3] = x;
          this._bPos[i3 + 1] = y;
          this._bPos[i3 + 2] = z;
          this._bVel[i3] = Math.cos(th) * spd;
          this._bVel[i3 + 1] = up * spd;
          this._bVel[i3 + 2] = Math.sin(th) * spd;
          this._bCol[i3] = rCol;
          this._bCol[i3 + 1] = gCol;
          this._bCol[i3 + 2] = bCol;
          this._bLife[i] = 0.45 + Math.random() * 0.4;
          spawned++;
        }
      }
      this._bActive = true;
      this.burstPts.visible = true;
      this._bPosAttr.needsUpdate = true;
      this._bColAttr.needsUpdate = true;
    }

    triggerMorph(x, y, z) {
      this._spawnBurst(x, y + 0.3, z, 36, 0.65, 0.45, 1.0, 0.9);
      this._spawnRing(x, 0.05, z, 0xa28eff, 2.8, 0.65);
    }

    triggerTaunt(x, y, z) {
      this._spawnBurst(x, y + 0.5, z, 32, 1.0, 0.82, 0.3, 1.1);
      this._spawnRing(x, 0.06, z, 0xffd470, 7.5, 1.25);
    }

    triggerRadar(x, y, z) {
      this._spawnRing(x, 0.08, z, 0x52f7de, 22.0, 1.5);
    }

    triggerHit(x, y, z, caught) {
      this._spawnBurst(x, y + 0.4, z, caught ? 64 : 28, 1.0, caught ? 0.35 : 0.7, 0.45, 1.25);
      if (caught) this._spawnRing(x, 0.08, z, 0xff6e8a, 5.5, 0.9);
    }

    update(dt, elapsed) {
      this.fireflyMat.uniforms.uTime.value = elapsed;

      for (let i = 0; i < this.rings.length; i++) {
        const r = this.rings[i];
        if (r.life > 0) {
          r.life -= dt;
          if (r.life <= 0) {
            r.mesh.visible = false;
          } else {
            const prog = 1 - r.life / r.maxLife;
            const s = 0.5 + prog * r.maxScale;
            r.mesh.scale.set(s, 1, s);
            r.mat.opacity = (1 - prog) * 0.85;
          }
        }
      }

      if (this._bActive) {
        let alive = 0;
        for (let i = 0; i < this.maxBurst; i++) {
          if (this._bLife[i] > 0) {
            this._bLife[i] -= dt;
            if (this._bLife[i] > 0) {
              const i3 = i * 3;
              this._bVel[i3 + 1] -= dt * 4.5;
              this._bPos[i3] += this._bVel[i3] * dt;
              this._bPos[i3 + 1] = Math.max(0.05, this._bPos[i3 + 1] + this._bVel[i3 + 1] * dt);
              this._bPos[i3 + 2] += this._bVel[i3 + 2] * dt;
              alive++;
            } else {
              this._bPos[i * 3 + 1] = -999;
            }
          }
        }
        this._bPosAttr.needsUpdate = true;
        if (alive === 0) {
          this._bActive = false;
          this.burstPts.visible = false;
        }
      }
    }
  }

  window.VillageVFX = VillageVFX;
})();
