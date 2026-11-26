
/* ============================================================
   PANEL BANDAR (ADMIN/OWNER) & PANEL OWNER (OWNER SAJA).
   Kalau role tidak berhak, server balas 403 — client menampilkan
   halaman "akses ditolak", bukan isi panel.
   ============================================================ */
const MODE_INFO = {
  NORMAL: { label: 'ADIL', cls: 'on-adv' },
  FORCE_WIN: { label: 'RAYU MENANG', cls: 'on-win' },
  FORCE_LOSE: { label: 'SEDOT KALAH', cls: 'on-lose' },
};
let bandarData = null;

async function renderBandar() {
  let d;
  try { d = await GET('bandar/state'); }
  catch (e) { return renderDenied('#view-bandar', e.message); }
  bandarData = d;
  const rig = d.rig;
  $('#rigNow').textContent = MODE_INFO[rig.mode] ? MODE_INFO[rig.mode].label : 'ADIL';
  $$('.mode-card').forEach(c => {
    c.className = 'mode-card' + (c.dataset.mode === rig.mode ? ' ' + (MODE_INFO[rig.mode] ? MODE_INFO[rig.mode].cls : '') : '');
    c.onclick = async () => {
      try {
        const r = await POST('bandar/rig', { mode: c.dataset.mode, targetGame: $('#rigGame').value, targetUser: $('#rigUser').value });
        SND.click();
        toast('Mode meja diganti', `Sekarang: ${MODE_INFO[r.rig.mode].label}`, 'ok');
        renderBandar();
      } catch (e) { toast('Ditolak', e.message, 'err'); }
    };
  });
  $('#rigGame').value = rig.targetGame;
  $('#rigUser').value = rig.targetUser;

  renderBandarUsers();
  $('#userSearch').oninput = (e) => { userSearchQ = e.target.value; renderBandarUsers(); };
  $('#setGo').onclick = async () => {
    const name = $('#setUser').value.trim();
    const amt = parseInt(String($('#setAmt').value).replace(/\D/g, ''), 10);
    try {
      const r = await POST('bandar/coins', { username: name, amount: amt, op: 'set' });
      SND.cash();
      toast('Saldo diatur', `${r.user.username} kini punya ${fmt(r.user.coins)} koin.`, 'ok');
      renderBandar(); renderLobbyBits();
    } catch (e) { toast('Ditolak', e.message, 'err'); }
  };

  /* bot */
  $('#botCount').textContent = d.bots.length + ' aktif';
  $('#botFreq').value = clamp(d.botFreq, 1, 10);
  $('#botFreqLbl').textContent = $('#botFreq').value + '/10';
  $('#botFreq').oninput = async () => {
    const f = parseInt($('#botFreq').value, 10);
    $('#botFreqLbl').textContent = f + '/10';
    try { await POST('bandar/bot', { op: 'freq', freq: f }); } catch {}
  };
  $('#botList').innerHTML = d.bots.length ? d.bots.map(p => `
    <div class="user-row">
      <div class="info"><div class="nm"><span class="u">🤖 ${esc(p.username)}</span><span class="tag bot">BOT</span></div><small>🪙 ${fmt(p.coins)} · ${p.plays} putaran</small></div>
      <div class="acts"><button class="btn btn-ghost btn-sm" data-delbot="${p.id}">Lepas</button></div>
    </div>`).join('') : '<div class="empty">Belum ada bot. Meja sepi…</div>';
  $$('#botList [data-delbot]').forEach(b => b.onclick = async () => {
    try {
      await POST('bandar/bot', { op: 'remove', id: b.dataset.delbot });
      SND.click(); toast('Bot dilepas', 'Bot keluar dari meja.', 'ok'); renderBandar();
    } catch (e) { toast('Gagal', e.message, 'err'); }
  });
  $('#botAdd').onclick = async () => {
    const name = $('#botName').value.trim();
    try {
      await POST('bandar/bot', { op: 'add', name });
      $('#botName').value = '';
      SND.cash(); toast('Bot terpasang', `${name} masuk meja dan langsung bermain.`, 'ok');
      renderBandar(); renderLobbyBits();
    } catch (e) { toast('Ditolak', e.message, 'err'); }
  };
  renderBandarFeed();
}
function renderBandarUsers() {
  const q = userSearchQ.toLowerCase();
  const players = bandarData.players.filter(p => !q || p.username.toLowerCase().includes(q));
  $('#bandarUsers').innerHTML = players.length ? players.map(p => `
    <div class="user-row${p.banned ? ' banned' : ''}">
      <div class="info"><div class="nm"><span class="u">${esc(p.username)}</span>${p.banned ? '<span class="tag bandar">BANNED</span>' : ''}</div><small>🪙 ${fmt(p.coins)} · ⭐LV${p.level}</small></div>
      <div class="acts">
        <button class="btn btn-ghost btn-sm" data-give="${p.id}">+10K</button>
        <button class="btn btn-ghost btn-sm" data-take="${p.id}">−10K</button>
        <button class="btn btn-ghost btn-sm" data-ban="${p.id}">${p.banned ? 'Buka' : 'Ban'}</button>
      </div>
    </div>`).join('') : '<div class="empty">Tidak ada pemain cocok.</div>';
  $$('#bandarUsers [data-give]').forEach(b => b.onclick = () => adjustCoinsUI(b.dataset.give, 10000));
  $$('#bandarUsers [data-take]').forEach(b => b.onclick = () => adjustCoinsUI(b.dataset.take, -10000));
  $$('#bandarUsers [data-ban]').forEach(b => b.onclick = async () => {
    try {
      const r = await POST('bandar/ban', { id: b.dataset.ban });
      toast(r.user.banned ? 'Diblokir' : 'Blokir dibuka', `${r.user.username} ${r.user.banned ? 'keluar dari meja' : 'boleh main lagi'}.`, r.user.banned ? '' : 'ok');
      renderBandar();
    } catch (e) { toast('Ditolak', e.message, 'err'); }
  });
}
async function adjustCoinsUI(id, amt) {
  try {
    const r = await POST('bandar/coins', { id, amount: amt, op: 'adjust' });
    SND.cash();
    toast(amt > 0 ? 'Rezeki dikirim' : 'Koin disita', `${r.user.username}: ${amt > 0 ? '+' : '−'}${fmt(Math.abs(amt))} → ${fmt(r.user.coins)} koin`, 'ok');
    renderBandarUsers(); renderLobbyBits();
  } catch (e) { toast('Ditolak', e.message, 'err'); }
}
function renderBandarFeed() {
  const el = $('#bandarFeed');
  if (!el || !bandarData) return;
  el.innerHTML = bandarData.feed.length
    ? bandarData.feed.map(r => feedRow(r)).join('')
    : '<div class="empty">Belum ada putaran.</div>';
}

