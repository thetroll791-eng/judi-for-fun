'use strict';
/* ============================================================
   META-GAME (server): XP & level, VIP, achievements, misi,
   bonus streak, jackpot, pen Recording putaran.
   ============================================================ */
const { clamp, todayStr, MAX_COINS, pick, rand, uid } = require('./util');

const xpForLevel = (lv) => 100 * lv;
function addXP(u, amount) {
  u.xp += amount;
  let ups = 0;
  while (u.xp >= xpForLevel(u.level)) {
    u.xp -= xpForLevel(u.level);
    u.level++;
    ups++;
  }
  if (ups > 0) {
    const reward = u.level * 2000;
    u.coins = clamp(u.coins + reward, 0, MAX_COINS);
    u._lvlUp = { level: u.level, reward };
  }
  return ups;
}

const VIP_TIERS = [
  { id: 'BRONZE',   label: 'Bronze',   em: '🥉', min: 0,        mult: 1.0 },
  { id: 'SILVER',   label: 'Silver',   em: '🥈', min: 25000,   mult: 1.2 },
  { id: 'GOLD',     label: 'Gold',     em: '🥇', min: 100000,  mult: 1.5 },
  { id: 'PLATINUM', label: 'Platinum', em: '💠', min: 500000,  mult: 2.0 },
  { id: 'DIAMOND',  label: 'Diamond',  em: '💎', min: 2000000, mult: 3.0 },
];
function vipOf(u) {
  let t = VIP_TIERS[0];
  for (const v of VIP_TIERS) if (u.totalWager >= v.min) t = v;
  return t;
}

const ACHS = [
  { id: 'first', em: '🐣', name: 'Langkah Pertama', desc: 'Mainkan 1 putaran apa pun', reward: 1000, test: u => u.plays >= 1 },
  { id: 'plays10', em: '🎮', name: 'Pemanasan', desc: 'Mainkan 10 putaran', reward: 2000, test: u => u.plays >= 10 },
  { id: 'plays50', em: '🕹️', name: 'Kecanduan Ringan', desc: 'Mainkan 50 putaran', reward: 5000, test: u => u.plays >= 50 },
  { id: 'plays200', em: '🧠', name: 'Master Meja', desc: 'Mainkan 200 putaran', reward: 20000, test: u => u.plays >= 200 },
  { id: 'win1', em: '🥳', name: 'Menang Pertama', desc: 'Menangkan 1 putaran', reward: 1000, test: u => u.wins >= 1 },
  { id: 'win25', em: '🔥', name: 'Nempel Terus', desc: 'Menangkan 25 putaran', reward: 5000, test: u => u.wins >= 25 },
  { id: 'big10k', em: '💼', name: 'Untung Besar', desc: 'Menang 10.000+ dalam sekali putaran', reward: 5000, test: u => u.biggestWin >= 10000 },
  { id: 'big50k', em: '💰', name: 'Sultan Seketika', desc: 'Menang 50.000+ sekali putaran', reward: 15000, test: u => u.biggestWin >= 50000 },
  { id: 'rich100k', em: '🏦', name: 'Centeng 100K', desc: 'Punya 100.000 koin sekaligus', reward: 10000, test: u => u.coins >= 100000 },
  { id: 'rich1m', em: '👑', name: 'Miliarder Koin', desc: 'Punya 1.000.000 koin sekaligus', reward: 50000, test: u => u.coins >= 1000000 },
  { id: 'wager100k', em: '📈', name: 'High Roller', desc: 'Total taruhan 100.000+', reward: 10000, test: u => u.totalWager >= 100000 },
  { id: 'wager1m', em: '🚀', name: 'Whale Terkerah', desc: 'Total taruhan 1.000.000+', reward: 30000, test: u => u.totalWager >= 1000000 },
  { id: 'lvl5', em: '⭐', name: 'Bintang Naik', desc: 'Capai Level 5', reward: 5000, test: u => u.level >= 5 },
  { id: 'streak7', em: '📅', name: 'Setia Datang', desc: 'Bonus harian streak 7 hari', reward: 10000, test: u => u.streak >= 7 },
];
function checkAchs(u) {
  if (u.isBot) return [];
  const got = [];
  for (const a of ACHS) {
    if (!u.achs.includes(a.id) && a.test(u)) {
      u.achs.push(a.id);
      u.coins = clamp(u.coins + a.reward, 0, MAX_COINS);
      got.push(a);
    }
  }
  return got;
}

