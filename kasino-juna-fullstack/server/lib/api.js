'use strict';
/* ============================================================
   API ROUTER — semua endpoint JSON. PENTING:
   - Panel OWNER hanya untuk role OWNER (403 untuk bandar/ADMIN).
     Ini fix bug "bandar bisa liat panel owner" SECARA SERVER-SIDE:
     walau pemain edit JavaScript / panggil API langsung, tetap ditolak.
   - Panel BANDAR (ADMIN/OWNER).
   - Semua logika game server-authoritative.
   ============================================================ */
const { URL } = require('url');
const {
  clamp, sanitizeUser, defaultSettings, defaultRig, MAX_COINS, MIN_BET, MAX_BET,
} = require('./util');
const games = require('./games');
const meta = require('./meta');
const { pubRound } = require('./sse');

/* sesi login (token → userId) — dalam memori server */
const sessions = new Map();
const TOKEN_TTL = 7 * 864e5;
function newToken(userId) {
  const t = 'tok_' + require('crypto').randomBytes(24).toString('hex');
  sessions.set(t, { userId, exp: Date.now() + TOKEN_TTL });
  return t;
}
function authUser(store, req) {
  const h = String(req.headers['x-auth-token'] || '');
  const m = h.match(/^Bearer\s+(.+)$/i) || [, req.headers['x-auth-token']];
  const tok = (m && m[1]) || h;
  if (!tok || !sessions.has(tok)) return null;
  const s = sessions.get(tok);
  if (Date.now() > s.exp) { sessions.delete(tok); return null; }
  const u = store.findById(s.userId);
  if (!u || u.banned) return null;
  return { user: u, token: tok };
}

function send(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}
const ok = (res, data) => send(res, 200, { ok: true, ...(data || {}) });
const err = (res, status, msg) => send(res, status, { ok: false, error: msg });

