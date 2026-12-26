/* ---------------- ONLINE: two players over the internet ----------------
   Host-authoritative (see MULTIPLAYER_PLAN.md):
   - The HOST (Blue, made the room) runs the only real game.
   - The GUEST (Red) sends its key presses and draws what the host sends:
     a snapshot 30x a second, plus the one-off events (sounds, particles,
     text, match flow) recorded since the previous snapshot.
   Under the hood an online match is local 2P mode (gameMode '2p') whose
   Red keyboard is on the other computer, so the combat code is shared.
   Transport: PeerJS (WebRTC), loaded only when someone goes online.
   Add ?net=tabs to the URL to connect two tabs of one browser instead
   (no internet needed: for development and tests).                        */
const NET_PEERJS_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
const NET_PEERJS_SRI = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu';
const NET_ID_PREFIX = 'sam-sword-duel-';
const NET_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // no 0/O or 1/I mix-ups
const NET_SNAPSHOT_EVERY = 1 / 30;   // seconds between host snapshots
const NET_RENDER_DELAY = 0.05;       // guest draws 50 ms in the past to blend snapshots
const NET_PING_EVERY = 1;            // seconds
const NET_TIMEOUT = 6;               // seconds of silence = connection lost
const NET_CONNECT_TIMEOUT = 25;      // seconds for a guest to reach the host
// How the two browsers find a path to each other. STUN works for most home networks.
// Strict networks (mobile hotspots, school/office Wi-Fi, some routers) also need a
// TURN relay. Its temporary passwords live in turn.json next to this page (made by
// tools/refresh-turn.sh, they expire after a few days); without it, or once
// it has expired, the game still plays on networks that connect directly.
// PeerJS's own built-in relays (eu-0/us-0.turn.peerjs.com) no longer exist.
const NET_ICE_SERVERS = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }
];
const NET_TURN_URL = 'turn.json';
// ?relay=only sends everything through the relay: to test that the relay works.
const NET_RELAY_ONLY = new URLSearchParams(location.search).get('relay') === 'only';
const netRelay = { state: 'unknown', expiresAt: '' };   // 'on' | 'off' | 'expired' | 'missing'

// Functions the host records and the guest replays. Only the outermost call is
// recorded (endMatch's own particles come with it), so nothing plays twice.
const NET_REPLAYED = ['playSlash', 'playHit', 'playTing', 'playTun', 'playBattleCry',
  'spawnParticles', 'floatText', 'startMatchIntro', 'advanceIntro', 'resetMatch', 'endMatch',
  'openMapSelect', 'closeMapSelect'];
NET_REPLAYED.forEach(name => {
  const original = window[name];
  window[name] = function () {
    if (net.role !== 'host' || !net.connected || net.depth > 0) return original.apply(this, arguments);
    net.events.push([name, Array.from(arguments)]);
    net.depth++;
    try { return original.apply(this, arguments); } finally { net.depth--; }
  };
});

const netNow = () => performance.now() / 1000;

// Fighters travel by name: '@blue' / '@red' become the real objects again on arrival.
function netEncode(msg) {
  return JSON.stringify(msg, (k, v) =>
    v === player ? '@blue' : v === ai ? '@red' :
    typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);
}
function netDecode(text) {
  return JSON.parse(text, (k, v) => v === '@blue' ? player : v === '@red' ? ai : v);
}
function netSend(msg) {
  if (net.transport) net.transport.send(netEncode(msg));
}

