'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { fmt } from './types'

interface Props {
  bet: number
  onChange: (v: number) => void
  maxBet: number
  disabled?: boolean
}

const CHIPS = [100, 500, 1000, 5000, 10000]

export function BetControls({ bet, onChange, maxBet, disabled }: Props) {
  const [custom, setCustom] = useState('')

  const clamp = (v: number) => Math.max(100, Math.min(v, Math.max(100, maxBet)))

  return (
    <div className="space-y-3" aria-label="Kontrol taruhan">
      <div className="flex flex-wrap gap-2">
        {CHIPS.map((c) => (
          <button
            key={c}
            type="button"
            disabled={disabled}
            onClick={() => onChange(clamp(c))}
            className={`min-h-[44px] rounded-full px-4 text-sm font-bold transition-all ${
              bet === c
                ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-black shadow-[0_0_16px_rgba(245,181,59,0.5)]'
                : 'border border-amber-500/30 bg-black/40 text-amber-200/80 hover:border-amber-400/60'
            }`}
          >
            {fmt(c)}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange(clamp(maxBet))}
          className="min-h-[44px] rounded-full border border-red-500/40 bg-red-950/40 px-4 text-sm font-bold text-red-300 transition-all hover:border-red-400"
        >
          ALL IN
        </button>
      </div>
      <div className="flex items-center gap-2">
        <Input
          type="number"
          min={100}
          placeholder="Taruhan sendiri..."
          value={custom}
          disabled={disabled}
          onChange={(e) => setCustom(e.target.value)}
          className="max-w-[200px] border-amber-500/30 bg-black/40 text-amber-100"
        />
        <Button
          type="button"
          variant="outline"
          disabled={disabled || !custom}
          onClick={() => {
            const v = parseInt(custom, 10)
            if (Number.isFinite(v)) onChange(clamp(v))
            setCustom('')
          }}
          className="border-amber-500/40 text-amber-200 hover:bg-amber-500/10"
        >
          Pakai
        </Button>
        <span className="ml-auto text-sm font-semibold text-amber-300">
          Taruhan: {fmt(bet)} koin
        </span>
      </div>
    </div>
  )
}
