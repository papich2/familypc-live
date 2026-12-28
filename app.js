(() => {
  const CFG = window.D05_CONFIG;
  const VIDEOS = window.D05_VIDEOS;
  const SFX = window.D05_SFX;

  let zTop = 30;
  let activeVid = VIDEOS[0];
  let ytCat = "all";
  let arcCat = "all";
  let arcQuery = "";
  let pendingVideoAfterUnlock = null;
  let pendingSecretAfterUnlock = null;
  let verifyTimer = null;
  let firstUserClickDone = false;

  const WIN_LABELS = {
    youtube: "🌐 YouTube 2006",
    msn: "💬 MSN Messenger",
    twitter: "🐦 Twitter 2007",
    winamp: "⚡ Winamp 2.91",
    paint: "🎨 untitled - Paint",
    mine: "💣 Minesweeper",
    limewire: "🍋 LimeWire Pro",
    secret: "🔓 2005 Vault App",
  };

  function isUnlocked() {
    const qs = new URLSearchParams(location.search);
    if (qs.get("unlocked") === "1" || qs.get("demo") === "1") return true;
    try {
      const raw = localStorage.getItem(CFG.passKey);
      if (!raw) return false;
      return Number(JSON.parse(raw).exp) > Date.now();
    } catch {
      return false;
    }
  }

  function setUnlocked() {
    try {
      localStorage.setItem(CFG.passKey, JSON.stringify({ exp: Date.now() + CFG.passHours * 3600 * 1000 }));
    } catch {}
  }

  function canWatch(v) {
    return v.free || isUnlocked();
  }

  // ===== TOAST =====
  const toastEl = document.getElementById("toast");
  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 2500);
  }

  // ===== DOM =====
  const crtRig = document.getElementById("crtRig");
  const xpScreen = document.getElementById("xpScreen");
  const xpBootOverlay = document.getElementById("xpBootOverlay");
  const xpStartBtn = document.getElementById("xpStartBtn");
  const xpStartMenu = document.getElementById("xpStartMenu");
  const xpTbApps = document.getElementById("xpTbApps");
  const btnFan = document.getElementById("btnFan");
  const btnSfx = document.getElementById("btnSfx");
  const btnCrt = document.getElementById("btnCrt");
  const btnZoom = document.getElementById("btnZoom");
  const barZoomBtn = document.getElementById("barZoomBtn");
  const btnVaultStatus = document.getElementById("btnVaultStatus");
  const vaultStatusTxt = document.getElementById("vaultStatusTxt");
  const dbNowPlaying = document.getElementById("dbNowPlaying");

  // ===== WINDOW MANAGER =====
  function updateTaskbar() {
    xpTbApps.innerHTML = "";
    Object.keys(WIN_LABELS).forEach((k) => {
      const w = document.getElementById(`win-${k}`);
      if (!w || w.classList.contains("hidden")) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `xtb-tab ${w.classList.contains("active") ? "active" : ""}`;
      btn.textContent = WIN_LABELS[k];
      btn.addEventListener("click", () => {
        SFX.playClick();
        focusWin(k);
      });
      xpTbApps.appendChild(btn);
    });
  }

  function focusWin(key) {
    document.querySelectorAll(".xp-win").forEach((el) => el.classList.remove("active"));
    const w = document.getElementById(`win-${key}`);
    if (!w) return;
    w.classList.remove("hidden");
    w.classList.add("active");
    w.style.zIndex = String(++zTop);
    xpStartMenu.classList.add("hidden");
    updateTaskbar();
  }

  function closeWin(key) {
    const w = document.getElementById(`win-${key}`);
    if (!w) return;
    w.classList.add("hidden");
    w.classList.remove("active");
    if (key === "youtube") stopYtIframe();
    if (key === "winamp") { SFX.stopWinamp(); syncWinampUI(); }
    updateTaskbar();
  }

  document.querySelectorAll("[data-open]").forEach((el) => {
    el.addEventListener("click", () => {
      SFX.playClick();
      const k = el.dataset.open;
      focusWin(k);
      if (k === "winamp" && !SFX.winampPlaying) {
        SFX.startWinamp();
        syncWinampUI();
      }
    });
  });

  document.querySelectorAll(".xp-win").forEach((w) => {
    w.addEventListener("mousedown", () => focusWin(w.dataset.win));
  });

  document.querySelectorAll("[data-close]").forEach((b) => {
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      SFX.playClick();
      closeWin(b.dataset.close);
    });
  });

  document.querySelectorAll("[data-min]").forEach((b) => {
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      SFX.playClick();
      document.getElementById(`win-${b.dataset.min}`)?.classList.add("hidden");
      updateTaskbar();
    });
  });

  document.querySelectorAll("[data-max]").forEach((b) => {
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      SFX.playClick();
      const w = document.getElementById(`win-${b.dataset.max}`);
      if (w) w.classList.toggle("maximized");
    });
  });

  // Draggable XP titlebars + Double-click to Maximize (authentic WinXP!)
  let dragWin = null;
  let dragOX = 0, dragOY = 0;
  document.querySelectorAll("[data-drag]").forEach((bar) => {
    bar.addEventListener("dblclick", (e) => {
      if (e.target.closest("button")) return;
      const w = document.getElementById(bar.dataset.drag);
      if (!w || w.dataset.win === "winamp" || w.dataset.win === "mine" || w.dataset.win === "limewire") return;
      SFX.playClick();
      w.classList.toggle("maximized");
    });
    bar.addEventListener("mousedown", (e) => {
      if (e.target.closest("button")) return;
      const w = document.getElementById(bar.dataset.drag);
      if (!w || w.classList.contains("maximized")) return;
      focusWin(w.dataset.win);
      dragWin = w;
      dragOX = e.clientX - w.offsetLeft;
      dragOY = e.clientY - w.offsetTop;
    });
  });
  window.addEventListener("mousemove", (e) => {
    if (!dragWin) return;
    const scr = xpScreen.getBoundingClientRect();
    const nx = Math.max(-80, Math.min(scr.width - 100, e.clientX - dragOX));
    const ny = Math.max(0, Math.min(scr.height - 62, e.clientY - dragOY));
    dragWin.style.left = `${nx}px`;
    dragWin.style.top = `${ny}px`;
  });
  window.addEventListener("mouseup", () => { dragWin = null; });

  // Start menu
  xpStartBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    SFX.playClick();
    xpStartMenu.classList.toggle("hidden");
  });
  xpScreen.addEventListener("click", (e) => {
    if (!e.target.closest("#xpStartMenu") && !e.target.closest("#xpStartBtn")) {
      xpStartMenu.classList.add("hidden");
    }
    if (!firstUserClickDone) {
      firstUserClickDone = true;
    }
  });

  // ===== TOP STUDIO BAR & CRT HARDWARE CONTROLS =====
  function toggleZoom() {
    const on = document.body.classList.toggle("zoom-xp");
    btnZoom.classList.toggle("active", on);
    btnZoom.textContent = on ? "↙ EXIT ZOOM" : "⛶ ZOOM PC";
    barZoomBtn.textContent = on ? "↙ Exit Zoom" : "⛶ Zoom PC";
    SFX.playClick();
  }
  btnZoom.addEventListener("click", toggleZoom);
  barZoomBtn.addEventListener("click", toggleZoom);

  btnCrt.addEventListener("click", () => {
    const on = document.body.classList.toggle("crt-on");
    btnCrt.classList.toggle("active", on);
    btnCrt.textContent = on ? "● CRT" : "CRT";
    SFX.playClick();
  });

  btnSfx.addEventListener("click", () => {
    const next = !SFX.enabled;
    SFX.setEnabled(next);
    btnSfx.classList.toggle("active", next);
    btnSfx.textContent = next ? "● SFX" : "SFX OFF";
    document.getElementById("traySfx").textContent = next ? "🔊" : "🔇";
    if (next) SFX.playClick();
    showToast(next ? "Windows XP SFX: ON" : "Windows XP SFX: MUTED");
  });
  document.getElementById("traySfx").addEventListener("click", () => btnSfx.click());

  btnFan.addEventListener("click", () => {
    const on = SFX.toggleFan();
    btnFan.classList.toggle("active", on);
    btnFan.textContent = on ? "● PC FAN" : "PC FAN";
    showToast(on ? "2005 Beige PC Fan + Midnight Hum: ON" : "PC Fan ambient: OFF");
  });

  // CRT OSD Menu Easter Egg
  const crtOsd = document.getElementById("crtOsd");
  let osdTimer = null;
  function triggerOsd() {
    SFX.playClick();
    crtOsd.classList.remove("hidden");
    if (osdTimer) clearTimeout(osdTimer);
    osdTimer = setTimeout(() => crtOsd.classList.add("hidden"), 2600);
  }
  document.getElementById("btnOsd")?.addEventListener("click", triggerOsd);

  // XP Tray Balloon dismiss
  const xpBalloon = document.getElementById("xpBalloon");
  document.getElementById("xpBalloonClose")?.addEventListener("click", () => {
    SFX.playClick();
    xpBalloon?.classList.add("hidden");
  });

  function triggerDegauss() {
    SFX.playDegauss();
    xpScreen.classList.remove("degauss");
    void xpScreen.offsetWidth;
    xpScreen.classList.add("degauss");
    showToast("CRT Trinitron Degaussed!");
  }
  document.getElementById("btnDegauss").addEventListener("click", triggerDegauss);
  document.getElementById("xsmDegaussBtn").addEventListener("click", () => {
    xpStartMenu.classList.add("hidden");
    triggerDegauss();
  });

  function triggerReboot() {
    xpStartMenu.classList.add("hidden");
    xpBootOverlay.classList.remove("hidden");
    SFX.playStartup();
    setTimeout(() => {
      xpBootOverlay.classList.add("hidden");
      showToast("Welcome back to 2005!");
    }, 1850);
  }
  document.getElementById("btnReboot").addEventListener("click", triggerReboot);
  document.getElementById("xsmRebootBtn").addEventListener("click", triggerReboot);

  // ===== YOUTUBE 2006 PLAYER =====
  const ie6Url = document.getElementById("ie6Url");
  const ytTitle = document.getElementById("ytTitle");
  const ytPoster = document.getElementById("ytPoster");
  const ytPosterImg = document.getElementById("ytPosterImg");
  const ytIframe = document.getElementById("ytIframe");
  const ytPlayNowBtn = document.getElementById("ytPlayNowBtn");
  const ytViews = document.getElementById("ytViews");
  const ytAuthor = document.getElementById("ytAuthor");
  const ytYear = document.getElementById("ytYear");
  const ytComment = document.getElementById("ytComment");
  const ytDirectLink = document.getElementById("ytDirectLink");
  const ytList = document.getElementById("ytList");
  const ytQueueCount = document.getElementById("ytQueueCount");
  const ytRatingTxt = document.getElementById("ytRatingTxt");
  const ytEmbedInput = document.getElementById("ytEmbedInput");
  const ytExtraComments = document.getElementById("ytExtraComments");
  const ytCommentForm = document.getElementById("ytCommentForm");
  const ytCommentInput = document.getElementById("ytCommentInput");

  const CLASSIC_COMMENTS = [
    { u: "xX_DarkAngel94_Xx", ago: "19 years ago", t: "WHO IS WATCHING THIS IN 2006??? RATE 5 STARS IF U AGREE!!" },
    { u: "Halo2Sniper_05", ago: "19 years ago", t: "my mom yelled at me cuz i laughed too loud at 1am on the family computer lol" },
    { u: "SkaterBoi2005", ago: "18 years ago", t: "way better than anything on MTV right now fr xD" },
    { u: "LinkinParkFan92", ago: "18 years ago", t: "waiting 10 mins for this to buffer on 56k dialup was 100% worth it" },
  ];
  const userCommentsByVid = {};

  function renderExtraComments(v) {
    if (!ytExtraComments) return;
    const custom = userCommentsByVid[v.id] || [];
    const list = [
      ...custom,
      { u: v.author, ago: `${2026 - v.year} years ago · Uploader`, t: v.comment },
      ...CLASSIC_COMMENTS,
    ];
    ytExtraComments.innerHTML = list.map((c) => `
      <div class="ytc-row">
        <div class="ytc-row-meta"><b>${c.u}</b><span>(${c.ago})</span></div>
        <div>${c.t}</div>
      </div>
    `).join("");
  }

  ytCommentForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const txt = (ytCommentInput.value || "").trim();
    if (!txt) return;
    SFX.playClick();
    const safe = txt.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
    if (!userCommentsByVid[activeVid.id]) userCommentsByVid[activeVid.id] = [];
    userCommentsByVid[activeVid.id].unshift({ u: "You (2005)", ago: "just now", t: safe });
    ytCommentInput.value = "";
    renderExtraComments(activeVid);
    showToast("Posted 2006 comment!");
  });

  document.getElementById("ytFavBtn")?.addEventListener("click", () => {
    SFX.playNotify();
    showToast(`★ Added "${activeVid.title}" to 2006 Favorites!`);
  });
  document.getElementById("ytShareBtn")?.addEventListener("click", async () => {
    SFX.playClick();
    try { await navigator.clipboard.writeText("https://familypc.live"); } catch {}
    showToast("Copied familypc.live link!");
  });

  // IE6 Back / Forward / Reload / Home
  function stepUnlockedVideo(dir) {
    SFX.playClick();
    const pool = isUnlocked() ? VIDEOS : VIDEOS.filter((v) => v.free);
    const cur = pool.findIndex((v) => v.id === activeVid.id);
    const next = pool[(cur + dir + pool.length) % pool.length] || VIDEOS[0];
    loadVideo(next, false);
  }
  document.getElementById("ie6Back")?.addEventListener("click", () => stepUnlockedVideo(-1));
  document.getElementById("ie6Fwd")?.addEventListener("click", () => stepUnlockedVideo(1));
  document.getElementById("ie6Reload")?.addEventListener("click", () => { SFX.playClick(); loadVideo(activeVid, false); });
  document.getElementById("ie6Home")?.addEventListener("click", () => { SFX.playClick(); loadVideo(VIDEOS[0], false); });

  function stopYtIframe() {
    ytIframe.src = "";
    ytIframe.classList.add("hidden");
    ytPoster.classList.remove("hidden");
  }

  function loadVideo(v, autoplay = false) {
    if (!canWatch(v)) {
      SFX.playError();
      pendingVideoAfterUnlock = v;
      openGateModal(`Unlock "${v.title}" + 96 More Classics`);
      return;
    }
    activeVid = v;
    ie6Url.textContent = `http://www.youtube.com/watch?v=${v.id}`;
    ytTitle.textContent = v.title;
    ytPosterImg.src = `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`;
    ytViews.textContent = v.views;
    ytAuthor.textContent = v.author;
    ytYear.textContent = String(v.year);
    ytComment.textContent = v.comment;
    ytDirectLink.href = `https://www.youtube.com/watch?v=${v.id}`;
    if (ytEmbedInput) ytEmbedInput.value = `<object width="425" height="350"><param name="movie" value="http://www.youtube.com/v/${v.id}"></param></object>`;
    renderExtraComments(v);
    dbNowPlaying.textContent = `YouTube 2006 · ${v.title} (${v.year})`;

    if (autoplay) {
      SFX.stopWinamp();
      syncWinampUI();
      ytPoster.classList.add("hidden");
      ytIframe.classList.remove("hidden");
      ytIframe.src = `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0`;
    } else {
      stopYtIframe();
    }
    renderYtList();
  }

  ytPoster.addEventListener("click", () => {
    SFX.playClick();
    loadVideo(activeVid, true);
  });
  ytPlayNowBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    SFX.playClick();
    loadVideo(activeVid, true);
  });

  // 2006 5-star clickable rating!
  document.querySelectorAll("#ytStars span").forEach((st) => {
    st.addEventListener("click", () => {
      SFX.playClick();
      const s = Number(st.dataset.s);
      document.querySelectorAll("#ytStars span").forEach((el) => {
        el.style.color = Number(el.dataset.s) <= s ? "#E5A00D" : "#CCCCCC";
      });
      ytRatingTxt.textContent = `You rated ${s}/5 stars! (2006)`;
    });
  });

  document.querySelectorAll("#ytTabs .yt06-tab").forEach((t) => {
    t.addEventListener("click", () => {
      SFX.playClick();
      ytCat = t.dataset.cat;
      document.querySelectorAll("#ytTabs .yt06-tab").forEach((b) => b.classList.toggle("active", b === t));
      renderYtList();
    });
  });

  function bootRandomClassic() {
    SFX.playClick();
    const pool = isUnlocked() ? VIDEOS : VIDEOS.filter((v) => v.free);
    const pick = pool[Math.floor(Math.random() * pool.length)] || VIDEOS[0];
    focusWin("youtube");
    loadVideo(pick, true);
    document.getElementById("top").scrollIntoView({ behavior: "smooth" });
  }
  document.getElementById("ytRandomBtn").addEventListener("click", bootRandomClassic);
  document.getElementById("arcRandomBtn").addEventListener("click", bootRandomClassic);

  function renderYtList() {
    const filtered = VIDEOS.filter((v) => ytCat === "all" || v.cat === ytCat);
    ytQueueCount.textContent = String(filtered.length);
    ytList.innerHTML = "";
    filtered.forEach((v, idx) => {
      const open = canWatch(v);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `yt06-item ${v.id === activeVid.id ? "active" : ""}`;
      btn.innerHTML = `
        <img src="https://i.ytimg.com/vi/${v.id}/hqdefault.jpg" ${idx >= 8 ? 'loading="lazy"' : ""} alt="" />
        <div class="yt06-itxt">
          <div class="yt06-ititle">${v.title}</div>
          <div class="yt06-imeta">${v.year} · <span class="${open ? "yt-badge-free" : "yt-badge-lock"}">${open ? "UNLOCKED" : "🔒 LOCKED"}</span></div>
        </div>
      `;
      btn.addEventListener("click", () => {
        SFX.playClick();
        loadVideo(v, true);
      });
      ytList.appendChild(btn);
    });
  }

  // ===== MSN MESSENGER 7.5 + REAL SCREEN-SHAKING NUDGE! =====
  const msnChat = document.getElementById("msnChat");
  const msnInput = document.getElementById("msnInput");
  const msnForm = document.getElementById("msnForm");
  const MSN_REPLIES = [
    "BRO STOP NUDGING ME MY SPEAKERS ARE AT 100% 💀",
    "brb mom needs to use the landline phone",
    "did u download linkin_park_numb.mp3.exe from LimeWire?? my pc is lagging so bad",
    "hop on Halo 2 rn we need a 4th!!",
    "WAIT did u see the Numa Numa guy on youtube xD",
    "hold on my sister is kicking me off the family computer :(",
  ];
  let msnReplyIdx = 0;

  function appendMsn(html, cls = "") {
    const div = document.createElement("div");
    div.className = `mc-msg ${cls}`;
    div.innerHTML = html;
    msnChat.appendChild(div);
    msnChat.scrollTop = msnChat.scrollHeight;
  }

  function sendNudge() {
    focusWin("msn");
    SFX.playNudge();
    crtRig.classList.remove("nudge-shake");
    void crtRig.offsetWidth;
    crtRig.classList.add("nudge-shake");
    appendMsn("⚡ You just sent a Nudge!", "nudge");
    setTimeout(() => {
      SFX.playNotify();
      const rep = MSN_REPLIES[msnReplyIdx++ % MSN_REPLIES.length];
      appendMsn(`<b>xX_Shadow_Xx says:</b><br />${rep}`);
    }, 850);
  }
  document.getElementById("msnNudgeBtn").addEventListener("click", sendNudge);
  document.getElementById("barNudgeBtn").addEventListener("click", sendNudge);
  document.getElementById("trayNudge").addEventListener("click", sendNudge);

  document.querySelectorAll(".msn-sm-btn").forEach((b) => {
    b.addEventListener("click", () => {
      msnInput.value = `${msnInput.value} ${b.dataset.emote}`.trim();
      msnInput.focus();
    });
  });

  msnForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const txt = msnInput.value.trim();
    if (!txt) return;
    SFX.playClick();
    const safe = txt.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
    appendMsn(`<b>You say:</b><br />${safe}`, "me");
    msnInput.value = "";
    setTimeout(() => {
      SFX.playNotify();
      const rep = MSN_REPLIES[msnReplyIdx++ % MSN_REPLIES.length];
      appendMsn(`<b>xX_Shadow_Xx says:</b><br />${rep}`);
    }, 750);
  });

  // ===== WINAMP 2.91 LIVE SYNTH & SPECTRUM VISUALIZER =====
  const waTime = document.getElementById("waTime");
  const waTrackName = document.getElementById("waTrackName");
  const waPlay = document.getElementById("waPlay");
  const waPlaylist = document.getElementById("waPlaylist");
  const waEqCv = document.getElementById("waEqCv");
  const waCtx = waEqCv.getContext("2d");
  let waSec = 0;

  function syncWinampUI() {
    waTrackName.textContent = SFX.winampTrack.title;
    waPlay.classList.toggle("playing", SFX.winampPlaying);
    waPlay.textContent = SFX.winampPlaying ? "⏸" : "▶";
    waPlaylist.innerHTML = "";
    SFX.WINAMP_TRACKS.forEach((tr, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `wa-pl-item ${i === SFX.winampTrackIdx ? "active" : ""}`;
      b.textContent = `${i + 1}. ${tr.title}`;
      b.addEventListener("click", () => {
        SFX.setWinampTrack(i);
        waSec = 0;
        if (!SFX.winampPlaying) SFX.startWinamp();
        syncWinampUI();
      });
      waPlaylist.appendChild(b);
    });
  }

  waPlay.addEventListener("click", () => {
    if (SFX.winampPlaying) SFX.stopWinamp();
    else { stopYtIframe(); SFX.startWinamp(); }
    syncWinampUI();
  });
  document.getElementById("waStop").addEventListener("click", () => {
    SFX.stopWinamp();
    waSec = 0;
    waTime.textContent = "00:00";
    syncWinampUI();
  });
  document.getElementById("waPrev").addEventListener("click", () => {
    SFX.setWinampTrack(SFX.winampTrackIdx - 1);
    waSec = 0;
    syncWinampUI();
  });
  document.getElementById("waNext").addEventListener("click", () => {
    SFX.setWinampTrack(SFX.winampTrackIdx + 1);
    waSec = 0;
    syncWinampUI();
  });

  setInterval(() => {
    if (SFX.winampPlaying) {
      waSec++;
      const mm = String(Math.floor(waSec / 60)).padStart(2, "0");
      const ss = String(waSec % 60).padStart(2, "0");
      waTime.textContent = `${mm}:${ss}`;
    }
  }, 1000);

  function drawWinampEq() {
    const lvls = SFX.decayEq();
    waCtx.fillStyle = "#000000";
    waCtx.fillRect(0, 0, waEqCv.width, waEqCv.height);
    const bw = 5;
    for (let i = 0; i < lvls.length; i++) {
      const h = Math.round(lvls[i] * waEqCv.height);
      const x = 3 + i * (bw + 2);
      const grad = waCtx.createLinearGradient(0, waEqCv.height, 0, 0);
      grad.addColorStop(0, "#22C55E");
      grad.addColorStop(0.65, "#FACC15");
      grad.addColorStop(1, "#EF4444");
      waCtx.fillStyle = grad;
      waCtx.fillRect(x, waEqCv.height - h, bw, h);
    }
    requestAnimationFrame(drawWinampEq);
  }
  syncWinampUI();
  requestAnimationFrame(drawWinampEq);

  // ===== MS PAINT (REAL WORKING CANVAS!) =====
  const paintCv = document.getElementById("paintCv");
  const pCtx = paintCv.getContext("2d");
  const paintPalette = document.getElementById("paintPalette");
  const XP_COLORS = [
    "#000000", "#808080", "#800000", "#808000", "#008000", "#008080", "#000080", "#800080",
    "#FFFFFF", "#C0C0C0", "#FF0000", "#FFFF00", "#00FF00", "#00FFFF", "#0000FF", "#FF00FF",
    "#FF8000", "#0080FF", "#FF66B2", "#65A30D",
  ];
  let paintColor = "#000000";
  let paintTool = "pencil";
  let painting = false;

  function resetPaintCanvas() {
    pCtx.fillStyle = "#FFFFFF";
    pCtx.fillRect(0, 0, paintCv.width, paintCv.height);
    pCtx.fillStyle = "#94A3B8";
    pCtx.font = "13px Tahoma, sans-serif";
    pCtx.fillText("Draw something iconic like it's 2005...", 16, 26);
  }
  resetPaintCanvas();

  XP_COLORS.forEach((col, i) => {
    const sw = document.createElement("button");
    sw.type = "button";
    sw.className = `pt-swatch ${i === 0 ? "active" : ""}`;
    sw.style.background = col;
    sw.addEventListener("click", () => {
      paintColor = col;
      document.querySelectorAll(".pt-swatch").forEach((s) => s.classList.remove("active"));
      sw.classList.add("active");
    });
    paintPalette.appendChild(sw);
  });

  document.querySelectorAll(".pt-tool[data-tool]").forEach((btn) => {
    btn.addEventListener("click", () => {
      paintTool = btn.dataset.tool;
      document.querySelectorAll(".pt-tool[data-tool]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
    });
  });
  document.getElementById("ptClear").addEventListener("click", () => {
    SFX.playClick();
    pCtx.fillStyle = "#FFFFFF";
    pCtx.fillRect(0, 0, paintCv.width, paintCv.height);
  });
  document.getElementById("ptSave").addEventListener("click", () => {
    SFX.playClick();
    const a = document.createElement("a");
    a.download = "desktop05_mspaint.png";
    a.href = paintCv.toDataURL("image/png");
    a.click();
  });

  function getPaintPos(e) {
    const r = paintCv.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * paintCv.width, ((e.clientY - r.top) / r.height) * paintCv.height];
  }
  function paintDot(x, y) {
    if (paintTool === "spray") {
      pCtx.fillStyle = paintColor;
      for (let i = 0; i < 16; i++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.random() * 12;
        pCtx.fillRect(x + Math.cos(ang) * rad, y + Math.sin(ang) * rad, 1.6, 1.6);
      }
      return;
    }
    pCtx.fillStyle = paintTool === "eraser" ? "#FFFFFF" : paintColor;
    const sz = paintTool === "pencil" ? 2.5 : paintTool === "brush" ? 8 : 14;
    pCtx.beginPath();
    pCtx.arc(x, y, sz * 0.5, 0, Math.PI * 2);
    pCtx.fill();
  }
  paintCv.addEventListener("mousedown", (e) => { painting = true; const [x, y] = getPaintPos(e); paintDot(x, y); });
  paintCv.addEventListener("mousemove", (e) => { if (!painting) return; const [x, y] = getPaintPos(e); paintDot(x, y); });
  window.addEventListener("mouseup", () => { painting = false; });

  // ===== MINESWEEPER (9x9, 10 MINES - REAL PLAYABLE XP GAME!) =====
  const mnGrid = document.getElementById("mnGrid");
  const mnFace = document.getElementById("mnFace");
  const mnMines = document.getElementById("mnMines");
  const mnTime = document.getElementById("mnTime");
  const MN_SIZE = 9, MN_TOTAL = 10;
  let mnBoard = [], mnOver = false, mnSec = 0, mnClock = null;

  function initMine() {
    mnOver = false;
    mnSec = 0;
    if (mnClock) clearInterval(mnClock);
    mnClock = null;
    mnFace.textContent = "🙂";
    mnTime.textContent = "000";
    mnMines.textContent = String(MN_TOTAL).padStart(3, "0");
    mnBoard = Array.from({ length: MN_SIZE * MN_SIZE }, () => ({ mine: false, open: false, flag: false, n: 0 }));
    let placed = 0;
    while (placed < MN_TOTAL) {
      const idx = Math.floor(Math.random() * mnBoard.length);
      if (!mnBoard[idx].mine) { mnBoard[idx].mine = true; placed++; }
    }
    for (let i = 0; i < mnBoard.length; i++) {
      if (mnBoard[i].mine) continue;
      const r = Math.floor(i / MN_SIZE), c = i % MN_SIZE;
      let cnt = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < MN_SIZE && nc >= 0 && nc < MN_SIZE && mnBoard[nr * MN_SIZE + nc].mine) cnt++;
      }
      mnBoard[i].n = cnt;
    }
    renderMine();
  }

  function openMineCell(idx) {
    if (mnOver || mnBoard[idx].open || mnBoard[idx].flag) return;
    if (!mnClock) {
      mnClock = setInterval(() => {
        mnSec = Math.min(999, mnSec + 1);
        mnTime.textContent = String(mnSec).padStart(3, "0");
      }, 1000);
    }
    const cell = mnBoard[idx];
    cell.open = true;
    if (cell.mine) {
      mnOver = true;
      mnFace.textContent = "😵";
      SFX.playError();
      if (mnClock) clearInterval(mnClock);
      mnBoard.forEach((b) => { if (b.mine) b.open = true; });
      renderMine();
      return;
    }
    if (cell.n === 0) {
      const r = Math.floor(idx / MN_SIZE), c = idx % MN_SIZE;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < MN_SIZE && nc >= 0 && nc < MN_SIZE) openMineCell(nr * MN_SIZE + nc);
      }
    }
    if (mnBoard.every((b) => b.mine || b.open)) {
      mnOver = true;
      mnFace.textContent = "😎";
      SFX.playNotify();
      if (mnClock) clearInterval(mnClock);
    }
    renderMine();
  }

  const NUM_COLORS = ["", "#0000FF", "#008000", "#FF0000", "#000080", "#800000", "#008080", "#000", "#808080"];
  function renderMine() {
    const flags = mnBoard.filter((b) => b.flag).length;
    mnMines.textContent = String(Math.max(0, MN_TOTAL - flags)).padStart(3, "0");
    mnGrid.innerHTML = "";
    mnBoard.forEach((cell, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `mn-cell ${cell.open ? "open" : ""} ${cell.open && cell.mine ? "boom" : ""}`;
      if (cell.open) {
        if (cell.mine) btn.textContent = "💣";
        else if (cell.n > 0) { btn.textContent = String(cell.n); btn.style.color = NUM_COLORS[cell.n]; }
      } else if (cell.flag) {
        btn.textContent = "🚩";
      }
      btn.addEventListener("click", () => { SFX.playClick(); openMineCell(idx); });
      btn.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        if (mnOver || cell.open) return;
        cell.flag = !cell.flag;
        renderMine();
      });
      mnGrid.appendChild(btn);
    });
  }
  mnFace.addEventListener("click", () => { SFX.playClick(); initMine(); });
  initMine();

  // ===== LIMEWIRE PRO COMEDY GAG =====
  const lwWarn = document.getElementById("lwWarn");
  const lwWarnTxt = document.getElementById("lwWarnTxt");
  const LW_GAGS = [
    "Alert: Running that 42KB .mp3.exe just installed 47 AskJeeves & BonziBuddy toolbars on your family PC.",
    "Congratulations! You are the 1,000,000th visitor! Your Windows XP dial-up speed is now 14.4 kbps.",
    "File paused at 99.9%. Estimated time remaining: 64 years (dial-up interrupted by mom picking up the phone).",
  ];
  let lwIdx = 0;
  document.querySelectorAll(".lw-dl").forEach((b) => {
    b.addEventListener("click", () => {
      SFX.playError();
      lwWarnTxt.textContent = LW_GAGS[lwIdx++ % LW_GAGS.length];
      lwWarn.classList.remove("hidden");
    });
  });

  // ===== BELOW THE FOLD: 100 CLASSIC YOUTUBE ARCHIVE GRID =====
  const arcGrid = document.getElementById("arcGrid");
  const arcSearch = document.getElementById("arcSearch");
  document.querySelectorAll("#arcFilterPills .ap-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      SFX.playClick();
      arcCat = btn.dataset.cat;
      document.querySelectorAll("#arcFilterPills .ap-btn").forEach((b) => b.classList.toggle("active", b === btn));
      renderArchive();
    });
  });
  arcSearch.addEventListener("input", () => {
    arcQuery = arcSearch.value;
    renderArchive();
  });

  function renderArchive() {
    const q = arcQuery.trim().toLowerCase();
    const list = VIDEOS.filter((v) => {
      if (arcCat !== "all" && v.cat !== arcCat) return false;
      if (q && !`${v.title} ${v.author} ${v.year} ${v.comment}`.toLowerCase().includes(q)) return false;
      return true;
    });
    arcGrid.innerHTML = "";
    list.forEach((v, idx) => {
      const open = canWatch(v);
      const card = document.createElement("article");
      card.className = `arc-card ${open ? "open" : "locked"}`;
      card.innerHTML = `
        <div class="ac-thumb">
          <div class="ac-fallback">
            <span class="ac-fb-yr">${v.year} · ${v.cat.toUpperCase()}</span>
            <span class="ac-fb-ttl">${v.title}</span>
          </div>
          <img src="https://i.ytimg.com/vi/${v.id}/hqdefault.jpg" ${idx >= 16 ? 'loading="lazy"' : ""} alt="${v.title}" onerror="this.classList.add('img-err')" />
          <span class="ac-hover-play">${open ? "▶ PLAY ON CRT" : "🔓 UNLOCK VIDEO"}</span>
          <span class="ac-num">#${String(v.num).padStart(3, "0")}</span>
          <span class="ac-state ${open ? "free" : "lock"}">${open ? "▶ UNLOCKED" : "🔒 LOCKED"}</span>
        </div>
        <div class="ac-body">
          <div class="ac-title">${v.title}</div>
          <div class="ac-meta">${v.year} · ${v.author} · ${v.views} views</div>
          <div class="ac-quote">"${v.comment}"</div>
        </div>
      `;
      card.addEventListener("click", () => {
        SFX.playClick();
        if (!open) {
          pendingVideoAfterUnlock = v;
          openGateModal(`Unlock "${v.title}" + 96 More Classics`);
          return;
        }
        focusWin("youtube");
        loadVideo(v, true);
        document.getElementById("top").scrollIntoView({ behavior: "smooth" });
      });
      arcGrid.appendChild(card);
    });
  }

  // ===== @crlaze UNLOCK GATE MODAL (ANTI-REPORT SMART DESIGN) =====
  const gateModal = document.getElementById("gateModal");
  const gateTitle = document.getElementById("gateTitle");
  const gateStep1 = document.getElementById("gateStep1");
  const gateStep2 = document.getElementById("gateStep2");
  const gateUrlInput = document.getElementById("gateUrlInput");
  const gatePasteBtn = document.getElementById("gatePasteBtn");
  const gateErr = document.getElementById("gateErr");
  const gateContinueBtn = document.getElementById("gateContinueBtn");
  const gateFollowBtn = document.getElementById("gateFollowBtn");
  const gateVerifyWrap = document.getElementById("gateVerifyWrap");
  const gateVerifyFill = document.getElementById("gateVerifyFill");
  const gateVerifyTxt = document.getElementById("gateVerifyTxt");
  const gateBackBtn = document.getElementById("gateBackBtn");

  // ===== 6 LOCKED 2005 SECRET DESKTOP APPS + FLOATING SIDE MEMES =====
  const secWinTitle = document.getElementById("secWinTitle");
  const secWinBody = document.getElementById("secWinBody");
  const SECRET_APPS = {
    gta: {
      name: "GTA San Andreas (2005)",
      gate: 'Unlock "GTA San Andreas" + 5 Secret XP Apps',
      winTitle: "🎮 GTA: San Andreas (2005) - Cheat Console",
      desc: "Welcome back to Grove Street, 2005. Tap any iconic cheat code from memory:",
      items: [
        { k: "HESOYAM", d: "Health + Armor + $250,000", out: "CHEAT ACTIVATED: +$250,000, Full Health & Armor! CJ is unstoppable." },
        { k: "AEZAKMI", d: "Never Wanted (0 Stars)", out: "CHEAT ACTIVATED: LSPD lost your trail forever." },
        { k: "ROCKETMAN", d: "Spawn Jetpack", out: "CHEAT ACTIVATED: Jetpack equipped over Los Santos!" },
        { k: "RIPAZHA", d: "Flying Cars Mode", out: "CHEAT ACTIVATED: Every sedan in Grove Street now flies." },
      ],
    },
    cs16: {
      name: "Counter-Strike 1.6 LAN",
      gate: 'Unlock "CS 1.6 (de_dust2 LAN)" + 5 Secret XP Apps',
      winTitle: "🎯 Counter-Strike 1.6 - LAN Server Browser",
      desc: "Connected to 2005 Internet Cafe LAN (Ping: 11ms · de_dust2 24/7 NO AWP):",
      items: [
        { k: "de_dust2 (15/16)", d: "24/7 Classic · Rush B", out: "[RADIO] Fire in the hole!! BOOM - Double kill through mid doors!" },
        { k: "fy_pool_day (12/12)", d: "Pure 2005 Chaos", out: "HEADSHOT! You grabbed the AWP from the pool bottom." },
        { k: "cs_assault (10/16)", d: "Hostage Rescue", out: "Counter-Terrorists Win! (MVP: xX_Shadow_Xx)" },
        { k: "surf_ski_2 (18/20)", d: "Surf + Linkin Park FM", out: "Smooth ramp launch! Admin typed 'sv_gravity 200'." },
      ],
    },
    penguin: {
      name: "Club Penguin (2005)",
      gate: 'Unlock "Club Penguin (2005)" + 5 Secret XP Apps',
      winTitle: "🐧 Club Penguin - Town Center (Server: Blizzard)",
      desc: "Server FULL! Waddle around the Iceberg with your 2005 puffles:",
      items: [
        { k: "❄️ Throw Snowball", d: "Aim at the Coffee Shop", out: "SPLAT! 14 penguins are now trying to tip the Iceberg." },
        { k: "🕺 Dance at Night Club", d: "DJ3K 2005 Mix", out: "Your blue penguin just busted out the classic waddle dance!" },
        { k: "🏠 Open Igloo Party", d: "Invite everyone on Blizzard", out: "Chat: 'JOIN MY IGLOO ON MAP!! PIZZA PARTY!!'" },
        { k: "🚫 Speedrun Ban", d: "Say a mildly spicy word", out: "Moderator Bot: You have been banned for 24 hours (classic 2005)." },
      ],
    },
    pinball: {
      name: "3D Pinball Space Cadet",
      gate: 'Unlock "3D Pinball Space Cadet" + 5 Secret XP Apps',
      winTitle: "🚀 3D Pinball for Windows - Space Cadet",
      desc: "No Wi-Fi needed. Pull the spring plunger and rack up your 2005 high score:",
      items: [
        { k: "🚀 Launch Plunger", d: "Full power hyperspace shot", out: "SCORE: +25,000! Entered Wormhole -> Mission: Target Practice!" },
        { k: "⚡ Left Flipper Combo", d: "Hit 3 glowing bumpers", out: "MULTI-BALL!! SCORE: +142,800 (New Family PC Record!)" },
        { k: "🛸 Gravity Well", d: "Lock ball in hyperspace", out: "RANK UP: Space Cadet -> Ensign! Classic metallic bumper chime!" },
        { k: "💥 Tilt Table", d: "Shove the keyboard", out: "TILT!! Wait 3 seconds... mom says it's your sibling's turn." },
      ],
    },
    secret: {
      name: "Secret_2005_Folder",
      gate: 'Unlock "Secret_2005_Folder" (DO NOT OPEN)',
      winTitle: "📁 C:\\Desktop\\Secret_2005_Folder (Definitely Homework)",
      desc: "Found 4 legendary relics hidden inside the 2005 Family PC:",
      items: [
        { k: "📄 winrar_trial.exe", d: "40-day trial (Day 7,412)", out: "Please note that WinRAR is not free software. [Close] clicked for the 9,000th time." },
        { k: "🖼️ myspace_top8.png", d: "High-stakes 2006 drama", out: "ALERT: You moved Tom out of #1. Your profile song is now MCR." },
        { k: "📝 cheat_codes.txt", d: "Printed from CheatCC.com", out: "Printed 18 pages on dad's ink printer -> ink cartridge is now 0%." },
        { k: "🎵 limewire_mix.mp3", d: "Actually Bill Clinton voice", out: "My fellow Americans, I did not have..." },
      ],
    },
    flash: {
      name: "Miniclip & Flash Games",
      gate: 'Unlock "Flash Games (2005)" + 95 Viral Videos',
      winTitle: "🔥 Macromedia Flash Player 8 - 2005 Portal",
      desc: "Loading Flash 8... (0% -> 99% -> 100%!) Pick a classroom computer classic:",
      items: [
        { k: "🏃 Run / Line Rider", d: "Draw an impossible sled track", out: "Line Rider launched! Your stickman survived 4 loops before flying into space." },
        { k: "🎈 Bloons Tower Defense", d: "Round 24 Camo Rush", out: "Super Monkey deployed! Teacher just walked behind your monitor, Alt+Tab!" },
        { k: "💥 Interactive Buddy", d: "Peak 2005 Flash physics", out: "Flash Player 8 running at a blistering 24 FPS!" },
        { k: "⚔️ Xiao Xiao Stickman", d: "Classic Newgrounds 2005", out: "Stickman dojo combo unlocked! 10/10 nostalgia hit." },
      ],
    },
  };

  function openSecretApp(key) {
    const app = SECRET_APPS[key];
    if (!app) return;
    if (!isUnlocked()) {
      SFX.playError();
      pendingSecretAfterUnlock = key;
      openGateModal(app.gate);
      return;
    }
    SFX.playNotify();
    secWinTitle.innerHTML = `<span class="xpw-ico">🔓</span> ${app.winTitle}`;
    secWinBody.innerHTML = `
      <div class="sec-hero">
        <h3>${app.name}</h3>
        <p>${app.desc}</p>
      </div>
      <div class="sec-grid">
        ${app.items.map((it, idx) => `<button class="sec-btn" data-sec-idx="${idx}" type="button"><b>${it.k}</b><span>${it.d}</span></button>`).join("")}
      </div>
      <div class="sec-log" id="secLog">Ready · Click any 2005 button above!</div>
    `;
    secWinBody.querySelectorAll("[data-sec-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        SFX.playClick();
        const it = app.items[Number(btn.dataset.secIdx)];
        const logEl = document.getElementById("secLog");
        if (logEl && it) logEl.textContent = `> ${it.out}`;
      });
    });
    focusWin("secret");
  }

  document.querySelectorAll("[data-locked-app]").forEach((el) => {
    el.addEventListener("click", () => openSecretApp(el.dataset.lockedApp));
  });

  // ===== OLD TWITTER 2007 LIVE TWEET COMPOSER =====
  const tw07Form = document.getElementById("tw07Form");
  const tw07Input = document.getElementById("tw07Input");
  const tw07Chars = document.getElementById("tw07Chars");
  const tw07Feed = document.getElementById("tw07Feed");
  tw07Input?.addEventListener("input", () => {
    if (tw07Chars) tw07Chars.textContent = String(140 - tw07Input.value.length);
  });
  tw07Form?.addEventListener("submit", (e) => {
    e.preventDefault();
    const txt = (tw07Input.value || "").trim();
    if (!txt) return;
    SFX.playNotify();
    const safe = txt.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
    const row = document.createElement("div");
    row.className = "tw07-tweet";
    row.innerHTML = `<span class="tw07-av-box" style="background:#0084B4;">U</span><div><div class="tw07-tmeta"><b>you_2007</b> <span>just now · from familypc.live</span></div><p>${safe}</p></div>`;
    tw07Feed.prepend(row);
    tw07Input.value = "";
    if (tw07Chars) tw07Chars.textContent = "140";
    showToast("Tweeted to 2007 timeline!");
  });
  document.getElementById("tw07UnlockBtn")?.addEventListener("click", () => {
    SFX.playClick();
    openGateModal("Unlock All 97 Locked Classics + 6 Secret Games");
  });

  // Floating & Flying 2005 Side Memes interactions!
  document.querySelectorAll("[data-meme]").forEach((el) => {
    el.addEventListener("click", () => {
      const m = el.dataset.meme;
      if (m === "twitter") { SFX.playClick(); focusWin("twitter"); return; }
      if (m === "butterfly") { sendNudge(); return; }
      if (m === "cd") { SFX.playClick(); focusWin("winamp"); if (!SFX.winampPlaying) { SFX.startWinamp(); syncWinampUI(); } return; }
      if (m === "clippy") { SFX.playNotify(); showToast("Clippy: Try clicking 🔒 GTA SA, CS 1.6, or Send Nudge!"); return; }
      if (m === "gta") { openSecretApp("gta"); return; }
      if (m === "cs16") { openSecretApp("cs16"); return; }
      if (m === "xperr") { openSecretApp("secret"); return; }
      if (m === "leeroy") { const v = VIDEOS.find((x) => x.num === 3) || VIDEOS[2]; focusWin("youtube"); loadVideo(v, true); return; }
      if (m === "nyan") {
        const v = VIDEOS.find((x) => /nyan/i.test(x.title)) || VIDEOS[15];
        focusWin("youtube"); loadVideo(v, true); return;
      }
      if (m === "keyboard") {
        const v = VIDEOS.find((x) => /keyboard cat/i.test(x.title)) || VIDEOS[5];
        focusWin("youtube"); loadVideo(v, true); return;
      }
      if (m === "troll") {
        const v = VIDEOS.find((x) => /trololo/i.test(x.title)) || VIDEOS[14];
        focusWin("youtube"); loadVideo(v, true); return;
      }
    });
  });

  function syncVaultStatus() {
    const u = isUnlocked();
    btnVaultStatus.classList.toggle("unlocked", u);
    vaultStatusTxt.textContent = u ? "100 / 100 UNLOCKED" : "03 UNLOCKED · 97 LOCKED";
    document.getElementById("arcUnlockBtn").textContent = u ? "✓ All 100 Videos Unlocked" : "🔓 Unlock All 100 Videos";
    document.querySelectorAll(".xp-icon-locked").forEach((el) => el.classList.toggle("is-unlocked", u));
    document.querySelectorAll(".db-lock-chip").forEach((el) => {
      el.textContent = el.textContent.replace(u ? "🔒" : "🔓", u ? "🔓" : "🔒");
    });
  }

  function openGateModal(titleTxt) {
    if (isUnlocked()) {
      showToast("All 100 classics are already unlocked!");
      return;
    }
    gateTitle.textContent = titleTxt || "Paste the post link";
    gateErr.textContent = "";
    if (sessionStorage.getItem(CFG.stepKey) === "2") {
      gateStep1.classList.add("hidden");
      gateStep2.classList.remove("hidden");
    } else {
      gateStep1.classList.remove("hidden");
      gateStep2.classList.add("hidden");
    }
    document.body.classList.add("entry-locked");
    gateModal.classList.remove("hidden");
  }

  function closeGateModal() {
    if (!isUnlocked()) return;
    document.body.classList.remove("entry-locked");
    gateModal.classList.add("hidden");
  }

  function finishUnlock() {
    setUnlocked();
    closeGateModal();
    syncVaultStatus();
    renderYtList();
    renderArchive();
    SFX.playStartup();
    showToast("✓ All 100 classic 2005-2012 videos unlocked!");
    if (pendingSecretAfterUnlock) {
      const sk = pendingSecretAfterUnlock;
      pendingSecretAfterUnlock = null;
      openSecretApp(sk);
      document.getElementById("top").scrollIntoView({ behavior: "smooth" });
      return;
    }
    if (pendingVideoAfterUnlock) {
      const target = pendingVideoAfterUnlock;
      pendingVideoAfterUnlock = null;
      focusWin("youtube");
      loadVideo(target, true);
      document.getElementById("top").scrollIntoView({ behavior: "smooth" });
    }
  }

  const closeBtnEl = document.getElementById("gateCloseBtn");
  if (closeBtnEl) closeBtnEl.addEventListener("click", closeGateModal);
  gateModal.addEventListener("click", (e) => { if (e.target === gateModal && isUnlocked()) closeGateModal(); });
  btnVaultStatus.addEventListener("click", () => openGateModal("Unlock the Full 2005 Vault"));
  document.getElementById("arcUnlockBtn").addEventListener("click", () => openGateModal("Unlock the Full 2005 Vault"));
  document.getElementById("xsmUnlockBtn").addEventListener("click", () => {
    xpStartMenu.classList.add("hidden");
    openGateModal("Unlock the Full 2005 Vault");
  });

  gatePasteBtn.addEventListener("click", async () => {
    gateErr.textContent = "";
    try {
      const txt = await navigator.clipboard.readText();
      if (txt) gateUrlInput.value = txt.trim();
      else gateUrlInput.focus();
    } catch {
      gateUrlInput.focus();
      gateErr.textContent = "Press Ctrl+V / Cmd+V in the box to paste.";
    }
  });

  gateContinueBtn.addEventListener("click", () => {
    const s = (gateUrlInput.value || "").trim();
    const ok = /^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/crlaze\/status\/\d+/i.test(s)
      || /^(?:https?:\/\/)?t\.co\/[A-Za-z0-9]+/i.test(s);
    if (!ok) {
      SFX.playError();
      gateErr.textContent = "Paste a valid @crlaze post link (x.com/crlaze/status/...).";
      return;
    }
    SFX.playClick();
    gateErr.textContent = "";
    sessionStorage.setItem(CFG.stepKey, "2");
    gateStep1.classList.add("hidden");
    gateStep2.classList.remove("hidden");
  });
  gateUrlInput.addEventListener("keydown", (e) => { if (e.key === "Enter") gateContinueBtn.click(); });

  gateBackBtn.addEventListener("click", () => {
    if (verifyTimer) clearInterval(verifyTimer);
    gateVerifyWrap.classList.add("hidden");
    sessionStorage.setItem(CFG.stepKey, "1");
    gateStep2.classList.add("hidden");
    gateStep1.classList.remove("hidden");
  });

  gateFollowBtn.addEventListener("click", () => {
    if (verifyTimer) clearInterval(verifyTimer);
    gateVerifyWrap.classList.remove("hidden");
    let elapsed = 0;
    const total = CFG.verifySeconds * 1000;
    gateVerifyFill.style.width = "10%";
    verifyTimer = setInterval(() => {
      elapsed += 80;
      const pct = Math.min(100, Math.round((elapsed / total) * 100));
      const rem = Math.max(1, Math.ceil((total - elapsed) / 1000));
      gateVerifyFill.style.width = `${pct}%`;
      gateVerifyTxt.textContent = elapsed >= total ? "Unlocked! Loading 100 classics ✓" : `Unlocking all 100 classics... ${rem}s`;
      if (elapsed >= total) {
        clearInterval(verifyTimer);
        setTimeout(finishUnlock, 220);
      }
    }, 80);
  });

  // Owner quick Shift+U toggle
  document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT") return;
    if (e.key === "Escape") {
      closeGateModal();
      xpStartMenu.classList.add("hidden");
    }
    if (e.shiftKey && (e.key === "U" || e.key === "u")) {
      if (isUnlocked()) { localStorage.removeItem(CFG.passKey); sessionStorage.removeItem(CFG.stepKey); openGateModal(); }
      else { setUnlocked(); closeGateModal(); }
      syncVaultStatus();
      renderYtList();
      renderArchive();
    }
  });

  // Expose helper for 60fps demo recording
  window.__d05 = { focusWin, sendNudge, triggerDegauss, triggerReboot, openGateModal, finishUnlock, loadVideo, toggleZoom };

  // Boot initial state
  syncVaultStatus();
  updateTaskbar();
  loadVideo(VIDEOS[0], false);
  renderArchive();
  if (isUnlocked()) closeGateModal();
  else openGateModal();
})();