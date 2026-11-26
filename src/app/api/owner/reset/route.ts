import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser } from '@/lib/auth'

const START = 10000

/** Owner me-reset saldo semua pemain asli (bukan bot) ke 10.000 koin. */
export async function POST() {
  const me = await getSessionUser()
  if (!me || me.role !== 'OWNER') {
    return NextResponse.json({ error: 'Khusus owner.' }, { status: 403 })
  }
  const players = await db.user.findMany({ where: { role: 'PLAYER', isBot: false } })
  for (const p of players) {
    await db.user.update({ where: { id: p.id }, data: { coins: START } })
    await db.transaction.create({
      data: { userId: p.id, type: 'RESET', amount: START - p.coins, note: `Reset saldo oleh ${me.username}` },
    })
  }
  return NextResponse.json({ ok: true, count: players.length })
}
