# 🐺 Đêm Làng Cáo — 3D Online Prop Hunt

Game trốn tìm 3D trực tuyến (**Prop Hunt / Hide & Hunt**) lấy bối cảnh ngôi làng trung cổ ban đêm, hỗ trợ **chơi chéo (cross-play) trực tiếp giữa Web Browser (Three.js) và Unity 6 URP** thông qua máy chủ WebSocket viết bằng **Node.js thuần (0 thư viện npm)**.

---

## Ảnh Thực Tế Đội Chơi Cùng Nhau & Cross-Play

### 1. Sảnh chờ đủ 6 người chơi WebSocket thật (Giao diện mới Google Stitch `Đêm Làng Cáo HUD`)
`Bác Ba Phi` (Host), `Cáo Lửa`, `Mèo Mướp`, `Thùng Rượu`, `Nấm Lùn`, `Đe Sắt` cùng vào phòng với `14/14` model GLB tối ưu nạp sẵn (`✓ Sẵn sàng (14 GLBs)`), hiển thị trên giao diện kính tối viền vàng lồng đèn thiết kế qua Google Stitch (`design/stitch/`).

![Sảnh chờ 6 người chơi Đêm Làng Cáo](docs/evidence/web_lobby_6players.png)

### 2. Pha Ẩn Thân — Ngụy trang quanh giếng làng & chat nhóm trực tiếp
Các thành viên hóa thân thành mèo, nấm, thùng gỗ, đe rèn ngay quảng trường giữa đêm trong lúc `Bác Ba Phi` và `Cáo Lửa` sẵn sàng xuất kích (`Ping: 5ms`, `49 Draw Calls`, `33,557 Triangles`).

![Pha ẩn thân 6 người chơi trên WebGL](docs/evidence/web_team_match_hiding.png)

### 3. Pha Đi Săn — Huýt sáo khiêu khích & VFX Đom Đóm / Sao Bắn Sáng
Thợ Săn xuất kích (`THỢ SĂN ĐANG LÙNG`), `Thùng Rượu` phát `[T] Huýt Sáo` ăn `+25đ` tạo hiệu ứng vòng sóng + hạt sao lấp lánh ngay trên quảng trường.

![Pha đi săn và hiệu ứng VFX trực tiếp](docs/evidence/web_team_hunter_chase.png)

### 4. Unity 6 URP Cross-Play Client (`VillagePropHuntUnity`)
Phiên bản Unity 6 URP dùng cùng bộ scene Blender `village_night.blend` (`14` prefab URP Lit) kết nối trực tiếp vào `ws://127.0.0.1:8099` (đã xác minh nối phòng `44BA` cùng Bot) hoặc chạy Offline với 5 AI Bot.

| Sảnh Lobby Unity 6 URP | Trận Đấu Cross-Play Unity 6 |
|---|---|
| ![Unity Lobby URP](docs/evidence/unity_lobby_urp.png) | ![Unity Gameplay Cross-Play](docs/evidence/unity_gameplay_crossplay.png) |

---

## Bằng Chứng Playtest Multiplayer & QA (`/teamwork`)

Toàn bộ cơ chế mạng, va chạm, kỹ năng và độ ổn định đã được đội ngũ `/teamwork` kiểm thử trực tiếp bằng `6` client WebSocket thật qua `2` hiệp trọn vẹn tại phòng `KVD9`, tiếp nối bằng trận hậu kiểm `QJXM` (`4` người) và kiểm tra trình duyệt Chrome WebGL.

- **Thông số đo được từ server (`20 Hz` authoritative):**
  - Tick broadcast trung bình: **`19.64 Hz`** • Ping RTT cục bộ: **`0.50–0.69 ms`**
  - Tổng sự kiện đồng bộ trong trận `KVD9`: **`204` events** (`morph: 16`, `taunt: 79`, `radar: 24`, `attack: 73`, `hit: 8`, `caught: 4`) + **`26` dòng chat**
  - Trình duyệt Chrome Headless WebGL: `HTTP 200`, nạp đủ `14/14` GLBs, `0` lỗi console/runtime.

### Bảng Điểm Thực Chiến — Phòng `KVD9`

<details>
<summary>Xem bảng điểm Hiệp 1 (Thợ Săn thắng) & Hiệp 2 (Phe Trốn sống sót) + log chat</summary>

#### Hiệp 1 — `Thợ Săn Chiến Thắng!`
| Hạng | Người chơi | Vai trò | Trạng thái | Điểm |
|---|---|---|---|---:|
| 1 | **Bác Ba Phi** | hunter | Sống | **460** |
| 2 | **Cáo Lửa** | hunter | Sống | **460** |
| 3 | **Đe Sắt** | spectator | Bị bắt | **75** |
| 4 | **Mèo Mướp** | spectator | Bị bắt | **50** |
| 5 | **Thùng Rượu** | spectator | Bị bắt | **50** |
| 6 | **Nấm Lùn** | spectator | Bị bắt | **50** |

