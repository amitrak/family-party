import { arcadeAudio } from "./audio.js";
import { DemoBotManager } from "./demo-bots.js";

const app = document.getElementById("app");
const isDemoMode = new URLSearchParams(window.location.search).get("demo") === "1";
const demoBots = new DemoBotManager();

let ws = null;
let roomCode = "";
let state = null;
let roster = [];
let worlds = {};
let lastEventId = 0;
let timerInterval = null;
let previewStyle = "standard";
let activeCategory = null; // null | "draw" | "blankout" | "trivia"
let activeYtKey = "";
let ytPlayer = null;
let carlPopupTimer = null;
let tvAudioUnlocked = false;
let heartbeatTimer = null;
let reconnectTimer = null;
let pendingYtClip = null;
let revealTimers = [];
let lastChoreoKey = "";
let lastRollupKey = "";
let pendingRevealAnnounce = "";
let pendingRevealSfx = "";
let pendingRevealWinner = "";
let settingsOpen = false;
let activeRoastAbort = null;
let activeRoastKey = "";
let activeRoastText = "";
let activeRoastPromise = null;
let laughMeterVal = 12;
let laughMeterTimer = null;
let laughMeterMaxedAt = 0;
let lastLaughStageKey = "";
let lastGazetteKey = "";
const walkonQueue = [];
let walkonActive = false;
let walkonTimers = [];
const walkonSeenChars = new Set();

function clearWalkonTimers() {
  for (const t of walkonTimers) clearTimeout(t);
  walkonTimers = [];
}

let danaPointWeatherLine = "🌊 DANA POINT WEATHER: 68°F & SUNNY • LIGHT HARBOR BREEZE • ZERO SEATTLE RAIN";
let danaPointWeatherFetched = false;

function fetchDanaPointWeather() {
  if (danaPointWeatherFetched) return;
  danaPointWeatherFetched = true;
  fetch("https://api.open-meteo.com/v1/forecast?latitude=33.4672&longitude=-117.6981&current=temperature_2m,weather_code&temperature_unit=fahrenheit")
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      const temp = Math.round(data?.current?.temperature_2m);
      const code = Number(data?.current?.weather_code ?? 0);
      if (!Number.isFinite(temp)) return;
      const sky =
        code === 0
          ? "CLEAR & SUNNY"
          : code <= 3
            ? "PARTLY CLOUDY"
            : code <= 48
              ? "COASTAL MARINE LAYER"
              : code <= 67
                ? "RARE SOCAL RAIN"
                : "BREEZY COASTAL SKIES";
      danaPointWeatherLine = `🌊 DANA POINT WEATHER: ${temp}°F & ${sky} • HARBOR BREEZE OFF DOHENY`;
      lastGazetteKey = "";
      syncGazetteTicker();
    })
    .catch(() => {});
}

function getChristmasCountdownLine() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth(); // 11 = Dec
  const day = now.getDate();
  if (month === 11 && day === 25) {
    return "🎄 MERRY CHRISTMAS FROM DANA POINT! SANTA'S SLEIGH LANDING CONFIRMED ON THE ROOF";
  }
  const targetYear = month === 11 && day > 25 ? year + 1 : year;
  const xmas = new Date(targetYear, 11, 25, 0, 0, 0);
  const diffMs = Math.max(0, xmas.getTime() - now.getTime());
  const days = Math.floor(diffMs / 86_400_000);
  const hours = Math.floor((diffMs % 86_400_000) / 3_600_000);
  if (month === 11 && day === 24) {
    return `🎄 CHRISTMAS EVE COUNTDOWN: ${hours} HRS UNTIL SANTA CLEARS ORANGE COUNTY AIRSPACE`;
  }
  if (days <= 14) {
    return `🎄 CHRISTMAS COUNTDOWN: ${days}D ${hours}H UNTIL SANTA HITS DANA POINT`;
  }
  return `🎄 CHRISTMAS COUNTDOWN: ${days} DAYS UNTIL SANTA RETURNS TO DANA POINT`;
}

const HEMET_DISPATCH_LINES = [
  "🌵 HEMET DISPATCH: UNMARKED WHITE VAN CIRCLING APPLEBEE'S FOR 14 HOURS — LOCALS ASSUME IT'S CARL",
  "🌵 HEMET DISPATCH: CITY COUNCIL VOTES 4–1 TO STOP ASKING WHAT'S INSIDE THE LOCKED UNIT ON FLORIDA AVE",
  "🌵 HEMET DISPATCH: STRANGE HUMMING REPORTED BEHIND THE STRIP MALL — CARL INSISTS IT'S JUST A FRIDGE",
  "🌵 HEMET DISPATCH: PAWN SHOP REJECTS 'MINT CONDITION' 1989 TIMESHARE DEED WRITTEN ON A DENNY'S NAPKIN",
  "🌵 HEMET DISPATCH: RESIDENT SWEARS HE SAW CARL SLAP A 'SOLD' SIGN ON A STRAY COYOTE AT DUSK",
];

const NORTH_POLE_PLAYER_LINES = [
  { charId: "frances", line: "🎅 NORTH POLE UPDATE: ELVES RUNNING LOW ON PINK GLITTER PAPER FOR FRANNY'S GIFTS — EMERGENCY REFILL ORDERED" },
  { charId: "sterling", line: "🎅 SANTA'S WORKSHOP: EXTRA BUBBLE WRAP ADDED TO STERLING'S E-BIKE GEAR — JUST IN CASE" },
  { charId: "fiona", line: "🎅 NORTH POLE LOGISTICS: ELVES BAFFLED BY FIONA'S REQUEST FOR 'ONE FRIENDLY SPIDER AND A BALANCE BEAM'" },
  { charId: "florence", line: "🎅 SANTA'S DESK: FLORENCE'S PRESENT PLACED ON TOP SO SHE DOESN'T UNWRAP EVERYONE ELSE'S FIRST" },
  { charId: "andrew", line: "🎅 NORTH POLE ALERT: ELVES POLITELY DECLINED ANDREW'S OFFER TO DONATE 14 FREE GOOGLE WATER BOTTLES" },
  { charId: "allen", line: "🎅 SANTA'S WORKBENCH: ALLEN'S GARAGE ALREADY HAS BETTER TOOLS THAN THE NORTH POLE — ELVES TAKING NOTES" },
  { charId: "courtney", line: "🎅 NORTH POLE RADAR: COURTNEY'S CHRISTMAS LIGHTS VISIBLE AT 35,000 FT — RUDOLPH APPRECIATES THE RUNWAY" },
  { charId: "londynn", line: "🎅 SANTA'S NICE LIST: LONDYNN'S GIFT WRAPPED IN DARK PURPLE WITH ZERO SMILING FAMILY PHOTOS REQUIRED" },
  { charId: "gjo", line: "🎅 NORTH POLE UPDATE: G-JO ALREADY FOUND SANTA'S EXACT SLEIGH THROW BLANKET FOR 65% OFF AT POTTERY BARN" },
  { charId: "gaby", line: "🎅 SANTA'S COFFEE BAR: ELVES BREWING EMERGENCY ESPRESSO FOR GABY BEFORE CHRISTMAS MORNING CHAOS" },
  { charId: "danielle", line: "🎅 NORTH POLE TECH DESK: DANIELLE CONSULTED TO QUANTUM-OPTIMIZE SANTA'S ROUTE — RYAN TRACKING LIVE STATS" },
];

function clearRevealChoreography() {
  for (const t of revealTimers) clearTimeout(t);
  revealTimers = [];
  if (activeRoastAbort) {
    try { activeRoastAbort.abort(); } catch {}
    activeRoastAbort = null;
  }
  activeRoastText = "";
  activeRoastKey = "";
  activeRoastPromise = null;
  document.getElementById("dramaticStampOverlay")?.remove();
}

function triggerWalkOnSplash(charId) {
  if (!charId) return;
  // Anti-mash: only show each character's walk-on banner ONCE per room so rapid character-switching never spams!
  if (walkonSeenChars.has(charId)) return;
  walkonSeenChars.add(charId);
  if (!walkonQueue.includes(charId)) walkonQueue.push(charId);
  if (!walkonActive) drainWalkonQueue();
}

function drainWalkonQueue() {
  if (walkonQueue.length === 0 || state?.mode !== "lobby") {
    walkonQueue.length = 0;
    walkonActive = false;
    return;
  }
  walkonActive = true;
  const charId = walkonQueue.shift();
  const prof = roster.find((c) => c.id === charId);
  const player = Object.values(state?.players || {}).find((p) => p.characterId === charId);
  const name = prof?.name || player?.name;
  if (!name) {
    drainWalkonQueue();
    return;
  }
  const line = prof?.walkOnLine || "Ready to take the crown!";
  const avatar = resolveThemeAvatar(player?.avatar || prof?.avatar || "");
  const color = prof?.color || player?.color || "#facc15";
  const emoji = prof?.signatureEmoji || "⚡";

  document.getElementById("walkonSplash")?.remove();
  const el = document.createElement("div");
  el.id = "walkonSplash";
  el.className = "walkon-splash";
  el.style.setProperty("--walkon-color", color);
  el.innerHTML = `
    ${avatar ? `<img class="pixel-img" src="${esc(avatar)}" alt="${esc(name)}" />` : `<div style="font-size:3rem;">${emoji}</div>`}
    <div style="text-align:left; min-width:0;">
      <div class="pixel-font" style="font-size:0.72rem; color:var(--neon-gold); margin-bottom:6px;">
        ${emoji} CHALLENGER APPROACHING!
      </div>
      <div class="pixel-font" style="font-size:clamp(1.05rem, 2.4vw, 1.55rem); color:#fff; margin-bottom:6px;">
        ${esc(name.toUpperCase())} ENTERS!
      </div>
      <div style="font-size:1.15rem; font-weight:700; font-style:italic; color:#e2e8f0;">
        "${esc(line)}"
      </div>
    </div>
  `;
  document.body.appendChild(el);
  walkonTimers.push(
    setTimeout(() => {
      el.remove();
      drainWalkonQueue();
    }, 1650)
  );
}

function startLiveRoast(key, payload) {
  if (activeRoastAbort) {
    try { activeRoastAbort.abort(); } catch {}
  }
  activeRoastKey = key;
  activeRoastText = "";
  const ctrl = new AbortController();
  activeRoastAbort = ctrl;
  const timeout = setTimeout(() => ctrl.abort(), 4200);
  const p = fetch("/api/roast", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: ctrl.signal,
  })
    .then((r) => (r.ok ? r.json() : { roast: "" }))
    .then((data) => {
      clearTimeout(timeout);
      if (activeRoastKey === key && data?.roast) {
        activeRoastText = String(data.roast).trim();
        // Pre-fetch Gemini WAV audio right now while drumroll plays for 0ms lag!
        arcadeAudio.prefetch(activeRoastText);
      }
      return activeRoastText;
    })
    .catch(() => {
      clearTimeout(timeout);
      return "";
    });
  activeRoastPromise = p;
  return p;
}

function showLiveRoastChyron(roastText) {
  if (!roastText) return;
  const stage = document.querySelector(".stage-card");
  if (!stage) return;
  document.getElementById("liveRoastChyron")?.remove();
  const el = document.createElement("div");
  el.id = "liveRoastChyron";
  el.className = "ai-host-chyron";
  el.innerHTML = `
    <span class="ai-host-badge">🎙️ LIVE HOST</span>
    <div class="ai-host-text">${esc(roastText)}</div>
  `;
  const nextBtn = stage.querySelector("button.btn-lg");
  if (nextBtn) stage.insertBefore(el, nextBtn);
  else stage.appendChild(el);
}

async function speakLiveRoastOrFallback(key, fallbackVoice) {
  let line = activeRoastKey === key && activeRoastText ? activeRoastText : "";
  if (!line && activeRoastKey === key && activeRoastPromise) {
    line = await Promise.race([
      activeRoastPromise,
      new Promise((resolve) => setTimeout(() => resolve(""), 1800)),
    ]);
  }
  if (lastChoreoKey !== key) return;
  if (line) {
    showLiveRoastChyron(line);
    arcadeAudio.speak(line);
  } else if (fallbackVoice) {
    arcadeAudio.speak(fallbackVoice);
  }
}

function renderLaughMeter(labelText = "🔥 LAUGH-O-METER") {
  const stageKey = `${state?.mode}:${state?.[state?.mode]?.phase}:${state?.[state?.mode]?.roundIndex ?? state?.[state?.mode]?.currentMatchupIndex ?? state?.[state?.mode]?.currentPitchIndex ?? 0}`;
  if (stageKey !== lastLaughStageKey) {
    lastLaughStageKey = stageKey;
    laughMeterVal = 10;
  }
  const pct = Math.min(100, Math.max(8, laughMeterVal));
  const isMax = pct >= 96;
  return `
    <div id="laughMeterWrap" class="laugh-meter-wrap ${isMax ? "maxed" : ""}" data-meter-label="${esc(labelText)}">
      <span class="pixel-font" style="font-size:0.62rem; color:var(--neon-gold); white-space:nowrap;">
        ${isMax ? "🤣 CERTIFIED BANGER!" : labelText}
      </span>
      <div class="laugh-meter-track">
        <div id="laughMeterFill" class="laugh-meter-fill" style="width:${pct}%;"></div>
      </div>
      <span id="laughMeterPct" style="font-size:0.78rem; font-weight:800; color:#fef08a; min-width:38px; text-align:right;">${pct}%</span>
    </div>
  `;
}

function boostLaughMeter(amount = 24) {
  const wrap = document.getElementById("laughMeterWrap");
  if (!wrap) return;
  laughMeterVal = Math.min(100, laughMeterVal + amount);
  const fill = document.getElementById("laughMeterFill");
  const pctEl = document.getElementById("laughMeterPct");
  if (fill) fill.style.width = `${laughMeterVal}%`;
  if (pctEl) pctEl.textContent = `${laughMeterVal}%`;
  if (laughMeterVal >= 96) {
    wrap.classList.add("maxed");
    const lbl = wrap.querySelector(".pixel-font");
    if (lbl) lbl.textContent = "🤣 CERTIFIED BANGER!";
    if (Date.now() - laughMeterMaxedAt > 2500) {
      laughMeterMaxedAt = Date.now();
      arcadeAudio.play("streak");
      triggerStageShake();
    }
  }
  if (!laughMeterTimer) {
    laughMeterTimer = setInterval(() => {
      const w = document.getElementById("laughMeterWrap");
      if (!w) {
        clearInterval(laughMeterTimer);
        laughMeterTimer = null;
        laughMeterVal = 12;
        return;
      }
      laughMeterVal = Math.max(10, laughMeterVal - 6);
      const f = document.getElementById("laughMeterFill");
      const p = document.getElementById("laughMeterPct");
      if (f) f.style.width = `${laughMeterVal}%`;
      if (p) p.textContent = `${laughMeterVal}%`;
      if (laughMeterVal < 96) {
        w.classList.remove("maxed");
        const l = w.querySelector(".pixel-font");
        if (l) l.textContent = w.dataset.meterLabel || "🔥 LAUGH-O-METER";
      }
    }, 950);
  }
}

function syncGazetteTicker() {
  const shouldShow =
    Boolean(state) &&
    (state.mode === "lobby" ||
      state.mode === "awards" ||
      state[state.mode]?.phase === "final" ||
      (state.mode === "napkin" && state.napkin?.phase === "results"));

  const existing = document.getElementById("gazetteTicker");
  if (!shouldShow) {
    if (existing) existing.remove();
    document.body.style.paddingBottom = "";
    lastGazetteKey = "";
    return;
  }

  fetchDanaPointWeather();

  const liveLines = Array.isArray(state.newsFeed) ? state.newsFeed : [];
  const connectedCharIds = new Set(Object.values(state.players || {}).map((p) => p.characterId));
  const prioritizedNorthPole = [
    ...NORTH_POLE_PLAYER_LINES.filter((x) => connectedCharIds.has(x.charId)),
    ...NORTH_POLE_PLAYER_LINES.filter((x) => !connectedCharIds.has(x.charId)),
  ].map((x) => x.line);

  // Interleave Dana Point weather, live Christmas countdown, live game headlines, North Pole & Hemet dispatches
  const interleaved = [danaPointWeatherLine, getChristmasCountdownLine(), ...liveLines.slice(0, 3)];
  for (let i = 0; i < 5; i++) {
    if (prioritizedNorthPole[i]) interleaved.push(prioritizedNorthPole[i]);
    if (HEMET_DISPATCH_LINES[i]) interleaved.push(HEMET_DISPATCH_LINES[i]);
  }
  const combined = interleaved.slice(0, 14);
  const key = combined.join("|");
  if (existing && key === lastGazetteKey) return;
  lastGazetteKey = key;

  document.body.style.paddingBottom = "42px";
  const el = existing || document.createElement("div");
  el.id = "gazetteTicker";
  el.className = "gazette-ticker";
  const itemsHtml = combined
    .map((line) => `<span class="gazette-item">${esc(line)}</span><span class="gazette-sep">★</span>`)
    .join("");
  const totalChars = combined.reduce((sum, s) => sum + s.length, 0);
  const scrollSec = Math.max(54, Math.round(totalChars * 0.085));
  el.innerHTML = `
    <div class="gazette-label"><span class="gazette-live-dot"></span>🌊 DANA POINT BULLETIN</div>
    <div class="gazette-track" style="animation-duration:${scrollSec}s;">${itemsHtml}${itemsHtml}</div>
  `;
  if (!existing) document.body.appendChild(el);
}

function scheduleBeat(ms, fn) {
  const t = setTimeout(fn, ms);
  revealTimers.push(t);
  return t;
}

function triggerStageShake() {
  const stage = document.querySelector(".stage-card");
  if (!stage) return;
  stage.classList.remove("tv-shake");
  void stage.offsetWidth;
  stage.classList.add("tv-shake");
}

function showDramaticStamp(text, color = "#facc15", durationMs = 2400) {
  document.getElementById("dramaticStampOverlay")?.remove();
  const el = document.createElement("div");
  el.id = "dramaticStampOverlay";
  el.className = "dramatic-stamp pixel-font";
  el.style.borderColor = color;
  el.style.color = color;
  el.textContent = text;
  document.body.appendChild(el);
  scheduleBeat(durationMs, () => el.remove());
}

function renderVoterChip(player, hidden = false) {
  if (!player) return "";
  return `<span class="voter-chip ${hidden ? "reveal-hidden" : ""}" data-voter-chip="${esc(player.id)}" style="border-color:${esc(player.color || "#facc15")};">
    ${player.avatar ? `<img src="${esc(resolveThemeAvatar(player.avatar))}" alt="" />` : ""}
    <span>${esc(player.name)}</span>
  </span>`;
}

function getRevealChoreoKey() {
  if (!state) return "";
  if (state.mode === "fibbage" && state.fibbage?.phase === "reveal") return `fibbage:r${state.fibbage.roundIndex}`;
  if (state.mode === "caption" && state.caption?.phase === "vote") return `caption:vote:r${state.caption.roundIndex}`;
  if (state.mode === "caption" && state.caption?.phase === "reveal") return `caption:reveal:r${state.caption.roundIndex}`;
  if (state.mode === "blankout" && state.blankout?.phase === "vote") {
    return `blankout:vote:r${state.blankout.round}:m${state.blankout.currentMatchupIndex}`;
  }
  if (state.mode === "blankout" && state.blankout?.phase === "reveal") {
    return `blankout:reveal:r${state.blankout.round}:m${state.blankout.currentMatchupIndex}`;
  }
  if (state.mode === "telephone" && state.telephone?.phase === "reveal") {
    return `telephone:i${state.telephone.revealIndex}`;
  }
  if (state.mode === "telephone" && state.telephone?.phase === "final") {
    return `telephone:final:${state.telephone.chains?.length || 0}`;
  }
  if (state.mode === "hottakes" && state.hottakes?.phase === "reveal") return `hottakes:r${state.hottakes.roundIndex}`;
  if (state.mode === "twotruths" && state.twotruths?.phase === "reveal") return `twotruths:r${state.twotruths.roundIndex}`;
  if (state.mode === "mostlikely" && state.mostlikely?.phase === "reveal") return `mostlikely:r${state.mostlikely.roundIndex}`;
  if (state.mode === "napkin" && state.napkin?.phase === "results") return `napkin:results:r${state.napkin.round}`;
  if (state.mode === "trivia" && state.trivia?.phase === "reveal") return `trivia:reveal:q${state.trivia.questionIndex}`;
  if (state.mode === "xmasclips" && state.xmasclips?.phase === "reveal") return `xmasclips:reveal:q${state.xmasclips.questionIndex}`;
  if (state.mode === "bargain" && state.bargain?.phase === "reveal") return `bargain:reveal:q${state.bargain.questionIndex}`;
  return "";
}

window.onYouTubeIframeAPIReady = () => {
  if (pendingYtClip && state?.mode === "xmasclips" && state.xmasclips?.phase === "question") {
    const q = pendingYtClip;
    pendingYtClip = null;
    mountYouTubeClip(q, true);
  }
};

document.addEventListener(
  "pointerdown",
  () => {
    if (!tvAudioUnlocked) {
      tvAudioUnlocked = true;
      arcadeAudio.unlock();
      document.getElementById("audioUnlockBanner")?.remove();
    }
  },
  { passive: true }
);

function formatOrdinal(n) {
  if (n === 1) return "🥇 1ST";
  if (n === 2) return "🥈 2ND";
  if (n === 3) return "🥉 3RD";
  return `#${n}`;
}

function mountYouTubeClip(q, autoplay = true) {
  const container = document.getElementById("ytPlayerSlot");
  if (!container) return;

  if (ytPlayer && typeof ytPlayer.destroy === "function") {
    try { ytPlayer.destroy(); } catch {}
    ytPlayer = null;
  }

  const autoFlag = autoplay ? 1 : 0;
  const embedFallback = () => {
    const origin = encodeURIComponent(window.location.origin);
    container.innerHTML = `<iframe
      id="ytClipFrame"
      src="https://www.youtube.com/embed/${encodeURIComponent(q.youtubeId)}?autoplay=${autoFlag}&playsinline=1&start=${q.startSec}&end=${q.endSec}&controls=1&rel=0&modestbranding=1&iv_load_policy=3&enablejsapi=1&origin=${origin}"
      allow="autoplay; encrypted-media; fullscreen"
      allowfullscreen
    ></iframe>`;
  };

  if (window.YT && window.YT.Player) {
    container.innerHTML = `<div id="ytPlayerInner" style="width:100%;height:100%;"></div>`;
    ytPlayer = new window.YT.Player("ytPlayerInner", {
      width: "100%",
      height: "100%",
      videoId: q.youtubeId,
      playerVars: {
        autoplay: autoFlag,
        playsinline: 1,
        start: q.startSec,
        end: q.endSec,
        controls: 1,
        rel: 0,
        modestbranding: 1,
        iv_load_policy: 3,
        origin: window.location.origin,
      },
      events: {
        onReady: (ev) => {
          if (!autoplay) return;
          try {
            if (!arcadeAudio.muted) {
              ev.target.unMute();
              ev.target.setVolume(100);
            }
            ev.target.playVideo();
            // Only fall back to muted autoplay if browser actually blocked playback after buffering window
            setTimeout(() => {
              try {
                const st = ev.target.getPlayerState();
                if (st !== 1 && st !== 3) {
                  ev.target.mute();
                  ev.target.playVideo();
                  const btn = document.getElementById("btnUnmuteClip");
                  if (btn) btn.style.display = "inline-flex";
                }
              } catch {}
            }, 2200);
          } catch {}
        },
      },
    });
  } else {
    pendingYtClip = autoplay ? q : null;
    embedFallback();
  }
}

const CARL_QUIPS = [
  "WARNING: Crazy Carl just drove in from the desert — 'Anybody wanna buy a slightly used cactus?'",
  "DESERT ALERT: Crazy Carl just sold you a house in the desert! Pack your bags!",
  "DESERT TRANSMISSION: 'Tell the IRS I'm not here... and pass the chips!'",
  "CRAZY CARL APPEARS: 'I got a great business opportunity in the desert. No questions asked.'",
  "WARNING: Crazy Carl was just politely asked to leave the buffet... again!",
  "CRAZY CARL SAYS: 'Cash only, folks! Nobody needs receipts!'",
  "DESERT ALERT: 'Even I wouldn't buy Aunt Chris's 1970s pantry Velveeta casserole — and I live in the desert!'",
  "CRAZY CARL TRANSMISSION: 'Who needs a timeshare on a dry riverbed? Great views!'",
  "DESERT ALERT: 'I traded my watch for 400 decorative gourds. Best deal of my life!'",
  "CRAZY CARL SAYS: 'If anybody asks, I'm a certified coyote whisperer.'",
  "WARNING: Crazy Carl just listed the family Christmas tree on Craigslist for $4,000!",
  "DESERT TRANSMISSION: 'I don't believe in GPS — I navigate purely by gut instinct and vibes!'",
  "CRAZY CARL APPEARS: 'Just stopped by to borrow a blender, three extension cords, and a kayak!'",
  "DESERT ALERT: 'Remember kids, everything is negotiable if you hold a big enough SOLD sign!'",
];

