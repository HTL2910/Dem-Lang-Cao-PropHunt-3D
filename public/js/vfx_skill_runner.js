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

  const DEBUFF_BADGES = {
    burn: { label: "🔥 THIÊU ĐỐT", color: "#ff7340" },
    freeze: { label: "❄️ ĐÓNG BĂNG", color: "#6ee7ff" },
    shock: { label: "⚡ GIẬT ĐIỆN", color: "#ffd84d" },
    void: { label: "🌑 HƯ KHÔNG", color: "#b388ff" },
    wind: { label: "🌪️ BÃO CUỐN", color: "#52f78c" },
    bless: { label: "☀️ THÁNH PHẠT", color: "#ffe58f" },
    knockback: { label: "💥 ĐẨY LÙI", color: "#ff5e7e" },
    stagger: { label: "⚔️ CHOÁNG", color: "#f43f5e" },
  };

  const SLOT_DAMAGE_BASE = { Q: 2100, W: 3400, E: 2900, R: 6800, F: 14500 };
  const SLOT_POISE_DMG = { Q: 14, W: 20, E: 24, R: 34, F: 60 };

  class VFXSkillRunner {
    constructor(engine, casterHero, targetDummy, opts) {
      this.engine = engine;
      this.caster = casterHero;
      this.dummy = targetDummy;
      this.opts = opts || {};
      this.combatFx = this.opts.combatFx || null;
      this.onChange = typeof this.opts.onChange === "function" ? this.opts.onChange : null;
      this.onCombatEvent = typeof this.opts.onCombatEvent === "function" ? this.opts.onCombatEvent : null;

      this.activeClassId = "pyromancer";
      this.loadoutIdx = 0;
      this.equipped = { Q: 1, W: 21, E: 41, R: 61, F: 81 };
      this.cooldowns = { Q: 0, W: 0, E: 0, R: 0, F: 0 };
      this.cooldownTotals = { Q: 1400, W: 2800, E: 4200, R: 6400, F: 9500 };

      this.dummyCombat = {
        hp: 100000,
        maxHp: 100000,
        lagHp: 100000,
        poise: 100,
        maxPoise: 100,
        brokenTimer: 0,
        koCount: 0,
        respawnTimer: 0,
        lastDmg: 0,
        debuffs: [],
      };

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

    _emitCombat(ev) {
      if (this.onCombatEvent) this.onCombatEvent(ev);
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

    resetDummyCombat(keepKo = false) {
      this.dummyCombat.hp = this.dummyCombat.maxHp;
      this.dummyCombat.lagHp = this.dummyCombat.maxHp;
      this.dummyCombat.poise = this.dummyCombat.maxPoise;
      this.dummyCombat.brokenTimer = 0;
      this.dummyCombat.respawnTimer = 0;
      this.dummyCombat.debuffs.length = 0;
      if (!keepKo) this.dummyCombat.koCount = 0;
    }

    reset() {
      this.clearPending();
      if (this.combatFx) this.combatFx.clear();
      this.cooldowns = { Q: 0, W: 0, E: 0, R: 0, F: 0 };
      this.comboCount = 0;
      this._comboResetTimer = 0;
      this._autoTimer = 0;
      this.resetDummyCombat(false);
      if (this.caster) this.caster.reset();
      if (this.dummy) this.dummy.reset();
      this._notify();
    }

    castSlot(slot, opts) {
      const sKey = String(slot || "Q").toUpperCase();
      const id = this.equipped[sKey];
      return this.castSkill(id, opts);
    }

    _pushDebuff(reactKey) {
      const meta = DEBUFF_BADGES[reactKey] || DEBUFF_BADGES.stagger;
      const list = this.dummyCombat.debuffs;
      const existing = list.find((d) => d.key === reactKey);
      if (existing) {
        existing.ttl = 3.2;
      } else {
        list.push({ key: reactKey, label: meta.label, color: meta.color, ttl: 3.2 });
        if (list.length > 4) list.shift();
      }
    }

    _applyHitToDummy(skill, hitIdx, hitCount, isFinisher) {
      const dc = this.dummyCombat;
      if (dc.respawnTimer > 0) return;

      const curDx = this.dummy ? this.dummy.curX : 1.75;
      const curDz = this.dummy ? this.dummy.curZ : -0.90;
      const curDy = this.dummy ? this.dummy.curY + (this.dummy.airY || 0) : 0;
      const curCx = this.caster ? this.caster.curX : -1.75;
      const curCz = this.caster ? this.caster.curZ : 0.90;

      const base = SLOT_DAMAGE_BASE[skill.slot] || 2400;
      const scaleMult = 0.85 + skill.tier * 0.12 + (skill.aspectIdx || 0) * 0.08;
      const split = hitCount > 1 ? 1.0 / (hitCount * 0.72) : 1.0;
      const isCrit = dc.brokenTimer > 0 || isFinisher || Math.random() < (skill.slot === "F" ? 0.55 : 0.28);
      const critMult = isCrit ? (dc.brokenTimer > 0 ? 2.15 : 1.65) : 1.0;
      const jitter = 0.92 + Math.random() * 0.16;
      const dmg = Math.max(420, Math.round(base * scaleMult * split * critMult * jitter));

      dc.hp = Math.max(0, dc.hp - dmg);
      dc.lastDmg = dmg;

      const poiseHit = Math.max(4, Math.round(((SLOT_POISE_DMG[skill.slot] || 15) / hitCount) * (isFinisher ? 1.45 : 1.0)));
      let guardBrokeNow = false;
      if (dc.brokenTimer <= 0) {
        dc.poise = Math.max(0, dc.poise - poiseHit);
        if (dc.poise <= 0) {
          guardBrokeNow = true;
          dc.brokenTimer = 3.6;
        }
      }

      const reactKey = skill.targetReaction || "stagger";
      this._pushDebuff(reactKey);

      // Combat FX Impact Burst + Radial Shockwave right on Opponent
      if (this.combatFx) {
        this.combatFx.spawnImpactFlash(
          curDx + (Math.random() - 0.5) * 0.35,
          1.12 + curDy + (Math.random() - 0.5) * 0.3,
          curDz + (Math.random() - 0.5) * 0.35,
          skill.cCore,
          skill.cMid,
          (isFinisher || skill.slot === "F" ? 2.15 : 1.35)
        );
        if (hitIdx === 0 || isFinisher) {
          this.combatFx.spawnShockwaveRing(
            curDx,
            0.08 + curDy * 0.25,
            curDz,
            0.38,
            skill.cCore,
            skill.cMid,
            skill.slot === "F" || isFinisher ? 4.2 : 2.6
          );
        }
      }

      // Physical Dummy Reaction & Hit-Stop & Airborne Launch
      if (this.dummy && this.dummy.enabled) {
        const hitStop = isFinisher || guardBrokeNow ? 0.08 : skill.slot === "F" ? 0.065 : skill.slot === "R" ? 0.045 : 0.03;
        this.dummy.applyHitStop(hitStop);
        if (this.caster && this.caster.enabled && (isFinisher || skill.slot === "F" || skill.slot === "R")) {
          this.caster.applyHitStop(hitStop * 0.72);
        }

        const primaryAnim = REACTION_MAP[reactKey] || "HitStagger";
        const shouldLaunch =
          guardBrokeNow ||
          skill.slot === "F" ||
          (skill.slot === "R" && (isFinisher || skill.castAnim === "CastSlam")) ||
          (this.dummy.airY > 0.16 && skill.slot !== "E");

        if (shouldLaunch && isFinisher) {
          const upVel = guardBrokeNow ? 8.8 : skill.slot === "F" ? 8.2 : 6.4;
          const pushVel = guardBrokeNow ? 4.8 : 3.6;
          this.dummy.launchAirborne(upVel, pushVel, curCx, curCz, 1.55);
          if (reactKey === "burn" || reactKey === "shock" || reactKey === "void") {
            this.dummy.queuedChain = { name: primaryAnim, dur: 1.5 };
          }
        } else if (skill.targetLoc === "self" && skill.slot === "E") {
          // E defensive/barrier skills visibly blast & push back encroaching opponent too
          this.dummy.triggerReaction("Knockback", curCx, curCz, 1.05);
        } else if (hitIdx === 0 || isFinisher) {
          const dur = skill.slot === "F" ? 2.1 : 1.45;
          if (this.dummy.airY > 0.16) {
            this.dummy.launchAirborne(4.6, 2.2, curCx, curCz, dur);
          } else {
            this.dummy.triggerReaction(primaryAnim, curCx, curCz, dur);
          }
        }
      }

      // Emit floating combat popup & camera punch
      const camPunch = isFinisher && skill.slot === "F" ? 1.55 : isFinisher ? 0.85 : skill.slot === "R" ? 0.55 : 0.25;
      this._emitCombat({
        type: "hit",
        dmg,
        isCrit,
        isFinisher,
        guardBrokeNow,
        reactKey,
        statusLabel: (DEBUFF_BADGES[reactKey] || DEBUFF_BADGES.stagger).label,
        color: skill.color,
        slot: skill.slot,
        camPunch,
        x: curDx,
        y: 1.25 + curDy,
        z: curDz,
      });

      if (guardBrokeNow) {
        this._emitCombat({
          type: "poiseBreak",
          x: curDx,
          y: 2.0 + curDy,
          z: curDz,
          camPunch: 1.25,
        });
      }

      if (dc.hp <= 0) {
        dc.koCount += 1;
        dc.respawnTimer = 1.15;
        if (this.dummy && this.dummy.enabled) {
          this.dummy.launchAirborne(9.4, 5.4, curCx, curCz, 1.15);
        }
        this._emitCombat({
          type: "ko",
          koCount: dc.koCount,
          x: curDx,
          y: 1.8 + curDy,
          z: curDz,
          camPunch: 1.75,
        });
      }

      this._notify();
    }

    castSkill(ref, opts) {
      const skill = this._resolveSkill(ref);
      if (!skill) return null;
      const o = opts || {};

      if (!o.ignoreCooldown && (this.cooldowns[skill.slot] || 0) > 0) {
        return null;
      }

      this.equipped[skill.slot] = skill.id;
      this.cooldownTotals[skill.slot] = skill.cooldownMs;
      this.cooldowns[skill.slot] = o.ignoreCooldown ? 0 : skill.cooldownMs;

      this.lastSkill = skill;
      this.totalCasts += 1;
      this.comboCount += 1;
      this._comboResetTimer = 5.5;

      const cx = this.caster ? this.caster.homeX : -1.75;
      const cz = this.caster ? this.caster.homeZ : 0.90;
      const dx = this.dummy ? this.dummy.curX : 1.75;
      const dz = this.dummy ? this.dummy.curZ : -0.90;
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

      if (this.combatFx) {
        this.combatFx.setTrailColor(skill.cCore, skill.cMid);

        const seg = this.caster && this.caster.loaded
          ? this.caster.getWeaponSegmentWorld()
          : {
              hilt: { x: cx, y: 1.0, z: cz },
              tip: { x: cx + Math.sin(yawToDummy) * 0.9, y: 1.25, z: cz + Math.cos(yawToDummy) * 0.9 },
            };
        const targetChest = { x: dx, y: 1.15 + (this.dummy ? this.dummy.airY || 0 : 0), z: dz };
        const impactSec = Math.max(0.18, skill.impactDelayMs / 1000);

        // Visual physical link connecting Caster -> Opponent at cast start!
        if (skill.castAnim === "CastBeam") {
          this.combatFx.spawnBeam(seg.hilt, targetChest, Math.max(0.55, impactSec + 0.32), skill.cCore, skill.cMid, skill.slot === "F" ? 1.45 : 1.0);
        } else if (skill.castAnim === "CastDash" || skill.castAnim === "CastZigZagDash" || skill.moveType === "dash_through" || skill.moveType === "zigzag_dash") {
          this.combatFx.spawnDashGhosts(cx, cz, dx, dz, yawToDummy, skill.cCore, skill.cMid);
          this.combatFx.spawnProjectile(seg.tip, targetChest, Math.max(0.22, impactSec * 0.65), skill.cCore, skill.cMid, "crescent", 0.15);
        } else if (skill.castAnim === "CastBlinkStrike" || skill.castAnim === "CastMeteorBarrage") {
          this.combatFx.spawnDashGhosts(cx, cz, dx + Math.sin(yawToDummy) * 1.4, dz + Math.cos(yawToDummy) * 1.4, yawToDummy + Math.PI, skill.cCore, skill.cMid);
          this.combatFx.spawnProjectile(seg.tip, targetChest, Math.max(0.22, impactSec * 0.7), skill.cCore, skill.cMid, "lance", 0.12);
        } else if (skill.castAnim === "CastSkyPlunge" || skill.castAnim === "CastAirCombo" || skill.castAnim === "CastRisingDragon") {
          this.combatFx.spawnLockOnSigil(dx, dz, impactSec + 0.18, skill.cCore, skill.cMid, skill.castAnim === "CastSkyPlunge" ? 1.95 : 1.45);
          this.combatFx.spawnShockwaveRing(cx, 0.1, cz, 0.35, skill.cCore, skill.cMid, 2.2);
        } else if (skill.castAnim === "CastSlam" || skill.castAnim === "CastSummon" || skill.castAnim === "CastUltimate") {
          this.combatFx.spawnLockOnSigil(dx, dz, impactSec + 0.12, skill.cCore, skill.cMid, skill.slot === "F" ? 1.85 : 1.35);
          if (skill.slot === "F") {
            this.combatFx.spawnProjectile({ x: cx, y: 2.2, z: cz }, targetChest, impactSec, skill.cCore, skill.cMid, "orb", 1.2);
          }
        } else if (skill.castAnim === "CastBarrier" || skill.castAnim === "CastNova") {
          this.combatFx.spawnShockwaveRing(cx, 0.12, cz, impactSec + 0.25, skill.cCore, skill.cMid, 4.8);
          this.combatFx.spawnLockOnSigil(dx, dz, impactSec, skill.cCore, skill.cMid, 1.15);
        } else if (skill.castAnim === "CastThrust") {
          this.combatFx.spawnProjectile(seg.tip, targetChest, impactSec, skill.cCore, skill.cMid, "lance", 0.08);
        } else {
          this.combatFx.spawnProjectile(seg.tip, targetChest, impactSec, skill.cCore, skill.cMid, "crescent", 0.22);
        }

        if (skill.classId === "stormblade" || skill.aspectId === "tempest" || skill.targetReaction === "shock") {
          this.combatFx.spawnChainLightning(seg.tip, targetChest, impactSec + 0.18, skill.cCore, skill.cMid);
        }
      }

      if (skill.slot === "F") {
        this._emitCombat({
          type: "ultBanner",
          title: skill.name,
          code: skill.code,
          color: skill.color,
          aspectLabel: skill.aspectShort || "Omega",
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

      // Multi-hit choreography & VFX timing anchored accurately to each Blender clip!
      const hitOffsets =
        skill.castAnim === "CastZigZagDash"
          ? [-240, -60, 120, 300]
          : skill.castAnim === "CastAirCombo"
          ? [0, 210, 420, 640]
          : skill.castAnim === "CastMeteorBarrage"
          ? [-260, -100, 60, 220, 420]
          : skill.castAnim === "CastRisingDragon"
          ? [-140, 20, 200]
          : skill.castAnim === "CastSkyPlunge"
          ? [-320, 0, 140]
          : skill.slot === "F"
          ? [-220, 0, 120, 240, 410]
          : skill.slot === "R"
          ? [-90, 60, 210]
          : skill.slot === "W"
          ? [0, 120]
          : [0];

      for (let h = 0; h < hitOffsets.length; h++) {
        const offMs = hitOffsets[h];
        const dueMs = this.elapsedMs + Math.max(90, skill.impactDelayMs + offMs);
        const isFirst = h === 0;
        const isLast = h === hitOffsets.length - 1;

        this.pending.push({
          dueMs,
          fn: () => {
            if (!this.engine) return;
            const curDx = this.dummy ? this.dummy.curX : dx;
            const curDz = this.dummy ? this.dummy.curZ : dz;
            const curCx = this.caster ? this.caster.curX : cx;
            const curCz = this.caster ? this.caster.curZ : cz;

            if (isFirst) {
              let ix = curDx;
              let iz = curDz;
              if (skill.targetLoc === "self") {
                ix = curCx;
                iz = curCz;
              } else if (skill.targetLoc === "mid" || skill.targetLoc === "caster_to_target") {
                this.engine.playAtom(skill.impactAtom, (curCx + curDx) * 0.5, 0.1, (curCz + curDz) * 0.5, {
                  yaw: yawToDummy,
                  scale: skill.scale * 0.9,
                });
              }

              this.engine.playAtom(skill.impactAtom, ix, 0, iz, {
                yaw: yawToDummy,
                scale: skill.scale,
              });

              if (skill.presetId > 0) {
                this.engine.play(skill.presetId, ix, 0, iz, {
                  yaw: yawToDummy,
                  scale: skill.scale * 0.96,
                });
              }
            }

            if (isLast && skill.finisherAtom > 0) {
              this.engine.playAtom(skill.finisherAtom, curDx, 0, curDz, {
                yaw: yawToDummy + 0.45,
                scale: skill.scale * 1.08,
              });
            }

            if (this.combatFx && (skill.castAnim === "CastZigZagDash" || skill.castAnim === "CastMeteorBarrage")) {
              const sPos = this.caster && this.caster.loaded ? this.caster.getWeaponSegmentWorld().tip : { x: curCx, y: 1.15, z: curCz };
              this.combatFx.spawnProjectile(
                sPos,
                { x: curDx, y: 1.15 + (this.dummy ? this.dummy.airY || 0 : 0), z: curDz },
                0.20,
                skill.cCore,
                skill.cMid,
                "crescent",
                0.15
              );
            } else if (this.combatFx && skill.castAnim === "CastSkyPlunge" && h === 1) {
              this.combatFx.spawnShockwaveRing(curDx, 0.08, curDz, 0.52, skill.cCore, skill.cMid, 5.2);
            }
            if (this.combatFx && !isFirst && (skill.classId === "stormblade" || skill.aspectId === "tempest")) {
              this.combatFx.spawnChainLightning(
                { x: curCx, y: 1.25, z: curCz },
                { x: curDx, y: 1.15 + (this.dummy ? this.dummy.airY || 0 : 0), z: curDz },
                0.22,
                skill.cCore,
                skill.cMid
              );
            }

            this._applyHitToDummy(skill, h, hitOffsets.length, isLast);
          },
        });
      }

      this._notify();
      return skill;
    }

    update(dt) {
      const stepMs = Math.min(100, Math.max(0, dt * 1000));
      this.elapsedMs += stepMs;

      let stateChanged = false;
      const slots = ["Q", "W", "E", "R", "F"];
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        if (this.cooldowns[s] > 0) {
          this.cooldowns[s] = Math.max(0, this.cooldowns[s] - stepMs);
          stateChanged = true;
        }
      }

      // Smooth HP lag bar, poise guard-break recovery, debuff TTL, KO respawn
      const dc = this.dummyCombat;
      if (dc.lagHp > dc.hp) {
        dc.lagHp = Math.max(dc.hp, dc.lagHp - (dc.maxHp * 0.65) * dt);
        stateChanged = true;
      }
      if (dc.brokenTimer > 0) {
        dc.brokenTimer = Math.max(0, dc.brokenTimer - dt);
        if (dc.brokenTimer === 0) {
          dc.poise = dc.maxPoise;
        }
        stateChanged = true;
      } else if (dc.poise < dc.maxPoise && this._comboResetTimer <= 2.5) {
        dc.poise = Math.min(dc.maxPoise, dc.poise + 18 * dt);
        stateChanged = true;
      }
      if (dc.respawnTimer > 0) {
        dc.respawnTimer = Math.max(0, dc.respawnTimer - dt);
        if (dc.respawnTimer === 0) {
          this.resetDummyCombat(true);
          if (this.combatFx && this.dummy) {
            this.combatFx.spawnShockwaveRing(this.dummy.homeX, 0.1, this.dummy.homeZ, 0.45, 0xffffff, 0x4df3d8, 2.5);
          }
        }
        stateChanged = true;
      }
      for (let i = dc.debuffs.length - 1; i >= 0; i--) {
        dc.debuffs[i].ttl -= dt;
        if (dc.debuffs[i].ttl <= 0) {
          dc.debuffs.splice(i, 1);
          stateChanged = true;
        }
      }

      if (this._comboResetTimer > 0) {
        this._comboResetTimer -= dt;
        if (this._comboResetTimer <= 0) {
          this.comboCount = 0;
          stateChanged = true;
        }
      }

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

      if (stateChanged && this.onChange) {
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
        dummyCombat: {
          ...this.dummyCombat,
          debuffs: this.dummyCombat.debuffs.map((d) => ({ ...d })),
        },
      };
    }
  }

  root.VFXSkillRunner = VFXSkillRunner;
})(typeof window !== "undefined" ? window : globalThis);
