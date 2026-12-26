/* ---------------- AUDIO ---------------- */
let battleSnareBuf = null, battleSnareCtx = null;
function ensureAudio() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    try {
      const res = audioCtx.resume();
      if (res && typeof res.then === 'function') {
        res.then(() => {
          if (soundOn && audioCtx && audioCtx.state === 'running' && musicTimer <= 0) {
            updateMusic(0.016);
          }
        }).catch(() => {});
      }
    } catch (e) {}
  }
}

// Unlock WebAudio on the very first click, tap, or keypress anywhere on the page.
['pointerdown', 'mousedown', 'touchstart', 'keydown', 'click'].forEach(evt => {
  window.addEventListener(evt, () => { if (soundOn) ensureAudio(); }, { capture: true, passive: true });
});

// Procedural medieval/heroic menu soundtrack (D Dorian / D minor, ~107 BPM).
const MENU_ARP_NOTES = [
  146.83, 220.00, 293.66, 349.23, // Dm: D3 A3 D4 F4
  130.81, 196.00, 261.63, 329.63, // C:  C3 G3 C4 E4
  116.54, 174.61, 233.08, 293.66, // Bb: Bb2 F3 Bb3 D4
  110.00, 164.81, 220.00, 277.18  // A:  A2 E3 A3 C#4
];
const MENU_BASS_NOTES = [73.42, 65.41, 58.27, 55.00]; // D2, C2, Bb1, A1
const MENU_HORN_MELODY = [
  440.00, 0, 392.00, 349.23, // A4 . G4 F4
  329.63, 0, 293.66, 329.63, // E4 . D4 E4
  349.23, 0, 392.00, 440.00, // F4 . G4 A4
  329.63, 0, 277.18, 0       // E4 . C#4 .
];

// Procedural combat soundtracks tailored to each battleground map (16-step loops).
const BATTLE_TRACKS = {
  colosseum: {
    stepDur: 0.19,
    arp:  [146.83, 220.00, 293.66, 220.00, 116.54, 174.61, 233.08, 174.61,
           130.81, 196.00, 261.63, 196.00, 110.00, 164.81, 220.00, 277.18],
    bass: [73.42, 58.27, 65.41, 55.00],
    lead: [293.66, 0, 349.23, 440.00, 392.00, 0, 349.23, 329.63,
           293.66, 0, 329.63, 349.23, 440.00, 0, 523.25, 440.00],
    kicks:  [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0],
    snares: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0]
  },
  village: {
    stepDur: 0.175,
    arp:  [164.81, 246.94, 329.63, 246.94, 174.61, 261.63, 349.23, 261.63,
           146.83, 220.00, 293.66, 220.00, 123.47, 185.00, 246.94, 311.13],
    bass: [82.41, 87.31, 73.42, 61.74],
    lead: [329.63, 349.23, 329.63, 0, 392.00, 349.23, 329.63, 293.66,
           329.63, 0, 440.00, 392.00, 349.23, 329.63, 293.66, 246.94],
    kicks:  [1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0],
    snares: [0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1, 1]
  },
  boat: {
    stepDur: 0.185,
    arp:  [130.81, 196.00, 261.63, 311.13, 103.83, 155.56, 207.65, 261.63,
           116.54, 174.61, 233.08, 293.66,  98.00, 146.83, 196.00, 246.94],
    bass: [65.41, 51.91, 58.27, 49.00],
    lead: [261.63, 0, 311.13, 392.00, 415.30, 392.00, 311.13, 293.66,
           349.23, 0, 392.00, 466.16, 392.00, 0, 293.66, 246.94],
    kicks:  [1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 1, 0],
    snares: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1]
  }
};
// Bright D-major triumphant victory anthem (loops while the victory screen is open).
const VICTORY_TRACK = {
  stepDur: 0.21,
  arp:  [293.66, 369.99, 440.00, 587.33, 220.00, 277.18, 329.63, 440.00,
         246.94, 293.66, 369.99, 493.88, 196.00, 246.94, 293.66, 392.00],
  bass: [146.83, 110.00, 123.47, 98.00],
  lead: [587.33, 0, 659.25, 739.99, 880.00, 0, 739.99, 659.25,
         587.33, 659.25, 739.99, 587.33, 440.00, 0, 493.88, 554.37],
  kicks:  [1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 1, 0],
  snares: [0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1, 1]
};
let musicTimer = 0, musicStep = 0, musicMode = '';