/* ---------- OWNER ---------- */
async function renderOwner() {
  let d;
  try { d = await GET('owner/state'); }
  catch (e) { return renderDenied('#view-owner', e.message); }
  $('#mqText').value = d.settings.marquee || '';
  $('#mqSave').onclick = async () => {
    const v = $('#mqText').value.trim();
    if (!v) return toast('Teks kosong', 'Pengumuman tidak boleh kosong.', 'err');
    try {
      const r = await POST('owner/marquee', { text: v });
      SETTINGS.marquee = r.marquee; renderMarquee(); SND.cash();
      toast('Pengumuman tayang', 'Header semua pengunjung kini menampilkan teksmu. 📣', 'ok');
    } catch (e) { toast('Ditolak', e.message, 'err'); }
  };

  const s = d.stats;
  $('#houseStats').innerHTML = `
    <div class="hist-stat"><b>${fmt(s.totalRounds)}</b><span>total putaran</span></div>
    <div class="hist-stat"><b>🪙 ${fmt(s.totalWager)}</b><span>total taruhan</span></div>
    <div class="hist-stat" style="color:${s.houseEdge >= 0 ? 'var(--win)' : 'var(--lose)'}"><b>${s.houseEdge >= 0 ? '+' : ''}${s.houseEdge}%</b><span>house edge</span></div>
    <div class="hist-stat"><b>${s.realPlayers}</b><span>pemain asli</span></div>
    <div class="hist-stat"><b>${s.bots}</b><span>bot</span></div>
    <div class="hist-stat"><b>🪙 ${fmt(s.jackpot)}</b><span>pot jackpot</span></div>`;

  $('#potGo').onclick = async () => {
    const v = parseInt(String($('#potSet').value).replace(/\D/g, ''), 10);
    try {
      await POST('owner/economy', { what: 'jackpot', value: v });
      renderLobbyBits();
      toast('Pot jackpot diatur', `Kini ${fmt(v)} koin.`, 'ok'); $('#potSet').value = '';
    } catch (e) { toast('Ditolak', e.message, 'err'); }
  };
  $('#bonusGo').onclick = async () => {
    const v = parseInt(String($('#bonusSet').value).replace(/\D/g, ''), 10);
    try {
      await POST('owner/economy', { what: 'baseBonus', value: v });
      toast('Bonus harian diatur', `Bonus dasar kini ${fmt(v)} koin.`, 'ok'); $('#bonusSet').value = '';
    } catch (e) { toast('Ditolak', e.message, 'err'); }
  };
  $('#dbRefresh').onclick = () => renderOwner();
  $('#dbInfo').textContent = 'Data tersimpan di server (database global) — sinkron otomatis untuk semua pemain.';

  const manage = d.manage;
  $('#ownerRoles').innerHTML = manage.length ? manage.map(p => `
    <div class="user-row">
      <div class="info">
        <div class="nm"><span class="u">${p.isBot ? '🤖 ' : ''}${esc(p.username)}</span>
        ${p.role === 'ADMIN' ? '<span class="tag bandar">BANDAR</span>' : ''}</div>
        <small>🪙 ${fmt(p.coins)}</small>
      </div>
      <div class="acts">
        ${p.role === 'ADMIN'
          ? `<button class="btn btn-ghost btn-sm" data-demote="${p.id}">Turunkan</button>`
          : `<button class="btn btn-ghost btn-sm" data-promote="${p.id}">Jadikan Bandar</button>`}
      </div>
    </div>`).join('') : '<div class="empty">Belum ada yang bisa diatur.</div>';
  $$('#ownerRoles [data-promote]').forEach(b => b.onclick = async () => {
    try {
      const r = await POST('owner/roles', { id: b.dataset.promote, role: 'ADMIN' });
      SND.click();
      toast('Jabatan berubah', `${r.user.username} kini bandar berwenang. 🕶️`, 'ok');
      renderOwner();
    } catch (e) { toast('Ditolak', e.message, 'err'); }
  });
  $$('#ownerRoles [data-demote]').forEach(b => b.onclick = async () => {
    try {
      const r = await POST('owner/roles', { id: b.dataset.demote, role: 'PLAYER' });
      SND.click();
      toast('Jabatan berubah', `${r.user.username} kembali jadi pemain.`, 'ok');
      renderOwner();
    } catch (e) { toast('Ditolak', e.message, 'err'); }
  });

  $('#resetAll').onclick = async () => {
    const ok = await confirmBox('Reset saldo semua pemain?', 'Saldo semua pemain asli dikembalikan ke 10.000 koin. Bot tidak terpengaruh.');
    if (!ok) return;
    try {
      const r = await POST('owner/reset');
      SND.cash();
      toast('Reset selesai', `${r.reset} pemain dikembalikan ke 10.000 koin.`, 'ok');
      renderShell();
    } catch (e) { toast('Ditolak', e.message, 'err'); }
  };
}

