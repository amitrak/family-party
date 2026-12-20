#!/usr/bin/env node
/**
 * Generates any missing Christmas & Superhero 16-bit SNES avatars using your GEMINI_API_KEY
 * and the reference photos in ./reference_photos/.
 *
 * Usage:
 *   GEMINI_API_KEY="your-key" node scripts/generate-themed-avatars.mjs
 *
 * Optional model override (default: gemini-2.5-flash-image):
 *   GEMINI_IMAGE_MODEL="gemini-3-pro-image-preview" GEMINI_API_KEY="..." node scripts/generate-themed-avatars.mjs
 */

import fs from "node:fs";
import path from "node:path";

const API_KEY = process.env.GEMINI_API_KEY;
if (!API_KEY) {
  console.error("Missing GEMINI_API_KEY. Run: GEMINI_API_KEY=... node scripts/generate-themed-avatars.mjs");
  process.exit(1);
}

const MODEL = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
const REF_DIR = path.resolve("reference_photos");
const OUT_DIR = path.resolve("public/avatars");

const STYLE_RULES = `
Style rules (strict):
- Authentic 16-bit SNES / classic arcade pixel art portrait (matching Street Fighter II / Stardew Valley character select).
- Square 1:1 head-and-shoulders portrait, centered, facing forward.
- Crisp visible pixel grid, clean dark pixel outlines, vibrant 16-bit shading with subtle dithering.
- NO text, NO letters, NO UI borders or frames, NO watermarks.
`;

const CHARACTERS = [
  {
    id: "allen",
    christmas: "Friendly bearded man with closely shaved head, warm smile, wearing a classic red-and-white Santa hat and a cozy red-and-green snowflake ugly Christmas sweater on a festive winter-blue pixel-snowflake starburst background.",
    superhero: "Friendly bearded man with closely shaved head, confident heroic grin, wearing a sleek cobalt-blue and gold superhero suit with a flowing cape and glowing chest emblem on an electric-blue comic starburst pixel background.",
  },
  {
    id: "gaby",
    christmas: "Warm smiling woman with long dark brown hair swept to one side, upright front-facing pose, wearing a cozy cream-and-emerald knit holiday sweater, red holly hair clip, and festive red scarf on an emerald-green pixel-snowflake starburst background.",
    superhero: "Warm smiling woman with long dark brown hair swept to one side, upright front-facing pose, wearing a sleek emerald-teal and silver superhero suit with a glowing star emblem and flowing cape on a radiant teal comic starburst pixel background.",
  },
  {
    id: "andrew",
    christmas: "Friendly smiling man with short cropped brown hair and bright grin, wearing a fun reindeer antler headband and a cozy navy-and-red Fair Isle Christmas knit sweater on a festive crimson-red pixel-snowflake starburst background.",
    superhero: "Friendly smiling man with short cropped brown hair and bright heroic grin, wearing a royal-purple and gold superhero armor suit with a flowing cape and pixel lightning emblem on a glowing purple comic starburst pixel background.",
  },
  {
    id: "londynn",
    christmas: "Teenage girl with wavy dark brown shoulder-length hair and wispy bangs, yellow star sticker on her cheek, friendly smile, wearing a fluffy white-trimmed red Santa beanie and peppermint-striped holiday sweater on a candy-pink pixel-snowflake starburst background. Ignore background people.",
    superhero: "Teenage girl with wavy dark brown shoulder-length hair and wispy bangs, yellow star sticker on her cheek, cool confident smile, wearing a vibrant magenta-and-cyan superhero suit with a star emblem, high-tech visor pushed up on her head, and cape on a neon-pink comic starburst pixel background. Ignore background people.",
  },
  {
    id: "fiona",
    christmas: "Adorable smiling toddler girl with light blonde hair and joyful big grin, wearing a sparkling red-and-white Santa hat with a tiny silver tiara and sparkly red velvet Christmas dress with white fluffy trim on an icy-blue pixel-snowflake starburst background.",
    superhero: "Adorable smiling toddler girl with light blonde hair and joyful big grin, wearing a sparkly sky-blue and gold superhero princess cape, tiny silver-star tiara, and glowing heart-emblem hero suit on a sparkling sky-blue comic starburst pixel background.",
  },
  {
    id: "frances",
    christmas: "Cute 6-year-old girl with light brown hair, translucent pink eyeglasses, sweet smile, wearing a bright red-and-green festive elf hat with a jingle bell and a cozy pink-and-white gingerbread Christmas sweater on a berry-red pixel-snowflake starburst background. Ignore person behind her.",
    superhero: "Cute 6-year-old girl with light brown hair, translucent pink eyeglasses, joyful hero smile, wearing a bright coral-pink and gold superhero cape, pink polka-dot star headband, and glowing heart-star hero suit on a coral-pink comic starburst pixel background. Ignore person behind her.",
  },
  {
    id: "gjo",
    christmas: "Cool stylish grandma with straight silver-and-blonde shoulder-length hair, iconic dark round sunglasses, confident warm smile, wearing a stylish Mrs. Claus Santa hat with fluffy white trim and a chic red-and-gold holiday cardigan on a gold-and-cranberry pixel-snowflake starburst background.",
    superhero: "Cool stylish grandma with straight silver-and-blonde shoulder-length hair, iconic dark round sunglasses, confident hero smile, wearing a legendary golden-amber and white superhero cape and gleaming star-emblem suit on a golden comic starburst pixel background.",
  },
  {
    id: "sterling",
    christmas: "Cool 12-year-old boy with tousled wavy light-brown hair, light nose freckles, blue-grey eyes, confident smile, wearing a green-and-red knitted holiday beanie and festive pixelated Christmas tree ugly sweater on an evergreen pixel-snowflake starburst background.",
    superhero: "Cool 12-year-old boy with tousled wavy light-brown hair, light nose freckles, blue-grey eyes, confident heroic smirk, wearing a sleek electric-green and black high-tech superhero suit with a glowing lightning bolt chest emblem and cape on an electric-green comic starburst pixel background.",
  },
  {
    id: "florence",
    christmas: "Adorable happy baby girl with wispy light-brown hair, rosy cheeks, beaming toothy baby grin, wearing a cute floppy red-and-white Santa cap and cozy red-and-green festive striped baby sweater with a gold star on a warm-gold pixel-snowflake starburst background.",
    superhero: "Adorable happy baby girl with wispy light-brown hair, rosy cheeks, beaming toothy baby grin, wearing a cute sunny-yellow and red baby superhero cape and navy-and-yellow superhero onesie with a glowing pink heart emblem on a sunny-yellow comic starburst pixel background.",
  },
  {
    id: "ryan",
    christmas: "Friendly cheerful man with short light-brown/blonde hair and big warm smile, wearing a festive red-and-green elf hat and cozy plaid flannel shirt with a bright red holiday scarf on a festive orange pixel-snowflake starburst background.",
    superhero: "Friendly cheerful man with short light-brown/blonde hair and big heroic grin, wearing a bold tangerine-orange and navy superhero suit with a flowing cape and glowing sunburst chest emblem on a fiery-orange comic starburst pixel background.",
  },
  {
    id: "courtney",
    christmas: "Fun energetic blonde woman with subtle lavender highlights, bright blue eyes, joyful big smile, wearing a sparkling silver-and-red Santa hat and festive red-and-white snowflake knit holiday sweater on a frosted-violet pixel-snowflake starburst background. Ignore other people.",
    superhero: "Fun energetic blonde woman with subtle lavender highlights, bright blue eyes, joyful heroic smile, wearing a vibrant violet-lavender and silver superhero suit with a flowing cape and glowing cosmic star emblem on a violet comic starburst pixel background. Ignore other people.",
  },
  {
    id: "danielle",
    christmas: "Warm smiling woman with curly brown hair pulled back, round tortoiseshell eyeglasses, small silver ear studs, wearing a festive knit winter pom-pom beanie and cozy red-and-cream reindeer holiday sweater on a cranberry-red pixel-snowflake starburst background. Ignore baby in corner.",
    superhero: "Warm smiling woman with curly brown hair pulled back, round tortoiseshell eyeglasses, small silver ear studs, wearing a bold crimson-red and gold superhero suit with a flowing cape and glowing shield emblem on a crimson-red comic starburst pixel background. Ignore baby in corner.",
  },
];

