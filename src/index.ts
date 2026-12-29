import { PartyRoom } from "./party-room";

export { PartyRoom };

export interface Env {
  PARTY_ROOM: DurableObjectNamespace<PartyRoom>;
  ASSETS: Fetcher;
  GEMINI_API_KEY?: string;
  GEMINI_TTS_MODEL?: string;
  GEMINI_TTS_VOICE?: string;
}

const PG_START_CODES = [
  "PINK", "STAR", "PONY", "CAKE", "GLOW", "BOWS", "GOLD", "SNOW",
  "GIFT", "WISH", "BELL", "FROG", "DUCK", "MOON", "HUGS", "PLAY",
  "COOL", "ZOOM", "MINT", "GEMS", "BEAR", "TACO", "TOAD", "FAWN",
  "SURF", "WAVE", "PALM", "SAND", "COVE", "PIER", "TIDE", "KELP",
  "PINE", "TREE", "SLED", "YULE", "MIST", "HOOP", "KITE", "LION",
  "WOLF", "HAWK", "DEER", "SEAL", "CRAB", "CLAM", "PLUM", "PEAR",
  "LIME", "KIWI", "SODA", "FIZZ", "JAZZ", "ROCK", "BEAT", "DRUM",
  "HERO", "KING", "DUKE", "CHEF", "WAND", "RING", "CAPE", "BOLT",
];

function generateRoomCode(exclude = ""): string {
  const ex = exclude.toUpperCase();
  const pool = ex ? PG_START_CODES.filter((c) => c !== ex) : PG_START_CODES;
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Wraps raw 24kHz 16-bit mono PCM bytes from Gemini TTS in a standard 44-byte WAV header.
 */
function pcmToWav(pcmBytes: Uint8Array, sampleRate = 24000): Uint8Array {
  const wav = new Uint8Array(44 + pcmBytes.length);
  const view = new DataView(wav.buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + pcmBytes.length, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, "data");
  view.setUint32(40, pcmBytes.length, true);
  wav.set(pcmBytes, 44);
  return wav;
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

const CAPTION_CARL_PASSWORD = "Andrew";
const CAPTION_CARL_COOKIE_NAME = "cc_auth";
const CAPTION_CARL_COOKIE_VALUE = "cc_v1_andrew_ok";
const NOINDEX_HEADERS: Record<string, string> = {
  "X-Robots-Tag": "noindex, nofollow, noarchive, nosnippet",
  "Cache-Control": "private, no-store",
};

function isCaptionCarlAuthed(request: Request): boolean {
  const hdrPass = (request.headers.get("X-Caption-Carl-Password") || "").trim();
  if (hdrPass === CAPTION_CARL_PASSWORD) return true;
  const cookieHeader = request.headers.get("Cookie") || "";
  const parts = cookieHeader.split(";").map((c) => c.trim());
  return parts.includes(`${CAPTION_CARL_COOKIE_NAME}=${CAPTION_CARL_COOKIE_VALUE}`);
}

function renderCaptionCarlGateHtml(): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="robots" content="noindex, nofollow, noarchive, nosnippet" />
    <meta name="theme-color" content="#1a110b" />
    <title>Private Page</title>
    <style>
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        min-height: 100dvh;
        display: grid;
        place-items: center;
        padding: 20px;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        color: #fffbeb;
        background:
          radial-gradient(circle at 20% 15%, rgba(249, 115, 22, 0.2), transparent 45%),
          linear-gradient(170deg, #1a110b 0%, #2a180d 55%, #190d0a 100%);
      }
      .card {
        width: min(380px, 100%);
        background: #2b1a10;
        border: 3px solid #facc15;
        border-radius: 18px;
        padding: 26px 22px;
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.55);
        text-align: center;
      }
      h1 {
        margin: 0 0 8px;
        font-size: 1.35rem;
        color: #facc15;
      }
      p {
        margin: 0 0 18px;
        font-size: 0.95rem;
        color: #fed7aa;
      }
      input {
        width: 100%;
        padding: 13px 14px;
        border-radius: 12px;
        border: 2px solid #78350f;
        background: #1a110b;
        color: #fffbeb;
        font-size: 1.05rem;
        outline: none;
        margin-bottom: 12px;
      }
      input:focus { border-color: #facc15; }
      button {
        width: 100%;
        padding: 13px 16px;
        border-radius: 12px;
        border: 0;
        background: #facc15;
        color: #1a110b;
        font-size: 1rem;
        font-weight: 800;
        cursor: pointer;
      }
      button:disabled { opacity: 0.6; cursor: default; }
      .err {
        min-height: 20px;
        margin-top: 10px;
        color: #fca5a5;
        font-size: 0.9rem;
        font-weight: 600;
      }
    </style>
  </head>
  <body>
    <form class="card" id="gateForm">
      <h1>🔒 Private Page</h1>
      <p>Enter the password to continue.</p>
      <input id="pw" type="password" autocomplete="current-password" placeholder="Password" autofocus required />
      <button id="btn" type="submit">Unlock</button>
      <div class="err" id="err"></div>
    </form>
    <script>
      const form = document.getElementById("gateForm");
      const pw = document.getElementById("pw");
      const btn = document.getElementById("btn");
      const err = document.getElementById("err");
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        err.textContent = "";
        btn.disabled = true;
        try {
          const res = await fetch("/caption-carl/auth", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ password: pw.value }),
          });
          if (res.ok) {
            window.location.reload();
            return;
          }
          err.textContent = "Incorrect password — try again.";
          pw.select();
        } catch {
          err.textContent = "Connection error — try again.";
        } finally {
          btn.disabled = false;
        }
      });
    </script>
  </body>
