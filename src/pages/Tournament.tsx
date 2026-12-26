import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../supabase'
import { USER_PUBLIC_COLS } from '../lib/userColumns'
import IzbijanjeTabela, { type IzbijanjeIzid, type PoljeIzbijanja } from '../components/IzbijanjeTabela'
import { type KrogIzbijanja } from '../engines/izbijanje'
import { imeIzbijanja } from '../lib/izbijanjePrijave'
import { loadTournamentPlayers } from '../lib/tournamentPlayers'
import { useRealtimeTable, mergeRowById } from '../lib/useRealtimeTable'
import { vpisiOptimisticno, ustvariVrsto, zRokom, CakajociVpisi } from '../lib/optimisticniVpis'
import { useAuth } from '../contexts/AuthContext'
import GroupBracket, { type JudgeOption } from '../components/GroupBracket'
import KnockoutBracket from '../components/KnockoutBracket'
import RoundRobinStandings from '../components/RoundRobinStandings'
import ScoreModal from '../components/ScoreModal'
import { format } from 'date-fns'
import { sl as dateSl } from 'date-fns/locale'
import { GROUP_TEMPLATES, computePropagation } from '../engines/tournament'
import { propagateKnockout } from '../lib/knockoutDraw'
import IzlocilniPredogled from '../components/IzlocilniPredogled'
import { teamDisplayName } from '../engines/tournament'
import { jeParnoTekmovanje } from '../engines/tournamentPlacement'
import { samodejnoZapisiVrstniRed } from '../lib/samodejniVrstniRed'
import type {
  Tournament, TournamentGroup, Match, TournamentRegistration,
  TournamentStatus, TournamentCategory, TournamentKind, UserProfile, GroupSize,
} from '../types'

/** Po tem času velja, da zapisa ne bo; vrsta vpisov ne sme ostati zamašena. */
const ROK_ZAPISA_MS = 15_000
const ROK_NADALJEVANJA_MS = 30_000

const CATEGORY_LABELS: Record<TournamentCategory, string> = {
  men: 'Moški', women: 'Ženske', u18: 'U18', mixed: 'Mešano',
  u18_women: 'U18 Ženske', u15: 'U15', u14: 'U14', u12: 'U12',
}
const STATUS_LABELS: Record<TournamentStatus, string> = {
  draft: 'Osnutek', registration_open: 'Prijave odprte', in_progress: 'V teku', completed: 'Zaključen',
}
const STATUS_COLORS: Record<TournamentStatus, string> = {
  draft: 'bg-gray-100 text-gray-600',
  registration_open: 'bg-green-100 text-green-700',
  in_progress: 'bg-amber-100 text-amber-700',
  completed: 'bg-blue-100 text-blue-700',
}

type PlayerOption = Pick<UserProfile, 'id' | 'full_name' | 'club'>

// ──────────────────────────────────────────────────────────────
// TOURNAMENT LIST
// ──────────────────────────────────────────────────────────────
function TournamentCard({ t, basePath }: { t: Tournament; basePath: string }) {
  return (
    <Link to={`${basePath}/${t.id}`}
      className="block bg-white border border-gray-200 rounded-xl p-5 hover:border-bocce-green hover:shadow-sm transition-all">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-semibold text-gray-800">{t.name}</h2>
            <span className="text-xs px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 border border-blue-100">
              {CATEGORY_LABELS[t.category]}
            </span>
          </div>
          <p className="text-sm text-gray-500 mt-1">
            {format(new Date(t.date), 'd. MMMM yyyy', { locale: dateSl })} · {t.location}
          </p>
          {t.registration_deadline && t.status === 'registration_open' && (
            <p className="text-xs text-orange-500 mt-1">
              Rok za prijavo: {format(new Date(t.registration_deadline), 'd. M. yyyy')}
            </p>
          )}
        </div>
        <span className={`text-xs px-2.5 py-1 rounded-full font-medium whitespace-nowrap ${STATUS_COLORS[t.status]}`}>
          {STATUS_LABELS[t.status]}
        </span>
      </div>
    </Link>
  )
}

const CAT_ORDER: TournamentCategory[] = ['men', 'women', 'u18', 'u18_women', 'mixed', 'u15', 'u12']

/** Ekipni turnir = league_seasons s format='turnir' (ligaški zapisnik, enokrožni
 *  round robin). Prikaže se med turnirji, odpre pa se kot liga (/liga/:id). */
interface EkipniTurnir {
  id: string
  name: string
  year: number
  status: string
  league_teams: Array<{ count: number }>
}

const EKIPNI_STATUS: Record<string, { label: string; cls: string }> = {
  draft:     { label: 'V pripravi', cls: 'bg-gray-100 text-gray-600' },
  active:    { label: 'V teku', cls: 'bg-green-100 text-green-700' },
  completed: { label: 'Zaključen', cls: 'bg-blue-100 text-blue-700' },
}

