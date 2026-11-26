import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser } from '@/lib/auth'

/** Owner mengangkat pemain jadi bandar (ADMIN) atau menurunkannya lagi. */
export async function POST(req: NextRequest) {
  const me = await getSessionUser()
  if (!me || me.role !== 'OWNER') {
    return NextResponse.json({ error: 'Khusus owner.' }, { status: 403 })
  }
  const { userId, role } = await req.json()
  const r = String(role)
  if (!['PLAYER', 'ADMIN'].includes(r)) {
    return NextResponse.json({ error: 'Role tidak valid.' }, { status: 400 })
  }
  const target = await db.user.findUnique({ where: { id: String(userId) } })
  if (!target) return NextResponse.json({ error: 'Pengguna tidak ditemukan.' }, { status: 404 })
  if (target.role === 'OWNER') {
    return NextResponse.json({ error: 'Owner tidak bisa diubah.' }, { status: 403 })
  }
  await db.user.update({ where: { id: target.id }, data: { role: r } })
  return NextResponse.json({ ok: true })
}
