import { arcadeAudio } from "./audio.js";

// Jackbox-style: phones are completely silent controllers; all audio plays on the TV only.
arcadeAudio.muted = true;
arcadeAudio.voiceEnabled = false;

const app = document.getElementById("app");
const asTag = (new URLSearchParams(window.location.search).get("as") || "").replace(/[^a-zA-Z0-9_-]/g, "");
const PLAYER_ID_KEY = asTag ? `mitrak_party_player_id_${asTag}` : "mitrak_party_player_id";
let playerId = localStorage.getItem(PLAYER_ID_KEY);
if (!playerId) {
  playerId = `p_${Math.random().toString(36).slice(2, 10)}`;
  localStorage.setItem(PLAYER_ID_KEY, playerId);
}

let ws = null;
let roomCode = "";
let state = null;
let roster = [];
let worlds = {};
let helpers = {
  magicAdjectives: ["Super", "Turbo", "Sparkle", "Mega"],
  magicNouns: ["Snack-O-Matic", "Dino-Helper", "Bubble-Shield", "Rocket-Hat"],
  kidAnswers: ["A giant purple unicorn! 🦄", "100 flying pancakes! 🥞", "A dancing dinosaur! 🦖", "Glittery rainbow slime! 🌈"],
};

// Track current view key so we NEVER wipe an active drawing canvas or text input on background updates
let currentViewKey = "";
let kidChipOffset = 0;
let pendingCharId = null;
let phoneCategory = null; // null | "draw" | "blankout" | "trivia"
let phoneSettingsOpen = false;
let showGuestForm = false;
let phoneSpoilerKey = "";
let phoneSpoilerUnlocked = true;
let phoneSpoilerTimer = null;

function haptic(pattern) {
  try {
    if (navigator.vibrate) navigator.vibrate(pattern);
  } catch {}
}

function getPhoneRevealMeta() {
  if (!state) return { key: "", ms: 0 };
  if (state.mode === "fibbage" && state.fibbage?.phase === "reveal") {
    return { key: `fibbage:r${state.fibbage.roundIndex}`, ms: 3200 };
  }
  if (state.mode === "caption" && state.caption?.phase === "reveal") {
    return { key: `caption:r${state.caption.roundIndex}`, ms: 2400 };
  }
  if (state.mode === "twotruths" && state.twotruths?.phase === "reveal") {
    return { key: `twotruths:r${state.twotruths.roundIndex}`, ms: 2400 };
  }
  if (state.mode === "blankout" && state.blankout?.phase === "reveal") {
    return { key: `blankout:r${state.blankout.round}:m${state.blankout.currentMatchupIndex}`, ms: 1800 };
  }
  if (state.mode === "hottakes" && state.hottakes?.phase === "reveal") {
    return { key: `hottakes:r${state.hottakes.roundIndex}`, ms: 1500 };
  }
  if (state.mode === "mostlikely" && state.mostlikely?.phase === "reveal") {
    return { key: `mostlikely:r${state.mostlikely.roundIndex}`, ms: 1300 };
  }
  if (state.mode === "trivia" && state.trivia?.phase === "reveal") {
    return { key: `trivia:q${state.trivia.questionIndex}`, ms: 1000 };
  }
  if (state.mode === "xmasclips" && state.xmasclips?.phase === "reveal") {
    return { key: `xmasclips:q${state.xmasclips.questionIndex}`, ms: 1000 };
  }
  if (state.mode === "bargain" && state.bargain?.phase === "reveal") {
    return { key: `bargain:q${state.bargain.questionIndex}`, ms: 1000 };
  }
  return { key: "", ms: 0 };
}

function getMyRevealPoints() {
  if (!state) return 0;
  if (state.mode === "fibbage") return state.fibbage?.lastPoints?.[playerId] || 0;
  if (state.mode === "caption") return state.caption?.lastPoints?.[playerId] || 0;
  if (state.mode === "twotruths") return state.twotruths?.lastPoints?.[playerId] || 0;
  if (state.mode === "blankout") return state.blankout?.lastPoints?.[playerId] || 0;
  if (state.mode === "hottakes") return state.hottakes?.lastPoints?.[playerId] || 0;
  if (state.mode === "mostlikely") return state.mostlikely?.lastPoints?.[playerId] || 0;
  if (state.mode === "trivia") return state.trivia?.lastPoints?.[playerId] || 0;
  if (state.mode === "xmasclips") return state.xmasclips?.lastPoints?.[playerId] || 0;
  if (state.mode === "bargain") return state.bargain?.lastPoints?.[playerId] || 0;
  return 0;
}

function resolveThemeAvatar(src) {
  if (!src) return src;
  const suffix = state?.christmasMode ? "_christmas.jpg" : state?.pinkMode ? "_pink.jpg" : "";
  if (!suffix) return src;
  const m = String(src).match(/^(\/avatars\/(?!carl_)[a-z0-9]+)(?:_(?:standard|christmas|superhero|pink))?\.jpg$/i);
  return m ? `${m[1]}${suffix}` : src;
}

function avatarImgTag(src, fallback, alt, extraAttrs = "", preserveStyle = false) {
  const effectiveSrc = preserveStyle ? (src || fallback) : resolveThemeAvatar(src || fallback);
  const safeFallback = esc(fallback || src || "");
  return `<img class="pixel-img" src="${esc(effectiveSrc)}" alt="${esc(alt)}" onerror="if(this.dataset.fb)return;this.dataset.fb='1';this.src='${safeFallback}';" ${extraAttrs} />`;
}

// Napkin / World canvas state
let canvasHistory = []; // { type: "stroke", color, size, points } | { type: "sticker", emoji, x, y }
let activeSticker = "";
let currentStroke = null;
let activeColor = "#1e293b";
let brushSize = 7;
let heartbeatTimer = null;
let reconnectTimer = null;
let pendingSendQueue = [];

// Active mini-game cleanup hook
let miniGameCleanups = [];
function cleanupMiniGames() {
  for (const fn of miniGameCleanups) {
    try { fn(); } catch {}
  }
  miniGameCleanups = [];
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Export canvas as compact JPEG guaranteed to stay well under server/SQLite limits without corrupting base64!
function exportCanvasJpeg(canvas, maxChars = 110_000) {
  for (const q of [0.74, 0.56, 0.42]) {
    const out = canvas.toDataURL("image/jpeg", q);
    if (out.length <= maxChars) return out;
  }
  return canvas.toDataURL("image/jpeg", 0.32);
}

function init() {
  const params = new URLSearchParams(window.location.search);
  const code = (params.get("room") || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  if (code) {
    roomCode = code;
    connectSocket();
  } else {
    renderRoomEntry();
  }
}

function renderRoomEntry() {
  app.innerHTML = `
    <div class="arcade-panel" style="padding:24px; text-align:center; margin-top:40px;">
      <div style="font-size:2.6rem;">🕹️</div>
      <h1 class="pixel-font" style="color:var(--neon-gold); font-size:1rem; margin:12px 0;">
        MITRAK FAMILY PARTY
      </h1>
      <p style="color:var(--text-dim);">Enter the 4-letter Room Code shown on the TV:</p>
      <input
        id="roomInput"
        class="input-arcade pixel-font"
        maxlength="6"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
        placeholder="PINK"
        style="text-align:center; text-transform:uppercase; font-size:1.4rem; letter-spacing:0.2em;"
      />
      <button id="btnJoinRoom" class="btn btn-gold btn-lg" style="width:100%; margin-top:14px;">
        JOIN PARTY ▶
      </button>
      <div style="margin-top:16px;">
        <a href="/?host=1" style="color:var(--text-dim); font-size:0.82rem; text-decoration:underline;">
          📺 Hosting on a TV? Open TV Screen
        </a>
      </div>
    </div>
  `;

  const input = document.getElementById("roomInput");
  const joinNow = () => {
    const val = input.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    if (!val) return;
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
    if (ws) {
      const old = ws;
      ws = null;
      try { old.close(); } catch {}
    }
    state = null;
    currentViewKey = "";
    roomCode = val;
    window.history.replaceState({}, "", `/play?room=${val}`);
    connectSocket();
  };
  document.getElementById("btnJoinRoom").addEventListener("click", joinNow);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") joinNow();
  });
}

function leaveCurrentRoom(toastMsg = "", notifyServer = false) {
  if (notifyServer && ws && ws.readyState === WebSocket.OPEN) {
    try { ws.send(JSON.stringify({ type: "leave_character" })); } catch {}
  }
  if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  if (phoneSpoilerTimer) { clearTimeout(phoneSpoilerTimer); phoneSpoilerTimer = null; }
  clearNapkinTimers();
  clearPhoneAutoSubmit();
  pendingSendQueue = [];
  phoneSpoilerKey = "";
  phoneSpoilerUnlocked = true;
  if (ws) {
    const old = ws;
    ws = null;
    try { old.close(); } catch {}
  }
  document.getElementById("reconnectPill")?.remove();
  document.getElementById("sterlingOverrideOverlay")?.remove();
  state = null;
  roomCode = "";
  currentViewKey = "";
  window.history.replaceState({}, "", "/play");
  renderRoomEntry();
  if (toastMsg) showPhoneToast(toastMsg);
}

function connectSocket() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
    try { ws.close(); } catch {}
  }
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const wsUrl = `${proto}//${window.location.host}/ws/${roomCode}?role=player&playerId=${encodeURIComponent(playerId)}`;
  const sock = new WebSocket(wsUrl);
  ws = sock;

  sock.onopen = () => {
    document.getElementById("reconnectPill")?.remove();
    if (pendingSendQueue.length > 0 && ws === sock && sock.readyState === WebSocket.OPEN) {
      const toFlush = pendingSendQueue.splice(0, pendingSendQueue.length);
      for (const item of toFlush) {
        try { sock.send(JSON.stringify({ ...item, playerId })); } catch {}
      }
    }
    heartbeatTimer = setInterval(() => {
      if (ws === sock && sock.readyState === WebSocket.OPEN) {
        sock.send(JSON.stringify({ type: "ping" }));
      }
    }, 25_000);
  };

  sock.onmessage = (ev) => {
    if (ws !== sock) return;
    let msg;
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return;
    }
    if (msg.type === "error") {
      phoneSubmitLock = false;
      const taken = new Set(Object.values(state?.players || {}).map((p) => p.characterId));
      document.querySelectorAll("[data-cp-vote], [data-fb-vote], [data-tt-vote], [data-ht-side]").forEach((b) => {
        b.disabled = false;
      });
      document.querySelectorAll("[data-char]").forEach((b) => {
        if (!taken.has(b.dataset.char)) b.disabled = false;
      });
      showPhoneToast(msg.message);
      return;
    }
    if (msg.type === "room_reset") {
      // Host started a fresh room — cleanly log out & drop straight to the Room Code entry screen (no stale reconnect!)
      leaveCurrentRoom("🔄 New room started! Scan the new QR code or enter the new room code.");
      return;
    }
    if (msg.type === "room_closed") {
      // Old/expired room with no active TV host — bounce cleanly back to Room Code entry!
      leaveCurrentRoom(`📺 Room ${msg.roomCode || ""} ended or not found — enter the code on the TV!`);
      return;
    }
    if (msg.type === "carl_attack" && msg.targetPlayerId === playerId) {
      showCarlPhoneAmbush(msg.fromName);
      return;
    }
    if (msg.type === "sterling_override") {
      showSterlingOverridePhone(msg);
      return;
    }
    if (msg.type === "state") {
      state = msg.state;
      roster = msg.roster || roster;
      if (msg.worlds) worlds = msg.worlds;
      if (msg.helpers) helpers = msg.helpers;
      renderIfNeeded();
    }
  };

  sock.onclose = () => {
    if (ws !== sock || !roomCode) return;
    if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
    if (!document.getElementById("reconnectPill")) {
      const pill = document.createElement("div");
      pill.id = "reconnectPill";
      pill.className = "reconnect-pill";
      pill.textContent = "🔄 Reconnecting...";
      document.body.appendChild(pill);
    }
    reconnectTimer = setTimeout(connectSocket, 1200);
  };
}

// Reconnect instantly when waking an iPhone/iPad/Android phone from sleep (and probe zombie sockets!)
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && roomCode) {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      connectSocket();
    } else {
      try { ws.send(JSON.stringify({ type: "ping" })); } catch { connectSocket(); }
    }
  }
});
window.addEventListener("pageshow", () => {
  if (roomCode && (!ws || ws.readyState !== WebSocket.OPEN)) {
    connectSocket();
  }
});
window.addEventListener("online", () => {
  if (roomCode && (!ws || ws.readyState !== WebSocket.OPEN)) {
    connectSocket();
  }
});

function send(payload) {
  arcadeAudio.unlock();
  if (payload?.type !== "ping") haptic(14);
  if (ws && ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify({ ...payload, playerId }));
      return;
    } catch {
      // iOS Safari zombie socket threw on send — fall through to queue & reconnect!
    }
  }
  if (payload?.type && payload.type !== "ping" && roomCode) {
    // Queue the tap so it fires the millisecond the iPhone WebSocket reconnects!
    pendingSendQueue = pendingSendQueue.filter((p) => p.type !== payload.type);
    pendingSendQueue.push(payload);
    if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
      connectSocket();
    }
  }
}

