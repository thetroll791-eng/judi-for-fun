import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser } from '@/lib/auth'

/** Owner mengubah teks pengumuman berjalan di header situs. */
export async function POST(req: NextRequest) {
  const me = await getSessionUser()
  if (!me || me.role !== 'OWNER') {
    return NextResponse.json({ error: 'Khusus owner.' }, { status: 403 })
  }
  const { text } = await req.json()
  const value = String(text ?? '').slice(0, 300).trim()
  if (!value) return NextResponse.json({ error: 'Teks tidak boleh kosong.' }, { status: 400 })
  await db.setting.upsert({
    where: { key: 'marquee' },
    update: { value },
    create: { key: 'marquee', value },
  })
  return NextResponse.json({ ok: true, marquee: value })
}
