using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Net.WebSockets;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using UnityEngine;

namespace VillagePropHunt
{
    [Serializable]
    public class NetPlayerDto
    {
        public string id;
        public string name;
        public bool isBot;
        public string prefRole;
        public int score;

        // Compact 20Hz snapshot fields
        public string n;
        public int b;
        public string r;
        public int a;
        public string d;
        public float x;
        public float y;
        public float z;
        public float ry;
        public int lk;
        public int hp;
        public int mhp;
        public int sc;
        public float tcd;
        public float rcd;
    }

    [Serializable]
    public class NetEventDto
    {
        public string kind;
        public string id;
        public string name;
        public string attackerId;
        public string attackerName;
        public string targetId;
        public string targetName;
        public string disguise;
        public float x;
        public float y;
        public float z;
        public int hp;
        public bool hit;
        public float dist;
        public string dir;
    }

    [Serializable]
    public class NetScoreDto
    {
        public string id;
        public string name;
        public string role;
        public int score;
        public bool alive;
    }

    [Serializable]
    public class ServerMsgDto
    {
        public string type;
        public string id;
        public string code;
        public string hostId;
        public string youId;
        public string phase;
        public float phaseTimer;
        public int roundNum;
        public int aliveHiders;
        public string winner;
        public bool huntersWon;
        public string name;
        public string text;
        public string message;
        public double t;
        public NetPlayerDto[] players;
        public NetEventDto[] events;
        public NetScoreDto[] scores;
    }

    public class VillageNetClient : MonoBehaviour
    {
        public event Action<ServerMsgDto> OnMessage;
        public event Action<string> OnStatus;

        public string YouId { get; private set; }
        public string RoomCode { get; private set; }
        public int PingMs { get; private set; }
        public bool IsOfflineMode { get; private set; }
        public bool IsConnected => IsOfflineMode || (_ws != null && _ws.State == WebSocketState.Open);

        private ClientWebSocket _ws;
        private CancellationTokenSource _cts;
        private readonly ConcurrentQueue<string> _inbox = new ConcurrentQueue<string>();
        private float _pingTimer;

        // Offline fallback simulation state
        private readonly List<NetPlayerDto> _offPlayers = new List<NetPlayerDto>();
        private readonly List<NetEventDto> _offEvents = new List<NetEventDto>();
        private string _offPhase = "LOBBY";
        private float _offTimer;
        private int _offRound;
        private float _offInputF, _offInputR, _offInputYaw;
        private bool _offJump;
        private float _offVy;

        private void Update()
        {
            while (_inbox.TryDequeue(out string raw))
            {
                ServerMsgDto msg = null;
                try { msg = JsonUtility.FromJson<ServerMsgDto>(raw); } catch { }
                if (msg == null) continue;

                if (msg.type == "pong")
                {
                    PingMs = Mathf.Max(1, Mathf.RoundToInt((Time.realtimeSinceStartup - (float)msg.t) * 1000f));
                    continue;
                }
                if (msg.type == "welcome") YouId = msg.id;
                if (msg.type == "joined")
                {
                    RoomCode = msg.code;
                    YouId = msg.youId;
                }
                if (msg.type == "room_info") RoomCode = msg.code;
                OnMessage?.Invoke(msg);
            }

            if (_ws != null && _ws.State == WebSocketState.Open && !IsOfflineMode)
            {
                _pingTimer += Time.unscaledDeltaTime;
                if (_pingTimer >= 2.5f)
                {
                    _pingTimer = 0f;
                    SendRaw($"{{\"type\":\"ping\",\"t\":{Time.realtimeSinceStartup:F3}}}");
                }
            }

            if (IsOfflineMode && _offPhase != "LOBBY")
            {
                StepOfflineMatch(Time.deltaTime);
            }
        }

        private void OnDestroy()
        {
            Disconnect();
        }

        public void Disconnect()
        {
            IsOfflineMode = false;
            try { _cts?.Cancel(); } catch { }
            try { _ws?.Dispose(); } catch { }
            _ws = null;
        }

