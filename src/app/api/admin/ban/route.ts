import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser } from '@/lib/auth'

/** Blokir / buka blokir pemain. */
export async function POST(req: NextRequest) {
  const me = await getSessionUser()
  if (!me || (me.role !== 'ADMIN' && me.role !== 'OWNER')) {
    return NextResponse.json({ error: 'Khusus bandar.' }, { status: 403 })
  }
  const { userId, banned } = await req.json()
  const target = await db.user.findUnique({ where: { id: String(userId) } })
  if (!target) return NextResponse.json({ error: 'Pemain tidak ditemukan.' }, { status: 404 })
  if (target.role === 'OWNER') {
    return NextResponse.json({ error: 'Owner gak bisa diblokir.' }, { status: 403 })
  }
  await db.user.update({ where: { id: target.id }, data: { banned: Boolean(banned) } })
  return NextResponse.json({ ok: true })
}
