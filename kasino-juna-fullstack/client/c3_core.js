<script>
'use strict';
/* ============================================================
   KASINO JUNA FULLSTACK — client API-driven.
   Semua logika & data ada di SERVER; browser hanya tampilan.
   ============================================================ */

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const fmt = (n) => new Intl.NumberFormat('id-ID').format(Math.round(n));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const MIN_BET = 100, MAX_BET = 100000;

/* ---------- state client ---------- */
let ME = null;            // user saya (sanitized, tanpa pass)
let MY_MISSIONS = null;   // misi aktif
let SETTINGS = { marquee: '', jackpot: 0 };
let LB = [];              // leaderboard
let TOKEN = sessionStorage.getItem('kjToken') || null;
let curView = 'lobby';
let lbMode = 'coins';
let histFilter = 'ALL';
let userSearchQ = '';

/* ---------- API ---------- */
/* API_BASE diisi lewat config.js: kosong ('') = API di domain yang sama
   (buka lewat server Node); URL lengkap = backend di host terpisah (Netlify dll). */
const API_BASE = String(window.KASINO_API_BASE || '').replace(/\/+$/, '');
async function api(method, path, body) {
  const opt = { method, headers: {} };
  if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  if (TOKEN) opt.headers['X-Auth-Token'] = TOKEN;
  let r;
  try { r = await fetch(API_BASE + '/api/' + path, opt); }
  catch { throw new Error('Server tidak terjangkau. Cek koneksi.'); }
  let d = {};
  try { d = await r.json(); } catch {}
  if (!r.ok) {
    const msg = d.error || ('HTTP ' + r.status);
    if (r.status === 401 && TOKEN) { TOKEN = null; sessionStorage.removeItem('kjToken'); location.reload(); }
    throw new Error(msg);
  }
  return d;
}
const GET = (p) => api('GET', p);
const POST = (p, b) => api('POST', p, b || {});

/* ---------- toast ---------- */
function toast(title, desc, kind, isAch) {
  const box = $('#toasts');
  const el = document.createElement('div');
  el.className = 'toast ' + (kind || '') + (isAch ? ' ach' : '');
  const ic = isAch ? '🏆' : kind === 'err' ? '⚠️' : kind === 'ok' ? '✅' : 'ℹ️';
  el.innerHTML = `<span class="ic">${ic}</span><div><b>${esc(title)}</b>${desc ? `<span>${esc(desc)}</span>` : ''}</div>`;
  box.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 350); }, 3600);
}

/* ---------- efek pasca-putaran ---------- */
function applyEffects(d) {
  if (d.user) ME = d.user;
  if (d.balance !== undefined) { ME.coins = d.balance; }
  setCoinsDisplay(ME.coins);
  $('#stYou').textContent = fmt(ME.coins);
  $('#lvlBadge').textContent = '⭐ LV ' + ME.level;
  if (d.lvlUp) { lvlUpFlash(d.lvlUp.level, d.lvlUp.reward); toast('Naik Level!', `Level ${d.lvlUp.level} — hadiah ${fmt(d.lvlUp.reward)} koin masuk dompet.`, 'ok'); }
  if (Array.isArray(d.achs) && d.achs.length) {
    for (const a of d.achs) { toast(`Achievement: ${a.name}`, `${a.em} ${a.desc} — hadiah ${fmt(a.reward)} koin!`, 'ok', true); confetti(70); }
  }
}
function resultBanner(el, net, label, extra) {
  const w = net > 0;
  el.innerHTML = `<div class="result ${w ? 'w' : 'l'}">
    ${w ? `🎉 MENANG +${fmt(net)} KOIN` : `💥 KALAH −${fmt(Math.abs(net))} KOIN`}
    <small>${esc(label)}${extra ? ' · ' + esc(extra) : ''}</small>
  </div>`;
}

/* ============================================================
   AUTH
   ============================================================ */