const CARL_POPUPS = {
  sold: "/avatars/carl_sold.png",
  grumpy: "/avatars/carl_grumpy.webp",
  mad: "/avatars/carl_fist.webp",
  defeated: "/avatars/carl_defeated.webp",
};

function triggerSterlingOverrideOverlay(msg) {
  document.getElementById("sterlingOverrideOverlay")?.remove();
  const target = msg.target || "sterling";
  const outfit = msg.outfit === "christmas" || msg.outfit === "franny" ? msg.outfit : "classic";
  const outfitBadge =
    target === "florence"
      ? "🍼 BABY CHAMPION EDITION"
      : target === "ryan"
        ? "⚽ NOT EVEN HERE EDITION"
        : target === "allen"
          ? "🎀 PRINCESS ALLEN EDITION"
          : target === "frances"
            ? "🎀 ALWAYS PINK EDITION"
            : outfit === "franny"
              ? "🎀 FRANNY PRINCESS EDITION"
              : outfit === "christmas"
                ? "🎄 CHRISTMAS EDITION"
                : "🕹️ CLASSIC EDITION";
  const gifSrc = msg.gifSrc || `/art/${target}_dance_${outfit}.gif`;
  const fbImg = msg.fallbackImg || `/avatars/${target}.jpg`;
  const danceCls = msg.useFallbackDance ? "pixel-img sterling-dance-gif fallback-dance" : "pixel-img sterling-dance-gif";
  const isWomp = msg.sfx === "sad" || target === "ryan";
  const overlay = document.createElement("div");
  overlay.id = "sterlingOverrideOverlay";
  overlay.className = "sterling-override-overlay";
  overlay.innerHTML = `
    <div class="sterling-override-card ${outfit}">
      <div class="sterling-siren-bar pixel-font">${isWomp ? "🎺 PETTY EXECUTIVE OVERRIDE 🎺" : "🚨 OFFICIAL RESULTS OVERTURNED 🚨"}</div>
      <div class="pixel-font sterling-override-title">${esc(msg.headline || "FINE. STERLING WINS.")}</div>
      <div class="sterling-override-sub">${esc(msg.subline || "Management has officially overturned the results.")}</div>
      <div class="sterling-dance-frame">
        <img class="${danceCls}" src="${esc(gifSrc)}" alt="Victory Dance" onerror="if(this.dataset.fb)return;this.dataset.fb='1';this.classList.add('fallback-dance');this.src='${esc(fbImg)}';" />
        <div class="sterling-outfit-tag pixel-font">${outfitBadge}</div>
      </div>
      <div style="display:flex; justify-content:center; gap:12px; margin-top:12px; flex-wrap:wrap;">
        <button id="btnDismissSterling" class="btn btn-gold btn-lg">👑 Fine, Continue</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  if (isWomp) {
    // Classic unthrottled 4-note womp-womp trombone for Ryan!
    arcadeAudio.play("womp");
  } else {
    arcadeAudio.play("slam");
    setTimeout(() => arcadeAudio.play("victory"), 320);
    launchConfetti(target);
  }
  if (msg.voiceLine) {
    setTimeout(() => arcadeAudio.speak(msg.voiceLine), isWomp ? 900 : 450);
  }
  overlay.querySelector("#btnDismissSterling")?.addEventListener("click", () => {
    arcadeAudio.stopVoice();
    arcadeAudio.play("blip");
    overlay.remove();
  });
}

function triggerCarlSoldPopup(variant = "auto") {
  const existing = document.getElementById("carlSoldToasty");
  if (existing) existing.remove();
  const keys = Object.keys(CARL_POPUPS);
  const chosen =
    variant !== "auto" && CARL_POPUPS[variant]
      ? variant
      : keys[Math.floor(Math.random() * keys.length)];
  const img = document.createElement("img");
  img.id = "carlSoldToasty";
  img.src = CARL_POPUPS[chosen];
  img.alt = `Crazy Carl (${chosen})`;
  img.className = `carl-toasty pixel-img${chosen === "mad" ? " carl-shake" : ""}`;
  document.body.appendChild(img);
  setTimeout(() => img.remove(), 3900);
}

function triggerCarlIntrusion(customLine) {
  triggerCarlSoldPopup("auto");
  const existing = document.getElementById("carlIntrusionBanner");
  if (existing) existing.remove();
  if (carlPopupTimer) clearTimeout(carlPopupTimer);

  const line = customLine || CARL_QUIPS[Math.floor(Math.random() * CARL_QUIPS.length)];
  arcadeAudio.play("boss");

  const el = document.createElement("div");
  el.id = "carlIntrusionBanner";
  el.className = "carl-intrusion";
  el.innerHTML = `
    <img class="pixel-img" src="/avatars/carl_grumpy.webp" alt="Crazy Carl" />
    <div style="flex:1; text-align:left;">
      <div class="pixel-font" style="color:#facc15; font-size:0.78rem; margin-bottom:6px;">
        😈 CRAZY CARL INTRUSION!
      </div>
      <div style="font-size:1.1rem; font-weight:700; color:#fff;">${esc(line)}</div>
    </div>
    <button class="btn btn-ghost btn-sm" id="btnDismissCarl">✕</button>
  `;
  document.body.appendChild(el);
  document.getElementById("btnDismissCarl")?.addEventListener("click", () => el.remove());
  carlPopupTimer = setTimeout(() => el.remove(), 7500);
}

const STYLE_BADGE = {
  standard: "",
  christmas: "🎄",
  franny: "🎀",
};

function resolveThemeAvatar(src) {
  if (!src) return src;
  const suffix = state?.christmasMode ? "_christmas.jpg" : state?.pinkMode ? "_pink.jpg" : "";
  if (!suffix) return src;
  const m = String(src).match(/^(\/avatars\/(?!carl_)[a-z0-9]+)(?:_(?:standard|christmas|superhero|pink))?\.jpg$/i);
  return m ? `${m[1]}${suffix}` : src;
}

function avatarImgTag(src, fallback, alt, extraAttrs = "") {
  const effectiveSrc = resolveThemeAvatar(src || fallback);
  const safeFallback = esc(fallback || src || "");
  return `<img class="pixel-img" decoding="async" src="${esc(effectiveSrc)}" alt="${esc(alt)}" onerror="if(this.dataset.fb)return;this.dataset.fb='1';this.src='${safeFallback}';" ${extraAttrs} />`;
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getPlayUrl(code) {
  return `${window.location.origin}/play?room=${encodeURIComponent(code)}`;
}

function getQrUrl(url) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=6&data=${encodeURIComponent(url)}`;
}

let isFreshSession = false;

async function initRoom() {
  const params = new URLSearchParams(window.location.search);
  const keepExisting = params.get("keep") === "1";
  const prevCode = (params.get("room") || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  let code = keepExisting ? prevCode : "";

  if (!code) {
    // Jackbox-style: opening or refreshing the TV host screen ALWAYS creates a brand-new empty room!
    isFreshSession = true;
    try {
      const qs = prevCode ? `?exclude=${encodeURIComponent(prevCode)}` : "";
      const res = await fetch(`/api/room/new${qs}`, { cache: "no-store" });
      const data = await res.json();
      code = data.roomCode;
    } catch {
      code = "PLAY";
    }
    const demoSuffix = isDemoMode ? "&demo=1" : "";
    const nextUrl = `${window.location.pathname}?room=${code}${demoSuffix}`;
    window.history.replaceState({}, "", nextUrl);
  }

  roomCode = code;
  connectSocket();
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
  const freshParam = isFreshSession ? "&fresh=1" : "";
  isFreshSession = false;
  const wsUrl = `${proto}//${window.location.host}/ws/${roomCode}?role=host${freshParam}`;
  const sock = new WebSocket(wsUrl);
  ws = sock;

  sock.onopen = () => {
    document.getElementById("reconnectPill")?.remove();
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
    if (msg.type === "reaction") {
      spawnFloatingReaction(msg.emoji, msg.fromName, msg.color, msg.avatar);
      return;
    }
    if (msg.type === "carl_attack") {
      triggerCarlIntrusion(`🌵 ${msg.fromName} sicked Crazy Carl on ${msg.targetName}!`);
      return;
    }
    if (msg.type === "spin_wheel" && msg.chosen) {
      triggerSpinWheelOverlay(msg.chosen, msg.options || []);
      return;
    }
    if (msg.type === "sterling_override") {
      triggerSterlingOverrideOverlay(msg);
      return;
    }
    if (msg.type === "state") {
      state = msg.state;
      roster = msg.roster || roster;
      if (msg.worlds) worlds = msg.worlds;
      arcadeAudio.setVoiceStyle(state.pinkMode ? "franny" : "british");

      if (state.lastEvent && state.lastEvent.id !== lastEventId) {
        lastEventId = state.lastEvent.id;
        // Stop any in-progress announcer line immediately when moving to a new phase/round!
        const nonInterrupting = new Set([
          "trivia_locked",
          "xmasclips_locked",
          "gauntlet_locked",
          "mostlikely_locked",
          "bargain_locked",
          "napkin_submitted",
          "napkin_voted",
          "blankout_submitted",
          "blankout_voted",
          "telephone_locked",
          "telephone_voted",
          "caption_locked",
          "caption_voted",
          "fibbage_locked",
          "fibbage_voted",
          "twotruths_locked",
          "twotruths_voted",
          "hottakes_voted",
          "player_joined",
          "player_left",
          "player_presence",
          "style_changed",
          "spice_changed",
          "team_mode_changed",
          "team_swapped",
        ]);
        if (!nonInterrupting.has(state.lastEvent.type)) {
          arcadeAudio.stopVoice();
          document.getElementById("carlIntrusionBanner")?.remove();
          document.getElementById("sterlingOverrideOverlay")?.remove();
        }
        // Defer voice/sfx on choreographed dramatic reveals so the announcer NEVER spoils the drumroll!
        const choreoDeferred = new Set([
          "fibbage_reveal",
          "hottakes_reveal",
          "twotruths_reveal",
          "blankout_reveal",
          "caption_reveal",
          "telephone_reveal",
          "telephone_reveal_next",
          "telephone_final",
          "mostlikely_reveal",
          "napkin_results",
          "trivia_reveal",
          "xmasclips_reveal",
          "bargain_reveal",
        ]);
        if (choreoDeferred.has(state.lastEvent.type)) {
          pendingRevealAnnounce = state.lastEvent.announce || "";
          pendingRevealSfx = state.lastEvent.sfx || "";
          pendingRevealWinner = state.lastEvent.winnerCharId || "";
        } else {
          pendingRevealAnnounce = "";
          pendingRevealSfx = "";
          pendingRevealWinner = "";
          if (state.lastEvent.sfx) {
            arcadeAudio.play(state.lastEvent.sfx);
            if (state.lastEvent.sfx === "victory") launchConfetti(state.lastEvent.winnerCharId);
          }
          if (state.lastEvent.announce) arcadeAudio.speak(state.lastEvent.announce);
        }

        // Mortal Kombat "TOASTY!" style Carl pop-up moments!
        if (
          (state.lastEvent.type === "trivia_final" && state.trivia?.escapeCarl) ||
          (state.lastEvent.type === "blankout_final" && state.blankout?.worldId === "carl_desert")
        ) {
          triggerCarlSoldPopup("defeated");
        } else if (
          state.lastEvent.type === "napkin_results" ||
          (state.lastEvent.type === "trivia_reveal" && state.lastEvent.sfx === "boss")
        ) {
          triggerCarlSoldPopup("sold");
        } else if (
          (state.lastEvent.type === "blankout_reveal" || state.lastEvent.type === "trivia_reveal") &&
          Math.random() < 0.22
        ) {
          triggerCarlSoldPopup("grumpy");
        }

        // Smash-Bros Character Walk-On Intro when a family member joins the lobby!
        if (state.lastEvent.type === "player_joined" && state.mode === "lobby" && state.lastEvent.winnerCharId) {
          triggerWalkOnSplash(state.lastEvent.winnerCharId);
        }

        // Subtle 22% chance of a surprise Boss Carl intrusion when returning to lobby!
        if (state.lastEvent.type === "return_lobby" && Math.random() < 0.22) {
          setTimeout(() => triggerCarlIntrusion(), 900);
        }
      }

      // Avoid restarting the YouTube player when players lock in answers during the same clip
      if (state.mode === "xmasclips" && state.xmasclips && state.xmasclips.phase === "question") {
        const ytKey = `q${state.xmasclips.questionIndex}:${state.xmasclips.questions[state.xmasclips.questionIndex]?.youtubeId}`;
        if (ytKey === activeYtKey) {
          const strip = document.getElementById("xmasPlayerStrip");
          if (strip) {
            strip.innerHTML = Object.values(state.players)
              .map((p) => {
                const ans = state.xmasclips.answers[p.id];
                const extra = ans ? `${formatOrdinal(ans.order)} locked!` : "";
                return renderAvatarChip(p, Boolean(ans), extra);
              })
              .join("");
            return;
          }
        }
        activeYtKey = ytKey;
      } else {
        activeYtKey = "";
      }

      // Fast in-place patch for mid-round lock/vote events: ZERO image flicker & ZERO interrupted animations!
      const stripOnlyEvents = new Set([
        "trivia_locked",
        "gauntlet_locked",
        "mostlikely_locked",
        "bargain_locked",
        "napkin_submitted",
        "napkin_voted",
        "blankout_submitted",
        "blankout_voted",
        "telephone_locked",
        "telephone_voted",
        "caption_locked",
        "caption_voted",
        "fibbage_locked",
        "fibbage_voted",
        "twotruths_locked",
        "twotruths_voted",
        "hottakes_voted",
        "player_presence",
      ]);
      if (state.lastEvent && state.lastEvent.type === "player_presence" && state.mode !== "lobby") {
        tryPatchPlayerStatusStrip();
        updateWaitingBanner();
        return;
      }
      if (state.lastEvent && stripOnlyEvents.has(state.lastEvent.type) && tryPatchPlayerStatusStrip()) {
        updateWaitingBanner();
        return;
      }

      render();
      syncTimer();
    }
  };

  sock.onclose = () => {
    if (ws !== sock) return;
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    if (!document.getElementById("reconnectPill")) {
      const pill = document.createElement("div");
      pill.id = "reconnectPill";
      pill.className = "reconnect-pill";
      pill.textContent = "🔄 Reconnecting to party...";
      document.body.appendChild(pill);
    }
    reconnectTimer = setTimeout(connectSocket, 1200);
  };
}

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
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function getTeamMeta(mode) {
  if (mode === "boys_girls") return { a: { label: "Boys", emoji: "⚡" }, b: { label: "Girls", emoji: "👑" } };
  if (mode === "kids_adults") return { a: { label: "Kids", emoji: "🚀" }, b: { label: "Grown-Ups", emoji: "🏆" } };
  if (mode === "families") return { a: { label: "Mitraks", emoji: "🌲" }, b: { label: "Locontes", emoji: "☀️" } };
  return null;
}

function getPlayerTeamKey(player) {
  const tm = state?.teamMode || "solo";
  if (tm === "solo") return null;
  if (player.teamOverride === "a" || player.teamOverride === "b") return player.teamOverride;
  const prof = roster.find((c) => c.id === player.characterId);
  if (tm === "boys_girls") return prof?.gender === "boy" ? "a" : "b";
  if (tm === "kids_adults") return prof?.ageGroup === "kid" ? "a" : "b";
  if (tm === "families") return prof?.familyTeam === "mitrak" ? "a" : "b";
  return "a";
}

function renderTeamTugBar(players) {
  const tm = state?.teamMode || "solo";
  const meta = getTeamMeta(tm);
  if (!meta || !players.length) return "";
  let scoreA = 0;
  let scoreB = 0;
  let countA = 0;
  let countB = 0;
  for (const p of players) {
    if (getPlayerTeamKey(p) === "a") {
      scoreA += p.score || 0;
      countA++;
    } else {
      scoreB += p.score || 0;
      countB++;
    }
  }
  const total = scoreA + scoreB;
  const pctA = total > 0 ? Math.max(12, Math.min(88, Math.round((scoreA / total) * 100))) : 50;
  const pctB = 100 - pctA;
  const leaderText =
    scoreA === scoreB
      ? "TIED!"
      : scoreA > scoreB
      ? `${meta.a.emoji} ${meta.a.label} lead!`
      : `${meta.b.emoji} ${meta.b.label} lead!`;
  return `
    <div class="team-tug-bar">
      <div class="team-tug-labels">
        <span style="color:#60a5fa;">${meta.a.emoji} ${meta.a.label} (${countA}): <strong>${scoreA}</strong></span>
        <span class="pixel-font" style="font-size:0.65rem; color:var(--neon-gold);">${leaderText}</span>
        <span style="color:#f472b6;"><strong>${scoreB}</strong> :${meta.b.label} (${countB}) ${meta.b.emoji}</span>
      </div>
      <div class="team-tug-track">
        <div class="team-tug-fill-a" style="width:${pctA}%;"></div>
        <div class="team-tug-fill-b" style="width:${pctB}%;"></div>
      </div>
    </div>
  `;
}

function launchConfetti(winnerCharId) {
  const prof = winnerCharId ? roster.find((c) => c.id === winnerCharId) : null;
  const colors = prof
    ? [prof.color, "#facc15", "#ffffff", "#ec4899", "#22d3ee"]
    : ["#facc15", "#ec4899", "#22d3ee", "#4ade80", "#f97316", "#a855f7"];

  for (let i = 0; i < 32; i++) {
    const piece = document.createElement("div");
    piece.className = "confetti-piece";
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = colors[i % colors.length];
    piece.style.animationDelay = `${(Math.random() * 0.5).toFixed(2)}s`;
    piece.style.animationDuration = `${(1.8 + Math.random() * 1.1).toFixed(2)}s`;
    document.body.appendChild(piece);
    setTimeout(() => piece.remove(), 3200);
  }

  // Signature character emoji rain + victory banner!
  if (prof?.victoryEmojis?.length) {
    for (let i = 0; i < 16; i++) {
      const em = document.createElement("div");
      em.className = "confetti-emoji";
      em.textContent = prof.victoryEmojis[i % prof.victoryEmojis.length];
      em.style.left = `${4 + Math.random() * 92}%`;
      em.style.animationDelay = `${(Math.random() * 0.65).toFixed(2)}s`;
      em.style.animationDuration = `${(2.0 + Math.random() * 1.1).toFixed(2)}s`;
      document.body.appendChild(em);
      setTimeout(() => em.remove(), 3400);
    }
    document.getElementById("victoryBannerToast")?.remove();
    const toast = document.createElement("div");
    toast.id = "victoryBannerToast";
    toast.className = "victory-banner-toast";
    toast.style.borderColor = prof.color || "var(--neon-gold)";
    toast.innerHTML = `
      <img src="${esc(prof.avatar)}" alt="${esc(prof.name)}" />
      <div style="text-align:left;">
        <div class="pixel-font" style="font-size:0.75rem; color:var(--neon-gold);">${prof.signatureEmoji || "🏆"} ${esc(prof.name.toUpperCase())}</div>
        <div style="font-size:0.95rem; font-weight:800; color:#fff;">${esc(prof.victoryBanner || "CHAMPION!")}</div>
      </div>
    `;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3100);
  }
}

function spawnFloatingReaction(emoji, fromName, color, avatar) {
  arcadeAudio.playReaction(emoji);
  boostLaughMeter(emoji === "👏" || emoji === "😂" || emoji === "🔥" ? 26 : 18);
  const el = document.createElement("div");
  el.className = "floating-reaction";
  const leftPct = 10 + Math.random() * 80;
  el.style.left = `${leftPct}%`;
  el.innerHTML = `
    <div class="rx-emoji">${esc(emoji)}</div>
    <div class="rx-badge-row" style="border-color:${esc(color || "#facc15")};">
      ${avatar ? `<img class="rx-avatar" src="${esc(avatar)}" alt="" />` : ""}
      <span>${esc(fromName || "")}</span>
    </div>
  `;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2700);
}

function triggerSpinWheelOverlay(chosen, options) {
  document.getElementById("spinWheelModal")?.remove();
  const pool = options.length ? options : [`${chosen.emoji} ${chosen.label}`];
  const modal = document.createElement("div");
  modal.id = "spinWheelModal";
  modal.style.cssText =
    "position:fixed;inset:0;z-index:3200;background:rgba(9,13,22,0.88);display:flex;align-items:center;justify-content:center;padding:24px;animation:popIn 0.2s ease;";
  modal.innerHTML = `
    <div class="arcade-panel" style="padding:28px 34px; text-align:center; border-color:var(--neon-gold); max-width:560px; width:100%;">
      <div class="pixel-font" style="color:var(--neon-cyan); font-size:0.85rem; margin-bottom:14px;">🎡 SPINNING THE ARCADE WHEEL...</div>
      <div id="spinWheelSlot" class="pixel-font" style="font-size:clamp(1rem,2.6vw,1.5rem); color:var(--neon-gold); padding:22px 16px; border-radius:14px; background:rgba(15,23,42,0.92); border:4px solid var(--neon-pink); min-height:78px; display:grid; place-items:center;">
        ${esc(pool[0])}
      </div>
      <div id="spinWheelSub" style="margin-top:12px; font-size:0.95rem; color:var(--text-dim);">Hold onto your controllers!</div>
    </div>
  `;
  document.body.appendChild(modal);

  const slot = modal.querySelector("#spinWheelSlot");
  const sub = modal.querySelector("#spinWheelSub");
  const delays = [55, 60, 65, 75, 85, 95, 110, 130, 155, 185, 225, 280];
  let step = 0;

  const nextTick = () => {
    if (!document.getElementById("spinWheelModal")) return;
    if (step < delays.length) {
      if (slot) slot.textContent = pool[Math.floor(Math.random() * pool.length)];
      arcadeAudio.play("wheel");
      const d = delays[step++];
      setTimeout(nextTick, d);
    } else {
      if (slot) {
        slot.textContent = `${chosen.emoji} ${chosen.label}!`;
        slot.style.borderColor = "#4ade80";
        slot.style.color = "#4ade80";
      }
      if (sub) sub.textContent = "Launching game now! 🚀";
      arcadeAudio.play("fanfare");
      setTimeout(() => {
        modal.remove();
        send({ type: "start_game", game: chosen.game, worldId: chosen.worldId });
      }, 950);
    }
  };
  nextTick();
}

