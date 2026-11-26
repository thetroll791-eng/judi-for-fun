'use client'

import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { BetControls } from './bet-controls'
import { fmt, type PlayResponse } from './types'

const REEL_FACES = ['7', 'BAR', '\u2605', '\u25C6', '\u2665']
const PAYOUTS = [
  { sym: '7', label: 'JACKPOT 7-7-7', mult: 'x50' },
  { sym: 'BAR', label: 'BAR x3', mult: 'x8' },
  { sym: '\u2605', label: 'Bintang x3', mult: 'x6' },
  { sym: '\u25C6', label: 'Berlian x3', mult: 'x4' },
  { sym: '\u2665', label: 'Hati x3', mult: 'x3' },
  { sym: null, label: '2 simbol sama', mult: 'x2' },
]

interface Props {
  coins: number
  onDone: (r: PlayResponse) => void
  onError: (msg: string) => void
}

export function SlotGame({ coins, onDone, onError }: Props) {
  const [bet, setBet] = useState(500)
  const [reels, setReels] = useState(['?', '?', '?'])
  const [spinning, setSpinning] = useState(false)
  const [outcome, setOutcome] = useState<{ net: number; label: string } | null>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([])

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
      timersRef.current.forEach(clearTimeout)
    }
  }, [])

  async function spin() {
    if (spinning) return
    setSpinning(true)
    setOutcome(null)
    intervalRef.current = setInterval(() => {
      setReels([randFace(), randFace(), randFace()])
    }, 90)

    try {
      const res = await fetch('/api/games/play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game: 'SLOT', bet }),
      })
      const data = (await res.json()) as PlayResponse & { error?: string }
      if (!res.ok) {
        onError(data.error ?? 'Putaran gagal.')
        if (intervalRef.current) clearInterval(intervalRef.current)
        setSpinning(false)
        return
      }
      const final = data.result.reels ?? ['7', '7', '7']
      // berhenti satu per satu
      [1, 2, 3].forEach((n) => {
        const t = setTimeout(() => {
          setReels((prev) => prev.map((r, i) => (i < n ? final[i] : r)))
        }, 500 + n * 350)
        timersRef.current.push(t)
      })
      const done = setTimeout(() => {
        if (intervalRef.current) clearInterval(intervalRef.current)
        setReels(final)
        setSpinning(false)
        setOutcome({ net: data.net, label: data.result.label })
        onDone(data)
      }, 500 + 3 * 350 + 150)
      timersRef.current.push(done)
    } catch {
      if (intervalRef.current) clearInterval(intervalRef.current)
      setSpinning(false)
      onError('Gagal terhubung ke meja.')
    }
  }

  const win = outcome && outcome.net > 0
  const lose = outcome && outcome.net <= 0

  return (
    <div className="space-y-5">
      {/* Mesin slot */}
      <div className="rounded-2xl border-2 border-amber-500/40 bg-gradient-to-b from-[#1a0f06] to-[#0d0904] p-5 shadow-[inset_0_0_40px_rgba(0,0,0,0.6)]">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-black tracking-widest text-amber-400">LUCKY 777</h3>
          <div className="text-xs font-semibold text-amber-200/60">JACKPOT 7-7-7 = x50</div>
        </div>
        <div className="flex justify-center gap-3">
          {reels.map((r, i) => (
            <div
              key={i}
              className={`flex h-24 w-24 items-center justify-center rounded-xl border-2 text-4xl font-black sm:h-28 sm:w-28 sm:text-5xl ${
                spinning
                  ? 'border-amber-500/20 bg-black/60 text-amber-200/50'
                  : 'border-amber-500/50 bg-black/80 text-amber-300 [text-shadow:0_0_20px_rgba(245,181,59,0.4)]'
              }`}
              aria-label={`Reel ${i + 1}: ${r}`}
            >
              {r}
            </div>
          ))}
        </div>

        {outcome && (
          <div
            className={`mt-4 rounded-lg p-3 text-center font-black tracking-wide ${
              win
                ? 'bg-amber-500/15 text-amber-300 [text-shadow:0_0_16px_rgba(245,181,59,0.5)]'
                : 'bg-red-500/10 text-red-400'
            }`}
            role="status"
          >
            {win ? `MENANG! +${fmt(outcome.net)} KOIN` : `KALAH -${fmt(Math.abs(outcome.net))} KOIN`}
            <span className="ml-2 text-xs font-semibold opacity-70">({outcome.label})</span>
          </div>
        )}
      </div>

      <BetControls bet={bet} onChange={setBet} maxBet={coins} disabled={spinning} />

      <Button
        onClick={spin}
        disabled={spinning || bet > coins}
        className="w-full min-h-[52px] bg-gradient-to-b from-red-500 to-red-700 text-lg font-black tracking-widest text-white hover:from-red-400 hover:to-red-600 disabled:opacity-40"
      >
        {spinning ? 'BERPUTAR...' : 'PUTAR MESIN'}
      </Button>

      {/* Tabel pembayaran */}
      <div className="rounded-xl border border-amber-500/20 bg-black/30 p-4">
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-amber-300/70">Tabel Pembayaran</p>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-amber-100/80">
          {PAYOUTS.map((p, i) => (
            <li key={i} className="flex justify-between">
              <span>{p.sym ? `${p.sym} ${p.sym} ${p.sym}` : p.label}</span>
              <span className="font-bold text-amber-300">{p.mult}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function randFace() {
  return REEL_FACES[Math.floor(Math.random() * REEL_FACES.length)]
}
