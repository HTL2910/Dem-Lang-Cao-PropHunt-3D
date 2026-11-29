"use strict";

const http = require("node:http");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const MapData = require("./public/js/mapData.js");

const PORT = parseInt(process.env.PORT || "8099", 10);
const PUBLIC_DIR = path.join(__dirname, "public");
const TICK_HZ = 20;
const TICK_MS = 1000 / TICK_HZ;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".mp3": "audio/mpeg",
  ".ttf": "font/ttf",
  ".svg": "image/svg+xml",
};

const COMPRESSIBLE_EXTS = new Set([".html", ".css", ".js", ".json", ".svg", ".glb"]);
const staticCache = new Map();

// ==================== ZERO-DEP RFC 6455 WEBSOCKET CODEC ====================
function encodeWsFrame(text) {
  const payloadLen = Buffer.byteLength(text, "utf8");
  let headerLen = 2;
  if (payloadLen >= 126 && payloadLen < 65536) headerLen = 4;
  else if (payloadLen >= 65536) headerLen = 10;

  const frame = Buffer.allocUnsafe(headerLen + payloadLen);
  frame[0] = 0x81;
  if (headerLen === 2) {
    frame[1] = payloadLen;
  } else if (headerLen === 4) {
    frame[1] = 126;
    frame.writeUInt16BE(payloadLen, 2);
  } else {
    frame[1] = 127;
    frame.writeBigUInt64BE(BigInt(payloadLen), 2);
  }
  frame.write(text, headerLen, payloadLen, "utf8");
  return frame;
}

function sendWs(client, obj) {
  if (!client || !client.socket || client.socket.destroyed || client.closed) return;
  try {
    client.socket.write(encodeWsFrame(JSON.stringify(obj)));
  } catch (_) {}
}

function parseWsFrames(state, onMessage, onClose) {
  while (state.buffer.length >= 2) {
    const b0 = state.buffer[0];
    const b1 = state.buffer[1];
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let payloadLen = b1 & 0x7f;
    let offset = 2;

    if (payloadLen === 126) {
      if (state.buffer.length < 4) return;
      payloadLen = state.buffer.readUInt16BE(2);
      offset = 4;
    } else if (payloadLen === 127) {
      if (state.buffer.length < 10) return;
      payloadLen = Number(state.buffer.readBigUInt64BE(2));
      offset = 10;
    }

    if (payloadLen > 1024 * 512) {
      onClose();
      return;
    }

    const totalLen = offset + (masked ? 4 : 0) + payloadLen;
    if (state.buffer.length < totalLen) return;

    let payload;
    if (masked) {
      const mask = state.buffer.subarray(offset, offset + 4);
      const raw = state.buffer.subarray(offset + 4, totalLen);
      payload = Buffer.allocUnsafe(payloadLen);
      for (let i = 0; i < payloadLen; i++) {
        payload[i] = raw[i] ^ mask[i & 3];
      }
    } else {
      payload = state.buffer.subarray(offset, totalLen);
    }

    state.buffer = state.buffer.subarray(totalLen);

    if (opcode === 0x08) {
      try { state.socket.end(Buffer.from([0x88, 0x00])); } catch (_) {}
      onClose();
      return;
    }
    if (opcode === 0x09) {
      // Ping -> Pong
      const pongHdr = Buffer.from([0x8a, payload.length]);
      try { state.socket.write(Buffer.concat([pongHdr, payload])); } catch (_) {}
      continue;
    }
    if (opcode === 0x01 || opcode === 0x00) {
      try {
        const msg = JSON.parse(payload.toString("utf8"));
        onMessage(msg);
      } catch (_) {}
    }
  }
}

// ==================== ROOMS & AUTHORITATIVE GAME LOGIC ====================
const rooms = new Map();
let nextClientSeq = 1;
const BOT_NAMES = ["Cáo Bạc", "Mèo Mun", "Gỗ Sồi", "Lồng Đèn", "Sương Đêm", "Cú Đêm"];

function makeRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(code) ? makeRoomCode() : code;
}

function randomDisguiseId() {
  const arr = MapData.DISGUISE_TYPES;
  return arr[Math.floor(Math.random() * arr.length)].id;
}