function formatNameList(names) {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

function getWaitingInfo() {
  if (!state) return null;
  const players = Object.values(state.players || {}).filter((p) => p.connected !== false);
  const pool = players.length ? players : Object.values(state.players || {});
  if (pool.length === 0) return null;

  let deadline = null;
  let totalSec = 25;
  let waiting = [];

  if (state.mode === "napkin" && state.napkin) {
    const n = state.napkin;
    if (n.phase === "draw") {
      deadline = n.deadline;
      totalSec = 65;
      waiting = pool.filter((p) => !n.submissions[p.id]);
    } else if (n.phase === "vote") {
      deadline = n.deadline;
      totalSec = 22;
      waiting = pool.filter((p) => !n.votes[p.id]);
    }
  } else if (state.mode === "trivia" && state.trivia && state.trivia.phase === "question") {
    deadline = state.trivia.deadline;
    totalSec = 18;
    waiting = pool.filter((p) => !state.trivia.answers[p.id]);
  } else if (state.mode === "blankout" && state.blankout) {
    const b = state.blankout;
    if (b.phase === "write") {
      deadline = b.deadline;
      totalSec = 45;
      waiting = pool.filter((p) =>
        b.matchups.some((mu) => mu.playerIds.includes(p.id) && !mu.answers[p.id])
      );
    } else if (b.phase === "vote") {
      deadline = b.deadline;
      totalSec = 18;
      const mu = b.matchups[b.currentMatchupIndex];
      if (mu) {
        const eligible = pool.length <= 2 ? pool : pool.filter((p) => !mu.playerIds.includes(p.id));
        waiting = eligible.filter((p) => !mu.votes[p.id]);
      }
    }
  } else if (state.mode === "gauntlet" && state.gauntlet && state.gauntlet.phase === "play") {
    deadline = state.gauntlet.deadline;
    totalSec = 20;
    waiting = pool.filter((p) => !state.gauntlet.results[p.id]);
  } else if (state.mode === "xmasclips" && state.xmasclips && state.xmasclips.phase === "question") {
    deadline = state.xmasclips.deadline;
    totalSec = 25;
    waiting = pool.filter((p) => !state.xmasclips.answers[p.id]);
  } else if (state.mode === "mostlikely" && state.mostlikely && state.mostlikely.phase === "vote") {
    deadline = state.mostlikely.deadline;
    totalSec = 18;
    waiting = pool.filter((p) => !state.mostlikely.votes[p.id]);
  } else if (state.mode === "bargain" && state.bargain && state.bargain.phase === "question") {
    deadline = state.bargain.deadline;
    totalSec = 18;
    waiting = pool.filter((p) => !state.bargain.answers[p.id]);
  } else if (state.mode === "telephone" && state.telephone) {
    const tp = state.telephone;
    if (tp.phase === "write") {
      deadline = tp.deadline;
      totalSec = 30;
      waiting = pool.filter((p) => tp.chains.some((c) => c.ownerId === p.id && !c.prompt));
    } else if (tp.phase === "draw") {
      deadline = tp.deadline;
      totalSec = 40;
      waiting = pool.filter((p) => tp.chains.some((c) => c.drawerId === p.id && !c.drawing));
    } else if (tp.phase === "guess") {
      deadline = tp.deadline;
      totalSec = 25;
      waiting = pool.filter((p) => tp.chains.some((c) => c.guesserId === p.id && !c.guess));
    } else if (tp.phase === "vote") {
      deadline = tp.deadline;
      totalSec = 18;
      waiting = pool.filter((p) => !tp.votes[p.id]);
    }
  } else if (state.mode === "caption" && state.caption) {
    const cp = state.caption;
    if (cp.phase === "write") {
      deadline = cp.deadline;
      totalSec = 38;
      waiting = pool.filter((p) => !cp.captions[p.id]);
    } else if (cp.phase === "vote") {
      deadline = cp.deadline;
      totalSec = 18;
      waiting = pool.filter((p) => !cp.votes[p.id]);
    }
  } else if (state.mode === "fibbage" && state.fibbage) {
    const fb = state.fibbage;
    if (fb.phase === "write") {
      deadline = fb.deadline;
      totalSec = 35;
      waiting = pool.filter((p) => !fb.lies[p.id]);
    } else if (fb.phase === "vote") {
      deadline = fb.deadline;
      totalSec = 20;
      waiting = pool.filter((p) => !fb.votes[p.id]);
    }
  } else if (state.mode === "twotruths" && state.twotruths) {
    const tt = state.twotruths;
    const spotId = tt.spotlightOrder[tt.roundIndex];
    if (tt.phase === "write") {
      deadline = tt.deadline;
      totalSec = 90;
      waiting = pool.filter((p) => !tt.submitted?.[p.id]);
    } else if (tt.phase === "vote") {
      deadline = tt.deadline;
      totalSec = 22;
      const eligible = pool.length > 1 ? pool.filter((p) => p.id !== spotId) : pool;
      waiting = eligible.filter((p) => !tt.votes[p.id]);
    }
  } else if (state.mode === "hottakes" && state.hottakes && state.hottakes.phase === "vote") {
    deadline = state.hottakes.deadline;
    totalSec = 16;
    waiting = pool.filter((p) => !state.hottakes.votes[p.id]);
  }

  if (!deadline || waiting.length === 0) return null;
  const secsLeft = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  return {
    names: waiting.map((p) => p.name),
    secsLeft,
    totalSec,
  };
}

function updateWaitingBanner() {
  const hostStage = document.querySelector(".stage-card");
  let banner = document.getElementById("waitingBanner");
  const info = getWaitingInfo();
  const shouldShow =
    Boolean(info) &&
    info.secsLeft > 0 &&
    info.secsLeft <= Math.ceil(info.totalSec * 0.5);

  if (!hostStage || !shouldShow) {
    if (banner) banner.remove();
    return;
  }

  if (!banner) {
    banner = document.createElement("div");
    banner.id = "waitingBanner";
    const strip = hostStage.querySelector(".player-status-strip");
    if (strip) hostStage.insertBefore(banner, strip);
    else hostStage.appendChild(banner);
  }

  const urgent = info.secsLeft <= 10;
  const listStr = formatNameList(info.names);
  banner.style.cssText = `
    padding: 8px 18px;
    border-radius: 999px;
    font-weight: 700;
    font-size: 1rem;
    border: 2px solid ${urgent ? "#ef4444" : "#facc15"};
    background: ${urgent ? "rgba(127, 29, 29, 0.78)" : "rgba(113, 63, 18, 0.55)"};
    color: ${urgent ? "#fecaca" : "#fef08a"};
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
    animation: ${urgent ? "pulse 0.6s infinite alternate" : "none"};
  `;
  banner.textContent = urgent
    ? `🚨 Hurry up, ${listStr}! Lock it in!`
    : `⏳ Still waiting on ${listStr}...`;
}

function syncTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  const deadline = getActiveDeadline();
  updateWaitingBanner();
  if (!deadline) {
    arcadeAudio.setMusicFast(false);
    return;
  }

  const tick = (playSfx) => {
    const el = document.getElementById("countdownPill");
    if (!el) {
      arcadeAudio.setMusicFast(false);
      return;
    }
    const secs = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    el.textContent = `⏱ ${secs}s`;
    const isUrgent = secs <= 5 && secs > 0;
    el.classList.toggle("urgent", isUrgent);
    arcadeAudio.setMusicFast(isUrgent);
    if (playSfx && isUrgent) arcadeAudio.play("tick");
    updateWaitingBanner();
  };
  tick(false);
  timerInterval = setInterval(() => tick(true), 1000);
}

function getActiveDeadline() {
  if (!state) return null;
  if (state.mode === "napkin" && state.napkin && (state.napkin.phase === "draw" || state.napkin.phase === "vote")) {
    return state.napkin.deadline;
  }
  if (state.mode === "trivia" && state.trivia && state.trivia.phase === "question") {
    return state.trivia.deadline;
  }
  if (state.mode === "blankout" && state.blankout && (state.blankout.phase === "write" || state.blankout.phase === "vote")) {
    return state.blankout.deadline;
  }
  if (state.mode === "gauntlet" && state.gauntlet && state.gauntlet.phase === "play") {
    return state.gauntlet.deadline;
  }
  if (state.mode === "xmasclips" && state.xmasclips && state.xmasclips.phase === "question") {
    return state.xmasclips.deadline;
  }
  if (state.mode === "mostlikely" && state.mostlikely && state.mostlikely.phase === "vote") {
    return state.mostlikely.deadline;
  }
  if (state.mode === "bargain" && state.bargain && state.bargain.phase === "question") {
    return state.bargain.deadline;
  }
  if (state.mode === "telephone" && state.telephone && ["write", "draw", "guess", "vote"].includes(state.telephone.phase)) {
    return state.telephone.deadline;
  }
  if (state.mode === "caption" && state.caption && (state.caption.phase === "write" || state.caption.phase === "vote")) {
    return state.caption.deadline;
  }
  if (state.mode === "fibbage" && state.fibbage && (state.fibbage.phase === "write" || state.fibbage.phase === "vote")) {
    return state.fibbage.deadline;
  }
  if (state.mode === "twotruths" && state.twotruths && (state.twotruths.phase === "write" || state.twotruths.phase === "vote")) {
    return state.twotruths.deadline;
  }
  if (state.mode === "hottakes" && state.hottakes && state.hottakes.phase === "vote") {
    return state.hottakes.deadline;
  }
  return null;
}

function renderTopbar() {
  const inGame = state && state.mode !== "lobby";
  const shownCode =
    state?.displayCode ||
    (state?.spiceLevel === "nc17" && state?.spicyCode ? state.spicyCode : roomCode);
  return `
    <header class="tv-topbar">
      <div class="brand-title">
        <button id="btnSummonCarl" style="background:none;border:0;font-size:2.2rem;cursor:pointer;padding:0;" title="Mitrak Family Party">🕹️</button>
        <div>
          <h1 class="pixel-font">MITRAK FAMILY PARTY</h1>
        </div>
      </div>

      <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
        <div class="room-pill ${state?.spiceLevel === "nc17" ? "nc17" : ""}">
          <span style="font-size:0.85rem; color:var(--text-dim);">${state?.spiceLevel === "nc17" ? "🔥 ROOM" : "ROOM"}</span>
          <span class="room-code-text">${esc(shownCode)}</span>
        </div>
        ${
          !inGame
            ? `<button class="btn btn-ghost btn-sm" id="btnNewRoom" title="Start a brand-new empty room &amp; QR code">🔄 New Room</button>`
            : ""
        }
        <button class="btn btn-ghost btn-sm" id="btnSound" title="Toggle Sound &amp; Voice">
          ${arcadeAudio.muted ? "🔇" : "🔊"}
        </button>
        <button class="btn ${arcadeAudio.musicEnabled ? "btn-gold" : "btn-ghost"} btn-sm" id="btnMusic" title="Toggle Music (${esc(arcadeAudio.getTrackLabel())})">
          🎵
        </button>
        <button class="btn btn-ghost btn-sm" id="btnFullscreen" title="Fullscreen TV Mode (F)">
          ⛶
        </button>
        ${
          isDemoMode
            ? `<button class="btn ${demoBots.count > 0 ? "btn-gold" : "btn-cyan"} btn-sm" id="btnDemoBots" title="Spawn or remove test bot players">
                ${demoBots.count > 0 ? `🤖 Clear Bots (${demoBots.count})` : "🤖 +3 Bots"}
              </button>
              <a class="btn btn-ghost btn-sm" href="/play?room=${encodeURIComponent(roomCode)}&as=solo" target="_blank" rel="noopener" style="text-decoration:none;">
                📱 Test Phone
              </a>`
            : ""
        }
        ${
          inGame
            ? `<button class="btn btn-pink btn-sm" id="btnBackLobby">🏠 Home</button>`
            : ""
        }
      </div>
    </header>
  `;
}

function renderLobby() {
  const players = Object.values(state.players);
  const claimedByChar = new Map();
  const guests = [];
  for (const p of players) {
    if (p.characterId.startsWith("guest-")) {
      guests.push(p);
    } else {
      claimedByChar.set(p.characterId, p);
    }
  }

  const playUrl = getPlayUrl(roomCode);
  const canStart = players.length >= 1;

  return `
    <div class="lobby-grid">
      <section class="arcade-panel" style="padding:18px;">
        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:14px; flex-wrap:wrap; gap:8px;">
          <div class="pixel-font" style="color:var(--neon-gold); font-size:0.88rem;">
            ★ PLAYERS (${players.length} READY)
          </div>
          ${
            players.some((p) => p.score > 0)
              ? `<button class="btn btn-ghost btn-sm" id="btnResetScores">Reset Scores</button>`
              : `<span style="color:var(--text-dim); font-size:0.95rem;">Scan the QR code &amp; tap your face!</span>`
          }
        </div>

        <div class="roster-grid">
          ${roster
            .map((char) => {
              const p = claimedByChar.get(char.id);
              const claimed = Boolean(p);
              const activeStyle = claimed ? p.avatarStyle || "standard" : "standard";
              const imgSrc = claimed ? p.avatar || char.avatar : char.avatar;
              const badge = STYLE_BADGE[activeStyle] || "";
              const tMeta = getTeamMeta(state.teamMode || "solo");
              const tKey = p && tMeta ? getPlayerTeamKey(p) : null;
              return `
                <div class="char-card ${claimed ? "claimed" : "unclaimed"}" style="--char-color:${char.color};">
                  ${badge ? `<div class="char-style-badge">${badge}</div>` : ""}
                  ${p && p.score > 0 ? `<div class="char-score-badge">${p.score}</div>` : ""}
                  <div class="char-avatar-wrap">
                    ${avatarImgTag(imgSrc, char.avatar, char.name)}
                    ${claimed ? `<div class="ready-stamp">${p.isVip ? "👑 VIP" : "READY!"}</div>` : ""}
                  </div>
                  <div class="char-name">${esc(char.name)}</div>
                  <div class="char-title">${tKey && tMeta ? `<span class="team-badge-pill team-badge-${tKey}">${tMeta[tKey].emoji} ${tMeta[tKey].label}</span>` : esc(char.title)}</div>
                </div>
              `;
            })
            .join("")}
        </div>

        ${
          guests.length > 0
            ? `
          <div style="margin-top:14px; display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
            <span class="pixel-font" style="font-size:0.65rem; color:var(--neon-cyan);">GUESTS:</span>
            ${guests
              .map(
                (g) => `
              <div class="mini-player done">
                <span style="font-size:1.3rem;">⭐</span>
                <strong>${esc(g.name)}</strong>
                ${g.score > 0 ? `<span style="color:var(--neon-gold);">${g.score}</span>` : ""}
              </div>
            `
              )
              .join("")}
          </div>
        `
            : ""
        }
      </section>

      <aside class="sidebar-stack">
        <div class="arcade-panel qr-card">
          <div class="pixel-font" style="font-size:0.78rem; color:var(--neon-cyan);">JOIN ON YOUR PHONE</div>
          <div class="qr-box">
            <img src="${getQrUrl(playUrl)}" alt="Join QR Code" />
          </div>
          <div style="font-size:0.95rem; color:var(--text-dim);">
            <strong style="color:#fff;">${esc(window.location.host)}</strong>
          </div>
        </div>

        <div class="arcade-panel" style="padding:16px;">
          ${renderTvGamePicker(canStart)}
          ${
            !canStart
              ? `<div style="margin-top:10px; font-size:0.85rem; color:var(--text-dim); text-align:center;">Waiting for players to join...</div>`
              : ""
          }
        </div>
      </aside>
    </div>
  `;
}

