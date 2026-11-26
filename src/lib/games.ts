import { randomInt } from 'crypto'

/**
 * Logika permainan kasino mainan. Semua koin di sini VIRTUAL.
 * Ada mode "rig" rahasia untuk bandar/owner (cuma buat lelucon):
 *  - NORMAL     : hasil benar-benar acak
 *  - FORCE_WIN  : pemain dipaksa menang
 *  - FORCE_LOSE : pemain dipaksa kalah
 */

export type GameName = 'SLOT' | 'DADU' | 'ROULETTE'
export type RigMode = 'NORMAL' | 'FORCE_WIN' | 'FORCE_LOSE'

export interface PlayInput {
  game: GameName
  bet: number
  choice?: string
}

export interface PlayResult {
  payout: number // total koin kembali ke pemain (0 = kalah)
  detail: Record<string, unknown> // ringkasan untuk ditampilkan
  rigged: boolean
}

export const MIN_BET = 100
export const MAX_BET = 100000

// ================= SLOT =================

const SLOT_SYMBOLS = ['7', 'BAR', 'STAR', 'DIAMOND', 'HEART'] as const
// tampilan simbol: 7, BAR, bintang, berlian, hati
export const SLOT_DISPLAY: Record<string, string> = {
  '7': '7',
  BAR: 'BAR',
  STAR: '\u2605', // ★
  DIAMOND: '\u25C6', // ◆
  HEART: '\u2665', // ♥
}
const SLOT_WEIGHTS: Record<string, number> = { '7': 2, BAR: 6, STAR: 7, DIAMOND: 8, HEART: 9 }
const SLOT_TRIPLE_PAYOUT: Record<string, number> = { '7': 50, BAR: 8, STAR: 6, DIAMOND: 4, HEART: 3 }

function weightedSymbol(): string {
  const total = Object.values(SLOT_WEIGHTS).reduce((a, b) => a + b, 0)
  let r = randomInt(0, total)
  for (const [sym, w] of Object.entries(SLOT_WEIGHTS)) {
    if (r < w) return sym
    r -= w
  }
  return SLOT_SYMBOLS[SLOT_SYMBOLS.length - 1]
}

function slotNormal(): PlayResult {
  const reels = [weightedSymbol(), weightedSymbol(), weightedSymbol()]
  let payout = 0
  let label = 'Tidak ada kombinasi'
  if (reels[0] === reels[1] && reels[1] === reels[2]) {
    const mult = SLOT_TRIPLE_PAYOUT[reels[0]]
    payout = mult
    label = `JACKPOT x${mult}`
  } else if (reels[0] === reels[1] || reels[1] === reels[2] || reels[0] === reels[2]) {
    payout = 2
    label = 'Dua simbol sama x2'
  }
  return { payout, detail: { reels: reels.map((r) => SLOT_DISPLAY[r]), label }, rigged: false }
}

function slotForceWin(): PlayResult {
  const roll = Math.random()
  let reels: string[]
  if (roll < 0.06) {
    reels = ['7', '7', '7']
  } else if (roll < 0.2) {
    const s = SLOT_SYMBOLS[randomInt(1, SLOT_SYMBOLS.length)]
    reels = [s, s, s]
  } else {
    const s = weightedSymbol()
    const o = weightedSymbol()
    reels = [s, s, o]
  }
  const r = slotPayoutFor(reels)
  return {
    payout: r.payout,
    detail: { reels: reels.map((x) => SLOT_DISPLAY[x]), label: r.label },
    rigged: true,
  }
}

function slotPayoutFor(reels: string[]): { payout: number; label: string } {
  if (reels[0] === reels[1] && reels[1] === reels[2]) {
    const mult = SLOT_TRIPLE_PAYOUT[reels[0]]
    return { payout: mult, label: `JACKPOT x${mult}` }
  }
  if (reels[0] === reels[1] || reels[1] === reels[2] || reels[0] === reels[2]) {
    return { payout: 2, label: 'Dua simbol sama x2' }
  }
  return { payout: 0, label: 'Tidak ada kombinasi' }
}

function slotForceLose(): PlayResult {
  // pastikan ketiga reel berbeda
  const a = weightedSymbol()
  let b = weightedSymbol()
  while (b === a) b = weightedSymbol()
  let c = weightedSymbol()
  while (c === a || c === b) c = weightedSymbol()
  return {
    payout: 0,
    detail: { reels: [a, b, c].map((x) => SLOT_DISPLAY[x]), label: 'Tidak ada kombinasi' },
    rigged: true,
  }
}

// ================= DADU =================