const NET_FIGHTER_SKIP = { colors: 1, labels: 1, isPlayer: 1 };
function netFighterState(f) {
  const o = {};
  for (const k in f) if (!NET_FIGHTER_SKIP[k]) o[k] = f[k];
  return o;
}
function netSnapshot() {
  return {
    b: netFighterState(player), r: netFighterState(ai),
    gs: gameState, time, shake,
    intro: [introTime, introPhase, introPhaseTime, introCryP, introCryA,
            introBlueFocus, introRedFocus, introCryAgeP, introCryAgeA],
    fin: finisher,
    cam: [koCam.zoom, koCam.x, koCam.y, koCam.bar],
    map: [currentMap, mapCarouselTarget, mapBgFade.from, mapBgFade.to, mapBgFade.t]
  };
}
// Draw state `b`, blended from the older state `a` by k (0..1) where that looks smoother.
function netApplySnapshot(a, b, k) {
  const lerp = (x, y) => x + (y - x) * k;
  [[player, 'b'], [ai, 'r']].forEach(([f, key]) => {
    const A = a[key], B = b[key];
    Object.assign(f, B);
    if (A === B) return;
    if (Math.abs(B.x - A.x) < W / 2) f.x = lerp(A.x, B.x);       // not across a screen-edge wrap
    f.airY = lerp(A.airY, B.airY);
    if (B.walkPhase >= A.walkPhase) f.walkPhase = lerp(A.walkPhase, B.walkPhase);
    if (A.attacking && B.attacking && B.attackTime >= A.attackTime) {
      f.attackTime = lerp(A.attackTime, B.attackTime);
    }
  });
  gameState = b.gs;
  time = lerp(a.time, b.time);
  shake = b.shake;
  [introTime, introPhase, introPhaseTime, introCryP, introCryA,
   introBlueFocus, introRedFocus, introCryAgeP, introCryAgeA] = b.intro;
  if (a.intro[1] === b.intro[1]) introPhaseTime = lerp(a.intro[2], b.intro[2]);
  finisher = b.fin;
  // Hide a leftover banner only when the host has really LEFT 'over'. Events
  // (endMatch) run on arrival but snapshots are drawn NET_RENDER_DELAY late,
  // so the last few 'fighting' snapshots arrive after the banner is shown.
  const leftOver = net.shownGs === 'over' && gameState !== 'over';
  net.shownGs = gameState;
  if (leftOver && winnerEl.style.display !== 'none') {
    winnerEl.style.display = 'none';
    winnerEl.classList.remove('delay-show', 'lose');
    winnerEl.classList.add('win');
  }
  if (b.cam) {
    koCam.zoom = lerp(a.cam ? a.cam[0] : b.cam[0], b.cam[0]);
    koCam.x    = lerp(a.cam ? a.cam[1] : b.cam[1], b.cam[1]);
    koCam.y    = lerp(a.cam ? a.cam[2] : b.cam[2], b.cam[2]);
    koCam.bar  = lerp(a.cam ? a.cam[3] : b.cam[3], b.cam[3]);
  }
  if (b.map) {
    [currentMap, mapCarouselTarget, mapBgFade.from, mapBgFade.to, mapBgFade.t] = b.map;
  }
}

/* ---- the guest's frame: no simulation, just blend the latest snapshots ---- */
function netGuestFrame(dt) {
  const s = net.snaps;
  if (!s.length) return;
  const at = netNow() - NET_RENDER_DELAY;
  while (s.length > 2 && s[1].at <= at) s.shift();
  const a = s[0], b = s[1] || s[0];
  const k = b === a ? 1 : clamp((at - a.at) / (b.at - a.at), 0, 1);
  netApplySnapshot(a.s, b.s, k);
  updateEffects(dt);
  updateMusic(dt);
}

// Runs every frame on both sides while online: snapshots, ping, time-out.
function netTick(dt) {
  if (!net.role || !net.connected) return;
  const now = netNow();
  if (net.role === 'host') {
    net.sendAcc += dt;
    if (net.sendAcc >= NET_SNAPSHOT_EVERY) {
      net.sendAcc = 0;
      netSend({ t: 'snap', s: netSnapshot(), ev: net.events });
      net.events = [];
    }
  }
  if (now - net.pingAt >= NET_PING_EVERY) {
    net.pingAt = now;
    netSend({ t: 'ping', at: performance.now(), l: net.held.l, r: net.held.r });
  }
  if (now - net.lastHeard > NET_TIMEOUT) {
    netLeave('Connection lost: ' + (net.peerNick || 'your friend') + ' stopped answering.');
  }
}

