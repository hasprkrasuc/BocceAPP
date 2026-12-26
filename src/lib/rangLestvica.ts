/**
 * RANG LESTVICA — izračun (liga + pokal + državna prvenstva).
 *
 * Ločeno po kategoriji: Moški, Ženske, U18, U14. Vsaka lestvica šteje le
 * sezone/prvenstva svoje kategorije.
 *
 * Okno: ENOTNO 365-dnevno drseče okno za VSE (lige, pokal in DP, vse
 * kategorije) — štejejo le rezultati iz zadnjih 365 dni.
 * Pri državnih prvenstvih poleg okna velja še: od izdaj istega prvenstva
 * (ista kategorija, ista disciplina) šteje samo najnovejša z vpisanimi izidi
 * (engines/dpSerije.ts). Uvrstitve se preberejo iz ročnega končnega vrstnega
 * reda (`final_rank`), pri prvenstvih, odigranih v aplikaciji, pa izpeljejo iz
 * mreže (engines/tournamentPlacement.ts).
 *
 * Liga rang:  rang = utežene match točke × ligaKoef × % uspešnosti
 * Pokal BZS šteje kot »liga« s koeficientom 1 (LIGA_KOEF.pokal).
 * Dvojna registracija: za ligaški rang šteje LE liga z največ rang točkami
 * (ne vsota obeh lig); pokal šteje vedno poleg tega.
 * DP točke:   1. m. 16 · 2. m. 10 · 3. m. 8 · 4. m. 7 · 5.–8. m. 3 · 9.–16. m. 1
 * Uvrstitev ekipe (Super liga in Pokal BZS): vsak igralec ekipe dobi točke po
 * končnem mestu — Super liga 16/10/7/7, pokal polovico. Ročno vnesena
 * uvrstitev (`league_teams.final_rank`) prepiše izračunano.
 * Zunanje točke: priznani nastopi zunaj domačih tekmovanj (npr. Serie A),
 * vpisani v `rang_zunanje_tocke`; štejejo, dokler je njihov sidrni datum v
 * oknu (engines/rangZunanje.ts).
 * Skupni rang = ligaRang + dpPts + uvrstitevPts + zunanjePts
 */

import { supabase } from '../supabase'
import { fetchAllRows } from './fetchAllRows'
import { predpomni } from './predpomnilnik'
import { aggregatePlayerStats, calculateRang, stripReserve } from '../engines/leagueStats'
import { placementPoints, placementLabel } from './dpPlacement'
import { calculateStandings } from '../engines/league'
import { koncneUvrstitvePokala, imaTekmoZaTretje, type PokalIzid } from '../engines/pokal'
import { veljavneIzdaje } from '../engines/dpSerije'
import { steVRangSistem, FORMATI_BREZ_RANGA } from '../engines/rangSistem'
import { zunanjeTockeVOknu } from '../engines/rangZunanje'
import { tournamentPlayerPoints } from '../engines/tournamentPlacement'
import {
  RANG_KATEGORIJE, rangKategorijaPrvenstva, kategorijaPoSpolu, type RangKategorija,
} from '../engines/rangNosilci'
import {
  koncnaUvrstitevLige, tockeUvrstitveSuperLiga, tockeUvrstitvePokal, tockeEkipeIgralcem,
  steUvrstitveEkip,
} from '../engines/ekipneUvrstitve'
import type {
  LeagueFixture, LeagueMatchResult, LeagueMatchDisciplineResult, LeagueSeasonDiscipline,
  LeagueTeam,
} from '../types'

export const TIER_LABELS: Record<string, string> = {
  super_liga:     'Super liga',
  '1_liga':       '1. liga',
  '2_liga_zahod': '2. liga zahod',
  '2_liga_vzhod': '2. liga vzhod',
  obz:            'Območna liga',
  pokal:          'Pokal BZS',
}

/** Kategorije rang lestvic. */
// Seznam kategorij je v engines/rangNosilci: isti seznam in ista preslikava
// kategorije prvenstva morata veljati tudi v nosilnem žrebu, sicer žreb
// kategorijo, ki jo lestvica pozna, spet vidi kot »nič« (Mix, mladinke, U14).
export type RangCategory = RangKategorija
export const RANG_CATEGORIES: RangCategory[] = [...RANG_KATEGORIJE]
export const RANG_CATEGORY_LABELS: Record<RangCategory, string> = {
  men: 'Moški', women: 'Ženske', u18: 'Mladinci', u18_women: 'Mladinke', u14: 'U14',
}

/** Preslika kategorijo sezone/prvenstva na rang kategorijo (ali null, če ne sodi v eno od kategorij). */
const toRangCategory = rangKategorijaPrvenstva

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface ChampEntry { champName: string; placeLabel: string; pts: number }
/** Uvrstitvene točke ekipe (Super liga / Pokal BZS) za enega igralca. */
export interface UvrstitevEntry { name: string; placeLabel: string; pts: number }
/** Zunanje (ročno priznane) rang točke — npr. nastopi v italijanski Serie A. */
export interface ZunanjaEntry { name: string; pts: number }
export interface LigaEntry {
  name: string
  tier: string
  rang: number
  totalPlayed: number
  totalMatchPointsFor: number
  /** Ali ta liga šteje v skupni ligaški rang (pri dvojni registraciji šteje le najboljša). */
  counted: boolean
  /** Pokal BZS — šteje vedno, tudi pri dvojni registraciji. */
  pokal: boolean
}