</html>`;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Always serve strict robots.txt so crawlers immediately stay out
    if (url.pathname === "/robots.txt") {
      return new Response("User-agent: *\nDisallow: /\n", {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=UTF-8",
          ...NOINDEX_HEADERS,
        },
      });
    }

    // 0a. Shared Password Auth endpoint (unlocks full game + Caption Carl across *.mitrak.org)
    if (
      (url.pathname === "/auth" ||
        url.pathname === "/caption-carl/auth" ||
        url.pathname === "/api/caption-carl/auth") &&
      request.method === "POST"
    ) {
      const body = (await request.json().catch(() => ({}))) as { password?: string };
      const attempt = String(body.password || "").trim();
      if (attempt !== CAPTION_CARL_PASSWORD) {
        return Response.json({ ok: false, error: "Incorrect password" }, { status: 401, headers: NOINDEX_HEADERS });
      }
      const isHttps = url.protocol === "https:";
      const isMitrak = url.hostname === "mitrak.org" || url.hostname.endsWith(".mitrak.org");
      const cookieParts = [
        `${CAPTION_CARL_COOKIE_NAME}=${CAPTION_CARL_COOKIE_VALUE}`,
        "Path=/",
        "HttpOnly",
        "SameSite=Lax",
        "Max-Age=2592000",
      ];
      if (isHttps) cookieParts.push("Secure");
      if (isMitrak) cookieParts.push("Domain=.mitrak.org");
      return Response.json(
        { ok: true },
        {
          headers: {
            ...NOINDEX_HEADERS,
            "Set-Cookie": cookieParts.join("; "),
          },
        }
      );
    }

    // 0b. Persistent Caption Carl Archive REST API (password-protected + noindex)
    if (url.pathname.startsWith("/api/caption-carl") || url.pathname.startsWith("/caption-carl/api")) {
      const origin = request.headers.get("Origin") || "";
      const allowedOrigin =
        origin === "https://mitrak.org" ||
        origin === "https://www.mitrak.org" ||
        origin === "https://party.mitrak.org"
          ? origin
          : "";
      const corsHeaders: Record<string, string> = {
        ...NOINDEX_HEADERS,
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, X-Caption-Carl-Password",
        ...(allowedOrigin
          ? { "Access-Control-Allow-Origin": allowedOrigin, "Access-Control-Allow-Credentials": "true" }
          : {}),
      };
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: corsHeaders });
      }
      if (!isCaptionCarlAuthed(request)) {
        return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders });
      }
      const subPath = url.pathname.startsWith("/caption-carl/api")
        ? url.pathname.slice("/caption-carl/api".length)
        : url.pathname.slice("/api/caption-carl".length);
      const archiveStub = env.PARTY_ROOM.getByName("__CAPTION_CARL_ARCHIVE__");
      let res: Response;
      if ((subPath === "" || subPath === "/") && request.method === "GET") {
        res = await archiveStub.fetch("https://archive.internal/?archive=list");
      } else if (subPath === "/submit" && request.method === "POST") {
        res = await archiveStub.fetch("https://archive.internal/?archive=add", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: await request.text(),
        });
      } else if (subPath === "/vote" && request.method === "POST") {
        res = await archiveStub.fetch("https://archive.internal/?archive=vote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: await request.text(),
        });
      } else if (subPath === "/clear" && request.method === "POST") {
        res = await archiveStub.fetch("https://archive.internal/?archive=clear", {
          method: "POST",
        });
      } else {
        return Response.json({ error: "Not found" }, { status: 404, headers: corsHeaders });
      }
      const body = await res.text();
      return new Response(body, {
        status: res.status,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    // 0c. Global Auth Gate — lock the ENTIRE game, pages, APIs, WebSockets & assets behind "Andrew"
    if (!isCaptionCarlAuthed(request)) {
      const isApi = url.pathname.startsWith("/api/") || url.pathname.startsWith("/caption-carl/api");
      const isWs = url.pathname.startsWith("/ws/");
      const isStaticFile = /\.(js|mjs|css|png|jpg|jpeg|webp|gif|svg|ico|woff|woff2|ttf|json|map|wav|mp3)$/i.test(
        url.pathname
      );
      if (isApi) {
        return Response.json({ error: "Unauthorized" }, { status: 401, headers: NOINDEX_HEADERS });
      }
      if (isWs || isStaticFile) {
        return new Response("Unauthorized", { status: 401, headers: NOINDEX_HEADERS });
      }
      return new Response(renderCaptionCarlGateHtml(), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=UTF-8",
          ...NOINDEX_HEADERS,
        },
      });
    }

    // 0d. Protected Caption Carl Page (/caption-carl, /caption-carl/, /caption-carl.html) + strict noindex
    if (
      url.pathname === "/caption-carl" ||
      url.pathname === "/caption-carl/" ||
      url.pathname === "/caption-carl.html"
    ) {
      const assetUrl = new URL("/caption-carl.html", url.origin);
      const assetRes = await env.ASSETS.fetch(new Request(assetUrl.toString(), { method: "GET" }));
      const headers = new Headers(assetRes.headers);
      for (const [k, v] of Object.entries(NOINDEX_HEADERS)) headers.set(k, v);
      return new Response(assetRes.body, { status: assetRes.status, headers });
    }

    // 0b. Shareable Family Game Night Yearbook REST API
    if (url.pathname === "/api/yearbook" && request.method === "GET") {
      const ybStub = env.PARTY_ROOM.getByName("__YEARBOOK_ARCHIVE__");
      const idParam = url.searchParams.get("id") || "";
      const forward = idParam
        ? `https://yearbook.internal/?yearbook=get&id=${encodeURIComponent(idParam)}`
        : "https://yearbook.internal/?yearbook=latest";
      const res = await ybStub.fetch(forward);
      return new Response(await res.text(), {
        status: res.status,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }

    // 1. WebSocket connection to a specific Durable Object room
    if (url.pathname.startsWith("/ws/")) {
      let rawCode = url.pathname.slice(4).replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
      if (!rawCode || rawCode.length > 8) {
        return new Response("Invalid room code", { status: 400 });
      }
      // If a player manually typed a themed display code (e.g. BARF, WILD), resolve to the live room
      if (url.searchParams.get("role") === "player") {
        try {
          const reg = env.PARTY_ROOM.getByName("__CODE_REGISTRY__");
          const aliasRes = await reg.fetch(`https://registry.internal/?aliasGet=${rawCode}`);
          if (aliasRes.ok) {
            const data = (await aliasRes.json()) as { target?: string };
            if (data?.target) rawCode = data.target;
          }
        } catch {
          // Fallback to literal roomCode
        }
      }
      const stub = env.PARTY_ROOM.getByName(rawCode);
      const forwardUrl = new URL(request.url);
      forwardUrl.searchParams.set("room", rawCode);
      return stub.fetch(new Request(forwardUrl.toString(), request));
    }

    // 2. Create a fresh 4-letter room code (never repeating ?exclude=OLD)
    if (url.pathname === "/api/room/new") {
      const exclude = (url.searchParams.get("exclude") || "").replace(/[^a-zA-Z0-9]/g, "");
      return Response.json(
        { roomCode: generateRoomCode(exclude) },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // 3. Gemini Voice Announcer endpoint with Cloudflare Edge Caching & natural host direction
    if (url.pathname === "/api/speak" && request.method === "POST") {
      if (!env.GEMINI_API_KEY) {
        return Response.json({ fallback: true, reason: "no_api_key" });
      }
      try {
        const body = (await request.json()) as { text?: string; style?: string };
        // Clean emojis, underscores, and odd punctuation so TTS sounds natural and never robotic
        const cleanText = String(body.text || "")
          .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
          .replace(/_+/g, "blank")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 240);
        if (!cleanText) {
          return Response.json({ fallback: true, reason: "empty" });
        }

        const style = body.style === "franny" ? "franny" : "british";
        const model = env.GEMINI_TTS_MODEL || "gemini-2.5-flash-preview-tts";
        const voiceName = style === "franny" ? env.GEMINI_TTS_VOICE || "Puck" : "Charon";
        const voiceDirection =
          style === "franny"
            ? "Speak naturally like a warm, witty, charismatic living-room party game host — conversational, playful, and genuinely fun, never stiff or robotic. Say ONLY the exact line below:"
            : "Speak in a warm, sophisticated, charming British male accent (refined Received Pronunciation, like a witty British television game show host) — articulate, poised, dryly humorous, and effortlessly entertaining, never stiff or robotic. Say ONLY the exact line below:";

        // Check Cloudflare Edge Cache first so reused phrases cost 0 API calls & play instantly!
        const cacheKeyStr =
          style === "franny"
            ? `v2:${model}:${voiceName}:${cleanText.toLowerCase()}`
            : `v3:${style}:${model}:${voiceName}:${cleanText.toLowerCase()}`;
        const hashBuf = await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(cacheKeyStr)
        );
        const hashHex = Array.from(new Uint8Array(hashBuf))
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");
        const cacheReq = new Request(`https://tts-cache.party.mitrak.org/${hashHex}.wav`);
        const edgeCache = caches.default;
        const cached = await edgeCache.match(cacheReq);
        if (cached) {
          return cached;
        }

        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          env.GEMINI_API_KEY
        )}`;

        const geminiRes = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `${voiceDirection}\n\n${cleanText}`,
                  },
                ],
              },
            ],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          }),
        });

        if (!geminiRes.ok) {
          return Response.json({ fallback: true, status: geminiRes.status });
        }

        const data = (await geminiRes.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{
                inlineData?: { mimeType?: string; data?: string };
              }>;
            };
          }>;
        };

        const inline = data.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        if (!inline?.data) {
          return Response.json({ fallback: true, reason: "no_audio" });
        }

        const rawBytes = base64ToBytes(inline.data);
        const isPcm = (inline.mimeType || "").toLowerCase().includes("pcm") || !inline.mimeType;
        const audioBytes = isPcm ? pcmToWav(rawBytes, 24000) : rawBytes;
        const contentType = isPcm ? "audio/wav" : inline.mimeType || "audio/wav";

        const audioRes = new Response(audioBytes, {
          headers: {
            "Content-Type": contentType,
            "Cache-Control": "public, max-age=604800",
          },
        });
        await edgeCache.put(cacheReq, audioRes.clone());
        return audioRes;
      } catch {
        return Response.json({ fallback: true, reason: "error" });
      }
    }

    // 3b. Live AI Comedy Host Commentary (Gemini 2.5 Flash — ultra-fast 1-sentence reaction to what players ACTUALLY wrote!)
    if (url.pathname === "/api/roast" && request.method === "POST") {
      if (!env.GEMINI_API_KEY) {
        return Response.json({ roast: "" });
      }
      try {
        const body = (await request.json()) as {
          game?: string;
          rating?: string;
          prompt?: string;
          winnerName?: string;
          winningText?: string;
          victims?: string;
          truth?: string;
        };
        const game = String(body.game || "party game").slice(0, 40);
        const rating = String(body.rating || "pg");
        const promptText = String(body.prompt || "").slice(0, 180);
        const winnerName = String(body.winnerName || "Someone").slice(0, 40);
        const winningText = String(body.winningText || "").slice(0, 140);
        const victims = String(body.victims || "").slice(0, 100);
        const truth = String(body.truth || "").slice(0, 80);

        const toneGuide =
          rating === "nc17"
            ? "Sharp, dry Curb Your Enthusiasm / Jackbox R-rated adult wit (clever & cheeky, never graphic or genuinely mean)."
            : rating === "pg13"
            ? "Quick, witty Jackbox PG-13 teen-and-family roast energy (playful teasing, zero cruelty)."
            : "Warm, silly, upbeat family-friendly PG game show host energy (fun for a 6-year-old and grown-ups alike).";

        const userBrief = [
          `Game: ${game}`,
          promptText ? `Prompt/Scene: ${promptText}` : "",
          winnerName ? `Spotlight Player: ${winnerName}` : "",
          winningText ? `What they wrote: "${winningText}"` : "",
          victims ? `Who fell for it / voted: ${victims}` : "",
          truth ? `Real truth: ${truth}` : "",
        ]
          .filter(Boolean)
          .join("\n");

        const sysPrompt = `You are the charismatic live TV host of Mitrak Family Party (like Jackbox's Quiplash/Fibbage host).
Tone: ${toneGuide}
Optional family callbacks you may sprinkle lightly ONLY when natural (never force them): Crazy Carl in Hemet (ALWAYS call him Crazy Carl — NEVER Uncle Carl), Andrew's coffee snobbery/stray socks/free Google swag, Allen's garage/sci-fi, G-Jo's bargains, Gaby's therapist brain. NEVER be mean to kids or hurt anyone's feelings (only Andrew is fair game for heavier teasing).
Rules:
- React DIRECTLY to what the player actually wrote!
- Output EXACTLY ONE punchy spoken sentence, 10 to 22 words max.
- Plain text only: NO emojis, NO quotation marks wrapping the whole line, NO hashtags, NO stage directions.`;

        const fullPrompt = `${sysPrompt}\n\n${userBrief}\n\nYour 1-sentence host reaction:`;

        const tryModel = async (modelId: string, disableThinking: boolean) => {
          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${encodeURIComponent(
            env.GEMINI_API_KEY!
          )}`;
          const generationConfig: Record<string, unknown> = {
            temperature: 0.9,
            maxOutputTokens: 1024,
          };
          if (disableThinking) {
            generationConfig.thinkingConfig = { thinkingBudget: 0 };
          }
          return fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: fullPrompt }] }],
              generationConfig,
            }),
          });
        };

        let geminiRes: Response | null = null;
        for (const [modelId, noThink] of [
          ["gemini-flash-lite-latest", true],
          ["gemini-flash-latest", true],
          ["gemini-2.0-flash", false],
        ] as const) {
          const r = await tryModel(modelId, noThink);
          geminiRes = r;
          if (r.ok) break;
        }
        if (!geminiRes || !geminiRes.ok) {
          return Response.json({ roast: "", status: geminiRes?.status || 500 });
        }
        const data = (await geminiRes.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const cleaned = raw
          .replace(/^["'`]+|["'`]+$/g, "")
          .replace(/\s+/g, " ")
          .trim();
        const firstSentence = cleaned.match(/^[^.!?]+[.!?]/)?.[0] || cleaned;
        const roast = firstSentence.length >= 18 ? firstSentence.slice(0, 190) : "";
        return Response.json({ roast });
      } catch {
        return Response.json({ roast: "" });
      }
    }

    // 4. Authenticated static assets (TV Host screen, Phone Controller, Yearbook, art/avatars)
    const assetRes = await env.ASSETS.fetch(request);
    const headers = new Headers(assetRes.headers);
    headers.set("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
    const ct = headers.get("Content-Type") || "";
    if (ct.includes("text/html")) {
      headers.set("Cache-Control", "private, no-store");
    } else {
      headers.set("Cache-Control", "private, max-age=3600");
    }
    return new Response(assetRes.body, { status: assetRes.status, headers });
  },
};