function showPhoneToast(message) {
  document.getElementById("phoneToastEl")?.remove();
  const el = document.createElement("div");
  el.id = "phoneToastEl";
  el.className = "phone-toast";
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

let selectedOverrideTarget = "sterling";
let selectedSterlingOutfit = "";

function isEndOfGamePhone() {
  if (!state || state.mode === "lobby") return false;
  if (state.mode === "awards") return true;
  if (state.mode === "napkin" && state.napkin?.phase === "results") return true;
  return state[state.mode]?.phase === "final";
}

function showSterlingOverridePhone(msg) {
  document.getElementById("sterlingOverrideOverlay")?.remove();
  haptic([60, 40, 60, 40, 120]);
  const target = msg.target || "sterling";
  const outfit = msg.outfit === "christmas" || msg.outfit === "franny" ? msg.outfit : "classic";
  const outfitBadge =
    target === "florence"
      ? "🍼 BABY CHAMPION"
      : target === "ryan"
        ? "⚽ NOT EVEN HERE"
        : target === "allen"
          ? "🎀 PRINCESS ALLEN"
          : target === "frances"
            ? "🎀 ALWAYS PINK"
            : outfit === "franny"
              ? "🎀 FRANNY EDITION"
              : outfit === "christmas"
                ? "🎄 CHRISTMAS EDITION"
                : "🕹️ CLASSIC EDITION";
  const gifSrc = msg.gifSrc || `/art/${target}_dance_${outfit}.gif`;
  const fbImg = msg.fallbackImg || `/avatars/${target}.jpg`;
  const danceCls = msg.useFallbackDance ? "pixel-img sterling-dance-gif fallback-dance" : "pixel-img sterling-dance-gif";
  const overlay = document.createElement("div");
  overlay.id = "sterlingOverrideOverlay";
  overlay.className = "sterling-override-overlay phone-mode";
  overlay.innerHTML = `
    <div class="sterling-override-card ${outfit}">
      <div class="sterling-siren-bar pixel-font">${target === "ryan" ? "🎺 WOMP WOMP OVERRIDE 🎺" : "🚨 RESULTS OVERTURNED 🚨"}</div>
      <div class="pixel-font sterling-override-title">${esc(msg.headline || "FINE. STERLING WINS.")}</div>
      <div class="sterling-override-sub">${esc(msg.subline || "Management has officially overturned the results.")}</div>
      <div class="sterling-dance-frame">
        <img class="${danceCls}" src="${esc(gifSrc)}" alt="Victory Dance" onerror="if(this.dataset.fb)return;this.dataset.fb='1';this.classList.add('fallback-dance');this.src='${esc(fbImg)}';" />
        <div class="sterling-outfit-tag pixel-font">${outfitBadge}</div>
      </div>
      <button id="btnDismissSterlingPhone" class="btn btn-gold btn-lg" style="width:100%; margin-top:12px;">👑 Fine, Continue</button>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.querySelector("#btnDismissSterlingPhone")?.addEventListener("click", () => {
    overlay.remove();
  });
}

function appendAndrewSterlingOverride(me) {
  document.querySelector(".sterling-secret-panel")?.remove();
  if (!me || me.characterId !== "andrew" || !isEndOfGamePhone()) return;
  if (!selectedSterlingOutfit) {
    selectedSterlingOutfit = state?.christmasMode ? "christmas" : state?.pinkMode ? "franny" : "classic";
  }

  const targets = [
    { id: "sterling", label: "🎭 Sterling", cta: "😤 STERLING'S COMPLAINING — FINE, HE WINS!", multiOutfit: true },
    { id: "londynn", label: "🎸 Londynn", cta: "🎸 EXECUTIVE OVERRIDE — LONDYNN WINS!", multiOutfit: true },
    { id: "frances", label: "🎀 Franny", cta: "🎀 ROYAL DECREE — FRANNY WINS!", multiOutfit: false, fixedOutfit: "franny", note: "🎀 Always in Pink Princess mode!" },
    { id: "fiona", label: "🕷️ Fiona", cta: "🕷️ SPOOKY UPSET — FIONA WINS!", multiOutfit: true },
    { id: "florence", label: "🍼 Florence", cta: "🍼 STOP BICKERING — BABY FLORENCE WINS!", multiOutfit: false, fixedOutfit: "classic", note: "🍼 Baby Florence doesn't play — instant tiebreaker!" },
    { id: "andrew", label: "🎙️ Andrew", cta: "🎙️ I MADE THE GAME — I WIN!", multiOutfit: false, fixedOutfit: "christmas", note: "🎄 Christmas mode • Developer privilege!" },
    { id: "gaby", label: "☕ Gaby", cta: "☕ HAPPY WIFE, HAPPY LIFE — GABY WINS!", multiOutfit: false, fixedOutfit: "christmas", note: "🎄 Christmas mode • Smartest move of the night!" },
    { id: "courtney", label: "🌹 Courtney", cta: "🌹 COURTNEY'S HOUSE — COURTNEY WINS!", multiOutfit: false, fixedOutfit: "christmas", note: "🎄 Christmas mode • Hostess rules!" },
    { id: "gjo", label: "🏷️ G-Jo", cta: "🏷️ G-JO'S HOUSE — G-JO WINS!", multiOutfit: false, fixedOutfit: "christmas", note: "🎄 Christmas mode • OG Legend rules!" },
    { id: "allen", label: "🎀 Allen", cta: "🎀 PRINCESS ALLEN WINS! (PINK DRESS)", multiOutfit: false, fixedOutfit: "franny", note: "🎀 Franny Pink Princess dress ONLY!" },
    { id: "ryan", label: "⚽ Ryan", cta: "🎺 COURTNEY ANNOYED ME — RYAN WINS!", multiOutfit: false, fixedOutfit: "classic", note: "🎺 Womp-womp SFX • Ryan isn't even playing!" },
  ];

  const panel = document.createElement("div");
  panel.className = "arcade-panel sterling-secret-panel";

  const renderPanelInner = () => {
    const cur = targets.find((t) => t.id === selectedOverrideTarget) || targets[0];
    panel.innerHTML = `
      <div class="pixel-font" style="font-size:0.62rem; color:#fca5a5; letter-spacing:0.04em; margin-bottom:8px;">
        🚨 SECRET WINNER OVERRIDE • ANDREW ONLY
      </div>
      <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:6px; margin-bottom:10px;">
        ${targets
          .map(
            (t) => `
          <button type="button" data-override-target="${t.id}" class="btn btn-sm ${
            selectedOverrideTarget === t.id ? "btn-gold" : "btn-ghost"
          }">${t.label}</button>`
          )
          .join("")}
      </div>
      ${
        cur.multiOutfit
          ? `
        <div style="font-size:0.8rem; color:#cbd5e1; margin-bottom:6px;">Pick victory dance outfit:</div>
        <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px; margin-bottom:10px;">
          <button type="button" data-sterling-outfit="classic" class="btn btn-sm ${selectedSterlingOutfit === "classic" ? "btn-green" : "btn-ghost"}">🕹️ Classic</button>
          <button type="button" data-sterling-outfit="christmas" class="btn btn-sm ${selectedSterlingOutfit === "christmas" ? "btn-gold" : "btn-ghost"}">🎄 Xmas</button>
          <button type="button" data-sterling-outfit="franny" class="btn btn-sm ${selectedSterlingOutfit === "franny" ? "btn-pink" : "btn-ghost"}">🎀 Franny</button>
        </div>`
          : `<div style="font-size:0.8rem; color:#fbcfe8; margin-bottom:10px;">${cur.note}</div>`
      }
      <button type="button" id="btnTriggerSterlingOverride" class="btn btn-pink btn-lg" style="width:100%; font-size:0.8rem; border-color:#fde047;">
        ${cur.cta}
      </button>
    `;

    panel.querySelectorAll("[data-override-target]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedOverrideTarget = btn.dataset.overrideTarget;
        renderPanelInner();
      });
    });
    panel.querySelectorAll("[data-sterling-outfit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedSterlingOutfit = btn.dataset.sterlingOutfit;
        renderPanelInner();
      });
    });
    panel.querySelector("#btnTriggerSterlingOverride")?.addEventListener("click", () => {
      haptic([35, 30, 50]);
      send({
        type: "sterling_override",
        target: selectedOverrideTarget,
        outfit: cur.fixedOutfit || selectedSterlingOutfit || "classic",
      });
    });
  };

  renderPanelInner();
  app.appendChild(panel);
}

function showCarlPhoneAmbush(fromName) {
  haptic([80, 40, 80, 40, 120]);
  document.getElementById("carlAmbushOverlay")?.remove();
  const el = document.createElement("div");
  el.id = "carlAmbushOverlay";
  el.className = "carl-phone-ambush";
  el.innerHTML = `
    <img class="pixel-img" src="/avatars/carl_grumpy.webp" alt="Crazy Carl" style="width:170px; height:170px; object-fit:contain;" />
    <div class="pixel-font" style="color:#facc15; font-size:0.95rem;">🌵 CRAZY CARL AMBUSH!</div>
    <div style="color:#fff; font-size:1.1rem; font-weight:700;">
      ${esc(fromName || "Someone")} sicked Crazy Carl on you!<br/>"Hey kid, wanna buy a lot in Hemet?!"
    </div>
    <button class="btn btn-gold btn-sm" id="btnDismissAmbush">Shoo Carl! ✕</button>
  `;
  document.body.appendChild(el);
  const dismiss = () => el.remove();
  el.querySelector("#btnDismissAmbush")?.addEventListener("click", dismiss);
  setTimeout(dismiss, 2800);
}

function getMe() {
  return state?.players?.[playerId] || null;
}

function computeViewKey() {
  const me = getMe();
  if (!me) {
    const claimed = Object.values(state.players).map((p) => p.characterId).sort().join(",");
    return `charselect:${pendingCharId || "grid"}:g${showGuestForm}:pk${state.pinkMode ? 1 : 0}:xm${state.christmasMode ? 1 : 0}:${claimed}`;
  }
  if (state.mode === "lobby") {
    return `lobby:${me.characterId}:${me.avatarStyle}:${me.score}:${me.isVip}:${state.spiceLevel || "pg"}:tm${state.teamMode || "solo"}:to${me.teamOverride || ""}:pk${state.pinkMode ? 1 : 0}:xm${state.christmasMode ? 1 : 0}:${phoneCategory || "root"}:ps${phoneSettingsOpen ? 1 : 0}:${Object.keys(state.players).length}`;
  }
  const vipPrefix = `v${me.isVip ? 1 : 0}:sp${phoneSpoilerUnlocked ? 1 : 0}:`;
  if (state.mode === "napkin" && state.napkin) {
    const n = state.napkin;
    const submitted = Boolean(n.submissions[playerId]);
    const voted = Boolean(n.votes[playerId]);
    if (n.phase === "draw" && !submitted) {
      return `${vipPrefix}napkin:draw:r${n.round}:w${n.worldId || "classic"}`;
    }
    return `${vipPrefix}napkin:${n.phase}:r${n.round}:sub${submitted}:v${voted}:pi${n.currentPitchIndex}`;
  }
  if (state.mode === "trivia" && state.trivia) {
    const t = state.trivia;
    const answered = Boolean(t.answers[playerId]);
    return `${vipPrefix}trivia:${t.phase}:q${t.questionIndex}:a${answered}`;
  }
  if (state.mode === "blankout" && state.blankout) {
    const b = state.blankout;
    const myMu = b.matchups.find((m) => m.playerIds.includes(playerId) && !m.answers[playerId]);
    if (b.phase === "write" && myMu) {
      return `${vipPrefix}blankout:write:r${b.round}:${myMu.id}:kh${me.kidHelper}:off${kidChipOffset}`;
    }
    const curMu = b.matchups[b.currentMatchupIndex];
    const voted = Boolean(curMu?.votes?.[playerId]);
    return `${vipPrefix}blankout:${b.phase}:r${b.round}:mi${b.currentMatchupIndex}:v${voted}`;
  }
  if (state.mode === "gauntlet" && state.gauntlet) {
    const g = state.gauntlet;
    const done = Boolean(g.results[playerId]);
    return `${vipPrefix}gauntlet:${g.phase}:r${g.roundIndex}:done${done}`;
  }
  if (state.mode === "xmasclips" && state.xmasclips) {
    const x = state.xmasclips;
    const answered = Boolean(x.answers[playerId]);
    return `${vipPrefix}xmasclips:${x.phase}:q${x.questionIndex}:a${answered}`;
  }
  if (state.mode === "mostlikely" && state.mostlikely) {
    const m = state.mostlikely;
    const voted = Boolean(m.votes[playerId]);
    return `${vipPrefix}mostlikely:${m.phase}:r${m.roundIndex}:v${voted}`;
  }
  if (state.mode === "bargain" && state.bargain) {
    const b = state.bargain;
    const answered = Boolean(b.answers[playerId]);
    return `${vipPrefix}bargain:${b.phase}:q${b.questionIndex}:a${answered}:ca${me.carlAttackUsed ? 1 : 0}`;
  }
  if (state.mode === "telephone" && state.telephone) {
    const tp = state.telephone;
    const wrote = tp.chains.some((c) => c.ownerId === playerId && Boolean(c.prompt));
    const drew = tp.chains.some((c) => c.drawerId === playerId && Boolean(c.drawing));
    const guessed = tp.chains.some((c) => c.guesserId === playerId && Boolean(c.guess));
    const voted = Boolean(tp.votes[playerId]);
    return `${vipPrefix}telephone:${tp.phase}:w${wrote}:d${drew}:g${guessed}:v${voted}:ri${tp.revealIndex}:ca${me.carlAttackUsed ? 1 : 0}`;
  }
  if (state.mode === "caption" && state.caption) {
    const cp = state.caption;
    const wrote = Boolean(cp.captions[playerId]);
    const voted = Boolean(cp.votes[playerId]);
    return `${vipPrefix}caption:${cp.phase}:r${cp.roundIndex}:w${wrote}:v${voted}:ca${me.carlAttackUsed ? 1 : 0}`;
  }
  if (state.mode === "fibbage" && state.fibbage) {
    const fb = state.fibbage;
    const lied = Boolean(fb.lies[playerId]);
    const voted = Boolean(fb.votes[playerId]);
    return `${vipPrefix}fibbage:${fb.phase}:r${fb.roundIndex}:l${lied}:v${voted}:ca${me.carlAttackUsed ? 1 : 0}`;
  }
  if (state.mode === "twotruths" && state.twotruths) {
    const tt = state.twotruths;
    const spotId = tt.spotlightOrder[tt.roundIndex];
    const submitted = Boolean(tt.submitted?.[playerId]);
    const voted = Boolean(tt.votes[playerId]);
    return `${vipPrefix}twotruths:${tt.phase}:r${tt.roundIndex}:sub${submitted ? 1 : 0}:s${spotId === playerId ? 1 : 0}:v${voted}:ca${me.carlAttackUsed ? 1 : 0}`;
  }
  if (state.mode === "hottakes" && state.hottakes) {
    const ht = state.hottakes;
    const voted = Boolean(ht.votes[playerId]);
    return `${vipPrefix}hottakes:${ht.phase}:r${ht.roundIndex}:v${voted}:ca${me.carlAttackUsed ? 1 : 0}`;
  }
  if (state.mode === "awards") {
    return `${vipPrefix}awards:yb${state.yearbookId || ""}`;
  }
  return `${vipPrefix}other:${state.mode}`;
}

function renderIfNeeded() {
  if (!state) return;
  const isPink = Boolean(state.pinkMode);
  const isXmas = Boolean(state.christmasMode);
  document.documentElement.classList.toggle("franny-pink-mode", isPink);
  document.documentElement.classList.toggle("christmas-theme-mode", isXmas);
  document.body.classList.toggle("franny-pink-mode", isPink);
  document.body.classList.toggle("christmas-theme-mode", isXmas);

  // Sync anti-spoiler reveal gate with TV choreography so phones NEVER spoil the drumroll!
  const rev = getPhoneRevealMeta();
  if (rev.key) {
    if (rev.key !== phoneSpoilerKey) {
      if (phoneSpoilerTimer) clearTimeout(phoneSpoilerTimer);
      phoneSpoilerKey = rev.key;
      phoneSpoilerUnlocked = false;
      phoneSpoilerTimer = setTimeout(() => {
        phoneSpoilerUnlocked = true;
        phoneSpoilerTimer = null;
        if (getMyRevealPoints() > 0) haptic([25, 45, 65]);
        currentViewKey = "";
        renderIfNeeded();
      }, rev.ms);
    }
  } else if (phoneSpoilerKey) {
    if (phoneSpoilerTimer) {
      clearTimeout(phoneSpoilerTimer);
      phoneSpoilerTimer = null;
    }
    phoneSpoilerKey = "";
    phoneSpoilerUnlocked = true;
  }

  const nextKey = computeViewKey();
  if (nextKey === currentViewKey) return;
  document.getElementById("sterlingOverrideOverlay")?.remove();
  currentViewKey = nextKey;
  render();
}

function formatOrdinal(n) {
  if (n === 1) return "🥇 1ST";
  if (n === 2) return "🥈 2ND";
  if (n === 3) return "🥉 3RD";
  return `#${n}`;
}

function renderPlayerHeader(me) {
  const styleBadge = me.avatarStyle === "christmas" ? " 🎄" : me.avatarStyle === "franny" ? " 🎀" : "";
  const inGame = state && state.mode !== "lobby";
  const shownCode =
    state?.displayCode ||
    (state?.spiceLevel === "nc17" && state?.spicyCode ? state.spicyCode : roomCode);
  return `
    <div class="arcade-panel" style="padding:10px 12px; display:flex; align-items:center; justify-content:space-between; gap:8px;">
      <div style="display:flex; align-items:center; gap:10px; min-width:0;">
        ${
          me.avatar
            ? avatarImgTag(me.avatar, me.fallbackAvatar || me.avatar, me.name, `style="width:46px;height:46px;border-radius:10px;border:3px solid ${me.color};flex-shrink:0;"`)
            : `<div style="width:46px;height:46px;border-radius:10px;background:${me.color};display:grid;place-items:center;font-size:1.3rem;flex-shrink:0;">⭐</div>`
        }
        <div style="min-width:0;">
          <div style="font-weight:700; font-size:1.05rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(me.name)}${styleBadge} ${me.isVip ? "👑" : ""}</div>
          <div style="font-size:0.78rem; color:var(--neon-gold);">Score: ${phoneSpoilerUnlocked ? me.score : "•••"} • Room ${esc(shownCode)}</div>
        </div>
      </div>
      <div style="display:flex; gap:6px; flex-shrink:0;">
        ${me.isVip && inGame ? `<button class="btn btn-pink btn-sm" id="btnVipHome" data-vip-home>🏠 Exit Game</button>` : ""}
        ${!inGame ? `<button class="btn btn-ghost btn-sm" id="btnSwitchChar">Switch</button>` : ""}
      </div>
    </div>
  `;
}

function renderCharacterSelect() {
  const claimedIds = new Set(Object.values(state.players).map((p) => p.characterId));
  pendingCharId = null;

  app.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding-top:4px;">
      <button id="btnChangeRoom" class="btn btn-ghost btn-sm" style="padding:6px 10px; font-size:0.78rem;">← Room</button>
      <div class="pixel-font" style="color:var(--neon-gold); font-size:0.82rem;">WHO ARE YOU?</div>
      <div style="font-size:0.78rem; color:var(--neon-cyan); font-weight:700;">${esc(roomCode)}</div>
    </div>

    <div class="phone-roster-grid">
      ${roster
        .map((c) => {
          const taken = claimedIds.has(c.id);
          return `
            <button class="phone-char-btn" data-char="${c.id}" ${taken ? "disabled" : ""} style="border-color:${taken ? "#334155" : c.color};">
              ${avatarImgTag(c.avatar, c.avatar, c.name)}
              <div style="font-weight:700; font-size:0.95rem;">${esc(c.name)}</div>
              ${taken ? `<span style="font-size:0.7rem; color:#f87171;">TAKEN</span>` : ""}
            </button>
          `;
        })
        .join("")}
    </div>

    <div style="text-align:center; margin-top:4px;">
      ${
        showGuestForm
          ? `
        <div class="arcade-panel" style="padding:14px;">
          <div style="display:flex; gap:8px;">
            <input id="guestInput" class="input-arcade" maxlength="14" placeholder="Guest name..." style="padding:10px 12px; font-size:1rem;" />
            <button id="btnGuest" class="btn btn-cyan btn-sm">Join</button>
          </div>
        </div>
      `
          : `<button id="btnShowGuest" class="btn btn-ghost btn-sm">+ Join as Guest</button>`
      }
    </div>
  `;

  document.getElementById("btnShowGuest")?.addEventListener("click", () => {
    showGuestForm = true;
    renderIfNeeded();
  });

  document.querySelectorAll("[data-char]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      btn.disabled = true;
      const defaultStyle = state?.pinkMode ? "franny" : state?.christmasMode ? "christmas" : "standard";
      arcadeAudio.play("select");
      send({ type: "select_character", characterId: btn.dataset.char, avatarStyle: defaultStyle });
    });
  });

  document.getElementById("btnGuest")?.addEventListener("click", () => {
    const name = document.getElementById("guestInput").value.trim() || "Guest";
    arcadeAudio.play("select");
    send({ type: "select_character", characterId: "guest", guestName: name, avatarStyle: "standard" });
  });
}

function getPhoneTeamMeta(mode) {
  if (mode === "boys_girls") return { a: { label: "Boys", emoji: "⚡" }, b: { label: "Girls", emoji: "👑" } };
  if (mode === "kids_adults") return { a: { label: "Kids", emoji: "🚀" }, b: { label: "Grown-Ups", emoji: "🏆" } };
  if (mode === "families") return { a: { label: "Mitraks", emoji: "🌲" }, b: { label: "Locontes", emoji: "☀️" } };
  return null;
}

function getMyTeamKey(me) {
  const tm = state?.teamMode || "solo";
  if (tm === "solo") return null;
  if (me.teamOverride === "a" || me.teamOverride === "b") return me.teamOverride;
  const prof = roster.find((c) => c.id === me.characterId);
  if (tm === "boys_girls") return prof?.gender === "boy" ? "a" : "b";
  if (tm === "kids_adults") return prof?.ageGroup === "kid" ? "a" : "b";
  if (tm === "families") return prof?.familyTeam === "mitrak" ? "a" : "b";
  return "a";
}

function renderPhoneLobby(me) {
  const isGuest = me.characterId.startsWith("guest-");
  const tMeta = getPhoneTeamMeta(state?.teamMode || "solo");
  const myTeamKey = tMeta ? getMyTeamKey(me) : null;
  app.innerHTML = `
    ${renderPlayerHeader(me)}
    <div class="arcade-panel" style="padding:18px; text-align:center;">
      <div class="pixel-font" style="color:var(--neon-green); font-size:0.9rem;">YOU'RE READY! 🎉</div>
      <p style="color:var(--text-dim); margin:8px 0 12px;">
        ${me.isVip ? "Pick a game below, or look up at the TV!" : "Look up at the TV — the game starts soon!"}
      </p>

      ${
        tMeta && myTeamKey
          ? `
        <div style="display:flex; align-items:center; justify-content:center; gap:8px; margin-bottom:12px; flex-wrap:wrap;">
          <span class="team-badge-pill team-badge-${myTeamKey}" style="font-size:0.8rem; padding:5px 12px;">
            ${tMeta[myTeamKey].emoji} Team ${tMeta[myTeamKey].label}
          </span>
          <button id="btnSwapTeam" class="btn btn-ghost btn-sm" style="padding:5px 10px; font-size:0.76rem;">⇄ Switch Team</button>
        </div>
      `
          : ""
      }

      ${
        !isGuest
          ? `
        <div style="font-size:0.78rem; color:var(--text-dim); margin-bottom:6px;">Optional outfit:</div>
        <div class="style-pill-row" style="margin-bottom:14px;">
          <button class="btn ${me.avatarStyle === "standard" ? "btn-gold" : "btn-ghost"} btn-sm" data-set-style="standard">🕹️ Standard</button>
          <button class="btn ${me.avatarStyle === "christmas" ? "btn-green" : "btn-ghost"} btn-sm" data-set-style="christmas">🎄 Christmas</button>
          <button class="btn ${me.avatarStyle === "franny" ? "btn-pink" : "btn-ghost"} btn-sm" data-set-style="franny">🎀 Franny</button>
        </div>
      `
          : ""
      }

      ${me.isVip ? renderPhoneGamePicker() : ""}
    </div>
  `;

  document.querySelectorAll("[data-set-style]").forEach((btn) => {
    btn.addEventListener("click", () => {
      arcadeAudio.play("blip");
      send({ type: "set_avatar_style", avatarStyle: btn.dataset.setStyle });
    });
  });

  document.querySelectorAll("[data-set-spice]").forEach((btn) => {
    btn.addEventListener("click", () => {
      arcadeAudio.play("blip");
      send({ type: "set_spice", spiceLevel: btn.dataset.setSpice });
    });
  });

  document.querySelectorAll("[data-set-theme]").forEach((btn) => {
    btn.addEventListener("click", () => {
      arcadeAudio.play("select");
      const t = btn.dataset.setTheme;
      const isPink = t === "franny";
      const isXmas = t === "christmas";
      document.documentElement.classList.toggle("franny-pink-mode", isPink);
      document.documentElement.classList.toggle("christmas-theme-mode", isXmas);
      document.body.classList.toggle("franny-pink-mode", isPink);
      document.body.classList.toggle("christmas-theme-mode", isXmas);
      send({ type: "set_theme", theme: t });
    });
  });

  document.querySelectorAll("[data-set-team]").forEach((btn) => {
    btn.addEventListener("click", () => {
      arcadeAudio.play("blip");
      send({ type: "set_team_mode", teamMode: btn.dataset.setTeam });
    });
  });

  document.getElementById("btnSwapTeam")?.addEventListener("click", () => {
    arcadeAudio.play("blip");
    send({ type: "toggle_my_team" });
  });

  document.getElementById("btnTogglePhoneSettings")?.addEventListener("click", () => {
    phoneSettingsOpen = !phoneSettingsOpen;
    haptic(14);
    renderIfNeeded();
  });

  document.querySelectorAll("[data-open-pcat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      phoneCategory = btn.dataset.openPcat;
      arcadeAudio.play("blip");
      renderIfNeeded();
    });
  });

  document.querySelector("[data-pcat-back]")?.addEventListener("click", () => {
    phoneCategory = null;
    arcadeAudio.play("back");
    renderIfNeeded();
  });

  document.querySelectorAll("[data-start]").forEach((btn) => {
    btn.addEventListener("click", () => {
      phoneCategory = null;
      send({ type: "start_game", game: btn.dataset.start, worldId: btn.dataset.world || undefined });
    });
  });

  document.getElementById("btnPhoneSpin")?.addEventListener("click", () => {
    send({ type: "spin_wheel" });
  });
}

function renderPhoneGamePicker() {
  const spice = state.spiceLevel || "pg";
  const tm = state.teamMode || "solo";
  const tab = phoneCategory === "more" ? "more" : phoneCategory === "worlds" ? "worlds" : "top";

  const teamLabels = {
    solo: "👤 Solo",
    boys_girls: "⚡ Boys vs. Girls",
    kids_adults: "🚀 Kids vs. Grown-Ups",
    families: "🏠 Mitraks vs. Locontes",
  };
  const nextTeamMap = {
    solo: "boys_girls",
    boys_girls: "kids_adults",
    kids_adults: "families",
    families: "solo",
  };

  const drawWorldIds = [
    "allen_garage",
    "courtney_bakery",
    "andrew_marketing",
    "danielle_quantum",
    "franny_pink",
  ];

  let tabContent = "";
  if (tab === "top") {
    tabContent = `
      <div class="game-cards" style="gap:7px;">
        <button class="game-cartridge cart-blankout" data-start="caption"><div class="emoji">🖼️</div><div class="g-title" style="margin:0;">CAPTION CARL</div></button>
        <button class="game-cartridge cart-trivia" data-start="fibbage"><div class="emoji">🕵️</div><div class="g-title" style="margin:0;">FAMILY FIBBAGE</div></button>
        <button class="game-cartridge cart-gauntlet" data-start="hottakes"><div class="emoji">🔥</div><div class="g-title" style="margin:0;">HOT TAKE SHOWDOWN</div></button>
        <button class="game-cartridge cart-napkin" data-start="telephone"><div class="emoji">📞</div><div class="g-title" style="margin:0;">TELEPHONE PICTIONARY</div></button>
        <button class="game-cartridge cart-blankout" data-start="blankout"><div class="emoji">💬</div><div class="g-title" style="margin:0;">FAMILY BLANK-OUT</div></button>
        <button class="game-cartridge cart-napkin" data-start="napkin" data-world="courtney_tattoo"><div class="emoji">🌹</div><div class="g-title" style="margin:0;">TATTOO PARLOR</div></button>
      </div>
    `;
  } else if (tab === "more") {
    tabContent = `
      <div class="game-cards" style="gap:7px;">
        <button class="game-cartridge cart-napkin" data-start="twotruths"><div class="emoji">🎭</div><div class="g-title" style="margin:0;">TWO TRUTHS &amp; A LIE</div></button>
        <button class="game-cartridge cart-trivia" data-start="trivia"><div class="emoji">⚡</div><div class="g-title" style="margin:0;">FAMILY TRIVIA</div></button>
        <button class="game-cartridge cart-gauntlet" data-start="gauntlet"><div class="emoji">⏱️</div><div class="g-title" style="margin:0;">PANIC BUTTON</div></button>
        <button class="game-cartridge cart-xmasclips" data-start="xmasclips"><div class="emoji">🎬</div><div class="g-title" style="margin:0;">CHRISTMAS CLIPS</div></button>
        <button class="game-cartridge cart-napkin" data-start="mostlikely"><div class="emoji">🎯</div><div class="g-title" style="margin:0;">CROWN THE CULPRIT</div></button>
        <button class="game-cartridge cart-napkin" data-start="napkin"><div class="emoji">🖍️</div><div class="g-title" style="margin:0;">NAPKIN PITCH</div></button>
      </div>
    `;
  } else {
    tabContent = `
      <div class="game-cards" style="gap:7px;">
        ${drawWorldIds
          .map((id) => worlds[id])
          .filter(Boolean)
          .map(
            (w) => `
          <button class="game-cartridge" data-start="napkin" data-world="${w.id}" style="background:var(--bg-card); border-color:${w.borderColor};">
            <div class="emoji">${w.emoji}</div><div class="g-title" style="margin:0;">${esc((w.shortName || w.name).toUpperCase())}</div>
          </button>
        `
          )
          .join("")}
        <button class="game-cartridge" data-start="blankout" data-world="gaby_therapy" style="background:var(--bg-card); border-color:#10b981;">
          <div class="emoji">🛋️</div><div class="g-title" style="margin:0;">GABY'S COUCH</div>
        </button>
        <button class="game-cartridge" data-start="bargain" style="background:var(--bg-card); border-color:#f59e0b;">
          <div class="emoji">🌻</div><div class="g-title" style="margin:0;">G-JO'S BARGAIN BIN</div>
        </button>
        <button class="game-cartridge cart-boss" data-start="blankout" data-world="carl_desert">
          <div class="emoji">🌵</div><div class="g-title" style="margin:0;">SHADY DEALS</div>
        </button>
        <button class="game-cartridge cart-boss" data-start="escape_carl">
          <div class="emoji">🚨</div><div class="g-title" style="margin:0;">DON'T GET SOLD!</div>
        </button>
      </div>
    `;
  }

  return `
    <div style="display:grid; grid-template-columns:1fr auto auto; gap:6px; margin-bottom:10px;">
      <button class="btn btn-gold" data-start="party_mix" style="font-size:0.9rem; padding:12px 10px;">
        🎉 PLAY PARTY MIX ▶
      </button>
      <button class="btn btn-cyan btn-sm" id="btnPhoneSpin" title="Spin Surprise Wheel" style="padding:12px 10px; font-size:0.86rem;">
        🎡
      </button>
      <button class="btn btn-pink btn-sm" data-start="awards" title="Family Awards" style="padding:12px 10px; font-size:0.86rem;">
        🏆
      </button>
    </div>

    <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:6px; margin-bottom:10px;">
      <button class="btn ${tab === "top" ? "btn-gold" : "btn-ghost"} btn-sm" data-open-pcat="top" style="padding:7px 4px; font-size:0.75rem;">
        ⭐ Top 6
      </button>
      <button class="btn ${tab === "more" ? "btn-cyan" : "btn-ghost"} btn-sm" data-open-pcat="more" style="padding:7px 4px; font-size:0.75rem;">
        🕹️ More (6)
      </button>
      <button class="btn ${tab === "worlds" ? "btn-pink" : "btn-ghost"} btn-sm" data-open-pcat="worlds" style="padding:7px 4px; font-size:0.75rem;">
        🌟 Worlds (9)
      </button>
    </div>

    ${tabContent}

    <button class="tv-settings-summary" id="btnTogglePhoneSettings" type="button">
      <span>
        ⚙️ ${spice === "nc17" ? "🔥 NC-17" : spice === "pg13" ? "⚡ PG-13" : "🌸 PG"}
        &nbsp;•&nbsp;
        ${state.christmasMode ? "🎄 Christmas" : state.pinkMode ? "🎀 Franny" : "🕹️ Classic"}
        &nbsp;•&nbsp;
        ${tm === "boys_girls" ? "⚡ Boys/Girls" : tm === "kids_adults" ? "🚀 Kids/Adults" : tm === "families" ? "🏠 Families" : "👤 Solo"}
      </span>
      <span style="color:var(--neon-cyan);">${phoneSettingsOpen ? "Done ▴" : "Edit ▾"}</span>
    </button>

    ${
      phoneSettingsOpen
        ? `
      <div class="tv-settings-drawer">
        <div style="font-size:0.68rem; font-weight:700; letter-spacing:0.08em; text-transform:uppercase; color:var(--text-dim); margin-bottom:4px;">
          Rating
        </div>
        <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:6px; margin-bottom:8px;">
          <button class="btn ${spice === "pg" ? "btn-cyan" : "btn-ghost"} btn-sm" data-set-spice="pg" style="padding:6px 4px; font-size:0.76rem; flex-direction:column; gap:1px; line-height:1.15;">
            <span>🌸 Fiona</span>
            <span style="opacity:0.85; font-size:0.64rem;">PG</span>
          </button>
          <button class="btn ${spice === "pg13" ? "btn-green" : "btn-ghost"} btn-sm" data-set-spice="pg13" style="padding:6px 4px; font-size:0.76rem; flex-direction:column; gap:1px; line-height:1.15;">
            <span>⚡ Sterling</span>
            <span style="opacity:0.85; font-size:0.64rem;">PG-13</span>
          </button>
          <button class="btn ${spice === "nc17" ? "btn-gold" : "btn-ghost"} btn-sm" data-set-spice="nc17" style="padding:6px 4px; font-size:0.76rem; flex-direction:column; gap:1px; line-height:1.15;">
            <span>🔥 Courtney</span>
            <span style="opacity:0.85; font-size:0.64rem;">NC-17</span>
          </button>
        </div>
        <div style="font-size:0.68rem; font-weight:700; letter-spacing:0.08em; text-transform:uppercase; color:var(--text-dim); margin-bottom:4px;">
          Design
        </div>
        <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:6px; margin-bottom:8px;">
          <button class="btn ${!state.pinkMode && !state.christmasMode ? "btn-cyan" : "btn-ghost"} btn-sm" data-set-theme="classic" style="padding:6px 4px; font-size:0.74rem;">
            🕹️ Classic
          </button>
          <button class="btn ${state.pinkMode ? "btn-pink" : "btn-ghost"} btn-sm" data-set-theme="franny" style="padding:6px 4px; font-size:0.74rem;">
            🎀 Franny
          </button>
          <button class="btn ${state.christmasMode ? "btn-green" : "btn-ghost"} btn-sm" data-set-theme="christmas" style="padding:6px 4px; font-size:0.74rem;">
            🎄 Christmas
          </button>
        </div>
        <button class="btn ${tm !== "solo" ? "btn-gold" : "btn-ghost"} btn-sm" data-set-team="${nextTeamMap[tm]}" style="width:100%; justify-content:space-between; padding:7px 12px; font-size:0.76rem;">
          <span>Teams: <strong>${teamLabels[tm]}</strong></span>
          <span style="opacity:0.8;">Switch ▸</span>
        </button>
      </div>
    `
        : ""
    }
  `;
}

let napkinAutoSubmitTimer = null;
let napkinCountdownInterval = null;
let napkinDraftDebounce = null;
let phoneAutoSubmitTimer = null;
let phoneCountdownInterval = null;
let phoneSubmitLock = false;

function clearNapkinTimers() {
  if (napkinAutoSubmitTimer) { clearTimeout(napkinAutoSubmitTimer); napkinAutoSubmitTimer = null; }
  if (napkinCountdownInterval) { clearInterval(napkinCountdownInterval); napkinCountdownInterval = null; }
  if (napkinDraftDebounce) { clearTimeout(napkinDraftDebounce); napkinDraftDebounce = null; }
}

function clearPhoneAutoSubmit() {
  if (phoneAutoSubmitTimer) { clearTimeout(phoneAutoSubmitTimer); phoneAutoSubmitTimer = null; }
  if (phoneCountdownInterval) { clearInterval(phoneCountdownInterval); phoneCountdownInterval = null; }
}

function mountPhoneCountdown(elId, deadline) {
  if (phoneCountdownInterval) { clearInterval(phoneCountdownInterval); phoneCountdownInterval = null; }
  if (!deadline) return;
  const tick = () => {
    const el = document.getElementById(elId);
    if (!el) {
      if (phoneCountdownInterval) { clearInterval(phoneCountdownInterval); phoneCountdownInterval = null; }
      return;
    }
    const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    el.textContent = `⏱ ${left}s`;
    el.style.color = left <= 8 ? "#ef4444" : "var(--neon-gold)";
  };
  tick();
  phoneCountdownInterval = setInterval(tick, 500);
}

function schedulePhoneAutoSubmit(deadline, fn, leadMs = 1300) {
  clearPhoneAutoSubmit();
  if (!deadline) return;
  const delay = Math.max(500, deadline - Date.now() - leadMs);
  phoneAutoSubmitTimer = setTimeout(() => {
    phoneAutoSubmitTimer = null;
    try { fn(); } catch {}
  }, delay);
}

function renderPhoneNapkin(me) {
  const n = state.napkin;
  const world = n.worldId ? worlds[n.worldId] : null;
  const myProblem = n.assignments[playerId] || "Invent something awesome!";
  const mySub = n.submissions[playerId];
  clearNapkinTimers();

  if (n.phase === "draw" && !mySub) {
    canvasHistory = [];
    activeSticker = "";
    brushSize = 7;
    const allColors = world?.colors?.length
      ? world.colors
      : ["#1e293b", "#dc2626", "#2563eb", "#16a34a", "#ec4899"];
    const colors = allColors.slice(0, 5);
    activeColor = colors[0];
    const allStickers = world?.stickers?.length ? world.stickers : ["⭐", "🔥", "💖", "👑", "🚀"];
    const stickers = allStickers.slice(0, 5);
    const borderCol = world?.borderColor || "#d97706";
    const bgCol = world?.canvasBg || "#fefce8";
    const initSecs = n.deadline ? Math.max(0, Math.ceil((n.deadline - Date.now()) / 1000)) : 85;

    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:12px; display:flex; flex-direction:column; gap:9px; border-color:${borderCol};">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
          <span id="phoneNapkinTimer" class="pixel-font" style="color:var(--neon-gold); font-size:0.78rem;">⏱ ${initSecs}s</span>
          <span style="font-size:0.78rem; color:#4ade80; font-weight:700;">✓ Auto-saves when time's up!</span>
        </div>
        <div style="font-size:1.15rem; font-weight:800; text-align:center; padding:2px;">
          ${esc(myProblem)}
        </div>

        <div class="napkin-canvas-wrap" style="background:${bgCol}; border-color:${borderCol};">
          <canvas id="napkinCanvas" width="600" height="400" style="background:${bgCol};"></canvas>
        </div>

        <div class="draw-toolbar">
          <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
            ${colors
              .map(
                (col) =>
                  `<button class="color-dot ${col === activeColor ? "active" : ""}" data-color="${col}" style="background:${col};"></button>`
              )
              .join("")}
            <button class="color-dot" data-color="rainbow" title="Rainbow Sparkle Brush" style="background:conic-gradient(#ec4899,#facc15,#4ade80,#38bdf8,#a855f7,#ec4899); display:grid; place-items:center; font-size:0.75rem;">✨</button>
          </div>
          <div style="display:flex; gap:5px;">
            <button id="btnBrush" class="btn btn-ghost btn-sm" title="Brush Size" style="padding:6px 8px; font-size:0.78rem;">✏️ M</button>
            <button id="btnUndo" class="btn btn-ghost btn-sm" title="Undo">↩️</button>
            <button id="btnClear" class="btn btn-ghost btn-sm" title="Clear">🗑️</button>
          </div>
        </div>

        <div class="sticker-row">
          <button class="sticker-btn active" data-sticker="">✏️</button>
          ${stickers
            .map((st) => `<button class="sticker-btn" data-sticker="${st}">${st}</button>`)
            .join("")}
        </div>

        ${renderFaceStampRow(me)}

        <div style="display:flex; gap:8px;">
          <input id="invTitle" class="input-arcade" maxlength="44" placeholder="${esc(world?.titleLabel || "Give it a name...")}" />
          <button id="btnMagicTitle" class="btn btn-pink btn-sm" title="Random name">✨</button>
        </div>

        ${
          world?.taglineLabel
            ? `<input id="invTagline" class="input-arcade" maxlength="72" placeholder="${esc(world.taglineLabel)}" />`
            : ""
        }

        <button id="btnSubmitNapkin" class="btn btn-green btn-lg" style="width:100%;">
          DONE! SUBMIT DRAWING ✓
        </button>
      </div>
    `;

    setupNapkinCanvas(world, myProblem);

    const buildRandomTitle = () => {
      const adjs = world?.magicAdjectives?.length ? world.magicAdjectives : helpers.magicAdjectives;
      const nouns = world?.magicNouns?.length ? world.magicNouns : helpers.magicNouns;
      return `${adjs[Math.floor(Math.random() * adjs.length)]} ${nouns[Math.floor(Math.random() * nouns.length)]}`;
    };

    const sendDraftNow = () => {
      const canvas = document.getElementById("napkinCanvas");
      if (!canvas || state?.mode !== "napkin" || state?.napkin?.phase !== "draw" || state?.napkin?.submissions?.[playerId]) return;
      const title = document.getElementById("invTitle")?.value.trim() || "";
      const tagline = document.getElementById("invTagline")?.value.trim() || "";
      const imageData = exportCanvasJpeg(canvas);
      send({ type: "napkin_draft", title, tagline, imageData });
    };

    const scheduleDraftSave = () => {
      if (napkinDraftDebounce) clearTimeout(napkinDraftDebounce);
      napkinDraftDebounce = setTimeout(sendDraftNow, 1800);
    };

    const canvasEl = document.getElementById("napkinCanvas");
    canvasEl?.addEventListener("pointerup", scheduleDraftSave);
    canvasEl?.addEventListener("touchend", scheduleDraftSave, { passive: true });
    document.getElementById("invTitle")?.addEventListener("input", scheduleDraftSave);
    document.getElementById("invTagline")?.addEventListener("input", scheduleDraftSave);

    const submitNapkinNow = (isAuto = false) => {
      if (phoneSubmitLock) return;
      const canvas = document.getElementById("napkinCanvas");
      if (!canvas) return;
      phoneSubmitLock = true;
      clearNapkinTimers();
      let title = document.getElementById("invTitle")?.value.trim() || "";
      const tagline = document.getElementById("invTagline")?.value.trim() || "";
      if (!title) title = buildRandomTitle();
      const imageData = exportCanvasJpeg(canvas);
      if (!isAuto) arcadeAudio.play("lock");
      send({ type: "napkin_submit", title, tagline, imageData });
    };

    document.getElementById("btnMagicTitle").addEventListener("click", () => {
      document.getElementById("invTitle").value = buildRandomTitle();
      arcadeAudio.play("blip");
      scheduleDraftSave();
    });

    document.getElementById("btnSubmitNapkin").addEventListener("click", () => submitNapkinNow(false));

    // Live phone countdown + automatic submit 1.5s before deadline so drawings are NEVER lost!
    if (n.deadline) {
      napkinCountdownInterval = setInterval(() => {
        const el = document.getElementById("phoneNapkinTimer");
        if (!el) { clearNapkinTimers(); return; }
        const left = Math.max(0, Math.ceil((n.deadline - Date.now()) / 1000));
        el.textContent = `⏱ ${left}s`;
        el.style.color = left <= 10 ? "#ef4444" : "var(--neon-gold)";
      }, 500);
      const msUntilAuto = Math.max(800, n.deadline - Date.now() - 1500);
      napkinAutoSubmitTimer = setTimeout(() => submitNapkinNow(true), msUntilAuto);
    }
    return;
  }

  if (n.phase === "draw" && mySub) {
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:24px; text-align:center;">
        <div style="font-size:2.6rem;">✅</div>
        <div class="pixel-font" style="color:var(--neon-green); font-size:0.9rem; margin:10px 0;">NAPKIN LOCKED IN!</div>
        <p style="color:var(--text-dim);">Waiting for everyone else to finish drawing...</p>
      </div>
    `;
    return;
  }

  if (n.phase === "pitch") {
    const curPid = n.pitchOrder[n.currentPitchIndex];
    const isMe = curPid === playerId;
    const presenter = state.players[curPid];
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:24px; text-align:center;">
        <div style="font-size:2.8rem;">${isMe ? "🎤" : "👀"}</div>
        <div class="pixel-font" style="color:var(--neon-gold); font-size:0.95rem; margin:12px 0;">
          ${isMe ? "IT'S YOUR TURN TO PITCH!" : `WATCH ${esc(presenter?.name || "THE TV")}!`}
        </div>
        <p style="color:var(--text-dim);">
          ${isMe ? "Sell your invention to the family! Tap below when you're done pitching." : "Listen to the pitch on the TV — you'll invest your Party Bucks next!"}
        </p>
        ${isMe || me.isVip ? `<button id="btnDonePitch" class="btn btn-gold btn-lg" style="width:100%;">Next Pitch ▶</button>` : ""}
      </div>
    `;
    document.getElementById("btnDonePitch")?.addEventListener("click", () => {
      send({ type: "napkin_next_pitch" });
    });
    return;
  }

  if (n.phase === "vote") {
    const alreadyVoted = Boolean(n.votes[playerId]);
    const subs = Object.values(n.submissions);
    const choices = subs.length > 1 ? subs.filter((s) => s.playerId !== playerId) : subs;

    if (alreadyVoted) {
      app.innerHTML = `
        ${renderPlayerHeader(me)}
        <div class="arcade-panel" style="padding:24px; text-align:center;">
          <div style="font-size:2.6rem;">💰</div>
          <div class="pixel-font" style="color:var(--neon-gold); font-size:0.9rem; margin:10px 0;">INVESTED!</div>
          <p style="color:var(--text-dim);">Waiting for other investors...</p>
        </div>
      `;
      return;
    }

    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:16px;">
        <div class="pixel-font" style="color:var(--neon-gold); font-size:0.8rem; text-align:center; margin-bottom:12px;">
          💰 TAP YOUR FAVORITE INVENTION!
        </div>
        <div style="display:flex; flex-direction:column; gap:10px;">
          ${choices
            .map((s) => {
              const creator = state.players[s.playerId];
              return `
                <button class="btn btn-ghost" data-vote="${s.playerId}" style="justify-content:flex-start; text-align:left; padding:10px 12px;">
                  ${s.imageData ? `<img src="${s.imageData}" style="width:64px;height:46px;object-fit:cover;border-radius:6px;background:#fefce8;" />` : "🖍️"}
                  <div>
                    <div style="font-weight:700; font-size:1.05rem;">${esc(s.title)}</div>
                    <div style="font-size:0.82rem; color:var(--text-dim);">by ${esc(creator?.name || "Inventor")}</div>
                  </div>
                </button>
              `;
            })
            .join("")}
        </div>
      </div>
    `;

    document.querySelectorAll("[data-vote]").forEach((btn) => {
      btn.addEventListener("click", () => {
        arcadeAudio.play("lock");
        send({ type: "napkin_vote", targetPlayerId: btn.dataset.vote });
      });
    });
    return;
  }

  app.innerHTML = `
    ${renderPlayerHeader(me)}
    <div class="arcade-panel" style="padding:24px; text-align:center;">
      <div style="font-size:2.8rem;">🏆</div>
      <div class="pixel-font" style="color:var(--neon-gold); font-size:0.95rem; margin:10px 0;">CHECK THE TV!</div>
      ${
        me.isVip
          ? `<button data-next-party-game class="btn btn-gold btn-lg" style="width:100%; margin-top:10px;">▶️ Next Game!</button>
             <button id="btnNextNapkin" class="btn btn-green" style="width:100%; margin-top:8px;">Play Round ${n.round + 1} 🖍️</button>
             <button id="btnLobbyVip" class="btn btn-ghost" style="width:100%; margin-top:8px;">🏠 Menu</button>`
          : ""
      }
    </div>
  `;
  document.getElementById("btnNextNapkin")?.addEventListener("click", () => send({ type: "napkin_next_pitch" }));
  document.getElementById("btnLobbyVip")?.addEventListener("click", () => send({ type: "return_lobby" }));
}

const stampImgCache = new Map();
let activeFaceStamp = "";

function getStampImage(src, onLoad) {
  if (stampImgCache.has(src)) return stampImgCache.get(src);
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => { if (onLoad) onLoad(); };
  img.src = src;
  stampImgCache.set(src, img);
  return img;
}

function renderFaceStampRow(me) {
  const players = Object.values(state?.players || {});
  const ordered = me ? [me, ...players.filter((p) => p.id !== me.id)] : players;
  const stamps = [
    { src: "/avatars/carl_sold.png", label: "Carl SOLD", cutout: true },
    { src: "/avatars/carl_grumpy.webp", label: "Crazy Carl", cutout: false },
  ];
  for (const p of ordered.slice(0, 6)) {
    if (p.avatar) stamps.push({ src: p.avatar, label: p.name, cutout: false });
  }
  return `
    <div class="face-stamp-row" title="Tap a face to stamp onto your drawing!">
      <span style="font-size:0.7rem; color:var(--text-dim); font-weight:700; flex-shrink:0;">STAMPS:</span>
      ${stamps
        .map(
          (st) =>
            `<button class="face-stamp-btn" data-face-stamp="${esc(st.src)}" data-cutout="${st.cutout ? "1" : "0"}" title="Stamp ${esc(st.label)}"><img src="${esc(st.src)}" alt="${esc(st.label)}" /></button>`
        )
        .join("")}
    </div>
  `;
}

function setupNapkinCanvas(world, myProblem = "") {
  activeFaceStamp = "";
  const canvas = document.getElementById("napkinCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const bg = world?.canvasBg || "#fefce8";
  const tpl = world?.canvasTemplate || "none";

  function drawTemplate() {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (tpl === "grid" || tpl === "quantum") {
      ctx.strokeStyle = world?.canvasGrid || "rgba(147,197,253,0.22)";
      ctx.lineWidth = 1;
      for (let x = 0; x <= canvas.width; x += 30) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      for (let y = 0; y <= canvas.height; y += 30) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }
    } else if (tpl === "cake") {
      // Cute 2-tier frosted blank cake silhouette ready to decorate!
      ctx.fillStyle = "#ffe4e6";
      ctx.strokeStyle = "#f472b6";
      ctx.lineWidth = 4;
      // Cake stand
      ctx.fillStyle = "#fbcfe8";
      ctx.fillRect(140, 340, 320, 18);
      ctx.fillRect(275, 358, 50, 26);
      // Bottom tier
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(175, 225, 250, 115);
      ctx.strokeRect(175, 225, 250, 115);
      // Top tier
      ctx.fillRect(220, 130, 160, 95);
      ctx.strokeRect(220, 130, 160, 95);
    } else if (tpl === "pinkframe") {
      ctx.strokeStyle = "#f472b6";
      ctx.lineWidth = 10;
      ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 3;
      ctx.strokeRect(26, 26, canvas.width - 52, canvas.height - 52);
    } else if (tpl === "billboard") {
      ctx.strokeStyle = "#7c3aed";
      ctx.lineWidth = 8;
      ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);
    } else if (tpl === "tattoo") {
      // Illustrated skin-tone silhouette matching the assigned body part (ARM, LEG, STOMACH, or FACE)
      const pLower = (myProblem || "").toLowerCase();
      ctx.fillStyle = "#f5d0b5";
      ctx.strokeStyle = "#7c2d12";
      ctx.lineWidth = 6;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";

      if (pLower.includes("face")) {
        // Bold friendly face silhouette with subtle eyes/nose/mouth guides
        ctx.beginPath();
        ctx.ellipse(300, 205, 130, 155, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Ears
        ctx.beginPath();
        ctx.ellipse(166, 205, 18, 34, 0, 0, Math.PI * 2);
        ctx.ellipse(434, 205, 18, 34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Subtle facial landmarks so players can ink forehead/cheeks cleanly
        ctx.strokeStyle = "rgba(124, 45, 18, 0.35)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(250, 185, 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(350, 185, 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(300, 195);
        ctx.lineTo(294, 232);
        ctx.lineTo(308, 234);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(300, 268, 34, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      } else if (pLower.includes("stomach")) {
        // Torso / stomach silhouette with belly button
        ctx.beginPath();
        ctx.moveTo(155, 40);
        ctx.quadraticCurveTo(135, 200, 165, 365);
        ctx.lineTo(435, 365);
        ctx.quadraticCurveTo(465, 200, 445, 40);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Belly button
        ctx.strokeStyle = "rgba(124, 45, 18, 0.45)";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(300, 275, 11, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pLower.includes("leg")) {
        // Leg / calf silhouette with knee & sock line
        ctx.beginPath();
        ctx.moveTo(215, 24);
        ctx.quadraticCurveTo(185, 175, 225, 345);
        ctx.lineTo(225, 378);
        ctx.lineTo(395, 378);
        ctx.quadraticCurveTo(400, 340, 345, 325);
        ctx.quadraticCurveTo(385, 180, 375, 24);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Subtle knee line
        ctx.strokeStyle = "rgba(124, 45, 18, 0.32)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(295, 115, 36, 0.2 * Math.PI, 0.8 * Math.PI);
        ctx.stroke();
      } else {
        // Flexed bicep / forearm sleeve silhouette (default ARM)
        ctx.beginPath();
        ctx.moveTo(70, 125);
        ctx.quadraticCurveTo(235, 65, 355, 125);
        ctx.quadraticCurveTo(475, 125, 535, 155);
        ctx.lineTo(535, 255);
        ctx.quadraticCurveTo(455, 275, 355, 265);
        ctx.quadraticCurveTo(230, 315, 70, 265);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  function redraw() {
    drawTemplate();
    for (const item of canvasHistory) {
      if (item.type === "stroke") {
        if (item.points.length === 1) {
          ctx.fillStyle = item.color === "rainbow" ? "#ec4899" : item.color;
          ctx.beginPath();
          ctx.arc(item.points[0].x, item.points[0].y, item.size / 2, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }
        if (item.points.length < 2) continue;
        ctx.lineWidth = item.size;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        if (item.color === "rainbow") {
          for (let i = 1; i < item.points.length; i++) {
            const hue = (i * 14) % 360;
            ctx.strokeStyle = `hsl(${hue}, 95%, 58%)`;
            ctx.beginPath();
            ctx.moveTo(item.points[i - 1].x, item.points[i - 1].y);
            ctx.lineTo(item.points[i].x, item.points[i].y);
            ctx.stroke();
            if (i % 7 === 0) {
              ctx.fillStyle = "#ffffff";
              ctx.font = "14px sans-serif";
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillText("✦", item.points[i].x + (i % 2 ? 7 : -7), item.points[i].y - 7);
            }
          }
        } else {
          ctx.strokeStyle = item.color;
          ctx.beginPath();
          ctx.moveTo(item.points[0].x, item.points[0].y);
          for (let i = 1; i < item.points.length; i++) {
            ctx.lineTo(item.points[i].x, item.points[i].y);
          }
          ctx.stroke();
        }
      } else if (item.type === "sticker") {
        ctx.font = `${item.size || 46}px serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(item.emoji, item.x, item.y);
      } else if (item.type === "img_sticker") {
        const img = getStampImage(item.src, redraw);
        if (img.complete && img.naturalWidth > 0) {
          const sz = item.size || 68;
          ctx.save();
          if (item.cutout) {
            ctx.drawImage(img, item.x - sz / 2, item.y - sz / 2, sz, sz);
          } else {
            ctx.beginPath();
            ctx.arc(item.x, item.y, sz / 2, 0, Math.PI * 2);
            ctx.closePath();
            ctx.clip();
            ctx.drawImage(img, item.x - sz / 2, item.y - sz / 2, sz, sz);
            ctx.restore();
            ctx.save();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(item.x, item.y, sz / 2, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }
      }
    }
  }

  function getPt(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function drawLiveSegment(prevPt, nextPt, color, size, idx) {
    ctx.lineWidth = size;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (color === "rainbow") {
      const hue = (idx * 14) % 360;
      ctx.strokeStyle = `hsl(${hue}, 95%, 58%)`;
      ctx.beginPath();
      ctx.moveTo(prevPt.x, prevPt.y);
      ctx.lineTo(nextPt.x, nextPt.y);
      ctx.stroke();
      if (idx % 7 === 0) {
        ctx.fillStyle = "#ffffff";
        ctx.font = "14px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("✦", nextPt.x + (idx % 2 ? 7 : -7), nextPt.y - 7);
      }
    } else {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(prevPt.x, prevPt.y);
      ctx.lineTo(nextPt.x, nextPt.y);
      ctx.stroke();
    }
  }

  redraw();

  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const pt = getPt(e);
    if (activeFaceStamp) {
      const isCutout = activeFaceStamp.endsWith(".png");
      const isBig = brushSize > 7;
      canvasHistory.push({
        type: "img_sticker",
        src: activeFaceStamp,
        cutout: isCutout,
        size: isCutout ? (isBig ? 124 : 82) : (isBig ? 104 : 66),
        x: pt.x,
        y: pt.y,
      });
      arcadeAudio.play("blip");
      redraw();
      return;
    }
    if (activeSticker) {
      const sz = brushSize > 7 ? 78 : 46;
      canvasHistory.push({ type: "sticker", emoji: activeSticker, size: sz, x: pt.x, y: pt.y });
      arcadeAudio.play("blip");
      ctx.font = `${sz}px serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(activeSticker, pt.x, pt.y);
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    currentStroke = { type: "stroke", color: activeColor, size: brushSize, points: [pt] };
    canvasHistory.push(currentStroke);
    ctx.fillStyle = activeColor === "rainbow" ? "#ec4899" : activeColor;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, brushSize / 2, 0, Math.PI * 2);
    ctx.fill();
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!currentStroke) return;
    e.preventDefault();
    const nextPt = getPt(e);
    const prevPt = currentStroke.points[currentStroke.points.length - 1];
    // Skip micro-jitter (< 1.5px) for cleaner lines & smaller history
    if (Math.hypot(nextPt.x - prevPt.x, nextPt.y - prevPt.y) < 1.5) return;
    currentStroke.points.push(nextPt);
    drawLiveSegment(prevPt, nextPt, currentStroke.color, currentStroke.size, currentStroke.points.length - 1);
  });

  const endStroke = () => {
    currentStroke = null;
  };
  canvas.addEventListener("pointerup", endStroke);
  canvas.addEventListener("pointercancel", endStroke);

  const hintEl = document.getElementById("stickerHint");
  document.querySelectorAll("[data-sticker]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeSticker = btn.dataset.sticker;
      activeFaceStamp = "";
      document.querySelectorAll("[data-sticker]").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll("[data-face-stamp]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      if (hintEl) {
        hintEl.textContent = activeSticker
          ? `Tap anywhere on the canvas to stamp ${activeSticker}!`
          : "✏️ Draw mode active — drag your finger on the canvas!";
      }
    });
  });

  document.querySelectorAll("[data-face-stamp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeFaceStamp = btn.dataset.faceStamp;
      activeSticker = "";
      getStampImage(activeFaceStamp);
      document.querySelectorAll("[data-sticker]").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll("[data-face-stamp]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
    });
  });

  document.querySelectorAll("[data-color]").forEach((dot) => {
    dot.addEventListener("click", () => {
      activeColor = dot.dataset.color;
      activeSticker = "";
      activeFaceStamp = "";
      document.querySelectorAll("[data-sticker]").forEach((b) => b.classList.toggle("active", b.dataset.sticker === ""));
      document.querySelectorAll("[data-face-stamp]").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll("[data-color]").forEach((d) => d.classList.remove("active"));
      dot.classList.add("active");
      if (hintEl) hintEl.textContent = "✏️ Draw mode active — drag your finger on the canvas!";
    });
  });

  document.getElementById("btnBrush")?.addEventListener("click", (e) => {
    brushSize = brushSize <= 7 ? 14 : 5;
    e.currentTarget.textContent = brushSize <= 7 ? "✏️ M" : "✏️ L";
  });

  document.getElementById("btnUndo")?.addEventListener("click", () => {
    canvasHistory.pop();
    redraw();
  });

  document.getElementById("btnClear")?.addEventListener("click", () => {
    canvasHistory = [];
    redraw();
  });
}

function renderPhoneTrivia(me) {
  const t = state.trivia;
  const q = t.questions[t.questionIndex];
  const myAns = t.answers[playerId];

  if (t.phase === "question" && !myAns) {
    const letters = ["A", "B", "C", "D"];
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:16px;">
        <div class="pixel-font" style="color:var(--neon-cyan); font-size:0.75rem; margin-bottom:8px;">
          QUESTION ${t.questionIndex + 1} OF ${t.totalQuestions}
        </div>
        <div style="font-size:1.15rem; font-weight:700; margin-bottom:14px;">${esc(q.question)}</div>
        <div class="phone-trivia-grid">
          ${q.choices
            .map(
              (c, idx) => `
            <button class="phone-trivia-btn tc-${idx}" data-choice="${idx}">
              <span style="font-size:1.8rem;">${c.emoji}</span>
              <span><strong>${letters[idx]}.</strong> ${esc(c.label)}</span>
            </button>
          `
            )
            .join("")}
        </div>
      </div>
    `;
    document.querySelectorAll("[data-choice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        arcadeAudio.play("lock");
        send({ type: "trivia_answer", choiceIndex: Number(btn.dataset.choice) });
      });
    });
    return;
  }

  if (t.phase === "question" && myAns) {
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:26px; text-align:center;">
        <div style="font-size:2.8rem;">🔒</div>
        <div class="pixel-font" style="color:var(--neon-green); font-size:0.9rem; margin:12px 0;">
          ${formatOrdinal(myAns.order || 1)} TO ANSWER!
        </div>
        <p style="color:var(--text-dim);">Faster right answers earn more points — watch the TV!</p>
      </div>
    `;
    return;
  }

  const pts = t.lastPoints[playerId] || 0;
  const rank = t.lastRanks?.[playerId];
  const stuckInHemet = t.escapeCarl && t.phase === "final" && Boolean(t.soldPlayers?.[playerId]);
  app.innerHTML = `
    ${renderPlayerHeader(me)}
    <div class="arcade-panel" style="padding:22px; text-align:center;">
      ${
        stuckInHemet
          ? `<img class="pixel-img" src="/art/carl_hemet.webp" alt="Welcome to Hemet" style="width:100%; border-radius:12px; border:3px solid #dc2626; margin-bottom:10px;" />`
          : `<div style="font-size:2.8rem;">${t.phase === "final" ? "🏆" : pts > 0 ? "🎉" : "😅"}</div>`
      }
      <div class="pixel-font" style="color:${stuckInHemet ? "#f87171" : "var(--neon-gold)"}; font-size:0.9rem; margin:10px 0;">
        ${
          stuckInHemet
            ? "STUCK IN HEMET WITH CARL! 🌵"
            : t.phase === "final"
            ? t.escapeCarl
              ? "YOU ESCAPED HEMET! 🏆"
              : "TRIVIA COMPLETE!"
            : pts > 0
            ? `${formatOrdinal(rank || 1)} • +${pts} PTS!`
            : "NICE TRY!"
        }
      </div>
      ${
        me.isVip
          ? `${t.phase === "final" ? `<button data-next-party-game class="btn btn-gold btn-lg" style="width:100%; margin-top:10px;">▶️ Next Game!</button>` : ""}
             <button id="btnVipTriviaNext" class="btn ${t.phase === "final" ? "btn-cyan" : "btn-gold btn-lg"}" style="width:100%; margin-top:${t.phase === "final" ? "8px" : "10px"};">
              ${t.phase === "final" ? "Play Again ⚡" : "Next ▶"}
            </button>
            ${t.phase === "final" ? `<button id="btnLobbyVip" class="btn btn-ghost" style="width:100%; margin-top:8px;">🏠 Menu</button>` : ""}`
          : `<p style="color:var(--text-dim);">Watch the TV for the next round!</p>`
      }
    </div>
  `;
  document.getElementById("btnVipTriviaNext")?.addEventListener("click", () => send({ type: "trivia_next" }));
  document.getElementById("btnLobbyVip")?.addEventListener("click", () => send({ type: "return_lobby" }));
}

function renderPhoneBlankout(me) {
  const b = state.blankout;

  if (b.phase === "write") {
    const myMu = b.matchups.find((m) => m.playerIds.includes(playerId) && !m.answers[playerId]);
    if (!myMu) {
      app.innerHTML = `
        ${renderPlayerHeader(me)}
        <div class="arcade-panel" style="padding:26px; text-align:center;">
          <div style="font-size:2.8rem;">✅</div>
          <div class="pixel-font" style="color:var(--neon-green); font-size:0.9rem; margin:12px 0;">ANSWER SENT!</div>
          <p style="color:var(--text-dim);">Waiting for everyone else to finish...</p>
        </div>
      `;
      return;
    }

    const chips = [];
    for (let i = 0; i < 4; i++) {
      chips.push(helpers.kidAnswers[(kidChipOffset + i) % helpers.kidAnswers.length]);
    }

    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:16px; display:flex; flex-direction:column; gap:12px;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
          <span class="pixel-font" style="color:var(--neon-gold); font-size:0.74rem;">FILL IN THE BLANK</span>
          <span id="phoneBlankTimer" class="pixel-font" style="color:var(--neon-gold); font-size:0.74rem;">⏱</span>
        </div>
        <div style="font-size:1.2rem; font-weight:700;">${esc(myMu.prompt)}</div>

        <input id="blankInput" class="input-arcade" maxlength="68" placeholder="Type your funny answer..." />
        <button id="btnSubmitBlank" class="btn btn-green btn-lg" style="width:100%;">SEND ANSWER! 💬</button>

        <div style="display:flex; align-items:center; justify-content:space-between; margin-top:4px;">
          <span style="font-size:0.9rem; color:var(--text-dim);">✨ Kid Helper (1-tap answers)</span>
          <button id="btnToggleKid" class="btn btn-ghost btn-sm">${me.kidHelper ? "Hide" : "Show"}</button>
        </div>

        ${
          me.kidHelper
            ? `
          <div class="kid-chip-grid">
            ${chips.map((c) => `<button class="kid-chip" data-chip="${esc(c)}">${esc(c)}</button>`).join("")}
          </div>
          <button id="btnShuffleChips" class="btn btn-pink btn-sm">🎲 More Silly Ideas</button>
        `
            : ""
        }
      </div>
    `;

    const submitBlank = (isAuto = false) => {
      if (phoneSubmitLock) return;
      const text = document.getElementById("blankInput")?.value.trim() || "";
      if (!text) return;
      phoneSubmitLock = true;
      clearPhoneAutoSubmit();
      if (!isAuto) arcadeAudio.play("lock");
      send({ type: "blankout_submit", matchupId: myMu.id, text });
    };
    document.getElementById("btnSubmitBlank").addEventListener("click", () => submitBlank(false));
    document.getElementById("blankInput")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") submitBlank(false);
    });
    schedulePhoneAutoSubmit(b.deadline, () => submitBlank(true));
    mountPhoneCountdown("phoneBlankTimer", b.deadline);

    document.querySelectorAll("[data-chip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        arcadeAudio.play("lock");
        send({ type: "blankout_submit", matchupId: myMu.id, text: btn.dataset.chip });
      });
    });

    document.getElementById("btnToggleKid")?.addEventListener("click", () => {
      send({ type: "toggle_kid_helper" });
    });

    document.getElementById("btnShuffleChips")?.addEventListener("click", () => {
      kidChipOffset = (kidChipOffset + 4) % helpers.kidAnswers.length;
      renderIfNeeded();
    });
    return;
  }

  if (b.phase === "vote") {
    const mu = b.matchups[b.currentMatchupIndex];
    const allIds = Object.keys(state.players);
    const nonContenders = allIds.filter((id) => !mu.playerIds.includes(id));
    const canVote = nonContenders.length === 0 || !mu.playerIds.includes(playerId);
    const alreadyVoted = Boolean(mu.votes[playerId]);

    if (!canVote) {
      app.innerHTML = `
        ${renderPlayerHeader(me)}
        <div class="arcade-panel" style="padding:26px; text-align:center;">
          <div style="font-size:2.8rem;">🤞</div>
          <div class="pixel-font" style="color:var(--neon-cyan); font-size:0.9rem; margin:12px 0;">YOU'RE IN THIS MATCHUP!</div>
          <p style="color:var(--text-dim);">Everyone else is voting on the TV right now!</p>
        </div>
      `;
      return;
    }

    if (alreadyVoted) {
      app.innerHTML = `
        ${renderPlayerHeader(me)}
        <div class="arcade-panel" style="padding:26px; text-align:center;">
          <div style="font-size:2.8rem;">🗳️</div>
          <div class="pixel-font" style="color:var(--neon-green); font-size:0.9rem; margin:12px 0;">VOTE COUNTED!</div>
          <p style="color:var(--text-dim);">Look at the TV!</p>
        </div>
      `;
      return;
    }

    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:16px; display:flex; flex-direction:column; gap:12px;">
        <div class="pixel-font" style="color:var(--neon-gold); font-size:0.75rem; text-align:center;">
          TAP THE FUNNIEST ANSWER!
        </div>
        <div style="font-size:1.05rem; text-align:center; color:var(--text-dim);">${esc(mu.prompt)}</div>
        ${mu.playerIds
          .map(
            (pid, idx) => `
          <button class="btn ${idx === 0 ? "btn-cyan" : "btn-pink"} btn-lg" data-bvote="${pid}" style="width:100%; white-space:normal;">
            "${esc(mu.answers[pid] || "...")}"
          </button>
        `
          )
          .join("")}
      </div>
    `;

    document.querySelectorAll("[data-bvote]").forEach((btn) => {
      btn.addEventListener("click", () => {
        arcadeAudio.play("lock");
        send({ type: "blankout_vote", targetPlayerId: btn.dataset.bvote });
      });
    });
    return;
  }

  app.innerHTML = `
    ${renderPlayerHeader(me)}
    <div class="arcade-panel" style="padding:26px; text-align:center;">
      <div style="font-size:2.8rem;">${b.phase === "final" ? "🏆" : "😂"}</div>
      <div class="pixel-font" style="color:var(--neon-gold); font-size:0.95rem; margin:12px 0;">CHECK THE TV!</div>
      ${
        me.isVip
          ? `${b.phase === "final" ? `<button data-next-party-game class="btn btn-gold btn-lg" style="width:100%; margin-top:10px;">▶️ Next Game!</button>` : ""}
             <button id="btnVipBlankNext" class="btn ${b.phase === "final" ? "btn-cyan" : "btn-gold btn-lg"}" style="width:100%; margin-top:${b.phase === "final" ? "8px" : "10px"};">
              ${b.phase === "final" ? "Play Next Round 💬" : "Next ▶"}
            </button>
            ${b.phase === "final" ? `<button id="btnLobbyVip" class="btn btn-ghost" style="width:100%; margin-top:8px;">🏠 Menu</button>` : ""}`
          : ""
      }
    </div>
  `;
  document.getElementById("btnVipBlankNext")?.addEventListener("click", () => send({ type: "blankout_next" }));
  document.getElementById("btnLobbyVip")?.addEventListener("click", () => send({ type: "return_lobby" }));
}

// ---- ARCADE GAUNTLET PHONE MINI-GAMES ----
function renderPhoneGauntlet(me) {
  const g = state.gauntlet;
  const current = g.games[g.roundIndex];
  const myRes = g.results[playerId];

  if (g.phase === "play" && !myRes) {
    if (current === "blind_timer") {
      renderBlindTimer(me);
      return;
    }
    if (current === "tap_frenzy") {
      renderTapFrenzy(me, false);
      return;
    }
    if (current === "present_catch") {
      renderTapFrenzy(me, true);
      return;
    }
    if (current === "rocket_mash") {
      renderRocketMash(me);
      return;
    }
    if (current === "color_trap") {
      renderColorTrap(me);
      return;
    }
    renderReflexFlash(me);
    return;
  }

  if (g.phase === "play" && myRes) {
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:26px; text-align:center;">
        <div style="font-size:2.8rem;">🎯</div>
        <div class="pixel-font" style="color:var(--neon-green); font-size:0.9rem; margin:10px 0;">LOCKED IN!</div>
        <div style="font-size:1.35rem; font-weight:700; color:var(--neon-gold);">${esc(myRes.label)}</div>
        <p style="color:var(--text-dim);">Waiting for everyone else...</p>
      </div>
    `;
    return;
  }

  const pts = g.lastPoints[playerId] || 0;
  app.innerHTML = `
    ${renderPlayerHeader(me)}
    <div class="arcade-panel" style="padding:26px; text-align:center;">
      <div style="font-size:2.8rem;">${g.phase === "final" ? "🏆" : "⚡"}</div>
      <div class="pixel-font" style="color:var(--neon-gold); font-size:0.95rem; margin:10px 0;">
        ${g.phase === "final" ? "GAUNTLET COMPLETE!" : `+${pts} POINTS!`}
      </div>
      ${myRes ? `<div style="color:var(--neon-cyan); font-weight:700;">Your result: ${esc(myRes.label)}</div>` : ""}
      ${
        me.isVip
          ? `${g.phase === "final" ? `<button data-next-party-game class="btn btn-gold btn-lg" style="width:100%; margin-top:14px;">▶️ Next Game!</button>` : ""}
             <button id="btnVipGauntletNext" class="btn ${g.phase === "final" ? "btn-green" : "btn-gold btn-lg"}" style="width:100%; margin-top:${g.phase === "final" ? "8px" : "14px"};">
              ${g.phase === "final" ? "Play Again ⚡" : "Next ▶"}
            </button>
            ${g.phase === "final" ? `<button id="btnLobbyVip" class="btn btn-ghost" style="width:100%; margin-top:8px;">🏠 Menu</button>` : ""}`
          : `<p style="color:var(--text-dim);">Watch the TV for the scoreboard!</p>`
      }
    </div>
  `;
  document.getElementById("btnVipGauntletNext")?.addEventListener("click", () => send({ type: "gauntlet_next" }));
  document.getElementById("btnLobbyVip")?.addEventListener("click", () => send({ type: "return_lobby" }));
}

