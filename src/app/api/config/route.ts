import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET() {
  const marquee = await db.setting.findUnique({ where: { key: 'marquee' } })
  return NextResponse.json({ marquee: marquee?.value ?? '' })
}
