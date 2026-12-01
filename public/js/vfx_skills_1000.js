(function (root) {
  "use strict";

  const PALETTES = root.VFX_PALETTES || [];
  const CATALOG = root.VFX_CATALOG || [];
  const ATOM_BY_ID = root.VFX_ATOM_BY_ID || {};
  const atomIdFn =
    typeof root.vfxAtomId === "function"
      ? root.vfxAtomId
      : function (f, v, p, m) {
          return Math.max(1, Math.min(10000, f * 1000 + v * 100 + p * 5 + (m || 0) + 1));
        };

  // Build fast lookup of real Master VFX IDs (1..3000) grouped by category
  const CAT_PRESET_IDS = Object.create(null);
  for (let i = 0; i < CATALOG.length; i++) {
    const it = CATALOG[i];
    if (!CAT_PRESET_IDS[it.cat]) CAT_PRESET_IDS[it.cat] = [];
    CAT_PRESET_IDS[it.cat].push(it.id);
  }

  const VFX_SKILL_SLOTS = [
    {
      slot: "Q",
      key: "primary",
      label: "Q · Chiêu Khởi Công",
      short: "Q · Đánh Chính",
      baseCdMs: 1400,
      castMs: 860,
      impactDelayMs: 320,
      scale: 0.92,
      castAnims: ["CastSlash", "CastThrust", "CastBlinkStrike", "CastRisingDragon"],
      moveTypes: ["lunge", "lunge", "blink_behind", "rising_spiral"],
      targetLoc: "target",
    },
    {
      slot: "W",
      key: "mobility",
      label: "W · Đột Kích / Di Chuyển",
      short: "W · Đột Kích",
      baseCdMs: 2800,
      castMs: 1120,
      impactDelayMs: 520,
      scale: 1.02,
      castAnims: ["CastZigZagDash", "CastDash", "CastBlinkStrike", "CastSpin"],
      moveTypes: ["zigzag_dash", "dash_through", "blink_behind", "lunge"],
      targetLoc: "caster_to_target",
    },
    {
      slot: "E",
      key: "control",
      label: "E · Hộ Thể / Khống Chế",
      short: "E · Hộ Thể",
      baseCdMs: 4200,
      castMs: 1080,
      impactDelayMs: 380,
      scale: 1.08,
      castAnims: ["CastBarrier", "CastNova", "CastSummon", "CastRisingDragon"],
      moveTypes: ["none", "backstep", "none", "rising_spiral"],
      targetLoc: "self",
    },
    {
      slot: "R",
      key: "signature",
      label: "R · Tuyệt Kỹ Xung Kích",
      short: "R · Tuyệt Kỹ",
      baseCdMs: 6400,
      castMs: 1320,
      impactDelayMs: 680,
      scale: 1.18,
      castAnims: ["CastSkyPlunge", "CastBeam", "CastAirCombo", "CastSlam"],
      moveTypes: ["sky_plunge", "none", "air_combo", "leap_slam"],
      targetLoc: "target",
    },
    {
      slot: "F",
      key: "ultimate",
      label: "F · Tối Thượng Đại Chiêu",
      short: "F · Tối Thượng",
      baseCdMs: 9500,
      castMs: 1580,
      impactDelayMs: 880,
      scale: 1.32,
      castAnims: ["CastUltimate", "CastSkyPlunge", "CastMeteorBarrage", "CastAirCombo"],
      moveTypes: ["ascend", "sky_plunge", "omni_barrage", "air_combo"],
      targetLoc: "target",
    },
  ];

  const ANIM_DEFAULT_MOVE = {
    CastSlash: "lunge",
    CastSpin: "lunge",
    CastThrust: "lunge",
    CastSlam: "leap_slam",
    CastBeam: "none",
    CastSummon: "none",
    CastNova: "backstep",
    CastBarrier: "none",
    CastDash: "dash_through",
    CastUltimate: "ascend",
    CastZigZagDash: "zigzag_dash",
    CastSkyPlunge: "sky_plunge",
    CastAirCombo: "air_combo",
    CastBlinkStrike: "blink_behind",
    CastRisingDragon: "rising_spiral",
    CastMeteorBarrage: "omni_barrage",
  };

  function pickSemanticAnim(stem, slotSpec, vIdx, cIdx, aIdx, asp) {
    const s = slotSpec.slot;
    const pool = slotSpec.castAnims;
    const idx = (vIdx + cIdx + asp.animShift) % pool.length;
    if ((aIdx + vIdx) % 3 === 0) {
      if (stem.indexOf("Giáng") !== -1 || stem.indexOf("Cắm") !== -1 || stem.indexOf("Thiên Thạch") !== -1 || stem.indexOf("Trọng Kiếm") !== -1) {
        return s === "Q" ? "CastSlam" : "CastSkyPlunge";
      }
      if (stem.indexOf("Lướt") !== -1 || stem.indexOf("Thuấn") !== -1 || stem.indexOf("Bộ") !== -1 || stem.indexOf("Ảnh") !== -1) {
        return vIdx % 2 === 0 ? "CastZigZagDash" : "CastBlinkStrike";
      }
      if (stem.indexOf("Long") !== -1 || stem.indexOf("Rồng") !== -1 || stem.indexOf("Thăng") !== -1 || stem.indexOf("Lốc") !== -1 || stem.indexOf("Vòi") !== -1) {
        return "CastRisingDragon";
      }
      if (stem.indexOf("Vạn") !== -1 || stem.indexOf("Liên") !== -1 || stem.indexOf("Loạn") !== -1 || stem.indexOf("Cửu") !== -1) {
        return s === "Q" || s === "W" ? "CastAirCombo" : "CastMeteorBarrage";
      }
      if (stem.indexOf("Tia") !== -1 || stem.indexOf("Pháo") !== -1 || stem.indexOf("Trụ") !== -1 || stem.indexOf("Phun") !== -1 || stem.indexOf("Xạ") !== -1 || stem.indexOf("Hố Đen") !== -1) {
        return "CastBeam";
      }
    }
    return pool[idx];
  }

  // 10 Hero Classes with distinct palettes, weapon styles, atom affinities, and Master VFX categories
  const VFX_SKILL_CLASSES = [
    {
      id: "pyromancer",
      idx: 0,
      label: "🔥 Hỏa Đế Chiến Thần",
      short: "Hỏa Đế",
      cat: "fire",
      color: "#ff7340",
      palettes: [0, 9, 10, 15],
      chargeFamilies: [2, 3, 7, 9],
      impactFamilies: [0, 4, 8, 5],
      reactions: ["burn", "knockback", "burn", "stagger"],
      stems: {
        Q: ["Hỏa Trảm", "Xích Viêm Kiếm", "Thương Lửa", "Liệt Diễm Phá", "Tàn Tro Kích"],
        W: ["Viêm Ảnh Đột", "Hỏa Bộc Xung", "Lưu Tinh Bộ", "Lốc Lửa Vòng", "Nhiệt Huyết Trảm"],
        E: ["Hỏa Thuẫn Giới", "Bùng Nổ Tro Tàn", "Địa Ngục Trận", "Lò Bát Quái", "Vòng Lửa Thiêu"],
        R: ["Hỏa Long Phun", "Thiên Thạch Giáng", "Nhật Thực Viêm", "Quang Trụ Nham", "Phượng Hoàng Xung"],
        F: ["Siêu Tân Tinh Viêm", "Hỏa Ngục Vạn Kiếm", "Tận Thế Dung Nham", "Thái Dương Phán Quyết", "Đại Hồng Liên"],
      },
    },
    {
      id: "cryomancer",
      idx: 1,
      label: "❄️ Băng Hồn Kiếm Sĩ",
      short: "Băng Kiếm",
      cat: "ice",
      color: "#6ee7ff",
      palettes: [1, 11, 17, 18],
      chargeFamilies: [2, 3, 9, 5],
      impactFamilies: [5, 0, 1, 4],
      reactions: ["freeze", "freeze", "stagger", "knockback"],
      stems: {
        Q: ["Sương Kiếm Trảm", "Hàn Băng Thứ", "Mũi Băng Xuyên", "Băng Tuyết Khí", "Lạnh Giá Chém"],
        W: ["Băng Ảnh Lướt", "Tuyết Lốc Xoáy", "Trượt Băng Kích", "Hàn Phong Bộ", "Tinh Thể Vòng"],
        E: ["Kính Băng Thuẫn", "Mạn Đà La Tuyết", "Tường Băng Thạch", "Sương Mù Giam", "Vòng Pha Lê"],
        R: ["Thương Băng Khổng Lồ", "Cột Băng Ngược", "Mưa Đá Băng", "Hàn Long Xạ", "Vỡ Kết Giới"],
        F: ["Kỷ Băng Hà Tuyệt Đối", "Vạn Kiếm Hàn Băng", "Bão Tuyết Tận Thế", "Đóng Băng Thời Không", "Ngọc Băng Thiên Cung"],
      },
    },
    {
      id: "stormblade",
      idx: 2,
      label: "⚡ Lôi Thần Đao Khách",
      short: "Lôi Đao",
      cat: "lightning",
      color: "#ffd84d",
      palettes: [2, 12, 10, 18],
      chargeFamilies: [6, 3, 7, 2],
      impactFamilies: [6, 0, 4, 7],
      reactions: ["shock", "shock", "stagger", "knockback"],
      stems: {
        Q: ["Tia Chớp Trảm", "Lôi Kiếm Chích", "Hồ Quang Đao", "Tĩnh Điện Kích", "Lôi Ảnh Cắt"],
        W: ["Thuấn Di Thiên Lôi", "Lôi Xoáy Trảm", "Điện Quang Bộ", "Xung Điện Vọt", "Bão Sét Lướt"],
        E: ["Lồng Tĩnh Điện", "Vòng Tesla Hộ", "Mạng Nhện Sét", "Từ Trường Khiên", "Tụ Lôi Ấn"],
        R: ["Tia Xạ Cao Áp", "Thiên Lôi Giáng", "Xích Sét Liên Hoàn", "Lôi Trụ Phá", "Quần Lôi Nổ"],
        F: ["Thần Phạt Cửu Tiêu", "Thiên Lôi Diệt Thế", "Bão Điện Plasma", "Vạn Sét Tụ Đỉnh", "Lôi Đế Hàng Lâm"],
      },
    },
    {
      id: "arcanist",
      idx: 3,
      label: "🔮 Ma Đạo Học Giả",
      short: "Ma Đạo",
      cat: "arcane",
      color: "#b388ff",
      palettes: [3, 13, 8, 11],
      chargeFamilies: [2, 3, 7, 9],
      impactFamilies: [2, 4, 3, 1],
      reactions: ["stagger", "void", "wind", "shock"],
      stems: {
        Q: ["Bí Pháp Tiễn", "Tinh Tú Trảm", "Phù Văn Kích", "Ảo Ảnh Xuyên", "Ma Lực Bộc"],
        W: ["Dịch Chuyển Thời Không", "Xoáy Phép Vòng", "Tinh Vân Bộ", "Bánh Răng Lướt", "Ảo Thuật Vọt"],
        E: ["Lục Mang Hộ Thuẫn", "Trận Đồ Thời Gian", "Phong Ấn Ma Pháp", "Vòng Kết Giới", "Thiên Cầu Hộ"],
        R: ["Pháo Quỹ Đạo Bí", "Trụ Ma Pháp Kép", "Mưa Cổ Ngữ", "Tinh Vân Nổ", "Quần Tinh Xạ"],
        F: ["Đại Trận Cấm Chú", "Thiên Hà Sụp Đổ", "Đồng Hồ Vạn Kiếp", "Bí Thuật Tối Thượng", "Mở Cổng Tinh Tú"],
      },
    },
    {
      id: "voidwalker",
      idx: 4,
      label: "🌑 Hư Không Sát Thủ",
      short: "Hư Không",
      cat: "void",
      color: "#9c4dff",
      palettes: [4, 14, 13, 18],
      chargeFamilies: [8, 2, 7, 3],
      impactFamilies: [4, 8, 0, 6],
      reactions: ["void", "void", "stagger", "knockback"],
      stems: {
        Q: ["Mực Đen Trảm", "Ám Ảnh Thứ", "Vết Cắt Hư Vô", "Xúc Tu Kích", "Tối Đêm Cắt"],
        W: ["Ẩn Thân Hư Không", "Bóng Tối Xuyên", "Xoáy Hút Vọt", "Nhật Thực Bộ", "Vũ Điệu Bóng"],
        E: ["Lồng Bóng Tối", "Hút Lực Co Tâm", "Màn Sương Hắc Diện", "Thiên Nhãn Ấn", "Khiên Hư Vô"],
        R: ["Hố Đen Nuốt Chửng", "Tia Mực Hư Không", "Nổ Nhật Thực", "Bia Đá Ám Giới", "Vực Thẳm Cuộn"],
        F: ["Hư Không Diệt Tuyệt", "Khai Môn Vực Thẳm", "Nhật Thực Toàn Phần", "Vạn Ám Phán Quyết", "Nuốt Chửng Thực Tại"],
      },
    },
    {
      id: "paladin",
      idx: 5,
      label: "☀️ Thánh Quang Kỵ Sĩ",
      short: "Thánh Quang",
      cat: "holy",
      color: "#ffe58f",
      palettes: [5, 15, 12, 18],
      chargeFamilies: [3, 2, 9, 1],
      impactFamilies: [1, 3, 4, 2],
      reactions: ["bless", "knockback", "stagger", "bless"],
      stems: {
        Q: ["Thánh Kiếm Trảm", "Quang Minh Thứ", "Chính Nghĩa Kích", "Thiên Sứ Đao", "Hào Quang Cắt"],
        W: ["Quang Tốc Xung Phong", "Thánh Quang Vòng", "Thiên Giới Bộ", "Cánh Sáng Vọt", "Thẩm Phán Xuyên"],
        E: ["Thánh Thuẫn Aegis", "Vòng Thánh Quang", "Vương Miện Hộ Thể", "Hoa Sen Tịnh Hóa", "Phước Lành Giới"],
        R: ["Đại Thánh Kiếm Cắm", "Trụ Ánh Sáng Trời", "Quang Cầu Phán Quyết", "Loạt Giáo Thiên Đàng", "Nổ Bình Minh"],
        F: ["Thánh Phạt Thiên Sứ", "Hào Quang Vạn Kiếm", "Thiên Đường Giáng Thế", "Bình Minh Vĩnh Hằng", "Thẩm Phán Tối Cao"],
      },
    },
    {
      id: "druid",
      idx: 6,
      label: "🌿 Thiên Nhiên Linh Sư",
      short: "Thiên Nhiên",
      cat: "nature",
      color: "#52f78c",
      palettes: [6, 16, 7, 17],
      chargeFamilies: [9, 7, 2, 4],
      impactFamilies: [5, 4, 9, 7],
      reactions: ["wind", "bless", "knockback", "stagger"],
      stems: {
        Q: ["Gai Rừng Trảm", "Lá Bay Xé Gió", "Mầm Xanh Kích", "Cuồng Phong Cắt", "Linh Mộc Thứ"],
        W: ["Gió Lốc Lướt", "Đom Đóm Bộ", "Cánh Hoa Xoay", "Rễ Cây Vọt", "Bão Lá Vòng"],
        E: ["Đài Hoa Sen Hộ", "Trận Đồ Cổ Thụ", "Vòng Rừng Rậm", "Sương Linh Hồn", "Khiên Lục Bảo"],
        R: ["Vòi Rồng Cổ Đại", "Gai Rừng Trồi Dậy", "Mưa Cánh Hoa", "Động Đất Tự Nhiên", "Linh Lực Bộc"],
        F: ["Thịnh Nộ Tự Nhiên", "Cơn Thịnh Bão Xanh", "Thức Tỉnh Thế Giới Thụ", "Vạn Hoa Loạn Vũ", "Linh Hồn Đại Ngàn"],
      },
    },
    {
      id: "tidecaller",
      idx: 7,
      label: "💧 Hải Thần Ngự Thủy",
      short: "Hải Thần",
      cat: "water",
      color: "#4df3d8",
      palettes: [17, 14, 1, 10],
      chargeFamilies: [4, 7, 3, 9],
      impactFamilies: [4, 7, 3, 5],
      reactions: ["knockback", "wind", "freeze", "stagger"],
      stems: {
        Q: ["Thủy Đao Trảm", "Sóng Xung Kích", "Dòng Chảy Xuyên", "Bọt Biển Cắt", "Hải Triều Chém"],
        W: ["Sóng Thần Lướt", "Xoáy Nước Vòng", "Rắn Biển Vọt", "Ngự Thủy Bộ", "Thác Đổ Xuyên"],
        E: ["Vòng Sóng Đồng Tâm", "Bong Bóng Thủy Cầu", "Màn Mưa Rào Hộ", "Thủy Kính Thuẫn", "Xoáy Ngầm Ấn"],
        R: ["Sóng Thủy Triều Cuộn", "Mạch Phun Đại Dương", "Thủy Long Xạ", "Lốc Xoáy Biển Sâu", "Sóng Thần Dâng"],
        F: ["Đại Hồng Thủy", "Hải Thần Tam Xoa Kích", "Thiên Hải Hợp Nhất", "Cuồng Lưu Tận Thế", "Đỉnh Triều Tuyệt Đối"],
      },
    },
    {
      id: "blademaster",
      idx: 8,
      label: "⚔️ Vô Song Kiếm Tôn",
      short: "Kiếm Tôn",
      cat: "combat",
      color: "#ff5e7e",
      palettes: [9, 18, 0, 12],
      chargeFamilies: [0, 7, 9, 8],
      impactFamilies: [0, 1, 8, 9],
      reactions: ["knockback", "stagger", "knockback", "shock"],
      stems: {
        Q: ["Nhất Kích Đoạt Mệnh", "Hoành Tảo Thiên Quân", "Xuyên Tâm Thứ", "Nguyệt Đao Trảm", "Bá Vương Kích"],
        W: ["Tật Phong Bộ Trảm", "Toàn Phong 360°", "Lưu Ảnh Xuyên", "Hồi Bộ Kiếm", "Chém Lướt Sấm"],
        E: ["Kiếm Khí Hộ Thể", "Lồng Kiếm Phán Quyết", "Phản Đòn Thiết Giáp", "Thế Thủ Vô Song", "Chấn Động Sân"],
        R: ["Thiên Không Tà Trảm", "Tam Liên Rẽ Quạt", "Chấn Địa Trọng Kiếm", "Mưa Tia Lửa Hàn", "Song Thương Giao"],
        F: ["Vạn Kiếm Quy Tông", "Cửu Liên Trảm Tuyệt", "Phá Thiên Nhất Kiếm", "Thiên Hạ Vô Địch", "Kiếm Vực Diệt Thần"],
      },
    },
    {
      id: "kitsune",
      idx: 9,
      label: "🦊 Hồ Ly Thôn Làng Cáo",
      short: "Làng Cáo",
      cat: "prophunt",
      color: "#ffb84d",
      palettes: [8, 7, 19, 13],
      chargeFamilies: [7, 2, 9, 4],
      impactFamilies: [4, 7, 2, 1],
      reactions: ["burn", "wind", "stagger", "bless"],
      stems: {
        Q: ["Hồ Hỏa Trảm", "Phi Tiêu Làng Cáo", "Đuôi Cáo Quất", "Linh Ảnh Thứ", "Anh Đào Cắt"],
        W: ["Thuấn Ảnh Hồ Ly", "Vũ Điệu Cửu Vĩ", "Linh Hỏa Bộ", "Biến Ảo Lướt", "Sao Chổi Vòng"],
        E: ["Phong Ấn Đền Cáo", "Vòng Quét Sonar", "Mưa Cánh Hoa Cáo", "Ảo Ảnh Thuẫn", "Chuông Đền Hộ"],
        R: ["Cửu Vĩ Hồ Hỏa", "Rồng Lửa Làng Cáo", "Pháo Hoa Lễ Hội", "Đền Thờ Khai Ấn", "Mưa Phi Tiêu Xoắn"],
        F: ["Cửu Vĩ Hàng Lâm", "Lễ Hội Bách Quỷ", "Ngàn Đèn Lồng Tối Thượng", "Đại Phong Ấn Làng Cáo", "Hồ Tiên Tối Cổ"],
      },
    },
  ];

  // 10 Mastery Aspects × 1,000 base Class/Slot/Rank skills = 10,000 Unique Skills (#S00001..#S10000)
  const VFX_SKILL_ASPECTS = [
    { idx: 0, id: "origin",    label: "💠 Bản Nguyên (Origin · 1–1K)", short: "Bản Nguyên", palShift: 0,  modShift: 0, animShift: 0, moveShift: 0, reactShift: 0, scaleBoost: 0.00, cdMult: 1.00 },
    { idx: 1, id: "astral",    label: "🌌 Tinh Tú (Astral · 1K–2K)",    short: "Tinh Tú",    palShift: 2,  modShift: 3, animShift: 1, moveShift: 1, reactShift: 1, scaleBoost: 0.04, cdMult: 0.96 },
    { idx: 2, id: "abyss",     label: "🕳️ Vực Thẳm (Abyss · 2K–3K)",     short: "Vực Thẳm",   palShift: 4,  modShift: 4, animShift: 2, moveShift: 2, reactShift: 2, scaleBoost: 0.07, cdMult: 1.04 },
    { idx: 3, id: "tempest",   label: "🌪️ Cuồng Bão (Tempest · 3K–4K)",  short: "Cuồng Bão",  palShift: 6,  modShift: 1, animShift: 3, moveShift: 3, reactShift: 3, scaleBoost: 0.05, cdMult: 0.90 },
    { idx: 4, id: "titan",     label: "🛡️ Cự Thần (Titan · 4K–5K)",     short: "Cự Thần",    palShift: 9,  modShift: 1, animShift: 2, moveShift: 1, reactShift: 1, scaleBoost: 0.14, cdMult: 1.10 },
    { idx: 5, id: "phantom",   label: "👻 Huyễn Ảnh (Phantom · 5K–6K)",  short: "Huyễn Ảnh",  palShift: 11, modShift: 2, animShift: 1, moveShift: 2, reactShift: 2, scaleBoost: 0.02, cdMult: 0.85 },
    { idx: 6, id: "celestial", label: "👑 Thiên Giới (Celestial · 6K–7K)",short: "Thiên Giới", palShift: 13, modShift: 3, animShift: 3, moveShift: 1, reactShift: 3, scaleBoost: 0.09, cdMult: 1.02 },
    { idx: 7, id: "crimson",   label: "🩸 Huyết Sát (Crimson · 7K–8K)",  short: "Huyết Sát",  palShift: 15, modShift: 4, animShift: 2, moveShift: 3, reactShift: 0, scaleBoost: 0.08, cdMult: 0.92 },
    { idx: 8, id: "glacier",   label: "🧊 Vĩnh Băng (Glacier · 8K–9K)",  short: "Vĩnh Băng",  palShift: 17, modShift: 2, animShift: 1, moveShift: 2, reactShift: 1, scaleBoost: 0.06, cdMult: 1.05 },
    { idx: 9, id: "omega",     label: "♾️ Vô Cực Omega (Omega · 9K–10K)",short: "Omega",      palShift: 19, modShift: 4, animShift: 3, moveShift: 1, reactShift: 2, scaleBoost: 0.16, cdMult: 0.82 },
  ];

  // 20 evocative Rank suffixes per (Aspect, Class, Slot)
  const VARIANT_RANKS = [
    ["so_cap", "Sơ Cấp", 1],
    ["nhap_mon", "Nhập Môn", 1],
    ["tinh_anh", "Tinh Anh", 2],
    ["cuong_hoa", "Cường Hóa", 2],
    ["lien_hoan", "Liên Hoàn", 2],
    ["xuyen_giap", "Xuyên Giáp", 2],
    ["phan_than", "Phân Thân", 3],
    ["cuong_no", "Cuồng Nộ", 3],
    ["bat_tuyet", "Bất Tuyệt", 3],
    ["huyen_ao", "Huyền Ảo", 3],
    ["cuu_trung", "Cửu Trùng", 4],
    ["vo_cuc", "Vô Cực", 4],
    ["chan_dong", "Chấn Động", 4],
    ["hoan_my", "Hoàn Mỹ", 4],
    ["huyet_chien", "Huyết Chiến", 4],
    ["than_vuc", "Thần Vực", 5],
    ["thai_co", "Thái Cổ", 5],
    ["huyen_thoai", "Huyền Thoại", 5],
    ["tuyet_the", "Tuyệt Thế", 5],
    ["toi_thuong", "Tối Thượng", 5],
  ];

  const VFX_SKILLS_10000 = [];
  const VFX_SKILLS_1000 = [];
  const VFX_SKILL_BY_ID = Object.create(null);
  const VFX_SKILL_BY_KEY = Object.create(null);
  const VFX_SKILL_LOADOUTS = Object.create(null);

  for (let c = 0; c < VFX_SKILL_CLASSES.length; c++) {
    VFX_SKILL_LOADOUTS[VFX_SKILL_CLASSES[c].id] = [];
  }

  const usedKeys = new Set();
  const usedNames = new Set();
  const usedSigs = new Set();

  let skillId = 0;

  for (let aIdx = 0; aIdx < VFX_SKILL_ASPECTS.length; aIdx++) {
    const asp = VFX_SKILL_ASPECTS[aIdx];

    for (let cIdx = 0; cIdx < VFX_SKILL_CLASSES.length; cIdx++) {
      const cls = VFX_SKILL_CLASSES[cIdx];
      const catPresets = CAT_PRESET_IDS[cls.cat] || [1, 2, 3];

      for (let sIdx = 0; sIdx < VFX_SKILL_SLOTS.length; sIdx++) {
        const slotSpec = VFX_SKILL_SLOTS[sIdx];
        const stems = cls.stems[slotSpec.slot];

        for (let vIdx = 0; vIdx < 20; vIdx++) {
          skillId += 1;
          const code = "#S" + String(skillId).padStart(5, "0");
          const legacyCode = skillId <= 1000 ? "#S" + String(skillId).padStart(4, "0") : null;
          const rank = VARIANT_RANKS[vIdx];
          const stem = stems[vIdx % stems.length];

          const name =
            aIdx === 0
              ? stem + " · " + rank[1] + " (" + cls.short + " " + slotSpec.slot + ")"
              : asp.short + " · " + stem + " " + rank[1] + " (" + cls.short + " " + slotSpec.slot + ")";
          const shortName = aIdx === 0 ? stem + " (" + rank[1] + ")" : asp.short + " · " + stem;
          const key =
            aIdx === 0
              ? cls.id + "_" + slotSpec.slot.toLowerCase() + "_" + String(vIdx + 1).padStart(2, "0") + "_" + rank[0]
              : asp.id + "_" + cls.id + "_" + slotSpec.slot.toLowerCase() + "_" + String(vIdx + 1).padStart(2, "0") + "_" + rank[0];

          if (usedKeys.has(key) || usedNames.has(name)) {
            throw new Error("Duplicate skill key/name: " + key + " / " + name);
          }

          const tier = Math.min(5, Math.max(1, Math.round((rank[2] + (sIdx === 4 ? 5 : sIdx + 1) + (aIdx >= 7 ? 1 : 0)) * 0.5)));
          const palBase = cls.palettes[(vIdx + sIdx) % cls.palettes.length];
          const palIdx = aIdx === 0 ? palBase : (palBase + asp.palShift + (vIdx % 2)) % 20;
          const pal = PALETTES[palIdx] || { core: 0xfff3b0, mid: cls.accent || 0x4df3d8, label: cls.short };

          const castAnim = pickSemanticAnim(stem, slotSpec, vIdx, cIdx, aIdx, asp);
          const moveType = ANIM_DEFAULT_MOVE[castAnim] || slotSpec.moveTypes[(vIdx + cIdx + asp.moveShift) % slotSpec.moveTypes.length];
          const moveDist =
            moveType === "dash_through" || moveType === "zigzag_dash"
              ? 3.8
              : moveType === "lunge"
              ? 1.55
              : moveType === "leap_slam" || moveType === "sky_plunge" || moveType === "air_combo" || moveType === "rising_spiral"
              ? 2.6
              : moveType === "blink_behind" || moveType === "omni_barrage"
              ? 3.4
              : moveType === "ascend"
              ? 0.75
              : moveType === "backstep"
              ? 1.15
              : 0.0;

          const targetReaction = cls.reactions[(vIdx + sIdx + asp.reactShift) % cls.reactions.length];
          const usePreset = aIdx > 0 || vIdx % 2 === 1 || sIdx >= 3;
          const presetId = usePreset
            ? catPresets[(vIdx * 13 + sIdx * 31 + cIdx * 7 + aIdx * 29) % catPresets.length]
            : 0;

          const chargeF = cls.chargeFamilies[(vIdx + sIdx + aIdx) % cls.chargeFamilies.length];
          const chargeV = (vIdx * 3 + sIdx * 2 + cIdx + aIdx) % 10;
          const chargeM = (vIdx + asp.modShift) % 5;
          const chargeAtom = atomIdFn(chargeF, chargeV, palIdx, chargeM);

          const impactF = cls.impactFamilies[(vIdx + sIdx * 2 + aIdx) % cls.impactFamilies.length];
          const baseImpV = (vIdx * 7 + sIdx * 3 + cIdx + 1 + aIdx * 2) % 10;
          const baseImpM = (vIdx + 2 + asp.modShift) % 5;

          const hasFinisher = aIdx >= 5 || sIdx >= 3 || vIdx % 3 === 2;
          const finF = cls.impactFamilies[(vIdx + 1 + aIdx) % cls.impactFamilies.length];
          const finPal = aIdx === 0 ? cls.palettes[(vIdx + 1) % cls.palettes.length] : (palIdx + 3) % 20;

          let impactAtom = 0;
          let finisherAtom = 0;
          let sig = "";
          for (let attempt = 0; attempt < 50; attempt++) {
            const iv = (baseImpV + attempt) % 10;
            const im = (baseImpM + Math.floor(attempt / 10)) % 5;
            impactAtom = atomIdFn(impactF, iv, palIdx, im);
            if (impactAtom === chargeAtom) {
              impactAtom = atomIdFn(impactF, (iv + 1) % 10, palIdx, (im + 1) % 5);
            }
            const fv = (vIdx * 5 + sIdx + 4 + aIdx + attempt) % 10;
            finisherAtom = hasFinisher ? atomIdFn(finF, fv, finPal, (vIdx + 3 + aIdx + attempt) % 5) : 0;
            sig = [castAnim, moveType, chargeAtom, impactAtom, presetId, finisherAtom, targetReaction].join("|");
            if (!usedSigs.has(sig)) break;
          }
          if (usedSigs.has(sig)) {
            throw new Error("Duplicate skill signature at " + code + ": " + sig);
          }

          const castMs =
            castAnim === "CastSkyPlunge" || castAnim === "CastAirCombo" || castAnim === "CastMeteorBarrage"
              ? 1420 + (vIdx % 2) * 80
              : castAnim === "CastZigZagDash" || castAnim === "CastRisingDragon"
              ? 1160 + (vIdx % 2) * 60
              : Math.max(720, slotSpec.castMs + (vIdx % 3) * 60 - (aIdx === 9 ? 60 : 0));
          const impactDelayMs =
            castAnim === "CastSkyPlunge"
              ? Math.round(castMs * 0.59)
              : castAnim === "CastAirCombo"
              ? 310
              : castAnim === "CastMeteorBarrage"
              ? 580
              : castAnim === "CastZigZagDash"
              ? 460
              : castAnim === "CastBlinkStrike"
              ? 420
              : castAnim === "CastRisingDragon"
              ? 380
              : Math.min(castMs - 140, slotSpec.impactDelayMs + (vIdx % 4) * 35);
          const cooldownMs = Math.max(950, Math.round((slotSpec.baseCdMs + (vIdx % 5) * 250) * asp.cdMult));

          const chAtomObj = ATOM_BY_ID[chargeAtom];
          const impAtomObj = ATOM_BY_ID[impactAtom];
          const desc =
            "[" +
            asp.short +
            " · " +
            castAnim.replace("Cast", "") +
            (moveType !== "none" ? " · " + moveType : "") +
            "] Tụ ấn " +
            (chAtomObj ? chAtomObj.shortName : "#" + chargeAtom) +
            " → Bùng nổ " +
            (impAtomObj ? impAtomObj.shortName : "#" + impactAtom) +
            (presetId ? " + Master #" + presetId : "") +
            " [" +
            (pal.label || cls.short) +
            "].";

          const skill = {
            id: skillId,
            code,
            key,
            name,
            shortName,
            classId: cls.id,
            classIdx: cIdx,
            classLabel: cls.label,
            classShort: cls.short,
            aspectId: asp.id,
            aspectIdx: aIdx,
            aspectLabel: asp.label,
            aspectShort: asp.short,
            cat: cls.cat,
            slot: slotSpec.slot,
            slotIdx: sIdx,
            slotLabel: slotSpec.label,
            tier,
            castAnim,
            moveType,
            moveDist,
            castMs,
            impactDelayMs,
            cooldownMs,
            scale: +(slotSpec.scale + tier * 0.04 + asp.scaleBoost).toFixed(2),
            chargeAtom,
            impactAtom,
            finisherAtom,
            presetId,
            targetReaction,
            targetLoc: moveType === "backstep" && sIdx === 2 ? "self" : slotSpec.targetLoc,
            color: cls.color,
            cCore: pal.core,
            cMid: pal.mid,
            desc,
            sig,
          };

          usedKeys.add(key);
          usedNames.add(name);
          usedSigs.add(sig);
          VFX_SKILLS_10000.push(skill);
          if (aIdx === 0) VFX_SKILLS_1000.push(skill);
          VFX_SKILL_BY_ID[skill.id] = skill;
          VFX_SKILL_BY_KEY[skill.key] = skill;
          VFX_SKILL_BY_KEY[skill.code] = skill;
          if (legacyCode) VFX_SKILL_BY_KEY[legacyCode] = skill;
        }
      }

      // 20 ready-to-play [Q,W,E,R,F] loadouts per (Aspect, Class) = 200 per class
      const baseOffset = aIdx * 1000 + cIdx * 100;
      for (let l = 0; l < 20; l++) {
        VFX_SKILL_LOADOUTS[cls.id].push({
          Q: VFX_SKILLS_10000[baseOffset + l].id,
          W: VFX_SKILLS_10000[baseOffset + 20 + l].id,
          E: VFX_SKILLS_10000[baseOffset + 40 + l].id,
          R: VFX_SKILLS_10000[baseOffset + 60 + l].id,
          F: VFX_SKILLS_10000[baseOffset + 80 + l].id,
        });
      }
    }
  }

  root.VFX_SKILL_SLOTS = VFX_SKILL_SLOTS;
  root.VFX_SKILL_CLASSES = VFX_SKILL_CLASSES;
  root.VFX_SKILL_ASPECTS = VFX_SKILL_ASPECTS;
  root.VFX_SKILLS_10000 = VFX_SKILLS_10000;
  root.VFX_SKILLS_1000 = VFX_SKILLS_1000;
  root.VFX_SKILL_BY_ID = VFX_SKILL_BY_ID;
  root.VFX_SKILL_BY_KEY = VFX_SKILL_BY_KEY;
  root.VFX_SKILL_LOADOUTS = VFX_SKILL_LOADOUTS;
})(typeof window !== "undefined" ? window : globalThis);