function renderBlindTimer(me) {
  app.innerHTML = `
    ${renderPlayerHeader(me)}
    <div class="arcade-panel" style="padding:20px; text-align:center;">
      <div class="pixel-font" style="color:var(--neon-cyan); font-size:0.85rem;">⏱️ BLIND TIMER</div>
      <p style="color:var(--text-dim); margin:8px 0;">
        Tap <strong>START</strong>, then count to <strong>5.00 seconds</strong> in your head after the clock hides!
      </p>
      <div id="blindClock" class="blind-timer-display">0.00s</div>
      <button id="btnBlindAction" class="btn btn-green btn-lg" style="width:100%; padding:22px; font-size:1.35rem;">
        START CLOCK ▶
      </button>
    </div>
  `;

  let startedAt = 0;
  let rafId = null;
  let stopped = false;

  const btn = document.getElementById("btnBlindAction");
  const clockEl = document.getElementById("blindClock");

  function tick() {
    if (stopped) return;
    const elapsed = performance.now() - startedAt;
    if (elapsed < 1500) {
      clockEl.textContent = `${(elapsed / 1000).toFixed(2)}s`;
    } else {
      clockEl.textContent = "?.??s";
      clockEl.style.color = "var(--neon-pink)";
    }
    rafId = requestAnimationFrame(tick);
  }

  miniGameCleanups.push(() => {
    stopped = true;
    if (rafId) cancelAnimationFrame(rafId);
  });

  btn.addEventListener("click", () => {
    if (!startedAt) {
      arcadeAudio.play("start");
      startedAt = performance.now();
      btn.textContent = "STOP AT 5.00s! 🛑";
      btn.className = "btn btn-pink btn-lg";
      btn.style.width = "100%";
      btn.style.padding = "22px";
      btn.style.fontSize = "1.35rem";
      tick();
    } else if (!stopped) {
      stopped = true;
      if (rafId) cancelAnimationFrame(rafId);
      const elapsedMs = Math.round(performance.now() - startedAt);
      const secs = (elapsedMs / 1000).toFixed(2);
      const diff = (Math.abs(elapsedMs - 5000) / 1000).toFixed(2);
      arcadeAudio.play("lock");
      send({
        type: "gauntlet_submit",
        value: elapsedMs,
        label: `${secs}s (${diff}s off)`,
      });
    }
  });
}

