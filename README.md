# 🎬 StreamLayout Studio - Chrome & Brave Extension
### Visual Streamer Cropper, Live Portrait Preview, Neon Glow & Millisecond Caption Studio

A professional Chrome & Brave Extension (Manifest V3) based on the Twitch "Create Clip" modal pattern. It enables clippers to interactively crop streamer facecam and gameplay footage, select 1-click layout presets, toggle Streamer at Top vs Bottom, preview portrait layouts (9:16 Shorts/Reels/TikTok) with live video, configure animated neon light boundaries and millisecond word-synced subtitles, and export layout profiles directly into the Antigravity automated video pipeline.

---

## ✨ Features

- **⚡ 5 One-Click Layout Presets**:
  - `⬆️ Streamer Top (Standard 9:16)`: Facecam in upper tier (35%), Gameplay in lower tier (65%).
  - `⬇️ Streamer Bottom (Reaction 9:16)`: Gameplay in upper tier (65%), Facecam in lower tier (35%).
  - `⚖️ 50 / 50 Equal Split`: Balanced half-and-half layout with center divider.
  - `🔲 Floating PiP Cam`: Fullscreen 9:16 gameplay with a rounded floating Facecam box.
  - `🎬 Cinema Fullscreen`: Clean 9:16 vertical crop of pure gameplay with zero distractions.
- **Top vs Bottom Position Selector**:
  - Switch between **Streamer at Top (Game Below)** and **Streamer at Bottom (Game Above)** with one click.
  - Bounding boxes and live canvas guides dynamically adapt:
    - **Pink Box**: Always tracks the Streamer Facecam (`#ff2bd6`).
    - **Cyan Box**: Always tracks the Main Gameplay (`#00e5ff`).
    - **Orange Box**: Optional overlay badge (chat, alerts, webcam logo).
- **Live Portrait Preview (9:16, 4:5, 3:4, 1:1)**:
  - Real-time video feeds rendered simultaneously into both slots.
  - Draggable split divider handle on the portrait canvas.
  - Background options: Blurred stream, solid color, or ambient gradient.
- **8 Animated Neon Glow Border Styles**:
  - *Solid Glow*, *Pulsing Tube*, *Flicker*, *Spinning Conic Gradient*, *RGB Rainbow*, *Double Line Laser*, *Running Dashed*, *Corner Brackets*.
  - Full color swatches (Cyan `#00f0ff`, Magenta `#ff2bd6`, Acid Green `#39ff14`, Gold `#ffee00`, Fire Red `#ff1744`, Ultra Violet `#9147ff`, and custom color picker).
  - Automatically wraps around the Streamer tier (whether placed at Top or Bottom).
- **8 Millisecond Word-by-Word Caption Styles**:
  - *1 word · Pop*, *1 word · Color Box*, *1 word · Neon Glow*, *Karaoke Highlight*, *Bold · Active Pops (Hormozi)*, *Highlighter Bar*, *Classic Subtitle*, *Typewriter*.
  - Live preview with sample animated words or live YouTube captions (`CC`).
  - Vertical positioning slider with safe-zone clamping.
- **Title Banner & Overlay Placement**:
  - Banner bar, Pill badge, Outline, Neon text, or Ambient Gradient header.
- **One-Click Turnkey Save & Export**:
  - Hotkey: **`Alt + L`** toggles studio on YouTube and Twitch.
  - Injects native studio button directly into YouTube (`.ytp-right-controls`) and Twitch player controls.
  - "Save Layout" downloads `gta6_layouts/<streamer>_<videoId>_<timestamp>.json` and saves to browser storage.
  - Direct integration bridge: `convert_layout_to_profile.py` updates `config/streamer_profiles.json`.

---

## 🚀 Installation (Load Unpacked in 30 Seconds)

1. Open **Google Chrome** or **Brave Browser**.
2. Navigate to:
   ```
   chrome://extensions
   ```
3. Enable **Developer mode** toggle in the top-right corner.
4. Click **"Load unpacked"** in the top-left toolbar.
5. Select your cloned repository folder (`streamlayout-studio/`).
6. The **StreamLayout Studio** icon (🎬) will appear in your browser toolbar!

---

## 🎮 How to Use on YouTube or Twitch

1. Open any YouTube or Twitch stream / VOD.
2. Press **`Alt + L`** or click the **🎬 button** on the player control bar (or click the extension icon and select **"Open Layout Studio"**).
3. **Pick a 1-Click Preset**:
   - Click `⬆️ Streamer Top` for standard viral Shorts (facecam on top, action below).
   - Click `⬇️ Streamer Bottom` for reaction style (action on top, facecam below).
   - Or click `50/50`, `Floating PiP`, or `Cinema Fullscreen`.
4. **Fine-tune Crops on Landscape (Left)**:
   - Adjust the **Pink box** over the streamer's face.
   - Adjust the **Cyan box** over the gameplay.
5. **Portrait view (Right)**:
   - See the real-time cropped preview in 9:16 vertical video.
   - Drag the split divider pill to adjust height ratio.
6. **Tabs (Bottom)**:
   - **Neon Border**: Turn on neon glow, pick a style (e.g. *Spin gradient* or *Pulsing tube*), and select colors.
   - **Captions**: Select your caption animation (e.g. *1 word · Pop* or *Karaoke highlight*).
   - **Title**: Enter your short hook title or click *"Use video title"*.
7. Click **"Save layout"**:
   - The JSON layout file is saved to your `Downloads/gta6_layouts/` folder.

---

## ⚡ Connecting Saved Layouts to Antigravity Video Pipeline

When you save a layout, Antigravity can ingest it directly into `shorts_pipeline.py`:

### Option A: Pass Layout Directly to Pipeline
```bash
python3 shorts_pipeline.py \
  --source "https://www.youtube.com/watch?v=SZCKs7snaTc" \
  --layout "~/Downloads/gta6_layouts/darealboeshi_v2933399801_2026-11-20T15-00-00.json" \
  --start "00:05:30" \
  --duration 40.0 \
  --title1 "BRO GOT WASTED IN GTA 6!" \
  --title2 "BOESHI RAGE MELTDOWN" \
  --output "Boeshi_GTA6_CustomLayout_40s.mp4"
```

### Option B: Register as Permanent Streamer Profile
```bash
python3 tools/streamer_companion_extension/convert_layout_to_profile.py \
  ~/Downloads/gta6_layouts/darealboeshi_v2933399801_2026-11-20T15-00-00.json
```
This updates `config/streamer_profiles.json` so you can render with `--streamer darealboeshi` anytime.

---

## 🧪 Local Simulator (Test Bench)

To test the studio interface locally without opening YouTube:
Double-click `test_streamer_studio.html` in the repository root.
Press **`Alt + L`** to launch the studio over a sample test video.
