
/* ============================================================
   AUDIO, CONFETTI, FX, PREFERENSI (lokal browser saja)
   ============================================================ */

let AC = null;
function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch {} } return AC; }
function beep(freq, dur, type, vol) {
  if (!PREF.sound) return;
  const c = ac(); if (!c) return;
  if (c.state === 'suspended') c.resume();
  const o = c.createOscillator(), g = c.createGain();
  o.type = type || 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(vol || 0.12, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + (dur || 0.12));
  o.connect(g).connect(c.destination);
  o.start(); o.stop(c.currentTime + (dur || 0.12));
}
const SND = {
  click: () => beep(660, .06, 'triangle', .08),
  spin: () => beep(220, .3, 'sawtooth', .05),
  tick: () => beep(1200, .03, 'square', .04),
  win: () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, .16, 'triangle', .12), i * 90)); },
  jackpot: () => { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => setTimeout(() => beep(f, .18, 'square', .09), i * 100)); },
  lose: () => { beep(300, .18, 'sine', .1); setTimeout(() => beep(180, .25, 'sine', .1), 120); },
  cash: () => { beep(880, .08, 'triangle', .1); setTimeout(() => beep(1320, .1, 'triangle', .1), 70); },
  lvl: () => { [392, 523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, .2, 'triangle', .11), i * 110)); },
  boom: () => { beep(90, .5, 'sawtooth', .16); setTimeout(() => beep(60, .6, 'sawtooth', .14), 60); },
};

const PREF = { sound: true, fx: true, anim: true };
function loadPref() {
  try { Object.assign(PREF, JSON.parse(localStorage.getItem('kasinoPref') || '{}')); } catch {}
  applyPref();
}
function savePref() { localStorage.setItem('kasinoPref', JSON.stringify(PREF)); applyPref(); }
function applyPref() {
  $('#optSound').classList.toggle('on', PREF.sound);
  $('#optFx').classList.toggle('on', PREF.fx);
  $('#optAnim').classList.toggle('on', PREF.anim);
  const orbs = $('.aurora'), fl = $('#floaters');
  if (orbs) orbs.style.display = PREF.fx ? '' : 'none';
  if (fl) fl.style.display = PREF.fx ? '' : 'none';
}

/* ---------- confetti ---------- */
const conf = { c: null, ctx: null, parts: [], raf: null };
function confetti(n) {
  if (!PREF.fx) return;
  if (!conf.c) { conf.c = $('#confetti'); conf.ctx = conf.c.getContext('2d'); }
  conf.c.width = innerWidth; conf.c.height = innerHeight;
  const colors = ['#f6c453', '#ffe9a8', '#3ddc84', '#ff5d73', '#7c8cff', '#fff'];
  for (let i = 0; i < (n || 90); i++) {
    conf.parts.push({
      x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * .3,
      w: 6 + Math.random() * 6, h: 9 + Math.random() * 8,
      vx: -1.6 + Math.random() * 3.2, vy: 2.4 + Math.random() * 3.4,
      rot: Math.random() * Math.PI, vr: -.16 + Math.random() * .32,
      col: colors[Math.floor(Math.random() * colors.length)], life: 1,
    });
  }
  if (!conf.raf) confLoop();
}
function confLoop() {
  conf.ctx.clearRect(0, 0, conf.c.width, conf.c.height);
  conf.parts = conf.parts.filter(p => p.life > 0 && p.y < innerHeight + 30);
  for (const p of conf.parts) {
    p.x += p.vx; p.y += p.vy; p.vy += .045; p.rot += p.vr; p.life -= .004;
    conf.ctx.save(); conf.ctx.translate(p.x, p.y); conf.ctx.rotate(p.rot);
    conf.ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    conf.ctx.fillStyle = p.col; conf.ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    conf.ctx.restore();
  }
  if (conf.parts.length) { conf.raf = requestAnimationFrame(confLoop); }
  else { conf.raf = null; conf.ctx.clearRect(0, 0, conf.c.width, conf.c.height); }
}
addEventListener('resize', () => { if (conf.c) { conf.c.width = innerWidth; conf.c.height = innerHeight; } });

