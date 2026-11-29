(function () {
  "use strict";

  const THREE = window.THREE;
  const GLTFLoader = window.GLTFLoader;
  const MapData = window.MapData;

  const canvas = document.getElementById("gameCanvas");
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    stencil: false,
    powerPreference: "high-performance",
  });
  if ("outputColorSpace" in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070c1a);
  scene.fog = new THREE.FogExp2(0x080d1d, 0.022);

  const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 110);

  // Night Village Lighting (only 1 shadow caster for crisp performance)
  scene.add(new THREE.HemisphereLight(0x8fb2ff, 0x1a1e33, 1.05));
  const moonLight = new THREE.DirectionalLight(0xa8c9ff, 1.65);
  moonLight.position.set(14, 24, 12);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(1024, 1024);
  moonLight.shadow.camera.left = -24;
  moonLight.shadow.camera.right = 24;
  moonLight.shadow.camera.top = 24;
  moonLight.shadow.camera.bottom = -24;
  moonLight.shadow.camera.near = 2;
  moonLight.shadow.camera.far = 65;
  moonLight.shadow.bias = -0.0005;
  scene.add(moonLight);

  // Warm plaza lanterns
  const lanternOffsets = [
    [0, 3.2, 0],
    [-10, 2.8, -8],
    [10, 2.8, -8],
    [-10, 2.8, 9],
    [10, 2.8, 9],
  ];
  for (const [lx, ly, lz] of lanternOffsets) {
    const pt = new THREE.PointLight(0xffb464, 3.4, 18, 1.6);
    pt.position.set(lx, ly, lz);
    scene.add(pt);
  }

  // Ground + Plaza cobble ring + Boundary fence posts
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(52, 52),
    new THREE.MeshStandardMaterial({ color: 0x16221b, roughness: 0.94, metalness: 0.04 })
  );
  ground.rotation.x = -Math.PI * 0.5;
  ground.receiveShadow = true;
  scene.add(ground);

  const plaza = new THREE.Mesh(
    new THREE.CircleGeometry(6.8, 36),
    new THREE.MeshStandardMaterial({ color: 0x262938, roughness: 0.88 })
  );
  plaza.rotation.x = -Math.PI * 0.5;
  plaza.position.y = 0.01;
  plaza.receiveShadow = true;
  scene.add(plaza);

  // Perimeter boundary wall posts
  const fenceGeo = new THREE.BoxGeometry(1.1, 1.3, 0.35);
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x3b2d22, roughness: 0.9 });
  const fenceHalf = MapData.ARENA_HALF + 0.3;
  const fenceInst = new THREE.InstancedMesh(fenceGeo, fenceMat, 4 * 22);
  const dummy = new THREE.Object3D();
  let fIdx = 0;
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < 22; i++) {
      const t = -fenceHalf + (i / 21) * (fenceHalf * 2);
      if (side === 0) { dummy.position.set(t, 0.65, -fenceHalf); dummy.rotation.y = 0; }
      else if (side === 1) { dummy.position.set(t, 0.65, fenceHalf); dummy.rotation.y = 0; }
      else if (side === 2) { dummy.position.set(-fenceHalf, 0.65, t); dummy.rotation.y = Math.PI * 0.5; }
      else { dummy.position.set(fenceHalf, 0.65, t); dummy.rotation.y = Math.PI * 0.5; }
      dummy.updateMatrix();
      fenceInst.setMatrixAt(fIdx++, dummy.matrix);
    }
  }
  fenceInst.instanceMatrix.needsUpdate = true;
  scene.add(fenceInst);

  const vfx = new window.VillageVFX(scene, THREE);
  const audio = new window.VillageAudio();
  const net = new window.NetClient();

  const modelsCache = Object.create(null);
  const entityVisuals = new Map();
  const nameplatePool = new Map();
  const snapshotMap = new Map();

  const localState = {
    inMatch: false,
    phase: "LOBBY",
    youId: null,
    myRole: "hider",
    myAlive: true,
    myDisguise: "barrel",
    myLocked: false,
    pendingQuickStart: false,
    camYaw: 0,
    camPitch: 0.34,
    camDist: 4.4,
    keys: Object.create(null),
    dragging: false,
    lastX: 0,
    lastY: 0,
    jumpQueued: false,
    quality: "medium",
    lastInputSent: 0,
    stepTimer: 0,
  };

  function setQuality(q) {
    localState.quality = q;
    const rawPr = window.devicePixelRatio || 1;
    let dpr = 1.0;
    if (q === "low") {
      dpr = 1.0;
      renderer.shadowMap.enabled = false;
      moonLight.castShadow = false;
    } else if (q === "medium") {
      dpr = Math.min(rawPr, 1.25);
      renderer.shadowMap.enabled = true;
      moonLight.castShadow = true;
    } else {
      dpr = Math.min(rawPr, 1.75);
      renderer.shadowMap.enabled = true;
      moonLight.castShadow = true;
    }
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    document.querySelectorAll("[data-q]").forEach((b) => b.classList.toggle("active", b.dataset.q === q));
  }

  function normalizeModelTemplate(sceneObj, targetHeight) {
    const box = new THREE.Box3().setFromObject(sceneObj);
    const sz = new THREE.Vector3();
    box.getSize(sz);
    const scale = targetHeight / Math.max(0.01, sz.y);
    sceneObj.scale.setScalar(scale);
    sceneObj.updateMatrixWorld(true);

    const b2 = new THREE.Box3().setFromObject(sceneObj);
    const c = new THREE.Vector3();
    b2.getCenter(c);
    sceneObj.position.x -= c.x;
    sceneObj.position.z -= c.z;
    sceneObj.position.y -= b2.min.y;
    sceneObj.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    const wrap = new THREE.Group();
    wrap.userData.height = targetHeight;
    wrap.add(sceneObj);
    return wrap;
  }

  async function preloadAllAssets() {
    const loader = new GLTFLoader();
    if (window.MeshoptDecoder && loader.setMeshoptDecoder) {
      loader.setMeshoptDecoder(window.MeshoptDecoder);
    }

    const modelHeights = {
      "hunter_knight.glb": 1.65,
      "house.glb": 6.2,
      "well.glb": 2.8,
      "windmill.glb": 8.6,
      "pine.glb": 5.2,
      "bush.glb": 1.15,
    };
    for (const d of MapData.DISGUISE_TYPES) modelHeights[d.model] = d.height;

    const files = Object.keys(modelHeights);
    let done = 0;
    const badge = document.getElementById("assetLoadBadge");

    await Promise.all(
      files.map(
        (fn) =>
          new Promise((resolve, reject) => {
            loader.load(
              "/assets/models/" + fn,
              (gltf) => {
                modelsCache[fn] = normalizeModelTemplate(gltf.scene, modelHeights[fn]);
                done++;
                badge.textContent = `Đang nạp 3D: ${done}/${files.length}`;
                resolve();
              },
              undefined,
              reject
            );
          })
      )
    );

    buildStaticVillage();
    badge.textContent = `✓ Sẵn sàng (${files.length} GLBs)`;
    document.getElementById("btnQuickPlay").disabled = false;
    document.getElementById("btnCreateRoom").disabled = false;
    document.getElementById("btnJoinRoom").disabled = false;
  }

  function cloneNormalized(fn, targetHeight) {
    const base = modelsCache[fn];
    if (!base) return new THREE.Group();
    const g = base.clone(true);
    const baseH = base.userData.height || targetHeight;
    if (targetHeight && baseH) {
      const mul = targetHeight / baseH;
      if (Math.abs(mul - 1) > 0.02) g.scale.multiplyScalar(mul);
    }
    return g;
  }

  function buildStaticVillage() {
    for (const lm of MapData.LANDMARKS) {
      const m = modelsCache[lm.model].clone(true);
      m.position.set(lm.x, 0, lm.z);
      m.rotation.y = lm.rotY;
      scene.add(m);
    }
    for (const f of MapData.FOLIAGE) {
      const m = modelsCache[f.model].clone(true);
      m.position.set(f.x, 0, f.z);
      m.rotation.y = f.rotY;
      const ratio = f.height / (f.model === "pine.glb" ? 5.2 : 1.15);
      m.scale.multiplyScalar(ratio);
      scene.add(m);
    }
    for (const dp of MapData.DECO_PROPS) {
      const spec = MapData.DISGUISE_MAP[dp.type];
      if (!spec) continue;
      const m = modelsCache[spec.model].clone(true);
      m.position.set(dp.x, 0, dp.z);
      m.rotation.y = dp.rotY;
      scene.add(m);
    }
  }

  function addFeed(msg, color) {
    const box = document.getElementById("feedBox");
    const div = document.createElement("div");
    div.className = "feed-line";
    if (color) div.style.borderLeftColor = color;
    div.textContent = msg;
    box.appendChild(div);
    while (box.children.length > 5) box.removeChild(box.firstChild);
    setTimeout(() => div.remove(), 7000);
  }

  function showCenterBanner(txt, sec) {
    const el = document.getElementById("centerBanner");
    el.textContent = txt;
    el.classList.remove("hidden");
    clearTimeout(el._tid);
    el._tid = setTimeout(() => el.classList.add("hidden"), (sec || 3.5) * 1000);
  }

  function buildPlayerVisual(p) {
    const group = new THREE.Group();
    const disposables = [];
    let meshModel;
    if (p.r === "hunter") {
      meshModel = cloneNormalized("hunter_knight.glb", 1.65);
      const lanternGeo = new THREE.SphereGeometry(0.14, 12, 10);
      const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffd470 });
      const lantern = new THREE.Mesh(lanternGeo, lanternMat);
      lantern.position.set(0.42, 1.08, -0.32);
      group.add(lantern);
      disposables.push(lanternGeo, lanternMat);
    } else {
      const spec = MapData.DISGUISE_MAP[p.d] || MapData.DISGUISE_TYPES[0];
      meshModel = cloneNormalized(spec.model, spec.height);
    }
    group.add(meshModel);

    // Own player highlight ring
    if (p.id === localState.youId) {
      const ringGeo = new THREE.RingGeometry(0.5, 0.62, 24);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x52f7de, transparent: true, opacity: 0.65, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.y = 0.03;
      group.add(ring);
      disposables.push(ringGeo, ringMat);
    }

    group.position.set(p.x, p.y, p.z);
    group.rotation.y = p.ry;
    scene.add(group);

    return {
      group,
      disposables,
      role: p.r,
      disguise: p.d,
      targetPos: new THREE.Vector3(p.x, p.y, p.z),
      targetRotY: p.ry,
      alive: p.a === 1,
    };
  }

  function disposePlayerVisual(vis) {
    if (!vis) return;
    scene.remove(vis.group);
    if (vis.disposables) {
      for (const item of vis.disposables) item.dispose();
    }
  }

  function syncSnapshot(snap) {
    localState.phase = snap.phase;
    document.getElementById("hudPhase").textContent =
      snap.phase === "HIDING" ? "CHỜ ẨN THÂN" : snap.phase === "HUNTING" ? "THỢ SĂN ĐANG LÙNG" : snap.phase;
    document.getElementById("hudTimer").textContent = String(Math.ceil(snap.phaseTimer));
    document.getElementById("hudAlive").textContent = String(snap.aliveHiders);

    const seenIds = new Set();
    for (const p of snap.players) {
      seenIds.add(p.id);
      snapshotMap.set(p.id, p);

      if (p.id === localState.youId) {
        localState.myRole = p.r;
        localState.myAlive = p.a === 1;
        localState.myDisguise = p.d;
        localState.myLocked = p.lk === 1;
        updatePersonalHUD(p);
      }

      let vis = entityVisuals.get(p.id);
      const visibleInWorld = p.a === 1 && p.r !== "spectator";
      if (!vis || vis.role !== p.r || (p.r === "hider" && vis.disguise !== p.d)) {
        if (vis) disposePlayerVisual(vis);
        vis = buildPlayerVisual(p);
        entityVisuals.set(p.id, vis);
      }
      vis.group.visible = visibleInWorld;
      vis.alive = p.a === 1;
      vis.targetPos.set(p.x, p.y, p.z);
      vis.targetRotY = p.ry;
    }

    for (const [id, vis] of entityVisuals) {
      if (!seenIds.has(id)) {
        disposePlayerVisual(vis);
        entityVisuals.delete(id);
        snapshotMap.delete(id);
        const np = nameplatePool.get(id);
        if (np) { np.remove(); nameplatePool.delete(id); }
      }
    }

    if (snap.events && snap.events.length) {
      for (const ev of snap.events) handleGameEvent(ev);
    }
  }

  function handleGameEvent(ev) {
    if (ev.kind === "morph") {
      vfx.triggerMorph(ev.x, ev.y, ev.z);
      audio.play("morph", 0.4);
    } else if (ev.kind === "taunt") {
      vfx.triggerTaunt(ev.x, ev.y, ev.z);
      audio.play("taunt", 0.5);
      addFeed(`🔔 ${ev.name} vừa phát tiếng huýt sáo khiêu khích!`, "#ffd470");
    } else if (ev.kind === "attack") {
      audio.play("hit", ev.hit ? 0.65 : 0.25);
      if (ev.hit) vfx.triggerHit(ev.x, ev.y, ev.z, false);
    } else if (ev.kind === "caught") {
      vfx.triggerHit(ev.x, ev.y, ev.z, true);
      audio.play("win", 0.55);
      addFeed(`⚔️ ${ev.attackerName} đã bắt gọn ${ev.targetName}!`, "#ff6e8a");
    } else if (ev.kind === "radar") {
      vfx.triggerRadar(ev.x, ev.y, ev.z);
      audio.play("radar", 0.5);
      if (ev.id === localState.youId) {
        const msg = ev.dist >= 0
          ? `📡 Radar: Mục tiêu gần nhất cách ${ev.dist}m (hướng ${ev.dir})`
          : "📡 Radar: Không còn mục tiêu!";
        showCenterBanner(msg, 3.5);
        addFeed(msg, "#52f7de");
      }
    }
  }

  function updatePersonalHUD(p) {
    const roleEl = document.getElementById("hudRole");
    const roleCard = document.getElementById("roleCardBox");
    roleEl.textContent = p.r === "hunter" ? "⚔️ THỢ SĂN" : p.r === "spectator" ? "👻 KHÁN GIẢ" : "🎭 PHE TRỐN";
    roleEl.style.color = p.r === "hunter" ? "#ff5e7e" : p.r === "spectator" ? "#93a4ca" : "#4df3d8";
    if (roleCard) roleCard.classList.toggle("role-hunter", p.r === "hunter");

    const pct = Math.max(0, Math.min(100, (p.hp / Math.max(1, p.mhp)) * 100));
    document.getElementById("hpFill").style.width = pct + "%";
    document.getElementById("hudHpTxt").textContent = `${p.hp} / ${p.mhp}`;
    document.getElementById("hudScore").textContent = String(p.sc);

    const subEl = document.getElementById("hudSubStatus");
    if (subEl) {
      if (p.r === "hunter") {
        subEl.textContent = localState.phase === "HIDING" ? "Đang chờ hết 18s ẩn thân..." : "Cầm đèn lồng • Chém hụt -8 HP";
      } else if (p.r === "spectator") {
        subEl.textContent = "Chế độ Khán Giả • WASD bay tự do";
      } else {
        const dLabel = (MapData.DISGUISE_MAP[p.d] && MapData.DISGUISE_MAP[p.d].label) || p.d;
        subEl.textContent = `Vật thể: ${dLabel}${p.lk ? " • Đã Khóa Góc" : ""}`;
      }
    }

    const dBar = document.getElementById("disguiseBar");
    const sBar = document.getElementById("skillBar");
    const mode = (p.r === "hider" && p.a === 1) ? "hider" : p.r === "hunter" ? "hunter" : "spectator";

    if (mode === "hider") {
      dBar.classList.remove("hidden");
      dBar.querySelectorAll("[data-morph]").forEach((b) => {
        b.classList.toggle("active", b.dataset.morph === p.d);
      });
      if (sBar._mode !== "hider") {
        sBar._mode = "hider";
        sBar.innerHTML = `
          <button class="btn sm" id="btnLock">[F] Khóa Góc</button>
          <button class="btn sm gold" id="btnTaunt">[T] Huýt Sáo (+25đ)</button>
          <button class="btn sm" id="btnNearMorph">[E] Biến Giống Vật Gần</button>
        `;
        document.getElementById("btnLock").onclick = () => net.toggleLock();
        document.getElementById("btnTaunt").onclick = () => net.taunt();
        document.getElementById("btnNearMorph").onclick = morphNearestProp;
      }
      const btnLock = document.getElementById("btnLock");
      const lockTxt = `[F] ${p.lk ? "Đã Khóa Góc" : "Khóa Góc"}`;
      btnLock.classList.toggle("active", p.lk === 1);
      if (btnLock.textContent !== lockTxt) btnLock.textContent = lockTxt;

      const btnTaunt = document.getElementById("btnTaunt");
      const tauntDisabled = p.tcd > 0;
      const tauntTxt = `[T] Huýt Sáo ${tauntDisabled ? `(${p.tcd.toFixed(0)}s)` : "(+25đ)"}`;
      if (btnTaunt.disabled !== tauntDisabled) btnTaunt.disabled = tauntDisabled;
      if (btnTaunt.textContent !== tauntTxt) btnTaunt.textContent = tauntTxt;
    } else if (mode === "hunter") {
      dBar.classList.add("hidden");
      if (sBar._mode !== "hunter") {
        sBar._mode = "hunter";
        sBar.innerHTML = `
          <button class="btn sm gold" id="btnAtk">[Click / Space] Đập Đuốc Kiểm Tra</button>
          <button class="btn sm primary" id="btnRadar">[Q] Radar Đèn Lồng</button>
        `;
        document.getElementById("btnAtk").onclick = () => net.attack();
        document.getElementById("btnRadar").onclick = () => net.radar();
      }
      const btnRadar = document.getElementById("btnRadar");
      const radarDisabled = p.rcd > 0;
      const radarTxt = `[Q] Radar Đèn Lồng ${radarDisabled ? `(${p.rcd.toFixed(0)}s)` : ""}`;
      if (btnRadar.disabled !== radarDisabled) btnRadar.disabled = radarDisabled;
      if (btnRadar.textContent !== radarTxt) btnRadar.textContent = radarTxt;
    } else {
      dBar.classList.add("hidden");
      if (sBar._mode !== "spectator") {
        sBar._mode = "spectator";
        sBar.innerHTML = `<span style="font-size:12px;color:var(--muted)">Đang quan sát trận đấu (WASD bay tự do)</span>`;
      }
    }
  }

  function morphNearestProp() {
    const me = snapshotMap.get(localState.youId);
    if (!me) return;
    let bestType = MapData.DISGUISE_TYPES[0].id;
    let bestD = Infinity;
    for (const dp of MapData.DECO_PROPS) {
      const d = Math.hypot(dp.x - me.x, dp.z - me.z);
      if (d < bestD) { bestD = d; bestType = dp.type; }
    }
    net.morph(bestType);
  }

  function buildDisguiseBar() {
    const icons = {
      barrel: "🛢️",
      chest: "🧰",
      table: "🪵",
      chair: "🪑",
      anvil: "⚒️",
      fox: "🦊",
      cat: "🐱",
      mushroom: "🍄",
    };
    const dBar = document.getElementById("disguiseBar");
    dBar.innerHTML = MapData.DISGUISE_TYPES.map(
      (d, idx) =>
        `<button class="prop-slot" data-morph="${d.id}">` +
        `<span class="ps-key">[${idx + 1}]</span>` +
        `<span class="ps-icon">${icons[d.id] || "📦"}</span>` +
        `<span class="ps-name">${d.label}</span>` +
        `</button>`
    ).join("");
    dBar.addEventListener("click", (e) => {
      const b = e.target.closest("[data-morph]");
      if (b) net.morph(b.dataset.morph);
    });
  }

  // ==================== NETWORK BINDINGS ====================
  function renderRoster(info) {
    document.getElementById("joinForm").classList.add("hidden");
    document.getElementById("roomWaitBox").classList.remove("hidden");
    document.getElementById("lblRoomCode").textContent = info.code;
    document.getElementById("hudCode").textContent = info.code;
    const list = document.getElementById("rosterList");
    list.innerHTML = info.players
      .map(
        (p) =>
          `<div class="roster-chip">` +
          `<span>${p.id === info.hostId ? "👑 " : ""}${p.name}</span>` +
          `<span class="rc-ready">✓ Sẵn Sàng</span>` +
          `</div>`
      )
      .join("");
  }

  net.on("error", (m) => {
    localState.pendingQuickStart = false;
    document.getElementById("lobbyErr").textContent = m.message || "Lỗi kết nối";
  });
  net.on("joined", (m) => {
    localState.youId = m.youId;
    document.getElementById("lobbyErr").textContent = "";
    document.getElementById("hudCode").textContent = m.code;
    if (m.phase !== "LOBBY") {
      localState.pendingQuickStart = false;
      localState.inMatch = true;
      document.getElementById("lobbyScreen").classList.add("hidden");
      document.getElementById("hud").classList.remove("hidden");
    } else if (localState.pendingQuickStart) {
      localState.pendingQuickStart = false;
      if (m.hostId === m.youId) {
        net.startGame();
      }
    }
  });
  net.on("room_info", (info) => {
    document.getElementById("lobbyErr").textContent = "";
    if (info.phase === "LOBBY") renderRoster(info);
  });
  net.on("round_start", (m) => {
    localState.inMatch = true;
    document.getElementById("lobbyScreen").classList.add("hidden");
    document.getElementById("roundEndScreen").classList.add("hidden");
    document.getElementById("hud").classList.remove("hidden");
    showCenterBanner(`Hiệp ${m.roundNum}: Phe Trốn có 18s để ẩn thân!`, 3.5);
  });
  net.on("phase_change", (m) => {
    if (m.phase === "HUNTING") {
      audio.play("radar", 0.45);
      showCenterBanner("🔥 Thợ Săn đã xuất kích! Giữ yên vị trí hoặc chạy trốn!", 3.5);
    }
  });
  net.on("state", syncSnapshot);
  net.on("round_end", (m) => {
    audio.play("win", 0.55);
    document.getElementById("roundWinnerTitle").textContent = m.winner;
    document.getElementById("roundScoreList").innerHTML = m.scores
      .map((s) => `<div class="roster-chip"><strong>${s.name}</strong> (${s.role}) — ${s.score}đ</div>`)
      .join("");
    document.getElementById("roundEndScreen").classList.remove("hidden");
  });
  net.on("chat", (m) => addFeed(`💬 ${m.name}: ${m.text}`, "#a28eff"));

  // ==================== INPUT & UI CONTROLS ====================
  function bindControls() {
    buildDisguiseBar();

    const params = new URLSearchParams(window.location.search);
    if (params.get("room")) {
      document.getElementById("inpRoomCode").value = params.get("room").toUpperCase();
    }

    // Sync Stitch visual cards/pills with hidden <select> controls bidirectionally
    const selRole = document.getElementById("selPrefRole");
    const syncRoleUI = () => {
      document.querySelectorAll("[data-rolecard]").forEach((c) => {
        c.classList.toggle("active", c.dataset.rolecard === selRole.value);
      });
    };
    document.getElementById("roleCards")?.addEventListener("click", (e) => {
      const c = e.target.closest("[data-rolecard]");
      if (!c) return;
      selRole.value = c.dataset.rolecard;
      syncRoleUI();
    });
    selRole.addEventListener("change", syncRoleUI);

    const selSlots = document.getElementById("selSlots");
    const syncSlotsUI = () => {
      document.querySelectorAll("[data-slot]").forEach((b) => {
        b.classList.toggle("active", b.dataset.slot === selSlots.value);
      });
    };
    document.getElementById("slotPills")?.addEventListener("click", (e) => {
      const b = e.target.closest("[data-slot]");
      if (!b) return;
      selSlots.value = b.dataset.slot;
      syncSlotsUI();
    });
    selSlots.addEventListener("change", syncSlotsUI);

    const selBots = document.getElementById("selBots");
    const btnBots = document.getElementById("btnBotToggle");
    const lblBots = document.getElementById("lblBotToggle");
    const syncBotsUI = () => {
      const on = selBots.value === "1";
      btnBots?.classList.toggle("active", on);
      if (lblBots) lblBots.textContent = on ? "Bật — Tự điền Bot" : "Tắt — Chỉ người thật";
    };
    btnBots?.addEventListener("click", () => {
      selBots.value = selBots.value === "1" ? "0" : "1";
      syncBotsUI();
    });
    selBots.addEventListener("change", syncBotsUI);

    const readLobbyOpts = () => ({
      name: document.getElementById("inpName").value.trim() || "Cáo Đêm",
      prefRole: document.getElementById("selPrefRole").value,
      totalSlots: parseInt(document.getElementById("selSlots").value, 10),
      fillBots: document.getElementById("selBots").value === "1",
    });

    document.getElementById("btnQuickPlay").onclick = () => {
      audio.unlock();
      document.getElementById("lobbyErr").textContent = "";
      localState.pendingQuickStart = true;
      const o = readLobbyOpts();
      net.quickPlay(o.name, o.totalSlots, o.fillBots, o.prefRole).catch(() => {
        localState.pendingQuickStart = false;
      });
    };
    document.getElementById("btnCreateRoom").onclick = () => {
      audio.unlock();
      document.getElementById("lobbyErr").textContent = "";
      localState.pendingQuickStart = false;
      const o = readLobbyOpts();
      net.createRoom(o.name, o.totalSlots, o.fillBots, o.prefRole);
    };
    document.getElementById("btnJoinRoom").onclick = () => {
      audio.unlock();
      document.getElementById("lobbyErr").textContent = "";
      localState.pendingQuickStart = false;
      const o = readLobbyOpts();
      const code = document.getElementById("inpRoomCode").value.trim();
      net.joinRoom(code, o.name, o.prefRole);
    };
    document.getElementById("btnStartMatch").onclick = () => {
      audio.unlock();
      net.startGame();
    };
    document.getElementById("btnCopyInvite").onclick = () => {
      const url = window.location.origin + "/?room=" + net.roomCode;
      navigator.clipboard?.writeText(url).catch(() => {});
      document.getElementById("btnCopyInvite").textContent = "✓ Đã Copy Link";
    };

    document.getElementById("btnMute").onclick = (e) => {
      audio.setMuted(!audio.muted);
      e.target.textContent = audio.muted ? "🔇 Tắt" : "🔊 Âm";
    };
    document.getElementById("btnHelpHint").onclick = () => {
      showCenterBanner("WASD di chuyển • Chuột xoay góc • [1-8]/[E] Biến hình • [F] Khóa góc • [T] Huýt sáo • [Space/Click] Đập • [Q] Radar", 5.0);
    };

    document.querySelectorAll("[data-q]").forEach((b) => {
      b.onclick = () => setQuality(b.dataset.q);
    });

    document.getElementById("btnPointerLock").onclick = () => {
      audio.unlock();
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      else canvas.requestPointerLock?.();
    };

    const chatEl = document.getElementById("chatInput");
    chatEl.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") {
        net.sendChat(chatEl.value);
        chatEl.value = "";
        chatEl.blur();
      }
    });

    canvas.addEventListener("pointerdown", (e) => {
      audio.unlock();
      if (document.pointerLockElement === canvas && e.button === 0 && localState.myRole === "hunter") {
        net.attack();
        return;
      }
      localState.dragging = true;
      localState.lastX = e.clientX;
      localState.lastY = e.clientY;
    });
    window.addEventListener("pointerup", () => { localState.dragging = false; });
    window.addEventListener("pointermove", (e) => {
      if (document.pointerLockElement === canvas) {
        localState.camYaw -= e.movementX * 0.0032;
        localState.camPitch = Math.max(0.05, Math.min(1.15, localState.camPitch + e.movementY * 0.0028));
      } else if (localState.dragging) {
        localState.camYaw -= (e.clientX - localState.lastX) * 0.006;
        localState.camPitch = Math.max(0.05, Math.min(1.15, localState.camPitch + (e.clientY - localState.lastY) * 0.005));
        localState.lastX = e.clientX;
        localState.lastY = e.clientY;
      }
    });
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      localState.camDist = Math.max(2.2, Math.min(8.5, localState.camDist + e.deltaY * 0.004));
    }, { passive: false });

    window.addEventListener("keydown", (e) => {
      if (document.activeElement === chatEl || document.activeElement?.tagName === "INPUT") return;
      localState.keys[e.code] = true;
      if (e.code === "Space") {
        e.preventDefault();
        if (localState.myRole === "hunter") net.attack();
        else localState.jumpQueued = true;
      } else if (e.code === "KeyF") net.toggleLock();
      else if (e.code === "KeyT") net.taunt();
      else if (e.code === "KeyQ") net.radar();
      else if (e.code === "KeyE") morphNearestProp();
      else if (e.code.startsWith("Digit")) {
        const idx = parseInt(e.code.slice(5), 10) - 1;
        if (idx >= 0 && idx < MapData.DISGUISE_TYPES.length) {
          net.morph(MapData.DISGUISE_TYPES[idx].id);
        }
      }
    });
    window.addEventListener("keyup", (e) => { localState.keys[e.code] = false; });
    window.addEventListener("blur", () => {
      for (const k of Object.keys(localState.keys)) localState.keys[k] = false;
      localState.dragging = false;
      localState.jumpQueued = false;
    });

    window.addEventListener("resize", () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      setQuality(localState.quality);
    });
  }

  // ==================== NAMEPLATE PROJECTION & RENDER LOOP ====================
  const projVec = new THREE.Vector3();
  const npLayer = document.getElementById("nameplates");

  function updateNameplates() {
    for (const [id, vis] of entityVisuals) {
      const snap = snapshotMap.get(id);
      const showTag =
        localState.inMatch &&
        vis.alive &&
        snap &&
        id !== localState.youId &&
        (localState.myRole === "spectator" ||
          (localState.myRole === "hider" && snap.r === "hider") ||
          snap.r === "hunter");

      let el = nameplatePool.get(id);
      if (!showTag) {
        if (el) el.style.display = "none";
        continue;
      }
      if (!el) {
        el = document.createElement("div");
        el.className = "nameplate";
        npLayer.appendChild(el);
        nameplatePool.set(id, el);
      }

      projVec.copy(vis.group.position);
      projVec.y += snap.r === "hunter" ? 2.0 : 1.3;
      projVec.project(camera);
      if (projVec.z > 1) {
        el.style.display = "none";
        continue;
      }
      const sx = (projVec.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
      el.style.display = "block";
      el.style.left = sx + "px";
      el.style.top = sy + "px";
      el.textContent = snap.n;
      el.style.color = snap.r === "hunter" ? "#ff88a0" : "#52f7de";
    }
  }

  let prev = performance.now();
  let elapsed = 0;
  let fpsCount = 0;
  let fpsTime = 0;

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - prev) * 0.001);
    prev = now;
    elapsed += dt;

    // Send local player movement at ~20Hz when in match
    if (localState.inMatch && now - localState.lastInputSent >= 48) {
      const f = (localState.keys["KeyW"] || localState.keys["ArrowUp"] ? 1 : 0) -
                (localState.keys["KeyS"] || localState.keys["ArrowDown"] ? 1 : 0);
      const r = (localState.keys["KeyD"] || localState.keys["ArrowRight"] ? 1 : 0) -
                (localState.keys["KeyA"] || localState.keys["ArrowLeft"] ? 1 : 0);
      net.sendInput(f, r, localState.camYaw, localState.jumpQueued);
      localState.jumpQueued = false;
      localState.lastInputSent = now;
      if (Math.abs(f) + Math.abs(r) > 0 && localState.myAlive && now - localState.stepTimer > 380) {
        audio.play("step", 0.2);
        localState.stepTimer = now;
      }
    }

    // Interpolate all entities smoothly
    const lerpAlpha = 1 - Math.exp(-dt * 14);
    for (const vis of entityVisuals.values()) {
      vis.group.position.lerp(vis.targetPos, lerpAlpha);
      let diff = vis.targetRotY - vis.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      vis.group.rotation.y += diff * lerpAlpha;
    }

    // Camera follow
    const meVis = entityVisuals.get(localState.youId);
    if (localState.inMatch && meVis) {
      const p = meVis.group.position;
      const dist = localState.camDist;
      const cp = Math.cos(localState.camPitch);
      const sp = Math.sin(localState.camPitch);
      camera.position.set(
        p.x + Math.sin(localState.camYaw) * dist * cp,
        p.y + 0.9 + sp * dist,
        p.z + Math.cos(localState.camYaw) * dist * cp
      );
      camera.lookAt(p.x, p.y + 0.85, p.z);
    } else {
      // Idle scenic lobby orbit around central village well
      const ang = elapsed * 0.14;
      camera.position.set(Math.sin(ang) * 14.5, 6.2, Math.cos(ang) * 14.5);
      camera.lookAt(0, 1.4, -2.5);
    }

    vfx.update(dt, elapsed);
    renderer.render(scene, camera);
    updateNameplates();

    fpsCount++;
    fpsTime += dt;
    if (fpsTime >= 0.3) {
      document.getElementById("pFps").textContent = String(Math.round(fpsCount / fpsTime));
      document.getElementById("pPing").textContent = net.pingMs + "ms";
      document.getElementById("pCalls").textContent = String(renderer.info.render.calls);
      document.getElementById("pTris").textContent = renderer.info.render.triangles.toLocaleString();
      fpsCount = 0;
      fpsTime = 0;
    }
  }

  bindControls();
  setQuality("medium");
  preloadAllAssets().catch((err) => {
    document.getElementById("assetLoadBadge").textContent = "Lỗi nạp 3D";
    console.error(err);
  });
  requestAnimationFrame(animate);
})();
