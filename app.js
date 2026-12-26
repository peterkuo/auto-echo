'use strict';

// =========================================================================
// Pure helpers (exported for Node verification when module is defined)
// =========================================================================

const DEFAULT_SETTINGS = Object.freeze({
  schemaVersion: 1,
  thresholdDb: -36,
  silenceSec: 1.0,
  playbackRate: 1.0,
  cooldownMs: 400,
  maxClipSec: 25,
  echoCancel: true
});

const DB_MIN = -60;
const DB_MAX = 0;
const PRE_TRIGGER_MS = 70;
const MIN_SPEECH_MS = 220;
const HYSTERESIS_DB = 3;
const PLAYBACK_RATES = [0.75, 0.9, 1, 1.15, 1.25, 1.5];

function clampNum(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizeSettings(raw) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  const rate = Number(raw.playbackRate);
  return {
    schemaVersion: 1,
    thresholdDb: Math.round(clampNum(raw.thresholdDb, -54, -16, DEFAULT_SETTINGS.thresholdDb)),
    silenceSec: Math.round(clampNum(raw.silenceSec, 0.5, 2.5, DEFAULT_SETTINGS.silenceSec) * 10) / 10,
    playbackRate: PLAYBACK_RATES.includes(rate) ? rate : DEFAULT_SETTINGS.playbackRate,
    cooldownMs: Math.round(clampNum(raw.cooldownMs, 250, 800, DEFAULT_SETTINGS.cooldownMs) / 50) * 50,
    maxClipSec: Math.round(clampNum(raw.maxClipSec, 15, 45, DEFAULT_SETTINGS.maxClipSec) / 5) * 5,
    echoCancel: typeof raw.echoCancel === 'boolean' ? raw.echoCancel : DEFAULT_SETTINGS.echoCancel
  };
}

function pickMimeType(ua = '', maxTouchPoints = 0, isSupported = null) {
  const check = isSupported || (
    typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
      ? m => MediaRecorder.isTypeSupported(m)
      : () => false
  );
  const isAppleMobile = /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
  const candidates = isAppleMobile
    ? ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']
    : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/ogg;codecs=opus'];
  for (const mime of candidates) {
    try {
      if (check(mime)) return mime;
    } catch {}
  }
  return '';
}

function shortMimeLabel(mime) {
  if (!mime) return 'MEM';
  if (/mp4|m4a/i.test(mime)) return 'MP4';
  if (/webm/i.test(mime)) return 'WEBM';
  if (/ogg/i.test(mime)) return 'OGG';
  return 'MEM';
}

function vadAllowedForState(state) {
  return state === 'armed' || state === 'recording';
}

function rmsToDb(rms) {
  if (!Number.isFinite(rms) || rms <= 1e-5) return DB_MIN;
  return Math.max(DB_MIN, Math.min(DB_MAX, 20 * Math.log10(rms)));
}

function dbToNorm(db) {
  return Math.max(0, Math.min(1, (db - DB_MIN) / (DB_MAX - DB_MIN)));
}

function thresholdToSlider(db) {
  return -Math.round(clampNum(db, -54, -16, DEFAULT_SETTINGS.thresholdDb));
}

function sliderToThreshold(val) {
  return -Math.round(clampNum(val, 16, 54, -DEFAULT_SETTINGS.thresholdDb));
}

function computeEffectiveDuration(rawSec, silenceSec, endedBySilence = true) {
  const safeRaw = Math.max(0.1, Number.isFinite(rawSec) ? rawSec : 0.1);
  if (!endedBySilence) return safeRaw;
  const safeSilence = clampNum(silenceSec, 0.5, 2.5, DEFAULT_SETTINGS.silenceSec);
  return Math.min(safeRaw, Math.max(0.35, safeRaw - safeSilence + 0.15));
}

if (typeof module !== 'undefined' && typeof document === 'undefined') {
  module.exports = {
    DEFAULT_SETTINGS,
    sanitizeSettings,
    pickMimeType,
    shortMimeLabel,
    vadAllowedForState,
    rmsToDb,
    dbToNorm,
    thresholdToSlider,
    sliderToThreshold,
    computeEffectiveDuration
  };
}

// =========================================================================
// Browser application runtime
// =========================================================================

var autoEchoBusy = false; // Read by site.js canApplyUpdate()

