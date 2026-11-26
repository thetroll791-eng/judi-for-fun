'use strict';
/* ============================================================
   LOGIKA GAME (server-authoritative) — 5 meja + rig engine
   Semua RNG ada di server: pemain TIDAK bisa intip hasil via console.
   Rig mode disimpan di DB global (settings), dibaca tiap putaran.
   ============================================================ */
const { rand, pick, clamp } = require('./util');

/* ---------- SLOT ---------- */
const SLOT = {
  faces: ['7', 'BAR', '★', '◆', '♥'],
  weights: { '7': 2, 'BAR': 6, '★': 7, '◆': 8, '♥': 9 },
  triple: { '7': 50, 'BAR': 8, '★': 6, '◆': 4, '♥': 3 },
};
function slotSym() {
  const total = Object.values(SLOT.weights).reduce((a, b) => a + b, 0);
  let r = rand(total);
  for (const [s, w] of Object.entries(SLOT.weights)) { if (r < w) return s; r -= w; }
  return '♥';
}
function slotPayout(reels) {
  if (reels[0] === reels[1] && reels[1] === reels[2]) {
    const m = SLOT.triple[reels[0]];
    return { mult: m, label: reels[0] === '7' ? 'JACKPOT 7-7-7!' : `Tripel ${reels[0]} ×${m}`, is777: reels[0] === '7' };
  }
  if (reels[0] === reels[1] || reels[1] === reels[2] || reels[0] === reels[2])
    return { mult: 2, label: 'Dua simbol sama ×2', is777: false };
  return { mult: 0, label: 'Tidak ada kombinasi', is777: false };
}
function playSlot(mode) {
  let reels;
  if (mode === 'FORCE_WIN') {
    const r = Math.random();
    if (r < .06) reels = ['7', '7', '7'];
    else if (r < .2) { const s = pick(SLOT.faces.slice(1)); reels = [s, s, s]; }
    else { reels = [slotSym(), slotSym(), slotSym()]; if (reels[0] !== reels[1]) reels[2] = reels[0]; }
  } else if (mode === 'FORCE_LOSE') {
    const a = slotSym(); let b = slotSym(); while (b === a) b = slotSym(); let c = slotSym();
    while (c === a || c === b) c = slotSym();
    reels = [a, b, c];
  } else {
    reels = [slotSym(), slotSym(), slotSym()];
  }
  return { reels, ...slotPayout(reels) };
}

/* ---------- DADU ---------- */
function splitSum(sum) {
  const min = Math.max(1, sum - 6), max = Math.min(6, sum - 1);
  const d1 = min + rand(max - min + 1);
  return [d1, sum - d1];
}
function playDice(mode, choice) {
  let d1, d2, sum;
  if (mode === 'FORCE_WIN') {
    sum = pick(choice === 'BESAR' ? [8, 9, 10, 11, 12] : [2, 3, 4, 5, 6]);
    [d1, d2] = splitSum(sum);
    return { d1, d2, sum, mult: 2, label: `Total ${sum} — pilihan benar ×2` };
  }
  if (mode === 'FORCE_LOSE') {
    [d1, d2] = splitSum(7);
    return { d1, d2, sum: 7, mult: 0, label: 'TUJUH! Hak bandar 🃏' };
  }
  d1 = 1 + rand(6); d2 = 1 + rand(6); sum = d1 + d2;
  if (sum !== 7 && (choice === 'BESAR') === (sum >= 8))
    return { d1, d2, sum, mult: 2, label: `Total ${sum} — pilihan benar ×2` };
  return { d1, d2, sum, mult: 0, label: sum === 7 ? 'TUJUH! Hak bandar 🃏' : `Total ${sum} — meleset` };
}

/* ---------- ROULETTE ---------- */
const RL = {
  wheel: ['MERAH','HITAM','MERAH','HITAM','MERAH','HITAM','MERAH','HIJAU','MERAH','HITAM','MERAH','HITAM','MERAH','HITAM','MERAH'],
};
function playRoulette(mode, choice) {
  let idx;
  if (mode === 'FORCE_WIN') idx = RL.wheel.indexOf(choice);
  else if (mode === 'FORCE_LOSE') {
    const others = RL.wheel.map((c, i) => ({ c, i })).filter(o => o.c !== choice);
    idx = pick(others).i;
  } else idx = rand(RL.wheel.length);
  const landed = RL.wheel[idx];
  let mult = 0;
  if (landed === choice) mult = choice === 'HIJAU' ? 14 : 2;
  const label = mult ? (choice === 'HIJAU' ? 'HIJAU! JACKPOT ×14 🟢' : `${landed} — menang ×2`) : `Roda berhenti di ${landed}`;
  return { idx, landed, mult, label };
}

/* ---------- CRASH ---------- */
function crashPoint(mode, playerTarget) {
  if (mode === 'FORCE_WIN') {
    const t = Math.max(2.5, (playerTarget || 2) * 1.6);
    return Math.round((t + Math.random() * t) * 100) / 100;
  }
  if (mode === 'FORCE_LOSE') {
    return Math.round((1 + Math.random() * 0.3) * 100) / 100;
  }
  const u = 1 - Math.random();
  const cp = Math.max(1, 0.99 / u);
  return Math.round(clamp(cp, 1, 1000) * 100) / 100;
}

/* ---------- MINES ---------- */
function minesMult(N, k) {
  let m = 0.97;
  for (let i = 0; i < k; i++) m *= (25 - N - i) / (25 - i);
  return Math.round((1 / m) * 100) / 100;
}
function minesPlace(N, mode) {
  const idx = Array.from({ length: 25 }, (_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) { const j = rand(i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  return idx.slice(0, N);
}
function minesNextSafe(game, mode) {
  if (mode === 'FORCE_WIN') return true;
  if (mode === 'FORCE_LOSE') return Math.random() > 0.85;
  const remaining = 25 - game.opened.length;
  if (remaining <= 0) return false;
  return Math.random() > (game.bombs.length / remaining);
}

/* ---------- rig ---------- */
function activeRig(rig, game, username) {
  if (!rig || rig.mode === 'NORMAL') return 'NORMAL';
  if (rig.targetGame !== 'ALL' && rig.targetGame !== game) return 'NORMAL';
  if (rig.targetUser && rig.targetUser.trim().toLowerCase() !== String(username).toLowerCase()) return 'NORMAL';
  return rig.mode;
}

module.exports = {
  SLOT, RL, playSlot, playDice, playRoulette, crashPoint,
  minesMult, minesPlace, minesNextSafe, activeRig,
};