function createRoom(hostClient, opts) {
  const code = makeRoomCode();
  const targetSize = Math.max(2, Math.min(8, parseInt(opts.totalSlots || 6, 10) || 6));
  const room = {
    code,
    hostId: hostClient.id,
    targetSize,
    fillBots: opts.fillBots !== false,
    phase: "LOBBY", // LOBBY | HIDING | HUNTING | ROUND_END
    phaseTimer: 0,
    roundNum: 0,
    lastWinner: "",
    players: new Map(),
    clients: new Map(),
    eventsQueue: [],
    lastBroadcastSnap: 0,
  };
  rooms.set(code, room);
  return room;
}

function makePlayerRecord(id, name, isBot, prefRole) {
  return {
    id,
    name: (name || "Khách").slice(0, 18),
    isBot: !!isBot,
    prefRole: prefRole || "any",
    role: "hider", // hunter | hider | spectator
    alive: true,
    disguise: randomDisguiseId(),
    x: 0,
    y: 0,
    vy: 0,
    z: 6,
    rotY: 0,
    locked: false,
    hp: 95,
    maxHp: 95,
    score: 0,
    tauntCd: 0,
    radarCd: 0,
    attackCd: 0,
    noMissTimer: 0,
    autoTauntTimer: 26 + Math.random() * 12,
    input: { f: 0, r: 0, yaw: 0, jump: false },
    botState: { tx: 0, tz: 0, thinkTimer: 0, hideTarget: null },
  };
}

function syncBots(room) {
  if (!room.fillBots) {
    for (const [pid, p] of room.players) {
      if (p.isBot) room.players.delete(pid);
    }
    return;
  }
  let humanCount = 0;
  const existingBots = [];
  for (const [pid, p] of room.players) {
    if (p.isBot) existingBots.push([pid, p]);
    else humanCount++;
  }
  const targetBots = Math.min(BOT_NAMES.length, Math.max(0, room.targetSize - humanCount));
  while (existingBots.length > targetBots) {
    const [pid] = existingBots.pop();
    room.players.delete(pid);
  }
  for (let i = 1; i <= BOT_NAMES.length && existingBots.length < targetBots; i++) {
    const id = "bot_" + i;
    if (room.players.has(id)) continue;
    const p = makePlayerRecord(id, BOT_NAMES[i - 1] + " (Bot)", true, "any");
    const sp = MapData.HIDER_SPAWNS[i % MapData.HIDER_SPAWNS.length];
    p.x = sp.x;
    p.z = sp.z;
    room.players.set(id, p);
    existingBots.push([id, p]);
  }
}

function broadcastRoom(room, payload) {
  const frame = encodeWsFrame(JSON.stringify(payload));
  for (const client of room.clients.values()) {
    if (!client.socket.destroyed && !client.closed) {
      try { client.socket.write(frame); } catch (_) {}
    }
  }
}

function pushEvent(room, ev) {
  room.eventsQueue.push(ev);
}

function startRound(room) {
  room.eventsQueue = [];
  syncBots(room);
  const all = Array.from(room.players.values());
  if (all.length < 2) return;

  room.roundNum += 1;
  room.phase = "HIDING";
  room.phaseTimer = 18.0;

  // Pick 1 Hunter cleanly (2 if >= 6 players), honoring preference when possible
  const desiredHunters = all.length >= 6 ? 2 : 1;
  const preferred = all.filter((p) => !p.isBot && p.prefRole === "hunter");
  const hidersPref = all.filter((p) => p.prefRole !== "hunter");
  const pool = [...preferred, ...hidersPref.sort(() => Math.random() - 0.5)];
  const hunterSet = new Set(pool.slice(0, desiredHunters).map((p) => p.id));

  let hiderIdx = 0;
  for (const p of all) {
    p.alive = true;
    p.locked = false;
    p.vy = 0;
    p.y = 0;
    p.tauntCd = 2.0;
    p.radarCd = 4.0;
    p.attackCd = 0;
    p.noMissTimer = 0;
    p.autoTauntTimer = 28 + Math.random() * 12;

    if (hunterSet.has(p.id)) {
      p.role = "hunter";
      p.maxHp = 100;
      p.hp = 100;
      p.x = MapData.HUNTER_SPAWN.x + (Math.random() - 0.5) * 1.4;
      p.z = MapData.HUNTER_SPAWN.z + (Math.random() - 0.5) * 1.0;
      p.rotY = Math.PI;
    } else {
      p.role = "hider";
      p.disguise = randomDisguiseId();
      const spec = MapData.DISGUISE_MAP[p.disguise];
      p.maxHp = spec.maxHp;
      p.hp = spec.maxHp;
      const sp = MapData.HIDER_SPAWNS[hiderIdx % MapData.HIDER_SPAWNS.length];
      hiderIdx++;
      p.x = sp.x;
      p.z = sp.z;
      p.rotY = Math.random() * Math.PI * 2;
      if (p.isBot) {
        const decoys = MapData.DECO_PROPS;
        const pick = decoys[Math.floor(Math.random() * decoys.length)];
        p.disguise = pick.type;
        p.maxHp = MapData.DISGUISE_MAP[pick.type].maxHp;
        p.hp = p.maxHp;
        p.botState.tx = pick.x + (Math.random() - 0.5) * 2.2;
        p.botState.tz = pick.z + (Math.random() - 0.5) * 2.2;
        p.botState.thinkTimer = 0;
      }
    }
  }

  broadcastRoom(room, {
    type: "round_start",
    roundNum: room.roundNum,
    phase: room.phase,
    phaseTimer: room.phaseTimer,
  });
}

