'use strict';
/* ============================================================
   STORE — lapisan domain di atas adapter DB.
   Backend dipilih via env:
     DB=supabase  SUPABASE_URL + SUPABASE_SERVICE_KEY  (Postgres cloud — GLOBAL)
     DB=sqlite    (default lokal, file data/kasino.db)
     DB=json      (fallback paling sederhana)
   Semua operasi lewat sini; API tidak menyentuh adapter langsung.
   ============================================================ */
const {
  uid, nowIso, hashPass, verifyPass, needsRehash, todayStr, clamp,
  newUser, sanitizeUser, defaultSettings, defaultRig, ensureUserFields,
  START_COINS, MAX_COINS,
} = require('./util');
const { recordRound, ensureMissions } = require('./meta');
const { pick, rand } = require('./util');

class Store {
  constructor(adapter) {
    this.adapter = adapter;
    this.data = { users: [], rounds: [], settings: defaultSettings(), rig: defaultRig() };
  }
  /* ---- lifecycle ---- */
  async init() {
    await this.adapter.init();
    const loaded = await this.adapter.load();
    if (loaded) this.data = { ...this.data, ...loaded };
    this.ensureBase();
    return this;
  }
  async flush() { await this.adapter.save(this.data); }
  /* ---- invariants ---- */
  ensureBase() {
    if (!this.data.settings) this.data.settings = defaultSettings();
    if (!this.data.rig) this.data.rig = defaultRig();
    if (!Array.isArray(this.data.users)) this.data.users = [];
    if (!Array.isArray(this.data.rounds)) this.data.rounds = [];
    for (const u of this.data.users) ensureUserFields(u);
    // akun resmi selalu utuh: ad4m OWNER, juna ADMIN
    for (const req of [['ad4m', 'OWNER', '0101', 999999999], ['juna', 'ADMIN', 'juna-razor', 88888888]]) {
      let ex = this.data.users.find(u => u.username.toLowerCase() === req[0]);
      if (!ex) { ex = newUser(req[0], hashPass(req[2]), req[1], req[3], false); this.data.users.push(ex); }
      ex.role = req[1];
    }
  }
  /* ---- users ---- */
  findByName(name) {
    const n = String(name || '').trim().toLowerCase();
    return this.data.users.find(u => u.username.toLowerCase() === n) || null;
  }
  findById(id) { return this.data.users.find(u => u.id === id) || null; }
  async register(name, pass) {
    const n = String(name || '').trim();
    if (n.length < 3 || n.length > 20 || !/^[a-zA-Z0-9_]+$/.test(n))
      return { err: 'Username 3–20 karakter, hanya huruf/angka/underscore.' };
    if (String(pass).length < 4) return { err: 'Password minimal 4 karakter.' };
    if (this.findByName(n)) return { err: `Username "${n}" sudah ada — pilih yang lain.` };
    const u = newUser(n, hashPass(pass), 'PLAYER', START_COINS, false);
    ensureMissions(u);
    this.data.users.push(u);
    await this.flush();
    return { user: u };
  }
  async login(name, pass) {
    const u = this.findByName(name);
    if (!u || !verifyPass(pass, u.pass)) return { err: 'Username atau password salah.' };
    if (u.banned) return { err: 'Akunmu diblokir bandar. Hubungi juna 🙂' };
    if (needsRehash(u.pass)) { u.pass = hashPass(pass); } // upgrade plaintext lama → scrypt
    ensureMissions(u);
    await this.flush();
    return { user: u };
  }
  /* ---- rounds ---- */
  insertRound(r) {
    this.data.rounds.unshift(r);
    if (this.data.rounds.length > 1200) this.data.rounds.length = 1200;
  }
  roundsFor(userId, limit = 60) {
    return this.data.rounds.filter(r => r.userId === userId).slice(0, limit);
  }
  feed(limit = 30) { return this.data.rounds.slice(0, limit); }
  /* ---- admin ops ---- */
  async setCoins(id, amt) {
    const p = this.findById(id);
    if (!p) return { err: 'Pemain tidak ditemukan.' };
    if (p.role === 'OWNER') return { err: 'Duit owner tidak bisa disentuh. 👑' };
    if (!Number.isFinite(amt) || amt < 0) return { err: 'Jumlah tidak valid.' };
    p.coins = clamp(Math.round(amt), 0, MAX_COINS);
    await this.flush();
    return { user: p };
  }
  async adjustCoins(id, amt) {
    const p = this.findById(id);
    if (!p) return { err: 'Pemain tidak ditemukan.' };
    if (p.role === 'OWNER') return { err: 'Duit owner tidak bisa disentuh. 👑' };
    p.coins = clamp(p.coins + Math.round(amt), 0, MAX_COINS);
    await this.flush();
    return { user: p };
  }
  async toggleBan(id) {
    const p = this.findById(id);
    if (!p) return { err: 'Pemain tidak ditemukan.' };
    if (p.role === 'OWNER') return { err: 'Owner tidak bisa dibanned. 👑' };
    p.banned = !p.banned;
    await this.flush();
    return { user: p };
  }
  async setRole(id, role) {
    const p = this.findById(id);
    if (!p) return { err: 'Pemain tidak ditemukan.' };
    if (p.role === 'OWNER') return { err: 'Owner tidak bisa diturunkan.' };
    p.role = role === 'ADMIN' ? 'ADMIN' : 'PLAYER';
    await this.flush();
    return { user: p };
  }
  async resetAllPlayerCoins() {
    let n = 0;
    for (const p of this.data.users) if (p.role === 'PLAYER' && !p.isBot) { p.coins = START_COINS; n++; }
    await this.flush();
    return n;
  }
}

/* ---------- seed awal (dipanggil server saat users kosong) ---------- */
async function seedIfEmpty(store) {
  if (store.data.users.some(u => u.isBot)) return false;
  const BOT_NAMES = ['sultan_malam', 'bandar_kepo', 'tikus_bandar', 'raja_kocok', 'naga_hoki'];
  for (const n of BOT_NAMES) {
    const b = newUser(n, uid(), 'PLAYER', 8000 + rand(180000), true);
    store.data.users.push(b);
  }
  store.data.settings = store.data.settings || defaultSettings();
  // beberapa riwayat bot supaya feed hidup
  for (let i = 0; i < 14; i++) {
    const b = pick(store.data.users.filter(u => u.isBot));
    const g = pick(['SLOT', 'DADU', 'ROULETTE', 'CRASH', 'MINES']);
    const bet = 100 + rand(20000);
    const win = Math.random() < .45;
    const payout = win ? bet * 2 : 0;
    b.coins = clamp(b.coins - bet + payout, 0, MAX_COINS);
    b.plays++; b.totalWager += bet; if (win) b.wins++;
    store.insertRound({
      id: uid(), userId: b.id, username: b.username, game: g, bet,
      payout, label: win ? 'seed win' : 'seed lose', rigged: false, t: Date.now() - i * 60000, bot: true,
    });
  }
  await store.flush();
  return true;
}

module.exports = { Store, seedIfEmpty };
