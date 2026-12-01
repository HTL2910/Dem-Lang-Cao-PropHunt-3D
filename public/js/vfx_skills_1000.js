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
      castMs: 820,
      impactDelayMs: 310,
      scale: 0.92,
      castAnims: ["CastSlash", "CastThrust", "CastSlash", "CastDash"],
      moveTypes: ["lunge", "none", "lunge", "dash_through"],
      targetLoc: "target",
    },
    {
      slot: "W",
      key: "mobility",
      label: "W · Đột Kích / Di Chuyển",
      short: "W · Đột Kích",
      baseCdMs: 2800,
      castMs: 920,
      impactDelayMs: 340,
      scale: 1.02,
      castAnims: ["CastDash", "CastSpin", "CastThrust", "CastDash"],
      moveTypes: ["dash_through", "lunge", "dash_through", "backstep"],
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
      castAnims: ["CastBarrier", "CastNova", "CastSummon", "CastSpin"],
      moveTypes: ["none", "backstep", "none", "lunge"],
      targetLoc: "self",
    },
    {
      slot: "R",
      key: "signature",
      label: "R · Tuyệt Kỹ Xung Kích",
      short: "R · Tuyệt Kỹ",
      baseCdMs: 6400,
      castMs: 1200,
      impactDelayMs: 520,
      scale: 1.18,
      castAnims: ["CastBeam", "CastSlam", "CastSummon", "CastNova"],
      moveTypes: ["none", "leap_slam", "lunge", "backstep"],
      targetLoc: "target",
    },
    {
      slot: "F",
      key: "ultimate",
      label: "F · Tối Thượng Đại Chiêu",
      short: "F · Tối Thượng",
      baseCdMs: 9500,
      castMs: 1620,
      impactDelayMs: 920,
      scale: 1.32,
      castAnims: ["CastUltimate", "CastUltimate", "CastSlam", "CastSummon"],
      moveTypes: ["ascend", "leap_slam", "ascend", "dash_through"],
      targetLoc: "target",
    },
  ];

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

  // 20 evocative Rank / Aspect suffixes so each (Class, Slot, Index 0..19) yields a unique Vietnamese name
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

  const VFX_SKILLS_1000 = [];
  const VFX_SKILL_BY_ID = Object.create(null);
  const VFX_SKILL_BY_KEY = Object.create(null);
  const VFX_SKILL_LOADOUTS = Object.create(null);

  const usedKeys = new Set();
  const usedNames = new Set();
  const usedSigs = new Set();

  let skillId = 0;

  for (let cIdx = 0; cIdx < VFX_SKILL_CLASSES.length; cIdx++) {
    const cls = VFX_SKILL_CLASSES[cIdx];
    const catPresets = CAT_PRESET_IDS[cls.cat] || [1, 2, 3];
    VFX_SKILL_LOADOUTS[cls.id] = [];

    for (let sIdx = 0; sIdx < VFX_SKILL_SLOTS.length; sIdx++) {
      const slotSpec = VFX_SKILL_SLOTS[sIdx];
      const stems = cls.stems[slotSpec.slot];

      for (let vIdx = 0; vIdx < 20; vIdx++) {
        skillId += 1;
        const code = "#S" + String(skillId).padStart(4, "0");
        const rank = VARIANT_RANKS[vIdx];
        const stem = stems[vIdx % stems.length];
        const name = stem + " · " + rank[1] + " (" + cls.short + " " + slotSpec.slot + ")";
        const key =
          cls.id + "_" + slotSpec.slot.toLowerCase() + "_" + String(vIdx + 1).padStart(2, "0") + "_" + rank[0];

        if (usedKeys.has(key) || usedNames.has(name)) {
          throw new Error("Duplicate skill key/name: " + key + " / " + name);
        }

        const tier = Math.min(5, Math.max(1, Math.round((rank[2] + (sIdx === 4 ? 5 : sIdx + 1)) * 0.5)));
        const palIdx = cls.palettes[(vIdx + sIdx) % cls.palettes.length];
        const pal = PALETTES[palIdx] || { core: 0xfff3b0, mid: cls.accent || 0x4df3d8, label: cls.short };

        // Deterministic collision-free atom & preset assignment
        const chargeF = cls.chargeFamilies[(vIdx + sIdx) % cls.chargeFamilies.length];
        const chargeV = (vIdx * 3 + sIdx * 2 + cIdx) % 10;
        const chargeM = vIdx % 5;
        const chargeAtom = atomIdFn(chargeF, chargeV, palIdx, chargeM);

        const impactF = cls.impactFamilies[(vIdx + sIdx * 2) % cls.impactFamilies.length];
        const impactV = (vIdx * 7 + sIdx * 3 + cIdx + 1) % 10;
        const impactM = (vIdx + 2) % 5;
        let impactAtom = atomIdFn(impactF, impactV, palIdx, impactM);
        if (impactAtom === chargeAtom) {
          impactAtom = atomIdFn(impactF, (impactV + 1) % 10, palIdx, (impactM + 1) % 5);
        }

        const hasFinisher = sIdx >= 3 || vIdx % 3 === 2;
        const finF = cls.impactFamilies[(vIdx + 1) % cls.impactFamilies.length];
        const finV = (vIdx * 5 + sIdx + 4) % 10;
        const finisherAtom = hasFinisher
          ? atomIdFn(finF, finV, cls.palettes[(vIdx + 1) % cls.palettes.length], (vIdx + 3) % 5)
          : 0;

        // Cycle cleanly across real VFX_CATALOG presets matching the class realm
        const usePreset = vIdx % 2 === 1 || sIdx >= 3;
        const presetId = usePreset
          ? catPresets[(vIdx * 13 + sIdx * 31 + cIdx * 7) % catPresets.length]
          : 0;

        const castAnim = slotSpec.castAnims[(vIdx + cIdx) % slotSpec.castAnims.length];
        const moveType = slotSpec.moveTypes[(vIdx + cIdx) % slotSpec.moveTypes.length];
        const moveDist =
          moveType === "dash_through"
            ? 3.8
            : moveType === "lunge"
            ? 1.55
            : moveType === "leap_slam"
            ? 2.2
            : moveType === "ascend"
            ? 0.75
            : moveType === "backstep"
            ? 1.15
            : 0.0;

        const targetReaction = cls.reactions[(vIdx + sIdx) % cls.reactions.length];
        const castMs = slotSpec.castMs + (vIdx % 3) * 60;
        const impactDelayMs = Math.min(castMs - 140, slotSpec.impactDelayMs + (vIdx % 4) * 35);
        const cooldownMs = slotSpec.baseCdMs + (vIdx % 5) * 250;

        const sig = [castAnim, moveType, chargeAtom, impactAtom, presetId, finisherAtom, targetReaction].join("|");
        if (usedSigs.has(sig)) {
          throw new Error("Duplicate skill signature at " + code + ": " + sig);
        }

        const chAtomObj = ATOM_BY_ID[chargeAtom];
        const impAtomObj = ATOM_BY_ID[impactAtom];
        const desc =
          "[" +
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
          shortName: stem + " (" + rank[1] + ")",
          classId: cls.id,
          classIdx: cIdx,
          classLabel: cls.label,
          classShort: cls.short,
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
          scale: +(slotSpec.scale + tier * 0.04).toFixed(2),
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
        VFX_SKILLS_1000.push(skill);
        VFX_SKILL_BY_ID[skill.id] = skill;
        VFX_SKILL_BY_KEY[skill.key] = skill;
        VFX_SKILL_BY_KEY[skill.code] = skill;
      }
    }

    // Build 20 ready-to-play 5-skill [Q,W,E,R,F] loadouts for each Hero Class
    const baseOffset = cIdx * 100;
    for (let l = 0; l < 20; l++) {
      VFX_SKILL_LOADOUTS[cls.id].push({
        Q: VFX_SKILLS_1000[baseOffset + l].id,
        W: VFX_SKILLS_1000[baseOffset + 20 + l].id,
        E: VFX_SKILLS_1000[baseOffset + 40 + l].id,
        R: VFX_SKILLS_1000[baseOffset + 60 + l].id,
        F: VFX_SKILLS_1000[baseOffset + 80 + l].id,
      });
    }
  }

  root.VFX_SKILL_SLOTS = VFX_SKILL_SLOTS;
  root.VFX_SKILL_CLASSES = VFX_SKILL_CLASSES;
  root.VFX_SKILLS_1000 = VFX_SKILLS_1000;
  root.VFX_SKILL_BY_ID = VFX_SKILL_BY_ID;
  root.VFX_SKILL_BY_KEY = VFX_SKILL_BY_KEY;
  root.VFX_SKILL_LOADOUTS = VFX_SKILL_LOADOUTS;
})(typeof window !== "undefined" ? window : globalThis);
