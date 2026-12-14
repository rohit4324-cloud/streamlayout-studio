#!/usr/bin/env python3
"""
StreamLayout Bridge: Ingests layout JSON from the Streamer Companion Extension
and translates it into config/streamer_profiles.json for shorts_pipeline.py.
"""

import os
import sys
import json
import re

WORKSPACE_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PROFILES_PATH = os.path.join(WORKSPACE_ROOT, "config", "streamer_profiles.json")

def hex_to_ass_color(hex_str):
    """Converts #RRGGBB or #RGB to ASS format &H00BBGGRR."""
    if not hex_str:
        return "&H00FFFFFF"
    hex_str = hex_str.strip().lstrip("#")
    if len(hex_str) == 3:
        hex_str = "".join([c * 2 for c in hex_str])
    if len(hex_str) != 6:
        return "&H00FFFFFF"
    r = hex_str[0:2]
    g = hex_str[2:4]
    b = hex_str[4:6]
    return f"&H00{b.upper()}{g.upper()}{r.upper()}"

def hex_to_ffmpeg_color(hex_str):
    """Converts #RRGGBB to 0xRRGGBB for FFmpeg drawbox/drawtext."""
    if not hex_str:
        return "0x00f0ff"
    return "0x" + hex_str.strip().lstrip("#").lower()

def map_caption_style(style_name):
    """Maps extension caption styles to shorts_pipeline ASS generator modes."""
    one_word_styles = ["pop", "popbox", "glow1"]
    karaoke_styles = ["karaoke", "hormozi", "bar"]
    if style_name in one_word_styles:
        return "one_word_sync"
    elif style_name in karaoke_styles:
        return "karaoke_word_highlight"
    return "classic_bold"

