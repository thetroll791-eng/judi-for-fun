'use client'

import { useEffect, useState } from 'react'
import { fmt, GAME_NAMES, type RoundRow } from './types'

export function History() {
  const [rounds, setRounds] = useState<RoundRow[] | null>(null)

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch('/api/games/history')
        if (!res.ok) return
        const data = await res.json()
        setRounds(data.rounds ?? [])
      } catch {
        setRounds([])
      }
    }
    load()
  }, [])

  const parseLabel = (detail: string): string => {
    try {
      const d = JSON.parse(detail)
      return String(d.label ?? '')
    } catch {
      return ''
    }
  }

  return (
    <div className="rounded-2xl border border-amber-500/25 bg-[#0b1a10]/90 p-5">
      <h2 className="mb-1 text-xl font-black tracking-widest text-amber-400">RIWAYAT PUTARAN</h2>
      <p className="mb-4 text-xs text-amber-200/50">25 putaran terakhir kamu</p>

      {!rounds ? (
        <p className="py-8 text-center text-sm text-amber-200/50">Memuat riwayat...</p>
      ) : rounds.length === 0 ? (
        <p className="py-8 text-center text-sm text-amber-200/50">
          Belum ada putaran. Ayo main, bandar sedang menunggu korban... eh, tamu.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-amber-500/20 text-left text-xs uppercase tracking-wider text-amber-200/50">
                <th className="pb-2 pr-3">Waktu</th>
                <th className="pb-2 pr-3">Meja</th>
                <th className="pb-2 pr-3 text-right">Taruhan</th>
                <th className="pb-2 pr-3">Hasil</th>
                <th className="pb-2 text-right">Bersih</th>
              </tr>
            </thead>
            <tbody>
              {rounds.map((r) => {
                const net = r.payout - r.bet
                return (
                  <tr key={r.id} className="border-b border-amber-500/10 text-amber-100/90">
                    <td className="py-2 pr-3 text-xs text-amber-200/50">
                      {new Date(r.createdAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="py-2 pr-3">{GAME_NAMES[r.game] ?? r.game}</td>
                    <td className="py-2 pr-3 text-right">{fmt(r.bet)}</td>
                    <td className="py-2 pr-3 text-xs">{parseLabel(r.detail)}</td>
                    <td className={`py-2 text-right font-bold ${net > 0 ? 'text-amber-300' : 'text-red-400'}`}>
                      {net > 0 ? '+' : '-'}
                      {fmt(Math.abs(net))}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