function netOnMessage(text) {
  let m;
  try { m = netDecode(text); } catch (e) { return; }
  net.lastHeard = netNow();
  const host = net.role === 'host';
  switch (m.t) {
    case 'ping':
      if (host) { p2Keys.left = !!m.l; p2Keys.right = !!m.r; }
      netSend({ t: 'pong', at: m.at });
      break;
    case 'pong':
      net.pingMs = Math.round(performance.now() - m.at);
      break;
    case 'hello':                                   // guest -> host
      if (!host || net.connected) break;
      net.peerNick = netCleanNick(m.nick) || 'Friend';
      netSend({ t: 'welcome', nick: net.nick });
      netConnected();
      break;
    case 'welcome':                                 // host -> guest
      if (host || net.connected) break;
      net.peerNick = netCleanNick(m.nick) || 'Friend';
      netConnected();
      break;
    case 'snap':                                    // host -> guest
      if (host) break;
      m.ev.forEach(([name, args]) => {
        try { window[name].apply(null, args); } catch (e) { /* cosmetic only */ }
      });
      net.snaps.push({ at: netNow(), s: m.s });
      if (net.snaps.length > 12) net.snaps.shift();
      break;
    case 'in':                                      // guest -> host: held keys
      if (host) { p2Keys.left = !!m.l; p2Keys.right = !!m.r; }
      break;
    case 'act':                                     // guest -> host: one-off actions
      if (host) netHostAction(m);
      break;
    case 'bye':
      netLeave((net.peerNick || 'Your friend') + ' left the room.');
      break;
  }
}

// The guest's buttons, applied on the host exactly like local 2P's Red keys.
function netHostAction(m) {
  if (m.a === 'jump') p2JumpBuffer = 0.15;
  else if (m.a === 'attack') tryFighterAttack(ai);
  else if (m.a === 'block') tryFighterBlock(ai);
  else if (m.a === 'special') tryFighterSpecial(ai);
  else if (m.a === 'advance') { if (gameState === 'intro' && introPhaseTime >= 0.12) advanceIntro(); }
  else if (m.a === 'pick') {
    if ((gameState === 'setup' || gameState === 'over') && WEAPONS[m.w]) selectWeapon('ai', m.w);
  } else if (m.a === 'menu') {
    if (gameState === 'over') backToMenu();
  }
}

/* ---- guest controls: the normal 1P keys, sent to the host ---- */
function netGuestKey(e, down) {
  const c = e.code;
  if (c === 'ArrowLeft' || c === 'KeyA') { netHeld('l', down); e.preventDefault(); return; }
  if (c === 'ArrowRight' || c === 'KeyD') { netHeld('r', down); e.preventDefault(); return; }
  if (!down || e.repeat) return;
  ensureAudio();
  if (gameState === 'intro' && (c === 'Space' || c === 'Enter')) netAct('advance');
  else if (c === 'Space' || c === 'KeyW') netAct('jump');
  else if (c === 'KeyJ') netAct('attack');
  else if (c === 'KeyF') netAct('block');
  else if (c === 'KeyE') netAct('special');
  else return;
  e.preventDefault();
}
function netHeld(key, down) {
  if (net.held[key] === down) return;
  net.held[key] = down;
  netSend({ t: 'in', l: net.held.l, r: net.held.r });
}
function netAct(a, w) { netSend({ t: 'act', a, w }); }

function netGuestPointer(e) {
  if (gameState === 'intro') { netAct('advance'); return; }
  if (gameState === 'setup') {
    const pt = canvasPointFromEvent(e);
    const hit = hitTestMenu(pt.x, pt.y);
    if (!hit) return;
    if (hit.kind === 'cycle' && hit.side === 'ai') {
      const n = MENU_CHARS.length;
      const cur = Math.max(0, MENU_CHARS.findIndex(c => c.weapon === ai.weapon));
      carouselTarget[1] += hit.dir;              // animate at once; the host confirms the pick
      menuCardPop[1] = 1;
      netAct('pick', MENU_CHARS[(((cur + hit.dir) % n) + n) % n].weapon);
      playMenuTick();
    } else if (hit.kind === 'mode') { playMenuTick(); setGamemodeOpen(true); }
    return;
  }
  if (gameState === 'map_select') return;          // the host picks the map
  if (gameState === 'fighting') netAct('attack');
}