function playMusicNote(freq, type, dur, vol, cutoff) {
  const t = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(vol, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  if (cutoff) {
    const lp = audioCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(cutoff, t);
    osc.connect(lp); lp.connect(gain);
  } else {
    osc.connect(gain);
  }
  gain.connect(audioCtx.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}

function playDrumHit(startFreq, endFreq, dur, vol) {
  const t = audioCtx.currentTime;
  const drum = audioCtx.createOscillator(), dg = audioCtx.createGain();
  drum.type = 'sine';
  drum.frequency.setValueAtTime(startFreq, t);
  drum.frequency.exponentialRampToValueAtTime(endFreq, t + dur * 0.9);
  dg.gain.setValueAtTime(vol, t);
  dg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  drum.connect(dg); dg.connect(audioCtx.destination);
  drum.start(t); drum.stop(t + dur + 0.02);
}

function playSnareTick() {
  const dur = 0.06;
  if (!battleSnareBuf || battleSnareCtx !== audioCtx) {
    battleSnareCtx = audioCtx;
    battleSnareBuf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * dur), audioCtx.sampleRate);
    const ch = battleSnareBuf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length);
  }
  const t = audioCtx.currentTime;
  const src = audioCtx.createBufferSource(); src.buffer = battleSnareBuf;
  const bp = audioCtx.createBiquadFilter(); bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1850, t);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.02, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(bp); bp.connect(g); g.connect(audioCtx.destination);
  src.start(t);
}

function updateMusic(dt) {
  const victoryPlaying = gameState === 'over' &&
    winnerEl.classList.contains('win') && (!finisher || finisher.t >= finisher.dur);
  const mode = (gameState === 'setup' || gameState === 'map_select') ? 'menu'
    : gameState === 'fighting' ? ('battle:' + currentMap)
    : victoryPlaying ? 'victory' : '';
  if (!soundOn || !audioCtx || audioCtx.state !== 'running' || !mode) {
    musicTimer = 0;
    if (!mode) musicMode = '';
    return;
  }
  if (mode !== musicMode) {
    musicMode = mode;
    musicTimer = mode === 'victory' ? 0.60 : 0; // let initial fanfare & applause ring first
    musicStep = 0;
  }
  musicTimer -= dt;
  if (musicTimer > 0) return;

  try {
    const step = musicStep % 16;
    musicStep++;
    if (mode === 'menu') {
      musicTimer = 0.28;
      playMusicNote(MENU_ARP_NOTES[step], 'triangle', 0.34, 0.036, 0);
      if (step % 4 === 0) {
        playMusicNote(MENU_BASS_NOTES[step >> 2], 'triangle', 1.05, 0.055, 340);
        playDrumHit(92, 40, 0.18, 0.065);
      }
      const horn = MENU_HORN_MELODY[step];
      if (horn) playMusicNote(horn, 'sawtooth', 0.48, 0.022, 950);
    } else {
      const tr = mode === 'victory' ? VICTORY_TRACK : (BATTLE_TRACKS[currentMap] || BATTLE_TRACKS.colosseum);
      musicTimer = tr.stepDur;
      // Driving strings/lute ostinato & steady bass pulse on every half-bar.
      playMusicNote(tr.arp[step], 'triangle', tr.stepDur * 1.15, mode === 'victory' ? 0.036 : 0.032, 0);
      if (step % 2 === 0) playMusicNote(tr.bass[step >> 2], 'triangle', tr.stepDur * 1.9, 0.048, 320);
      if (tr.kicks[step]) playDrumHit(104, 38, 0.15, 0.058);
      if (tr.snares[step]) playSnareTick();
      const lead = tr.lead[step];
      if (lead) playMusicNote(lead, 'sawtooth', tr.stepDur * 1.8, mode === 'victory' ? 0.024 : 0.020, 1050);
    }
  } catch (e) {}
}
// whoosh of a swing
let slashNoiseBuf = null, slashNoiseCtx = null;
function playSlash() {
  if (!soundOn || !audioCtx) return;
  try {
    const dur = 0.14;
    if (!slashNoiseBuf || slashNoiseCtx !== audioCtx) {
      slashNoiseCtx = audioCtx;
      slashNoiseBuf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * dur), audioCtx.sampleRate);
      const data = slashNoiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const src = audioCtx.createBufferSource(); src.buffer = slashNoiseBuf;
    const filter = audioCtx.createBiquadFilter(); filter.type = 'bandpass';
    filter.frequency.setValueAtTime(3200, audioCtx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(350, audioCtx.currentTime + dur);
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    src.connect(filter); filter.connect(gain); gain.connect(audioCtx.destination); src.start();
  } catch (e) {}
}
// thud of a hit landing on armour
function playHit() {
  if (!soundOn || !audioCtx) return;
  try {
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(55, audioCtx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.25, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.14);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + 0.15);
  } catch (e) {}
}
// "TING" — a fighter raises its shield / axe / crossed daggers to block
function playTing() {
  if (!soundOn || !audioCtx) return;
  try {
    const t = audioCtx.currentTime;
    [1760, 2637].forEach((freq, i) => {
      const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(i === 0 ? 0.18 : 0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start(t); osc.stop(t + 0.55);
    });
  } catch (e) {}
}
// "TUN" — a blocked hit lands
function playTun() {
  if (!soundOn || !audioCtx) return;
  try {
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.18);
    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(t); osc.stop(t + 0.26);
    const osc2 = audioCtx.createOscillator(), g2 = audioCtx.createGain();
    osc2.type = 'square';
    osc2.frequency.setValueAtTime(300, t);
    osc2.frequency.exponentialRampToValueAtTime(90, t + 0.1);
    g2.gain.setValueAtTime(0.08, t);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc2.connect(g2); g2.connect(audioCtx.destination);
    osc2.start(t); osc2.stop(t + 0.13);
  } catch (e) {}
}