function renderTapFrenzy(me, holidayMode = false) {
  const title = holidayMode ? "🎁 CATCH THE PRESENTS" : "🕷️ SPIDER TAP FRENZY";
  const help = holidayMode
    ? "Tap <strong>🎁 (+2)</strong> &amp; <strong>⭐ (+4)</strong> — Dodge <strong>🪨 (-2)</strong>!"
    : "Tap <strong>🕷️ (+1)</strong> &amp; <strong>✨🕷️ (+3)</strong> — Avoid <strong>🍪 (-2)</strong>!";

  app.innerHTML = `
    ${renderPlayerHeader(me)}
    <div class="arcade-panel" style="padding:16px; text-align:center;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
        <span class="pixel-font" style="color:var(--neon-pink); font-size:0.72rem;">${title}</span>
        <span id="frenzyTime" class="pixel-font" style="color:var(--neon-gold); font-size:0.8rem;">12s</span>
      </div>
      <div style="font-size:0.95rem; color:var(--text-dim); margin-bottom:6px;">${help}</div>
      <div class="pixel-font" style="color:var(--neon-green); font-size:1.1rem; margin-bottom:8px;">
        SCORE: <span id="frenzyScore">0</span>
      </div>
      <div id="frenzyGrid" class="frenzy-grid">
        ${Array.from({ length: 9 })
          .map((_, i) => `<button class="frenzy-cell" data-cell="${i}"></button>`)
          .join("")}
      </div>
    </div>
  `;

  let score = 0;
  let timeLeft = 12;
  let started = false;
  let finished = false;
  let waveInt = null;
  let timerInt = null;
  const cells = Array.from(document.querySelectorAll("[data-cell]"));
  const stateCells = Array(9).fill("empty");

  function renderCells() {
    cells.forEach((btn, idx) => {
      const kind = stateCells[idx];
      btn.className = `frenzy-cell ${kind !== "empty" ? kind : ""}`;
      if (holidayMode) {
        btn.textContent = kind === "spider" ? "🎁" : kind === "gold" ? "⭐" : kind === "cookie" ? "🪨" : "";
      } else {
        btn.textContent = kind === "spider" ? "🕷️" : kind === "gold" ? "✨🕷️" : kind === "cookie" ? "🍪" : "";
      }
    });
  }

  function spawnWave() {
    if (finished || !started) return;
    stateCells.fill("empty");
    const slots = [0, 1, 2, 3, 4, 5, 6, 7, 8].sort(() => Math.random() - 0.5).slice(0, 3);
    slots.forEach((slot) => {
      const r = Math.random();
      stateCells[slot] = r < 0.52 ? "spider" : r < 0.72 ? "gold" : "cookie";
    });
    renderCells();
  }

  cells.forEach((btn, idx) => {
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (finished || !started) return;
      const kind = stateCells[idx];
      if (kind === "empty") return;
      if (kind === "spider") {
        score += holidayMode ? 2 : 1;
        arcadeAudio.play("blip");
      } else if (kind === "gold") {
        score += holidayMode ? 4 : 3;
        arcadeAudio.play("select");
      } else if (kind === "cookie") {
        score = Math.max(0, score - 2);
        arcadeAudio.play("back");
      }
      stateCells[idx] = "empty";
      document.getElementById("frenzyScore").textContent = String(score);
      renderCells();
    });
  });

  // Brief 2-second GET READY countdown so nobody misses the start while looking at the TV!
  const tElInit = document.getElementById("frenzyTime");
  if (tElInit) tElInit.textContent = "READY...";
  const readyTimeout = setTimeout(() => {
    if (finished) return;
    started = true;
    arcadeAudio.play("start");
    if (tElInit) tElInit.textContent = "12s";
    spawnWave();
    waveInt = setInterval(spawnWave, 850);
    timerInt = setInterval(() => {
      timeLeft -= 1;
      const tEl = document.getElementById("frenzyTime");
      if (tEl) tEl.textContent = `${Math.max(0, timeLeft)}s`;
      if (timeLeft <= 0 && !finished) {
        finished = true;
        clearInterval(waveInt);
        clearInterval(timerInt);
        arcadeAudio.play("lock");
        send({
          type: "gauntlet_submit",
          value: score,
          label: holidayMode ? `${score} gift pts 🎁` : `${score} spider pts 🕷️`,
        });
      }
    }, 1000);
  }, 1800);

  miniGameCleanups.push(() => {
    finished = true;
    clearTimeout(readyTimeout);
    if (waveInt) clearInterval(waveInt);
    if (timerInt) clearInterval(timerInt);
  });
}

