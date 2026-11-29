(function (root) {
  "use strict";

  const ARENA_HALF = 21.0;

  const DISGUISE_TYPES = [
    { id: "barrel", label: "Thùng Gỗ", model: "prop_barrel.glb", height: 1.05, radius: 0.48, maxHp: 95 },
    { id: "chest", label: "Rương Kho Báu", model: "prop_chest.glb", height: 0.92, radius: 0.56, maxHp: 100 },
    { id: "table", label: "Bàn Quán Rượu", model: "prop_table.glb", height: 0.98, radius: 0.72, maxHp: 115 },
    { id: "chair", label: "Ghế Gỗ", model: "prop_chair.glb", height: 1.05, radius: 0.44, maxHp: 85 },
    { id: "anvil", label: "Đe Rèn Sắt", model: "prop_anvil.glb", height: 0.85, radius: 0.48, maxHp: 105 },
    { id: "fox", label: "Cáo Đỏ", model: "prop_fox.glb", height: 0.78, radius: 0.42, maxHp: 75 },
    { id: "cat", label: "Mèo Đêm", model: "prop_cat.glb", height: 0.62, radius: 0.36, maxHp: 65 },
    { id: "mushroom", label: "Nấm Ma", model: "prop_mushroom.glb", height: 0.82, radius: 0.40, maxHp: 75 },
  ];

  const DISGUISE_MAP = Object.create(null);
  for (let i = 0; i < DISGUISE_TYPES.length; i++) {
    DISGUISE_MAP[DISGUISE_TYPES[i].id] = DISGUISE_TYPES[i];
  }

  // Landmarks with collision footprints
  const LANDMARKS = [
    { id: "well_center", model: "well.glb", x: 0, z: 0, rotY: 0, height: 2.8, colType: "circle", r: 1.45 },
    { id: "windmill_n", model: "windmill.glb", x: 0, z: -15.6, rotY: 0, height: 8.6, colType: "circle", r: 2.35 },
    { id: "house_nw", model: "house.glb", x: -11.8, z: -9.8, rotY: 0.42, height: 6.2, colType: "box", hx: 2.9, hz: 2.6 },
    { id: "house_ne", model: "house.glb", x: 11.8, z: -9.8, rotY: -0.45, height: 6.2, colType: "box", hx: 2.9, hz: 2.6 },
    { id: "house_sw", model: "house.glb", x: -11.5, z: 10.6, rotY: 2.65, height: 6.0, colType: "box", hx: 2.8, hz: 2.5 },
    { id: "house_se", model: "house.glb", x: 12.2, z: 10.2, rotY: -2.55, height: 6.0, colType: "box", hx: 2.8, hz: 2.5 },
  ];

  const FOLIAGE = [
    { model: "pine.glb", x: -17.5, z: -16.5, rotY: 0.4, height: 5.4, r: 0.65 },
    { model: "pine.glb", x: -18.2, z: -3.2, rotY: 1.3, height: 4.8, r: 0.6 },
    { model: "pine.glb", x: -17.4, z: 16.4, rotY: 2.2, height: 5.6, r: 0.65 },
    { model: "pine.glb", x: 17.6, z: -16.2, rotY: 0.8, height: 5.2, r: 0.65 },
    { model: "pine.glb", x: 18.0, z: 1.2, rotY: 2.7, height: 4.9, r: 0.6 },
    { model: "pine.glb", x: 17.4, z: 16.5, rotY: 1.9, height: 5.5, r: 0.65 },
    { model: "pine.glb", x: -6.2, z: -18.0, rotY: 0.2, height: 4.5, r: 0.55 },
    { model: "pine.glb", x: 6.5, z: -17.8, rotY: 1.7, height: 4.7, r: 0.55 },
    { model: "pine.glb", x: 0.4, z: 18.0, rotY: 2.9, height: 5.0, r: 0.6 },
    { model: "bush.glb", x: -7.5, z: -7.2, rotY: 0.5, height: 1.15, r: 0.45 },
    { model: "bush.glb", x: 7.4, z: -6.8, rotY: 1.4, height: 1.2, r: 0.45 },
    { model: "bush.glb", x: -6.8, z: 8.6, rotY: 2.1, height: 1.1, r: 0.45 },
    { model: "bush.glb", x: 7.9, z: 7.5, rotY: 0.9, height: 1.25, r: 0.45 },
    { model: "bush.glb", x: -3.8, z: 13.8, rotY: 1.8, height: 1.15, r: 0.45 },
    { model: "bush.glb", x: 4.2, z: 14.2, rotY: 0.3, height: 1.1, r: 0.45 },
  ];

  // Static village decoy props matching the 8 disguises so Hiders can blend in
  const DECO_PROPS = [
    { type: "barrel", x: -8.1, z: -8.8, rotY: 0.2 },
    { type: "barrel", x: -7.4, z: -9.5, rotY: 1.1 },
    { type: "barrel", x: 8.3, z: -8.6, rotY: 0.7 },
    { type: "barrel", x: 2.4, z: -12.6, rotY: 2.1 },
    { type: "barrel", x: -8.5, z: 7.6, rotY: 0.4 },
    { type: "barrel", x: 8.8, z: 8.8, rotY: 1.7 },
    { type: "chest", x: -9.4, z: -6.5, rotY: 0.4 },
    { type: "chest", x: 9.2, z: -6.6, rotY: -0.4 },
    { type: "chest", x: -9.1, z: 13.4, rotY: 2.8 },
    { type: "chest", x: 9.5, z: 13.2, rotY: -2.4 },
    { type: "chest", x: -1.6, z: -12.8, rotY: 0.1 },
    { type: "table", x: -4.2, z: -2.5, rotY: 0.2 },
    { type: "table", x: 4.4, z: -2.2, rotY: -0.3 },
    { type: "table", x: -4.5, z: 5.5, rotY: 0.8 },
    { type: "table", x: 4.8, z: 5.8, rotY: -0.6 },
    { type: "chair", x: -5.2, z: -2.5, rotY: 1.5 },
    { type: "chair", x: -3.2, z: -2.6, rotY: -1.6 },
    { type: "chair", x: 5.4, z: -2.3, rotY: -1.5 },
    { type: "chair", x: -5.5, z: 5.3, rotY: 1.2 },
    { type: "chair", x: 5.8, z: 5.9, rotY: -1.4 },
    { type: "anvil", x: -14.8, z: -6.2, rotY: 0.5 },
    { type: "anvil", x: 14.9, z: -6.4, rotY: -0.8 },
    { type: "anvil", x: -14.5, z: 7.2, rotY: 1.9 },
    { type: "anvil", x: 15.1, z: 6.8, rotY: -2.1 },
    { type: "fox", x: -15.6, z: -14.0, rotY: 0.6 },
    { type: "fox", x: 15.2, z: -14.4, rotY: -0.7 },
    { type: "fox", x: -15.0, z: 14.8, rotY: 2.2 },
    { type: "fox", x: 15.4, z: 14.6, rotY: -2.0 },
    { type: "cat", x: -2.2, z: 1.9, rotY: 0.9 },
    { type: "cat", x: 2.3, z: -1.8, rotY: -1.2 },
    { type: "cat", x: -8.9, z: 1.6, rotY: 0.3 },
    { type: "cat", x: 8.9, z: -1.4, rotY: -0.4 },
    { type: "mushroom", x: -16.8, z: -15.2, rotY: 0.1 },
    { type: "mushroom", x: -17.1, z: 0.5, rotY: 1.4 },
    { type: "mushroom", x: 16.9, z: -15.0, rotY: 2.1 },
    { type: "mushroom", x: 16.7, z: 2.5, rotY: 0.8 },
    { type: "mushroom", x: -5.5, z: -16.8, rotY: 1.9 },
    { type: "mushroom", x: 5.6, z: -16.7, rotY: 0.5 },
    { type: "mushroom", x: -1.8, z: 16.8, rotY: 2.7 },
    { type: "mushroom", x: 2.4, z: 16.6, rotY: -1.1 },
  ];

  const HIDER_SPAWNS = [
    { x: -7.5, z: -5.5 },
    { x: 7.5, z: -5.5 },
    { x: -7.5, z: 6.5 },
    { x: 7.5, z: 6.5 },
    { x: -14.5, z: 0.5 },
    { x: 14.5, z: -0.5 },
    { x: 0.5, z: 13.5 },
    { x: -5.5, z: -13.5 },
  ];

  const HUNTER_SPAWN = { x: 0, z: 3.4 };

  function clampPosition(x, z, entityRadius) {
    const r = entityRadius || 0.45;
    const lim = ARENA_HALF - r;
    if (x < -lim) x = -lim;
    if (x > lim) x = lim;
    if (z < -lim) z = -lim;
    if (z > lim) z = lim;

    for (let i = 0; i < LANDMARKS.length; i++) {
      const lm = LANDMARKS[i];
      if (lm.colType === "circle") {
        const dx = x - lm.x;
        const dz = z - lm.z;
        const minR = lm.r + r;
        const d2 = dx * dx + dz * dz;
        if (d2 < minR * minR) {
          const d = Math.sqrt(d2) || 0.001;
          x = lm.x + (dx / d) * minR;
          z = lm.z + (dz / d) * minR;
        }
      } else if (lm.colType === "box") {
        const theta = lm.rotY || 0;
        if (theta === 0) {
          const cx = Math.max(lm.x - lm.hx, Math.min(x, lm.x + lm.hx));
          const cz = Math.max(lm.z - lm.hz, Math.min(z, lm.z + lm.hz));
          const dx = x - cx;
          const dz = z - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 < r * r) {
            if (d2 > 1e-6) {
              const d = Math.sqrt(d2);
              x = cx + (dx / d) * r;
              z = cz + (dz / d) * r;
            } else {
              const px = (lm.hx + r) - Math.abs(x - lm.x);
              const pz = (lm.hz + r) - Math.abs(z - lm.z);
              if (px < pz) x += x >= lm.x ? px : -px;
              else z += z >= lm.z ? pz : -pz;
            }
          }
        } else {
          // Match Three.js Matrix4.makeRotationY(theta):
          // local->world: wx = lx*cos + lz*sin, wz = -lx*sin + lz*cos
          // world->local: lx = dx*cos - dz*sin, lz = dx*sin + dz*cos
          const c = Math.cos(theta);
          const s = Math.sin(theta);
          const dx = x - lm.x;
          const dz = z - lm.z;
          let lx = dx * c - dz * s;
          let lz = dx * s + dz * c;
          const clx = Math.max(-lm.hx, Math.min(lx, lm.hx));
          const clz = Math.max(-lm.hz, Math.min(lz, lm.hz));
          const ldx = lx - clx;
          const ldz = lz - clz;
          const d2 = ldx * ldx + ldz * ldz;
          if (d2 < r * r) {
            if (d2 > 1e-6) {
              const d = Math.sqrt(d2);
              lx = clx + (ldx / d) * r;
              lz = clz + (ldz / d) * r;
            } else {
              const px = (lm.hx + r) - Math.abs(lx);
              const pz = (lm.hz + r) - Math.abs(lz);
              if (px < pz) lx += lx >= 0 ? px : -px;
              else lz += lz >= 0 ? pz : -pz;
            }
            x = lm.x + lx * c + lz * s;
            z = lm.z - lx * s + lz * c;
          }
        }
      }
    }

    for (let i = 0; i < FOLIAGE.length; i++) {
      const f = FOLIAGE[i];
      const dx = x - f.x;
      const dz = z - f.z;
      const minR = f.r + r;
      const d2 = dx * dx + dz * dz;
      if (d2 < minR * minR) {
        const d = Math.sqrt(d2) || 0.001;
        x = f.x + (dx / d) * minR;
        z = f.z + (dz / d) * minR;
      }
    }

    return { x, z };
  }

  const MapData = {
    ARENA_HALF,
    DISGUISE_TYPES,
    DISGUISE_MAP,
    LANDMARKS,
    FOLIAGE,
    DECO_PROPS,
    HIDER_SPAWNS,
    HUNTER_SPAWN,
    clampPosition,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = MapData;
  } else {
    root.MapData = MapData;
  }
})(typeof window !== "undefined" ? window : globalThis);
