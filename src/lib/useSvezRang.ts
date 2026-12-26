import { useAuth } from '../contexts/AuthContext'

/**
 * Ali mora uporabnik dobiti svežo rang lestvico, mimo predpomnilnika: kdor lahko
 * vpisuje podatke, ki štejejo za rang, mora svojo spremembo videti takoj.
 * Navadnim igralcem in obiskovalcem predpomnilnik ostane.
 */
export function useSvezRang(): boolean {
  const { profile, isAdmin, isLeagueAdmin, isClubAdmin, isTournamentJudge } = useAuth()
  return isAdmin || isLeagueAdmin || isClubAdmin || isTournamentJudge || profile?.role === 'judge'
}