let sharedNoiseCtx = null, sharedNoiseRaw = null, sharedNoiseDecay = null, sharedClapBuf = null;
function getSharedNoiseBuf(decay) {
  if (!sharedNoiseRaw || sharedNoiseCtx !== audioCtx) {
    sharedNoiseCtx = audioCtx;
    const sr = audioCtx.sampleRate;
    const rawLen = Math.floor(sr * 2.6);
    sharedNoiseRaw = audioCtx.createBuffer(1, rawLen, sr);
    const rCh = sharedNoiseRaw.getChannelData(0);
    for (let i = 0; i < rawLen; i++) rCh[i] = Math.random() * 2 - 1;
    const decLen = Math.floor(sr * 0.72);
    sharedNoiseDecay = audioCtx.createBuffer(1, decLen, sr);
    const dCh = sharedNoiseDecay.getChannelData(0);
    for (let i = 0; i < decLen; i++) dCh[i] = rCh[i] * (1 - i / decLen);
    const clapLen = Math.floor(sr * 0.026);
    sharedClapBuf = audioCtx.createBuffer(1, clapLen, sr);
    const cCh = sharedClapBuf.getChannelData(0);
    for (let i = 0; i < clapLen; i++) cCh[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / clapLen, 1.8);
  }
  return decay ? sharedNoiseDecay : sharedNoiseRaw;
}

function createNoiseSource(dur, decay) {
  const src = audioCtx.createBufferSource();
  src.buffer = getSharedNoiseBuf(decay);
  return src;
}