/* ---- connections ---- */
// Two tabs of the same browser (URL ?net=tabs): for development and tests.
function netTabsTransport(room, role, h) {
  const ch = new BroadcastChannel('sword-duel-' + room);
  const other = role === 'host' ? 'guest' : 'host';
  ch.onmessage = e => { if (e.data && e.data.to === role) h.message(e.data.m); };
  setTimeout(() => { if (role === 'host') h.ready(); else h.open(); }, 0);
  return {
    send: m => ch.postMessage({ to: other, m }),
    close: () => ch.close(),
    stage: () => 'tabs'
  };
}

function netLoadPeerJS() {
  if (window.Peer) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = NET_PEERJS_URL;
    s.integrity = NET_PEERJS_SRI;
    s.crossOrigin = 'anonymous';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Couldn't load the online library. Are you connected to the internet?"));
    document.head.appendChild(s);
  });
}

// The relay servers from turn.json, or [] (never rejects, gives up after 4 s).
function netLoadRelay() {
  const ctl = window.AbortController ? new AbortController() : null;
  const timer = setTimeout(() => ctl && ctl.abort(), 4000);
  return fetch(NET_TURN_URL, { cache: 'no-store', signal: ctl ? ctl.signal : undefined })
    .then(r => r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)))
    .then(d => {
      netRelay.expiresAt = String(d.expiresAt || '');
      const servers = Array.isArray(d.iceServers) ? d.iceServers.filter(x => x && x.urls) : [];
      if (!servers.length) { netRelay.state = 'missing'; return []; }
      if (d.expiresAt && Date.parse(d.expiresAt) < Date.now()) { netRelay.state = 'expired'; return []; }
      netRelay.state = 'on';
      return servers;
    })
    .catch(() => { netRelay.state = 'missing'; return []; })
    .finally(() => clearTimeout(timer));
}
function netRelayText() {
  const until = netRelay.expiresAt ? netRelay.expiresAt.slice(0, 10) : '';
  return netRelay.state === 'on' ? 'relay on' + (until ? ' until ' + until : '') + (NET_RELAY_ONLY ? ' (relay only)' : '')
    : netRelay.state === 'expired' ? 'relay passwords expired on ' + until
    : 'no relay';
}

