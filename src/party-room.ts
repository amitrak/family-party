import { DurableObject } from "cloudflare:workers";
import { FAMILY_ROSTER, type AvatarStyle, type TeamMode } from "./roster";
import { FAMILY_WORLDS } from "./worlds";
import {
  BARGAIN_BIN_ITEMS,
  BLANKOUT_PROMPTS,
  BLANKOUT_PROMPTS_NC17,
  BLANKOUT_PROMPTS_PG13,
  CHRISTMAS_MOVIE_CLIPS,
  DYNAMIC_BLANKOUT_PROMPTS,
  DYNAMIC_NAPKIN_PROMPTS,
  FIBBAGE_NC17,
  FIBBAGE_PG13,
  FIBBAGE_QUESTIONS,
  HOT_TAKES_NC17,
  HOT_TAKES_PG,
  HOT_TAKES_PG13,
  KID_CAPTION_HELPERS,
  KID_HELPER_ANSWERS,
  MAGIC_INVENTION_ADJECTIVES,
  MAGIC_INVENTION_NOUNS,
  MOST_LIKELY_NC17,
  MOST_LIKELY_PG13,
  MOST_LIKELY_PROMPTS,
  NAPKIN_NC17,
  NAPKIN_PG13,
  NAPKIN_PROBLEMS,
  TRIVIA_NC17,
  TRIVIA_PG13,
  TRIVIA_QUESTIONS,
  type BargainItem,
  type FibbageQuestion,
  type HotTakePrompt,
  type MovieClipQuestion,
  type TriviaQuestion,
} from "./prompts";

export type SpiceLevel = "pg" | "pg13" | "nc17";

export type GameMode =
  | "lobby"
  | "napkin"
  | "trivia"
  | "blankout"
  | "gauntlet"
  | "xmasclips"
  | "mostlikely"
  | "bargain"
  | "telephone"
  | "caption"
  | "fibbage"
  | "twotruths"
  | "hottakes"
  | "awards";

export interface PlayerStats {
  firstPlaceCount: number;
  napkinVotes: number;
  crowdMatches: number;
  loneWolves: number;
  carlCaught: number;
  reactionsSent: number;
  carlAttacksSent: number;
  captionVotes: number;
  telephoneWins: number;
  fibsFooled?: number;
}

export interface Player {
  id: string;
  characterId: string;
  avatarStyle: AvatarStyle;
  name: string;
  avatar: string;
  fallbackAvatar: string;
  color: string;
  title: string;
  score: number;
  connected: boolean;
  isVip: boolean;
  kidHelper: boolean;
  carlAttackUsed?: boolean;
  streak?: number;
  teamOverride?: "a" | "b";
  stats?: PlayerStats;
}

export interface NapkinSubmission {
  playerId: string;
  problem: string;
  title: string;
  tagline: string;
  imageData: string; // base64 JPEG/PNG data URL
}

export interface NapkinState {
  phase: "draw" | "pitch" | "vote" | "results";
  round: number;
  worldId?: string;
  deadline: number;
  assignments: Record<string, string>; // playerId -> problem
  submissions: Record<string, NapkinSubmission>;
  pitchOrder: string[];
  currentPitchIndex: number;
  votes: Record<string, string>; // voterPlayerId -> targetPlayerId
  roundScores: Record<string, number>;
}

export interface TriviaState {
  phase: "question" | "reveal" | "final";
  escapeCarl?: boolean;
  carlPos?: number;
  playerPos?: Record<string, number>;
  soldPlayers?: Record<string, boolean>;
  questionIndex: number;
  totalQuestions: number;
  questions: TriviaQuestion[];
  deadline: number;
  answers: Record<string, { choiceIndex: number; answeredAt: number; order: number }>;
  lastPoints: Record<string, number>;
  lastRanks: Record<string, number>;
}

export interface BlankoutMatchup {
  id: string;
  prompt: string;
  playerIds: string[]; // 1 or 2 players
  answers: Record<string, string>; // playerId -> text
  votes: Record<string, string>; // voterId -> targetPlayerId
}

export interface BlankoutState {
  phase: "write" | "vote" | "reveal" | "final";
  round: number;
  worldId?: string;
  deadline: number;
  matchups: BlankoutMatchup[];
  currentMatchupIndex: number;
  lastPoints: Record<string, number>;
}

export type GauntletMiniGame =
  | "blind_timer"
  | "tap_frenzy"
  | "reflex_flash"
  | "present_catch"
  | "rocket_mash"
  | "color_trap";

export interface GauntletResultEntry {
  value: number; // elapsedMs for blind_timer, score for tap_frenzy, reactionMs for reflex_flash (-1 = false start)
  label: string;
}

export interface GauntletState {
  phase: "play" | "reveal" | "final";
  roundIndex: number; // 0 = blind_timer, 1 = tap_frenzy, 2 = reflex_flash
  games: GauntletMiniGame[];
  deadline: number;
  results: Record<string, GauntletResultEntry>;
  lastPoints: Record<string, number>;
}

export interface XmasClipsState {
  phase: "question" | "reveal" | "final";
  questionIndex: number;
  totalQuestions: number;
  questions: MovieClipQuestion[];
  deadline: number;
  answers: Record<string, { choiceIndex: number; answeredAt: number; order: number }>;
  lastPoints: Record<string, number>;
  lastRanks: Record<string, number>;
}

export interface MostLikelyState {
  phase: "vote" | "reveal" | "final";
  roundIndex: number;
  totalRounds: number;
  prompts: string[];
  deadline: number;
  votes: Record<string, string>; // voterPlayerId -> rosterCharacterId
  doubleDowns?: Record<string, boolean>;
  unanimous?: boolean;
  totalSplit?: boolean;
  winnerCharIds: string[];
  lastPoints: Record<string, number>;
}

export interface BargainState {
  phase: "question" | "reveal" | "final";
  questionIndex: number;
  totalQuestions: number;
  items: BargainItem[];
  deadline: number;
  answers: Record<string, { choiceIndex: number; answeredAt: number; order: number }>;
  lastPoints: Record<string, number>;
  lastRanks: Record<string, number>;
}

const PG_ROOM_CODES = [
  "PINK", "STAR", "PONY", "CAKE", "GLOW", "BOWS", "GOLD", "SNOW",
  "GIFT", "WISH", "BELL", "FROG", "DUCK", "MOON", "HUGS", "PLAY",
  "COOL", "ZOOM", "MINT", "GEMS", "BEAR", "TACO", "TOAD", "FAWN",
];

const PG13_ROOM_CODES = [
  "BARF", "POOP", "FART", "BUTT", "TURD", "CRAP", "TOOT", "POOT",
  "BURP", "SNOT", "OOZE", "YUCK", "DUDE", "DOPE", "BRUH", "YEET",
  "NOOB", "SICK", "NERD", "DORK", "RIZZ", "GOAT", "YOLO", "BOZO",
];

const SPICY_ROOM_CODES = [
  "MILF", "DILF", "HUNG", "SEXY", "BOOB", "TITS", "KINK", "NUDE",
  "LUST", "SPCY", "WILD", "BOLD", "DARE", "HYPE", "HEAT", "SASS",
  "FIRE", "DIVA", "MOAN", "THOT", "STUD", "VICE", "SINS", "FOXY",
  "BARE", "BANG", "KISS", "FLRT",
];

export interface TelephoneChain {
  id: string;
  ownerId: string;
  prompt: string;
  drawerId: string;
  drawing: string;
  guesserId: string;
  guess: string;
}

export interface TelephoneState {
  phase: "write" | "draw" | "guess" | "reveal" | "vote" | "final";
  deadline: number;
  chains: TelephoneChain[];
  revealIndex: number;
  votes: Record<string, string>; // voterId -> chainId
  roundScores: Record<string, number>;
}

export interface CaptionScene {
  id: string;
  image: string;
  title: string;
  hint: string;
}

export interface CaptionState {
  phase: "write" | "vote" | "reveal" | "final";
  roundIndex: number;
  totalRounds: number;
  scenes: CaptionScene[];
  deadline: number;
  captions: Record<string, string>; // playerId -> caption
  votes: Record<string, string>; // voterId -> targetPlayerId
  lastPoints: Record<string, number>;
}

export interface AwardEntry {
  emoji: string;
  title: string;
  subtitle: string;
  winnerId: string;
  winnerName: string;
  winnerAvatar: string;
  statLabel: string;
}

export interface AwardsState {
  awards: AwardEntry[];
}

export const CAPTION_SCENES: CaptionScene[] = [
  { id: "carl_pawn", image: "/art/carl_pawn.jpg", title: "1997 Top Realtor", hint: "" },
  { id: "carl_reindeer_burgers", image: "/art/carl_reindeer_burgers.jpg", title: "Reindeer Burgers", hint: "" },
  { id: "carl_gingerbread", image: "/art/carl_gingerbread.jpg", title: "Gingerbread Listing", hint: "" },
  { id: "carl_dmv", image: "/art/carl_dmv.jpg", title: "Window 3 at the DMV", hint: "" },
  { id: "carl_drone", image: "/art/carl_drone.jpg", title: "Airspace Violation", hint: "" },
  { id: "carl_strip_mall_santa", image: "/art/carl_strip_mall_santa.jpg", title: "$5 Strip Mall Santa", hint: "" },
  { id: "carl_diner_stood_up", image: "/art/carl_diner_stood_up.webp", title: "Hemet Diner Date Night", hint: "" },
  { id: "carl_elf_brawl", image: "/art/carl_elf_brawl.jpg", title: "Hemet Lounge Brawl", hint: "" },
  { id: "carl_estate_sale", image: "/art/carl_estate_sale.jpg", title: "Estate Sale", hint: "" },
  { id: "carl_buffet", image: "/art/carl_buffet.jpg", title: "Hemet Casino Buffet", hint: "" },
  { id: "carl_lobster_bucket", image: "/art/carl_lobster_bucket.webp", title: "Home Depot Pet Lobster", hint: "" },
  { id: "carl_eggnog", image: "/art/carl_eggnog.jpg", title: "Eggnog Ladle", hint: "" },
  { id: "carl_jury_duty", image: "/art/carl_jury_duty.jpg", title: "Jury Duty", hint: "" },
  { id: "carl_tow_yard", image: "/art/carl_tow_yard.jpg", title: "Hemet Tow Yard", hint: "" },
  { id: "carl_american_legion", image: "/art/carl_american_legion.jpg", title: "American Legion", hint: "" },
  { id: "carl_santa_cookies", image: "/art/carl_santa_cookies.jpg", title: "Caught Red-Handed", hint: "" },
  { id: "carl_trunk_leg", image: "/art/carl_trunk_leg.jpg", title: "Fragile Cargo", hint: "" },
  { id: "carl_storage", image: "/art/carl_storage.jpg", title: "Unit B-14", hint: "" },
  { id: "carl_walgreens", image: "/art/carl_walgreens.jpg", title: "Walgreens Parking Lot", hint: "" },
  { id: "carl_open_house", image: "/art/carl_open_house.jpg", title: "Open House", hint: "" },
  { id: "carl_nativity", image: "/art/carl_nativity.jpg", title: "Silent Night in Hemet", hint: "" },
  { id: "carl_3am_toner", image: "/art/carl_3am_toner.webp", title: "3:00 AM — Hemet, CA", hint: "" },
  { id: "carl_backyard_pool", image: "/art/carl_backyard_pool.jpg", title: "Poolside in Hemet", hint: "" },
  { id: "carl_mall_santa", image: "/art/carl_mall_santa.jpg", title: "Hemet Strip Mall Santa", hint: "" },
  { id: "carl_highway_cleanup", image: "/art/carl_highway_cleanup.jpg", title: "Community Service", hint: "" },
  { id: "carl_tiny_tree", image: "/art/carl_tiny_tree.jpg", title: "Hemet Plaza Tree", hint: "" },
  { id: "carl_tv_dinner", image: "/art/carl_tv_dinner.jpg", title: "Dinner for One", hint: "" },
  { id: "carl_shack_sold", image: "/art/carl_shack_sold.jpg", title: "Dream Home SOLD", hint: "" },
  { id: "carl_xmas_mozzarella", image: "/art/carl_xmas_mozzarella.webp", title: "Christmas Eve Mozzarella Sticks", hint: "" },
  { id: "carl_fence_spy", image: "/art/carl_fence_spy.jpg", title: "Uninvited Neighbor", hint: "" },
  { id: "carl_rudolph_pulled_over", image: "/art/carl_rudolph_pulled_over.jpg", title: "Traffic Stop", hint: "" },
  { id: "carl_bus_bench", image: "/art/carl_bus_bench.jpg", title: "Hemet Realty Bench", hint: "" },
  { id: "carl_new_year", image: "/art/carl_new_year.jpg", title: "Happy New Year, Hemet", hint: "" },
  { id: "carl_morning_mug", image: "/art/carl_morning_mug.jpg", title: "World's Dad", hint: "" },
  { id: "carl_liquor_card", image: "/art/carl_liquor_card.jpg", title: "Quick Mart Networking", hint: "" },
  { id: "carl_bar_sold", image: "/art/carl_bar_sold.jpg", title: "Closing Time", hint: "" },
];

export interface FibbageOption {
  id: string;
  text: string;
  authorIds: string[];
  isTruth: boolean;
}

export interface FibbageState {
  phase: "write" | "vote" | "reveal" | "final";
  roundIndex: number;
  totalRounds: number;
  questions: FibbageQuestion[];
  deadline: number;
  lies: Record<string, string>;
  options: FibbageOption[];
  votes: Record<string, string>;
  lastPoints: Record<string, number>;
  lastFooledBy: Record<string, string[]>;
}

export interface TwoTruthsStatement {
  id: string;
  text: string;
  isLie: boolean;
}

export interface TwoTruthsSubmission {
  truth1: string;
  truth2: string;
  lie: string;
}

export interface TwoTruthsState {
  phase: "write" | "vote" | "reveal" | "final";
  roundIndex: number;
  totalRounds: number;
  spotlightOrder: string[];
  deadline: number;
  submissions?: Record<string, TwoTruthsSubmission>;
  submitted?: Record<string, boolean>;
  statements: TwoTruthsStatement[];
  votes: Record<string, string>;
  lastPoints: Record<string, number>;
}

export interface HotTakesState {
  phase: "vote" | "reveal" | "final";
  roundIndex: number;
  totalRounds: number;
  prompts: HotTakePrompt[];
  deadline: number;
  votes: Record<string, "yes" | "no">;
  lastPoints: Record<string, number>;
  verdict?: "yes" | "no" | "split" | "rebel";
  rebelName?: string;
}

export interface RoomState {
  roomCode: string;
  displayCode?: string;
  spicyCode?: string;
  mode: GameMode;
  spiceLevel: SpiceLevel;
  teamMode?: TeamMode;
  pinkMode?: boolean;
  christmasMode?: boolean;
  playlistIndex?: number;
  gamesPlayed?: number;
  prevLeaderId?: string;
  rivalryCallout?: string;
  comebackBanner?: string;
  yearbookId?: string;
  newsFeed?: string[];
  players: Record<string, Player>;
  napkin: NapkinState | null;
  trivia: TriviaState | null;
  blankout: BlankoutState | null;
  gauntlet: GauntletState | null;
  xmasclips: XmasClipsState | null;
  mostlikely: MostLikelyState | null;
  bargain: BargainState | null;
  telephone?: TelephoneState | null;
  caption?: CaptionState | null;
  fibbage?: FibbageState | null;
  twotruths?: TwoTruthsState | null;
  hottakes?: HotTakesState | null;
  awards?: AwardsState | null;
  usedDecks: Record<string, string[]>;
  lastEvent: {
    id: number;
    type: string;
    sfx?: string;
    announce?: string;
    winnerCharId?: string;
  };
}

interface SocketMeta {
  role: "host" | "player";
  playerId?: string;
}

const KID_CHAR_IDS = new Set(["sterling", "londynn", "frances", "florence", "fiona"]);

const KID_PROFANITY_QUIPS = [
  "Come on, little one! Keep it clean — Grandma G-Jo is watching! 👀",
  "Whoa there, little one! Wash that keyboard out with soap! 🧼",
  "Easy, kiddo! Santa just added a footnote to your file! 🎅",
  "Come on, little one! That language gets your Switch taken away! 🎮",
  "Nice try, kiddo! Keep it family-friendly before Uncle Andrew tells your mom! 🚫",
  "Whoa, little one! Not in this living room — try a cleaner joke! 😇",
];

// Word-boundary + obfuscated bad-word patterns for kids (avoids false positives on class/grass/duck/button/etc.)
const KID_BAD_WORD_PATTERNS: RegExp[] = [
  /\bf[\W_]*[u\*@]+[\W_]*c[\W_]*k/i,
  /\bf[\W_]*c[\W_]*k\b/i,
  /\bs[\W_]*h[\W_]*[i1!l\*]+[\W_]*t\b/i,
  /\bb[\W_]*[i1!\*]+[\W_]*t[\W_]*c[\W_]*h/i,
  /\ba[\W_]*s[\W_]*s[\W_]*h[\W_]*[o0\*]+[\W_]*l[\W_]*e/i,
  /\b(dumb|jack|smart|fat|kick|kiss)ass\b/i,
  /\bass\b/i,
  /\bc[\W_]*u[\W_]*n[\W_]*t/i,
  /\bd[\W_]*[i1!\*]+[\W_]*c[\W_]*k\b/i,
  /\bc[\W_]*[o0\*]+[\W_]*c[\W_]*k\b/i,
  /\bp[\W_]*u[\W_]*s[\W_]*s[\W_]*y\b/i,
  /\bw[\W_]*h[\W_]*[o0\*]+[\W_]*r[\W_]*e\b/i,
  /\bs[\W_]*l[\W_]*u[\W_]*t\b/i,
  /\bb[\W_]*a[\W_]*s[\W_]*t[\W_]*a[\W_]*r[\W_]*d/i,
  /\bd[\W_]*a[\W_]*m[\W_]*n\b/i,
  /\bp[\W_]*[i1!\*]+[\W_]*s[\W_]*s\b/i,
  /\bm[\W_]*f[\W_]*e[\W_]*r\b/i,
  /\bstfu\b/i,
  /\bwtf\b/i,
  /\blmfao\b/i,
  /\bn[\W_]*[i1!\*]+[\W_]*g[\W_]*g/i,
  /\bf[\W_]*a[\W_]*g[\W_]*g?[\W_]*[o0\*]*[\W_]*t\b/i,
  /\br[\W_]*e[\W_]*t[\W_]*a[\W_]*r[\W_]*d/i,
  /\bp[\W_]*[o0\*]+[\W_]*r[\W_]*n\b/i,
  /\bs[\W_]*e[\W_]*x\b/i,
  /\bb[\W_]*[o0\*]+[\W_]*[o0\*]+[\W_]*b[\W_]*s?\b/i,
  /\bt[\W_]*[i1!\*]+[\W_]*t[\W_]*s\b/i,
  /\bp[\W_]*e[\W_]*n[\W_]*[i1!\*]+[\W_]*s\b/i,
  /\bv[\W_]*a[\W_]*g[\W_]*[i1!\*]+[\W_]*n[\W_]*a\b/i,
];

