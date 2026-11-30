(function (global) {
  "use strict";

  class GLSLStudiesRunner {
    constructor(THREE) {
      this.THREE = THREE;
      this.active = false;
      this.currentStudy = null;
      this._materials = Object.create(null);

      this.params = {
        speed: 1.0,
        scale: 1.0,
        morph: 0.5,
        exposure: 1.0,
      };
      this.mouseX = 0.0;
      this.mouseY = 0.0;
      this.lastDrawCalls = 1;
      this._tmpSize = new THREE.Vector2();

      this._scene = new THREE.Scene();
      this._cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this._quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: 0x000000 }));
      this._quad.frustumCulled = false;
      this._scene.add(this._quad);
    }

    getFullSource(study) {
      if (!study) return "";
      const preamble = global.GLSL_COMMON_PREAMBLE || "";
      return [
        `// #${study.code} ${study.name}`,
        `// Category: ${study.cat} (${study.path})`,
        preamble,
        "",
        study.body,
        "",
        "void main() {",
        "  vec2 res = max(vec2(1.0), uResolution);",
        "  vec2 p = (gl_FragCoord.xy - 0.5 * res) / min(res.x, res.y);",
        "  vec3 rgb = studyMain(p, uTime * max(0.05, uSpeed), uMouse, max(0.25, uScale), clamp(uMorph, 0.0, 2.0));",
        "  rgb = tonemapACES(rgb * max(0.1, uExposure));",
        "  gl_FragColor = vec4(pow(max(vec3(0.0001), rgb), vec3(1.0 / 2.2)), 1.0);",
        "}",
      ].join("\n");
    }

    _getOrCreateMaterial(study) {
      if (this._materials[study.id]) return this._materials[study.id];
      const THREE = this.THREE;
      const mat = new THREE.ShaderMaterial({
        customProgramCacheKey: () => `glsl_study_${study.id}`,
        uniforms: {
          uTime: { value: 0 },
          uResolution: { value: new THREE.Vector2(1280, 720) },
          uMouse: { value: new THREE.Vector2(0, 0) },
          uSpeed: { value: this.params.speed },
          uScale: { value: this.params.scale },
          uMorph: { value: this.params.morph },
          uExposure: { value: this.params.exposure },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = vec4(position.xy, 0.0, 1.0);
          }
        `,
        fragmentShader: this.getFullSource(study),
        depthTest: false,
        depthWrite: false,
      });
      this._materials[study.id] = mat;
      return mat;
    }

    open(idOrKey) {
      if (!global.GLSL_STUDY_BY_ID) return null;
      let st = typeof idOrKey === "number" ? global.GLSL_STUDY_BY_ID[idOrKey] : global.GLSL_STUDY_BY_KEY[String(idOrKey || "").toLowerCase()];
      if (!st && typeof idOrKey === "string") {
        const m = idOrKey.trim().match(/^#?g?0*(\d+)$/i);
        if (m) st = global.GLSL_STUDY_BY_ID[Number(m[1])];
      }
      if (!st && global.GLSL_STUDIES && global.GLSL_STUDIES.length) st = global.GLSL_STUDIES[0];
      if (!st) return null;

      this.currentStudy = st;
      this._quad.material = this._getOrCreateMaterial(st);
      this.active = true;
      return st;
    }

    close() {
      this.active = false;
    }

    setParam(name, value) {
      const n = Number(value);
      if (!Number.isFinite(n)) return;
      if (name === "speed") this.params.speed = Math.max(0.1, Math.min(4.0, n));
      else if (name === "scale") this.params.scale = Math.max(0.35, Math.min(3.0, n));
      else if (name === "morph") this.params.morph = Math.max(0.0, Math.min(2.0, n));
      else if (name === "exposure") this.params.exposure = Math.max(0.3, Math.min(2.5, n));
    }

    setMouse(nx, ny) {
      this.mouseX = Math.max(-1.0, Math.min(1.0, Number(nx) || 0));
      this.mouseY = Math.max(-1.0, Math.min(1.0, Number(ny) || 0));
    }

    render(renderer, elapsed) {
      if (!this.active || !this.currentStudy) return false;
      const mat = this._quad.material;
      if (!mat || !mat.uniforms) return false;

      const size = renderer.getDrawingBufferSize(this._tmpSize);
      mat.uniforms.uTime.value = elapsed;
      mat.uniforms.uResolution.value.set(Math.max(1, size.x), Math.max(1, size.y));
      mat.uniforms.uMouse.value.set(this.mouseX, this.mouseY);
      mat.uniforms.uSpeed.value = this.params.speed;
      mat.uniforms.uScale.value = this.params.scale;
      mat.uniforms.uMorph.value = this.params.morph;
      mat.uniforms.uExposure.value = this.params.exposure;

      renderer.setRenderTarget(null);
      renderer.render(this._scene, this._cam);
      this.lastDrawCalls = renderer.info.render.calls;
      return true;
    }
  }

  global.GLSLStudiesRunner = GLSLStudiesRunner;
})(typeof window !== "undefined" ? window : globalThis);
