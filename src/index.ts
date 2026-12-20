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

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // 0. Persistent Caption Carl Archive REST API (CORS-enabled for mitrak.org/caption-carl)
    if (url.pathname.startsWith("/api/caption-carl")) {
      const corsHeaders = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      };
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: corsHeaders });
      }
      const archiveStub = env.PARTY_ROOM.getByName("__CAPTION_CARL_ARCHIVE__");
      let res: Response;
      if (url.pathname === "/api/caption-carl" && request.method === "GET") {
        res = await archiveStub.fetch("https://archive.internal/?archive=list");
      } else if (url.pathname === "/api/caption-carl/submit" && request.method === "POST") {
        res = await archiveStub.fetch("https://archive.internal/?archive=add", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: await request.text(),
        });
      } else if (url.pathname === "/api/caption-carl/vote" && request.method === "POST") {
        res = await archiveStub.fetch("https://archive.internal/?archive=vote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: await request.text(),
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
      // If a player manually typed a themed display code (e.g. BARF, WINE), resolve to the live room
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

    // 4. Static assets (TV Host screen & Phone Controller)
    return env.ASSETS.fetch(request);
  },
};
