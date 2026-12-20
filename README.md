# 🕹️ Mitrak Family Party Arcade (`party.mitrak.org`)

A custom 16-bit Jackbox-style family party game built on **Cloudflare Workers + Durable Objects**, starring all 12 custom 16-bit family avatars!

## Games Included
1. **Napkin Pitch!** *(Patently Stupid-style)* — Finger-draw wild inventions on a napkin on your phone, pitch them live on the TV, and invest Party Bucks. Includes a **✨ Magic Title** button for younger kids.
2. **Family Showdown Trivia** — Fast 4-button colorful emoji trivia with speed bonuses.
3. **Blank-Out!** *(Quiplash-style)* — Personalized family fill-in-the-blank showdowns with **Kid Helper** 1-tap silly answers (auto-enabled for Frances, Fiona, and Florence).

## Quick Start (Local)
```bash
cd /Users/andrewmitrak/.gemini/antigravity/scratch/family-party
npm install
npm run dev
```
Open `http://localhost:8787` on your computer (TV screen), then click **📱 Open Phone Tab** or scan the QR code to join!

## Deploy to `party.mitrak.org`
Make sure `mitrak.org` is in your Cloudflare account, then run:
```bash
npx wrangler login
npm run deploy
```

## Optional: Turn On Gemini Voice Announcer
By default, the TV screen uses 16-bit Web Audio chiptune sound effects + browser speech synthesis. To upgrade the announcer to **Gemini TTS** (`gemini-2.5-flash-preview-tts`, voice `Puck`):
```bash
npm run secret:gemini
# Paste your GEMINI_API_KEY when prompted
```

## Customize Family Trivia & Prompts
Edit `src/prompts.ts` to add inside jokes, family trivia, or new Napkin Pitch problems, then run `npm run deploy`.
