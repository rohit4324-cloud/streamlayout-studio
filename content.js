/* StreamLayout Studio – content script (runs on youtube.com) */
(function () {
  if (window.__slsInit) return;
  window.__slsInit = true;

  /* ------------------------------------------------------------------ constants */
  const FONTS = ["Impact", "Arial Black", "Arial", "Verdana", "Trebuchet MS", "Georgia", "Courier New", "Comic Sans MS", "Segoe UI"];
  const RATIOS = { "9:16": [1080, 1920], "4:5": [1080, 1350], "3:4": [1080, 1440], "1:1": [1080, 1080], "16:9": [1920, 1080] };
  const NEON_COLORS = ["#ff2bd6", "#00e5ff", "#39ff14", "#9147ff", "#ff9100", "#ff1744", "#ffee00", "#ffffff"];
  const CAP_STYLES = {
    pop:        { label: "1 word · Pop",          words: 1, upper: true,  desc: "One word at a time, pops in on every word." },
    popbox:     { label: "1 word · Color box",    words: 1, upper: true,  desc: "One word at a time inside a colored rounded box." },
    glow1:      { label: "1 word · Neon glow",    words: 1, upper: true,  desc: "One glowing word at a time." },
    karaoke:    { label: "Karaoke highlight",     words: 4, upper: false, desc: "A few words on screen, the spoken word lights up." },
    hormozi:    { label: "Bold · active pops",    words: 3, upper: true,  desc: "Heavy outlined text, spoken word turns accent color and grows." },
    bar:        { label: "Highlighter bar",       words: 3, upper: false, desc: "A marker bar jumps from word to word." },
    classic:    { label: "Classic subtitle",      words: 7, upper: false, desc: "Normal subtitle line on a dark box." },
    typewriter: { label: "Typewriter",            words: 6, upper: false, desc: "Letters type out as the words are spoken." },
  };
  const ONE_WORD = ["pop", "popbox", "glow1"];
  const NEON_STYLES = [["solid", "Solid glow"], ["pulse", "Pulse"], ["flicker", "Flicker"], ["spin", "Spin gradient"], ["rainbow", "Rainbow"], ["double", "Double line"], ["dashed", "Running dashes"], ["corners", "Corner brackets"]];
  const TITLE_STYLES = [
    ["split_two_tone", "⚡ 2-Tone Viral Bar (White + Neon Accent)"],
    ["banner", "Banner Bar (Solid / Bar)"],
    ["pill", "Floating Pill Badge"],
    ["outline", "Bold Outline"],
    ["neon", "Electric Neon Glow"],
    ["cyberpunk", "Cyberpunk Angular Plate"],
    ["minimal_glass", "Frosted Glass Header"],
    ["comic_pop", "3D Comic Pop Sticker"],
    ["gradient", "Metallic Gradient Text"],
    ["plain", "Minimal Plain Text"]
  ];

  const defaults = () => ({
    output: { ratio: "9:16", width: 1080, height: 1920 },
    layout: { mode: "split", streamerSlot: "top", splitPct: 35, pad: 14, radius: 28, bg: "blur", bgColor1: "#12002b", bgColor2: "#001a2b" },
    regions: { top: { x: 0, y: 0, w: 1, h: 1 }, bottom: { x: 0.7, y: 0.6, w: 0.28, h: 0.3 }, overlay: { x: 0.02, y: 0.05, w: 0.2, h: 0.3 } },
    captions: { enabled: true, style: "karaoke", source: "youtube", sample: "this is how your captions will look when the streamer talks", font: "Impact", size: 92, maxWords: 4, upper: false, color: "#ffffff", highlight: "#ffe600", stroke: "#000000", pos: "lower", y: 0.74, offset: 0, wordMs: 260 },
    title: { enabled: true, text: "", text2: "", style: "split_two_tone", font: "Arial Black", size: 52, color: "#ffffff", color2: "#00e5ff", bg: "#0a0a14", pos: "top", y: 0.05 },
    overlay: { enabled: false, badgePreset: "none", badgePath: "", antigravityInstructions: "", px: 0.8, py: 0.55, scale: 0.34, opacity: 1, radius: 18, borderW: 4, borderColor: "#ffffff" },
    neon: { enabled: true, target: "bottom", style: "spin", color: "#ff2bd6", color2: "#00e5ff", thickness: 10, glow: 38, speed: 1 },
    ui: { guides: true, askWhere: false },
  });

  /* ------------------------------------------------------------------ state */
  let S = defaults();
  let isOpen = false, built = false, raf = 0, K = 1;
  const hits = {}; // portrait hit boxes (output coordinates)
  let capDrag = null, boxDrag = null;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const getPath = (o, p) => p.split(".").reduce((a, k) => (a == null ? a : a[k]), o);
  const setPath = (o, p, v) => { const ks = p.split("."); const l = ks.pop(); ks.reduce((a, k) => a[k], o)[l] = v; };
  const merge = (base, over) => { for (const k in over) { if (over[k] && typeof over[k] === "object" && !Array.isArray(over[k]) && base[k]) merge(base[k], over[k]); else base[k] = over[k]; } return base; };
  const hasChrome = () => { try { return !!(chrome && chrome.runtime && chrome.runtime.id); } catch (e) { return false; } };

  /* ------------------------------------------------------------------ video / source */
  const getVideo = () => document.querySelector("video.html5-main-video") || document.querySelector(".video-player__container video") || document.querySelector("video");
  function frameDims() { const v = getVideo(); return { vw: (v && v.videoWidth) || 1920, vh: (v && v.videoHeight) || 1080 }; }
  function srcInfo() {
    const v = getVideo();
    const u = new URL(location.href);
    const isTwitch = location.hostname.includes("twitch.tv");
    let id = "", title = "", channel = "", isLive = false;
    if (isTwitch) {
      const parts = location.pathname.split("/").filter(Boolean);
      if (parts[0] === "videos" && parts[1]) {
        id = "v" + parts[1];
      } else if (parts[0]) {
        channel = "@" + parts[0];
        id = parts[0];
      }
      const titleEl = document.querySelector('h2[data-a-target="stream-title"]') || document.querySelector('[data-a-target="video-title"]');
      title = (titleEl ? titleEl.textContent : document.title.replace(/ - Twitch$/, "")).trim();
      const chanEl = document.querySelector('[data-a-target="user-channel-name-component"]');
      if (chanEl && chanEl.textContent.trim()) channel = "@" + chanEl.textContent.trim();
      const badge = document.querySelector(".live-indicator-container") || document.querySelector('[data-a-target="tw-status-indicator"]');
      isLive = !!badge || (parts.length <= 1);
    } else {
      id = u.searchParams.get("v") || ((location.pathname.match(/\/(live|shorts)\/([\w-]+)/) || [])[2]) || "";
      title = ((document.querySelector("ytd-watch-metadata h1") || {}).textContent || document.title.replace(/ - YouTube$/, "")).trim();
      channel = ((document.querySelector("ytd-watch-metadata ytd-channel-name a") || document.querySelector("#owner #channel-name a") || {}).textContent || "").trim();
      const badge = document.querySelector(".ytp-live-badge");
      isLive = !!(badge && badge.offsetParent !== null);
    }
    const f = frameDims();
    return { platform: isTwitch ? "twitch" : "youtube", url: location.href, videoId: id || "stream", title: title || "Stream Layout", channel: channel || "@streamer", isLive, frame: { width: f.vw, height: f.vh } };
  }

  
  const PRESETS = {
    streamer_top: {
      name: "Streamer Top (Standard 9:16)",
      desc: "Streamer Facecam Top 35%, Gameplay Bottom 65%",
      mode: "split",
      streamerSlot: "top",
      splitPct: 35,
      neon: { enabled: true, target: "streamer", style: "spin", thickness: 8 },
      title: { pos: "top", y: 0.05 },
      captions: { pos: "between" }
    },
    streamer_bottom: {
      name: "Streamer Bottom (Reaction 9:16)",
      desc: "Gameplay Top 65%, Streamer Facecam Bottom 35%",
      mode: "split",
      streamerSlot: "bottom",
      splitPct: 65,
      neon: { enabled: true, target: "streamer", style: "spin", thickness: 8 },
      title: { pos: "top", y: 0.05 },
      captions: { pos: "lower", y: 0.60 }
    },
    split_5050: {
      name: "50 / 50 Equal Split",
      desc: "Equal 50% Top / 50% Bottom balanced split",
      mode: "split",
      streamerSlot: "top",
      splitPct: 50,
      neon: { enabled: true, target: "streamer", style: "pulse", thickness: 8 },
      title: { pos: "top", y: 0.05 },
      captions: { pos: "between" }
    },
    pip_floating: {
      name: "Floating PiP Cam (Full Game + Cam)",
      desc: "Fullscreen Gameplay with floating rounded Facecam box",
      mode: "single",
      streamerSlot: "overlay",
      overlay: { enabled: true, px: 0.78, py: 0.78, scale: 0.36, radius: 24, borderW: 4, borderColor: "#00f0ff" },
      neon: { enabled: true, target: "overlay", style: "solid", thickness: 8 },
      title: { pos: "top", y: 0.05 },
      captions: { pos: "lower", y: 0.68 }
    },
    cinema_single: {
      name: "Cinema Fullscreen Game",
      desc: "Clean 9:16 vertical crop of gameplay, no cam split",
      mode: "single",
      overlay: { enabled: false },
      neon: { enabled: false },
      title: { pos: "top", y: 0.05 },
      captions: { pos: "lower", y: 0.82 }
    }
  };

  function getSlotRole(k) {
    if (k === "overlay") return "overlay";
    if (S.layout.mode === "single") return "game";
    const streamerTop = (S.layout.streamerSlot || "top") === "top";
    if (k === "top") return streamerTop ? "streamer" : "game";
    return streamerTop ? "game" : "streamer";
  }

  function getSlotLabel(k) {
    const role = getSlotRole(k);
    if (role === "streamer") return "STREAMER FACECAM";
    if (role === "overlay") return "OVERLAY / CHAT";
    return S.layout.mode === "split" ? "GAMEPLAY" : "FULL GAMEPLAY";
  }

  function applyPreset(name) {
    const p = PRESETS[name];
    if (!p) return;
    if (p.mode) S.layout.mode = p.mode;
    if (p.streamerSlot) S.layout.streamerSlot = p.streamerSlot;
    if (p.splitPct) S.layout.splitPct = p.splitPct;
    if (p.neon) Object.assign(S.neon, p.neon);
    if (p.title) Object.assign(S.title, p.title);
    if (p.captions) Object.assign(S.captions, p.captions);
    if (p.overlay) Object.assign(S.overlay, p.overlay);
    conformAll();
    afterChange();
    toast("✓ Loaded preset: " + p.name);
  }

  function geom() {
    const W = S.output.width, H = S.output.height, p = S.layout.pad;
    if (S.layout.mode === "single") return { split: null, top: { x: p, y: p, w: W - 2 * p, h: H - 2 * p }, bottom: null };
    const th = Math.round((H * S.layout.splitPct) / 100);
    return { split: th, top: { x: p, y: p, w: W - 2 * p, h: th - p / 2 - p }, bottom: { x: p, y: th + p / 2, w: W - 2 * p, h: H - th - p / 2 - p } };
  }
  const aspectOf = (key) => { if (key === "overlay") return null; const g = geom(); const r = g[key]; return r ? r.w / r.h : null; };
  function conform(key) {
    const a = aspectOf(key); if (!a) return;
    const { vw, vh } = frameDims(); const r = S.regions[key];
    let wpx = r.w * vw, hpx = wpx / a;
    if (hpx > vh) { hpx = vh; wpx = hpx * a; }
    if (wpx > vw) { wpx = vw; hpx = wpx / a; }
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    r.w = wpx / vw; r.h = hpx / vh; r.x = clamp(cx - r.w / 2, 0, 1 - r.w); r.y = clamp(cy - r.h / 2, 0, 1 - r.h);
  }
  const conformAll = () => { conform("top"); conform("bottom"); };
  function ovRect() {
    const { vw, vh } = frameDims(); const b = S.regions.overlay, W = S.output.width, H = S.output.height;
    const ow = S.overlay.scale * W, oh = (ow * (b.h * vh)) / (b.w * vw);
    return { x: S.overlay.px * W - ow / 2, y: S.overlay.py * H - oh / 2, w: ow, h: oh };
  }
  const capPresets = { top: 0.12, middle: 0.5, lower: 0.74, bottom: 0.88 };
  const titlePresets = { top: 0.07, bottom: 0.94 };
  function capY() { const p = S.captions.pos; if (p === "custom") return S.captions.y; if (p === "between") { const g = geom(); return g.split ? g.split / S.output.height : 0.5; } return capPresets[p] ?? 0.74; }
  function titleY() { const p = S.title.pos; if (p === "custom") return S.title.y; if (p === "between") { const g = geom(); return g.split ? g.split / S.output.height : 0.5; } return titlePresets[p] ?? 0.07; }
  const vpos = (y) => (y < 0.2 ? "top" : y < 0.4 ? "upper third" : y < 0.6 ? "middle" : y < 0.8 ? "lower third" : "bottom");
  const hpos = (x) => (x < 0.34 ? "left" : x > 0.66 ? "right" : "center");

  /* ------------------------------------------------------------------ captions engine */
  const cap = { queue: [], prev: [], lastSched: 0, n: 0, text: "" };
  function pollCaps() {
    const segs = document.querySelectorAll(".ytp-caption-segment");
    const text = [...segs].map((s) => s.textContent).join(" ").replace(/\s+/g, " ").trim();
    if (text === cap.text) return; cap.text = text;
    const words = text ? text.split(" ") : []; const prev = cap.prev;
    let k = Math.min(prev.length, words.length);
    while (k > 0 && prev.slice(prev.length - k).join(" ") !== words.slice(0, k).join(" ")) k--;
    cap.prev = words;
    const now = performance.now();
    for (const w of words.slice(k)) { const t = Math.max(now, cap.lastSched + S.captions.wordMs); cap.lastSched = t; cap.queue.push({ w, t, n: cap.n++ }); }
    if (cap.queue.length > 300) cap.queue.splice(0, 100);
  }
  function capItems(now) {
    const C = S.captions; const mw = ONE_WORD.includes(C.style) ? 1 : C.maxWords;
    const q = cap.queue;
    if (C.source === "youtube" && q.length && now - q[q.length - 1].t < 4000) {
      const adj = now - C.offset; let idx = -1;
      for (let i = q.length - 1; i >= 0; i--) if (q[i].t <= adj) { idx = i; break; }
      if (idx >= 0) {
        const c = Math.floor(q[idx].n / mw);
        return { items: q.filter((x) => Math.floor(x.n / mw) === c).map((x) => ({ w: x.w, n: x.n, t: x.t + C.offset })), activeN: q[idx].n, sample: false };
      }
    }
    const words = C.sample.split(/\s+/).filter(Boolean); if (!words.length) return null;
    const g = Math.floor(now / C.wordMs), c = Math.floor(g / mw), items = [];
    for (let j = 0; j < mw; j++) { const n = c * mw + j; items.push({ w: words[n % words.length], n, t: n * C.wordMs }); }
    return { items, activeN: g, sample: true };
  }
  function capStatus() {
    const q = cap.queue; const live = q.length && performance.now() - q[q.length - 1].t < 4000;
    return live ? "✓ Live YouTube captions detected" : "No captions detected – showing sample text. Turn on CC in the player (button above).";
  }
  function enableCC() {
    const b = document.querySelector(".ytp-subtitles-button");
    if (b && b.getAttribute("aria-pressed") === "false") b.click();
  }

  /* ------------------------------------------------------------------ canvas drawing helpers */
  const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  function rrPath(c, r, rad) { c.beginPath(); c.roundRect(r.x, r.y, r.w, r.h, Math.max(0, rad)); }
  function fillStroke(c, txt, x, y, fill, stroke, size, sw = 0.18) {
    if (stroke) { c.lineJoin = "round"; c.lineWidth = size * sw; c.strokeStyle = stroke; c.strokeText(txt, x, y); }
    c.fillStyle = fill; c.fillText(txt, x, y);
  }
  function guide(c, r, label, color) {
    c.save(); c.setLineDash([14, 10]); c.lineWidth = 4; c.strokeStyle = color; c.strokeRect(r.x, r.y, r.w, r.h); c.setLineDash([]);
    c.font = "700 26px Arial, sans-serif"; const tw = c.measureText(label).width + 20;
    const ty = r.y > 40 ? r.y - 34 : r.y + 4;
    c.fillStyle = color; c.fillRect(r.x, ty, tw, 32); c.fillStyle = "#000"; c.textBaseline = "middle"; c.textAlign = "left"; c.fillText(label, r.x + 10, ty + 17);
    c.restore();
  }

  function drawNeon(c, r, n, t) {
    const th = n.thickness, time = (t / 1000) * n.speed, rad = Math.max(0, S.layout.radius - th / 2);
    const x = r.x + th / 2, y = r.y + th / 2, w = r.w - th, h = r.h - th, R = { x, y, w, h };
    c.save(); c.lineWidth = th; c.lineJoin = "round"; c.shadowColor = n.color;
    let blur = n.glow * K, alpha = 1, stroke = n.color;
    const cx = x + w / 2, cy = y + h / 2;
    if (n.style === "pulse") blur = n.glow * K * (0.35 + 0.9 * (0.5 + 0.5 * Math.sin(time * 3.2)));
    if (n.style === "flicker") alpha = Math.sin(time * 41) * Math.sin(time * 13.7) > 0.8 ? 0.3 : 1;
    if (n.style === "spin") { const g = c.createConicGradient(time * 2, cx, cy); g.addColorStop(0, n.color); g.addColorStop(0.5, n.color2); g.addColorStop(1, n.color); stroke = g; }
    if (n.style === "rainbow") { const g = c.createConicGradient(time * 2, cx, cy); for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${(i * 60 + time * 80) % 360},100%,60%)`); stroke = g; }
    c.globalAlpha = alpha;
    const stroke2 = (s, bl) => { c.shadowBlur = bl; c.strokeStyle = s; rrPath(c, R, rad); c.stroke(); };
    if (n.style === "dashed") { c.setLineDash([th * 3, th * 2]); c.lineDashOffset = -time * 60; }
    if (n.style === "corners") {
      const L = Math.min(w, h) * 0.2; c.strokeStyle = n.color; c.lineCap = "round";
      for (let pass = 0; pass < 2; pass++) { c.shadowBlur = blur * (pass ? 0.5 : 1);
        c.beginPath();
        c.moveTo(x, y + L); c.lineTo(x, y + rad * 0.4); c.quadraticCurveTo(x, y, x + rad * 0.4, y); c.lineTo(x + L, y);
        c.moveTo(x + w - L, y); c.lineTo(x + w - rad * 0.4, y); c.quadraticCurveTo(x + w, y, x + w, y + rad * 0.4); c.lineTo(x + w, y + L);
        c.moveTo(x + w, y + h - L); c.lineTo(x + w, y + h - rad * 0.4); c.quadraticCurveTo(x + w, y + h, x + w - rad * 0.4, y + h); c.lineTo(x + w - L, y + h);
        c.moveTo(x + L, y + h); c.lineTo(x + rad * 0.4, y + h); c.quadraticCurveTo(x, y + h, x, y + h - rad * 0.4); c.lineTo(x, y + h - L);
        c.stroke(); }
    } else if (n.style === "double") {
      stroke2(n.color, blur); c.lineWidth = th * 0.45; const gap = th * 1.6;
      c.shadowColor = n.color2; c.strokeStyle = n.color2; c.shadowBlur = blur * 0.8;
      rrPath(c, { x: x + gap, y: y + gap, w: w - 2 * gap, h: h - 2 * gap }, Math.max(0, rad - gap)); c.stroke();
    } else {
      stroke2(stroke, blur); stroke2(stroke, blur * 0.4); // two passes = stronger glow
      c.shadowBlur = 0; c.lineWidth = Math.max(1.5, th * 0.28); c.strokeStyle = "rgba(255,255,255,.85)"; c.setLineDash([]); rrPath(c, R, rad); c.stroke(); // hot white core
    }
    c.restore();
  }

  function drawTitle(c, g) {
    const T = S.title; if (!T.enabled || (!T.text && !T.text2)) return null;
    const W = S.output.width, H = S.output.height, maxW = W * 0.92;
    c.save(); c.textBaseline = "middle"; c.textAlign = "center";

    let lines = [];
    if (T.text && T.text2) {
      lines = [T.text, T.text2];
    } else {
      const allText = T.text || T.text2 || "";
      const words = allText.split(/\s+/);
      let cur = "";
      c.font = `900 ${T.size}px "${T.font}", sans-serif`;
      for (const w of words) {
        const t = cur ? cur + " " + w : w;
        if (c.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; }
        else cur = t;
      }
      if (cur) lines.push(cur);
    }
    if (lines.length > 3) { lines.length = 3; lines[2] = lines[2].replace(/.{0,2}$/, "…"); }

    const lh = T.size * 1.18, bh = lines.length * lh, cy = titleY() * H, top = cy - bh / 2;
    c.font = `900 ${T.size}px "${T.font}", sans-serif`;
    const bw = Math.min(maxW, Math.max(...lines.map((l) => c.measureText(l).width)));
    const box = { x: (W - bw) / 2, y: top, w: bw, h: bh };

    if (T.style === "split_two_tone") {
      const barY = cy < 0.1 ? 0 : top - T.size * 0.35;
      const barH = cy < 0.1 ? 130 : bh + T.size * 0.7;
      c.fillStyle = T.bg || "#0a0a14";
      c.fillRect(0, barY, W, barH);
      c.fillStyle = T.color2 || "#00e5ff";
      c.fillRect(0, barY + barH - 3, W, 3);
    } else if (T.style === "banner") {
      c.fillStyle = T.bg || "#9147ff";
      c.fillRect(0, top - T.size * 0.25, W, bh + T.size * 0.5);
    } else if (T.style === "pill") {
      c.fillStyle = T.bg || "#9147ff";
      rrPath(c, { x: box.x - T.size * 0.5, y: top - T.size * 0.18, w: bw + T.size, h: bh + T.size * 0.36 }, T.size * 0.6);
      c.fill();
    } else if (T.style === "minimal_glass") {
      c.fillStyle = "rgba(16, 15, 28, 0.75)";
      rrPath(c, { x: box.x - T.size * 0.4, y: top - T.size * 0.15, w: bw + T.size * 0.8, h: bh + T.size * 0.3 }, 16);
      c.fill();
      c.strokeStyle = "rgba(255, 255, 255, 0.18)";
      c.lineWidth = 2;
      c.stroke();
    } else if (T.style === "cyberpunk") {
      const padX = T.size * 0.5, padY = T.size * 0.25;
      const px = box.x - padX, py = top - padY, pw = bw + padX * 2, ph = bh + padY * 2;
      const cut = 16;
      c.beginPath();
      c.moveTo(px + cut, py);
      c.lineTo(px + pw, py);
      c.lineTo(px + pw, py + ph - cut);
      c.lineTo(px + pw - cut, py + ph);
      c.lineTo(px, py + ph);
      c.lineTo(px, py + cut);
      c.closePath();
      c.fillStyle = "#0d0c18";
      c.fill();
      c.strokeStyle = T.color2 || "#00e5ff";
      c.lineWidth = 3;
      c.stroke();
    }

    lines.forEach((l, i) => {
      const y = top + i * lh + lh / 2, x = W / 2;
      const lineCol = (T.style === "split_two_tone" && i > 0) ? (T.color2 || "#00e5ff") : T.color;

      if (T.style === "outline") {
        fillStroke(c, l, x, y, lineCol, "#000", T.size, 0.22);
      } else if (T.style === "comic_pop") {
        c.save();
        c.shadowColor = "#000000"; c.shadowBlur = 0; c.shadowOffsetX = 4 * K; c.shadowOffsetY = 4 * K;
        fillStroke(c, l, x, y, lineCol, "#000", T.size, 0.24);
        c.restore();
      } else if (T.style === "neon") {
        c.shadowColor = S.neon.color || "#00e5ff";
        c.shadowBlur = 28 * K; c.fillStyle = "#fff"; c.fillText(l, x, y);
        c.shadowBlur = 55 * K; c.fillStyle = lineCol; c.fillText(l, x, y);
      } else if (T.style === "gradient") {
        const gr = c.createLinearGradient(x - bw / 2, 0, x + bw / 2, 0);
        gr.addColorStop(0, T.color);
        gr.addColorStop(1, T.color2 || "#00e5ff");
        c.shadowColor = "rgba(0,0,0,.7)"; c.shadowBlur = 10 * K;
        c.fillStyle = gr; c.fillText(l, x, y);
      } else {
        c.shadowColor = "rgba(0,0,0,.85)"; c.shadowBlur = 8 * K;
        c.shadowOffsetX = 2 * K; c.shadowOffsetY = 2 * K;
        c.fillStyle = lineCol; c.fillText(l, x, y);
      }
    });

    c.restore();
    return box;
  }

  function drawCaptions(c, now) {
    const C = S.captions; if (!C.enabled) return null;
    const res = capItems(now); const W = S.output.width, H = S.output.height;
    const size = C.size; const fallback = { x: W * 0.05, y: capY() * H - size * 0.6, w: W * 0.9, h: size * 1.2 };
    if (!res) return { box: fallback, sample: true };
    const { items, activeN, sample } = res, st = C.style;
    c.save(); c.font = `900 ${size}px "${C.font}", sans-serif`; c.textBaseline = "middle"; c.textAlign = "left";
    const txt = (i) => (C.upper ? i.w.toUpperCase() : i.w);
    const sp = c.measureText(" ").width, maxW = W * 0.9;
    const lines = []; let cur = { items: [], w: 0 };
    for (const it of items) { const wd = c.measureText(txt(it)).width; if (cur.items.length && cur.w + sp + wd > maxW) { lines.push(cur); cur = { items: [], w: 0 }; } cur.w += (cur.items.length ? sp : 0) + wd; cur.items.push({ ...it, wd }); }
    if (cur.items.length) lines.push(cur);
    const lh = size * 1.18, bh = lines.length * lh, cy = capY() * H, top = cy - bh / 2, maxLine = Math.max(...lines.map((l) => l.w));
    const box = { x: (W - maxLine) / 2, y: top, w: maxLine, h: bh };
    if (st === "classic") { c.fillStyle = "rgba(0,0,0,.72)"; rrPath(c, { x: box.x - size * 0.35, y: top - size * 0.1, w: maxLine + size * 0.7, h: bh + size * 0.2 }, size * 0.3); c.fill(); }
    lines.forEach((ln, li) => {
      let x = (W - ln.w) / 2; const y = top + li * lh + lh / 2;
      for (const it of ln.items) {
        const t = txt(it), isA = it.n === activeN, fut = it.n > activeN, age = now - it.t;
        c.save();
        if (st === "pop") { const sc = 0.55 + 0.45 * easeOutBack(clamp(age / 140, 0, 1)); c.translate(x + it.wd / 2, y); c.scale(sc, sc); c.textAlign = "center"; fillStroke(c, t, 0, 0, C.color, C.stroke, size); }
        else if (st === "popbox") { const sc = 0.6 + 0.4 * easeOutBack(clamp(age / 140, 0, 1)); c.translate(x + it.wd / 2, y); c.scale(sc, sc); c.fillStyle = C.highlight; rrPath(c, { x: -it.wd / 2 - size * 0.3, y: -size * 0.62, w: it.wd + size * 0.6, h: size * 1.24 }, size * 0.3); c.fill(); c.textAlign = "center"; c.fillStyle = C.color; c.fillText(t, 0, 0); }
        else if (st === "glow1") { const sc = 0.8 + 0.2 * easeOutBack(clamp(age / 160, 0, 1)); c.translate(x + it.wd / 2, y); c.scale(sc, sc); c.textAlign = "center"; c.shadowColor = C.highlight; c.shadowBlur = 40 * K; c.fillStyle = C.highlight; c.fillText(t, 0, 0); c.shadowBlur = 14 * K; c.fillStyle = C.color; c.fillText(t, 0, 0); }
        else if (st === "karaoke") { c.globalAlpha = fut ? 0.5 : 1; fillStroke(c, t, x, y, isA ? C.highlight : C.color, C.stroke, size, 0.16); }
        else if (st === "hormozi") { if (isA) { const sc = 1 + 0.14 * easeOutBack(clamp(age / 120, 0, 1)); c.translate(x + it.wd / 2, y); c.scale(sc, sc); c.textAlign = "center"; fillStroke(c, t, 0, 0, C.highlight, C.stroke, size, 0.26); } else { c.globalAlpha = fut ? 0.6 : 1; fillStroke(c, t, x, y, C.color, C.stroke, size, 0.26); } }
        else if (st === "bar") { if (isA) { c.fillStyle = C.highlight; rrPath(c, { x: x - size * 0.2, y: y - size * 0.55, w: it.wd + size * 0.4, h: size * 1.1 }, size * 0.22); c.fill(); c.fillStyle = "#111"; c.fillText(t, x, y); } else { c.globalAlpha = fut ? 0.55 : 1; fillStroke(c, t, x, y, C.color, C.stroke, size, 0.14); } }
        else if (st === "classic") { c.fillStyle = C.color; c.fillText(t, x, y); }
        else if (st === "typewriter") { if (!fut) { const n = isA ? Math.ceil(t.length * clamp(age / Math.max(120, C.wordMs * 0.9), 0.05, 1)) : t.length; fillStroke(c, t.slice(0, n), x, y, C.color, C.stroke, size, 0.14); if (isA) { const cw = c.measureText(t.slice(0, n)).width; c.fillStyle = C.highlight; c.fillRect(x + cw + 4, y - size * 0.45, size * 0.08, size * 0.9); } } }
        c.restore(); x += it.wd + sp;
      }
    });
    c.restore(); return { box, sample };
  }

  /* ------------------------------------------------------------------ portrait render */
  let pc, pctx, lc, lctx;
  function drawPortrait(now) {
    const W = S.output.width, H = S.output.height, c = pctx, v = getVideo();
    const { vw, vh } = frameDims(); const ready = v && v.readyState >= 2 && v.videoWidth;
    c.setTransform(K, 0, 0, K, 0, 0); c.clearRect(0, 0, W, H); c.shadowBlur = 0; c.globalAlpha = 1; c.filter = "none";
    // background
    if (S.layout.bg === "blur" && ready) {
      c.fillStyle = "#000"; c.fillRect(0, 0, W, H);
      const s = Math.max(W / vw, H / vh) * 1.25; c.filter = `blur(${36 * K}px) brightness(.55)`;
      try { c.drawImage(v, (W - vw * s) / 2, (H - vh * s) / 2, vw * s, vh * s); } catch (e) {}
      c.filter = "none";
    } else if (S.layout.bg === "gradient") { const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, S.layout.bgColor1); g.addColorStop(1, S.layout.bgColor2); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    else { c.fillStyle = S.layout.bgColor1 === "#12002b" && S.layout.bg === "solid" ? "#000" : S.layout.bg === "solid" ? S.layout.bgColor1 : "#000"; c.fillRect(0, 0, W, H); }
    const g = geom();
    const drawReg = (key, r) => {
      const b = S.regions[key]; c.save(); rrPath(c, r, S.layout.radius); c.clip();
      if (ready) { try { c.drawImage(v, b.x * vw, b.y * vh, b.w * vw, b.h * vh, r.x, r.y, r.w, r.h); } catch (e) {} } else { c.fillStyle = "#222"; c.fillRect(r.x, r.y, r.w, r.h); }
      c.restore();
    };
    drawReg("top", g.top); if (g.bottom) drawReg("bottom", g.bottom);
    // neon
    const N = S.neon;
    if (N.enabled) {
      const ov = S.overlay.enabled ? ovRect() : null;
      let list = [];
      const streamerSlot = (S.layout.streamerSlot || "top") === "top" ? g.top : g.bottom;
      const gameSlot = (S.layout.streamerSlot || "top") === "top" ? g.bottom : g.top;
      if (N.target === "streamer") list = [streamerSlot];
      else if (N.target === "game") list = [gameSlot];
      else if (N.target === "both") list = [g.top, g.bottom];
      else if (N.target === "overlay") list = [ov];
      else if (N.target === "top") list = [g.top];
      else if (N.target === "bottom") list = [g.bottom];
      else list = [streamerSlot || g.top];
      list.filter(Boolean).forEach((r) => drawNeon(c, r, N, now));
    }
    // overlay
    hits.overlay = null;
    if (S.overlay.enabled) {
      const r = ovRect(), b = S.regions.overlay, O = S.overlay;
      c.save(); c.globalAlpha = O.opacity; rrPath(c, r, O.radius); c.clip();
      if (ready) { try { c.drawImage(v, b.x * vw, b.y * vh, b.w * vw, b.h * vh, r.x, r.y, r.w, r.h); } catch (e) {} }
      c.restore();
      if (O.borderW > 0) { c.save(); c.lineWidth = O.borderW; c.strokeStyle = O.borderColor; rrPath(c, r, O.radius); c.stroke(); c.restore(); }
      hits.overlay = r;
    }
    const tb = drawTitle(c, g); hits.title = tb || { x: W * 0.05, y: titleY() * H - 40, w: W * 0.9, h: 80 };
    const cr = drawCaptions(c, now); if (cr) hits.caption = cr.box;
    // guides (editor only – never exported)
    if (S.ui.guides) {
      if (g.split) { c.save(); c.setLineDash([16, 10]); c.strokeStyle = "#fff"; c.globalAlpha = 0.6; c.lineWidth = 3; c.beginPath(); c.moveTo(0, g.split); c.lineTo(W, g.split); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; c.fillStyle = "#fff"; rrPath(c, { x: W / 2 - 70, y: g.split - 20, w: 140, h: 40 }, 20); c.fill(); c.fillStyle = "#555"; for (let i = -2; i <= 2; i++) { c.fillRect(W / 2 + i * 20 - 4, g.split - 6, 8, 4); c.fillRect(W / 2 + i * 20 - 4, g.split + 2, 8, 4); } c.restore(); }
      const topRole = getSlotRole("top");
      const bottomRole = getSlotRole("bottom");
      guide(c, g.top, topRole === "streamer" ? "STREAMER FACECAM" : (g.bottom ? "GAMEPLAY CANVAS" : "FULL GAMEPLAY"), topRole === "streamer" ? "#ff2bd6" : "#00e5ff");
      if (g.bottom) guide(c, g.bottom, bottomRole === "streamer" ? "STREAMER FACECAM" : "GAMEPLAY CANVAS", bottomRole === "streamer" ? "#ff2bd6" : "#00e5ff");
      if (S.overlay.enabled && hits.overlay) guide(c, hits.overlay, "OVERLAY", "#ff9100");
      if (S.title.enabled && S.title.text) guide(c, hits.title, "TITLE · " + S.title.style, "#9147ff");
      if (S.captions.enabled && cr) guide(c, cr.box, "CAPTIONS · " + CAP_STYLES[S.captions.style].label + (cr.sample ? " (sample)" : ""), "#ffe600");
    }
  }

  /* ------------------------------------------------------------------ UI */
  let host, root, $;
  const chips = (k, opts, cls = "") => `<div class="chips ${cls}">` + opts.map(([v, l]) => `<button type="button" class="chip" data-k="${k}" data-v='${JSON.stringify(v)}'>${l}</button>`).join("") + "</div>";
  const sw = (k) => `<div class="chips">` + NEON_COLORS.map((c) => `<button type="button" class="sw" style="background:${c}" data-k="${k}" data-v='"${c}"'></button>`).join("") + "</div>";
  const F = (label, inner, extra = "") => `<div class="f" ${extra}><label>${label}</label>${inner}</div>`;
  const R = (k, label, min, max, step, unit = "", extra = "") => F(`${label} <b data-out="${k}" data-unit="${unit}"></b>`, `<input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}">`, extra);
  const CP = (k, label) => F(label, `<input type="color" data-k="${k}">`);
  const CK = (k, label) => `<label class="ck"><input type="checkbox" data-k="${k}"> ${label}</label>`;
  const SEL = (k, label, opts) => F(label, `<select data-k="${k}">` + opts.map((o) => `<option>${o}</option>`).join("") + "</select>");

  const CSS = `
  :host{all:initial}
  *{box-sizing:border-box;font-family:Inter,"Segoe UI",system-ui,Arial,sans-serif}
  .panel{position:fixed;top:40px;right:14px;width:min(1080px,calc(100vw - 28px));max-height:calc(100vh - 50px);display:flex;flex-direction:column;background:#12111a;color:#ececf3;border:1px solid #2f2d42;border-radius:14px;box-shadow:0 24px 80px rgba(0,0,0,.75);z-index:2147483647;font-size:13px;overflow:hidden}
  .hd{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #26243a;cursor:move;background:#14131c;z-index:5;flex-shrink:0}
  .hd b{font-size:16px}.grip{color:#777}.src{color:#9a98b3;font-size:12px;max-width:55%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sp{flex:1}
  .ic{background:none;border:0;color:#ccc;font-size:18px;cursor:pointer}
  
  /* TWO-COLUMN STUDIO WORKSPACE */
  .studio-workspace{display:grid;grid-template-columns:1fr 340px;gap:16px;padding:14px 16px;overflow-y:auto;flex:1;max-height:calc(100vh - 150px)}
  @media(max-width:860px){.studio-workspace{grid-template-columns:1fr}}
  .studio-left{display:flex;flex-direction:column;gap:12px}
  .studio-right{position:sticky;top:0;align-self:start;display:flex;flex-direction:column;gap:8px}

  .lbl{font-weight:700;margin-bottom:6px;display:flex;gap:10px;align-items:center}.lbl small{font-weight:400;color:#8c8aa6}
  .lv{position:relative;width:100%;background:#000;border-radius:8px;overflow:hidden;user-select:none;touch-action:none}
  .lv canvas{display:block;width:100%;height:100%}
  .box{position:absolute;border:2px solid;cursor:move}
  .box.game,.box.top{border-color:#00e5ff;background:rgba(0,229,255,.08)}.box.streamer,.box.bottom{border-color:#ff2bd6;background:rgba(255,43,214,.08)}.box.overlay{border-color:#ff9100;border-style:dashed;background:rgba(255,145,0,.1)}
  .box span{position:absolute;left:0;top:0;transform:translateY(-100%);font-size:10px;font-weight:700;padding:1px 6px;color:#000;white-space:nowrap}
  .box.game span,.box.top span{background:#00e5ff}.box.streamer span,.box.bottom span{background:#ff2bd6}.box.overlay span{background:#ff9100}
  .box i{position:absolute;width:12px;height:12px;background:#fff;border:2px solid #111;border-radius:2px}
  .box i[data-h=nw]{left:-7px;top:-7px;cursor:nwse-resize}.box i[data-h=ne]{right:-7px;top:-7px;cursor:nesw-resize}.box i[data-h=sw]{left:-7px;bottom:-7px;cursor:nesw-resize}.box i[data-h=se]{right:-7px;bottom:-7px;cursor:nwse-resize}
  .tp{display:flex;gap:8px;align-items:center;margin-top:4px;color:#9a98b3}
  .tp button,.btn{background:#2a2840;color:#fff;border:0;border-radius:6px;padding:6px 10px;cursor:pointer;font-size:12px}.btn:hover,.tp button:hover{background:#3a3760}
  
  .pv{display:flex;justify-content:center;background:#08080d;border-radius:10px;padding:8px}
  .pv canvas{border-radius:6px;cursor:default;touch-action:none}
  .mini{margin-top:6px;display:grid;gap:4px;font-size:11px}.mini div{display:flex;gap:8px;padding:4px 8px;background:#1c1b2a;border-radius:6px}.mini b{min-width:62px;color:#b9b6d6}.mini span{color:#fff}
  
  /* TABS & PANES SECTION */
  .panes-wrapper{background:#171622;border:1px solid #28263a;border-radius:10px;padding:14px}
  .tabs{display:flex;gap:4px;padding:4px 0;border-bottom:2px solid #26243a;background:transparent;overflow-x:auto}
  .tab{background:none;border:0;color:#9a98b3;padding:9px 12px;cursor:pointer;font-weight:600;border-bottom:3px solid transparent;white-space:nowrap}.tab.on{color:#fff;border-color:#9147ff}
  .pane{display:none;padding:12px 0 0 0;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px 16px}.pane.on{display:grid}
  
  .f label{display:block;color:#b9b6d6;margin-bottom:5px;font-weight:600}.f label b{color:#fff;font-weight:600;margin-left:4px}.f.wide{grid-column:1/-1}
  .f input[type=range]{width:100%;accent-color:#9147ff}.f input[type=text],.f select,.f textarea{width:100%;background:#1c1b2a;color:#fff;border:1px solid #34324d;border-radius:6px;padding:7px;font-size:12px}
  .f input[type=color]{width:60px;height:30px;background:none;border:0;padding:0}
  .chips{display:flex;flex-wrap:wrap;gap:6px}.chip{background:#1f1e30;color:#cfcde8;border:1px solid #34324d;border-radius:999px;padding:5px 10px;cursor:pointer;font-size:11px}.chip.on{background:#9147ff;border-color:#9147ff;color:#fff}
  .sw{width:26px;height:26px;border-radius:50%;border:2px solid #14131c;cursor:pointer;outline:2px solid transparent}.sw.on{outline-color:#fff}
  .ck{display:flex;gap:6px;align-items:center;color:#ddd;cursor:pointer}.note{grid-column:1/-1;color:#9a98b3;font-size:11px;line-height:1.4}.note b{color:#ffe600}
  .sum{grid-column:1/-1;display:grid;gap:6px}.sum div{display:grid;grid-template-columns:130px 1fr;gap:10px;background:#1c1b2a;padding:8px 10px;border-radius:6px}.sum b{color:#b9b6d6}
  pre{grid-column:1/-1;max-height:200px;overflow:auto;background:#0b0a12;border-radius:8px;padding:10px;font-size:11px;color:#9ef}
  .ft{display:flex;gap:10px;align-items:center;padding:12px 16px;border-top:1px solid #26243a;background:#14131c;z-index:5;flex-shrink:0}
  .pri{background:#9147ff!important;font-weight:700;padding:9px 18px!important;font-size:13px!important}#toast{color:#7dffa8;font-size:12px;max-width:45%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  [hidden]{display:none!important}`;

  function paneHTML() {
    const capStyleChips = chips("captions.style", Object.entries(CAP_STYLES).map(([k, v]) => [k, v.label]));
    return `
    <div class="pane on" data-pane="layout">
      <div class="f wide">
        <label>⚡ 1-Click Layout Presets</label>
        <div class="chips">
          <button type="button" class="chip preset-btn" data-preset="streamer_top">⬆️ Streamer Top (Standard 9:16)</button>
          <button type="button" class="chip preset-btn" data-preset="streamer_bottom">⬇️ Streamer Bottom (Reaction)</button>
          <button type="button" class="chip preset-btn" data-preset="split_5050">⚖️ 50 / 50 Equal Split</button>
          <button type="button" class="chip preset-btn" data-preset="pip_floating">🔲 Floating PiP Cam</button>
          <button type="button" class="chip preset-btn" data-preset="cinema_single">🎬 Fullscreen Game</button>
        </div>
      </div>
      <div class="f wide" data-when="layout.mode=split">
        <label>Streamer Facecam Position</label>
        ${chips("layout.streamerSlot", [["top", "⬆️ Streamer at Top (Game Below)"], ["bottom", "⬇️ Streamer at Bottom (Game Above)"]])}
      </div>
      ${F("Output ratio", chips("output.ratio", [["9:16", "9:16 Shorts/Reels"], ["4:5", "4:5"], ["3:4", "3:4"], ["1:1", "1:1"], ["16:9", "16:9"]]), 'class="f wide"')}
      ${F("Arrangement", chips("layout.mode", [["split", "Two areas (split)"], ["single", "Single crop"]]))}
      ${R("layout.splitPct", "Top area height", 20, 80, 1, "%", 'data-when="layout.mode=split"')}
      ${R("layout.pad", "Padding / gap", 0, 60, 1, "px")}
      ${R("layout.radius", "Corner roundness", 0, 80, 1, "px")}
      ${F("Background", chips("layout.bg", [["blur", "Blurred stream"], ["solid", "Solid"], ["gradient", "Gradient"]]))}
      <div data-when="layout.bg!blur" class="f">${CP("layout.bgColor1", "Background color 1")}</div>
      <div data-when="layout.bg=gradient" class="f">${CP("layout.bgColor2", "Background color 2")}</div>
      <div class="f"><label>Crops</label><div class="chips"><button class="btn" id="swap">⇅ Swap top / bottom crops</button><button class="btn" id="resetCrops">Reset crops</button></div></div>
      <div class="note">Cyan box = <b>game / main</b> area, pink box = <b>streamer</b> area (face-cam). The live 9:16 portrait preview on the right is pinned and updates continuously!</div>
    </div>
    
    <div class="pane" data-pane="title">
      ${F("Enable title", CK("title.enabled", "Show title header"))}
      <div class="f wide">
        <label>Title Style</label>
        ${chips("title.style", TITLE_STYLES)}
      </div>
      <div class="f wide">
        <label>Title Line 1 (Hook Header)</label>
        <input type="text" data-k="title.text" placeholder="e.g. BRO GOT WASTED IN GTA 6!">
        <button class="btn" id="useTitle" style="margin-top:6px">Use video title for Line 1</button>
      </div>
      <div class="f wide">
        <label>Title Line 2 (Punchline / Accent Text - Optional)</label>
        <input type="text" data-k="title.text2" placeholder="e.g. BOESHI RAGE MELTDOWN 💀">
      </div>
      <div class="f wide">
        <label>Title Position</label>
        ${chips("title.pos", [["top", "🔝 Top Banner (y = 0.05)"], ["between", "⚡ On Split Seam"], ["bottom", "⬇️ Bottom (y = 0.94)"], ["custom", "🎯 Custom Drag"]])}
      </div>
      ${R("title.y", "Vertical position", 0.02, 0.98, 0.005)}
      ${SEL("title.font", "Font", FONTS)}
      ${R("title.size", "Size", 24, 140, 1, "px")}
      ${CP("title.color", "Line 1 text color")}
      ${CP("title.color2", "Line 2 accent / gradient end color")}
      ${CP("title.bg", "Banner / plate background color")}
    </div>

    <div class="pane" data-pane="captions">
      ${F("Enable captions", CK("captions.enabled", "Show captions"))}
      ${F("Caption style", capStyleChips, 'class="f wide"')}
      <div class="note" id="capDesc"></div>
      ${F("Caption source", chips("captions.source", [["youtube", "YouTube live captions"], ["sample", "Sample text only"]]))}
      <div class="f"><label>YouTube captions</label><button class="btn" id="ccOn">Turn on CC in player</button><div class="note" id="capStatus" style="margin-top:6px"></div></div>
      ${F("Sample text (preview)", `<textarea rows="2" data-k="captions.sample"></textarea>`, 'class="f wide"')}
      ${SEL("captions.font", "Font", FONTS)}
      ${R("captions.size", "Size", 40, 200, 1, "px")}
      ${R("captions.maxWords", "Words on screen at once", 1, 8, 1, "", 'data-when="captions.style!pop"')}
      ${CK("captions.upper", "UPPERCASE")}
      ${CP("captions.color", "Text color")}${CP("captions.highlight", "Active-word / accent color")}${CP("captions.stroke", "Outline color")}
      ${F("Position", chips("captions.pos", [["top", "Top"], ["middle", "Middle"], ["between", "On split line"], ["lower", "Lower third"], ["bottom", "Bottom"], ["custom", "Custom (drag)"]]), 'class="f wide"')}
      ${R("captions.y", "Vertical position", 0.05, 0.95, 0.005)}
      ${R("captions.offset", "Sync offset (+ = later)", -500, 1500, 10, " ms")}
      ${R("captions.wordMs", "Min. time per word", 120, 600, 10, " ms")}
    </div>

    <div class="pane" data-pane="overlay">
      <div class="f wide">
        <label>Streamer Overlay Badge Preset</label>
        <div class="chips">
          <button type="button" class="chip" id="badge-boeshi" data-badge="boeshi_twitch">🟣 Boeshi Twitch Badge</button>
          <button type="button" class="chip" id="badge-kreek" data-badge="kreekcraft_cliplaunch">🟡 KreekCraft ClipLaunch</button>
          <button type="button" class="chip" id="badge-crop" data-badge="video_crop">📷 Live Video Chat Box</button>
          <button type="button" class="chip" id="badge-none" data-badge="none">❌ None</button>
        </div>
      </div>
      <div class="f wide">
        <label>Custom Overlay Badge Path (or URL)</label>
        <input type="text" data-k="overlay.badgePath" placeholder="assets/overlays/boeshi_overlay_clean.png">
      </div>
      <div class="f wide">
        <label>Badge Placement</label>
        ${chips("overlay.place", [["br", "↘ Lower-Right Facecam (Boeshi)"], ["sub_center", "⬇️ Sub-Streamer Center (KreekCraft)"], ["tr", "↗ Top-Right Game"], ["tl", "↖ Top-Left"], ["custom", "🎯 Custom Drag"]])}
      </div>
      ${F("Enable overlay preview", CK("overlay.enabled", "Show overlay badge"))}
      ${R("overlay.scale", "Badge size (% of width)", 0.1, 0.8, 0.01)}
      ${R("overlay.opacity", "Badge opacity", 0.2, 1, 0.01)}
      ${R("overlay.radius", "Corner roundness", 0, 80, 1, "px")}
      ${R("overlay.borderW", "Border width", 0, 20, 1, "px")}${CP("overlay.borderColor", "Border color")}
      <div class="f wide">
        <label>🤖 Custom Clipper Instructions for Antigravity Pipeline</label>
        <textarea rows="3" data-k="overlay.antigravityInstructions" placeholder="e.g. Place streamer's official twitch badge in the lower-right dark corner of the facecam tier leaving his chin clear. Keep clip focused on high-energy voice roast moments."></textarea>
        <div class="note" style="margin-top:4px">These instructions will be recorded in the layout profile and Antigravity will automatically adhere to them when assembling the master Short.</div>
      </div>
    </div>

    <div class="pane" data-pane="neon">
      ${F("Enable neon border", CK("neon.enabled", "Glow border"))}
      ${F("Put it around", chips("neon.target", [["streamer", "Streamer facecam (Auto)"], ["game", "Game area"], ["both", "Both"], ["overlay", "Overlay"]]), 'class="f wide"')}
      ${F("Style", chips("neon.style", NEON_STYLES), 'class="f wide"')}
      ${F("Main color", sw("neon.color") + '<input type="color" data-k="neon.color" style="margin-top:6px">')}
      ${F("Second color (spin / double)", sw("neon.color2") + '<input type="color" data-k="neon.color2" style="margin-top:6px">')}
      ${R("neon.thickness", "Line thickness", 2, 40, 1, "px")}
      ${R("neon.glow", "Glow strength", 0, 90, 1)}
      ${R("neon.speed", "Animation speed", 0.2, 4, 0.1, "×")}
    </div>

    <div class="pane" data-pane="summary"><div class="sum" id="sum"></div><pre id="json"></pre></div>`;
  }

  function build() {
    host = document.createElement("div"); host.id = "sls-host"; root = host.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${CSS}</style>
    <div class="panel" id="panel">
      <div class="hd" id="drag"><span class="grip">⋮⋮</span><b>StreamLayout Studio</b><span class="src" id="srcline"></span><span class="sp"></span><button class="ic" id="x" title="Close">✕</button></div>
      <div class="studio-workspace">
        <!-- LEFT COLUMN: Landscape Video + Controls (Scrollable) -->
        <div class="studio-left">
          <div class="lbl">Landscape Video Cropper <small>drag boxes to choose crops · corners to resize</small></div>
          <div class="lv" id="lv"><canvas id="lc"></canvas><div id="boxes"></div></div>
          <div class="tp"><button id="pp">⏸</button><button id="mu">🔊</button><span id="tm"></span></div>
          
          <div class="panes-wrapper">
            <div class="tabs" id="tabs">
              <button class="tab on" data-tab="layout">Layout & Presets</button>
              <button class="tab" data-tab="title">Title Banner</button>
              <button class="tab" data-tab="captions">Captions</button>
              <button class="tab" data-tab="overlay">Overlay & Instructions</button>
              <button class="tab" data-tab="neon">Neon Border</button>
              <button class="tab" data-tab="summary">Summary</button>
            </div>
            ${paneHTML()}
          </div>
        </div>

        <!-- RIGHT COLUMN: Pinned Live Portrait Preview (ALWAYS VISIBLE!) -->
        <div class="studio-right">
          <div class="lbl">Live Portrait Preview (9:16) <label class="ck" style="margin-left:auto"><input type="checkbox" data-k="ui.guides"> guides</label></div>
          <div class="pv"><canvas id="pc"></canvas></div>
          <div class="mini" id="mini"></div>
        </div>
      </div>
      <div class="ft"><label class="ck"><input type="checkbox" data-k="ui.askWhere"> Ask where to save</label><span class="sp"></span><span id="toast"></span><button class="btn" id="copy">Copy JSON</button><button class="btn" id="cancel">Cancel</button><button class="btn pri" id="save">Save layout</button></div>
    </div>`;
    $ = (s) => root.querySelector(s);
    // keep YouTube shortcuts from firing while typing in the panel
    ["keydown", "keyup", "keypress"].forEach((ev) => host.addEventListener(ev, (e) => e.stopPropagation()));
    pc = $("#pc"); pctx = pc.getContext("2d"); lc = $("#lc"); lctx = lc.getContext("2d");

    // delegated controls
    root.addEventListener("input", (e) => { const t = e.target; if (!t.matches || !t.matches("input[data-k],select[data-k],textarea[data-k]")) return; const k = t.dataset.k; const v = t.type === "checkbox" ? t.checked : t.type === "range" ? parseFloat(t.value) : t.value; set(k, v); });
    root.addEventListener("click", (e) => {
      const pbtn = e.target.closest("[data-preset]");
      if (pbtn) {
        applyPreset(pbtn.dataset.preset);
        return;
      }
      const b = e.target.closest("[data-v]");
      if (b) set(b.dataset.k, JSON.parse(b.dataset.v));
    });
    $("#tabs").addEventListener("click", (e) => { const t = e.target.closest(".tab"); if (!t) return; root.querySelectorAll(".tab").forEach((x) => x.classList.toggle("on", x === t)); root.querySelectorAll(".pane").forEach((p) => p.classList.toggle("on", p.dataset.pane === t.dataset.tab)); refreshUI(); });
    $("#x").onclick = $("#cancel").onclick = close;
    $("#save").onclick = save; $("#copy").onclick = () => { navigator.clipboard.writeText(JSON.stringify(buildSpec(), null, 2)).then(() => toast("JSON copied")); };
    $("#pp").onclick = () => { const v = getVideo(); if (v) v.paused ? v.play() : v.pause(); };
    $("#mu").onclick = () => { const v = getVideo(); if (v) v.muted = !v.muted; };
    $("#ccOn").onclick = enableCC;
    $("#useTitle").onclick = () => set("title.text", srcInfo().title);
    $("#swap").onclick = () => { const t = S.regions.top; S.regions.top = S.regions.bottom; S.regions.bottom = t; conformAll(); afterChange(); };
    $("#resetCrops").onclick = () => { const d = defaults().regions; S.regions.top = d.top; S.regions.bottom = d.bottom; S.regions.overlay = d.overlay; conformAll(); afterChange(); };

    // draggable panel
    const panel = $("#panel"); let pd = null;
    $("#drag").addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; const r = panel.getBoundingClientRect(); pd = { dx: e.clientX - r.left, dy: e.clientY - r.top }; $("#drag").setPointerCapture(e.pointerId); });
    $("#drag").addEventListener("pointermove", (e) => { if (!pd) return; panel.style.left = clamp(e.clientX - pd.dx, 0, innerWidth - 100) + "px"; panel.style.top = clamp(e.clientY - pd.dy, 0, innerHeight - 60) + "px"; panel.style.right = "auto"; });
    $("#drag").addEventListener("pointerup", () => (pd = null));

    // landscape boxes
    const boxes = $("#boxes");
    boxes.addEventListener("pointerdown", (e) => { const bx = e.target.closest(".box"); if (!bx) return; const key = bx.dataset.r; boxDrag = { key, h: e.target.dataset.h || "move", rc: $("#lv").getBoundingClientRect(), start: { ...S.regions[key] }, sx: e.clientX, sy: e.clientY }; bx.setPointerCapture(e.pointerId); e.preventDefault(); });
    boxes.addEventListener("pointermove", onBoxDrag);
    boxes.addEventListener("pointerup", () => (boxDrag = null));

    // portrait interactions
    pc.addEventListener("pointerdown", (e) => {
      const p = pcPoint(e), g = geom(); let what = null;
      const inb = (r) => r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
      if (S.overlay.enabled && inb(hits.overlay)) what = "overlay";
      else if (S.captions.enabled && inb(hits.caption)) what = "caption";
      else if (S.title.enabled && inb(hits.title)) what = "title";
      else if (g.split && Math.abs(p.y - g.split) < 40) what = "split";
      if (!what) return; capDrag = { what, dx: what === "overlay" ? p.x - S.overlay.px * S.output.width : 0, dy: what === "overlay" ? p.y - S.overlay.py * S.output.height : 0 }; pc.setPointerCapture(e.pointerId);
    });
    pc.addEventListener("pointermove", (e) => {
      const p = pcPoint(e), W = S.output.width, H = S.output.height;
      if (!capDrag) { const g = geom(); const inb = (r) => r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; pc.style.cursor = (S.overlay.enabled && inb(hits.overlay)) || (S.captions.enabled && inb(hits.caption)) || (S.title.enabled && inb(hits.title)) ? "move" : g.split && Math.abs(p.y - g.split) < 40 ? "row-resize" : "default"; return; }
      if (capDrag.what === "overlay") { S.overlay.px = clamp((p.x - capDrag.dx) / W, 0, 1); S.overlay.py = clamp((p.y - capDrag.dy) / H, 0, 1); }
      else if (capDrag.what === "caption") { S.captions.pos = "custom"; S.captions.y = clamp(p.y / H, 0.03, 0.97); }
      else if (capDrag.what === "title") { S.title.pos = "custom"; S.title.y = clamp(p.y / H, 0.03, 0.97); }
      else if (capDrag.what === "split") { S.layout.splitPct = Math.round(clamp((p.y / H) * 100, 25, 80)); conformAll(); }
      afterChange(false);
    });
    pc.addEventListener("pointerup", () => (capDrag = null));
    
    root.addEventListener("click", (e) => {
      const bbtn = e.target.closest("[data-badge]");
      if (bbtn) {
        const badge = bbtn.dataset.badge;
        S.overlay.badgePreset = badge;
        if (badge === "boeshi_twitch") {
          S.overlay.enabled = true;
          S.overlay.badgePath = "assets/overlays/boeshi_overlay_clean.png";
          S.overlay.px = 0.82; S.overlay.py = 0.35; S.overlay.scale = 0.35;
          S.overlay.antigravityInstructions = "Place official Boeshi Twitch overlay badge in the lower-right dark corner of the facecam tier leaving his face and chin clear.";
        } else if (badge === "kreekcraft_cliplaunch") {
          S.overlay.enabled = true;
          S.overlay.badgePath = "assets/overlays/kreekcraft_overlay.png";
          S.overlay.px = 0.5; S.overlay.py = 0.38; S.overlay.scale = 0.54;
          S.overlay.antigravityInstructions = "Place official KreekCraft overlay badge directly below the streamer facecam tier for ClipLaunch campaign compliance.";
        } else if (badge === "video_crop") {
          S.overlay.enabled = true;
          S.overlay.badgePath = "";
        } else if (badge === "none") {
          S.overlay.enabled = false;
        }
        afterChange();
        toast("✓ Selected badge: " + badge);
      }
    });

    built = true;
  }
  function pcPoint(e) { const r = pc.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * S.output.width, y: ((e.clientY - r.top) / r.height) * S.output.height }; }

  function onBoxDrag(e) {
    if (!boxDrag) return; const { key, h, rc, start } = boxDrag; const { vw, vh } = frameDims(); const r = S.regions[key];
    if (h === "move") { r.x = clamp(start.x + (e.clientX - boxDrag.sx) / rc.width, 0, 1 - start.w); r.y = clamp(start.y + (e.clientY - boxDrag.sy) / rc.height, 0, 1 - start.h); }
    else {
      const a = aspectOf(key), left = h.includes("w"), top = h.includes("n");
      const ax = left ? start.x + start.w : start.x, ay = top ? start.y + start.h : start.y;
      const mx = clamp((e.clientX - rc.left) / rc.width, 0, 1), my = clamp((e.clientY - rc.top) / rc.height, 0, 1);
      let w = Math.abs(mx - ax), hh = Math.abs(my - ay); const maxW = left ? ax : 1 - ax, maxH = top ? ay : 1 - ay;
      if (a) { w = Math.max(w, 0.05); let hw = (w * vw) / a / vh; if (hw > maxH) { hh = maxH; w = (hh * vh * a) / vw; } else hh = hw; if (w > maxW) { w = maxW; hh = (w * vw) / a / vh; } }
      else { w = clamp(w, 0.03, maxW); hh = clamp(hh, 0.03, maxH); }
      r.x = left ? ax - w : ax; r.y = top ? ay - hh : ay; r.w = w; r.h = hh;
    }
    afterChange(false);
  }

  function refreshBoxes() {
    const need = ["top"]; if (S.layout.mode === "split") need.push("bottom"); if (S.overlay.enabled) need.push("overlay");
    const holder = $("#boxes");
    const streamerTop = (S.layout.streamerSlot || "top") === "top";
    const sig = need.join(",") + ":" + streamerTop + ":" + S.layout.mode;
    if (holder.dataset.sig !== sig) {
      holder.innerHTML = need.map((k) => {
        const role = getSlotRole(k);
        const label = getSlotLabel(k);
        return `<div class="box ${role}" data-r="${k}"><span>${label}</span>${["nw", "ne", "sw", "se"].map((h) => `<i data-h="${h}"></i>`).join("")}</div>`;
      }).join("");
      holder.dataset.sig = sig;
    }
    need.forEach((k) => {
      const el = holder.querySelector(`[data-r=${k}]`);
      if (el) {
        const r = S.regions[k];
        el.style.cssText = `left:${r.x * 100}%;top:${r.y * 100}%;width:${r.w * 100}%;height:${r.h * 100}%`;
      }
    });
  }

  const fmt = (v) => (typeof v === "number" ? (Math.abs(v) < 5 && v % 1 ? v.toFixed(2) : Math.round(v)) : v);
  function getVal(k) { if (k === "captions.y") return capY(); if (k === "title.y") return titleY(); return getPath(S, k); }
  function refreshUI() {
    if (!built) return;
    root.querySelectorAll("[data-k]").forEach((el) => {
      const k = el.dataset.k;
      if (el.dataset.v !== undefined) { el.classList.toggle("on", JSON.stringify(getVal(k)) === el.dataset.v); return; }
      if (k === "overlay.place") return;
      if (el.type === "checkbox") el.checked = !!getVal(k); else if (root.activeElement !== el) el.value = getVal(k);
    });
    root.querySelectorAll("[data-out]").forEach((el) => (el.textContent = fmt(getVal(el.dataset.out)) + (el.dataset.unit || "")));
    root.querySelectorAll("[data-when]").forEach((el) => { const m = el.dataset.when.match(/^(.+?)(!?)=(.+)$/); if (m) el.hidden = (String(getVal(m[1])) === m[3]) === (m[2] === "!"); });
    $("#capDesc").textContent = "▸ " + CAP_STYLES[S.captions.style].desc;
    refreshBoxes(); refreshSummary();
  }
  function describe() {
    const g = geom(), { vw, vh } = frameDims(), px = (k) => { const r = S.regions[k]; return `${Math.round(r.w * vw)}×${Math.round(r.h * vh)} @ (${Math.round(r.x * vw)},${Math.round(r.y * vh)})`; };
    const C = S.captions, T = S.title, N = S.neon, O = S.overlay;
    const nTarget = { bottom: "streamer area", top: "game area", both: "both areas", overlay: "overlay" }[N.target];
    return [
      ["Output", `${S.output.ratio} · ${S.output.width}×${S.output.height} · ${S.layout.mode === "split" ? `two areas, top ${S.layout.splitPct}% / bottom ${100 - S.layout.splitPct}%` : "single crop"} · bg ${S.layout.bg}`],
      [S.layout.mode === "split" ? "Game crop" : "Main crop", `${px("top")} of ${vw}×${vh}  →  top slot`],
      ...(g.bottom ? [["Streamer crop", `${px("bottom")}  →  bottom slot`]] : []),
      ["Captions", C.enabled ? `${CAP_STYLES[C.style].label} · ${C.font} ${C.size}px · ${ONE_WORD.includes(C.style) ? 1 : C.maxWords} word(s) · placed ${vpos(capY())} (${Math.round(capY() * 100)}%) · accent ${C.highlight}${C.upper ? " · UPPERCASE" : ""}` : "off"],
      ["Title", T.enabled && T.text ? `“${T.text}” · ${T.style} · ${T.font} ${T.size}px · placed ${vpos(titleY())} (${T.pos})` : "off"],
      ["Overlay", O.enabled ? `crop ${px("overlay")} → placed ${vpos(O.py)} ${hpos(O.px)}, ${Math.round(O.scale * 100)}% width` : "off"],
      ["Neon border", N.enabled ? `${NEON_STYLES.find((s) => s[0] === N.style)[1]} · ${N.color}${["spin", "double"].includes(N.style) ? " + " + N.color2 : ""} · ${N.thickness}px, glow ${N.glow} · around ${nTarget}` : "off"],
    ];
  }
  function refreshSummary() {
    const d = describe();
    const mini = $("#mini"); mini.innerHTML = d.slice(g0(d)).map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join("");
    $("#capStatus").textContent = capStatus();
    if ($(".pane.on").dataset.pane === "summary") { $("#sum").innerHTML = d.map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join(""); $("#json").textContent = JSON.stringify(buildSpec(), null, 2); }
  }
  const g0 = (d) => d.findIndex((x) => x[0] === "Captions");

  /* ------------------------------------------------------------------ state changes */
  function set(path, val) {
    if (path === "overlay.place") { const m = { tl: [0.27, 0.2], tr: [0.73, 0.2], c: [0.5, 0.5], bl: [0.27, 0.8], br: [0.73, 0.8] }[val]; S.overlay.px = m[0]; S.overlay.py = m[1]; return afterChange(); }
    if (path === "captions.y") S.captions.pos = "custom";
    if (path === "title.y") S.title.pos = "custom";
    if ((path === "captions.pos" && val === "custom") || (path === "title.pos" && val === "custom")) { const k = path.split(".")[0]; S[k].y = k === "captions" ? capY() : titleY(); }
    setPath(S, path, val);
    if (path === "output.ratio") { const [w, h] = RATIOS[val]; S.output.width = w; S.output.height = h; resizePortrait(); conformAll(); }
    if (["layout.mode", "layout.splitPct", "layout.pad"].includes(path)) conformAll();
    if (path === "captions.style") { const d = CAP_STYLES[val]; S.captions.maxWords = d.words; S.captions.upper = d.upper; }
    afterChange();
  }
  let saveT = 0;
  function afterChange(ui = true) {
    if (ui) refreshUI(); else { refreshBoxes(); refreshSummary(); }
    clearTimeout(saveT); saveT = setTimeout(() => { try { hasChrome() && chrome.storage.local.set({ sls_state: S }); } catch (e) {} }, 400);
  }
  function resizePortrait() {
    const W = S.output.width, H = S.output.height, s = Math.min(300 / W, 520 / H);
    pc.style.width = W * s + "px"; pc.style.height = H * s + "px"; pc.width = Math.round(W * s * 2); pc.height = Math.round(H * s * 2); K = pc.width / W;
  }
  function resizeLandscape() {
    const { vw, vh } = frameDims(); const key = vw + "x" + vh; if (lc.dataset.k === key) return; lc.dataset.k = key;
    lc.width = 960; lc.height = Math.round((960 * vh) / vw); $("#lv").style.aspectRatio = `${vw}/${vh}`; conformAll(); refreshBoxes();
  }

  /* ------------------------------------------------------------------ save */
  const px = (k) => { const { vw, vh } = frameDims(); const r = S.regions[k]; return { x: Math.round(r.x * vw), y: Math.round(r.y * vh), w: Math.round(r.w * vw), h: Math.round(r.h * vh) }; };
  const rnd = (r) => r && { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) };
  function buildSpec() {
    const g = geom(), info = srcInfo(), C = S.captions, T = S.title, W = S.output.width, H = S.output.height;
    const region = (key, role, out) => ({ role, normalized: { ...S.regions[key] }, source_px: px(key), output_px: rnd(out) });
    return {
      schema: "streamlayout/1", createdAt: new Date().toISOString(), source: info,
      output: { ratio: S.output.ratio, width: W, height: H, fps: 30 },
      layout: { mode: S.layout.mode, streamerSlot: S.layout.streamerSlot || "top", splitPct: S.layout.splitPct, splitY_px: g.split, padding: S.layout.pad, cornerRadius: S.layout.radius, background: { mode: S.layout.bg, color1: S.layout.bgColor1, color2: S.layout.bgColor2 } }, roles: { streamer: (S.layout.streamerSlot || "top") === "top" ? "top" : "bottom", game: (S.layout.streamerSlot || "top") === "top" ? "bottom" : "top" },
      regions: { top: region("top", S.layout.mode === "split" ? "game" : "main", g.top), ...(g.bottom ? { bottom: region("bottom", "streamer", g.bottom) } : {}) },
      overlay: S.overlay.enabled ? { enabled: true, badgePreset: S.overlay.badgePreset, badgePath: S.overlay.badgePath, source: { normalized: { ...S.regions.overlay }, source_px: px("overlay") }, output_px: rnd(ovRect()), center: { x: S.overlay.px, y: S.overlay.py }, scaleOfWidth: S.overlay.scale, opacity: S.overlay.opacity, cornerRadius: S.overlay.radius, border: { width: S.overlay.borderW, color: S.overlay.borderColor } } : { enabled: false },
      antigravity_instructions: { overlay_badge_path: S.overlay.badgePath, overlay_badge_preset: S.overlay.badgePreset, custom_notes: S.overlay.antigravityInstructions || "" },
      title: T.enabled && (T.text || T.text2) ? { enabled: true, text: T.text, text2: T.text2, style: T.style, font: T.font, size: T.size, color: T.color, color2: T.color2, barColor: T.bg, position: T.pos, centerY: +titleY().toFixed(4), humanPlacement: vpos(titleY()) } : { enabled: false },
      captions: C.enabled ? { enabled: true, style: C.style, styleName: CAP_STYLES[C.style].label, timing: { mode: "word-by-word", syncOffsetMs: C.offset, minWordMs: C.wordMs, source: C.source }, wordsOnScreen: ONE_WORD.includes(C.style) ? 1 : C.maxWords, font: C.font, size: C.size, uppercase: C.upper, colors: { text: C.color, activeWord: C.highlight, outline: C.stroke }, position: C.pos, centerY: +capY().toFixed(4), humanPlacement: vpos(capY()), maxWidth: 0.9 } : { enabled: false },
      neon: S.neon.enabled ? { enabled: true, around: S.neon.target === "bottom" ? "streamer" : S.neon.target, style: S.neon.style, color: S.neon.color, color2: S.neon.color2, thickness: S.neon.thickness, glow: S.neon.glow, speed: S.neon.speed } : { enabled: false },
      summary: describe().map(([a, b]) => `${a}: ${b}`),
    };
  }
  const slug = (s) => (s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30);
  function toast(m) { $("#toast").textContent = m; $("#toast").title = m; }
  function downloadBlob(text, filename) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function save() {
    const spec = buildSpec(), json = JSON.stringify(spec, null, 2);
    const name = `${slug(spec.source.channel) || "stream"}_${spec.source.videoId || "video"}_${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}.json`;
    try { hasChrome() && chrome.storage.local.set({ sls_state: S, sls_last_layout: spec }); } catch (e) {}
    if (hasChrome()) {
      toast("Saving…");
      chrome.runtime.sendMessage({ type: "sls-save", name, json, askWhere: S.ui.askWhere }, (r) => {
        if (chrome.runtime.lastError || !r || !r.ok) {
          downloadBlob(json, name);
          toast("✓ Saved via download: " + name);
        } else {
          toast("✓ Saved: " + (r.path || name));
        }
      });
    } else {
      downloadBlob(json, name);
      toast("✓ Downloaded " + name);
    }
  }

  /* ------------------------------------------------------------------ loop / open / close */
  let capTimer = 0, styleTag = null;
  function loop() {
    if (!isOpen) return; raf = requestAnimationFrame(loop);
    const v = getVideo(), now = performance.now();
    resizeLandscape();
    if (v && v.readyState >= 2) { try { lctx.drawImage(v, 0, 0, lc.width, lc.height); } catch (e) {} }
    drawPortrait(now);
    if (v) { $("#pp").textContent = v.paused ? "▶" : "⏸"; $("#mu").textContent = v.muted ? "🔇" : "🔊"; const t = Math.floor(v.currentTime); $("#tm").textContent = srcInfo().isLive ? "● LIVE" : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; }
  }
  async function open() {
    if (isOpen) return;
    if (!built) build();
    try { if (hasChrome()) { const r = await chrome.storage.local.get("sls_state"); if (r.sls_state) S = merge(defaults(), r.sls_state); } } catch (e) {}
    const info = srcInfo(); if (!S.title.text) S.title.text = info.title.slice(0, 80);
    $("#srcline").textContent = (info.isLive ? "● LIVE · " : "") + (info.channel ? info.channel + " — " : "") + info.title;
    document.documentElement.appendChild(host); isOpen = true;
    styleTag = document.createElement("style"); styleTag.textContent = ".ytp-caption-window-container{opacity:0!important}"; document.head.appendChild(styleTag);
    resizePortrait(); lc.dataset.k = ""; resizeLandscape(); conformAll(); refreshUI();
    if (S.captions.source === "youtube") enableCC();
    capTimer = setInterval(pollCaps, 80); raf = requestAnimationFrame(loop);
  }
  function close() { isOpen = false; cancelAnimationFrame(raf); clearInterval(capTimer); host && host.remove(); styleTag && styleTag.remove(); }
  const toggle = () => (isOpen ? close() : open());

  try { hasChrome() && chrome.runtime.onMessage.addListener((m) => { if (m && m.type === "sls-toggle") toggle(); }); } catch (e) {}
  document.addEventListener("sls-toggle", toggle);
  document.addEventListener("keydown", (e) => { if (e.altKey && (e.key === "l" || e.key === "L" || e.code === "KeyL")) { e.preventDefault(); toggle(); } });
  setInterval(() => {
    // YouTube player controls
    const rc = document.querySelector(".ytp-right-controls");
    if (rc && !rc.querySelector(".sls-btn")) {
      const b = document.createElement("button");
      b.className = "ytp-button sls-btn";
      b.title = "StreamLayout – make a vertical layout (Alt+L)";
      b.innerHTML = '<svg viewBox="0 0 36 36" width="100%" height="100%"><rect x="11" y="6" width="14" height="24" rx="2.5" fill="none" stroke="#00f0ff" stroke-width="2.4"/><path d="M11 19h14" stroke="#ff2bd6" stroke-width="2.4"/></svg>';
      b.onclick = (e) => { e.stopPropagation(); toggle(); };
      rc.prepend(b);
    }
    // Twitch player controls
    const twitchRc = document.querySelector(".player-controls__right-control-group") || document.querySelector('[data-a-target="player-control-right"]');
    if (twitchRc && !twitchRc.querySelector(".sls-btn")) {
      const b = document.createElement("button");
      b.className = "sls-btn sls-btn-twitch";
      b.title = "StreamLayout – make a vertical layout (Alt+L)";
      b.style.cssText = "background:none;border:none;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;margin-right:6px;vertical-align:middle;";
      b.innerHTML = '<svg viewBox="0 0 36 36" width="22" height="22"><rect x="11" y="6" width="14" height="24" rx="2.5" fill="none" stroke="#00f0ff" stroke-width="2.4"/><path d="M11 19h14" stroke="#ff2bd6" stroke-width="2.4"/></svg>';
      b.onclick = (e) => { e.stopPropagation(); toggle(); };
      twitchRc.prepend(b);
    }
  }, 1500);
  window.__sls = { open, close, get state() { return S; }, buildSpec: () => buildSpec() };
})();
