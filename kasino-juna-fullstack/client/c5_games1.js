
/* ============================================================
   BONUS & MISI (server-driven)
   ============================================================ */
function renderBonusPill() {
  const can = ME && !ME.lastBonusToday;
  $('#bonusPillTxt').textContent = 'klaim sekarang!';
}
async function renderBonus() {
  try {
    const d = await GET('me');
    ME = d.user; MY_MISSIONS = d.missions; SETTINGS = d.settings || SETTINGS;
    const st = d.bonus;
    const tier = vipOf(ME);
    const nextAmt = Math.round((d.settings?.baseBonus ?? 10000) * (1 + 0.25 * (st.can ? st.streak : st.streak - 1)) * tier.mult);
    $('#bonusAmt').textContent = fmt(nextAmt);
    $('#streakDots').innerHTML = Array.from({ length: 7 }, (_, i) =>
      `<span class="sdot${i < ((st.streak - 1) % 7) + (st.can ? 1 : 0) ? ' on' : ''}"></span>`).join('');
    $('#bonusInfo').textContent = `streak ${st.streak} hari — tiap hari berturut bonus naik 25%, max ×2.75 (+VIP ×${tier.mult})`;
    const btn = $('#bonusClaim');
    btn.disabled = !st.can;
    btn.textContent = st.can ? 'KLIMAKS… KLAIM! 🎁' : 'SUDAH DIKLAIM HARI INI ✓';
    // misi
    const done = MY_MISSIONS.filter(m => m.claimed).length;
    $('#missionCnt').textContent = done + '/3';
    const DEFS = {
      m_play5: ['🎲','Mainkan 5 putaran',5,2000], m_play15: ['🎯','Mainkan 15 putaran',15,5000],
      m_win3: ['🥇','Menangkan 3 putaran',3,4000], m_win8: ['🔥','Menangkan 8 putaran',8,8000],
      m_wag5k: ['💰','Taruhan total 5.000',5000,2500], m_wag20k: ['💎','Taruhan total 20.000',20000,6000],
      m_game3: ['🎡','Coba 3 meja berbeda',3,3000],
    };
    $('#missionList').innerHTML = MY_MISSIONS.map(m => {
      const def = DEFS[m.id] || ['❓','Misi',1,0];
      const p = Math.min(100, (m.prog / def[2]) * 100);
      return `<div class="mission-row${m.claimed ? ' done' : ''}">
        <div class="mt"><span>${def[0]}</span><b>${def[1]}</b><span class="rew">+${fmt(def[3])} 🪙</span></div>
        <div class="mbar"><i style="width:${p}%"></i></div>
        <div class="mft">
          <small>${m.prog >= def[2] ? (m.claimed ? '✓ selesai' : 'siap diambil!') : `${fmt(m.prog)} / ${fmt(def[2])}`}</small>
          ${!m.claimed && m.prog >= def[2] ? `<button class="btn btn-gold btn-sm" data-mclaim="${m.id}" type="button">Ambil</button>` : ''}
        </div>
      </div>`;
    }).join('');
    $$('#missionList [data-mclaim]').forEach(b => b.onclick = async () => {
      try {
        const r = await POST('missions/claim', { id: b.dataset.mclaim });
        SND.cash(); confetti(50);
        toast('Misi selesai!', `+${fmt(r.reward)} koin.`, 'ok');
        if (r.allDoneBonus) { toast('SEMUA MISI SELESAI! 🎉', `Bonus ekstra +${fmt(r.allDoneBonus)} koin!`, 'ok'); confetti(120); }
        applyEffects({ user: { ...ME, coins: r.balance } });
        renderShell(); renderBonus();
      } catch (e) { toast('Gagal', e.message, 'err'); }
    });
    // vip list
    $('#vipList').innerHTML = VIP_TIERS.map((t, i) => {
      const cur = t.id === tier.id;
      const next = VIP_TIERS[i + 1];
      const need = next ? `butuh ${fmt(next.min)} total taruhan` : 'tier tertinggi';
      return `<div class="vip-tier${cur ? ' cur' : ''}${!cur && ME.totalWager < t.min ? ' next-l' : ''}">
        <span class="vi">${t.em}</span>
        <div style="flex:1"><div class="vn">${t.label} ${cur ? '← tiermu' : ''}</div>
        <div class="vd">${fmt(t.min)}+ total taruhan · bonus harian ×${t.mult} · ${need}</div></div>
      </div>`;
    }).join('');
  } catch (e) { toast('Gagal memuat bonus', e.message, 'err'); }
}

