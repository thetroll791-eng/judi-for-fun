import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { hashPassword, setSessionCookie, safeUser } from '@/lib/auth'

const BONUS = 10000

export async function POST(req: NextRequest) {
  try {
    const { username, password } = await req.json()
    const name = String(username ?? '').trim()
    if (name.length < 3 || name.length > 20 || !/^[a-zA-Z0-9_]+$/.test(name)) {
      return NextResponse.json(
        { error: 'Username 3-20 karakter, huruf/angka/underscore saja.' },
        { status: 400 }
      )
    }
    if (String(password ?? '').length < 4) {
      return NextResponse.json({ error: 'Password minimal 4 karakter.' }, { status: 400 })
    }
    const exists = await db.user.findUnique({ where: { username: name } })
    if (exists) {
      return NextResponse.json({ error: 'Username sudah dipakai. Pilih yang lain.' }, { status: 409 })
    }
    const user = await db.user.create({
      data: {
        username: name,
        password: hashPassword(String(password)),
        role: 'PLAYER',
        coins: BONUS,
      },
    })
    await db.transaction.create({
      data: { userId: user.id, type: 'BONUS', amount: BONUS, note: 'Bonus pemain baru' },
    })
    await setSessionCookie(user.id)
    return NextResponse.json({ user: safeUser(user) })
  } catch {
    return NextResponse.json({ error: 'Daftar gagal, coba lagi.' }, { status: 500 })
  }
}
