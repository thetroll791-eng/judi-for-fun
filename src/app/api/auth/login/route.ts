import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { hashPassword, setSessionCookie, safeUser } from '@/lib/auth'

export async function POST(req: NextRequest) {
  try {
    const { username, password } = await req.json()
    if (!username || !password) {
      return NextResponse.json({ error: 'Username dan password wajib diisi.' }, { status: 400 })
    }
    const user = await db.user.findUnique({ where: { username: String(username).trim() } })
    if (!user || user.password !== hashPassword(String(password))) {
      return NextResponse.json({ error: 'Username atau password salah.' }, { status: 401 })
    }
    if (user.banned) {
      return NextResponse.json({ error: 'Akunmu diblokir oleh bandar. Hubungi juna untuk berdamai.' }, { status: 403 })
    }
    await setSessionCookie(user.id)
    return NextResponse.json({ user: safeUser(user) })
  } catch {
    return NextResponse.json({ error: 'Login gagal, coba lagi.' }, { status: 500 })
  }
}