        public async void ConnectAndPlay(string url, string action, string roomCode, string playerName, int slots, bool fillBots, string prefRole)
        {
            Disconnect();
            _cts = new CancellationTokenSource();
            _ws = new ClientWebSocket();

            try
            {
                OnStatus?.Invoke($"Đang kết nối {url}...");
                await _ws.ConnectAsync(new Uri(url), _cts.Token);
                _ = Task.Run(() => ReceiveLoop(_ws, _cts.Token));

                string safeName = EscapeJson(string.IsNullOrWhiteSpace(playerName) ? "Kỵ Sĩ Unity" : playerName);
                string safeRole = EscapeJson(prefRole ?? "any");
                string safeCode = EscapeJson((roomCode ?? "").Trim().ToUpperInvariant());
                string payload = action == "create_room"
                    ? $"{{\"type\":\"create_room\",\"name\":\"{safeName}\",\"totalSlots\":{slots},\"fillBots\":{(fillBots ? "true" : "false")},\"prefRole\":\"{safeRole}\"}}"
                    : action == "join_room"
                    ? $"{{\"type\":\"join_room\",\"code\":\"{safeCode}\",\"name\":\"{safeName}\",\"prefRole\":\"{safeRole}\"}}"
                    : $"{{\"type\":\"quick_play\",\"name\":\"{safeName}\",\"totalSlots\":{slots},\"fillBots\":{(fillBots ? "true" : "false")},\"prefRole\":\"{safeRole}\"}}";

                await SendAsync(payload);
                if (action == "quick_play")
                {
                    await Task.Delay(180);
                    await SendAsync("{\"type\":\"start_game\"}");
                }
                OnStatus?.Invoke("Đã kết nối WebSocket!");
            }
            catch (Exception ex)
            {
                OnStatus?.Invoke($"Không kết nối được server ({ex.Message}). Dùng nút Chơi Offline nếu chưa bật server.");
                Disconnect();
            }
        }

        private async Task ReceiveLoop(ClientWebSocket ws, CancellationToken token)
        {
            byte[] buf = new byte[16384];
            var sb = new StringBuilder();
            try
            {
                while (!token.IsCancellationRequested && ws.State == WebSocketState.Open)
                {
                    sb.Clear();
                    WebSocketReceiveResult res;
                    do
                    {
                        res = await ws.ReceiveAsync(new ArraySegment<byte>(buf), token);
                        if (res.MessageType == WebSocketMessageType.Close) return;
                        sb.Append(Encoding.UTF8.GetString(buf, 0, res.Count));
                    } while (!res.EndOfMessage);

                    _inbox.Enqueue(sb.ToString());
                }
            }
            catch { }
        }

        private async Task SendAsync(string json)
        {
            if (_ws == null || _ws.State != WebSocketState.Open) return;
            byte[] bytes = Encoding.UTF8.GetBytes(json);
            await _ws.SendAsync(new ArraySegment<byte>(bytes), WebSocketMessageType.Text, true, CancellationToken.None);
        }

        public void SendRaw(string json)
        {
            if (IsOfflineMode) return;
            _ = SendAsync(json);
        }

        public void StartGame()
        {
            if (IsOfflineMode) { StartOfflineRound(); return; }
            SendRaw("{\"type\":\"start_game\"}");
        }

        public void SendInput(float f, float r, float yaw, bool jump)
        {
            if (IsOfflineMode)
            {
                _offInputF = f;
                _offInputR = r;
                _offInputYaw = yaw;
                if (jump) _offJump = true;
                return;
            }
            SendRaw($"{{\"type\":\"input\",\"f\":{f:F2},\"r\":{r:F2},\"yaw\":{yaw:F3},\"jump\":{(jump ? "true" : "false")}}}");
        }

        public void SendMorph(string disguise)
        {
            if (IsOfflineMode)
            {
                var me = _offPlayers.Find(p => p.id == YouId);
                if (me != null && me.r == "hider" && me.a == 1)
                {
                    me.d = disguise;
                    _offEvents.Add(new NetEventDto { kind = "morph", id = me.id, name = me.n, disguise = disguise, x = me.x, y = me.y + 0.4f, z = me.z });
                }
                return;
            }
            SendRaw($"{{\"type\":\"morph\",\"disguise\":\"{EscapeJson(disguise)}\"}}");
        }

        public void SendLock()
        {
            if (IsOfflineMode)
            {
                var me = _offPlayers.Find(p => p.id == YouId);
                if (me != null && me.r == "hider") me.lk = me.lk == 1 ? 0 : 1;
                return;
            }
            SendRaw("{\"type\":\"lock\"}");
        }

        public void SendTaunt()
        {
            if (IsOfflineMode)
            {
                var me = _offPlayers.Find(p => p.id == YouId);
                if (me != null && me.r == "hider" && me.tcd <= 0f)
                {
                    me.tcd = 10f;
                    me.sc += 25;
                    _offEvents.Add(new NetEventDto { kind = "taunt", id = me.id, name = me.n, x = me.x, y = me.y + 0.5f, z = me.z });
                }
                return;
            }
            SendRaw("{\"type\":\"taunt\"}");
        }

