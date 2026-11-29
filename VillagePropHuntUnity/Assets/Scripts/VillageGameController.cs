using System;
using System.Collections.Generic;
using UnityEngine;

namespace VillagePropHunt
{
    public class VillageGameController : MonoBehaviour
    {
        [Serializable]
        public struct ModelEntry
        {
            public string key;
            public GameObject prefab;
        }

        public ModelEntry[] modelEntries;
        public VillageNetClient net;
        public VillageVFXController vfx;
        public VillageAudioController audioCtrl;
        public VillageHUDController hud;

        public Camera mainCam;
        public Light moonLight;

        private readonly Dictionary<string, GameObject> _prefabs = new Dictionary<string, GameObject>();

        private class EntityVisual
        {
            public GameObject root;
            public string role;
            public string disguise;
            public Vector3 targetPos;
            public float targetRotY;
            public bool alive;
        }

        private readonly Dictionary<string, EntityVisual> _visuals = new Dictionary<string, EntityVisual>();
        private readonly Dictionary<string, NetPlayerDto> _latestPlayers = new Dictionary<string, NetPlayerDto>();

        public string Phase { get; private set; } = "LOBBY";
        public string MyRole { get; private set; } = "hider";
        public bool MyAlive { get; private set; } = true;
        public bool CursorLocked { get; private set; }

        private float _camYaw;
        private float _camPitch = 0.34f;
        private float _camDist = 4.6f;
        private bool _jumpQueued;
        private float _inputAccum;
        private float _stepTimer;
        private float _elapsed;

        private void Awake()
        {
            if (modelEntries != null)
            {
                foreach (var e in modelEntries)
                {
                    if (!string.IsNullOrEmpty(e.key) && e.prefab != null)
                        _prefabs[e.key] = e.prefab;
                }
            }
            if (mainCam == null) mainCam = Camera.main;
        }

        private void Start()
        {
            net.OnMessage += HandleNetMessage;
        }

        private void OnDestroy()
        {
            if (net != null) net.OnMessage -= HandleNetMessage;
        }

        public void SetCursorLock(bool locked)
        {
            CursorLocked = locked;
            Cursor.lockState = locked ? CursorLockMode.Locked : CursorLockMode.None;
            Cursor.visible = !locked;
        }

        public void SetQuality(int level)
        {
            QualitySettings.SetQualityLevel(Mathf.Clamp(level, 0, QualitySettings.names.Length - 1), true);
            if (moonLight != null)
                moonLight.shadows = level == 0 ? LightShadows.None : LightShadows.Soft;
        }

        private void HandleNetMessage(ServerMsgDto msg)
        {
            switch (msg.type)
            {
                case "joined":
                    hud.OnJoinedRoom(msg.code);
                    break;
                case "room_info":
                    if (msg.phase == "LOBBY") hud.UpdateRoster(msg.code, msg.hostId, msg.players);
                    break;
                case "round_start":
                    Phase = msg.phase;
                    hud.ShowMatchHUD();
                    hud.ShowBanner($"Hiệp {msg.roundNum}: Phe Trốn có {Mathf.RoundToInt(msg.phaseTimer)}s ẩn thân!", 3.5f);
                    break;
                case "phase_change":
                    Phase = msg.phase;
                    if (msg.phase == "HUNTING")
                    {
                        audioCtrl.Play("radar", 0.5f);
                        hud.ShowBanner("Thợ Săn đã xuất kích! Giữ nguyên vị trí hoặc chạy trốn!", 3.5f);
                    }
                    break;
                case "state":
                    SyncState(msg);
                    break;
                case "round_end":
                    Phase = "ROUND_END";
                    audioCtrl.Play("win", 0.6f);
                    hud.ShowRoundEnd(msg.winner, msg.scores);
                    break;
                case "chat":
                    hud.AddFeed($"{msg.name}: {msg.text}");
                    break;
                case "error":
                    hud.ShowLobbyError(msg.message);
                    break;
            }
        }

