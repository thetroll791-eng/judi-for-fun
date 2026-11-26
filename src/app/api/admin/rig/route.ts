import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser } from '@/lib/auth'

/** Atur mode rahasia bandar: NORMAL / FORCE_WIN / FORCE_LOSE. */
export async function POST(req: NextRequest) {
  const me = await getSessionUser()
  if (!me || (me.role !== 'ADMIN' && me.role !== 'OWNER')) {
    return NextResponse.json({ error: 'Khusus bandar.' }, { status: 403 })
  }
  const { mode, targetGame, targetUser } = await req.json()
  const m = String(mode ?? 'NORMAL')
  if (!['NORMAL', 'FORCE_WIN', 'FORCE_LOSE'].includes(m)) {
    return NextResponse.json({ error: 'Mode tidak dikenal.' }, { status: 400 })
  }
  const tg = ['ALL', 'SLOT', 'DADU', 'ROULETTE'].includes(String(targetGame)) ? String(targetGame) : 'ALL'
  const tu = String(targetUser ?? '').trim()
  await db.rigConfig.upsert({
    where: { id: 'rig' },
    update: { mode: m, targetGame: tg, targetUser: tu, updatedBy: me.username, updatedAt: new Date() },
    create: { id: 'rig', mode: m, targetGame: tg, targetUser: tu, updatedBy: me.username },
  })
  return NextResponse.json({ ok: true, rig: { mode: m, targetGame: tg, targetUser: tu } })
}
