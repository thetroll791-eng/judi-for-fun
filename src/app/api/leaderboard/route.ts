import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET() {
  const players = await db.user.findMany({
    where: { banned: false },
    orderBy: [{ coins: 'desc' }, { createdAt: 'asc' }],
    take: 10,
    select: { id: true, username: true, coins: true, role: true, isBot: true },
  })
  return NextResponse.json({ players })
}
