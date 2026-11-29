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
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070c1a);
  scene.fog = new THREE.FogExp2(0x080d1d, 0.022);

  const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 110);

  // Night Village Lighting (only 1 shadow caster for crisp performance)
  scene.add(new THREE.HemisphereLight(0x8fb2ff, 0x1a1e33, 1.05));
  const moonLight = new THREE.DirectionalLight(0xa8c9ff, 1.65);
  moonLight.position.set(14, 24, 12);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(512, 512);
  moonLight.shadow.camera.left = -24;
  moonLight.shadow.camera.right = 24;
  moonLight.shadow.camera.top = 24;
  moonLight.shadow.camera.bottom = -24;
  moonLight.shadow.camera.near = 2;
  moonLight.shadow.camera.far = 65;
  moonLight.shadow.bias = -0.0005;
  moonLight.matrixAutoUpdate = false;
  moonLight.updateMatrix();
  scene.add(moonLight);

  // Warm plaza lanterns (always visible; intensity modulated by quality so shaders never recompile)
  const plazaLights = [];
  const lanternOffsets = [
    [0, 3.2, 0],
    [-10, 2.8, -8],
    [10, 2.8, 9],
  ];
  for (const [lx, ly, lz] of lanternOffsets) {
    const pt = new THREE.PointLight(0xffb464, 3.4, 20, 1.55);
    pt.position.set(lx, ly, lz);
    pt.visible = true;
    pt.matrixAutoUpdate = false;
    pt.updateMatrix();
    scene.add(pt);
    plazaLights.push(pt);
  }

  // Ground + Plaza cobble ring + Boundary fence posts (static world matrices frozen)
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(52, 52),
    new THREE.MeshStandardMaterial({ color: 0x16221b, roughness: 0.94, metalness: 0.04 })
  );
  ground.rotation.x = -Math.PI * 0.5;
  ground.receiveShadow = true;
  ground.matrixAutoUpdate = false;
  ground.updateMatrix();
  scene.add(ground);

  const plaza = new THREE.Mesh(
    new THREE.CircleGeometry(6.8, 36),
    new THREE.MeshStandardMaterial({ color: 0x262938, roughness: 0.88 })
  );
  plaza.rotation.x = -Math.PI * 0.5;
  plaza.position.y = 0.01;
  plaza.receiveShadow = true;
  plaza.matrixAutoUpdate = false;
  plaza.updateMatrix();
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
  fenceInst.frustumCulled = false;
  fenceInst.matrixAutoUpdate = false;
  fenceInst.updateMatrix();
  scene.add(fenceInst);

  const vfx = new window.VillageVFX(scene, THREE);
  const audio = new window.VillageAudio();
  const net = new window.NetClient();

  const modelsCache = Object.create(null);
  const modelsAnims = Object.create(null);
  const entityVisuals = new Map();
  const ambientMixers = [];
  const nameplatePool = new Map();
  const snapshotMap = new Map();

  // Shared player accessory GPU resources (zero allocation across morphs)
  const SHARED_LANTERN_GEO = new THREE.SphereGeometry(0.14, 10, 8);
  const SHARED_LANTERN_MAT = new THREE.MeshBasicMaterial({ color: 0xffd470 });
  const SHARED_RING_GEO = new THREE.RingGeometry(0.5, 0.62, 24);
  const SHARED_RING_MAT = new THREE.MeshBasicMaterial({
    color: 0x52f7de,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
  });

  // Cached DOM references + equality cache to avoid per-tick layout thrashing
  const DOM = {
    hudPhase: document.getElementById("hudPhase"),
    hudTimer: document.getElementById("hudTimer"),
    hudAlive: document.getElementById("hudAlive"),
    hudRole: document.getElementById("hudRole"),
    roleCardBox: document.getElementById("roleCardBox"),
    hpFill: document.getElementById("hpFill"),
    hudHpTxt: document.getElementById("hudHpTxt"),
    hudScore: document.getElementById("hudScore"),
    hudSubStatus: document.getElementById("hudSubStatus"),
    disguiseBar: document.getElementById("disguiseBar"),
    skillBar: document.getElementById("skillBar"),
    pFps: document.getElementById("pFps"),
    pPing: document.getElementById("pPing"),
    pCalls: document.getElementById("pCalls"),
    pTris: document.getElementById("pTris"),
  };
  let propSlotEls = [];
  const hudCache = {
    phaseTxt: "",
    timerTxt: "",
    aliveTxt: "",
    roleKey: "",
    hpPct: -1,
    hpTxt: "",
    scoreTxt: "",
    subTxt: "",
    activeDisguise: "",
  };

  let viewW = window.innerWidth;
  let viewH = window.innerHeight;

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
    lastSentInput: { f: 0, r: 0, yaw: 0 },
    stepTimer: 0,
  };

  function setQuality(q) {
    localState.quality = q;
    const rawPr = window.devicePixelRatio || 1;
    let dpr = 1.0;
    if (q === "low") {
      dpr = 0.85;
      renderer.shadowMap.enabled = false;
      moonLight.castShadow = false;
    } else if (q === "medium") {
      dpr = 1.0;
      renderer.shadowMap.enabled = true;
      moonLight.castShadow = true;
    } else {
      dpr = Math.min(rawPr, 1.5);
      renderer.shadowMap.enabled = true;
      moonLight.castShadow = true;
    }
    const activeLights = q === "low" ? 1 : q === "medium" ? 2 : plazaLights.length;
    for (let i = 0; i < plazaLights.length; i++) {
      plazaLights[i].intensity = i < activeLights ? 3.4 : 0;
    }
    vfx.setQuality(q);
    if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;
    renderer.setPixelRatio(dpr);
    renderer.setSize(viewW, viewH);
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
                modelsAnims[fn] = gltf.animations || [];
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
    renderer.shadowMap.needsUpdate = true;
    vfx.prewarm(renderer, camera);
    renderer.compile(scene, camera);
    badge.textContent = `✓ Sẵn sàng (${files.length} GLBs)`;
    document.getElementById("btnQuickPlay").disabled = false;
    document.getElementById("btnCreateRoom").disabled = false;
    document.getElementById("btnJoinRoom").disabled = false;
  }

  function cloneAnimatedModel(fn, targetHeight) {
    const base = modelsCache[fn];
    if (!base) return { model: new THREE.Group(), mixer: null, actions: {} };

    const g = base.clone(true);
    const baseH = base.userData.height || targetHeight;
    if (targetHeight && baseH) {
      const mul = targetHeight / baseH;
      if (Math.abs(mul - 1) > 0.02) g.scale.multiplyScalar(mul);
    }

    // Rebind any SkinnedMesh skeletons to the cloned bone hierarchy so instances animate independently
    const bonesByName = new Map();
    g.traverse((o) => {
      if (o.isBone) bonesByName.set(o.name, o);
    });
    g.traverse((o) => {
      if (o.isSkinnedMesh && o.skeleton) {
        const oldSkel = o.skeleton;
        const clonedBones = oldSkel.bones.map((b) => bonesByName.get(b.name) || b);
        const clonedInverses = oldSkel.boneInverses.map((m) => m.clone());
        o.bind(new THREE.Skeleton(clonedBones, clonedInverses), o.bindMatrix.clone());
        o.frustumCulled = false;
      }
    });

    const clips = modelsAnims[fn];
    if (!clips || !clips.length) {
      return { model: g, mixer: null, actions: {} };
    }

    const mixer = new THREE.AnimationMixer(g);
    const actions = Object.create(null);
    for (let i = 0; i < clips.length; i++) {
      actions[clips[i].name] = mixer.clipAction(clips[i]);
    }
    return { model: g, mixer, actions };
  }

  const NO_SHADOW_MODELS = new Set([
    "bush.glb",
    "prop_cat.glb",
    "prop_mushroom.glb",
    "prop_chair.glb",
    "prop_fox.glb",
  ]);

  function freezeObjectMatrices(obj) {
    obj.traverse((o) => {
      o.matrixAutoUpdate = false;
      o.updateMatrix();
    });
  }

  // Batch repeated static village models into single GPU InstancedMesh calls
  function buildStaticVillage() {
    const groupsByModel = new Map();
    const enqueue = (modelFile, x, z, rotY, scaleRatio) => {
      if (!groupsByModel.has(modelFile)) groupsByModel.set(modelFile, []);
      groupsByModel.get(modelFile).push({ x, z, rotY, scale: scaleRatio || 1 });
    };

    for (const lm of MapData.LANDMARKS) {
      enqueue(lm.model, lm.x, lm.z, lm.rotY, 1);
    }
    for (const f of MapData.FOLIAGE) {
      const ratio = f.height / (f.model === "pine.glb" ? 5.2 : 1.15);
      enqueue(f.model, f.x, f.z, f.rotY, ratio);
    }
    for (const dp of MapData.DECO_PROPS) {
      const spec = MapData.DISGUISE_MAP[dp.type];
      if (!spec) continue;
      enqueue(spec.model, dp.x, dp.z, dp.rotY, 1);
    }

    const yAxis = new THREE.Vector3(0, 1, 0);
    const placePos = new THREE.Vector3();
    const placeQuat = new THREE.Quaternion();
    const placeScale = new THREE.Vector3();
    const placeMat = new THREE.Matrix4();
    const instMat = new THREE.Matrix4();

    for (const [modelFile, placements] of groupsByModel) {
      const base = modelsCache[modelFile];
      if (!base) continue;

      if (placements.length === 1) {
        const p = placements[0];
        const m = base.clone(true);
        m.position.set(p.x, 0, p.z);
        m.rotation.y = p.rotY;
        if (Math.abs(p.scale - 1) > 0.01) m.scale.multiplyScalar(p.scale);
        const clips = modelsAnims[modelFile];
        if (clips && clips.length) {
          const ambMixer = new THREE.AnimationMixer(m);
          const swayClip = clips.find((c) => c.name === "Wind_Sway") || clips[0];
          const act = ambMixer.clipAction(swayClip);
          act.setLoop(THREE.LoopRepeat, Infinity).play();
          ambientMixers.push(ambMixer);
        } else {
          freezeObjectMatrices(m);
        }
        scene.add(m);
        continue;
      }

      base.position.set(0, 0, 0);
      base.rotation.set(0, 0, 0);
      base.scale.set(1, 1, 1);
      base.updateMatrixWorld(true);

      const submeshes = [];
      base.traverse((o) => {
        if (o.isMesh) {
          submeshes.push({
            geometry: o.geometry,
            material: o.material,
            localMatrix: o.matrixWorld.clone(),
          });
        }
      });

      const castShadow = !NO_SHADOW_MODELS.has(modelFile);
      for (const sub of submeshes) {
        const inst = new THREE.InstancedMesh(sub.geometry, sub.material, placements.length);
        inst.castShadow = castShadow;
        inst.receiveShadow = true;
        inst.frustumCulled = false;

        for (let i = 0; i < placements.length; i++) {
          const p = placements[i];
          placePos.set(p.x, 0, p.z);
          placeQuat.setFromAxisAngle(yAxis, p.rotY);
          placeScale.setScalar(p.scale);
          placeMat.compose(placePos, placeQuat, placeScale);
          instMat.multiplyMatrices(placeMat, sub.localMatrix);
          inst.setMatrixAt(i, instMat);
        }
        inst.instanceMatrix.needsUpdate = true;
        inst.matrixAutoUpdate = false;
        inst.updateMatrix();
        scene.add(inst);
      }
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

  function setLoopAnimation(vis, name, fadeSec) {
    if (!vis || !vis.mixer || !vis.actions) return;
    if (vis.currentLoop === name) return;
    const nextAct = vis.actions[name] || vis.actions.Idle || Object.values(vis.actions)[0];
    if (!nextAct) return;
    if (vis.activeLoop && vis.activeLoop !== nextAct) {
      vis.activeLoop.fadeOut(fadeSec || 0.16);
    }
    nextAct.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).setLoop(THREE.LoopRepeat, Infinity).fadeIn(fadeSec || 0.16).play();
    vis.activeLoop = nextAct;
    vis.currentLoop = name;
  }

  function playOneShotAnimation(vis, name) {
    if (!vis || !vis.mixer || !vis.actions) return;
    const act = vis.actions[name];
    if (!act) return;
    if (vis.activeLoop) vis.activeLoop.fadeOut(0.08);
    act.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).setLoop(THREE.LoopOnce, 1);
    act.clampWhenFinished = false;
    act.fadeIn(0.06).play();
    vis.oneShotUntil = elapsed + Math.max(0.15, act.getClip().duration - 0.08);
    vis.currentLoop = "";
  }

  function buildPlayerVisual(p) {
    const group = new THREE.Group();
    const targetFn = p.r === "hunter"
      ? "hunter_knight.glb"
      : ((MapData.DISGUISE_MAP[p.d] || MapData.DISGUISE_TYPES[0]).model);
    const targetH = p.r === "hunter"
      ? 1.65
      : ((MapData.DISGUISE_MAP[p.d] || MapData.DISGUISE_TYPES[0]).height);

    const animRes = cloneAnimatedModel(targetFn, targetH);
    const meshModel = animRes.model;

    if (p.r === "hunter") {
      const lantern = new THREE.Mesh(SHARED_LANTERN_GEO, SHARED_LANTERN_MAT);
      lantern.position.set(0.42, 1.08, -0.32);
      group.add(lantern);
    }
    group.add(meshModel);

    // Own player highlight ring
    if (p.id === localState.youId) {
      const ring = new THREE.Mesh(SHARED_RING_GEO, SHARED_RING_MAT);
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.y = 0.03;
      group.add(ring);
    }

    group.position.set(p.x, p.y, p.z);
    group.rotation.y = p.ry;
    scene.add(group);

    const vis = {
      group,
      animRoot: meshModel,
      mixer: animRes.mixer,
      actions: animRes.actions,
      activeLoop: null,
      currentLoop: "",
      oneShotUntil: 0,
      smoothMove: 0,
      role: p.r,
      disguise: p.d,
      locked: p.lk === 1,
      targetPos: new THREE.Vector3(p.x, p.y, p.z),
      targetRotY: p.ry,
      alive: p.a === 1,
    };
    setLoopAnimation(vis, "Idle", 0.01);
    return vis;
  }

  function disposePlayerVisual(vis) {
    if (!vis) return;
    if (vis.mixer) {
      vis.mixer.stopAllAction();
      vis.mixer.uncacheRoot(vis.animRoot || vis.group);
    }
    scene.remove(vis.group);
  }

  function syncSnapshot(snap) {
    localState.phase = snap.phase;
    const phaseTxt =
      snap.phase === "HIDING" ? "CHỜ ẨN THÂN" : snap.phase === "HUNTING" ? "THỢ SĂN ĐANG LÙNG" : snap.phase;
    if (hudCache.phaseTxt !== phaseTxt) {
      hudCache.phaseTxt = phaseTxt;
      DOM.hudPhase.textContent = phaseTxt;
    }
    const timerTxt = String(Math.ceil(snap.phaseTimer));
    if (hudCache.timerTxt !== timerTxt) {
      hudCache.timerTxt = timerTxt;
      DOM.hudTimer.textContent = timerTxt;
    }
    const aliveTxt = String(snap.aliveHiders);
    if (hudCache.aliveTxt !== aliveTxt) {
      hudCache.aliveTxt = aliveTxt;
      DOM.hudAlive.textContent = aliveTxt;
    }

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
      vis.locked = p.lk === 1;
      vis.targetPos.set(p.x, p.y, p.z);
      vis.targetRotY = p.ry;
    }

    for (const [id, vis] of entityVisuals) {
      if (!seenIds.has(id)) {
        disposePlayerVisual(vis);
        entityVisuals.delete(id);
        snapshotMap.delete(id);
        const np = nameplatePool.get(id);
        if (np) { np.el.remove(); nameplatePool.delete(id); }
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
      playOneShotAnimation(entityVisuals.get(ev.id), "Taunt");
      addFeed(`🔔 ${ev.name} vừa phát tiếng huýt sáo khiêu khích!`, "#ffd470");
    } else if (ev.kind === "attack") {
      audio.play("hit", ev.hit ? 0.65 : 0.25);
      const atkVis = entityVisuals.get(ev.id);
      playOneShotAnimation(atkVis, "Attack");
      vfx.triggerSlash(ev.x, ev.y, ev.z, atkVis ? atkVis.targetRotY : 0);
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
    if (hudCache.roleKey !== p.r) {
      hudCache.roleKey = p.r;
      DOM.hudRole.textContent = p.r === "hunter" ? "⚔️ THỢ SĂN" : p.r === "spectator" ? "👻 KHÁN GIẢ" : "🎭 PHE TRỐN";
      DOM.hudRole.style.color = p.r === "hunter" ? "#ff5e7e" : p.r === "spectator" ? "#93a4ca" : "#4df3d8";
      if (DOM.roleCardBox) DOM.roleCardBox.classList.toggle("role-hunter", p.r === "hunter");
    }

    const pct = Math.round(Math.max(0, Math.min(100, (p.hp / Math.max(1, p.mhp)) * 100)));
    if (hudCache.hpPct !== pct) {
      hudCache.hpPct = pct;
      DOM.hpFill.style.width = pct + "%";
    }
    const hpTxt = `${p.hp} / ${p.mhp}`;
    if (hudCache.hpTxt !== hpTxt) {
      hudCache.hpTxt = hpTxt;
      DOM.hudHpTxt.textContent = hpTxt;
    }
    const scoreTxt = String(p.sc);
    if (hudCache.scoreTxt !== scoreTxt) {
      hudCache.scoreTxt = scoreTxt;
      DOM.hudScore.textContent = scoreTxt;
    }

    if (DOM.hudSubStatus) {
      let subTxt;
      if (p.r === "hunter") {
        subTxt = localState.phase === "HIDING" ? "Đang chờ hết 18s ẩn thân..." : "Cầm đèn lồng • Chém hụt -8 HP";
      } else if (p.r === "spectator") {
        subTxt = "Chế độ Khán Giả • WASD bay tự do";
      } else {
        const dLabel = (MapData.DISGUISE_MAP[p.d] && MapData.DISGUISE_MAP[p.d].label) || p.d;
        subTxt = `Vật thể: ${dLabel}${p.lk ? " • Đã Khóa Góc" : ""}`;
      }
      if (hudCache.subTxt !== subTxt) {
        hudCache.subTxt = subTxt;
        DOM.hudSubStatus.textContent = subTxt;
      }
    }

    const dBar = DOM.disguiseBar;
    const sBar = DOM.skillBar;
    const mode = (p.r === "hider" && p.a === 1) ? "hider" : p.r === "hunter" ? "hunter" : "spectator";

    if (mode === "hider") {
      if (dBar.classList.contains("hidden")) dBar.classList.remove("hidden");
      if (hudCache.activeDisguise !== p.d) {
        hudCache.activeDisguise = p.d;
        for (let i = 0; i < propSlotEls.length; i++) {
          const b = propSlotEls[i];
          b.classList.toggle("active", b.dataset.morph === p.d);
        }
      }
      if (sBar._mode !== "hider") {
        sBar._mode = "hider";
        sBar.innerHTML = `
          <button class="btn sm" id="btnLock">[F] Khóa Góc</button>
          <button class="btn sm gold" id="btnTaunt">[T] Huýt Sáo (+25đ)</button>
          <button class="btn sm" id="btnNearMorph">[E] Biến Giống Vật Gần</button>
        `;
        sBar._btnLock = document.getElementById("btnLock");
        sBar._btnTaunt = document.getElementById("btnTaunt");
        sBar._btnLock.onclick = () => net.toggleLock();
        sBar._btnTaunt.onclick = () => net.taunt();
        document.getElementById("btnNearMorph").onclick = morphNearestProp;
      }
      const btnLock = sBar._btnLock;
      const lockTxt = `[F] ${p.lk ? "Đã Khóa Góc" : "Khóa Góc"}`;
      if (btnLock._lk !== p.lk) {
        btnLock._lk = p.lk;
        btnLock.classList.toggle("active", p.lk === 1);
      }
      if (btnLock.textContent !== lockTxt) btnLock.textContent = lockTxt;

      const btnTaunt = sBar._btnTaunt;
      const tauntDisabled = p.tcd > 0;
      const tauntTxt = `[T] Huýt Sáo ${tauntDisabled ? `(${p.tcd.toFixed(0)}s)` : "(+25đ)"}`;
      if (btnTaunt.disabled !== tauntDisabled) btnTaunt.disabled = tauntDisabled;
      if (btnTaunt.textContent !== tauntTxt) btnTaunt.textContent = tauntTxt;
    } else if (mode === "hunter") {
      if (!dBar.classList.contains("hidden")) dBar.classList.add("hidden");
      if (sBar._mode !== "hunter") {
        sBar._mode = "hunter";
        sBar.innerHTML = `
          <button class="btn sm gold" id="btnAtk">[Click / Space] Đập Đuốc Kiểm Tra</button>
          <button class="btn sm primary" id="btnRadar">[Q] Radar Đèn Lồng</button>
        `;
        sBar._btnRadar = document.getElementById("btnRadar");
        document.getElementById("btnAtk").onclick = () => net.attack();
        sBar._btnRadar.onclick = () => net.radar();
      }
      const btnRadar = sBar._btnRadar;
      const radarDisabled = p.rcd > 0;
      const radarTxt = `[Q] Radar Đèn Lồng ${radarDisabled ? `(${p.rcd.toFixed(0)}s)` : ""}`;
      if (btnRadar.disabled !== radarDisabled) btnRadar.disabled = radarDisabled;
      if (btnRadar.textContent !== radarTxt) btnRadar.textContent = radarTxt;
    } else {
      if (!dBar.classList.contains("hidden")) dBar.classList.add("hidden");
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
    const dBar = DOM.disguiseBar;
    dBar.innerHTML = MapData.DISGUISE_TYPES.map(
      (d, idx) =>
        `<button class="prop-slot" data-morph="${d.id}">` +
        `<span class="ps-key">[${idx + 1}]</span>` +
        `<span class="ps-icon">${icons[d.id] || "📦"}</span>` +
        `<span class="ps-name">${d.label}</span>` +
        `</button>`
    ).join("");
    propSlotEls = Array.from(dBar.querySelectorAll("[data-morph]"));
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
    vfx.triggerVictory(0, 0.2, 0);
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
      viewW = window.innerWidth;
      viewH = window.innerHeight;
      camera.aspect = viewW / viewH;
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

      let entry = nameplatePool.get(id);
      if (!showTag) {
        if (entry && entry.visible) {
          entry.el.style.display = "none";
          entry.visible = false;
        }
        continue;
      }
      if (!entry) {
        const el = document.createElement("div");
        el.className = "nameplate";
        npLayer.appendChild(el);
        entry = { el, visible: false, text: "", color: "" };
        nameplatePool.set(id, entry);
      }

      projVec.copy(vis.group.position);
      projVec.y += snap.r === "hunter" ? 2.0 : 1.3;
      projVec.project(camera);
      if (projVec.z > 1) {
        if (entry.visible) {
          entry.el.style.display = "none";
          entry.visible = false;
        }
        continue;
      }
      const sx = ((projVec.x * 0.5 + 0.5) * viewW) | 0;
      const sy = ((-projVec.y * 0.5 + 0.5) * viewH) | 0;
      if (!entry.visible) {
        entry.el.style.display = "block";
        entry.visible = true;
      }
      entry.el.style.transform = `translate3d(${sx}px,${sy}px,0) translate(-50%,-100%)`;
      if (entry.text !== snap.n) {
        entry.text = snap.n;
        entry.el.textContent = snap.n;
      }
      const nextColor = snap.r === "hunter" ? "#ff88a0" : "#52f7de";
      if (entry.color !== nextColor) {
        entry.color = nextColor;
        entry.el.style.color = nextColor;
      }
    }
  }

  let prev = performance.now();
  let elapsed = 0;
  let fpsCount = 0;
  let fpsTime = 0;
  let frameTick = 0;

  function animate(now) {
    requestAnimationFrame(animate);
    if (document.hidden) { prev = now; return; }
    frameTick++;
    if (!localState.inMatch && (frameTick & 1) === 1) return;
    const dt = Math.min(0.05, (now - prev) * 0.001);
    prev = now;
    elapsed += dt;

    // Send local player movement at ~20Hz when active, throttled to 2Hz heartbeat when idle
    if (localState.inMatch && now - localState.lastInputSent >= 48) {
      const f = (localState.keys["KeyW"] || localState.keys["ArrowUp"] ? 1 : 0) -
                (localState.keys["KeyS"] || localState.keys["ArrowDown"] ? 1 : 0);
      const r = (localState.keys["KeyD"] || localState.keys["ArrowRight"] ? 1 : 0) -
                (localState.keys["KeyA"] || localState.keys["ArrowLeft"] ? 1 : 0);
      const prevIn = localState.lastSentInput;
      const changed =
        f !== prevIn.f ||
        r !== prevIn.r ||
        localState.jumpQueued ||
        Math.abs(localState.camYaw - prevIn.yaw) > 0.002;
      if (changed || now - localState.lastInputSent >= 500) {
        net.sendInput(f, r, localState.camYaw, localState.jumpQueued);
        prevIn.f = f;
        prevIn.r = r;
        prevIn.yaw = localState.camYaw;
        localState.jumpQueued = false;
        localState.lastInputSent = now;
      }
      if ((f !== 0 || r !== 0) && localState.myAlive && now - localState.stepTimer > 380) {
        audio.play("step", 0.2);
        localState.stepTimer = now;
      }
    }

    // Interpolate all entities smoothly & drive Blender AnimationMixers
    const lerpAlpha = 1 - Math.exp(-dt * 14);
    for (const vis of entityVisuals.values()) {
      const moveDelta = Math.hypot(
        vis.targetPos.x - vis.group.position.x,
        vis.targetPos.z - vis.group.position.z
      );
      vis.smoothMove = vis.smoothMove * 0.8 + (moveDelta > 0.03 ? 1 : 0) * 0.2;

      vis.group.position.lerp(vis.targetPos, lerpAlpha);
      let diff = vis.targetRotY - vis.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      vis.group.rotation.y += diff * lerpAlpha;

      if (vis.mixer && vis.group.visible) {
        if (vis.role === "hider" && vis.locked && elapsed >= vis.oneShotUntil) {
          if (vis.mixer.timeScale !== 0) {
            setLoopAnimation(vis, "Idle", 0.05);
            vis.mixer.setTime(0);
            vis.mixer.timeScale = 0;
          }
        } else {
          if (vis.mixer.timeScale === 0) vis.mixer.timeScale = 1;
          if (elapsed >= vis.oneShotUntil) {
            setLoopAnimation(vis, vis.smoothMove > 0.22 ? "Run" : "Idle", 0.14);
          }
          vis.mixer.update(dt);
        }
      }
    }
    for (let i = 0; i < ambientMixers.length; i++) {
      ambientMixers[i].update(dt);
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

    vfx.update(dt, elapsed, camera);
    if (renderer.shadowMap.enabled && localState.inMatch && (frameTick & 1) === 0) {
      renderer.shadowMap.needsUpdate = true;
    }
    renderer.render(scene, camera);
    updateNameplates();

    fpsCount++;
    fpsTime += dt;
    if (fpsTime >= 0.3) {
      DOM.pFps.textContent = String(Math.round(fpsCount / fpsTime));
      DOM.pPing.textContent = net.pingMs + "ms";
      DOM.pCalls.textContent = String(renderer.info.render.calls);
      DOM.pTris.textContent = renderer.info.render.triangles.toLocaleString();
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