/* ============================================================
   BET CONTROLS
   ============================================================ */
function betBox(elId, state) {
  const el = document.getElementById(elId);
  function draw() {
    el.innerHTML = `
      <div class="bet-top"><span class="lbl">Taruhan</span><span class="bet-val">🪙 ${fmt(state.bet)}</span></div>
      <div class="bet-row">
        <button type="button" class="btn btn-ghost" data-m="min">MIN</button>
        <button type="button" class="btn btn-ghost" data-m="half">½</button>
        <button type="button" class="btn btn-ghost" data-m="x2">×2</button>
        <input class="bet-input" inputmode="numeric" value="${fmt(state.bet)}">
        <button type="button" class="btn btn-ghost" data-m="max">MAX</button>
      </div>`;
    el.querySelectorAll('[data-m]').forEach(b => {
      b.onclick = () => {
        const m = b.dataset.m, c = ME.coins;
        if (m === 'min') state.bet = MIN_BET;
        if (m === 'half') state.bet = Math.max(MIN_BET, Math.floor(state.bet / 2));
        if (m === 'x2') state.bet = Math.min(MAX_BET, state.bet * 2);
        if (m === 'max') state.bet = Math.min(MAX_BET, Math.max(MIN_BET, c));
        SND.click(); draw();
      };
    });
    const inp = el.querySelector('.bet-input');
    inp.onchange = () => {
      const v = parseInt(String(inp.value).replace(/\D/g, ''), 10);
      state.bet = Math.min(MAX_BET, Math.max(MIN_BET, Number.isFinite(v) ? v : MIN_BET));
      draw();
    };
    inp.onfocus = () => inp.select();
  }
  draw();
}

/* ============================================================
   SLOT
   ============================================================ */
const SLOT = {
  faces: ['7', 'BAR', '★', '◆', '♥'],
  emoji: { '7': '7️⃣', 'BAR': '🍫', '★': '⭐', '◆': '💎', '♥': '♥️' },
};
const slotState = { bet: 1000 };
let slotBusy = false, slotAuto = 0, slotAutoTimer = null;
function initSlot() {
  betBox('slotBet', slotState);
  $('#slotSpin').onclick = () => spinSlot();
  $('#slotAuto').onclick = () => {
    if (slotAuto > 0) return stopAuto();
    slotAuto = 10;
    toast('Auto-spin 10×', 'Berhenti kapan saja lewat tombol STOP.', '');
    nextAuto();
    autoLoop();
  };
  $('#autoStop').onclick = stopAuto;
  [0, 1, 2].forEach(i => drawReel(i, '?'));
}
function stopAuto() {
  slotAuto = 0;
  if (slotAutoTimer) { clearTimeout(slotAutoTimer); slotAutoTimer = null; }
  $('#autoBadge').classList.remove('on');
  $('#slotAuto').textContent = '🔁 Auto';
}
function nextAuto() {
  $('#autoBadge').classList.toggle('on', slotAuto > 0);
  $('#autoCnt').textContent = slotAuto;
  $('#slotAuto').textContent = slotAuto > 0 ? '⏹ Stop' : '🔁 Auto';
}
async function autoLoop() {
  if (slotAuto <= 0) return;
  const ok = await spinSlot();
  if (!ok || slotAuto <= 0) { stopAuto(); return; }
  slotAuto--;
  nextAuto();
  if (slotAuto <= 0) { stopAuto(); return; }
  slotAutoTimer = setTimeout(autoLoop, 700);
}
function drawReel(i, sym) {
  const r = document.getElementById('reel' + i);
  const e = SLOT.emoji[sym] || (sym === '?' ? '<span style="font-size:2.2rem">❔</span>' : sym);
  const sub = sym === '7' ? 'jackpot' : sym === '?' ? 'slot' : sym.toLowerCase();
  r.querySelector('.col').innerHTML = `<span class="sym">${e}</span><span class="sub">${sub}</span>`;
}
async function spinSlot() {
  if (slotBusy) return false;
  const bet = slotState.bet;
  slotBusy = true;
  const btn = $('#slotSpin');
  btn.disabled = true; btn.textContent = 'REEL BERPUTAR…';
  $('#slotResult').innerHTML = '';
  SND.spin();
  [0, 1, 2].forEach(i => {
    const r = document.getElementById('reel' + i);
    r.classList.remove('stopped'); r.classList.add('spin');
  });
  const iv = setInterval(() => [0, 1, 2].forEach(i => drawReel(i, SLOT.faces[Math.floor(Math.random() * 5)])), 95);
  const resP = POST('play/slot', { bet });
  await sleep(PREF.anim ? 900 : 350);
  let d;
  try { d = await resP; }
  catch (e) { clearInterval(iv); toast('Taruhan ditolak', e.message, 'err'); stopAuto(); btn.disabled = false; btn.textContent = 'PUTAR REEL'; slotBusy = false; return false; }
  clearInterval(iv);
  const gap = PREF.anim ? 340 : 120;
  for (let i = 0; i < 3; i++) {
    const r = document.getElementById('reel' + i);
    r.classList.remove('spin');
    drawReel(i, d.reels[i]);
    r.classList.add('stopped');
    SND.tick();
    await sleep(gap);
  }
  applyEffects(d);
  walletBump();
  const net = d.round.net + (d.jpPot || 0);
  resultBanner($('#slotResult'), net, d.round.label);
  if (d.is777) {
    confetti(220); SND.jackpot();
    bigWinFlash('JACKPOT!!!', `+${fmt(net)} KOIN`);
    toast('🏆 JACKPOT 7-7-7!', `Seluruh pot ${fmt(d.jpPot)} koin + kemenangan ×50 milikmu!`, 'ok');
  } else if (d.round.net > 0) { confetti(40); SND.win(); if (d.round.net >= bet * 5) bigWinFlash('BIG WIN', `+${fmt(d.round.net)} KOIN`); }
  else SND.lose();
  btn.disabled = false; btn.textContent = 'PUTAR REEL';
  slotBusy = false;
  return true;
}