// The real one: WebRTC through PeerJS. The room code is the host's peer id.
function netPeerTransport(room, role, h) {
  let peer = null, conn = null, closed = false;
  const useConn = c => {
    conn = c;
    c.on('open', () => h.open());
    c.on('data', d => h.message(String(d)));
    const gone = () => {
      if (closed || conn !== c) return;
      if (role === 'host' && !net.connected) { conn = null; h.retry(); }   // keep the room open
      else h.lost();
    };
    c.on('close', gone);
    c.on('error', gone);
  };
  Promise.all([netLoadPeerJS(), netLoadRelay()]).then(([, relay]) => {
    if (closed) return;
    const config = { iceServers: NET_ICE_SERVERS.concat(relay) };
    if (NET_RELAY_ONLY) config.iceTransportPolicy = 'relay';
    const opts = { config };
    peer = role === 'host' ? new Peer(NET_ID_PREFIX + room, opts) : new Peer(opts);
    peer.on('error', err => { if (!closed) h.error(err.type || 'error', err.message); });
    if (role === 'host') {
      peer.on('open', () => h.ready());
      peer.on('connection', c => {
        if (conn && conn.open) { c.on('open', () => c.close()); return; }   // one friend per room
        if (conn) { try { conn.close(); } catch (e) {} }   // an earlier attempt that never opened
        useConn(c);
      });
    } else {
      peer.on('open', () => useConn(peer.connect(NET_ID_PREFIX + room, { reliable: true })));
    }
  }, err => { if (!closed) h.error('load', err.message); });
  return {
    send: m => { if (conn && conn.open) conn.send(m); },
    close: () => { closed = true; try { if (peer) peer.destroy(); } catch (e) {} },
    // Where a failed join got stuck, for the error message.
    stage: () => !peer || !peer.open ? 'server'
      : !conn ? 'room'
      : conn.peerConnection && conn.peerConnection.iceConnectionState !== 'new' &&
        conn.peerConnection.iceConnectionState !== 'checking' &&
        conn.peerConnection.iceConnectionState !== 'failed' ? 'channel' : 'direct',
    // What the WebRTC connection got to, for the error message. Never throws.
    details: async () => {
      const pc = conn && conn.peerConnection;
      if (!pc) return netRelayText() + ' · no WebRTC connection was created' + (conn ? ' (data channel only)' : '');
      const routes = desc => {
        const n = {};
        ((desc && desc.sdp || '').match(/a=candidate:[^\r\n]+/g) || [])
          .forEach(c => { const t = (c.match(/ typ (\w+)/) || [])[1] || '?'; n[t] = (n[t] || 0) + 1; });
        return Object.keys(n).map(k => n[k] + ' ' + k).join(', ') || 'none';
      };
      let out = netRelayText() + ' · ICE ' + pc.iceConnectionState + ', connection ' + pc.connectionState +
        ', signaling ' + pc.signalingState + ', gathering ' + pc.iceGatheringState +
        ' · this browser offered: ' + routes(pc.localDescription) +
        ' · the other browser offered: ' + routes(pc.remoteDescription);
      try {
        const pairs = [];
        (await pc.getStats()).forEach(r => { if (r.type === 'candidate-pair') pairs.push(r.state); });
        out += ' · pairs tried: ' + (pairs.join(', ') || 'none');
      } catch (e) { out += ' · stats: ' + e.name; }
      return out;
    }
  };
}