export function TournamentList({ kind = 'tournament' }: { kind?: TournamentKind }) {
  const [tournaments, setTournaments] = useState<Tournament[]>([])
  const [ekipni, setEkipni] = useState<EkipniTurnir[]>([])
  const [filter, setFilter] = useState<TournamentStatus | 'all'>('all')
  const [loading, setLoading] = useState(true)
  const [closedCats, setClosedCats] = useState<Set<string>>(new Set())

  useEffect(() => {
    supabase.from('tournaments').select('*').eq('kind', kind).order('date', { ascending: false })
      .then(({ data }) => { setTournaments((data ?? []) as Tournament[]); setLoading(false) })
    if (kind === 'tournament') {
      supabase.from('league_seasons').select('id, name, year, status, league_teams(count)')
        .eq('format', 'turnir').order('year', { ascending: false })
        .then(({ data }) => setEkipni((data ?? []) as unknown as EkipniTurnir[]))
    } else {
      setEkipni([])
    }
  }, [kind])

  const statuses: Array<TournamentStatus | 'all'> = ['all', 'registration_open', 'in_progress', 'completed']
  const filtered = filter === 'all' ? tournaments : tournaments.filter(t => t.status === filter)
  const isChamp = kind === 'championship'
  const title = isChamp ? 'Državna prvenstva' : 'Turnirji'
  const basePath = isChamp ? '/prvenstva' : '/turnirji'

  // Prvenstva: skupine po kategorijah → letih
  const yearOf = (d: string) => parseInt(String(d).slice(0, 4), 10)
  const catsPresent = CAT_ORDER.filter(c => filtered.some(t => t.category === c))
  const extraCats = [...new Set(filtered.map(t => t.category))].filter(c => !CAT_ORDER.includes(c as TournamentCategory)) as TournamentCategory[]
  const orderedCats = [...catsPresent, ...extraCats]
  const toggleCat = (c: string) =>
    setClosedCats(s => { const n = new Set(s); n.has(c) ? n.delete(c) : n.add(c); return n })

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <h1 className="text-2xl font-bold text-gray-800 mb-6">{title}</h1>

      <div className="flex gap-2 mb-6 overflow-x-auto pb-1">
        {statuses.map(s => (
          <button key={s} onClick={() => setFilter(s)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors
              ${filter === s ? 'bg-bocce-green text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
            {s === 'all' ? 'Vsi' : STATUS_LABELS[s]}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-4">{[1,2,3].map(i => <div key={i} className="h-24 bg-gray-100 rounded-xl animate-pulse" />)}</div>
      ) : (
        <>
          {/* Ekipni turnirji (reprezentance) — ligaški zapisnik, enokrožni round robin */}
          {!isChamp && ekipni.length > 0 && (
            <div className="mb-6">
              <h2 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-2 px-1">Ekipni turnirji</h2>
              <div className="space-y-3">
                {ekipni.map(s => {
                  const st = EKIPNI_STATUS[s.status] ?? EKIPNI_STATUS.draft
                  return (
                    <Link key={s.id} to={`/liga/${s.id}`}
                      className="block bg-white border border-gray-200 rounded-xl p-4 hover:border-bocce-green hover:shadow-sm transition-all">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-semibold text-gray-800">{s.name}</h3>
                          <p className="text-sm text-gray-500 mt-0.5">
                            {s.league_teams?.[0]?.count ?? 0} ekip · enokrožni round robin · ligaški zapisnik
                          </p>
                        </div>
                        <span className={`text-xs px-2.5 py-1 rounded-full font-medium whitespace-nowrap ${st.cls}`}>
                          {st.label}
                        </span>
                      </div>
                    </Link>
                  )
                })}
              </div>
            </div>
          )}

          {filtered.length === 0 ? (
            ekipni.length === 0 && (
              <div className="text-center py-12 text-gray-400 italic">Ni {isChamp ? 'prvenstev' : 'turnirjev'}</div>
            )
          ) : !isChamp ? (
        <div className="space-y-3">
          {filtered.map(t => <TournamentCard key={t.id} t={t} basePath={basePath} />)}
        </div>
      ) : (
        <div className="space-y-3">
          {orderedCats.map(cat => {
            const inCat = filtered.filter(t => t.category === cat)
            const years = [...new Set(inCat.map(t => yearOf(t.date)))].sort((a, b) => b - a)
            const open = !closedCats.has(cat)
            return (
              <div key={cat} className="border border-gray-200 rounded-xl overflow-hidden bg-white">
                <button onClick={() => toggleCat(cat)}
                  className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-gray-50 transition-colors">
                  <span className="flex items-center gap-2.5">
                    <span className="font-semibold text-gray-800">{CATEGORY_LABELS[cat] ?? cat}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">{inCat.length}</span>
                  </span>
                  <span className={`text-gray-400 transition-transform ${open ? 'rotate-90' : ''}`}>›</span>
                </button>
                {open && (
                  <div className="px-4 pb-4 space-y-4 border-t border-gray-100 pt-3">
                    {years.map(y => (
                      <div key={y}>
                        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 px-1">{y}</h3>
                        <div className="space-y-2">
                          {inCat.filter(t => yearOf(t.date) === y).map(t => (
                            <TournamentCard key={t.id} t={t} basePath={basePath} />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
            </div>
          )}
        </>
      )}
    </div>
  )
}

// ──────────────────────────────────────────────────────────────
// TOURNAMENT DETAIL
// ──────────────────────────────────────────────────────────────
export function TournamentDetail() {
  const { id } = useParams<{ id: string }>()
  const { user, isAdmin, profile } = useAuth()

  const [tournament, setTournament] = useState<Tournament | null>(null)
  const [groups, setGroups] = useState<TournamentGroup[]>([])
  const [matches, setMatches] = useState<Match[]>([])
  const [registrations, setRegistrations] = useState<TournamentRegistration[]>([])
  const [myReg, setMyReg] = useState<TournamentRegistration | null>(null)
  const [tab, setTab] = useState<'groups' | 'knockout' | 'registrations' | 'standings' | 'izbijanje' | 'vrstniRed'>('groups')
  const [izbijanje, setIzbijanje] = useState<IzbijanjeIzid[]>([])
  /** Id prijave, katere izid izbijanja se ravno shranjuje. */
  const [izbijanjeBusy, setIzbijanjeBusy] = useState<string | null>(null)
  const [izbijanjeMsg, setIzbijanjeMsg] = useState('')
  const [scoreMatch, setScoreMatch] = useState<Match | null>(null)
  // Vpisi rezultatov, ki še čakajo na strežnik (glej lib/optimisticniVpis).
  const vrsta = useRef(ustvariVrsto())
  const cakajoci = useRef(new CakajociVpisi<Match>())
  const zivo = useRef(true)
  const [steviloCakajocih, setSteviloCakajocih] = useState(0)
  // Napake po tekmah: nov vpis ene tekme ne sme skriti opozorila o drugi.
  const [napakeVpisa, setNapakeVpisa] = useState<Record<string, string>>({})
  const skrijNapako = (matchId: string) => setNapakeVpisa(prev => {
    const ostale = { ...prev }
    delete ostale[matchId]
    return ostale
  })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [regForm, setRegForm] = useState({ partner: '' })
  /**
   * Ali se na to tekmovanje prijavlja par ali posameznik.
   *
   * Enako privzeto kot v adminu (`TournamentEdit`): kadar disciplina ni
   * vpisana, odloči sistem: pri izbijanju nastopa tekmovalec sam, drugod velja
   * par, tako se vedenje obstoječih turnirjev ne spremeni. Podrobneje v
   * `jeParnoTekmovanje`.
   */
  const jeDvojka = jeParnoTekmovanje(tournament?.format, tournament?.discipline_type)
  /** Admin ali glavni sodnik / vodja TEGA tekmovanja. */
  const smeVpisovatiIzbijanje = isAdmin
    || (!!tournament?.chief_judge_id && tournament.chief_judge_id === user?.id)
  /**
   * Izide vsak z vsakim vpisuje admin, glavni sodnik tega tekmovanja ali
   * sodnik, dodeljen edini skupini. Enako dovoli baza: politike »Vodja
   * tekmovanja ureja tekme« in »Sodnik piše rezultate svoje skupine«.
   */
  const smeVpisovatiVsakZVsakim = smeVpisovatiIzbijanje
    || (profile?.role === 'judge' && groups.some(g => !!g.judge_id && g.judge_id === user?.id))
  /**
   * Končni vrstni red prvenstva — prijave z vpisano uvrstitvijo
   * (`final_rank` zapiše admin v TournamentEdit, bere ga tudi rang lestvica).
   * Deljena mesta (3., 5.–8., 9.–16.) se znotraj mesta uredijo po imenu.
   */
  const uvrstitve = registrations
    .filter(r => r.final_rank != null)
    .sort((a, b) => (a.final_rank! - b.final_rank!)
      || (a.player1?.full_name ?? a.guest1?.full_name ?? a.player1_name ?? '')
        .localeCompare(b.player1?.full_name ?? b.guest1?.full_name ?? b.player1_name ?? ''))
  const [players, setPlayers] = useState<PlayerOption[]>([])
  const [judges, setJudges] = useState<JudgeOption[]>([])
  const [regLoading, setRegLoading] = useState(false)
  const [regError, setRegError] = useState('')

  useEffect(() => { load() }, [id])

  useEffect(() => {
    zivo.current = true
    return () => { zivo.current = false }
  }, [])

  // Zaprt zavihek med shranjevanjem bi vpis izgubil — brskalnik prej vpraša.
  useEffect(() => {
    if (steviloCakajocih === 0) return
    const opozori = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', opozori)
    return () => window.removeEventListener('beforeunload', opozori)
  }, [steviloCakajocih])

  // Sodniki (za izbiro pri skupinah) — role sodnik/admin.
  useEffect(() => {
    supabase.from('users').select('id, full_name')
      .in('role', ['judge', 'admin', 'super_admin']).order('full_name')
      .then(({ data }) => setJudges((data ?? []) as JudgeOption[]))
  }, [])

  useEffect(() => {
    if (tournament?.format === 'knockout') setTab('knockout')
    else if (tournament?.format === 'round_robin') setTab('standings')
    else if (tournament?.format === 'izbijanje') setTab('izbijanje')
  }, [tournament?.format])

  // Realtime: vpis rezultata pride kot UPDATE tekme. Vrstica je v payloadu,
  // zato je posodobimo lokalno — brez ene same dodatne poizvedbe. Prej je vsak
  // vpis sprožil poln load() pri vseh gledalcih turnirja hkrati.
  useRealtimeTable<Match>({
    channel: id ? `tournament-${id}` : null,
    table: 'matches',
    filter: id ? `tournament_id=eq.${id}` : undefined,
    onUpdate: row => {
      // Embedi (team_a, team_b z registracijami) niso del payloada, zato jih
      // mergeRowById ohrani.
      // Vrstica s strežnika ne sme povoziti vpisa, ki še čaka na zapis.
      setMatches(prev => cakajoci.current.prekrij(mergeRowById(prev, row)))
    },
    onStructuralChange: () => { load() },
    onResume: () => { load() },
  })

  /** `tiho`: osvežitev po neuspelem vpisu ne sme prekriti strani z napako. */
  async function load(tiho = false) {
    if (!id) return
    try {
      const [{ data: t, error: tErr }, { data: g, error: gErr }, { data: m, error: mErr }, { data: r, error: rErr }] = await Promise.all([
        supabase.from('tournaments').select('*').eq('id', id).single(),
        supabase.from('tournament_groups').select('*').eq('tournament_id', id).order('group_number'),
        supabase.from('matches').select(`*, team_a:group_teams!matches_team_a_id_fkey(*, registration:tournament_registrations(*, player1:users!tournament_registrations_player1_id_fkey(${USER_PUBLIC_COLS}), player2:users!tournament_registrations_player2_id_fkey(${USER_PUBLIC_COLS}), guest1:guest_players!tournament_registrations_player1_guest_id_fkey(*), guest2:guest_players!tournament_registrations_player2_guest_id_fkey(*))), team_b:group_teams!matches_team_b_id_fkey(*, registration:tournament_registrations(*, player1:users!tournament_registrations_player1_id_fkey(${USER_PUBLIC_COLS}), player2:users!tournament_registrations_player2_id_fkey(${USER_PUBLIC_COLS}), guest1:guest_players!tournament_registrations_player1_guest_id_fkey(*), guest2:guest_players!tournament_registrations_player2_guest_id_fkey(*)))`).eq('tournament_id', id),
        supabase.from('tournament_registrations').select(`*, player1:users!tournament_registrations_player1_id_fkey(${USER_PUBLIC_COLS}), player2:users!tournament_registrations_player2_id_fkey(${USER_PUBLIC_COLS}), guest1:guest_players!tournament_registrations_player1_guest_id_fkey(*), guest2:guest_players!tournament_registrations_player2_guest_id_fkey(*)`).eq('tournament_id', id),
      ])
      if (tErr) throw tErr
      // Pri tihi osvežitvi delno neuspelo branje ne sme izprazniti zaslona.
      if (tiho && (gErr || mErr || rErr)) return
      setTournament(t as Tournament)

      // Izidi izbijanja so svoja tabela — pri drugih sistemih je preprosto prazna.
      const { data: iz, error: izErr } = await supabase
        .from('izbijanje_izidi')
        .select('registration_id, krog, zadetki, dodatno, tournament_registrations!inner(tournament_id)')
        .eq('tournament_registrations.tournament_id', id)
      if (izErr) throw izErr
      setIzbijanje((iz ?? []) as unknown as IzbijanjeIzid[])
      setGroups((g ?? []) as TournamentGroup[])
      setMatches(cakajoci.current.prekrij((m ?? []) as Match[]))
      const regs = (r ?? []) as TournamentRegistration[]
      setRegistrations(regs)
      if (user) {
        // Mesto partnerja šteje za »že prijavljen« SAMO pri parni disciplini.
        // Sicer nekdanji soigralec stare parne prijave na posamičnem
        // tekmovanju ne bi mogel vstopiti sam: obrazec se skriva za `!myReg`.
        // Disciplino beremo iz pravkar naložene vrstice in ne iz stanja, ki
        // je ob tem klicu še staro.
        const parno = jeParnoTekmovanje(
          (t as Tournament)?.format, (t as Tournament)?.discipline_type)
        const mine = regs.find(x =>
          x.player1_id === user.id || (parno && x.player2_id === user.id))
        setMyReg(mine ?? null)
      }
    } catch (e) {
      if (!tiho) setLoadError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  async function loadPlayers() {
    // Vključi tudi igralce-sodnike/admine, ki so v ligaških postavah.
    // Napako pokažemo: krnjen seznam je videti kot "tega igralca ni".
    try {
      const all = await loadTournamentPlayers('id, full_name, club')
      setPlayers(all as PlayerOption[])
    } catch (e) {
      setRegError(`Seznama igralcev ni bilo mogoče naložiti: ${(e as Error).message}`)
    }
  }

  async function handleRegister() {
    setRegError('')
    // Na posamičnih tekmovanjih partnerja ni. Prej ga je obrazec zahteval
    // vedno, zato se na Državno prvenstvo posamezno ni bilo mogoče prijaviti
    // drugače kot v paru — kar je za posamično disciplino nesmisel.
    if (jeDvojka) {
      if (!regForm.partner) { setRegError('Izberi partnerja'); return }
      const partnerTaken = registrations.some(
        r => r.player1_id === regForm.partner || r.player2_id === regForm.partner
      )
      if (partnerTaken) { setRegError('Ta igralec je že prijavljen na ta turnir'); return }
    }
    setRegLoading(true)
    try {
      const { error } = await supabase.from('tournament_registrations').insert({
        tournament_id: id,
        player1_id: user!.id,
        player2_id: jeDvojka ? regForm.partner : null,
        status: 'pending',
      })
      if (error) throw error
      await load()
    } catch (e) {
      setRegError((e as Error).message)
    }
    setRegLoading(false)
  }

  /**
   * Vpis izida izbijanja na javni strani (samo admin — RLS to tudi vsiljuje).
   * Ista pravila kot v administraciji: prazno REDNO polje pomeni »ni nastopil«
   * in vrstico pobriše (0 je veljaven izid), prazno DODATNO polje samo počisti
   * ta stolpec.
   */
  async function shraniIzbijanje(
    regId: string, krog: KrogIzbijanja, vrednost: number | null,
    polje: PoljeIzbijanja = 'zadetki',
  ) {
    setIzbijanjeBusy(regId); setIzbijanjeMsg('')
    try {
      if (polje === 'dodatno') {
        const { error } = await supabase.from('izbijanje_izidi')
          .update({ dodatno: vrednost }).eq('registration_id', regId).eq('krog', krog)
        if (error) throw error
      } else if (vrednost === null) {
        const { error } = await supabase.from('izbijanje_izidi')
          .delete().eq('registration_id', regId).eq('krog', krog)
        if (error) throw error
      } else {
        const { error } = await supabase.from('izbijanje_izidi')
          .upsert({ registration_id: regId, krog, zadetki: vrednost },
                  { onConflict: 'registration_id,krog' })
        if (error) throw error
      }
      await load()
    } catch (e) {
      setIzbijanjeMsg(`❌ Izida ni bilo mogoče shraniti: ${(e as Error).message}`)
    } finally {
      setIzbijanjeBusy(null)
    }
  }

  /**
   * Vpis rezultata: tekma se na zaslonu zaključi takoj (z oznako »shranjujem«)
   * in okno se zapre, strežnik sledi v ozadju (zapis, napredovanje, končni
   * vrstni red). Če zapis pade ali ga strežnik zavrne, se tekma povrne.
   */
  async function handleSaveScore(match: Match, scoreA: number, scoreB: number) {
    // Remi (le pri vsak z vsakim, glej ScoreModal) nima zmagovalca. Lestvica
    // vsak z vsakim šteje po izidu, ne po winner_id; izločilni del in rang
    // lestvica berejo winner_id le pri izločilnih tekmah, kjer remija ni.
    const winnerId = scoreA === scoreB ? null : scoreA > scoreB ? match.team_a_id : match.team_b_id
    const zapis = { score_a: scoreA, score_b: scoreB, winner_id: winnerId, status: 'completed' as const }
    const vpis: Partial<Match> = { ...zapis, caka: true }
    const prej: Partial<Match> = {
      score_a: match.score_a, score_b: match.score_b, winner_id: match.winner_id, status: match.status, caka: false,
    }
    let zeton = 0

    void vpisiOptimisticno(vrsta.current, {
      uporabi: () => {
        zeton = cakajoci.current.zacni(match.id, vpis, prej)
        setSteviloCakajocih(n => n + 1)
        skrijNapako(match.id)
        setMatches(prev => mergeRowById(prev, { id: match.id, ...vpis }))
      },
      povrni: () => {
        const nazaj = cakajoci.current.povrni(match.id, zeton)
        if (nazaj) setMatches(prev => mergeRowById(prev, { id: match.id, ...nazaj }))
      },
      zapisi: async () => {
        const prekini = new AbortController()
        const rok = setTimeout(() => prekini.abort(), ROK_ZAPISA_MS)
        try {
          // Filter po parih: če se je med čakanjem par spremenil (popravek
          // prejšnje tekme), rezultat ne sme pasti na drugo dvojico.
          let q = supabase.from('matches')
            .update({ ...zapis, played_at: new Date().toISOString() }).eq('id', match.id)
          q = match.team_a_id ? q.eq('team_a_id', match.team_a_id) : q.is('team_a_id', null)
          q = match.team_b_id ? q.eq('team_b_id', match.team_b_id) : q.is('team_b_id', null)
          const { data, error } = await q.select('id').abortSignal(prekini.signal)
          if (prekini.signal.aborted) {
            const e = new Error('strežnik se ni odzval pravočasno')
            e.name = 'Rok'
            throw e
          }
          if (error) throw error
          // RLS in filter po parih zavrneta brez napake — posodobljenih vrstic ni.
          if (!data?.length) throw new Error('pari so se medtem spremenili ali nimaš pravice za vpis te tekme')
        } finally {
          clearTimeout(rok)
        }
        if (cakajoci.current.potrdi(match.id, zeton, { ...zapis, caka: false })) {
          setMatches(prev => mergeRowById(prev, { id: match.id, caka: false }))
        }
      },
      nadaljuj: () => zRokom((async () => {
        if (match.group_id) {
          // Pri sistemu vsak z vsakim napredovanja ni: vse tekme in vsi pari so
          // znani že ob žrebu. Predloge skupin (GROUP_TEMPLATES) bi po številki
          // tekme vpisovale zmagovalce in poražence v »odvisne« tekme in s tem
          // prepisale nasprotnike v razporedu.
          if (tournament?.format !== 'round_robin') await propagateGroup(match.group_id)
        } else if (match.stage !== 'group') {
          // Izločilna tekma (velja za oba formata — čisti izločilni IN skupine→izločilni).
          await propagateKnockout(match.tournament_id)
        }
        // Po zadnji tekmi državnega prvenstva se končni vrstni red zapiše sam;
        // dokler prvenstvo ni odigrano, klic ne naredi ničesar.
        await samodejnoZapisiVrstniRed(match.tournament_id)
        // Zapisano je: neuspela osvežitev ne sme prekriti strani z napako.
        await load(true)
      })(), ROK_NADALJEVANJA_MS, 'strežnik se ni odzval pravočasno'),
      obNapaki: (faza, e) => {
        const tekma = `Tekma ${match.match_number} (${scoreA}:${scoreB})`
        const besedilo = faza === 'nadaljevanje'
          ? `${tekma} je shranjena, napredovanje pa ni uspelo (${e.message}). Odpri »Popravi rezultat« in ga še enkrat shrani.`
          : e.name === 'Rok'
            ? `${tekma}: zapis ni potrjen (${e.message}). Preveri prikaz in ga po potrebi vpiši znova.`
            : `${tekma} NI shranjena: ${e.message}. Vpiši rezultat znova.`
        if (zivo.current) setNapakeVpisa(prev => ({ ...prev, [match.id]: besedilo }))
        else window.alert(besedilo)
        // Uskladi zaslon s strežnikom (spremenjeni pari, pozno potrjen zapis).
        if (faza === 'zapis') void load(true)
      },
    }).finally(() => setSteviloCakajocih(n => n - 1))
  }

  async function propagateGroup(groupId: string) {
    const { data: fresh, error: freshErr } = await supabase
      .from('matches')
      .select('id, match_number, status, is_bye, team_a_id, team_b_id, winner_id, score_a, score_b')
      .eq('group_id', groupId)
    if (freshErr) throw freshErr

    const group = groups.find(g => g.id === groupId)
    const groupSize = ((group?.group_size ?? 4) as GroupSize)
    const template = GROUP_TEMPLATES[groupSize]

    // Iterate until no more changes (handles chains: T1→T6→T7).
    // Hard cap as a backstop — the longest template (5 teams) has only 9
    // matches, so a real chain never comes close to 20 passes.
    const MAX_PASSES = 20
    let changed = true
    let pass = 0
    while (changed) {
      if (pass >= MAX_PASSES) {
        console.warn(`propagateGroup: hit iteration cap (${MAX_PASSES}) for group ${groupId}`)
        break
      }
      pass++
      changed = false

      const propagationUpdates = computePropagation(fresh, template)
      for (const { match_number, updates } of propagationUpdates) {
        const dep = fresh.find(m => m.match_number === match_number)
        if (!dep) continue
        const { error } = await supabase.from('matches').update(updates).eq('id', dep.id)
        if (error) throw error
        Object.assign(dep, updates)  // update local copy for next iteration
        changed = true
      }
    }
  }

  if (loading) return <div className="flex items-center justify-center min-h-[50vh]"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-bocce-green" /></div>
  if (loadError) return <div className="text-center py-12 text-red-500">Napaka pri nalaganju: {loadError}</div>
  if (!tournament) return <div className="text-center py-12 text-gray-400">Turnir ni najden</div>

  const groupMatches = matches.filter(m => m.stage === 'group')
  const knockoutMatches = matches.filter(m => m.stage !== 'group')

  /*
    PREDOGLED IZLOČILNIH BOJEV — dokler mreže ni, pokažemo načrt iz žreba
    skupin. Imena beremo iz VDELANIH relacij že naloženih tekem in ne z novo
    poizvedbo: posodobitev v živo nese samo stolpce, vdelanih relacij pa ne
    ustvari, zato bi ime ekipe, ki je med gledanjem napredovala, ostalo
    prazno. Ekipa je igrala prejšnje tekme v skupini in tam ime je.
  */
  const imenaEkip = new Map<string, string>()
  for (const m of matches) {
    for (const gt of [m.team_a, m.team_b]) {
      if (gt?.id && gt.registration && !imenaEkip.has(gt.id)) {
        imenaEkip.set(gt.id, teamDisplayName(gt.registration))
      }
    }
  }
  const skupineZaNacrt = groups.map(g => ({
    id: g.id, stevilka: g.group_number, velikost: (g.group_size ?? 4) as 3 | 4 | 5,
  }))
  const skupinskeTekmeZaNacrt = groupMatches.map(m => ({
    group_id: m.group_id ?? '', match_number: m.match_number, winner_id: m.winner_id,
  }))
  const confirmedRegs = registrations.filter(r => r.status === 'confirmed')

  const backPath = tournament.kind === 'championship' ? '/prvenstva' : '/turnirji'
  const backLabel = tournament.kind === 'championship' ? '← Državna prvenstva' : '← Turnirji'

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <Link to={backPath} className="inline-block text-sm text-bocce-green hover:underline mb-4">{backLabel}</Link>
      {/* Header */}
      <div className="bg-white border border-gray-200 rounded-2xl p-6 mb-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[tournament.status]}`}>
                {STATUS_LABELS[tournament.status]}
              </span>
              <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">
                {CATEGORY_LABELS[tournament.category]}
              </span>
            </div>
            <h1 className="text-2xl font-bold text-gray-800">{tournament.name}</h1>
            <p className="text-gray-500 mt-1">
              {format(new Date(tournament.date), 'd. MMMM yyyy', { locale: dateSl })} · {tournament.location}
            </p>
            {tournament.notes && <p className="text-sm text-gray-500 mt-2">{tournament.notes}</p>}
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold text-bocce-green">{confirmedRegs.length}</div>
            <div className="text-sm text-gray-500">
              {jeDvojka ? 'prijavljenih parov' : 'prijavljenih tekmovalcev'}
            </div>
          </div>
        </div>
      </div>

      {/* Registration for players */}
      {tournament.status === 'registration_open' && user && !myReg && (
        <div className="bg-green-50 border border-green-200 rounded-xl p-5 mb-6">
          <h2 className="font-semibold text-green-800 mb-3">
            {jeDvojka ? 'Prijavi se na turnir' : 'Prijavi se na turnir — posamično'}
          </h2>
          <div className="flex gap-3 flex-wrap">
            {jeDvojka ? (
              <select
                value={regForm.partner}
                onChange={e => setRegForm({ partner: e.target.value })}
                onFocus={loadPlayers}
                className="flex-1 min-w-0 border border-green-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-bocce-green outline-none"
              >
                <option value="">Izberi partnerja...</option>
                {players.filter(p => p.id !== user.id).map(p => (
                  <option key={p.id} value={p.id}>{p.full_name}{p.club ? ` (${p.club})` : ''}</option>
                ))}
              </select>
            ) : (
              <p className="flex-1 min-w-0 text-sm text-green-800 self-center">
                Tekmovanje je posamično — partnerja ni treba izbrati.
              </p>
            )}
            <button onClick={handleRegister} disabled={regLoading}
              className="bg-bocce-green text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-bocce-green-light transition-colors disabled:opacity-50">
              {regLoading ? 'Prijavljam...' : 'Prijavi se'}
            </button>
          </div>
          {regError && <p className="text-red-600 text-sm mt-2">{regError}</p>}
        </div>
      )}

      {myReg && tournament.status === 'registration_open' && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6 flex items-center gap-3">
          <span className="text-blue-600">✓</span>
          <div>
            {/*
              Napis je prej vedno govoril o partnerju. Na posamični prijavi je
              izpisal »Prijavljen si skupaj z« brez imena, na posamičnem
              tekmovanju s staro parno prijavo pa partnerja, ki tam ne nastopa.
            */}
            <p className="text-sm font-medium text-blue-800">
              {(() => {
                const soigralec = myReg.player1_id === user?.id
                  ? (myReg.player2?.full_name ?? myReg.guest2?.full_name ?? myReg.player2_name)
                  : (myReg.player1?.full_name ?? myReg.guest1?.full_name ?? myReg.player1_name)
                return jeDvojka && soigralec ? `Prijavljen si skupaj z ${soigralec}` : 'Prijavljen si'
              })()}
            </p>
            <p className="text-xs text-blue-600">
              Status: {myReg.status === 'pending' ? 'Čaka na potrditev' : myReg.status === 'confirmed' ? 'Potrjena' : 'Zavrnjena'}
            </p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 mb-6 border-b border-gray-200 flex-wrap">
        {[
          ...(tournament.format === 'knockout'
          ? [
              { key: 'knockout' as const, label: 'Izločilni del' },
              { key: 'registrations' as const, label: `Prijave (${registrations.length})` },
            ]
          : tournament.format === 'round_robin'
          ? [
              { key: 'standings' as const, label: 'Lestvica' },
              { key: 'registrations' as const, label: `Prijave (${registrations.length})` },
            ]
          : tournament.format === 'izbijanje'
          ? [
              { key: 'izbijanje' as const, label: 'Grafikon' },
              { key: 'registrations' as const, label: `Prijave (${registrations.length})` },
            ]
          : [
              { key: 'groups' as const, label: `Skupine (${groups.length})` },
              { key: 'knockout' as const, label: 'Izločilni del' },
              { key: 'registrations' as const, label: `Prijave (${registrations.length})` },
            ]),
          // Zavihek obstaja šele, ko je končni vrstni red zapisan (TournamentEdit).
          ...(uvrstitve.length > 0
            ? [{ key: 'vrstniRed' as const, label: 'Končni vrstni red' }]
            : []),
        ].map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px
              ${tab === t.key ? 'border-bocce-green text-bocce-green' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'izbijanje' && (
        <div className="space-y-3">
          {izbijanjeMsg && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-2.5 text-sm text-red-700">
              {izbijanjeMsg}
            </div>
          )}
          {/*
            Izide vpisuje admin ALI glavni sodnik tega tekmovanja. Enak vzorec
            kot pri skupinah spodaj (`canScore`), kjer sme dodeljeni sodnik
            vpisati rezultat svoje skupine. Baza to že dovoli (politika
            "Vodja tekmovanja vpisuje izbijanje"), zato bi sodnik brez tega
            pogoja gledal tabelo, ki je zanj po nepotrebnem samo za branje.
          */}
          <IzbijanjeTabela
            prijave={registrations.filter(r => r.status === 'confirmed').map(imeIzbijanja)}
            izidi={izbijanje}
            shrani={smeVpisovatiIzbijanje ? shraniIzbijanje : undefined}
            zaposlen={izbijanjeBusy}
          />
        </div>
      )}

      {tab === 'groups' && (
        <div className="grid sm:grid-cols-2 gap-4">
          {groups.length === 0 ? (
            <div className="col-span-2 text-center py-12 text-gray-400 italic">Žreb skupin še ni opravljen</div>
          ) : (
            groups.map(g => (
              <GroupBracket
                key={g.id}
                group={g}
                matches={groupMatches.filter(m => m.group_id === g.id)}
                registrations={registrations}
                isAdmin={isAdmin}
                canScore={isAdmin || (profile?.role === 'judge' && g.judge_id === user?.id)}
                onEnterScore={setScoreMatch}
                judges={judges}
              />
            ))
          )}
        </div>
      )}

      {/*
        Dokler ni nobene izločilne tekme, mreže ni — takrat kaže predogled.
        Brž ko mreža obstaja, se izvaja ista koda kot doslej.
      */}
      {tab === 'knockout' && knockoutMatches.length === 0 && groups.length > 0 && (
        <IzlocilniPredogled
          skupine={skupineZaNacrt}
          skupinskeTekme={skupinskeTekmeZaNacrt}
          imeEkipe={id => imenaEkip.get(id)}
        />
      )}

      {tab === 'knockout' && !(knockoutMatches.length === 0 && groups.length > 0) && (
        <KnockoutBracket
          matches={knockoutMatches}
          registrations={registrations}
          isAdmin={isAdmin}
          onEnterScore={setScoreMatch}
          judges={judges}
          userId={user?.id}
          userIsJudge={profile?.role === 'judge'}
        />
      )}

      {tab === 'standings' && (
        <RoundRobinStandings
          matches={groupMatches}
          registrations={registrations}
          canScore={smeVpisovatiVsakZVsakim}
          onEnterScore={setScoreMatch}
          groups={groups}
          judges={judges}
        />
      )}

      {tab === 'vrstniRed' && (
        <div className="space-y-2">
          {uvrstitve.map(r => {
            const mesto = r.final_rank!
            const medalja = mesto === 1 ? '🥇' : mesto === 2 ? '🥈' : mesto === 3 ? '🥉' : null
            return (
              <div key={r.id}
                className={`border rounded-lg px-4 py-3 flex items-center gap-3
                  ${mesto <= 3 ? 'bg-amber-50 border-amber-200' : 'bg-white border-gray-200'}`}>
                <span className={`text-sm w-20 shrink-0 font-semibold
                  ${mesto <= 3 ? 'text-amber-700' : 'text-gray-500'}`}>
                  {medalja ? `${medalja} ` : ''}{mesto}. mesto
                </span>
                <div>
                  <span className="font-medium text-gray-800">
                    {r.player1?.full_name ?? r.guest1?.full_name ?? r.player1_name}{(r.player2_id || r.player2 || r.player2_guest_id || r.guest2 || r.player2_name) ? ` / ${r.player2?.full_name ?? r.guest2?.full_name ?? r.player2_name}` : ''}
                  </span>
                  {(r.player1?.club || r.guest1?.club || r.player2?.club) && (
                    <p className="text-xs text-gray-500">{r.player1?.club ?? r.guest1?.club ?? r.player2?.club}</p>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {tab === 'registrations' && (
        <div className="space-y-2">
          {registrations.length === 0 ? (
            <div className="text-center py-12 text-gray-400 italic">Ni prijav</div>
          ) : (
            registrations.map((r, i) => (
              <div key={r.id} className="bg-white border border-gray-200 rounded-lg px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-gray-400 text-sm w-6">{i + 1}.</span>
                  <div>
                    <span className="font-medium text-gray-800">
                      {r.player1?.full_name ?? r.guest1?.full_name ?? r.player1_name}{(r.player2_id || r.player2 || r.player2_guest_id || r.guest2 || r.player2_name) ? ` / ${r.player2?.full_name ?? r.guest2?.full_name ?? r.player2_name}` : ''}
                    </span>
                    {(r.player1?.club || r.player2?.club) && (
                      <p className="text-xs text-gray-500">{r.player1?.club ?? r.player2?.club}</p>
                    )}
                  </div>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium
                  ${r.status === 'confirmed' ? 'bg-green-100 text-green-700' :
                    r.status === 'rejected' ? 'bg-red-100 text-red-600' :
                    'bg-yellow-100 text-yellow-700'}`}>
                  {r.status === 'confirmed' ? 'Potrjena' : r.status === 'rejected' ? 'Zavrnjena' : 'Čaka'}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {scoreMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <ScoreModal
            match={scoreMatch}
            discipline={tournament.discipline_type}
            dovoliRemi={tournament.format === 'round_robin'}
            onSave={handleSaveScore}
            onClose={() => setScoreMatch(null)}
          />
        </div>
      )}

      {Object.keys(napakeVpisa).length > 0 && (
        <div className="fixed bottom-4 inset-x-4 z-50 mx-auto max-w-lg space-y-2">
          {Object.entries(napakeVpisa).map(([matchId, besedilo]) => (
            <div key={matchId} role="alert"
              className="bg-red-600 text-white text-sm rounded-xl shadow-lg px-4 py-3 flex items-start gap-3">
              <span className="flex-1">⚠ {besedilo}</span>
              <button onClick={() => skrijNapako(matchId)} className="font-bold" aria-label="Zapri">✕</button>
            </div>
          ))}
        </div>
      )}
      {steviloCakajocih > 0 && Object.keys(napakeVpisa).length === 0 && (
        <div role="status" className="fixed bottom-4 right-4 z-40 bg-gray-800 text-white text-xs rounded-full shadow px-3 py-1.5">
          Shranjujem rezultat …
        </div>
      )}
    </div>
  )
}
