'use strict';
/* ============================================================
   KASINO JUNA FULLSTACK — util server
   ============================================================ */
const crypto = require('crypto');

const rand = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[rand(a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = () => Date.now().toString(36) + crypto.randomBytes(5).toString('hex');
const nowIso = () => new Date().toISOString();
const todayStr = () => new Date().toISOString().slice(0, 10);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

/* ---------- password: scrypt salted (format s2$salt$hash) ---------- */
function hashPass(pass) {
  const salt = crypto.randomBytes(8).toString('hex');
  const h = crypto.scryptSync(String(pass), salt, 32).toString('hex');
  return 's2$' + salt + '$' + h;
}
function verifyPass(pass, stored) {
  try {
    const s = String(stored || '');
    if (s.startsWith('s2$')) {
      const [, salt, h] = s.split('$');
      const c = crypto.scryptSync(String(pass), salt, 32).toString('hex');
      return crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(c, 'hex'));
    }
    return String(pass) === s; // legacy plaintext (hasil import backup v3) — cocokkan langsung
  } catch { return false; }
}
const needsRehash = (stored) => !String(stored || '').startsWith('s2$');

/* ---------- bentuk user (skema sama dengan v3, pass = hash) ---------- */
const START_COINS = 10000, MIN_BET = 100, MAX_BET = 100000, MAX_COINS = 999999999;
function newUser(name, pass, role, coins, isBot) {
  return {
    id: uid(), username: name, pass, role: role || 'PLAYER',
    coins, banned: false, isBot: !!isBot, createdAt: nowIso(),
    xp: 0, level: 1, totalWager: 0, biggestWin: 0, wins: 0, plays: 0,
    achs: [], lastBonus: null, streak: 0, missions: null, missionDay: null, missionMeta: null,
  };
}
function sanitizeUser(u) {
  const c = Object.assign({}, u);
  delete c.pass; delete c.missions; delete c.missionMeta; delete c.missionDay;
  return c;
}
function defaultSettings() {
  return {
    marquee: 'SELAMAT DATANG DI KASINO JUNA — 5 MEJA, JACKPOT PROGRESIF & LEVEL! 🎰',
    jackpot: 250000,
    baseBonus: 10000,
    botFreq: 5,
  };
}
function defaultRig() {
  return { mode: 'NORMAL', targetGame: 'ALL', targetUser: '', updatedBy: 'sistem', updatedAt: nowIso() };
}
function ensureUserFields(u) {
  const base = newUser('x', 'x', 'PLAYER', 0);
  for (const k of Object.keys(base)) if (u[k] === undefined) u[k] = base[k];
  if (!Array.isArray(u.achs)) u.achs = [];
  u.coins = clamp(Math.round(u.coins || 0), 0, MAX_COINS);
  return u;
}

module.exports = {
  rand, pick, clamp, uid, nowIso, todayStr, sleep,
  hashPass, verifyPass, needsRehash,
  START_COINS, MIN_BET, MAX_BET, MAX_COINS,
  newUser, sanitizeUser, defaultSettings, defaultRig, ensureUserFields,
};
