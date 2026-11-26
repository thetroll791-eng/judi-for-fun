import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser } from '@/lib/auth'

/** Data lengkap untuk Panel Bandar (ADMIN) & Panel Owner. */
export async function GET() {
  const me = await getSessionUser()
  if (!me || (me.role !== 'ADMIN' && me.role !== 'OWNER')) {
    return NextResponse.json({ error: 'Ini meja khusus bandar. Bukan urusanmu.' }, { status: 403 })
  }

  const [users, rounds, rig, playerCount] = await Promise.all([
    db.user.findMany({
      where: { role: 'PLAYER' },
      orderBy: [{ isBot: 'asc' }, { coins: 'desc' }],
      select: { id: true, username: true, coins: true, banned: true, isBot: true, role: true, createdAt: true },
    }),
    db.gameRound.findMany({
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: { user: { select: { username: true } } },
    }),
    db.rigConfig.findUnique({ where: { id: 'rig' } }),
    db.user.count({ where: { role: 'PLAYER', isBot: false } }),
  ])

  return NextResponse.json({
    users,
    rounds: rounds.map((r) => ({
      id: r.id,
      username: r.user.username,
      game: r.game,
      bet: r.bet,
      payout: r.payout,
      detail: r.detail,
      rigged: r.rigged,
      createdAt: r.createdAt,
    })),
    rig: rig ?? { mode: 'NORMAL', targetGame: 'ALL', targetUser: '' },
    playerCount,
  })
}