function handleMorph(room, p, disguiseId) {
  if (!p || p.role !== "hider" || !p.alive) return;
  if (room.phase !== "HIDING" && room.phase !== "HUNTING") return;
  const spec = MapData.DISGUISE_MAP[disguiseId];
  if (!spec) return;
  const hpRatio = p.hp / Math.max(1, p.maxHp);
  p.disguise = spec.id;
  p.maxHp = spec.maxHp;
  p.hp = Math.max(1, Math.min(spec.maxHp, Math.floor(spec.maxHp * hpRatio + 1e-6)));
  pushEvent(room, { kind: "morph", id: p.id, name: p.name, disguise: spec.id, x: p.x, y: p.y + 0.4, z: p.z });
}

function handleTaunt(room, p) {
  if (!p || p.role !== "hider" || !p.alive) return;
  if (room.phase !== "HUNTING") return;
  if (p.tauntCd > 0) return;
  p.tauntCd = 10.0;
  p.score += 25;
  pushEvent(room, { kind: "taunt", id: p.id, name: p.name, x: p.x, y: p.y + 0.5, z: p.z });
}

function handleAttack(room, p) {
  if (!p || p.role !== "hunter" || !p.alive) return;
  if (room.phase !== "HUNTING") return;
  if (p.attackCd > 0) return;
  p.attackCd = 0.7;

  const fx = -Math.sin(p.rotY);
  const fz = -Math.cos(p.rotY);
  let hitSomeone = false;

  for (const target of room.players.values()) {
    if (target.role !== "hider" || !target.alive) continue;
    const dx = target.x - p.x;
    const dz = target.z - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 2.65) continue;
    const dot = dist < 0.4 ? 1 : (dx * fx + dz * fz) / dist;
    if (dot < 0.18) continue;

    hitSomeone = true;
    target.hp = Math.max(0, target.hp - 45);
    target.locked = false;
    p.score += 30;
    pushEvent(room, {
      kind: "hit",
      attackerId: p.id,
      targetId: target.id,
      x: target.x,
      y: target.y + 0.6,
      z: target.z,
      hp: target.hp,
    });

    if (target.hp <= 0) {
      target.alive = false;
      target.role = "spectator";
      p.score += 120;
      pushEvent(room, {
        kind: "caught",
        attackerId: p.id,
        attackerName: p.name,
        targetId: target.id,
        targetName: target.name,
        x: target.x,
        y: target.y + 0.7,
        z: target.z,
      });
    }
  }

  pushEvent(room, {
    kind: "attack",
    id: p.id,
    x: p.x + fx * 1.1,
    y: 0.9,
    z: p.z + fz * 1.1,
    hit: hitSomeone,
  });

  if (!hitSomeone) {
    p.noMissTimer = 4.0;
    p.hp = Math.max(15, p.hp - 8);
  } else {
    p.noMissTimer = 0;
  }
}