function checkKidLanguageBlock(player: Player | undefined, ...texts: string[]): string | null {
  if (!player || !KID_CHAR_IDS.has(player.characterId)) return null;
  const combined = texts
    .join(" ")
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/@/g, "a")
    .replace(/4/g, "a")
    .replace(/3/g, "e")
    .replace(/1/g, "i")
    .replace(/0/g, "o")
    .replace(/\$/g, "s")
    .replace(/5/g, "s")
    .replace(/7/g, "t");
  for (const re of KID_BAD_WORD_PATTERNS) {
    if (re.test(combined)) {
      return KID_PROFANITY_QUIPS[Math.floor(Math.random() * KID_PROFANITY_QUIPS.length)];
    }
  }
  return null;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export class PartyRoom extends DurableObject<{
  PARTY_ROOM: DurableObjectNamespace<PartyRoom>;
}> {
  private state: RoomState | null = null;
  private napkinDrafts: Record<string, { title: string; tagline: string; imageData: string }> = {};
  private telephoneDrafts: Record<string, string> = {};

  private pushNews(state: RoomState, headline: string): void {
    const clean = headline.replace(/\s+/g, " ").trim().slice(0, 120);
    if (!clean) return;
    if (!state.newsFeed) state.newsFeed = [];
    state.newsFeed = [clean, ...state.newsFeed.filter((h) => h !== clean)].slice(0, 10);
  }

  private bumpStat(player: Player | undefined, key: keyof PlayerStats, amount = 1): void {
    if (!player) return;
    if (!player.stats) {
      player.stats = {
        firstPlaceCount: 0,
        napkinVotes: 0,
        crowdMatches: 0,
        loneWolves: 0,
        carlCaught: 0,
        reactionsSent: 0,
        carlAttacksSent: 0,
        captionVotes: 0,
        telephoneWins: 0,
      };
    }
    player.stats[key] = (player.stats[key] || 0) + amount;
  }

  private resetRoundPowerups(state: RoomState): void {
    for (const p of Object.values(state.players)) {
      p.carlAttackUsed = false;
    }
    state.napkin = null;
    state.trivia = null;
    state.blankout = null;
    state.gauntlet = null;
    state.xmasclips = null;
    state.mostlikely = null;
    state.bargain = null;
    state.telephone = null;
    state.caption = null;
    state.fibbage = null;
    state.twotruths = null;
    state.hottakes = null;
    state.awards = null;
  }

  private broadcastEphemeral(payloadObj: Record<string, unknown>): void {
    const payload = JSON.stringify(payloadObj);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(payload);
      } catch {
        // Ignore dead sockets
      }
    }
  }

  private activePlayerIds(state: RoomState): string[] {
    const all = Object.values(state.players);
    const connected = all.filter((p) => p.connected).map((p) => p.id);
    return connected.length > 0 ? connected : all.map((p) => p.id);
  }

  private async ensureState(roomCode = "ROOM"): Promise<RoomState> {
    if (!this.state) {
      const saved = await this.ctx.storage.get<RoomState>("room_state");
      if (saved) {
        this.state = saved;
      } else {
        this.state = {
          roomCode,
          mode: "lobby",
          spiceLevel: "pg",
          teamMode: "solo",
          pinkMode: false,
          christmasMode: false,
          players: {},
          napkin: null,
          trivia: null,
          blankout: null,
          gauntlet: null,
          xmasclips: null,
          mostlikely: null,
          bargain: null,
          usedDecks: {},
          lastEvent: { id: 1, type: "created" },
        };
        await this.persist();
      }
    }
    return this.state;
  }

  private async persist(): Promise<void> {
    if (this.state) {
      await this.ctx.storage.put("room_state", this.state);
    }
  }

  private updateRivalry(state: RoomState): void {
    const sorted = Object.values(state.players).sort((a, b) => b.score - a.score);
    if (sorted.length === 0 || sorted[0].score <= 0) {
      state.rivalryCallout = "";
      return;
    }
    const leader = sorted[0];
    const second = sorted[1];
    if (state.prevLeaderId && state.prevLeaderId !== leader.id && state.players[state.prevLeaderId]) {
      const oldLeader = state.players[state.prevLeaderId];
      const gap = Math.max(0, leader.score - oldLeader.score);
      state.rivalryCallout = `🔥 LEAD CHANGE! ${leader.name} stole #1 from ${oldLeader.name}${gap > 0 ? ` by ${gap} pts` : ""}!`;
    } else if ((leader.streak || 0) >= 3) {
      state.rivalryCallout = `🔥 UNSTOPPABLE! ${leader.name} is on a ${leader.streak}x hot streak!`;
    } else if (second && leader.score - second.score > 0 && leader.score - second.score <= 250) {
      state.rivalryCallout = `⚡ NECK AND NECK! ${second.name} is only ${leader.score - second.score} pts behind ${leader.name}!`;
    } else {
      state.rivalryCallout = "";
    }
    state.prevLeaderId = leader.id;
  }

  private resolveDynamicPrompt(template: string, state: RoomState, avoidId?: string): string {
    if (!template.includes("{P1}") && !template.includes("{P2}")) return template;
    const active = this.activePlayerIds(state)
      .map((id) => state.players[id])
      .filter((p): p is Player => Boolean(p));
    const pool = active.length >= 2 ? shuffle(active) : shuffle(Object.values(state.players));
    if (pool.length === 0) return template.replace(/\{P1\}/g, "Crazy Carl").replace(/\{P2\}/g, "Bernice");
    const nonSelf = avoidId ? pool.filter((p) => p.id !== avoidId) : pool;
    const p1 = (nonSelf[0] || pool[0]).name;
    const p2 = (pool.find((p) => p.name !== p1) || pool[0]).name;
    return template.replace(/\{P1\}/g, p1).replace(/\{P2\}/g, p2 === p1 ? "Crazy Carl" : p2);
  }

  private ensureYearbookId(state: RoomState): string {
    if (!state.yearbookId) {
      const code = (state.displayCode || state.roomCode || "FUN").replace(/[^A-Z0-9]/g, "").slice(0, 6);
      state.yearbookId = `${code}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
    }
    return state.yearbookId;
  }

  private saveYearbookEntry(state: RoomState, kind: string, payload: Record<string, unknown>): void {
    const ybId = this.ensureYearbookId(state);
    const roomCode = state.displayCode || state.roomCode;
    const ybStub = this.env.PARTY_ROOM.getByName("__YEARBOOK_ARCHIVE__");
    this.ctx.waitUntil(
      ybStub
        .fetch("https://yearbook.internal/?yearbook=add", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: ybId, roomCode, kind, payload }),
        })
        .catch(() => {})
    );
  }

  private emit(type: string, sfx?: string, announce?: string, winnerCharId?: string): void {
    if (!this.state) return;
    let resolvedWinner = winnerCharId;
    if (sfx === "victory") {
      this.updateRivalry(this.state);
      if (!resolvedWinner) {
        const leader = this.getLeader(this.state);
        if (leader) resolvedWinner = leader.characterId;
      }
    }
    this.state.lastEvent = {
      id: (this.state.lastEvent?.id ?? 0) + 1,
      type,
      sfx,
      announce,
      winnerCharId: resolvedWinner,
    };
  }

  private publicState(): Omit<RoomState, "usedDecks"> | null {
    if (!this.state) return null;
    const { usedDecks: _internalDecks, ...pub } = this.state;
    if (pub.twotruths?.submissions) {
      const submitted: Record<string, boolean> = {};
      for (const pid of Object.keys(pub.twotruths.submissions)) submitted[pid] = true;
      const { submissions: _hiddenSubs, ...safeTt } = pub.twotruths;
      pub.twotruths = { ...safeTt, submitted };
    }
    return pub;
  }

  private broadcast(): void {
    const pub = this.publicState();
    if (!pub) return;
    // Lean delta broadcast: static roster/worlds/helpers sent once on connect & server-only usedDecks stripped
    const payload = JSON.stringify({
      type: "state",
      state: pub,
    });
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(payload);
      } catch {
        // Ignore dead sockets; close handler will clean them up
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // Lightweight room-code alias registry for themed codes (BARF, WILD, etc.)
    const aliasSet = url.searchParams.get("aliasSet");
    if (aliasSet) {
      const target = (url.searchParams.get("target") || "").toUpperCase();
      if (target) {
        await this.ctx.storage.put(`alias:${aliasSet.toUpperCase()}`, {
          target,
          ts: Date.now(),
        });
      }
      return Response.json({ ok: true });
    }
    const aliasGet = url.searchParams.get("aliasGet");
    if (aliasGet) {
      const entry = await this.ctx.storage.get<{ target: string; ts: number }>(
        `alias:${aliasGet.toUpperCase()}`
      );
      // Expire aliases after 6 hours
      const valid = entry && Date.now() - entry.ts < 6 * 3600 * 1000 ? entry.target : undefined;
      return Response.json({ target: valid });
    }

    // Persistent Caption Carl Archive (singleton __CAPTION_CARL_ARCHIVE__)
    const archiveAction = url.searchParams.get("archive");
    if (archiveAction) {
      type SavedCaption = {
        id: string;
        sceneId: string;
        text: string;
        author: string;
        votes: number;
        createdAt: number;
        fromGame?: boolean;
      };
      const all = (await this.ctx.storage.get<Record<string, SavedCaption[]>>("caption_archive")) || {};

      if (archiveAction === "list") {
        return Response.json({ scenes: CAPTION_SCENES, captions: all });
      }
      if (archiveAction === "add" && request.method === "POST") {
        const body = (await request.json().catch(() => ({}))) as {
          sceneId?: string;
          text?: string;
          author?: string;
          initialVotes?: number;
          fromGame?: boolean;
        };
        const sceneId = String(body.sceneId || "");
        const text = String(body.text || "").trim().slice(0, 140);
        const author = String(body.author || "Anonymous").trim().slice(0, 28) || "Anonymous";
        if (!CAPTION_SCENES.some((s) => s.id === sceneId) || !text) {
          return Response.json({ error: "Invalid scene or caption" }, { status: 400 });
        }
        const list = all[sceneId] || [];
        const existing = list.find(
          (c) => c.text.toLowerCase() === text.toLowerCase() && c.author.toLowerCase() === author.toLowerCase()
        );
        if (existing) {
          if (body.initialVotes && body.initialVotes > 0) {
            existing.votes += Math.min(20, Math.floor(body.initialVotes));
            await this.ctx.storage.put("caption_archive", all);
          }
          return Response.json({ ok: true, entry: existing });
        }
        const entry: SavedCaption = {
          id: `cap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          sceneId,
          text,
          author,
          votes: Math.max(0, Math.min(20, Math.floor(Number(body.initialVotes || 0)))),
          createdAt: Date.now(),
          fromGame: Boolean(body.fromGame),
        };
        list.unshift(entry);
        all[sceneId] = list.slice(0, 80);
        await this.ctx.storage.put("caption_archive", all);
        return Response.json({ ok: true, entry });
      }
      if (archiveAction === "vote" && request.method === "POST") {
        const body = (await request.json().catch(() => ({}))) as {
          sceneId?: string;
          captionId?: string;
        };
        const list = all[String(body.sceneId || "")] || [];
        const target = list.find((c) => c.id === String(body.captionId || ""));
        if (!target) return Response.json({ error: "Caption not found" }, { status: 404 });
        target.votes += 1;
        await this.ctx.storage.put("caption_archive", all);
        return Response.json({ ok: true, votes: target.votes });
      }
      if (archiveAction === "clear" && request.method === "POST") {
        await this.ctx.storage.put("caption_archive", {});
        return Response.json({ ok: true, cleared: true });
      }
      return Response.json({ error: "Unknown archive action" }, { status: 400 });
    }

    // Persistent Shareable Family Yearbook Archive (singleton __YEARBOOK_ARCHIVE__)
    const ybAction = url.searchParams.get("yearbook");
    if (ybAction) {
      type YearbookSession = {
        id: string;
        roomCode: string;
        createdAt: number;
        updatedAt: number;
        drawings: Array<{
          title: string;
          tagline?: string;
          prompt: string;
          author: string;
          worldName?: string;
          imageData: string;
          isWinner?: boolean;
        }>;
        telephones: Array<{
          prompt: string;
          drawing: string;
          guess: string;
          owner: string;
          drawer: string;
          guesser: string;
        }>;
        captions: Array<{
          sceneTitle: string;
          sceneImage: string;
          text: string;
          author: string;
          points: number;
        }>;
        awards?: AwardEntry[];
        leaderboard?: Array<{ name: string; title: string; avatar: string; score: number }>;
      };

      if (ybAction === "latest") {
        const latestId = await this.ctx.storage.get<string>("yb:latest");
        if (!latestId) return Response.json({ session: null });
        const session = await this.ctx.storage.get<YearbookSession>(`yb:${latestId}`);
        return Response.json({ session: session || null });
      }
      if (ybAction === "get") {
        const id = String(url.searchParams.get("id") || "").toUpperCase();
        if (!id) return Response.json({ session: null });
        const session = await this.ctx.storage.get<YearbookSession>(`yb:${id}`);
        return Response.json({ session: session || null });
      }
      if (ybAction === "add" && request.method === "POST") {
        const body = (await request.json().catch(() => ({}))) as {
          id?: string;
          roomCode?: string;
          kind?: string;
          payload?: Record<string, unknown>;
        };
        const id = String(body.id || "").toUpperCase();
        if (!id || !body.kind || !body.payload) {
          return Response.json({ error: "Invalid yearbook entry" }, { status: 400 });
        }
        const existing =
          (await this.ctx.storage.get<YearbookSession>(`yb:${id}`)) || {
            id,
            roomCode: String(body.roomCode || "PARTY"),
            createdAt: Date.now(),
            updatedAt: Date.now(),
            drawings: [],
            telephones: [],
            captions: [],
          };
        existing.updatedAt = Date.now();
        if (body.kind === "drawing") {
          const d = body.payload as YearbookSession["drawings"][number];
          if (d.imageData) {
            existing.drawings.unshift(d);
            existing.drawings = existing.drawings.slice(0, 24);
          }
        } else if (body.kind === "telephone") {
          const t = body.payload as YearbookSession["telephones"][number];
          existing.telephones.unshift(t);
          existing.telephones = existing.telephones.slice(0, 16);
        } else if (body.kind === "caption") {
          const c = body.payload as YearbookSession["captions"][number];
          existing.captions.unshift(c);
          existing.captions = existing.captions.slice(0, 18);
        } else if (body.kind === "awards") {
          const a = body.payload as {
            awards?: AwardEntry[];
            leaderboard?: YearbookSession["leaderboard"];
          };
          if (a.awards) existing.awards = a.awards;
          if (a.leaderboard) existing.leaderboard = a.leaderboard;
        }
        await this.ctx.storage.put(`yb:${id}`, existing);
        await this.ctx.storage.put("yb:latest", id);
        return Response.json({ ok: true, id });
      }
      return Response.json({ error: "Unknown yearbook action" }, { status: 400 });
    }

    const roomCode = (url.searchParams.get("room") || "PLAY").toUpperCase();
    await this.ensureState(roomCode);

    if (request.headers.get("Upgrade") !== "websocket") {
      return Response.json({ ok: true, roomCode: this.state!.roomCode });
    }

    const role = url.searchParams.get("role") === "host" ? "host" : "player";
    const playerId = url.searchParams.get("playerId") || undefined;
    const isFresh = role === "host" && url.searchParams.get("fresh") === "1";

    if (isFresh && this.state) {
      // Fresh TV session: ALWAYS cleanly reset the room & disconnect stale ghost player sockets!
      await this.ctx.storage.deleteAlarm().catch(() => {});
      for (const s of this.ctx.getWebSockets()) {
        const m = s.deserializeAttachment() as SocketMeta | null;
        if (m?.role === "player") {
          try {
            s.send(JSON.stringify({ type: "room_reset" }));
            s.close(1000, "Room reset");
          } catch {}
        }
      }
      this.state.mode = "lobby";
      this.state.spiceLevel = "pg";
      this.state.teamMode = "solo";
      this.state.pinkMode = false;
      this.state.christmasMode = false;
      this.state.playlistIndex = 0;
      this.state.gamesPlayed = 0;
      this.state.prevLeaderId = undefined;
      this.state.rivalryCallout = "";
      this.state.comebackBanner = "";
      this.state.yearbookId = undefined;
      this.state.displayCode = this.state.roomCode;
      this.state.players = {};
      this.resetRoundPowerups(this.state);
      await this.persist();
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    // Jackbox-style guard: if a player tries to join/refresh into a room with NO active TV host,
    // immediately tell their phone the room is closed so they never get trapped in a stale room!
    if (role === "player") {
      const hasActiveHost = this.ctx.getWebSockets().some((s) => {
        const m = s.deserializeAttachment() as SocketMeta | null;
        return m?.role === "host";
      });
      if (!hasActiveHost) {
        this.ctx.acceptWebSocket(server);
        server.serializeAttachment({ role: "player" } as SocketMeta);
        try {
          server.send(JSON.stringify({ type: "room_closed", roomCode: this.state!.roomCode }));
          server.close(1000, "No active TV host");
        } catch {}
        return new Response(null, { status: 101, webSocket: client });
      }
    }

    const meta: SocketMeta = { role, playerId };
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(meta);

    let reconnectedPlayer = false;
    if (role === "player" && playerId && this.state!.players[playerId]) {
      reconnectedPlayer = !this.state!.players[playerId].connected;
      this.state!.players[playerId].connected = true;
      if (reconnectedPlayer) {
        this.emit("player_presence");
      }
      await this.persist();
    }

    // Send full initial snapshot (roster, worlds, helpers sent ONCE per connection)
    server.send(
      JSON.stringify({
        type: "state",
        state: this.publicState(),
        roster: FAMILY_ROSTER,
        worlds: FAMILY_WORLDS,
        helpers: {
          magicAdjectives: MAGIC_INVENTION_ADJECTIVES,
          magicNouns: MAGIC_INVENTION_NOUNS,
          kidAnswers: KID_HELPER_ANSWERS,
          kidCaptions: KID_CAPTION_HELPERS,
        },
      })
    );

    if (reconnectedPlayer) {
      this.broadcast();
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (typeof raw !== "string") return;
    const state = await this.ensureState();
    const meta = (ws.deserializeAttachment() as SocketMeta) || { role: "player" };

    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    const action = String(msg.type || "");

    switch (action) {
      case "ping": {
        ws.send(JSON.stringify({ type: "pong", t: Date.now() }));
        return;
      }

      case "select_character": {
        const playerId = String(msg.playerId || meta.playerId || "");
        const characterId = String(msg.characterId || "");
        const rawStyle = String(msg.avatarStyle || "standard");
        const avatarStyle: AvatarStyle =
          rawStyle === "christmas" || rawStyle === "franny" ? rawStyle : "standard";
        const guestName = String(msg.guestName || "").trim().slice(0, 16);
        if (!playerId) return;

        // Prevent claiming a character actively connected by another player;
        // if the previous holder is disconnected (stale tab / switched browser), seamlessly reclaim it!
        let reclaimedScore = 0;
        if (characterId !== "guest") {
          const takenByOther = Object.values(state.players).find(
            (p) => p.characterId === characterId && p.id !== playerId
          );
          if (takenByOther) {
            if (takenByOther.connected) {
              ws.send(JSON.stringify({ type: "error", message: "That character is already taken!" }));
              return;
            }
            reclaimedScore = takenByOther.score || 0;
            delete state.players[takenByOther.id];
          }
        }

        const profile = FAMILY_ROSTER.find((c) => c.id === characterId);
        const existing = state.players[playerId];
        const isBot = playerId.startsWith("bot_");

        const name = profile ? profile.name : guestName || "Guest";
        const avatar = profile ? profile.avatars[avatarStyle] : "";
        const fallbackAvatar = profile ? profile.avatar : "";
        const color = profile ? profile.color : "#06b6d4";
        const title = profile ? profile.title : "Special Guest";

        const nextCharId = profile ? profile.id : `guest-${playerId.slice(0, 4)}`;
        const isNewJoin = !existing || existing.characterId !== nextCharId;

        state.players[playerId] = {
          id: playerId,
          characterId: nextCharId,
          avatarStyle,
          name,
          avatar,
          fallbackAvatar,
          color,
          title,
          score: existing?.score ?? reclaimedScore,
          connected: true,
          isVip: false,
          kidHelper: existing?.kidHelper ?? Boolean(profile?.kidHelperDefault),
        };

        // Ensure Andrew is ALWAYS VIP whenever Andrew is in the room (otherwise first human!)
        this.ensureVip(state);

        ws.serializeAttachment({ role: "player", playerId } satisfies SocketMeta);
        if (isNewJoin) {
          this.pushNews(state, `ARENA ALERT: ${name.toUpperCase()} JUST ENTERED THE LIVING ROOM!`);
        }
        this.emit("player_joined", undefined, undefined, isNewJoin ? nextCharId : undefined);
        await this.persist();
        this.broadcast();
        return;
      }

      case "set_avatar_style": {
        const playerId = String(msg.playerId || meta.playerId || "");
        const rawStyle = String(msg.avatarStyle || "standard");
        const avatarStyle: AvatarStyle =
          rawStyle === "christmas" || rawStyle === "franny" ? rawStyle : "standard";
        const player = state.players[playerId];
        if (!player) return;
        const profile = FAMILY_ROSTER.find((c) => c.id === player.characterId);
        player.avatarStyle = avatarStyle;
        if (profile) {
          player.avatar = profile.avatars[avatarStyle];
          player.fallbackAvatar = profile.avatar;
        }
        this.emit("style_changed");
        await this.persist();
        this.broadcast();
        return;
      }

      case "leave_character": {
        const playerId = String(msg.playerId || meta.playerId || "");
        if (playerId && state.players[playerId]) {
          delete state.players[playerId];
          this.ensureVip(state);
          this.emit("player_left");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "toggle_kid_helper": {
        const playerId = String(msg.playerId || meta.playerId || "");
        if (playerId && state.players[playerId]) {
          state.players[playerId].kidHelper = !state.players[playerId].kidHelper;
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "start_game": {
        const game = String(msg.game || "");
        const worldId = msg.worldId ? String(msg.worldId) : undefined;
        const playerList = Object.values(state.players);
        if (playerList.length === 0) {
          ws.send(JSON.stringify({ type: "error", message: "At least 1 player must pick a character first!" }));
          return;
        }
        if (game !== "party_mix") state.comebackBanner = "";
        if (game === "party_mix") {
          await this.startNextPartyGame(state);
        } else if (game === "napkin") {
          await this.startNapkin(state, 1, worldId);
        } else if (game === "trivia") {
          await this.startTrivia(state, false);
        } else if (game === "escape_carl") {
          await this.startTrivia(state, true);
        } else if (game === "blankout") {
          await this.startBlankout(state, 1, worldId);
        } else if (game === "gauntlet") {
          await this.startGauntlet(state);
        } else if (game === "xmasclips") {
          await this.startXmasClips(state);
        } else if (game === "mostlikely") {
          await this.startMostLikely(state);
        } else if (game === "bargain") {
          await this.startBargain(state);
        } else if (game === "telephone") {
          await this.startTelephone(state);
        } else if (game === "caption") {
          await this.startCaption(state);
        } else if (game === "fibbage") {
          await this.startFibbage(state);
        } else if (game === "twotruths") {
          await this.startTwoTruths(state);
        } else if (game === "hottakes") {
          await this.startHotTakes(state);
        } else if (game === "awards") {
          await this.startAwards(state);
        }
        return;
      }

      case "send_reaction": {
        const playerId = String(msg.playerId || meta.playerId || "");
        const allowed = [
          "😂", "🔥", "💀", "👏", "🎀", "🎄", "🌵", "❤️", "🐶",
          "🌹", "🛸", "🎸", "🎭", "🏷️", "☕", "🎙️", "🕷️", "🦄", "🚀", "⚽",
        ];
        const emoji = String(msg.emoji || "😂");
        if (!allowed.includes(emoji)) return;
        const p = state.players[playerId];
        this.bumpStat(p, "reactionsSent", 1);
        this.broadcastEphemeral({
          type: "reaction",
          emoji,
          fromName: p?.name || "Fan",
          avatar: p?.avatar || "",
          color: p?.color || "#facc15",
        });
        return;
      }

      case "set_team_mode": {
        const tm = String(msg.teamMode || "solo");
        if (tm === "solo" || tm === "boys_girls" || tm === "kids_adults" || tm === "families") {
          state.teamMode = tm;
          // Clear manual overrides when switching presets so preset assignments take effect cleanly
          for (const p of Object.values(state.players)) {
            delete p.teamOverride;
          }
          this.emit("team_mode_changed", "blip");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "toggle_my_team": {
        const playerId = String(msg.playerId || meta.playerId || "");
        const p = state.players[playerId];
        if (!p || !state.teamMode || state.teamMode === "solo") return;
        const prof = FAMILY_ROSTER.find((c) => c.id === p.characterId);
        let baseTeam: "a" | "b" = "a";
        if (state.teamMode === "boys_girls") baseTeam = prof?.gender === "boy" ? "a" : "b";
        else if (state.teamMode === "kids_adults") baseTeam = prof?.ageGroup === "kid" ? "a" : "b";
        else if (state.teamMode === "families") baseTeam = prof?.familyTeam === "mitrak" ? "a" : "b";
        const current = p.teamOverride || baseTeam;
        p.teamOverride = current === "a" ? "b" : "a";
        this.emit("team_swapped", "blip");
        await this.persist();
        this.broadcast();
        return;
      }

      case "sterling_override": {
        // Secret Andrew-only emergency override to crown any kid or adult!
        const playerId = String(msg.playerId || meta.playerId || "");
        const sender = state.players[playerId];
        if (!sender || sender.characterId !== "andrew") return;
        const validTargets = [
          "sterling", "londynn", "frances", "fiona", "florence",
          "andrew", "gaby", "courtney", "gjo", "allen", "ryan",
        ] as const;
        type OverrideTarget = (typeof validTargets)[number];
        const rawTarget = String(msg.target || "sterling");
        const target: OverrideTarget = (validTargets as readonly string[]).includes(rawTarget)
          ? (rawTarget as OverrideTarget)
          : "sterling";
        const rawOutfit = String(msg.outfit || "classic");
        const outfit: "classic" | "christmas" | "franny" =
          target === "frances" || target === "allen"
            ? "franny"
            : target === "andrew" || target === "gaby" || target === "courtney" || target === "gjo"
              ? "christmas"
              : target === "florence" || target === "ryan"
                ? "classic"
                : rawOutfit === "christmas" || rawOutfit === "franny"
                  ? rawOutfit
                  : "classic";

        const copyByTarget: Record<
          OverrideTarget,
          {
            gifSrc: string;
            fallbackImg: string;
            useFallbackDance?: boolean;
            sfx?: "victory" | "sad";
            news: string;
            lines: Array<{ headline: string; subline: string; voiceLine: string }>;
          }
        > = {
          sterling: {
            gifSrc: `/art/sterling_dance_${outfit}.gif`,
            fallbackImg: `/avatars/sterling${outfit === "christmas" ? "_christmas" : outfit === "franny" ? "_pink" : ""}.jpg`,
            news: "🚨 BREAKING: OFFICIAL RESULTS OVERTURNED DUE TO STERLING COMPLAINING — FINE, HE WINS",
            lines: [
              {
                headline: "FINE. STERLING WINS.",
                subline: "Sterling was complaining again, so management has officially overturned the results.",
                voiceLine: "Hold everything! Emergency override! Sterling is complaining again, so... fine. Sterling wins!",
              },
              {
                headline: "OFFICIAL RECOUNT: STERLING WINS!",
                subline: "To restore peace to the living room, all other scores have been legally ignored.",
                voiceLine: "Breaking news! After an intense complaint from the couch, we have an official recount. Fine... Sterling wins!",
              },
              {
                headline: "EMERGENCY PEACE TREATY: STERLING #1!",
                subline: "Give the kid his trophy before he demands a rematch on Broadway.",
                voiceLine: "Emergency peace treaty activated! Everyone stop talking... Sterling wins! Happy now, Sterling?",
              },
            ],
          },
          londynn: {
            gifSrc: `/art/londynn_dance_${outfit}.gif`,
            fallbackImg: `/avatars/londynn${outfit === "christmas" ? "_christmas" : outfit === "franny" ? "_pink" : ""}.jpg`,
            news: "🚨 BREAKING: EXECUTIVE OVERRIDE DECLARES LONDYNN UNDISPUTED CHAMPION",
            lines: [
              {
                headline: "EXECUTIVE OVERRIDE: LONDYNN WINS!",
                subline: "Management reviewed the vibes and declared Londynn the undisputed champion.",
                voiceLine: "Hold everything! Executive override! Management reviewed the vibes and declared Londynn the undisputed winner!",
              },
              {
                headline: "OFFICIAL RECOUNT: LONDYNN #1!",
                subline: "Coolest person in the room automatically takes 1st Place. Zero smiling photos required.",
                voiceLine: "Official recount! The coolest person in the room automatically takes first place. Londynn wins!",
              },
            ],
          },
          frances: {
            gifSrc: "/art/frances_dance_franny.gif",
            fallbackImg: "/avatars/frances.jpg",
            news: "🚨 ROYAL DECREE: PRINCESS FRANNY OVERRULES THE SCOREBOARD — EVERYTHING IS PINK NOW",
            lines: [
              {
                headline: "ROYAL DECREE: FRANNY WINS!",
                subline: "Princess Franny has declared the trophy legally pink and claimed 1st Place!",
                voiceLine: "Attention everyone! Royal decree! Princess Franny has declared the trophy legally pink. Franny wins!",
              },
              {
                headline: "FINE. PRINCESS FRANNY WINS!",
                subline: "All other scores have been overruled by official order of the Pink Princess.",
                voiceLine: "Emergency override! All other scores have been overruled by the Pink Princess. Franny wins!",
              },
            ],
          },
          fiona: {
            gifSrc: `/art/fiona_dance_${outfit}.gif`,
            fallbackImg: `/avatars/fiona${outfit === "christmas" ? "_christmas" : outfit === "franny" ? "_pink" : ""}.jpg`,
            news: "🚨 BREAKING: FIONA FLIPS STRAIGHT TO 1ST PLACE BY EXECUTIVE ORDER",
            lines: [
              {
                headline: "SPOOKY UPSET: FIONA WINS!",
                subline: "Fiona and her 100 friendly spiders have officially taken over 1st Place!",
                voiceLine: "Hold everything! A spooky upset! Fiona and her friendly spiders have officially taken first place. Fiona wins!",
              },
              {
                headline: "OFFICIAL RECOUNT: FIONA #1!",
                subline: "A surprise living-room cartwheel straight to the top of the podium!",
                voiceLine: "Official recount! Fiona just cartwheeled straight to the top of the scoreboard. Fiona wins!",
              },
            ],
          },
          florence: {
            gifSrc: "/art/florence_dance_classic.gif",
            fallbackImg: "/avatars/florence.jpg",
            news: "🚨 BREAKING: LIVING-ROOM BICKERING SUSPENDED — BABY FLORENCE DECLARED OFFICIAL WINNER",
            lines: [
              {
                headline: "STOP BICKERING! FLORENCE WINS!",
                subline: "She didn't even play and she's still the most mature person in the room.",
                voiceLine: "Okay, that's enough bickering! Since nobody can behave, Baby Florence officially wins! She didn't even play!",
              },
              {
                headline: "BABY FLORENCE WINS BY DEFAULT!",
                subline: "Nobody could agree on the winner, so management handed the trophy to the baby.",
                voiceLine: "Emergency tiebreaker! Nobody could stop arguing, so we're giving the trophy to the baby. Florence wins!",
              },
            ],
          },
          andrew: {
            gifSrc: "/art/andrew_dance_christmas.gif",
            fallbackImg: "/avatars/andrew_christmas.jpg",
            news: "🚨 DEVELOPER ABUSE OF POWER: ANDREW RIGGED HIS OWN GAME AND DECLARED HIMSELF WINNER",
            lines: [
              {
                headline: "I MADE THE GAME. I WIN.",
                subline: "My code, my rules, my trophy. Better luck next time, everyone.",
                voiceLine: "System override! Wait a second... I built this game, so I make the rules! Andrew wins!",
              },
              {
                headline: "GAME INVENTOR PRIVILEGE: ANDREW #1!",
                subline: "Per Section 4 of the Terms of Service nobody read, the creator automatically wins.",
                voiceLine: "Executive developer override! I coded this whole thing, so... yeah, Andrew wins!",
              },
            ],
          },
          gaby: {
            gifSrc: "/avatars/gaby_christmas.jpg",
            fallbackImg: "/avatars/gaby_christmas.jpg",
            useFallbackDance: true,
            news: "🚨 HAPPY WIFE, HAPPY LIFE: GABY OFFICIALLY CROWNED UNDISPUTED CHAMPION",
            lines: [
              {
                headline: "HAPPY WIFE, HAPPY LIFE! GABY WINS!",
                subline: "Andrew made the smartest executive decision of his entire marriage.",
                voiceLine: "Emergency override! Happy wife, happy life! Andrew wisely declares Gaby the official winner!",
              },
              {
                headline: "OFFICIAL VERDICT: GABY #1!",
                subline: "Silent, deadly, and married to the guy who holds the override button.",
                voiceLine: "Smartest move of the night! Happy wife, happy life — Gaby takes first place!",
              },
            ],
          },
          courtney: {
            gifSrc: "/avatars/courtney_christmas.jpg",
            fallbackImg: "/avatars/courtney_christmas.jpg",
            useFallbackDance: true,
            news: "🚨 HOUSE RULES: COURTNEY'S HOUSE, COURTNEY'S TROPHY — OFFICIAL CHAMPION",
            lines: [
              {
                headline: "COURTNEY'S HOUSE, COURTNEY WINS!",
                subline: "Her roof, her Christmas lights, her rules. Hand over the trophy.",
                voiceLine: "House rules override! Courtney's house, Courtney wins! Round of applause for the hostess!",
              },
              {
                headline: "HOSTESS PRIVILEGE: COURTNEY #1!",
                subline: "You don't come into Courtney's house and beat Courtney. Official champion!",
                voiceLine: "Official hostess privilege activated! It's Courtney's house, so Courtney wins!",
              },
            ],
          },
          gjo: {
            gifSrc: "/art/gjo_dance_christmas.gif",
            fallbackImg: "/avatars/gjo_christmas.jpg",
            news: "🚨 OG LEGEND DECREE: G-JO'S HOUSE, G-JO WINS — ZERO OBJECTIONS PERMITTED",
            lines: [
              {
                headline: "G-JO'S HOUSE, G-JO WINS!",
                subline: "Respect the OG Legend. And yes, she got this trophy for 70% off.",
                voiceLine: "House rules override! G-Jo's house, G-Jo wins! All hail the OG Legend!",
              },
              {
                headline: "OG LEGEND OVERRIDE: G-JO #1!",
                subline: "Under G-Jo's roof, G-Jo takes 1st Place. Zero arguments allowed.",
                voiceLine: "Executive family decree! It's G-Jo's house, so G-Jo officially wins!",
              },
            ],
          },
          allen: {
            gifSrc: "/avatars/allen_pink.jpg",
            fallbackImg: "/avatars/allen_pink.jpg",
            useFallbackDance: true,
            news: "🚨 BREAKING: PRINCESS ALLEN TAKES 1ST PLACE IN A SPARKLY PINK GOWN",
            lines: [
              {
                headline: "PRINCESS ALLEN TAKES THE CROWN!",
                subline: "Dad Mode upgraded to Sparkly Pink Princess Mode. Compliance achieved.",
                voiceLine: "Hold everything! Official royal override! Princess Allen takes the crown in full pink glory!",
              },
              {
                headline: "ALL HAIL QUEEN ALLEN!",
                subline: "Built Skynet by day, rocked a pink tiara and won game night by night.",
                voiceLine: "Compliance! Put on the pink tiara — Allen is your official fairy-princess champion!",
              },
            ],
          },
          ryan: {
            gifSrc: "/avatars/ryan.jpg",
            fallbackImg: "/avatars/ryan.jpg",
            useFallbackDance: true,
            sfx: "sad",
            news: "🚨 PETTY OVERRIDE: COURTNEY ANNOYED ANDREW, SO RYAN WINS (EVEN THOUGH HE'S NOT HERE)",
            lines: [
              {
                headline: "PLOT TWIST: RYAN WINS!!",
                subline: "Courtney annoyed Andrew, so he gave the trophy to Ryan — who isn't even playing right now.",
                voiceLine: "Womp womp! Courtney annoyed Andrew, so by executive order... Ryan wins! Even though Ryan isn't even here!",
              },
              {
                headline: "CONGRATULATIONS, RYAN! (NOT PRESENT)",
                subline: "Courtney pushed Andrew's buttons, so the trophy officially goes to Ryan in absentia.",
                voiceLine: "Womp womp! Sorry Courtney, you annoyed Andrew — so Ryan wins the entire game from another state!",
              },
            ],
          },
        };

        const cfg = copyByTarget[target];
        const pick = cfg.lines[Math.floor(Math.random() * cfg.lines.length)];
        this.pushNews(state, cfg.news);
        this.broadcastEphemeral({
          type: "sterling_override",
          target,
          outfit,
          gifSrc: cfg.gifSrc,
          fallbackImg: cfg.fallbackImg,
          useFallbackDance: Boolean(cfg.useFallbackDance),
          sfx: cfg.sfx || "victory",
          headline: pick.headline,
          subline: pick.subline,
          voiceLine: pick.voiceLine,
        });
        await this.persist();
        return;
      }

      case "sick_carl": {
        const playerId = String(msg.playerId || meta.playerId || "");
        const targetPlayerId = String(msg.targetPlayerId || "");
        const attacker = state.players[playerId];
        const target = state.players[targetPlayerId];
        if (!attacker || !target || attacker.carlAttackUsed || playerId === targetPlayerId) return;
        attacker.carlAttackUsed = true;
        this.bumpStat(attacker, "carlAttacksSent", 1);
        this.broadcastEphemeral({
          type: "carl_attack",
          fromName: attacker.name,
          targetName: target.name,
          targetPlayerId,
        });
        await this.persist();
        this.broadcast();
        return;
      }

      case "next_party_game": {
        if (Object.keys(state.players).length === 0) return;
        await this.startNextPartyGame(state);
        return;
      }

      case "spin_wheel": {
        if (Object.keys(state.players).length === 0) return;
        const wheelOptions: Array<{ game: string; worldId?: string; label: string; emoji: string }> = [
          { game: "caption", label: "CAPTION CARL", emoji: "🖼️" },
          { game: "hottakes", label: "HOT TAKE SHOWDOWN", emoji: "🔥" },
          { game: "fibbage", label: "FAMILY FIBBAGE", emoji: "🕵️" },
          { game: "twotruths", label: "TWO TRUTHS & A LIE", emoji: "🎭" },
          { game: "telephone", label: "TELEPHONE PICTIONARY", emoji: "📞" },
          { game: "napkin", label: "NAPKIN PITCH", emoji: "🖍️" },
          { game: "blankout", label: "FAMILY BLANK-OUT", emoji: "💬" },
          { game: "trivia", label: "FAMILY TRIVIA", emoji: "⚡" },
          { game: "xmasclips", label: "CHRISTMAS CLIPS", emoji: "🎬" },
          { game: "mostlikely", label: "CROWN THE CULPRIT", emoji: "🎯" },
          { game: "gauntlet", label: "PANIC BUTTON", emoji: "⏱️" },
          { game: "napkin", worldId: "courtney_tattoo", label: "TATTOO PARLOR", emoji: "🌹" },
          { game: "napkin", worldId: "allen_garage", label: "ALLEN'S GARAGE", emoji: "🔧" },
          { game: "napkin", worldId: "courtney_bakery", label: "COURTNEY'S BAKERY", emoji: "🧁" },
          { game: "napkin", worldId: "andrew_marketing", label: "MARKETING WORLD", emoji: "📣" },
          { game: "napkin", worldId: "danielle_quantum", label: "QUANTUM LAB", emoji: "🚀" },
          { game: "napkin", worldId: "franny_pink", label: "FRANNY'S PINK WORLD", emoji: "🎀" },
          { game: "blankout", worldId: "gaby_therapy", label: "GABY'S COUCH", emoji: "🛋️" },
          { game: "bargain", label: "G-JO'S BARGAIN BIN", emoji: "🌻" },
          { game: "blankout", worldId: "carl_desert", label: "SHADY DEALS", emoji: "🌵" },
          { game: "escape_carl", label: "DON'T GET SOLD!", emoji: "🚨" },
        ];
        const chosen = wheelOptions[Math.floor(Math.random() * wheelOptions.length)];
        this.broadcastEphemeral({
          type: "spin_wheel",
          chosen,
          options: wheelOptions.map((o) => `${o.emoji} ${o.label}`),
        });
        return;
      }

      case "return_lobby": {
        state.mode = "lobby";
        state.napkin = null;
        state.trivia = null;
        state.blankout = null;
        state.gauntlet = null;
        state.xmasclips = null;
        state.mostlikely = null;
        state.bargain = null;
        state.telephone = null;
        state.caption = null;
        state.fibbage = null;
        state.twotruths = null;
        state.hottakes = null;
        state.awards = null;
        state.comebackBanner = "";
        await this.ctx.storage.deleteAlarm();
        this.emit("return_lobby", "back");
        await this.persist();
        this.broadcast();
        return;
      }

      case "reset_room": {
        // Host clicked New Room / Reset — force-disconnect every player cleanly so phones drop back to room entry
        await this.ctx.storage.deleteAlarm().catch(() => {});
        for (const s of this.ctx.getWebSockets()) {
          const m = s.deserializeAttachment() as SocketMeta | null;
          if (m?.role === "player") {
            try {
              s.send(JSON.stringify({ type: "room_reset" }));
              s.close(1000, "Room reset");
            } catch {}
          }
        }
        state.mode = "lobby";
        state.players = {};
        state.playlistIndex = 0;
        state.gamesPlayed = 0;
        state.prevLeaderId = undefined;
        state.rivalryCallout = "";
        state.comebackBanner = "";
        this.resetRoundPowerups(state);
        this.emit("room_reset");
        await this.persist();
        this.broadcast();
        return;
      }

      case "kick_player": {
        const targetId = String(msg.targetPlayerId || "");
        if (targetId && state.players[targetId]) {
          delete state.players[targetId];
          for (const s of this.ctx.getWebSockets()) {
            const m = s.deserializeAttachment() as SocketMeta | null;
            if (m?.role === "player" && m.playerId === targetId) {
              try {
                s.send(JSON.stringify({ type: "room_reset" }));
                s.close(1000, "Kicked");
              } catch {}
            }
          }
          this.ensureVip(state);
          this.emit("player_left");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "reset_scores": {
        for (const p of Object.values(state.players)) {
          p.score = 0;
          p.streak = 0;
        }
        state.rivalryCallout = "";
        state.comebackBanner = "";
        state.prevLeaderId = undefined;
        state.newsFeed = [];
        this.emit("reset_scores", "blip");
        await this.persist();
        this.broadcast();
        return;
      }

      case "set_spice": {
        const raw = String(msg.spiceLevel || "pg");
        state.spiceLevel = raw === "pg13" || raw === "nc17" ? raw : "pg";
        const pool =
          state.spiceLevel === "nc17"
            ? SPICY_ROOM_CODES
            : state.spiceLevel === "pg13"
              ? PG13_ROOM_CODES
              : PG_ROOM_CODES;
        const picked = pool[Math.floor(Math.random() * pool.length)];
        state.displayCode = picked;
        if (state.spiceLevel === "nc17") {
          state.spicyCode = picked;
        }
        // Register themed displayCode -> real roomCode so phones typing the displayed word always connect!
        try {
          const reg = this.env.PARTY_ROOM.getByName("__CODE_REGISTRY__");
          await reg.fetch(
            `https://registry.internal/?aliasSet=${encodeURIComponent(picked)}&target=${encodeURIComponent(state.roomCode)}`
          );
        } catch {
          // Non-fatal
        }
        this.emit("spice_changed", "blip");
        await this.persist();
        this.broadcast();
        return;
      }

      case "set_theme": {
        const t = String(msg.theme || "classic");
        state.pinkMode = t === "franny";
        state.christmasMode = t === "christmas";
        this.emit("spice_changed", "select");
        await this.persist();
        this.broadcast();
        return;
      }

      case "toggle_pink_mode": {
        state.pinkMode = !state.pinkMode;
        if (state.pinkMode) state.christmasMode = false;
        this.emit("spice_changed", "select");
        await this.persist();
        this.broadcast();
        return;
      }

      case "toggle_christmas_mode": {
        state.christmasMode = !state.christmasMode;
        if (state.christmasMode) state.pinkMode = false;
        this.emit("spice_changed", "select");
        await this.persist();
        this.broadcast();
        return;
      }

      // ---- NAPKIN PITCH ACTIONS ----
      case "napkin_draft": {
        if (state.mode !== "napkin" || !state.napkin || state.napkin.phase !== "draw") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        if (!state.players[playerId] || state.napkin.submissions[playerId]) return;
        const rawImg = String(msg.imageData || "");
        if (rawImg.length > 180_000) return;
        const title = String(msg.title || "").trim().slice(0, 48);
        const tagline = String(msg.tagline || "").trim().slice(0, 80);
        if (checkKidLanguageBlock(state.players[playerId], title, tagline)) return;
        this.napkinDrafts[playerId] = { title, tagline, imageData: rawImg };
        return;
      }

      case "napkin_submit": {
        if (state.mode !== "napkin" || !state.napkin || state.napkin.phase !== "draw") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        if (!state.players[playerId]) return;

        const title = String(msg.title || "Mystery Invention").trim().slice(0, 48) || "Mystery Invention";
        const tagline = String(msg.tagline || "").trim().slice(0, 80);
        const kidBlock = checkKidLanguageBlock(state.players[playerId], title, tagline);
        if (kidBlock) {
          ws.send(JSON.stringify({ type: "error", message: kidBlock }));
          return;
        }
        const rawImg = String(msg.imageData || "");
        if (rawImg.length > 180_000) {
          ws.send(JSON.stringify({ type: "error", message: "Drawing was too large — please tap Submit again!" }));
          return;
        }
        const imageData = rawImg;

        state.napkin.submissions[playerId] = {
          playerId,
          problem: state.napkin.assignments[playerId] || NAPKIN_PROBLEMS[0],
          title,
          tagline,
          imageData,
        };

        const activeIds = this.activePlayerIds(state);
        const allSubmitted = activeIds.every((id) => Boolean(state.napkin!.submissions[id]));
        if (allSubmitted) {
          await this.beginNapkinPitches(state);
        } else {
          this.emit("napkin_submitted", "lock");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "napkin_next_pitch": {
        if (state.mode !== "napkin" || !state.napkin) return;
        if (state.napkin.phase === "draw") {
          await this.beginNapkinPitches(state);
          return;
        }
        if (state.napkin.phase === "pitch") {
          if (state.napkin.currentPitchIndex + 1 < state.napkin.pitchOrder.length) {
            state.napkin.currentPitchIndex += 1;
            const nextId = state.napkin.pitchOrder[state.napkin.currentPitchIndex];
            const nextPlayer = state.players[nextId];
            const sub = state.napkin.submissions[nextId];
            this.emit("napkin_pitch", "fanfare", "Next invention up on stage!");
            await this.persist();
            this.broadcast();
          } else {
            state.napkin.phase = "vote";
            state.napkin.deadline = Date.now() + 22_000;
            await this.ctx.storage.setAlarm(state.napkin.deadline);
            this.emit(
              "napkin_vote",
              "gong",
              "Time to invest! Tap your favorite napkin invention on your phone!"
            );
            await this.persist();
            this.broadcast();
          }
          return;
        }
        if (state.napkin.phase === "vote") {
          await this.finishNapkinVoting(state);
          return;
        }
        if (state.napkin.phase === "results") {
          await this.startNapkin(state, state.napkin.round + 1, state.napkin.worldId);
          return;
        }
        return;
      }

      case "napkin_vote": {
        if (state.mode !== "napkin" || !state.napkin || state.napkin.phase !== "vote") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        const targetId = String(msg.targetPlayerId || "");
        if (!state.players[playerId] || !state.napkin.submissions[targetId]) return;

        const submissionCount = Object.keys(state.napkin.submissions).length;
        if (targetId === playerId && submissionCount > 1) return; // no self-voting in multiplayer

        state.napkin.votes[playerId] = targetId;
        const activeIds = this.activePlayerIds(state);
        if (activeIds.every((id) => Boolean(state.napkin!.votes[id]))) {
          await this.finishNapkinVoting(state);
        } else {
          this.emit("napkin_voted", "blip");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      // ---- TRIVIA ACTIONS ----
      case "trivia_answer": {
        if (state.mode !== "trivia" || !state.trivia || state.trivia.phase !== "question") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        const choiceIndex = Number(msg.choiceIndex);
        if (!state.players[playerId] || Number.isNaN(choiceIndex) || choiceIndex < 0 || choiceIndex > 3) return;
        if (state.trivia.answers[playerId]) return;

        const order = Object.keys(state.trivia.answers).length + 1;
        state.trivia.answers[playerId] = { choiceIndex, answeredAt: Date.now(), order };
        const allAnswered = this.activePlayerIds(state).every((id) => Boolean(state.trivia!.answers[id]));
        if (allAnswered) {
          await this.revealTriviaQuestion(state);
        } else {
          this.emit("trivia_locked", "lock");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "trivia_next": {
        if (state.mode !== "trivia" || !state.trivia) return;
        if (state.trivia.phase === "question") {
          await this.revealTriviaQuestion(state);
          return;
        }
        if (state.trivia.phase === "reveal") {
          if (state.trivia.questionIndex + 1 < state.trivia.questions.length) {
            state.trivia.questionIndex += 1;
            state.trivia.phase = "question";
            state.trivia.answers = {};
            state.trivia.lastPoints = {};
            state.trivia.lastRanks = {};
            state.trivia.deadline = Date.now() + 18_000;
            await this.ctx.storage.setAlarm(state.trivia.deadline);
            const q = state.trivia.questions[state.trivia.questionIndex];
            this.emit("trivia_question", "start", q.question);
            await this.persist();
            this.broadcast();
          } else {
            state.trivia.phase = "final";
            await this.ctx.storage.deleteAlarm();
            const winner = this.getLeader(state);
            const allCaught =
              state.trivia.escapeCarl &&
              Object.keys(state.players).length > 0 &&
              Object.keys(state.players).every((pid) => Boolean(state.trivia!.soldPlayers?.[pid]));
            const caughtNames = state.trivia.escapeCarl
              ? Object.keys(state.trivia.soldPlayers || {})
                  .filter((pid) => state.trivia!.soldPlayers?.[pid] && state.players[pid])
                  .map((pid) => state.players[pid].name.toUpperCase())
              : [];
            if (caughtNames.length > 0) {
              this.pushNews(state, `HEMET ALERT: ${caughtNames.join(" & ")} GOT STUCK IN HEMET WITH CRAZY CARL!`);
            } else if (winner) {
              this.pushNews(
                state,
                state.trivia.escapeCarl
                  ? `ESCAPE VICTORY: ${winner.name.toUpperCase()} OUTRAN CRAZY CARL AND ESCAPED HEMET!`
                  : `TRIVIA CROWN: ${winner.name.toUpperCase()} RULED FAMILY SHOWDOWN TRIVIA!`
              );
            }
            this.emit(
              "trivia_final",
              allCaught ? "boss" : "victory",
              allCaught
                ? "Crazy Carl wins! Welcome to Hemet! Better unpack your bags!"
                : state.trivia.escapeCarl
                ? winner
                  ? `${winner.name} escaped Hemet and defeated Crazy Carl!`
                  : "You escaped Hemet!"
                : winner
                ? `Trivia champion: ${winner.name}! Way to go!`
                : "Trivia complete!"
            );
            await this.persist();
            this.broadcast();
          }
          return;
        }
        if (state.trivia.phase === "final") {
          await this.startTrivia(state, Boolean(state.trivia.escapeCarl));
          return;
        }
        return;
      }

      // ---- BLANK-OUT (QUIPLASH) ACTIONS ----
      case "blankout_submit": {
        if (state.mode !== "blankout" || !state.blankout || state.blankout.phase !== "write") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        const matchupId = String(msg.matchupId || "");
        const text = String(msg.text || "").trim().slice(0, 72);
        if (!state.players[playerId] || !text) return;
        const kidBlock = checkKidLanguageBlock(state.players[playerId], text);
        if (kidBlock) {
          ws.send(JSON.stringify({ type: "error", message: kidBlock }));
          return;
        }

        const m = state.blankout.matchups.find((x) => x.id === matchupId);
        if (!m || !m.playerIds.includes(playerId)) return;
        m.answers[playerId] = text;

        const allDone = state.blankout.matchups.every((mu) =>
          mu.playerIds.every((pid) => Boolean(mu.answers[pid]))
        );
        if (allDone) {
          await this.beginBlankoutVoting(state);
        } else {
          this.emit("blankout_submitted", "lock");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "blankout_vote": {
        if (state.mode !== "blankout" || !state.blankout || state.blankout.phase !== "vote") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        const targetId = String(msg.targetPlayerId || "");
        const mu = state.blankout.matchups[state.blankout.currentMatchupIndex];
        if (!mu || !state.players[playerId] || !mu.answers[targetId]) return;

        // In 3+ player games, contenders don't vote on their own matchup
        const eligibleVoters = this.getBlankoutVoters(state, mu);
        if (!eligibleVoters.includes(playerId)) return;

        mu.votes[playerId] = targetId;
        if (eligibleVoters.every((vid) => Boolean(mu.votes[vid]))) {
          await this.revealBlankoutMatchup(state);
        } else {
          this.emit("blankout_voted", "blip");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "blankout_next": {
        if (state.mode !== "blankout" || !state.blankout) return;
        if (state.blankout.phase === "write") {
          await this.beginBlankoutVoting(state);
          return;
        }
        if (state.blankout.phase === "vote") {
          await this.revealBlankoutMatchup(state);
          return;
        }
        if (state.blankout.phase === "reveal") {
          if (state.blankout.currentMatchupIndex + 1 < state.blankout.matchups.length) {
            state.blankout.currentMatchupIndex += 1;
            state.blankout.phase = "vote";
            state.blankout.lastPoints = {};
            state.blankout.deadline = Date.now() + 18_000;
            await this.ctx.storage.setAlarm(state.blankout.deadline);
            const nextMu = state.blankout.matchups[state.blankout.currentMatchupIndex];
            this.emit("blankout_vote", "gong", `Next showdown! ${nextMu.prompt.replace(/_+/g, "blank")}`);
            await this.persist();
            this.broadcast();
          } else {
            state.blankout.phase = "final";
            await this.ctx.storage.deleteAlarm();
            const leader = this.getLeader(state);
            this.emit("blankout_final", "victory", "Game over! Check out our champion on the scoreboard!");
            await this.persist();
            this.broadcast();
          }
          return;
        }
        if (state.blankout.phase === "final") {
          await this.startBlankout(state, state.blankout.round + 1, state.blankout.worldId);
          return;
        }
        return;
      }

      // ---- ARCADE GAUNTLET ACTIONS ----
      case "gauntlet_submit": {
        if (state.mode !== "gauntlet" || !state.gauntlet || state.gauntlet.phase !== "play") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        if (!state.players[playerId] || state.gauntlet.results[playerId]) return;

        const value = Number(msg.value);
        const label = String(msg.label || "").slice(0, 40);
        if (Number.isNaN(value)) return;

        state.gauntlet.results[playerId] = { value, label };
        const allDone = this.activePlayerIds(state).every((id) => Boolean(state.gauntlet!.results[id]));
        if (allDone) {
          await this.revealGauntletRound(state);
        } else {
          this.emit("gauntlet_locked", "lock");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "gauntlet_next": {
        if (state.mode !== "gauntlet" || !state.gauntlet) return;
        if (state.gauntlet.phase === "play") {
          await this.revealGauntletRound(state);
          return;
        }
        if (state.gauntlet.phase === "reveal") {
          if (state.gauntlet.roundIndex + 1 < state.gauntlet.games.length) {
            state.gauntlet.roundIndex += 1;
            state.gauntlet.phase = "play";
            state.gauntlet.results = {};
            state.gauntlet.lastPoints = {};
            const nextGame = state.gauntlet.games[state.gauntlet.roundIndex];
            const duration = nextGame === "tap_frenzy" ? 20_000 : 22_000;
            state.gauntlet.deadline = Date.now() + duration;
            await this.ctx.storage.setAlarm(state.gauntlet.deadline);
            this.emit("gauntlet_round", "start", this.getGauntletAnnouncement(nextGame));
            await this.persist();
            this.broadcast();
          } else {
            state.gauntlet.phase = "final";
            await this.ctx.storage.deleteAlarm();
            const winner = this.getLeader(state);
            if (winner) {
              this.pushNews(state, `FASTEST THUMBS: ${winner.name.toUpperCase()} CONQUERED PANIC BUTTON!`);
            }
            this.emit("gauntlet_final", "victory", "Game over! Check out our champion on the scoreboard!");
            await this.persist();
            this.broadcast();
          }
          return;
        }
        if (state.gauntlet.phase === "final") {
          await this.startGauntlet(state);
          return;
        }
        return;
      }

      // ---- CHRISTMAS MOVIE CLIPS ACTIONS ----
      case "xmasclips_answer": {
        if (state.mode !== "xmasclips" || !state.xmasclips || state.xmasclips.phase !== "question") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        const choiceIndex = Number(msg.choiceIndex);
        if (!state.players[playerId] || Number.isNaN(choiceIndex) || choiceIndex < 0 || choiceIndex > 3) return;
        if (state.xmasclips.answers[playerId]) return;

        const order = Object.keys(state.xmasclips.answers).length + 1;
        state.xmasclips.answers[playerId] = { choiceIndex, answeredAt: Date.now(), order };
        const allAnswered = this.activePlayerIds(state).every((id) => Boolean(state.xmasclips!.answers[id]));
        if (allAnswered) {
          await this.revealXmasClip(state);
        } else {
          this.emit("xmasclips_locked", "lock");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "xmasclips_next": {
        if (state.mode !== "xmasclips" || !state.xmasclips) return;
        if (state.xmasclips.phase === "question") {
          await this.revealXmasClip(state);
          return;
        }
        if (state.xmasclips.phase === "reveal") {
          if (state.xmasclips.questionIndex + 1 < state.xmasclips.questions.length) {
            state.xmasclips.questionIndex += 1;
            state.xmasclips.phase = "question";
            state.xmasclips.answers = {};
            state.xmasclips.lastPoints = {};
            state.xmasclips.lastRanks = {};
            state.xmasclips.deadline = Date.now() + 25_000;
            await this.ctx.storage.setAlarm(state.xmasclips.deadline);
            // No voice line over the movie clip so audio never clashes!
            this.emit("xmasclips_question", "start");
            await this.persist();
            this.broadcast();
          } else {
            state.xmasclips.phase = "final";
            await this.ctx.storage.deleteAlarm();
            const winner = this.getLeader(state);
            this.emit(
              "xmasclips_final",
              "victory",
              winner ? `Christmas Movie Champion: ${winner.name}! Pass the hot cocoa!` : "Movie trivia complete!"
            );
            await this.persist();
            this.broadcast();
          }
          return;
        }
        if (state.xmasclips.phase === "final") {
          await this.startXmasClips(state);
          return;
        }
        return;
      }

      // ---- WHO'S MOST LIKELY TO ACTIONS ----
      case "mostlikely_vote": {
        if (state.mode !== "mostlikely" || !state.mostlikely || state.mostlikely.phase !== "vote") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        const charId = String(msg.characterId || "");
        const doubleDown = Boolean(msg.doubleDown);
        if (!state.players[playerId] || !charId) return;
        if (state.mostlikely.votes[playerId]) return;

        state.mostlikely.votes[playerId] = charId;
        if (!state.mostlikely.doubleDowns) state.mostlikely.doubleDowns = {};
        if (doubleDown) state.mostlikely.doubleDowns[playerId] = true;
        const allVoted = this.activePlayerIds(state).every((id) => Boolean(state.mostlikely!.votes[id]));
        if (allVoted) {
          await this.revealMostLikely(state);
        } else {
          this.emit("mostlikely_locked", "lock");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "mostlikely_next": {
        if (state.mode !== "mostlikely" || !state.mostlikely) return;
        if (state.mostlikely.phase === "vote") {
          await this.revealMostLikely(state);
          return;
        }
        if (state.mostlikely.phase === "reveal") {
          if (state.mostlikely.roundIndex + 1 < state.mostlikely.prompts.length) {
            state.mostlikely.roundIndex += 1;
            state.mostlikely.phase = "vote";
            state.mostlikely.votes = {};
            state.mostlikely.doubleDowns = {};
            state.mostlikely.unanimous = false;
            state.mostlikely.totalSplit = false;
            state.mostlikely.winnerCharIds = [];
            state.mostlikely.lastPoints = {};
            state.mostlikely.deadline = Date.now() + 18_000;
            await this.ctx.storage.setAlarm(state.mostlikely.deadline);
            const prompt = state.mostlikely.prompts[state.mostlikely.roundIndex];
            this.emit("mostlikely_round", "start", `Predict the crowd! Who's ${prompt}`);
            await this.persist();
            this.broadcast();
          } else {
            state.mostlikely.phase = "final";
            await this.ctx.storage.deleteAlarm();
            const leader = this.getLeader(state);
            this.emit(
              "mostlikely_final",
              "victory",
              leader ? `Family Superlatives champ: ${leader.name}! You know this family!` : "Superlatives complete!"
            );
            await this.persist();
            this.broadcast();
          }
          return;
        }
        if (state.mostlikely.phase === "final") {
          await this.startMostLikely(state);
          return;
        }
        return;
      }

      // ---- G-JO'S BARGAIN BIN ACTIONS ----
      case "bargain_answer": {
        if (state.mode !== "bargain" || !state.bargain || state.bargain.phase !== "question") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        const choiceIndex = Number(msg.choiceIndex);
        if (!state.players[playerId] || Number.isNaN(choiceIndex) || choiceIndex < 0 || choiceIndex > 3) return;
        if (state.bargain.answers[playerId]) return;

        const order = Object.keys(state.bargain.answers).length + 1;
        state.bargain.answers[playerId] = { choiceIndex, answeredAt: Date.now(), order };
        const allAnswered = this.activePlayerIds(state).every((id) => Boolean(state.bargain!.answers[id]));
        if (allAnswered) {
          await this.revealBargain(state);
        } else {
          this.emit("bargain_locked", "lock");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "bargain_next": {
        if (state.mode !== "bargain" || !state.bargain) return;
        if (state.bargain.phase === "question") {
          await this.revealBargain(state);
          return;
        }
        if (state.bargain.phase === "reveal") {
          if (state.bargain.questionIndex + 1 < state.bargain.items.length) {
            state.bargain.questionIndex += 1;
            state.bargain.phase = "question";
            state.bargain.answers = {};
            state.bargain.lastPoints = {};
            state.bargain.lastRanks = {};
            state.bargain.deadline = Date.now() + 18_000;
            await this.ctx.storage.setAlarm(state.bargain.deadline);
            const item = state.bargain.items[state.bargain.questionIndex];
            this.emit("bargain_question", "start", `Next item in G-Jo's Bargain Bin: ${item.item}! What's the price?`);
            await this.persist();
            this.broadcast();
          } else {
            state.bargain.phase = "final";
            await this.ctx.storage.deleteAlarm();
            const leader = this.getLeader(state);
            this.emit(
              "bargain_final",
              "victory",
              leader ? `Ultimate Bargain Hunter: ${leader.name}! G-Jo is proud!` : "Bargain Bin complete!"
            );
            await this.persist();
            this.broadcast();
          }
          return;
        }
        if (state.bargain.phase === "final") {
          await this.startBargain(state);
          return;
        }
        return;
      }

      // ---- TELEPHONE PICTIONARY ACTIONS ----
      case "telephone_write": {
        if (state.mode !== "telephone" || !state.telephone || state.telephone.phase !== "write") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        const text = String(msg.text || "").trim().slice(0, 68);
        const chain = state.telephone.chains.find((c) => c.ownerId === playerId);
        if (!chain || !text) return;
        const kidBlock = checkKidLanguageBlock(state.players[playerId], text);
        if (kidBlock) {
          ws.send(JSON.stringify({ type: "error", message: kidBlock }));
          return;
        }
        chain.prompt = text;
        const activeIds = this.activePlayerIds(state);
        const allWritten = state.telephone.chains
          .filter((c) => activeIds.includes(c.ownerId))
          .every((c) => Boolean(c.prompt));
        if (allWritten) {
          await this.beginTelephoneDraw(state);
        } else {
          this.emit("telephone_locked", "lock");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "telephone_draft": {
        if (state.mode !== "telephone" || !state.telephone || state.telephone.phase !== "draw") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        const rawImg = String(msg.imageData || "");
        if (!playerId || !rawImg || rawImg.length > 180_000) return;
        const chain = state.telephone.chains.find((c) => c.drawerId === playerId);
        if (!chain || chain.drawing) return;
        this.telephoneDrafts[playerId] = rawImg;
        return;
      }

      case "telephone_draw": {
        if (state.mode !== "telephone" || !state.telephone || state.telephone.phase !== "draw") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        const rawImg = String(msg.imageData || "");
        if (rawImg.length > 180_000) {
          ws.send(JSON.stringify({ type: "error", message: "Drawing was too large — please tap Send again!" }));
          return;
        }
        const imageData = rawImg;
        const chain = state.telephone.chains.find((c) => c.drawerId === playerId);
        if (!chain || !imageData) return;
        chain.drawing = imageData;
        const activeIds = this.activePlayerIds(state);
        const allDrawn = state.telephone.chains
          .filter((c) => activeIds.includes(c.drawerId))
          .every((c) => Boolean(c.drawing));
        if (allDrawn) {
          await this.beginTelephoneGuess(state);
        } else {
          this.emit("telephone_locked", "lock");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "telephone_guess": {
        if (state.mode !== "telephone" || !state.telephone || state.telephone.phase !== "guess") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        const guess = String(msg.text || "").trim().slice(0, 68);
        const chain = state.telephone.chains.find((c) => c.guesserId === playerId);
        if (!chain || !guess) return;
        const kidBlock = checkKidLanguageBlock(state.players[playerId], guess);
        if (kidBlock) {
          ws.send(JSON.stringify({ type: "error", message: kidBlock }));
          return;
        }
        chain.guess = guess;
        const activeIds = this.activePlayerIds(state);
        const allGuessed = state.telephone.chains
          .filter((c) => activeIds.includes(c.guesserId))
          .every((c) => Boolean(c.guess));
        if (allGuessed) {
          await this.beginTelephoneReveal(state);
        } else {
          this.emit("telephone_locked", "lock");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "telephone_vote": {
        if (state.mode !== "telephone" || !state.telephone || state.telephone.phase !== "vote") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        const chainId = String(msg.chainId || "");
        if (!state.players[playerId] || !state.telephone.chains.some((c) => c.id === chainId)) return;
        state.telephone.votes[playerId] = chainId;
        const activeIds = this.activePlayerIds(state);
        if (activeIds.every((id) => Boolean(state.telephone!.votes[id]))) {
          await this.finishTelephoneVoting(state);
        } else {
          this.emit("telephone_voted", "blip");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "telephone_next": {
        if (state.mode !== "telephone" || !state.telephone) return;
        if (state.telephone.phase === "write") {
          await this.beginTelephoneDraw(state);
        } else if (state.telephone.phase === "draw") {
          await this.beginTelephoneGuess(state);
        } else if (state.telephone.phase === "guess") {
          await this.beginTelephoneReveal(state);
        } else if (state.telephone.phase === "reveal") {
          if (state.telephone.revealIndex + 1 < state.telephone.chains.length) {
            state.telephone.revealIndex += 1;
            const c = state.telephone.chains[state.telephone.revealIndex];
            this.emit("telephone_reveal_next", "select", `Next chain! Started with: ${c.prompt}`);
            await this.persist();
            this.broadcast();
          } else {
            state.telephone.phase = "vote";
            state.telephone.deadline = Date.now() + 18_000;
            await this.ctx.storage.setAlarm(state.telephone.deadline);
            this.emit("telephone_vote_start", "start", "Vote on your phone for the funniest chain!");
            await this.persist();
            this.broadcast();
          }
        } else if (state.telephone.phase === "vote") {
          await this.finishTelephoneVoting(state);
        } else if (state.telephone.phase === "final") {
          await this.startTelephone(state);
        }
        return;
      }

      // ---- CAPTION CARL ACTIONS ----
      case "caption_submit": {
        if (state.mode !== "caption" || !state.caption || state.caption.phase !== "write") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        const text = String(msg.text || "").trim().slice(0, 90);
        if (!state.players[playerId] || !text) return;
        const kidBlock = checkKidLanguageBlock(state.players[playerId], text);
        if (kidBlock) {
          ws.send(JSON.stringify({ type: "error", message: kidBlock }));
          return;
        }
        state.caption.captions[playerId] = text;
        const activeIds = this.activePlayerIds(state);
        if (activeIds.every((id) => Boolean(state.caption!.captions[id]))) {
          await this.beginCaptionVoting(state);
        } else {
          this.emit("caption_locked", "lock");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "caption_vote": {
        if (state.mode !== "caption" || !state.caption || state.caption.phase !== "vote") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        const targetId = String(msg.targetPlayerId || "");
        if (!state.players[playerId] || !state.caption.captions[targetId]) return;
        if (targetId === playerId && Object.keys(state.caption.captions).length > 1) return;
        state.caption.votes[playerId] = targetId;
        const activeIds = this.activePlayerIds(state);
        if (activeIds.every((id) => Boolean(state.caption!.votes[id]))) {
          await this.revealCaptionRound(state);
        } else {
          this.emit("caption_voted", "blip");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "caption_next": {
        if (state.mode !== "caption" || !state.caption) return;
        if (state.caption.phase === "write") {
          await this.beginCaptionVoting(state);
        } else if (state.caption.phase === "vote") {
          await this.revealCaptionRound(state);
        } else if (state.caption.phase === "reveal") {
          if (state.caption.roundIndex + 1 < state.caption.totalRounds) {
            state.caption.roundIndex += 1;
            state.caption.phase = "write";
            state.caption.captions = {};
            state.caption.votes = {};
            state.caption.lastPoints = {};
            state.caption.deadline = Date.now() + 38_000;
            await this.ctx.storage.setAlarm(state.caption.deadline);
            const sc = state.caption.scenes[state.caption.roundIndex];
            this.emit("caption_round", "start", "Look at the screen and write your funniest caption!");
            await this.persist();
            this.broadcast();
          } else {
            state.caption.phase = "final";
            await this.ctx.storage.deleteAlarm();
            const leader = this.getLeader(state);
            this.emit("caption_final", "victory", "Game over! Check out our champion on the scoreboard!");
            await this.persist();
            this.broadcast();
          }
        } else if (state.caption.phase === "final") {
          await this.startCaption(state);
        }
        return;
      }

      // ---- FAMILY FIBBAGE ACTIONS ----
      case "fibbage_lie": {
        if (state.mode !== "fibbage" || !state.fibbage || state.fibbage.phase !== "write") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        const rawText = String(msg.text || "").trim().slice(0, 56);
        if (!state.players[playerId] || !rawText) return;
        const kidBlock = checkKidLanguageBlock(state.players[playerId], rawText);
        if (kidBlock) {
          ws.send(JSON.stringify({ type: "error", message: kidBlock }));
          return;
        }
        const q = state.fibbage.questions[state.fibbage.roundIndex];
        const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (q && norm(rawText) === norm(q.truth)) {
          ws.send(JSON.stringify({ type: "error", message: "Whoa — you guessed the REAL TRUTH! Write a sneaky fake lie instead!" }));
          return;
        }
        state.fibbage.lies[playerId] = rawText;
        const activeIds = this.activePlayerIds(state);
        if (activeIds.every((id) => Boolean(state.fibbage!.lies[id]))) {
          await this.beginFibbageVoting(state);
        } else {
          this.emit("fibbage_locked", "lock");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "fibbage_vote": {
        if (state.mode !== "fibbage" || !state.fibbage || state.fibbage.phase !== "vote") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        const optionId = String(msg.optionId || "");
        if (!state.players[playerId]) return;
        const opt = state.fibbage.options.find((o) => o.id === optionId);
        if (!opt) return;
        if (opt.authorIds.includes(playerId) && state.fibbage.options.length > 1) return;
        state.fibbage.votes[playerId] = optionId;
        const activeIds = this.activePlayerIds(state);
        if (activeIds.every((id) => Boolean(state.fibbage!.votes[id]))) {
          await this.revealFibbageRound(state);
        } else {
          this.emit("fibbage_voted", "blip");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "fibbage_next": {
        if (state.mode !== "fibbage" || !state.fibbage) return;
        if (state.fibbage.phase === "write") {
          await this.beginFibbageVoting(state);
        } else if (state.fibbage.phase === "vote") {
          await this.revealFibbageRound(state);
        } else if (state.fibbage.phase === "reveal") {
          if (state.fibbage.roundIndex + 1 < state.fibbage.totalRounds) {
            state.fibbage.roundIndex += 1;
            state.fibbage.phase = "write";
            state.fibbage.lies = {};
            state.fibbage.options = [];
            state.fibbage.votes = {};
            state.fibbage.lastPoints = {};
            state.fibbage.lastFooledBy = {};
            state.fibbage.deadline = Date.now() + 35_000;
            await this.ctx.storage.setAlarm(state.fibbage.deadline);
            const nextQ = state.fibbage.questions[state.fibbage.roundIndex];
            this.emit("fibbage_round", "start", `Next bluff! ${nextQ.prompt.replace(/_+/g, "blank")}`);
            await this.persist();
            this.broadcast();
          } else {
            state.fibbage.phase = "final";
            await this.ctx.storage.deleteAlarm();
            this.emit("fibbage_final", "victory", "Game over! Check out our champion on the scoreboard!");
            await this.persist();
            this.broadcast();
          }
        } else if (state.fibbage.phase === "final") {
          await this.startFibbage(state);
        }
        return;
      }

      // ---- TWO TRUTHS & A LIE ACTIONS ----
      case "twotruths_submit": {
        if (state.mode !== "twotruths" || !state.twotruths || state.twotruths.phase !== "write") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        if (!state.players[playerId]) return;
        const t1 = String(msg.truth1 || "").trim().slice(0, 80);
        const t2 = String(msg.truth2 || "").trim().slice(0, 80);
        const lie = String(msg.lie || "").trim().slice(0, 80);
        if (!t1 || !t2 || !lie) return;
        const kidBlock = checkKidLanguageBlock(state.players[playerId], t1, t2, lie);
        if (kidBlock) {
          ws.send(JSON.stringify({ type: "error", message: kidBlock }));
          return;
        }
        if (!state.twotruths.submissions) state.twotruths.submissions = {};
        if (!state.twotruths.submitted) state.twotruths.submitted = {};
        state.twotruths.submissions[playerId] = { truth1: t1, truth2: t2, lie };
        state.twotruths.submitted[playerId] = true;

        const activeIds = this.activePlayerIds(state);
        if (activeIds.length > 0 && activeIds.every((id) => Boolean(state.twotruths!.submissions?.[id]))) {
          await this.beginTwoTruthsVoting(state);
        } else {
          this.emit("twotruths_locked", "lock");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "twotruths_vote": {
        if (state.mode !== "twotruths" || !state.twotruths || state.twotruths.phase !== "vote") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        const stmtId = String(msg.statementId || "");
        const spotId = state.twotruths.spotlightOrder[state.twotruths.roundIndex];
        if (!state.players[playerId]) return;
        const activeIds = this.activePlayerIds(state);
        if (playerId === spotId && activeIds.length > 1) return;
        if (!state.twotruths.statements.some((s) => s.id === stmtId)) return;
        state.twotruths.votes[playerId] = stmtId;
        const eligible = activeIds.length > 1 ? activeIds.filter((id) => id !== spotId) : activeIds;
        if (eligible.every((id) => Boolean(state.twotruths!.votes[id]))) {
          await this.revealTwoTruthsRound(state);
        } else {
          this.emit("twotruths_voted", "blip");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "twotruths_next": {
        if (state.mode !== "twotruths" || !state.twotruths) return;
        if (state.twotruths.phase === "write") {
          await this.beginTwoTruthsVoting(state);
        } else if (state.twotruths.phase === "vote") {
          await this.revealTwoTruthsRound(state);
        } else if (state.twotruths.phase === "reveal") {
          if (state.twotruths.roundIndex + 1 < state.twotruths.totalRounds) {
            state.twotruths.roundIndex += 1;
            await this.beginTwoTruthsVoting(state);
          } else {
            state.twotruths.phase = "final";
            await this.ctx.storage.deleteAlarm();
            this.emit("twotruths_final", "victory", "Game over! Check out our champion on the scoreboard!");
            await this.persist();
            this.broadcast();
          }
        } else if (state.twotruths.phase === "final") {
          await this.startTwoTruths(state);
        }
        return;
      }

      // ---- HOT TAKE SHOWDOWN ACTIONS ----
      case "hottakes_vote": {
        if (state.mode !== "hottakes" || !state.hottakes || state.hottakes.phase !== "vote") return;
        const playerId = String(msg.playerId || meta.playerId || "");
        const side = msg.side === "yes" ? "yes" : msg.side === "no" ? "no" : "";
        if (!state.players[playerId] || !side) return;
        state.hottakes.votes[playerId] = side;
        const activeIds = this.activePlayerIds(state);
        if (activeIds.every((id) => Boolean(state.hottakes!.votes[id]))) {
          await this.revealHotTakeRound(state);
        } else {
          this.emit("hottakes_voted", "blip");
          await this.persist();
          this.broadcast();
        }
        return;
      }

      case "hottakes_next": {
        if (state.mode !== "hottakes" || !state.hottakes) return;
        if (state.hottakes.phase === "vote") {
          await this.revealHotTakeRound(state);
        } else if (state.hottakes.phase === "reveal") {
          if (state.hottakes.roundIndex + 1 < state.hottakes.totalRounds) {
            state.hottakes.roundIndex += 1;
            state.hottakes.phase = "vote";
            state.hottakes.votes = {};
            state.hottakes.lastPoints = {};
            state.hottakes.verdict = undefined;
            state.hottakes.rebelName = undefined;
            state.hottakes.deadline = Date.now() + 16_000;
            await this.ctx.storage.setAlarm(state.hottakes.deadline);
            const nextP = state.hottakes.prompts[state.hottakes.roundIndex];
            this.emit("hottakes_round", "start", `Hot Take! ${nextP.question}`);
            await this.persist();
            this.broadcast();
          } else {
            state.hottakes.phase = "final";
            await this.ctx.storage.deleteAlarm();
            this.emit("hottakes_final", "victory", "Game over! Check out our champion on the scoreboard!");
            await this.persist();
            this.broadcast();
          }
        } else if (state.hottakes.phase === "final") {
          await this.startHotTakes(state);
        }
        return;
      }
    }
  }

  private async startNextPartyGame(state: RoomState): Promise<void> {
    const playlist: Array<{ game: string; worldId?: string }> = [
      // Curated Top-6 Banger Opening Run!
      { game: "caption" },
      { game: "fibbage" },
      { game: "hottakes" },
      { game: "telephone" },
      { game: "blankout" },
      { game: "napkin", worldId: "courtney_tattoo" },
      // Second-wave favorites if the family keeps rolling all night!
      { game: "twotruths" },
      { game: "escape_carl" },
      { game: "trivia" },
      { game: "gauntlet" },
      { game: "bargain" },
      { game: "xmasclips" },
      { game: "mostlikely" },
      { game: "blankout", worldId: "gaby_therapy" },
      { game: "napkin", worldId: "allen_garage" },
      { game: "napkin", worldId: "franny_pink" },
    ];

    let idx = state.playlistIndex ?? 0;
    let pick = playlist[idx % playlist.length];
    if (pick.game === state.mode && !pick.worldId) {
      idx += 1;
      pick = playlist[idx % playlist.length];
    }
    state.playlistIndex = (idx + 1) % playlist.length;
    state.gamesPlayed = (state.gamesPlayed ?? 0) + 1;

    // Mario-Kart Comeback Boost every 2nd Party Mix game if someone is trailing by 400+ pts!
    state.comebackBanner = "";
    const sorted = Object.values(state.players).sort((a, b) => b.score - a.score);
    if (state.gamesPlayed >= 2 && state.gamesPlayed % 2 === 0 && sorted.length >= 2) {
      const leader = sorted[0];
      const trailer = sorted[sorted.length - 1];
      if (leader.score - trailer.score >= 400) {
        trailer.score += 300;
        state.comebackBanner = `🌵 CRAZY CARL COMEBACK! ${trailer.name} got a +300 rubber-band boost to stay in the race!`;
      }
    }

    if (pick.game === "napkin") {
      await this.startNapkin(state, 1, pick.worldId);
    } else if (pick.game === "trivia") {
      await this.startTrivia(state, false);
    } else if (pick.game === "escape_carl") {
      await this.startTrivia(state, true);
    } else if (pick.game === "blankout") {
      await this.startBlankout(state, 1, pick.worldId);
    } else if (pick.game === "gauntlet") {
      await this.startGauntlet(state);
    } else if (pick.game === "xmasclips") {
      await this.startXmasClips(state);
    } else if (pick.game === "mostlikely") {
      await this.startMostLikely(state);
    } else if (pick.game === "bargain") {
      await this.startBargain(state);
    } else if (pick.game === "telephone") {
      await this.startTelephone(state);
    } else if (pick.game === "caption") {
      await this.startCaption(state);
    } else if (pick.game === "fibbage") {
      await this.startFibbage(state);
    } else if (pick.game === "twotruths") {
      await this.startTwoTruths(state);
    } else if (pick.game === "hottakes") {
      await this.startHotTakes(state);
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const meta = ws.deserializeAttachment() as SocketMeta | null;
    if (meta?.role === "player" && meta.playerId) {
      // Only mark disconnected if no newer socket for this same player is still active
      const stillOpen = this.ctx.getWebSockets().some((other) => {
        if (other === ws) return false;
        const otherMeta = other.deserializeAttachment() as SocketMeta | null;
        return otherMeta?.role === "player" && otherMeta.playerId === meta.playerId;
      });
      if (stillOpen) return;

      const state = await this.ensureState();
      if (state.players[meta.playerId]) {
        if (state.mode === "lobby") {
          // Jackbox-style: if a player closes their phone in the lobby, remove them cleanly so no ghost stays!
          delete state.players[meta.playerId];
        } else {
          state.players[meta.playerId].connected = false;
        }
        this.ensureVip(state);
        this.emit("player_presence");
        this.broadcast();
        await this.persist();
      }
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }

  private getActivePhaseDeadline(state: RoomState): number | null {
    if (state.mode === "napkin" && state.napkin && (state.napkin.phase === "draw" || state.napkin.phase === "vote")) return state.napkin.deadline;
    if (state.mode === "trivia" && state.trivia && state.trivia.phase === "question") return state.trivia.deadline;
    if (state.mode === "blankout" && state.blankout && (state.blankout.phase === "write" || state.blankout.phase === "vote")) return state.blankout.deadline;
    if (state.mode === "gauntlet" && state.gauntlet && state.gauntlet.phase === "play") return state.gauntlet.deadline;
    if (state.mode === "xmasclips" && state.xmasclips && state.xmasclips.phase === "question") return state.xmasclips.deadline;
    if (state.mode === "mostlikely" && state.mostlikely && state.mostlikely.phase === "vote") return state.mostlikely.deadline;
    if (state.mode === "bargain" && state.bargain && state.bargain.phase === "question") return state.bargain.deadline;
    if (state.mode === "telephone" && state.telephone && ["write", "draw", "guess", "vote"].includes(state.telephone.phase)) return state.telephone.deadline;
    if (state.mode === "caption" && state.caption && (state.caption.phase === "write" || state.caption.phase === "vote")) return state.caption.deadline;
    if (state.mode === "fibbage" && state.fibbage && (state.fibbage.phase === "write" || state.fibbage.phase === "vote")) return state.fibbage.deadline;
    if (state.mode === "twotruths" && state.twotruths && (state.twotruths.phase === "write" || state.twotruths.phase === "vote")) return state.twotruths.deadline;
    if (state.mode === "hottakes" && state.hottakes && state.hottakes.phase === "vote") return state.hottakes.deadline;
    return null;
  }

  async alarm(): Promise<void> {
    const state = await this.ensureState();
    // Guard against stale alarms left over from an earlier round/phase that auto-advanced early!
    const activeDeadline = this.getActivePhaseDeadline(state);
    if (!activeDeadline || Date.now() + 250 < activeDeadline) {
      if (activeDeadline && activeDeadline > Date.now()) {
        await this.ctx.storage.setAlarm(activeDeadline);
      }
      return;
    }
    if (state.mode === "napkin" && state.napkin) {
      if (state.napkin.phase === "draw") {
        await this.beginNapkinPitches(state);
      } else if (state.napkin.phase === "vote") {
        await this.finishNapkinVoting(state);
      }
    } else if (state.mode === "trivia" && state.trivia) {
      if (state.trivia.phase === "question") {
        await this.revealTriviaQuestion(state);
      }
    } else if (state.mode === "blankout" && state.blankout) {
      if (state.blankout.phase === "write") {
        await this.beginBlankoutVoting(state);
      } else if (state.blankout.phase === "vote") {
        await this.revealBlankoutMatchup(state);
      }
    } else if (state.mode === "gauntlet" && state.gauntlet) {
      if (state.gauntlet.phase === "play") {
        await this.revealGauntletRound(state);
      }
    } else if (state.mode === "xmasclips" && state.xmasclips) {
      if (state.xmasclips.phase === "question") {
        await this.revealXmasClip(state);
      }
    } else if (state.mode === "mostlikely" && state.mostlikely) {
      if (state.mostlikely.phase === "vote") {
        await this.revealMostLikely(state);
      }
    } else if (state.mode === "bargain" && state.bargain) {
      if (state.bargain.phase === "question") {
        await this.revealBargain(state);
      }
    } else if (state.mode === "telephone" && state.telephone) {
      if (state.telephone.phase === "write") {
        await this.beginTelephoneDraw(state);
      } else if (state.telephone.phase === "draw") {
        await this.beginTelephoneGuess(state);
      } else if (state.telephone.phase === "guess") {
        await this.beginTelephoneReveal(state);
      } else if (state.telephone.phase === "vote") {
        await this.finishTelephoneVoting(state);
      }
    } else if (state.mode === "caption" && state.caption) {
      if (state.caption.phase === "write") {
        await this.beginCaptionVoting(state);
      } else if (state.caption.phase === "vote") {
        await this.revealCaptionRound(state);
      }
    } else if (state.mode === "fibbage" && state.fibbage) {
      if (state.fibbage.phase === "write") {
        await this.beginFibbageVoting(state);
      } else if (state.fibbage.phase === "vote") {
        await this.revealFibbageRound(state);
      }
    } else if (state.mode === "twotruths" && state.twotruths) {
      if (state.twotruths.phase === "write") {
        await this.beginTwoTruthsVoting(state);
      } else if (state.twotruths.phase === "vote") {
        await this.revealTwoTruthsRound(state);
      }
    } else if (state.mode === "hottakes" && state.hottakes) {
      if (state.hottakes.phase === "vote") {
        await this.revealHotTakeRound(state);
      }
    }
  }

  /**
   * Draws `count` fresh items from `pool` without repeating anything in `state.usedDecks[deckKey]`
   * until the entire deck has been played through!
   */
  private pickFresh<T>(
    state: RoomState,
    deckKey: string,
    pool: T[],
    count: number,
    keyFn: (item: T) => string
  ): T[] {
    if (!state.usedDecks) state.usedDecks = {};
    let used = new Set(state.usedDecks[deckKey] || []);
    let available = pool.filter((item) => !used.has(keyFn(item)));
    if (available.length < count) {
      used = new Set();
      available = [...pool];
    }
    const picked = shuffle(available).slice(0, Math.min(count, available.length));
    for (const item of picked) {
      used.add(keyFn(item));
    }
    state.usedDecks[deckKey] = Array.from(used);
    return picked;
  }

  private ensureVip(state: RoomState): void {
    const humans = Object.values(state.players).filter((p) => !p.id.startsWith("bot_"));
    // Bots are never VIP
    for (const p of Object.values(state.players)) {
      if (p.id.startsWith("bot_")) p.isVip = false;
    }
    if (humans.length === 0) return;
    // Only actively connected humans should hold VIP whenever any human is connected!
    const connectedHumans = humans.filter((p) => p.connected);
    const eligible = connectedHumans.length > 0 ? connectedHumans : humans;
    // Rule: Whenever Andrew is playing, Andrew is ALWAYS the sole VIP!
    const andrew = eligible.find((p) => p.characterId === "andrew");
    if (andrew) {
      for (const p of humans) p.isVip = p.id === andrew.id;
      return;
    }
    // Clear VIP from any disconnected player if a connected human is available
    for (const p of humans) {
      if (!eligible.includes(p)) p.isVip = false;
    }
    if (!eligible.some((p) => p.isVip)) {
      eligible[0].isVip = true;
    }
  }

  private getLeader(state: RoomState): Player | null {
    const players = Object.values(state.players);
    if (players.length === 0) return null;
    return players.sort((a, b) => b.score - a.score)[0];
  }

  // ---- NAPKIN PITCH / FAMILY WORLD DRAW HELPERS ----
  private async startNapkin(state: RoomState, round = 1, worldId?: string): Promise<void> {
    this.resetRoundPowerups(state);
    state.telephone = null;
    state.caption = null;
    state.awards = null;
    const world = worldId ? FAMILY_WORLDS[worldId] : undefined;
    const playerIds = Object.keys(state.players);
    const spice = state.spiceLevel || "pg";
    const defaultPool =
      spice === "nc17"
        ? [...NAPKIN_NC17, ...NAPKIN_PG13]
        : spice === "pg13"
        ? [...NAPKIN_PG13, ...NAPKIN_PROBLEMS]
        : NAPKIN_PROBLEMS;
    const useDynamic = !world && playerIds.length >= 2;
    const pool = world ? world.prompts : useDynamic ? [...defaultPool, ...DYNAMIC_NAPKIN_PROMPTS, ...DYNAMIC_NAPKIN_PROMPTS] : defaultPool;
    const problems = this.pickFresh(
      state,
      `napkin:${world?.id || spice}`,
      pool,
      Math.max(1, playerIds.length),
      (p) => p
    );
    const assignments: Record<string, string> = {};
    playerIds.forEach((pid, idx) => {
      assignments[pid] = this.resolveDynamicPrompt(problems[idx % problems.length], state, pid);
    });

    this.napkinDrafts = {};
    const deadline = Date.now() + 85_000;
    state.mode = "napkin";
    state.trivia = null;
    state.blankout = null;
    state.gauntlet = null;
    state.xmasclips = null;
    state.napkin = {
      phase: "draw",
      round,
      worldId: world?.id,
      deadline,
      assignments,
      submissions: {},
      pitchOrder: [],
      currentPitchIndex: 0,
      votes: {},
      roundScores: {},
    };

    await this.ctx.storage.setAlarm(deadline);
    const intro = world
      ? `Welcome to ${world.name}! ${world.subtitle}`
      : `Round ${round} of Napkin Pitch! Grab your phones, draw your invention on the napkin, and give it a title!`;
    this.emit("napkin_start", "start", intro);
    await this.persist();
    this.broadcast();
  }

  private async beginNapkinPitches(state: RoomState): Promise<void> {
    if (!state.napkin) return;
    await this.ctx.storage.deleteAlarm();
    // Auto-promote any unsent phone drafts so nobody's drawing EVER vanishes when time runs out!
    for (const pid of Object.keys(state.players)) {
      if (!state.napkin.submissions[pid] && this.napkinDrafts[pid]) {
        const d = this.napkinDrafts[pid];
        const pName = state.players[pid]?.name || "Player";
        state.napkin.submissions[pid] = {
          playerId: pid,
          problem: state.napkin.assignments[pid] || NAPKIN_PROBLEMS[0],
          title: d.title || `${pName}'s Masterpiece`,
          tagline: d.tagline || "",
          imageData: d.imageData,
        };
      }
    }
    this.napkinDrafts = {};
    const submittedIds = Object.keys(state.napkin.submissions);
    if (submittedIds.length === 0) {
      // Create a fallback placeholder if timer ran out with zero submissions
      const firstId = Object.keys(state.players)[0];
      if (firstId) {
        state.napkin.submissions[firstId] = {
          playerId: firstId,
          problem: state.napkin.assignments[firstId] || NAPKIN_PROBLEMS[0],
          title: "Invisible Napkin Invention",
          tagline: "So sneaky you can't even see it!",
          imageData: "",
        };
        submittedIds.push(firstId);
      }
    }
    state.napkin.pitchOrder = shuffle(submittedIds);
    state.napkin.currentPitchIndex = 0;
    state.napkin.phase = "pitch";

    this.emit("napkin_pitch", "fanfare", "Pitch time! Take your time selling your creation to the couch, then tap Next!");
    await this.persist();
    this.broadcast();
  }

  private async finishNapkinVoting(state: RoomState): Promise<void> {
    if (!state.napkin) return;
    await this.ctx.storage.deleteAlarm();

    const roundScores: Record<string, number> = {};
    for (const targetId of Object.values(state.napkin.votes)) {
      roundScores[targetId] = (roundScores[targetId] || 0) + 500;
      if (state.players[targetId]) {
        state.players[targetId].score += 500;
      }
    }
    // Participation bonus for submitting a napkin
    for (const pid of Object.keys(state.napkin.submissions)) {
      roundScores[pid] = (roundScores[pid] || 0) + 100;
      if (state.players[pid]) {
        state.players[pid].score += 100;
      }
    }

    state.napkin.roundScores = roundScores;
    state.napkin.phase = "results";

    let topId = "";
    let topPts = -1;
    for (const [pid, pts] of Object.entries(roundScores)) {
      if (pts > topPts) {
        topPts = pts;
        topId = pid;
      }
    }
    const winner = state.players[topId];
    const sub = state.napkin.submissions[topId];
    const world = state.napkin.worldId ? FAMILY_WORLDS[state.napkin.worldId] : undefined;
    const winLine = world
      ? winner && sub
        ? `${winner.name} ${world.winVerb} with ${sub.title}!`
        : `${world.name} round complete!`
      : winner && sub
      ? `Sold! ${winner.name} wins this round with ${sub.title}!`
      : "Funding round complete!";

    // Auto-archive tonight's drawings to the Shareable Family Yearbook (non-blocking!)
    for (const [pid, s] of Object.entries(state.napkin.submissions)) {
      if (!s.imageData) continue;
      this.saveYearbookEntry(state, "drawing", {
        title: s.title,
        tagline: s.tagline || "",
        prompt: s.problem,
        author: state.players[pid]?.name || "Artist",
        worldName: world?.name || "Napkin Pitch",
        imageData: s.imageData,
        isWinner: pid === topId,
      });
    }

    if (winner && sub) {
      this.pushNews(state, `ART BEAT: ${winner.name.toUpperCase()} WON ${world ? world.name.toUpperCase() : "NAPKIN PITCH"} WITH "${sub.title.toUpperCase()}"!`);
    }
    this.emit("napkin_results", "victory", winLine, winner?.characterId);
    await this.persist();
    this.broadcast();
  }

  // ---- TRIVIA & ESCAPE CARL HELPERS ----
  private async startTrivia(state: RoomState, escapeCarl = false): Promise<void> {
    this.resetRoundPowerups(state);
    const spice = state.spiceLevel || "pg";
    const pool =
      spice === "nc17"
        ? TRIVIA_NC17
        : spice === "pg13"
        ? TRIVIA_PG13
        : TRIVIA_QUESTIONS;
    const rawQuestions = this.pickFresh(state, `trivia:${spice}`, pool, 5, (q) => q.id);
    // Shuffle A/B/C/D positions every round so no letter pattern ever develops!
    const questions = rawQuestions.map((q) => {
      const tagged = shuffle(q.choices.map((c, idx) => ({ c, isCorrect: idx === q.correctIndex })));
      return {
        ...q,
        choices: tagged.map((t) => t.c),
        correctIndex: tagged.findIndex((t) => t.isCorrect),
      };
    });
    const deadline = Date.now() + 18_000;
    const playerPos: Record<string, number> = {};
    for (const pid of Object.keys(state.players)) {
      playerPos[pid] = 2;
    }

    state.mode = "trivia";
    state.napkin = null;
    state.blankout = null;
    state.gauntlet = null;
    state.xmasclips = null;
    state.mostlikely = null;
    state.bargain = null;
    state.trivia = {
      phase: "question",
      escapeCarl,
      carlPos: 0,
      playerPos,
      soldPlayers: {},
      questionIndex: 0,
      totalQuestions: questions.length,
      questions,
      deadline,
      answers: {},
      lastPoints: {},
      lastRanks: {},
    };
    await this.ctx.storage.setAlarm(deadline);
    this.emit(
      "trivia_start",
      escapeCarl ? "boss" : "start",
      escapeCarl
        ? `Crazy Carl is chasing you! Answer fast or you're moving to Hemet! Question 1: ${questions[0].question}`
        : `Family Showdown Trivia! Question 1: ${questions[0].question}`
    );
    await this.persist();
    this.broadcast();
  }

  private async revealTriviaQuestion(state: RoomState): Promise<void> {
    if (!state.trivia) return;
    await this.ctx.storage.deleteAlarm();
    const q = state.trivia.questions[state.trivia.questionIndex];
    const lastPoints: Record<string, number> = {};
    const lastRanks: Record<string, number> = {};

    const correctEntries = Object.entries(state.trivia.answers)
      .filter(([pid, ans]) => ans.choiceIndex === q.correctIndex && Boolean(state.players[pid]))
      .sort((a, b) => a[1].answeredAt - b[1].answeredAt);

    const isFinalQ = state.trivia.questionIndex === state.trivia.totalQuestions - 1;
    const mult = isFinalQ ? 2 : 1;
    const speedTiers = [500, 400, 325, 275, 250];
    correctEntries.forEach(([pid], idx) => {
      const rank = idx + 1;
      const p = state.players[pid];
      p.streak = (p.streak || 0) + 1;
      const streakBonus = p.streak >= 2 ? 50 : 0;
      const pts = speedTiers[Math.min(idx, speedTiers.length - 1)] * mult + streakBonus;
      lastPoints[pid] = pts;
      lastRanks[pid] = rank;
      p.score += pts;
      if (rank === 1) this.bumpStat(p, "firstPlaceCount", 1);
      if (state.trivia!.escapeCarl && state.trivia!.playerPos) {
        const step = rank === 1 ? 3 : 2;
        state.trivia!.playerPos[pid] = Math.min(10, (state.trivia!.playerPos[pid] ?? 2) + step);
      }
    });

    for (const pid of Object.keys(state.players)) {
      if (!(pid in lastPoints)) {
        lastPoints[pid] = 0;
        state.players[pid].streak = 0;
      }
    }

    let caughtNames: string[] = [];
    if (state.trivia.escapeCarl && state.trivia.playerPos && state.trivia.soldPlayers) {
      state.trivia.carlPos = Math.min(9, (state.trivia.carlPos ?? 0) + 2);
      for (const pid of Object.keys(state.players)) {
        const pos = state.trivia.playerPos[pid] ?? 2;
        if (pos <= state.trivia.carlPos) {
          state.trivia.soldPlayers[pid] = true;
          caughtNames.push(state.players[pid].name);
        } else {
          state.trivia.soldPlayers[pid] = false;
        }
      }
    }

    state.trivia.lastPoints = lastPoints;
    state.trivia.lastRanks = lastRanks;
    state.trivia.phase = "reveal";
    const correctChoice = q.choices[q.correctIndex];
    const carlNote =
      state.trivia.escapeCarl && caughtNames.length > 0
        ? ` Crazy Carl just sold ${caughtNames.join(" and ")} a house in Hemet!`
        : "";
    this.emit(
      "trivia_reveal",
      caughtNames.length > 0 ? "boss" : "fanfare",
      `The answer is ${correctChoice.label}!${carlNote}`
    );
    await this.persist();
    this.broadcast();
  }

  // ---- BLANK-OUT / GABY'S THERAPY COUCH HELPERS ----
  private async startBlankout(state: RoomState, round = 1, worldId?: string): Promise<void> {
    this.resetRoundPowerups(state);
    const world = worldId ? FAMILY_WORLDS[worldId] : undefined;
    const playerIds = shuffle(Object.keys(state.players));
    const needed = Math.max(1, Math.ceil(playerIds.length / 2));
    const spice = state.spiceLevel || "pg";
    const defaultPool =
      spice === "nc17"
        ? BLANKOUT_PROMPTS_NC17
        : spice === "pg13"
        ? BLANKOUT_PROMPTS_PG13
        : BLANKOUT_PROMPTS;
    const combinedBlankout =
      !world && playerIds.length >= 2
        ? [...defaultPool, ...DYNAMIC_BLANKOUT_PROMPTS, ...DYNAMIC_BLANKOUT_PROMPTS]
        : defaultPool;
    const worldPool = world
      ? spice === "nc17" && world.promptsNc17?.length
        ? world.promptsNc17
        : world.prompts
      : combinedBlankout;
    const deckKey = world
      ? `blankout:${world.id}:${spice === "nc17" && world.promptsNc17?.length ? "nc17" : "std"}`
      : `blankout:${spice}`;
    const prompts = this.pickFresh(
      state,
      deckKey,
      worldPool,
      needed,
      (p) => p
    ).map((p) => this.resolveDynamicPrompt(p, state));
    const matchups: BlankoutMatchup[] = [];

    if (playerIds.length === 1) {
      matchups.push({
        id: "m0",
        prompt: prompts[0],
        playerIds: [playerIds[0]],
        answers: {},
        votes: {},
      });
    } else {
      for (let i = 0; i < playerIds.length; i += 2) {
        const p1 = playerIds[i];
        const p2 = playerIds[i + 1] ?? playerIds[0];
        const pair = p1 === p2 ? [p1] : [p1, p2];
        matchups.push({
          id: `m${matchups.length}`,
          prompt: prompts[matchups.length % prompts.length],
          playerIds: pair,
          answers: {},
          votes: {},
        });
      }
    }

    const deadline = Date.now() + 45_000;
    state.mode = "blankout";
    state.napkin = null;
    state.trivia = null;
    state.gauntlet = null;
    state.xmasclips = null;
    state.blankout = {
      phase: "write",
      round,
      worldId: world?.id,
      deadline,
      matchups,
      currentMatchupIndex: 0,
      lastPoints: {},
    };
    await this.ctx.storage.setAlarm(deadline);
    const intro = world
      ? `Welcome to ${world.name}! ${world.subtitle}`
      : `Blank-Out Round ${round}! Fill in the blank on your phone with the funniest answer you can think of!`;
    this.emit("blankout_start", "start", intro);
    await this.persist();
    this.broadcast();
  }

  private getBlankoutVoters(state: RoomState, mu: BlankoutMatchup): string[] {
    const allIds = Object.keys(state.players);
    const nonContenders = allIds.filter((id) => !mu.playerIds.includes(id));
    // If 1 or 2 players total, allow everyone to vote so small groups can still play!
    return nonContenders.length > 0 ? nonContenders : allIds;
  }

  private async beginBlankoutVoting(state: RoomState): Promise<void> {
    if (!state.blankout) return;
    // Fill any missing answers with a funny default so matchups are never empty
    for (const mu of state.blankout.matchups) {
      for (const pid of mu.playerIds) {
        if (!mu.answers[pid]) {
          mu.answers[pid] = KID_HELPER_ANSWERS[Math.floor(Math.random() * KID_HELPER_ANSWERS.length)];
        }
      }
    }
    state.blankout.currentMatchupIndex = 0;
    state.blankout.phase = "vote";
    state.blankout.deadline = Date.now() + 30_000;
    await this.ctx.storage.setAlarm(state.blankout.deadline);
    const first = state.blankout.matchups[0];
    this.emit(
      "blankout_vote",
      "gong",
      `Voting time! ${first.prompt.replace(/_+/g, "blank")}`
    );
    await this.persist();
    this.broadcast();
  }

  private async revealBlankoutMatchup(state: RoomState): Promise<void> {
    if (!state.blankout) return;
    await this.ctx.storage.deleteAlarm();
    const mu = state.blankout.matchups[state.blankout.currentMatchupIndex];
    const counts: Record<string, number> = {};
    for (const targetId of Object.values(mu.votes)) {
      counts[targetId] = (counts[targetId] || 0) + 1;
    }

    const totalVotes = Object.values(mu.votes).length;
    const lastPoints: Record<string, number> = {};
    for (const pid of mu.playerIds) {
      const v = counts[pid] || 0;
      const unanimousBonus = totalVotes >= 2 && v === totalVotes ? 250 : 0;
      const pts = v * 250 + unanimousBonus;
      lastPoints[pid] = pts;
      if (state.players[pid]) {
        state.players[pid].score += pts;
      }
    }

    state.blankout.lastPoints = lastPoints;
    state.blankout.phase = "reveal";
    const boTop = Object.entries(lastPoints).sort((a, b) => b[1] - a[1])[0];
    if (boTop && boTop[1] > 0 && state.players[boTop[0]]) {
      const wName = state.players[boTop[0]].name.toUpperCase();
      const wAns = (mu.answers[boTop[0]] || "").slice(0, 42).toUpperCase();
      this.pushNews(state, `COMEDY FLASH: ${wName} WON BLANK-OUT WITH "${wAns}"!`);
    }
    this.emit("blankout_reveal", "fanfare", "Let's see who wrote what!");
    await this.persist();
    this.broadcast();
  }

  // ---- ARCADE GAUNTLET HELPERS ----
  private getGauntletAnnouncement(game: GauntletMiniGame): string {
    if (game === "blind_timer") {
      return "Blind Timer! Count to five seconds in your head and hit stop!";
    }
    if (game === "tap_frenzy") {
      return "Spider Tap Frenzy! Squish the spiders, but do NOT tap G-Jo's cookies!";
    }
    if (game === "present_catch") {
      return "Catch the Presents! Tap the gifts and gold stars, and dodge the lumps of coal!";
    }
    if (game === "rocket_mash") {
      return "Rocket Mash! Tap as fast as humanly possible to blast Danielle's Quantum Rocket into orbit!";
    }
    if (game === "color_trap") {
      return "Color Trap! Tap the INK COLOR, not the word! Don't let your brain trick you!";
    }
    return "Reflex Flash! Wait for green, then tap as fast as you can!";
  }

  private async startGauntlet(state: RoomState): Promise<void> {
    this.resetRoundPowerups(state);
    const allGames: GauntletMiniGame[] = [
      "blind_timer",
      "tap_frenzy",
      "reflex_flash",
      "present_catch",
      "rocket_mash",
      "color_trap",
    ];
    const games = this.pickFresh(state, "gauntlet", allGames, 3, (g) => g);
    const deadline = Date.now() + 22_000;
    state.mode = "gauntlet";
    state.napkin = null;
    state.trivia = null;
    state.blankout = null;
    state.xmasclips = null;
    state.mostlikely = null;
    state.bargain = null;
    state.gauntlet = {
      phase: "play",
      roundIndex: 0,
      games,
      deadline,
      results: {},
      lastPoints: {},
    };
    await this.ctx.storage.setAlarm(deadline);
    this.emit("gauntlet_start", "start", this.getGauntletAnnouncement(games[0]));
    await this.persist();
    this.broadcast();
  }

  private async revealGauntletRound(state: RoomState): Promise<void> {
    if (!state.gauntlet) return;
    await this.ctx.storage.deleteAlarm();

    const g = state.gauntlet.games[state.gauntlet.roundIndex];
    const entries = Object.entries(state.gauntlet.results);
    const lastPoints: Record<string, number> = {};

    // Sort best to worst depending on mini-game
    const ranked = [...entries].sort((a, b) => {
      const va = a[1].value;
      const vb = b[1].value;
      if (g === "blind_timer") {
        return Math.abs(va - 5000) - Math.abs(vb - 5000);
      }
      if (g === "tap_frenzy" || g === "present_catch" || g === "rocket_mash" || g === "color_trap") {
        return vb - va;
      }
      // reflex_flash: lower positive ms is better; -1 is false start
      const sa = va < 0 ? 999_999 : va;
      const sb = vb < 0 ? 999_999 : vb;
      return sa - sb;
    });

    const awards = [500, 350, 250, 150, 100];
    ranked.forEach(([pid, res], idx) => {
      let pts = awards[Math.min(idx, awards.length - 1)];
      if (g === "reflex_flash" && res.value < 0) pts = 0;
      lastPoints[pid] = pts;
      if (state.players[pid]) {
        state.players[pid].score += pts;
      }
    });

    state.gauntlet.lastPoints = lastPoints;
    state.gauntlet.phase = "reveal";
    const winnerId = ranked[0]?.[0];
    const winner = winnerId ? state.players[winnerId] : null;
    this.emit("gauntlet_reveal", "fanfare", "Here come the results!");
    await this.persist();
    this.broadcast();
  }

  // ---- CHRISTMAS MOVIE CLIPS HELPERS ----
  private async startXmasClips(state: RoomState): Promise<void> {
    this.resetRoundPowerups(state);
    const questions = this.pickFresh(state, "xmasclips", CHRISTMAS_MOVIE_CLIPS, 5, (q) => q.id);
    const deadline = Date.now() + 25_000;
    state.mode = "xmasclips";
    state.napkin = null;
    state.trivia = null;
    state.blankout = null;
    state.gauntlet = null;
    state.mostlikely = null;
    state.bargain = null;
    state.xmasclips = {
      phase: "question",
      questionIndex: 0,
      totalQuestions: questions.length,
      questions,
      deadline,
      answers: {},
      lastPoints: {},
      lastRanks: {},
    };
    await this.ctx.storage.setAlarm(deadline);
    // Keep clip start silent so movie audio plays cleanly without voice overlap!
    this.emit("xmasclips_start", "start");
    await this.persist();
    this.broadcast();
  }

  private async revealXmasClip(state: RoomState): Promise<void> {
    if (!state.xmasclips) return;
    await this.ctx.storage.deleteAlarm();
    const q = state.xmasclips.questions[state.xmasclips.questionIndex];
    const lastPoints: Record<string, number> = {};
    const lastRanks: Record<string, number> = {};

    const correctEntries = Object.entries(state.xmasclips.answers)
      .filter(([pid, ans]) => ans.choiceIndex === q.correctIndex && Boolean(state.players[pid]))
      .sort((a, b) => a[1].answeredAt - b[1].answeredAt);

    const isFinalClip = state.xmasclips.questionIndex === state.xmasclips.totalQuestions - 1;
    const mult = isFinalClip ? 2 : 1;
    const speedTiers = [500, 400, 325, 275, 250];
    correctEntries.forEach(([pid], idx) => {
      const rank = idx + 1;
      const p = state.players[pid];
      p.streak = (p.streak || 0) + 1;
      const streakBonus = p.streak >= 2 ? 50 : 0;
      const pts = speedTiers[Math.min(idx, speedTiers.length - 1)] * mult + streakBonus;
      lastPoints[pid] = pts;
      lastRanks[pid] = rank;
      p.score += pts;
    });

    for (const pid of Object.keys(state.players)) {
      if (!(pid in lastPoints)) {
        lastPoints[pid] = 0;
        state.players[pid].streak = 0;
      }
    }

    state.xmasclips.lastPoints = lastPoints;
    state.xmasclips.lastRanks = lastRanks;
    state.xmasclips.phase = "reveal";
    const correctChoice = q.choices[q.correctIndex];
    this.emit(
      "xmasclips_reveal",
      "fanfare",
      `That clip is from ${correctChoice.label}!`
    );
    await this.persist();
    this.broadcast();
  }

  // ---- WHO'S MOST LIKELY TO HELPERS ----
  private async startMostLikely(state: RoomState): Promise<void> {
    this.resetRoundPowerups(state);
    const spice = state.spiceLevel || "pg";
    const pool =
      spice === "nc17"
        ? MOST_LIKELY_NC17
        : spice === "pg13"
        ? MOST_LIKELY_PG13
        : MOST_LIKELY_PROMPTS;
    const prompts = this.pickFresh(state, `mostlikely:${spice}`, pool, 4, (p) => p);
    const deadline = Date.now() + 18_000;
    state.mode = "mostlikely";
    state.napkin = null;
    state.trivia = null;
    state.blankout = null;
    state.gauntlet = null;
    state.xmasclips = null;
    state.bargain = null;
    state.mostlikely = {
      phase: "vote",
      roundIndex: 0,
      totalRounds: prompts.length,
      prompts,
      deadline,
      votes: {},
      doubleDowns: {},
      unanimous: false,
      totalSplit: false,
      winnerCharIds: [],
      lastPoints: {},
    };
    await this.ctx.storage.setAlarm(deadline);
    this.emit(
      "mostlikely_start",
      "start",
      `Crown the Culprit! Predict who the family will pick number one! Round 1: Who's ${prompts[0]}`
    );
    await this.persist();
    this.broadcast();
  }

  private async revealMostLikely(state: RoomState): Promise<void> {
    if (!state.mostlikely) return;
    await this.ctx.storage.deleteAlarm();
    const counts: Record<string, number> = {};
    const voteEntries = Object.entries(state.mostlikely.votes);
    for (const [, charId] of voteEntries) {
      counts[charId] = (counts[charId] || 0) + 1;
    }
    let maxVotes = 0;
    for (const c of Object.values(counts)) {
      if (c > maxVotes) maxVotes = c;
    }

    const voterCount = voteEntries.length;
    // Total split = 2+ voters and nobody agreed on anyone (every pick got only 1 vote)
    const totalSplit = voterCount >= 2 && maxVotes <= 1;
    const unanimous = voterCount >= 2 && Object.keys(counts).length === 1;
    const winners = totalSplit
      ? []
      : Object.entries(counts)
          .filter(([, c]) => c === maxVotes && maxVotes > 0)
          .map(([cid]) => cid);

    const lastPoints: Record<string, number> = {};
    const doubleDowns = state.mostlikely.doubleDowns || {};
    for (const [pid, votedCharId] of voteEntries) {
      const doubled = Boolean(doubleDowns[pid]);
      const matched = winners.includes(votedCharId);
      let pts = 0;
      if (matched) {
        pts = 300 + (unanimous ? 150 : 0) + (doubled ? 250 : 0);
        this.bumpStat(state.players[pid], "crowdMatches", 1);
      } else {
        this.bumpStat(state.players[pid], "loneWolves", 1);
        if (doubled) pts = -100;
      }
      lastPoints[pid] = pts;
      if (state.players[pid]) {
        state.players[pid].score = Math.max(0, state.players[pid].score + pts);
      }
    }

    state.mostlikely.winnerCharIds = winners;
    state.mostlikely.lastPoints = lastPoints;
    state.mostlikely.unanimous = unanimous;
    state.mostlikely.totalSplit = totalSplit;
    state.mostlikely.phase = "reveal";

    const winnerNames = winners
      .map((cid) => FAMILY_ROSTER.find((c) => c.id === cid)?.name || cid)
      .join(" and ");
    const announce = totalSplit
      ? "Total split! Nobody agreed on the same person! Read the room!"
      : unanimous
        ? `Unanimous hivemind! Everyone picked ${winnerNames}! Bonus points for all!`
        : winnerNames
          ? `The crowd crowned ${winnerNames}! Everyone who predicted them scores big!`
          : "Votes are in!";
    if (unanimous && winnerNames) {
      this.pushNews(state, `HIVEMIND ALERT: THE ENTIRE ROOM CROWNED ${winnerNames.toUpperCase()} IN CROWN THE CULPRIT!`);
    } else if (totalSplit) {
      this.pushNews(state, `TOTAL CHAOS: ZERO AGREEMENT IN CROWN THE CULPRIT!`);
    }
    this.emit("mostlikely_reveal", totalSplit ? "wrong" : "fanfare", announce);
    await this.persist();
    this.broadcast();
  }

  // ---- G-JO'S BARGAIN BIN HELPERS ----
  private async startBargain(state: RoomState): Promise<void> {
    this.resetRoundPowerups(state);
    const items = this.pickFresh(state, "bargain", BARGAIN_BIN_ITEMS, 4, (i) => i.id);
    const deadline = Date.now() + 18_000;
    state.mode = "bargain";
    state.napkin = null;
    state.trivia = null;
    state.blankout = null;
    state.gauntlet = null;
    state.xmasclips = null;
    state.mostlikely = null;
    state.bargain = {
      phase: "question",
      questionIndex: 0,
      totalQuestions: items.length,
      items,
      deadline,
      answers: {},
      lastPoints: {},
      lastRanks: {},
    };
    await this.ctx.storage.setAlarm(deadline);
    this.emit(
      "bargain_start",
      "start",
      `Welcome to G-Jo's Bargain Bin! Item 1: ${items[0].item}! Guess the real price!`
    );
    await this.persist();
    this.broadcast();
  }

  private async revealBargain(state: RoomState): Promise<void> {
    if (!state.bargain) return;
    await this.ctx.storage.deleteAlarm();
    const item = state.bargain.items[state.bargain.questionIndex];
    const lastPoints: Record<string, number> = {};
    const lastRanks: Record<string, number> = {};

    const correctEntries = Object.entries(state.bargain.answers)
      .filter(([pid, ans]) => ans.choiceIndex === item.correctIndex && Boolean(state.players[pid]))
      .sort((a, b) => a[1].answeredAt - b[1].answeredAt);

    const isFinalItem = state.bargain.questionIndex === state.bargain.totalQuestions - 1;
    const mult = isFinalItem ? 2 : 1;
    const speedTiers = [500, 400, 325, 275, 250];
    correctEntries.forEach(([pid], idx) => {
      const rank = idx + 1;
      const p = state.players[pid];
      p.streak = (p.streak || 0) + 1;
      const streakBonus = p.streak >= 2 ? 50 : 0;
      const pts = speedTiers[Math.min(idx, speedTiers.length - 1)] * mult + streakBonus;
      lastPoints[pid] = pts;
      lastRanks[pid] = rank;
      p.score += pts;
    });

    for (const pid of Object.keys(state.players)) {
      if (!(pid in lastPoints)) {
        lastPoints[pid] = 0;
        state.players[pid].streak = 0;
      }
    }

    state.bargain.lastPoints = lastPoints;
    state.bargain.lastRanks = lastRanks;
    if (correctEntries[0]) this.bumpStat(state.players[correctEntries[0][0]], "firstPlaceCount", 1);
    state.bargain.phase = "reveal";
    this.emit(
      "bargain_reveal",
      "fanfare",
      `The real price is ${item.choices[item.correctIndex]}! ${item.gjoNote}`
    );
    await this.persist();
    this.broadcast();
  }

  // ---- TELEPHONE PICTIONARY HELPERS ----
  private async startTelephone(state: RoomState): Promise<void> {
    this.resetRoundPowerups(state);
    const ids = shuffle(this.activePlayerIds(state));
    const n = ids.length;
    const chains: TelephoneChain[] = ids.map((ownerId, idx) => ({
      id: `ch_${idx}_${ownerId.slice(0, 4)}`,
      ownerId,
      prompt: "",
      drawerId: ids[(idx + 1) % n],
      drawing: "",
      guesserId: n >= 3 ? ids[(idx + 2) % n] : ownerId,
      guess: "",
    }));
    const deadline = Date.now() + 30_000;
    state.mode = "telephone";
    state.napkin = null;
    state.trivia = null;
    state.blankout = null;
    state.gauntlet = null;
    state.xmasclips = null;
    state.mostlikely = null;
    state.bargain = null;
    state.caption = null;
    state.awards = null;
    state.telephone = {
      phase: "write",
      deadline,
      chains,
      revealIndex: 0,
      votes: {},
      roundScores: {},
    };
    await this.ctx.storage.setAlarm(deadline);
    this.emit(
      "telephone_start",
      "start",
      "Telephone Pictionary! Step 1: Write a funny phrase on your phone for someone else to draw!"
    );
    await this.persist();
    this.broadcast();
  }

  private async beginTelephoneDraw(state: RoomState): Promise<void> {
    if (!state.telephone) return;
    this.telephoneDrafts = {};
    const fallbackPhrases = shuffle([
      "Crazy Carl selling a haunted cactus in Hemet",
      "Andrew refusing a Keurig pod in slow motion",
      "Allen riding a pink flamingo in Hemet",
      "Santa Claws pinching a snowman",
      "Bernice judging Aunt Chris's casserole",
      "Ghosting: a ghost ignoring a ringing phone",
      "Santa zooming on Sterling's electric e-bike",
      "G-Jo spotting a 70%-off Pottery Barn lamp from space",
      "Salty salt shaker storming out of the room",
      "Franny building a castle out of pink glitter",
      "G-Jo winning a coupon championship",
      "Couch potato training for a marathon",
    ]);
    state.telephone.chains.forEach((c, idx) => {
      if (!c.prompt) c.prompt = fallbackPhrases[idx % fallbackPhrases.length];
    });
    state.telephone.phase = "draw";
    state.telephone.deadline = Date.now() + 40_000;
    await this.ctx.storage.setAlarm(state.telephone.deadline);
    this.emit(
      "telephone_draw_start",
      "start",
      "Step 2: Draw the secret phrase on your phone! You have 40 seconds!"
    );
    await this.persist();
    this.broadcast();
  }

  private async beginTelephoneGuess(state: RoomState): Promise<void> {
    if (!state.telephone) return;
    // Promote any unsent Telephone drawing drafts so nobody's sketch ever vanishes on timeout/skip!
    for (const c of state.telephone.chains) {
      if (!c.drawing && this.telephoneDrafts[c.drawerId]) {
        c.drawing = this.telephoneDrafts[c.drawerId];
      }
    }
    this.telephoneDrafts = {};
    state.telephone.phase = "guess";
    state.telephone.deadline = Date.now() + 25_000;
    await this.ctx.storage.setAlarm(state.telephone.deadline);
    this.emit(
      "telephone_guess_start",
      "start",
      "Step 3: Look at the mystery drawing on your phone and guess what it is!"
    );
    await this.persist();
    this.broadcast();
  }

  private async beginTelephoneReveal(state: RoomState): Promise<void> {
    if (!state.telephone) return;
    await this.ctx.storage.deleteAlarm();
    state.telephone.chains.forEach((c) => {
      if (!c.guess) c.guess = "(No guess — total mystery!)";
    });
    state.telephone.phase = "reveal";
    state.telephone.revealIndex = 0;
    for (const c of state.telephone.chains) {
      if (c.drawing) {
        this.saveYearbookEntry(state, "telephone", {
          prompt: c.prompt,
          drawing: c.drawing,
          guess: c.guess,
          owner: state.players[c.ownerId]?.name || "Writer",
          drawer: state.players[c.drawerId]?.name || "Artist",
          guesser: state.players[c.guesserId]?.name || "Guesser",
        });
      }
    }
    this.emit("telephone_reveal", "fanfare", "Time to reveal the chains! Look at the TV!");
    await this.persist();
    this.broadcast();
  }

  private async finishTelephoneVoting(state: RoomState): Promise<void> {
    if (!state.telephone) return;
    await this.ctx.storage.deleteAlarm();
    const voteCounts: Record<string, number> = {};
    for (const cid of Object.values(state.telephone.votes)) {
      voteCounts[cid] = (voteCounts[cid] || 0) + 1;
    }
    const roundScores: Record<string, number> = {};
    for (const c of state.telephone.chains) {
      const v = voteCounts[c.id] || 0;
      if (v > 0) {
        const pts = v * 200;
        const contributors = Array.from(new Set([c.ownerId, c.drawerId, c.guesserId]));
        for (const pid of contributors) {
          roundScores[pid] = (roundScores[pid] || 0) + pts;
          if (state.players[pid]) {
            state.players[pid].score += pts;
            this.bumpStat(state.players[pid], "telephoneWins", 1);
          }
        }
      }
    }
    state.telephone.roundScores = roundScores;
    state.telephone.phase = "final";
    const topChain = [...state.telephone.chains].sort((a, b) => (voteCounts[b.id] || 0) - (voteCounts[a.id] || 0))[0];
    if (topChain) {
      this.pushNews(
        state,
        `LOST IN TRANSLATION: "${topChain.prompt.slice(0, 28).toUpperCase()}" SOMEHOW BECAME "${topChain.guess.slice(0, 28).toUpperCase()}"!`
      );
    }
    const leader = this.getLeader(state);
    this.emit("telephone_final", "victory", "Game over! Check out our champion on the scoreboard!");
    await this.persist();
    this.broadcast();
  }

  // ---- CAPTION CARL HELPERS ----
  private async startCaption(state: RoomState): Promise<void> {
    this.resetRoundPowerups(state);
    const scenes = this.pickFresh(state, "caption", CAPTION_SCENES, 3, (s) => s.id);
    const deadline = Date.now() + 38_000;
    state.mode = "caption";
    state.napkin = null;
    state.trivia = null;
    state.blankout = null;
    state.gauntlet = null;
    state.xmasclips = null;
    state.mostlikely = null;
    state.bargain = null;
    state.telephone = null;
    state.awards = null;
    state.caption = {
      phase: "write",
      roundIndex: 0,
      totalRounds: scenes.length,
      scenes,
      deadline,
      captions: {},
      votes: {},
      lastPoints: {},
    };
    await this.ctx.storage.setAlarm(deadline);
    this.emit("caption_start", "start", "Caption Carl! Look at the screen and write your funniest caption!");
    await this.persist();
    this.broadcast();
  }

  private async beginCaptionVoting(state: RoomState): Promise<void> {
    if (!state.caption) return;
    if (Object.keys(state.caption.captions).length === 0) {
      const firstId = Object.keys(state.players)[0];
      if (firstId) state.caption.captions[firstId] = "No caption — speechless!";
    }
    state.caption.phase = "vote";
    state.caption.votes = {};
    state.caption.deadline = Date.now() + 24_000;
    await this.ctx.storage.setAlarm(state.caption.deadline);
    this.emit("caption_vote_start", "select", "Captions are in! Vote on your phone for the funniest Carl roast!");
    await this.persist();
    this.broadcast();
  }

  private async revealCaptionRound(state: RoomState): Promise<void> {
    if (!state.caption) return;
    await this.ctx.storage.deleteAlarm();
    const isFinalRound = state.caption.roundIndex === state.caption.totalRounds - 1;
    const ptsPerVote = isFinalRound ? 500 : 250;
    const lastPoints: Record<string, number> = {};
    for (const targetId of Object.values(state.caption.votes)) {
      lastPoints[targetId] = (lastPoints[targetId] || 0) + ptsPerVote;
      if (state.players[targetId]) {
        state.players[targetId].score += ptsPerVote;
        this.bumpStat(state.players[targetId], "captionVotes", 1);
      }
    }
    state.caption.lastPoints = lastPoints;
    state.caption.phase = "reveal";

    // Auto-archive all submitted captions + in-game votes to /caption-carl in background (instant reveal!)
    const scene = state.caption.scenes[state.caption.roundIndex];
    if (scene) {
      const archiveStub = this.env.PARTY_ROOM.getByName("__CAPTION_CARL_ARCHIVE__");
      const capItems = Object.entries(state.caption.captions)
        .filter(([, text]) => Boolean(text) && text !== "No caption — speechless!")
        .map(([pid, text]) => ({
          sceneId: scene.id,
          text,
          author: state.players[pid]?.name || "Family Player",
          initialVotes: Math.round((lastPoints[pid] || 0) / ptsPerVote),
          fromGame: true,
        }));
      if (capItems.length > 0) {
        this.ctx.waitUntil(
          Promise.all(
            capItems.map((item) =>
              archiveStub
                .fetch("https://archive.internal/?archive=add", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(item),
                })
                .catch(() => {})
            )
          )
        );
      }
    }
    const topEntry = Object.entries(lastPoints).sort((a, b) => b[1] - a[1])[0];
    if (scene) {
      const bestPid = topEntry?.[0] || Object.keys(state.caption.captions)[0];
      const bestText = bestPid ? state.caption.captions[bestPid] : "";
      if (bestText && bestText !== "No caption — speechless!") {
        const bestName = state.players[bestPid]?.name || "Player";
        this.pushNews(
          state,
          `HEMET EXCLUSIVE: ${bestName.toUpperCase()} ROASTED CARL WITH "${bestText.slice(0, 44).toUpperCase()}"!`
        );
        this.saveYearbookEntry(state, "caption", {
          sceneTitle: scene.title,
          sceneImage: scene.image,
          text: bestText,
          author: bestName,
          points: topEntry?.[1] || 0,
        });
      }
    }
    this.emit("caption_reveal", "fanfare", "Here come the results!");
    await this.persist();
    this.broadcast();
  }

  // ---- FAMILY FIBBAGE HELPERS ----
  private async startFibbage(state: RoomState): Promise<void> {
    this.resetRoundPowerups(state);
    const spice = state.spiceLevel || "pg";
    const pool =
      spice === "nc17"
        ? FIBBAGE_NC17
        : spice === "pg13"
        ? FIBBAGE_PG13
        : FIBBAGE_QUESTIONS;
    const questions = this.pickFresh(state, `fibbage:${spice}`, pool, 3, (q) => q.id);
    const deadline = Date.now() + 35_000;

    state.mode = "fibbage";
    state.napkin = null;
    state.trivia = null;
    state.blankout = null;
    state.gauntlet = null;
    state.xmasclips = null;
    state.mostlikely = null;
    state.bargain = null;
    state.telephone = null;
    state.caption = null;
    state.awards = null;
    state.fibbage = {
      phase: "write",
      roundIndex: 0,
      totalRounds: questions.length,
      questions,
      deadline,
      lies: {},
      options: [],
      votes: {},
      lastPoints: {},
      lastFooledBy: {},
    };
    await this.ctx.storage.setAlarm(deadline);
    this.emit(
      "fibbage_start",
      "start",
      `Family Fibbage! Write a believable fake answer to fool the room! ${questions[0].prompt.replace(/_+/g, "blank")}`
    );
    await this.persist();
    this.broadcast();
  }

  private async beginFibbageVoting(state: RoomState): Promise<void> {
    if (!state.fibbage) return;
    const q = state.fibbage.questions[state.fibbage.roundIndex];
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    const truthNorm = norm(q.truth);

    const byNorm = new Map<string, FibbageOption>();
    byNorm.set(truthNorm, {
      id: "truth",
      text: q.truth,
      authorIds: [],
      isTruth: true,
    });

    for (const [pid, text] of Object.entries(state.fibbage.lies)) {
      const n = norm(text);
      if (!n || n === truthNorm) continue;
      const existing = byNorm.get(n);
      if (existing) {
        existing.authorIds.push(pid);
      } else {
        byNorm.set(n, {
          id: `lie_${pid}`,
          text,
          authorIds: [pid],
          isTruth: false,
        });
      }
    }

    let decoyIdx = 0;
    for (const d of shuffle(q.decoys)) {
      if (byNorm.size >= 4) break;
      const n = norm(d);
      if (!byNorm.has(n)) {
        byNorm.set(n, {
          id: `decoy_${decoyIdx++}`,
          text: d,
          authorIds: [],
          isTruth: false,
        });
      }
    }

    state.fibbage.options = shuffle(Array.from(byNorm.values()));
    state.fibbage.votes = {};
    state.fibbage.phase = "vote";
    state.fibbage.deadline = Date.now() + 20_000;
    await this.ctx.storage.setAlarm(state.fibbage.deadline);
    this.emit("fibbage_vote_start", "select", "All lies are in! Spot the REAL truth on your phone!");
    await this.persist();
    this.broadcast();
  }

  private async revealFibbageRound(state: RoomState): Promise<void> {
    if (!state.fibbage) return;
    await this.ctx.storage.deleteAlarm();
    const isFinalRound = state.fibbage.roundIndex === state.fibbage.totalRounds - 1;
    const mult = isFinalRound ? 2 : 1;
    const truthPts = 1000 * mult;
    const foolPts = 500 * mult;

    const lastPoints: Record<string, number> = {};
    const lastFooledBy: Record<string, string[]> = {};

    for (const [voterId, optId] of Object.entries(state.fibbage.votes)) {
      const voter = state.players[voterId];
      const opt = state.fibbage.options.find((o) => o.id === optId);
      if (!voter || !opt) continue;
      if (opt.isTruth) {
        lastPoints[voterId] = (lastPoints[voterId] || 0) + truthPts;
        voter.score += truthPts;
        voter.streak = (voter.streak || 0) + 1;
        this.bumpStat(voter, "crowdMatches", 1);
      } else {
        voter.streak = 0;
        for (const authorId of opt.authorIds) {
          const author = state.players[authorId];
          if (!author || authorId === voterId) continue;
          lastPoints[authorId] = (lastPoints[authorId] || 0) + foolPts;
          author.score += foolPts;
          this.bumpStat(author, "fibsFooled", 1);
          if (!lastFooledBy[authorId]) lastFooledBy[authorId] = [];
          lastFooledBy[authorId].push(voter.name);
        }
      }
    }

    state.fibbage.lastPoints = lastPoints;
    state.fibbage.lastFooledBy = lastFooledBy;
    state.fibbage.phase = "reveal";
    const bestLiar = Object.entries(lastFooledBy).sort((a, b) => b[1].length - a[1].length)[0];
    if (bestLiar && state.players[bestLiar[0]]) {
      this.pushNews(
        state,
        `BLUFF SCANDAL: ${state.players[bestLiar[0]].name.toUpperCase()} FOOLED ${bestLiar[1].join(" & ").toUpperCase()} IN FIBBAGE!`
      );
    }
    const q = state.fibbage.questions[state.fibbage.roundIndex];
    this.emit("fibbage_reveal", "fanfare", `The real truth is ${q.truth}! ${q.funFact}`);
    await this.persist();
    this.broadcast();
  }

  // ---- TWO TRUTHS & A LIE HELPERS ----
  private async startTwoTruths(state: RoomState): Promise<void> {
    this.resetRoundPowerups(state);
    const ids = shuffle(this.activePlayerIds(state));
    const spotlightOrder = ids.length > 0 ? ids : shuffle(Object.keys(state.players));
    const deadline = Date.now() + 90_000;

    state.mode = "twotruths";
    state.napkin = null;
    state.trivia = null;
    state.blankout = null;
    state.gauntlet = null;
    state.xmasclips = null;
    state.mostlikely = null;
    state.bargain = null;
    state.telephone = null;
    state.caption = null;
    state.fibbage = null;
    state.awards = null;
    state.twotruths = {
      phase: "write",
      roundIndex: 0,
      totalRounds: spotlightOrder.length,
      spotlightOrder,
      deadline,
      submissions: {},
      submitted: {},
      statements: [],
      votes: {},
      lastPoints: {},
    };
    await this.ctx.storage.setAlarm(deadline);
    this.emit(
      "twotruths_start",
      "start",
      "Two Truths and a Lie! Everyone grab your phone — you have 90 seconds to write two truths and one sneaky lie!"
    );
    await this.persist();
    this.broadcast();
  }

  private async beginTwoTruthsVoting(state: RoomState): Promise<void> {
    if (!state.twotruths) return;
    // When moving out of the simultaneous write phase, spotlight everyone who submitted (shuffled)!
    if (state.twotruths.phase === "write") {
      const submittedIds = Object.keys(state.twotruths.submissions || {}).filter((id) => Boolean(state.players[id]));
      if (submittedIds.length > 0) {
        state.twotruths.spotlightOrder = shuffle(submittedIds);
        state.twotruths.totalRounds = state.twotruths.spotlightOrder.length;
        state.twotruths.roundIndex = 0;
      }
    }
    const spotId = state.twotruths.spotlightOrder[state.twotruths.roundIndex];
    const sub = spotId ? state.twotruths.submissions?.[spotId] : undefined;
    const t1 = sub?.truth1 || "I secretly love eating leftover holiday pie for breakfast";
    const t2 = sub?.truth2 || "I have definitely looked up the rules to a board game mid-match";
    const l = sub?.lie || "I once arm-wrestled Carl in Hemet and won";
    state.twotruths.statements = shuffle([
      { id: "s_t1", text: t1, isLie: false },
      { id: "s_t2", text: t2, isLie: false },
      { id: "s_lie", text: l, isLie: true },
    ]);
    state.twotruths.votes = {};
    state.twotruths.lastPoints = {};
    state.twotruths.phase = "vote";
    state.twotruths.deadline = Date.now() + 22_000;
    await this.ctx.storage.setAlarm(state.twotruths.deadline);
    const spot = state.players[spotId];
    this.emit(
      "twotruths_vote_start",
      "select",
      `Spotlight on ${spot?.name || "the next player"}! Read their three statements and spot the sneaky lie on your phone!`
    );
    await this.persist();
    this.broadcast();
  }

  private async revealTwoTruthsRound(state: RoomState): Promise<void> {
    if (!state.twotruths) return;
    await this.ctx.storage.deleteAlarm();
    const isFinalRound = state.twotruths.roundIndex === state.twotruths.totalRounds - 1;
    const mult = isFinalRound ? 2 : 1;
    const spotId = state.twotruths.spotlightOrder[state.twotruths.roundIndex];
    const lieStmt = state.twotruths.statements.find((s) => s.isLie);
    const lastPoints: Record<string, number> = {};

    for (const [voterId, stmtId] of Object.entries(state.twotruths.votes)) {
      const voter = state.players[voterId];
      if (!voter) continue;
      if (lieStmt && stmtId === lieStmt.id) {
        const pts = 500 * mult;
        lastPoints[voterId] = (lastPoints[voterId] || 0) + pts;
        voter.score += pts;
        voter.streak = (voter.streak || 0) + 1;
        this.bumpStat(voter, "crowdMatches", 1);
      } else {
        voter.streak = 0;
        if (spotId && spotId !== voterId && state.players[spotId]) {
          const foolPts = 300 * mult;
          lastPoints[spotId] = (lastPoints[spotId] || 0) + foolPts;
          state.players[spotId].score += foolPts;
          this.bumpStat(state.players[spotId], "fibsFooled", 1);
        }
      }
    }

    state.twotruths.lastPoints = lastPoints;
    state.twotruths.phase = "reveal";
    this.emit("twotruths_reveal", "fanfare", "Here comes the big reveal! Who spotted the lie?");
    await this.persist();
    this.broadcast();
  }

  // ---- HOT TAKE SHOWDOWN HELPERS ----
  private async startHotTakes(state: RoomState): Promise<void> {
    this.resetRoundPowerups(state);
    const spice = state.spiceLevel || "pg";
    const pool =
      spice === "nc17"
        ? HOT_TAKES_NC17
        : spice === "pg13"
        ? HOT_TAKES_PG13
        : HOT_TAKES_PG;
    const prompts = this.pickFresh(state, `hottakes:${spice}`, pool, 4, (p) => p.id);
    const deadline = Date.now() + 16_000;
    state.mode = "hottakes";
    state.hottakes = {
      phase: "vote",
      roundIndex: 0,
      totalRounds: prompts.length,
      prompts,
      deadline,
      votes: {},
      lastPoints: {},
    };
    await this.ctx.storage.setAlarm(deadline);
    this.emit(
      "hottakes_start",
      "start",
      `Hot Take Showdown! Match the majority to score, or stand completely alone as the lone rebel for a bonus. ${prompts[0].question}`
    );
    await this.persist();
    this.broadcast();
  }

  private async revealHotTakeRound(state: RoomState): Promise<void> {
    if (!state.hottakes) return;
    await this.ctx.storage.deleteAlarm();
    const isFinalRound = state.hottakes.roundIndex === state.hottakes.totalRounds - 1;
    const mult = isFinalRound ? 2 : 1;

    const yesIds = Object.entries(state.hottakes.votes)
      .filter(([, v]) => v === "yes")
      .map(([id]) => id);
    const noIds = Object.entries(state.hottakes.votes)
      .filter(([, v]) => v === "no")
      .map(([id]) => id);

    const lastPoints: Record<string, number> = {};
    let verdict: "yes" | "no" | "split" | "rebel" = "split";
    let rebelName: string | undefined;

    if (yesIds.length === noIds.length && yesIds.length > 0) {
      // Perfect 50/50 Split — EVERYONE gets Chaos Bonus!
      verdict = "split";
      for (const pid of [...yesIds, ...noIds]) {
        const pts = 500 * mult;
        lastPoints[pid] = pts;
        if (state.players[pid]) state.players[pid].score += pts;
      }
    } else if (yesIds.length + noIds.length >= 3 && (yesIds.length === 1 || noIds.length === 1)) {
      // Lone Rebel Twist — The ONE brave outlier steals +600 Boldness Bonus, majority still gets +300!
      verdict = "rebel";
      const rebelId = yesIds.length === 1 ? yesIds[0] : noIds[0];
      const majIds = yesIds.length === 1 ? noIds : yesIds;
      rebelName = state.players[rebelId]?.name;
      const rebelPts = 600 * mult;
      lastPoints[rebelId] = rebelPts;
      if (state.players[rebelId]) {
        state.players[rebelId].score += rebelPts;
        this.bumpStat(state.players[rebelId], "loneWolves", 1);
      }
      for (const pid of majIds) {
        const pts = 300 * mult;
        lastPoints[pid] = pts;
        if (state.players[pid]) {
          state.players[pid].score += pts;
          this.bumpStat(state.players[pid], "crowdMatches", 1);
        }
      }
    } else {
      verdict = yesIds.length >= noIds.length ? "yes" : "no";
      const winners = verdict === "yes" ? yesIds : noIds;
      for (const pid of winners) {
        const pts = 400 * mult;
        lastPoints[pid] = pts;
        if (state.players[pid]) {
          state.players[pid].score += pts;
          this.bumpStat(state.players[pid], "crowdMatches", 1);
        }
      }
    }

    state.hottakes.lastPoints = lastPoints;
    state.hottakes.verdict = verdict;
    state.hottakes.rebelName = rebelName;
    state.hottakes.phase = "reveal";
    const announce =
      verdict === "split"
        ? "Perfect 50-50 split! Chaos bonus for everyone!"
        : verdict === "rebel" && rebelName
        ? `Lone Rebel alert! ${rebelName} stood completely alone and scored the boldness bonus!`
        : "The family has spoken! Check out the verdict!";
    if (verdict === "rebel" && rebelName) {
      this.pushNews(state, `HOT TAKE REBEL: ${rebelName.toUpperCase()} STOOD ALONE AND STOLE THE BOLDNESS BONUS!`);
    } else if (verdict === "split") {
      this.pushNews(state, `COUCH DIVIDED: EXACT 50/50 CHAOS SPLIT IN HOT TAKE SHOWDOWN!`);
    }
    this.emit("hottakes_reveal", verdict === "rebel" ? "streak" : "fanfare", announce);
    await this.persist();
    this.broadcast();
  }

  // ---- END-OF-NIGHT REAL-STAT FAMILY AWARDS ----
  private async startAwards(state: RoomState): Promise<void> {
    await this.ctx.storage.deleteAlarm();
    const players = Object.values(state.players);
    if (players.length === 0) return;

    const pickBest = (fn: (p: Player) => number, fallbackIdx: number) => {
      const sorted = [...players].sort((a, b) => fn(b) - fn(a));
      return fn(sorted[0]) > 0 ? sorted[0] : players[fallbackIdx % players.length];
    };

    const mvp = [...players].sort((a, b) => b.score - a.score)[0];
    const fastest = pickBest((p) => p.stats?.firstPlaceCount || 0, 1);
    const memeLord = pickBest((p) => (p.stats?.captionVotes || 0) + (p.stats?.telephoneWins || 0), 2);
    const hype = pickBest((p) => (p.stats?.reactionsSent || 0) + (p.stats?.carlAttacksSent || 0), 3);
    const mindReader = pickBest((p) => p.stats?.crowdMatches || 0, 0);
    const loneWolf = pickBest((p) => (p.stats?.loneWolves || 0) + (p.stats?.carlCaught || 0), players.length - 1);

    const awards: AwardEntry[] = [
      {
        emoji: "👑",
        title: "GRAND FAMILY CHAMPION",
        subtitle: "Undisputed ruler of the living room",
        winnerId: mvp.id,
        winnerName: mvp.name,
        winnerAvatar: mvp.avatar,
        statLabel: `${mvp.score} total pts`,
      },
      {
        emoji: "⚡",
        title: "FASTEST FINGERS",
        subtitle: "Locked in before anyone finished reading",
        winnerId: fastest.id,
        winnerName: fastest.name,
        winnerAvatar: fastest.avatar,
        statLabel: fastest.stats?.firstPlaceCount ? `${fastest.stats.firstPlaceCount}x 1st place` : "Lightning reflex",
      },
      {
        emoji: "🖼️",
        title: "CAPTION CARL CHAMPION",
        subtitle: "Elite roasts, killer puns & chaotic doodles",
        winnerId: memeLord.id,
        winnerName: memeLord.name,
        winnerAvatar: memeLord.avatar,
        statLabel: ((memeLord.stats?.captionVotes || 0) + (memeLord.stats?.telephoneWins || 0)) > 0
          ? `${(memeLord.stats?.captionVotes || 0) + (memeLord.stats?.telephoneWins || 0)} comedy wins`
          : "Pure comedy",
      },
      {
        emoji: "😂",
        title: "CROWD HYPE & CHAOS",
        subtitle: "Most reactions & Crazy Carl ambushes",
        winnerId: hype.id,
        winnerName: hype.name,
        winnerAvatar: hype.avatar,
        statLabel: ((hype.stats?.reactionsSent || 0) + (hype.stats?.carlAttacksSent || 0)) > 0
          ? `${hype.stats?.reactionsSent || 0} reactions • ${hype.stats?.carlAttacksSent || 0} Carl attacks`
          : "Life of the party",
      },
      {
        emoji: "🧠",
        title: "FAMILY MIND-READER",
        subtitle: "Knows this family way too well",
        winnerId: mindReader.id,
        winnerName: mindReader.name,
        winnerAvatar: mindReader.avatar,
        statLabel: mindReader.stats?.crowdMatches ? `${mindReader.stats.crowdMatches} crowd calls` : "Psychic vibes",
      },
      {
        emoji: "🌵",
        title: "HONORARY HEMET RESIDENT",
        subtitle: "Biggest Lone Wolf & Crazy Carl magnet",
        winnerId: loneWolf.id,
        winnerName: loneWolf.name,
        winnerAvatar: loneWolf.avatar,
        statLabel: "Carl saved you a lawn chair",
      },
    ];

    state.mode = "awards";
    state.napkin = null;
    state.trivia = null;
    state.blankout = null;
    state.gauntlet = null;
    state.xmasclips = null;
    state.mostlikely = null;
    state.bargain = null;
    state.telephone = null;
    state.caption = null;
    state.fibbage = null;
    state.twotruths = null;
    state.awards = { awards };

    this.saveYearbookEntry(state, "awards", {
      awards,
      leaderboard: [...players]
        .sort((a, b) => b.score - a.score)
        .map((p) => ({ name: p.name, title: p.title, avatar: p.avatar, score: p.score })),
    });

    this.emit("awards_ceremony", "victory", "Welcome to the Mitrak Family Awards! Let's hand out some trophies!", mvp.characterId);
    await this.persist();
    this.broadcast();
  }
}