/* ---------- partikel melayang ---------- */
const FLOAT_EMOJI = ['🪙', '💎', '♠️', '♥️', '♦️', '♣️', '⭐', '7️⃣'];
function spawnFloater() {
  if (!PREF.fx || !document.getElementById('app') || document.hidden) return;
  const el = document.createElement('div');
  el.className = 'floater';
  el.textContent = FLOAT_EMOJI[Math.floor(Math.random() * FLOAT_EMOJI.length)];
  el.style.left = (Math.random() * 96) + 'vw';
  el.style.fontSize = (0.7 + Math.random() * 1.1) + 'rem';
  el.style.animationDuration = (9 + Math.random() * 9) + 's';
  $('#floaters').appendChild(el);
  setTimeout(() => el.remove(), 19000);
}

/* ---------- count-up wallet ---------- */
let coinAnim = { cur: 0, raf: null };
function setCoinsDisplay(target) {
  const el = $('#coinTxt');
  if (coinAnim.raf) cancelAnimationFrame(coinAnim.raf);
  const from = coinAnim.cur || 0, diff = target - from, t0 = performance.now(), dur = 700;
  if (diff === 0) { el.textContent = fmt(target); return; }
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    const v = Math.round(from + diff * e);
    el.textContent = fmt(v);
    if (k < 1) coinAnim.raf = requestAnimationFrame(step);
    else coinAnim.cur = target;
  };
  coinAnim.raf = requestAnimationFrame(step);
  coinAnim.cur = target;
}
function walletBump() {
  setCoinsDisplay(ME.coins);
  const w = $('#wallet');
  w.classList.remove('bump'); void w.offsetWidth; w.classList.add('bump');
}

/* ---------- flash overlays ---------- */
function bigWinFlash(title, sub) {
  if (!PREF.fx) return;
  $('#bwTxt').textContent = title;
  $('#bwSub').textContent = sub || '';
  const el = $('#bigwin');
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  setTimeout(() => el.classList.remove('on'), 2100);
}
function lvlUpFlash(level, reward) {
  $('#luT').textContent = 'LEVEL ' + level + '!';
  $('#luS').textContent = '🎁 hadiah ' + fmt(reward) + ' koin';
  const el = $('#lvlup');
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  setTimeout(() => el.classList.remove('on'), 2300);
  SND.lvl();
}

/* ---------- modal ---------- */
function openModal(id) { $(id).classList.add('on'); }
function closeModal(id) { $(id).classList.remove('on'); }
function confirmBox(title, msg) {
  return new Promise((res) => {
    $('#cfTitle').textContent = title;
    $('#cfMsg').textContent = msg;
    openModal('#modalConfirm');
    const yes = $('#cfYes'), no = $('#cfNo');
    const done = (v) => { closeModal('#modalConfirm'); yes.onclick = no.onclick = null; res(v); };
    yes.onclick = () => done(true);
    no.onclick = () => done(false);
  });
}

/* ============================================================
   RENDER SHELL + LOBBY + LEADERBOARD + RIWAYAT + PROFIL
   ============================================================ */
