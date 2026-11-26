'use strict';
/* ============================================================
   SSE + BOTS — live feed global + simulasi pemain bot.
   ============================================================ */
const { pick, rand } = require('./util');
const games = require('./games');
const { recordRound } = require('./meta');

/* ---------- SSE hub: push event ke semua klien ---------- */
class Hub {
  constructor() { this.clients = new Set(); }
  add(res) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(':ok\n\n');
    const hb = setInterval(() => { try { res.write(':hb\n\n'); } catch {} }, 25000);
    res.on('close', () => { clearInterval(hb); this.clients.delete(res); });
    this.clients.add(res);
    return () => this.clients.delete(res);
  }
  send(type, payload) {
    const msg = `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of this.clients) { try { res.write(msg); } catch {} }
  }
  get n() { return this.clients.size; }
}

/* ---------- bot engine (server-side) ---------- */
function botPlayOnce(store, b) {
  const g = pick(['SLOT', 'DADU', 'ROULETTE', 'CRASH', 'MINES']);
  if (b.coins < 100) b.coins = 10000;
  const bet = 100 + rand(Math.min(b.coins, 20000));
  let mult = 0, label = '';
  if (g === 'SLOT') { const r = games.playSlot('NORMAL'); mult = r.mult; label = r.label; }
  else if (g === 'DADU') { const r = games.playDice('NORMAL', pick(['BESAR', 'KECIL'])); mult = r.mult; label = r.label; }
  else if (g === 'ROULETTE') { const r = games.playRoulette('NORMAL', pick(['MERAH', 'HITAM'])); mult = r.mult; label = r.label; }
  else if (g === 'CRASH') {
    const target = 1.5 + Math.random() * 3;
    const cp = games.crashPoint('NORMAL');
    if (cp >= target) { mult = target; label = `Cash-out ×${target.toFixed(2)}`; }
    else { mult = 0; label = `Meledak di ×${cp.toFixed(2)}`; }
  } else {
    const bombs = 1 + rand(5);
    let k = 0, alive = true;
    while (alive && k < 3 + rand(3)) {
      if (Math.random() < bombs / (25 - k)) alive = false;
      else k++;
    }
    if (k > 0) { mult = games.minesMult(bombs, k); label = `Tarik setelah ${k} tile`; } else { mult = 0; label = 'Kena bom tile pertama'; }
  }
  const payout = mult * bet;
  b.coins = Math.max(0, b.coins - bet + payout);
  const rec = recordRound(store, b, g, bet, payout, label, false);
  return rec;
}

function startBotLoop(store, hub) {
  let busy = false;
  setInterval(async () => {
    if (busy || !store?.data?.users) return;
    busy = true;
    try {
      const bots = store.data.users.filter(u => u.isBot);
      if (!bots.length) { busy = false; return; }
      const freq = Math.round(store.data.settings.botFreq || 5);
      const n = Math.random() < (freq / 10) ? 1 + rand(2) : (Math.random() < .3 ? 1 : 0);
      if (n > 0) {
        const recs = [];
        for (let i = 0; i < n; i++) recs.push(botPlayOnce(store, pick(bots)));
        await store.flush();
        hub.send('feed', { rounds: recs.map(r => pubRound(r)) });
      }
    } catch (e) { console.error('[bots]', e.message); }
    busy = false;
  }, 4200);
  // autosave berkala untuk round-limit trimming dll.
  setInterval(async () => {
    if (store?.data) { try { await store.flush(); } catch (e) { console.error('[autosave]', e.message); } }
  }, 20000);
}

function pubRound(r) {
  return {
    id: r.id, username: r.username, game: r.game, bet: r.bet,
    payout: r.payout, net: r.payout - r.bet, label: r.label,
    rigged: !!r.rigged, t: r.t, bot: !!r.bot,
  };
}

module.exports = { Hub, startBotLoop, botPlayOnce, pubRound };