async function generateOne(charId, theme, description) {
  const outPath = path.join(OUT_DIR, `${charId}_${theme}.jpg`);
  if (fs.existsSync(outPath)) {
    console.log(`✓ Skipping ${charId}_${theme}.jpg (already exists)`);
    return;
  }

  const refPath = path.join(REF_DIR, `${charId}.jpg`);
  const refB64 = fs.readFileSync(refPath).toString("base64");

  const prompt = `Generate a 16-bit SNES pixel art video game character-select portrait (${theme.toUpperCase()} EDITION) faithfully capturing the likeness of the person in this reference photo.\n\nSubject: ${description}\n${STYLE_RULES}`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(API_KEY)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { inlineData: { mimeType: "image/jpeg", data: refB64 } },
            { text: prompt },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ["IMAGE"],
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const imgPart = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!imgPart) {
    throw new Error("No image returned in response");
  }

  const buf = Buffer.from(imgPart.inlineData.data, "base64");
  fs.writeFileSync(outPath, buf);
  console.log(`★ Saved ${charId}_${theme}.jpg (${Math.round(buf.length / 1024)} KB)`);
}

async function main() {
  for (const theme of ["christmas", "superhero"]) {
    for (const c of CHARACTERS) {
      try {
        await generateOne(c.id, theme, c[theme]);
      } catch (err) {
        console.error(`✗ Failed ${c.id}_${theme}:`, err.message);
      }
    }
  }
  console.log("Done! Run `npm run deploy` to publish your new avatars.");
}

main();