const GAME_ICON = { SLOT: '🎰', DADU: '🎲', ROULETTE: '🎡', CRASH: '🚀', MINES: '💣' };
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
function renderShell() {
  $('#whoName').textContent = ME.username;
  $('#whoRole').textContent = ME.role === 'OWNER' ? 'Owner 👑' : ME.role === 'ADMIN' ? 'Bandar 🕶️' : 'Pemain';
  $('#lvlBadge').textContent = '⭐ LV ' + ME.level;
  setCoinsDisplay(ME.coins);
  renderMarquee();
  $('#heroHi').textContent = `HAI, ${ME.username.toUpperCase()} 👋`;
}
function renderMarquee() {
  const m = SETTINGS.marquee || 'SELAMAT DATANG DI KASINO JUNA';
  $('#marqueeTrack').innerHTML = `<span>${esc(m)}</span><span aria-hidden="true">${esc(m)}</span>`;
}
function renderJackpot() {
  const el = $('#jpAmt');
  if (el) el.textContent = '🪙 ' + fmt(SETTINGS.jackpot || 0);
}
async function renderLobbyBits() {
  if (!ME) return;
  $('#stYou').textContent = fmt(ME.coins);
  setCoinsDisplay(ME.coins);
  renderJackpot();
  renderBonusPill();
  try {
    const [on, lb, feed] = await Promise.all([GET('players/online'), GET('leaderboard'), GET('feed')]);
    $('#stOnline').textContent = fmt(on.online);
    LB = lb.players;
    renderLBMini();
    renderFeedList(feed.rounds);
  } catch {}
}
function lbRow(p, i) {
  const r = i < 3 ? `rank r${i + 1}` : 'rank';
  const medal = i === 0 ? '👑 ' : '';
  const tag = p.role === 'OWNER' ? '<span class="tag owner">OWNER</span>' : p.role === 'ADMIN' ? '<span class="tag bandar">BANDAR</span>' : p.isBot ? '<span class="tag bot">BOT</span>' : '';
  const val = lbMode === 'coins' ? '🪙 ' + fmt(p.coins)
    : lbMode === 'level' ? '⭐ LV ' + p.level
    : lbMode === 'bigwin' ? '💥 +' + fmt(p.biggestWin)
    : '🔥 ' + fmt(p.totalWager);
  return `<div class="lb-row${ME && p.id === ME.id ? ' me' : ''}">
    <span class="${r}">${i + 1}</span>
    <span class="tagline"><span class="nm">${medal}${esc(p.username)}</span>${tag}</span>
    <span class="lb-coins">${val}</span>
  </div>`;
}
function renderLBMini() {
  const data = LB.slice().sort((a, b) => b.coins - a.coins);
  $('#lobbyLb').innerHTML = data.length
    ? data.slice(0, 5).map((p, i) => lbRow(p, i)).join('')
    : '<div class="empty">Belum ada pemain.</div>';
}
function renderLB() {
  $$('#lbTabs .lb-tab').forEach(b => b.classList.toggle('on', b.dataset.k === lbMode));
  const key = lbMode === 'bigwin' ? 'biggestWin' : lbMode === 'wager' ? 'totalWager' : lbMode;
  const data = LB.slice().sort((a, b) => (b[key] || 0) - (a[key] || 0));
  $('#lbFull').innerHTML = data.length
    ? data.map((p, i) => lbRow(p, i)).join('')
    : '<div class="empty">Belum ada pemain.</div>';
}

/* ---------- live feed ---------- */
function feedRow(r) {
  const w = r.net !== undefined ? r.net : r.payout - r.bet;
  return `<div class="feed-row">
    <span class="g">${GAME_ICON[r.game] || '🎲'}</span>
    <span class="u">${esc(r.username)}</span>
    ${r.rigged ? '<span class="feed-tag" title="putaran diatur bandar">RIG</span>' : ''}
    <span class="r ${w > 0 ? 'w' : 'l'}">${w > 0 ? '+' : ''}${fmt(w)}</span>
  </div>`;
}
function renderFeedList(rounds) {
  const el = $('#feedList');
  el.innerHTML = rounds && rounds.length ? rounds.map(feedRow).join('') : '<div class="empty">Menunggu aksi pertama…</div>';
}
function prependFeed(rounds) {
  // tambah round baru di atas feed lobby
  const el = $('#feedList');
  if (el.querySelector('.empty')) el.innerHTML = '';
  const html = rounds.map(feedRow).join('');
  el.insertAdjacentHTML('afterbegin', html);
  while (el.children.length > 24) el.lastElementChild.remove();
}

