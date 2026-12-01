(function (root) {
  "use strict";

  const REACTION_MAP = {
    burn: "BurnPanic",
    freeze: "Frozen",
    shock: "Electrocuted",
    knockback: "Knockback",
    void: "VoidLift",
    wind: "WindBlown",
    bless: "Blessed",
    stagger: "HitStagger",
  };

  class VFXSkillRunner {
    constructor(engine, casterHero, targetDummy, opts) {
      this.engine = engine;
      this.caster = casterHero;
      this.dummy = targetDummy;
      this.opts = opts || {};
      this.onChange = typeof this.opts.onChange === "function" ? this.opts.onChange : null;

      this.activeClassId = "pyromancer";
      this.loadoutIdx = 0;
      this.equipped = { Q: 1, W: 21, E: 41, R: 61, F: 81 };
      this.cooldowns = { Q: 0, W: 0, E: 0, R: 0, F: 0 };
      this.cooldownTotals = { Q: 1400, W: 2800, E: 4200, R: 6400, F: 9500 };

      this.elapsedMs = 0;
      this.pending = [];
      this.autoCombo = false;
      this._autoSlotIdx = 0;
      this._autoTimer = 0;

      this.comboCount = 0;
      this._comboResetTimer = 0;
      this.lastSkill = null;
      this.totalCasts = 0;

      this.setClass("pyromancer", 0);
    }

    _notify() {
      if (this.onChange) this.onChange(this.getState());
    }

    setClass(classId, loadoutIdx = 0) {
      const loadouts = root.VFX_SKILL_LOADOUTS || {};
      const list = loadouts[classId] || loadouts.pyromancer;
      if (list && list.length) {
        const idx = ((loadoutIdx % list.length) + list.length) % list.length;
        this.activeClassId = classId;
        this.loadoutIdx = idx;
        const kit = list[idx];
        this.equipped = { Q: kit.Q, W: kit.W, E: kit.E, R: kit.R, F: kit.F };
      }
      this.cooldowns = { Q: 0, W: 0, E: 0, R: 0, F: 0 };
      this._notify();
    }

    equipSkill(skillOrId) {
      const s = this._resolveSkill(skillOrId);
      if (!s) return null;
      this.equipped[s.slot] = s.id;
      this._notify();
      return s;
    }

    _resolveSkill(ref) {
      if (!ref) return null;
      if (typeof ref === "object" && ref.id) return ref;
      const str = String(ref).trim();
      const upper = str.toUpperCase();
      if (this.equipped[upper]) {
        return (root.VFX_SKILL_BY_ID || {})[this.equipped[upper]] || null;
      }
      const byKey = root.VFX_SKILL_BY_KEY || {};
      if (byKey[str]) return byKey[str];
      if (byKey[upper]) return byKey[upper];
      const num = Number(str.replace(/^#?[sS]?0*/, ""));
      if (!Number.isNaN(num) && (root.VFX_SKILL_BY_ID || {})[num]) {
        return root.VFX_SKILL_BY_ID[num];
      }
      return null;
    }

    getEquippedSkills() {
      const byId = root.VFX_SKILL_BY_ID || {};
      return {
        Q: byId[this.equipped.Q] || null,
        W: byId[this.equipped.W] || null,
        E: byId[this.equipped.E] || null,
        R: byId[this.equipped.R] || null,
        F: byId[this.equipped.F] || null,
      };
    }

    clearPending() {
      this.pending.length = 0;
    }

    reset() {
      this.clearPending();
      this.cooldowns = { Q: 0, W: 0, E: 0, R: 0, F: 0 };
      this.comboCount = 0;
      this._comboResetTimer = 0;
      this._autoTimer = 0;
      if (this.caster) this.caster.reset();
      if (this.dummy) this.dummy.reset();
      this._notify();
    }

    castSlot(slot, opts) {
      const sKey = String(slot || "Q").toUpperCase();
      const id = this.equipped[sKey];
      return this.castSkill(id, opts);
    }

    castSkill(ref, opts) {
      const skill = this._resolveSkill(ref);
      if (!skill) return null;
      const o = opts || {};

      if (!o.ignoreCooldown && (this.cooldowns[skill.slot] || 0) > 0) {
        return null;
      }

      // Equip into corresponding hotbar slot so UI highlights the active cast
      this.equipped[skill.slot] = skill.id;
      this.cooldownTotals[skill.slot] = skill.cooldownMs;
      this.cooldowns[skill.slot] = o.ignoreCooldown ? 0 : skill.cooldownMs;

      this.lastSkill = skill;
      this.totalCasts += 1;
      this.comboCount += 1;
      this._comboResetTimer = 5.5;

      const cx = this.caster ? this.caster.homeX : -1.55;
      const cz = this.caster ? this.caster.homeZ : 1.25;
      const dx = this.dummy ? this.dummy.homeX : 1.55;
      const dz = this.dummy ? this.dummy.homeZ : -1.15;
      const yawToDummy = Math.atan2(dx - cx, dz - cz);

      if (this.caster && this.caster.enabled) {
        this.caster.playCast({
          anim: skill.castAnim,
          durSec: skill.castMs / 1000,
          tintHex: skill.cMid,
          targetX: dx,
          targetZ: dz,
          moveType: skill.moveType,
          moveDist: skill.moveDist,
        });
      }

      // Wind-up charge VFX at Caster
      if (this.engine && skill.chargeAtom) {
        const chPos = this.caster && this.caster.loaded ? this.caster.getWeaponWorldPos() : { x: cx, y: 0.9, z: cz };
        this.engine.playAtom(skill.chargeAtom, chPos.x, Math.min(1.0, chPos.y * 0.5), chPos.z, {
          yaw: yawToDummy,
          scale: Math.max(0.72, skill.scale * 0.78),
        });
      }

      // Schedule impact burst, optional Master VFX layer, finisher, and Target Dummy reaction
      const fireImpact = () => {
        if (!this.engine) return;
        const curDx = this.dummy ? this.dummy.curX : dx;
        const curDz = this.dummy ? this.dummy.curZ : dz;
        const curCx = this.caster ? this.caster.curX : cx;
        const curCz = this.caster ? this.caster.curZ : cz;

        let ix = curDx;
        let iz = curDz;
        if (skill.targetLoc === "self") {
          ix = curCx;
          iz = curCz;
        } else if (skill.targetLoc === "mid" || skill.targetLoc === "caster_to_target") {
          ix = (curCx + curDx) * 0.5;
          iz = (curCz + curDz) * 0.5;
          this.engine.playAtom(skill.impactAtom, ix, 0.1, iz, {
            yaw: yawToDummy,
            scale: skill.scale * 0.9,
          });
          ix = curDx;
          iz = curDz;
        }

        this.engine.playAtom(skill.impactAtom, ix, 0, iz, {
          yaw: yawToDummy,
          scale: skill.scale,
        });

        if (skill.presetId > 0) {
          this.engine.play(skill.presetId, ix, 0, iz, {
            yaw: yawToDummy,
            scale: skill.scale * 0.94,
          });
        }

        if (this.dummy && this.dummy.enabled && skill.targetLoc !== "self") {
          const anim = REACTION_MAP[skill.targetReaction] || "HitStagger";
          this.dummy.triggerReaction(anim, cx, cz, skill.slot === "F" ? 2.2 : 1.45);
        }

        if (skill.finisherAtom > 0) {
          this.pending.push({
            dueMs: this.elapsedMs + 170,
            fn: () => {
              if (!this.engine) return;
              this.engine.playAtom(skill.finisherAtom, curDx, 0, curDz, {
                yaw: yawToDummy + 0.5,
                scale: skill.scale * 1.05,
              });
            },
          });
        }
      };

      this.pending.push({
        dueMs: this.elapsedMs + skill.impactDelayMs,
        fn: fireImpact,
      });

      this._notify();
      return skill;
    }

    update(dt) {
      const stepMs = Math.min(100, Math.max(0, dt * 1000));
      this.elapsedMs += stepMs;

      let cdChanged = false;
      const slots = ["Q", "W", "E", "R", "F"];
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        if (this.cooldowns[s] > 0) {
          this.cooldowns[s] = Math.max(0, this.cooldowns[s] - stepMs);
          cdChanged = true;
        }
      }

      if (this._comboResetTimer > 0) {
        this._comboResetTimer -= dt;
        if (this._comboResetTimer <= 0) {
          this.comboCount = 0;
          cdChanged = true;
        }
      }

      // Run due impact / finisher callbacks
      for (let i = this.pending.length - 1; i >= 0; i--) {
        if (this.elapsedMs >= this.pending[i].dueMs) {
          const item = this.pending.splice(i, 1)[0];
          try {
            item.fn();
          } catch (e) {
            console.error("[VFXSkillRunner] callback error", e);
          }
        }
      }

      if (this.autoCombo) {
        this._autoTimer -= dt;
        if (this._autoTimer <= 0) {
          const order = ["Q", "W", "E", "R", "F"];
          for (let k = 0; k < order.length; k++) {
            const slot = order[(this._autoSlotIdx + k) % order.length];
            if ((this.cooldowns[slot] || 0) <= 0) {
              this._autoSlotIdx = (this._autoSlotIdx + k + 1) % order.length;
              this.castSlot(slot);
              this._autoTimer = slot === "F" ? 1.85 : 1.15;
              break;
            }
          }
          if (this._autoTimer <= 0) this._autoTimer = 0.25;
        }
      }

      if (cdChanged && this.onChange) {
        this.onChange(this.getState());
      }
    }

    getState() {
      return {
        activeClassId: this.activeClassId,
        loadoutIdx: this.loadoutIdx,
        equipped: { ...this.equipped },
        equippedSkills: this.getEquippedSkills(),
        cooldowns: { ...this.cooldowns },
        cooldownTotals: { ...this.cooldownTotals },
        autoCombo: this.autoCombo,
        comboCount: this.comboCount,
        totalCasts: this.totalCasts,
        lastSkill: this.lastSkill,
      };
    }
  }

  root.VFXSkillRunner = VFXSkillRunner;
})(typeof window !== "undefined" ? window : globalThis);