        public void SendAttack()
        {
            if (IsOfflineMode)
            {
                var me = _offPlayers.Find(p => p.id == YouId);
                if (me != null && me.r == "hunter" && _offPhase == "HUNTING")
                {
                    float fx = -Mathf.Sin(me.ry), fz = -Mathf.Cos(me.ry);
                    bool hit = false;
                    foreach (var p in _offPlayers)
                    {
                        if (p.r != "hider" || p.a == 0) continue;
                        if (Vector2.Distance(new Vector2(p.x, p.z), new Vector2(me.x, me.z)) < 2.65f)
                        {
                            hit = true;
                            p.hp = Mathf.Max(0, p.hp - 45);
                            me.sc += 30;
                            _offEvents.Add(new NetEventDto { kind = "hit", x = p.x, y = 0.6f, z = p.z });
                            if (p.hp <= 0)
                            {
                                p.a = 0; p.r = "spectator"; me.sc += 120;
                                _offEvents.Add(new NetEventDto { kind = "caught", attackerName = me.n, targetName = p.n, x = p.x, y = 0.7f, z = p.z });
                            }
                        }
                    }
                    _offEvents.Add(new NetEventDto { kind = "attack", id = me.id, x = me.x + fx, y = 0.9f, z = me.z + fz, hit = hit });
                }
                return;
            }
            SendRaw("{\"type\":\"attack\"}");
        }

        public void SendRadar()
        {
            if (IsOfflineMode)
            {
                var me = _offPlayers.Find(p => p.id == YouId);
                if (me != null && me.r == "hunter" && me.rcd <= 0f)
                {
                    me.rcd = 12f;
                    float best = float.MaxValue;
                    string dir = "Không rõ";
                    foreach (var h in _offPlayers)
                    {
                        if (h.r == "hider" && h.a == 1)
                        {
                            float d = Vector2.Distance(new Vector2(me.x, me.z), new Vector2(h.x, h.z));
                            if (d < best)
                            {
                                best = d;
                                float dx = h.x - me.x, dz = h.z - me.z;
                                dir = ((dz < -2 ? "Bắc " : dz > 2 ? "Nam " : "") + (dx > 2 ? "Đông" : dx < -2 ? "Tây" : "")).Trim();
                                if (string.IsNullOrEmpty(dir)) dir = "Ngay gần đây";
                            }
                        }
                    }
                    _offEvents.Add(new NetEventDto { kind = "radar", id = me.id, x = me.x, y = 0.2f, z = me.z, dist = best < 999 ? Mathf.Round(best * 10f) / 10f : -1, dir = dir });
                }
                return;
            }
            SendRaw("{\"type\":\"radar\"}");
        }

        public void SendChat(string text)
        {
            if (IsOfflineMode)
            {
                var me = _offPlayers.Find(p => p.id == YouId);
                OnMessage?.Invoke(new ServerMsgDto { type = "chat", name = me?.n ?? "Bạn", text = text });
                return;
            }
            SendRaw($"{{\"type\":\"chat\",\"text\":\"{EscapeJson(text)}\"}}");
        }

        // ==================== OFFLINE SOLO + BOTS FALLBACK ====================
        public void StartOfflineSolo(string name, string prefRole)
        {
            Disconnect();
            IsOfflineMode = true;
            YouId = "local_1";
            RoomCode = "SOLO";
            PingMs = 0;

            _offPlayers.Clear();
            _offPlayers.Add(new NetPlayerDto { id = YouId, n = string.IsNullOrWhiteSpace(name) ? "Bạn" : name, prefRole = prefRole });
            string[] botNames = { "Cáo Bạc (Bot)", "Mèo Mun (Bot)", "Gỗ Sồi (Bot)", "Lồng Đèn (Bot)", "Sương Đêm (Bot)" };
            for (int i = 0; i < botNames.Length; i++)
            {
                _offPlayers.Add(new NetPlayerDto { id = "bot_" + i, n = botNames[i], b = 1, prefRole = "any" });
            }

            OnMessage?.Invoke(new ServerMsgDto { type = "joined", code = "SOLO", youId = YouId, phase = "LOBBY" });
            StartOfflineRound();
        }