function handleRadar(room, p) {
  if (!p || p.role !== "hunter" || !p.alive) return;
  if (room.phase !== "HUNTING") return;
  if (p.radarCd > 0) return;
  p.radarCd = 14.0;

  let nearest = null;
  let minDist = Infinity;
  for (const h of room.players.values()) {
    if (h.role === "hider" && h.alive) {
      const d = Math.hypot(h.x - p.x, h.z - p.z);
      if (d < minDist) {
        minDist = d;
        nearest = h;
      }
    }
  }

  let dirHint = "Không rõ";
  if (nearest) {
    const dx = nearest.x - p.x;
    const dz = nearest.z - p.z;
    const ns = dz < -2 ? "Bắc" : dz > 2 ? "Nam" : "";
    const ew = dx > 2 ? "Đông" : dx < -2 ? "Tây" : "";
    dirHint = (ns + " " + ew).trim() || "Rất gần quanh đây";
  }

  pushEvent(room, {
    kind: "radar",
    id: p.id,
    x: p.x,
    y: 0.2,
    z: p.z,
    dist: nearest ? Math.round(minDist * 10) / 10 : -1,
    dir: dirHint,
  });
}

function stepBotAI(room, p, dt) {
  if (p.role === "hider" && p.alive) {
    const dx = p.botState.tx - p.x;
    const dz = p.botState.tz - p.z;
    const dist = Math.hypot(dx, dz);

    // Flee if Hunter gets dangerously close during HUNTING
    let fleeing = false;
    if (room.phase === "HUNTING") {
      for (const h of room.players.values()) {
        if (h.role === "hunter" && h.alive && Math.hypot(h.x - p.x, h.z - p.z) < 4.5) {
          p.locked = false;
          p.input.f = 1;
          p.input.r = 0;
          p.input.yaw = Math.atan2(-(p.x - h.x), -(p.z - h.z));
          fleeing = true;
          break;
        }
      }
    }

    if (!fleeing) {
      if (dist > 0.6) {
        p.locked = false;
        p.input.f = 1;
        p.input.r = 0;
        p.input.yaw = Math.atan2(-dx, -dz);
      } else {
        p.input.f = 0;
        p.input.r = 0;
        p.locked = true;
      }
      if (room.phase === "HUNTING" && p.tauntCd <= 0 && Math.random() < dt * 0.06) {
        handleTaunt(room, p);
      }
    }
  } else if (p.role === "hunter" && room.phase === "HUNTING") {
    p.botState.thinkTimer -= dt;
    let targetHider = null;
    let bestD = Infinity;
    for (const h of room.players.values()) {
      if (h.role === "hider" && h.alive) {
        const d = Math.hypot(h.x - p.x, h.z - p.z);
        // Spot moving or very close hiders, or pick random patrol spot
        if ((!h.locked && d < 12.0) || d < 3.4) {
          if (d < bestD) { bestD = d; targetHider = h; }
        }
      }
    }

    if (targetHider) {
      p.botState.tx = targetHider.x;
      p.botState.tz = targetHider.z;
    } else if (p.botState.thinkTimer <= 0 || Math.hypot(p.botState.tx - p.x, p.botState.tz - p.z) < 1.2) {
      const dec = MapData.DECO_PROPS[Math.floor(Math.random() * MapData.DECO_PROPS.length)];
      p.botState.tx = dec.x + (Math.random() - 0.5) * 1.8;
      p.botState.tz = dec.z + (Math.random() - 0.5) * 1.8;
      p.botState.thinkTimer = 3.5 + Math.random() * 2.5;
    }

    const dx = p.botState.tx - p.x;
    const dz = p.botState.tz - p.z;
    const d = Math.hypot(dx, dz);
    p.input.yaw = Math.atan2(-dx, -dz);
    p.input.f = d > 1.0 ? 1 : 0;
    p.input.r = 0;

    if (p.radarCd <= 0 && Math.random() < dt * 0.25) handleRadar(room, p);
    if (targetHider && bestD < 2.25 && p.attackCd <= 0) handleAttack(room, p);
  }
}

function broadcastState(room, aliveHiders) {
  const snap = {
    type: "state",
    phase: room.phase,
    phaseTimer: Math.max(0, Math.round(room.phaseTimer * 10) / 10),
    aliveHiders,
    events: room.eventsQueue.splice(0, room.eventsQueue.length),
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      n: p.name,
      b: p.isBot ? 1 : 0,
      r: p.role,
      a: p.alive ? 1 : 0,
      d: p.disguise,
      x: Math.round(p.x * 100) / 100,
      y: Math.round(p.y * 100) / 100,
      z: Math.round(p.z * 100) / 100,
      ry: Math.round(p.rotY * 100) / 100,
      lk: p.locked ? 1 : 0,
      hp: Math.round(p.hp),
      mhp: p.maxHp,
      sc: p.score,
      tcd: Math.round(p.tauntCd * 10) / 10,
      rcd: Math.round(p.radarCd * 10) / 10,
    })),
  };

  broadcastRoom(room, snap);
}

