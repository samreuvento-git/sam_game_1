/* =====================================================================
   2D Swordsman Duel — split into sword_fighting/{css,js,images,sound}.
   Sections: CONFIG · DOM · FIGHTERS · AUDIO · COMBAT · AI · MATCH FLOW
             UPDATE · DRAW · CONTROLS
   ===================================================================== */

const canvas = document.getElementById('game');
const mainCtx = canvas.getContext('2d', { alpha: false });
let ctx = mainCtx;
const W = 960, H = 540, GROUND = 460;
const assetUrl = rel => new URL('sword_fighting/' + rel, document.baseURI).href;

/* ---------------- CONFIG ---------------- */
const PLAYER_SPEED = 315;
const AI_SPEED = 275;
const MIN_DIST = 118;          // the fighters never get closer than this
const ATTACK_RANGE = 215;      // base reach; each weapon adds its own .reach
const GRAVITY = 2300;          // heavier gravity = shorter jump
const JUMP_VELOCITY = 680;     // ~100px high hop
const BLOCK_TIME = 0.75;       // how long a block is held
const BLOCK_COOLDOWN = 2.0;    // cooldown between blocks (player and AI)
const BLOCK_STAMINA = 14;      // stamina spent raising guard
const BLOCK_GAIN_STAMINA = 20; // stamina gained on a successful block
const BLOCK_RECOIL_TIME = 0.56; // heavy-blow recoil duration after blocking
const JUMP_STAMINA = 15;       // stamina spent jumping (every character)
const STAMINA_DELAY = 1.0;     // pause 1.0s before stamina starts regenerating
const SPECIAL_MIN_FRAC = 0.60; // need >= 60% stamina to trigger a special move
const DAGGER_DASH_CROUCH_TIME = 0.5;  // ninja crouches for 0.5s before dashing
const DAGGER_DASH_TIME = 0.1;         // dash-through duration
const DAGGER_DASH_DIST_FRAC = 0.40;   // fixed dash distance: 40% of the map (W)
const DAGGER_BARRAGE_HITS = 5;        // dagger barrage hits on a dash-through
const DAGGER_BARRAGE_DMG = 40;        // total barrage damage (8 per hit)
const DAGGER_BARRAGE_DUR = 1.0;       // persistent white slashes duration after dash (1.0s)
const TORNADO_DUR = 2.5;              // tornado special lasts a fixed 2.5s
const TORNADO_SPEED_MAX = 1.5;        // ramp: 0.5x -> 1.5x over TORNADO_DUR
const TORNADO_DMG_TAKEN = 0.5;        // spinner takes 0.5x incoming damage
const TORNADO_MAX_DMG = 50;           // total max damage dealt by a full tornado
const READY_PULSE_TIME = 0.42; // growing 30%-opacity echo when a cooldown ends
const VULN_TIME = 1.0;         // punished window after a whiffed block
const STUN_TIME = 1.5;         // attacker is stunned when his hit is blocked
const CRIT_MULT = 1.5;         // critical damage multiplier
const CRIT_COOLDOWN_MULT = 1.5;// critical cooldown multiplier (of weapon cooldown)
const AI_MAX_HP = 100;         // default Enemy HP (same as player: Knight = 100)
const HIT_TIMING = 0.55;       // fraction of the swing at which damage lands
const WALK_RATE = 13;          // leg-cycle speed while walking

/* PALETTE — the colours used in more than one place, so a hex value is written
   exactly once. Colours used a single time are left as literals: naming them
   would add indirection without removing duplication. (The CSS above cannot
   read these, so it keeps its own hex values.)
   Verified safe by tests/visual.js: every pose hash must survive this.       */