        private void StartOfflineRound()
        {
            _offRound++;
            _offPhase = "HIDING";
            _offTimer = 14f;
            _offEvents.Clear();

            var me = _offPlayers[0];
            bool meHunter = me.prefRole == "hunter";
            for (int i = 0; i < _offPlayers.Count; i++)
            {
                var p = _offPlayers[i];
                bool isHunter = (i == 0 && meHunter) || (!meHunter && i == 1);
                p.r = isHunter ? "hunter" : "hider";
                p.a = 1;
                p.lk = 0;
                p.tcd = 2f;
                p.rcd = 3f;
                if (isHunter)
                {
                    p.hp = p.mhp = 100;
                    p.x = VillageData.HunterSpawn.x;
                    p.z = VillageData.HunterSpawn.y;
                }
                else
                {
                    var dec = VillageData.DecoProps[(i * 7) % VillageData.DecoProps.Length];
                    p.d = dec.type;
                    var spec = VillageData.GetDisguise(p.d);
                    p.hp = p.mhp = spec.maxHp;
                    var sp = VillageData.HiderSpawns[i % VillageData.HiderSpawns.Length];
                    p.x = sp.x; p.z = sp.y;
                    if (p.b == 1) { p.x = dec.x + 1.2f; p.z = dec.z - 0.8f; p.lk = 1; }
                }
            }
            OnMessage?.Invoke(new ServerMsgDto { type = "round_start", roundNum = _offRound, phase = _offPhase, phaseTimer = _offTimer });
        }

        private void StepOfflineMatch(float dt)
        {
            _offTimer -= dt;
            if (_offPhase == "HIDING" && _offTimer <= 0f)
            {
                _offPhase = "HUNTING";
                _offTimer = 120f;
                OnMessage?.Invoke(new ServerMsgDto { type = "phase_change", phase = _offPhase, phaseTimer = _offTimer });
            }

            int aliveHiders = 0;
            foreach (var p in _offPlayers)
            {
                if (p.tcd > 0) p.tcd = Mathf.Max(0, p.tcd - dt);
                if (p.rcd > 0) p.rcd = Mathf.Max(0, p.rcd - dt);
                if (p.r == "hider" && p.a == 1) aliveHiders++;
            }

            if (_offPhase == "HUNTING" && (aliveHiders == 0 || _offTimer <= 0f))
            {
                _offPhase = "ROUND_END";
                _offTimer = 5f;
                var sc = new NetScoreDto[_offPlayers.Count];
                for (int i = 0; i < _offPlayers.Count; i++)
                {
                    sc[i] = new NetScoreDto { id = _offPlayers[i].id, name = _offPlayers[i].n, role = _offPlayers[i].r, score = _offPlayers[i].sc, alive = _offPlayers[i].a == 1 };
                }
                OnMessage?.Invoke(new ServerMsgDto { type = "round_end", winner = aliveHiders == 0 ? "Thợ Săn Thắng!" : "Phe Trốn Thắng!", scores = sc });
                return;
            }
            if (_offPhase == "ROUND_END")
            {
                if (_offTimer <= 0f) StartOfflineRound();
                return;
            }

            // Local player movement
            var me = _offPlayers[0];
            if (!(_offPhase == "HIDING" && me.r == "hunter"))
            {
                if (Mathf.Abs(_offInputF) > 0.05f || Mathf.Abs(_offInputR) > 0.05f)
                {
                    me.lk = 0;
                    float sin = Mathf.Sin(_offInputYaw), cos = Mathf.Cos(_offInputYaw);
                    Vector2 dir = new Vector2(-sin * _offInputF + cos * _offInputR, -cos * _offInputF - sin * _offInputR).normalized;
                    float spd = me.r == "hunter" ? 6.2f : 5.6f;
                    me.x += dir.x * spd * dt;
                    me.z += dir.y * spd * dt;
                    VillageData.ClampPosition(ref me.x, ref me.z, 0.45f);
                }
                if (me.lk == 0) me.ry = _offInputYaw;
                if (_offJump && me.y <= 0.01f) { _offVy = 6.2f; _offJump = false; }
                if (me.y > 0f || _offVy > 0f)
                {
                    _offVy -= 18f * dt;
                    me.y += _offVy * dt;
                    if (me.y <= 0f) { me.y = 0f; _offVy = 0f; }
                }
            }

            OnMessage?.Invoke(new ServerMsgDto
            {
                type = "state",
                phase = _offPhase,
                phaseTimer = _offTimer,
                aliveHiders = aliveHiders,
                players = _offPlayers.ToArray(),
                events = _offEvents.ToArray(),
            });
            _offEvents.Clear();
        }

        private static string EscapeJson(string s)
        {
            return (s ?? "").Replace("\\", "\\\\").Replace("\"", "\\\"");
        }
    }
}