/* ---------- riwayat ---------- */
function timeAgo(t) {
  const s = Math.floor((Date.now() - t) / 1000);
  if (s < 60) return 'baru';
  if (s < 3600) return Math.floor(s / 60) + ' mnt';
  if (s < 86400) return Math.floor(s / 3600) + ' jam';
  return Math.floor(s / 86400) + ' hr';
}
async function renderHistory() {
  try {
    const d = await GET('rounds/mine');
    let rows = d.rounds;
    const total = rows.length, wins = rows.filter(r => r.payout > r.bet).length;
    const wagered = rows.reduce((a, r) => a + r.bet, 0);
    const net = rows.reduce((a, r) => a + r.net, 0);
    $('#histStats').innerHTML = `
      <div class="hist-stat"><b>${total}</b><span>putaran</span></div>
      <div class="hist-stat"><b>${wins}</b><span>menang</span></div>
      <div class="hist-stat"><b>${fmt(wagered)}</b><span>total taruhan</span></div>
      <div class="hist-stat" style="color:${net >= 0 ? 'var(--win)' : 'var(--lose)'}"><b>${net >= 0 ? '+' : ''}${fmt(net)}</b><span>net</span></div>`;
    if (histFilter !== 'ALL') rows = rows.filter(r => r.game === histFilter);
    $('#histList').innerHTML = rows.length ? rows.slice(0, 30).map(r => `
      <div class="hist-row">
        <span class="t">${timeAgo(r.t)}</span>
        <span class="g">${GAME_ICON[r.game] || '🎲'}</span>
        <span class="lb">${esc(r.label)}</span>
        <span class="b">${fmt(r.bet)}</span>
        <span class="n ${r.net > 0 ? 'w' : 'l'}">${r.net > 0 ? '+' : ''}${fmt(r.net)}</span>
      </div>`).join('') : '<div class="empty">Belum ada putaran di filter ini.</div>';
  } catch (e) { toast('Gagal memuat riwayat', e.message, 'err'); }
}

