// Hidden ?demo=1 Bot Manager for solo playtesting
// Spawns real WebSocket players that automatically join, draw, answer, and vote across all games.

const BOT_PREFERRED_CHARS = [
  "sterling",
  "courtney",
  "allen",
  "gjo",
  "londynn",
  "gaby",
  "danielle",
  "ryan",
];

const BOT_INVENTION_TITLES = [
  "Turbo Sock Launcher",
  "Quantum Snack-O-Matic",
  "Un-brie-lievable Cheese Ray",
  "Deja Brew Espresso Bot",
  "Tea-Rex Party Teapot",
  "Guac & Roll Amp 3000",
  "Ctrl+Z Text Undoer",
  "Paws-itive Vibe Machine",
  "Sparkle Hover-Scooter",
  "Instant Nap Helmet",
  "Laser Cookie Baker",
];

const BOT_TAGLINES = [
  "Tested by Bernice, approved by G-Jo!",
  "Now 40% more pun-stoppable!",
  "Carl tried to buy the patent in Hemet!",
  "No regerts, maximum chaos!",
  "As seen in Allen's garage!",
  "In crust we trust!",
];

const BOT_BLANKOUT_ANSWERS = [
  "A motorized disco ball for the garage",
  "Three raccoons in a trench coat",
  "A 1978 can of Velveeta from Aunt Chris",
  "An e-bike that only plays Nirvana",
  "A Tea-Rex spilling hot gossip",
  "Buying a fixer-upper in Hemet",
  "Pour decisions at 8:05 PM",
  "A quantum toaster that burns yesterday's bread",
  "Full-on Impasta Syndrome at Olive Garden",
  "A 'No Regerts' tattoo on the forehead",
  "A tattoo of Flight of the Navigator",
  "A dramatic Broadway solo about snacks",
];