export interface RangRow {
  playerId: string
  displayName: string
  club: string | null
  /** ligaRang + dpPts + uvrstitevPts + zunanjePts */
  rang: number
  ligaRang: number
  dpPts: number
  /** Točke za končno uvrstitev ekipe (Super liga in Pokal BZS). */
  uvrstitevPts: number
  /** Zunanje priznane točke (npr. Serie A). */
  zunanjePts: number
  totalPlayed: number
  totalMatchPointsFor: number
  uspesnostPct: number
  isUuid: boolean
  ligaEntries: LigaEntry[]
  champEntries: ChampEntry[]
  uvrstitevEntries: UvrstitevEntry[]
  zunanjeEntries: ZunanjaEntry[]
}

/** Povzetek igralčeve statistike v eni sezoni (za stran igralca). */
export interface PlayerSeasonSummary {
  seasonId: string
  seasonName: string
  tier: string
  year: number
  status: string
  played: number
  matchPointsFor: number
  uspesnostPct: number
  rang: number
  active: boolean
}

export interface RangLestvica {
  /** Razvrščene rang lestvice po kategoriji (Moški / Ženske / U18 / U14). */
  byCategory: Record<RangCategory, RangRow[]>
  seasonStatsByPlayer: Record<string, PlayerSeasonSummary[]>
  cutoffLabel: string
}

