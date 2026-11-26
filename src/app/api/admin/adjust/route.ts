import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser } from '@/lib/auth'

/** Bandar/owner menambah atau mengurangi koin pemain (virtual, tentu saja). */
export async function POST(req: NextRequest) {
  const me = await getSessionUser()
  if (!me || (me.role !== 'ADMIN' && me.role !== 'OWNER')) {
    return NextResponse.json({ error: 'Khusus bandar.' }, { status: 403 })
  }
  const { userId, amount, note } = await req.json()
  const amt = Math.floor(Number(amount))
  if (!userId || !Number.isFinite(amt) || amt === 0) {
    return NextResponse.json({ error: 'Jumlah koin harus bukan nol.' }, { status: 400 })
  }
  const target = await db.user.findUnique({ where: { id: String(userId) } })
  if (!target) return NextResponse.json({ error: 'Pemain tidak ditemukan.' }, { status: 404 })
  if (target.role === 'OWNER') {
    return NextResponse.json({ error: 'Duit owner gak boleh disentuh.' }, { status: 403 })
  }
  const newCoins = Math.max(0, target.coins + amt)
  const updated = await db.user.update({ where: { id: target.id }, data: { coins: newCoins } })
  await db.transaction.create({
    data: {
      userId: target.id,
      type: 'ADJUST',
      amount: newCoins - target.coins,
      note: String(note ?? '').slice(0, 100) || `Diatur oleh ${me.username}`,
    },
  })
  return NextResponse.json({ ok: true, user: { id: updated.id, username: updated.username, coins: updated.coins } })
}
