export type ClubLeaderboard = {
  enabled: boolean
  optedIn: boolean
  publicProfile: boolean
  entries: { rank: number; username: string; tier: string; self: boolean }[]
}