function readBody(req) {
  return new Promise((resolve) => {
    let b = '';
    req.on('data', c => { b += c; if (b.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}

function mePayload(store, u, extra) {
  return {
    user: sanitizeUser(u),
    settings: { marquee: store.data.settings.marquee, jackpot: store.data.settings.jackpot },
    ...extra,
  };
}

/* ============================================================ */
async function handleApi(req, res, store, hub) {
  const u = new URL(req.url, 'http://x');
  const p = u.pathname.replace(/^\/api\/?/, '');
  const method = req.method;

  /* ---------- publik ---------- */
  if (p === 'ping' && method === 'GET') return ok(res, { time: Date.now(), db: store.adapter.constructor.name });

  if (p === 'auth/register' && method === 'POST') {
    const b = await readBody(req);
    const r = await store.register(b.username, b.password);
    if (r.err) return err(res, 400, r.err);
    const token = newToken(r.user.id);
    return ok(res, mePayload(store, r.user, { token, welcome: true }));
  }
  if (p === 'auth/login' && method === 'POST') {
    const b = await readBody(req);
    const r = await store.login(b.username, b.password);
    if (r.err) return err(res, 401, r.err);
    const token = newToken(r.user.id);
    return ok(res, mePayload(store, r.user, { token }));
  }

  /* ---------- butuh login ---------- */
  const A = authUser(store, req);
  if (!A) return err(res, 401, 'Sesi habis — silakan masuk lagi.');
  const meU = A.user;
  const isOwner = meU.role === 'OWNER';
  const isAdmin = meU.role === 'ADMIN' || isOwner;
  const needAdmin = () => { if (!isAdmin) { err(res, 403, 'Khusus bandar. 🕶️'); return false; } return true; };
  const needOwner = () => { if (!isOwner) { err(res, 403, 'Khusus owner. 👑'); return false; } return true; };

  /* ---------- ME / state awal ---------- */
  if (p === 'me' && method === 'GET') {
    meta.ensureMissions(meU);
    return ok(res, mePayload(store, meU, {
      missions: meU.missions, vip: meta.vipOf(meU), bonus: meta.bonusState(meU),
    }));
  }
  if (p === 'logout' && method === 'POST') { sessions.delete(A.token); return ok(res); }

  if (p === 'rounds/mine' && method === 'GET') {
    return ok(res, { rounds: store.roundsFor(meU.id, 60).map(pubRound) });
  }
  if (p === 'feed' && method === 'GET') {
    return ok(res, { rounds: store.feed(30).map(pubRound) });
  }
  if (p === 'leaderboard' && method === 'GET') {
    const arr = store.data.users.filter(x => !x.banned).slice(0)
      .sort((a, b) => b.coins - a.coins).slice(0, 12);
    return ok(res, { players: arr.map(sanitizeUser) });
  }
  if (p === 'players/online' && method === 'GET') {
    const bots = store.data.users.filter(x => x.isBot).length;
    const humans = store.data.users.filter(x => !x.isBot).length;
    return ok(res, { online: humans + Math.round(bots * .8) });
  }

  /* ---------- game play (server-authoritative) ---------- */
  if (p === 'play/slot' && method === 'POST') {
    const b = await readBody(req);
    const bet = Math.round(+b.bet);
    const bad = betProblem(meU, bet);
    if (bad) return err(res, 400, bad);
    const mode = games.activeRig(store.data.rig, 'SLOT', meU.username);
    const r = games.playSlot(mode);
    let payout = r.mult * bet, label = r.label, jpPot = 0;
    if (r.is777) { jpPot = meta.jackpotWin(meU, store.data.settings); payout += jpPot; label = `JACKPOT 7-7-7 + POT ${jpPot}!`; }
    const rec = meta.recordRound(store, meU, 'SLOT', bet, payout, label, mode !== 'NORMAL');
    meU.coins = clamp(meU.coins - bet + payout, 0, MAX_COINS);
    await store.flush();
    hub.send('feed', { rounds: [pubRound(rec)] });
    return ok(res, gameOut(meU, rec, { reels: r.reels, is777: r.is777, jpPot }));
  }
  if (p === 'play/dadu' && method === 'POST') {
    const b = await readBody(req);
    const bet = Math.round(+b.bet);
    const bad = betProblem(meU, bet);
    if (bad) return err(res, 400, bad);
    const choice = b.choice === 'KECIL' ? 'KECIL' : 'BESAR';
    const mode = games.activeRig(store.data.rig, 'DADU', meU.username);
    const r = games.playDice(mode, choice);
    const payout = r.mult * bet;
    const rec = meta.recordRound(store, meU, 'DADU', bet, payout, r.label, mode !== 'NORMAL');
    meU.coins = clamp(meU.coins - bet + payout, 0, MAX_COINS);
    await store.flush();
    hub.send('feed', { rounds: [pubRound(rec)] });
    return ok(res, gameOut(meU, rec, { d1: r.d1, d2: r.d2, sum: r.sum }));
  }
  if (p === 'play/roulette' && method === 'POST') {
    const b = await readBody(req);
    const bet = Math.round(+b.bet);
    const bad = betProblem(meU, bet);
    if (bad) return err(res, 400, bad);
    const choice = ['MERAH', 'HITAM', 'HIJAU'].includes(b.choice) ? b.choice : 'MERAH';
    const mode = games.activeRig(store.data.rig, 'ROULETTE', meU.username);
    const r = games.playRoulette(mode, choice);
    const payout = r.mult * bet;
    const rec = meta.recordRound(store, meU, 'ROULETTE', bet, payout, r.label, mode !== 'NORMAL');
    meU.coins = clamp(meU.coins - bet + payout, 0, MAX_COINS);
    await store.flush();
    hub.send('feed', { rounds: [pubRound(rec)] });
    return ok(res, gameOut(meU, rec, { idx: r.idx, landed: r.landed }));
  }

  /* ---------- CRASH multi-langkah ---------- */
  if (p === 'play/crash/start' && method === 'POST') {
    const b = await readBody(req);
    const bet = Math.round(+b.bet);
    const bad = betProblem(meU, bet);
    if (bad) return err(res, 400, bad);
    const auto = clamp(parseFloat(b.auto) || 2, 1.01, 1000);
    const mode = games.activeRig(store.data.rig, 'CRASH', meU.username);
    const cp = games.crashPoint(mode, auto);
    meU.coins -= bet; // potong sekarang
    const g = {
      id: require('crypto').randomBytes(8).toString('hex'),
      userId: meU.id, bet, auto, mode, cp,
      started: Date.now(), cashedAt: null, done: false,
    };
    crashGames.set(g.id, g);
    return ok(res, { gameId: g.id, balance: meU.coins });
  }
  if (p === 'play/crash/cashout' && method === 'POST') {
    const b = await readBody(req);
    const g = crashGames.get(String(b.gameId || ''));
    if (!g || g.userId !== meU.id) return err(res, 404, 'Sesi game tidak ditemukan.');
    if (g.done || g.cashedAt !== null) return err(res, 409, 'Sudah selesai.');
    const m = liveMult(g);
    if (m >= g.cp) return crashFinish(res, meU, g, store, hub); // terlambat: meledak
    g.cashedAt = m;
    g.done = true;
    const payout = Math.round(g.bet * m);
    const rec = meta.recordRound(store, meU, 'CRASH', g.bet, payout, `Cash-out ×${m.toFixed(2)}`, g.mode !== 'NORMAL');
    meU.coins = clamp(meU.coins + payout, 0, MAX_COINS);
    crashGames.delete(g.id);
    await store.flush();
    hub.send('feed', { rounds: [pubRound(rec)] });
    return ok(res, gameOut(meU, rec, { cashedAt: m, cp: g.cp }));
  }
  if (p === 'play/crash/finish' && method === 'POST') {
    const b = await readBody(req);
    const g = crashGames.get(String(b.gameId || ''));
    if (!g || g.userId !== meU.id) return err(res, 404, 'Sesi game tidak ditemukan.');
    return crashFinish(res, meU, g, store, hub);
  }

  /* ---------- MINES multi-langkah ---------- */
  if (p === 'play/mines/start' && method === 'POST') {
    const b = await readBody(req);
    const bet = Math.round(+b.bet);
    const bad = betProblem(meU, bet);
    if (bad) return err(res, 400, bad);
    const bombs = clamp(Math.round(+b.bombs), 1, 24);
    const mode = games.activeRig(store.data.rig, 'MINES', meU.username);
    meU.coins -= bet;
    const g = {
      id: require('crypto').randomBytes(8).toString('hex'),
      userId: meU.id, bet, bombs, mode,
      bombPos: games.minesPlace(bombs, mode), opened: [], done: false, started: Date.now(),
    };
    minesGames.set(g.id, g);
    return ok(res, { gameId: g.id, balance: meU.coins });
  }
  if (p === 'play/mines/click' && method === 'POST') {
    const b = await readBody(req);
    const g = minesGames.get(String(b.gameId || ''));
    if (!g || g.userId !== meU.id) return err(res, 404, 'Sesi game tidak ditemukan.');
    if (g.done) return err(res, 409, 'Game sudah selesai.');
    const i = clamp(Math.round(+b.tile), 0, 24);
    if (g.opened.includes(i)) return err(res, 409, 'Tile sudah terbuka.');
    let safe;
    if (g.mode === 'FORCE_WIN') safe = true;
    else if (g.mode === 'FORCE_LOSE') safe = Math.random() > 0.85;
    else safe = !g.bombPos.includes(i);
    if (!safe) {
      g.done = true;
      const rec = meta.recordRound(store, meU, 'MINES', g.bet, 0, `Bom! setelah ${g.opened.length} tile`, g.mode !== 'NORMAL');
      minesGames.delete(g.id);
      await store.flush();
      hub.send('feed', { rounds: [pubRound(rec)] });
      return ok(res, gameOut(meU, rec, { boom: true, tile: i }));
    }
    g.opened.push(i);
    const k = g.opened.length;
    const mult = games.minesMult(g.bombs, k);
    const nextMult = (g.bombs + k + 1 <= 25) ? games.minesMult(g.bombs, k + 1) : null;
    if (g.opened.length === 25 - g.bombs) return minesCashout(res, meU, g, store, hub); // menang absolut
    return ok(res, { safe: true, tile: i, k, mult, nextMult, balance: meU.coins });
  }
  if (p === 'play/mines/cashout' && method === 'POST') {
    const b = await readBody(req);
    const g = minesGames.get(String(b.gameId || ''));
    if (!g || g.userId !== meU.id) return err(res, 404, 'Sesi game tidak ditemukan.');
    return minesCashout(res, meU, g, store, hub);
  }

  /* ---------- bonus & misi ---------- */
  if (p === 'bonus/claim' && method === 'POST') {
    const r = meta.claimBonus(meU, store.data.settings);
    if (!r) return err(res, 400, 'Bonus hari ini sudah diklaim.');
    await store.flush();
    return ok(res, { amount: r.amt, streak: r.streak, balance: meU.coins, missions: meU.missions });
  }
  if (p === 'missions/claim' && method === 'POST') {
    const b = await readBody(req);
    meta.ensureMissions(meU);
    const m = meU.missions.find(x => x.id === b.id);
    const def = m && meta.missionDef(m.id);
    if (!m || !def) return err(res, 404, 'Misi tidak ditemukan.');
    if (m.claimed) return err(res, 409, 'Sudah diambil.');
    if (m.prog < def.goal) return err(res, 400, 'Belum selesai.');
    m.claimed = true;
    meU.coins = clamp(meU.coins + def.rw, 0, MAX_COINS);
    let allDoneBonus = 0;
    if (meU.missions.every(x => x.claimed)) { meU.coins = clamp(meU.coins + 5000, 0, MAX_COINS); allDoneBonus = 5000; }
    meta.checkAchs(meU);
    await store.flush();
    return ok(res, { reward: def.rw, allDoneBonus, balance: meU.coins, missions: meU.missions });
  }

  /* ================= PANEL BANDAR (ADMIN/OWNER) ================= */
  if (p.startsWith('bandar/')) {
    if (!needAdmin()) return;
    if (p === 'bandar/state' && method === 'GET') {
      const players = store.data.users.filter(x => x.role === 'PLAYER' && !x.isBot)
        .map(sanitizeUser);
      const bots = store.data.users.filter(x => x.isBot).map(sanitizeUser);
      return ok(res, {
        rig: store.data.rig,
        players, bots,
        feed: store.feed(30).map(pubRound),
        botFreq: store.data.settings.botFreq || 5,
      });
    }
    if (p === 'bandar/rig' && method === 'POST') {
      const b = await readBody(req);
      const mode = ['NORMAL', 'FORCE_WIN', 'FORCE_LOSE'].includes(b.mode) ? b.mode : 'NORMAL';
      const tg = ['ALL', 'SLOT', 'DADU', 'ROULETTE', 'CRASH', 'MINES'].includes(b.targetGame) ? b.targetGame : 'ALL';
      store.data.rig = {
        mode, targetGame: tg,
        targetUser: String(b.targetUser || '').trim().slice(0, 20),
        updatedBy: meU.username, updatedAt: new Date().toISOString(),
      };
      await store.flush();
      hub.send('rig', { rig: store.data.rig });
      return ok(res, { rig: store.data.rig });
    }
    if (p === 'bandar/coins' && method === 'POST') {
      const b = await readBody(req);
      if (b.id) {
        const amt = Math.round(+b.amount);
        if (!Number.isFinite(amt)) return err(res, 400, 'Jumlah tidak valid.');
        const r = b.op === 'adjust' ? await store.adjustCoins(b.id, amt) : await store.setCoins(b.id, amt);
        if (r.err) return err(res, 400, r.err);
        return ok(res, { user: sanitizeUser(r.user) });
      }
      if (b.username) {
        const t = store.findByName(String(b.username));
        if (!t) return err(res, 404, `User "${b.username}" tidak terdaftar.`);
        const amt = Math.round(+b.amount);
        const r = await store.setCoins(t.id, amt);
        if (r.err) return err(res, 400, r.err);
        return ok(res, { user: sanitizeUser(r.user) });
      }
      return err(res, 400, 'id atau username wajib.');
    }
    if (p === 'bandar/ban' && method === 'POST') {
      const b = await readBody(req);
      const r = await store.toggleBan(b.id);
      if (r.err) return err(res, 400, r.err);
      return ok(res, { user: sanitizeUser(r.user) });
    }
    if (p === 'bandar/bot' && method === 'POST') {
      const b = await readBody(req);
      if (b.op === 'add') {
        const name = String(b.name || '').trim();
        if (name.length < 3 || name.length > 20 || !/^[a-zA-Z0-9_]+$/.test(name))
          return err(res, 400, 'Nama bot 3–20 karakter, huruf/angka/underscore.');
        if (store.findByName(name)) return err(res, 400, `Username "${name}" sudah terpakai.`);
        const { newUser, uid } = require('./util');
        const bot = newUser(name, uid(), 'PLAYER', 5000 + Math.round(Math.random() * 50000), true);
        store.data.users.push(bot);
        await store.flush();
        return ok(res, { bot: sanitizeUser(bot) });
      }
      if (b.op === 'remove') {
        store.data.users = store.data.users.filter(x => x.id !== b.id);
        await store.flush();
        return ok(res);
      }
      if (b.op === 'freq') {
        store.data.settings.botFreq = clamp(Math.round(+b.freq), 1, 10);
        await store.flush();
        return ok(res, { botFreq: store.data.settings.botFreq });
      }
      return err(res, 400, 'op tidak dikenal.');
    }
  }

  /* ================= PANEL OWNER (KHUSUS OWNER — fix bug) =================
     Dulunya allowedViews() di client membuka tab Owner untuk ADMIN.
     Sekarang: server menolak SEMUA rute owner/ untuk role selain OWNER
     dengan 403. Bandar tidak akan pernah melihat isi panel owner. */
  if (p.startsWith('owner/')) {
    if (!needOwner()) return; // 403 untuk ADMIN/PLAYER
    if (p === 'owner/state' && method === 'GET') {
      const totalRounds = store.data.rounds.length;
      const totalWager = store.data.rounds.reduce((a, r) => a + r.bet, 0);
      const totalPayout = store.data.rounds.reduce((a, r) => a + r.payout, 0);
      const houseEdge = totalWager ? Math.round(((totalWager - totalPayout) / totalWager) * 100) : 0;
      const manage = store.data.users.filter(x => x.role !== 'OWNER').map(sanitizeUser);
      return ok(res, {
        stats: {
          totalRounds, totalWager, totalPayout, houseEdge,
          realPlayers: store.data.users.filter(x => !x.isBot).length,
          bots: store.data.users.filter(x => x.isBot).length,
          jackpot: store.data.settings.jackpot || 0,
        },
        settings: {
          marquee: store.data.settings.marquee, jackpot: store.data.settings.jackpot,
          baseBonus: store.data.settings.baseBonus, botFreq: store.data.settings.botFreq,
        },
        manage,
      });
    }
    if (p === 'owner/marquee' && method === 'POST') {
      const b = await readBody(req);
      const v = String(b.text || '').trim();
      if (!v) return err(res, 400, 'Pengumuman tidak boleh kosong.');
      store.data.settings.marquee = v.slice(0, 300);
      await store.flush();
      hub.send('settings', { marquee: store.data.settings.marquee });
      return ok(res, { marquee: store.data.settings.marquee });
    }
    if (p === 'owner/economy' && method === 'POST') {
      const b = await readBody(req);
      if (b.what === 'jackpot') {
        const v = Math.round(+b.value);
        if (!Number.isFinite(v) || v < 0) return err(res, 400, 'Angka tidak valid.');
        store.data.settings.jackpot = v;
      } else if (b.what === 'baseBonus') {
        const v = Math.round(+b.value);
        if (!Number.isFinite(v) || v < 1000) return err(res, 400, 'Bonus dasar minimal 1.000 koin.');
        store.data.settings.baseBonus = v;
      } else return err(res, 400, 'what tidak dikenal.');
      await store.flush();
      hub.send('settings', { jackpot: store.data.settings.jackpot, baseBonus: store.data.settings.baseBonus });
      return ok(res, { settings: store.data.settings });
    }
    if (p === 'owner/roles' && method === 'POST') {
      const b = await readBody(req);
      const role = b.role === 'ADMIN' ? 'ADMIN' : 'PLAYER';
      const r = await store.setRole(b.id, role);
      if (r.err) return err(res, 400, r.err);
      return ok(res, { user: sanitizeUser(r.user) });
    }
    if (p === 'owner/reset' && method === 'POST') {
      const n = await store.resetAllPlayerCoins();
      hub.send('force-refresh');
      return ok(res, { reset: n });
    }
  }

  return err(res, 404, 'Endpoint tidak ditemukan.');
}

/* ---------- helpers game ---------- */
const crashGames = new Map();
const minesGames = new Map();
function betProblem(u, bet) {
  if (!Number.isFinite(bet) || bet < MIN_BET) return `Taruhan minimal ${MIN_BET} koin.`;
  if (bet > MAX_BET) return `Taruhan maksimal ${MAX_BET} koin.`;
  if (bet > u.coins) return 'Koin tidak cukup. Minta rezeki ke bandar 😅';
  return null;
}
function gameOut(u, rec, extra) {
  return {
    balance: u.coins, user: sanitizeUser(u), round: pubRound(rec),
    lvlUp: u._lvlUp || null, achs: u._newAchs || [], ...(extra || {}),
  };
}
function liveMult(g) {
  const elapsed = (Date.now() - g.started) / 1000;
  return Math.min(g.cp, Math.round(Math.exp(0.55 * elapsed) * 100) / 100);
}
async function crashFinish(res, meU, g, store, hub) {
  if (g.done) return err(res, 409, 'Sudah selesai.');
  g.done = true;
  crashGames.delete(g.id);
  const cp = g.cp;
  if (g.cashedAt !== null) {
    const payout = Math.round(g.bet * g.cashedAt);
    const rec = meta.recordRound(store, meU, 'CRASH', g.bet, payout, `Cash-out ×${g.cashedAt.toFixed(2)}`, g.mode !== 'NORMAL');
    meU.coins = clamp(meU.coins + payout, 0, MAX_COINS);
    await store.flush();
    hub.send('feed', { rounds: [pubRound(rec)] });
    return ok(res, gameOut(meU, rec, { cashedAt: g.cashedAt, cp }));
  }
  const rec = meta.recordRound(store, meU, 'CRASH', g.bet, 0, `Meledak di ×${cp.toFixed(2)}`, g.mode !== 'NORMAL');
  await store.flush();
  hub.send('feed', { rounds: [pubRound(rec)] });
  return ok(res, gameOut(meU, rec, { boom: true, cp }));
}
async function minesCashout(res, meU, g, store, hub) {
  if (g.done) return err(res, 409, 'Sudah selesai.');
  g.done = true;
  minesGames.delete(g.id);
  const k = g.opened.length;
  if (k === 0) { // belum buka tile: refund
    meU.coins = clamp(meU.coins + g.bet, 0, MAX_COINS);
    await store.flush();
    return ok(res, { refund: true, balance: meU.coins });
  }
  const mult = games.minesMult(g.bombs, k);
  const payout = Math.round(g.bet * mult);
  const rec = meta.recordRound(store, meU, 'MINES', g.bet, payout, `Tarik ×${mult.toFixed(2)} (${k} tile)`, g.mode !== 'NORMAL');
  meU.coins = clamp(meU.coins + payout, 0, MAX_COINS);
  await store.flush();
  hub.send('feed', { rounds: [pubRound(rec)] });
  return ok(res, gameOut(meU, rec, { cashedAt: mult, k, bombs: g.bombPos }));
}

module.exports = { handleApi, sessions, authUser };
