// 16-Bit Web Audio Chiptune SFX + Gemini Voice Announcer (with browser speech fallback)

class ArcadeAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.voiceEnabled = true;
    this.musicEnabled = false;
    this.musicDucked = false;
    this.musicFast = false;
    this.musicTrack = "lobby";
    this.voiceSpeaking = false;
    this.musicTimer = null;
    this.musicStep = 0;
    this.noiseBuffer = null;
    this.audioCache = new Map();
    this.pendingPrefetches = new Map();
    this.currentAudio = null;
    this.speakSeq = 0;
    this.speakAbort = null;
    this.lastRxSfxAt = 0;
    this.voiceStyle = "british";
  }

  setVoiceStyle(style) {
    this.voiceStyle = style === "franny" ? "franny" : "british";
  }

  stopVoice() {
    this.speakSeq += 1;
    this.voiceSpeaking = false;
    if (this.speakAbort) {
      try { this.speakAbort.abort(); } catch {}
      this.speakAbort = null;
    }
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {}
      this.currentAudio = null;
    }
    if ("speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  note(freq, startOffset, duration, type = "square", gainVal = 0.12) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + startOffset;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  perc(startOffset, duration = 0.04, gainVal = 0.025, hpFreq = 5500) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    if (!this.noiseBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 0.12);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
    }
    const now = this.ctx.currentTime + startOffset;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(hpFreq, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  play(sfx) {
    if (this.muted) return;
    switch (sfx) {
      case "select":
        // Classic 16-bit character lock-in arpeggio
        this.note(523.25, 0, 0.08, "square", 0.13);
        this.note(659.25, 0.07, 0.08, "square", 0.13);
        this.note(783.99, 0.14, 0.08, "square", 0.13);
        this.note(1046.5, 0.21, 0.22, "square", 0.14);
        break;
      case "lock":
        this.note(587.33, 0, 0.07, "square", 0.1);
        this.note(880, 0.06, 0.12, "square", 0.12);
        break;
      case "blip":
        this.note(660, 0, 0.06, "triangle", 0.12);
        break;
      case "back":
        this.note(440, 0, 0.07, "square", 0.1);
        this.note(330, 0.07, 0.12, "square", 0.1);
        break;
      case "start":
        this.note(392, 0, 0.09, "square", 0.12);
        this.note(523.25, 0.09, 0.09, "square", 0.12);
        this.note(659.25, 0.18, 0.09, "square", 0.12);
        this.note(783.99, 0.27, 0.25, "square", 0.14);
        break;
      case "gong":
        this.note(220, 0, 0.35, "triangle", 0.2);
        this.note(440, 0.02, 0.3, "square", 0.08);
        break;
      case "fanfare":
        this.note(523.25, 0, 0.1, "square", 0.12);
        this.note(659.25, 0.1, 0.1, "square", 0.12);
        this.note(783.99, 0.2, 0.1, "square", 0.12);
        this.note(1046.5, 0.3, 0.32, "square", 0.15);
        break;
      case "victory":
        [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, i) => {
          this.note(f, i * 0.11, i === 5 ? 0.45 : 0.1, "square", 0.13);
        });
        break;
      case "tick":
        this.note(900, 0, 0.04, "square", 0.07);
        break;
      case "coin":
        this.note(987.77, 0, 0.03, "triangle", 0.055);
        this.note(1318.5, 0.025, 0.045, "triangle", 0.05);
        break;
      case "wheel":
        this.note(1200, 0, 0.035, "triangle", 0.11);
        break;
      case "streak":
        [440, 554.37, 659.25, 880, 1108.73].forEach((f, i) => {
          this.note(f, i * 0.06, 0.16, "square", 0.12);
        });
        break;
      case "drumroll":
        // Classic Jackbox suspense roll (0.72s rapid ascending snare/tom taps)
        [180, 195, 210, 225, 245, 265, 290, 320, 355, 395].forEach((f, i) => {
          this.note(f, i * 0.068, 0.055, "triangle", 0.09 + i * 0.008);
          this.note(f * 2.2, i * 0.068 + 0.02, 0.03, "square", 0.035);
        });
        break;
      case "slam":
        // Heavy arcade impact thud + bright triumphant power chord
        this.note(110, 0, 0.24, "sawtooth", 0.2);
        this.note(261.63, 0.02, 0.28, "square", 0.13);
        this.note(329.63, 0.02, 0.28, "square", 0.12);
        this.note(523.25, 0.04, 0.34, "square", 0.14);
        break;
      case "pop":
        // Snappy bubble-pop for each voter chip landing on a card
        this.note(520, 0, 0.045, "sine", 0.14);
        this.note(860, 0.035, 0.065, "triangle", 0.13);
        break;
      case "sad":
      case "wrong":
        // Short playful wah-wah when nobody spots the truth or total split
        this.note(311.13, 0, 0.14, "sawtooth", 0.09);
        this.note(293.66, 0.15, 0.14, "sawtooth", 0.09);
        this.note(261.63, 0.3, 0.32, "sawtooth", 0.1);
        break;
      case "womp":
        // Classic 4-note sad trombone "womp womp womp womppp" (unthrottled!)
        this.note(311.13, 0, 0.18, "sawtooth", 0.12);
        this.note(293.66, 0.2, 0.18, "sawtooth", 0.12);
        this.note(277.18, 0.4, 0.18, "sawtooth", 0.12);
        this.note(261.63, 0.6, 0.55, "sawtooth", 0.13);
        break;
      case "boss":
        // Classic 16-bit SNES Bowser / Final Boss ominous riff
        this.note(130.81, 0, 0.14, "sawtooth", 0.16);
        this.note(123.47, 0.14, 0.14, "sawtooth", 0.16);
        this.note(116.54, 0.28, 0.14, "sawtooth", 0.16);
        this.note(98.0, 0.42, 0.36, "sawtooth", 0.18);
        this.note(196.0, 0.42, 0.36, "square", 0.1);
        break;
    }
  }

  playReaction(emoji) {
    if (this.muted) return;
    const now = Date.now();
    if (now - this.lastRxSfxAt < 1100) return;
    this.lastRxSfxAt = now;

    switch (emoji) {
      case "🐶": // Playful Bernice double-bark
        this.note(340, 0, 0.06, "sawtooth", 0.11);
        this.note(260, 0.05, 0.07, "sawtooth", 0.09);
        this.note(360, 0.15, 0.06, "sawtooth", 0.11);
        this.note(270, 0.2, 0.08, "sawtooth", 0.09);
        break;
      case "💀": // Classic sad trombone wah-wah-waaaah
        this.note(311.13, 0, 0.14, "sawtooth", 0.09);
        this.note(293.66, 0.14, 0.14, "sawtooth", 0.09);
        this.note(277.18, 0.28, 0.14, "sawtooth", 0.09);
        this.note(261.63, 0.42, 0.32, "sawtooth", 0.1);
        break;
      case "😂": // Snappy comedy ba-dum-tss
        this.note(196, 0, 0.07, "triangle", 0.14);
        this.note(146.83, 0.09, 0.09, "triangle", 0.15);
        this.note(1100, 0.19, 0.08, "square", 0.04);
        break;
      case "🛸": // Allen's Flight of the Navigator UFO warble
        [520, 680, 540, 740, 600].forEach((f, i) => this.note(f, i * 0.055, 0.06, "sine", 0.11));
        break;
      case "🎸": // Londynn's power chord
        this.note(164.81, 0, 0.28, "sawtooth", 0.1);
        this.note(246.94, 0, 0.28, "sawtooth", 0.09);
        this.note(329.63, 0, 0.28, "square", 0.07);
        break;
      case "🎀": // Franny's sparkling fairy harp
        [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => this.note(f, i * 0.055, 0.14, "triangle", 0.1));
        break;
      case "🏷️": // G-Jo's cash register cha-ching!
        this.note(1046.5, 0, 0.06, "square", 0.09);
        this.note(1567.98, 0.07, 0.24, "triangle", 0.12);
        break;
      case "🕷️": // Fiona's spooky minor twinkle
        [440, 415.3, 392, 349.23].forEach((f, i) => this.note(f, i * 0.065, 0.1, "triangle", 0.1));
        break;
      case "🌵": // Crazy Carl western desert twang
        this.note(293.66, 0, 0.11, "sawtooth", 0.09);
        this.note(349.23, 0.1, 0.11, "sawtooth", 0.09);
        this.note(220, 0.22, 0.22, "triangle", 0.12);
        break;
      case "🔥": // Power-up flame rise
        [330, 440, 587.33, 880].forEach((f, i) => this.note(f, i * 0.045, 0.08, "square", 0.08));
        break;
      case "🚀": // Danielle's rocket blast
        [220, 330, 493.88, 739.99, 1108.73].forEach((f, i) => this.note(f, i * 0.045, 0.08, "sawtooth", 0.07));
        break;
      case "⚽": // Ryan's ref whistle
        this.note(2600, 0, 0.08, "sine", 0.07);
        this.note(2400, 0.09, 0.14, "sine", 0.07);
        break;
      default:
        this.note(740, 0, 0.06, "triangle", 0.1);
        this.note(987.77, 0.06, 0.1, "triangle", 0.1);
        break;
    }
  }

  setMusicEnabled(enabled) {
    this.unlock();
    this.musicEnabled = Boolean(enabled);
    if (this.musicEnabled) {
      this.startMusicLoop();
    } else {
      this.stopMusicLoop();
    }
    return this.musicEnabled;
  }

  toggleMusic() {
    return this.setMusicEnabled(!this.musicEnabled);
  }

  setMusicDucked(ducked) {
    this.musicDucked = ducked;
  }

  setMusicFast(fast) {
    const next = Boolean(fast);
    if (this.musicFast === next) return;
    this.musicFast = next;
    if (this.musicEnabled && this.musicTimer) {
      this.stopMusicLoop();
      this.startMusicLoop();
    }
  }

  setMusicTrack(trackName) {
    const valid = ["holiday", "lobby", "chill", "think", "panic", "victory"];
    const next = valid.includes(trackName) ? trackName : "lobby";
    if (this.musicTrack === next) return;
    this.musicTrack = next;
    this.musicStep = 0;
    if (this.musicEnabled && this.musicTimer) {
      this.stopMusicLoop();
      this.startMusicLoop();
    }
  }

  getTrackLabel() {
    const labels = {
      holiday: "🎄 Holiday Medley",
      lobby: "🕹️ Arcade Lobby Groove",
      chill: "🎨 Sketch & Sip Bossa",
      think: "🕵️ Game-Show Mystery",
      panic: "⚡ Panic Arcade Rush",
      victory: "🏆 Trophy Parade",
    };
    return labels[this.musicTrack] || "🎵 Arcade Music";
  }

  getTrackData(trackName) {
    const C4 = 261.63, D4 = 293.66, E4 = 329.63, F4 = 349.23, G4 = 392.0, A4 = 440.0, B4 = 493.88;
    const C5 = 523.25, D5 = 587.33, E5 = 659.25, F5 = 698.46, G5 = 783.99, A5 = 880.0;
    const Fs4 = 369.99, Bb4 = 466.16, Gs4 = 415.3;
    const bA = 220.0, bC = 261.63, bD = 293.66, bE = 164.81, bF = 174.61, bG = 196.0, bG2 = 392.0;

    if (trackName === "holiday") {
      // Expanded Holiday Medley: Jingle Bells (x2) -> Deck the Halls -> Up on the Housetop -> We Wish You a Merry Christmas
      const jbMel = [
        E5, E5, E5, 0, E5, E5, E5, 0,
        E5, G5, C5, D5, E5, 0, 0, 0,
        F5, F5, F5, F5, F5, E5, E5, E5,
        E5, D5, D5, E5, D5, 0, G5, 0,
        E5, E5, E5, 0, E5, E5, E5, 0,
        E5, G5, C5, D5, E5, 0, 0, 0,
        F5, F5, F5, F5, F5, E5, E5, E5,
        G5, G5, F5, D5, C5, 0, 0, 0,
      ];
      const jbBass = [
        bC, 0, bG, 0, bC, 0, bG, 0,
        bC, 0, bG, 0, bC, 0, bG, 0,
        bF, 0, bC, 0, bC, 0, bG, 0,
        bD, 0, bG, 0, bG, 0, bG, 0,
        bC, 0, bG, 0, bC, 0, bG, 0,
        bC, 0, bG, 0, bC, 0, bG, 0,
        bF, 0, bC, 0, bC, 0, bG, 0,
        bG, 0, bG, 0, bC, 0, 0, 0,
      ];
      const deckMel = [
        G5, 0, F5, E5, D5, C5, D5, E5,
        C5, 0, D5, E5, F5, D5, E5, 0,
        D5, C5, B4, C5, 0, 0, 0, 0,
      ];
      const deckBass = [
        bC, 0, bG, 0, bC, 0, bG, 0,
        bC, 0, bG, 0, bF, 0, bC, 0,
        bG, 0, bG, 0, bC, 0, 0, 0,
      ];
      const houseMel = [
        G5, G5, A5, G5, E5, C5, E5, 0,
        F5, F5, F5, 0, E5, E5, E5, 0,
        D5, D5, D5, 0, G5, G5, G5, 0,
        E5, D5, C5, 0, 0, 0, 0, 0,
      ];
      const houseBass = [
        bC, 0, bG, 0, bC, 0, bG, 0,
        bF, 0, bF, 0, bC, 0, bC, 0,
        bG, 0, bG, 0, bG, 0, bG, 0,
        bC, 0, bC, 0, 0, 0, 0, 0,
      ];
      const wishMel = [
        G4, C5, C5, D5, C5, B4,
        A4, A4, A4, D5, D5, E5,
        D5, C5, B4, G4, G4, E5,
        E5, F5, E5, D5, C5, A4,
        G4, G4, A4, D5, B4, C5, 0, 0,
      ];
      const wishBass = [
        bC, 0, bC, 0, bG, 0,
        bF, 0, bF, 0, bD, 0,
        bG, 0, bG, 0, bG, 0,
        bC, 0, bC, 0, bF, 0,
        bG, 0, bG, 0, bG, bC, 0, 0,
      ];
      return {
        stepMs: 215,
        melWave: "triangle",
        sleigh: true,
        melody: [...jbMel, ...jbMel, ...deckMel, ...houseMel, ...wishMel],
        bass: [...jbBass, ...jbBass, ...deckBass, ...houseBass, ...wishBass],
      };
    }

    if (trackName === "chill") {
      // Warm Wii-Mii / Bossa Creative Groove for Drawing & Writing
      return {
        stepMs: 235,
        melWave: "sine",
        sleigh: false,
        melody: [
          E5, 0, G5, 0, A5, 0, G5, E5,
          D5, 0, F5, 0, E5, 0, 0, 0,
          C5, 0, E5, 0, G5, 0, E5, C5,
          D5, 0, B4, 0, C5, 0, 0, 0,
          A4, 0, C5, 0, E5, 0, G5, 0,
          F5, 0, E5, 0, D5, 0, 0, 0,
          E5, 0, D5, C5, D5, 0, G4, 0,
          C5, 0, 0, 0, 0, 0, 0, 0,
        ],
        bass: [
          bC, 0, 0, bG, bC, 0, bG, 0,
          bD, 0, 0, bA, bG, 0, bD, 0,
          bA, 0, 0, bE, bA, 0, bE, 0,
          bG, 0, 0, bD, bC, 0, bG, 0,
          bF, 0, 0, bC, bF, 0, bC, 0,
          bD, 0, 0, bA, bG, 0, bD, 0,
          bE, 0, 0, bA, bD, 0, bG, 0,
          bC, 0, 0, bG, bC, 0, 0, 0,
        ],
      };
    }

    if (trackName === "think") {
      // Sneaky Jackbox Game-Show Thinking Groove (A Minor / Dorian Funk)
      return {
        stepMs: 210,
        melWave: "triangle",
        sleigh: false,
        melody: [
          A4, 0, C5, 0, E5, 0, 0, D5,
          C5, 0, A4, 0, G4, 0, 0, 0,
          A4, 0, C5, 0, E5, 0, G5, 0,
          Fs4, 0, D5, 0, E5, 0, 0, 0,
          A5, 0, G5, 0, E5, 0, D5, C5,
          D5, 0, E5, 0, C5, 0, A4, 0,
          G4, 0, A4, 0, B4, 0, Gs4, 0,
          A4, 0, 0, 0, E5, 0, 0, 0,
        ],
        bass: [
          bA, 0, bE, 0, bA, 0, bE, 0,
          bA, 0, bE, 0, bG, 0, bE, 0,
          bA, 0, bE, 0, bA, 0, bG, 0,
          bD, 0, bA, 0, bE, 0, bE, 0,
          bF, 0, bC, 0, bG, 0, bD, 0,
          bA, 0, bE, 0, bA, 0, bE, 0,
          bG, 0, bD, 0, bE, 0, bE, 0,
          bA, 0, bE, 0, bA, 0, 0, 0,
        ],
      };
    }

    if (trackName === "panic") {
      // High-Octane 16-Bit Arcade Action & Escape Crazy Carl Boss Theme
      return {
        stepMs: 148,
        melWave: "square",
        sleigh: false,
        melody: [
          E5, E5, 0, E5, 0, C5, E5, 0,
          G5, 0, 0, 0, G4, 0, 0, 0,
          C5, 0, 0, G4, 0, 0, E4, 0,
          A4, 0, B4, 0, Bb4, A4, 0, 0,
          G4, E5, G5, A5, 0, F5, G5, 0,
          E5, 0, C5, D5, B4, 0, 0, 0,
          D5, E5, F5, 0, G5, F5, E5, D5,
          C5, 0, G5, 0, C5, 0, 0, 0,
        ],
        bass: [
          bC, bC, bG, bC, bC, bG, bC, bG,
          bG, bG, bD, bG, bG, bD, bG, bD,
          bA, bA, bE, bA, bE, bE, bA, bE,
          bF, bF, bC, bF, bG, bG, bD, bG,
          bC, bC, bG, bC, bF, bF, bC, bF,
          bG, bG, bD, bG, bG, bD, bG, bD,
          bF, bF, bD, bF, bG, bG, bD, bG,
          bC, bG, bC, bG, bC, 0, 0, 0,
        ],
      };
    }

    if (trackName === "victory") {
      // Celebratory Trophy Parade Groove (Awards & Final Scoreboards)
      return {
        stepMs: 195,
        melWave: "triangle",
        sleigh: true,
        melody: [
          C5, E5, G5, 0, A5, 0, G5, 0,
          F5, G5, A5, 0, G5, 0, 0, 0,
          E5, G5, C5, 0, D5, E5, F5, 0,
          E5, D5, C5, 0, G5, 0, 0, 0,
          A5, 0, G5, E5, F5, 0, E5, C5,
          D5, E5, F5, G5, A5, 0, G5, 0,
          E5, G5, A5, G5, F5, D5, E5, 0,
          C5, 0, 0, 0, C5, 0, 0, 0,
        ],
        bass: [
          bC, 0, bG, 0, bF, 0, bC, 0,
          bF, 0, bC, 0, bG, 0, bD, 0,
          bC, 0, bG, 0, bD, 0, bG, 0,
          bC, 0, bG, 0, bG, 0, bD, 0,
          bF, 0, bC, 0, bD, 0, bA, 0,
          bG, 0, bD, 0, bG, 0, bG2, 0,
          bC, 0, bF, 0, bG, 0, bG, 0,
          bC, 0, bG, 0, bC, 0, 0, 0,
        ],
      };
    }

    // Default "lobby": Upbeat Retro Console Menu Groove (C Maj7 / Wii-Shop vibes)
    return {
      stepMs: 205,
      melWave: "triangle",
      sleigh: false,
      melody: [
        G5, 0, E5, 0, C5, D5, E5, 0,
        F5, 0, D5, 0, B4, C5, D5, 0,
        E5, 0, C5, 0, A4, B4, C5, 0,
        D5, E5, F5, 0, G5, 0, 0, 0,
        A5, 0, G5, E5, G5, 0, E5, C5,
        F5, 0, E5, D5, E5, 0, 0, 0,
        D5, 0, E5, F5, G5, 0, B4, 0,
        C5, 0, E5, 0, C5, 0, 0, 0,
      ],
      bass: [
        bC, 0, bG, 0, bC, 0, bG, 0,
        bG, 0, bD, 0, bG, 0, bD, 0,
        bA, 0, bE, 0, bA, 0, bE, 0,
        bF, 0, bC, 0, bG, 0, bD, 0,
        bF, 0, bC, 0, bC, 0, bG, 0,
        bD, 0, bA, 0, bE, 0, bA, 0,
        bF, 0, bD, 0, bG, 0, bD, 0,
        bC, 0, bG, 0, bC, 0, 0, 0,
      ],
    };
  }

  startMusicLoop() {
    if (this.musicTimer) return;
    const track = this.getTrackData(this.musicTrack);
    const stepMs = this.musicFast ? Math.max(120, Math.round(track.stepMs * 0.76)) : track.stepMs;

    this.musicTimer = setInterval(() => {
      if (!this.musicEnabled || this.muted || this.musicDucked) return;
      if (!this.ctx || this.ctx.state !== "running") return;
      const idx = this.musicStep % track.melody.length;
      const m = track.melody[idx];
      const b = track.bass[idx];
      const duck = this.voiceSpeaking ? 0.28 : 1;
      const melGain = (track.melWave === "square" ? 0.036 : 0.055) * duck;
      const bassGain = 0.044 * duck;
      if (m > 0) this.note(m, 0, this.musicFast ? 0.11 : 0.15, track.melWave, melGain);
      if (b > 0) this.note(b, 0, this.musicFast ? 0.16 : 0.21, "sine", bassGain);
      // Light rhythmic hi-hat / sleigh shimmer on off-beats
      if (idx % 2 === 1) {
        this.perc(0, track.sleigh ? 0.045 : 0.028, (track.sleigh ? 0.018 : 0.012) * duck, track.sleigh ? 6800 : 5200);
      }
      this.musicStep += 1;
    }, stepMs);
  }

  stopMusicLoop() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  cacheAudioUrl(text, url) {
    if (this.audioCache.has(text)) {
      this.audioCache.delete(text);
    } else if (this.audioCache.size >= 60) {
      const oldestKey = this.audioCache.keys().next().value;
      const oldestUrl = this.audioCache.get(oldestKey);
      this.audioCache.delete(oldestKey);
      if (oldestUrl) {
        try { URL.revokeObjectURL(oldestUrl); } catch {}
      }
    }
    this.audioCache.set(text, url);
  }

  prefetch(text) {
    if (this.muted || !this.voiceEnabled || !text) return Promise.resolve("");
    const style = this.voiceStyle || "british";
    const cacheKey = `${style}:${text}`;
    if (this.audioCache.has(cacheKey)) return Promise.resolve(this.audioCache.get(cacheKey));
    if (this.pendingPrefetches.has(cacheKey)) return this.pendingPrefetches.get(cacheKey);

    const p = fetch("/api/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, style }),
    })
      .then(async (res) => {
        const contentType = res.headers.get("content-type") || "";
        if (res.ok && contentType.startsWith("audio/")) {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          this.cacheAudioUrl(cacheKey, url);
          return url;
        }
        return "";
      })
      .catch(() => "")
      .finally(() => {
        this.pendingPrefetches.delete(cacheKey);
      });
    this.pendingPrefetches.set(cacheKey, p);
    return p;
  }

  async speak(text) {
    this.stopVoice();
    if (this.muted || !this.voiceEnabled || !text) return;

    const mySeq = this.speakSeq;
    const style = this.voiceStyle || "british";
    const cacheKey = `${style}:${text}`;

    const playVoiceAudio = (url) => {
      const audio = new Audio(url);
      this.currentAudio = audio;
      this.voiceSpeaking = true;
      const finish = () => {
        if (this.currentAudio === audio) {
          this.voiceSpeaking = false;
        }
      };
      audio.onended = finish;
      audio.onerror = finish;
      audio.onpause = finish;
      audio.play().catch(finish);
    };

    // Try cached Gemini audio first
    if (this.audioCache.has(cacheKey)) {
      playVoiceAudio(this.audioCache.get(cacheKey));
      return;
    }

    // If a prefetch for this exact line is already in flight, await it cleanly with zero duplicate API calls!
    if (this.pendingPrefetches.has(cacheKey)) {
      const url = await this.pendingPrefetches.get(cacheKey);
      if (mySeq !== this.speakSeq) return;
      if (url) {
        playVoiceAudio(url);
        return;
      }
    }

    // Try Gemini TTS via Worker /api/speak (abortable so old lines NEVER play over new ones)
    const controller = new AbortController();
    this.speakAbort = controller;
    try {
      const res = await fetch("/api/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, style }),
        signal: controller.signal,
      });
      if (mySeq !== this.speakSeq) return;
      const contentType = res.headers.get("content-type") || "";
      if (res.ok && contentType.startsWith("audio/")) {
        const blob = await res.blob();
        if (mySeq !== this.speakSeq) return;
        const url = URL.createObjectURL(blob);
        this.cacheAudioUrl(cacheKey, url);
        playVoiceAudio(url);
        return;
      }
    } catch (err) {
      if (err && err.name === "AbortError") return;
      // Stay cleanly silent rather than falling back to robotic browser speechSynthesis
    }
  }
}

export const arcadeAudio = new ArcadeAudio();
