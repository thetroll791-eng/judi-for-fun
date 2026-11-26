'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { EyeOff, Users } from 'lucide-react'
import { fmt, GAME_NAMES, type AdminUserRow, type OverviewResponse, type RoundRow } from './types'

interface Props {
  onToast: (title: string, desc?: string, destructive?: boolean) => void
  refreshKey: number
}

const MODES = [
  { id: 'NORMAL', label: 'ADIL (acak)', desc: 'Bandar jujur... aneh.', cls: 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300' },
  { id: 'FORCE_WIN', label: 'PAKSA MENANG', desc: 'Pemain menang terus (rayu dulu).', cls: 'border-amber-500/50 bg-amber-500/15 text-amber-300' },
  { id: 'FORCE_LOSE', label: 'PAKSA KALAH', desc: 'Bandar menang mutlak (ayo ketawa).', cls: 'border-red-500/50 bg-red-950/50 text-red-300' },
]

export function BandarPanel({ onToast, refreshKey }: Props) {
  const [data, setData] = useState<OverviewResponse | null>(null)
  const [mode, setMode] = useState('NORMAL')
  const [targetGame, setTargetGame] = useState('ALL')
  const [targetUser, setTargetUser] = useState('')
  const [botName, setBotName] = useState('')
  const [adjustTarget, setAdjustTarget] = useState<AdminUserRow | null>(null)
  const [adjustAmount, setAdjustAmount] = useState('')
  const [adjustNote, setAdjustNote] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/overview')
      if (!res.ok) return
      const d: OverviewResponse = await res.json()
      setData(d)
      setMode(d.rig.mode)
      setTargetGame(d.rig.targetGame)
      setTargetUser(d.rig.targetUser)
    } catch {
      /* abaikan */
    }
  }, [])

  useEffect(() => {
    load()
    const t = setInterval(load, 5000)
    return () => clearInterval(t)
  }, [load, refreshKey])

  async function post(url: string, body: Record<string, unknown>, okMsg: string) {
    setBusy(true)
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const d = await res.json()
      if (!res.ok) {
        onToast('Gagal', d.error ?? 'Terjadi kesalahan.', true)
        return false
      }
      onToast('Berhasil', okMsg)
      await load()
      return true
    } catch {
      onToast('Gagal', 'Tidak bisa terhubung ke server.', true)
      return false
    } finally {
      setBusy(false)
    }
  }

  const saveRig = () =>
    post('/api/admin/rig', { mode, targetGame, targetUser }, 'Mode bandar disimpan. Top rahasia.')

  const addBot = async () => {
    if (!botName.trim()) return
    const ok = await post('/api/admin/bots', { action: 'add', name: botName.trim() }, `Bot ${botName.trim()} masuk meja.`)
    if (ok) setBotName('')
  }

  const humanPlayers = (data?.users ?? []).filter((u) => !u.isBot)
  const bots = (data?.users ?? []).filter((u) => u.isBot)
  const rounds: RoundRow[] = data?.rounds ?? []

  return (
    <div className="space-y-5">
      {/* Peringatan rahasia */}
      <div className="flex items-start gap-3 rounded-xl border border-red-500/50 bg-red-950/40 p-4">
        <EyeOff className="mt-0.5 h-5 w-5 shrink-0 text-red-400" aria-hidden />
        <div>
          <p className="font-black tracking-wide text-red-300">PANEL RAHASIA BANDAR</p>
          <p className="text-xs text-red-200/70">
            Jangan perlihatkan tab ini ke pemain. Semua di sini cuma buat lelucon — koinnya virtual.
          </p>
        </div>
      </div>

      {/* Kontrol mode */}
      <div className="rounded-2xl border border-amber-500/25 bg-[#0b1a10]/90 p-5">
        <h3 className="mb-1 text-lg font-black tracking-widest text-amber-400">MODE BANDAR</h3>
        <p className="mb-4 text-xs text-amber-200/50">Atur hasil putaran berikutnya. Berlaku untuk putaran berikutnya selama mode aktif.</p>

        <div className="grid gap-3 sm:grid-cols-3">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`rounded-xl border-2 p-3 text-left transition-all ${m.cls} ${
                mode === m.id ? 'ring-2 ring-amber-300/60' : 'opacity-60 hover:opacity-100'
              }`}
            >
              <span className="block text-sm font-black tracking-wide">{m.label}</span>
              <span className="mt-0.5 block text-xs opacity-80">{m.desc}</span>
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-amber-200/80">Target Meja</Label>
            <select
              value={targetGame}
              onChange={(e) => setTargetGame(e.target.value)}
              className="h-10 w-full rounded-md border border-amber-500/30 bg-black/50 px-3 text-sm text-amber-100"
            >
              <option value="ALL">Semua meja</option>
              <option value="SLOT">Slot Mesin saja</option>
              <option value="DADU">Dadu Bandar saja</option>
              <option value="ROULETTE">Roulette Kilat saja</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-amber-200/80">Target Pemain</Label>
            <select
              value={targetUser}
              onChange={(e) => setTargetUser(e.target.value)}
              className="h-10 w-full rounded-md border border-amber-500/30 bg-black/50 px-3 text-sm text-amber-100"
            >
              <option value="">Semua pemain</option>
              {humanPlayers.map((u) => (
                <option key={u.id} value={u.username}>
                  {u.username}
                </option>
              ))}
            </select>
          </div>
        </div>

        <Button onClick={saveRig} disabled={busy} className="mt-4 w-full sm:w-auto bg-gradient-to-b from-amber-300 to-amber-500 font-black text-black hover:from-amber-200">
          SIMPAN MODE RAHASIA
        </Button>
      </div>

      {/* Feed live */}
      <div className="rounded-2xl border border-amber-500/25 bg-[#0b1a10]/90 p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-black tracking-widest text-amber-400">FEED MEJA LANGSUNG</h3>
          <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" /> LIVE · 5s
          </span>
        </div>
        <div className="max-h-72 overflow-y-auto overflow-x-auto rounded-lg scrollbar-thin">
          <table className="w-full min-w-[480px] text-sm">
            <thead className="sticky top-0 bg-[#0b1a10]">
              <tr className="border-b border-amber-500/20 text-left text-xs uppercase tracking-wider text-amber-200/50">
                <th className="pb-2 pr-3">Pemain</th>
                <th className="pb-2 pr-3">Meja</th>
                <th className="pb-2 pr-3 text-right">Taruhan</th>
                <th className="pb-2 pr-3 text-right">Kembali</th>
                <th className="pb-2">Rig</th>
              </tr>
            </thead>
            <tbody>
              {rounds.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-amber-200/40">Belum ada taruhan masuk.</td>
                </tr>
              ) : (
                rounds.map((r) => (
                  <tr key={r.id} className="border-b border-amber-500/10 text-amber-100/90">
                    <td className="py-2 pr-3 font-semibold">{r.username}</td>
                    <td className="py-2 pr-3 text-xs">{GAME_NAMES[r.game] ?? r.game}</td>
                    <td className="py-2 pr-3 text-right">{fmt(r.bet)}</td>
                    <td className={`py-2 pr-3 text-right font-bold ${r.payout > r.bet ? 'text-amber-300' : 'text-red-400'}`}>
                      {fmt(r.payout)}
                    </td>
                    <td className="py-2">
                      {r.rigged ? (
                        <span className="rounded bg-red-500/30 px-1.5 py-0.5 text-[10px] font-black text-red-200" title="Hasil diatur bandar">
                          RIG
                        </span>
                      ) : (
                        <span className="text-[10px] text-amber-200/30">-</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manajemen pemain */}
      <div className="rounded-2xl border border-amber-500/25 bg-[#0b1a10]/90 p-5">
        <h3 className="mb-4 flex items-center gap-2 text-lg font-black tracking-widest text-amber-400">
          <Users className="h-5 w-5" aria-hidden /> MANAJEMEN PEMAIN
        </h3>

        <div className="max-h-80 space-y-2 overflow-y-auto scrollbar-thin pr-1">
          {humanPlayers.length === 0 && bots.length === 0 && (
            <p className="py-4 text-center text-sm text-amber-200/40">Belum ada pemain terdaftar.</p>
          )}
          {[...humanPlayers, ...bots].map((u) => (
            <div key={u.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/15 bg-black/40 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate font-bold text-amber-100">
                  {u.username}
                  {u.isBot && <span className="rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-200/50">BOT</span>}
                  {u.banned && <span className="rounded bg-red-500/30 px-1.5 py-0.5 text-[10px] font-black text-red-200">DIBLOKIR</span>}
                </p>
                <p className="text-xs text-amber-300/70">{fmt(u.coins)} koin</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setAdjustTarget(u)
                  setAdjustAmount('')
                  setAdjustNote('')
                }}
                className="border-amber-500/40 text-amber-200 hover:bg-amber-500/10"
              >
                Koin
              </Button>
              {u.username !== 'juna' && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => post('/api/admin/ban', { userId: u.id, banned: !u.banned }, u.banned ? `${u.username} dibebaskan.` : `${u.username} diblokir.`)}
                  className={u.banned ? 'border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10' : 'border-red-500/40 text-red-300 hover:bg-red-500/10'}
                >
                  {u.banned ? 'Buka' : 'Blokir'}
                </Button>
              )}
              {u.isBot && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => post('/api/admin/bots', { action: 'remove', userId: u.id }, `Bot ${u.username} dihapus.`)}
                  className="border-red-500/40 text-red-300 hover:bg-red-500/10"
                >
                  Hapus
                </Button>
              )}
            </div>
          ))}
        </div>

        <div className="mt-4 flex gap-2">
          <Input
            value={botName}
            onChange={(e) => setBotName(e.target.value)}
            placeholder="Nama bot baru, mis. sultan_baru"
            className="border-amber-500/30 bg-black/40 text-amber-100 placeholder:text-amber-100/30"
          />
          <Button onClick={addBot} disabled={busy || !botName.trim()} className="bg-gradient-to-b from-amber-300 to-amber-500 font-black text-black hover:from-amber-200">
            Tambah Bot
          </Button>
        </div>
      </div>

      {/* Dialog atur koin */}
      <Dialog open={!!adjustTarget} onOpenChange={(o) => !o && setAdjustTarget(null)}>
        <DialogContent className="border-amber-500/30 bg-[#0b1a10] text-amber-50">
          <DialogHeader>
            <DialogTitle className="text-amber-300">Atur Koin: {adjustTarget?.username}</DialogTitle>
            <DialogDescription className="text-amber-200/60">
              Saldo sekarang: {adjustTarget ? fmt(adjustTarget.coins) : 0} koin. Pakai minus untuk mengurangi.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-amber-200/80">Jumlah (+ / -)</Label>
              <Input
                type="number"
                value={adjustAmount}
                onChange={(e) => setAdjustAmount(e.target.value)}
                placeholder="mis. 5000 atau -2000"
                className="border-amber-500/30 bg-black/40 text-amber-50 placeholder:text-amber-100/30"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-amber-200/80">Catatan (opsional)</Label>
              <Input
                value={adjustNote}
                onChange={(e) => setAdjustNote(e.target.value)}
                placeholder="mis. kompen nangis di meja dadu"
                className="border-amber-500/30 bg-black/40 text-amber-50 placeholder:text-amber-100/30"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdjustTarget(null)} className="border-amber-500/40 text-amber-200">
              Batal
            </Button>
            <Button
              disabled={busy || !adjustAmount}
              onClick={async () => {
                if (!adjustTarget) return
                const ok = await post('/api/admin/adjust', { userId: adjustTarget.id, amount: Number(adjustAmount), note: adjustNote }, `Koin ${adjustTarget.username} diperbarui.`)
                if (ok) setAdjustTarget(null)
              }}
              className="bg-gradient-to-b from-amber-300 to-amber-500 font-black text-black hover:from-amber-200"
            >
              Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
