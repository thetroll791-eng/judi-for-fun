
/* ============================================================
   CRASH — titik ledakan ditentukan SERVER saat luncur.
   Browser hanya menganimasikan kurva; server pemegang kebenaran.
   ============================================================ */
const crashState = { bet: 1000, auto: 2.0, flying: false, mult: 1, startT: 0, raf: null, gameId: null, cashedAt: null, history: [] };
function initCrash() {
  betBox('crashBet', crashState);
  $('#crashGo').onclick = () => (crashState.flying ? null : launchCrash());
  $('#crashAuto').onchange = () => {
    let v = parseFloat(String($('#crashAuto').value).replace(',', '.'));
    if (!Number.isFinite(v) || v < 1.01) v = 1.01;
    crashState.auto = Math.min(1000, v);
    $('#crashAuto').value = crashState.auto.toFixed(2);
  };
  crashDrawBase();
}
function crashCanvas() { return $('#crashCanvas'); }
function crashResize() {
  const c = crashCanvas();
  const r = c.parentElement.getBoundingClientRect();
  c.width = Math.round(r.width * devicePixelRatio);
  c.height = Math.round(r.height * devicePixelRatio);
}
function crashDrawBase() {
  crashResize();
  const c = crashCanvas(), ctx = c.getContext('2d');
  const W = c.width, H = c.height;
  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,.05)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath(); ctx.moveTo(0, H * i / 5); ctx.lineTo(W * i / 5, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W * i / 5, 0); ctx.lineTo(W * i / 5, H); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(246,196,83,.35)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, H - 4); ctx.lineTo(W, H - 4); ctx.stroke();
}
function crashDrawCurve(points, mult, color) {
  const c = crashCanvas(), ctx = c.getContext('2d');
  const W = c.width, H = c.height;
  crashDrawBase();
  if (points.length < 2) return;
  const maxY = Math.max(1.15, mult * 1.06);
  const px = (i) => (i / (points.length - 1)) * (W - 8) + 4;
  const py = (m) => H - 8 - ((m - 1) / (maxY - 1)) * (H - 30);
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, color + '44');
  grad.addColorStop(1, color + '00');
  ctx.beginPath();
  ctx.moveTo(px(0), H - 4);
  points.forEach((m, i) => ctx.lineTo(px(i), py(m)));
  ctx.lineTo(px(points.length - 1), H - 4);
  ctx.closePath();
  ctx.fillStyle = grad; ctx.fill();
  ctx.beginPath();
  points.forEach((m, i) => i ? ctx.lineTo(px(i), py(m)) : ctx.moveTo(px(i), py(m)));
  ctx.strokeStyle = color; ctx.lineWidth = 3;
  ctx.lineJoin = 'round'; ctx.stroke();
  const lastX = px(points.length - 1), lastY = py(points[points.length - 1]);
  ctx.font = `${Math.round(20 * devicePixelRatio)}px serif`;
  ctx.textAlign = 'center';
  ctx.fillText('🚀', lastX, lastY - 8 * devicePixelRatio);
}
async function launchCrash() {
  if (crashState.flying) return;
  const bet = crashState.bet;
  crashState.flying = true;
  $('#crashResult').innerHTML = '';
  const btn = $('#crashGo');
  btn.textContent = '✈ TERBANG…';
  // minta titik ledakan dari server (bet dipotong server-side)
  let d;
  try { d = await POST('play/crash/start', { bet, auto: crashState.auto }); }
  catch (e) {
    toast('Taruhan ditolak', e.message, 'err');
    crashState.flying = false; btn.textContent = '🚀 LUNCURKAN';
    return;
  }
  crashState.gameId = d.gameId;
  ME.coins = d.balance; walletBump();
  crashState.cashedAt = null;
  crashState.startT = performance.now();
  const multEl = $('#crashMult');
  multEl.className = 'crash-mult fly';
  $('#crashStatus').textContent = `terbang… auto cash-out ×${crashState.auto.toFixed(2)}`;
  SND.spin();
  const points = [1];
  const speed = PREF.anim ? 1 : 2.2;
  const tickFrame = () => {
    const t = (performance.now() - crashState.startT) / 1000 * speed;
    const m = Math.exp(0.55 * t);
    // auto cash-out: kirim ke server (server yang putuskan sah/tidak)
    if (crashState.cashedAt === null && m >= crashState.auto) {
      crashCashout(true);
      return;
    }
    crashState.mult = m;
    points.push(m);
    multEl.textContent = '×' + m.toFixed(2);
    crashDrawCurve(points, Math.max(m, 1.05), '#b8c2ff');
    crashState.raf = requestAnimationFrame(tickFrame);
  };
  crashState.raf = requestAnimationFrame(tickFrame);
  // watchdog: kalau terbang terlalu lama tanpa cash-out, tutup di sisi server
  crashState.watchdog = setTimeout(() => { if (crashState.flying && crashState.cashedAt === null) crashCashout(false); }, 90000);
}
async function crashCashout(auto) {
  if (crashState.cashedAt !== null || !crashState.flying) return;
  crashState.cashedAt = -1; // tandai proses
  let d;
  try { d = await POST('play/crash/cashout', { gameId: crashState.gameId }); }
  catch (e) {
    // kemungkinan sudah meledak di server — ambil status akhir
    try { d = await POST('play/crash/finish', { gameId: crashState.gameId }); } catch { crashBoomLocal(); return; }
  }
  crashFinishUI(d);
}
function crashFinishUI(d) {
  if (crashState.raf) cancelAnimationFrame(crashState.raf);
  if (crashState.watchdog) clearTimeout(crashState.watchdog);
  crashState.flying = false;
  if (d.boom) return crashBoomLocal(d);
  const m = d.cashedAt;
  crashState.cashedAt = m;
  applyEffects(d);
  walletBump();
  const profit = d.round.net;
  $('#crashMult').className = 'crash-mult cashed';
  $('#crashStatus').textContent = `✅ dicairkan di ×${m.toFixed(2)} — +${fmt(profit)} koin`;
  SND.cash(); confetti(profit > crashState.bet * 4 ? 120 : 40);
  if (profit >= crashState.bet * 8) bigWinFlash('BIG WIN', `+${fmt(profit)} KOIN`);
  resultBanner($('#crashResult'), profit, d.round.label);
  crashState.history.unshift(d.round ? m : m);
  crashState.history = crashState.history.slice(0, 10);
  $('#crashHist').innerHTML = crashState.history.map(x =>
    `<span class="cp ${x >= 2 ? 'hi' : 'lo'}">×${x.toFixed(2)}</span>`).join('');
  $('#crashGo').textContent = '🚀 LUNCURKAN';
}
function crashBoomLocal(d) {
  if (crashState.raf) cancelAnimationFrame(crashState.raf);
  if (crashState.watchdog) clearTimeout(crashState.watchdog);
  crashState.flying = false;
  const cp = d && d.cp ? d.cp : 1;
  const multEl = $('#crashMult');
  multEl.textContent = '×' + cp.toFixed(2);
  multEl.className = 'crash-mult boom';
  $('#crashStatus').textContent = '💥 meledak!';
  SND.boom();
  if (d && d.round) { applyEffects(d); walletBump(); resultBanner($('#crashResult'), d.round.net, d.round.label); }
  crashState.history.unshift(cp);
  crashState.history = crashState.history.slice(0, 10);
  $('#crashHist').innerHTML = crashState.history.map(x =>
    `<span class="cp ${x >= 2 ? 'hi' : 'lo'}">×${x.toFixed(2)}</span>`).join('');
  $('#crashGo').textContent = '🚀 LUNCURKAN';
}