function renderRocketMash(me) {
  app.innerHTML = `
    ${renderPlayerHeader(me)}
    <div class="arcade-panel" style="padding:18px; text-align:center;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <span class="pixel-font" style="color:var(--neon-cyan); font-size:0.75rem;">🚀 QUANTUM ROCKET MASH</span>
        <span id="rocketTime" class="pixel-font" style="color:var(--neon-gold); font-size:0.85rem;">READY...</span>
      </div>
      <div class="pixel-font" style="font-size:1.5rem; color:var(--neon-green); margin:10px 0;">
        <span id="rocketAlt">0</span> FT
      </div>
      <button id="btnRocketMash" class="reflex-pad" style="background:linear-gradient(180deg,#7c3aed,#4f46e5); box-shadow:0 8px 0 #312e81; min-height:220px;">
        <span style="font-size:3.5rem;">🚀</span>
        <span id="rocketLabel">GET READY...</span>
      </button>
    </div>
  `;

  let taps = 0;
  let timeLeft = 8;
  let started = false;
  let finished = false;
  let tInt = null;

  document.getElementById("btnRocketMash").addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (finished || !started) return;
    taps += 1;
    document.getElementById("rocketAlt").textContent = String(taps * 250);
    if (taps % 3 === 0) arcadeAudio.play("blip");
  });

  const readyTimeout = setTimeout(() => {
    if (finished) return;
    started = true;
    arcadeAudio.play("start");
    const lbl = document.getElementById("rocketLabel");
    if (lbl) lbl.textContent = "TAP FAST!!";
    const tEl0 = document.getElementById("rocketTime");
    if (tEl0) tEl0.textContent = "8s";

    tInt = setInterval(() => {
      timeLeft -= 1;
      const tEl = document.getElementById("rocketTime");
      if (tEl) tEl.textContent = `${Math.max(0, timeLeft)}s`;
      if (timeLeft <= 0 && !finished) {
        finished = true;
        clearInterval(tInt);
        arcadeAudio.play("lock");
        send({
          type: "gauntlet_submit",
          value: taps,
          label: `${(taps * 250).toLocaleString()} ft (${taps} taps) 🚀`,
        });
      }
    }, 1000);
  }, 1800);

  miniGameCleanups.push(() => {
    finished = true;
    clearTimeout(readyTimeout);
    if (tInt) clearInterval(tInt);
  });
}

