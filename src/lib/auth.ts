import { createHash, createHmac, timingSafeEqual } from 'crypto'
import { cookies } from 'next/headers'
import { db } from '@/lib/db'
import type { User } from '@prisma/client'

const SECRET = 'kasino-juna-mainan-2026-lelucon'
const COOKIE_NAME = 'kasino_session'
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000 // 30 hari

export function hashPassword(password: string): string {
  return createHash('sha256').update(SECRET + '::' + password).digest('hex')
}

function sign(userId: string, ts: number): string {
  return createHmac('sha256', SECRET).update(`${userId}.${ts}`).digest('hex')
}

export function createSessionToken(userId: string): string {
  const ts = Date.now()
  return `${userId}.${ts}.${sign(userId, ts)}`
}

function verifySessionToken(token: string): string | null {
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [userId, tsRaw, mac] = parts
  const ts = Number(tsRaw)
  if (!Number.isFinite(ts) || Date.now() - ts > MAX_AGE_MS) return null
  const expected = sign(userId, ts)
  try {
    if (!timingSafeEqual(Buffer.from(mac, 'hex'), Buffer.from(expected, 'hex'))) return null
  } catch {
    return null
  }
  return userId
}

export async function setSessionCookie(userId: string) {
  const store = await cookies()
  store.set(COOKIE_NAME, createSessionToken(userId), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE_MS / 1000,
  })
}

export async function clearSessionCookie() {
  const store = await cookies()
  store.set(COOKIE_NAME, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 })
}

/** Ambil user yang sedang login dari cookie session. null kalau tidak valid. */
export async function getSessionUser(): Promise<User | null> {
  const store = await cookies()
  const token = store.get(COOKIE_NAME)?.value
  if (!token) return null
  const userId = verifySessionToken(token)
  if (!userId) return null
  const user = await db.user.findUnique({ where: { id: userId } })
  if (!user || user.banned) return null
  return user
}

/** Bungkus respons API dengan data user yang aman untuk dikirim ke klien. */
export function safeUser(user: User) {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    coins: user.coins,
    banned: user.banned,
    isBot: user.isBot,
  }
}

export type SafeUser = ReturnType<typeof safeUser>