function renderTvGamePicker(canStart) {
  const dis = canStart ? "" : "disabled";
  const spice = state.spiceLevel || "pg";
  const tm = state.teamMode || "solo";
  const tab = activeCategory === "more" ? "more" : activeCategory === "worlds" ? "worlds" : "top";

  const teamLabels = {
    solo: "👤 Solo (Free-for-All)",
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
  const gjo = roster.find((c) => c.id === "gjo");
  const gabyWorld = worlds["gaby_therapy"];
  const gabyChar = roster.find((c) => c.id === "gaby");

  let tabContent = "";
  if (tab === "top") {
    tabContent = `
      <div class="game-cards" style="gap:8px;">
        <button class="game-cartridge cart-blankout" data-start="caption" ${dis}>
          <div class="emoji">🖼️</div>
          <div class="g-title" style="margin:0;">CAPTION CARL</div>
        </button>
        <button class="game-cartridge cart-trivia" data-start="fibbage" ${dis}>
          <div class="emoji">🕵️</div>
          <div class="g-title" style="margin:0;">FAMILY FIBBAGE</div>
        </button>
        <button class="game-cartridge cart-gauntlet" data-start="hottakes" ${dis}>
          <div class="emoji">🔥</div>
          <div class="g-title" style="margin:0;">HOT TAKE SHOWDOWN</div>
        </button>
        <button class="game-cartridge cart-napkin" data-start="telephone" ${dis}>
          <div class="emoji">📞</div>
          <div class="g-title" style="margin:0;">TELEPHONE PICTIONARY</div>
        </button>
        <button class="game-cartridge cart-blankout" data-start="blankout" ${dis}>
          <div class="emoji">💬</div>
          <div class="g-title" style="margin:0;">FAMILY BLANK-OUT</div>
        </button>
        <button class="game-cartridge cart-napkin" data-start="napkin" data-world="courtney_tattoo" ${dis}>
          <div class="emoji">🌹</div>
          <div class="g-title" style="margin:0;">TATTOO PARLOR</div>
        </button>
      </div>
    `;
  } else if (tab === "more") {
    tabContent = `
      <div class="game-cards" style="gap:8px;">
        <button class="game-cartridge cart-napkin" data-start="twotruths" ${dis}>
          <div class="emoji">🎭</div>
          <div class="g-title" style="margin:0;">TWO TRUTHS &amp; A LIE</div>
        </button>
        <button class="game-cartridge cart-trivia" data-start="trivia" ${dis}>
          <div class="emoji">⚡</div>
          <div class="g-title" style="margin:0;">FAMILY TRIVIA</div>
        </button>
        <button class="game-cartridge cart-gauntlet" data-start="gauntlet" ${dis}>
          <div class="emoji">⏱️</div>
          <div class="g-title" style="margin:0;">PANIC BUTTON</div>
        </button>
        <button class="game-cartridge cart-xmasclips" data-start="xmasclips" ${dis}>
          <div class="emoji">🎬</div>
          <div class="g-title" style="margin:0;">CHRISTMAS CLIPS</div>
        </button>
        <button class="game-cartridge cart-napkin" data-start="mostlikely" ${dis}>
          <div class="emoji">🎯</div>
          <div class="g-title" style="margin:0;">CROWN THE CULPRIT</div>
        </button>
        <button class="game-cartridge cart-napkin" data-start="napkin" ${dis}>
          <div class="emoji">🖍️</div>
          <div class="g-title" style="margin:0;">NAPKIN PITCH</div>
        </button>
      </div>
    `;
  } else {
    tabContent = `
      <div class="game-cards" style="gap:7px;">
        ${drawWorldIds
          .map((id) => worlds[id])
          .filter(Boolean)
          .map((w) => {
            const hostChar = roster.find((c) => c.id === w.hostCharId);
            const hostImg = w.hostAvatarOverride || hostChar?.avatar || "";
            return `
              <button class="world-card" data-start="napkin" data-world="${w.id}" style="--world-color:${w.borderColor};" ${dis}>
                ${hostImg ? avatarImgTag(hostImg, hostImg, w.name, `style="width:36px;height:36px;"`) : `<span class="w-icon-box">${w.emoji}</span>`}
                <div class="w-title">${esc((w.shortName || w.name).toUpperCase())}</div>
              </button>
            `;
          })
          .join("")}
        ${
          gabyWorld
            ? `<button class="world-card" data-start="blankout" data-world="gaby_therapy" style="--world-color:${gabyWorld.borderColor};" ${dis}>
                ${gabyChar ? avatarImgTag(gabyChar.avatar, gabyChar.avatar, "Gaby", `style="width:36px;height:36px;"`) : `<span class="w-icon-box">🛋️</span>`}
                <div class="w-title">GABY'S COUCH</div>
              </button>`
            : ""
        }
        <button class="world-card" data-start="bargain" style="--world-color:#f59e0b;" ${dis}>
          ${gjo ? avatarImgTag(gjo.avatar, gjo.avatar, "G-Jo", `style="width:36px;height:36px;"`) : `<span class="w-icon-box">🌻</span>`}
          <div class="w-title">G-JO'S BARGAIN BIN</div>
        </button>
        <button class="world-card" data-start="blankout" data-world="carl_desert" style="--world-color:#ef4444;" ${dis}>
          <span class="w-icon-box">🌵</span>
          <div class="w-title">SHADY DEALS</div>
        </button>
        <button class="world-card" data-start="escape_carl" style="--world-color:#dc2626;" ${dis}>
          <span class="w-icon-box">🚨</span>
          <div class="w-title">DON'T GET SOLD!</div>
        </button>
      </div>
    `;
  }

  return `
    <div style="display:grid; grid-template-columns:1fr auto auto${state.yearbookId ? " auto" : ""}; gap:6px; margin-bottom:10px;">
      <button class="btn btn-gold" data-start="party_mix" ${dis} style="font-size:0.94rem; padding:12px 10px;">
        🎉 PLAY PARTY MIX ▶
      </button>
      <button class="btn btn-cyan btn-sm" id="btnSpinWheel" ${dis} title="Spin the Surprise Game Wheel!" style="padding:12px 10px; font-size:0.88rem;">
        🎡
      </button>
      <button class="btn btn-pink btn-sm" data-start="awards" ${dis} title="Family Awards Ceremony" style="padding:12px 10px; font-size:0.88rem;">
        🏆
      </button>
      ${
        state.yearbookId
          ? `<a class="btn btn-green btn-sm" href="/yearbook?id=${encodeURIComponent(state.yearbookId)}" target="_blank" title="Open Tonight's Yearbook" style="padding:12px 10px; font-size:0.88rem; text-decoration:none;">📸</a>`
          : ""
      }
    </div>

    <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:6px; margin-bottom:10px;">
      <button class="btn ${tab === "top" ? "btn-gold" : "btn-ghost"} btn-sm" data-open-cat="top" style="padding:7px 4px; font-size:0.78rem;">
        ⭐ Top 6
      </button>
      <button class="btn ${tab === "more" ? "btn-cyan" : "btn-ghost"} btn-sm" data-open-cat="more" style="padding:7px 4px; font-size:0.78rem;">
        🕹️ More (6)
      </button>
      <button class="btn ${tab === "worlds" ? "btn-pink" : "btn-ghost"} btn-sm" data-open-cat="worlds" style="padding:7px 4px; font-size:0.78rem;">
        🌟 Worlds (9)
      </button>
    </div>

    ${tabContent}

    <button class="tv-settings-summary" id="btnToggleTvSettings" type="button">
      <span>
        ⚙️ ${spice === "nc17" ? "🔥 NC-17" : spice === "pg13" ? "⚡ PG-13" : "🌸 PG"}
        &nbsp;•&nbsp;
        ${state.christmasMode ? "🎄 Christmas" : state.pinkMode ? "🎀 Franny" : "🕹️ Classic"}
        &nbsp;•&nbsp;
        ${tm === "boys_girls" ? "⚡ Boys/Girls" : tm === "kids_adults" ? "🚀 Kids/Adults" : tm === "families" ? "🏠 Families" : "👤 Solo"}
      </span>
      <span style="color:var(--neon-cyan);">${settingsOpen ? "Done ▴" : "Edit ▾"}</span>
    </button>

    ${
      settingsOpen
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
          <button class="btn ${!state.pinkMode && !state.christmasMode ? "btn-cyan" : "btn-ghost"} btn-sm" data-set-theme="classic" style="padding:6px 4px; font-size:0.75rem;">
            🕹️ Classic
          </button>
          <button class="btn ${state.pinkMode ? "btn-pink" : "btn-ghost"} btn-sm" data-set-theme="franny" style="padding:6px 4px; font-size:0.75rem;">
            🎀 Franny
          </button>
          <button class="btn ${state.christmasMode ? "btn-green" : "btn-ghost"} btn-sm" data-set-theme="christmas" style="padding:6px 4px; font-size:0.75rem;">
            🎄 Christmas
          </button>
        </div>
        <button class="btn ${tm !== "solo" ? "btn-gold" : "btn-ghost"} btn-sm" data-set-team="${nextTeamMap[tm]}" style="width:100%; justify-content:space-between; padding:7px 12px; font-size:0.78rem;">
          <span>Teams: <strong>${teamLabels[tm]}</strong></span>
          <span style="opacity:0.8;">Tap to switch ▸</span>
        </button>
      </div>
    `
        : ""
    }
  `;
}

function renderAvatarChip(player, done = false, extra = "") {
  const img = player.avatar
    ? avatarImgTag(player.avatar, player.fallbackAvatar || player.avatar, player.name)
    : `<div style="width:40px;height:40px;border-radius:50%;background:${player.color};display:grid;place-items:center;font-weight:700;">⭐</div>`;
  const streakTag = (player.streak || 0) >= 2 ? ` <span style="color:#fb923c;font-size:0.78rem;">🔥${player.streak}x</span>` : "";
  return `
    <div class="mini-player ${done ? "done" : ""}">
      ${img}
      <div>
        <div style="font-weight:700;">${esc(player.name)}${streakTag}</div>
        ${extra ? `<div style="font-size:0.78rem; color:var(--neon-gold);">${extra}</div>` : ""}
      </div>
      ${done ? `<span style="color:var(--neon-green); font-size:1.1rem;">✓</span>` : ""}
    </div>
  `;
}

function renderLeaderboard(players, roundDeltas = {}) {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  const tMeta = getTeamMeta(state?.teamMode || "solo");
  return `
    ${renderTeamTugBar(players)}
    ${state?.rivalryCallout ? `<div class="rivalry-banner">${esc(state.rivalryCallout)}</div>` : ""}
    <img class="pixel-img trophy-hero" src="/art/trophy.jpg" alt="Championship Trophy" />
    <div class="leaderboard">
      ${sorted
        .map((p, idx) => {
          const delta = roundDeltas[p.id];
          const medal = idx === 0 ? "👑" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${idx + 1}`;
          const tKey = tMeta ? getPlayerTeamKey(p) : null;
          return `
            <div class="lb-row ${idx === 0 ? "first" : ""}">
              <div class="lb-left">
                <div class="pixel-font" style="font-size:1rem; width:42px; text-align:center;">${medal}</div>
                ${
                  p.avatar
                    ? avatarImgTag(p.avatar, p.fallbackAvatar || p.avatar, p.name)
                    : `<div style="width:52px;height:52px;border-radius:10px;background:${p.color};display:grid;place-items:center;font-size:1.5rem;">⭐</div>`
                }
                <div style="text-align:left;">
                  <div style="font-size:1.2rem; font-weight:700; display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
                    ${esc(p.name)}
                    ${tKey && tMeta ? `<span class="team-badge-pill team-badge-${tKey}">${tMeta[tKey].emoji} ${tMeta[tKey].label}</span>` : ""}
                  </div>
                  <div style="font-size:0.85rem; color:var(--text-dim);">${esc(p.title)}</div>
                </div>
              </div>
              <div style="text-align:right;">
                <div class="pixel-font" style="color:var(--neon-gold); font-size:1rem;" ${delta > 0 ? `data-rollup-from="${Math.max(0, p.score - delta)}" data-rollup-to="${p.score}"` : ""}>${p.score}</div>
                ${delta ? `<div style="color:var(--neon-green); font-weight:700; font-size:0.9rem;">+${delta}</div>` : ""}
              </div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

function renderWorldBanner(worldId) {
  if (!worldId || !worlds[worldId]) return "";
  const w = worlds[worldId];
  const hostChar = roster.find((c) => c.id === w.hostCharId);
  const imgSrc = w.hostAvatarOverride || hostChar?.avatars?.[previewStyle] || hostChar?.avatar || "";
  return `
    <div class="world-host-banner" style="border-color:${w.borderColor};">
      ${imgSrc ? avatarImgTag(imgSrc, hostChar?.avatar || imgSrc, w.name) : ""}
      <div style="text-align:left;">
        <div class="pixel-font" style="font-size:0.72rem; color:var(--neon-gold);">${w.emoji} ${esc(w.name.toUpperCase())}</div>
        <div style="font-size:0.85rem; color:var(--text-dim);">${esc(w.hostLabel)}</div>
      </div>
    </div>
  `;
}

function renderNapkin() {
  const n = state.napkin;
  const world = n.worldId ? worlds[n.worldId] : null;
  const players = Object.values(state.players);
  const secs = n.deadline ? Math.max(0, Math.ceil((n.deadline - Date.now()) / 1000)) : 0;

  if (n.phase === "draw") {
    return `
      <section class="arcade-panel stage-card" ${world ? `style="border-color:${world.borderColor};"` : ""}>
        ${
          world
            ? renderWorldBanner(world.id)
            : `<div class="pixel-font" style="color:var(--neon-pink); font-size:1.1rem;">🖍️ NAPKIN PITCH! — ROUND ${n.round}</div>`
        }
        <div id="countdownPill" class="timer-pill">⏱ ${secs}s</div>
        <div style="font-size:1.5rem; font-weight:700; max-width:860px;">
          Draw on your phone! (Auto-saves when time's up)
        </div>
        <div class="player-status-strip">
          ${players.map((p) => renderAvatarChip(p, Boolean(n.submissions[p.id]))).join("")}
        </div>
        <button class="btn btn-gold" id="btnNapkinNext">Start Showcase Now ▶</button>
      </section>
    `;
  }

  if (n.phase === "pitch") {
    const pid = n.pitchOrder[n.currentPitchIndex];
    const inventor = state.players[pid];
    const sub = n.submissions[pid];
    const frameBorder = world?.borderColor || "#d97706";
    const frameBg = world?.canvasBg || "#fffbeb";
    const isDarkBg = frameBg === "#172554" || frameBg === "#0f172a" || frameBg === "#1e1b2e";
    return `
      <section class="arcade-panel stage-card" ${world ? `style="border-color:${world.borderColor}; padding:16px 24px; gap:12px;"` : `style="padding:16px 24px; gap:12px;"`}>
        <div style="display:flex; align-items:center; justify-content:space-between; width:100%; max-width:1060px; flex-wrap:wrap; gap:12px;">
          <div style="display:flex; align-items:center; gap:14px;">
            ${
              inventor?.avatar
                ? avatarImgTag(inventor.avatar, inventor.fallbackAvatar || inventor.avatar, inventor.name, `style="width:68px;height:68px;border-radius:14px;border:4px solid var(--neon-gold);"`)
                : ""
            }
            <div style="text-align:left;">
              <div class="pixel-font" style="color:var(--neon-cyan); font-size:0.8rem;">
                🎤 PITCH ${n.currentPitchIndex + 1}/${n.pitchOrder.length} • NO TIMER!
              </div>
              <div style="font-size:1.75rem; font-weight:800;">
                ${esc(inventor?.name || "Inventor")}: "${esc(sub?.title)}"
              </div>
            </div>
          </div>
          <button class="btn btn-gold btn-lg" id="btnNapkinNext">
            ${n.currentPitchIndex + 1 < n.pitchOrder.length ? "Next Pitch ▶" : "Open Voting! 💰"}
          </button>
        </div>

        <div style="font-size:1.25rem; font-weight:700; color:#fed7aa; max-width:960px;">
          ${esc(sub?.problem)}
        </div>

        <div class="napkin-frame" style="background:${frameBg}; border-color:${frameBorder}; color:${isDarkBg ? "#f8fafc" : "#1e293b"};">
          ${
            sub?.imageData
              ? `<img class="napkin-drawing-img" src="${sub.imageData}" alt="Creation drawing" style="background:${frameBg}; border-color:${frameBorder};" />`
              : `<div style="padding:60px; font-size:1.2rem;">✨ Invisible Masterpiece ✨</div>`
          }
          ${
            sub?.tagline
              ? `<div style="margin-top:10px; font-style:italic; font-size:1.3rem; font-weight:800;">
                  ${world?.id === "courtney_tattoo" ? "WHY THEY GOT IT: " : ""}"${esc(sub.tagline)}"
                </div>`
              : ""
          }
        </div>
      </section>
    `;
  }

  if (n.phase === "vote") {
    return `
      <section class="arcade-panel stage-card" ${world ? `style="border-color:${world.borderColor};"` : ""}>
        ${world ? renderWorldBanner(world.id) : `<div class="pixel-font" style="color:var(--neon-gold); font-size:1.1rem;">💰 TIME TO INVEST!</div>`}
        <div id="countdownPill" class="timer-pill">⏱ ${secs}s</div>
        <div style="font-size:1.35rem;">${world ? esc(world.votePrompt) : "Tap your favorite invention on your phone to invest <strong>$500 Party Bucks</strong>!"}</div>
        <div class="player-status-strip">
          ${players.map((p) => renderAvatarChip(p, Boolean(n.votes[p.id]))).join("")}
        </div>
        <button class="btn btn-gold" id="btnNapkinNext">Tally Votes Now ▶</button>
      </section>
    `;
  }

  // Results — Widescreen Winning Creation Showcase + Leaderboard!
  const freshReveal = getRevealChoreoKey() !== lastChoreoKey;
  let topId = "";
  let topPts = -1;
  for (const [pid, pts] of Object.entries(n.roundScores || {})) {
    if (pts > topPts && n.submissions[pid]) {
      topPts = pts;
      topId = pid;
    }
  }
  const winSub = topId ? n.submissions[topId] : null;
  const winCreator = topId ? state.players[topId] : null;
  const investors = Object.entries(n.votes || {})
    .filter(([, tid]) => tid === topId)
    .map(([vid]) => state.players[vid])
    .filter(Boolean);
  const frameBorder = world?.borderColor || "#d97706";
  const frameBg = world?.canvasBg || "#fffbeb";
  const isDarkBg = frameBg === "#172554" || frameBg === "#0f172a" || frameBg === "#1e1b2e";
  const winBadge = world?.id === "courtney_tattoo" ? "🌹 TOP INK WINNER!" : "🏆 MOST INVESTED!";

  return `
    <section class="arcade-panel stage-card" ${world ? `style="border-color:${world.borderColor};"` : ""}>
      ${world ? renderWorldBanner(world.id) : ""}
      <div class="pixel-font" style="color:var(--neon-gold); font-size:1.15rem;">
        🏆 ${world ? esc(world.name.toUpperCase()) : "NAPKIN PITCH"} RESULTS!
      </div>
      ${
        winSub
          ? `
        <div class="napkin-winner-stage">
          <div class="napkin-frame ${!freshReveal ? "reveal-winner-glow" : ""}" id="napkinWinFrame" style="background:${frameBg}; border-color:${frameBorder}; color:${isDarkBg ? "#f8fafc" : "#1e293b"};">
            <div class="pixel-font" style="font-size:0.78rem; color:${isDarkBg ? "#facc15" : "#b45309"}; margin-bottom:6px;">
              ${winBadge}
            </div>
            <div class="pixel-font" style="font-size:0.95rem; color:${isDarkBg ? "#fff" : "#9a3412"}; margin-bottom:8px;">
              "${esc(winSub.title)}"
            </div>
            ${
              winSub.imageData
                ? `<img class="napkin-drawing-img" src="${winSub.imageData}" alt="Winning creation" style="background:${frameBg}; border-color:${frameBorder};" />`
                : `<div style="padding:40px; font-size:1.1rem;">✨ Invisible Masterpiece ✨</div>`
            }
            ${
              winSub.tagline
                ? `<div style="margin-top:8px; font-style:italic; font-size:1rem; font-weight:700;">
                    ${world?.id === "courtney_tattoo" ? "WHY THEY GOT IT: " : ""}"${esc(winSub.tagline)}"
                  </div>`
                : ""
            }
            <div style="margin-top:10px; display:flex; align-items:center; justify-content:center; gap:8px;">
              ${winCreator?.avatar ? avatarImgTag(winCreator.avatar, winCreator.fallbackAvatar || winCreator.avatar, winCreator.name, `style="width:36px;height:36px;border-radius:8px;border:2px solid var(--neon-gold);"`) : ""}
              <strong style="font-size:1.05rem;">by ${esc(winCreator?.name || "Artist")} (+${topPts})</strong>
            </div>
            ${
              investors.length > 0
                ? `<div style="margin-top:8px; font-size:0.75rem; font-weight:700; opacity:0.85;">VOTED BY:</div>
                   <div class="voter-chip-row">
                     ${investors.map((vp) => renderVoterChip(vp, freshReveal)).join("")}
                   </div>`
                : ""
            }
          </div>
          <div>
            ${renderLeaderboard(players, n.roundScores)}
          </div>
        </div>
      `
          : renderLeaderboard(players, n.roundScores)
      }
      <div style="display:flex; gap:14px; flex-wrap:wrap; justify-content:center;">
        <button class="btn btn-gold btn-lg" data-next-party-game>▶️ Next Game!</button>
        <button class="btn btn-green btn-lg" id="btnNapkinNext">Play Round ${n.round + 1} 🖍️</button>
        <button class="btn btn-ghost btn-lg" id="btnBackLobby">🏠 Menu</button>
      </div>
    </section>
  `;
}

function renderTrivia() {
  const t = state.trivia;
  const players = Object.values(state.players);
  const q = t.questions[t.questionIndex];
  const secs = t.deadline ? Math.max(0, Math.ceil((t.deadline - Date.now()) / 1000)) : 0;

  if (t.phase === "final") {
    const carlWon =
      t.escapeCarl &&
      players.length > 0 &&
      players.every((p) => Boolean(t.soldPlayers?.[p.id]));
    const someCaught = t.escapeCarl && players.some((p) => Boolean(t.soldPlayers?.[p.id]));
    return `
      <section class="arcade-panel stage-card" ${t.escapeCarl ? `style="border-color:${carlWon ? "#dc2626" : "#22c55e"};"` : ""}>
        <div class="pixel-font" style="color:${carlWon ? "#f87171" : "var(--neon-gold)"}; font-size:1.25rem;">
          ${
            carlWon
              ? "😈 CRAZY CARL WINS! WELCOME TO HEMET! 🌵"
              : t.escapeCarl
              ? "🏆 YOU ESCAPED HEMET! CRAZY CARL DEFEATED! 🏆"
              : "⚡ TRIVIA CHAMPIONS! ⚡"
          }
        </div>
        ${
          t.escapeCarl
            ? `<img class="pixel-img" src="${carlWon ? "/art/carl_hemet.webp" : "/art/carl_loses.webp"}" alt="${carlWon ? "Welcome to Hemet" : "Crazy Carl Defeated"}" style="width:min(520px, 90%); border-radius:16px; border:4px solid ${carlWon ? "#dc2626" : "var(--neon-gold)"}; box-shadow:0 10px 28px rgba(0,0,0,0.6);" />`
            : ""
        }
        ${
          !carlWon && someCaught
            ? `<div style="color:#fca5a5; font-weight:700;">🌵 Stuck in Hemet with Carl: ${players
                .filter((p) => t.soldPlayers?.[p.id])
                .map((p) => esc(p.name))
                .join(", ")}</div>`
            : ""
        }
        ${renderLeaderboard(players)}
        <div style="display:flex; gap:14px; flex-wrap:wrap; justify-content:center;">
          <button class="btn btn-gold btn-lg" data-next-party-game>▶️ Next Game!</button>
          <button class="btn btn-cyan btn-lg" id="btnTriviaNext">${t.escapeCarl ? "Escape Again 😈" : "5 More Questions ⚡"}</button>
          <button class="btn btn-ghost btn-lg" id="btnBackLobby">🏠 Menu</button>
        </div>
      </section>
    `;
  }

  const isReveal = t.phase === "reveal";
  const freshReveal = isReveal && getRevealChoreoKey() !== lastChoreoKey;
  const votersByChoice = [[], [], [], []];
  if (isReveal) {
    for (const [pid, ans] of Object.entries(t.answers || {})) {
      if (state.players[pid] && ans.choiceIndex >= 0 && ans.choiceIndex <= 3) {
        votersByChoice[ans.choiceIndex].push(state.players[pid]);
      }
    }
  }
  const carlPct = Math.min(92, Math.max(6, ((t.carlPos ?? 0) / 10) * 86 + 6));
  return `
    <section class="arcade-panel stage-card" ${t.escapeCarl ? `style="border-color:#dc2626;"` : ""}>
      <div style="display:flex; align-items:center; justify-content:space-between; width:100%; max-width:960px; flex-wrap:wrap; gap:10px;">
        <span class="pixel-font" style="color:${t.escapeCarl ? "#f87171" : "var(--neon-cyan)"}; font-size:0.8rem;">
          ${t.escapeCarl ? "😈 ESCAPE CARL! • " : ""}Q${t.questionIndex + 1}/${t.totalQuestions} • ${esc(q.category.toUpperCase())}
        </span>
        ${!isReveal ? `<div id="countdownPill" class="timer-pill">⏱ ${secs}s</div>` : `<span class="pixel-font" style="color:var(--neon-green); font-size:0.85rem;">ANSWER REVEALED!</span>`}
      </div>

      ${
        t.escapeCarl
          ? `
        <div class="escape-track">
          <div style="display:flex; justify-content:space-between; font-size:0.72rem;" class="pixel-font">
            <span style="color:#f87171;">🌵 CARL'S DESERT</span>
            <span style="color:#4ade80;">🏁 SAFE EXIT!</span>
          </div>
          <div class="escape-lane">
            <div class="escape-token boss-token" style="left:${carlPct}%; z-index:5;">
              <img class="pixel-img" src="/avatars/carl_grumpy.webp" alt="Crazy Carl" />
            </div>
            ${players
              .map((p) => {
                const pos = t.playerPos?.[p.id] ?? 2;
                const pct = Math.min(94, Math.max(8, (pos / 10) * 86 + 6));
                const sold = Boolean(t.soldPlayers?.[p.id]);
                return `
                  <div class="escape-token" style="left:${pct}%; z-index:3;">
                    ${p.avatar ? avatarImgTag(p.avatar, p.fallbackAvatar || p.avatar, p.name) : `<span style="font-size:1.6rem;">⭐</span>`}
                    ${sold ? `<span class="sold-stamp">HEMET! 🌵</span>` : ""}
                  </div>
                `;
              })
              .join("")}
          </div>
        </div>
      `
          : ""
      }

      <div style="font-size:clamp(1.6rem, 3.1vw, 2.4rem); font-weight:800; max-width:1060px; line-height:1.22;">
        ${esc(q.question)}
      </div>

      <div class="trivia-grid">
        ${q.choices
          .map((c, idx) => {
            const cls = isReveal && !freshReveal ? (idx === q.correctIndex ? "correct" : "dimmed") : "";
            const letters = ["A", "B", "C", "D"];
            const pickers = votersByChoice[idx] || [];
            return `
              <div class="trivia-choice tc-${idx} ${cls}" data-mc-choice="${idx}" data-mc-correct="${idx === q.correctIndex ? "1" : "0"}">
                <div class="trivia-choice-main">
                  <span style="font-size:2rem;">${c.emoji}</span>
                  <span><strong>${letters[idx]}.</strong> ${esc(c.label)}</span>
                </div>
                ${
                  isReveal && pickers.length > 0
                    ? `<div class="choice-voters">${pickers.map((vp) => renderVoterChip(vp, freshReveal)).join("")}</div>`
                    : ""
                }
              </div>
            `;
          })
          .join("")}
      </div>

      ${
        isReveal
          ? `<div id="mcFunFact" class="${freshReveal ? "reveal-hidden" : ""}" style="background:rgba(74,222,128,0.16); border:2px solid var(--neon-green); padding:14px 22px; border-radius:12px; font-size:1.28rem; font-weight:700; max-width:940px;">
              💡 ${esc(q.funFact)}
            </div>`
          : ""
      }

      <div class="player-status-strip">
        ${players
          .map((p) => {
            const ans = t.answers[p.id];
            const pts = t.lastPoints[p.id];
            const rank = t.lastRanks?.[p.id];
            const extra = isReveal
              ? pts > 0
                ? `${formatOrdinal(rank || 1)} • +${pts}!`
                : "Nice try!"
              : ans
              ? `${formatOrdinal(ans.order)} locked!`
              : "";
            return renderAvatarChip(p, Boolean(ans), extra);
          })
          .join("")}
      </div>

      <button class="btn btn-gold btn-lg" id="btnTriviaNext">
        ${!isReveal ? "Reveal Answer ▶" : t.questionIndex + 1 < t.totalQuestions ? "Next Question ▶" : "Final Scoreboard 🏆"}
      </button>
    </section>
  `;
}

function renderBlankout() {
  const b = state.blankout;
  const world = b.worldId ? worlds[b.worldId] : null;
  const players = Object.values(state.players);
  const secs = b.deadline ? Math.max(0, Math.ceil((b.deadline - Date.now()) / 1000)) : 0;

  if (b.phase === "write") {
    return `
      <section class="arcade-panel stage-card" ${world ? `style="border-color:${world.borderColor};"` : ""}>
        ${
          world
            ? renderWorldBanner(world.id)
            : `<div class="pixel-font" style="color:var(--neon-gold); font-size:1.15rem;">💬 BLANK-OUT! — ROUND ${b.round}</div>`
        }
        <div id="countdownPill" class="timer-pill">⏱ ${secs}s</div>
        <div style="font-size:1.45rem; max-width:740px;">
          ${world ? esc(world.subtitle) : "Check your phones and write the funniest fill-in-the-blank answer!"}
        </div>
        <div class="player-status-strip">
          ${players
            .map((p) => {
              const myMatchups = b.matchups.filter((m) => m.playerIds.includes(p.id));
              const done = myMatchups.every((m) => Boolean(m.answers[p.id]));
              return renderAvatarChip(p, done);
            })
            .join("")}
        </div>
        <button class="btn btn-gold" id="btnBlankoutNext">Start Voting Now ▶</button>
      </section>
    `;
  }

  if (b.phase === "vote" || b.phase === "reveal") {
    const mu = b.matchups[b.currentMatchupIndex];
    const isReveal = b.phase === "reveal";
    const freshVote = b.phase === "vote" && getRevealChoreoKey() !== lastChoreoKey;
    const freshReveal = isReveal && getRevealChoreoKey() !== lastChoreoKey;
    const votersByTarget = {};
    for (const [vid, targetId] of Object.entries(mu.votes)) {
      if (!votersByTarget[targetId]) votersByTarget[targetId] = [];
      if (state.players[vid]) votersByTarget[targetId].push(state.players[vid]);
    }
    const maxVotes = Math.max(0, ...mu.playerIds.map((pid) => (votersByTarget[pid] || []).length));

    return `
      <section class="arcade-panel stage-card" ${world ? `style="border-color:${world.borderColor};"` : ""}>
        ${world ? renderWorldBanner(world.id) : ""}
        <div style="display:flex; align-items:center; justify-content:space-between; width:100%; max-width:960px;">
          <span class="pixel-font" style="color:var(--neon-cyan); font-size:0.8rem;">
            SHOWDOWN ${b.currentMatchupIndex + 1} OF ${b.matchups.length}
          </span>
          ${!isReveal ? `<div id="countdownPill" class="timer-pill">⏱ ${secs}s</div>` : `<span class="pixel-font" style="color:var(--neon-gold); font-size:0.85rem;">RESULTS!</span>`}
        </div>

        <div style="font-size:clamp(1.6rem, 3vw, 2.35rem); font-weight:800; max-width:1020px; line-height:1.24;">
          ${esc(mu.prompt)}
        </div>

        <div class="matchup-row">
          ${mu.playerIds
            .map((pid, idx) => {
              const author = state.players[pid];
              const voters = votersByTarget[pid] || [];
              const vCount = voters.length;
              const pts = b.lastPoints[pid] || 0;
              const isWin = isReveal && maxVotes > 0 && vCount === maxVotes;
              return `
                <div class="quip-card ${freshVote ? "reveal-hidden" : ""} ${!freshReveal && isWin ? "reveal-winner-glow" : ""}" data-vote-card="${idx}" data-bo-card="${esc(pid)}" data-bo-win="${isWin ? "1" : "0"}" style="border-color:${idx === 0 ? "var(--neon-cyan)" : "var(--neon-pink)"};">
                  <div class="pixel-font" style="font-size:0.75rem; color:${idx === 0 ? "var(--neon-cyan)" : "var(--neon-pink)"};">
                    ANSWER ${idx === 0 ? "A" : "B"}
                  </div>
                  <div class="quip-text">"${esc(mu.answers[pid] || "...")}"</div>
                  ${
                    isReveal
                      ? `
                    <div class="voter-chip-row">
                      ${voters.map((vp) => renderVoterChip(vp, freshReveal)).join("")}
                    </div>
                    ${
                      author
                        ? `<div class="${freshReveal ? "reveal-hidden" : ""}" data-bo-author="${esc(pid)}" style="display:flex; align-items:center; justify-content:center; gap:10px; margin-top:10px;">
                            ${author.avatar ? avatarImgTag(author.avatar, author.fallbackAvatar || author.avatar, author.name, `style="width:48px;height:48px;border-radius:10px;border:2px solid #fff;"`) : ""}
                            <div style="text-align:left;">
                              <div style="font-weight:800; font-size:1.1rem;">${esc(author.name)}</div>
                              <div style="color:var(--neon-gold); font-weight:800;">${vCount} vote${vCount === 1 ? "" : "s"} ${pts > 0 ? `(+${pts})` : ""}</div>
                            </div>
                          </div>`
                        : ""
                    }
                  `
                      : ""
                  }
                </div>
              `;
            })
            .join("")}
        </div>
        <button class="btn btn-gold btn-lg" id="btnBlankoutNext">
          ${!isReveal ? "Reveal Authors ▶" : b.currentMatchupIndex + 1 < b.matchups.length ? "Next Showdown ▶" : "Final Scoreboard 🏆"}
        </button>
      </section>
    `;
  }

  return `
    <section class="arcade-panel stage-card" ${world ? `style="border-color:${world.borderColor};"` : ""}>
      ${world ? renderWorldBanner(world.id) : ""}
      <div class="pixel-font" style="color:var(--neon-gold); font-size:1.3rem;">
        🏆 ${world ? esc(world.name.toUpperCase()) : "BLANK-OUT"} CHAMPIONS!
      </div>
      ${
        b.worldId === "carl_desert"
          ? `<img class="pixel-img" src="/art/carl_loses.webp" alt="Crazy Carl Defeated" style="width:min(520px, 90%); border-radius:16px; border:4px solid var(--neon-gold); box-shadow:0 10px 28px rgba(0,0,0,0.6);" />`
          : ""
      }
      ${renderLeaderboard(players)}
      <div style="display:flex; gap:14px; flex-wrap:wrap; justify-content:center;">
        <button class="btn btn-gold btn-lg" data-next-party-game>▶️ Next Game!</button>
        <button class="btn btn-cyan btn-lg" id="btnBlankoutNext">Play Round ${b.round + 1} 💬</button>
        <button class="btn btn-ghost btn-lg" id="btnBackLobby">🏠 Menu</button>
      </div>
    </section>
  `;
}

function renderGauntlet() {
  const g = state.gauntlet;
  const players = Object.values(state.players);
  const current = g.games[g.roundIndex];
  const secs = g.deadline ? Math.max(0, Math.ceil((g.deadline - Date.now()) / 1000)) : 0;

  if (g.phase === "final") {
    return `
      <section class="arcade-panel stage-card">
        <div class="pixel-font" style="color:var(--neon-gold); font-size:1.3rem;">
          ⚡ ARCADE GAUNTLET CHAMPIONS! ⚡
        </div>
        ${renderLeaderboard(players)}
        <div style="display:flex; gap:14px; flex-wrap:wrap; justify-content:center;">
          <button class="btn btn-gold btn-lg" data-next-party-game>▶️ Next Game!</button>
          <button class="btn btn-green btn-lg" id="btnGauntletNext">Play Again ⚡</button>
          <button class="btn btn-ghost btn-lg" id="btnBackLobby">🏠 Menu</button>
        </div>
      </section>
    `;
  }

  const meta = {
    blind_timer: {
      title: `⏱️ ROUND ${g.roundIndex + 1}: BLIND TIMER`,
      desc: "Count to 5.00 seconds in your head after the clock hides, then tap STOP!",
    },
    tap_frenzy: {
      title: `🕷️ ROUND ${g.roundIndex + 1}: SPIDER TAP FRENZY`,
      desc: "Squish the spiders (+1) & golden spiders (+3) — DO NOT tap G-Jo's cookies (-2)!",
    },
    reflex_flash: {
      title: `⚡ ROUND ${g.roundIndex + 1}: REFLEX FLASH`,
      desc: "Wait for your phone to flash NEON GREEN — fastest tap wins!",
    },
    present_catch: {
      title: `🎁 ROUND ${g.roundIndex + 1}: CATCH THE PRESENTS!`,
      desc: "Tap 🎁 gifts (+2) & ⭐ gold stars (+4) — dodge 🪨 lumps of coal (-2)!",
    },
    rocket_mash: {
      title: `🚀 ROUND ${g.roundIndex + 1}: QUANTUM ROCKET MASH!`,
      desc: "Mash LAUNCH on your phone as fast as humanly possible to blast into orbit!",
    },
    color_trap: {
      title: `🧠 ROUND ${g.roundIndex + 1}: COLOR TRAP!`,
      desc: "Tap the INK COLOR — NOT the word! Don't let your brain trick you!",
    },
  }[current];

  const isReveal = g.phase === "reveal";

  return `
    <section class="arcade-panel stage-card">
      <div class="pixel-font" style="color:var(--neon-green); font-size:1.05rem;">
        ${meta.title}
      </div>
      ${!isReveal ? `<div id="countdownPill" class="timer-pill">⏱ ${secs}s</div>` : `<div class="pixel-font" style="color:var(--neon-gold); font-size:0.9rem;">ROUND RESULTS!</div>`}
      <div style="font-size:1.35rem; max-width:780px;">${meta.desc}</div>

      ${
        isReveal
          ? `
        <div class="leaderboard">
          ${[...players]
            .sort((a, b) => (g.lastPoints[b.id] || 0) - (g.lastPoints[a.id] || 0))
            .map((p, idx) => {
              const res = g.results[p.id];
              const pts = g.lastPoints[p.id] || 0;
              return `
                <div class="lb-row ${idx === 0 ? "first" : ""}">
                  <div class="lb-left">
                    <div class="pixel-font" style="font-size:0.9rem; width:36px;">${idx === 0 ? "🏆" : `#${idx + 1}`}</div>
                    ${
                      p.avatar
                        ? avatarImgTag(p.avatar, p.fallbackAvatar || p.avatar, p.name)
                        : `<div style="width:52px;height:52px;border-radius:10px;background:${p.color};display:grid;place-items:center;">⭐</div>`
                    }
                    <div style="text-align:left;">
                      <div style="font-size:1.2rem; font-weight:700;">${esc(p.name)}</div>
                      <div style="color:var(--neon-cyan); font-weight:700;">${esc(res?.label || "No submission")}</div>
                    </div>
                  </div>
                  <div class="pixel-font" style="color:var(--neon-green); font-size:0.95rem;">+${pts}</div>
                </div>
              `;
            })
            .join("")}
        </div>
      `
          : `
        <div class="player-status-strip">
          ${players.map((p) => renderAvatarChip(p, Boolean(g.results[p.id]))).join("")}
        </div>
      `
      }

      <button class="btn btn-gold btn-lg" id="btnGauntletNext">
        ${!isReveal ? "Finish Round Now ▶" : g.roundIndex + 1 < g.games.length ? "Next Mini-Game ▶" : "Final Scoreboard 🏆"}
      </button>
    </section>
  `;
}

function renderXmasClips() {
  const x = state.xmasclips;
  const players = Object.values(state.players);
  const q = x.questions[x.questionIndex];
  const secs = x.deadline ? Math.max(0, Math.ceil((x.deadline - Date.now()) / 1000)) : 0;

  if (x.phase === "final") {
    return `
      <section class="arcade-panel stage-card">
        <div class="pixel-font" style="color:var(--neon-gold); font-size:1.3rem;">
          🎄 CHRISTMAS MOVIE CHAMPIONS! 🎬
        </div>
        ${renderLeaderboard(players)}
        <div style="display:flex; gap:14px; flex-wrap:wrap; justify-content:center;">
          <button class="btn btn-gold btn-lg" data-next-party-game>▶️ Next Game!</button>
          <button class="btn btn-green btn-lg" id="btnXmasNext">5 More Clips 🎬</button>
          <button class="btn btn-ghost btn-lg" id="btnBackLobby">🏠 Menu</button>
        </div>
      </section>
    `;
  }

  const isReveal = x.phase === "reveal";
  const freshReveal = isReveal && getRevealChoreoKey() !== lastChoreoKey;
  const votersByChoice = [[], [], [], []];
  if (isReveal) {
    for (const [pid, ans] of Object.entries(x.answers || {})) {
      if (state.players[pid] && ans.choiceIndex >= 0 && ans.choiceIndex <= 3) {
        votersByChoice[ans.choiceIndex].push(state.players[pid]);
      }
    }
  }

  return `
    <section class="arcade-panel stage-card">
      <div style="display:flex; align-items:center; justify-content:space-between; width:100%; max-width:960px; flex-wrap:wrap; gap:10px;">
        <span class="pixel-font" style="color:var(--neon-gold); font-size:0.8rem;">
          🎄 CLIP ${x.questionIndex + 1} OF ${x.totalQuestions} — NAME THAT CHRISTMAS MOVIE!
        </span>
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <button class="btn btn-pink btn-sm" id="btnUnmuteClip" style="display:none;">🔊 Tap to Unmute!</button>
          ${!isReveal ? `<button class="btn btn-ghost btn-sm" id="btnReplayClip">🔁 Replay</button>` : ""}
          ${!isReveal ? `<div id="countdownPill" class="timer-pill">⏱ ${secs}s</div>` : `<span class="pixel-font" style="color:var(--neon-green); font-size:0.8rem;">REVEALED!</span>`}
        </div>
      </div>

      ${
        isReveal
          ? `
        <div class="yt-reveal-card">
          <img src="https://i.ytimg.com/vi/${encodeURIComponent(q.youtubeId)}/hqdefault.jpg" alt="${esc(q.choices[q.correctIndex].label)}" />
          <div class="yt-reveal-banner">
            <div class="pixel-font" style="color:var(--neon-gold); font-size:1.05rem;">
              🎬 ${esc(q.choices[q.correctIndex].label.toUpperCase())}
            </div>
          </div>
        </div>
      `
          : `
        <div class="yt-stage-wrap">
          <div id="ytPlayerSlot" style="width:100%;height:100%;"></div>
          <div class="yt-title-mask">
            <span class="pixel-font" style="font-size:0.65rem; color:var(--neon-gold);">★ NAME THAT CHRISTMAS MOVIE ★</span>
          </div>
        </div>
      `
      }

      <div class="trivia-grid">
        ${q.choices
          .map((c, idx) => {
            const cls = isReveal && !freshReveal ? (idx === q.correctIndex ? "correct" : "dimmed") : "";
            const letters = ["A", "B", "C", "D"];
            const pickers = votersByChoice[idx] || [];
            return `
              <div class="trivia-choice tc-${idx} ${cls}" data-mc-choice="${idx}" data-mc-correct="${idx === q.correctIndex ? "1" : "0"}">
                <div class="trivia-choice-main">
                  <span style="font-size:1.95rem;">${c.emoji}</span>
                  <span><strong>${letters[idx]}.</strong> ${esc(c.label)}</span>
                </div>
                ${
                  isReveal && pickers.length > 0
                    ? `<div class="choice-voters">${pickers.map((vp) => renderVoterChip(vp, freshReveal)).join("")}</div>`
                    : ""
                }
              </div>
            `;
          })
          .join("")}
      </div>

      ${
        isReveal
          ? `<div id="mcFunFact" class="${freshReveal ? "reveal-hidden" : ""}" style="background:rgba(74,222,128,0.16); border:2px solid var(--neon-green); padding:14px 22px; border-radius:12px; font-size:1.25rem; font-weight:700; max-width:940px;">
              🎄 ${esc(q.funFact)}
            </div>`
          : ""
      }

      <div id="xmasPlayerStrip" class="player-status-strip">
        ${players
          .map((p) => {
            const ans = x.answers[p.id];
            const pts = x.lastPoints[p.id];
            const rank = x.lastRanks?.[p.id];
            const extra = isReveal
              ? pts > 0
                ? `${formatOrdinal(rank || 1)} • +${pts}!`
                : "Nice try!"
              : ans
              ? `${formatOrdinal(ans.order)} locked!`
              : "";
            return renderAvatarChip(p, Boolean(ans), extra);
          })
          .join("")}
      </div>

      <button class="btn btn-gold btn-lg" id="btnXmasNext">
        ${!isReveal ? "Reveal Movie ▶" : x.questionIndex + 1 < x.totalQuestions ? "Next Clip ▶" : "Final Scoreboard 🏆"}
      </button>
    </section>
  `;
}

function renderMostLikely() {
  const m = state.mostlikely;
  const players = Object.values(state.players);
  const prompt = m.prompts[m.roundIndex];
  const secs = m.deadline ? Math.max(0, Math.ceil((m.deadline - Date.now()) / 1000)) : 0;

  if (m.phase === "final") {
    return `
      <section class="arcade-panel stage-card">
        <div class="pixel-font" style="color:var(--neon-gold); font-size:1.3rem;">
          🎯 CROWN THE CULPRIT CHAMPIONS! 🏆
        </div>
        ${renderLeaderboard(players)}
        <div style="display:flex; gap:14px; flex-wrap:wrap; justify-content:center;">
          <button class="btn btn-gold btn-lg" data-next-party-game>▶️ Next Game!</button>
          <button class="btn btn-pink btn-lg" id="btnMostLikelyNext">5 More Prompts 🏆</button>
          <button class="btn btn-ghost btn-lg" id="btnBackLobby">🏠 Menu</button>
        </div>
      </section>
    `;
  }

  const isReveal = m.phase === "reveal";
  const freshReveal = isReveal && getRevealChoreoKey() !== lastChoreoKey;
  const voteCounts = {};
  const votersByChar = {};
  for (const [pid, cid] of Object.entries(m.votes)) {
    voteCounts[cid] = (voteCounts[cid] || 0) + 1;
    if (!votersByChar[cid]) votersByChar[cid] = [];
    if (state.players[pid]) votersByChar[cid].push(state.players[pid]);
  }

  return `
    <section class="arcade-panel stage-card" style="border-color:var(--neon-pink);">
      <div style="display:flex; align-items:center; justify-content:space-between; width:100%; max-width:960px; flex-wrap:wrap; gap:10px;">
        <span class="pixel-font" style="color:var(--neon-pink); font-size:0.8rem;">
          🎯 CROWN THE CULPRIT — PREDICT THE CROWD! (${m.roundIndex + 1}/${m.totalRounds})
        </span>
        ${!isReveal ? `<div id="countdownPill" class="timer-pill">⏱ ${secs}s</div>` : `<span id="mlStatusBadge" class="pixel-font" style="color:var(--neon-gold); font-size:0.85rem;">${freshReveal ? "🥁 DRUMROLL..." : m.totalSplit ? "TOTAL SPLIT!" : m.unanimous ? "🧠 HIVEMIND!" : "CROWNED!"}</span>`}
      </div>

      ${
        !isReveal
          ? `<div style="padding:8px 18px; border-radius:999px; background:rgba(236,72,153,0.16); border:2px solid rgba(236,72,153,0.45); font-size:1.05rem; font-weight:800; color:#fbcfe8;">
               🎯 Match the Crowd <strong>+300</strong> • 🔥 2X Double Down
             </div>`
          : ""
      }

      <div style="font-size:clamp(1.65rem, 3.2vw, 2.45rem); font-weight:800; max-width:1020px; line-height:1.22;">
        "${esc(prompt)}"
      </div>

      ${
        isReveal
          ? m.totalSplit
            ? `<div id="mlRevealBody" class="arcade-panel ${freshReveal ? "reveal-hidden" : ""}" style="padding:18px 24px; border-color:#ef4444; background:rgba(127,29,29,0.55); max-width:640px;">
                <div class="pixel-font" style="color:#fca5a5; font-size:0.95rem; margin-bottom:6px;">💥 TOTAL SPLIT! NOBODY AGREED!</div>
                <div style="color:#fff; font-size:1.05rem;">Every vote went to a different person — 0 points! Read the room next round!</div>
              </div>`
            : `
        <div id="mlRevealBody" class="${freshReveal ? "reveal-hidden" : ""}" style="display:flex; flex-direction:column; align-items:center; gap:14px; width:100%;">
          ${
            m.unanimous
              ? `<div class="pixel-font" style="color:#4ade80; font-size:0.9rem;">🧠 UNANIMOUS HIVEMIND! +150 BONUS FOR ALL!</div>`
              : ""
          }
          <div style="display:flex; gap:18px; flex-wrap:wrap; justify-content:center;">
            ${m.winnerCharIds
              .map((cid) => {
                const c = roster.find((x) => x.id === cid);
                const vCount = voteCounts[cid] || 0;
                const pickers = votersByChar[cid] || [];
                return `
                  <div class="char-card claimed reveal-winner-glow" style="--char-color:${c?.color || "#facc15"}; width:235px; padding:14px;">
                    <div class="char-avatar-wrap">
                      ${c ? avatarImgTag(c.avatars?.[previewStyle] || c.avatar, c.avatar, c.name) : ""}
                      <div class="ready-stamp">👑 ${vCount} VOTE${vCount === 1 ? "" : "S"}</div>
                    </div>
                    <div class="char-name" style="font-size:1.3rem;">${esc(c?.name || cid)}</div>
                    <div class="char-title">${esc(c?.title || "")}</div>
                    ${
                      pickers.length > 0
                        ? `<div class="voter-chip-row" style="margin-top:8px;">
                             ${pickers.map((vp) => renderVoterChip(vp, freshReveal)).join("")}
                           </div>`
                        : ""
                    }
                  </div>
                `;
              })
              .join("")}
          </div>
        </div>
      `
          : ""
      }

      <div class="player-status-strip">
        ${players
          .map((p) => {
            const pts = m.lastPoints[p.id];
            const doubled = Boolean(m.doubleDowns?.[p.id]);
            let extra = "";
            if (isReveal) {
              if (pts > 0) extra = `${doubled ? "🔥 " : "🎯 "}+${pts}`;
              else if (pts < 0) extra = `💀 ${pts}`;
              else extra = "🐺 Lone Wolf";
            } else if (m.votes[p.id] && doubled) {
              extra = "🔥 2X";
            }
            return renderAvatarChip(p, Boolean(m.votes[p.id]), extra);
          })
          .join("")}
      </div>

      <button class="btn btn-gold btn-lg" id="btnMostLikelyNext">
        ${!isReveal ? "Reveal Crowd's #1 ▶" : m.roundIndex + 1 < m.totalRounds ? "Next Prompt ▶" : "Final Scoreboard 🏆"}
      </button>
    </section>
  `;
}

function renderBargain() {
  const b = state.bargain;
  const players = Object.values(state.players);
  const item = b.items[b.questionIndex];
  const secs = b.deadline ? Math.max(0, Math.ceil((b.deadline - Date.now()) / 1000)) : 0;

  if (b.phase === "final") {
    return `
      <section class="arcade-panel stage-card" style="border-color:#f59e0b;">
        ${renderWorldBanner("gjo_bargain")}
        <div class="pixel-font" style="color:var(--neon-gold); font-size:1.25rem;">
          🌻 ULTIMATE BARGAIN HUNTERS! 🌻
        </div>
        ${renderLeaderboard(players)}
        <div style="display:flex; gap:14px; flex-wrap:wrap; justify-content:center;">
          <button class="btn btn-gold btn-lg" data-next-party-game>▶️ Next Game!</button>
          <button class="btn btn-cyan btn-lg" id="btnBargainNext">4 More Items 🌻</button>
          <button class="btn btn-ghost btn-lg" id="btnBackLobby">🏠 Menu</button>
        </div>
      </section>
    `;
  }

  const isReveal = b.phase === "reveal";
  const freshReveal = isReveal && getRevealChoreoKey() !== lastChoreoKey;
  const votersByChoice = [[], [], [], []];
  if (isReveal) {
    for (const [pid, ans] of Object.entries(b.answers || {})) {
      if (state.players[pid] && ans.choiceIndex >= 0 && ans.choiceIndex <= 3) {
        votersByChoice[ans.choiceIndex].push(state.players[pid]);
      }
    }
  }
  return `
    <section class="arcade-panel stage-card" style="border-color:#f59e0b;">
      ${renderWorldBanner("gjo_bargain")}
      <div style="display:flex; align-items:center; justify-content:space-between; width:100%; max-width:960px; flex-wrap:wrap; gap:10px;">
        <span class="pixel-font" style="color:var(--neon-gold); font-size:0.8rem;">
          ITEM ${b.questionIndex + 1} OF ${b.totalQuestions} — GUESS THE REAL PRICE!
        </span>
        ${!isReveal ? `<div id="countdownPill" class="timer-pill">⏱ ${secs}s</div>` : `<span class="pixel-font" style="color:var(--neon-green); font-size:0.85rem;">PRICE REVEALED!</span>`}
      </div>

      <div style="font-size:3.8rem; line-height:1;">${item.emoji}</div>
      <div style="font-size:clamp(1.6rem, 3vw, 2.35rem); font-weight:800; max-width:980px;">${esc(item.item)}</div>
      <div style="color:var(--text-dim); font-size:1.25rem; margin-top:-8px;">${esc(item.description)}</div>

      <div class="trivia-grid">
        ${item.choices
          .map((price, idx) => {
            const cls = isReveal && !freshReveal ? (idx === item.correctIndex ? "correct" : "dimmed") : "";
            const letters = ["A", "B", "C", "D"];
            const pickers = votersByChoice[idx] || [];
            return `
              <div class="trivia-choice tc-${idx} ${cls}" data-mc-choice="${idx}" data-mc-correct="${idx === item.correctIndex ? "1" : "0"}">
                <div class="trivia-choice-main">
                  <span style="font-size:1.8rem;">🏷️</span>
                  <span><strong>${letters[idx]}.</strong> ${esc(price)}</span>
                </div>
                ${
                  isReveal && pickers.length > 0
                    ? `<div class="choice-voters">${pickers.map((vp) => renderVoterChip(vp, freshReveal)).join("")}</div>`
                    : ""
                }
              </div>
            `;
          })
          .join("")}
      </div>

      ${
        isReveal
          ? `<div id="mcFunFact" class="${freshReveal ? "reveal-hidden" : ""}" style="background:rgba(245,158,11,0.18); border:2px solid #f59e0b; padding:14px 22px; border-radius:12px; font-size:1.25rem; font-weight:700; max-width:940px;">
              🌻 ${esc(item.gjoNote)}
            </div>`
          : ""
      }

      <div class="player-status-strip">
        ${players
          .map((p) => {
            const ans = b.answers[p.id];
            const pts = b.lastPoints[p.id];
            const rank = b.lastRanks?.[p.id];
            const extra = isReveal
              ? pts > 0
                ? `${formatOrdinal(rank || 1)} • +${pts}!`
                : "Overpaid!"
              : ans
              ? `${formatOrdinal(ans.order)} locked!`
              : "";
            return renderAvatarChip(p, Boolean(ans), extra);
          })
          .join("")}
      </div>

      <button class="btn btn-gold btn-lg" id="btnBargainNext">
        ${!isReveal ? "Reveal Price ▶" : b.questionIndex + 1 < b.totalQuestions ? "Next Item ▶" : "Final Scoreboard 🏆"}
      </button>
    </section>
  `;
}

function renderTelephone() {
  const tp = state.telephone;
  const players = Object.values(state.players);
  const secs = tp.deadline ? Math.max(0, Math.ceil((tp.deadline - Date.now()) / 1000)) : 0;

  if (tp.phase === "write" || tp.phase === "draw" || tp.phase === "guess") {
    const stepMeta = {
      write: { badge: "📞 STEP 1 OF 3 — WRITE A SILLY PHRASE!", sub: "Write something funny on your phone for someone else to draw!" },
      draw: { badge: "🖍️ STEP 2 OF 3 — DRAW THE SECRET PHRASE!", sub: "Look at your phone and sketch the phrase you got!" },
      guess: { badge: "🤔 STEP 3 OF 3 — GUESS THE DRAWING!", sub: "Look at the mystery drawing on your phone and guess what it is!" },
    }[tp.phase];
    const isDone = (p) =>
      tp.phase === "write"
        ? tp.chains.some((c) => c.ownerId === p.id && Boolean(c.prompt))
        : tp.phase === "draw"
          ? tp.chains.some((c) => c.drawerId === p.id && Boolean(c.drawing))
          : tp.chains.some((c) => c.guesserId === p.id && Boolean(c.guess));
    return `
      <section class="arcade-panel stage-card">
        <div style="display:flex; align-items:center; justify-content:space-between; width:100%; max-width:960px; flex-wrap:wrap; gap:10px;">
          <span class="pixel-font" style="color:var(--neon-pink); font-size:0.8rem;">${stepMeta.badge}</span>
          <div id="countdownPill" class="timer-pill">⏱ ${secs}s</div>
        </div>
        <div style="font-size:1.3rem; font-weight:700; max-width:780px;">${stepMeta.sub}</div>
        <div class="player-status-strip">
          ${players.map((p) => renderAvatarChip(p, isDone(p))).join("")}
        </div>
        <button class="btn btn-ghost btn-sm" id="btnTelephoneNext">Skip Timer ▶</button>
      </section>
    `;
  }

  if (tp.phase === "reveal") {
    const c = tp.chains[tp.revealIndex];
    const owner = state.players[c?.ownerId];
    const drawer = state.players[c?.drawerId];
    const guesser = state.players[c?.guesserId];
    const freshReveal = getRevealChoreoKey() !== lastChoreoKey;
    return `
      <section class="arcade-panel stage-card">
        <div class="pixel-font" style="color:var(--neon-gold); font-size:0.85rem;">
          📞 TELEPHONE CHAIN ${tp.revealIndex + 1} OF ${tp.chains.length}
        </div>
        <div class="tp-reveal-grid">
          <div class="arcade-panel ${freshReveal ? "reveal-shown" : ""}" data-tp-beat="1" style="padding:20px; border-color:var(--neon-cyan);">
            <div style="font-size:0.95rem; font-weight:700; color:var(--text-dim); margin-bottom:8px;">✍️ ${esc(owner?.name || "Player")} WROTE:</div>
            <div style="font-size:clamp(1.35rem, 2.2vw, 1.8rem); font-weight:800; color:#fff; line-height:1.25;">"${esc(c?.prompt || "")}"</div>
          </div>
          <div class="napkin-frame ${freshReveal ? "reveal-hidden" : ""}" data-tp-beat="2" style="padding:10px; max-width:100%;">
            ${c?.drawing ? `<img src="${c.drawing}" alt="Telephone drawing" style="width:100%; max-height:56vh; object-fit:contain; border-radius:8px; display:block;" />` : `<div style="padding:40px; color:#64748b;">(No drawing!)</div>`}
            <div style="color:#1e293b; font-weight:800; font-size:1.05rem; margin-top:6px;">🖍️ Drawn by ${esc(drawer?.name || "Artist")}</div>
          </div>
          <div class="arcade-panel ${freshReveal ? "reveal-hidden" : ""}" data-tp-beat="3" style="padding:20px; border-color:var(--neon-pink);">
            <div style="font-size:0.95rem; font-weight:700; color:var(--text-dim); margin-bottom:8px;">🤔 ${esc(guesser?.name || "Guesser")} GUESSED:</div>
            <div style="font-size:clamp(1.35rem, 2.2vw, 1.85rem); font-weight:800; color:var(--neon-gold); line-height:1.25;">"${esc(c?.guess || "")}"</div>
          </div>
        </div>
        <button class="btn btn-gold btn-lg" id="btnTelephoneNext">
          ${tp.revealIndex + 1 < tp.chains.length ? "Next Chain ▶" : "Vote for Funniest Chain 🗳️"}
        </button>
      </section>
    `;
  }

  if (tp.phase === "vote") {
    return `
      <section class="arcade-panel stage-card">
        <div style="display:flex; align-items:center; justify-content:space-between; width:100%; max-width:960px; flex-wrap:wrap; gap:10px;">
          <span class="pixel-font" style="color:var(--neon-gold); font-size:0.85rem;">🗳️ VOTE FOR THE FUNNIEST CHAIN!</span>
          <div id="countdownPill" class="timer-pill">⏱ ${secs}s</div>
        </div>
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(230px, 1fr)); gap:12px; width:100%; max-width:980px;">
          ${tp.chains
            .map((c) => `
              <div class="arcade-panel" style="padding:12px; text-align:left;">
                <div style="font-size:0.82rem; color:var(--neon-cyan); font-weight:700;">"${esc(c.prompt)}"</div>
                ${c.drawing ? `<img src="${c.drawing}" style="width:100%; border-radius:8px; margin:8px 0; background:#fefce8;" />` : ""}
                <div style="font-size:0.88rem; color:var(--neon-gold); font-weight:700;">→ "${esc(c.guess)}"</div>
              </div>
            `)
            .join("")}
        </div>
        <div class="player-status-strip">
          ${players.map((p) => renderAvatarChip(p, Boolean(tp.votes[p.id]))).join("")}
        </div>
        <button class="btn btn-gold" id="btnTelephoneNext">Finish Voting ▶</button>
      </section>
    `;
  }

  const freshFinal = getRevealChoreoKey() !== lastChoreoKey;
  const chainVoteCounts = {};
  for (const cid of Object.values(tp.votes || {})) {
    chainVoteCounts[cid] = (chainVoteCounts[cid] || 0) + 1;
  }
  const topChain = [...(tp.chains || [])].sort(
    (a, b) => (chainVoteCounts[b.id] || 0) - (chainVoteCounts[a.id] || 0)
  )[0];
  const topVoters = topChain
    ? Object.entries(tp.votes || {})
        .filter(([, cid]) => cid === topChain.id)
        .map(([vid]) => state.players[vid])
        .filter(Boolean)
    : [];

  return `
    <section class="arcade-panel stage-card">
      <div class="pixel-font" style="color:var(--neon-gold); font-size:1.2rem;">📞 TELEPHONE PICTIONARY RESULTS! 🏆</div>
      ${
        topChain
          ? `
        <div class="napkin-winner-stage">
          <div class="napkin-frame ${!freshFinal ? "reveal-winner-glow" : ""}" id="tpWinFrame" style="background:#fefce8; border-color:var(--neon-gold); color:#1e293b;">
            <div class="pixel-font" style="font-size:0.76rem; color:#b45309; margin-bottom:6px;">
              📞 FUNNIEST CHAIN WINNER!
            </div>
            <div style="font-size:0.95rem; font-weight:800; color:#0369a1; margin-bottom:6px;">
              ✍️ ${esc(state.players[topChain.ownerId]?.name || "Writer")}: "${esc(topChain.prompt)}"
            </div>
            ${
              topChain.drawing
                ? `<img class="napkin-drawing-img" src="${topChain.drawing}" alt="Winning chain drawing" style="background:#fefce8; border-color:#f59e0b;" />`
                : ""
            }
            <div style="font-size:1.05rem; font-weight:800; color:#9a3412; margin-top:8px;">
              🤔 ${esc(state.players[topChain.guesserId]?.name || "Guesser")} guessed: "${esc(topChain.guess)}"
            </div>
            <div style="font-size:0.8rem; color:#475569; margin-top:4px;">
              🖍️ Drawn by ${esc(state.players[topChain.drawerId]?.name || "Artist")}
            </div>
            ${
              topVoters.length > 0
                ? `<div class="voter-chip-row" style="margin-top:8px;">
                     ${topVoters.map((vp) => renderVoterChip(vp, freshFinal)).join("")}
                   </div>`
                : ""
            }
          </div>
          <div>
            ${renderLeaderboard(players, tp.roundScores)}
          </div>
        </div>
      `
          : renderLeaderboard(players, tp.roundScores)
      }
      <div style="display:flex; gap:14px; flex-wrap:wrap; justify-content:center;">
        <button class="btn btn-gold btn-lg" data-next-party-game>▶️ Next Game!</button>
        <button class="btn btn-green btn-lg" id="btnTelephoneNext">Play Again 📞</button>
        <button class="btn btn-ghost btn-lg" id="btnBackLobby">🏠 Menu</button>
      </div>
    </section>
  `;
}

function renderCaption() {
  const cp = state.caption;
  const players = Object.values(state.players);
  const scene = cp.scenes[cp.roundIndex];
  const secs = cp.deadline ? Math.max(0, Math.ceil((cp.deadline - Date.now()) / 1000)) : 0;

  if (cp.phase === "final") {
    return `
      <section class="arcade-panel stage-card">
        <div class="pixel-font" style="color:var(--neon-gold); font-size:1.3rem;">🖼️ CAPTION CARL CHAMPIONS! 🏆</div>
        ${renderLeaderboard(players)}
        <div style="display:flex; gap:14px; flex-wrap:wrap; justify-content:center;">
          <button class="btn btn-gold btn-lg" data-next-party-game>▶️ Next Game!</button>
          <button class="btn btn-pink btn-lg" id="btnCaptionNext">3 More Carls 🖼️</button>
          <button class="btn btn-ghost btn-lg" id="btnBackLobby">🏠 Menu</button>
        </div>
      </section>
    `;
  }

  const isReveal = cp.phase === "reveal";
  const isVote = cp.phase === "vote";
  const freshVote = isVote && getRevealChoreoKey() !== lastChoreoKey;
  const freshReveal = isReveal && getRevealChoreoKey() !== lastChoreoKey;
  const capEntries = Object.entries(cp.captions);
  const votersByAuthor = {};
  for (const [vid, targetId] of Object.entries(cp.votes || {})) {
    if (!votersByAuthor[targetId]) votersByAuthor[targetId] = [];
    if (state.players[vid]) votersByAuthor[targetId].push(state.players[vid]);
  }
  const maxPts = Math.max(0, ...capEntries.map(([pid]) => cp.lastPoints[pid] || 0));
  const useTwoCol = capEntries.length >= 4;

  return `
    <section class="arcade-panel stage-card caption-stage-card">
      <div class="caption-topbar">
        <span class="pixel-font caption-round-tag">
          🖼️ CAPTION CARL ${cp.roundIndex + 1}/${cp.totalRounds}
        </span>
        <div class="caption-topbar-right">
          ${!isReveal ? `<div id="countdownPill" class="timer-pill caption-timer">⏱ ${secs}s</div>` : `<span id="cpStatusBadge" class="pixel-font" style="color:${freshReveal ? "var(--neon-gold)" : "#4ade80"}; font-size:0.85rem;">${freshReveal ? "TALLYING VOTES..." : "CAPTION WINNER!"}</span>`}
          <button class="btn btn-gold" id="btnCaptionNext" style="padding:10px 18px; font-size:0.9rem;">
            ${cp.phase === "write" ? "Start Voting ▶" : isVote ? "Reveal Winner ▶" : cp.roundIndex + 1 < cp.totalRounds ? "Next Carl ▶" : "Scoreboard 🏆"}
          </button>
        </div>
      </div>

      ${
        cp.phase === "write"
          ? `
        <div class="caption-write-stage">
          ${scene ? `<img class="pixel-img caption-hero-img" src="${esc(scene.image)}" alt="${esc(scene.title)}" />` : ""}
        </div>
        <div class="player-status-strip caption-compact-strip">
          ${players
            .map((p) => renderAvatarChip(p, Boolean(cp.captions[p.id]), ""))
            .join("")}
        </div>
      `
          : `
        <div class="caption-tv-stage">
          <div class="caption-scene-col">
            ${scene ? `<img class="pixel-img" src="${esc(scene.image)}" alt="${esc(scene.title)}" />` : ""}
          </div>
          <div class="caption-cards-grid ${useTwoCol ? "two-col" : ""}">
            ${capEntries
              .map(([pid, text], idx) => {
                const author = state.players[pid];
                const pts = cp.lastPoints[pid] || 0;
                const voters = votersByAuthor[pid] || [];
                const isWin = isReveal && maxPts > 0 && pts === maxPts;
                const staticDim = isReveal && !freshReveal && maxPts > 0 && !isWin ? "reveal-dim" : "";
                return `
                  <div class="quip-card ${freshVote ? "reveal-hidden" : ""} ${!freshReveal && isWin ? "reveal-winner-glow" : ""} ${staticDim}" data-vote-card="${idx}" data-cp-card="${esc(pid)}" data-cp-win="${isWin ? "1" : "0"}" style="border-color:${!freshReveal && isWin ? "var(--neon-gold)" : "var(--border-pixel)"};">
                    <div class="caption-quote">"${esc(text)}"</div>
                    ${
                      isReveal
                        ? `<div class="voter-chip-row">
                             ${voters.map((vp) => renderVoterChip(vp, freshReveal)).join("")}
                           </div>
                           <div class="${freshReveal ? "reveal-hidden" : ""}" data-cp-author="${esc(pid)}" style="margin-top:6px; display:flex; align-items:center; justify-content:center; gap:8px; font-size:0.95rem; color:${isWin ? "var(--neon-gold)" : "var(--text-dim)"}; font-weight:800;">
                             ${author?.avatar ? `<img src="${esc(resolveThemeAvatar(author.avatar))}" alt="" style="width:30px;height:30px;border-radius:50%;border:2px solid ${isWin ? "var(--neon-gold)" : "rgba(255,255,255,0.35)"};object-fit:cover;" />` : ""}
                             <span>${isWin ? "👑 " : ""}${esc(author?.name || "Player")} ${pts > 0 ? `• +${pts} pts!` : ""}</span>
                           </div>`
                        : ""
                    }
                  </div>
                `;
              })
              .join("")}
          </div>
        </div>
      `
      }
    </section>
  `;
}

function renderFibbage() {
  const fb = state.fibbage;
  const players = Object.values(state.players);
  const q = fb.questions[fb.roundIndex];
  const secs = fb.deadline ? Math.max(0, Math.ceil((fb.deadline - Date.now()) / 1000)) : 0;

  if (fb.phase === "final") {
    return `
      <section class="arcade-panel stage-card">
        <div class="pixel-font" style="color:var(--neon-gold); font-size:1.3rem;">🕵️ FAMILY FIBBAGE CHAMPIONS! 🏆</div>
        ${renderLeaderboard(players)}
        <div style="display:flex; gap:14px; flex-wrap:wrap; justify-content:center;">
          <button class="btn btn-gold btn-lg" data-next-party-game>▶️ Next Game!</button>
          <button class="btn btn-cyan btn-lg" id="btnFibbageNext">3 More Bluffs 🕵️</button>
          <button class="btn btn-ghost btn-lg" id="btnBackLobby">🏠 Menu</button>
        </div>
      </section>
    `;
  }

  const isReveal = fb.phase === "reveal";
  const isVote = fb.phase === "vote";
  const freshReveal = isReveal && getRevealChoreoKey() !== lastChoreoKey;

  return `
    <section class="arcade-panel stage-card">
      <div style="display:flex; align-items:center; justify-content:space-between; width:100%; max-width:960px; flex-wrap:wrap; gap:10px;">
        <span class="pixel-font" style="color:var(--neon-cyan); font-size:0.8rem;">
          🕵️ FAMILY FIBBAGE (${fb.roundIndex + 1}/${fb.totalRounds}) — ${esc(q?.category || "")}
        </span>
        ${!isReveal ? `<div id="countdownPill" class="timer-pill">⏱ ${secs}s</div>` : `<span id="fbStatusBadge" class="pixel-font" style="color:${freshReveal ? "var(--neon-gold)" : "#4ade80"}; font-size:0.85rem;">${freshReveal ? "REVEALING LIES..." : "TRUTH REVEALED!"}</span>`}
      </div>

      <div id="fbHeadline" style="font-size:clamp(1.6rem, 3.1vw, 2.35rem); font-weight:800; max-width:1040px; line-height:1.24;">
        ${esc(isReveal && !freshReveal ? q.prompt.replace(/_+/g, q.truth.toUpperCase()) : q.prompt)}
      </div>

      ${
        isReveal
          ? `<div id="fbCalloutBanner" class="fibbage-callout-banner ${freshReveal ? "reveal-hidden" : "is-truth"}">
               ${freshReveal ? "" : `✅ THE REAL TRUTH: ${esc(q.truth.toUpperCase())}!`}
             </div>`
          : ""
      }

      ${
        fb.phase === "write"
          ? `<div style="font-size:1.35rem; font-weight:700; color:var(--text-dim);">Type a believable <strong>LIE</strong> on your phone!</div>`
          : `
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(270px, 1fr)); gap:16px; width:100%; max-width:1120px;">
          ${fb.options
            .map((opt) => {
              const voterObjs = Object.entries(fb.votes)
                .filter(([, oid]) => oid === opt.id)
                .map(([vid]) => state.players[vid])
                .filter(Boolean);
              const authors = opt.authorIds.map((aid) => state.players[aid]?.name).filter(Boolean);
              const staticCls =
                !freshReveal && isReveal
                  ? opt.isTruth
                    ? "reveal-truth-glow"
                    : voterObjs.length > 0
                    ? ""
                    : "reveal-dim"
                  : "";
              const border = !freshReveal && isReveal && voterObjs.length > 0 && !opt.isTruth ? "#f97316" : "var(--border-pixel)";
              return `
                <div class="quip-card ${staticCls}" data-fb-opt="${esc(opt.id)}" data-fb-text="${esc(opt.text)}" data-fb-authors="${esc(authors.join(" & "))}" data-fb-victims="${esc(voterObjs.map((v) => v.name).join(" & "))}" data-fb-pts="${voterObjs.length * (fb.roundIndex === fb.totalRounds - 1 ? 1000 : 500)}" data-fb-truth="${opt.isTruth ? "1" : "0"}" data-fb-fooled="${!opt.isTruth && voterObjs.length > 0 ? "1" : "0"}" style="padding:16px; border-color:${border};">
                  <div style="font-size:1.45rem; font-weight:800; color:#fff;">${esc(opt.text)}</div>
                  ${
                    isReveal
                      ? `<div class="voter-chip-row">
                           ${voterObjs.map((vp) => renderVoterChip(vp, freshReveal)).join("")}
                         </div>
                         <div class="${freshReveal ? "reveal-hidden" : ""}" data-fb-meta="${esc(opt.id)}" style="margin-top:8px; font-size:0.88rem; font-weight:800; color:${opt.isTruth ? "#4ade80" : "#fb923c"};">
                           ${
                             opt.isTruth
                               ? `✅ REAL TRUTH! ${voterObjs.length ? `+${fb.roundIndex === fb.totalRounds - 1 ? 2000 : 1000} EACH!` : "Nobody spotted it!"}`
                               : authors.length
                               ? `🤥 ${esc(authors.join(" & "))}'s lie${voterObjs.length ? ` (+${voterObjs.length * (fb.roundIndex === fb.totalRounds - 1 ? 1000 : 500)}!)` : ""}`
                               : `🎭 Built-in decoy${voterObjs.length ? " — GOTCHA!" : ""}`
                           }
                         </div>`
                      : ""
                  }
                </div>
              `;
            })
            .join("")}
        </div>
        ${
          isReveal && q?.funFact
            ? `<div id="fbFunFact" class="${freshReveal ? "reveal-hidden" : ""}" style="background:rgba(56,189,248,0.16); border:2px solid var(--neon-cyan); padding:10px 18px; border-radius:12px; font-size:1.05rem; max-width:840px;">
                💡 ${esc(q.funFact)}
              </div>`
            : ""
        }
      `
      }

      <div class="player-status-strip">
        ${players
          .map((p) => {
            const pts = fb.lastPoints?.[p.id] || 0;
            const fooled = fb.lastFooledBy?.[p.id] || [];
            const extra = isReveal
              ? pts > 0
                ? `+${pts}${fooled.length ? ` (🤥${fooled.length})` : ""}`
                : ""
              : "";
            return renderAvatarChip(
              p,
              fb.phase === "write" ? Boolean(fb.lies[p.id]) : isVote ? Boolean(fb.votes[p.id]) : true,
              extra
            );
          })
          .join("")}
      </div>

      <button class="btn btn-gold btn-lg" id="btnFibbageNext">
        ${fb.phase === "write" ? "Show All Lies ▶" : isVote ? "Reveal Truth ▶" : fb.roundIndex + 1 < fb.totalRounds ? "Next Bluff ▶" : "Final Scoreboard 🏆"}
      </button>
    </section>
  `;
}

function renderTwoTruths() {
  const tt = state.twotruths;
  const players = Object.values(state.players);
  const spotId = tt.spotlightOrder[tt.roundIndex];
  const spot = state.players[spotId];
  const secs = tt.deadline ? Math.max(0, Math.ceil((tt.deadline - Date.now()) / 1000)) : 0;

  if (tt.phase === "final") {
    return `
      <section class="arcade-panel stage-card">
        <div class="pixel-font" style="color:var(--neon-gold); font-size:1.3rem;">🎭 TWO TRUTHS &amp; A LIE CHAMPIONS! 🏆</div>
        ${renderLeaderboard(players)}
        <div style="display:flex; gap:14px; flex-wrap:wrap; justify-content:center;">
          <button class="btn btn-gold btn-lg" data-next-party-game>▶️ Next Game!</button>
          <button class="btn btn-pink btn-lg" id="btnTwoTruthsNext">Play Again 🎭</button>
          <button class="btn btn-ghost btn-lg" id="btnBackLobby">🏠 Menu</button>
        </div>
      </section>
    `;
  }

  const isReveal = tt.phase === "reveal";
  const isVote = tt.phase === "vote";
  const isWrite = tt.phase === "write";
  const freshReveal = isReveal && getRevealChoreoKey() !== lastChoreoKey;
  const letters = ["A", "B", "C"];

  return `
    <section class="arcade-panel stage-card">
      <div style="display:flex; align-items:center; justify-content:space-between; width:100%; max-width:1020px; flex-wrap:wrap; gap:10px;">
        <span class="pixel-font" style="color:var(--neon-pink); font-size:0.85rem;">
          ${isWrite ? "🎭 TWO TRUTHS &amp; A LIE — EVERYONE WRITE!" : `🎭 SPOTLIGHT ${tt.roundIndex + 1} OF ${tt.totalRounds}`}
        </span>
        ${!isReveal ? `<div id="countdownPill" class="timer-pill">⏱ ${secs}s</div>` : `<span id="ttStatusBadge" class="pixel-font" style="color:${freshReveal ? "var(--neon-gold)" : "#4ade80"}; font-size:0.85rem;">${freshReveal ? "SPOTLIGHT REVEAL..." : "LIE EXPOSED!"}</span>`}
      </div>

      ${
        isWrite
          ? `<div style="font-size:clamp(1.55rem, 3vw, 2.3rem); font-weight:800; max-width:960px; line-height:1.25;">
              Everyone grab your phone! Write <strong>2 Truths &amp; 1 Sneaky Lie</strong>! 😏
            </div>
            <div style="font-size:1.15rem; color:var(--text-dim);">
              Everyone writes at the same time — then we spotlight each player back-to-back!
            </div>`
          : `
      <div style="display:flex; align-items:center; gap:14px; justify-content:center; flex-wrap:wrap;">
        ${spot?.avatar ? avatarImgTag(spot.avatar, spot.fallbackAvatar || spot.avatar, spot.name, `style="width:76px;height:76px;border-radius:16px;border:4px solid var(--neon-gold);"`) : ""}
        <div style="text-align:left;">
          <div class="pixel-font" style="color:var(--neon-gold); font-size:0.75rem;">SPOTLIGHT ON</div>
          <div style="font-size:1.85rem; font-weight:800;">${esc(spot?.name || "Player")}</div>
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:14px; width:100%; max-width:1020px;">
          ${tt.statements
            .map((s, idx) => {
              const voterObjs = Object.entries(tt.votes)
                .filter(([, sid]) => sid === s.id)
                .map(([vid]) => state.players[vid])
                .filter(Boolean);
              const staticCls = !freshReveal && isReveal ? (s.isLie ? "reveal-lie-glow" : "reveal-truth-glow") : "";
              return `
                <div class="quip-card ${staticCls}" data-tt-stmt="${esc(s.id)}" data-tt-lie="${s.isLie ? "1" : "0"}" style="padding:20px 24px; text-align:left; border-color:var(--border-pixel);">
                  <div style="font-size:clamp(1.3rem, 2.2vw, 1.7rem); font-weight:800; color:#fff;">
                    <span style="color:var(--neon-gold); margin-right:8px;">${letters[idx]}.</span> "${esc(s.text)}"
                  </div>
                  ${
                    isReveal
                      ? `<div class="voter-chip-row" style="justify-content:flex-start;">
                           ${voterObjs.map((vp) => renderVoterChip(vp, freshReveal)).join("")}
                         </div>
                         <div class="${freshReveal ? "reveal-hidden" : ""}" data-tt-meta="${esc(s.id)}" style="margin-top:8px; font-size:0.95rem; font-weight:800; color:${s.isLie ? "#fca5a5" : "#4ade80"};">
                           ${
                             s.isLie
                               ? `🤥 THAT WAS THE LIE! ${voterObjs.length ? "BUSTED! (+500 each)" : `${esc(spot?.name || "")} fooled the whole room!`}`
                               : `✅ 100% TRUE! ${voterObjs.length ? `Fooled ${voterObjs.length}!` : ""}`
                           }
                         </div>`
                      : ""
                  }
                </div>
              `;
            })
            .join("")}
        </div>
      `
      }

      <div class="player-status-strip">
        ${players
          .map((p) => {
            const pts = tt.lastPoints?.[p.id] || 0;
            const isSpot = !isWrite && p.id === spotId;
            const done = isWrite ? Boolean(tt.submitted?.[p.id]) : isVote ? isSpot || Boolean(tt.votes[p.id]) : true;
            const extra = isReveal
              ? pts > 0
                ? `+${pts}!`
                : isSpot
                ? "Spotlight"
                : ""
              : isSpot
              ? "🎭 Spotlight"
              : "";
            return renderAvatarChip(p, done, extra);
          })
          .join("")}
      </div>

      <button class="btn btn-gold btn-lg" id="btnTwoTruthsNext">
        ${isWrite ? "Start Spotlights ▶" : isVote ? "Expose the Lie ▶" : tt.roundIndex + 1 < tt.totalRounds ? "Next Spotlight ▶" : "Final Scoreboard 🏆"}
      </button>
    </section>
  `;
}

function renderHotTakes() {
  const ht = state.hottakes;
  const players = Object.values(state.players);
  const p = ht.prompts[ht.roundIndex];
  const secs = ht.deadline ? Math.max(0, Math.ceil((ht.deadline - Date.now()) / 1000)) : 0;

  if (ht.phase === "final") {
    return `
      <section class="arcade-panel stage-card">
        <div class="pixel-font" style="color:var(--neon-gold); font-size:1.3rem;">🔥 HOT TAKE SHOWDOWN CHAMPIONS! 🏆</div>
        ${renderLeaderboard(players)}
        <div style="display:flex; gap:14px; flex-wrap:wrap; justify-content:center;">
          <button class="btn btn-gold btn-lg" data-next-party-game>▶️ Next Game!</button>
          <button class="btn btn-pink btn-lg" id="btnHotTakesNext">4 More Hot Takes 🔥</button>
          <button class="btn btn-ghost btn-lg" id="btnBackLobby">🏠 Menu</button>
        </div>
      </section>
    `;
  }

  const isReveal = ht.phase === "reveal";
  const freshReveal = isReveal && getRevealChoreoKey() !== lastChoreoKey;
  const yesPlayers = players.filter((pl) => ht.votes[pl.id] === "yes");
  const noPlayers = players.filter((pl) => ht.votes[pl.id] === "no");
  const totalV = yesPlayers.length + noPlayers.length;
  const yesPct = totalV > 0 ? Math.round((yesPlayers.length / totalV) * 100) : 50;
  const noPct = 100 - yesPct;

  let verdictBanner = "";
  let debateCallout = "";
  if (isReveal) {
    if (ht.verdict === "split") {
      verdictBanner = `<div id="htVerdictBanner" class="rivalry-banner ${freshReveal ? "reveal-hidden" : ""}">⚖️ PERFECT 50/50 SPLIT! CHAOS BONUS FOR EVERYONE (+500)!</div>`;
      debateCallout = `🗣️ The couch is split right down the middle — argue it out!`;
    } else if (ht.verdict === "rebel" && ht.rebelName) {
      verdictBanner = `<div id="htVerdictBanner" class="rivalry-banner ${freshReveal ? "reveal-hidden" : ""}">🏴‍☠️ LONE REBEL! ${esc(ht.rebelName)} stood alone &amp; stole +600!</div>`;
      debateCallout = `🎤 ${esc(ht.rebelName)}, defend this unhinged take to the room!`;
    } else {
      const losers = ht.verdict === "yes" ? noPlayers : yesPlayers;
      const isUnanimous = losers.length === 0 && totalV > 0;
      verdictBanner = `<div id="htVerdictBanner" class="rivalry-banner ${freshReveal ? "reveal-hidden" : ""}">${isUnanimous ? "🤝 100% UNANIMOUS! Everyone gets +400!" : "🔥 MAJORITY WINS (+400)! Outvoted side gets 0!"}</div>`;
      debateCallout = isUnanimous
        ? `😴 Zero controversy! Everyone agreed!`
        : `🎤 ${losers.map((l) => esc(l.name)).join(" & ")}, explain yourselves!`;
    }
  }

  return `
    <section class="arcade-panel stage-card">
      <div style="display:flex; align-items:center; justify-content:space-between; width:100%; max-width:960px; flex-wrap:wrap; gap:10px;">
        <span class="pixel-font" style="color:#fb923c; font-size:0.8rem;">
          🔥 HOT TAKE SHOWDOWN (${ht.roundIndex + 1}/${ht.totalRounds})
        </span>
        ${!isReveal ? `<div id="countdownPill" class="timer-pill">⏱ ${secs}s</div>` : `<span class="pixel-font" style="color:#4ade80; font-size:0.85rem;">VERDICT IN!</span>`}
      </div>

      ${
        !isReveal
          ? `<div style="padding:8px 18px; border-radius:999px; background:rgba(251,146,60,0.16); border:2px solid rgba(251,146,60,0.45); font-size:1.05rem; font-weight:800; color:#fed7aa; max-width:960px;">
               🎯 Majority <strong>+400</strong> • 🏴‍☠️ Only Rebel <strong>+600</strong> • ⚖️ 50/50 Split <strong>+500</strong>
             </div>`
          : ""
      }

      <div style="font-size:clamp(1.65rem, 3.3vw, 2.45rem); font-weight:800; max-width:980px; line-height:1.22;">
        ${esc(p?.question || "")}
      </div>

      ${verdictBanner}
      ${debateCallout ? `<div style="font-size:1.25rem; font-weight:800; color:#fde047;">${debateCallout}</div>` : ""}

      ${
        isReveal
          ? `<div class="ht-verdict-bar">
               <div id="htBarYes" class="ht-bar-yes" data-target="${yesPct}" style="width:${freshReveal ? 50 : yesPct}%;"></div>
               <div id="htBarNo" class="ht-bar-no" data-target="${noPct}" style="width:${freshReveal ? 50 : noPct}%;"></div>
             </div>`
          : ""
      }

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:20px; width:100%; max-width:1040px;">
        <div class="arcade-panel" style="padding:24px; border-color:#38bdf8; background:rgba(37,99,235,0.22);">
          <div class="pixel-font" style="color:#38bdf8; font-size:1.15rem;">${esc(p?.yesLabel || "YES")}</div>
          ${
            isReveal
              ? `<div id="htYesPct" class="pixel-font" style="font-size:2.1rem; color:#fff; margin:12px 0;">${freshReveal ? "??%" : `${yesPct}%`}</div>
                 <div class="voter-chip-row">
                   ${yesPlayers.map((pl) => renderVoterChip(pl, freshReveal)).join("") || `<span style="color:var(--text-dim);">0 votes</span>`}
                 </div>`
              : ""
          }
        </div>
        <div class="arcade-panel" style="padding:24px; border-color:#ec4899; background:rgba(219,39,119,0.22);">
          <div class="pixel-font" style="color:#f472b6; font-size:1.15rem;">${esc(p?.noLabel || "NO")}</div>
          ${
            isReveal
              ? `<div id="htNoPct" class="pixel-font" style="font-size:2.1rem; color:#fff; margin:12px 0;">${freshReveal ? "??%" : `${noPct}%`}</div>
                 <div class="voter-chip-row">
                   ${noPlayers.map((pl) => renderVoterChip(pl, freshReveal)).join("") || `<span style="color:var(--text-dim);">0 votes</span>`}
                 </div>`
              : ""
          }
        </div>
      </div>

      <div class="player-status-strip">
        ${players
          .map((pl) => {
            const pts = ht.lastPoints?.[pl.id] || 0;
            return renderAvatarChip(pl, Boolean(ht.votes[pl.id]), isReveal && pts > 0 ? `+${pts}!` : "");
          })
          .join("")}
      </div>

      <button class="btn btn-gold btn-lg" id="btnHotTakesNext">
        ${!isReveal ? "Reveal Verdict ▶" : ht.roundIndex + 1 < ht.totalRounds ? "Next Hot Take ▶" : "Final Scoreboard 🏆"}
      </button>
    </section>
  `;
}

function renderAwards() {
  const aw = state.awards;
  const players = Object.values(state.players);
  return `
    <section class="arcade-panel stage-card">
      <div class="pixel-font" style="color:var(--neon-gold); font-size:1.35rem;">
        🏆 MITRAK FAMILY AWARDS CEREMONY! 🏆
      </div>
      <div style="color:var(--text-dim); font-size:1.05rem;">Based on tonight's real game stats!</div>
      <div class="awards-grid">
        ${(aw?.awards || [])
          .map(
            (a) => `
          <div class="award-card">
            <div style="font-size:2.2rem;">${a.emoji}</div>
            <div class="pixel-font" style="color:var(--neon-gold); font-size:0.72rem;">${esc(a.title)}</div>
            <div style="width:92px; height:92px; border-radius:14px; overflow:hidden; border:3px solid var(--neon-gold);">
              ${a.winnerAvatar ? avatarImgTag(a.winnerAvatar, a.winnerAvatar, a.winnerName, `style="width:100%;height:100%;object-fit:cover;"`) : ""}
            </div>
            <div style="font-weight:800; font-size:1.2rem; color:#fff;">${esc(a.winnerName)}</div>
            <div style="font-size:0.82rem; color:var(--text-dim);">${esc(a.subtitle)}</div>
            <div style="font-size:0.78rem; color:#4ade80; font-weight:700;">${esc(a.statLabel)}</div>
          </div>
        `
          )
          .join("")}
      </div>
      ${renderLeaderboard(players)}
      ${
        state.yearbookId
          ? `<div class="arcade-panel" style="padding:14px 18px; display:flex; align-items:center; gap:16px; flex-wrap:wrap; justify-content:center; border-color:var(--neon-cyan);">
              <div class="qr-box" style="width:92px; height:92px; padding:6px;">
                <img src="${getQrUrl(`${window.location.origin}/yearbook?id=${encodeURIComponent(state.yearbookId)}`)}" alt="Yearbook QR" />
              </div>
              <div style="text-align:left; max-width:360px;">
                <div class="pixel-font" style="font-size:0.75rem; color:var(--neon-cyan); margin-bottom:4px;">📸 TONIGHT'S FAMILY YEARBOOK!</div>
                <div style="font-size:0.9rem; color:var(--text-dim); margin-bottom:8px;">Scan to view & share tonight's drawings, Telephone chains, Carl captions & trophies!</div>
                <a class="btn btn-cyan btn-sm" href="/yearbook?id=${encodeURIComponent(state.yearbookId)}" target="_blank" style="text-decoration:none;">Open Yearbook Scrapbook ↗</a>
              </div>
            </div>`
          : ""
      }
      <div style="display:flex; gap:14px; flex-wrap:wrap; justify-content:center;">
        <button class="btn btn-gold btn-lg" data-next-party-game>▶️ Keep Playing!</button>
        <button class="btn btn-ghost btn-lg" id="btnBackLobby">🏠 Menu</button>
      </div>
    </section>
  `;
}

function getDesiredMusicTrack() {
  if (!state) return "lobby";
  const m = state.mode;
  if (m === "gauntlet" && state.gauntlet?.phase !== "final") return "panic";
  if (m === "trivia" && state.trivia?.escapeCarl && state.trivia?.phase !== "final") return "panic";
  if (state.christmasMode) return "holiday";
  if (m === "lobby") return "lobby";
  if (
    m === "awards" ||
    state[m]?.phase === "final" ||
    (m === "napkin" && state.napkin?.phase === "results")
  ) {
    return "victory";
  }
  if (m === "napkin" || m === "telephone" || m === "caption" || m === "blankout") {
    return "chill";
  }
  return "think";
}

function tryPatchPlayerStatusStrip() {
  if (!state) return false;
  // Blank-Out vote has no status strip; only waitingBanner changes when a vote locks in!
  if (state.mode === "blankout" && state.blankout?.phase === "vote") {
    return Boolean(document.querySelector(".stage-card .matchup-row"));
  }
  const strip = document.querySelector(".stage-card .player-status-strip");
  if (!strip) return false;
  const players = Object.values(state.players || {});
  let html = "";

  if (state.mode === "caption" && state.caption && (state.caption.phase === "write" || state.caption.phase === "vote")) {
    const cp = state.caption;
    html = players
      .map((p) => renderAvatarChip(p, cp.phase === "write" ? Boolean(cp.captions[p.id]) : Boolean(cp.votes[p.id]), ""))
      .join("");
  } else if (state.mode === "fibbage" && state.fibbage && (state.fibbage.phase === "write" || state.fibbage.phase === "vote")) {
    const fb = state.fibbage;
    html = players
      .map((p) => renderAvatarChip(p, fb.phase === "write" ? Boolean(fb.lies[p.id]) : Boolean(fb.votes[p.id]), ""))
      .join("");
  } else if (state.mode === "hottakes" && state.hottakes && state.hottakes.phase === "vote") {
    const ht = state.hottakes;
    html = players.map((p) => renderAvatarChip(p, Boolean(ht.votes[p.id]), "")).join("");
  } else if (state.mode === "mostlikely" && state.mostlikely && state.mostlikely.phase === "vote") {
    const m = state.mostlikely;
    html = players
      .map((p) => renderAvatarChip(p, Boolean(m.votes[p.id]), m.votes[p.id] && m.doubleDowns?.[p.id] ? "🔥 2X" : ""))
      .join("");
  } else if (state.mode === "trivia" && state.trivia && state.trivia.phase === "question") {
    const t = state.trivia;
    html = players
      .map((p) => {
        const ans = t.answers[p.id];
        return renderAvatarChip(p, Boolean(ans), ans ? `${formatOrdinal(ans.order)} locked!` : "");
      })
      .join("");
  } else if (state.mode === "bargain" && state.bargain && state.bargain.phase === "question") {
    const b = state.bargain;
    html = players
      .map((p) => {
        const ans = b.answers[p.id];
        return renderAvatarChip(p, Boolean(ans), ans ? `${formatOrdinal(ans.order)} locked!` : "");
      })
      .join("");
  } else if (state.mode === "napkin" && state.napkin && (state.napkin.phase === "draw" || state.napkin.phase === "vote")) {
    const n = state.napkin;
    html = players
      .map((p) => renderAvatarChip(p, n.phase === "draw" ? Boolean(n.submissions[p.id]) : Boolean(n.votes[p.id])))
      .join("");
  } else if (state.mode === "blankout" && state.blankout && state.blankout.phase === "write") {
    const b = state.blankout;
    html = players
      .map((p) => {
        const myM = b.matchups.filter((m) => m.playerIds.includes(p.id));
        return renderAvatarChip(p, myM.every((m) => Boolean(m.answers[p.id])));
      })
      .join("");
  } else if (state.mode === "gauntlet" && state.gauntlet && state.gauntlet.phase === "play") {
    const g = state.gauntlet;
    html = players.map((p) => renderAvatarChip(p, Boolean(g.results[p.id]))).join("");
  } else if (state.mode === "twotruths" && state.twotruths && state.twotruths.phase === "vote") {
    const tt = state.twotruths;
    const spotId = tt.spotlightOrder[tt.roundIndex];
    html = players
      .map((p) => renderAvatarChip(p, p.id === spotId || Boolean(tt.votes[p.id]), p.id === spotId ? "🎭 Spotlight" : ""))
      .join("");
  } else if (state.mode === "telephone" && state.telephone && ["write", "draw", "guess", "vote"].includes(state.telephone.phase)) {
    const tp = state.telephone;
    html = players
      .map((p) => {
        const done =
          tp.phase === "write"
            ? tp.chains.some((c) => c.ownerId === p.id && Boolean(c.prompt))
            : tp.phase === "draw"
              ? tp.chains.some((c) => c.drawerId === p.id && Boolean(c.drawing))
              : tp.phase === "guess"
                ? tp.chains.some((c) => c.guesserId === p.id && Boolean(c.guess))
                : Boolean(tp.votes[p.id]);
        return renderAvatarChip(p, done);
      })
      .join("");
  } else {
    return false;
  }

  strip.innerHTML = html;
  return true;
}

function render() {
  if (!state) return;

  if (state.mode !== "lobby") {
    clearWalkonTimers();
    walkonQueue.length = 0;
    walkonActive = false;
    document.getElementById("walkonSplash")?.remove();
  }

  // Apply Franny Pink Mode / Christmas Mode design layers across BOTH html & body (zero 1-frame flash!)
  const isPink = Boolean(state.pinkMode);
  const isXmas = Boolean(state.christmasMode);
  arcadeAudio.setVoiceStyle(isPink ? "franny" : "british");
  document.documentElement.classList.toggle("franny-pink-mode", isPink);
  document.documentElement.classList.toggle("christmas-theme-mode", isXmas);
  document.body.classList.toggle("franny-pink-mode", isPink);
  document.body.classList.toggle("christmas-theme-mode", isXmas);

  // Sync adaptive per-game music track & auto-enable Holiday Medley when Christmas Mode toggles on
  arcadeAudio.setMusicTrack(getDesiredMusicTrack());
  if (typeof window.__lastChristmasMode === "undefined") {
    window.__lastChristmasMode = Boolean(state.christmasMode);
  } else if (window.__lastChristmasMode !== Boolean(state.christmasMode)) {
    window.__lastChristmasMode = Boolean(state.christmasMode);
    arcadeAudio.setMusicEnabled(Boolean(state.christmasMode));
  }

  // Automatically pause background chiptune music during YouTube movie clips
  arcadeAudio.setMusicDucked(state.mode === "xmasclips" && state.xmasclips?.phase !== "final");

  let body = "";
  if (state.mode === "lobby") body = renderLobby();
  else if (state.mode === "napkin") body = renderNapkin();
  else if (state.mode === "trivia") body = renderTrivia();
  else if (state.mode === "blankout") body = renderBlankout();
  else if (state.mode === "gauntlet") body = renderGauntlet();
  else if (state.mode === "xmasclips") body = renderXmasClips();
  else if (state.mode === "mostlikely") body = renderMostLikely();
  else if (state.mode === "bargain") body = renderBargain();
  else if (state.mode === "telephone") body = renderTelephone();
  else if (state.mode === "caption") body = renderCaption();
  else if (state.mode === "fibbage") body = renderFibbage();
  else if (state.mode === "twotruths") body = renderTwoTruths();
  else if (state.mode === "hottakes") body = renderHotTakes();
  else if (state.mode === "awards") body = renderAwards();

  const liveTeamBar =
    state.mode !== "lobby" && state.mode !== "awards" && (state.teamMode || "solo") !== "solo"
      ? renderTeamTugBar(Object.values(state.players || {}))
      : "";
  const comebackBar =
    state.mode !== "lobby" && state.comebackBanner
      ? `<div class="rivalry-banner" style="margin:0 auto; max-width:960px;">${esc(state.comebackBanner)}</div>`
      : "";
  const audioBanner =
    !tvAudioUnlocked && !arcadeAudio.muted
      ? `<div id="audioUnlockBanner" class="audio-unlock-banner" style="margin:0 auto; max-width:740px;">
           <span>🔊 Tap anywhere on the TV (or press Space) to enable sound, music &amp; Gemini Host voice!</span>
         </div>`
      : "";
  app.innerHTML = `${renderTopbar()}${audioBanner}${liveTeamBar}${comebackBar}${body}`;
  updateWaitingBanner();
  runRevealChoreography();
  // Preserve live AI Comedy Host chyron if a mid-reveal re-render happened!
  const curKey = getRevealChoreoKey();
  if (curKey && activeRoastKey === curKey && activeRoastText && !document.getElementById("liveRoastChyron")) {
    showLiveRoastChyron(activeRoastText);
  }
  animateScoreRollups();
  syncGazetteTicker();

  // Highlight Final Round 2X Comeback Points across Trivia, Clips, Bargain Bin & Caption Carl
  const isFinalDouble =
    (state.mode === "trivia" && state.trivia && state.trivia.phase !== "final" && state.trivia.questionIndex === state.trivia.totalQuestions - 1) ||
    (state.mode === "xmasclips" && state.xmasclips && state.xmasclips.phase !== "final" && state.xmasclips.questionIndex === state.xmasclips.totalQuestions - 1) ||
    (state.mode === "bargain" && state.bargain && state.bargain.phase !== "final" && state.bargain.questionIndex === state.bargain.totalQuestions - 1) ||
    (state.mode === "caption" && state.caption && state.caption.phase !== "final" && state.caption.roundIndex === state.caption.totalRounds - 1) ||
    (state.mode === "fibbage" && state.fibbage && state.fibbage.phase !== "final" && state.fibbage.roundIndex === state.fibbage.totalRounds - 1) ||
    (state.mode === "twotruths" && state.twotruths && state.twotruths.phase !== "final" && state.twotruths.roundIndex === state.twotruths.totalRounds - 1) ||
    (state.mode === "hottakes" && state.hottakes && state.hottakes.phase !== "final" && state.hottakes.roundIndex === state.hottakes.totalRounds - 1);
  if (isFinalDouble) {
    const stage = document.querySelector(".stage-card");
    if (stage) {
      const pill = document.createElement("div");
      pill.className = "pixel-font";
      pill.style.cssText =
        "background:linear-gradient(90deg,#f97316,#ef4444); color:#fff; padding:6px 14px; border-radius:999px; font-size:0.72rem; border:2px solid #fde047; box-shadow:0 0 16px rgba(249,115,22,0.55);";
      pill.textContent = "🔥 FINAL ROUND — 2X POINTS! 🔥";
      stage.insertBefore(pill, stage.firstChild);
    }
  }

  // Bind buttons (instant in-place updates for Sound & Music so YouTube clips and animations NEVER reset!)
  document.getElementById("btnSound")?.addEventListener("click", (e) => {
    arcadeAudio.muted = !arcadeAudio.muted;
    arcadeAudio.unlock();
    if (arcadeAudio.muted) {
      arcadeAudio.stopVoice();
    } else {
      arcadeAudio.play("blip");
    }
    e.currentTarget.textContent = arcadeAudio.muted ? "🔇" : "🔊";
  });

  document.getElementById("btnMusic")?.addEventListener("click", (e) => {
    const on = arcadeAudio.toggleMusic();
    e.currentTarget.classList.toggle("btn-gold", on);
    e.currentTarget.classList.toggle("btn-ghost", !on);
    e.currentTarget.title = `Toggle Music (${arcadeAudio.getTrackLabel()})`;
  });

  document.getElementById("btnFullscreen")?.addEventListener("click", () => {
    toggleTvFullscreen();
  });

  document.getElementById("btnNewRoom")?.addEventListener("click", async () => {
    arcadeAudio.play("blip");
    // Tell all phones in the old room that the host reset the room so they drop cleanly to room entry!
    send({ type: "reset_room" });
    let nextCode = "";
    try {
      const res = await fetch(`/api/room/new?exclude=${encodeURIComponent(roomCode)}`, { cache: "no-store" });
      const data = await res.json();
      nextCode = data.roomCode;
    } catch {}
    if (!nextCode || nextCode === roomCode) {
      nextCode = `P${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    }
    roomCode = nextCode;
    isFreshSession = true;
    lastEventId = 0;
    walkonSeenChars.clear();
    const demoSuffix = isDemoMode ? "&demo=1" : "";
    window.history.replaceState({}, "", `${window.location.pathname}?room=${nextCode}${demoSuffix}`);
    connectSocket();
  });

  document.querySelectorAll("[data-set-theme]").forEach((btn) => {
    btn.addEventListener("click", () => {
      arcadeAudio.unlock();
      const t = btn.dataset.setTheme;
      // Apply theme classes optimistically on click for instant zero-flash swap
      const isPink = t === "franny";
      const isXmas = t === "christmas";
      document.documentElement.classList.toggle("franny-pink-mode", isPink);
      document.documentElement.classList.toggle("christmas-theme-mode", isXmas);
      document.body.classList.toggle("franny-pink-mode", isPink);
      document.body.classList.toggle("christmas-theme-mode", isXmas);
      send({ type: "set_theme", theme: t });
    });
  });

  document.getElementById("btnDemoBots")?.addEventListener("click", () => {
    arcadeAudio.unlock();
    if (demoBots.count > 0) {
      demoBots.clear();
    } else {
      demoBots.spawn(roomCode, 3, state);
    }
    render();
  });

  document.getElementById("btnSummonCarl")?.addEventListener("click", () => {
    arcadeAudio.unlock();
    triggerCarlIntrusion();
  });

  document.querySelectorAll("[data-next-party-game]").forEach((btn) => {
    btn.addEventListener("click", () => send({ type: "next_party_game" }));
  });

  document.querySelectorAll("#btnBackLobby").forEach((btn) =>
    btn.addEventListener("click", () => send({ type: "return_lobby" }))
  );

  document.getElementById("btnResetScores")?.addEventListener("click", () => {
    send({ type: "reset_scores" });
  });

  document.getElementById("btnToggleTvSettings")?.addEventListener("click", () => {
    settingsOpen = !settingsOpen;
    arcadeAudio.play("blip");
    render();
  });

  document.querySelectorAll("[data-set-spice]").forEach((btn) => {
    btn.addEventListener("click", () => {
      send({ type: "set_spice", spiceLevel: btn.dataset.setSpice });
    });
  });

  document.querySelectorAll("[data-set-team]").forEach((btn) => {
    btn.addEventListener("click", () => {
      arcadeAudio.play("blip");
      send({ type: "set_team_mode", teamMode: btn.dataset.setTeam });
    });
  });

  document.querySelectorAll("[data-open-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeCategory = btn.dataset.openCat;
      arcadeAudio.play("blip");
      render();
    });
  });

  document.querySelector("[data-cat-back]")?.addEventListener("click", () => {
    activeCategory = null;
    arcadeAudio.play("back");
    render();
  });

  document.querySelectorAll("[data-start]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeCategory = null;
      send({ type: "start_game", game: btn.dataset.start, worldId: btn.dataset.world || undefined });
    });
  });

  document.getElementById("btnNapkinNext")?.addEventListener("click", () => {
    send({ type: "napkin_next_pitch" });
  });

  document.getElementById("btnTriviaNext")?.addEventListener("click", () => {
    send({ type: "trivia_next" });
  });

  document.getElementById("btnBlankoutNext")?.addEventListener("click", () => {
    send({ type: "blankout_next" });
  });

  document.getElementById("btnGauntletNext")?.addEventListener("click", () => {
    send({ type: "gauntlet_next" });
  });

  document.getElementById("btnXmasNext")?.addEventListener("click", () => {
    send({ type: "xmasclips_next" });
  });

  document.getElementById("btnMostLikelyNext")?.addEventListener("click", () => {
    send({ type: "mostlikely_next" });
  });

  document.getElementById("btnBargainNext")?.addEventListener("click", () => {
    send({ type: "bargain_next" });
  });

  document.getElementById("btnTelephoneNext")?.addEventListener("click", () => {
    send({ type: "telephone_next" });
  });

  document.getElementById("btnCaptionNext")?.addEventListener("click", () => {
    send({ type: "caption_next" });
  });

  document.getElementById("btnFibbageNext")?.addEventListener("click", () => {
    send({ type: "fibbage_next" });
  });

  document.getElementById("btnSpinWheel")?.addEventListener("click", () => {
    arcadeAudio.unlock();
    send({ type: "spin_wheel" });
  });

  document.getElementById("btnTwoTruthsNext")?.addEventListener("click", () => {
    send({ type: "twotruths_next" });
  });

  document.getElementById("btnHotTakesNext")?.addEventListener("click", () => {
    send({ type: "hottakes_next" });
  });

  document.getElementById("btnReplayClip")?.addEventListener("click", () => {
    const q = state?.xmasclips?.questions?.[state.xmasclips.questionIndex];
    if (!q) return;
    if (ytPlayer && typeof ytPlayer.seekTo === "function") {
      try {
        ytPlayer.unMute();
        ytPlayer.seekTo(q.startSec, true);
        ytPlayer.playVideo();
        return;
      } catch {}
    }
    mountYouTubeClip(q);
  });

  document.getElementById("btnUnmuteClip")?.addEventListener("click", (e) => {
    if (ytPlayer && typeof ytPlayer.unMute === "function") {
      try {
        ytPlayer.unMute();
        ytPlayer.playVideo();
      } catch {}
    }
    e.currentTarget.style.display = "none";
  });

  // Mount YouTube player cleanly ONLY during guessing (clean thumbnail card on reveal!)
  if (state.mode === "xmasclips" && state.xmasclips && state.xmasclips.phase === "question") {
    const q = state.xmasclips.questions[state.xmasclips.questionIndex];
    if (q) mountYouTubeClip(q, true);
  } else if (ytPlayer && typeof ytPlayer.destroy === "function") {
    try { ytPlayer.destroy(); } catch {}
    ytPlayer = null;
  }
}