export type DiceChoice = 'BESAR' | 'KECIL'

function rollDice(): [number, number] {
  return [randomInt(1, 7), randomInt(1, 7)]
}

function diceNormal(choice: DiceChoice): PlayResult {
  const [d1, d2] = rollDice()
  const sum = d1 + d2
  let payout = 0
  if (sum !== 7) {
    const isBesar = sum >= 8
    if ((choice === 'BESAR' && isBesar) || (choice === 'KECIL' && !isBesar)) payout = 2
  }
  const label =
    sum === 7 ? 'TUJUH! Hak bandar' : payout > 0 ? `Jumlah ${sum} = menang x2` : `Jumlah ${sum} = kalah`
  return { payout, detail: { d1, d2, sum, choice, label }, rigged: false }
}

function diceForceWin(choice: DiceChoice): PlayResult {
  // angka target supaya pilihan pemain pasti menang
  const besar = [8, 9, 10, 11, 12]
  const kecil = [2, 3, 4, 5, 6]
  const pool = choice === 'BESAR' ? besar : kecil
  const sum = pool[randomInt(0, pool.length)]
  const [d1, d2] = splitSum(sum)
  return {
    payout: 2,
    detail: { d1, d2, sum, choice, label: `Jumlah ${sum} = menang x2` },
    rigged: true,
  }
}

function diceForceLose(): PlayResult {
  const [d1, d2] = splitSum(7)
  return {
    payout: 0,
    detail: { d1, d2, sum: 7, label: 'TUJUH! Hak bandar' },
    rigged: true,
  }
}

function splitSum(sum: number): [number, number] {
  const min = Math.max(1, sum - 6)
  const max = Math.min(6, sum - 1)
  const d1 = randomInt(min, max + 1)
  return [d1, sum - d1]
}

// ================= ROULETTE =================

export type WheelChoice = 'MERAH' | 'HITAM' | 'HIJAU'

const WHEEL: WheelChoice[] = [
  'MERAH', 'HITAM', 'MERAH', 'HITAM', 'MERAH', 'HITAM', 'MERAH',
  'HIJAU',
  'MERAH', 'HITAM', 'MERAH', 'HITAM', 'MERAH', 'HITAM', 'MERAH',
]

function rouletteNormal(choice: WheelChoice): PlayResult {
  const idx = randomInt(0, WHEEL.length)
  const landed = WHEEL[idx]
  let payout = 0
  if (landed === choice) payout = choice === 'HIJAU' ? 14 : 2
  const label =
    payout > 0
      ? choice === 'HIJAU'
        ? 'HIJAU! JACKPOT x14'
        : `${landed} = menang x2`
      : `Kena ${landed}`
  return { payout, detail: { landed, choice, label }, rigged: false }
}

function rouletteForceWin(choice: WheelChoice): PlayResult {
  return {
    payout: choice === 'HIJAU' ? 14 : 2,
    detail: { landed: choice, choice, label: choice === 'HIJAU' ? 'HIJAU! JACKPOT x14' : `${choice} = menang x2` },
    rigged: true,
  }
}

function rouletteForceLose(choice: WheelChoice): PlayResult {
  const landed: WheelChoice = choice === 'MERAH' ? 'HITAM' : 'MERAH'
  return { payout: 0, detail: { landed, choice, label: `Kena ${landed}` }, rigged: true }
}

// ================= ORKESTRASI =================

export function playGame(input: PlayInput, rigMode: RigMode): PlayResult {
  switch (input.game) {
    case 'SLOT':
      if (rigMode === 'FORCE_WIN') return slotForceWin()
      if (rigMode === 'FORCE_LOSE') return slotForceLose()
      return slotNormal()
    case 'DADU':
      if (rigMode === 'FORCE_WIN') return diceForceWin((input.choice ?? 'BESAR') as DiceChoice)
      if (rigMode === 'FORCE_LOSE') return diceForceLose()
      return diceNormal((input.choice ?? 'BESAR') as DiceChoice)
    case 'ROULETTE':
      if (rigMode === 'FORCE_WIN') return rouletteForceWin((input.choice ?? 'MERAH') as WheelChoice)
      if (rigMode === 'FORCE_LOSE') return rouletteForceLose((input.choice ?? 'MERAH') as WheelChoice)
      return rouletteNormal((input.choice ?? 'MERAH') as WheelChoice)
  }
}

export const GAME_LABELS: Record<GameName, string> = {
  SLOT: 'Slot Mesin',
  DADU: 'Dadu Bandar',
  ROULETTE: 'Roulette Kilat',
}