/* ---------- halaman "akses ditolak" (bila server 403) ---------- */
function renderDenied(viewSel, msg) {
  const v = $(viewSel);
  v.innerHTML = `
    <div class="glass card" style="text-align:center;padding:48px 24px">
      <div style="font-size:3.4rem;line-height:1">🔒</div>
      <h3 class="display gold-text" style="margin-top:14px">AKSES DITOLAK</h3>
      <p class="hint" style="margin-top:8px">${esc(msg || 'Panel ini bukan untukmu.')}</p>
      <p class="hint">Server menolak permintaan ini (403). Hanya pihak berwenang yang bisa membuka panel tersebut.</p>
      <button class="btn btn-ghost" style="margin-top:14px" onclick="go('lobby')">← Kembali ke Lobby</button>
    </div>`;
}

/* ============================================================
   BOOT
   ============================================================ */
async function enterApp() {
  $('#auth').style.display = 'none';
  $('#app').style.display = 'block';
  renderShell();
  buildNav();
  go('lobby');
  crashDrawBase();
  connectStream();
  setInterval(() => { if (!document.hidden && curView === 'lobby') renderLobbyBits(); }, 15000);
  setInterval(spawnFloater, 2600);
}
async function boot() {
  loadPref();
  initSlot(); initDice(); initRoulette(); initCrash(); initMines();
  // event handlers global
  $('#segLogin').onclick = () => setAuthMode('login');
  $('#segReg').onclick = () => setAuthMode('register');
  $('#authForm').onsubmit = submitAuth;
  $('#logoutBtn').onclick = async () => {
    const ok = await confirmBox('Keluar dari meja?', 'Dompetmu tetap tersimpan di server — bisa lanjut dari perangkat mana pun.');
    if (ok) {
      try { await POST('logout'); } catch {}
      TOKEN = null; sessionStorage.removeItem('kjToken');
      location.reload();
    }
  };
  $('#settingsBtn').onclick = () => openModal('#modalSettings');
  $('#settingsClose').onclick = () => closeModal('#modalSettings');
  $('#welcomeClose').onclick = () => closeModal('#modalWelcome');
  $('#optSound').onclick = () => { PREF.sound = !PREF.sound; savePref(); SND.click(); };
  $('#optFx').onclick = () => { PREF.fx = !PREF.fx; savePref(); SND.click(); };
  $('#optAnim').onclick = () => { PREF.anim = !PREF.anim; savePref(); SND.click(); };
  $$('[data-back]').forEach(b => b.onclick = () => go('lobby'));
  $$('.game-card').forEach(c => {
    const open = () => go(c.dataset.goto);
    c.onclick = open;
    c.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
  });
  $$('#lbTabs .lb-tab').forEach(b => b.onclick = () => { lbMode = b.dataset.k; SND.click(); renderLB(); });
  $$('#histChips .chip').forEach(b => b.onclick = () => {
    histFilter = b.dataset.f; SND.click();
    $$('#histChips .chip').forEach(x => x.classList.toggle('on', x === b));
    renderHistory();
  });
  $('#bonusClaim').onclick = async () => {
    try {
      const r = await POST('bonus/claim');
      SND.cash(); confetti(90);
      toast('Bonus harian masuk!', `+${fmt(r.amount)} koin (streak ${r.streak} hari).`, 'ok');
      ME.coins = r.balance;
      renderShell(); renderBonus();
    } catch (e) { toast('Sudah diklaim', 'Kembali besok untuk streak +1.', ''); }
  };
  $('#bonusPill').onclick = () => go('bonus');
  window.addEventListener('resize', () => { crashDrawBase(); });
  // cek sesi tersimpan
  let ok = false;
  if (TOKEN) {
    try {
      const d = await GET('me');
      ME = d.user; MY_MISSIONS = d.missions; SETTINGS = d.settings || SETTINGS;
      ok = true;
    } catch { TOKEN = null; sessionStorage.removeItem('kjToken'); }
  }
  setTimeout(() => {
    $('#splash').classList.add('hide');
    if (ok) enterApp();
    else {
      GET('ping').then(p => {
        $('#dbTag').textContent = `🌐 server online · database: ${p.db === 'SupabaseAdapter' ? 'Supabase (global)' : p.db.replace('Adapter', '')}`;
      }).catch(() => { $('#dbTag').textContent = '⚠️ server tidak terjangkau'; });
      $('#auth').style.display = 'flex';
    }
  }, 650);
}
document.addEventListener('DOMContentLoaded', boot);
</script>
</body>
</html>
