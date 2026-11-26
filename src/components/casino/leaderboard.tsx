'use client'

import { useEffect, useState } from 'react'
import { Crown } from 'lucide-react'
import { fmt } from './types'

interface Player {
  id: string
  username: string
  coins: number
  role: string
  isBot: boolean
}

const RANK_CLS = [
  'bg-gradient-to-b from-amber-300 to-amber-500 text-black',
  'bg-gradient-to-b from-neutral-200 to-neutral-400 text-black',
  'bg-gradient-to-b from-amber-600 to-amber-800 text-white',
]

export function Leaderboard() {
  const [players, setPlayers] = useState<Player[] | null>(null)

  useEffect(() => {
    let alive = true
    const load = async () => {
      try {
        const res = await fetch('/api/leaderboard')
        const data = await res.json()
        if (alive) setPlayers(data.players ?? [])
      } catch {
        if (alive) setPlayers([])
      }
    }
    load()
    const t = setInterval(load, 8000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [])

  return (
    <div className="rounded-2xl border border-amber-500/25 bg-[#0b1a10]/90 p-5">
      <h2 className="mb-1 text-xl font-black tracking-widest text-amber-400">PAPAN PERINGKAT</h2>
      <p className="mb-4 text-xs text-amber-200/50">Top 10 sultan koin (pembaruan tiap 8 detik)</p>

      {!players ? (
        <p className="py-8 text-center text-sm text-amber-200/50">Memuat peringkat...</p>
      ) : players.length === 0 ? (
        <p className="py-8 text-center text-sm text-amber-200/50">Belum ada pemain.</p>
      ) : (
        <ol className="space-y-2">
          {players.map((p, i) => (
            <li
              key={p.id}
              className="flex items-center gap-3 rounded-xl border border-amber-500/15 bg-black/40 px-4 py-3"
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-black ${
                  i < 3 ? RANK_CLS[i] : 'bg-black/60 text-amber-200/60'
                }`}
              >
                {i + 1}
              </span>
              <span className="truncate font-bold text-amber-100">
                {i === 0 && <Crown className="mr-1 inline h-4 w-4 text-amber-400" aria-hidden />}
                {p.username}
              </span>
              {p.role === 'OWNER' && (
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">OWNER</span>
              )}
              {p.role === 'ADMIN' && (
                <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-bold text-red-300">BANDAR</span>
              )}
              {p.isBot && (
                <span className="rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-amber-200/40">BOT</span>
              )}
              <span className="ml-auto shrink-0 font-black text-amber-300">{fmt(p.coins)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