function renderColorTrap(me) {
  const palette = [
    { id: "red", name: "RED", hex: "#ef4444", emoji: "🔴" },
    { id: "blue", name: "BLUE", hex: "#3b82f6", emoji: "🔵" },
    { id: "green", name: "GREEN", hex: "#22c55e", emoji: "🟢" },
    { id: "yellow", name: "YELLOW", hex: "#facc15", emoji: "🟡" },
  ];

  app.innerHTML = `
    ${renderPlayerHeader(me)}
    <div class="arcade-panel" style="padding:16px; text-align:center;">
      <div class="pixel-font" style="color:var(--neon-gold); font-size:0.78rem; margin-bottom:6px;">
        🧠 COLOR TRAP!
      </div>
      <div style="font-size:0.9rem; color:var(--text-dim); margin-bottom:10px;">
        Tap the <strong>INK COLOR</strong> — NOT the word!
      </div>
      <div style="display:flex; justify-content:space-between; font-weight:800; margin-bottom:10px;">
        <span style="color:var(--neon-green);">Score: <span id="ctScore">0</span></span>
        <span style="color:var(--neon-gold);">⏱ <span id="ctTime">10s</span></span>
      </div>
      <div id="ctWord" class="pixel-font" style="font-size:2.4rem; padding:18px 8px; border-radius:14px; background:rgba(15,23,42,0.85); border:3px solid rgba(255,255,255,0.2); margin-bottom:12px;">
        READY...
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
        ${palette
          .map(
            (c) => `
          <button class="btn btn-lg" data-ct-pick="${c.id}" style="background:${c.hex}; color:${c.id === "yellow" ? "#0f172a" : "#fff"}; font-weight:800;">
            ${c.emoji} ${c.name}
          </button>
        `
          )
          .join("")}
      </div>
    </div>
  `;

  let score = 0;
  let timeLeft = 10;
  let finished = false;
  let targetInk = palette[0];

  const nextTrap = () => {
    const wordObj = palette[Math.floor(Math.random() * palette.length)];
    const mismatch = Math.random() < 0.82;
    const others = palette.filter((p) => p.id !== wordObj.id);
    targetInk = mismatch ? others[Math.floor(Math.random() * others.length)] : wordObj;
    const el = document.getElementById("ctWord");
    if (el) {
      el.textContent = wordObj.name;
      el.style.color = targetInk.hex;
    }
  };
  nextTrap();

  document.querySelectorAll("[data-ct-pick]").forEach((btn) => {
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (finished) return;
      if (btn.dataset.ctPick === targetInk.id) {
        score += 1;
        arcadeAudio.play("blip");
      } else {
        score = Math.max(0, score - 1);
        arcadeAudio.play("back");
      }
      const sEl = document.getElementById("ctScore");
      if (sEl) sEl.textContent = String(score);
      nextTrap();
    });
  });

  const tInt = setInterval(() => {
    timeLeft -= 1;
    const tEl = document.getElementById("ctTime");
    if (tEl) tEl.textContent = `${Math.max(0, timeLeft)}s`;
    if (timeLeft <= 0 && !finished) {
      finished = true;
      clearInterval(tInt);
      arcadeAudio.play("lock");
      send({
        type: "gauntlet_submit",
        value: score,
        label: `${score} right 🧠`,
      });
    }
  }, 1000);

  miniGameCleanups.push(() => {
    finished = true;
    clearInterval(tInt);
  });
}

function renderReflexFlash(me) {
  app.innerHTML = `
    ${renderPlayerHeader(me)}
    <div class="arcade-panel" style="padding:18px; text-align:center;">
      <div class="pixel-font" style="color:var(--neon-gold); font-size:0.85rem; margin-bottom:12px;">
        ⚡ REFLEX FLASH
      </div>
      <button id="reflexPad" class="reflex-pad reflex-wait">
        <span style="font-size:2.8rem;">🔴</span>
        <span>WAIT FOR GREEN...</span>
      </button>
    </div>
  `;

  let readyAt = 0;
  let done = false;
  const pad = document.getElementById("reflexPad");
  const delayMs = 2000 + Math.floor(Math.random() * 3200);

  const timeoutId = setTimeout(() => {
    if (done) return;
    readyAt = performance.now();
    pad.className = "reflex-pad reflex-go";
    pad.innerHTML = `<span style="font-size:3rem;">🟢</span><span>TAP NOW!!</span>`;
    arcadeAudio.play("gong");
  }, delayMs);

  miniGameCleanups.push(() => {
    done = true;
    clearTimeout(timeoutId);
  });

  pad.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (done) return;
    done = true;
    clearTimeout(timeoutId);
    if (!readyAt) {
      arcadeAudio.play("back");
      send({
        type: "gauntlet_submit",
        value: -1,
        label: "Too early! ❌",
      });
    } else {
      const ms = Math.round(performance.now() - readyAt);
      arcadeAudio.play("select");
      send({
        type: "gauntlet_submit",
        value: ms,
        label: `${ms} ms ⚡`,
      });
    }
  });
}

// ---- CHRISTMAS MOVIE CLIPS PHONE CONTROLLER ----
function renderPhoneXmasClips(me) {
  const x = state.xmasclips;
  const q = x.questions[x.questionIndex];
  const myAns = x.answers[playerId];

  if (x.phase === "question" && !myAns) {
    const letters = ["A", "B", "C", "D"];
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:16px;">
        <div class="pixel-font" style="color:var(--neon-gold); font-size:0.75rem; margin-bottom:8px;">
          🎄 CLIP ${x.questionIndex + 1} OF ${x.totalQuestions}
        </div>
        <div style="font-size:1.15rem; font-weight:700; margin-bottom:14px;">
          Watch the TV — which Christmas movie is it?
        </div>
        <div class="phone-trivia-grid">
          ${q.choices
            .map(
              (c, idx) => `
            <button class="phone-trivia-btn tc-${idx}" data-xchoice="${idx}">
              <span style="font-size:1.8rem;">${c.emoji}</span>
              <span><strong>${letters[idx]}.</strong> ${esc(c.label)}</span>
            </button>
          `
            )
            .join("")}
        </div>
      </div>
    `;
    document.querySelectorAll("[data-xchoice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        btn.style.borderColor = "#facc15";
        btn.style.transform = "scale(0.97)";
        arcadeAudio.play("lock");
        send({ type: "xmasclips_answer", choiceIndex: Number(btn.dataset.xchoice) });
      });
    });
    return;
  }

  if (x.phase === "question" && myAns) {
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:26px; text-align:center;">
        <div style="font-size:2.8rem;">🎄</div>
        <div class="pixel-font" style="color:var(--neon-green); font-size:0.9rem; margin:12px 0;">
          ${formatOrdinal(myAns.order || 1)} TO ANSWER!
        </div>
        <p style="color:var(--text-dim);">Faster right answers score bigger — watch the TV!</p>
      </div>
    `;
    return;
  }

  const pts = x.lastPoints[playerId] || 0;
  const rank = x.lastRanks?.[playerId];
  app.innerHTML = `
    ${renderPlayerHeader(me)}
    <div class="arcade-panel" style="padding:26px; text-align:center;">
      <div style="font-size:2.8rem;">${x.phase === "final" ? "🏆" : pts > 0 ? "🎬" : "🎅"}</div>
      <div class="pixel-font" style="color:var(--neon-gold); font-size:0.95rem; margin:12px 0;">
        ${x.phase === "final" ? "MOVIE CLIPS COMPLETE!" : pts > 0 ? `${formatOrdinal(rank || 1)} • +${pts} PTS!` : "NICE TRY!"}
      </div>
      ${
        me.isVip
          ? `${x.phase === "final" ? `<button data-next-party-game class="btn btn-gold btn-lg" style="width:100%; margin-top:10px;">▶️ Next Game!</button>` : ""}
             <button id="btnVipXmasNext" class="btn ${x.phase === "final" ? "btn-green" : "btn-gold btn-lg"}" style="width:100%; margin-top:${x.phase === "final" ? "8px" : "10px"};">
              ${x.phase === "final" ? "Play Again 🎬" : "Next Clip ▶"}
            </button>
            ${x.phase === "final" ? `<button id="btnLobbyVip" class="btn btn-ghost" style="width:100%; margin-top:8px;">🏠 Menu</button>` : ""}`
          : `<p style="color:var(--text-dim);">Watch the TV for the next clip!</p>`
      }
    </div>
  `;
  document.getElementById("btnVipXmasNext")?.addEventListener("click", () => send({ type: "xmasclips_next" }));
  document.getElementById("btnLobbyVip")?.addEventListener("click", () => send({ type: "return_lobby" }));
}

// ---- WHO'S MOST LIKELY TO PHONE CONTROLLER ----
function renderPhoneMostLikely(me) {
  const m = state.mostlikely;
  const prompt = m.prompts[m.roundIndex];
  const myVote = m.votes[playerId];

  if (m.phase === "vote" && !myVote) {
    let doubleDownArmed = false;
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:14px;">
        <div class="pixel-font" style="color:var(--neon-pink); font-size:0.72rem; margin-bottom:6px;">
          🎯 ROUND ${m.roundIndex + 1}/${m.totalRounds} — PREDICT THE CROWD!
        </div>
        <div style="font-size:1.08rem; font-weight:700; margin-bottom:6px;">"${esc(prompt)}"</div>
        <div style="font-size:0.84rem; color:var(--text-dim); margin-bottom:10px;">
          Match the family's #1 vote to win <strong>+300 pts</strong>!
        </div>
        <button id="btnMlDouble" class="btn btn-ghost btn-sm" style="width:100%; margin-bottom:10px; font-size:0.82rem;">
          🔥 2X Double Down: OFF (+250 / -100)
        </button>
        <div class="phone-roster-grid">
          ${roster
            .map(
              (c) => `
            <button class="phone-char-btn" data-mlvote="${c.id}" style="border-color:${c.color};">
              ${avatarImgTag(c.avatar, c.avatar, c.name)}
              <div style="font-weight:700; font-size:0.9rem;">${esc(c.name)}</div>
            </button>
          `
            )
            .join("")}
        </div>
      </div>
    `;
    const dblBtn = document.getElementById("btnMlDouble");
    dblBtn?.addEventListener("click", () => {
      doubleDownArmed = !doubleDownArmed;
      dblBtn.className = `btn ${doubleDownArmed ? "btn-gold" : "btn-ghost"} btn-sm`;
      dblBtn.textContent = doubleDownArmed
        ? "🔥 2X DOUBLE DOWN ARMED! (+250 / -100)"
        : "🔥 2X Double Down: OFF (+250 / -100)";
    });
    document.querySelectorAll("[data-mlvote]").forEach((btn) => {
      btn.addEventListener("click", () => {
        arcadeAudio.play("lock");
        send({
          type: "mostlikely_vote",
          characterId: btn.dataset.mlvote,
          doubleDown: doubleDownArmed,
        });
      });
    });
    return;
  }

  if (m.phase === "vote" && myVote) {
    const picked = roster.find((c) => c.id === myVote);
    const doubled = Boolean(m.doubleDowns?.[playerId]);
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:26px; text-align:center;">
        <div style="font-size:2.8rem;">${doubled ? "🔥" : "🎯"}</div>
        <div class="pixel-font" style="color:var(--neon-green); font-size:0.9rem; margin:12px 0;">
          PREDICTED ${esc((picked?.name || myVote).toUpperCase())}!
        </div>
        ${doubled ? `<div style="color:var(--neon-gold); font-weight:700; margin-bottom:8px;">🔥 2X DOUBLE DOWN ACTIVE!</div>` : ""}
        <p style="color:var(--text-dim);">Look at the TV to see if the family agrees!</p>
      </div>
    `;
    return;
  }

  const pts = m.lastPoints[playerId] ?? 0;
  const doubled = Boolean(m.doubleDowns?.[playerId]);
  const revealTitle =
    m.phase === "final"
      ? "CROWN THE CULPRIT COMPLETE!"
      : pts > 0
        ? `${doubled ? "🔥 2X JACKPOT!" : "🎯 NAILED THE CROWD!"} +${pts} PTS`
        : pts < 0
          ? `💀 2X BUST! ${pts} PTS`
          : "🐺 LONE WOLF! 0 PTS";
  app.innerHTML = `
    ${renderPlayerHeader(me)}
    <div class="arcade-panel" style="padding:26px; text-align:center;">
      <div style="font-size:2.8rem;">${m.phase === "final" ? "🏆" : pts > 0 ? "🎯" : pts < 0 ? "💀" : "🐺"}</div>
      <div class="pixel-font" style="color:${pts > 0 ? "var(--neon-green)" : pts < 0 ? "#f87171" : "var(--neon-gold)"}; font-size:0.9rem; margin:12px 0;">
        ${revealTitle}
      </div>
      ${
        me.isVip
          ? `${m.phase === "final" ? `<button data-next-party-game class="btn btn-gold btn-lg" style="width:100%; margin-top:10px;">▶️ Next Game!</button>` : ""}
             <button id="btnVipMLNext" class="btn ${m.phase === "final" ? "btn-pink" : "btn-gold btn-lg"}" style="width:100%; margin-top:${m.phase === "final" ? "8px" : "10px"};">
              ${m.phase === "final" ? "Play Again 🏆" : "Next ▶"}
            </button>
            ${m.phase === "final" ? `<button data-vip-home class="btn btn-ghost" style="width:100%; margin-top:8px;">🏠 Menu</button>` : ""}`
          : `<p style="color:var(--text-dim);">Watch the TV for the next prompt!</p>`
      }
    </div>
  `;
  document.getElementById("btnVipMLNext")?.addEventListener("click", () => send({ type: "mostlikely_next" }));
}

// ---- G-JO'S BARGAIN BIN PHONE CONTROLLER ----
function renderPhoneBargain(me) {
  const b = state.bargain;
  const item = b.items[b.questionIndex];
  const myAns = b.answers[playerId];

  if (b.phase === "question" && !myAns) {
    const letters = ["A", "B", "C", "D"];
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:16px;">
        <div class="pixel-font" style="color:var(--neon-gold); font-size:0.75rem; margin-bottom:8px;">
          🌻 G-JO'S BARGAIN BIN (${b.questionIndex + 1}/${b.totalQuestions})
        </div>
        <div style="font-size:1.2rem; font-weight:700; margin-bottom:4px;">${item.emoji} ${esc(item.item)}</div>
        <div style="font-size:0.92rem; color:var(--text-dim); margin-bottom:14px;">${esc(item.description)}</div>
        <div class="phone-trivia-grid">
          ${item.choices
            .map(
              (price, idx) => `
            <button class="phone-trivia-btn tc-${idx}" data-bchoice="${idx}">
              <span style="font-size:1.7rem;">🏷️</span>
              <span><strong>${letters[idx]}.</strong> ${esc(price)}</span>
            </button>
          `
            )
            .join("")}
        </div>
      </div>
    `;
    document.querySelectorAll("[data-bchoice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        arcadeAudio.play("lock");
        send({ type: "bargain_answer", choiceIndex: Number(btn.dataset.bchoice) });
      });
    });
    return;
  }

  if (b.phase === "question" && myAns) {
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:26px; text-align:center;">
        <div style="font-size:2.8rem;">🏷️</div>
        <div class="pixel-font" style="color:var(--neon-green); font-size:0.9rem; margin:12px 0;">
          ${formatOrdinal(myAns.order || 1)} TO BID!
        </div>
        <p style="color:var(--text-dim);">Watch the TV for G-Jo's price reveal!</p>
      </div>
    `;
    return;
  }

  const pts = b.lastPoints[playerId] || 0;
  const rank = b.lastRanks?.[playerId];
  app.innerHTML = `
    ${renderPlayerHeader(me)}
    <div class="arcade-panel" style="padding:26px; text-align:center;">
      <div style="font-size:2.8rem;">${b.phase === "final" ? "🏆" : pts > 0 ? "🌻" : "😅"}</div>
      <div class="pixel-font" style="color:var(--neon-gold); font-size:0.95rem; margin:12px 0;">
        ${b.phase === "final" ? "BARGAIN BIN COMPLETE!" : pts > 0 ? `${formatOrdinal(rank || 1)} • +${pts} PTS!` : "OVERPAID!"}
      </div>
      ${
        me.isVip
          ? `${b.phase === "final" ? `<button data-next-party-game class="btn btn-gold btn-lg" style="width:100%; margin-top:10px;">▶️ Next Game!</button>` : ""}
             <button id="btnVipBargainNext" class="btn ${b.phase === "final" ? "btn-cyan" : "btn-gold btn-lg"}" style="width:100%; margin-top:${b.phase === "final" ? "8px" : "10px"};">
              ${b.phase === "final" ? "Shop Again 🌻" : "Next Item ▶"}
            </button>
            ${b.phase === "final" ? `<button data-vip-home class="btn btn-ghost" style="width:100%; margin-top:8px;">🏠 Menu</button>` : ""}`
          : `<p style="color:var(--text-dim);">Watch the TV for the next item!</p>`
      }
    </div>
  `;
  document.getElementById("btnVipBargainNext")?.addEventListener("click", () => send({ type: "bargain_next" }));
}

