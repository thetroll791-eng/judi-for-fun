'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { BetControls } from './bet-controls'
import { fmt, type PlayResponse } from './types'

interface Props {
  coins: number
  onDone: (r: PlayResponse) => void
  onError: (msg: string) => void
}

const PIP_MAP: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
}

function Die({ value, shaking }: { value: number; shaking: boolean }) {
  const pips = PIP_MAP[value] ?? []
  return (
    <div
      className={`grid h-20 w-20 grid-cols-3 grid-rows-3 gap-1 rounded-2xl border-2 bg-[#f7f3e8] p-2.5 sm:h-24 sm:w-24 ${
        shaking ? 'animate-[dice-shake_0.35s_ease-in-out_infinite] border-red-400' : 'border-amber-600/60'
      }`}
      aria-label={`Dadu: ${value}`}
    >
      {Array.from({ length: 9 }).map((_, i) => (
        <span
          key={i}
          className={`rounded-full ${pips.includes(i) ? 'bg-[#1a1a1a]' : 'bg-transparent'}`}
        />
      ))}
    </div>
  )
}

export function DiceGame({ coins, onDone, onError }: Props) {
  const [bet, setBet] = useState(500)
  const [choice, setChoice] = useState<'BESAR' | 'KECIL'>('BESAR')
  const [dice, setDice] = useState<[number, number]>([3, 4])
  const [rolling, setRolling] = useState(false)
  const [outcome, setOutcome] = useState<{ net: number; label: string; sum: number } | null>(null)

  async function roll() {
    if (rolling) return
    setRolling(true)
    setOutcome(null)
    const shake = setInterval(() => {
      setDice([1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)])
    }, 120)
    try {
      const res = await fetch('/api/games/play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game: 'DADU', bet, choice }),
      })
      const data = (await res.json()) as PlayResponse & { error?: string }
      await new Promise((r) => setTimeout(r, 900))
      clearInterval(shake)
      if (!res.ok) {
        onError(data.error ?? 'Lemparan gagal.')
        setRolling(false)
        return
      }
      setDice([data.result.d1 ?? 1, data.result.d2 ?? 1])
      setRolling(false)
      setOutcome({ net: data.net, label: data.result.label, sum: data.result.sum ?? 0 })
      onDone(data)
    } catch {
      clearInterval(shake)
      setRolling(false)
      onError('Gagal terhubung ke meja.')
    }
  }

  const win = outcome && outcome.net > 0

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border-2 border-amber-500/40 bg-gradient-to-b from-[#1a0f06] to-[#0d0904] p-5 shadow-[inset_0_0_40px_rgba(0,0,0,0.6)]">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-black tracking-widest text-amber-400">DADU BANDAR</h3>
          <div className="text-xs font-semibold text-amber-200/60">BESAR x2 · KECIL x2 · 7 = HAK BANDAR</div>
        </div>

        <div className="flex items-center justify-center gap-6">
          <Die value={dice[0]} shaking={rolling} />
          <span className="text-3xl font-black text-amber-500">+</span>
          <Die value={dice[1]} shaking={rolling} />
          <div className="ml-2 flex h-20 w-20 flex-col items-center justify-center rounded-2xl border-2 border-amber-500/50 bg-black/70 sm:h-24 sm:w-24">
            <span className="text-2xl font-black text-amber-300">{dice[0] + dice[1]}</span>
            <span className="text-[10px] uppercase tracking-wider text-amber-200/50">jumlah</span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setChoice('BESAR')}
            disabled={rolling}
            className={`min-h-[48px] rounded-xl border-2 font-black tracking-wide transition-all ${
              choice === 'BESAR'
                ? 'border-amber-400 bg-amber-500/20 text-amber-300 shadow-[0_0_16px_rgba(245,181,59,0.3)]'
                : 'border-amber-500/20 bg-black/40 text-amber-200/50 hover:border-amber-500/40'
            }`}
          >
            BESAR (8-12)
          </button>
          <button
            type="button"
            onClick={() => setChoice('KECIL')}
            disabled={rolling}
            className={`min-h-[48px] rounded-xl border-2 font-black tracking-wide transition-all ${
              choice === 'KECIL'
                ? 'border-amber-400 bg-amber-500/20 text-amber-300 shadow-[0_0_16px_rgba(245,181,59,0.3)]'
                : 'border-amber-500/20 bg-black/40 text-amber-200/50 hover:border-amber-500/40'
            }`}
          >
            KECIL (2-6)
          </button>
        </div>

        {outcome && (
          <div
            className={`mt-4 rounded-lg p-3 text-center font-black tracking-wide ${
              win ? 'bg-amber-500/15 text-amber-300' : 'bg-red-500/10 text-red-400'
            }`}
            role="status"
          >
            {win ? `MENANG! +${fmt(outcome.net)} KOIN` : `KALAH -${fmt(Math.abs(outcome.net))} KOIN`}
            <span className="ml-2 text-xs font-semibold opacity-70">({outcome.label})</span>
          </div>
        )}
      </div>

      <BetControls bet={bet} onChange={setBet} maxBet={coins} disabled={rolling} />

      <Button
        onClick={roll}
        disabled={rolling || bet > coins}
        className="w-full min-h-[52px] bg-gradient-to-b from-red-500 to-red-700 text-lg font-black tracking-widest text-white hover:from-red-400 hover:to-red-600 disabled:opacity-40"
      >
        {rolling ? 'MELEMPAR...' : 'LEMPAR DADU'}
      </Button>
    </div>
  )
}