function runRevealChoreography() {
  const key = getRevealChoreoKey();
  if (!key) {
    if (lastChoreoKey) {
      clearRevealChoreography();
      lastChoreoKey = "";
    }
    return;
  }
  if (key === lastChoreoKey) return;
  clearRevealChoreography();
  lastChoreoKey = key;
  const deferredVoice = pendingRevealAnnounce;
  const deferredSfx = pendingRevealSfx;
  const deferredWinner = pendingRevealWinner;
  pendingRevealAnnounce = "";
  pendingRevealSfx = "";
  pendingRevealWinner = "";

  // 0. STAGGERED VOTING ENTRANCES (Caption Carl & Blank-Out — read each joke together!)
  if (
    (state.mode === "caption" && state.caption?.phase === "vote") ||
    (state.mode === "blankout" && state.blankout?.phase === "vote")
  ) {
    const cards = Array.from(document.querySelectorAll("[data-vote-card]"));
    cards.forEach((card, idx) => {
      scheduleBeat(140 + idx * 360, () => {
        card.classList.remove("reveal-hidden");
        card.classList.add("reveal-shown");
        arcadeAudio.play("pop");
      });
    });
    return;
  }

  // 1. FAMILY FIBBAGE — Fooled lies beat-by-beat with Jackbox Callout Banner -> Drumroll -> Truth Slam + Live AI Host!
  if (state.mode === "fibbage" && state.fibbage?.phase === "reveal") {
    const fb = state.fibbage;
    const q = fb.questions[fb.roundIndex];
    const fooledCards = Array.from(document.querySelectorAll('[data-fb-fooled="1"]'));
    const callout = document.getElementById("fbCalloutBanner");
    // Fire Gemini 2.5 Flash live host roast immediately in background while beat-by-beat reveal runs!
    const topLiarEntry = Object.entries(fb.lastFooledBy || {}).sort((a, b) => b[1].length - a[1].length)[0];
    const topLiarOpt = topLiarEntry
      ? fb.options.find((o) => o.authorIds.includes(topLiarEntry[0]))
      : fb.options.find((o) => !o.isTruth && o.authorIds.length > 0);
    if (q) {
      startLiveRoast(key, {
        game: "Family Fibbage",
        rating: state.spiceLevel || "pg",
        prompt: q.prompt,
        winnerName: topLiarEntry ? state.players[topLiarEntry[0]]?.name : "",
        winningText: topLiarOpt?.text || "",
        victims: topLiarEntry ? topLiarEntry[1].join(" and ") : "",
        truth: q.truth,
      });
    }
    let t = 320;

    const setCallout = (text, isTruth = false) => {
      if (!callout) return;
      callout.classList.remove("reveal-hidden", "reveal-shown", "is-truth");
      void callout.offsetWidth;
      if (isTruth) callout.classList.add("is-truth");
      callout.textContent = text;
      callout.classList.add("reveal-shown");
    };

    for (const card of fooledCards) {
      const optId = card.dataset.fbOpt;
      const lieText = (card.dataset.fbText || "").toUpperCase();
      const victims = (card.dataset.fbVictims || "SOMEBODY").toUpperCase();
      const authors = (card.dataset.fbAuthors || "").toUpperCase();
      const pts = card.dataset.fbPts || "500";
      scheduleBeat(t, () => {
        card.classList.add("reveal-spotlight");
        card.style.borderColor = "#f97316";
        arcadeAudio.play("gong");
        setCallout(`😱 ${victims} FELL FOR "${lieText}"!`);
        const chips = Array.from(card.querySelectorAll("[data-voter-chip]"));
        chips.forEach((chip, ci) => {
          scheduleBeat(ci * 200, () => {
            chip.classList.remove("reveal-hidden");
            chip.classList.add("pop-in");
            arcadeAudio.play("pop");
          });
        });
      });
      scheduleBeat(t + 820, () => {
        const meta = card.querySelector(`[data-fb-meta="${optId}"]`);
        if (meta) {
          meta.classList.remove("reveal-hidden");
          meta.classList.add("reveal-shown");
        }
        setCallout(
          authors
            ? `🤥 THAT WAS ${authors}'S LIE! +${pts}!`
            : `🎭 BUILT-IN DECOY — GOTCHA!`
        );
        arcadeAudio.play("select");
      });
      scheduleBeat(t + 1650, () => {
        card.classList.remove("reveal-spotlight");
      });
      t += 1800;
    }

    // Drumroll before slamming open the REAL TRUTH!
    scheduleBeat(t, () => {
      const badge = document.getElementById("fbStatusBadge");
      if (badge) badge.textContent = "🥁 DRUMROLL...";
      setCallout("🥁 AND THE REAL TRUTH IS...");
      arcadeAudio.play("drumroll");
    });

    scheduleBeat(t + 840, () => {
      const truthCard = document.querySelector('[data-fb-truth="1"]');
      const headline = document.getElementById("fbHeadline");
      const badge = document.getElementById("fbStatusBadge");
      if (headline && q) headline.textContent = q.prompt.replace(/_+/g, q.truth.toUpperCase());
      if (badge) {
        badge.textContent = "TRUTH REVEALED!";
        badge.style.color = "#4ade80";
      }
      if (q) setCallout(`✅ THE REAL TRUTH: ${q.truth.toUpperCase()}!`, true);
      if (truthCard) {
        truthCard.classList.add("reveal-truth-glow");
        const truthChips = Array.from(truthCard.querySelectorAll("[data-voter-chip]"));
        const meta = truthCard.querySelector("[data-fb-meta]");
        if (meta) {
          meta.classList.remove("reveal-hidden");
          meta.classList.add("reveal-shown");
        }
        if (truthChips.length > 0) {
          arcadeAudio.play("slam");
          triggerStageShake();
          truthChips.forEach((chip, ci) => {
            scheduleBeat(160 + ci * 180, () => {
              chip.classList.remove("reveal-hidden");
              chip.classList.add("pop-in");
              arcadeAudio.play("pop");
            });
          });
        } else {
          arcadeAudio.play("sad");
          showDramaticStamp("💀 NOBODY SPOTTED IT!", "#f97316", 2000);
        }
      }
      // Reveal unfooled lies dimmed underneath
      document.querySelectorAll('[data-fb-truth="0"][data-fb-fooled="0"]').forEach((c) => {
        c.classList.add("reveal-dim");
        const m = c.querySelector("[data-fb-meta]");
        if (m) m.classList.remove("reveal-hidden");
      });
      const ff = document.getElementById("fbFunFact");
      if (ff) {
        ff.classList.remove("reveal-hidden");
        ff.classList.add("reveal-shown");
      }
      scheduleBeat(420, () => speakLiveRoastOrFallback(key, deferredVoice));
    });
    return;
  }

  // 2. CAPTION CARL — Staggered Voter Chips -> Dim Runners-Up -> Drumroll -> #1 Winner Spotlight + Live AI Host!
  if (state.mode === "caption" && state.caption?.phase === "reveal") {
    const cp = state.caption;
    const scene = cp.scenes[cp.roundIndex];
    const topCapEntry = Object.entries(cp.lastPoints || {}).sort((a, b) => b[1] - a[1])[0];
    const winPid = topCapEntry?.[0] || Object.keys(cp.captions || {})[0];
    if (winPid && cp.captions[winPid]) {
      startLiveRoast(key, {
        game: "Caption Carl (roasting Crazy Carl from Hemet)",
        rating: state.spiceLevel || "pg",
        prompt: scene?.title || "Crazy Carl photo",
        winnerName: state.players[winPid]?.name || "Player",
        winningText: cp.captions[winPid],
      });
    }
    const allChips = Array.from(document.querySelectorAll("[data-voter-chip]"));
    allChips.forEach((chip, idx) => {
      scheduleBeat(220 + idx * 260, () => {
        chip.classList.remove("reveal-hidden");
        chip.classList.add("pop-in");
        arcadeAudio.play("pop");
      });
    });
    const afterVotes = 300 + allChips.length * 260 + 200;
    const nonWinners = Array.from(document.querySelectorAll('[data-cp-win="0"]'));
    const winners = Array.from(document.querySelectorAll('[data-cp-win="1"]'));

    scheduleBeat(afterVotes, () => {
      nonWinners.forEach((card) => {
        card.classList.add("reveal-dim");
        const auth = card.querySelector("[data-cp-author]");
        if (auth) {
          auth.classList.remove("reveal-hidden");
          auth.classList.add("reveal-shown");
        }
      });
      if (winners.length > 0) {
        const badge = document.getElementById("cpStatusBadge");
        if (badge) badge.textContent = "🥁 WINNER...";
        arcadeAudio.play("drumroll");
      }
    });

    const winnerAt = afterVotes + (winners.length > 0 ? 640 : 120);
    scheduleBeat(winnerAt, () => {
      const badge = document.getElementById("cpStatusBadge");
      if (badge) {
        badge.textContent = "CAPTION WINNER!";
        badge.style.color = "#4ade80";
      }
      winners.forEach((w) => {
        w.classList.add("reveal-winner-glow");
        const auth = w.querySelector("[data-cp-author]");
        if (auth) {
          auth.classList.remove("reveal-hidden");
          auth.classList.add("reveal-shown");
        }
      });
      const totalVotes = Object.keys(cp.votes || {}).length;
      const voteVals = Object.values(cp.votes || {});
      const isCleanSweep = totalVotes >= 2 && new Set(voteVals).size === 1;
      if (isCleanSweep) {
        arcadeAudio.play("slam");
        scheduleBeat(160, () => arcadeAudio.play("streak"));
        triggerStageShake();
        showDramaticStamp("🔥 CLEAN SWEEP!!", "#facc15", 2300);
        launchConfetti(state.players[voteVals[0]]?.characterId);
      } else {
        arcadeAudio.play("slam");
        if (winners.length > 0) triggerStageShake();
      }
      scheduleBeat(400, () => speakLiveRoastOrFallback(key, deferredVoice));
    });
    return;
  }

  // 3. FAMILY BLANK-OUT — Quiplash Head-to-Head Vote Slam + Family Slam + Live AI Host!
  if (state.mode === "blankout" && state.blankout?.phase === "reveal") {
    const mu = state.blankout.matchups[state.blankout.currentMatchupIndex];
    const boTop = Object.entries(state.blankout.lastPoints || {}).sort((a, b) => b[1] - a[1])[0];
    const boWinPid = boTop?.[0] || mu?.playerIds?.[0];
    if (mu && boWinPid && mu.answers?.[boWinPid]) {
      startLiveRoast(key, {
        game: "Family Blank-Out (Quiplash)",
        rating: state.spiceLevel || "pg",
        prompt: mu.prompt,
        winnerName: state.players[boWinPid]?.name || "Player",
        winningText: mu.answers[boWinPid],
      });
    }
    const allChips = Array.from(document.querySelectorAll("[data-voter-chip]"));
    allChips.forEach((chip, idx) => {
      scheduleBeat(240 + idx * 250, () => {
        chip.classList.remove("reveal-hidden");
        chip.classList.add("pop-in");
        arcadeAudio.play("pop");
      });
    });
    const afterVotes = 300 + allChips.length * 250 + 250;
    scheduleBeat(afterVotes, () => {
      document.querySelectorAll("[data-bo-author]").forEach((el) => {
        el.classList.remove("reveal-hidden");
        el.classList.add("reveal-shown");
      });
      document.querySelectorAll('[data-bo-win="1"]').forEach((w) => w.classList.add("reveal-winner-glow"));
      const voteVals = Object.values(mu?.votes || {});
      const isFamilySlam = voteVals.length >= 2 && new Set(voteVals).size === 1;
      if (isFamilySlam) {
        arcadeAudio.play("slam");
        scheduleBeat(150, () => arcadeAudio.play("streak"));
        triggerStageShake();
        showDramaticStamp("💥 FAMILY SLAM! +250!", "#facc15", 2400);
        launchConfetti(state.players[voteVals[0]]?.characterId);
      } else {
        arcadeAudio.play("fanfare");
      }
      scheduleBeat(400, () => speakLiveRoastOrFallback(key, deferredVoice));
    });
    return;
  }

  // 4. TELEPHONE PICTIONARY — 3-Beat Comic Strip Punchline + Live AI Host!
  if (state.mode === "telephone" && state.telephone?.phase === "reveal") {
    const c = state.telephone.chains[state.telephone.revealIndex];
    if (c && c.prompt && c.guess) {
      startLiveRoast(key, {
        game: "Telephone Pictionary",
        rating: state.spiceLevel || "pg",
        prompt: `Started as "${c.prompt}" (drawn by ${state.players[c.drawerId]?.name || "Artist"})`,
        winnerName: state.players[c.guesserId]?.name || "Guesser",
        winningText: `Somehow guessed: "${c.guess}"`,
      });
    }
    arcadeAudio.play("pop");
    scheduleBeat(1050, () => {
      const b2 = document.querySelector('[data-tp-beat="2"]');
      if (b2) {
        b2.classList.remove("reveal-hidden");
        b2.classList.add("reveal-shown");
      }
      arcadeAudio.play("blip");
    });
    scheduleBeat(2200, () => {
      const b3 = document.querySelector('[data-tp-beat="3"]');
      if (b3) {
        b3.classList.remove("reveal-hidden");
        b3.classList.add("reveal-shown");
      }
      arcadeAudio.play("slam");
      triggerStageShake();
      scheduleBeat(350, () => speakLiveRoastOrFallback(key, deferredVoice));
    });
    return;
  }

  // 4b. TELEPHONE PICTIONARY FINAL — Winning Chain Showcase + Voter Chips!
  if (state.mode === "telephone" && state.telephone?.phase === "final") {
    const allChips = Array.from(document.querySelectorAll("[data-voter-chip]"));
    allChips.forEach((chip, idx) => {
      scheduleBeat(200 + idx * 200, () => {
        chip.classList.remove("reveal-hidden");
        chip.classList.add("pop-in");
        arcadeAudio.play("pop");
      });
    });
    const slamAt = 260 + allChips.length * 200 + 220;
    scheduleBeat(slamAt, () => {
      document.getElementById("tpWinFrame")?.classList.add("reveal-winner-glow");
      arcadeAudio.play(deferredSfx || "victory");
      triggerStageShake();
      showDramaticStamp("📞 FUNNIEST CHAIN!", "#facc15", 2200);
      launchConfetti(deferredWinner);
      if (deferredVoice) scheduleBeat(420, () => arcadeAudio.speak(deferredVoice));
    });
    return;
  }

  // 5. HOT TAKE SHOWDOWN — Drumroll -> Tug-of-War Bar Smash -> Rebel/Split Stamp!
  if (state.mode === "hottakes" && state.hottakes?.phase === "reveal") {
    const ht = state.hottakes;
    arcadeAudio.play("drumroll");
    scheduleBeat(780, () => {
      const barYes = document.getElementById("htBarYes");
      const barNo = document.getElementById("htBarNo");
      const yPct = document.getElementById("htYesPct");
      const nPct = document.getElementById("htNoPct");
      if (barYes && barNo) {
        barYes.style.width = `${barYes.dataset.target}%`;
        barNo.style.width = `${barNo.dataset.target}%`;
        if (yPct) yPct.textContent = `${barYes.dataset.target}%`;
        if (nPct) nPct.textContent = `${barNo.dataset.target}%`;
      }
      const banner = document.getElementById("htVerdictBanner");
      if (banner) {
        banner.classList.remove("reveal-hidden");
        banner.classList.add("reveal-shown");
      }
      document.querySelectorAll("[data-voter-chip]").forEach((chip, idx) => {
        scheduleBeat(140 + idx * 140, () => {
          chip.classList.remove("reveal-hidden");
          chip.classList.add("pop-in");
          arcadeAudio.play("pop");
        });
      });
      if (ht.verdict === "rebel") {
        arcadeAudio.play("slam");
        scheduleBeat(150, () => arcadeAudio.play("streak"));
        triggerStageShake();
        showDramaticStamp(`🏴‍☠️ LONE REBEL: ${(ht.rebelName || "").toUpperCase()}!`, "#facc15", 2400);
        launchConfetti();
      } else if (ht.verdict === "split") {
        arcadeAudio.play("slam");
        triggerStageShake();
        showDramaticStamp("⚖️ 50/50 CHAOS SPLIT!", "#38bdf8", 2300);
        launchConfetti();
      } else {
        arcadeAudio.play("slam");
      }
      if (deferredVoice) scheduleBeat(450, () => arcadeAudio.speak(deferredVoice));
    });
    return;
  }

  // 6. TWO TRUTHS & A LIE — Voter Chips -> Drumroll -> Lie Exposed!
  if (state.mode === "twotruths" && state.twotruths?.phase === "reveal") {
    const allChips = Array.from(document.querySelectorAll("[data-voter-chip]"));
    allChips.forEach((chip, idx) => {
      scheduleBeat(220 + idx * 220, () => {
        chip.classList.remove("reveal-hidden");
        chip.classList.add("pop-in");
        arcadeAudio.play("pop");
      });
    });
    const rollAt = 320 + allChips.length * 220 + 200;
    scheduleBeat(rollAt, () => {
      const badge = document.getElementById("ttStatusBadge");
      if (badge) badge.textContent = "🥁 DRUMROLL...";
      arcadeAudio.play("drumroll");
    });
    scheduleBeat(rollAt + 800, () => {
      const badge = document.getElementById("ttStatusBadge");
      if (badge) {
        badge.textContent = "LIE EXPOSED!";
        badge.style.color = "#4ade80";
      }
      const lieCard = document.querySelector('[data-tt-lie="1"]');
      const lieChips = lieCard ? lieCard.querySelectorAll("[data-voter-chip]") : [];
      document.querySelectorAll("[data-tt-stmt]").forEach((card) => {
        const isLie = card.dataset.ttLie === "1";
        card.classList.add(isLie ? "reveal-lie-glow" : "reveal-truth-glow");
        const meta = card.querySelector("[data-tt-meta]");
        if (meta) {
          meta.classList.remove("reveal-hidden");
          meta.classList.add("reveal-shown");
        }
      });
      arcadeAudio.play("slam");
      triggerStageShake();
      if (lieChips.length > 0) {
        showDramaticStamp("🤥 LIE BUSTED!", "#ef4444", 2000);
      } else {
        showDramaticStamp("😈 FOOLED EVERYONE!", "#facc15", 2200);
        launchConfetti();
      }
      if (deferredVoice) scheduleBeat(420, () => arcadeAudio.speak(deferredVoice));
    });
    return;
  }

  // 7. CROWN THE CULPRIT — Drumroll -> Culprit Slam + Voter Chips + Hivemind/Split Stamp!
  if (state.mode === "mostlikely" && state.mostlikely?.phase === "reveal") {
    const m = state.mostlikely;
    arcadeAudio.play("drumroll");
    scheduleBeat(740, () => {
      const badge = document.getElementById("mlStatusBadge");
      if (badge) badge.textContent = m.totalSplit ? "TOTAL SPLIT!" : m.unanimous ? "🧠 HIVEMIND!" : "CROWNED!";
      const body = document.getElementById("mlRevealBody");
      if (body) {
        body.classList.remove("reveal-hidden");
        body.classList.add("reveal-shown");
      }
      document.querySelectorAll("[data-voter-chip]").forEach((chip, idx) => {
        scheduleBeat(160 + idx * 150, () => {
          chip.classList.remove("reveal-hidden");
          chip.classList.add("pop-in");
          arcadeAudio.play("pop");
        });
      });
      if (m.unanimous) {
        arcadeAudio.play("slam");
        scheduleBeat(140, () => arcadeAudio.play("streak"));
        triggerStageShake();
        showDramaticStamp("🧠 UNANIMOUS HIVEMIND!", "#4ade80", 2200);
        launchConfetti();
      } else if (m.totalSplit) {
        arcadeAudio.play("sad");
        showDramaticStamp("🐺 TOTAL CHAOS SPLIT!", "#f97316", 2000);
      } else {
        arcadeAudio.play("slam");
        triggerStageShake();
      }
      if (deferredVoice) scheduleBeat(420, () => arcadeAudio.speak(deferredVoice));
    });
    return;
  }

  // 8. NAPKIN PITCH & TATTOO PARLOR — Winning Creation Showcase + Investor Chips + Live AI Host!
  if (state.mode === "napkin" && state.napkin?.phase === "results") {
    const n = state.napkin;
    const isTattoo = n.worldId === "courtney_tattoo";
    const topEntry = Object.entries(n.roundScores || {}).sort((a, b) => b[1] - a[1])[0];
    const winSub = topEntry ? n.submissions?.[topEntry[0]] : null;
    if (winSub) {
      startLiveRoast(key, {
        game: isTattoo ? "Courtney's Tattoo Parlor" : "Napkin Pitch",
        rating: state.spiceLevel || "pg",
        prompt: winSub.problem || "",
        winnerName: state.players[topEntry[0]]?.name || "Artist",
        winningText: winSub.tagline ? `${winSub.title} (Reason: ${winSub.tagline})` : winSub.title,
      });
    }
    const allChips = Array.from(document.querySelectorAll("[data-voter-chip]"));
    allChips.forEach((chip, idx) => {
      scheduleBeat(220 + idx * 220, () => {
        chip.classList.remove("reveal-hidden");
        chip.classList.add("pop-in");
        arcadeAudio.play("pop");
      });
    });
    const slamAt = 280 + allChips.length * 220 + 220;
    scheduleBeat(slamAt, () => {
      document.getElementById("napkinWinFrame")?.classList.add("reveal-winner-glow");
      arcadeAudio.play(deferredSfx || "victory");
      triggerStageShake();
      showDramaticStamp(isTattoo ? "🌹 TOP INK WINNER!" : "🏆 MOST INVESTED!", "#facc15", 2200);
      launchConfetti(deferredWinner);
      scheduleBeat(420, () => speakLiveRoastOrFallback(key, deferredVoice));
    });
    return;
  }

  // 9. TRIVIA, CHRISTMAS CLIPS & BARGAIN BIN — Pop Voter Avatars onto A/B/C/D -> Slam Correct Answer!
  if (
    (state.mode === "trivia" && state.trivia?.phase === "reveal") ||
    (state.mode === "xmasclips" && state.xmasclips?.phase === "reveal") ||
    (state.mode === "bargain" && state.bargain?.phase === "reveal")
  ) {
    const allChips = Array.from(document.querySelectorAll("[data-voter-chip]"));
    allChips.forEach((chip, idx) => {
      scheduleBeat(160 + idx * 140, () => {
        chip.classList.remove("reveal-hidden");
        chip.classList.add("pop-in");
        arcadeAudio.play("pop");
      });
    });
    const slamAt = 240 + allChips.length * 140 + 260;
    scheduleBeat(slamAt, () => {
      const correctEl = document.querySelector('[data-mc-correct="1"]');
      const rightPickers = correctEl ? correctEl.querySelectorAll("[data-voter-chip]").length : 0;
      document.querySelectorAll("[data-mc-choice]").forEach((el) => {
        el.classList.add(el.dataset.mcCorrect === "1" ? "correct" : "dimmed");
      });
      const ff = document.getElementById("mcFunFact");
      if (ff) {
        ff.classList.remove("reveal-hidden");
        ff.classList.add("reveal-shown");
      }
      if (deferredSfx === "boss") {
        arcadeAudio.play("boss");
        triggerStageShake();
      } else if (rightPickers > 0 || allChips.length === 0) {
        arcadeAudio.play(deferredSfx || "fanfare");
        if (rightPickers === allChips.length && allChips.length >= 2) {
          triggerStageShake();
        }
      } else {
        arcadeAudio.play("sad");
      }
      if (deferredVoice) scheduleBeat(320, () => arcadeAudio.speak(deferredVoice));
    });
  }
}