#### Hiệp 2 — `Phe Trốn Sống Sót!` (`+150đ` sinh tồn)
| Hạng | Người chơi | Vai trò | Trạng thái | Điểm |
|---|---|---|---|---:|
| 1 | **Đe Sắt** | hider | Sống | **575** |
| 2 | **Mèo Mướp** | hider | Sống | **550** |
| 3 | **Thùng Rượu** | hider | Sống | **550** |
| 4 | **Nấm Lùn** | hider | Sống | **550** |
| 5 | **Bác Ba Phi** | hunter | Sống | **460** |
| 6 | **Cáo Lửa** | hunter | Sống | **460** |

#### Trích đoạn chat trong trận `KVD9`
- `Đe Sắt`: *"Đe Sắt nặng ký mà đứng góc lò rèn thì hợp bài luôn!"*
- `Nấm Lùn`: *"Lêu lêu thợ săn ơi, bấm [T] kiếm 25 điểm ngon ơ!"*
- `Bác Ba Phi`: *"Radar báo hướng Bắc Đông cách 7.2m! Chuẩn bị ăn đòn!"*
- `Bác Ba Phi`: *"Úi giời chém hụt vào không khí mất máu rồi, đứng thở hồi sức 4 giây đã!"*
- `Mèo Mướp` / `Thùng Rượu`: *"Á đù bị gõ 45 máu bung khóa rồi! Chạy thôi anh em ơi!"*

</details>

### 8 Lỗi Đã Phát Hiện & Vá Sau Playtest (`Reviewer: APPROVE` · `Challenger: PASS` · `Auditor: CLEAN`)
1. **Va chạm OBB 4 ngôi nhà xoay (`public/js/mapData.js`):** Khớp đúng ma trận xoay `rotY` thay cho AABB (`0` lỗi xuyên tường trên ~`39,000` điểm kiểm thử).
2. **Rò `eventsQueue` sang hiệp sau (`server.js`):** Xả snapshot cuối trước `round_end` và reset hàng đợi event khi sang `startRound`.
3. **Bypass `start_game` không phải Host / giữa trận (`server.js`, `public/js/game.js`):** Chốt chặt `hostId === client.id && phase === "LOBBY"`.
4. **Mất điểm Bot khi qua hiệp mới (`server.js`):** `syncBots` giữ nguyên điểm tích lũy qua từng vòng.
5. **Exploit hồi máu khi đổi vật thể nhỏ (`server.js`):** Thay sàn cứng `10 HP` bằng `Math.max(1, Math.floor(spec.maxHp * hpRatio + 1e-6))`.
6. **Nhảy khi đang khóa góc (`server.js`):** Nhảy tự mở khóa `locked = false`.
7. **Thợ Săn cuối thoát khiến trận treo (`server.js`):** Xử thắng ngay cho Phe Trốn (`+150đ`).
8. **Tối ưu DOM & bộ nhớ Web Client (`public/js/game.js`):** Loại bỏ re-render `#skillBar.innerHTML` 20 lần/giây, `dispose()` geometry/material khi đổi prop, dọn `snapshotMap`, xóa lỗi lobby cũ và reset phím khi `window.blur`.

---

## Tối Ưu Tài Nguyên 3D (Blender 4.5 Headless)

Toàn bộ `14` model Meshy trích từ kho tài nguyên được decimate + nén texture `512px` JPEG (`public/assets/manifest.json`):
- **Tổng dung lượng 14 GLB:** `46,747.0 KB → 1,441.4 KB` (**giảm `96.9%`**)
- **Tổng số lượng Triangles:** `39,081 → 11,730` (**giảm `70.0%`**)
- **Độ lớn toàn bộ thư mục Web Client (`public/`):** `~4.1 MB` • Toàn repo đẩy GitHub (kể cả Blender `.blend` & Unity source): `~19.5 MB`.

---

## Kiến Trúc & Chạy Nhanh (Zero `npm install`)

```bash
git clone https://github.com/HTL2910/Dem-Lang-Cao-PropHunt-3D.git
cd Dem-Lang-Cao-PropHunt-3D
node server.js
# Mặc định chạy tại http://127.0.0.1:8099 (đổi cổng bằng PORT=8099)
```

Mở `http://127.0.0.1:8099` trên nhiều tab trình duyệt (hoặc gửi `?room=XXXX` cho bạn bè), hoặc mở `VillagePropHuntUnity` bằng Unity 6 (`6000.3.13f1`) và bấm Play để vào chung phòng qua `ws://127.0.0.1:8099`.

## Điều Khiển Nhanh

- `WASD` / mũi tên: Di chuyển • Kéo chuột hoặc `[Tab]` để khóa chuột xoay góc nhìn • Cuộn chuột: Zoom
- **Phe Trốn (`Prop`):** Phím `1–8` hoặc `[E]` biến hình giống vật gần nhất, `[F]` khóa góc xoay vật thể, `[T]` huýt sáo (`+25đ`, tạo sóng sonar), `[Space]` nhảy
- **Thợ Săn (`Hunter`):** `Click trái` hoặc `[Space]` đập kiểm tra (trúng `-45 HP`, đập hụt `-8 HP` và hồi `+3 HP/s` sau `4s`), `[Q]` **Radar Đèn Lồng** quét hướng & khoảng cách tới Phe Trốn gần nhất
- `Enter`: Chat nhanh trong phòng • `Low / Med / High`: Đổi chất lượng đồ họa ngay trong trận