function tickRoom(room, dt) {
  if (room.phase === "LOBBY") return;

  room.phaseTimer -= dt;

  if (room.phase === "HIDING" && room.phaseTimer <= 0) {
    room.phase = "HUNTING";
    room.phaseTimer = 140.0;
    broadcastRoom(room, { type: "phase_change", phase: "HUNTING", phaseTimer: room.phaseTimer });
  }

  let aliveHiders = 0;
  let aliveHunters = 0;
  for (const p of room.players.values()) {
    if (p.role === "hider" && p.alive) aliveHiders++;
    else if (p.role === "hunter" && p.alive) aliveHunters++;
  }

  if (room.phase === "HUNTING" && (aliveHiders === 0 || aliveHunters === 0 || room.phaseTimer <= 0)) {
    const huntersWon = aliveHiders === 0;
    room.lastWinner = huntersWon ? "Thợ Săn Chiến Thắng!" : "Phe Trốn Sống Sót!";
    for (const p of room.players.values()) {
      if (huntersWon && p.role === "hunter") p.score += 100;
      if (!huntersWon && p.role === "hider" && p.alive) p.score += 150;
    }
    broadcastState(room, aliveHiders);
    room.phase = "ROUND_END";
    room.phaseTimer = 8.0;
    broadcastRoom(room, {
      type: "round_end",
      winner: room.lastWinner,
      huntersWon,
      scores: Array.from(room.players.values()).map((x) => ({
        id: x.id, name: x.name, role: x.role, score: x.score, alive: x.alive,
      })).sort((a, b) => b.score - a.score),
    });
    return;
  }

  if (room.phase === "ROUND_END") {
    if (room.phaseTimer <= 0) startRound(room);
    return;
  }

  // Simulate each entity
  for (const p of room.players.values()) {
    if (p.tauntCd > 0) p.tauntCd = Math.max(0, p.tauntCd - dt);
    if (p.radarCd > 0) p.radarCd = Math.max(0, p.radarCd - dt);
    if (p.attackCd > 0) p.attackCd = Math.max(0, p.attackCd - dt);

    if (p.role === "hunter") {
      if (p.noMissTimer > 0) p.noMissTimer = Math.max(0, p.noMissTimer - dt);
      else if (p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + dt * 3.0);
    }

    if (p.role === "hider" && p.alive && room.phase === "HUNTING") {
      p.autoTauntTimer -= dt;
      if (p.autoTauntTimer <= 0) {
        p.autoTauntTimer = 32 + Math.random() * 10;
        pushEvent(room, { kind: "taunt", id: p.id, name: p.name, x: p.x, y: p.y + 0.5, z: p.z });
      }
    }

    if (p.isBot) stepBotAI(room, p, dt);

    // Freeze Hunter inside plaza during HIDING
    if (room.phase === "HIDING" && p.role === "hunter") {
      p.x = MapData.HUNTER_SPAWN.x;
      p.z = MapData.HUNTER_SPAWN.z;
      p.y = 0;
      continue;
    }

    const fwd = Math.max(-1, Math.min(1, Number(p.input.f) || 0));
    const right = Math.max(-1, Math.min(1, Number(p.input.r) || 0));
    const yaw = Number(p.input.yaw) || 0;
    const speed = p.role === "hunter" ? 6.2 : p.role === "spectator" ? 8.5 : 5.6;

    if (!p.locked) {
      p.rotY = yaw;
    }

    const moving = Math.abs(fwd) > 0.05 || Math.abs(right) > 0.05;
    if (moving) {
      // Moving breaks prop lock only for hiders if not locked manually? Actually allow moving ONLY when unlocked OR unlock automatically if user moves strongly
      if (!p.isBot && p.locked) p.locked = false;
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      let vx = (-sin * fwd + cos * right);
      let vz = (-cos * fwd - sin * right);
      const len = Math.hypot(vx, vz) || 1;
      vx = (vx / len) * speed * dt;
      vz = (vz / len) * speed * dt;

      if (p.role === "spectator") {
        p.x = Math.max(-22, Math.min(22, p.x + vx));
        p.z = Math.max(-22, Math.min(22, p.z + vz));
      } else {
        const r = p.role === "hider" ? (MapData.DISGUISE_MAP[p.disguise]?.radius || 0.45) : 0.48;
        const clamped = MapData.clampPosition(p.x + vx, p.z + vz, r);
        p.x = clamped.x;
        p.z = clamped.z;
      }
    }

    if (p.input.jump && p.y <= 0.01) {
      if (p.role === "hider" && p.alive && p.locked) p.locked = false;
      p.vy = 6.2;
      p.input.jump = false;
    }
    if (p.y > 0 || p.vy > 0) {
      p.vy -= 18.0 * dt;
      p.y += p.vy * dt;
      if (p.y <= 0) {
        p.y = 0;
        p.vy = 0;
      }
    }
  }

  broadcastState(room, aliveHiders);
}