// Sword Special — swirling 2.4s cyclone gust & wind rumble.
function playSpecialTornado() {
  if (!soundOn || !audioCtx) return;
  try {
    const t = audioCtx.currentTime, dur = 2.4;
    const ns = createNoiseSource(dur, false);
    const bp = audioCtx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.setValueAtTime(1.8, t);
    bp.frequency.setValueAtTime(320, t);
    bp.frequency.exponentialRampToValueAtTime(1350, t + 1.1);
    bp.frequency.exponentialRampToValueAtTime(420, t + dur);
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.14);
    gain.gain.linearRampToValueAtTime(0.18, t + 1.9);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    // Spinning wind gust modulation (LFO)
    const lfo = audioCtx.createOscillator(), lfoG = audioCtx.createGain();
    lfo.frequency.setValueAtTime(6.5, t);
    lfo.frequency.linearRampToValueAtTime(12.5, t + dur);
    lfoG.gain.setValueAtTime(220, t);
    lfo.connect(lfoG); lfoG.connect(bp.frequency);
    ns.connect(bp); bp.connect(gain); gain.connect(audioCtx.destination);
    ns.start(t); ns.stop(t + dur); lfo.start(t); lfo.stop(t + dur);
    // Deep vortex bass hum
    const sub = audioCtx.createOscillator(), subG = audioCtx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(92, t);
    sub.frequency.exponentialRampToValueAtTime(155, t + 1.2);
    sub.frequency.exponentialRampToValueAtTime(74, t + dur);
    subG.gain.setValueAtTime(0.001, t);
    subG.gain.linearRampToValueAtTime(0.14, t + 0.18);
    subG.gain.exponentialRampToValueAtTime(0.001, t + dur);
    sub.connect(subG); subG.connect(audioCtx.destination);
    sub.start(t); sub.stop(t + dur);
  } catch (e) {}
}

// Axe Special — fiery berserker roar, sub slam, and blazing ignition whoosh.
function playSpecialRage() {
  if (!soundOn || !audioCtx) return;
  try {
    const t = audioCtx.currentTime;
    // Heavy war-slam sub drop
    const sub = audioCtx.createOscillator(), subG = audioCtx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(150, t);
    sub.frequency.exponentialRampToValueAtTime(44, t + 0.42);
    subG.gain.setValueAtTime(0.32, t);
    subG.gain.exponentialRampToValueAtTime(0.001, t + 0.46);
    sub.connect(subG); subG.connect(audioCtx.destination);
    sub.start(t); sub.stop(t + 0.48);
    // Berserker war-horn fifth growl
    [110, 164.8].forEach((freq, i) => {
      const osc = audioCtx.createOscillator(), lp = audioCtx.createBiquadFilter(), g = audioCtx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq * 0.92, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t + 0.25);
      osc.frequency.exponentialRampToValueAtTime(freq, t + 0.85);
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(380, t);
      lp.frequency.exponentialRampToValueAtTime(1650, t + 0.22);
      lp.frequency.exponentialRampToValueAtTime(420, t + 0.90);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.14 : 0.09, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.92);
      osc.connect(lp); lp.connect(g); g.connect(audioCtx.destination);
      osc.start(t); osc.stop(t + 0.95);
    });
    // Crackling flame ignition burst
    const ns = createNoiseSource(0.70, true);
    const bp = audioCtx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.setValueAtTime(0.9, t);
    bp.frequency.setValueAtTime(460, t);
    bp.frequency.exponentialRampToValueAtTime(2400, t + 0.25);
    bp.frequency.exponentialRampToValueAtTime(750, t + 0.70);
    const ng = audioCtx.createGain();
    ng.gain.setValueAtTime(0.001, t);
    ng.gain.linearRampToValueAtTime(0.24, t + 0.06);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.70);
    ns.connect(bp); bp.connect(ng); ng.connect(audioCtx.destination);
    ns.start(t); ns.stop(t + 0.72);
  } catch (e) {}
}

// Ninja Special (0.5s crouch wind-up) — coiled tension blade shimmer.
function playSpecialDaggerCrouch() {
  if (!soundOn || !audioCtx) return;
  try {
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(380, t);
    osc.frequency.exponentialRampToValueAtTime(1180, t + 0.45);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.09, t + 0.20);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.47);
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start(t); osc.stop(t + 0.48);
    const ns = createNoiseSource(0.32, true);
    const hp = audioCtx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.setValueAtTime(1800, t);
    const ng = audioCtx.createGain();
    ng.gain.setValueAtTime(0.06, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    ns.connect(hp); hp.connect(ng); ng.connect(audioCtx.destination);
    ns.start(t); ns.stop(t + 0.34);
  } catch (e) {}
}