        private void SyncState(ServerMsgDto snap)
        {
            Phase = snap.phase;
            hud.UpdateMatchHeader(snap.phase, snap.phaseTimer, snap.aliveHiders);

            var seen = new HashSet<string>();
            if (snap.players != null)
            {
                foreach (var p in snap.players)
                {
                    seen.Add(p.id);
                    _latestPlayers[p.id] = p;

                    if (p.id == net.YouId)
                    {
                        MyRole = p.r;
                        MyAlive = p.a == 1;
                        hud.UpdatePersonalHUD(p);
                    }

                    bool visible = p.a == 1 && p.r != "spectator";
                    if (!_visuals.TryGetValue(p.id, out var vis) || vis.role != p.r || (p.r == "hider" && vis.disguise != p.d))
                    {
                        if (vis != null && vis.root != null) Destroy(vis.root);
                        vis = CreateEntityVisual(p);
                        _visuals[p.id] = vis;
                    }
                    vis.root.SetActive(visible);
                    vis.alive = p.a == 1;
                    vis.targetPos = new Vector3(p.x, p.y, p.z);
                    vis.targetRotY = p.ry;
                }
            }

            var toRemove = new List<string>();
            foreach (var kv in _visuals)
            {
                if (!seen.Contains(kv.Key))
                {
                    if (kv.Value.root != null) Destroy(kv.Value.root);
                    toRemove.Add(kv.Key);
                }
            }
            foreach (var k in toRemove) _visuals.Remove(k);

            if (snap.events != null)
            {
                foreach (var ev in snap.events)
                {
                    Vector3 ep = new Vector3(ev.x, ev.y, ev.z);
                    if (ev.kind == "morph") { vfx.PlayMorph(ep); audioCtrl.Play("morph", 0.45f); }
                    else if (ev.kind == "taunt") { vfx.PlayTaunt(ep); audioCtrl.Play("taunt", 0.55f); hud.AddFeed($"{ev.name} vừa huýt sáo khiêu khích!"); }
                    else if (ev.kind == "attack") { audioCtrl.Play("hit", ev.hit ? 0.65f : 0.28f); if (ev.hit) vfx.PlayHit(ep, false); }
                    else if (ev.kind == "caught") { vfx.PlayHit(ep, true); audioCtrl.Play("win", 0.55f); hud.AddFeed($"{ev.attackerName} bắt gọn {ev.targetName}!"); }
                    else if (ev.kind == "radar")
                    {
                        vfx.PlayRadar(ep);
                        audioCtrl.Play("radar", 0.55f);
                        if (ev.id == net.YouId)
                        {
                            string info = ev.dist >= 0 ? $"Radar: Cách {ev.dist:F1}m ({ev.dir})" : "Radar: Không còn mục tiêu!";
                            hud.ShowBanner(info, 3.5f);
                            hud.AddFeed(info);
                        }
                    }
                }
            }
        }

        private EntityVisual CreateEntityVisual(NetPlayerDto p)
        {
            var root = new GameObject($"Entity_{p.id}");
            string key = p.r == "hunter" ? "hunter_knight" : VillageData.GetDisguise(p.d).modelKey;
            if (_prefabs.TryGetValue(key, out var prefab))
            {
                var inst = Instantiate(prefab, root.transform);
                inst.transform.localPosition = Vector3.zero;
                inst.transform.localRotation = Quaternion.identity;
            }
            else
            {
                var fallback = GameObject.CreatePrimitive(PrimitiveType.Capsule);
                fallback.transform.SetParent(root.transform, false);
                fallback.transform.localPosition = new Vector3(0f, 0.7f, 0f);
            }

            if (p.r == "hunter")
            {
                var lanternGo = new GameObject("HunterLantern");
                lanternGo.transform.SetParent(root.transform, false);
                lanternGo.transform.localPosition = new Vector3(0.45f, 1.05f, -0.3f);
                var pt = lanternGo.AddComponent<Light>();
                pt.type = LightType.Point;
                pt.color = new Color(1f, 0.78f, 0.38f);
                pt.range = 8f;
                pt.intensity = 2.8f;
            }

            if (p.id == net.YouId)
            {
                var ring = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
                Destroy(ring.GetComponent<Collider>());
                ring.transform.SetParent(root.transform, false);
                ring.transform.localPosition = new Vector3(0f, 0.02f, 0f);
                ring.transform.localScale = new Vector3(1.1f, 0.015f, 1.1f);
                var rMat = new Material(Shader.Find("Universal Render Pipeline/Unlit"));
                rMat.color = new Color(0.2f, 0.95f, 0.85f, 0.6f);
                ring.GetComponent<Renderer>().material = rMat;
            }

            root.transform.position = new Vector3(p.x, p.y, p.z);
            return new EntityVisual
            {
                root = root,
                role = p.r,
                disguise = p.d,
                targetPos = root.transform.position,
                targetRotY = p.ry,
                alive = p.a == 1,
            };
        }