def convert_layout(layout_path, save_profile=True):
    with open(layout_path, "r", encoding="utf-8") as f:
        spec = json.load(f)

    source = spec.get("source", {})
    channel = source.get("channel", "@streamer")
    clean_name = re.sub(r"[^a-zA-Z0-9]+", "", channel).lower()
    if not clean_name:
        clean_name = "custom_streamer"

    # 1. Determine Streamer vs Gameplay Regions (Top vs Bottom)
    layout_cfg = spec.get("layout", {})
    streamer_slot = layout_cfg.get("streamerSlot", "top")
    roles = spec.get("roles", {})
    if "streamer" in roles:
        streamer_slot = roles["streamer"]

    regions = spec.get("regions", {})
    if streamer_slot == "top":
        facecam_px = regions.get("top", {}).get("source_px", {"x": 14, "y": 432, "w": 426, "h": 268})
        gameplay_px = regions.get("bottom", {}).get("source_px", {"x": 0, "y": 0, "w": 1920, "h": 1080})
    else:
        facecam_px = regions.get("bottom", {}).get("source_px", {"x": 14, "y": 432, "w": 426, "h": 268})
        gameplay_px = regions.get("top", {}).get("source_px", {"x": 0, "y": 0, "w": 1920, "h": 1080})

    fx, fy, fw, fh = facecam_px["x"], facecam_px["y"], facecam_px["w"], facecam_px["h"]
    facecam_crop = f"{fw}:{fh}:{fx}:{fy}"

    # Aspect ratio scaling to 1080x620
    target_tier_w, target_tier_h = 1080, 620
    scale_w = int(target_tier_h * (fw / fh))
    if scale_w >= target_tier_w:
        crop_offset_x = (scale_w - target_tier_w) // 2
        facecam_scale = f"scale={scale_w}:{target_tier_h}:flags=lanczos+accurate_rnd,crop={target_tier_w}:{target_tier_h}:{crop_offset_x}:0"
    else:
        scale_h = int(target_tier_w * (fh / fw))
        crop_offset_y = (scale_h - target_tier_h) // 2
        facecam_scale = f"scale={target_tier_w}:{scale_h}:flags=lanczos+accurate_rnd,crop={target_tier_w}:{target_tier_h}:0:{crop_offset_y}"

    # 2. Gameplay Crop
    gx, gy, gw, gh = gameplay_px["x"], gameplay_px["y"], gameplay_px["w"], gameplay_px["h"]
    gameplay_crop = f"scale=-2:1180,crop=1080:1180:(in_w-1080)/2:0"

    # 3. Neon Glow Border
    neon_spec = spec.get("neon", {})
    neon_enabled = neon_spec.get("enabled", False)
    neon_color = hex_to_ffmpeg_color(neon_spec.get("color", "#ff2bd6"))
    neon_thickness = neon_spec.get("thickness", 6)
    neon_border = {
        "enabled": neon_enabled,
        "style": neon_spec.get("style", "solid"),
        "color": neon_color,
        "width": neon_thickness
    }

    # 4. Captions / Subtitles
    cap_spec = spec.get("captions", {})
    cap_enabled = cap_spec.get("enabled", True)
    cap_style = map_caption_style(cap_spec.get("style", "karaoke"))
    cap_colors = cap_spec.get("colors", {})
    primary_c = hex_to_ass_color(cap_colors.get("text", "#ffffff"))
    secondary_c = hex_to_ass_color(cap_colors.get("activeWord", "#ffe600"))
    
    center_y = cap_spec.get("centerY", 0.74)
    # Ass marginV from top (Alignment=8)
    margin_v = int(center_y * 1920) if center_y < 0.5 else int(center_y * 1100)
    # Guarantee safe zone: between 760 and 850
    margin_v = max(750, min(860, margin_v))

    # 5. Title & Banner
    title_spec = spec.get("title", {})
    t1 = title_spec.get("text") or f"{channel.upper()} IN GTA 6"
    t2 = title_spec.get("text2", "")
    banner_accent = hex_to_ffmpeg_color(title_spec.get("color2") or neon_spec.get("color") or "#9147ff")
    banner_title = f"{t1} {t2}".strip()

    # 6. Overlay & Antigravity Instructions
    overlay_spec = spec.get("overlay", {})
    ag_instr = spec.get("antigravity_instructions", {})
    has_overlay = overlay_spec.get("enabled", False)

    badge_path = overlay_spec.get("badgePath") or ag_instr.get("overlay_badge_path")
    badge_preset = overlay_spec.get("badgePreset") or ag_instr.get("overlay_badge_preset")
    custom_notes = ag_instr.get("custom_notes", "")

    badge_scale = "380:135"
    badge_pos = "x=1080-380-30:y=740-135-15"

    if badge_preset == "kreekcraft_cliplaunch":
        badge_path = "assets/overlays/kreekcraft_overlay.png"
        badge_scale = "580:94"
        badge_pos = "x=(1080-580)/2:y=740-(94/2)"
    elif badge_preset == "boeshi_twitch":
        badge_path = "assets/overlays/boeshi_overlay_clean.png"
        badge_scale = "380:135"
        badge_pos = "x=1080-380-30:y=740-135-15"

    profile_data = {
        "name": channel.replace("@", "").capitalize(),
        "channel": channel,
        "banner_title_prefix": banner_title[:35],
        "banner_title_line2": t2[:35] if t2 else None,
        "banner_accent_color": banner_accent,
        "facecam_mode": "full_tier",
        "facecam_crop": facecam_crop,
        "facecam_scale": facecam_scale,
        "backdrop_color": None,
        "gameplay_crop": gameplay_crop,
        "neon_border": neon_border,
        "has_overlay_badge": bool(badge_path) or has_overlay,
        "overlay_badge_path": badge_path,
        "overlay_badge_scale": badge_scale,
        "overlay_badge_pos": badge_pos,
        "antigravity_instructions": custom_notes if custom_notes else None,
        "subtitle_style": cap_style,
        "subtitle_alignment": 8,
        "subtitle_margin_v": margin_v,
        "subtitle_primary_color": primary_c,
        "subtitle_secondary_color": secondary_c,
        "caption_notice": f"Watch {channel} on Twitch & YouTube",
        "default_hashtags": ["#GTA6", f"#{clean_name.capitalize()}", "#GrandTheftAutoVI", "#GamingShorts"]
    }

    if save_profile:
        profiles = {}
        if os.path.exists(PROFILES_PATH):
            try:
                with open(PROFILES_PATH, "r") as pf:
                    profiles = json.load(pf)
            except Exception:
                profiles = {}
        profiles[clean_name] = profile_data
        with open(PROFILES_PATH, "w", encoding="utf-8") as pf:
            json.dump(profiles, pf, indent=2)
        print(f"✅ Successfully registered streamer profile '{clean_name}' in {PROFILES_PATH}!")

    return clean_name, profile_data

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python3 convert_layout_to_profile.py <path_to_layout.json>")
        sys.exit(1)
    layout_file = sys.argv[1]
    if not os.path.exists(layout_file):
        print(f"❌ File not found: {layout_file}")
        sys.exit(1)
    key, prof = convert_layout(layout_file)
    print("\nGenerated Profile:")
    print(json.dumps({key: prof}, indent=2))
