'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Crown, Megaphone, RefreshCcw } from 'lucide-react'
import { fmt } from './types'

interface Props {
  onToast: (title: string, desc?: string, destructive?: boolean) => void
  refreshKey: number
  onMarqueeSaved: (text: string) => void
}

interface ManageableUser {
  id: string
  username: string
  coins: number
  role: string
  isBot: boolean
}

export function OwnerPanel({ onToast, refreshKey, onMarqueeSaved }: Props) {
  const [marquee, setMarquee] = useState('')
  const [users, setUsers] = useState<ManageableUser[]>([])
  const [busy, setBusy] = useState(false)
  const [savingMarquee, setSavingMarquee] = useState(false)

  const load = useCallback(async () => {
    try {
      const [resCfg, resOv] = await Promise.all([fetch('/api/config'), fetch('/api/admin/overview')])
      if (resCfg.ok) {
        const d = await resCfg.json()
        setMarquee(d.marquee ?? '')
      }
      if (resOv.ok) {
        const d = await resOv.json()
        setUsers(d.users ?? [])
      }
    } catch {
      /* abaikan */
    }
  }, [])

  useEffect(() => {
    load()
  }, [load, refreshKey])

  async function saveMarquee() {
    setSavingMarquee(true)
    try {
      const res = await fetch('/api/owner/announcement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: marquee }),
      })
      const d = await res.json()
      if (!res.ok) {
        onToast('Gagal', d.error ?? 'Terjadi kesalahan.', true)
        return
      }
      onMarqueeSaved(d.marquee ?? marquee)
      onToast('Berhasil', 'Pengumuman sudah tayang di header.')
    } catch {
      onToast('Gagal', 'Tidak bisa terhubung ke server.', true)
    } finally {
      setSavingMarquee(false)
    }
  }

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
        return
      }
      onToast('Berhasil', okMsg)
      await load()
    } catch {
      onToast('Gagal', 'Tidak bisa terhubung ke server.', true)
    } finally {
      setBusy(false)
    }
  }

  const manageables = users.filter((u) => u.role !== 'OWNER')

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-xl border border-amber-500/50 bg-amber-950/30 p-4">
        <Crown className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden />
        <div>
          <p className="font-black tracking-wide text-amber-300">PANEL OWNER</p>
          <p className="text-xs text-amber-200/70">
            Kekuasaan tertinggi di kasino mainan ini. Semua koin tetap virtual, ya.
          </p>
        </div>
      </div>

      {/* Pengumuman */}
      <div className="rounded-2xl border border-amber-500/25 bg-[#0b1a10]/90 p-5">
        <h3 className="mb-1 flex items-center gap-2 text-lg font-black tracking-widest text-amber-400">
          <Megaphone className="h-5 w-5" aria-hidden /> PENGUMUMAN BERJALAN
        </h3>
        <p className="mb-3 text-xs text-amber-200/50">Teks ini tampil berjalan di header untuk semua pengunjung.</p>
        <Textarea
          value={marquee}
          onChange={(e) => setMarquee(e.target.value)}
          rows={3}
          className="border-amber-500/30 bg-black/40 text-amber-50 placeholder:text-amber-100/30"
        />
        <Button
          onClick={saveMarquee}
          disabled={savingMarquee || !marquee.trim()}
          className="mt-3 bg-gradient-to-b from-amber-300 to-amber-500 font-black text-black hover:from-amber-200"
        >
          {savingMarquee ? 'Menyimpan...' : 'TAYANGKAN'}
        </Button>
      </div>

      {/* Kelola bandar */}
      <div className="rounded-2xl border border-amber-500/25 bg-[#0b1a10]/90 p-5">
        <h3 className="mb-1 text-lg font-black tracking-widest text-amber-400">JABATAN BANDAR</h3>
        <p className="mb-4 text-xs text-amber-200/50">Angkat pemain jadi bandar, atau turunkan kalau dia terlalu jujur.</p>
        <div className="max-h-72 space-y-2 overflow-y-auto scrollbar-thin pr-1">
          {manageables.length === 0 && (
            <p className="py-4 text-center text-sm text-amber-200/40">Belum ada yang bisa diatur.</p>
          )}
          {manageables.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/15 bg-black/40 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate font-bold text-amber-100">
                  {u.username}
                  {u.role === 'ADMIN' && (
                    <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-bold text-red-300">BANDAR</span>
                  )}
                  {u.isBot && <span className="rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-200/50">BOT</span>}
                </p>
                <p className="text-xs text-amber-300/70">{fmt(u.coins)} koin</p>
              </div>
              {u.role === 'ADMIN' ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => post('/api/owner/role', { userId: u.id, role: 'PLAYER' }, `${u.username} diturunkan jadi pemain biasa.`)}
                  className="border-red-500/40 text-red-300 hover:bg-red-500/10"
                >
                  Turunkan
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => post('/api/owner/role', { userId: u.id, role: 'ADMIN' }, `${u.username} naik jabatan jadi bandar!`)}
                  className="border-amber-500/40 text-amber-200 hover:bg-amber-500/10"
                >
                  Jadikan Bandar
                </Button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Reset saldo */}
      <div className="rounded-2xl border border-red-500/30 bg-red-950/20 p-5">
        <h3 className="mb-1 flex items-center gap-2 text-lg font-black tracking-widest text-red-300">
          <RefreshCcw className="h-5 w-5" aria-hidden /> RESET SALDO PEMAIN
        </h3>
        <p className="mb-4 text-xs text-red-200/60">
          Kembalikan saldo semua pemain asli ke 10.000 koin. Bot tidak terpengaruh. Cocok dipakai kalau semua orang bangkrut dan mulai merenung.
        </p>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" disabled={busy} className="border-red-500/50 text-red-300 hover:bg-red-500/10">
              RESET SEMUA PEMAIN
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent className="border-red-500/30 bg-[#0b1a10] text-amber-50">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-red-300">Yakin reset semua saldo?</AlertDialogTitle>
              <AlertDialogDescription className="text-amber-200/70">
                Semua pemain asli akan kembali punya 10.000 koin. Riwayat putaran tidak dihapus.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="border-amber-500/40 text-amber-200">Batal</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => post('/api/owner/reset', {}, 'Semua saldo pemain direset ke 10.000 koin.')}
                className="bg-red-600 font-bold text-white hover:bg-red-500"
              >
                Ya, reset
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  )
}
