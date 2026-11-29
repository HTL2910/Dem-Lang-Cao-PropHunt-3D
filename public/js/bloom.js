(function (root) {
  "use strict";

  class HDRBloomComposer {
    constructor(renderer, scene, camera, THREE) {
      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;
      this.THREE = THREE;
      this.enabled = true;
      this.strength = 0.72;
      this.chroma = 0.0;

      const gl = renderer.getContext();
      const canHalfFloat =
        !!(renderer.capabilities.isWebGL2 &&
          (gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float")));
      const rtType = canHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
      this._isHDR = canHalfFloat;

      const makeRT = (w, h, withDepth) =>
        new THREE.WebGLRenderTarget(Math.max(2, w), Math.max(2, h), {
          type: rtType,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          format: THREE.RGBAFormat,
          depthBuffer: !!withDepth,
          stencilBuffer: false,
        });

      const sz = new THREE.Vector2();
      renderer.getDrawingBufferSize(sz);
      const w = Math.max(4, sz.x);
      const h = Math.max(4, sz.y);
      this._pw = w;
      this._ph = h;

      this.sceneRT = makeRT(w, h, true);
      this.brightRT = makeRT(w >> 2, h >> 2, false);
      this.blurA1 = makeRT(w >> 2, h >> 2, false);
      this.blurB1 = makeRT(w >> 2, h >> 2, false);
      this.blurA2 = makeRT(w >> 3, h >> 3, false);
      this.blurB2 = makeRT(w >> 3, h >> 3, false);

      this._fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this._fsScene = new THREE.Scene();
      this._fsGeo = new THREE.PlaneGeometry(2, 2);
      this._fsQuad = new THREE.Mesh(this._fsGeo, null);
      this._fsQuad.frustumCulled = false;
      this._fsScene.add(this._fsQuad);

      const vert = `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `;

      // Pass 1: Soft-knee HDR bright extraction
      this._brightMat = new THREE.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: null },
          uThreshold: { value: canHalfFloat ? 0.94 : 0.72 },
          uKnee: { value: 0.30 },
        },
        vertexShader: vert,
        fragmentShader: `
          uniform sampler2D tDiffuse;
          uniform float uThreshold;
          uniform float uKnee;
          varying vec2 vUv;
          void main() {
            vec3 c = max(vec3(0.0), texture2D(tDiffuse, vUv).rgb);
            float br = max(c.r, max(c.g, c.b));
            float rq = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
            rq = (rq * rq) / max(0.0001, 4.0 * uKnee);
            float w = max(rq, br - uThreshold) / max(br, 0.0001);
            vec3 outCol = c * max(0.0, w);
            outCol = outCol / (vec3(1.0) + outCol * 0.38);
            gl_FragColor = vec4(max(vec3(0.0), outCol), 1.0);
          }
        `,
        depthTest: false,
        depthWrite: false,
      });

      // Pass 2: Separable 9-tap Gaussian blur
      this._blurMat = new THREE.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: null },
          uDir: { value: new THREE.Vector2(1 / (w >> 2), 0) },
        },
        vertexShader: vert,
        fragmentShader: `
          uniform sampler2D tDiffuse;
          uniform vec2 uDir;
          varying vec2 vUv;
          void main() {
            vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;
            sum += texture2D(tDiffuse, vUv + uDir * 1.384615).rgb * 0.316216;
            sum += texture2D(tDiffuse, vUv - uDir * 1.384615).rgb * 0.316216;
            sum += texture2D(tDiffuse, vUv + uDir * 3.230769).rgb * 0.070270;
            sum += texture2D(tDiffuse, vUv - uDir * 3.230769).rgb * 0.070270;
            gl_FragColor = vec4(sum, 1.0);
          }
        `,
        depthTest: false,
        depthWrite: false,
      });

      // Pass 3: Dual-octave Bloom + Impact Chromatic Aberration + ACES Filmic + Vignette
      this._compMat = new THREE.ShaderMaterial({
        uniforms: {
          tScene: { value: this.sceneRT.texture },
          tBloom1: { value: this.blurA1.texture },
          tBloom2: { value: this.blurA2.texture },
          uStrength: { value: this.strength },
          uChroma: { value: 0.0 },
        },
        vertexShader: vert,
        fragmentShader: `
          uniform sampler2D tScene;
          uniform sampler2D tBloom1;
          uniform sampler2D tBloom2;
          uniform float uStrength;
          uniform float uChroma;
          varying vec2 vUv;

          vec3 aces(vec3 x) {
            const float a = 2.51;
            const float b = 0.03;
            const float c = 2.43;
            const float d = 0.59;
            const float e = 0.14;
            return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
          }

          void main() {
            vec2 dir = vUv - vec2(0.5);
            float dist = length(dir);
            vec2 off = dir * uChroma * 0.018;
            float r = texture2D(tScene, vUv + off).r;
            float g = texture2D(tScene, vUv).g;
            float b = texture2D(tScene, vUv - off).b;
            vec3 hdr = vec3(r, g, b);

            vec3 b1 = texture2D(tBloom1, vUv).rgb;
            vec3 b2 = texture2D(tBloom2, vUv).rgb;
            hdr += (b1 * 0.44 + b2 * 0.56) * uStrength;

            vec3 mapped = aces(max(vec3(0.0), hdr * 1.02));
            float luma = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
            mapped = clamp(mix(vec3(luma), mapped, 1.18), 0.0, 1.0);
            // Edge cinematic vignette
            mapped *= smoothstep(1.15, 0.35, dist * 0.85);
            // Gamma encode to sRGB
            mapped = pow(max(vec3(0.0), mapped), vec3(1.0 / 2.2));
            gl_FragColor = vec4(mapped, 1.0);
          }
        `,
        depthTest: false,
        depthWrite: false,
      });
    }

    setEnabled(flag) {
      this.enabled = !!flag;
    }

    pulseChroma(amount) {
      this.chroma = Math.max(this.chroma, Math.min(1.5, amount || 0.5));
    }

    setSize(w, h) {
      const pr = this.renderer.getPixelRatio ? this.renderer.getPixelRatio() : 1;
      const pw = Math.max(4, Math.floor(w * pr));
      const ph = Math.max(4, Math.floor(h * pr));
      if (this._pw === pw && this._ph === ph) return;
      this._pw = pw;
      this._ph = ph;
      this.sceneRT.setSize(pw, ph);
      this.brightRT.setSize(Math.max(2, pw >> 2), Math.max(2, ph >> 2));
      this.blurA1.setSize(Math.max(2, pw >> 2), Math.max(2, ph >> 2));
      this.blurB1.setSize(Math.max(2, pw >> 2), Math.max(2, ph >> 2));
      this.blurA2.setSize(Math.max(2, pw >> 3), Math.max(2, ph >> 3));
      this.blurB2.setSize(Math.max(2, pw >> 3), Math.max(2, ph >> 3));
    }

    _pass(mat, target) {
      this._fsQuad.material = mat;
      this.renderer.setRenderTarget(target);
      this.renderer.render(this._fsScene, this._fsCam);
    }

    render(dt) {
      if (this.chroma > 0.001 && dt) {
        this.chroma = Math.max(0, this.chroma - dt * 2.8);
      }

      if (!this.enabled) {
        this.renderer.setRenderTarget(null);
        this.renderer.render(this.scene, this.camera);
        this.sceneCalls = this.renderer.info.render.calls;
        return;
      }

      // Note: disable toneMapping during linear HDR scene pass so bright emissives stay > 1.0
      const prevTM = this.renderer.toneMapping;
      this.renderer.toneMapping = this.THREE.NoToneMapping;

      this.renderer.setRenderTarget(this.sceneRT);
      this.renderer.clear();
      this.renderer.render(this.scene, this.camera);
      this.sceneCalls = this.renderer.info.render.calls;

      this._brightMat.uniforms.tDiffuse.value = this.sceneRT.texture;
      this._pass(this._brightMat, this.brightRT);

      // Octave 1 (Quarter res)
      const w1 = this.blurA1.width;
      const h1 = this.blurA1.height;
      this._blurMat.uniforms.tDiffuse.value = this.brightRT.texture;
      this._blurMat.uniforms.uDir.value.set(1.35 / w1, 0);
      this._pass(this._blurMat, this.blurB1);
      this._blurMat.uniforms.tDiffuse.value = this.blurB1.texture;
      this._blurMat.uniforms.uDir.value.set(0, 1.35 / h1);
      this._pass(this._blurMat, this.blurA1);

      // Octave 2 (Eighth res - wide creamy bloom)
      const w2 = this.blurA2.width;
      const h2 = this.blurA2.height;
      this._blurMat.uniforms.tDiffuse.value = this.blurA1.texture;
      this._blurMat.uniforms.uDir.value.set(1.6 / w2, 0);
      this._pass(this._blurMat, this.blurB2);
      this._blurMat.uniforms.tDiffuse.value = this.blurB2.texture;
      this._blurMat.uniforms.uDir.value.set(0, 1.6 / h2);
      this._pass(this._blurMat, this.blurA2);

      this._compMat.uniforms.uStrength.value = this.strength;
      this._compMat.uniforms.uChroma.value = this.chroma;
      this._pass(this._compMat, null);

      this.renderer.setRenderTarget(null);
      this.renderer.toneMapping = prevTM;
    }
  }

  root.HDRBloomComposer = HDRBloomComposer;
})(typeof window !== "undefined" ? window : globalThis);
