import { describe, test, expect, vi, beforeEach } from 'vitest'

/** Lažni odjemalec, ki se obnaša kot PostgREST: nikoli ne vrne več kot 1.000 vrstic. */
const tabele: Record<string, any[]> = {}
let zahteve = 0

class Poizvedba {
  private filtri: ((r: any) => boolean)[] = []
  private obseg: [number, number] | null = null
  constructor(private tabela: string) {}
  select() { return this }
  eq(c: string, v: unknown) { this.filtri.push(r => r[c] === v); return this }
  neq(c: string, v: unknown) { this.filtri.push(r => r[c] !== v); return this }
  in(c: string, v: unknown[]) { const s = new Set(v); this.filtri.push(r => s.has(r[c])); return this }
  gte(c: string, v: string) { this.filtri.push(r => r[c] != null && r[c] >= v); return this }
  lte(c: string, v: string) { this.filtri.push(r => r[c] != null && r[c] <= v); return this }
  not() { return this }
  order() { return this }
  range(od: number, doVkljucno: number) { this.obseg = [od, doVkljucno]; return this }
  then(res: (v: { data: any[]; error: null }) => unknown, rej?: (e: unknown) => unknown) {
    zahteve++
    const vse = (tabele[this.tabela] ?? []).filter(r => this.filtri.every(f => f(r)))
    const od = this.obseg?.[0] ?? 0
    const konec = this.obseg ? this.obseg[1] + 1 : od + 1000
    return Promise.resolve({ data: vse.slice(od, Math.min(konec, od + 1000)), error: null }).then(res, rej)
  }
}

vi.mock('../supabase', () => ({ supabase: { from: (t: string) => new Poizvedba(t) } }))

const { computeRangLestvica, computePlayerSeasonStats } = await import('./rangLestvica')

const uuid = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`
const [IGRALEC_A, IGRALEC_B] = [uuid(1), uuid(2)]
const pred = (dni: number) => new Date(Date.now() - dni * 86_400_000).toISOString().slice(0, 10)
const STEVILO_TEKEM = 1100

beforeEach(() => {
  zahteve = 0
  const sezona = {
    id: 's1', name: 'Liga', tier: 'obz', category: 'men', year: new Date().getFullYear(),
    status: 'active', format: 'flat', win_points: 2, draw_points: 1, loss_points: 0, rounds_count: 99,
  }
  const tekme = Array.from({ length: STEVILO_TEKEM }, (_, i) => ({
    id: uuid(10_000 + i), season_id: 's1', round_number: 1, home_team_id: 'h', away_team_id: 'a',
    home_score: 4, away_score: 0, status: 'completed', scheduled_date: pred(i % 300),
  }))
  Object.assign(tabele, {
    league_seasons: [sezona],
    league_fixtures: tekme,
    league_teams: [{ season_id: 's1', club_name: 'Klub', league_team_players: [{ player_id: IGRALEC_A }, { player_id: IGRALEC_B }] }],
    league_season_disciplines: [{ id: 'd', season_id: 's1', discipline_type: 'posamezno' }],
    league_match_results: tekme.map(t => ({
      fixture_id: t.id,
      discipline_results: [{ discipline_id: 'd', home_players: [IGRALEC_A], away_players: [IGRALEC_B], home_match_points: 2, away_match_points: 0, home_score: 13, away_score: 5 }],
    })),
    league_team_players: [{ player_id: IGRALEC_A, league_teams: { season: sezona } }],
    users: [{ id: IGRALEC_A, full_name: 'A', gender: 'M', club: 'Klub' }, { id: IGRALEC_B, full_name: 'B', gender: 'M', club: 'Klub' }],
  })
})

describe('rang lestvica bere v nekaj združenih, straničenih poizvedbah', () => {
  test(`${STEVILO_TEKEM} tekem: nobena se ne izgubi pri meji 1.000 vrstic`, async () => {
    const { byCategory } = await computeRangLestvica({ sveze: true })
    const a = byCategory.men.find(r => r.playerId === IGRALEC_A)!
    expect(a.totalPlayed).toBe(STEVILO_TEKEM)
    expect(a.totalMatchPointsFor).toBe(2 * STEVILO_TEKEM)
    expect(zahteve, 'po zahtevi na sezono ali tekmo smo spet pri N+1').toBeLessThan(20)
  })

  test('kartica igralca šteje vse tekme sezone', async () => {
    const sezone = await computePlayerSeasonStats(IGRALEC_A)
    expect(sezone).toHaveLength(1)
    expect(sezone[0].played).toBe(STEVILO_TEKEM)
    expect(zahteve).toBeLessThan(10)
  })
})