/* ---------- profil + avatar generatif ---------- */
function avatarSVG(u, size) {
  let h = 0;
  for (const c of u.username) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const hue1 = h % 360, hue2 = (h >> 3) % 360;
  const suits = ['♠', '♥', '♦', '♣'];
  const suit = suits[h % 4];
  const pat = h % 3;
  let deco = '';
  if (pat === 0) deco = `<circle cx="${(h % 60) + 20}" cy="${(h % 40) + 24}" r="14" fill="rgba(255,255,255,.14)"/><circle cx="${((h >> 2) % 60) + 20}" cy="${((h >> 4) % 40) + 26}" r="7" fill="rgba(255,255,255,.1)"/>`;
  if (pat === 1) deco = `<path d="M-10 80 L90 -10" stroke="rgba(255,255,255,.16)" stroke-width="12"/><path d="M10 90 L110 -10" stroke="rgba(255,255,255,.09)" stroke-width="6"/>`;
  if (pat === 2) deco = `<rect x="14" y="16" width="16" height="16" rx="4" fill="rgba(255,255,255,.13)"/><rect x="52" y="48" width="20" height="20" rx="4" fill="rgba(255,255,255,.1)"/>`;
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" width="${size || 86}" height="${size || 86}">
    <defs><linearGradient id="g${u.id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="hsl(${hue1},65%,42%)"/><stop offset="1" stop-color="hsl(${hue2},70%,26%)"/>
    </linearGradient></defs>
    <rect width="100" height="100" rx="24" fill="url(#g${u.id})"/>
    ${deco}
    <text x="50" y="50" font-size="42" text-anchor="middle" dominant-baseline="central"
      font-family="Georgia,serif" fill="rgba(255,255,255,.92)">${suit}</text>
  </svg>`;
}
function renderProfile() {
  const u = ME;
  const tier = vipOf(u);
  $('#avatar').innerHTML = avatarSVG(u) + `<span class="lv-ring">LV ${u.level}</span>`;
  $('#profName').textContent = u.username;
  $('#profMeta').textContent = `bergabung ${timeAgo(new Date(u.createdAt).getTime())} lalu · ${u.role === 'OWNER' ? 'Owner kasino' : u.role === 'ADMIN' ? 'Bandar berwenang' : 'Pemain'}`;
  $('#profVip').outerHTML = `<span class="vip-tag vip-${tier.id.toLowerCase()}" id="profVip" style="display:inline-block;margin-top:7px">${tier.em} ${tier.label.toUpperCase()} · bonus ×${tier.mult}</span>`;
  const xpForLevel = 100 * u.level;
  $('#profLvlLbl').textContent = 'Level ' + u.level;
  $('#profXpLbl').textContent = `${fmt(u.xp)} / ${fmt(xpForLevel)} XP`;
  $('#profXpBar').style.width = Math.min(100, (u.xp / xpForLevel) * 100) + '%';
  const winrate = u.plays ? Math.round((u.wins / u.plays) * 100) : 0;
  $('#profStats').innerHTML = `
    <div class="pstat"><b>${fmt(u.plays)}</b><span>putaran</span></div>
    <div class="pstat"><b>${winrate}%</b><span>win rate</span></div>
    <div class="pstat"><b>🪙 ${fmt(u.coins)}</b><span>koin</span></div>
    <div class="pstat"><b>🔥 ${fmt(u.totalWager)}</b><span>total taruhan</span></div>
    <div class="pstat"><b>💥 +${fmt(u.biggestWin)}</b><span>menang terbesar</span></div>
    <div class="pstat"><b>📅 ${u.streak} hr</b><span>streak bonus</span></div>`;
  const ACHS = [
    ['first','🐣','Langkah Pertama','Mainkan 1 putaran apa pun',1000,'plays',1],
    ['plays10','🎮','Pemanasan','Mainkan 10 putaran',2000,'plays',10],
    ['plays50','🕹️','Kecanduan Ringan','Mainkan 50 putaran',5000,'plays',50],
    ['plays200','🧠','Master Meja','Mainkan 200 putaran',20000,'plays',200],
    ['win1','🥳','Menang Pertama','Menangkan 1 putaran',1000,'wins',1],
    ['win25','🔥','Nempel Terus','Menangkan 25 putaran',5000,'wins',25],
    ['big10k','💼','Untung Besar','Menang 10.000+ dalam sekali putaran',5000,'biggestWin',10000],
    ['big50k','💰','Sultan Seketika','Menang 50.000+ sekali putaran',15000,'biggestWin',50000],
    ['rich100k','🏦','Centeng 100K','Punya 100.000 koin sekaligus',10000,'coins',100000],
    ['rich1m','👑','Miliarder Koin','Punya 1.000.000 koin sekaligus',50000,'coins',1000000],
    ['wager100k','📈','High Roller','Total taruhan 100.000+',10000,'totalWager',100000],
    ['wager1m','🚀','Whale Terkerah','Total taruhan 1.000.000+',30000,'totalWager',1000000],
    ['lvl5','⭐','Bintang Naik','Capai Level 5',5000,'level',5],
    ['streak7','📅','Setia Datang','Bonus harian streak 7 hari',10000,'streak',7],
  ];
  $('#achCnt').textContent = `${u.achs.length}/${ACHS.length}`;
  $('#achGrid').innerHTML = ACHS.map(a => {
    const un = u.achs.includes(a[0]);
    return `<div class="ach-card ${un ? 'unlocked' : 'locked'}">
      <span class="em">${a[1]}</span><b>${a[2]}</b><small>${a[3]}</small>
      <span class="rw">+${fmt(a[4])} 🪙</span>
    </div>`;
  }).join('');
}