        private void Update()
        {
            _elapsed += Time.deltaTime;
            bool inMatch = Phase != "LOBBY";

            if (inMatch && !hud.IsTypingChat)
            {
                HandleMatchInput();
            }

            // Smooth interpolation matching server forward vector (-sin(ry), -cos(ry))
            float alpha = 1f - Mathf.Exp(-Time.deltaTime * 14f);
            foreach (var vis in _visuals.Values)
            {
                if (!vis.root.activeSelf) continue;
                vis.root.transform.position = Vector3.Lerp(vis.root.transform.position, vis.targetPos, alpha);
                float targetDeg = Mathf.Atan2(-Mathf.Sin(vis.targetRotY), -Mathf.Cos(vis.targetRotY)) * Mathf.Rad2Deg;
                Quaternion targetQ = Quaternion.Euler(0f, targetDeg, 0f);
                vis.root.transform.rotation = Quaternion.Slerp(vis.root.transform.rotation, targetQ, alpha);
            }

            // Camera positioning
            if (mainCam != null)
            {
                if (inMatch && net.YouId != null && _visuals.TryGetValue(net.YouId, out var meVis))
                {
                    Vector3 p = meVis.root.transform.position;
                    float cp = Mathf.Cos(_camPitch);
                    float sp = Mathf.Sin(_camPitch);
                    mainCam.transform.position = new Vector3(
                        p.x + Mathf.Sin(_camYaw) * _camDist * cp,
                        p.y + 0.9f + sp * _camDist,
                        p.z + Mathf.Cos(_camYaw) * _camDist * cp
                    );
                    mainCam.transform.LookAt(p + new Vector3(0f, 0.85f, 0f));
                }
                else
                {
                    float a = _elapsed * 0.16f;
                    mainCam.transform.position = new Vector3(Mathf.Sin(a) * 14.5f, 6.2f, Mathf.Cos(a) * 14.5f);
                    mainCam.transform.LookAt(new Vector3(0f, 1.4f, -2.5f));
                }
            }
        }

        private void HandleMatchInput()
        {
            if (Input.GetKeyDown(KeyCode.Tab)) SetCursorLock(!CursorLocked);

            if (CursorLocked || Input.GetMouseButton(0) || Input.GetMouseButton(1))
            {
                _camYaw -= Input.GetAxis("Mouse X") * (CursorLocked ? 0.045f : 0.075f);
                _camPitch = Mathf.Clamp(_camPitch - Input.GetAxis("Mouse Y") * (CursorLocked ? 0.04f : 0.06f), 0.05f, 1.15f);
            }

            float scroll = Input.GetAxis("Mouse ScrollWheel");
            if (Mathf.Abs(scroll) > 0.001f)
            {
                _camDist = Mathf.Clamp(_camDist - scroll * 3.5f, 2.2f, 8.8f);
            }

            if (Input.GetKeyDown(KeyCode.Space))
            {
                if (MyRole == "hunter") net.SendAttack();
                else _jumpQueued = true;
            }
            if (CursorLocked && Input.GetMouseButtonDown(0) && MyRole == "hunter") net.SendAttack();
            if (Input.GetKeyDown(KeyCode.F)) net.SendLock();
            if (Input.GetKeyDown(KeyCode.T)) net.SendTaunt();
            if (Input.GetKeyDown(KeyCode.Q)) net.SendRadar();
            if (Input.GetKeyDown(KeyCode.E)) MorphNearest();

            for (int i = 0; i < VillageData.Disguises.Length; i++)
            {
                if (Input.GetKeyDown(KeyCode.Alpha1 + i))
                {
                    net.SendMorph(VillageData.Disguises[i].id);
                }
            }

            _inputAccum += Time.deltaTime;
            if (_inputAccum >= 0.05f)
            {
                _inputAccum = 0f;
                float f = (Input.GetKey(KeyCode.W) || Input.GetKey(KeyCode.UpArrow) ? 1f : 0f) -
                          (Input.GetKey(KeyCode.S) || Input.GetKey(KeyCode.DownArrow) ? 1f : 0f);
                float r = (Input.GetKey(KeyCode.D) || Input.GetKey(KeyCode.RightArrow) ? 1f : 0f) -
                          (Input.GetKey(KeyCode.A) || Input.GetKey(KeyCode.LeftArrow) ? 1f : 0f);
                net.SendInput(f, r, _camYaw, _jumpQueued);
                _jumpQueued = false;

                if ((Mathf.Abs(f) > 0.1f || Mathf.Abs(r) > 0.1f) && MyAlive && Time.time - _stepTimer > 0.38f)
                {
                    audioCtrl.Play("step", 0.22f);
                    _stepTimer = Time.time;
                }
            }
        }

        public void MorphNearest()
        {
            if (net.YouId == null || !_latestPlayers.TryGetValue(net.YouId, out var me)) return;
            string best = "barrel";
            float bestD = float.MaxValue;
            foreach (var dp in VillageData.DecoProps)
            {
                float d = Vector2.Distance(new Vector2(dp.x, dp.z), new Vector2(me.x, me.z));
                if (d < bestD) { bestD = d; best = dp.type; }
            }
            net.SendMorph(best);
        }
    }
}
