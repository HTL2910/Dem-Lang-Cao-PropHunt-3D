# 🐺 Đêm Làng Cáo — 3D Online Prop Hunt

Game trốn tìm 3D trực tuyến (**Prop Hunt / Hide & Hunt**) lấy bối cảnh ngôi làng trung cổ ban đêm, hỗ trợ **chơi chéo (cross-play) trực tiếp giữa Web Browser (Three.js) và Unity 6 URP** thông qua máy chủ WebSocket viết bằng **Node.js thuần (0 thư viện npm)**.

---

## Kiến trúc dự án

- **`server.js`**: Máy chủ HTTP + RFC 6455 WebSocket authoritative tick `20 Hz`, chia phòng theo mã 4 ký tự, hỗ trợ AI Bot tự lấp chỗ trống (chơi 1 người hoặc 2–8 bạn bè).
- **`public/` (Web 3D Client)**:
  - `js/mapData.js`: Dữ liệu bản đồ chung (`42m × 42m`), 8 dạng hóa thân, công trình xoay OBB, 40 vật mồi và hàm kẹp va chạm.
  - `js/net.js`, `js/audio.js`, `js/vfx.js`, `js/game.js`: Three.js client kèm đom đóm GPU shader, hiệu ứng biến hình/huýt sáo/Radar đèn lồng và HUD đo `FPS / Ping / Draw Calls / Triangles`.
  - `assets/models/`: 14 file `.glb` tối ưu qua Blender (`46.7 MB → 1.44 MB`, giảm `96.9%`).
- **`VillagePropHuntUnity/` (Unity 6 URP Client)** & **`assets/village_night.blend`**:
  - Scene `Assets/Scenes/VillagePropHunt.unity`, 14 prefab URP Lit và `ClientWebSocket` nối cùng phòng WebSocket `ws://127.0.0.1:8099` hoặc chế độ Offline 5 Bot.
- **`tools/`**: Script Blender headless tối ưu `.glb` (`build_village_assets.py`) và xuất `.fbx` + `.blend` cho Unity (`export_unity_village_fbx.py`).

## Chạy nhanh (Zero npm install)

```bash
node server.js
# Mặc định lắng nghe tại http://127.0.0.1:8099 (đổi cổng qua biến PORT=8099)
```

Mở `http://127.0.0.1:8099` trên 2 tab trình duyệt (hoặc bấm Play trong `VillagePropHuntUnity` kết nối `ws://127.0.0.1:8099`) để chơi chung phòng.

## Điều khiển cơ bản

- `WASD` / mũi tên: Di chuyển • Kéo chuột hoặc `[Tab]` để khóa chuột xoay góc nhìn
- **Phe Trốn (`Prop`):** Phím `1–8` hoặc `[E]` hóa thân, `[F]` khóa góc xoay vật thể, `[T]` huýt sáo (`+25đ`), `[Space]` nhảy
- **Thợ Săn (`Hunter`):** `Click trái` hoặc `[Space]` đập kiểm tra (trúng `-45 HP`, trượt tự mất `8 HP`), `[Q]` **Radar Đèn Lồng** quét hướng & khoảng cách