// ---- TELEPHONE PICTIONARY PHONE CONTROLLER ----
function renderPhoneTelephone(me) {
  const tp = state.telephone;
  if (tp.phase === "write") {
    const myChain = tp.chains.find((c) => c.ownerId === playerId);
    if (myChain && !myChain.prompt) {
      const ideaPool = [
        "A Tea-Rex spilling the tea",
        "Guac & Roll: avocado shredding guitar",
        "Santa Claws pinching a snowman",
        "A literal couch potato running a marathon",
        "Ghosting: a ghost ignoring a ringing phone",
        "Uncle Allen riding a pink flamingo",
        "Bernice judging Aunt Chris's casserole",
        "Santa zooming on Sterling's e-bike",
        "Salty salt shaker storming out",
        "Impasta Syndrome: a sneaky noodle",
        "Time flies: a wristwatch with wings",
        "Cat-astrophe: a cat knocking over a trophy",
        "Bread winner: a baguette holding gold",
        "Resting Beach Face: grumpy sandcastle",
        "Fleece Navidad: sheep in Christmas lights",
        "Crazy Carl's 'No Regerts' tattoo",
        "Cereal Killer chasing a spoon",
        "Franny's giant pink glitter castle",
        "Plot Twist: a pretzel reading a mystery",
        "Chai Hard: action-hero teacup",
        "Sole Mates: two sneakers on a date",
        "Donut Disturb: grumpy donut napping",
        "G-Jo winning a coupon championship",
        "Left on Read: sad red crayon texting",
      ];
      const ideas = [...ideaPool].sort(() => Math.random() - 0.5).slice(0, 5);
      app.innerHTML = `
        ${renderPlayerHeader(me)}
        <div class="arcade-panel" style="padding:16px;">
          <div class="pixel-font" style="color:var(--neon-pink); font-size:0.72rem; margin-bottom:8px;">
            📞 STEP 1 — WRITE A SILLY PHRASE!
          </div>
          <div style="color:var(--text-dim); font-size:0.9rem; margin-bottom:10px;">
            Someone else will have to draw this — puns welcome!
          </div>
          <input id="tpPhraseInput" class="input-arcade" maxlength="68" enterkeyhint="send" placeholder="e.g. A Tea-Rex spilling the tea..." />
          <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:10px;">
            ${ideas.map((idea) => `<button class="kid-chip" data-tp-idea="${esc(idea)}" style="font-size:0.82rem; padding:6px 10px;">✨ ${esc(idea)}</button>`).join("")}
          </div>
          <button id="btnTpWrite" class="btn btn-gold btn-lg" style="width:100%; margin-top:14px;">SEND PHRASE ▶</button>
        </div>
      `;
      const inp = document.getElementById("tpPhraseInput");
      const submitPhrase = (isAuto = false) => {
        if (phoneSubmitLock) return;
        let val = inp?.value.trim() || "";
        if (!val && isAuto) val = ideas[0] || "A mysterious llama";
        if (!val) return;
        phoneSubmitLock = true;
        clearPhoneAutoSubmit();
        send({ type: "telephone_write", text: val });
      };
      document.querySelectorAll("[data-tp-idea]").forEach((btn) => {
        btn.addEventListener("click", () => {
          inp.value = btn.dataset.tpIdea;
        });
      });
      document.getElementById("btnTpWrite")?.addEventListener("click", () => submitPhrase(false));
      inp?.addEventListener("keydown", (e) => { if (e.key === "Enter") submitPhrase(false); });
      schedulePhoneAutoSubmit(tp.deadline, () => submitPhrase(true));
      return;
    }
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:26px; text-align:center;">
        <div style="font-size:2.6rem;">✍️</div>
        <div class="pixel-font" style="color:var(--neon-green); font-size:0.9rem; margin:10px 0;">PHRASE SENT!</div>
        <p style="color:var(--text-dim);">Get ready to draw someone else's phrase!</p>
      </div>
    `;
    return;
  }

  if (tp.phase === "draw") {
    const myChain = tp.chains.find((c) => c.drawerId === playerId);
    if (myChain && !myChain.drawing) {
      canvasHistory = [];
      activeSticker = "";
      brushSize = 7;
      activeColor = "#1e293b";
      const colors = ["#1e293b", "#ef4444", "#f97316", "#eab308", "#22c55e", "#2563eb", "#9333ea", "#ec4899"];
      app.innerHTML = `
        ${renderPlayerHeader(me)}
        <div class="arcade-panel" style="padding:12px;">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:6px;">
            <span class="pixel-font" style="color:var(--neon-gold); font-size:0.7rem;">🖍️ DRAW THIS PHRASE</span>
            <span id="phoneTpDrawTimer" class="pixel-font" style="color:var(--neon-gold); font-size:0.72rem;">⏱</span>
          </div>
          <div style="font-size:1.15rem; font-weight:800; color:#fff; margin-bottom:10px;">"${esc(myChain.prompt)}"</div>
          <div class="napkin-canvas-wrap">
            <canvas id="napkinCanvas" width="480" height="320"></canvas>
          </div>
          <div class="color-palette" style="margin-top:8px;">
            ${colors.map((c, idx) => `<button class="color-dot ${idx === 0 ? "active" : ""}" data-color="${c}" style="background:${c};"></button>`).join("")}
            <button class="color-dot" data-color="rainbow" title="Rainbow Sparkle Brush" style="background:conic-gradient(#ec4899,#facc15,#4ade80,#38bdf8,#a855f7,#ec4899); display:grid; place-items:center; font-size:0.75rem;">✨</button>
            <button class="btn btn-ghost btn-sm" id="btnBrush" style="padding:6px 8px; font-size:0.76rem;">✏️ M</button>
            <button class="btn btn-ghost btn-sm" id="btnUndo" style="padding:6px 10px;">↩️</button>
            <button class="btn btn-ghost btn-sm" id="btnClear" style="padding:6px 10px;">🗑️</button>
          </div>
          <div class="sticker-row" style="margin-top:6px;">
            <button class="sticker-btn active" data-sticker="">✏️</button>
            ${["👑", "🔥", "🕷️", "🌮", "🕶️"].map((st) => `<button class="sticker-btn" data-sticker="${st}">${st}</button>`).join("")}
          </div>
          ${renderFaceStampRow(me)}
          <button id="btnTpDraw" class="btn btn-gold btn-lg" style="width:100%; margin-top:12px;">SEND DRAWING ▶</button>
        </div>
      `;
      setupNapkinCanvas(null, "");
      let tpDrawSent = false;
      let tpDraftTimer = null;
      const scheduleTpDraft = () => {
        if (tpDrawSent) return;
        if (tpDraftTimer) clearTimeout(tpDraftTimer);
        tpDraftTimer = setTimeout(() => {
          const canvas = document.getElementById("napkinCanvas");
          if (!canvas || tpDrawSent || state?.mode !== "telephone" || state?.telephone?.phase !== "draw") return;
          send({ type: "telephone_draft", imageData: exportCanvasJpeg(canvas) });
        }, 1800);
      };
      const tpCanvas = document.getElementById("napkinCanvas");
      tpCanvas?.addEventListener("pointerup", scheduleTpDraft);
      tpCanvas?.addEventListener("touchend", scheduleTpDraft, { passive: true });
      const submitTpDraw = () => {
        if (tpDrawSent) return;
        const canvas = document.getElementById("napkinCanvas");
        if (!canvas) return;
        tpDrawSent = true;
        if (tpDraftTimer) clearTimeout(tpDraftTimer);
        clearPhoneAutoSubmit();
        send({ type: "telephone_draw", imageData: exportCanvasJpeg(canvas) });
      };
      document.getElementById("btnTpDraw")?.addEventListener("click", submitTpDraw);
      schedulePhoneAutoSubmit(tp.deadline, submitTpDraw, 1500);
      mountPhoneCountdown("phoneTpDrawTimer", tp.deadline);
      return;
    }
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:26px; text-align:center;">
        <div style="font-size:2.6rem;">🎨</div>
        <div class="pixel-font" style="color:var(--neon-green); font-size:0.9rem; margin:10px 0;">DRAWING SENT!</div>
        <p style="color:var(--text-dim);">Waiting for the other artists...</p>
      </div>
    `;
    return;
  }

  if (tp.phase === "guess") {
    const myChain = tp.chains.find((c) => c.guesserId === playerId);
    if (myChain && !myChain.guess) {
      app.innerHTML = `
        ${renderPlayerHeader(me)}
        <div class="arcade-panel" style="padding:14px;">
          <div class="pixel-font" style="color:var(--neon-cyan); font-size:0.72rem; margin-bottom:8px;">
            🤔 WHAT ON EARTH IS THIS DRAWING?!
          </div>
          ${myChain.drawing ? `<img src="${myChain.drawing}" style="width:100%; border-radius:10px; background:#fefce8; border:3px solid var(--neon-gold); margin-bottom:10px;" />` : ""}
          <input id="tpGuessInput" class="input-arcade" maxlength="68" enterkeyhint="send" placeholder="Type your best guess..." />
          <button id="btnTpGuess" class="btn btn-gold btn-lg" style="width:100%; margin-top:12px;">LOCK IN GUESS ▶</button>
        </div>
      `;
      const submitGuess = () => {
        if (phoneSubmitLock) return;
        const val = document.getElementById("tpGuessInput")?.value.trim() || "";
        if (!val) return;
        phoneSubmitLock = true;
        clearPhoneAutoSubmit();
        send({ type: "telephone_guess", text: val });
      };
      document.getElementById("btnTpGuess")?.addEventListener("click", submitGuess);
      document.getElementById("tpGuessInput")?.addEventListener("keydown", (e) => { if (e.key === "Enter") submitGuess(); });
      schedulePhoneAutoSubmit(tp.deadline, submitGuess);
      return;
    }
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:26px; text-align:center;">
        <div style="font-size:2.6rem;">🤔</div>
        <div class="pixel-font" style="color:var(--neon-green); font-size:0.9rem; margin:10px 0;">GUESS LOCKED IN!</div>
        <p style="color:var(--text-dim);">Look at the TV for the hilarious reveal!</p>
      </div>
    `;
    return;
  }

  if (tp.phase === "vote" && !tp.votes[playerId]) {
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:14px;">
        <div class="pixel-font" style="color:var(--neon-gold); font-size:0.75rem; margin-bottom:10px;">
          🗳️ VOTE FOR THE FUNNIEST CHAIN!
        </div>
        <div style="display:flex; flex-direction:column; gap:10px;">
          ${tp.chains
            .map(
              (c) => `
            <button class="btn btn-ghost" data-tp-vote="${c.id}" style="width:100%; flex-direction:column; align-items:flex-start; text-align:left; padding:12px;">
              <div style="font-size:0.85rem; color:var(--neon-cyan);">"${esc(c.prompt)}"</div>
              <div style="font-size:0.95rem; color:var(--neon-gold);">→ "${esc(c.guess)}"</div>
            </button>
          `
            )
            .join("")}
        </div>
      </div>
    `;
    document.querySelectorAll("[data-tp-vote]").forEach((btn) => {
      btn.addEventListener("click", () => send({ type: "telephone_vote", chainId: btn.dataset.tpVote }));
    });
    return;
  }

  app.innerHTML = `
    ${renderPlayerHeader(me)}
    <div class="arcade-panel" style="padding:24px; text-align:center;">
      <div style="font-size:2.6rem;">📞</div>
      <div class="pixel-font" style="color:var(--neon-gold); font-size:0.9rem; margin:10px 0;">
        ${tp.phase === "final" ? "TELEPHONE COMPLETE!" : "WATCH THE TV!"}
      </div>
      ${
        me.isVip
          ? `${tp.phase === "final" ? `<button data-next-party-game class="btn btn-gold btn-lg" style="width:100%; margin-top:10px;">▶️ Next Game!</button>` : ""}
             <button id="btnVipTpNext" class="btn ${tp.phase === "final" ? "btn-green" : "btn-gold btn-lg"}" style="width:100%; margin-top:8px;">
               ${tp.phase === "final" ? "Play Again 📞" : "Next ▶"}
             </button>`
          : `<p style="color:var(--text-dim);">Spam some reactions below! 👇</p>`
      }
    </div>
  `;
  document.getElementById("btnVipTpNext")?.addEventListener("click", () => send({ type: "telephone_next" }));
}

// ---- CAPTION CARL PHONE CONTROLLER ----
function renderPhoneCaption(me) {
  const cp = state.caption;
  const scene = cp.scenes[cp.roundIndex];

  if (cp.phase === "write" && !cp.captions[playerId]) {
    const capChips = [...(helpers.kidCaptions || [])].sort(() => Math.random() - 0.5).slice(0, 4);
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:14px;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:8px;">
          <span class="pixel-font" style="color:var(--neon-gold); font-size:0.72rem;">🖼️ CAPTION CARL (${cp.roundIndex + 1}/${cp.totalRounds})</span>
          <span id="phoneCpTimer" class="pixel-font" style="color:var(--neon-gold); font-size:0.72rem;">⏱</span>
        </div>
        ${scene ? `<img class="pixel-img" src="${esc(scene.image)}" style="width:100%; border-radius:10px; border:3px solid var(--neon-gold); margin-bottom:8px;" />` : ""}
        <div style="font-size:0.9rem; color:var(--text-dim); margin-bottom:8px;">${esc(scene?.hint || "")}</div>
        <input id="cpInput" class="input-arcade" maxlength="90" enterkeyhint="send" placeholder="Roast Carl with your funniest caption..." />
        ${
          me.kidHelper && capChips.length
            ? `<div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:8px;">
                ${capChips.map((chip) => `<button class="kid-chip" data-cp-chip="${esc(chip)}" style="font-size:0.82rem; padding:6px 10px;">✨ ${esc(chip)}</button>`).join("")}
              </div>`
            : ""
        }
        <button id="btnCpSubmit" class="btn btn-gold btn-lg" style="width:100%; margin-top:12px;">SEND CARL CAPTION ▶</button>
      </div>
    `;
    const submitCap = () => {
      if (phoneSubmitLock) return;
      const val = document.getElementById("cpInput")?.value.trim() || "";
      if (!val) return;
      phoneSubmitLock = true;
      clearPhoneAutoSubmit();
      send({ type: "caption_submit", text: val });
    };
    document.querySelectorAll("[data-cp-chip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const inp = document.getElementById("cpInput");
        if (inp) inp.value = btn.dataset.cpChip;
      });
    });
    document.getElementById("btnCpSubmit")?.addEventListener("click", submitCap);
    document.getElementById("cpInput")?.addEventListener("keydown", (e) => { if (e.key === "Enter") submitCap(); });
    schedulePhoneAutoSubmit(cp.deadline, submitCap);
    mountPhoneCountdown("phoneCpTimer", cp.deadline);
    return;
  }

  if (cp.phase === "vote" && !cp.votes[playerId]) {
    const entries = Object.entries(cp.captions).filter(([pid]) => pid !== playerId || Object.keys(cp.captions).length === 1);
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:14px;">
        <div class="pixel-font" style="color:var(--neon-gold); font-size:0.75rem; margin-bottom:10px;">
          🗳️ PICK THE FUNNIEST CAPTION!
        </div>
        <div style="display:flex; flex-direction:column; gap:10px;">
          ${entries
            .map(
              ([pid, text]) => `
            <button class="btn btn-ghost" data-cp-vote="${pid}" style="width:100%; text-align:left; justify-content:flex-start; padding:14px;">
              "${esc(text)}"
            </button>
          `
            )
            .join("")}
        </div>
      </div>
    `;
    document.querySelectorAll("[data-cp-vote]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.disabled) return;
        document.querySelectorAll("[data-cp-vote]").forEach((b) => (b.disabled = true));
        btn.style.borderColor = "var(--neon-gold)";
        send({ type: "caption_vote", targetPlayerId: btn.dataset.cpVote });
      });
    });
    return;
  }

  const pts = cp.lastPoints[playerId] || 0;
  app.innerHTML = `
    ${renderPlayerHeader(me)}
    <div class="arcade-panel" style="padding:24px; text-align:center;">
      <div style="font-size:2.6rem;">🖼️</div>
      <div class="pixel-font" style="color:var(--neon-gold); font-size:0.9rem; margin:10px 0;">
        ${cp.phase === "final" ? "CAPTION CARL COMPLETE!" : cp.phase === "reveal" ? (pts > 0 ? `+${pts} POINTS!` : "CHECK THE TV!") : "LOCKED IN!"}
      </div>
      ${
        me.isVip && (cp.phase === "reveal" || cp.phase === "final")
          ? `${cp.phase === "final" ? `<button data-next-party-game class="btn btn-gold btn-lg" style="width:100%; margin-top:10px;">▶️ Next Game!</button>` : ""}
             <button id="btnVipCpNext" class="btn ${cp.phase === "final" ? "btn-pink" : "btn-gold btn-lg"}" style="width:100%; margin-top:8px;">
               ${cp.phase === "final" ? "3 More Carls 🖼️" : "Next Carl ▶"}
             </button>`
          : `<p style="color:var(--text-dim);">Look at the TV & drop a reaction below! 👇</p>`
      }
    </div>
  `;
  document.getElementById("btnVipCpNext")?.addEventListener("click", () => send({ type: "caption_next" }));
}

// ---- FAMILY FIBBAGE PHONE CONTROLLER ----
function renderPhoneFibbage(me) {
  const fb = state.fibbage;
  const q = fb.questions[fb.roundIndex];

  if (fb.phase === "write" && !fb.lies[playerId]) {
    const decoys = q?.decoys || ["A giant flamingo", "Crazy Carl", "Pottery Barn"];
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:14px;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:8px;">
          <span class="pixel-font" style="color:var(--neon-cyan); font-size:0.72rem;">🕵️ FIBBAGE (${fb.roundIndex + 1}/${fb.totalRounds})</span>
          <span id="phoneFbTimer" class="pixel-font" style="color:var(--neon-gold); font-size:0.72rem;">⏱</span>
        </div>
        <div style="font-size:1.08rem; font-weight:700; margin-bottom:10px; line-height:1.35;">${esc(q?.prompt || "")}</div>
        <div style="font-size:0.85rem; color:var(--text-dim); margin-bottom:8px;">
          Write a believable <strong>FAKE LIE</strong> to trick everyone!
        </div>
        <input id="fbLieInput" class="input-arcade" maxlength="56" enterkeyhint="send" placeholder="Type your sneaky lie..." />
        <div style="display:flex; gap:8px; margin-top:10px;">
          <button id="btnLieForMe" class="btn btn-pink btn-sm" style="flex:0 0 auto;">🤥 Lie For Me</button>
          <button id="btnFbSubmit" class="btn btn-gold" style="flex:1;">LOCK IN LIE ▶</button>
        </div>
      </div>
    `;
    const inp = document.getElementById("fbLieInput");
    let decoyIdx = Math.floor(Math.random() * decoys.length);
    document.getElementById("btnLieForMe")?.addEventListener("click", () => {
      inp.value = decoys[decoyIdx % decoys.length];
      decoyIdx += 1;
    });
    const submitLie = () => {
      if (phoneSubmitLock) return;
      const val = inp?.value.trim() || "";
      if (!val) return;
      phoneSubmitLock = true;
      clearPhoneAutoSubmit();
      send({ type: "fibbage_lie", text: val });
    };
    document.getElementById("btnFbSubmit")?.addEventListener("click", submitLie);
    inp?.addEventListener("keydown", (e) => { if (e.key === "Enter") submitLie(); });
    schedulePhoneAutoSubmit(fb.deadline, submitLie);
    mountPhoneCountdown("phoneFbTimer", fb.deadline);
    return;
  }

  if (fb.phase === "vote" && !fb.votes[playerId]) {
    const choices = fb.options.filter((o) => !o.authorIds.includes(playerId) || fb.options.length === 1);
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:14px;">
        <div class="pixel-font" style="color:var(--neon-gold); font-size:0.75rem; margin-bottom:8px;">
          🔍 SPOT THE REAL TRUTH!
        </div>
        <div style="font-size:0.95rem; color:var(--text-dim); margin-bottom:10px;">${esc(q?.prompt || "")}</div>
        <div style="display:flex; flex-direction:column; gap:10px;">
          ${choices
            .map(
              (o) => `
            <button class="btn btn-ghost" data-fb-vote="${esc(o.id)}" style="width:100%; text-align:left; justify-content:flex-start; padding:14px; font-size:1.05rem;">
              ${esc(o.text)}
            </button>
          `
            )
            .join("")}
        </div>
      </div>
    `;
    document.querySelectorAll("[data-fb-vote]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.disabled) return;
        document.querySelectorAll("[data-fb-vote]").forEach((b) => (b.disabled = true));
        btn.style.borderColor = "var(--neon-gold)";
        send({ type: "fibbage_vote", optionId: btn.dataset.fbVote });
      });
    });
    return;
  }

  const pts = fb.lastPoints?.[playerId] || 0;
  const fooled = fb.lastFooledBy?.[playerId] || [];
  app.innerHTML = `
    ${renderPlayerHeader(me)}
    <div class="arcade-panel" style="padding:24px; text-align:center;">
      <div style="font-size:2.6rem;">🕵️</div>
      <div class="pixel-font" style="color:var(--neon-gold); font-size:0.9rem; margin:10px 0;">
        ${fb.phase === "final" ? "FIBBAGE COMPLETE!" : fb.phase === "reveal" ? (pts > 0 ? `+${pts} POINTS!` : "FOOLED!") : "LOCKED IN!"}
      </div>
      ${
        fb.phase === "reveal" && fooled.length
          ? `<div style="color:#4ade80; font-weight:700; margin-bottom:8px;">🤥 You fooled ${esc(fooled.join(", "))}!</div>`
          : ""
      }
      ${
        me.isVip && (fb.phase === "reveal" || fb.phase === "final")
          ? `${fb.phase === "final" ? `<button data-next-party-game class="btn btn-gold btn-lg" style="width:100%; margin-top:10px;">▶️ Next Game!</button>` : ""}
             <button id="btnVipFbNext" class="btn ${fb.phase === "final" ? "btn-cyan" : "btn-gold btn-lg"}" style="width:100%; margin-top:8px;">
               ${fb.phase === "final" ? "3 More Bluffs 🕵️" : "Next Bluff ▶"}
             </button>`
          : `<p style="color:var(--text-dim);">Look at the TV &amp; drop a reaction below! 👇</p>`
      }
    </div>
  `;
  document.getElementById("btnVipFbNext")?.addEventListener("click", () => send({ type: "fibbage_next" }));
}