// Ninja Special (0.1s dash) — supersonic air-cut zip & steel glint.
function playSpecialDaggerDash() {
  if (!soundOn || !audioCtx) return;
  try {
    const t = audioCtx.currentTime;
    const ns = createNoiseSource(0.15, true);
    const bp = audioCtx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.setValueAtTime(2.2, t);
    bp.frequency.setValueAtTime(4600, t);
    bp.frequency.exponentialRampToValueAtTime(460, t + 0.14);
    const ng = audioCtx.createGain();
    ng.gain.setValueAtTime(0.28, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    ns.connect(bp); bp.connect(ng); ng.connect(audioCtx.destination);
    ns.start(t); ns.stop(t + 0.16);
    const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(2600, t);
    osc.frequency.exponentialRampToValueAtTime(920, t + 0.10);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start(t); osc.stop(t + 0.12);
  } catch (e) {}
}

// Ninja Special (1.0s barrage slashes) — razor-sharp escalating katana cut + impact snap.
function playSpecialDaggerSlash(step) {
  if (!soundOn || !audioCtx) return;
  try {
    const t = audioCtx.currentTime;
    const base = 1750 + (step || 0) * 260;
    const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 0.45, t + 0.13);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start(t); osc.stop(t + 0.15);
    const ns = createNoiseSource(0.12, true);
    const hp = audioCtx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.setValueAtTime(2400, t);
    const ng = audioCtx.createGain();
    ng.gain.setValueAtTime(0.22, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    ns.connect(hp); hp.connect(ng); ng.connect(audioCtx.destination);
    ns.start(t); ns.stop(t + 0.13);
    playHit();
  } catch (e) {}
}

// "FANFARE" — a short victory arpeggio (win) or descending two-note toll (lose).
// Synthesised like the other effects, so it needs no audio file and stays
// silent until the user has interacted (ensureAudio is called on input).
// Synthesised crowd applause + cheering swell (procedural WebAudio noise + clap snaps).
function playApplause() {
  if (!soundOn || !audioCtx) return;
  try {
    const t0 = audioCtx.currentTime;
    const dur = 2.6;
    const buf = getSharedNoiseBuf(false);

    // 1. Mid-band crowd applause roar bed
    const bed = audioCtx.createBufferSource(); bed.buffer = buf;
    const bp = audioCtx.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1350, t0); bp.Q.setValueAtTime(0.85, t0);
    const bg = audioCtx.createGain();
    bg.gain.setValueAtTime(0.0001, t0);
    bg.gain.linearRampToValueAtTime(0.095, t0 + 0.18);
    bg.gain.linearRampToValueAtTime(0.072, t0 + 1.10);
    bg.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    bed.connect(bp); bp.connect(bg); bg.connect(audioCtx.destination);
    bed.start(t0); bed.stop(t0 + dur);

    // 2. Warm low stadium cheer swell
    const cheer = audioCtx.createBufferSource(); cheer.buffer = buf;
    const lp = audioCtx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, t0);
    const cg = audioCtx.createGain();
    cg.gain.setValueAtTime(0.0001, t0);
    cg.gain.linearRampToValueAtTime(0.065, t0 + 0.22);
    cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.3);
    cheer.connect(lp); lp.connect(cg); cg.connect(audioCtx.destination);
    cheer.start(t0); cheer.stop(t0 + 2.35);

    // 3. Staggered individual hand-claps across the crowd
    const clapBuf = sharedClapBuf;
    for (let k = 0; k < 24; k++) {
      const ct = t0 + 0.04 + k * 0.085 + Math.random() * 0.05;
      const env = 0.055 * (1 - k / 30);
      const src = audioCtx.createBufferSource(); src.buffer = clapBuf;
      const cbp = audioCtx.createBiquadFilter(); cbp.type = 'bandpass';
      cbp.frequency.setValueAtTime(950 + Math.random() * 1250, ct);
      cbp.Q.setValueAtTime(1.6, ct);
      const cg2 = audioCtx.createGain();
      cg2.gain.setValueAtTime(env, ct);
      cg2.gain.exponentialRampToValueAtTime(0.0001, ct + 0.025);
      src.connect(cbp); cbp.connect(cg2); cg2.connect(audioCtx.destination);
      src.start(ct); src.stop(ct + 0.03);
    }
  } catch (e) {}
}