const PALETTE = {
  gold:        '#f4d03f',   // belt, sword guard, victory sparks, setup caption
  brightYellow:'#ffeb3b',   // damage text, crit arc, torch core
  sparkGold:   '#ffd54f',   // sparks off an unguarded hit
  flashRed:    '#ff5252',   // hit flash ring and crit sparks
  vulnOrange:  '#ff8a65',   // damage on an open opponent
  blockBlue:   '#7ec8ff',   // "BLOCKED!" text and its sparks
  steel:       '#7f8c8d',   // chainmail base, axe head outline, helmet trim
  steelMid:    '#95a5a6',   // helmet dome, chest shield, shield cross-hatch
  steelPale:   '#bdc3c7',   // axe head fill, the off-hand dagger blade
  steelLight:  '#ecf0f1',   // blade steel, chest-shield inlay
  shieldBlue:  '#2e86c1',   // round blue steel shield face
  blueLight:   '#5dade2',   // block-timer bar (and the player's trim)
  redDark:     '#c0392b',   // the AI's primary, axe-head rivet, viking beard
  redLight:    '#e74c3c',   // the AI's highlight
  ninjaDark:   '#1c2833',   // ninja tunic and hood
  ninjaMid:    '#2c3e50',   // ninja wrap highlights
  horn:        '#f5eef8',   // viking helmet horns
  bronzeDark:  '#a04000',   // dagger cross-guard
  shieldRimL:  '#e4e6f2',   // heater shield steel rim (light left half)
  shieldRimR:  '#b3b8c9',   // heater shield steel rim (shaded right half)
  shieldWoodL: '#bc7a4f',   // heater shield wood center (light left half)
  shieldWoodR: '#9b5f3a',   // heater shield wood center (shaded right half)
  shieldEmpty: '#222733',   // empty recess when block is on cooldown
  skin:        '#f1c27d',   // face and fists
  walnut:      '#5d4037'    // grip wrap and the floorboards
};

/* LAYOUT — geometry that used to be scattered as bare arithmetic.
   ARENA  the strip of floor a fighter may occupy.
   BODY   offsets measured on the fighter, whose origin sits at its feet.
   FX     where effects are spawned and how floating text looks. */
const ARENA = { minX: 80, maxX: W - 80, wrapMargin: 36 };
const BODY = {
  torsoY: 105,     // chest height — the anchor for hit sparks and rings
  hitRing: 52,     // flash ring on taking a hit
  vulnRing: 54     // pulsing ring while vulnerable
};
const FX = {
  y: {
    torso: GROUND - BODY.torsoY,   // sparks come off the chest
    block: GROUND - 185,           // "BLOCKED!" floats above the head
    crit: GROUND - 195,            // "CRITICAL!" floats highest of all
    hit: GROUND - 175,             // ordinary damage numbers
    victory: GROUND - 120,
    takeoff: GROUND - 4,           // dust when a jump begins
    landing: GROUND - 2            // dust when a jump ends
  },
  /* One preset per floating-text event, so a colour can never be paired with
     the wrong font size the way two parallel ternaries used to allow. */
  text: {
    hit:        { color: PALETTE.brightYellow, size: 20, life: 0.9 },
    vuln:       { color: PALETTE.vulnOrange, size: 22, life: 0.9 },
    crit:       { color: PALETTE.brightYellow, size: 27, life: 1.1 },
    block:      { color: PALETTE.blockBlue, size: 22, life: 1.0 }
  }
};

/* BALANCE — damage is FLAT (no random rolls) so every hit is predictable.
   Compensates for the 120 / 100 / 90 HP gap (+ reach & speed differences):
     Knight (sword)   100 HP | 20 / 1.00s = 20.0 raw DPS | 1.00x spd | 1.00 weight | +0 reach
     Viking (axe)     120 HP | 21 / 1.60s = 13.1 raw DPS | 0.85x spd | 1.40 weight | +25 reach
     Ninja  (daggers)  90 HP | 11->17 @ 0.30/0.45s = 37.3 raw DPS | 1.20x spd | 0.75 weight | -15 reach
   Weight is an invisible stat dividing knockback received (critting/staggering).
   A critical hit is 1.5x normal damage and costs 1.5x the weapon's cooldown. */