/* ============================================================
   DADU
   ============================================================ */
const PIP_MAP = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const diceState = { bet: 1000, choice: 'BESAR' };
let diceBusy = false;
function drawDie(el, v, rolling) {
  el.className = 'die' + (rolling ? ' rolling' : '');
  el.innerHTML = Array.from({ length: 9 }, (_, i) =>
    `<span class="pip${(PIP_MAP[v] || []).includes(i) ? ' on' : ''}"></span>`).join('');
}
async function landDie(el, v) {
  el.classList.add('landed');
  drawDie(el, v, false);
  setTimeout(() => el.classList.remove('landed'), 500);
}
function initDice() {
  betBox('diceBet', diceState);
  $('#diceRoll').onclick = rollDice;
  drawDie($('#die0'), 3, false); drawDie($('#die1'), 4, false);
  $('#chcBesar').onclick = () => setDiceChoice('BESAR');
  $('#chcKecil').onclick = () => setDiceChoice('KECIL');
}
function setDiceChoice(c) {
  diceState.choice = c; SND.click();
  $('#chcBesar').classList.toggle('on', c === 'BESAR');
  $('#chcKecil').classList.toggle('on', c === 'KECIL');
}
async function rollDice() {
  if (diceBusy) return;
  const bet = diceState.bet;
  diceBusy = true;
  const btn = $('#diceRoll');
  btn.disabled = true; btn.textContent = 'MELEMPAR…';
  $('#diceResult').innerHTML = '';
  SND.spin();
  const iv = setInterval(() => {
    drawDie($('#die0'), 1 + Math.floor(Math.random() * 6), true);
    drawDie($('#die1'), 1 + Math.floor(Math.random() * 6), true);
    $('#sumTxt').textContent = '?';
  }, 130);
  const resP = POST('play/dadu', { bet, choice: diceState.choice });
  await sleep(PREF.anim ? 950 : 400);
  let d;
  try { d = await resP; }
  catch (e) { clearInterval(iv); toast('Taruhan ditolak', e.message, 'err'); btn.disabled = false; btn.textContent = 'LEMPAR DADU'; diceBusy = false; return; }
  clearInterval(iv);
  drawDie($('#die0'), 3, false); drawDie($('#die1'), 4, false);
  await landDie($('#die0'), d.d1); SND.tick();
  await sleep(PREF.anim ? 200 : 80);
  await landDie($('#die1'), d.d2); SND.tick();
  $('#sumTxt').textContent = d.sum;
  applyEffects(d);
  walletBump();
  resultBanner($('#diceResult'), d.round.net, d.round.label, `pilihan: ${diceState.choice}`);
  if (d.round.net > 0) { confetti(50); SND.win(); } else SND.lose();
  btn.disabled = false; btn.textContent = 'LEMPAR DADU';
  diceBusy = false;
}

