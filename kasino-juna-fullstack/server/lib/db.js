'use strict';
/* ============================================================
   DB ADAPTERS — 3 backend dengan interface identik:
     init() / load() / save(data)
   - SupabaseAdapter: Postgres via REST (database GLOBAL, cloud)
   - SqliteAdapter:   node:sqlite bawaan Node 22+ (default lokal)
   - JsonAdapter:     file JSON polos (fallback tanpa prasyarat)
   ============================================================ */
const fs = require('fs');
const path = require('path');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', '..', 'data');

/* ============ SUPABASE (Postgres cloud — GLOBAL) ============ */
class SupabaseAdapter {
  constructor(url, key) {
    if (!url || !key) throw new Error('Supabase butuh SUPABASE_URL dan SUPABASE_SERVICE_KEY');
    this.url = String(url).replace(/\/+$/, '');
    this.key = key;
  }
  async rpc0(method, body) {
    const res = await fetch(`${this.url}/rest/v1/rpc/${method}`, {
      method: 'POST',
      headers: {
        'apikey': this.key,
        'Authorization': `Bearer ${this.key}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=representation',
      },
      body: JSON.stringify(body || {}),
    });
    const txt = await res.text();
    let j = null;
    try { j = txt ? JSON.parse(txt) : null; } catch { j = null; }
    if (!res.ok) {
      const msg = (j && j.message) || txt && txt.slice(0, 200) || res.status;
      throw new Error(`Supabase ${method} gagal (${res.status}): ${msg}`);
    }
    return j;
  }
  async init() {
    // ping ringan: pastikan koneksi + skema berfungsi
    const r = await this.rpc0('kasino_ping', {});
    if (!r || !r.ok) throw new Error('Supabase kasino_ping tidak merespon benar: ' + JSON.stringify(r));
  }
  async load() {
    const j = await this.rpc0('kasino_state_load', {});
    if (!j || !j.ok) throw new Error('kasino_state_load gagal');
    return normalizeState(j.data);
  }
  async save(data) {
    const j = await this.rpc0('kasino_state_save', { payload: data });
    if (!j || !j.ok) throw new Error('kasino_state_save gagal');
  }
}

/* ============ SQLITE (default lokal) ============ */
class SqliteAdapter {
  constructor(file) {
    this.file = file || path.join(DATA_DIR, 'kasino.db');
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const { DatabaseSync } = require('node:sqlite');
    this.db = new DatabaseSync(this.file);
  }
  init() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
    `);
    return Promise.resolve();
  }
  async load() {
    const row = this.db.prepare('SELECT v FROM kv WHERE k=?').get('snapshot');
    if (row) { try { return normalizeState(JSON.parse(row.v)); } catch {} }
    return null;
  }
  async save(data) {
    this.db.prepare('INSERT INTO kv(k, v) VALUES(?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v')
      .run('snapshot', JSON.stringify({ users: data.users, rounds: data.rounds.slice(-1200) }));
    this.db.prepare('INSERT INTO kv(k, v) VALUES(?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v')
      .run('settings', JSON.stringify(data.settings));
    this.db.prepare('INSERT INTO kv(k, v) VALUES(?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v')
      .run('rig', JSON.stringify(data.rig));
  }
}

/* ============ JSON (fallback) ============ */
class JsonAdapter {
  constructor(file) {
    this.file = file || path.join(DATA_DIR, 'kasino.json');
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
  }
  init() { return Promise.resolve(); }
  async load() {
    try {
      const raw = fs.readFileSync(this.file, 'utf8');
      if (raw) return normalizeState(JSON.parse(raw));
    } catch {}
    return null;
    }
  async save(data) {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ users: data.users, rounds: data.rounds.slice(-1200), settings: data.settings, rig: data.rig }));
    fs.renameSync(tmp, this.file);
  }
}

/* ---------- normalisasi state dari backend apa pun ---------- */
function normalizeState(d) {
  if (!d || typeof d !== 'object') return null;
  const out = { users: [], rounds: [], settings: null, rig: null };
  if (Array.isArray(d.users)) out.users = d.users;
  else if (d.users && typeof d.users === 'object' && Array.isArray(d.users.users)) out.users = d.users.users;
  if (Array.isArray(d.rounds)) out.rounds = d.rounds;
  else if (d.rounds && typeof d.rounds === 'object' && Array.isArray(d.rounds.rounds)) out.rounds = d.rounds.rounds;
  if (d.settings) out.settings = d.settings;
  if (d.rig) out.rig = d.rig;
  return out;
}

function makeAdapter() {
  const kind = (process.env.DB || '').toLowerCase();
  if (kind === 'supabase' || process.env.SUPABASE_URL) {
    return new SupabaseAdapter(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_ANON_KEY);
  }
  if (kind === 'json') return new JsonAdapter();
  return new SqliteAdapter(); // default
}

module.exports = { makeAdapter, SupabaseAdapter, SqliteAdapter, JsonAdapter, normalizeState };
