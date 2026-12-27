// Pure Web Audio API 2005 Windows XP / MSN / CRT / Winamp Sound Engine (zero external audio dependencies)
window.D05_SFX = (() => {
  let ctx = null;
  let enabled = true;
  let fanOn = false;
  let fanNodes = null;

  let winampPlaying = false;
  let winampTimer = null;
  let winampTrackIdx = 0;
  let winampStep = 0;
  let eqLevels = new Array(18).fill(0.08);

  const WINAMP_TRACKS = [
    {
      title: "009 Sound System - Dreamscape (2007 Mix).mp3",
      kbps: "128",
      khz: "44",
      bpm: 128,
      notes: [261.6, 329.6, 392.0, 493.9, 392.0, 329.6, 293.7, 349.2, 440.0, 523.3, 440.0, 349.2, 220.0, 261.6, 329.6, 392.0],
      bass: [130.8, 130.8, 146.8, 146.8, 110.0, 110.0, 98.0, 130.8],
    },
    {
      title: "Linkin_Park_Numb_128kbps_LimeWire.mp3",
      kbps: "128",
      khz: "44",
      bpm: 110,
      notes: [369.99, 440.0, 369.99, 554.37, 493.88, 440.0, 329.63, 369.99, 293.66, 369.99, 440.0, 329.63, 277.18, 329.63, 369.99, 329.63],
      bass: [92.5, 92.5, 73.42, 73.42, 110.0, 110.0, 82.41, 82.41],
    },
    {
      title: "Midnight_2005_Rain_LoFi_Bedroom.mp3",
      kbps: "192",
      khz: "44",
      bpm: 86,
      notes: [261.6, 329.6, 392.0, 493.9, 440.0, 392.0, 329.6, 293.7, 246.9, 329.6, 392.0, 440.0, 392.0, 329.6, 293.7, 261.6],
      bass: [130.8, 110.0, 87.31, 98.0, 130.8, 110.0, 87.31, 98.0],
    },
    {
      title: "LAN_Party_Sandstorm_Trance_2005.mp3",
      kbps: "160",
      khz: "44",
      bpm: 136,
      notes: [493.9, 493.9, 493.9, 493.9, 493.9, 659.3, 659.3, 587.3, 587.3, 440.0, 493.9, 493.9, 493.9, 493.9, 659.3, 587.3],
      bass: [123.5, 123.5, 164.8, 146.8, 110.0, 123.5, 123.5, 164.8],
    },
  ];

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, startOffset, dur, type = "sine", vol = 0.08, endFreq = null) {
    if (!enabled) return;
    const c = ensure();
    if (!c) return;
    const now = c.currentTime + startOffset;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g).connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  function playStartup() {
    // Lush nostalgic 2005 E-major warm startup chord chime
    tone(311.13, 0.0, 0.75, "triangle", 0.09);
    tone(155.56, 0.0, 0.9, "sine", 0.07);
    tone(233.08, 0.22, 0.7, "triangle", 0.08);
    tone(392.00, 0.42, 0.95, "triangle", 0.09);
    tone(311.13, 0.72, 1.35, "sine", 0.08);
    tone(466.16, 0.72, 1.4, "triangle", 0.07);
    tone(622.25, 0.78, 1.45, "sine", 0.05);
  }

  function playClick() {
    tone(1150, 0, 0.032, "triangle", 0.045, 520);
  }

  function playError() {
    // Classic XP critical chord ding
    tone(330, 0, 0.26, "sawtooth", 0.06, 260);
    tone(220, 0.01, 0.34, "triangle", 0.08);
    tone(185, 0.02, 0.36, "sine", 0.07);
  }

  function playNotify() {
    // Classic MSN 3-note incoming alert
    tone(587.33, 0, 0.14, "sine", 0.07);
    tone(880.0, 0.11, 0.16, "sine", 0.07);
    tone(1174.66, 0.22, 0.26, "triangle", 0.06);
  }

  function playNudge() {
    // Authentic MSN Messenger rapid woody-buzz "brrr-brrr-brrr" nudge!
    for (let b = 0; b < 3; b++) {
      const base = b * 0.145;
      for (let i = 0; i < 4; i++) {
        tone(175 + (i % 2) * 58, base + i * 0.024, 0.032, "square", 0.055, 110);
        tone(340 + (i % 2) * 90, base + i * 0.024, 0.028, "triangle", 0.04);
      }
    }
  }

  function playDegauss() {
    // Classic CRT magnetic degauss "THUMP-BZZZZZ"
    tone(110, 0, 0.85, "sawtooth", 0.09, 48);
    tone(62, 0.02, 0.9, "triangle", 0.11, 40);
  }

  function toggleFan(forceState = null) {
    const target = forceState === null ? !fanOn : Boolean(forceState);
    fanOn = target;
    if (!fanOn) {
      if (fanNodes) {
        try { fanNodes.src.stop(); } catch {}
        fanNodes = null;
      }
      return false;
    }
    const c = ensure();
    if (!c) return false;
    const bufSize = c.sampleRate * 2;
    const buf = c.createBuffer(1, bufSize, c.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufSize; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 2.2;
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 340;
    const g = c.createGain();
    g.gain.value = 0.075;
    src.connect(lp).connect(g).connect(c.destination);
    src.start();
    fanNodes = { src, g };
    return true;
  }

  function stepWinamp() {
    const tr = WINAMP_TRACKS[winampTrackIdx];
    const n = tr.notes[winampStep % tr.notes.length];
    const b = tr.bass[Math.floor(winampStep / 2) % tr.bass.length];
    if (enabled) {
      tone(n, 0, 0.24, "triangle", 0.048);
      if (winampStep % 2 === 0) tone(b, 0, 0.32, "sine", 0.055);
    }
    for (let i = 0; i < eqLevels.length; i++) {
      const wave = 0.32 + 0.62 * Math.abs(Math.sin(winampStep * 0.55 + i * 0.48));
      eqLevels[i] = Math.min(1, wave);
    }
    winampStep++;
  }

  function startWinamp() {
    stopWinamp();
    winampPlaying = true;
    const tr = WINAMP_TRACKS[winampTrackIdx];
    const ms = Math.round((60000 / tr.bpm) / 2);
    stepWinamp();
    winampTimer = setInterval(stepWinamp, ms);
  }

  function stopWinamp() {
    winampPlaying = false;
    if (winampTimer) { clearInterval(winampTimer); winampTimer = null; }
  }

  function setWinampTrack(idx) {
    winampTrackIdx = (idx + WINAMP_TRACKS.length) % WINAMP_TRACKS.length;
    winampStep = 0;
    if (winampPlaying) startWinamp();
    return WINAMP_TRACKS[winampTrackIdx];
  }

  function decayEq() {
    for (let i = 0; i < eqLevels.length; i++) {
      eqLevels[i] = Math.max(0.05, eqLevels[i] * (winampPlaying ? 0.94 : 0.85));
    }
    return eqLevels;
  }

  return {
    get enabled() { return enabled; },
    setEnabled(v) { enabled = Boolean(v); if (!enabled) toggleFan(false); },
    get fanOn() { return fanOn; },
    toggleFan,
    playStartup,
    playClick,
    playError,
    playNotify,
    playNudge,
    playDegauss,
    WINAMP_TRACKS,
    get winampPlaying() { return winampPlaying; },
    get winampTrack() { return WINAMP_TRACKS[winampTrackIdx]; },
    get winampTrackIdx() { return winampTrackIdx; },
    startWinamp,
    stopWinamp,
    setWinampTrack,
    decayEq,
  };
})();