/* ============================================================
   ROULETTE
   ============================================================ */
const RL = {
  wheel: ['MERAH','HITAM','MERAH','HITAM','MERAH','HITAM','MERAH','HIJAU','MERAH','HITAM','MERAH','HITAM','MERAH','HITAM','MERAH'],
  cls: { MERAH: '#d9042b', HITAM: '#17131f', HIJAU: '#0e7a4f' },
};
const rlState = { bet: 1000, choice: 'MERAH', rot: 0, hist: [] };
let rlBusy = false;
function buildWheel() {
  const w = $('#rlWheel');
  const N = RL.wheel.length, seg = 360 / N;
  let html = '';
  RL.wheel.forEach((c, i) => {
    const a0 = i * seg - seg / 2;
    html += `<div style="position:absolute;inset:0;border-radius:50%;
      background:conic-gradient(from ${a0 - 90}deg, ${RL.cls[c]} 0 ${seg}deg, transparent ${seg}deg 360deg)"></div>`;
  });
  w.insertAdjacentHTML('afterbegin', html);
  $('#rlPattern').innerHTML = RL.wheel.map(c =>
    `<span class="dot" style="background:${RL.cls[c]}" title="${c}"></span>`).join('');
}
function initRoulette() {
  betBox('rlBet', rlState);
  $('#rlSpin').onclick = spinRoulette;
  $$('#rlChoices .chc').forEach(b => {
    b.onclick = () => {
      rlState.choice = b.dataset.c; SND.click();
      $$('#rlChoices .chc').forEach(x => x.classList.toggle('on', x === b));
    };
  });
  buildWheel();
}
async function spinRoulette() {
  if (rlBusy) return;
  const bet = rlState.bet;
  rlBusy = true;
  const btn = $('#rlSpin');
  btn.disabled = true; btn.textContent = 'RODA BERPUTAR…';
  $('#rlResult').innerHTML = '';
  SND.spin();
  const resP = POST('play/roulette', { bet, choice: rlState.choice });
  let d;
  try { d = await resP; }
  catch (e) { toast('Taruhan ditolak', e.message, 'err'); btn.disabled = false; btn.textContent = 'PUTAR RODA'; rlBusy = false; return; }
  const N = RL.wheel.length, seg = 360 / N;
  const targetAngle = -(d.idx * seg) + (Math.random() * seg * .7 - seg * .35);
  const final = rlState.rot + 360 * (4 + Math.floor(Math.random() * 3)) + (((targetAngle - rlState.rot) % 360 + 360) % 360);
  rlState.rot = final;
  $('#rlWheel').style.transform = `rotate(${final}deg)`;
  const ticks = PREF.anim ? 26 : 12;
  for (let i = 0; i < ticks; i++) { SND.tick(); await sleep((PREF.anim ? 60 : 30) + i * (PREF.anim ? 9 : 4)); }
  await sleep(400);
  applyEffects(d);
  walletBump();
  $('#rlHubTxt').textContent = d.landed;
  rlState.hist.unshift(d.landed); rlState.hist = rlState.hist.slice(0, 12);
  $('#rlHist').innerHTML = rlState.hist.map(c => `<span class="dot" style="background:${RL.cls[c]}" title="${c}"></span>`).join('');
  resultBanner($('#rlResult'), d.round.net, d.round.label, `pilihan: ${rlState.choice}`);
  if (d.round.payout >= bet * 14) { confetti(200); SND.jackpot(); bigWinFlash('HIJAU ×14!', `+${fmt(d.round.net)} KOIN`); }
  else if (d.round.net > 0) { confetti(60); SND.win(); }
  else SND.lose();
  btn.disabled = false; btn.textContent = 'PUTAR RODA';
  rlBusy = false;
}
