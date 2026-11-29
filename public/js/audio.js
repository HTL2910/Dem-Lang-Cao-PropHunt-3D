(function () {
  "use strict";

  class VillageAudio {
    constructor() {
      this.muted = false;
      this.ctx = null;
      this.clips = Object.create(null);
      this.ambience = null;
      this.unlocked = false;

      const files = {
        morph: "/assets/audio/magic1.wav",
        radar: "/assets/audio/spell.wav",
        hit: "/assets/audio/impactWood_heavy_000.ogg",
        step: "/assets/audio/footstep_grass_000.ogg",
        taunt: "/assets/audio/creature_monster_01.ogg",
        win: "/assets/audio/jingles_PIZZI00.ogg",
      };
      for (const [k, url] of Object.entries(files)) {
        const a = new Audio(url);
        a.preload = "auto";
        a.volume = 0.45;
        this.clips[k] = a;
      }
      this.ambience = new Audio("/assets/audio/wind_whoosh_loop.ogg");
      this.ambience.loop = true;
      this.ambience.volume = 0.14;
    }

    unlock() {
      if (this.unlocked) return;
      this.unlocked = true;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx && !this.ctx) this.ctx = new AudioCtx();
        if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
      } catch (_) {}
      if (!this.muted && this.ambience) {
        this.ambience.play().catch(() => {});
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
      const base = this.clips[name];
      if (!base) return;
      try {
        const inst = base.cloneNode(true);
        inst.volume = Math.max(0, Math.min(1, vol || 0.45));
        inst.play().catch(() => this._synthFallback(name));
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
