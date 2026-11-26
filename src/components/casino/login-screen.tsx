'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ShieldAlert } from 'lucide-react'

interface Props {
  onSuccess: () => void
}

export function LoginScreen({ onSuccess }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(mode: 'login' | 'register', e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    const form = new FormData(e.currentTarget)
    const username = String(form.get('username') ?? '')
    const password = String(form.get('password') ?? '')
    setBusy(true)
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? 'Terjadi kesalahan.')
        return
      }
      onSuccess()
    } catch {
      setError('Gagal terhubung ke server.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        {/* Logo */}
        <div className="text-center">
          <div className="mb-1 bg-gradient-to-b from-[#ffe9a8] via-[#f5b53b] to-[#c98a1e] bg-clip-text text-4xl font-black tracking-[0.2em] text-transparent drop-shadow-[0_2px_18px_rgba(245,181,59,0.35)] sm:text-5xl">
            KASINO JUNA
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.35em] text-amber-200/60">
            Bandar Pura-Pura · Koin Virtual
          </p>
        </div>

        {/* Kartu login */}
        <div className="rounded-2xl border border-amber-500/25 bg-[#0b1a10]/95 p-6 shadow-[0_20px_60px_rgba(0,0,0,0.6)]">
          <Tabs defaultValue="login">
            <TabsList className="grid w-full grid-cols-2 bg-black/50">
              <TabsTrigger value="login" className="text-amber-200 data-[state=active]:bg-amber-500 data-[state=active]:text-black">
                Masuk
              </TabsTrigger>
              <TabsTrigger value="register" className="text-amber-200 data-[state=active]:bg-amber-500 data-[state=active]:text-black">
                Daftar Pemain
              </TabsTrigger>
            </TabsList>

            <TabsContent value="login">
              <form className="mt-2 space-y-4" onSubmit={(e) => submit('login', e)}>
                <div className="space-y-1.5">
                  <Label htmlFor="l-username" className="text-amber-200/80">Username</Label>
                  <Input id="l-username" name="username" required autoComplete="username" className="border-amber-500/30 bg-black/40 text-amber-50 placeholder:text-amber-100/30" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="l-password" className="text-amber-200/80">Password</Label>
                  <Input id="l-password" name="password" type="password" required autoComplete="current-password" className="border-amber-500/30 bg-black/40 text-amber-50 placeholder:text-amber-100/30" />
                </div>
                {error && <p className="text-sm font-medium text-red-400">{error}</p>}
                <Button type="submit" disabled={busy} className="w-full min-h-[48px] bg-gradient-to-b from-amber-300 to-amber-500 text-base font-black text-black hover:from-amber-200 hover:to-amber-400">
                  {busy ? 'Memeriksa...' : 'MASUK MEJA'}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="register">
              <form className="mt-2 space-y-4" onSubmit={(e) => submit('register', e)}>
                <div className="space-y-1.5">
                  <Label htmlFor="r-username" className="text-amber-200/80">Username</Label>
                  <Input id="r-username" name="username" required className="border-amber-500/30 bg-black/40 text-amber-50 placeholder:text-amber-100/30" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="r-password" className="text-amber-200/80">Password</Label>
                  <Input id="r-password" name="password" type="password" required className="border-amber-500/30 bg-black/40 text-amber-50 placeholder:text-amber-100/30" />
                </div>
                {error && <p className="text-sm font-medium text-red-400">{error}</p>}
                <Button type="submit" disabled={busy} className="w-full min-h-[48px] bg-gradient-to-b from-amber-300 to-amber-500 text-base font-black text-black hover:from-amber-200 hover:to-amber-400">
                  {busy ? 'Mendaftarkan...' : 'DAFTAR + 10.000 KOIN GRATIS'}
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        </div>

        {/* Disclaimer */}
        <div className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-950/30 p-4">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-400" aria-hidden />
          <p className="text-xs leading-relaxed text-red-200/90">
            <span className="font-bold">PERINGATAN KERAS:</span> situs ini 100% mainan dan lelucon.
            Tidak ada uang asli, tidak ada deposit, tidak ada penarikan, tidak ada hadiah.
            Semua koin di sini virtual dan tidak bisa dijadikan uang sungguhan dalam bentuk apa pun.
          </p>
        </div>
      </div>
    </div>
  )
}