function netCleanNick(s) {
  return String(s || '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 12);
}
function netNewCode() {
  let c = '';
  for (let i = 0; i < 4; i++) c += NET_CODE_CHARS[Math.floor(Math.random() * NET_CODE_CHARS.length)];
  return c;
}
function netTransportKind() {
  return new URLSearchParams(location.search).get('net') === 'tabs' ? 'tabs' : 'peer';
}

// Create (role 'host') or join (role 'guest') a room. kind: 'peer' | 'tabs'.
function netStart(role, room, kind, tries) {
  netLeave();
  net.role = role;
  net.room = room;
  net.nick = netCleanNick(onlineNickEl.value) || (role === 'host' ? 'Blue' : 'Red');
  try { localStorage.setItem('swordDuelNick', net.nick); } catch (e) {}
  net.lastHeard = netNow();
  ensureAudio();
  const make = (kind || netTransportKind()) === 'tabs' ? netTabsTransport : netPeerTransport;
  const startedAt = netNow();
  net.transport = make(room, role, {
    ready: () => netStatus('Room code: <b>' + room + '</b> — send it to your friend. Waiting for them to join…' +
      (make === netTabsTransport ? '<br><small>Test mode (?net=tabs): only tabs of this same browser can join.</small>' : '')),
    open: () => {
      if (role !== 'guest') return;
      const hello = () => { if (net.role === 'guest' && !net.connected) netSend({ t: 'hello', nick: net.nick }); };
      hello();
      clearInterval(net.helloTimer);
      net.helloTimer = setInterval(hello, 1000);
    },
    message: netOnMessage,
    lost: () => {
      if (role === 'guest' && !net.connected) netGuestFailed(room);
      else netLeave('Connection lost.');
    },
    retry: () => netStatus('Room code: <b>' + room + '</b> — a friend tried to join but the connection ' +
      "failed. Still waiting… If it keeps failing, your networks can't reach each other." +
      (netRelay.state === 'on' ? '' : '<br><small>' + netRelayText() + '</small>')),
    error: (type, msg) => {
      if (type === 'unavailable-id' && role === 'host' && (tries || 0) < 3) {
        netStart('host', netNewCode(), kind, (tries || 0) + 1);       // code taken: pick another
      } else {
        netLeave(netErrorText(type, msg, room));
      }
    }
  });
  netStatus(role === 'host' ? 'Creating room…' : 'Joining room <b>' + room + '</b>…');
  if (role === 'guest') {
    clearTimeout(net.connectTimer);
    net.connectTimer = setTimeout(() => {
      if (net.role === 'guest' && !net.connected && netNow() - startedAt >= NET_CONNECT_TIMEOUT - 0.5) {
        netGuestFailed(room);
      }
    }, NET_CONNECT_TIMEOUT * 1000);
  }
  refreshModeButtons();
}
// The guest couldn't connect: say where it got stuck, with the WebRTC details.
function netGuestFailed(room) {
  const t = net.transport;
  if (!t || net.failing) return;
  net.failing = true;
  clearTimeout(net.connectTimer);
  const stage = t.stage ? t.stage() : 'direct';
  const text = stage === 'tabs' ? 'No tab of this browser has room ' + room + '. Test mode ' +
      '(<b>?net=tabs</b> in the address) only connects tabs of the same browser. Remove ' +
      '?net=tabs from the address to play between two browsers or computers.'
    : stage === 'server' ? "Can't reach the online server. Check your internet connection."
    : stage === 'direct' ? 'Found room ' + room + ", but the two browsers couldn't connect " +
      (netRelay.state === 'on' ? '(not even through the relay). ' : 'directly. ') +
      'A VPN, a browser extension or privacy setting that limits WebRTC, or a ' +
      'strict network (mobile hotspot, school/office Wi-Fi) can block this.'
    : "Couldn't connect to room " + room + '. Ask your friend to create a new room and try again.';
  const finish = d => {
    net.failing = false;
    if (net.transport === t) netLeave(text + (d ? '<br><small>Details: ' + d + '</small>' : ''));
  };
  if (t.details) t.details().then(finish, () => finish('')); else finish('');
}
function netErrorText(type, msg, room) {
  if (type === 'peer-unavailable') return 'No room with code ' + room + '. Check the code and try again.';
  if (type === 'network' || type === 'server-error' || type === 'socket-error' || type === 'socket-closed') {
    return "Can't reach the online server. Check your internet connection.";
  }
  if (type === 'browser-incompatible') return "This browser can't play online. Try Chrome, Edge or Firefox.";
  return msg || 'Something went wrong going online.';
}

// Browsers pause animation frames in hidden tabs and covered windows. Online that
// would freeze the match for BOTH players (the host runs the game, both send pings),
// so while connected a tiny worker timer, which browsers barely throttle, drives
// frame() whenever the page is hidden.
function netStartTicker() {
  if (net.ticker) return;
  try {
    const src = 'setInterval(() => postMessage(0), 16);';
    net.ticker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    net.ticker.onmessage = () => { if (document.hidden && net.connected) frame(performance.now()); };
  } catch (e) { net.ticker = null; }   // no workers: the match pauses while hidden, as before
}
function netStopTicker() {
  if (net.ticker) { net.ticker.terminate(); net.ticker = null; }
}

function netConnected() {
  net.connected = true;
  netStartTicker();
  net.lastHeard = netNow();
  net.pingAt = 0;
  clearTimeout(net.connectTimer);
  clearInterval(net.helloTimer);
  gameMode = '2p';                       // Red is human: no AI, no difficulty
  backToMenu();
  refreshModeButtons();
  setOnlineOpen(false);
  netStatus('Connected with <b>' + net.peerNick + '</b>.');
}

// Leave the room (also used for errors and lost connections). reason: shown to the player.
function netLeave(reason) {
  if (!net.role) return;
  const wasConnected = net.connected;
  if (net.transport) {
    try { netSend({ t: 'bye' }); } catch (e) {}
    try { net.transport.close(); } catch (e) {}
  }
  clearTimeout(net.connectTimer);
  clearInterval(net.helloTimer);
  netStopTicker();
  Object.assign(net, { role: null, transport: null, connected: false, room: '', peerNick: '',
                       events: [], snaps: [], depth: 0, sendAcc: 0, pingMs: null,
                       held: { l: false, r: false } });
  p2Keys.left = false; p2Keys.right = false;
  if (wasConnected) {
    gameMode = 'ai';
    backToMenu();
  }
  refreshModeButtons();
  if (reason) {
    netStatus(reason);
    setOnlineOpen(true);
  } else {
    netStatus('');
  }
}

// Names shown in the menu and on the HP bars while online.
function netSideName(side) {
  const mine = (side === 'blue') === (net.role === 'host');
  return mine ? net.nick + ' (YOU)' : net.peerNick;
}
const netOnline = () => !!net.role && net.connected;

// Kept for the later high-score board (idea-2): one record per finished match.
function netMatchFinished(winner) {
  if (!netOnline()) return;
  const hostNick = net.role === 'host' ? net.nick : net.peerNick;
  const guestNick = net.role === 'host' ? net.peerNick : net.nick;
  net.lastResult = {
    blue: { nick: hostNick, character: player.weapon },
    red: { nick: guestNick, character: ai.weapon },
    winner: winner === player ? 'blue' : 'red',
    durationSec: Math.round(netNow() - net.matchStartedAt)
  };
}

// Small connection badge, drawn on top of everything while online.
function netDrawOverlay() {
  if (!netOnline()) return;
  if (net.role === 'guest' && gameState === 'map_select') {
    const msg = net.peerNick + ' is choosing the map…';
    ctx.save();
    ctx.font = getFont(16);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#000'; ctx.lineWidth = 4;
    ctx.strokeText(msg, W / 2, H - 22);
    ctx.fillStyle = '#ff7675';
    ctx.fillText(msg, W / 2, H - 22);
    ctx.restore();
  }
  const txt = '🌐 ' + net.room + (net.pingMs != null ? ' · ' + net.pingMs + ' ms' : '');
  ctx.save();
  ctx.font = 'bold 12px Arial';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(5, 10, 22, 0.6)';
  ctx.fillRect(8, H - 26, ctx.measureText(txt).width + 14, 20);
  ctx.fillStyle = net.pingMs == null || net.pingMs < 120 ? '#a9dfbf' : '#f5b041';
  ctx.fillText(txt, 15, H - 12);
  ctx.restore();
}

/* ---- the "Play Online" window ---- */
const onlineModal = document.getElementById('onlineModal');
const onlineNickEl = document.getElementById('onlineNick');
const joinCodeEl = document.getElementById('joinCode');
const onlineStatusEl = document.getElementById('onlineStatus');
const leaveRoomBtn = document.getElementById('leaveRoomBtn');
try { onlineNickEl.value = localStorage.getItem('swordDuelNick') || ''; } catch (e) {}

function setOnlineOpen(open) {
  onlineModal.classList.toggle('open', open);
  leaveRoomBtn.style.display = net.role ? '' : 'none';
  if (open && !net.role) setTimeout(() => (onlineNickEl.value ? joinCodeEl : onlineNickEl).focus(), 0);
}
function netStatus(html) {
  onlineStatusEl.innerHTML = html;
  leaveRoomBtn.style.display = net.role ? '' : 'none';
}
document.getElementById('createRoomBtn').addEventListener('click', () => netStart('host', netNewCode()));
function joinFromInput() {
  const code = joinCodeEl.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  joinCodeEl.value = code;
  if (code.length !== 4) { netStatus('Type the 4-letter room code your friend sees.'); return; }
  netStart('guest', code);
}
document.getElementById('joinRoomBtn').addEventListener('click', joinFromInput);
joinCodeEl.addEventListener('keydown', e => { if (e.key === 'Enter') joinFromInput(); });
leaveRoomBtn.addEventListener('click', () => netLeave());
document.getElementById('closeOnlineBtn').addEventListener('click', () => {
  if (net.role && !net.connected) netLeave();          // closing while waiting cancels the room
  setOnlineOpen(false);
});
onlineModal.addEventListener('click', e => { if (e.target === onlineModal) setOnlineOpen(false); });
window.addEventListener('beforeunload', () => { if (net.role) netSend({ t: 'bye' }); });

ensureAudio();
resetMatch(false);
requestAnimationFrame(loop);
