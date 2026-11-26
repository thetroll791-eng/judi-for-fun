import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser } from '@/lib/auth'
import { hashPassword } from '@/lib/auth'

/**
 * Bot pemain: biar leaderboard kelihatan ramai (cuma karakter hiasan buat lelucon).
 * add    : { action: 'add', name }
 * remove : { action: 'remove', userId }
 */
export async function POST(req: NextRequest) {
  const me = await getSessionUser()
  if (!me || (me.role !== 'ADMIN' && me.role !== 'OWNER')) {
    return NextResponse.json({ error: 'Khusus bandar.' }, { status: 403 })
  }
  const { action, name, userId } = await req.json()

  if (action === 'add') {
    const clean = String(name ?? '').trim()
    if (clean.length < 3 || clean.length > 20 || !/^[a-zA-Z0-9_]+$/.test(clean)) {
      return NextResponse.json({ error: 'Nama bot 3-20 karakter, huruf/angka/underscore.' }, { status: 400 })
    }
    const exists = await db.user.findUnique({ where: { username: clean } })
    if (exists) return NextResponse.json({ error: 'Nama sudah dipakai.' }, { status: 409 })
    const coins = 5000 + Math.floor(Math.random() * 50000)
    const bot = await db.user.create({
      data: {
        username: clean,
        password: hashPassword('bot-' + Date.now() + Math.random()),
        role: 'PLAYER',
        isBot: true,
        coins,
      },
    })
    return NextResponse.json({ ok: true, bot: { id: bot.id, username: bot.username, coins: bot.coins } })
  }

  if (action === 'remove') {
    const target = await db.user.findUnique({ where: { id: String(userId) } })
    if (!target || !target.isBot) {
      return NextResponse.json({ error: 'Bot tidak ditemukan.' }, { status: 404 })
    }
    await db.user.delete({ where: { id: target.id } })
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: 'Aksi tidak dikenal.' }, { status: 400 })
}