type PlayerAcc = {
  ligaRang: number
  dpPts: number
  uvrstitevPts: number
  zunanjePts: number
  totalPlayed: number
  totalMatchPointsFor: number
  ligaEntries: LigaEntry[]
  champEntries: ChampEntry[]
  uvrstitevEntries: UvrstitevEntry[]
  zunanjeEntries: ZunanjaEntry[]
  clubName: string | null
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${parseInt(d)}. ${parseInt(m)}. ${y}`
}

/**
 * Ali ima igralec v oknu lestvice vsaj en nastop.
 *
 * POZOR: bere `ligaEntries`, NE vrhnjega `totalPlayed`. Ta se v tej fazi še
 * ne napolni — nastopi so do izračuna v `buildRows` shranjeni samo po
 * posameznih ligah. Prvi poskus tega pogoja je bral `acc.totalPlayed` in je
 * bil zato vedno 0: točk za uvrstitev ekipe ni dobil NIHČE, stolpec EKIPA je
 * bil povsod prazen.
 */
export function imaNastopVOknu(
  acc: { ligaEntries: Array<{ totalPlayed: number }> } | undefined,
): boolean {
  return (acc?.ligaEntries ?? []).some(e => e.totalPlayed > 0)
}

/**
 * Največ id-jev v enem `in('id', …)`.
 *
 * UUID je 36 znakov; 750 id-jev da URL, dolg ~28 kB, kar je krepko čez
 * omejitev dolžine zahteve. Poizvedba pade, PostgREST vrne napako, koda pa
 * je doslej brala samo `data` — torej prazen rezultat brez opozorila.
 */
const KOS = 300

/**
 * Prebere `users` po id-jih, v kosih.
 *
 * 1. 9. 2026 je rang lestvica namesto imen izpisala `?? <id>` za VSE igralce.
 * Iskanje imen je šlo v eni sami zahtevi z vsemi id-ji naenkrat; ko je pokal
 * na lestvico prinesel ~750 igralcev, je URL prerasel omejitev in poizvedba
 * je padla. Klubi so se izrisali naprej, ker ne pridejo od tod — zato je bilo
 * videti kot težava z imeni, ne kot padla poizvedba.
 *
 * Iskanje spola dvesto vrstic višje je bilo že od nekdaj po kosih; ta funkcija
 * je zato, da obe mesti uporabljata isto pot in se ne razideta znova.
 */
export async function preberiUporabnikePoIdjih<T extends { id: string }>(
  ids: string[],
  stolpci: string,
): Promise<Record<string, T>> {
  const zemljevid: Record<string, T> = {}
  const vrstice = (await Promise.all(porcije([...new Set(ids)]).map(async porcija => {
    const { data, error } = await supabase.from('users').select(stolpci).in('id', porcija)
    // Napake ne požiramo: prazen zemljevid je videti kot "teh ljudi ni".
    if (error) throw error
    return (data ?? []) as unknown as T[]
  }))).flat()
  for (const u of vrstice) zemljevid[u.id] = u
  return zemljevid
}

/** Id-ji v porcijah, ki še gredo v URL enega `in(...)` (glej `KOS`). */
function porcije<T>(seznam: T[]): T[][] {
  const out: T[][] = []
  for (let i = 0; i < seznam.length; i += KOS) out.push(seznam.slice(i, i + KOS))
  return out
}

function poSkupinah<T>(vrstice: T[], kljuc: (v: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>()
  for (const v of vrstice) {
    const skupina = out.get(kljuc(v))
    if (skupina) skupina.push(v)
    else out.set(kljuc(v), [v])
  }
  return out
}

type Zapisnik = LeagueMatchResult & { discipline_results?: LeagueMatchDisciplineResult[] }

const STOLPCI_TEKME = 'id, season_id, round_number, home_team_id, away_team_id, home_score, away_score, status, scheduled_date, chief_judge_id, judge_ids, group_label'

/** Samo stolpci, ki jih bere `aggregatePlayerStats`. */
const STOLPCI_ZAPISNIKA = 'fixture_id, discipline_results:league_match_discipline_results(discipline_id, home_players, away_players, home_match_points, away_match_points, home_score, away_score)'

/**
 * Tekme, discipline in zapisniki več sezon naenkrat.
 *
 * Prej je vsaka sezona zase sprožila štiri poizvedbe — pri štiridesetih sezonah
 * 160 zahtev na en obisk lestvice. PostgREST vrne največ 1.000 vrstic, zato gre
 * vse po straneh (`fetchAllRows`); zapisniki gredo po porcijah id-jev tekem, in
 * ker je na tekmo največ en zapisnik, porcija te meje ne doseže.
 */
async function preberiSezonskePodatke(seasonIds: string[], okno?: { od: string; do: string }) {
  const [tekme, discipline] = await Promise.all([
    fetchAllRows<LeagueFixture>((od, doVkljucno) => {
      let q = supabase.from('league_fixtures').select(STOLPCI_TEKME).in('season_id', seasonIds)
      if (okno) q = q.gte('scheduled_date', okno.od).lte('scheduled_date', okno.do)
      return q.order('id').range(od, doVkljucno) as never
    }),
    fetchAllRows<LeagueSeasonDiscipline>((od, doVkljucno) =>
      supabase.from('league_season_disciplines').select('*')
        .in('season_id', seasonIds).order('id').range(od, doVkljucno) as never),
  ])

  const zapisniki = (await Promise.all(porcije(tekme.map(t => t.id)).map(async porcija => {
    const { data, error } = await supabase
      .from('league_match_results').select(STOLPCI_ZAPISNIKA).in('fixture_id', porcija)
    if (error) throw error
    return (data ?? []) as unknown as Zapisnik[]
  }))).flat()

  return {
    tekme: poSkupinah(tekme, t => t.season_id),
    discipline: poSkupinah(discipline, d => d.season_id),
    zapisnikTekme: new Map(zapisniki.map(z => [z.fixture_id, z])),
  }
}

function zapisnikiTekem(tekme: LeagueFixture[], zapisnikTekme: Map<string, Zapisnik>): Zapisnik[] {
  return tekme.flatMap(t => zapisnikTekme.get(t.id) ?? [])
}

/** Uvrstitev enega tekmovalca na enem državnem prvenstvu. */
interface DpUvrstitev { playerId: string; pts: number; placeLabel: string }

type PrijavaPrvenstva = {
  id: string
  tournament_id: string
  player1_id: string | null; player2_id: string | null
  player1_guest_id: string | null; player2_guest_id: string | null
  final_rank: number | null
}

/**
 * Uvrstitve državnih prvenstev — iz grafikona ali iz odigrane mreže.
 *
 * Zgodovinsko uvožena prvenstva imajo ročno vpisan `final_rank`; ta ima
 * prednost, ker aplikacija njihovih tekem sploh nima.
 *
 * Prvenstva, ki so bila odigrana V aplikaciji, `final_rank` NIMAJO — nič ga ne
 * piše. DP dvojice 2026 je bilo 6. 9. 2026 odigrano do konca (skupine, osmina,
 * četrtfinale, polfinale, tekma za 3. mesto in finale), na lestvici pa ni dalo
 * niti točke, ker je ta brala samo `final_rank`. Zato se uvrstitve izpeljejo iz
 * mreže — po istem motorju kot lestvica serij (`tournamentPlayerPoints`), da se
 * točkovanji ne razideta.
 */
async function uvrstitvePrvenstev(champIds: string[]): Promise<Map<string, DpUvrstitev[]>> {
  const out = new Map<string, DpUvrstitev[]>()
  if (champIds.length === 0) return out

  // Napake ne požiramo (fetchAllRows jih vrže): prazen rezultat je videti kot
  // »prvenstvo brez izidov« in bi tiho pobrisal točke celega prvenstva.
  const prijave = poSkupinah(await fetchAllRows<PrijavaPrvenstva>((od, doVkljucno) =>
    supabase.from('tournament_registrations')
      .select('id, tournament_id, player1_id, player2_id, player1_guest_id, player2_guest_id, final_rank')
      .in('tournament_id', champIds).order('id').range(od, doVkljucno) as never), r => r.tournament_id)

  // 1) Ročno vpisan končni vrstni red (grafikon) — ima prednost.
  const izMreze: string[] = []
  for (const champId of champIds) {
    const zVrstnimRedom = (prijave.get(champId) ?? []).filter(r => r.final_rank != null)
    if (zVrstnimRedom.length === 0) { izMreze.push(champId); continue }
    const rows: DpUvrstitev[] = []
    for (const r of zVrstnimRedom) {
      const pts = placementPoints(r.final_rank!)
      if (pts <= 0) continue
      const placeLabel = placementLabel(r.final_rank!)
      for (const pid of [r.player1_id, r.player2_id].filter(Boolean) as string[]) {
        rows.push({ playerId: pid, pts, placeLabel })
      }
    }
    out.set(champId, rows)
  }
  if (izMreze.length === 0) return out

  // 2) Izpeljava iz odigrane izločilne mreže.
  type Skupina = { tournament_id: string; group_teams?: Array<{ id: string; registration_id: string }> }
  type IzlocilnaTekma = {
    tournament_id: string; stage: string
    team_a_id: string | null; team_b_id: string | null; winner_id: string | null
  }
  const [skupine, tekme] = await Promise.all([
    fetchAllRows<Skupina>((od, doVkljucno) =>
      supabase.from('tournament_groups')
        .select('id, tournament_id, group_teams(id, registration_id)')
        .in('tournament_id', izMreze).order('id').range(od, doVkljucno) as never),
    fetchAllRows<IzlocilnaTekma>((od, doVkljucno) =>
      supabase.from('matches')
        .select('id, tournament_id, stage, team_a_id, team_b_id, winner_id')
        .in('tournament_id', izMreze).neq('stage', 'group').eq('status', 'completed')
        .order('id').range(od, doVkljucno) as never),
  ])
  const skupinePo = poSkupinah(skupine, s => s.tournament_id)
  const tekmePo = poSkupinah(tekme, t => t.tournament_id)

  for (const champId of izMreze) {
    out.set(champId, tournamentPlayerPoints({
      registrations: prijave.get(champId) ?? [],
      groupTeams: (skupinePo.get(champId) ?? []).flatMap(g => g.group_teams ?? []),
      knockoutMatches: tekmePo.get(champId) ?? [],
    }).map(p => ({ playerId: p.player_id, pts: p.points, placeLabel: p.placeLabel })))
  }
  return out
}

/** Zaključena državna prvenstva v oknu lestvice skupaj z njihovimi uvrstitvami. */
async function preberiPrvenstvaVOknu(cutoffStr: string, todayStr: string) {
  const { data: allChamps } = await supabase
    .from('tournaments')
    .select('id, name, date, category, discipline_type')
    .eq('kind', 'championship')
    .eq('status', 'completed')

  // ENOTNO 365-dnevno okno za vse kategorije (tudi moški) — DP izven okna ne štejejo.
  const vOknu = (allChamps ?? []).filter(c => {
    const raw = (c as { category?: string }).category
    // MIX (mešane dvojice): šteje za oba spola.
    if (raw === 'mixed') return c.date >= cutoffStr && c.date <= todayStr
    if (!toRangCategory(raw)) return false
    return c.date >= cutoffStr && c.date <= todayStr
  })

  return { vOknu, izidiPrvenstva: await uvrstitvePrvenstev(vOknu.map(c => c.id)) }
}

/**
 * Vse tekme in ekipe sezon, ki dajo točke za uvrstitev ekipe. Cele sezone (brez
 * okna): lestvica rednega dela in končnica potrebujeta vse tekme.
 */
async function preberiZaUvrstitve(seasonIds: string[]): Promise<[LeagueFixture[], LeagueTeam[]]> {
  if (seasonIds.length === 0) return [[], []]
  return Promise.all([
    fetchAllRows<LeagueFixture>((od, doVkljucno) =>
      supabase.from('league_fixtures')
        .select(STOLPCI_TEKME)
        .in('season_id', seasonIds).order('id').range(od, doVkljucno) as never),
    fetchAllRows<LeagueTeam>((od, doVkljucno) =>
      supabase.from('league_teams')
        // `penalty_points` MORA biti v seznamu. Iz teh ekip računamo končno
        // uvrstitev v ligi (calculateStandings), ta pa odbitek za kazen jemlje
        // z ekipe. Brez stolpca bi bil undefined → 0 in uvrstitvene točke na
        // rang lestvici bi se računale po lestvici PRED kaznijo, medtem ko bi
        // javna lestvica kazala drugačen vrstni red.
        .select('id, season_id, club_name, draw_number, final_rank, penalty_points, league_team_players(player_id)')
        .in('season_id', seasonIds).order('id').range(od, doVkljucno) as never),
  ])
}

/** Koliko časa velja izračunana lestvica v pomnilniku zavihka. */
const RANG_TTL_MS = 2 * 60 * 1000
const predpomnjenaLestvica = predpomni(RANG_TTL_MS, izracunajRangLestvico)

/**
 * Rang lestvica, predpomnjena za dve minuti: stran lestvice in vsaka kartica
 * igralca jo potrebujeta, izračun pa prebere več tisoč vrstic.
 *
 * Žreb in nosilne vrednosti morajo gledati sveže stanje — ti kličejo z
 * `{ sveze: true }`.
 */
export function computeRangLestvica({ sveze = false }: { sveze?: boolean } = {}): Promise<RangLestvica> {
  if (sveze) predpomnjenaLestvica.razveljavi()
  return predpomnjenaLestvica.dobi()
}

/** Po vsakem vpisu, ki spremeni lestvico (npr. mednarodne točke). */
export function razveljaviRangLestvico(): void {
  predpomnjenaLestvica.razveljavi()
}

/** Izračuna rang lestvice (po kategoriji) + povzetke po sezonah za vsakega igralca. */
async function izracunajRangLestvico(): Promise<RangLestvica> {
  const today = new Date()
  const cutoff = new Date(today)
  cutoff.setFullYear(cutoff.getFullYear() - 1)
  const cutoffStr = cutoff.toISOString().slice(0, 10)
  const todayStr = today.toISOString().slice(0, 10)
  const currentYear = today.getFullYear()
  const cutoffLabel = `${formatDate(cutoffStr)} – ${formatDate(todayStr)}`

  // Ločen akumulator na kategorijo
  const accByCat: Record<RangCategory, Record<string, PlayerAcc>> = {
    men: {}, women: {}, u18: {}, u18_women: {}, u14: {},
  }
  const seasonStatsByPlayer: Record<string, PlayerSeasonSummary[]> = {}

  function ensureAcc(cat: RangCategory, pid: string): PlayerAcc {
    const m = accByCat[cat]
    if (!m[pid]) m[pid] = {
      ligaRang: 0, dpPts: 0, uvrstitevPts: 0, zunanjePts: 0,
      totalPlayed: 0, totalMatchPointsFor: 0,
      ligaEntries: [], champEntries: [], uvrstitevEntries: [], zunanjeEntries: [], clubName: null,
    }
    return m[pid]
  }

  // Poizvedbe, ki niso odvisne od lig, tečejo vzporedno z njimi; čakamo jih šele
  // tam, kjer jih računamo — vrstni red računanja ostane isti.
  const prvenstvaP = preberiPrvenstvaVOknu(cutoffStr, todayStr)
  const zunanjeP = Promise.resolve(supabase
    .from('rang_zunanje_tocke')
    .select('player_id, category, tocke, opis, datum'))
  const dvojneP = Promise.resolve(supabase
    .from('double_registrations')
    .select('player_id')
    .eq('status', 'approved'))
  // Brez tega bi napaka pred `await` ostala neujeta; `await` spodaj jo vrže.
  for (const p of [prvenstvaP, zunanjeP, dvojneP]) p.catch(() => {})

  // ── Liga sezone ───────────────────────────────────────────────────────────
  const { data: seasons, error: sErr } = await supabase
    .from('league_seasons')
    .select('id, name, tier, category, year, status, format, win_points, draw_points, loss_points, rounds_count, ended_on')
    // Pokal je zraven NAMENOMA: pokalne tekme štejejo v rang s koeficientom 1.
    // Ker pokal nima ravni (`tier` je NULL), se v izračun preslika prek ključa
    // 'pokal' (glej tierKljuc spodaj in LIGA_KOEF.pokal).
    // Ekipni turnirji (reprezentance) in Super Pokal pa v rang NE štejejo.
    // Kateri formati so to, pove `engines/rangSistem` — en sam odgovor za
    // vsa štiri mesta, ki so se prej vsako zase odločala po svoje.
    .not('format', 'in', `(${FORMATI_BREZ_RANGA.join(',')})`)
    .gte('year', currentYear - 2)
    .order('year', { ascending: false })
  if (sErr) throw sErr

  const uvrstitveneSezone = (seasons ?? []).filter(s =>
    s.status === 'completed' && steUvrstitveEkip(s))
  const uvrstitveP = preberiZaUvrstitve(uvrstitveneSezone.map(s => s.id))
  uvrstitveP.catch(() => {})

  if (seasons?.length) {
    type SeasonBundle = {
      season: typeof seasons[0]
      fixtures: LeagueFixture[]
      disciplines: LeagueSeasonDiscipline[]
      matchResults: Array<LeagueMatchResult & { discipline_results?: LeagueMatchDisciplineResult[] }>
      playerClub: Record<string, string>
    }

    type EkipaSPostavo = { season_id: string; club_name: string; league_team_players: Array<{ player_id: string }> }
    const seasonIds = seasons.map(s => s.id)
    const [podatki, ekipe] = await Promise.all([
      // Enotno 365-dnevno okno — štejejo le tekme iz zadnjih 365 dni.
      preberiSezonskePodatke(seasonIds, { od: cutoffStr, do: todayStr }),
      fetchAllRows<EkipaSPostavo>((od, doVkljucno) =>
        supabase.from('league_teams')
          .select('season_id, club_name, league_team_players(player_id)')
          .in('season_id', seasonIds).order('id').range(od, doVkljucno) as never),
    ])
    const ekipePoSezoni = poSkupinah(ekipe, e => e.season_id)

    const bundles: SeasonBundle[] = seasons.map(season => {
      const fixtures = podatki.tekme.get(season.id) ?? []
      // Kdor je v isti sezoni na dveh seznamih, dobi klub zadnje ekipe po imenu
      // kluba — tako je bilo prej, ko je vrstni red določal indeks v bazi.
      const poImenu = [...(ekipePoSezoni.get(season.id) ?? [])]
        .sort((a, b) => a.club_name.trim().toLowerCase().localeCompare(b.club_name.trim().toLowerCase()))
      const playerClub: Record<string, string> = {}
      for (const team of poImenu) {
        for (const tp of (team.league_team_players ?? [])) {
          if (tp.player_id) playerClub[tp.player_id] = team.club_name
        }
      }
      return {
        season,
        fixtures,
        disciplines: podatki.discipline.get(season.id) ?? [],
        matchResults: zapisnikiTekem(fixtures, podatki.zapisnikTekme),
        playerClub,
      }
    })

    // Spol igralcev iz ligaških postav — za delitev U18 lige: punce štejejo v
    // rang za mladinke (u18_women), fantje v u18.
    const leaguePids = new Set<string>()
    for (const b of bundles)
      for (const mr of b.matchResults)
        for (const dr of (mr.discipline_results ?? []))
          for (const pid of [...(dr.home_players ?? []), ...(dr.away_players ?? [])])
            if (pid) leaguePids.add(stripReserve(pid))
    const gArr = [...leaguePids].filter(id => UUID_RE.test(id))
    const spoli = await preberiUporabnikePoIdjih<{ id: string; gender: string | null }>(
      gArr, 'id, gender')
    const genderMap: Record<string, string | null> = {}
    for (const u of Object.values(spoli)) genderMap[u.id] = u.gender

    for (const { season, fixtures, disciplines, matchResults, playerClub } of bundles) {
      const baseCat = toRangCategory((season as { category?: string }).category)
      const jePokal = season.format === 'pokal'
      // Pokal nima ravni (`tier` NULL) — v koeficient in oznake gre kot 'pokal'.
      const tierKljuc = jePokal ? 'pokal' : season.tier
      const playerStats = aggregatePlayerStats(matchResults, fixtures, disciplines)
      for (const ps of playerStats) {
        if (ps.totalPlayed === 0) continue
        const entry = calculateRang(ps, tierKljuc)

        // Povzetek po sezoni (za stran igralca — neodvisno od kategorije)
        if (!seasonStatsByPlayer[ps.playerId]) seasonStatsByPlayer[ps.playerId] = []
        seasonStatsByPlayer[ps.playerId].push({
          seasonId: season.id,
          seasonName: season.name,
          tier: tierKljuc,
          year: season.year,
          status: season.status,
          played: ps.totalPlayed,
          matchPointsFor: ps.totalMatchPointsFor,
          uspesnostPct: ps.totalPlayed > 0 ? ps.totalMatchPointsFor / (ps.totalPlayed * 2) : 0,
          rang: entry.rang,
          active: season.status === 'active',
        })

        // Rang akumulacija — U18 liga: punce v u18_women, sicer po kategoriji sezone
        let cat = baseCat
        if (cat === 'u18' && genderMap[ps.playerId] === 'Ž') cat = 'u18_women'
        if (!cat) continue
        const a = ensureAcc(cat, ps.playerId)
        // Prispevek posamezne lige — seštevanje/izbor najboljše se izvede v buildRows
        // (pri dvojni registraciji šteje le liga z največ točkami).
        a.ligaEntries.push({
          name: season.name, tier: tierKljuc, rang: entry.rang,
          totalPlayed: entry.totalPlayed, totalMatchPointsFor: entry.totalMatchPointsFor,
          counted: true, pokal: jePokal,
        })
        if (!a.clubName && playerClub[ps.playerId]) a.clubName = playerClub[ps.playerId]
      }
    }
  }

  // ── Državna prvenstva ─────────────────────────────────────────────────────
  const { vOknu, izidiPrvenstva } = await prvenstvaP

  // Pri istem prvenstvu šteje samo najnovejša izdaja: DP dvojice 2026 vzame
  // mesto DP dvojice 2025 takoj, ko ima vpisane izide, ne šele ko starega poje
  // 365-dnevno okno. Zato izide potrebujemo že tu, pred izborom.
  const championships = veljavneIzdaje(vOknu.map(c => ({
    ...c, imaIzide: (izidiPrvenstva.get(c.id) ?? []).length > 0,
  })))

  // Spole igralcev MIX prvenstev preberemo za vsa naenkrat.
  const mixIds = championships
    .filter(c => (c as { category?: string }).category === 'mixed')
    .flatMap(c => (izidiPrvenstva.get(c.id) ?? []).map(r => r.playerId))
    .filter(id => UUID_RE.test(id))
  const mixSpoli = await preberiUporabnikePoIdjih<{ id: string; gender: string | null }>(
    mixIds, 'id, gender')

  for (const champ of championships) {
    const rawCat = (champ as { category?: string }).category
    const isMixed = rawCat === 'mixed'
    const champCat = isMixed ? null : toRangCategory(rawCat)
    if (!isMixed && !champCat) continue

    for (const u of izidiPrvenstva.get(champ.id) ?? []) {
      // Pri MIX prvenstvu vsak igralec pripada svoji spolni kategoriji.
      const cat = isMixed ? kategorijaPoSpolu(mixSpoli[u.playerId]?.gender) : champCat
      if (!cat) continue
      const a = ensureAcc(cat, u.playerId)
      a.dpPts += u.pts
      a.champEntries.push({ champName: champ.name, placeLabel: u.placeLabel, pts: u.pts })
    }
  }

  // ── Uvrstitve ekip: Super liga in Pokal BZS ──────────────────────────────
  // Vsak igralec ekipe (postava) dobi točke po končnem mestu: Super liga
  // 16/10/7/7, pokal polovico. Šteje ZAKLJUČENO tekmovanje, katerega zadnja
  // odigrana tekma (ali `ended_on`, če tekem ni) pade v 365-dnevno okno.
  const [uvTekme, uvEkipe] = await uvrstitveP
  const uvTekmePo = poSkupinah(uvTekme, f => f.season_id)
  const uvEkipePo = poSkupinah(uvEkipe, t => t.season_id)

  for (const season of uvrstitveneSezone) {
    const cat = toRangCategory((season as { category?: string }).category)
    if (!cat) continue
    const jePokal = season.format === 'pokal'

    const fixtures = uvTekmePo.get(season.id) ?? []
    const teams = uvEkipePo.get(season.id) ?? []
    const odigrane = fixtures.filter(f => f.status === 'completed')
    const zadnja = odigrane.reduce<string | null>(
      (max, f) => f.scheduled_date && (!max || f.scheduled_date > max) ? f.scheduled_date : max, null)
    const konec = zadnja?.slice(0, 10) ?? (season as { ended_on?: string | null }).ended_on ?? null
    if (!konec || konec < cutoffStr || konec > todayStr) continue

    // Ročno vnesena uvrstitev prepiše izračunano — za tekmovanja, katerih
    // tekem aplikacija nima (zgodovinski uvozi, npr. Pokal BZS 2025/26).
    const rocno = teams.filter(t => t.final_rank != null)

    let mesta: Map<string, number>
    if (rocno.length > 0) {
      mesta = new Map(rocno.map(t => [t.id, t.final_rank!]))
    } else if (jePokal) {
      const ekipe = teams
        .filter(t => t.draw_number !== null)
        .map(t => ({ teamId: t.id, drawNumber: t.draw_number! }))
      const izidi: PokalIzid[] = odigrane
        .filter(f => (f.home_score ?? 0) !== (f.away_score ?? 0))
        .map(f => ({
          homeTeamId: f.home_team_id, awayTeamId: f.away_team_id,
          winnerTeamId: (f.home_score ?? 0) > (f.away_score ?? 0) ? f.home_team_id : f.away_team_id,
        }))
      // Velikost pajka iz žreba (pokal članic ima 16 mest, ne 64) in tekma za
      // 3. mesto, kjer jo pokal ima — oboje enako kot na strani pokala.
      mesta = koncneUvrstitvePokala(ekipe, izidi, imaTekmoZaTretje(season as { format?: string | null; category?: string | null }))
    } else {
      const standings = calculateStandings(teams, fixtures, season)
      mesta = koncnaUvrstitevLige(standings.map(s => s.team.id), fixtures)
    }

    const tocke = jePokal ? tockeUvrstitvePokal : tockeUvrstitveSuperLiga
    const postave = new Map(teams
      .map(t => [t.id, (t.league_team_players ?? [])
        .map(p => p.player_id)
        .filter((id): id is string => !!id)]))

    // Točke za uvrstitev ekipe dobi samo, kdor je tudi igral.
    const jeIgral = (pid: string) => imaNastopVOknu(accByCat[cat][pid])

    for (const u of tockeEkipeIgralcem(mesta, postave, jeIgral, tocke)) {
      const a = ensureAcc(cat, u.playerId)
      a.uvrstitevPts += u.pts
      a.uvrstitevEntries.push({ name: season.name, placeLabel: u.placeLabel, pts: u.pts })
    }
  }

  // ── Zunanje priznane točke (npr. Serie A) ────────────────────────────────
  // Vnose hrani `rang_zunanje_tocke`; šteje samo tisto, kar po sidrnem datumu
  // pade v okno lestvice (engines/rangZunanje).
  {
    const { data: zunanje, error: zErr } = await zunanjeP
    if (zErr) throw zErr
    type Vnos = { player_id: string; category: string; tocke: number; opis: string; datum: string }
    const vOknu = zunanjeTockeVOknu((zunanje ?? []) as Vnos[], cutoffStr, todayStr)
    for (const v of vOknu) {
      const cat = v.category as RangCategory
      if (!RANG_CATEGORIES.includes(cat)) continue
      const a = ensureAcc(cat, v.player_id)
      a.zunanjePts += Number(v.tocke)
      a.zunanjeEntries.push({ name: v.opis, pts: Number(v.tocke) })
    }
  }

  // ── Igralci z dvojno registracijo (odobrena) ─────────────────────────────
  // Za te velja: ligaški rang = liga z največ točkami (ne vsota obeh lig).
  const { data: drData } = await dvojneP
  const doubleRegPids = new Set(((drData ?? []) as Array<{ player_id: string }>).map(d => d.player_id))

  // ── Razreši imena & klube (enkrat za vse kategorije) ──────────────────────
  const allIds = Array.from(new Set(
    RANG_CATEGORIES.flatMap(cat => Object.keys(accByCat[cat])),
  ))
  const uuidIds = allIds.filter(id => UUID_RE.test(id))
  // UUID-ji izhajajo iz igralnih pozicij / DP prijav — razrešimo jih ne glede
  // na vlogo (igralec je lahko hkrati tudi sodnik in mora šteti kot igralec).
  const userMap = await preberiUporabnikePoIdjih<
    { id: string; full_name: string | null; club: string | null }
  >(uuidIds, 'id, full_name, club')

  function buildRows(catAcc: Record<string, PlayerAcc>): RangRow[] {
    return Object.keys(catAcc)
      .map(pid => {
        const a = catAcc[pid]
        const isUuid = UUID_RE.test(pid)
        const user = isUuid ? userMap[pid] : null
        const isDouble = doubleRegPids.has(pid)

        // Ligaški prispevki, urejeni po rangu (padajoče).
        const entries = [...a.ligaEntries].sort((x, y) => y.rang - x.rang)

        // Dvojna registracija: šteje LE liga z največ rang točkami. Pokal ni
        // liga — šteje VEDNO poleg tega. Sicer: vsota vseh vnosov.
        const najboljsaLiga = entries.find(e => !e.pokal)
        const markedEntries = entries.map(e => ({
          ...e,
          counted: !isDouble || e.pokal || e === najboljsaLiga,
        }))
        const stete = markedEntries.filter(e => e.counted)
        const ligaRang = stete.reduce((n, e) => n + e.rang, 0)
        const totalPlayed = stete.reduce((n, e) => n + e.totalPlayed, 0)
        const totalMatchPointsFor = stete.reduce((n, e) => n + e.totalMatchPointsFor, 0)

        const totalPossible = totalPlayed * 2
        const club = a.clubName ?? user?.club ?? null
        return {
          playerId: pid,
          displayName: user?.full_name ?? (isUuid ? `?? ${pid.slice(0, 8)}` : pid),
          club,
          rang: ligaRang + a.dpPts + a.uvrstitevPts + a.zunanjePts,
          ligaRang,
          dpPts: a.dpPts,
          uvrstitevPts: a.uvrstitevPts,
          zunanjePts: a.zunanjePts,
          totalPlayed,
          totalMatchPointsFor,
          uspesnostPct: totalPossible > 0 ? totalMatchPointsFor / totalPossible : 0,
          isUuid,
          ligaEntries: markedEntries,
          champEntries: a.champEntries.sort((x, y) => y.pts - x.pts),
          uvrstitevEntries: a.uvrstitevEntries.sort((x, y) => y.pts - x.pts),
          zunanjeEntries: a.zunanjeEntries.sort((x, y) => y.pts - x.pts),
        }
      })
      .filter(r => r.totalPlayed > 0 || r.dpPts > 0 || r.uvrstitevPts > 0 || r.zunanjePts > 0)
      .filter(r => !!r.club)   // odstrani tekmovalce brez kluba (neregistrirani/prosto besedilo)
      .sort((a, b) => b.rang - a.rang || b.totalPlayed - a.totalPlayed)
  }

  const byCategory: Record<RangCategory, RangRow[]> = {
    men: buildRows(accByCat.men),
    women: buildRows(accByCat.women),
    u18: buildRows(accByCat.u18),
    u18_women: buildRows(accByCat.u18_women),
    u14: buildRows(accByCat.u14),
  }

  return { byCategory, seasonStatsByPlayer, cutoffLabel }
}

/**
 * Statistika enega igralca za VSE odigrane ligaške sezone — neodvisno od
 * drsečega rang-okna (ki starejše sezone poreže). Uporablja se na kartici
 * igralca, da se izpišejo vse sezone (npr. 2023/24, 2024/25, 2025/26), ne le
 * tiste znotraj rang cutoffa.
 */
export async function computePlayerSeasonStats(playerId: string): Promise<PlayerSeasonSummary[]> {
  // Sezone, v katerih je igralec v postavi (isto kot »Ligaška pot«).
  const { data: tp } = await supabase
    .from('league_team_players')
    .select('league_teams(season:league_seasons(id, name, tier, year, status, format))')
    .eq('player_id', playerId)

  const seasonMap = new Map<string, { id: string; name: string; tier: string; year: number; status: string; format: string | null }>()
  for (const r of ((tp ?? []) as any[])) {
    const s = r.league_teams?.season
    // Ekipni turnirji in Super Pokal ne sodijo v rang statistiko igralca.
    if (s?.id && steVRangSistem(s.format)) seasonMap.set(s.id, s)
  }

  const sezone = [...seasonMap.values()]
  if (sezone.length === 0) return []
  const podatki = await preberiSezonskePodatke(sezone.map(s => s.id))

  const out = sezone.map(season => {
    const fixtures = podatki.tekme.get(season.id) ?? []
    if (!fixtures.length) return null

    const stats = aggregatePlayerStats(
      zapisnikiTekem(fixtures, podatki.zapisnikTekme),
      fixtures,
      podatki.discipline.get(season.id) ?? [],
    )
    const ps = stats.find(s => s.playerId === playerId)
    if (!ps || ps.totalPlayed === 0) return null

    // Pokal nima ravni — koeficient in oznaka gresta prek ključa 'pokal'.
    const tierKljuc = season.format === 'pokal' ? 'pokal' : season.tier
    const entry = calculateRang(ps, tierKljuc)
    return {
      seasonId: season.id,
      seasonName: season.name,
      tier: tierKljuc,
      year: season.year,
      status: season.status,
      played: ps.totalPlayed,
      matchPointsFor: ps.totalMatchPointsFor,
      uspesnostPct: ps.totalPlayed > 0 ? ps.totalMatchPointsFor / (ps.totalPlayed * 2) : 0,
      rang: entry.rang,
      active: season.status === 'active',
    } as PlayerSeasonSummary
  })

  return (out.filter(Boolean) as PlayerSeasonSummary[])
    .sort((a, b) => b.year - a.year || a.seasonName.localeCompare(b.seasonName))
}