let authMode = 'login';
function setAuthMode(m) {
  authMode = m;
  $('#segLogin').classList.toggle('on', m === 'login');
  $('#segReg').classList.toggle('on', m === 'register');
  $('#authBtnTxt').textContent = m === 'login' ? 'MASUK MEJA' : 'DAFTAR + 10.000 KOIN';
  $('#authErr').textContent = '';
}
async function submitAuth(e) {
  e.preventDefault();
  const name = $('#fUser').value.trim(), pass = $('#fPass').value;
  $('#authErr').textContent = '';
  const btn = $('#authBtn');
  btn.disabled = true;
  try {
    const d = await POST(authMode === 'login' ? 'auth/login' : 'auth/register', { username: name, password: pass });
    TOKEN = d.token; sessionStorage.setItem('kjToken', TOKEN);
    ME = d.user; SETTINGS = d.settings || SETTINGS;
    await enterApp();
    if (authMode === 'register' && d.welcome) {
      $('#welcomeName').textContent = `Selamat bergabung, ${ME.username}! Kamu resmi pemain Kasino Juna.`;
      openModal('#modalWelcome');
    }
  } catch (err) {
    $('#authErr').textContent = err.message;
    $('#authForm').classList.add('shake');
    setTimeout(() => $('#authForm').classList.remove('shake'), 500);
    SND.lose();
  }
  btn.disabled = false;
}

/* ============================================================
   NAV — INI DULU BUG-NYA: tab secret (bandar+owner) dibuka
   untuk ADMIN. Sekarang: tab bandar = ADMIN/OWNER, tab owner
   = OWNER SAJA. Dan server tetap 403 sebagai benteng terakhir.
   ============================================================ */
const VIEWS = [
  { id: 'lobby', label: 'Kasino', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v14"/><path d="M9 21v-6h6v6"/><rect x="9" y="9" width="2" height="2"/><rect x="13" y="9" width="2" height="2"/></svg>' },
  { id: 'bonus', label: 'Bonus', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/></svg>' },
  { id: 'papan', label: 'Peringkat', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>' },
  { id: 'profil', label: 'Profil', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>' },
  { id: 'riwayat', label: 'Riwayat', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>' },
  { id: 'bandar', label: 'Bandar', secret: 'admin', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>' },
  { id: 'owner', label: 'Owner', secret: 'owner', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 4 3 12h14l3-12-6 7Z"/><path d="M2 4h20"/><path d="M12 16v6"/><path d="m8 22 4-3 4 3"/></svg>' },
];
const GAME_VIEWS = ['slot', 'dadu', 'roulette', 'crash', 'mines'];
function allowedViews() {
  const role = ME?.role || 'PLAYER';
  return VIEWS.filter(v =>
    !v.secret ||
    (v.secret === 'admin' && (role === 'ADMIN' || role === 'OWNER')) ||
    (v.secret === 'owner' && role === 'OWNER'));
}
function buildNav() {
  const tabs = $('#tabs'), bn = $('#botnav');
  tabs.innerHTML = ''; bn.innerHTML = '';
  for (const v of allowedViews()) {
    const t = document.createElement('button');
    t.className = 'tab-btn' + (v.secret ? ' secret' : '') + (v.id === curView ? ' on' : '');
    t.innerHTML = v.icon + v.label;
    t.onclick = () => go(v.id);
    tabs.appendChild(t);
    const b = document.createElement('button');
    b.className = 'bn' + (v.id === curView ? ' on' : '');
    b.innerHTML = v.icon + `<span>${v.label}</span>`;
    b.onclick = () => go(v.id);
    bn.appendChild(b);
  }
}
function go(id) {
  const ok = GAME_VIEWS.includes(id) || allowedViews().some(v => v.id === id);
  if (!ok) id = 'lobby';
  curView = id;
  $$('.view').forEach(v => v.classList.remove('on'));
  $('#view-' + id).classList.add('on');
  buildNav();
  SND.click();
  scrollTo({ top: 0, behavior: 'smooth' });
  if (id === 'lobby') renderLobbyBits();
  if (id === 'papan') renderLB();
  if (id === 'riwayat') renderHistory();
  if (id === 'profil') renderProfile();
  if (id === 'bonus') renderBonus();
  if (id === 'bandar') renderBandar();
  if (id === 'owner') renderOwner();
}

/* ============================================================
   SSE — live feed global + notifikasi settings/rig
   ============================================================ */
let es = null;
function connectStream() {
  try { es = new EventSource(API_BASE + '/api/stream'); } catch { return; }
  es.addEventListener('feed', (e) => {
    const d = JSON.parse(e.data);
    if (d.rounds) { prependFeed(d.rounds); if (curView === 'bandar') renderBandarFeed(); }
  });
  es.addEventListener('settings', (e) => {
    const d = JSON.parse(e.data);
    if (d.marquee) { SETTINGS.marquee = d.marquee; renderMarquee(); }
    if (d.jackpot !== undefined) SETTINGS.jackpot = d.jackpot;
    renderJackpot();
  });
  es.addEventListener('force-refresh', async () => {
    try { const d = await GET('me'); ME = d.user; applyEffects(d); renderShell(); } catch {}
  });
}