function makeBotDoodle(seed) {
  const canvas = document.createElement("canvas");
  canvas.width = 360;
  canvas.height = 240;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fefce8";
  ctx.fillRect(0, 0, 360, 240);

  const colors = ["#ec4899", "#2563eb", "#16a34a", "#f97316", "#7c3aed", "#dc2626"];
  const c1 = colors[seed % colors.length];
  const c2 = colors[(seed + 2) % colors.length];

  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Draw a cute simple doodle based on seed
  ctx.strokeStyle = c1;
  ctx.fillStyle = c2;
  const variant = seed % 3;
  if (variant === 0) {
    // Rocket
    ctx.beginPath();
    ctx.moveTo(180, 35);
    ctx.lineTo(225, 110);
    ctx.lineTo(225, 180);
    ctx.lineTo(135, 180);
    ctx.lineTo(135, 110);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(180, 115, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#f59e0b";
    ctx.beginPath();
    ctx.moveTo(155, 185);
    ctx.lineTo(180, 225);
    ctx.lineTo(205, 185);
    ctx.stroke();
  } else if (variant === 1) {
    // Crown + smiley
    ctx.beginPath();
    ctx.arc(180, 140, 58, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(160, 128, 6, 0, Math.PI * 2);
    ctx.arc(200, 128, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(180, 146, 26, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.strokeStyle = "#eab308";
    ctx.beginPath();
    ctx.moveTo(140, 82);
    ctx.lineTo(150, 46);
    ctx.lineTo(180, 68);
    ctx.lineTo(210, 46);
    ctx.lineTo(220, 82);
    ctx.closePath();
    ctx.stroke();
  } else {
    // Silly car
    ctx.strokeRect(85, 115, 190, 55);
    ctx.beginPath();
    ctx.moveTo(120, 115);
    ctx.lineTo(145, 70);
    ctx.lineTo(215, 70);
    ctx.lineTo(240, 115);
    ctx.stroke();
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.arc(130, 175, 22, 0, Math.PI * 2);
    ctx.arc(230, 175, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas.toDataURL("image/jpeg", 0.72);
}

function randPick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export class DemoBotManager {
  constructor() {
    this.bots = [];
    this.seedCounter = 1;
  }

  get count() {
    return this.bots.length;
  }

  spawn(roomCode, count = 3, currentState = null) {
    const taken = new Set(
      Object.values(currentState?.players || {}).map((p) => p.characterId)
    );
    const available = BOT_PREFERRED_CHARS.filter((id) => !taken.has(id));
    const styles = ["standard", "christmas", "franny"];

    for (let i = 0; i < count; i++) {
      const charId = available[i];
      if (!charId) break;
      const botId = `bot_${charId}_${Math.random().toString(36).slice(2, 6)}`;
      const seed = this.seedCounter++;
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(
        `${proto}//${window.location.host}/ws/${roomCode}?role=player&playerId=${encodeURIComponent(botId)}`
      );

      const bot = {
        id: botId,
        charId,
        seed,
        ws,
        actedKeys: new Set(),
        timers: [],
      };

      const send = (payload) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ ...payload, playerId: botId }));
        }
      };

      const schedule = (key, delayMs, fn) => {
        if (bot.actedKeys.has(key)) return;
        bot.actedKeys.add(key);
        const t = setTimeout(() => {
          if (ws.readyState === WebSocket.OPEN) fn();
        }, delayMs);
        bot.timers.push(t);
      };

      ws.onopen = () => {
        send({
          type: "select_character",
          characterId: charId,
          avatarStyle: styles[i % styles.length],
        });
      };

      ws.onmessage = (ev) => {
        let msg;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (msg.type !== "state" || !msg.state) return;
        const st = msg.state;
        if (msg.roster?.length) bot.roster = msg.roster;
        const roster = bot.roster || [];
        if (!st.players?.[botId]) return;

        // 1. NAPKIN / FAMILY WORLDS
        if (st.mode === "napkin" && st.napkin) {
          const n = st.napkin;
          if (n.phase === "draw" && !n.submissions[botId]) {
            schedule(`napkin:draw:${n.round}:${n.deadline}`, 1400 + i * 700, () => {
              send({
                type: "napkin_submit",
                title: BOT_INVENTION_TITLES[(bot.seed + n.round) % BOT_INVENTION_TITLES.length],
                tagline: BOT_TAGLINES[(bot.seed + n.round) % BOT_TAGLINES.length],
                imageData: makeBotDoodle(bot.seed + n.round),
              });
            });
          } else if (n.phase === "vote" && !n.votes[botId]) {
            const others = Object.keys(n.submissions).filter((id) => id !== botId);
            const target = others.length ? randPick(others) : botId;
            schedule(`napkin:vote:${n.round}:${n.deadline}`, 1200 + i * 500, () => {
              send({ type: "napkin_vote", targetPlayerId: target });
            });
          }
        }

        // 2. TRIVIA / ESCAPE CRAZY CARL
        if (st.mode === "trivia" && st.trivia && st.trivia.phase === "question") {
          const t = st.trivia;
          if (!t.answers[botId]) {
            const q = t.questions[t.questionIndex];
            schedule(`trivia:${t.questionIndex}:${t.deadline}`, 1500 + i * 950, () => {
              const pickRight = Math.random() < 0.65 && typeof q?.correctIndex === "number";
              const choiceIndex = pickRight ? q.correctIndex : Math.floor(Math.random() * 4);
              send({ type: "trivia_answer", choiceIndex });
            });
          }
        }

        // 3. BLANK-OUT / PLOT TWIST
        if (st.mode === "blankout" && st.blankout) {
          const b = st.blankout;
          if (b.phase === "write") {
            for (const mu of b.matchups) {
              if (mu.playerIds.includes(botId) && !mu.answers[botId]) {
                schedule(`bo:write:${mu.id}:${b.deadline}`, 1300 + i * 650, () => {
                  send({
                    type: "blankout_submit",
                    matchupId: mu.id,
                    text: randPick(BOT_BLANKOUT_ANSWERS),
                  });
                });
              }
            }
          } else if (b.phase === "vote") {
            const mu = b.matchups[b.currentMatchupIndex];
            if (mu && !mu.votes[botId]) {
              const totalPlayers = Object.keys(st.players).length;
              const isContender = mu.playerIds.includes(botId);
              if (!isContender || totalPlayers <= 2) {
                const candidates = Object.keys(mu.answers);
                if (candidates.length) {
                  schedule(`bo:vote:${mu.id}:${b.deadline}`, 1200 + i * 550, () => {
                    send({ type: "blankout_vote", targetPlayerId: randPick(candidates) });
                  });
                }
              }
            }
          }
        }

        // 4. CHRISTMAS MOVIE CLIPS
        if (st.mode === "xmasclips" && st.xmasclips && st.xmasclips.phase === "question") {
          const x = st.xmasclips;
          if (!x.answers[botId]) {
            const q = x.questions[x.questionIndex];
            schedule(`xmas:${x.questionIndex}:${x.deadline}`, 3000 + i * 1100, () => {
              const pickRight = Math.random() < 0.6 && typeof q?.correctIndex === "number";
              const choiceIndex = pickRight ? q.correctIndex : Math.floor(Math.random() * 4);
              send({ type: "xmasclips_answer", choiceIndex });
            });
          }
        }

        // 5. MOST LIKELY TO (bots pick from a likely top-2 subset so crowd majorities happen naturally!)
        if (st.mode === "mostlikely" && st.mostlikely && st.mostlikely.phase === "vote") {
          const ml = st.mostlikely;
          if (!ml.votes[botId] && roster.length) {
            schedule(`ml:${ml.roundIndex}:${ml.deadline}`, 1300 + i * 600, () => {
              const favIdx = (ml.roundIndex * 3 + 1) % roster.length;
              const altIdx = (favIdx + 2) % roster.length;
              const pickChar = Math.random() < 0.7 ? roster[favIdx] : roster[altIdx];
              send({
                type: "mostlikely_vote",
                characterId: pickChar.id,
                doubleDown: Math.random() < 0.3,
              });
            });
          }
        }

        // 6. G-JO'S BARGAIN BIN
        if (st.mode === "bargain" && st.bargain && st.bargain.phase === "question") {
          const bg = st.bargain;
          if (!bg.answers[botId]) {
            schedule(`bargain:${bg.questionIndex}:${bg.deadline}`, 1600 + i * 750, () => {
              send({ type: "bargain_answer", choiceIndex: Math.floor(Math.random() * 4) });
            });
          }
        }

        // 7. ARCADE GAUNTLET / PANIC BUTTON
        if (st.mode === "gauntlet" && st.gauntlet && st.gauntlet.phase === "play") {
          const g = st.gauntlet;
          const curGame = g.games?.[g.roundIndex];
          if (!g.results[botId]) {
            schedule(`gauntlet:${g.roundIndex}:${g.deadline}`, 2200 + i * 700, () => {
              if (curGame === "blind_timer") {
                const ms = 4200 + Math.floor(Math.random() * 1600);
                send({ type: "gauntlet_submit", value: ms, label: `${(ms / 1000).toFixed(2)}s` });
              } else if (curGame === "reflex_flash") {
                const ms = 210 + Math.floor(Math.random() * 240);
                send({ type: "gauntlet_submit", value: ms, label: `${ms}ms ⚡` });
              } else if (curGame === "color_trap") {
                const score = 6 + Math.floor(Math.random() * 9);
                send({ type: "gauntlet_submit", value: score, label: `${score} right 🧠` });
              } else {
                const taps = 18 + Math.floor(Math.random() * 24);
                send({ type: "gauntlet_submit", value: taps, label: `${taps} pts` });
              }
            });
          }
        }

        // 8. TELEPHONE PICTIONARY
        if (st.mode === "telephone" && st.telephone) {
          const tp = st.telephone;
          if (tp.phase === "write") {
            const myChain = tp.chains.find((c) => c.ownerId === botId);
            if (myChain && !myChain.prompt) {
              schedule(`tp:write:${tp.deadline}`, 1200 + i * 600, () => {
                send({ type: "telephone_write", text: randPick(BOT_BLANKOUT_ANSWERS) });
              });
            }
          } else if (tp.phase === "draw") {
            const myChain = tp.chains.find((c) => c.drawerId === botId);
            if (myChain && !myChain.drawing) {
              schedule(`tp:draw:${tp.deadline}`, 1600 + i * 700, () => {
                send({ type: "telephone_draw", imageData: makeBotDoodle(bot.seed + i) });
              });
            }
          } else if (tp.phase === "guess") {
            const myChain = tp.chains.find((c) => c.guesserId === botId);
            if (myChain && !myChain.guess) {
              schedule(`tp:guess:${tp.deadline}`, 1300 + i * 600, () => {
                send({ type: "telephone_guess", text: randPick(BOT_INVENTION_TITLES) });
              });
            }
          } else if (tp.phase === "vote" && !tp.votes[botId] && tp.chains.length) {
            schedule(`tp:vote:${tp.deadline}`, 1100 + i * 500, () => {
              send({ type: "telephone_vote", chainId: randPick(tp.chains).id });
            });
          }
        }

        // 9. CAPTION CARL
        if (st.mode === "caption" && st.caption) {
          const cp = st.caption;
          if (cp.phase === "write" && !cp.captions[botId]) {
            schedule(`cp:write:${cp.roundIndex}:${cp.deadline}`, 1300 + i * 650, () => {
              send({ type: "caption_submit", text: randPick(BOT_BLANKOUT_ANSWERS) });
            });
          } else if (cp.phase === "vote" && !cp.votes[botId]) {
            const others = Object.keys(cp.captions).filter((id) => id !== botId);
            const target = others.length ? randPick(others) : botId;
            if (target) {
              schedule(`cp:vote:${cp.roundIndex}:${cp.deadline}`, 1200 + i * 500, () => {
                send({ type: "caption_vote", targetPlayerId: target });
              });
            }
          }
        }

        // 10. FAMILY FIBBAGE
        if (st.mode === "fibbage" && st.fibbage) {
          const fb = st.fibbage;
          if (fb.phase === "write" && !fb.lies[botId]) {
            const q = fb.questions?.[fb.roundIndex];
            const botLies = [
              ...(q?.decoys || []),
              "A flaming flamingo",
              "Crazy Carl's toaster",
              "Three raccoons",
              "Glittery socks",
            ];
            schedule(`fb:lie:${fb.roundIndex}:${fb.deadline}`, 1200 + i * 600, () => {
              send({ type: "fibbage_lie", text: botLies[(i + fb.roundIndex) % botLies.length] });
            });
          } else if (fb.phase === "vote" && !fb.votes[botId] && fb.options?.length) {
            const choices = fb.options.filter((o) => !o.authorIds.includes(botId));
            const pick = choices.length ? randPick(choices) : fb.options[0];
            if (pick) {
              schedule(`fb:vote:${fb.roundIndex}:${fb.deadline}`, 1100 + i * 500, () => {
                send({ type: "fibbage_vote", optionId: pick.id });
              });
            }
          }
        }

        // 11. TWO TRUTHS & A LIE
        if (st.mode === "twotruths" && st.twotruths) {
          const tt = st.twotruths;
          const spotId = tt.spotlightOrder?.[tt.roundIndex];
          if (tt.phase === "write" && spotId === botId) {
            schedule(`tt:write:${tt.roundIndex}:${tt.deadline}`, 1500, () => {
              send({
                type: "twotruths_submit",
                truth1: "I secretly love cold leftover pizza",
                truth2: "I have definitely googled board game rules mid-game",
                lie: "I once beat Crazy Carl in a desert arm-wrestling match",
              });
            });
          } else if (tt.phase === "vote" && spotId !== botId && !tt.votes[botId] && tt.statements?.length) {
            schedule(`tt:vote:${tt.roundIndex}:${tt.deadline}`, 1200 + i * 500, () => {
              send({ type: "twotruths_vote", statementId: randPick(tt.statements).id });
            });
          }
        }

        // 12. HOT TAKE SHOWDOWN
        if (st.mode === "hottakes" && st.hottakes && st.hottakes.phase === "vote" && !st.hottakes.votes[botId]) {
          const ht = st.hottakes;
          schedule(`ht:vote:${ht.roundIndex}:${ht.deadline}`, 1100 + i * 550, () => {
            send({ type: "hottakes_vote", side: Math.random() < 0.55 ? "yes" : "no" });
          });
        }
      };

      this.bots.push(bot);
    }
  }

  clear() {
    for (const bot of this.bots) {
      for (const t of bot.timers) clearTimeout(t);
      if (bot.ws.readyState === WebSocket.OPEN) {
        try {
          bot.ws.send(JSON.stringify({ type: "leave_character", playerId: bot.id }));
        } catch {}
      }
      try {
        bot.ws.close();
      } catch {}
    }
    this.bots = [];
  }
}