// ---- TWO TRUTHS & A LIE PHONE CONTROLLER ----
function renderPhoneTwoTruths(me) {
  const tt = state.twotruths;
  const spotId = tt.spotlightOrder[tt.roundIndex];
  const spot = state.players[spotId];
  const isSpot = spotId === playerId;

  if (tt.phase === "write") {
    const alreadySubmitted = Boolean(tt.submitted?.[playerId]);
    if (!alreadySubmitted) {
      const sampleSets = [
        ["I secretly love eating cold pizza for breakfast", "I have stayed awake past 3 AM this year", "I once got chased by an angry flamingo"],
        ["I know every word to a classic 80s song", "I have accidentally texted the wrong person", "I speak fluent pirate to Bernice"],
        ["I have hidden snacks from this family before", "I've tried to fix something with duct tape", "I secretly own a pet iguana named Carl"],
      ];
      app.innerHTML = `
        ${renderPlayerHeader(me)}
        <div class="arcade-panel" style="padding:14px; display:flex; flex-direction:column; gap:8px;">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
            <span class="pixel-font" style="color:var(--neon-pink); font-size:0.72rem;">🎭 YOUR 2 TRUTHS &amp; A LIE</span>
            <span id="phoneTtTimer" class="pixel-font" style="color:var(--neon-gold); font-size:0.74rem;">⏱ 90s</span>
          </div>
          <div style="font-size:0.86rem; color:var(--text-dim);">
            Write <strong>2 TRUE facts</strong> about yourself &amp; <strong>1 SNEAKY LIE</strong> (everyone writes at once!):
          </div>
          <input id="ttT1" class="input-arcade" maxlength="80" placeholder="✅ Real Truth #1..." />
          <input id="ttT2" class="input-arcade" maxlength="80" placeholder="✅ Real Truth #2..." />
          <input id="ttLie" class="input-arcade" maxlength="80" placeholder="🤥 Your Sneaky Lie..." style="border-color:#ef4444;" />
          <div style="display:flex; gap:8px; margin-top:4px;">
            <button id="btnTtFill" class="btn btn-pink btn-sm" style="flex:0 0 auto;">🎲 Ideas</button>
            <button id="btnTtSubmit" class="btn btn-gold" style="flex:1;">LOCK IN ▶</button>
          </div>
        </div>
      `;
      let sIdx = Math.floor(Math.random() * sampleSets.length);
      document.getElementById("btnTtFill")?.addEventListener("click", () => {
        const set = sampleSets[sIdx % sampleSets.length];
        sIdx += 1;
        document.getElementById("ttT1").value = set[0];
        document.getElementById("ttT2").value = set[1];
        document.getElementById("ttLie").value = set[2];
      });
      const submitTt = (isAuto = false) => {
        if (phoneSubmitLock) return;
        let truth1 = document.getElementById("ttT1")?.value.trim() || "";
        let truth2 = document.getElementById("ttT2")?.value.trim() || "";
        let lie = document.getElementById("ttLie")?.value.trim() || "";
        if (isAuto) {
          const fallback = sampleSets[0];
          if (!truth1 && !truth2 && !lie) return;
          if (!truth1) truth1 = fallback[0];
          if (!truth2) truth2 = fallback[1];
          if (!lie) lie = fallback[2];
        } else if (!truth1 || !truth2 || !lie) {
          showPhoneToast("Fill in all 3 lines (or tap 🎲 Ideas)!");
          return;
        }
        phoneSubmitLock = true;
        clearPhoneAutoSubmit();
        send({ type: "twotruths_submit", truth1, truth2, lie });
      };
      document.getElementById("btnTtSubmit")?.addEventListener("click", () => submitTt(false));
      document.getElementById("ttT1")?.addEventListener("keydown", (e) => { if (e.key === "Enter") document.getElementById("ttT2")?.focus(); });
      document.getElementById("ttT2")?.addEventListener("keydown", (e) => { if (e.key === "Enter") document.getElementById("ttLie")?.focus(); });
      document.getElementById("ttLie")?.addEventListener("keydown", (e) => { if (e.key === "Enter") submitTt(false); });
      schedulePhoneAutoSubmit(tt.deadline, () => submitTt(true));
      mountPhoneCountdown("phoneTtTimer", tt.deadline);
      return;
    }

    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:24px; text-align:center;">
        <div style="font-size:2.6rem;">✅</div>
        <div class="pixel-font" style="color:var(--neon-green); font-size:0.9rem; margin:10px 0;">
          LOCKED IN!
        </div>
        <p style="color:var(--text-dim);">Waiting for everyone else to finish writing — then the spotlights roll back-to-back! 🎭</p>
        ${me.isVip ? `<button id="btnVipTtStart" class="btn btn-gold btn-lg" style="width:100%; margin-top:10px;">Start Spotlights Now ▶</button>` : ""}
      </div>
    `;
    document.getElementById("btnVipTtStart")?.addEventListener("click", () => send({ type: "twotruths_next" }));
    return;
  }

  if (tt.phase === "vote") {
    const canVote = !isSpot || Object.keys(state.players).length === 1;
    if (canVote && !tt.votes[playerId]) {
      const letters = ["A", "B", "C"];
      app.innerHTML = `
        ${renderPlayerHeader(me)}
        <div class="arcade-panel" style="padding:14px;">
          <div class="pixel-font" style="color:var(--neon-gold); font-size:0.75rem; margin-bottom:10px;">
            🤥 WHICH ONE IS ${esc((spot?.name || "THEIR").toUpperCase())}'S LIE?
          </div>
          <div style="display:flex; flex-direction:column; gap:10px;">
            ${tt.statements
              .map(
                (s, idx) => `
              <button class="btn btn-ghost" data-tt-vote="${esc(s.id)}" style="width:100%; text-align:left; justify-content:flex-start; padding:14px; font-size:1rem;">
                <strong style="color:var(--neon-gold); margin-right:6px;">${letters[idx]}.</strong> "${esc(s.text)}"
              </button>
            `
              )
              .join("")}
          </div>
        </div>
      `;
      document.querySelectorAll("[data-tt-vote]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (btn.disabled) return;
          document.querySelectorAll("[data-tt-vote]").forEach((b) => (b.disabled = true));
          btn.style.borderColor = "var(--neon-gold)";
          send({ type: "twotruths_vote", statementId: btn.dataset.ttVote });
        });
      });
      return;
    }
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:24px; text-align:center;">
        <div style="font-size:2.6rem;">${isSpot ? "😏" : "✅"}</div>
        <div class="pixel-font" style="color:var(--neon-green); font-size:0.88rem; margin:10px 0;">
          ${isSpot ? "KEEP A STRAIGHT FACE!" : "VOTE LOCKED IN!"}
        </div>
        <p style="color:var(--text-dim);">${isSpot ? "You earn +300 pts for everyone you fool!" : "Waiting for the rest of the family..."}</p>
      </div>
    `;
    return;
  }

  const pts = tt.lastPoints?.[playerId] || 0;
  app.innerHTML = `
    ${renderPlayerHeader(me)}
    <div class="arcade-panel" style="padding:24px; text-align:center;">
      <div style="font-size:2.6rem;">🎭</div>
      <div class="pixel-font" style="color:var(--neon-gold); font-size:0.9rem; margin:10px 0;">
        ${tt.phase === "final" ? "GAME COMPLETE!" : pts > 0 ? `+${pts} POINTS!` : "CHECK THE TV!"}
      </div>
      ${
        me.isVip && (tt.phase === "reveal" || tt.phase === "final")
          ? `${tt.phase === "final" ? `<button data-next-party-game class="btn btn-gold btn-lg" style="width:100%; margin-top:10px;">▶️ Next Game!</button>` : ""}
             <button id="btnVipTtNext" class="btn ${tt.phase === "final" ? "btn-pink" : "btn-gold btn-lg"}" style="width:100%; margin-top:8px;">
               ${tt.phase === "final" ? "Play Again 🎭" : "Next ▶"}
             </button>`
          : `<p style="color:var(--text-dim);">Drop a reaction below! 👇</p>`
      }
    </div>
  `;
  document.getElementById("btnVipTtNext")?.addEventListener("click", () => send({ type: "twotruths_next" }));
}

// ---- HOT TAKE SHOWDOWN PHONE CONTROLLER ----
function renderPhoneHotTakes(me) {
  const ht = state.hottakes;
  const p = ht.prompts[ht.roundIndex];

  if (ht.phase === "vote" && !ht.votes[playerId]) {
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:16px; text-align:center;">
        <div class="pixel-font" style="color:#fb923c; font-size:0.74rem; margin-bottom:8px;">
          🔥 HOT TAKE (${ht.roundIndex + 1}/${ht.totalRounds})
        </div>
        <div style="font-size:0.9rem; color:#fed7aa; background:rgba(251,146,60,0.16); border:1px solid rgba(251,146,60,0.4); border-radius:10px; padding:7px 10px; margin-bottom:12px; line-height:1.3;">
          🎯 Match majority (<strong>+400</strong>) or be the <strong>ONLY rebel (+600)</strong>!
        </div>
        <div style="font-size:1.2rem; font-weight:800; margin-bottom:14px; line-height:1.3;">${esc(p?.question || "")}</div>
        <div style="display:flex; flex-direction:column; gap:12px;">
          <button class="btn btn-cyan btn-lg" data-ht-side="yes" style="width:100%; padding:18px; font-size:1.15rem;">
            ${esc(p?.yesLabel || "YES!")}
          </button>
          <button class="btn btn-pink btn-lg" data-ht-side="no" style="width:100%; padding:18px; font-size:1.15rem;">
            ${esc(p?.noLabel || "NO!")}
          </button>
        </div>
      </div>
    `;
    document.querySelectorAll("[data-ht-side]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.disabled) return;
        document.querySelectorAll("[data-ht-side]").forEach((b) => (b.disabled = true));
        send({ type: "hottakes_vote", side: btn.dataset.htSide });
      });
    });
    return;
  }

  const pts = ht.lastPoints?.[playerId] || 0;
  let revealHeading = "LOCKED IN!";
  if (ht.phase === "final") {
    revealHeading = "HOT TAKES COMPLETE!";
  } else if (ht.phase === "reveal") {
    if (ht.verdict === "split") revealHeading = `⚖️ 50/50 SPLIT! +${pts}!`;
    else if (ht.verdict === "rebel" && pts >= 600) revealHeading = `🏴‍☠️ LONE REBEL! +${pts}!`;
    else if (pts > 0) revealHeading = `🔥 MAJORITY! +${pts}!`;
    else revealHeading = "😬 OUTVOTED! DEFEND YOURSELF!";
  }
  app.innerHTML = `
    ${renderPlayerHeader(me)}
    <div class="arcade-panel" style="padding:24px; text-align:center;">
      <div style="font-size:2.6rem;">🔥</div>
      <div class="pixel-font" style="color:var(--neon-gold); font-size:0.9rem; margin:10px 0;">
        ${revealHeading}
      </div>
      ${
        me.isVip && (ht.phase === "reveal" || ht.phase === "final")
          ? `${ht.phase === "final" ? `<button data-next-party-game class="btn btn-gold btn-lg" style="width:100%; margin-top:10px;">▶️ Next Game!</button>` : ""}
             <button id="btnVipHtNext" class="btn ${ht.phase === "final" ? "btn-pink" : "btn-gold btn-lg"}" style="width:100%; margin-top:8px;">
               ${ht.phase === "final" ? "4 More Hot Takes 🔥" : "Next Hot Take ▶"}
             </button>`
          : `<p style="color:var(--text-dim);">Look at the TV &amp; drop a reaction below! 👇</p>`
      }
    </div>
  `;
  document.getElementById("btnVipHtNext")?.addEventListener("click", () => send({ type: "hottakes_next" }));
}

// ---- FAMILY AWARDS PHONE VIEW ----
function renderPhoneAwards(me) {
  app.innerHTML = `
    ${renderPlayerHeader(me)}
    <div class="arcade-panel" style="padding:24px; text-align:center;">
      <div style="font-size:3rem;">🏆</div>
      <div class="pixel-font" style="color:var(--neon-gold); font-size:0.95rem; margin:10px 0;">
        FAMILY AWARDS CEREMONY!
      </div>
      <p style="color:var(--text-dim);">Look at the TV to see who won each trophy & spam applause below! 👏</p>
      ${
        state.yearbookId
          ? `<a class="btn btn-cyan btn-lg" href="/yearbook?id=${encodeURIComponent(state.yearbookId)}" target="_blank" style="width:100%; margin-top:10px; text-decoration:none;">📸 Open Tonight's Yearbook ↗</a>`
          : ""
      }
      ${
        me.isVip
          ? `<button data-next-party-game class="btn btn-gold btn-lg" style="width:100%; margin-top:10px;">▶️ Keep Playing!</button>
             <button data-vip-home class="btn btn-ghost" style="width:100%; margin-top:8px;">🏠 Menu</button>`
          : ""
      }
    </div>
  `;
}

function appendReactionAndPowerupBar(me) {
  if (!me || !state || state.mode === "lobby") return;
  if (document.getElementById("napkinCanvas") || (state.mode === "gauntlet" && state.gauntlet?.phase === "play")) {
    return;
  }
  const rivals = Object.values(state.players || {}).filter((p) => p.id !== playerId);
  const canSickCarl = !me.carlAttackUsed && rivals.length > 0 && state.mode !== "awards";

  const myProf = roster.find((c) => c.id === me.characterId);
  const sigEmoji = myProf?.signatureEmoji || "🎀";
  const rxList = Array.from(new Set([sigEmoji, "😂", "🔥", "💀", "🐶"])).slice(0, 5);

  const isLivePitch = state.mode === "napkin" && state.napkin?.phase === "pitch";
  const isVotingLaugh =
    isLivePitch ||
    (state.mode === "caption" && state.caption?.phase === "vote") ||
    (state.mode === "blankout" && state.blankout?.phase === "vote") ||
    (state.mode === "telephone" && state.telephone?.phase === "vote");

  const activeModeObj = state[state.mode];
  const isTimedPhase =
    activeModeObj &&
    ["write", "draw", "guess", "vote", "question", "play"].includes(activeModeObj.phase);
  const hasLocalInput = Boolean(
    document.querySelector("input, textarea, [data-cp-vote], [data-fb-vote], [data-tt-vote], [data-ht-side], [data-vote], [data-choice], [data-pick-char]")
  );
  const canVipSkip = Boolean(me.isVip && isTimedPhase && !hasLocalInput && state.mode !== "awards");

  const bar = document.createElement("div");
  bar.className = "arcade-panel";
  bar.style.cssText = "padding:8px 10px; margin-top:10px; text-align:center;";
  bar.innerHTML = `
    ${
      isVotingLaugh
        ? `<div style="margin-bottom:8px;">
             <button class="btn btn-gold btn-sm" data-rx="👏" style="width:100%; padding:8px 12px; font-size:0.84rem;">
               ${isLivePitch ? "👏 APPLAUD THE PITCH! 🔥" : "👏 MASH FOR TV LAUGH-O-METER! 🔥"}
             </button>
           </div>`
        : ""
    }
    <div class="reaction-row" style="align-items:center; gap:6px;">
      ${rxList
        .map(
          (em, idx) =>
            `<button class="rx-btn" data-rx="${em}" title="Send ${em} to TV" ${idx === 0 ? `style="border-color:var(--neon-gold); background:rgba(250,204,21,0.18);"` : ""}>${em}</button>`
        )
        .join("")}
      ${
        canSickCarl
          ? `<button class="btn btn-ghost btn-sm" id="btnToggleCarlTargets" style="height:42px; padding:0 10px; font-size:0.78rem; border-color:#ef4444; color:#fca5a5;">🌵 Ambush</button>`
          : ""
      }
      ${
        canVipSkip
          ? `<button class="btn btn-ghost btn-sm" data-vip-skip style="height:42px; padding:0 10px; font-size:0.76rem; border-color:var(--neon-cyan); color:var(--neon-cyan);">⏭️ Skip</button>`
          : ""
      }
    </div>
    ${
      canSickCarl
        ? `<div id="carlTargetsWrap" style="display:none; margin-top:8px; padding-top:8px; border-top:1px dashed rgba(255,255,255,0.18);">
            <div class="reaction-row" style="gap:6px;">
              ${rivals
                .slice(0, 6)
                .map(
                  (r) =>
                    `<button class="btn btn-ghost btn-sm" data-sick-carl="${r.id}" style="padding:5px 10px; font-size:0.78rem; border-color:#ef4444;">🌵 ${esc(r.name)}</button>`
                )
                .join("")}
            </div>
          </div>`
        : ""
    }
  `;
  app.appendChild(bar);
  bar.querySelector("#btnToggleCarlTargets")?.addEventListener("click", () => {
    const wrap = bar.querySelector("#carlTargetsWrap");
    if (wrap) wrap.style.display = wrap.style.display === "none" ? "block" : "none";
  });
}

function render() {
  cleanupMiniGames();
  if (!state) return;
  const me = getMe();
  if (!me) {
    renderCharacterSelect();
    return;
  }

  if (!phoneSpoilerUnlocked && state.mode !== "lobby") {
    app.innerHTML = `
      ${renderPlayerHeader(me)}
      <div class="arcade-panel" style="padding:28px 20px; text-align:center; border-color:var(--neon-gold);">
        <div style="font-size:3rem; animation:pulse 0.7s infinite alternate;">👀</div>
        <div class="pixel-font" style="color:var(--neon-gold); font-size:0.95rem; margin:12px 0;">
          EYES ON THE TV!
        </div>
        <p style="color:var(--text-dim); font-size:1.05rem;">🥁 Reveal in progress — no spoilers on your phone!</p>
      </div>
    `;
    appendReactionAndPowerupBar(me);
  appendAndrewSterlingOverride(me);
    return;
  }

  clearPhoneAutoSubmit();
  phoneSubmitLock = false;
  if (state.mode !== "napkin") clearNapkinTimers();
  if (state.mode === "lobby") renderPhoneLobby(me);
  else if (state.mode === "napkin") renderPhoneNapkin(me);
  else if (state.mode === "trivia") renderPhoneTrivia(me);
  else if (state.mode === "blankout") renderPhoneBlankout(me);
  else if (state.mode === "gauntlet") renderPhoneGauntlet(me);
  else if (state.mode === "xmasclips") renderPhoneXmasClips(me);
  else if (state.mode === "mostlikely") renderPhoneMostLikely(me);
  else if (state.mode === "bargain") renderPhoneBargain(me);
  else if (state.mode === "telephone") renderPhoneTelephone(me);
  else if (state.mode === "caption") renderPhoneCaption(me);
  else if (state.mode === "fibbage") renderPhoneFibbage(me);
  else if (state.mode === "twotruths") renderPhoneTwoTruths(me);
  else if (state.mode === "hottakes") renderPhoneHotTakes(me);
  else if (state.mode === "awards") renderPhoneAwards(me);

  appendReactionAndPowerupBar(me);
  appendAndrewSterlingOverride(me);

  document.getElementById("btnSwitchChar")?.addEventListener("click", () => {
    arcadeAudio.play("back");
    send({ type: "leave_character" });
  });
}

// Bulletproof delegated handler so VIP can ALWAYS exit, advance, change room, react, or sick Carl at any moment
app.addEventListener("click", (e) => {
  if (e.target.closest?.("#btnChangeRoom")) {
    leaveCurrentRoom("", true);
    return;
  }
  if (e.target.closest?.("[data-vip-home]")) {
    arcadeAudio.play("back");
    phoneCategory = null;
    send({ type: "return_lobby" });
    return;
  }
  if (e.target.closest?.("[data-next-party-game]")) {
    send({ type: "next_party_game" });
    return;
  }
  if (e.target.closest?.("[data-vip-skip]")) {
    const map = {
      napkin: "napkin_next_pitch",
      trivia: "trivia_next",
      blankout: "blankout_next",
      gauntlet: "gauntlet_next",
      xmasclips: "xmasclips_next",
      mostlikely: "mostlikely_next",
      bargain: "bargain_next",
      telephone: "telephone_next",
      caption: "caption_next",
      fibbage: "fibbage_next",
      twotruths: "twotruths_next",
      hottakes: "hottakes_next",
    };
    const nextType = state?.mode ? map[state.mode] : "";
    if (nextType) send({ type: nextType });
    return;
  }
  const rxBtn = e.target.closest?.("[data-rx]");
  if (rxBtn) {
    send({ type: "send_reaction", emoji: rxBtn.dataset.rx });
    return;
  }
  const carlBtn = e.target.closest?.("[data-sick-carl]");
  if (carlBtn) {
    send({ type: "sick_carl", targetPlayerId: carlBtn.dataset.sickCarl });
  }
});

init();