// "FANFARE" — triumphant D-major fanfare + applause (win) or solemn descending toll (lose).
function playFanfare(win) {
  if (!soundOn || !audioCtx) return;
  try {
    const t0 = audioCtx.currentTime;
    const notes = win
      ? [[587.33, 0.00, 0.16], [739.99, 0.11, 0.16], [880.00, 0.22, 0.16], [1174.66, 0.33, 0.55]]
      : [[392.00, 0.00, 0.30], [261.63, 0.28, 0.55]];
    if (win) {
      playApplause();
      playDrumHit(115, 42, 0.22, 0.085);
    }
    notes.forEach(([freq, delay, dur], i) => {
      const t = t0 + delay;
      const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
      osc.type = win ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(win ? 0.18 : 0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start(t); osc.stop(t + dur + 0.05);
      if (win && i === notes.length - 1) {   // celebratory fifth & octave shimmer on final note
        [freq * 1.5, freq * 2].forEach(hf => {
          const harm = audioCtx.createOscillator(), hg = audioCtx.createGain();
          harm.type = 'sine'; harm.frequency.setValueAtTime(hf, t);
          hg.gain.setValueAtTime(0.055, t);
          hg.gain.exponentialRampToValueAtTime(0.001, t + dur);
          harm.connect(hg); hg.connect(audioCtx.destination);
          harm.start(t); harm.stop(t + dur + 0.05);
        });
      }
    });
  } catch (e) {}
}


const BATTLE_CRIES = {
  sword:  { player: 'DEUS VULT!',   enemy: 'FOR SALADIN!' },
  axe:    { player: 'VALHALLA!',    enemy: "ZA RUS'!" },
  dagger: { player: 'EI!',          enemy: 'KAKUGO!' }
};

// Spoken battle cries via recorded audio for all 6 warriors (& Web Speech API fallback).
const CRY_CLIPS = {
  'sword:player':  { audio: new Audio(assetUrl('sound/cry-crusader.mp3')), vol: 0.35 },
  'sword:enemy':   { audio: new Audio(assetUrl('sound/cry-saracen.mp3')),  vol: 0.21 },
  'axe:player':    { audio: new Audio(assetUrl('sound/cry-norse.mp3')),    vol: 0.27, rate: 1.5 },
  'axe:enemy':     { audio: new Audio(assetUrl('sound/cry-rus.mp3')),      vol: 0.22 },
  'dagger:player': { audio: new Audio(assetUrl('sound/cry-shinobi.mp3')),  vol: 0.22 },
  'dagger:enemy':  { audio: new Audio(assetUrl('sound/cry-samurai.mp3')),  vol: 0.17 }
};
Object.values(CRY_CLIPS).forEach(c => {
  c.audio.preload = 'auto';
  c.audio.volume = c.vol;
  c.audio.playbackRate = c.rate || 1;
});

if ('speechSynthesis' in window) window.speechSynthesis.getVoices();

function stopBattleCry() {
  Object.values(CRY_CLIPS).forEach(c => {
    try { c.audio.pause(); c.audio.currentTime = 0; } catch (e) {}
  });
  if ('speechSynthesis' in window) {
    try { window.speechSynthesis.cancel(); } catch (e) {}
  }
}

function playBattleCry(weapon, isPlayer) {
  if (!soundOn) return;
  const clip = CRY_CLIPS[weapon + ':' + (isPlayer ? 'player' : 'enemy')];
  if (clip) {
    try {
      clip.audio.volume = clip.vol;
      clip.audio.playbackRate = clip.rate || 1;
      clip.audio.currentTime = 0;
      clip.audio.play().catch(() => {});
      return;
    } catch (e) {}
  }
  if (!('speechSynthesis' in window)) return;
  try {
    const raw = BATTLE_CRIES[weapon] ? (isPlayer ? BATTLE_CRIES[weapon].player : BATTLE_CRIES[weapon].enemy) : 'ATTACK!';
    const spoken = raw.split("'").join('');
    const utt = new SpeechSynthesisUtterance(spoken.charAt(0) + spoken.slice(1).toLowerCase());
    utt.volume = 1.0;
    utt.pitch = 1.0;
    utt.rate = 1.05;
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      window.speechSynthesis.cancel();
      setTimeout(() => { try { window.speechSynthesis.speak(utt); } catch (e) {} }, 40);
    } else {
      window.speechSynthesis.speak(utt);
    }
  } catch (e) {}
}