const WEAPONS = {
  sword:  { name: 'Sword & Shield', icon: '⚔️', hp: 100, dmg: 20, critDmg: 30,
            maxStamina: 100, atkStamina: 20, hitDrain: 18, blockDrain: 15, staminaRegen: 14, // attack costs 20 stam
            attackDuration: 0.35, critDuration: 0.3, bladeLen: 64, reach: 0, speedMult: 1.0, weight: 1.0,
            cooldown: 1.0, shield: 'round', blockStance: 'shield', slashRadius: 54 },
  axe:    { name: 'Axe',            icon: '🪓', hp: 120, dmg: 21, critDmg: 32,
            maxStamina: 115, atkStamina: 20, hitDrain: 25, blockDrain: 20, staminaRegen: 12, // attack costs 20 stam
            attackDuration: 0.5, critDuration: 0.42, bladeLen: 82, reach: 25, speedMult: 0.85, weight: 1.4,
            cooldown: 1.6, shield: 'none', blockStance: 'vertical-haft', slashRadius: 66 },
  dagger: { name: 'Daggers',        icon: '🗡️', hp: 90, dmg: 11, dmg2: 17, critDmg: 17,
            daggerCombo: true,   // the only weapon with a ① -> ② combo
            maxStamina: 90, atkStamina: 10, hitDrain: 10, blockDrain: 7, staminaRegen: 18, // both dagger stabs cost 10 stam
            attackDuration: 0.25, critDuration: 0.2, bladeLen: 34, reach: -15, speedMult: 1.2, weight: 0.75,
            cooldown: 0.3, shield: 'none', blockStance: 'crossed', slashRadius: 42,
            /* The dagger combo. Stab ① opens it; stab ② becomes usable
               d2Unlock seconds later and stays usable until comboWindow seconds
               after ①. Attack again after the window closes and the combo is
               gone — you stab with ① again and start from the beginning.
               Once ② lands, ① needs d1Lockout seconds to come back.            */
            d2Unlock: 0.3, comboWindow: 0.75, d1Lockout: 0.45 }
};

/* ---------------- DOM ---------------- */
/* ---------------- CUSTOM WEAPON ICONS (embedded, replaces emojis only) ---------------- */
const WEAPON_ICONS = {
  sword:  assetUrl('images/weapon-sword.png'),
  axe:    assetUrl('images/weapon-axe.png'),
  dagger: assetUrl('images/weapon-dagger.png')
};
function iconHtml(kind) {
  return '<img class="wpn-icon" src="' + WEAPON_ICONS[kind] + '" alt="">';
}
document.querySelectorAll('img.wpn-icon[data-icon]').forEach(el => {
  el.src = WEAPON_ICONS[el.dataset.icon];
});
const SPECIAL_ICONS = {
  sword:  { idle: assetUrl('images/special-sword-idle.webp'), burn: assetUrl('images/special-sword-burn.webp') },
  axe:    { idle: assetUrl('images/special-axe-idle.webp'), burn: assetUrl('images/special-axe-burn.webp') },
  dagger: { idle: assetUrl('images/special-dagger-idle.webp'), burn: assetUrl('images/special-dagger-burn.webp') }
};
Object.values(SPECIAL_ICONS).forEach(s => {
  const im = new Image();
  im.onload = () => {
    try {
      const c = document.createElement('canvas');
      c.width = im.naturalWidth || 128; c.height = im.naturalHeight || 128;
      const g = c.getContext('2d');
      g.filter = 'grayscale(85%) brightness(72%)';
      g.drawImage(im, 0, 0, c.width, c.height);
      s.idleDim = c.toDataURL();
    } catch (e) {}
  };
  im.src = s.idle;
  new Image().src = s.burn;
});
const pSpecialHud = document.getElementById('pSpecialHud');
const aSpecialHud = document.getElementById('aSpecialHud');


const statusEl = document.getElementById('status');
const winnerEl = document.getElementById('winner');
const winnerTitle = document.getElementById('winnerTitle');
const winnerText = document.getElementById('winnerText');
const winnerMedal = document.getElementById('winnerMedal');
const winnerWinnerStat = document.getElementById('winnerWinnerStat');
const winnerSurvivorStat = document.getElementById('winnerSurvivorStat');
const winnerDurationStat = document.getElementById('winnerDurationStat');
const winnerDeeds = document.getElementById('winnerDeeds');
const rematchBtn = document.getElementById('rematchBtn');
const playAgainBtn = document.getElementById('playAgainBtn');
const startMatchBtn = document.getElementById('startMatchBtn');
const weaponSelect = document.getElementById('weaponSelect');
const menuOverlay = document.getElementById('menuOverlay');
const difficultyDescEl = document.getElementById('difficultyDesc');