setInterval(() => {
  const dt = 1 / TICK_HZ;
  for (const room of rooms.values()) {
    tickRoom(room, dt);
  }
}, TICK_MS);

// ==================== HTTP SERVER & WEBSOCKET UPGRADE ====================
const server = http.createServer((req, res) => {
  const rawUrl = decodeURIComponent((req.url || "/").split("?")[0]);

  if (rawUrl === "/api/rooms") {
    const list = Array.from(rooms.values()).map((r) => ({
      code: r.code,
      phase: r.phase,
      humans: r.clients.size,
      total: r.players.size,
      targetSize: r.targetSize,
    }));
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    return res.end(JSON.stringify({ rooms: list }));
  }

  const rel = rawUrl === "/" ? "index.html" : rawUrl.replace(/^\/+/, "");
  const safePath = path.normalize(rel);
  if (safePath.startsWith("..") || path.isAbsolute(safePath)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  const fullPath = path.join(PUBLIC_DIR, safePath);
  if (!fullPath.startsWith(PUBLIC_DIR + path.sep) && fullPath !== PUBLIC_DIR) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  fs.stat(fullPath, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404);
      return res.end("Not Found");
    }
    const ext = path.extname(fullPath).toLowerCase();
    const cacheCtrl = ext === ".glb" || ext === ".ttf" || ext === ".png" || ext === ".mp3" || ext === ".ogg"
      ? "public, max-age=3600"
      : "no-cache";

    let entry = staticCache.get(fullPath);
    if (!entry || entry.mtimeMs !== st.mtimeMs || entry.size !== st.size) {
      const raw = fs.readFileSync(fullPath);
      const gz = COMPRESSIBLE_EXTS.has(ext) && raw.length > 512
        ? zlib.gzipSync(raw, { level: 6 })
        : null;
      entry = {
        mtimeMs: st.mtimeMs,
        size: st.size,
        etag: `"${st.size.toString(16)}-${Math.round(st.mtimeMs).toString(16)}"`,
        raw,
        gz: gz && gz.length < raw.length ? gz : null,
      };
      staticCache.set(fullPath, entry);
    }

    if (req.headers["if-none-match"] === entry.etag) {
      res.writeHead(304, { ETag: entry.etag, "Cache-Control": cacheCtrl });
      return res.end();
    }

    const acceptEnc = String(req.headers["accept-encoding"] || "");
    const sendGz = Boolean(entry.gz && /\bgzip\b/i.test(acceptEnc));
    const body = sendGz ? entry.gz : entry.raw;
    const headers = {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Content-Length": body.length,
      "Cache-Control": cacheCtrl,
      ETag: entry.etag,
    };
    if (sendGz) {
      headers["Content-Encoding"] = "gzip";
      headers.Vary = "Accept-Encoding";
    }
    res.writeHead(200, headers);
    res.end(body);
  });
});

