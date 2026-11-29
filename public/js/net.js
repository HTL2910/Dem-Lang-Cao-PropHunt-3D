(function () {
  "use strict";

  class NetClient {
    constructor() {
      this.ws = null;
      this.youId = null;
      this.roomCode = null;
      this.hostId = null;
      this.pingMs = 0;
      this.handlers = Object.create(null);
      this._pingTimer = null;
    }

    on(type, fn) {
      this.handlers[type] = fn;
    }

    emitLocal(type, data) {
      if (this.handlers[type]) this.handlers[type](data);
    }

    connect() {
      return new Promise((resolve, reject) => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          resolve();
          return;
        }
        const proto = window.location.protocol === "https:" ? "wss://" : "ws://";
        const ws = new WebSocket(proto + window.location.host);
        this.ws = ws;

        ws.addEventListener("open", () => {
          this._startPing();
          resolve();
        });
        ws.addEventListener("error", (err) => reject(err));
        ws.addEventListener("close", () => {
          clearInterval(this._pingTimer);
          this.emitLocal("disconnect", {});
        });
        ws.addEventListener("message", (ev) => {
          let msg;
          try { msg = JSON.parse(ev.data); } catch (_) { return; }
          if (msg.type === "pong") {
            this.pingMs = Math.max(1, Math.round(performance.now() - msg.t));
            return;
          }
          if (msg.type === "welcome") this.youId = msg.id;
          if (msg.type === "joined") {
            this.roomCode = msg.code;
            this.hostId = msg.hostId;
            this.youId = msg.youId;
          }
          if (msg.type === "room_info") {
            this.roomCode = msg.code;
            this.hostId = msg.hostId;
          }
          this.emitLocal(msg.type, msg);
        });
      });
    }

    _startPing() {
      clearInterval(this._pingTimer);
      this._pingTimer = setInterval(() => {
        this.send({ type: "ping", t: performance.now() });
      }, 2500);
    }

    send(obj) {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify(obj));
      }
    }

    createRoom(name, totalSlots, fillBots, prefRole) {
      return this.connect().then(() => {
        this.send({ type: "create_room", name, totalSlots, fillBots, prefRole });
      });
    }

    joinRoom(code, name, prefRole) {
      return this.connect().then(() => {
        this.send({ type: "join_room", code, name, prefRole });
      });
    }

    quickPlay(name, totalSlots, fillBots, prefRole) {
      return this.connect().then(() => {
        this.send({ type: "quick_play", name, totalSlots, fillBots, prefRole });
      });
    }

    startGame() { this.send({ type: "start_game" }); }
    sendInput(f, r, yaw, jump) { this.send({ type: "input", f, r, yaw, jump }); }
    morph(disguise) { this.send({ type: "morph", disguise }); }
    toggleLock() { this.send({ type: "lock" }); }
    taunt() { this.send({ type: "taunt" }); }
    attack() { this.send({ type: "attack" }); }
    radar() { this.send({ type: "radar" }); }
    sendChat(text) { this.send({ type: "chat", text }); }
  }

  window.NetClient = NetClient;
})();