/* Enemy difficulty tiers — chosen in the menu before each match.
   Every difficulty uses the character's base HP (hpMult: 1.00 — same rules as player). */
const DIFFICULTIES = {
  easy: {
    label: 'Easy', hpMult: 1.00, speed: 210,
    blockChance: 0.25, blockRespect: 0.30, critChance: 0.25,
    attackPause: [0.85, 0.70], punishMult: 1.4, wrapChance: 0.08,
    desc: 'Slow reactions, swings into blocks, rarely crits. Great for learning the weapons.'
  },
  normal: {
    label: 'Normal', hpMult: 1.00, speed: 275,
    blockChance: 0.56, blockRespect: 0.85, critChance: 0.65,
    attackPause: [0.35, 0.55], punishMult: 3.0, wrapChance: 0.22,
    desc: 'Balanced timings, smart spacing, blocks often, and punishes openings.'
  },
  hard: {
    label: 'Hard', hpMult: 1.00, speed: 310,
    blockChance: 0.78, blockRespect: 0.95, critChance: 0.88,
    attackPause: [0.12, 0.26], punishMult: 4.5, wrapChance: 0.38,
    desc: 'Good timings, reads most blocks, flanks off map edges, and punishes mistakes fast.'
  },
  master: {
    label: 'Master', hpMult: 1.00, speed: 335,
    blockChance: 0.92, blockRespect: 0.99, critChance: 1.0,
    attackPause: [0.03, 0.13], punishMult: 6.0, wrapChance: 0.50,
    desc: 'Relentless reactions, near-perfect blocks, constant edge flanks, and brutal crits.'
  }
};
let enemyDifficulty = 'normal';
const getDiff = () => DIFFICULTIES[enemyDifficulty] || DIFFICULTIES.normal;
function enemyMaxHp() { return Math.round(WEAPONS[ai.weapon].hp * getDiff().hpMult); }
function difficultySummary() {
  const d = getDiff();
  return d.label + ' (' + enemyMaxHp() + ' HP) — ' + d.desc;
}

/* Match flow:  setup -> intro -> fighting -> over -> setup again.
   gameMode: 'ai' (1P vs Enemy AI) or '2p' (local 2P vs Friend).
   Weapons can only be picked in setup/over; they are LOCKED for the whole
   match. There are no rounds — a single duel decides the match. */
let gameState = 'setup';
let gameMode = 'ai';
// Online play state (see the ONLINE section). role: null | 'host' | 'guest'.
const net = {
  role: null, transport: null, connected: false, room: '', nick: '', peerNick: '',
  events: [], snaps: [], depth: 0, sendAcc: 0, pingAt: 0, pingMs: null, lastHeard: 0,
  held: { l: false, r: false }, connectTimer: 0, helloTimer: 0, ticker: null,
  matchStartedAt: 0, lastResult: null, failing: false
};
const fighting = () => gameState === 'fighting';

const INTRO_BEAT_DUR = 1.5;   // each warrior holds spotlight 1.5s (or press Space to advance)
let introTime = 0, introPhase = 0, introPhaseTime = 0;
let introCryP = false, introCryA = false;
let introBlueFocus = 0, introRedFocus = 0;
let introCryAgeP = -1, introCryAgeA = -1;

let time = 0, shake = 0, crowdExcite = 0, soundOn = true, audioCtx = null;
const koCam = { zoom: 1, x: W / 2, y: H / 2, bar: 0 };
const MAX_PARTICLES = 240;
let particles = [], texts = [], tornadoEvaps = [];
let finisher = null;   // active weapon-specific KO finisher animation
let last = performance.now();
let jumpBuffer = 0, p2JumpBuffer = 0;
let aiMove = 0;   // -1 closing in, +1 backing off, 0 holding (drives the status line)

const keys = { left: false, right: false };
const p2Keys = { left: false, right: false };

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