function animateScoreRollups() {
  const els = Array.from(document.querySelectorAll("[data-rollup-to]"));
  if (!els.length) {
    lastRollupKey = "";
    return;
  }
  const key = `${state?.mode}:${state?.lastEvent?.id || 0}:${els.map((e) => e.dataset.rollupTo).join(",")}`;
  if (key === lastRollupKey) return;
  lastRollupKey = key;

  const durationMs = 680;
  const startAt = performance.now();
  let lastTick = 0;

  const step = (now) => {
    const t = Math.min(1, (now - startAt) / durationMs);
    const eased = 1 - Math.pow(1 - t, 3);
    for (const el of els) {
      const from = Number(el.dataset.rollupFrom || 0);
      const to = Number(el.dataset.rollupTo || 0);
      el.textContent = String(Math.round(from + (to - from) * eased));
    }
    if (t < 1) {
      if (now - lastTick > 110) {
        lastTick = now;
        arcadeAudio.play("coin");
      }
      requestAnimationFrame(step);
    }
  };
  requestAnimationFrame(step);
}

function toggleTvFullscreen() {
  try {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  } catch {}
}

// Living-room TV keyboard shortcuts (Space/Enter/Right = Advance, F = Fullscreen, M = Mute, B = Music)
document.addEventListener("keydown", (e) => {
  if (e.target && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
  if (!tvAudioUnlocked) {
    tvAudioUnlocked = true;
    arcadeAudio.unlock();
    document.getElementById("audioUnlockBanner")?.remove();
  }
  const k = e.key.toLowerCase();
  if (k === "f" && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    toggleTvFullscreen();
    return;
  }
  if (k === "m" && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    document.getElementById("btnSound")?.click();
    return;
  }
  if (k === "b" && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    document.getElementById("btnMusic")?.click();
    return;
  }
  if (e.key === " " || e.key === "ArrowRight") {
    if (state?.mode === "lobby") return;
    const primaryBtn = document.querySelector(
      "#btnCaptionNext, #btnFibbageNext, #btnBlankoutNext, #btnTriviaNext, #btnNapkinNext, #btnTelephoneNext, #btnHotTakesNext, #btnTwoTruthsNext, #btnMostLikelyNext, #btnBargainNext, #btnGauntletNext, #btnXmasNext, [data-next-party-game]"
    );
    if (primaryBtn) {
      e.preventDefault();
      primaryBtn.click();
    }
  }
});

// Jackbox-style: when the TV refreshes or closes, cleanly close the old room so phones bounce to Room Code entry
window.addEventListener("pagehide", () => {
  const keep = new URLSearchParams(window.location.search).get("keep") === "1";
  if (!keep && ws && ws.readyState === WebSocket.OPEN) {
    try { ws.send(JSON.stringify({ type: "reset_room" })); } catch {}
  }
});

initRoom();
