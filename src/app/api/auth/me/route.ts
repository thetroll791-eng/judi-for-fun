import { NextResponse } from 'next/server'
import { getSessionUser, safeUser } from '@/lib/auth'
import { db } from '@/lib/db'

export async function GET() {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ user: null }, { status: 200 })
  const marquee = await db.setting.findUnique({ where: { key: 'marquee' } })
  return NextResponse.json({ user: safeUser(user), marquee: marquee?.value ?? '' })
}