if (typeof document !== 'undefined') {
  (() => {
    const el = id => document.getElementById(id);
    const LANG_KEY = 'auto-echo.language';
    const PREFS_KEY = 'auto-echo.prefs.v1';

    const languageEl = el('language');
    const dialog = el('helpDialog');
    const audioEl = el('echoPlayer');
    const canvas = el('waveCanvas');
    const ctx = canvas.getContext('2d');

    const errorBanner = el('errorBanner');
    const errorReset = el('errorReset');
    const errorReload = el('errorReload');

    const versionEl = el('version');
    const appTitleEl = el('appTitle');
    const clipCountEl = el('clipCount');
    const timerEl = el('timer');
    const guardBadge = el('guardBadge');
    const guardText = el('guardText');
    const clearClipBtn = el('clearClip');
    const tapeWindow = el('tapeWindow');
    const mimeLabel = el('mimeLabel');
    const dbReadout = el('dbReadout');
    const progressFill = el('progressFill');
    const statusDot = el('statusDot');
    const statusLabel = el('statusLabel');
    const statusHint = el('statusHint');

    const thresholdInput = el('threshold');
    const thresholdVal = el('thresholdVal');
    const deckParamsEl = el('deckParams');
    const openSettingsBtn = el('openSettings');

    const toggleBtn = el('toggleListen');
    const toggleIcon = el('toggleIcon');
    const toggleText = el('toggleText');
    const replayBtn = el('replay');
    const replayIcon = el('replayIcon');
    const replayText = el('replayText');
    const toastEl = el('toast');
    const toastTextEl = el('toastText');
    const toastUndoBtn = el('toastUndo');
    const guideEl = el('guide');

    const shareBtn = el('shareBtn');
    const silenceInput = el('silenceSec');
    const silenceVal = el('silenceVal');
    const speedSelect = el('playbackRate');
    const speedVal = el('speedVal');
    const cooldownInput = el('cooldownMs');
    const cooldownVal = el('cooldownVal');
    const maxClipInput = el('maxClipSec');
    const maxClipVal = el('maxClipVal');
    const echoCancelCheck = el('echoCancel');
    const resetSettingsBtn = el('resetSettings');

    // Escape hatch for unexpected runtime errors
    function showFatalBanner() {
      if (errorBanner) errorBanner.hidden = false;
    }
    window.addEventListener('error', showFatalBanner);
    window.addEventListener('unhandledrejection', showFatalBanner);
    errorReset.onclick = () => {
      try { localStorage.removeItem(PREFS_KEY); } catch {}
      try { localStorage.removeItem(LANG_KEY); } catch {}
      settings = { ...DEFAULT_SETTINGS };
      syncSettingsUI();
      errorBanner.hidden = true;
      showToast(t().settingsReset);
    };
    errorReload.onclick = () => {
      try { window.history.go(0); } catch {}
    };

    // Load language & preferences safely
    let choice = null;
    try { choice = matchLanguage(new URLSearchParams(location.search).get('lang')); } catch {}
    if (!choice) {
      try { choice = matchLanguage(localStorage.getItem(LANG_KEY)); } catch {}
    }

    function loadSettings() {
      try {
        const raw = localStorage.getItem(PREFS_KEY);
        if (!raw) return { ...DEFAULT_SETTINGS };
        return sanitizeSettings(JSON.parse(raw));
      } catch {
        return { ...DEFAULT_SETTINGS };
      }
    }

    function saveSettings() {
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(settings));
      } catch {}
    }

    let settings = loadSettings();

    // Header version badge: v001 · Beta by TaiOne (plain selectable text, non-clickable)
    function renderVersionBadge() {
      const ver = typeof RELEASE === 'string' ? RELEASE : 'v001';
      versionEl.textContent = '';
      versionEl.append(document.createTextNode(ver + ' · Beta '));
      const byline = document.createElement('span');
      byline.className = 'byline';
      byline.textContent = 'by TaiOne';
      versionEl.append(byline);
    }
    renderVersionBadge();

    // Populate 18 languages selector
    languageEl.add(new Option('', 'auto'));
    for (const [code, entry] of Object.entries(messages)) {
      languageEl.add(new Option(entry.name, code));
    }

    function currentLang() {
      return choice || detectLanguage(navigator.languages, navigator.language);
    }

    function t() {
      return messages[currentLang()] || messages.en;
    }

    // Safe **bold** rich-text DOM renderer (zero innerHTML)
    function renderRichText(node, text) {
      node.textContent = '';
      const parts = String(text || '').split(/\*\*(.+?)\*\*/g);
      for (let i = 0; i < parts.length; i++) {
        if (!parts[i]) continue;
        if (i % 2 === 1) {
          const strong = document.createElement('strong');
          strong.textContent = parts[i];
          node.append(strong);
        } else {
          node.append(document.createTextNode(parts[i]));
        }
      }
    }

    function formatDb(db) {
      if (!Number.isFinite(db) || db <= DB_MIN + 0.5) return '−∞ dB';
      const rounded = Math.round(db);
      return (rounded < 0 ? '−' + Math.abs(rounded) : String(rounded)) + ' dB';
    }

    function formatSec(sec) {
      const s = Math.max(0, Number.isFinite(sec) ? sec : 0);
      return s.toFixed(1).padStart(4, '0') + 's';
    }

    function translate() {
      const code = currentLang();
      const dict = messages[code] || messages.en;
      document.documentElement.lang = code;
      document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
      document.title = dict.pageTitle;
      appTitleEl.textContent = dict.appTitle;
      languageEl.options[0].textContent = dict.auto;
      languageEl.value = choice || 'auto';

      languageEl.setAttribute('aria-label', dict.language);
      el('help').setAttribute('aria-label', dict.help);
      el('close').setAttribute('aria-label', dict.close);
      clearClipBtn.setAttribute('aria-label', dict.clearClip);

      for (const node of document.querySelectorAll('[data-text]')) {
        const key = node.dataset.text;
        const val = dict[key];
        if (!val) continue;
        if (key.startsWith('guide') && key !== 'guideTitle') {
          renderRichText(node, val);
        } else {
          node.textContent = val;
        }
      }

      const fb = el('feedback');
      if (fb) {
        const ver = typeof RELEASE === 'string' ? RELEASE : 'v001';
        const params = new URLSearchParams({ app: 'auto-echo', v: ver, lang: code });
        fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
      }

      if (dialog.open && dialog.dataset.mode === 'settings' && guideEl) {
        guideEl.textContent = dict.settingsTitle;
      }

      syncSettingsLabels();
      updateUI();
      drawWaveform();
    }

    languageEl.onchange = () => {
      choice = matchLanguage(languageEl.value);
      try {
        if (choice) localStorage.setItem(LANG_KEY, choice);
        else localStorage.removeItem(LANG_KEY);
      } catch {}
      if (location.protocol !== 'file:') {
        try {
          const url = new URL(location.href);
          url.searchParams.delete('lang');
          history.replaceState(null, '', url);
        } catch {}
      }
      translate();
    };

    window.addEventListener('languagechange', () => {
      if (!choice) translate();
    });

    // Toast feedback (R098 Top Layer popover + R099 Undo support)
    let toastTimer = null;
    let toastUndoAction = null;

    function hideToast() {
      if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
      toastUndoAction = null;
      if (toastUndoBtn) toastUndoBtn.hidden = true;
      if (!toastEl) return;
      toastEl.dataset.show = 'false';
      if (typeof toastEl.hidePopover === 'function') {
        try { toastEl.hidePopover(); } catch {}
      }
    }

    if (toastUndoBtn) {
      toastUndoBtn.onclick = () => {
        const fn = toastUndoAction;
        hideToast();
        if (typeof fn === 'function') fn();
      };
    }

    function showToast(msg, onUndo = null) {
      if (!toastEl) return;
      if (toastTextEl) toastTextEl.textContent = msg;
      else toastEl.textContent = msg;
      toastUndoAction = typeof onUndo === 'function' ? onUndo : null;
      if (toastUndoBtn) {
        toastUndoBtn.hidden = !toastUndoAction;
        toastUndoBtn.textContent = t().undoBtn;
      }
      if (typeof toastEl.showPopover === 'function') {
        try { toastEl.showPopover(); } catch {}
      }
      toastEl.dataset.show = 'true';
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(hideToast, toastUndoAction ? 4000 : 1800);
    }

    // SVG icon swap helper (no innerHTML, cached to avoid 60fps DOM rebuilds)
    function setSvgIcon(svg, shapes) {
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      for (const [tag, attrs] of shapes) {
        const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
        svg.append(node);
      }
    }

    const MIC_SHAPES = [
      ['rect', { x: '9', y: '3', width: '6', height: '11', rx: '3' }],
      ['path', { d: 'M5 11a7 7 0 0 0 14 0' }],
      ['line', { x1: '12', y1: '18', x2: '12', y2: '21' }],
      ['line', { x1: '8.5', y1: '21', x2: '15.5', y2: '21' }]
    ];
    const STOP_SHAPES = [
      ['rect', { x: '6', y: '6', width: '12', height: '12', rx: '2.5', fill: 'currentColor', stroke: 'none' }]
    ];
    const PLAY_SHAPES = [
      ['polygon', { points: '8,5 19,12 8,19', fill: 'currentColor', stroke: 'none' }]
    ];
    const SKIP_SHAPES = [
      ['polygon', { points: '5,5 15,12 5,19', fill: 'currentColor', stroke: 'none' }],
      ['line', { x1: '18', y1: '5', x2: '18', y2: '19', 'stroke-width': '2.4' }]
    ];

    let lastToggleIconKey = 'mic';
    let lastReplayIconKey = 'play';
    let lastStatusLabelText = '';

    function setStatusLabelText(text) {
      if (text !== lastStatusLabelText) {
        lastStatusLabelText = text;
        statusLabel.textContent = text;
      }
    }

    // =====================================================================
    // Audio + VAD State Machine
    // States: 'idle' | 'armed' | 'recording' | 'playing' | 'cooldown' | 'error'
    // =====================================================================
    let state = 'idle';
    let listening = false;          // Whether hands-free loop is active
    let sessionSeq = 0;             // Prevents stale async getUserMedia races
    let customHintKey = '';         // Contextual hint override (error/short/ready)
    let holdRemainSec = 0;          // Countdown during silence hold

    let stream = null;
    let audioCtx = null;
    let sourceNode = null;
    let analyser = null;
    let timeData = null;

    let mediaRecorder = null;
    let chunks = [];
    let activeMime = '';
    let discardNextStop = false;
    let endedBySilence = true;

    let pendingClear = null;
    let pendingClearTimer = null;

    function flushPendingClear() {
      if (pendingClearTimer) { clearTimeout(pendingClearTimer); pendingClearTimer = null; }
      if (pendingClear) {
        if (pendingClear.clipUrl) {
          try { URL.revokeObjectURL(pendingClear.clipUrl); } catch {}
        }
        pendingClear = null;
      }
    }

    let speechAboveSince = 0;       // Timestamp when RMS crossed threshold (attack)
    let recordStartAt = 0;          // Timestamp when recording started
    let lastLoudAt = 0;             // Last timestamp above (threshold - hysteresis)
    let loudAccumMs = 0;            // Cumulative active energy time inside recording
    let lastTickAt = 0;

    let cooldownTimer = null;
    let cooldownStartAt = 0;
    let playbackWatchdog = null;
    let rafId = null;

    // Single pure-memory clip (zero disk storage, zero upload)
    let clipUrl = null;
    let clipDurationSec = 0;
    let clipCount = 0;
    let clipSamples = [];           // Downsampled waveform bars for echo playback
    let recordingSamples = [];
    let liveTrace = new Float32Array(120);
    let liveWrite = 0;
    let currentDb = DB_MIN;
    let smoothedDb = DB_MIN;
    let playProgress = 0;

    function syncBusyFlag() {
      autoEchoBusy = listening || state === 'playing' || state === 'cooldown' || state === 'recording' || Boolean(clipUrl);
    }

    function clearTimers() {
      if (cooldownTimer) { clearTimeout(cooldownTimer); cooldownTimer = null; }
      if (playbackWatchdog) { clearTimeout(playbackWatchdog); playbackWatchdog = null; }
    }

    function revokeClip() {
      flushPendingClear();
      if (clipUrl) {
        try { URL.revokeObjectURL(clipUrl); } catch {}
        clipUrl = null;
      }
      clipDurationSec = 0;
      clipSamples = [];
      playProgress = 0;
      audioEl.removeAttribute('src');
      try { audioEl.load(); } catch {}
    }

    function stopRecorderQuietly() {
      if (!mediaRecorder) return;
      const rec = mediaRecorder;
      mediaRecorder = null;
      discardNextStop = true;
      rec.ondataavailable = null;
      rec.onstop = null;
      rec.onerror = null;
      if (rec.state !== 'inactive') {
        try { rec.stop(); } catch {}
      }
      chunks = [];
    }

    function releaseStream() {
      if (sourceNode) {
        try { sourceNode.disconnect(); } catch {}
        sourceNode = null;
      }
      analyser = null;
      timeData = null;
      if (stream) {
        try {
          for (const track of stream.getTracks()) {
            track.onended = null;
            track.stop();
          }
        } catch {}
        stream = null;
      }
      if (audioCtx) {
        const toClose = audioCtx;
        audioCtx = null;
        try { toClose.close().catch(() => {}); } catch {}
      }
    }

    function stopLoop() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function startLoop() {
      if (rafId !== null) return;
      lastTickAt = performance.now();
      const step = now => {
        rafId = null;
        const dt = Math.min(100, Math.max(0, now - lastTickAt));
        lastTickAt = now;
        tick(now, dt);
        if (listening || state === 'playing' || state === 'cooldown') {
          rafId = requestAnimationFrame(step);
        }
      };
      rafId = requestAnimationFrame(step);
    }

    function enterState(next, hintKey = '') {
      state = next;
      if (hintKey !== undefined) customHintKey = hintKey;
      if (next !== 'recording') holdRemainSec = 0;
      syncBusyFlag();
      updateUI();
    }

    function updateUI() {
      const dict = t();
      const isEcho = state === 'playing';
      const isCool = state === 'cooldown';
      const isRec = state === 'recording';
      const isArmed = state === 'armed';
      const isErr = state === 'error';

      tapeWindow.dataset.state = isRec ? 'recording' : isEcho ? 'playing' : isCool ? 'cooldown' : isArmed ? 'armed' : 'idle';
      guardBadge.dataset.state = isRec ? 'recording' : isEcho ? 'playing' : isCool ? 'cooldown' : isArmed ? 'armed' : 'idle';
      statusDot.dataset.state = state;

      // Guard badge text explicitly shows VAD lock during echo playback
      guardText.textContent = isRec ? dict.guardRec
        : isEcho ? dict.guardEcho
          : isCool ? dict.guardCool
            : isArmed ? dict.guardArmed
              : dict.guardOff;

      // Main status text
      if (isRec && holdRemainSec > 0) {
        setStatusLabelText(dict.stateHolding.replace('{s}', holdRemainSec.toFixed(1)));
      } else if (isRec) {
        setStatusLabelText(dict.stateRecording);
      } else if (isEcho) {
        setStatusLabelText(dict.statePlaying);
      } else if (isCool) {
        setStatusLabelText(dict.stateCooldown);
      } else if (isArmed) {
        setStatusLabelText(dict.stateArmed);
      } else if (isErr) {
        setStatusLabelText(dict.stateError);
      } else {
        setStatusLabelText(dict.stateIdle);
      }

      // Hint text
      if (customHintKey && dict[customHintKey]) {
        statusHint.textContent = dict[customHintKey];
      } else if (isRec) {
        statusHint.textContent = dict.hintRecording;
      } else if (isEcho) {
        statusHint.textContent = dict.hintPlaying;
      } else if (isCool) {
        statusHint.textContent = dict.hintCooldown;
      } else if (isArmed) {
        statusHint.textContent = dict.hintArmed;
      } else if (clipUrl) {
        statusHint.textContent = dict.hintClipReady;
      } else {
        statusHint.textContent = dict.hintIdle;
      }

      // Counters (fixed-width monospace, zero jump)
      clipCountEl.textContent = '#' + String(Math.min(clipCount, 999)).padStart(2, '0');
      mimeLabel.textContent = shortMimeLabel(activeMime);

      if (state === 'idle' || state === 'error') {
        timerEl.textContent = formatSec(clipDurationSec);
        dbReadout.textContent = '−∞ dB';
        progressFill.style.width = '0%';
      }

      // Primary button (cached icon swap to prevent unnecessary SVG DOM rebuilds)
      toggleBtn.dataset.state = listening ? state : 'idle';
      const nextToggleIcon = listening ? 'stop' : 'mic';
      if (nextToggleIcon !== lastToggleIconKey) {
        lastToggleIconKey = nextToggleIcon;
        setSvgIcon(toggleIcon, listening ? STOP_SHAPES : MIC_SHAPES);
      }
      toggleText.textContent = listening ? dict.stopBtn : dict.startBtn;

      // Replay / Skip button (single primary accent focus: secondary stays outline during echo)
      replayBtn.disabled = !clipUrl;
      replayBtn.dataset.playing = isEcho ? 'true' : 'false';
      const nextReplayIcon = isEcho ? (listening ? 'skip' : 'stop') : 'play';
      if (nextReplayIcon !== lastReplayIconKey) {
        lastReplayIconKey = nextReplayIcon;
        setSvgIcon(replayIcon, nextReplayIcon === 'skip' ? SKIP_SHAPES : nextReplayIcon === 'stop' ? STOP_SHAPES : PLAY_SHAPES);
      }
      replayText.textContent = isEcho ? (listening ? dict.skipBtn : dict.stopReplayBtn) : dict.replayBtn;

      clearClipBtn.disabled = !clipUrl && !listening;
    }

    // Settings UI sync
    function syncSettingsLabels() {
      thresholdVal.textContent = formatDb(settings.thresholdDb);
      silenceVal.textContent = settings.silenceSec.toFixed(1) + 's';
      speedVal.textContent = settings.playbackRate.toFixed(settings.playbackRate === 1 ? 1 : settings.playbackRate % 0.1 === 0 ? 1 : 2) + '×';
      cooldownVal.textContent = settings.cooldownMs + 'ms';
      maxClipVal.textContent = settings.maxClipSec + 's';
      deckParamsEl.textContent = settings.silenceSec.toFixed(1) + 's · ' + speedVal.textContent + ' · ' + settings.cooldownMs + 'ms';
    }

    function syncSettingsUI() {
      thresholdInput.value = String(thresholdToSlider(settings.thresholdDb));
      silenceInput.value = String(settings.silenceSec);
      speedSelect.value = String(settings.playbackRate);
      cooldownInput.value = String(settings.cooldownMs);
      maxClipInput.value = String(settings.maxClipSec);
      echoCancelCheck.checked = settings.echoCancel;
      syncSettingsLabels();
      drawWaveform();
    }

    thresholdInput.oninput = () => {
      settings = sanitizeSettings({ ...settings, thresholdDb: sliderToThreshold(Number(thresholdInput.value)) });
      syncSettingsLabels();
      saveSettings();
      drawWaveform();
    };
    silenceInput.oninput = () => {
      settings = sanitizeSettings({ ...settings, silenceSec: Number(silenceInput.value) });
      syncSettingsLabels();
      saveSettings();
    };
    speedSelect.onchange = () => {
      settings = sanitizeSettings({ ...settings, playbackRate: Number(speedSelect.value) });
      audioEl.playbackRate = settings.playbackRate;
      syncSettingsLabels();
      saveSettings();
    };
    cooldownInput.oninput = () => {
      settings = sanitizeSettings({ ...settings, cooldownMs: Number(cooldownInput.value) });
      syncSettingsLabels();
      saveSettings();
    };
    maxClipInput.oninput = () => {
      settings = sanitizeSettings({ ...settings, maxClipSec: Number(maxClipInput.value) });
      syncSettingsLabels();
      saveSettings();
    };
    echoCancelCheck.onchange = () => {
      settings = sanitizeSettings({ ...settings, echoCancel: echoCancelCheck.checked });
      saveSettings();
      if (listening && stream) {
        for (const track of stream.getAudioTracks()) {
          if (typeof track.applyConstraints === 'function') {
            track.applyConstraints({ echoCancellation: settings.echoCancel }).catch(() => {});
          }
        }
      }
    };
    resetSettingsBtn.onclick = () => {
      const previous = { ...settings };
      settings = { ...DEFAULT_SETTINGS };
      saveSettings();
      syncSettingsUI();
      showToast(t().settingsReset, () => {
        settings = previous;
        audioEl.playbackRate = settings.playbackRate;
        saveSettings();
        syncSettingsUI();
      });
    };

    // Start microphone listening session
    async function startListening() {
      const seq = ++sessionSeq;
      clearTimers();
      audioEl.pause();
      audioEl.currentTime = 0;

      if (!window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
        listening = false;
        enterState('error', 'hintErrInsecure');
        return;
      }
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || typeof MediaRecorder === 'undefined') {
        listening = false;
        enterState('error', 'hintErrUnsupported');
        return;
      }

      // Prime audio element on user gesture (no silent audio loop)
      audioEl.playbackRate = settings.playbackRate;
      activeMime = pickMimeType(navigator.userAgent, navigator.maxTouchPoints || 0);

      let newStream;
      try {
        newStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: settings.echoCancel,
            noiseSuppression: true,
            autoGainControl: true
          }
        });
      } catch {
        if (seq !== sessionSeq) return;
        listening = false;
        enterState('error', 'hintErrDenied');
        return;
      }

      if (seq !== sessionSeq) {
        for (const tr of newStream.getTracks()) tr.stop();
        return;
      }

      releaseStream();
      stream = newStream;
      for (const track of stream.getAudioTracks()) {
        track.onended = () => {
          if (listening) stopAll(true);
        };
      }

      try {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioCtor();
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => {});
        }
        sourceNode = audioCtx.createMediaStreamSource(stream);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.25;
        timeData = new Float32Array(analyser.fftSize);
        sourceNode.connect(analyser);
      } catch {
        releaseStream();
        listening = false;
        enterState('error', 'hintErrUnsupported');
        return;
      }

      listening = true;
      speechAboveSince = 0;
      lastLoudAt = 0;
      loudAccumMs = 0;
      currentDb = DB_MIN;
      smoothedDb = DB_MIN;
      liveTrace.fill(0);
      liveWrite = 0;
      enterState('armed', '');
      startLoop();
    }

    function stopAll(keepClip = true) {
      sessionSeq++;
      listening = false;
      clearTimers();
      stopLoop();
      stopRecorderQuietly();
      try { audioEl.pause(); audioEl.currentTime = 0; } catch {}
      releaseStream();
      speechAboveSince = 0;
      holdRemainSec = 0;
      currentDb = DB_MIN;
      smoothedDb = DB_MIN;
      playProgress = 0;
      if (!keepClip) {
        revokeClip();
        clipCount = 0;
      }
      enterState('idle', '');
      drawWaveform();
    }

    function beginRecording(now) {
      if (!stream || state !== 'armed' || !listening) return;
      chunks = [];
      recordingSamples = [];
      discardNextStop = false;
      loudAccumMs = 0;
      recordStartAt = now;
      lastLoudAt = now;
      holdRemainSec = 0;

      const options = activeMime ? { mimeType: activeMime } : undefined;
      let recorder;
      try {
        recorder = options ? new MediaRecorder(stream, options) : new MediaRecorder(stream);
      } catch {
        try {
          recorder = new MediaRecorder(stream);
        } catch {
          stopAll(true);
          enterState('error', 'hintErrUnsupported');
          return;
        }
      }

      mediaRecorder = recorder;
      recorder.ondataavailable = ev => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onerror = () => {
        if (mediaRecorder === recorder) {
          discardNextStop = true;
          enterState('armed', '');
        }
      };
      recorder.onstop = () => {
        const wasDiscarded = discardNextStop;
        const stoppedBySilence = endedBySilence;
        const capturedChunks = chunks.slice();
        const capturedSamples = recordingSamples.slice();
        const rawSec = Math.max(0.1, (performance.now() - recordStartAt) / 1000);
        const effectiveSec = computeEffectiveDuration(rawSec, settings.silenceSec, stoppedBySilence);
        const recMime = recorder.mimeType || activeMime || capturedChunks[0]?.type || 'audio/mp4';

        chunks = [];
        recordingSamples = [];
        if (mediaRecorder === recorder) mediaRecorder = null;

        if (wasDiscarded || !listening) return;
        if (!capturedChunks.length || effectiveSec * 1000 < MIN_SPEECH_MS || loudAccumMs < 160) {
          enterState('armed', 'hintErrShort');
          return;
        }

        const blob = new Blob(capturedChunks, { type: recMime });
        if (blob.size < 256) {
          enterState('armed', 'hintErrShort');
          return;
        }

        // Overwrite previous single in-memory clip & revoke old Object URL
        revokeClip();
        activeMime = recMime;
        clipUrl = URL.createObjectURL(blob);
        clipDurationSec = effectiveSec;
        clipCount += 1;
        const trimRatio = Math.max(0.1, Math.min(1, effectiveSec / rawSec));
        const trimmedSamples = capturedSamples.slice(0, Math.max(1, Math.round(capturedSamples.length * trimRatio)));
        clipSamples = downsampleBars(trimmedSamples, 140);
        audioEl.setAttribute('src', clipUrl);
        audioEl.playbackRate = settings.playbackRate;
        playCurrentClip(true);
      };

      try {
        recorder.start(120);
      } catch {
        mediaRecorder = null;
        return;
      }
      enterState('recording', '');
    }

    function finishRecording(discard = false, bySilence = true) {
      if (!mediaRecorder || mediaRecorder.state === 'inactive') {
        if (listening && state === 'recording') enterState('armed', '');
        return;
      }
      discardNextStop = discard;
      endedBySilence = bySilence;
      try {
        mediaRecorder.stop();
      } catch {
        mediaRecorder = null;
        if (listening) enterState('armed', '');
      }
    }

    function downsampleBars(samples, targetCount) {
      if (!samples.length) return new Array(targetCount).fill(0.06);
      if (samples.length <= targetCount) return samples.slice();
      const out = new Array(targetCount);
      const step = samples.length / targetCount;
      for (let i = 0; i < targetCount; i++) {
        const start = Math.floor(i * step);
        const end = Math.min(samples.length, Math.max(start + 1, Math.floor((i + 1) * step)));
        let peak = 0;
        for (let j = start; j < end; j++) if (samples[j] > peak) peak = samples[j];
        out[i] = peak;
      }
      return out;
    }

    // Strict playback with VAD forcefully disabled + post-playback cooldown guard
    function playCurrentClip(fromLoop = false) {
      if (!clipUrl) return;
      clearTimers();
      speechAboveSince = 0;
      lastLoudAt = 0;
      holdRemainSec = 0;
      playProgress = 0;

      // Guarantee audio source & speed
      if (audioEl.getAttribute('src') !== clipUrl) audioEl.setAttribute('src', clipUrl);
      audioEl.playbackRate = settings.playbackRate;
      audioEl.currentTime = 0;

      enterState('playing', '');
      startLoop();

      const expectedMs = Math.ceil(((clipDurationSec || 2) / settings.playbackRate) * 1000) + 1800;
      playbackWatchdog = setTimeout(() => {
        if (state === 'playing') onPlaybackComplete(fromLoop);
      }, expectedMs);

      const p = audioEl.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          clearTimers();
          if (listening) {
            // Stay safe & let user unlock audio with one Replay tap
            enterCooldown(true, 'hintErrPlayback');
          } else {
            enterState('idle', 'hintErrPlayback');
          }
        });
      }
    }

    function onPlaybackComplete(fromLoop) {
      clearTimers();
      try { audioEl.pause(); audioEl.currentTime = 0; } catch {}
      playProgress = 1;
      if (listening || fromLoop) {
        enterCooldown(listening, '');
      } else {
        stopLoop();
        enterState('idle', '');
        drawWaveform();
      }
    }

    function enterCooldown(resumeListening, hintKey = '') {
      clearTimers();
      speechAboveSince = 0;
      lastLoudAt = 0;
      holdRemainSec = 0;
      cooldownStartAt = performance.now();

      if (!resumeListening) {
        stopLoop();
        enterState('idle', hintKey);
        drawWaveform();
        return;
      }

      enterState('cooldown', hintKey);
      startLoop();

      cooldownTimer = setTimeout(() => {
        cooldownTimer = null;
        if (!listening) {
          stopLoop();
          enterState('idle', '');
          return;
        }
        // Reset onset detector cleanly so residual room echo never retriggers
        speechAboveSince = 0;
        lastLoudAt = 0;
        loudAccumMs = 0;
        liveTrace.fill(0);
        liveWrite = 0;
        progressFill.style.width = '0%';
        enterState('armed', '');
      }, settings.cooldownMs);
    }

    audioEl.onended = () => {
      if (state === 'playing') onPlaybackComplete(listening);
    };
    audioEl.onerror = () => {
      if (state === 'playing') enterCooldown(listening, 'hintErrPlayback');
    };

    function readAnalyserDb() {
      if (!analyser || !timeData) return DB_MIN;
      analyser.getFloatTimeDomainData(timeData);
      let sum = 0;
      for (let i = 0; i < timeData.length; i++) {
        const s = timeData[i];
        sum += s * s;
      }
      return rmsToDb(Math.sqrt(sum / timeData.length));
    }

    function tick(now, dt) {
      // HARD GUARD: VAD detection is strictly forbidden during PLAYING or COOLDOWN
      if (state === 'playing') {
        const rawDur = Number.isFinite(audioEl.duration) && audioEl.duration > 0
          ? audioEl.duration
          : (clipDurationSec || 1);
        const dur = clipDurationSec > 0 ? Math.min(rawDur, clipDurationSec) : rawDur;
        if (dur > 0 && audioEl.currentTime >= dur - 0.02) {
          onPlaybackComplete(listening);
          return;
        }
        playProgress = Math.max(0, Math.min(1, audioEl.currentTime / dur));
        timerEl.textContent = formatSec(Math.min(audioEl.currentTime, dur));
        dbReadout.textContent = 'MUTED';
        progressFill.style.width = (playProgress * 100).toFixed(1) + '%';
        drawWaveform();
        return;
      }

      if (state === 'cooldown') {
        const elapsed = now - cooldownStartAt;
        const remain = Math.max(0, 1 - elapsed / settings.cooldownMs);
        dbReadout.textContent = 'WAIT';
        progressFill.style.width = (remain * 100).toFixed(1) + '%';
        drawWaveform();
        return;
      }

      if (!vadAllowedForState(state) || !listening) {
        drawWaveform();
        return;
      }

      // Live audio RMS reading
      currentDb = readAnalyserDb();
      smoothedDb = currentDb > smoothedDb
        ? smoothedDb + (currentDb - smoothedDb) * 0.55
        : smoothedDb + (currentDb - smoothedDb) * 0.22;
      const norm = dbToNorm(smoothedDb);

      liveTrace[liveWrite] = norm;
      liveWrite = (liveWrite + 1) % liveTrace.length;
      dbReadout.textContent = formatDb(smoothedDb);

      if (state === 'armed') {
        progressFill.style.width = '0%';
        timerEl.textContent = formatSec(clipDurationSec);
        if (currentDb >= settings.thresholdDb) {
          if (!speechAboveSince) speechAboveSince = now;
          if (now - speechAboveSince >= PRE_TRIGGER_MS) {
            beginRecording(now);
          }
        } else {
          speechAboveSince = 0;
        }
      } else if (state === 'recording') {
        const elapsedSec = (now - recordStartAt) / 1000;
        timerEl.textContent = formatSec(elapsedSec);
        recordingSamples.push(norm);

        const releaseDb = settings.thresholdDb - HYSTERESIS_DB;
        if (currentDb >= releaseDb) {
          lastLoudAt = now;
          loudAccumMs += dt;
          if (holdRemainSec !== 0) {
            holdRemainSec = 0;
            setStatusLabelText(t().stateRecording);
          }
          progressFill.style.width = Math.min(100, (elapsedSec / settings.maxClipSec) * 100).toFixed(1) + '%';
          if (customHintKey) {
            customHintKey = '';
            statusHint.textContent = t().hintRecording;
          }
        } else {
          const silentMs = now - lastLoudAt;
          const totalHoldMs = settings.silenceSec * 1000;
          holdRemainSec = Math.max(0, (totalHoldMs - silentMs) / 1000);
          progressFill.style.width = Math.max(0, Math.min(100, (1 - silentMs / totalHoldMs) * 100)).toFixed(1) + '%';
          setStatusLabelText(t().stateHolding.replace('{s}', holdRemainSec.toFixed(1)));
          if (silentMs >= totalHoldMs) {
            const discard = loudAccumMs < 160;
            finishRecording(discard, true);
            if (discard && listening) enterState('armed', 'hintErrShort');
            return;
          }
        }

        if (elapsedSec >= settings.maxClipSec) {
          finishRecording(false, false);
          return;
        }
      }

      drawWaveform();
    }

    // =====================================================================
    // Oscillograph Canvas Rendering (high-DPI crisp analog cassette view)
    // =====================================================================
    let cssW = 600;
    let cssH = 150;

    function resizeCanvas() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      cssW = rect.width;
      cssH = rect.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawWaveform();
    }

    function drawWaveform() {
      const w = cssW;
      const h = cssH;
      const midY = h / 2;
      const padY = 12;
      const maxAmp = Math.max(12, midY - padY);

      // Matte deep-olive window background
      ctx.fillStyle = '#171b18';
      ctx.fillRect(0, 0, w, h);

      // Subtle analog vertical ruler ticks
      ctx.strokeStyle = '#252c27';
      ctx.lineWidth = 1;
      for (let i = 1; i < 8; i++) {
        const x = Math.round((w * i) / 8) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      // Zero centerline
      ctx.strokeStyle = '#2f3831';
      ctx.beginPath();
      ctx.moveTo(0, Math.round(midY) + 0.5);
      ctx.lineTo(w, Math.round(midY) + 0.5);
      ctx.stroke();

      // Dashed trigger threshold pair (±dB norm)
      const thNorm = dbToNorm(settings.thresholdDb);
      const thOff = thNorm * maxAmp;
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = state === 'playing' || state === 'cooldown'
        ? 'rgba(154, 163, 155, 0.28)'
        : 'rgba(223, 105, 77, 0.62)';
      ctx.lineWidth = 1.25;
      for (const y of [midY - thOff, midY + thOff]) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.restore();

      // Playing or idle with captured clip: show full phrase waveform + playhead
      if ((state === 'playing' || state === 'cooldown' || (state === 'idle' && clipSamples.length > 0)) && clipSamples.length > 0) {
        const n = clipSamples.length;
        const barW = Math.max(2, (w - 20) / n);
        const startX = 10;
        const playX = startX + (w - 20) * playProgress;

        for (let i = 0; i < n; i++) {
          const amp = Math.max(0.04, clipSamples[i]) * maxAmp;
          const x = startX + i * barW;
          const played = state === 'playing' && x <= playX;
          if (state === 'cooldown') {
            ctx.fillStyle = 'rgba(217, 160, 67, 0.45)';
          } else if (played) {
            ctx.fillStyle = '#6db396';
          } else if (state === 'playing') {
            ctx.fillStyle = 'rgba(233, 228, 217, 0.34)';
          } else {
            ctx.fillStyle = 'rgba(110, 173, 149, 0.68)';
          }
          ctx.fillRect(x, midY - amp, Math.max(1.5, barW - 1.5), amp * 2);
        }

        if (state === 'playing') {
          ctx.fillStyle = '#e9e4d9';
          ctx.fillRect(Math.round(playX) - 1, 6, 2, h - 12);
        }
        return;
      }

      // Live scrolling waveform trace (ARMED / RECORDING)
      if (state === 'armed' || state === 'recording') {
        const n = liveTrace.length;
        const stepX = (w - 16) / n;
        for (let i = 0; i < n; i++) {
          const idx = (liveWrite + i) % n;
          const val = liveTrace[idx];
          const amp = Math.max(1.5, val * maxAmp);
          const x = 8 + i * stepX;
          const over = val >= thNorm;
          if (state === 'recording') {
            ctx.fillStyle = over ? '#df694d' : 'rgba(223, 105, 77, 0.55)';
          } else {
            ctx.fillStyle = over ? '#6db396' : 'rgba(154, 163, 155, 0.42)';
          }
          ctx.fillRect(x, midY - amp, Math.max(1.5, stepX - 1), amp * 2);
        }
        return;
      }

      // Serene flat calibrated baseline when idle with no clip
      const dots = 42;
      const gap = (w - 28) / (dots - 1);
      ctx.fillStyle = 'rgba(154, 163, 155, 0.36)';
      for (let i = 0; i < dots; i++) {
        ctx.fillRect(14 + i * gap - 1, midY - 1.5, 2, 3);
      }
    }

    syncSettingsUI();
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(resizeCanvas).observe(canvas.parentElement);
    } else {
      window.addEventListener('resize', resizeCanvas);
    }
    resizeCanvas();

    // =====================================================================
    // Controls & Shortcuts
    // =====================================================================
    toggleBtn.onclick = () => {
      if (listening) {
        stopAll(true);
      } else {
        startListening();
      }
    };

    replayBtn.onclick = () => {
      if (!clipUrl) return;
      if (state === 'playing') {
        onPlaybackComplete(listening);
      } else if (state === 'recording') {
        finishRecording(true);
        playCurrentClip(listening);
      } else {
        playCurrentClip(listening);
      }
    };

    clearClipBtn.onclick = () => {
      const hadClip = Boolean(clipUrl);
      const snapshot = hadClip ? {
        clipUrl,
        clipDurationSec,
        clipCount,
        clipSamples: clipSamples.slice()
      } : null;

      flushPendingClear();
      if (hadClip) {
        // Detach clip without revoking yet so user can Undo within 4s
        clipUrl = null;
        clipDurationSec = 0;
        clipSamples = [];
        playProgress = 0;
        audioEl.removeAttribute('src');
        try { audioEl.load(); } catch {}
        pendingClear = snapshot;
        pendingClearTimer = setTimeout(flushPendingClear, 4500);
      }

      if (listening) stopAll(true);
      clipCount = 0;
      enterState('idle', '');
      drawWaveform();

      if (snapshot) {
        showToast(t().clipCleared, () => {
          if (!pendingClear || pendingClear.clipUrl !== snapshot.clipUrl) return;
          if (pendingClearTimer) { clearTimeout(pendingClearTimer); pendingClearTimer = null; }
          pendingClear = null;
          clipUrl = snapshot.clipUrl;
          clipDurationSec = snapshot.clipDurationSec;
          clipCount = snapshot.clipCount;
          clipSamples = snapshot.clipSamples;
          audioEl.setAttribute('src', clipUrl);
          audioEl.playbackRate = settings.playbackRate;
          enterState('idle', '');
          drawWaveform();
        });
      } else {
        showToast(t().clipCleared);
      }
    };

    el('help').onclick = () => {
      delete dialog.dataset.mode;
      if (guideEl) guideEl.textContent = t().help;
      dialog.showModal();
      dialog.scrollTop = 0;
    };
    openSettingsBtn.onclick = () => {
      dialog.dataset.mode = 'settings';
      if (guideEl) guideEl.textContent = t().settingsTitle;
      dialog.showModal();
      dialog.scrollTop = 0;
    };
    dialog.addEventListener('close', () => {
      delete dialog.dataset.mode;
      if (guideEl) guideEl.textContent = t().help;
    });

    // R053 Share button (inside ? Help dialog top)
    async function copyFallback(text) {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch {}
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.append(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch {
        return false;
      }
    }

    shareBtn.onclick = async () => {
      const shareUrl = location.protocol === 'http:' || location.protocol === 'https:'
        ? location.origin + location.pathname
        : 'https://peterkuo.github.io/auto-echo/';
      const dict = t();
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: dict.appTitle, url: shareUrl });
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }
      const ok = await copyFallback(shareUrl);
      showToast(ok ? dict.shareCopied : dict.shareFailed);
    };

    // Keyboard shortcuts (Space: start/stop, R: replay — allow range slider focus)
    document.addEventListener('keydown', ev => {
      if (dialog.open || ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const target = ev.target;
      const tag = (target?.tagName || '').toLowerCase();
      const isRange = tag === 'input' && target?.type === 'range';
      if ((tag === 'input' && !isRange) || tag === 'select' || tag === 'textarea' || tag === 'button') return;
      if (ev.code === 'Space') {
        ev.preventDefault();
        toggleBtn.click();
      } else if (ev.key.toLowerCase() === 'r' && clipUrl) {
        ev.preventDefault();
        replayBtn.click();
      }
    });

    // Safe lifecycle cleanup on tab hide / unload (stops mic indicator & releases RAM URLs)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && listening) {
        stopAll(true);
      }
    });
    window.addEventListener('pagehide', () => {
      stopAll(false);
    });

    translate();
  })();
}
