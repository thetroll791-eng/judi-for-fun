import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser, safeUser } from '@/lib/auth'
import { playGame, MIN_BET, MAX_BET, type GameName, type RigMode } from '@/lib/games'

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: 'Login dulu dong.' }, { status: 401 })

    const body = await req.json()
    const game = String(body.game ?? '') as GameName
    const bet = Math.floor(Number(body.bet))
    const choice = body.choice ? String(body.choice) : undefined

    if (!['SLOT', 'DADU', 'ROULETTE'].includes(game)) {
      return NextResponse.json({ error: 'Permainan tidak dikenal.' }, { status: 400 })
    }
    if (!Number.isFinite(bet) || bet < MIN_BET) {
      return NextResponse.json({ error: `Taruhan minimal ${MIN_BET} koin.` }, { status: 400 })
    }
    if (bet > MAX_BET) {
      return NextResponse.json({ error: `Taruhan maksimal ${MAX_BET} koin.` }, { status: 400 })
    }
    if (bet > user.coins) {
      return NextResponse.json({ error: 'Koin tidak cukup. Mampir ke panel bandar minta rezeki... eh, nanti diblokir.' }, { status: 400 })
    }

    // baca panel rahasia bandar
    const rig = await db.rigConfig.findUnique({ where: { id: 'rig' } })
    let rigMode: RigMode = 'NORMAL'
    let rigged = false
    if (rig && rig.mode !== 'NORMAL') {
      const gameMatch = rig.targetGame === 'ALL' || rig.targetGame === game
      const userMatch = rig.targetUser === '' || rig.targetUser === user.username
      if (gameMatch && userMatch) {
        rigMode = rig.mode as RigMode
        rigged = true
      }
    }

    const result = playGame({ game, bet, choice }, rigMode)
    const payoutCoins = result.payout * bet // payout = multiplier dari lib, dikali taruhan

    const [updated] = await db.$transaction([
      db.user.update({
        where: { id: user.id },
        data: { coins: { decrement: bet } },
      }),
      db.gameRound.create({
        data: {
          userId: user.id,
          game,
          bet,
          payout: payoutCoins,
          detail: JSON.stringify(result.detail),
          rigged,
        },
      }),
      db.transaction.create({
        data: { userId: user.id, type: 'BET', amount: -bet, note: `Taruhan ${game}` },
      }),
    ])

    if (payoutCoins > 0) {
      const after = await db.user.update({
        where: { id: user.id },
        data: { coins: { increment: payoutCoins } },
      })
      await db.transaction.create({
        data: { userId: user.id, type: 'WIN', amount: payoutCoins, note: `Menang ${game}` },
      })
      return NextResponse.json({
        result: result.detail,
        rigged: result.rigged,
        bet,
        payout: payoutCoins,
        net: payoutCoins - bet,
        user: safeUser(after),
      })
    }

    return NextResponse.json({
      result: result.detail,
      rigged: result.rigged,
      bet,
      payout: 0,
      net: -bet,
      user: safeUser(updated),
    })
  } catch (e) {
    console.error(e)
    return NextResponse.json({ error: 'Server meja sedang kerr. Coba lagi.' }, { status: 500 })
  }
}