server.on("upgrade", (req, socket) => {
  socket.setNoDelay(true);
  const key = req.headers["sec-websocket-key"];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = crypto
    .createHash("sha1")
    .update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
    .digest("base64");

  socket.write(
    "HTTP/1.1 101 Switching Protocols\r\n" +
      "Upgrade: websocket\r\n" +
      "Connection: Upgrade\r\n" +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );

  const client = {
    id: "p_" + (nextClientSeq++),
    socket,
    buffer: Buffer.alloc(0),
    room: null,
    closed: false,
  };

  sendWs(client, { type: "welcome", id: client.id });

  function detachFromRoom() {
    const r = client.room;
    if (!r) return;
    r.clients.delete(client.id);
    r.players.delete(client.id);
    client.room = null;
    if (r.clients.size === 0) {
      rooms.delete(r.code);
      return;
    }
    if (r.hostId === client.id) {
      r.hostId = Array.from(r.clients.keys())[0];
    }
    broadcastRoom(r, {
      type: "room_info",
      code: r.code,
      hostId: r.hostId,
      phase: r.phase,
      players: Array.from(r.players.values()).map((p) => ({
        id: p.id, name: p.name, isBot: p.isBot, prefRole: p.prefRole, score: p.score,
      })),
    });
  }

  function handleClientMsg(msg) {
    if (!msg || typeof msg !== "object") return;

    if (msg.type === "ping") {
      sendWs(client, { type: "pong", t: msg.t });
      return;
    }

    if (msg.type === "create_room" || msg.type === "join_room" || msg.type === "quick_play") {
      detachFromRoom();
      let room = null;
      if (msg.type === "create_room") {
        room = createRoom(client, msg);
      } else if (msg.type === "join_room") {
        room = rooms.get(String(msg.code || "").trim().toUpperCase());
        if (!room) {
          sendWs(client, { type: "error", message: "Không tìm thấy phòng có mã đó." });
          return;
        }
        if (room.clients.size >= 8) {
          sendWs(client, { type: "error", message: "Phòng đã đủ 8 người." });
          return;
        }
      } else {
        for (const r of rooms.values()) {
          if (r.clients.size < 8) { room = r; break; }
        }
        if (!room) room = createRoom(client, msg);
      }

      client.room = room;
      room.clients.set(client.id, client);
      const player = makePlayerRecord(client.id, msg.name, false, msg.prefRole);
      room.players.set(client.id, player);
      if (room.phase === "LOBBY") syncBots(room);
      else {
        // Join mid-match as spectator until next round
        player.role = "spectator";
        player.alive = false;
      }

      sendWs(client, {
        type: "joined",
        code: room.code,
        hostId: room.hostId,
        phase: room.phase,
        youId: client.id,
      });

      broadcastRoom(room, {
        type: "room_info",
        code: room.code,
        hostId: room.hostId,
        phase: room.phase,
        players: Array.from(room.players.values()).map((p) => ({
          id: p.id, name: p.name, isBot: p.isBot, prefRole: p.prefRole, score: p.score,
        })),
      });
      return;
    }

    const room = client.room;
    if (!room) return;
    const p = room.players.get(client.id);

    if (msg.type === "start_game") {
      if (room.hostId === client.id && room.phase === "LOBBY") {
        startRound(room);
      }
    } else if (msg.type === "input" && p && !p.isBot) {
      p.input.f = msg.f;
      p.input.r = msg.r;
      p.input.yaw = msg.yaw;
      if (msg.jump) p.input.jump = true;
    } else if (msg.type === "morph") {
      handleMorph(room, p, msg.disguise);
    } else if (msg.type === "lock") {
      if (p && p.role === "hider" && p.alive) p.locked = !p.locked;
    } else if (msg.type === "taunt") {
      handleTaunt(room, p);
    } else if (msg.type === "attack") {
      handleAttack(room, p);
    } else if (msg.type === "radar") {
      handleRadar(room, p);
    } else if (msg.type === "chat") {
      const text = String(msg.text || "").trim().slice(0, 120);
      if (text) {
        broadcastRoom(room, { type: "chat", name: p ? p.name : "Khách", text });
      }
    }
  }

  socket.on("data", (chunk) => {
    client.buffer = client.buffer.length ? Buffer.concat([client.buffer, chunk]) : chunk;
    parseWsFrames(client, handleClientMsg, () => {
      client.closed = true;
      detachFromRoom();
      socket.destroy();
    });
  });

  socket.on("close", () => {
    client.closed = true;
    detachFromRoom();
  });
  socket.on("error", () => {
    client.closed = true;
    detachFromRoom();
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[DemLangCao] Server listening at http://127.0.0.1:${PORT}`);
});
