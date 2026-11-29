using System.Collections.Generic;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace VillagePropHunt
{
    public class VillageHUDController : MonoBehaviour
    {
        public Font uiFont;
        public VillageNetClient net;
        public VillageAudioController audioCtrl;
        public VillageGameController gameCtrl;

        private GameObject _lobbyRoot;
        private GameObject _matchRoot;
        private GameObject _roundEndRoot;

        private InputField _nameInput;
        private InputField _urlInput;
        private InputField _codeInput;
        private Dropdown _roleDropdown;
        private Text _lobbyStatusTxt;
        private Text _rosterTxt;
        private GameObject _waitPanel;

        private Text _roleTxt;
        private Text _hpTxt;
        private Image _hpFill;
        private Text _phaseTxt;
        private Text _timerTxt;
        private Text _aliveTxt;
        private Text _scoreTxt;
        private Text _perfTxt;
        private Text _bannerTxt;
        private Text _feedTxt;
        private GameObject _disguiseBarGo;
        private GameObject _hiderSkillsGo;
        private GameObject _hunterSkillsGo;
        private InputField _chatInput;
        private Text _roundWinnerTxt;
        private Text _roundScoresTxt;

        private readonly Queue<string> _feedLines = new Queue<string>();
        private float _bannerTimer;
        private float _fpsTime;
        private int _fpsCount;

        public bool IsTypingChat => _chatInput != null && _chatInput.isFocused;

        private void Start()
        {
            if (uiFont == null) uiFont = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            EnsureEventSystem();
            BuildCanvas();
            net.OnStatus += s => { if (_lobbyStatusTxt != null) _lobbyStatusTxt.text = s; };
        }

        private void EnsureEventSystem()
        {
            if (FindFirstObjectByType<EventSystem>() != null) return;
            var es = new GameObject("EventSystem");
            es.AddComponent<EventSystem>();
            es.AddComponent<StandaloneInputModule>();
        }

        private void BuildCanvas()
        {
            var canvasGo = new GameObject("VillageHUDCanvas");
            var canvas = canvasGo.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            var scaler = canvasGo.AddComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1920, 1080);
            canvasGo.AddComponent<GraphicRaycaster>();

            BuildLobbyPanel(canvasGo.transform);
            BuildMatchHUD(canvasGo.transform);
            BuildRoundEndPanel(canvasGo.transform);

            _lobbyRoot.SetActive(true);
            _matchRoot.SetActive(false);
            _roundEndRoot.SetActive(false);
        }

        private void BuildLobbyPanel(Transform parent)
        {
            _lobbyRoot = MakePanel("LobbyRoot", parent, new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(680, 520), new Color(0.05f, 0.08f, 0.16f, 0.9f));
            MakeText("Title", _lobbyRoot.transform, new Vector2(0, 210), new Vector2(620, 44), "ĐÊM LÀNG CÁO 3D — UNITY + BLENDER", 28, new Color(1f, 0.83f, 0.44f), TextAnchor.MiddleCenter);
            MakeText("Sub", _lobbyRoot.transform, new Vector2(0, 165), new Vector2(620, 36), "Chơi Online qua WebSocket Server (cùng phòng với Web Browser) hoặc Offline với Bot", 15, new Color(0.7f, 0.78f, 0.92f), TextAnchor.MiddleCenter);

            _nameInput = MakeInput("NameIn", _lobbyRoot.transform, new Vector2(-155, 100), new Vector2(290, 42), "Kỵ Sĩ Unity");
            _urlInput = MakeInput("UrlIn", _lobbyRoot.transform, new Vector2(155, 100), new Vector2(290, 42), "ws://127.0.0.1:8099");

            _roleDropdown = MakeDropdown("RoleSel", _lobbyRoot.transform, new Vector2(-155, 42), new Vector2(290, 40), new[] { "Ngẫu nhiên (any)", "Phe Trốn (hider)", "Thợ Săn (hunter)" });
            _codeInput = MakeInput("CodeIn", _lobbyRoot.transform, new Vector2(155, 42), new Vector2(290, 40), "Mã phòng...");

            MakeButton("BtnQuick", _lobbyRoot.transform, new Vector2(-210, -25), new Vector2(190, 46), "Chơi Online", new Color(0.2f, 0.82f, 0.72f), () =>
            {
                net.ConnectAndPlay(_urlInput.text.Trim(), "quick_play", "", _nameInput.text, 6, true, SelectedRole());
            });
            MakeButton("BtnCreate", _lobbyRoot.transform, new Vector2(0, -25), new Vector2(190, 46), "Tạo Phòng", new Color(0.95f, 0.72f, 0.3f), () =>
            {
                net.ConnectAndPlay(_urlInput.text.Trim(), "create_room", "", _nameInput.text, 6, true, SelectedRole());
            });
            MakeButton("BtnJoin", _lobbyRoot.transform, new Vector2(210, -25), new Vector2(190, 46), "Vào Mã Phòng", new Color(0.32f, 0.45f, 0.85f), () =>
            {
                net.ConnectAndPlay(_urlInput.text.Trim(), "join_room", _codeInput.text, _nameInput.text, 6, true, SelectedRole());
            });

            MakeButton("BtnOffline", _lobbyRoot.transform, new Vector2(0, -85), new Vector2(610, 46), "Chơi Offline Ngay Với 5 AI Bot (Không cần Server)", new Color(0.18f, 0.25f, 0.42f), () =>
            {
                net.StartOfflineSolo(_nameInput.text, SelectedRole());
            });

            _lobbyStatusTxt = MakeText("Status", _lobbyRoot.transform, new Vector2(0, -135), new Vector2(620, 32), "Sẵn sàng kết nối", 15, new Color(0.32f, 0.97f, 0.87f), TextAnchor.MiddleCenter);

            _waitPanel = MakePanel("WaitBox", _lobbyRoot.transform, new Vector2(0.5f, 0f), new Vector2(0.5f, 0f), new Vector2(0, 60), new Vector2(610, 96), new Color(0.03f, 0.05f, 0.1f, 0.95f));
            _rosterTxt = MakeText("Roster", _waitPanel.transform, new Vector2(-80, 0), new Vector2(420, 84), "", 14, Color.white, TextAnchor.MiddleLeft);
            MakeButton("BtnStart", _waitPanel.transform, new Vector2(215, 0), new Vector2(150, 46), "Bắt Đầu!", new Color(0.95f, 0.72f, 0.3f), () => net.StartGame());
            _waitPanel.SetActive(false);
        }

        private string SelectedRole()
        {
            return _roleDropdown.value == 1 ? "hider" : _roleDropdown.value == 2 ? "hunter" : "any";
        }

        private void BuildMatchHUD(Transform parent)
        {
            _matchRoot = new GameObject("MatchHUD");
            _matchRoot.transform.SetParent(parent, false);
            var rt = _matchRoot.AddComponent<RectTransform>();
            rt.anchorMin = Vector2.zero; rt.anchorMax = Vector2.one; rt.offsetMin = Vector2.zero; rt.offsetMax = Vector2.zero;

            // Top Left Role & HP
            var tl = MakePanel("TL", _matchRoot.transform, new Vector2(0, 1), new Vector2(0, 1), new Vector2(165, -56), new Vector2(300, 84), new Color(0.05f, 0.08f, 0.16f, 0.82f));
            _roleTxt = MakeText("Role", tl.transform, new Vector2(0, 22), new Vector2(276, 28), "PHE TRỐN", 18, new Color(0.32f, 0.97f, 0.87f), TextAnchor.MiddleLeft);
            var hpBg = MakePanel("HpBg", tl.transform, new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0, -4), new Vector2(272, 14), new Color(1, 1, 1, 0.15f));
            var hpFillGo = MakePanel("HpFill", hpBg.transform, new Vector2(0, 0), new Vector2(1, 1), Vector2.zero, Vector2.zero, new Color(0.32f, 0.97f, 0.87f));
            _hpFill = hpFillGo.GetComponent<Image>();
            _hpTxt = MakeText("HpTxt", tl.transform, new Vector2(0, -24), new Vector2(276, 22), "100 / 100", 14, Color.white, TextAnchor.MiddleLeft);

            // Top Center Phase & Timer
            var tc = MakePanel("TC", _matchRoot.transform, new Vector2(0.5f, 1), new Vector2(0.5f, 1), new Vector2(0, -52), new Vector2(360, 76), new Color(0.05f, 0.08f, 0.16f, 0.82f));
            _phaseTxt = MakeText("Phase", tc.transform, new Vector2(-60, 18), new Vector2(210, 24), "CHỜ ẨN THÂN", 14, new Color(0.32f, 0.97f, 0.87f), TextAnchor.MiddleLeft);
            _timerTxt = MakeText("Timer", tc.transform, new Vector2(-60, -14), new Vector2(210, 36), "18s", 26, new Color(1f, 0.83f, 0.44f), TextAnchor.MiddleLeft);
            _aliveTxt = MakeText("Alive", tc.transform, new Vector2(95, 0), new Vector2(140, 50), "Sống: 0", 18, Color.white, TextAnchor.MiddleRight);

            // Top Right Score & Perf
            var tr = MakePanel("TR", _matchRoot.transform, new Vector2(1, 1), new Vector2(1, 1), new Vector2(-180, -64), new Vector2(330, 100), new Color(0.05f, 0.08f, 0.16f, 0.82f));
            _scoreTxt = MakeText("Score", tr.transform, new Vector2(-70, 26), new Vector2(160, 26), "Điểm: 0", 18, new Color(0.32f, 0.97f, 0.87f), TextAnchor.MiddleLeft);
            _perfTxt = MakeText("Perf", tr.transform, new Vector2(0, -2), new Vector2(304, 24), "FPS: 60 • Ping: 0ms", 14, Color.white, TextAnchor.MiddleLeft);
            MakeButton("BtnQ0", tr.transform, new Vector2(-105, -30), new Vector2(68, 26), "Low", new Color(0.2f, 0.28f, 0.45f), () => gameCtrl.SetQuality(0));
            MakeButton("BtnQ1", tr.transform, new Vector2(-32, -30), new Vector2(68, 26), "Med", new Color(0.2f, 0.45f, 0.55f), () => gameCtrl.SetQuality(1));
            MakeButton("BtnQ2", tr.transform, new Vector2(41, -30), new Vector2(68, 26), "High", new Color(0.2f, 0.28f, 0.45f), () => gameCtrl.SetQuality(2));
            MakeButton("BtnMute", tr.transform, new Vector2(115, -30), new Vector2(68, 26), "Âm", new Color(0.3f, 0.3f, 0.45f), () => audioCtrl.ToggleMute());

            // Left Feed
            var feedGo = MakePanel("Feed", _matchRoot.transform, new Vector2(0, 1), new Vector2(0, 1), new Vector2(185, -210), new Vector2(340, 160), new Color(0, 0, 0, 0.35f));
            _feedTxt = MakeText("FeedTxt", feedGo.transform, Vector2.zero, new Vector2(320, 148), "", 14, new Color(0.85f, 0.92f, 1f), TextAnchor.UpperLeft);

            // Center Banner
            var banGo = MakePanel("Banner", _matchRoot.transform, new Vector2(0.5f, 0.78f), new Vector2(0.5f, 0.78f), Vector2.zero, new Vector2(680, 56), new Color(0.05f, 0.08f, 0.16f, 0.92f));
            _bannerTxt = MakeText("BanTxt", banGo.transform, Vector2.zero, new Vector2(650, 44), "", 20, new Color(1f, 0.83f, 0.44f), TextAnchor.MiddleCenter);
            banGo.SetActive(false);

            // Bottom Disguise Bar (1-8)
            _disguiseBarGo = MakePanel("DisguiseBar", _matchRoot.transform, new Vector2(0.5f, 0), new Vector2(0.5f, 0), new Vector2(0, 96), new Vector2(980, 46), new Color(0.05f, 0.08f, 0.16f, 0.84f));
            for (int i = 0; i < VillageData.Disguises.Length; i++)
            {
                var d = VillageData.Disguises[i];
                float xPos = -420 + i * 120;
                MakeButton($"M_{d.id}", _disguiseBarGo.transform, new Vector2(xPos, 0), new Vector2(112, 34), $"[{i + 1}] {d.label}", new Color(0.16f, 0.24f, 0.42f), () => net.SendMorph(d.id));
            }

            // Bottom Skills + Chat
            var bot = MakePanel("BottomSkills", _matchRoot.transform, new Vector2(0.5f, 0), new Vector2(0.5f, 0), new Vector2(0, 38), new Vector2(980, 54), new Color(0.05f, 0.08f, 0.16f, 0.88f));
            _hiderSkillsGo = new GameObject("HiderSkills");
            _hiderSkillsGo.transform.SetParent(bot.transform, false);
            MakeButton("BtnLock", _hiderSkillsGo.transform, new Vector2(-340, 0), new Vector2(150, 38), "[F] Khóa Góc", new Color(0.22f, 0.48f, 0.62f), () => net.SendLock());
            MakeButton("BtnTaunt", _hiderSkillsGo.transform, new Vector2(-180, 0), new Vector2(150, 38), "[T] Huýt Sáo", new Color(0.9f, 0.68f, 0.25f), () => net.SendTaunt());
            MakeButton("BtnNear", _hiderSkillsGo.transform, new Vector2(-20, 0), new Vector2(150, 38), "[E] Biến Gần", new Color(0.24f, 0.72f, 0.6f), () => gameCtrl.MorphNearest());

            _hunterSkillsGo = new GameObject("HunterSkills");
            _hunterSkillsGo.transform.SetParent(bot.transform, false);
            MakeButton("BtnAtk", _hunterSkillsGo.transform, new Vector2(-260, 0), new Vector2(210, 38), "[Space/Click] Đập Kiểm Tra", new Color(0.9f, 0.35f, 0.42f), () => net.SendAttack());
            MakeButton("BtnRad", _hunterSkillsGo.transform, new Vector2(-40, 0), new Vector2(200, 38), "[Q] Radar Đèn Lồng", new Color(0.2f, 0.78f, 0.72f), () => net.SendRadar());

            _chatInput = MakeInput("ChatIn", bot.transform, new Vector2(210, 0), new Vector2(250, 36), "Chat (Enter)...");
            _chatInput.onEndEdit.AddListener(val =>
            {
                if (!string.IsNullOrWhiteSpace(val) && (Input.GetKeyDown(KeyCode.Return) || Input.GetKeyDown(KeyCode.KeypadEnter)))
                {
                    net.SendChat(val);
                    _chatInput.text = "";
                }
            });
            MakeButton("BtnCursor", bot.transform, new Vector2(405, 0), new Vector2(125, 36), "[Tab] Chuột", new Color(0.22f, 0.28f, 0.44f), () => gameCtrl.SetCursorLock(!gameCtrl.CursorLocked));
        }

        private void BuildRoundEndPanel(Transform parent)
        {
            _roundEndRoot = MakePanel("RoundEnd", parent, new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(540, 340), new Color(0.05f, 0.08f, 0.16f, 0.94f));
            _roundWinnerTxt = MakeText("Win", _roundEndRoot.transform, new Vector2(0, 125), new Vector2(500, 44), "KẾT THÚC HIỆP", 26, new Color(1f, 0.83f, 0.44f), TextAnchor.MiddleCenter);
            _roundScoresTxt = MakeText("Scores", _roundEndRoot.transform, new Vector2(0, -10), new Vector2(480, 210), "", 17, Color.white, TextAnchor.UpperCenter);
        }

        public void OnJoinedRoom(string code)
        {
            _waitPanel.SetActive(true);
            _lobbyStatusTxt.text = $"Đã vào phòng {code}!";
        }

        public void UpdateRoster(string code, string hostId, NetPlayerDto[] players)
        {
            _waitPanel.SetActive(true);
            var names = new List<string>();
            if (players != null)
            {
                foreach (var p in players) names.Add((p.id == hostId ? "* " : "") + (string.IsNullOrEmpty(p.name) ? p.n : p.name));
            }
            _rosterTxt.text = $"Phòng {code} ({names.Count}): " + string.Join(", ", names);
        }

        public void ShowMatchHUD()
        {
            _lobbyRoot.SetActive(false);
            _roundEndRoot.SetActive(false);
            _matchRoot.SetActive(true);
        }

        public void UpdateMatchHeader(string phase, float timer, int aliveHiders)
        {
            _phaseTxt.text = phase == "HIDING" ? "CHỜ ẨN THÂN" : phase == "HUNTING" ? "THỢ SĂN ĐANG LÙNG" : phase;
            _timerTxt.text = $"{Mathf.CeilToInt(timer)}s";
            _aliveTxt.text = $"Trốn: {aliveHiders}";
        }

        public void UpdatePersonalHUD(NetPlayerDto p)
        {
            bool isHunter = p.r == "hunter";
            bool isHider = p.r == "hider" && p.a == 1;
            _roleTxt.text = isHunter ? "THỢ SĂN" : p.r == "spectator" ? "KHÁN GIẢ" : "PHE TRỐN";
            _roleTxt.color = isHunter ? new Color(1f, 0.45f, 0.56f) : new Color(0.32f, 0.97f, 0.87f);

            float ratio = Mathf.Clamp01((float)p.hp / Mathf.Max(1, p.mhp));
            _hpFill.rectTransform.anchorMax = new Vector2(ratio, 1f);
            _hpTxt.text = $"{p.hp} / {p.mhp}" + (p.lk == 1 ? " • ĐÃ KHÓA GÓC" : "");
            _scoreTxt.text = $"Điểm: {p.sc}";

            _disguiseBarGo.SetActive(isHider);
            _hiderSkillsGo.SetActive(isHider);
            _hunterSkillsGo.SetActive(isHunter);
        }

        public void ShowRoundEnd(string winner, NetScoreDto[] scores)
        {
            _roundWinnerTxt.text = winner;
            var lines = new List<string>();
            if (scores != null)
            {
                foreach (var s in scores) lines.Add($"{s.name} ({s.role}) — {s.score} điểm");
            }
            _roundScoresTxt.text = string.Join("\n", lines);
            _roundEndRoot.SetActive(true);
        }

        public void ShowLobbyError(string err)
        {
            if (_lobbyStatusTxt != null) _lobbyStatusTxt.text = err;
        }

        public void AddFeed(string line)
        {
            _feedLines.Enqueue(line);
            while (_feedLines.Count > 5) _feedLines.Dequeue();
            if (_feedTxt != null) _feedTxt.text = string.Join("\n", _feedLines);
        }

        public void ShowBanner(string msg, float sec)
        {
            if (_bannerTxt == null) return;
            _bannerTxt.transform.parent.gameObject.SetActive(true);
            _bannerTxt.text = msg;
            _bannerTimer = sec;
        }

        private void Update()
        {
            if (_bannerTimer > 0f)
            {
                _bannerTimer -= Time.unscaledDeltaTime;
                if (_bannerTimer <= 0f && _bannerTxt != null)
                    _bannerTxt.transform.parent.gameObject.SetActive(false);
            }

            _fpsCount++;
            _fpsTime += Time.unscaledDeltaTime;
            if (_fpsTime >= 0.35f)
            {
                int fps = Mathf.RoundToInt(_fpsCount / _fpsTime);
                if (_perfTxt != null)
                    _perfTxt.text = $"FPS: {fps} • Ping: {(net.IsOfflineMode ? "Offline" : net.PingMs + "ms")}";
                _fpsCount = 0;
                _fpsTime = 0f;
            }
        }

        // ==================== COMPACT UI FACTORY ====================
        private GameObject MakePanel(string name, Transform parent, Vector2 anchorMin, Vector2 anchorMax, Vector2 pos, Vector2 size, Color col)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var rt = go.AddComponent<RectTransform>();
            rt.anchorMin = anchorMin; rt.anchorMax = anchorMax;
            rt.anchoredPosition = pos; rt.sizeDelta = size;
            var img = go.AddComponent<Image>();
            img.color = col;
            return go;
        }

        private Text MakeText(string name, Transform parent, Vector2 pos, Vector2 size, string text, int fontSize, Color col, TextAnchor align)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var rt = go.AddComponent<RectTransform>();
            rt.anchoredPosition = pos; rt.sizeDelta = size;
            var t = go.AddComponent<Text>();
            t.font = uiFont; t.text = text; t.fontSize = fontSize; t.color = col; t.alignment = align;
            return t;
        }

        private void MakeButton(string name, Transform parent, Vector2 pos, Vector2 size, string label, Color bgCol, UnityEngine.Events.UnityAction onClick)
        {
            var go = MakePanel(name, parent, new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), pos, size, bgCol);
            var btn = go.AddComponent<Button>();
            btn.onClick.AddListener(onClick);
            MakeText("Txt", go.transform, Vector2.zero, size - new Vector2(8, 4), label, 14, Color.white, TextAnchor.MiddleCenter);
        }

        private InputField MakeInput(string name, Transform parent, Vector2 pos, Vector2 size, string initial)
        {
            var go = MakePanel(name, parent, new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), pos, size, new Color(0.03f, 0.05f, 0.1f, 0.96f));
            var txt = MakeText("Text", go.transform, Vector2.zero, size - new Vector2(16, 8), "", 15, Color.white, TextAnchor.MiddleLeft);
            txt.supportRichText = false;
            var inf = go.AddComponent<InputField>();
            inf.textComponent = txt;
            inf.text = initial;
            return inf;
        }

        private Dropdown MakeDropdown(string name, Transform parent, Vector2 pos, Vector2 size, string[] options)
        {
            var go = MakePanel(name, parent, new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), pos, size, new Color(0.03f, 0.05f, 0.1f, 0.96f));
            var label = MakeText("Label", go.transform, Vector2.zero, size - new Vector2(16, 8), options[0], 14, Color.white, TextAnchor.MiddleLeft);
            var tmpl = MakePanel("Template", go.transform, new Vector2(0, 0), new Vector2(1, 0), new Vector2(0, -60), new Vector2(0, 120), new Color(0.05f, 0.08f, 0.16f, 0.98f));
            var content = MakePanel("Content", tmpl.transform, new Vector2(0, 1), new Vector2(1, 1), Vector2.zero, new Vector2(0, 90), Color.clear);
            var itemGo = MakePanel("Item", content.transform, new Vector2(0, 0.5f), new Vector2(1, 0.5f), Vector2.zero, new Vector2(0, 30), new Color(0.12f, 0.18f, 0.34f, 0.9f));
            itemGo.AddComponent<Toggle>();
            var itemLbl = MakeText("Item Label", itemGo.transform, Vector2.zero, new Vector2(260, 28), "", 14, Color.white, TextAnchor.MiddleLeft);
            tmpl.SetActive(false);

            var dd = go.AddComponent<Dropdown>();
            dd.captionText = label;
            dd.template = tmpl.GetComponent<RectTransform>();
            dd.itemText = itemLbl;
            dd.options.Clear();
            foreach (var o in options) dd.options.Add(new Dropdown.OptionData(o));
            return dd;
        }
    }
}
