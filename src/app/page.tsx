'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Coins,
  Dice5,
  Gem,
  History as HistoryIcon,
  LogOut,
  EyeOff,
  Trophy,
  ShieldAlert,
} from 'lucide-react'
import { LoginScreen } from '@/components/casino/login-screen'
import { SlotGame } from '@/components/casino/slot-game'
import { DiceGame } from '@/components/casino/dice-game'
import { RouletteGame } from '@/components/casino/roulette-game'
import { Leaderboard } from '@/components/casino/leaderboard'
import { History } from '@/components/casino/history'
import { BandarPanel } from '@/components/casino/bandar-panel'
import { OwnerPanel } from '@/components/casino/owner-panel'
import { fmt, type SafeUser } from '@/components/casino/types'

const FELT_BG =
  'bg-[radial-gradient(ellipse_at_top,#12331d_0%,#0a1d10_45%,#060d08_100%)]'

export default function Home() {
  const [booting, setBooting] = useState(true)
  const [me, setMe] = useState<SafeUser | null>(null)
  const [marquee, setMarquee] = useState('')
  const [tab, setTab] = useState('kasino')
  const [refreshKey, setRefreshKey] = useState(0)

  const loadMe = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me')
      const data = await res.json()
      setMe(data.user ?? null)
      setMarquee(data.marquee ?? '')
    } catch {
      setMe(null)
    } finally {
      setBooting(false)
    }
  }, [])

  useEffect(() => {
    loadMe()
  }, [loadMe])

  const toast = (title: string, desc?: string, destructive?: boolean) => {
    // sederhana: gunakan window event agar ringan, tampil sebagai flash banner
    setFlash({ title, desc, bad: !!destructive, key: Date.now() })
    window.setTimeout(() => setFlash(null), 3500)
  }
  const [flash, setFlash] = useState<{ title: string; desc?: string; bad: boolean; key: number } | null>(null)

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    setMe(null)
    setTab('kasino')
  }

  function onPlayDone() {
    loadMe()
  }

  function onPlayError(msg: string) {
    toast('Gagal', msg, true)
  }

  // ===== Boot =====
  if (booting) {
    return (
      <div className={`flex min-h-screen items-center justify-center ${FELT_BG}`}>
        <div className="text-center">
          <p className="text-3xl font-black tracking-[0.25em] text-amber-400 [text-shadow:0_0_30px_rgba(245,181,59,0.4)]">
            KASINO JUNA
          </p>
          <p className="mt-2 animate-pulse text-sm text-amber-200/60">Membuka pintu meja...</p>
        </div>
      </div>
    )
  }

  // ===== Belum login =====
  if (!me) {
    return (
      <div className={`min-h-screen ${FELT_BG}`}>
        <LoginScreen onSuccess={loadMe} />
        <footer className="mt-auto pb-6 text-center">
          <p className="px-4 text-[11px] text-amber-200/40">
            KASINO JUNA - mode mainan. Tidak ada uang asli di sini. Koin tidak bernilai dan tidak bisa diperjualbelikan.
          </p>
        </footer>
      </div>
    )
  }

  const isAdmin = me.role === 'ADMIN' || me.role === 'OWNER'
  const isOwner = me.role === 'OWNER'

  // ===== Sudah login =====
  return (
    <div className={`flex min-h-screen flex-col ${FELT_BG} text-amber-50`}>
      {/* Flash toast */}
      {flash && (
        <div
          key={flash.key}
          className={`fixed left-1/2 top-4 z-50 w-[90%] max-w-sm -translate-x-1/2 rounded-xl border p-3 shadow-2xl ${
            flash.bad
              ? 'border-red-500/50 bg-red-950/95 text-red-200'
              : 'border-amber-500/50 bg-[#0b1a10]/95 text-amber-100'
          }`}
          role="status"
        >
          <p className="font-bold">{flash.title}</p>
          {flash.desc && <p className="mt-0.5 text-sm opacity-80">{flash.desc}</p>}
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-amber-500/25 bg-[#08120a]/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <div className="flex items-baseline gap-2">
            <span className="bg-gradient-to-b from-[#ffe9a8] via-[#f5b53b] to-[#c98a1e] bg-clip-text text-xl font-black tracking-[0.15em] text-transparent sm:text-2xl">
              KASINO JUNA
            </span>
            <span className="rounded-full border border-amber-500/40 px-2 py-0.5 text-[10px] font-bold tracking-wider text-amber-300">
              MAINAN
            </span>
          </div>

          <div className="order-3 w-full sm:order-2 sm:w-auto sm:flex-1">
            <div className="overflow-hidden rounded-full border border-amber-500/20 bg-black/40">
              <div className="animate-marquee flex w-max whitespace-nowrap py-1.5 text-xs font-semibold text-amber-300/80">
                <span className="px-4">{marquee || 'SELAMAT DATANG DI KASINO JUNA - CUMA MAINAN'}</span>
                <span className="px-4" aria-hidden>{marquee || 'SELAMAT DATANG DI KASINO JUNA - CUMA MAINAN'}</span>
              </div>
            </div>
          </div>

          <div className="order-2 ml-auto flex items-center gap-2 sm:order-3">
            <div className="flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-black/50 px-3 py-1.5">
              <Coins className="h-4 w-4 text-amber-400" aria-hidden />
              <span className="font-black text-amber-300">{fmt(me.coins)}</span>
            </div>
            <div className="text-right">
              <p className="text-sm font-bold leading-tight text-amber-100">{me.username}</p>
              <p className="text-[10px] font-bold uppercase tracking-wider leading-tight text-amber-400/70">
                {me.role === 'OWNER' ? 'Owner' : me.role === 'ADMIN' ? 'Bandar' : 'Pemain'}
              </p>
            </div>
            <Button
              size="icon"
              variant="outline"
              onClick={logout}
              aria-label="Keluar"
              className="h-9 w-9 border-amber-500/30 text-amber-200 hover:bg-red-500/20 hover:text-red-300"
            >
              <LogOut className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        </div>
      </header>

      {/* Isi */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="mb-5 flex w-full gap-1 overflow-x-auto bg-black/50 p-1 scrollbar-thin sm:flex sm:w-auto">
            <TabsTrigger value="kasino" className="gap-1 text-amber-200 data-[state=active]:bg-amber-500 data-[state=active]:text-black">
              <Gem className="h-4 w-4" aria-hidden /> Kasino
            </TabsTrigger>
            <TabsTrigger value="peringkat" className="gap-1 text-amber-200 data-[state=active]:bg-amber-500 data-[state=active]:text-black">
              <Trophy className="h-4 w-4" aria-hidden /> Peringkat
            </TabsTrigger>
            <TabsTrigger value="riwayat" className="gap-1 text-amber-200 data-[state=active]:bg-amber-500 data-[state=active]:text-black">
              <HistoryIcon className="h-4 w-4" aria-hidden /> Riwayat
            </TabsTrigger>
            {isAdmin && (
              <TabsTrigger value="bandar" className="gap-1 text-amber-200 data-[state=active]:bg-red-600 data-[state=active]:text-white">
                <EyeOff className="h-4 w-4" aria-hidden /> Panel Bandar
              </TabsTrigger>
            )}
            {isOwner && (
              <TabsTrigger value="owner" className="gap-1 text-amber-200 data-[state=active]:bg-amber-500 data-[state=active]:text-black">
                <Coins className="h-4 w-4" aria-hidden /> Owner
              </TabsTrigger>
            )}
          </TabsList>

          <TabsContent value="kasino">
            <div className="grid gap-5 lg:grid-cols-5">
              <div className="min-w-0 lg:col-span-3">
                <Tabs defaultValue="slot" className="min-w-0">
                  <TabsList className="mb-4 grid w-full grid-cols-3 bg-black/50 min-w-0">
                    <TabsTrigger value="slot" className="text-amber-200 data-[state=active]:bg-amber-500 data-[state=active]:text-black">
                      Slot
                    </TabsTrigger>
                    <TabsTrigger value="dadu" className="text-amber-200 data-[state=active]:bg-amber-500 data-[state=active]:text-black">
                      <Dice5 className="mr-1 inline h-4 w-4" aria-hidden /> Dadu
                    </TabsTrigger>
                    <TabsTrigger value="roulette" className="text-amber-200 data-[state=active]:bg-amber-500 data-[state=active]:text-black">
                      Roulette
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent value="slot">
                    <SlotGame coins={me.coins} onDone={onPlayDone} onError={onPlayError} />
                  </TabsContent>
                  <TabsContent value="dadu">
                    <DiceGame coins={me.coins} onDone={onPlayDone} onError={onPlayError} />
                  </TabsContent>
                  <TabsContent value="roulette">
                    <RouletteGame coins={me.coins} onDone={onPlayDone} onError={onPlayError} />
                  </TabsContent>
                </Tabs>
              </div>

              <div className="min-w-0 space-y-5 lg:col-span-2">
                <div className="rounded-2xl border border-amber-500/25 bg-[#0b1a10]/90 p-5">
                  <h3 className="mb-2 font-black tracking-widest text-amber-400">ATURAN MEJA</h3>
                  <ul className="space-y-1.5 text-sm text-amber-100/80">
                    <li>- Taruhan minimal 100 koin, maksimal 100.000 koin.</li>
                    <li>- Koin gratis saat daftar: 10.000. Habis? Ikhlaskan saja, ini mainan.</li>
                    <li>- Angka 7 di meja dadu = hak bandar. Saling thayyung dengan bandar.</li>
                    <li>- Minta koin ke bandar (juna) boleh, minta uang asli = ditertawakan.</li>
                  </ul>
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-500/25 bg-red-950/30 p-3">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden />
                    <p className="text-[11px] leading-relaxed text-red-200/80">
                      Ini situs lelucon. Tidak ada uang asli, deposit, atau hadiah. Semua koin virtual dan tidak bernilai.
                    </p>
                  </div>
                </div>
                <Leaderboard />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="peringkat">
            <Leaderboard />
          </TabsContent>

          <TabsContent value="riwayat">
            <History />
          </TabsContent>

          {isAdmin && (
            <TabsContent value="bandar">
              <BandarPanel onToast={toast} refreshKey={refreshKey} />
            </TabsContent>
          )}

          {isOwner && (
            <TabsContent value="owner">
              <OwnerPanel onToast={toast} refreshKey={refreshKey} onMarqueeSaved={setMarquee} />
            </TabsContent>
          )}
        </Tabs>
      </main>

      {/* Footer selalu nempel di bawah */}
      <footer className="mt-auto border-t border-amber-500/20 bg-black/40 pb-[env(safe-area-inset-bottom)]">
        <p className="mx-auto max-w-5xl px-4 py-4 text-center text-[11px] leading-relaxed text-amber-200/40">
          KASINO JUNA dibuat untuk lelucon antar teman. 100% mainan: tanpa uang asli, tanpa deposit, tanpa penarikan,
          tanpa hadiah. Semua koin bersifat virtual dan tidak dapat dipertukarkan dengan uang sungguhan.
        </p>
      </footer>
    </div>
  )
}
