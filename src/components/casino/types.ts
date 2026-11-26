export interface SafeUser {
  id: string
  username: string
  role: 'OWNER' | 'ADMIN' | 'PLAYER'
  coins: number
  banned: boolean
  isBot: boolean
}

export interface PlayResponse {
  result: {
    reels?: string[]
    label: string
    d1?: number
    d2?: number
    sum?: number
    landed?: string
    choice?: string
  }
  rigged: boolean
  bet: number
  payout: number
  net: number
  user: SafeUser
}

export interface RoundRow {
  id: string
  username: string
  game: string
  bet: number
  payout: number
  detail: string
  rigged: boolean
  createdAt: string
}

export interface AdminUserRow {
  id: string
  username: string
  coins: number
  banned: boolean
  isBot: boolean
  role: string
  createdAt: string
}

export interface OverviewResponse {
  users: AdminUserRow[]
  rounds: RoundRow[]
  rig: { mode: string; targetGame: string; targetUser: string }
  playerCount: number
}

export const fmt = (n: number) => new Intl.NumberFormat('id-ID').format(n)

export const GAME_NAMES: Record<string, string> = {
  SLOT: 'Slot Mesin',
  DADU: 'Dadu Bandar',
  ROULETTE: 'Roulette Kilat',
}