/* ============================================================
   MINES — posisi bom ada di server, dikirim hanya saat selesai.
   ============================================================ */
const minesState = { bet: 1000, bombs: 3, active: false, gameId: null, opened: [], mult: 1 };
function initMines() {
  betBox('minesBet', minesState);
  $('#mBombSel').oninput = () => {
    minesState.bombs = parseInt($('#mBombSel').value, 10) || 3;
    $('#mBombN').textContent = minesState.bombs;
    updateMinesMults();
  };
  $('#mStart').onclick = startMines;
  $('#mCash').onclick = () => cashMines();
  buildMinesGrid();
  updateMinesMults();
}
function buildMinesGrid() {
  const g = $('#minesGrid');
  g.innerHTML = '';
  for (let i = 0; i < 25; i++) {
    const c = document.createElement('button');
    c.className = 'mcell';
    c.type = 'button';
    c.disabled = true;
    c.onclick = () => clickMines(i);
    g.appendChild(c);
  }
}
function minesMultLocal(N, k) {
  let m = 0.97;
  for (let i = 0; i < k; i++) m *= (25 - N - i) / (25 - i);
  return Math.round((1 / m) * 100) / 100;
}
function updateMinesMults() {
  const k = minesState.opened.length;
  minesState.mult = minesState.bombs > 0 && k > 0 ? minesMultLocal(minesState.bombs, k) : 1;
  $('#mMult').textContent = '×' + minesState.mult.toFixed(2);
  const nextK = k + 1;
  const next = (minesState.bombs + nextK <= 25) ? minesMultLocal(minesState.bombs, nextK) : null;
  $('#mNext').textContent = next ? '×' + next.toFixed(2) : '—';
}
async function startMines() {
  if (minesState.active) return;
  const bet = minesState.bet;
  let d;
  try { d = await POST('play/mines/start', { bet, bombs: minesState.bombs }); }
  catch (e) { return toast('Taruhan ditolak', e.message, 'err'); }
  minesState.active = true;
  minesState.gameId = d.gameId;
  minesState.opened = [];
  minesState.mult = 1;
  ME.coins = d.balance; walletBump();
  buildMinesGrid();
  $$('#minesGrid .mcell').forEach(c => c.disabled = false);
  $('#mStart').style.display = 'none';
  $('#mCash').style.display = '';
  $('#mCash').disabled = true;
  $('#minesStatus').textContent = `Taruhan ${fmt(bet)} koin masuk. Buka tile!`;
  $('#minesResult').innerHTML = '';
  updateMinesMults();
  SND.click();
}
async function clickMines(i) {
  if (!minesState.active) return;
  const cell = $$('#minesGrid .mcell')[i];
  if (cell.disabled) return;
  let d;
  try { d = await POST('play/mines/click', { gameId: minesState.gameId, tile: i }); }
  catch (e) { return toast('Gagal', e.message, 'err'); }
  if (d.boom) return boomMinesUI(d, i);
  cell.disabled = true;
  cell.classList.add('safe');
  cell.textContent = '💎';
  minesState.opened.push(i);
  minesState.mult = d.mult;
  $('#mMult').textContent = '×' + d.mult.toFixed(2);
  $('#mNext').textContent = d.nextMult ? '×' + d.nextMult.toFixed(2) : '—';
  $('#mCash').disabled = false;
  SND.tick();
  $('#minesStatus').textContent = `${d.k} tile aman — potensi ${fmt(minesState.bet * d.mult)} koin`;
}
function boomMinesUI(d, i) {
  minesState.active = false;
  const cells = $$('#minesGrid .mcell');
  cells.forEach((c, idx) => {
    c.disabled = true;
    if (d.bombs && d.bombs.includes(idx)) {
      c.classList.add(idx === i ? 'boom' : 'dim');
      c.textContent = '💣';
    } else if (c.classList.contains('safe')) {
      c.classList.add('dim');
    }
  });
  if (cells[i]) { cells[i].classList.remove('dim'); cells[i].classList.add('boom'); cells[i].textContent = '💣'; }
  SND.boom();
  applyEffects(d);
  walletBump();
  resultBanner($('#minesResult'), d.round.net, d.round.label);
  $('#minesStatus').textContent = '💥 tile bom! Taruhan hangus.';
  endMinesUI();
}
async function cashMines() {
  if (!minesState.active) return;
  let d;
  try { d = await POST('play/mines/cashout', { gameId: minesState.gameId }); }
  catch (e) { return toast('Gagal', e.message, 'err'); }
  if (d.refund) {
    minesState.active = false;
    ME.coins = d.balance; walletBump();
    $('#minesStatus').textContent = 'Belum buka tile — taruhan dikembalikan.';
    endMinesUI();
    return;
  }
  minesState.active = false;
  applyEffects(d);
  walletBump();
  const cells = $$('#minesGrid .mcell');
  cells.forEach((c, idx) => {
    c.disabled = true;
    if (d.bombs && d.bombs.includes(idx)) { c.classList.add('dim'); c.textContent = '💣'; }
  });
  SND.cash(); confetti(d.round.net > minesState.bet * 3 ? 130 : 50);
  if (d.round.net >= minesState.bet * 5) bigWinFlash('BIG WIN', `+${fmt(d.round.net)} KOIN`);
  resultBanner($('#minesResult'), d.round.net, d.round.label);
  $('#minesStatus').textContent = `💰 dicairkan: +${fmt(d.round.payout)} koin`;
  endMinesUI();
}
function endMinesUI() {
  $('#mStart').style.display = '';
  $('#mCash').style.display = 'none';
  $('#mStart').textContent = '▶ Mulai Lagi';
}