const MISSION_POOL = [
  { id: 'm_play5',  em: '🎲', name: 'Mainkan 5 putaran',    goal: 5,  rw: 2000, key: 'plays' },
  { id: 'm_play15', em: '🎯', name: 'Mainkan 15 putaran',   goal: 15, rw: 5000, key: 'plays' },
  { id: 'm_win3',   em: '🥇', name: 'Menangkan 3 putaran',  goal: 3,  rw: 4000, key: 'wins' },
  { id: 'm_win8',   em: '🔥', name: 'Menangkan 8 putaran',  goal: 8,  rw: 8000, key: 'wins' },
  { id: 'm_wag5k',  em: '💰', name: 'Taruhan total 5.000',  goal: 5000, rw: 2500, key: 'wager' },
  { id: 'm_wag20k', em: '💎', name: 'Taruhan total 20.000', goal: 20000, rw: 6000, key: 'wager' },
  { id: 'm_game3',  em: '🎡', name: 'Coba 3 meja berbeda',  goal: 3,  rw: 3000, key: 'games' },
];
function ensureMissions(u) {
  const today = todayStr();
  if (u.missionDay !== today || !u.missions) {
    const plays = MISSION_POOL.filter(m => m.key === 'plays');
    const others = MISSION_POOL.filter(m => m.key !== 'plays');
    const m1 = pick(plays);
    let rest = others.filter(m => m.id !== m1.id);
    const m2 = rest.splice(rand(rest.length), 1)[0];
    const m3 = rest.splice(rand(rest.length), 1)[0];
    u.missions = [m1, m2, m3].map(m => ({ id: m.id, prog: 0, claimed: false }));
    u.missionDay = today;
    u.missionMeta = { gamesToday: [] };
  }
}
const missionDef = (id) => MISSION_POOL.find(m => m.id === id);
function missionProgress(u, ev) {
  ensureMissions(u);
  const mm = u.missionMeta || (u.missionMeta = { gamesToday: [] });
  for (const m of u.missions) {
    if (m.claimed) continue;
    const def = missionDef(m.id);
    if (!def) continue;
    if (def.key === 'plays') m.prog++;
    else if (def.key === 'wins' && ev.win) m.prog++;
    else if (def.key === 'wager') m.prog += ev.wager;
    else if (def.key === 'games') {
      if (ev.game && !mm.gamesToday.includes(ev.game)) { mm.gamesToday.push(ev.game); m.prog = mm.gamesToday.length; }
    }
    m.prog = Math.min(m.prog, def.goal);
  }
}

function bonusState(u) {
  const today = todayStr();
  if (u.lastBonus === today) return { can: false, streak: u.streak };
  return { can: true, streak: u.streak };
}
function claimBonus(u, settings) {
  const today = todayStr();
  if (u.lastBonus === today) return null;
  const yest = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  u.streak = (u.lastBonus === yest) ? u.streak + 1 : 1;
  u.lastBonus = today;
  const tier = vipOf(u);
  const amt = Math.round(settings.baseBonus * (1 + 0.25 * (u.streak - 1)) * tier.mult);
  u.coins = clamp(u.coins + amt, 0, MAX_COINS);
  checkAchs(u);
  return { amt, streak: u.streak };
}

function jackpotAdd(settings, bet) {
  settings.jackpot = Math.round((settings.jackpot || 0) + bet * 0.02);
}
function jackpotWin(u, settings) {
  const pot = settings.jackpot || 0;
  settings.jackpot = 250000;
  u.coins = clamp(u.coins + pot, 0, MAX_COINS);
  return pot;
}

/* Dipanggil tiap putaran selesai (server-side). */
function recordRound(store, u, game, bet, payout, label, rigged) {
  u.plays++;
  u.totalWager += bet;
  if (payout > bet) u.wins++;
  if (payout - bet > u.biggestWin) u.biggestWin = payout - bet;
  const rec = {
    id: uid(), userId: u.id, username: u.username, game, bet,
    payout, label, rigged: !!rigged, t: Date.now(), bot: !!u.isBot,
  };
  store.insertRound(rec);
  addXP(u, Math.max(1, Math.round(bet / 200)));
  missionProgress(u, { game, bet, win: payout > bet, wager: bet });
  checkAchs(u);
  jackpotAdd(store.data.settings, bet);
  return rec;
}

module.exports = {
  xpForLevel, addXP, VIP_TIERS, vipOf, ACHS, checkAchs,
  MISSION_POOL, ensureMissions, missionDef, missionProgress,
  bonusState, claimBonus, jackpotAdd, jackpotWin, recordRound,
};
