(function (root) {
  "use strict";

  // 20 Curated 3-Stop Elemental/Stylized Palettes (core = hot filament, mid = vivid saturated body, dark = ink/shadow contrast)
  const VFX_PALETTES = [
    { idx: 0, key: "inferno", label: "Lửa Địa Ngục", core: 0xffd27d, mid: 0xff3b0a, dark: 0x1a0604 },
    { idx: 1, key: "glacial", label: "Hàn Băng", core: 0xdffbff, mid: 0x0ea5e9, dark: 0x061b3a },
    { idx: 2, key: "storm", label: "Thiên Lôi", core: 0xfff59d, mid: 0x2563eb, dark: 0x091330 },
    { idx: 3, key: "arcane", label: "Ma Pháp", core: 0xf5d0fe, mid: 0x8b5cf6, dark: 0x160936 },
    { idx: 4, key: "void", label: "Hư Không", core: 0xe879f9, mid: 0x6d28d9, dark: 0x070212 },
    { idx: 5, key: "solar", label: "Thánh Quang", core: 0xfff7cc, mid: 0xf59e0b, dark: 0x2a1404 },
    { idx: 6, key: "verdant", label: "Thiên Nhiên", core: 0xd9f99d, mid: 0x16a34a, dark: 0x061f12 },
    { idx: 7, key: "sakura", label: "Anh Đào & Linh Hoa", core: 0xffe4f3, mid: 0xf43f8e, dark: 0x26081a },
    { idx: 8, key: "kitsune", label: "Linh Hỏa Làng Cáo", core: 0x7df9ff, mid: 0x9333ea, dark: 0x0a0d29 },
    { idx: 9, key: "crimson", label: "Huyết Chiến", core: 0xff9eae, mid: 0xe11d48, dark: 0x1c0409 },
    { idx: 10, key: "bluefire", label: "Thanh Viêm Lam Hỏa", core: 0xe0f7ff, mid: 0x0088ff, dark: 0x040e24 },
    { idx: 11, key: "glacier_indigo", label: "Hàn Băng Thâm Lam", core: 0xe0e7ff, mid: 0x4f46e5, dark: 0x080a26 },
    { idx: 12, key: "plasma_volt", label: "Lôi Quang Hoàng Kim", core: 0xfef9c3, mid: 0xeab308, dark: 0x1f1703 },
    { idx: 13, key: "astral_rose", label: "Tinh Tú Tử Hồng", core: 0xfce7f3, mid: 0xd946ef, dark: 0x1e0624 },
    { idx: 14, key: "abyss_teal", label: "U Minh Hắc Thủy", core: 0x99f6e4, mid: 0x0d9488, dark: 0x030e12 },
    { idx: 15, key: "rose_gold", label: "Bạch Kim Hồng Quang", core: 0xfff3e6, mid: 0xfb923c, dark: 0x261004 },
    { idx: 16, key: "venom_acid", label: "Độc Tố Huỳnh Quang", core: 0xf7fee7, mid: 0x84cc16, dark: 0x0d1c03 },
    { idx: 17, key: "coral_lagoon", label: "Thủy Triều Bích Ngọc", core: 0xcffafe, mid: 0x06b6d4, dark: 0x041a24 },
    { idx: 18, key: "obsidian_steel", label: "Hắc Thiết Bạch Kim", core: 0xf8fafc, mid: 0x94a3b8, dark: 0x0a0e17 },
    { idx: 19, key: "twilight_fox", label: "Hoàng Hôn Làng Cáo", core: 0xffedd5, mid: 0xdb2777, dark: 0x17061f },
  ];

  // 5 Runtime Behavior / Motion Modifiers
  const VFX_ATOM_MODIFIERS = [
    { idx: 0, key: "standard", label: "Chuẩn", short: "Standard", desc: "Tỷ lệ & nhịp vận động chuẩn nguyên bản" },
    { idx: 1, key: "giant", label: "Khổng Lồ", short: "Giant/Wide", desc: "Phóng đại tầm ảnh hưởng ×1.38 & kéo dài dư ảnh" },
    { idx: 2, key: "twin", label: "Song Ảnh", short: "Twin-Echo", desc: "Dư ảnh song sinh lệch pha 0.12s tạo chiều sâu kép" },
    { idx: 3, key: "spiral", label: "Xoắn Thăng", short: "Spiral/Ascend", desc: "Xoay xoắn ốc dâng cao theo trục Y" },
    { idx: 4, key: "hyper", label: "Xung Đảo", short: "Hyper-Pulse/Reverse", desc: "Nhịp xung tốc độ cao & đảo chiều xoay ngược" },
  ];

  // 10 Archetype Families x 10 Variants x 20 Palettes x 5 Modifiers = 10,000 Unique Addressable Atomic VFX
  const VFX_ATOM_FAMILIES = [
    {
      idx: 0,
      id: "slash",
      label: "⚔️ Nhát Chém 3D",
      short: "Nhát Chém",
      color: "#ff5e7e",
      variants: [
        { key: "horiz_cleave", name: "Trảm Ngang Xé Gió" },
        { key: "vert_uppercut", name: "Hất Kiếm Dọc" },
        { key: "cross_x", name: "Song Kiếm Chữ X" },
        { key: "spin_360", name: "Toàn Phong Trảm 360°" },
        { key: "crescent_wave", name: "Nguyệt Đao Phóng Xa" },
        { key: "triple_fan", name: "Tam Liên Trảm Rẽ Quạt" },
        { key: "guillotine_drop", name: "Trảm Tử Giáng Xuống" },
        { key: "twin_scythe", name: "Song Liềm Giao Cắt" },
        { key: "judgment_cage", name: "Lồng Kiếm Phán Quyết" },
        { key: "sky_diagonal", name: "Thiên Không Tà Trảm" },
      ],
    },
    {
      idx: 1,
      id: "weapon",
      label: "🗡️ Vũ Khí 3D Triệu Hồi",
      short: "Vũ Khí 3D",
      color: "#ffb84d",
      variants: [
        { key: "sword_rain", name: "Mưa Kiếm Linh Hồn" },
        { key: "excalibur_plunge", name: "Đại Thánh Kiếm Cắm Đất" },
        { key: "blade_ring_impale", name: "Vòng Tròn Kiếm Cắm Sân" },
        { key: "spear_volley", name: "Loạt Giáo Ánh Sáng" },
        { key: "obelisk_circle", name: "Vòng Bia Đá Cổ Ngữ" },
        { key: "kunai_spiral", name: "Phi Tiêu Xoắn Vòng" },
        { key: "twin_lances", name: "Song Thương Giao Kích" },
        { key: "meteor_comet", name: "Thiên Thạch Sao Chổi" },
        { key: "dagger_fan", name: "Quạt Dao Găm Phóng" },
        { key: "halo_blades", name: "Hào Quang Vạn Kiếm" },
      ],
    },
    {
      idx: 2,
      id: "sigil",
      label: "🔯 Trận Đồ GLSL",
      short: "Trận Đồ",
      color: "#b388ff",
      variants: [
        { key: "hexagram_star", name: "Ấn Lục Mang Tinh" },
        { key: "clockwork_gears", name: "Bánh Răng Thời Không" },
        { key: "fox_shrine_seal", name: "Phong Ấn Đền Hồ Ly" },
        { key: "void_eye_spiral", name: "Thiên Nhãn Xoáy Hư Vô" },
        { key: "snowflake_mandala", name: "Mạn Đà La Bông Tuyết" },
        { key: "cyber_hex_grid", name: "Mạng Lưới Lục Giác Sét" },
        { key: "lotus_mandala", name: "Trận Đồ Hoa Sen Nở" },
        { key: "seismic_fissures", name: "Khe Nứt Địa Chấn" },
        { key: "double_halo_seal", name: "Song Ấn Luân Hồi" },
        { key: "radar_sonar_rings", name: "Vòng Quét Sonar Làng Cáo" },
      ],
    },
    {
      idx: 3,
      id: "gyro",
      label: "⭕ Vòng Torus & Thiên Cầu",
      short: "Vòng Torus",
      color: "#4df3d8",
      variants: [
        { key: "shock_torus", name: "Sóng Nổ Torus Lan Tỏa" },
        { key: "armillary_3axis", name: "Thiên Cầu Tam Trục" },
        { key: "portal_stargate", name: "Cổng Sao Dựng Đứng" },
        { key: "ascending_halos", name: "Vòng Thánh Quang Bay Lên" },
        { key: "implode_ring", name: "Vòng Thu Hút Co Tâm" },
        { key: "planetary_tilt", name: "Vành Đai Hành Tinh Nghiêng" },
        { key: "ground_ripples", name: "Sóng Gợn Đồng Tâm" },
        { key: "angel_crown", name: "Vương Miện Thiên Sứ" },
        { key: "energy_sawdisc", name: "Đĩa Cưa Năng Lượng" },
        { key: "gyro_cage", name: "Lồng Thiên Cầu Xoay" },
      ],
    },
    {
      idx: 4,
      id: "construct",
      label: "🌪️ Kiến Trúc 3D & Lốc Xoáy",
      short: "Kiến Trúc 3D",
      color: "#38bdf8",
      variants: [
        { key: "tornado_funnel", name: "Vòi Rồng Cuồng Phong" },
        { key: "blackhole_disk", name: "Hố Đen Đĩa Bồi Tụ" },
        { key: "blooming_lotus", name: "Đài Hoa Sen 3D Nở Rộ" },
        { key: "hex_shield_dome", name: "Vòm Khiên Lục Giác" },
        { key: "double_beam_pillar", name: "Trụ Quang Lõi Kép fBm" },
        { key: "geyser_plume", name: "Mạch Phun Năng Lượng" },
        { key: "kitsune_9tails", name: "Cửu Vĩ Hồ Hỏa" },
        { key: "orbital_laser", name: "Pháo Hạt Quỹ Đạo" },
        { key: "tidal_wave_ring", name: "Sóng Thủy Triều Cuộn" },
        { key: "plasma_core", name: "Lõi Cầu Plasma fBm" },
      ],
    },
    {
      idx: 5,
      id: "eruption",
      label: "💎 Bùng Nổ Đá & Pha Lê",
      short: "Bùng Nổ Đá",
      color: "#6ee7ff",
      variants: [
        { key: "crystal_ring", name: "Vòng Tinh Thể Pha Lê" },
        { key: "glacial_wall", name: "Bức Tường Băng Thạch" },
        { key: "obsidian_monoliths", name: "Trụ Đá Hắc Diện" },
        { key: "spiral_spike_wave", name: "Đợt Sóng Gai Xoắn" },
        { key: "shatter_glass_panels", name: "Mảnh Kính Kết Giới Vỡ" },
        { key: "bouncing_debris", name: "Mảnh Vỡ Đá Nảy Sân" },
        { key: "levitating_rocks", name: "Đá Trọng Lực Lơ Lửng" },
        { key: "erupting_thorns", name: "Gai Nhọn Rừng Rậm" },
        { key: "crater_rim_rocks", name: "Vành Hố Thiên Thạch" },
        { key: "crystal_nova", name: "Bùng Nổ Pha Lê Đa Tầng" },
      ],
    },
    {
      idx: 6,
      id: "lightning",
      label: "⚡ Sét 3D & Xích Năng Lượng",
      short: "Sét 3D",
      color: "#ffd84d",
      variants: [
        { key: "sky_forked_bolts", name: "Thiên Lôi Phân Nhánh" },
        { key: "ground_spiderweb", name: "Mạng Nhện Sét Mặt Sân" },
        { key: "chain_jump_arcs", name: "Xích Hồ Quang Nhảy Bậc" },
        { key: "tesla_orbit_rings", name: "Vòng Sét Tesla Quỹ Đạo" },
        { key: "static_prison_cage", name: "Lồng Tĩnh Điện Giam Cầm" },
        { key: "railgun_arc", name: "Tia Xạ Điện Cao Áp" },
        { key: "slash_follow_bolts", name: "Tia Chớp Bám Lưỡi Kiếm" },
        { key: "ground_to_sky_surge", name: "Lôi Trụ Ngược Lên Trời" },
        { key: "plasma_web_sphere", name: "Cầu Lưới Điện Plasma" },
        { key: "whipping_tethers", name: "Xích Sét Quất Quanh" },
      ],
    },
    {
      idx: 7,
      id: "ribbon",
      label: "🎀 Dải Ruy-Băng 3D",
      short: "Ruy-Băng 3D",
      color: "#f472b6",
      variants: [
        { key: "dna_double_helix", name: "Xoắn Kép DNA Ánh Sáng" },
        { key: "kitsune_tail_swirl", name: "Đuôi Lửa Hồ Ly Uốn Lượn" },
        { key: "suction_spirals", name: "Dải Cuốn Hút Về Tâm" },
        { key: "firework_comets", name: "Dải Sao Chổi Pháo Hoa" },
        { key: "dragon_coils", name: "Rồng Lượn Quấn Trụ" },
        { key: "infinity_figure8", name: "Quỹ Đạo Vô Cực Hình Số 8" },
        { key: "ground_serpents", name: "Rắn Năng Lượng Bò Sân" },
        { key: "starburst_trails", name: "Tia Phóng Bộc Phát" },
        { key: "wind_streaks", name: "Luồng Gió Xoáy Tốc Độ" },
        { key: "meteor_trails", name: "Đuôi Thiên Thạch Rơi" },
      ],
    },
    {
      idx: 8,
      id: "contrast",
      label: "🌑 Tương Phản Tối & Mực Đen",
      short: "Khói & Mực Tối",
      color: "#94a3b8",
      variants: [
        { key: "charcoal_smoke_ring", name: "Vòng Khói Than Đen Dày" },
        { key: "ink_slash_shadow", name: "Bóng Mực Trảm Tương Phản" },
        { key: "abyss_eclipse_core", name: "Nhật Thực Hắc Ám Lõi" },
        { key: "scorched_burn_decal", name: "Vết Cháy Xém Mặt Đất" },
        { key: "volcanic_ash_billow", name: "Đám Mây Tro Bụi Bốc Cao" },
        { key: "shadow_tendrils", name: "Xúc Tu Bóng Tối Trồi" },
        { key: "smog_fog_bank", name: "Màn Sương Tối Bao Phủ" },
        { key: "obsidian_mist", name: "Khí Hắc Diện Xoáy Thấp" },
        { key: "dark_implosion_ring", name: "Vòng Hút Hắc Ám Co Vào" },
        { key: "ink_splatter_burst", name: "Vụ Nổ Mực Đen Nghệ Thuật" },
      ],
    },
    {
      idx: 9,
      id: "particles",
      label: "✨ Hạt 3D & Nhịp Điện Ảnh",
      short: "Hạt & Điện Ảnh",
      color: "#52f78c",
      variants: [
        { key: "flutter_petals", name: "Cánh Hoa Rơi Xoay 3D" },
        { key: "welding_sparks", name: "Mưa Tia Lửa Hàn Bắn Tỏa" },
        { key: "star_glints", name: "Ngàn Sao Lấp Lánh Bay" },
        { key: "swirling_snow", name: "Bông Tuyết Bay Cuộn" },
        { key: "rising_embers", name: "Than Hồng Bay Ngược Trời" },
        { key: "spirit_wisps", name: "Linh Hồn Đom Đóm Lượn" },
        { key: "confetti_burst", name: "Pháo Giấy Lễ Hội 3D" },
        { key: "rain_curtain", name: "Màn Mưa Rào Xối Xả" },
        { key: "anamorphic_flare", name: "Lóe Sáng Điện Ảnh Ngang" },
        { key: "cinema_impact_cue", name: "Xung Chấn Rung & Quang Sai" },
      ],
    },
  ];

  const VFX_ATOMS_10000 = [];
  const VFX_ATOMS_1000 = [];
  const VFX_ATOM_BY_ID = Object.create(null);
  const VFX_ATOM_BY_KEY = Object.create(null);

  for (let f = 0; f < VFX_ATOM_FAMILIES.length; f++) {
    const fam = VFX_ATOM_FAMILIES[f];
    for (let v = 0; v < fam.variants.length; v++) {
      const vari = fam.variants[v];
      for (let p = 0; p < VFX_PALETTES.length; p++) {
        const pal = VFX_PALETTES[p];
        for (let m = 0; m < VFX_ATOM_MODIFIERS.length; m++) {
          const mod = VFX_ATOM_MODIFIERS[m];
          const id = f * 1000 + v * 100 + p * 5 + m + 1;
          const code = "#A" + String(id).padStart(5, "0");
          const baseKey = fam.id + "_" + vari.key + "_" + pal.key;
          const key = baseKey + "_" + mod.key;
          const atom = {
            id,
            code,
            key,
            name: m === 0 ? vari.name + " [" + pal.label + "]" : vari.name + " [" + pal.label + " · " + mod.label + "]",
            shortName: m === 0 ? vari.name : vari.name + " (" + mod.label + ")",
            family: fam.id,
            familyLabel: fam.label,
            familyIdx: f,
            variant: vari.key,
            variantIdx: v,
            palette: pal.key,
            paletteLabel: pal.label,
            paletteIdx: p,
            modifier: mod.key,
            modifierLabel: mod.label,
            modifierIdx: m,
            cCore: pal.core,
            cMid: pal.mid,
            cDark: pal.dark,
          };
          VFX_ATOMS_10000.push(atom);
          if (p < 10 && m === 0) VFX_ATOMS_1000.push(atom);
          VFX_ATOM_BY_ID[id] = atom;
          VFX_ATOM_BY_KEY[key] = atom;
          if (m === 0) VFX_ATOM_BY_KEY[baseKey] = atom;
        }
      }
    }
  }

  function _clampIdx(val, max) {
    const n = Number(val);
    if (Number.isNaN(n) || n <= 0) return 0;
    if (n >= max) return max;
    return Math.trunc(n);
  }

  function vfxAtomId(familyIdx, variantIdx, paletteIdx, modIdx = 0) {
    const f = _clampIdx(familyIdx, 9);
    const v = _clampIdx(variantIdx, 9);
    const p = _clampIdx(paletteIdx, 19);
    const m = _clampIdx(modIdx, 4);
    return f * 1000 + v * 100 + p * 5 + m + 1;
  }

  root.VFX_PALETTES = VFX_PALETTES;
  root.VFX_ATOM_MODIFIERS = VFX_ATOM_MODIFIERS;
  root.VFX_ATOM_FAMILIES = VFX_ATOM_FAMILIES;
  root.VFX_ATOMS_10000 = VFX_ATOMS_10000;
  root.VFX_ATOMS_1000 = VFX_ATOMS_1000;
  root.VFX_ATOM_BY_ID = VFX_ATOM_BY_ID;
  root.VFX_ATOM_BY_KEY = VFX_ATOM_BY_KEY;
  root.vfxAtomId = vfxAtomId;
})(typeof window !== "undefined" ? window : globalThis);
