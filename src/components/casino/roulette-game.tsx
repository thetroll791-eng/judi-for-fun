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

type Choice = 'MERAH' | 'HITAM' | 'HIJAU'

const CHOICES: { id: Choice; label: string; mult: string; cls: string }[] = [
  { id: 'MERAH', label: 'MERAH', mult: 'x2', cls: 'border-red-400 bg-red-600 text-white' },
  { id: 'HITAM', label: 'HITAM', mult: 'x2', cls: 'border-neutral-300 bg-neutral-900 text-white' },
  { id: 'HIJAU', label: 'HIJAU', mult: 'x14', cls: 'border-emerald-300 bg-emerald-600 text-white' },
]

export function RouletteGame({ coins, onDone, onError }: Props) {
  const [bet, setBet] = useState(500)
  const [choice, setChoice] = useState<Choice>('MERAH')
  const [landed, setLanded] = useState<Choice | null>(null)
  const [spinning, setSpinning] = useState(false)
  const [outcome, setOutcome] = useState<{ net: number; label: string } | null>(null)
  const [history, setHistory] = useState<Choice[]>([])

  const colorCls = (c: Choice) =>
    c === 'MERAH' ? 'bg-red-600' : c === 'HITAM' ? 'bg-neutral-900 border border-white/30' : 'bg-emerald-600'

  async function spin() {
    if (spinning) return
    setSpinning(true)
    setOutcome(null)
    try {
      const res = await fetch('/api/games/play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game: 'ROULETTE', bet, choice }),
      })
      const data = (await res.json()) as PlayResponse & { error?: string }
      await new Promise((r) => setTimeout(r, 1200))
      if (!res.ok) {
        onError(data.error ?? 'Putaran gagal.')
        setSpinning(false)
        return
      }
      const l = (data.result.landed ?? 'MERAH') as Choice
      setLanded(l)
      setHistory((h) => [l, ...h].slice(0, 12))
      setSpinning(false)
      setOutcome({ net: data.net, label: data.result.label })
      onDone(data)
    } catch {
      setSpinning(false)
      onError('Gagal terhubung ke meja.')
    }
  }

  const win = outcome && outcome.net > 0

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border-2 border-amber-500/40 bg-gradient-to-b from-[#1a0f06] to-[#0d0904] p-5 shadow-[inset_0_0_40px_rgba(0,0,0,0.6)]">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-black tracking-widest text-amber-400">ROULETTE KILAT</h3>
          <div className="text-xs font-semibold text-amber-200/60">MERAH/HITAM x2 · HIJAU x14</div>
        </div>

        {/* Piringan berputar */}
        <div className="flex flex-col items-center gap-4">
          <div
            className={`flex h-28 w-28 items-center justify-center rounded-full border-4 text-center sm:h-32 sm:w-32 ${
              spinning
                ? 'animate-[spin_0.9s_linear_infinite] border-dashed border-amber-500/60 bg-black/60'
                : landed
                  ? `${colorCls(landed)} border-amber-400`
                  : 'border-amber-500/30 bg-black/60'
            }`}
            role="status"
            aria-label={spinning ? 'Roda berputar' : landed ? `Hasil: ${landed}` : 'Pilih warna lalu putar'}
          >
            {spinning ? (
              <span className="text-2xl font-black text-amber-300">{'\u25CF'}</span>
            ) : landed ? (
              <span className="px-2 text-lg font-black tracking-wider text-white [text-shadow:0_1px_6px_rgba(0,0,0,0.8)]">
                {landed}
              </span>
            ) : (
              <span className="text-xs font-semibold text-amber-200/50">PUTAR</span>
            )}
          </div>

          {/* Riwayat warna */}
          {history.length > 0 && (
            <div className="flex items-center gap-1.5">
              <span className="mr-1 text-[10px] uppercase tracking-wider text-amber-200/50">Riwayat:</span>
              {history.map((h, i) => (
                <span key={i} className={`h-4 w-4 rounded-full ${colorCls(h)}`} title={h} />
              ))}
            </div>
          )}
        </div>

        {/* Pilihan warna */}
        <div className="mt-5 grid grid-cols-3 gap-3">
          {CHOICES.map((c) => (
            <button
              key={c.id}
              type="button"
              disabled={spinning}
              onClick={() => setChoice(c.id)}
              className={`min-h-[52px] rounded-xl border-2 font-black tracking-wide transition-all ${c.cls} ${
                choice === c.id ? 'ring-2 ring-amber-300 ring-offset-2 ring-offset-black' : 'opacity-60 hover:opacity-100'
              }`}
            >
              {c.label}
              <span className="ml-1 text-xs font-bold opacity-80">({c.mult})</span>
            </button>
          ))}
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

      <BetControls bet={bet} onChange={setBet} maxBet={coins} disabled={spinning} />

      <Button
        onClick={spin}
        disabled={spinning || bet > coins}
        className="w-full min-h-[52px] bg-gradient-to-b from-red-500 to-red-700 text-lg font-black tracking-widest text-white hover:from-red-400 hover:to-red-600 disabled:opacity-40"
      >
        {spinning ? 'RODA BERPUTAR...' : 'PUTAR RODA'}
      </Button>
    </div>
  )
}
