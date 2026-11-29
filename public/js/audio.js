(function () {
  "use strict";

  class VillageAudio {
    constructor() {
      this.muted = false;
      this.ctx = null;
      this.unlocked = false;
      this.files = {
        morph: "/assets/audio/magic1.mp3",
        radar: "/assets/audio/spell.mp3",
        hit: "/assets/audio/impactWood_heavy_000.ogg",
        step: "/assets/audio/footstep_grass_000.ogg",
        taunt: "/assets/audio/creature_monster_01.ogg",
        win: "/assets/audio/jingles_PIZZI00.ogg",
      };
      this.buffers = Object.create(null);
      this._decoding = false;
      this.ambience = null;

      // Fixed 3-voice <audio> fallback pool (zero DOM node churn before AudioContext unlock)
      this._pool = [new Audio(), new Audio(), new Audio()];
      for (const a of this._pool) a.preload = "none";
      this._poolIdx = 0;
    }

    unlock() {
      if (this.unlocked) return;
      this.unlocked = true;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx && !this.ctx) this.ctx = new AudioCtx();
        if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
      } catch (_) {}

      this._preloadBuffers();

      if (!this.ambience) {
        this.ambience = new Audio("/assets/audio/wind_whoosh_loop.ogg");
        this.ambience.loop = true;
        this.ambience.volume = 0.14;
      }
      if (!this.muted && this.ambience) {
        this.ambience.play().catch(() => {});
      }
    }

    _preloadBuffers() {
      if (!this.ctx || this._decoding) return;
      this._decoding = true;
      for (const [k, url] of Object.entries(this.files)) {
        fetch(url)
          .then((r) => (r.ok ? r.arrayBuffer() : null))
          .then((ab) => (ab && this.ctx ? this.ctx.decodeAudioData(ab) : null))
          .then((buf) => {
            if (buf) this.buffers[k] = buf;
          })
          .catch(() => {});
      }
    }

    setMuted(flag) {
      this.muted = !!flag;
      if (this.ambience) {
        if (this.muted) this.ambience.pause();
        else if (this.unlocked) this.ambience.play().catch(() => {});
      }
    }

    play(name, vol) {
      if (this.muted) return;
      const gainVal = Math.max(0, Math.min(1, vol || 0.45));
      const buf = this.buffers[name];
      if (this.ctx && buf) {
        try {
          if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
          const src = this.ctx.createBufferSource();
          const gain = this.ctx.createGain();
          src.buffer = buf;
          gain.gain.value = gainVal;
          src.connect(gain);
          gain.connect(this.ctx.destination);
          src.start(0);
          return;
        } catch (_) {}
      }

      const url = this.files[name];
      if (!url) return;
      try {
        const voice = this._pool[this._poolIdx];
        this._poolIdx = (this._poolIdx + 1) % this._pool.length;
        voice.src = url;
        voice.currentTime = 0;
        voice.volume = gainVal;
        voice.play().catch(() => this._synthFallback(name));
      } catch (_) {
        this._synthFallback(name);
      }
    }

    _synthFallback(name) {
      if (!this.ctx || this.muted) return;
      try {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const now = this.ctx.currentTime;
        osc.type = name === "hit" ? "triangle" : "sine";
        osc.frequency.setValueAtTime(name === "taunt" ? 560 : name === "radar" ? 720 : 320, now);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.17);
      } catch (_) {}
    }
  }

  window.VillageAudio = VillageAudio;
})();
